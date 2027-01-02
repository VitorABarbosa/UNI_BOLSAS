import 'server-only';
import { CAIXAS, capacidade, embalar, fisicoDaPeca, resumoCaixas, type Volume } from '@/lib/frete/caixas';
import { cotarFrete } from '@/lib/frete/melhorenvio';
import { pecasDoPagamento, type Pagamento } from '@/lib/checkout/mercadopago';
import { listProductsForCheckout } from '@/lib/queries/products';
import { lerVolumes, type EstadoPedido } from '@/lib/automacao/pedido';
import { ErroAutomacao } from '@/lib/automacao/bling';

/**
 * Preço da etiqueta conforme a caixa, para a loja escolher no painel antes de
 * comprar. O site calcula as caixas por médias; quem embalou sabe a medida e o
 * peso de verdade. Aqui só se consulta preço: nada é comprado.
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
  /** Pelo tamanho das peças, uma caixa só não deve bastar. */
  naoCabe: boolean;
};

export const PROPRIA = 'propria';

/** Litros e quilos das peças pagas (com o cadastro de hoje, quando existe). */
async function pecasDoPedido(p: Pagamento) {
  const pecas = pecasDoPagamento(p);
  const ids = [...new Set(pecas.flatMap((i) => i.id ?? []))];
  const produtos = new Map((await listProductsForCheckout(ids).catch(() => [])).map((x) => [x.id, x]));
  return pecas.map((i) => {
    const x = produtos.get(i.id ?? '');
    return { ...fisicoDaPeca({ nome: x?.name ?? i.title, categoria: x?.category?.slug, peso: x?.weight, medidas: x?.dimensions }), qty: Number(i.quantity) };
  });
}

const arredonda = (n: number) => Math.round(n * 100) / 100;

export async function precosPorCaixa(p: Pagamento, e: EstadoPedido | null, pedido: { peso?: number; medidas?: Medidas } = {}): Promise<PrecosDeCaixa> {
  const m = p.metadata ?? {};
  const pecas = await pecasDoPedido(p);
  const litros = pecas.reduce((s, x) => s + x.litros * x.qty, 0);
  const kg = pecas.reduce((s, x) => s + x.kg * x.qty, 0);
  const cabe = CAIXAS.find((c) => capacidade(c) >= litros);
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

  const originais = lerVolumes(m.volumes) ?? embalar(pecas);
  const nomes = m.caixas || resumoCaixas(originais);
  const mudou = originais.length > 1 || !cabe || !igual(originais[0]!, cabe);

  const [antes, ...precos] = await Promise.allSettled([
    mudou ? precoDe(originais) : Promise.resolve(null),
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
      return { ...c, preco: r.status === 'fulfilled' ? r.value : null, aperta: capacidade(c) < litros };
    }),
    sugerida: guardada ? (doSite.find((c) => igual(c, guardada))?.id ?? PROPRIA) : (cabe?.nome ?? null),
    antes: mudou ? { caixas: nomes, preco: antes!.status === 'fulfilled' ? (antes as PromiseFulfilledResult<number | null>).value : null } : null,
    naoCabe: !cabe,
  };
}
