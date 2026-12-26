'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/require-admin';
import { soDigitos } from '@/lib/contas/regras';
import { embalar, fisicoDaPeca } from '@/lib/frete/caixas';
import { cotarFrete, melhorEnvioConfigurado, prazoEmTexto, type OpcaoFrete } from '@/lib/frete/melhorenvio';
import { ehCorreios } from '@/lib/frete/rotulo';
import { ligarTransportadora, OUTRAS, qualOutra, type ChaveTransportadora } from '@/lib/frete/transportadoras';

export type ResultadoLigar = { ok: true } | { ok: false; erro: string };

/** Mostra ou esconde uma transportadora no frete do site. */
export async function salvarTransportadora(chave: string, ligada: boolean): Promise<ResultadoLigar> {
  await requireAdmin();
  if (!OUTRAS.some((t) => t.chave === chave)) return { ok: false, erro: 'Transportadora desconhecida.' };
  try {
    await ligarTransportadora(chave as ChaveTransportadora, ligada === true);
  } catch (e) {
    console.error('[frete] salvar transportadora:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não foi possível salvar agora. Tente de novo.' };
  }
  revalidatePath('/admin/integracoes');
  return { ok: true };
}

/** Uma capital de cada região, com um CEP comum do centro ou de um shopping. */
const DESTINOS = [
  { lugar: 'São Paulo', cep: '03011000' },
  { lugar: 'Rio de Janeiro', cep: '20040002' },
  { lugar: 'Belo Horizonte', cep: '30130005' },
  { lugar: 'Curitiba', cep: '80020310' },
  { lugar: 'Salvador', cep: '41820021' },
  { lugar: 'Fortaleza', cep: '60025060' },
  { lugar: 'Manaus', cep: '69050001' },
];

type Celula = { preco: number; prazo: string } | null;
export type LinhaComparacao = { lugar: string; falhou: boolean; correios: Celula; outras: Record<string, Celula> };
export type ResultadoComparacao = { ok: true; linhas: LinhaComparacao[]; semResposta: string[] } | { ok: false; erro: string };

const celula = (lista: OpcaoFrete[]): Celula => (lista[0] ? { preco: lista[0].preco, prazo: prazoEmTexto(lista[0]) } : null);

/**
 * Quanto cada transportadora cobra por uma bolsa, na conta do Melhor Envio da
 * loja. Mostra todas, até as desligadas no site: é pra decidir com o preço
 * na frente. Só consulta; não compra nada.
 */
export async function compararTransportadoras(cepExtra?: string): Promise<ResultadoComparacao> {
  await requireAdmin();
  if (!melhorEnvioConfigurado()) return { ok: false, erro: 'O Melhor Envio não está configurado.' };
  const cep = soDigitos(String(cepExtra ?? ''));
  if (cep && cep.length !== 8) return { ok: false, erro: 'Digite o CEP com 8 números.' };
  const destinos = cep ? [{ lugar: `CEP ${cep.replace(/^(\d{5})/, '$1-')}`, cep }] : DESTINOS;
  const volumes = embalar([{ ...fisicoDaPeca({ categoria: 'bolsas' }), qty: 1 }]);
  const linhas = await Promise.all(
    destinos.map(async (d): Promise<LinhaComparacao> => {
      try {
        const lista = await cotarFrete({ cepDestino: d.cep, volumes, valorDeclarado: 50 });
        return {
          lugar: d.lugar,
          falhou: false,
          correios: celula(lista.filter(ehCorreios)),
          outras: Object.fromEntries(OUTRAS.map((t) => [t.chave, celula(lista.filter((o) => !ehCorreios(o) && qualOutra(o)?.chave === t.chave))])),
        };
      } catch (e) {
        console.error('[frete] comparação', d.lugar, e instanceof Error ? e.message : e);
        return { lugar: d.lugar, falhou: true, correios: null, outras: {} };
      }
    }),
  );
  if (linhas.every((l) => l.falhou)) return { ok: false, erro: cep ? 'O Melhor Envio não aceitou esse CEP. Confira os números.' : 'O Melhor Envio não respondeu agora. Tente em instantes.' };
  return { ok: true, linhas, semResposta: OUTRAS.filter((t) => linhas.every((l) => !l.outras[t.chave])).map((t) => t.nome) };
}
