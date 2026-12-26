import 'server-only';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { temAgencia } from '@/lib/automacao/agencias';
import { cotarFrete, type OpcaoFrete, type PedidoDeFrete } from '@/lib/frete/melhorenvio';
import { ehCorreios } from '@/lib/frete/rotulo';

/**
 * Quais transportadoras o site oferece além dos Correios.
 *
 * A cliente vê todas e escolhe. A caixa de uma delas precisa ser deixada num
 * ponto da própria transportadora (os Correios aceitam em qualquer agência);
 * por isso a loja liga e desliga cada uma em Integrações.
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

/**
 * As opções que a cliente vê, da mais barata para a mais cara: os serviços dos
 * Correios e um de cada transportadora ligada (o mais barato dela, porque no
 * site a opção aparece só com o nome da transportadora).
 */
export async function opcoesDoSite(p: PedidoDeFrete): Promise<OpcaoFrete[]> {
  const [todas, desligadas] = await Promise.all([cotarFrete(p), transportadorasDesligadas()]);
  const correios = todas.filter(ehCorreios);
  // Mais de uma caixa: a etiqueta é comprada caixa por caixa, e nas outras
  // transportadoras isso pode custar mais que o cotado junto. Fica nos Correios.
  if (p.volumes.length > 1 && correios.length > 0) return correios;
  const porChave = new Map<string, OpcaoFrete>();
  for (const o of todas) {
    const t = ehCorreios(o) ? undefined : qualOutra(o);
    if (!t || desligadas.includes(t.chave)) continue;
    const ja = porChave.get(t.chave);
    if (!ja || o.preco < ja.preco) porChave.set(t.chave, { ...o, transportadora: t.nome });
  }
  // Sem ponto de postagem na cidade da loja, não teria onde deixar a caixa.
  const outras = await Promise.all([...porChave.values()].map(async (o) => ((await temAgencia(o.empresaId)) ? [o] : [])));
  return [...correios, ...outras.flat()].sort((a, b) => a.preco - b.preco);
}
