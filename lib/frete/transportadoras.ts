import 'server-only';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { temAgencia } from '@/lib/automacao/agencias';
import { cotarFrete, type OpcaoFrete, type PedidoDeFrete } from '@/lib/frete/melhorenvio';
import { ehCorreios } from '@/lib/frete/rotulo';

/**
 * Quais transportadoras o site oferece além dos Correios.
 *
 * Para outros estados elas costumam sair mais em conta que o PAC, mas a caixa
 * precisa ser deixada num ponto delas (os Correios aceitam em qualquer
 * agência). Por isso só entram quando compensa: a mais barata de todas, e só
 * se custar pelo menos ECONOMIA_MINIMA a menos que os Correios. A loja liga e desliga
 * cada uma em Integrações.
 *
 * Transportadora que a conta do Melhor Envio não ativou simplesmente não vem
 * na cotação: nada muda no site até a loja ativar lá.
 */
export const OUTRAS = [
  { chave: 'jadlog', nome: 'Jadlog', reconhece: /jadlog/i },
  { chave: 'loggi', nome: 'Loggi', reconhece: /loggi/i },
  { chave: 'jt', nome: 'J&T Express', reconhece: /^(j\s*&\s*t|jet)\b/i },
] as const;
export type ChaveTransportadora = (typeof OUTRAS)[number]['chave'];

/** Diferença mínima, em reais, para valer a ida a outro ponto de postagem. */
const ECONOMIA_MINIMA = 2;

const ARQUIVO = 'config/transportadoras.json';
type Config = { desligadas?: string[] };

let memoria: { ate: number; desligadas: string[] } | null = null;

export async function transportadorasDesligadas(semCache = false): Promise<string[]> {
  if (!semCache && memoria && memoria.ate > Date.now()) return memoria.desligadas;
  const c = await lerJson<Config>(ARQUIVO).catch(() => null);
  const desligadas = Array.isArray(c?.desligadas) ? c.desligadas.filter((x) => typeof x === 'string') : [];
  memoria = { ate: Date.now() + 60_000, desligadas };
  return desligadas;
}

export async function ligarTransportadora(chave: ChaveTransportadora, ligada: boolean): Promise<void> {
  const atual = new Set(await transportadorasDesligadas(true));
  if (ligada) atual.delete(chave);
  else atual.add(chave);
  const desligadas = [...atual];
  await gravarJson(ARQUIVO, { desligadas } satisfies Config);
  memoria = { ate: Date.now() + 60_000, desligadas };
}

/** A transportadora da opção, com o nome que a cliente conhece. */
export const qualOutra = (o: OpcaoFrete) => OUTRAS.find((t) => t.reconhece.test(o.transportadora));

/** As opções que a cliente vê: os Correios e, quando compensa, a mais barata das outras. */
export async function opcoesDoSite(p: PedidoDeFrete): Promise<OpcaoFrete[]> {
  const [todas, desligadas] = await Promise.all([cotarFrete(p), transportadorasDesligadas()]);
  const correios = todas.filter(ehCorreios);
  // Mais de uma caixa: a etiqueta é comprada caixa por caixa, e nas outras
  // transportadoras isso pode custar mais que o cotado junto. Fica nos Correios.
  if (p.volumes.length > 1 && correios.length > 0) return correios;
  const teto = correios[0] ? correios[0].preco - ECONOMIA_MINIMA : Infinity;
  for (const o of todas) {
    const t = ehCorreios(o) ? undefined : qualOutra(o);
    if (!t || o.preco > teto || desligadas.includes(t.chave)) continue;
    // Sem ponto de postagem na cidade da loja, não teria onde deixar a caixa.
    if (!(await temAgencia(o.empresaId))) continue;
    return [{ ...o, transportadora: t.nome }, ...correios].sort((a, b) => a.preco - b.preco);
  }
  return correios;
}
