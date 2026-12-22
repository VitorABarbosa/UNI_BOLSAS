import { z } from 'zod';
import { formatPriceBRL, truncate } from '@/lib/format';
import { soDigitos } from '@/lib/contas/regras';

/**
 * Link de pagamento: a loja fecha a venda por fora (WhatsApp, balcão) e a
 * cliente paga pelo site, com o preço combinado.
 *
 * Este arquivo vale nos dois lados (painel e servidor): tipos, contas e a
 * mensagem do WhatsApp. Guardar e ler fica em `lib/checkout/links.ts`.
 */

/** Por quantos dias o link pode ser pago. */
export const DIAS_DO_LINK = 7;

/** Peça que não está no site: o id leva a categoria, que dá o código fiscal da nota. */
export const PREFIXO_AVULSA = 'avulsa-';

export type ItemDoLink = {
  /** id do produto no site, ou `avulsa-<categoria>`. */
  id: string;
  nome: string;
  cor: string | null;
  tamanho: string | null;
  qty: number;
  /** Preço combinado de UMA peça. */
  preco: number;
  /** Foto (caminho no Storage). */
  imagem: string | null;
};

export type LinkPagamento = {
  ref: string;
  criadoEm: string;
  venceEm: string;
  /** Pra loja saber de quem é, e pra saudação. O resto a cliente preenche. */
  nome: string;
  telefone: string;
  itens: ItemDoLink[];
  entrega: 'retirada' | 'envio';
  /** Frete combinado, em reais (0 = grátis). */
  frete: number;
  canceladoEm?: string;
};

const centavos = (n: number) => Math.round(n * 100);

export function pecasDoLink(itens: Pick<ItemDoLink, 'qty'>[]): number {
  return itens.reduce((s, i) => s + i.qty, 0);
}

export function somaDasPecas(itens: Pick<ItemDoLink, 'qty' | 'preco'>[]): number {
  return itens.reduce((s, i) => s + centavos(i.preco) * i.qty, 0) / 100;
}

export function totalDoLink(l: Pick<LinkPagamento, 'itens' | 'entrega' | 'frete'>): number {
  return (centavos(somaDasPecas(l.itens)) + (l.entrega === 'envio' ? centavos(l.frete) : 0)) / 100;
}

/**
 * Um valor fechado ("500 reais, 7 bolsas") em quantidade × preço, como a nota
 * pede. Quando a conta não fecha em centavos, sobra um segundo grupo com um
 * centavo a mais, e a soma dá sempre o valor combinado.
 */
export function dividirValor(valor: number, qty: number): { qty: number; preco: number }[] {
  if (qty < 1) return [{ qty, preco: valor }];
  const total = centavos(valor);
  const cada = Math.floor(total / qty);
  const sobra = total - cada * qty;
  return [
    { qty: qty - sobra, preco: cada / 100 },
    { qty: sobra, preco: (cada + 1) / 100 },
  ].filter((g) => g.qty > 0);
}

/** Peças iguais numa linha só, pra mostrar. `preco` é null quando varia (ver `dividirValor`). */
export function juntarIguais(itens: ItemDoLink[]): (Omit<ItemDoLink, 'preco'> & { preco: number | null; subtotal: number })[] {
  const grupos = new Map<string, ItemDoLink[]>();
  for (const i of itens) {
    const chave = JSON.stringify([i.id, i.nome, i.cor, i.tamanho]);
    grupos.set(chave, [...(grupos.get(chave) ?? []), i]);
  }
  return [...grupos.values()].map((g) => ({
    ...g[0]!,
    qty: pecasDoLink(g),
    preco: g.every((i) => i.preco === g[0]!.preco) ? g[0]!.preco : null,
    subtotal: somaDasPecas(g),
  }));
}

/** "Nome · Cor · Tam. X": o mesmo formato do checkout (o painel acha a foto da cor por ele). */
export function tituloDoItem(i: ItemDoLink): string {
  return [i.nome, i.cor, i.tamanho && `Tam. ${i.tamanho}`].filter(Boolean).join(' · ').slice(0, 250);
}

export function situacaoDoLink(l: LinkPagamento, agora = Date.now()): 'aberto' | 'vencido' | 'cancelado' {
  if (l.canceladoEm) return 'cancelado';
  return Date.parse(l.venceEm) < agora ? 'vencido' : 'aberto';
}

const diaMes = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
export const venceNoDia = (l: LinkPagamento) => diaMes.format(new Date(l.venceEm));

/** A mensagem pronta pra mandar pra cliente, com o link. */
export function mensagemDoLink(l: LinkPagamento, url: string): string {
  const nome = l.nome.trim().split(/\s+/)[0];
  const total = formatPriceBRL(totalDoLink(l));
  const entrega = l.entrega === 'retirada' ? 'retirada na loja' : l.frete > 0 ? `com frete de ${formatPriceBRL(l.frete)}` : 'frete grátis';
  return [
    `${nome ? `Oi, ${nome}!` : 'Oi!'} Aqui é da Uni Bolsas 👜`,
    'Seu pedido está pronto para pagar pelo site:',
    '',
    ...juntarIguais(l.itens).map((i) => {
      const variacao = [i.cor, i.tamanho && `Tam. ${i.tamanho}`].filter(Boolean).join(', ');
      return `• ${i.qty}x ${truncate(i.nome, 60)}${variacao ? ` (${variacao})` : ''}`;
    }),
    '',
    `*Total: ${total}* (${entrega})`,
    '',
    'É só abrir o link, preencher seus dados e pagar com Pix, cartão ou boleto:',
    url,
    '',
    `O link vale até ${venceNoDia(l)}.`,
  ].join('\n');
}

/**
 * Preço digitado à brasileira: "39,90", "39.90", "1.500" e "1.500,00". Devolve
 * null se não for um número.
 */
export function lerReais(v: string): number | null {
  const t = v.replace(/[^\d.,]/g, '');
  if (!/\d/.test(t)) return null;
  const n = t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t;
  const valor = Number(n);
  return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : null;
}

/** O que o painel manda pra criar o link. Nome e foto da peça do site saem do banco. */
export const novoLinkSchema = z.object({
  itens: z
    .array(
      z.object({
        productId: z.string().uuid().nullable(),
        /** Só na peça fora do site. */
        nome: z.string().trim().max(120, 'Nome da peça longo demais'),
        categoriaId: z.string().max(60).nullable(),
        cor: z.string().trim().max(80).nullable(),
        tamanho: z.string().trim().max(20).nullable(),
        qty: z.number('Confira a quantidade das peças').int('Confira a quantidade das peças').min(1, 'Confira a quantidade das peças').max(999, 'Máximo de 999 unidades por peça'),
        preco: z.number('Coloque o preço de todas as peças').min(0.01, 'Coloque o preço de todas as peças').max(50_000, 'Preço alto demais: confira a vírgula'),
      }),
    )
    .min(1, 'Coloque pelo menos uma peça')
    .max(50, 'Máximo de 50 peças diferentes por link'),
  entrega: z.enum(['retirada', 'envio']),
  frete: z.number('Confira o valor do frete').min(0, 'Confira o valor do frete').max(5_000, 'Frete alto demais: confira a vírgula'),
  nome: z.string().trim().max(80, 'Nome longo demais'),
  telefone: z
    .string()
    .trim()
    .refine((v) => v === '' || [10, 11].includes(soDigitos(v).length), 'WhatsApp com DDD (ou deixe em branco)'),
});
export type NovoLink = z.input<typeof novoLinkSchema>;
