import { DESCONTO_PIX, FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO_FRASE } from './atacado';
import { LOJA_FISICA, STORE } from '@/lib/content/store';
import { COMPRA_NO_SITE } from '@/lib/contas/ligado';

/** "Dá pra ir aí?": quem conheceu o stand do Brás ainda procura por ele. */
const LOJA_E_RETIRADA = LOJA_FISICA
  ? {
      q: 'Posso retirar pessoalmente?',
      a: `Pode sim, no ${STORE.name}, ${STORE.unitText} (${STORE.street}, ${STORE.district}). Horário: ${STORE.hours.join(' · ')}. Avisamos quando o pedido estiver separado.`,
    }
  : {
      q: 'Vocês ainda têm loja no Brás?',
      a: 'Não. Nascemos no Brás e ficamos por lá mais de 25 anos. Desde 2027 vendemos só pela internet, com o mesmo preço de atacado: os pedidos saem de São Paulo e vão para todo o Brasil, com nota fiscal e rastreio. Por isso não temos mais retirada no local.',
    };

const FAQ_WHATS = [
  {
    q: 'Vocês vendem no varejo?',
    a: `Sim. Vendemos no varejo e no atacado, ${PEDIDO_MINIMO_FRASE}, e o preço é o mesmo: o de atacado vale pra todo mundo.`,
  },
  {
    q: 'Sou lojista. Como compro no atacado?',
    a: 'Do mesmo jeito, em qualquer quantidade, misturando modelos e cores. A tabela completa de atacado é enviada pelo WhatsApp.',
  },
  {
    q: 'Vocês entregam pra todo o Brasil?',
    a: 'Sim. Os pedidos seguem pelos Correios (PAC ou SEDEX). O frete é calculado pelo CEP na página de cada bolsa e na sacola, antes de fechar o pedido, e é grátis (opção mais barata dos Correios) em pedidos a partir de R$ 500.',
  },
  {
    q: 'Quais formas de pagamento aceitam?',
    a: 'Pix, cartão de crédito (até 6x sem juros), débito. Também aceitamos boleto a partir do segundo pedido com cadastro aprovado.',
  },
  LOJA_E_RETIRADA,
  {
    q: 'Tem política de troca?',
    a: 'Defeito de fabricação é trocado mediante envio de foto pelo WhatsApp (até 90 dias depois de receber, se comprou para uso próprio). Comprou para você? Pode desistir em até 7 dias depois de receber.',
  },
  {
    q: 'Vocês atendem por telefone ou só WhatsApp?',
    a: 'Atendimento principal é por WhatsApp pra registrar o pedido por escrito e mandar fotos extras. Se preferir falar por voz, marca uma chamada pelo próprio WhatsApp.',
  },
  {
    q: 'Vocês têm catálogo em PDF?',
    a: 'Sim. Mande mensagem pelo WhatsApp e a gente envia o PDF atualizado, com tabela de preço de atacado e disponibilidade.',
  },
] as const satisfies ReadonlyArray<{ q: string; a: string }>;

/** Com a compra pelo site ligada: as respostas seguem o checkout, os Termos e a política de trocas. */
const FAQ_SITE = [
  {
    q: 'Vocês vendem no varejo?',
    a: `Sim! Vendemos no varejo e no atacado, ${PEDIDO_MINIMO_FRASE}. E o preço é o mesmo pra todo mundo: o preço de atacado.`,
  },
  {
    q: 'Como eu compro?',
    a: `Aqui no site: coloque as peças na sacola (${PEDIDO_MINIMO_FRASE}), preencha seus dados, sem precisar criar senha na hora (CPF ou CNPJ só para a nota fiscal), e pague com Pix (${DESCONTO_PIX}% de desconto), cartão ou boleto pelo Mercado Pago. Você acompanha o pedido na sua conta.`,
  },
  {
    q: 'Sou lojista. Posso comprar no atacado para revender?',
    a: `Pode, e é o mesmo caminho: compre em qualquer quantidade, misturando modelos e cores, com nota fiscal (CPF ou CNPJ). Os preços do site já são os de atacado, e pedidos a partir de R$ ${FRETE_GRATIS_A_PARTIR} têm frete grátis.`,
  },
  {
    q: 'Vocês entregam pra todo o Brasil?',
    a: `Sim, para todo o Brasil, com seguro e rastreio, pelos Correios ou por outra transportadora: calcule pelo CEP na página da bolsa ou na sacola e escolha a opção mais barata ou a mais rápida. Pedidos a partir de R$ ${FRETE_GRATIS_A_PARTIR} em peças têm frete grátis.${LOJA_FISICA ? ' Se preferir, retire grátis na loja.' : ''}`,
  },
  {
    q: 'Em quanto tempo chega?',
    a: 'Postamos em até 24h úteis depois do pagamento aprovado. Daí em diante vale o prazo da entrega, que aparece junto do valor do frete (já contando a postagem), e o código de rastreio chega no seu e-mail assim que postamos.',
  },
  {
    q: 'É seguro comprar pelo site?',
    a: 'Sim. O pagamento é feito no Mercado Pago (os dados do cartão não passam pelo nosso site), toda compra sai com nota fiscal e você acompanha o pedido na sua conta. Somos a Uni Bolsas, nascida no Brás há mais de 25 anos.',
  },
  {
    q: 'Quais formas de pagamento aceitam?',
    a: 'No site: Pix, cartão de crédito ou boleto, pelo Mercado Pago. Os dados do cartão não passam pelo nosso site.',
  },
  LOJA_E_RETIRADA,
  {
    q: 'Tem política de troca?',
    a: 'Sim. Peça com defeito de fabricação é trocada: avise pelo WhatsApp, com o número do pedido e fotos (até 90 dias depois de receber, se comprou para uso próprio). E, se comprou para você, pode desistir em até 7 dias depois de receber. Os detalhes estão na página Trocas, no rodapé.',
  },
  {
    q: 'Vocês têm catálogo em PDF?',
    a: 'Sim. No rodapé, em "Catálogo em PDF", dá pra baixar ou mandar pra alguém.',
  },
] as const satisfies ReadonlyArray<{ q: string; a: string }>;

export const FAQ: ReadonlyArray<{ q: string; a: string }> = COMPRA_NO_SITE ? FAQ_SITE : FAQ_WHATS;

export type FaqItem = { q: string; a: string };
