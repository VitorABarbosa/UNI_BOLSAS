import 'server-only';
import { cache } from 'react';
import sharp from 'sharp';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { enquadrar, type Enquadre } from '@/lib/catalog/enquadrar';
import { publicImageUrl } from '@/lib/supabase/image-url';

/**
 * O enquadramento de cada foto de produto (veja `enquadrar.ts`), calculado
 * uma vez e guardado no Storage — sem mexer no banco. Chave: o caminho da foto
 * no bucket; `null` = já analisada, fica como veio.
 *
 * Quem calcula é a checagem de hora em hora (`enquadrarFotosNovas`): foto nova
 * no painel ganha o enquadramento em até uma hora. Mudou a regra de
 * enquadramento? Suba VERSAO e tudo é recalculado.
 */
const CAMINHO = 'catalogo/enquadramento.json';
const VERSAO = 1;

type Arquivo = { versao: number; fotos: Record<string, Enquadre | null>; atualizadoEm?: string };

async function lerArquivo(): Promise<Arquivo> {
  const a = await lerJson<Arquivo>(CAMINHO).catch(() => null);
  return a && a.versao === VERSAO && a.fotos ? a : { versao: VERSAO, fotos: {} };
}

/** Uma leitura por página (as consultas de produto da mesma página reaproveitam). */
export const lerEnquadramentos = cache(async (): Promise<Map<string, Enquadre | null>> => {
  try {
    return new Map(Object.entries((await lerArquivo()).fotos));
  } catch {
    return new Map();
  }
});

/** Baixa a foto, reduz pra ~160px e decide o enquadramento. */
async function analisar(caminho: string): Promise<Enquadre | null> {
  const r = await fetch(publicImageUrl(caminho), { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`foto ${r.status}`);
  const { data, info } = await sharp(Buffer.from(await r.arrayBuffer()))
    .rotate()
    .resize(160, 160, { fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return enquadrar({ data, largura: info.width, altura: info.height, canais: info.channels });
}

/**
 * Analisa as fotos das peças no ar que ainda não têm enquadramento (até
 * `limite` por vez, 4 em paralelo). Foto que falhou fica pra próxima rodada.
 */
export async function enquadrarFotosNovas(caminhos: string[], limite = 150): Promise<{ novas: number; falhas: number }> {
  const arquivo = await lerArquivo();
  const faltam = [...new Set(caminhos)].filter((c) => !(c in arquivo.fotos)).slice(0, limite);
  if (faltam.length === 0) return { novas: 0, falhas: 0 };
  let novas = 0, falhas = 0;
  for (let i = 0; i < faltam.length; i += 4) {
    await Promise.all(
      faltam.slice(i, i + 4).map(async (c) => {
        try {
          arquivo.fotos[c] = await analisar(c);
          novas++;
        } catch (e) {
          falhas++;
          console.warn('[enquadramento]', c, e instanceof Error ? e.message : e);
        }
      }),
    );
  }
  if (novas > 0) await gravarJson(CAMINHO, { ...arquivo, atualizadoEm: new Date().toISOString() });
  return { novas, falhas };
}
