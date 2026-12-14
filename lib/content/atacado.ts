/**
 * A regra de venda da casa: só atacado, com pedido mínimo.
 *
 * Mora num lugar só porque aparece em toda parte — faixa do topo, hero,
 * cards, página da peça, FAQ, mensagem do WhatsApp — e um número que muda em
 * nove lugares é um número que um dia fica errado em um deles.
 */
export const PEDIDO_MINIMO = 3;

/**
 * Frete grátis: pedido com peças a partir deste valor ganha a opção mais
 * barata dos Correios de graça (o SEDEX continua pago, pra quem tem pressa).
 */
export const FRETE_GRATIS_A_PARTIR = 500;

/**
 * Prazo de POSTAGEM (não de entrega): saímos com o pedido em até 24h úteis
 * depois do pagamento aprovado. É o mesmo "1 dia útil" do painel ("Postar
 * até"). O prazo de entrega é o dos Correios, mostrado no frete, e já conta
 * esse dia.
 */
export const POSTAGEM = 'Postamos em até 24h úteis';

/**
 * Desconto pagando no Pix, em % sobre as peças (o frete não entra). Na tela de
 * pagar a cliente escolhe: Pix com desconto ou cartão/boleto pelo preço cheio.
 * 0 desliga o desconto em todo o site.
 */
export const DESCONTO_PIX = 5;

/** Preço de uma peça no Pix, arredondado no centavo (é o que vai pro Mercado Pago e pra nota). */
export function precoNoPix(valor: number): number {
  return Math.round(Math.round(valor * 100) * (100 - DESCONTO_PIX) / 100) / 100;
}

/** "a partir de 3 peças" — pra entrar no meio de uma frase. */
export const PEDIDO_MINIMO_FRASE = `a partir de ${PEDIDO_MINIMO} peças`;

/** "Mín. 3 peças" — pro espaço curto do card. */
export const PEDIDO_MINIMO_CURTO = `Mín. ${PEDIDO_MINIMO} peças`;
