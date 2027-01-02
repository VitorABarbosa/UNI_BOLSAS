import 'server-only';
import { capacidade, embalar, fisicoDaPeca, type Fisico, type Volume } from '@/lib/frete/caixas';
import { pecasDoPagamento, type Pagamento } from '@/lib/checkout/mercadopago';
import { listProductsForCheckout } from '@/lib/queries/products';

/**
 * Peso e espaço das peças pagas, com o cadastro de hoje (a mesma conta do
 * checkout). `completo`: todas as peças ainda estão no cadastro.
 */
export async function fisicoDoPedido(p: Pagamento): Promise<{ pecas: (Fisico & { qty: number })[]; completo: boolean }> {
  const pagas = pecasDoPagamento(p);
  const ids = [...new Set(pagas.flatMap((i) => i.id ?? []))];
  const produtos = new Map((await listProductsForCheckout(ids).catch(() => [])).map((x) => [x.id, x]));
  const pecas = pagas.map((i) => {
    const x = produtos.get(i.id ?? '');
    return {
      ...fisicoDaPeca({ nome: x?.name ?? i.title, categoria: x?.category?.slug, peso: x?.weight, medidas: x?.dimensions, descricao: x?.description }),
      qty: Number(i.quantity),
    };
  });
  return { pecas, completo: pagas.every((i) => produtos.has(i.id ?? '')) };
}

const espaco = (v: Volume[]) => v.reduce((s, x) => s + capacidade(x), 0);

/**
 * As caixas para comprar a etiqueta. Valem as da compra, que foram as cotadas;
 * só mudam quando a conta de hoje precisa de MENOS caixa (a loja corrigiu o
 * peso de uma peça, por exemplo): não faz sentido pagar pela maior.
 */
export async function caixasDoPedido(p: Pagamento, daCompra: Volume[] | undefined): Promise<{ volumes: Volume[]; mudou: boolean }> {
  const { pecas, completo } = await fisicoDoPedido(p);
  const hoje = embalar(pecas);
  if (!daCompra) return { volumes: hoje, mudou: false };
  const menor = completo && hoje.length > 0 && hoje.length <= daCompra.length && espaco(hoje) < espaco(daCompra);
  return menor ? { volumes: hoje, mudou: true } : { volumes: daCompra, mudou: false };
}
