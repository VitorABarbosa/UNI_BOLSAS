/**
 * A regra de venda da casa: varejo E atacado, sem pedido mínimo — a partir de
 * 1 peça, com o mesmo preço (o preço de atacado vale pra todo mundo). Quem é
 * lojista leva quantas quiser.
 *
 * Mora num lugar só porque aparece em toda parte — faixa do topo, cards,
 * página da peça, FAQ, e-mails — e uma regra que muda em nove lugares é uma
 * regra que um dia fica errada em um deles. Voltar a ter mínimo é mudar o
 * número aqui (os textos de "faltam X peças" voltam sozinhos).
 */
export const PEDIDO_MINIMO = 1;

/** Como a loja se apresenta, em poucas palavras. */
export const POSICIONAMENTO = 'Varejo e atacado';

/**
 * O argumento principal: o preço de atacado vale a partir de 1 peça. Serve ao
 * mesmo tempo pra quem compra pra si (preço de fábrica) e pra lojista, que
 * continua achando a loja quando procura "atacado".
 */
export const PRECO_DE_ATACADO = 'Preço de atacado a partir de 1 peça';

/**
 * O mesmo recado ao lado do preço, dito pra quem quer uma bolsa só: "preço de
 * atacado" ali fazia parecer que a compra não era pra ela.
 */
export const PRECO_DE_TODOS = 'Leve 1 ou quantas quiser, pelo mesmo preço';

/** Pro lojista: o mesmo preço, em qualquer quantidade, pra revender. */
export const PARA_LOJISTA = 'Lojista? Compre em quantidade para revenda, com nota fiscal';

/**
 * Frete grátis: pedido com peças a partir deste valor ganha a opção mais
 * barata dos Correios de graça (o SEDEX continua pago, pra quem tem pressa).
 */
export const FRETE_GRATIS_A_PARTIR = 500;

/**
 * A partir daqui a sacola mostra "Faltam R$ X pro frete grátis". Com uma bolsa
 * só, "Faltam R$ 460,01" era a primeira frase que a pessoa lia depois de tocar
 * em Comprar — parecia que ela estava fazendo pouco. Perto do valor, ajuda.
 */
export const AVISO_FRETE_GRATIS_A_PARTIR = 300;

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

const pecas = (n: number) => `${n} ${n === 1 ? 'peça' : 'peças'}`;

/** "a partir de 1 peça" — pra entrar no meio de uma frase. */
export const PEDIDO_MINIMO_FRASE = `a partir de ${pecas(PEDIDO_MINIMO)}`;

/** "A partir de 1 peça" — pro espaço curto do card. */
export const PEDIDO_MINIMO_CURTO = `A partir de ${pecas(PEDIDO_MINIMO)}`;

/** "1 peça", "3 peças": quantidade com o plural certo, pra e-mail e painel. */
export const contarPecas = pecas;

/**
 * Como se compra aqui, em uma frase inteira, pra e-mail e mensagem. Sai da
 * regra acima: se um dia voltar a ter mínimo, o texto muda junto.
 */
export const COMO_COMPRAR_FRASE =
  PEDIDO_MINIMO > 1
    ? `Pedido mínimo de ${pecas(PEDIDO_MINIMO)}, podendo misturar modelos e cores.`
    : 'Pode comprar uma bolsa só ou quantas quiser, misturando modelos e cores. O preço é o de atacado.';

/** Existe pedido mínimo de verdade (mais de 1 peça)? Os avisos de "faltam X" só aparecem aí. */
export const TEM_MINIMO = PEDIDO_MINIMO > 1;
