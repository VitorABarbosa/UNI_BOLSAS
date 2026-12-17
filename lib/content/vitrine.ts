import { COMPRA_NO_SITE } from '@/lib/contas/ligado';
import { PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';

/**
 * Os textos que o Google mostra (título e descrição) e as palavras de busca.
 * A loja vende no varejo e no atacado com o mesmo preço: os textos falam com
 * quem compra uma bolsa pra si ("preço de atacado a partir de 1 peça") e
 * mantêm "atacado", "revenda" e "fornecedor", que é o que a lojista digita.
 */

export const TITULO_INICIO = COMPRA_NO_SITE
  ? 'Uni Bolsas — Bolsas no varejo e atacado · Preço de atacado direto do Brás'
  : 'Uni Bolsas — Bolsas no varejo e atacado · Brás SP';

export const DESCRICAO_INICIO = COMPRA_NO_SITE
  ? `Bolsas, mochilas e malas com preço de atacado ${PEDIDO_MINIMO_FRASE}, direto do Brás (SP). Varejo e atacado para lojistas e revenda: Pix, cartão ou boleto, envio para todo o Brasil com nota fiscal.`
  : `Bolsas, mochilas e malas no varejo e atacado, ${PEDIDO_MINIMO_FRASE}, direto do nosso stand no Shopping 900, Brás · São Paulo. Pedido pelo WhatsApp.`;

/** Termos de busca (o Google quase não usa, mas outros buscadores e lojas de app sim). */
export const PALAVRAS_CHAVE = [
  'bolsas femininas',
  'comprar bolsa online',
  'bolsas baratas',
  'bolsas preço de atacado',
  'bolsas varejo e atacado',
  'bolsas no atacado',
  'bolsas atacado online',
  'comprar bolsas no atacado',
  'bolsas atacado Brás',
  'bolsas femininas atacado',
  'mochilas atacado',
  'malas atacado',
  'fornecedor de bolsas',
  'bolsas para revenda',
  'atacado de bolsas São Paulo',
  'loja de bolsas atacado com envio para todo o Brasil',
];

export const tituloPeca = (nome: string) =>
  `${nome} — varejo e atacado · Uni Bolsas`;

export const descricaoPecaPadrao = (nome: string) =>
  COMPRA_NO_SITE
    ? `Compre ${nome} com preço de atacado, ${PEDIDO_MINIMO_FRASE}: varejo e atacado para revenda, Pix, cartão ou boleto, envio para todo o Brasil com nota fiscal.`
    : `${nome} no varejo e atacado, ${PEDIDO_MINIMO_FRASE}, direto do Brás.`;
