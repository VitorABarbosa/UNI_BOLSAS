import 'server-only';
import { cache } from 'react';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';

/**
 * Cores esgotadas: a bolsa continua no site, só aquela cor não pode ser
 * comprada (aparece riscada, com "Esgotada"). Fica no Storage, como os
 * destaques, pra não mexer no banco. Guarda os ids das cores.
 */
const CAMINHO = 'catalogo/esgotadas.json';

type Arquivo = { cores: string[]; atualizadoEm?: string };

/** Uma leitura por página (as consultas de produto da mesma página reaproveitam). */
export const lerEsgotadas = cache(async (): Promise<Set<string>> => {
  try {
    const a = await lerJson<Arquivo>(CAMINHO);
    return new Set((a?.cores ?? []).filter((x) => typeof x === 'string'));
  } catch {
    return new Set();
  }
});

export async function marcarCorEsgotada(colorId: string, esgotada: boolean): Promise<string[]> {
  const a = (await lerJson<Arquivo>(CAMINHO).catch(() => null)) ?? { cores: [] };
  const cores = new Set(a.cores ?? []);
  if (esgotada) cores.add(colorId);
  else cores.delete(colorId);
  const lista = [...cores];
  await gravarJson(CAMINHO, { cores: lista, atualizadoEm: new Date().toISOString() });
  return lista;
}
