import 'server-only';
import { CAIXAS, capacidade, embalar, resumoCaixas, type Volume } from '@/lib/frete/caixas';
import { cotarFrete } from '@/lib/frete/melhorenvio';
import { pecasDoPagamento, type Pagamento } from '@/lib/checkout/mercadopago';
import { caixasDoPedido, fisicoDoPedido } from '@/lib/automacao/pecas';
import { lerVolumes, type EstadoPedido } from '@/lib/automacao/pedido';
import { ErroAutomacao } from '@/lib/automacao/bling';

/**
 * Preço da etiqueta conforme a caixa, para a loja escolher no painel antes de
 * comprar. O site calcula as caixas pelo cadastro; quem embalou sabe a medida
 * e o peso de verdade. Aqui só se consulta preço: nada é comprado.
 */
export type Medidas = { comprimento: number; largura: number; altura: number };
export type OpcaoDeCaixa = Medidas & { id: string; nome: string; /** null = o serviço não aceita essa caixa. */ preco: number | null; /** As peças podem não caber. */ aperta: boolean };
export type PrecosDeCaixa = {
  servico: string;
  /** Peso usado na conta, em kg, já com a caixa. */
  peso: number;
  opcoes: OpcaoDeCaixa[];
  sugerida: string | null;
  /** As caixas que o site tinha separado na compra, quando são outras. */
  antes: { caixas: string; preco: number | null } | null;
  /** As peças não cabem numa caixa só: quantas vão e quanto custam juntas. */
  varias: { caixas: string; quantas: number; preco: number | null } | null;
};

export const PROPRIA = 'propria';
export const VARIAS = 'varias';

const valor = (r: PromiseSettledResult<number | null>) => (r.status === 'fulfilled' ? r.value : null);
const arredonda = (n: number) => Math.round(n * 100) / 100;

export async function precosPorCaixa(p: Pagamento, e: EstadoPedido | null, pedido: { peso?: number; medidas?: Medidas } = {}): Promise<PrecosDeCaixa> {
  const m = p.metadata ?? {};
  const { pecas } = await fisicoDoPedido(p);
  const litros = pecas.reduce((s, x) => s + x.litros * x.qty, 0);
  const kg = pecas.reduce((s, x) => s + x.kg * x.qty, 0);
  const hoje = embalar(pecas);
  const cabe = hoje.length === 1 ? CAIXAS.find((c) => c.nome === hoje[0]!.caixa) : undefined;
  const maior = CAIXAS[CAIXAS.length - 1]!;
  const guardada = e?.caixa?.volumes[0];
  const peso = arredonda(pedido.peso ?? guardada?.peso ?? kg + (cabe ?? maior).tara);

  const valorDeclarado = pecasDoPagamento(p).reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0);
  const precoDe = async (volumes: Volume[]) => {
    const lista = await cotarFrete({ cepDestino: m.ent_cep ?? '', volumes, valorDeclarado });
    return lista.find((o) => o.id === Number(m.frete_servico_id))?.preco ?? null;
  };

  const doSite = CAIXAS.map((c) => ({ id: c.nome, nome: `Caixa ${c.nome}`, comprimento: c.comprimento, largura: c.largura, altura: c.altura }));
  const igual = (a: Medidas, b: Medidas) => a.comprimento === b.comprimento && a.largura === b.largura && a.altura === b.altura;
  const propria = pedido.medidas ?? (guardada && !doSite.some((c) => igual(c, guardada)) ? guardada : undefined);
  const caixas = [...doSite, ...(propria ? [{ id: PROPRIA, nome: 'Outra medida', comprimento: propria.comprimento, largura: propria.largura, altura: propria.altura }] : [])];

  const originais = lerVolumes(m.volumes) ?? hoje;
  const nomes = m.caixas || resumoCaixas(originais);
  const varias = cabe ? null : (await caixasDoPedido(p, originais)).volumes;
  const mudou = !varias && (originais.length > 1 || !igual(originais[0]!, cabe!));

  const [antes, juntas, ...precos] = await Promise.allSettled([
    mudou ? precoDe(originais) : Promise.resolve(null),
    varias ? precoDe(varias) : Promise.resolve(null),
    ...caixas.map((c) => precoDe([{ caixa: c.id, comprimento: c.comprimento, largura: c.largura, altura: c.altura, peso }])),
  ]);
  // Uma medida recusada é só aquela caixa; todas falhando, é o Melhor Envio.
  if (precos.every((r) => r.status === 'rejected')) {
    console.error('[caixa do envio]', (precos[0] as PromiseRejectedResult).reason);
    throw new ErroAutomacao('O Melhor Envio não respondeu agora. Tente de novo em instantes.');
  }
  return {
    servico: (m.frete ?? '').split(' · ')[0] || 'Envio',
    peso,
    opcoes: caixas.map((c, i) => {
      const r = precos[i]!;
      return { ...c, preco: valor(r), aperta: capacidade(c) < litros };
    }),
    sugerida: guardada && e!.caixa!.volumes.length === 1 ? (doSite.find((c) => igual(c, guardada))?.id ?? PROPRIA) : (cabe?.nome ?? VARIAS),
    antes: mudou ? { caixas: nomes, preco: valor(antes!) } : null,
    varias: varias && { caixas: resumoCaixas(varias), quantas: varias.length, preco: valor(juntas!) },
  };
}
