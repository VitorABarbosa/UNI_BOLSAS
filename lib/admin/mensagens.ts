import type { EstadoPedido } from '@/lib/automacao/pedido';
import { linkDeRastreio } from '@/lib/automacao/rastreio-link';
import type { Pagamento } from '@/lib/checkout/mercadopago';
import { PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';
import { STORE } from '@/lib/content/store';
import { SITE_URL } from '@/lib/seo';
import { diaCurto, prazosDoPedido } from '@/lib/admin/prazos';

/**
 * Mensagens prontas pra mandar no WhatsApp da cliente, montadas com os dados
 * do pedido dela (nome, código, rastreio, prazos). A primeira é a da etapa em
 * que o pedido está; as outras ficam à mão.
 */

export type MensagemWhats = { id: string; titulo: string; texto: string };

const ehCorreios = (codigo: string) => /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(codigo);

export function mensagensDoPedido(p: Pagamento, e: EstadoPedido | null): MensagemWhats[] {
  const m = p.metadata ?? {};
  const ref = p.external_reference ?? '';
  const nome = String(m.cliente_nome ?? '').trim().split(/\s+/)[0];
  const oi = nome ? `Oi, ${nome}! Tudo bem?` : 'Oi! Tudo bem?';
  const linkPedido = `${SITE_URL}/pedido/${ref}`;
  const retirada = m.entrega === 'retirada';
  const { despacharAte, chegaAte } = prazosDoPedido(p);
  const codigos = e?.rastreio ?? [];
  // No link de pagamento, `frete` é só "Frete combinado": não é nome de serviço.
  const servicoEnvio = (e?.etiqueta?.servico || (m.link ? '' : m.frete) || '').split(' · ')[0];
  const lista: MensagemWhats[] = [];

  // Rastreio: a que ensina a acompanhar, com o código certo.
  if (!retirada && codigos.length) {
    const principal = codigos[0]!;
    const servico = `${e?.etiqueta?.servico ?? ''} ${m.frete ?? ''}`;
    const correios = ehCorreios(principal) && !/jadlog|imile|loggi|j&t|jet|azul|latam|buslog|kangu/i.test(servico);
    const passos = correios
      ? [
          `1. Toque neste link: ${linkDeRastreio(principal)}`,
          `2. Se pedir o código, cole este: *${principal}*`,
          '3. Também dá pra ver no app ou no site dos Correios (rastreamento.correios.com.br), colando o mesmo código.',
        ]
      : [`1. Toque neste link: ${linkDeRastreio(principal)}`, `2. Se pedir o código, cole este: *${principal}*`];
    lista.push({
      id: 'rastreio',
      titulo: 'Como rastrear (com o código dela)',
      texto: [
        `${oi} Aqui é da Uni Bolsas 👜`,
        `Seu pedido *${ref}* já foi postado${servicoEnvio ? ` (${servicoEnvio})` : ''}!`,
        '',
        `📦 Código de rastreio: *${codigos.join(' / ')}*`,
        '',
        'Para acompanhar:',
        ...passos,
        '',
        'A primeira atualização pode levar algumas horas depois da postagem.',
        ...(chegaAte ? [`Previsão de entrega: até ${diaCurto(chegaAte)}.`] : []),
        `Você também acompanha tudo pelo site: ${linkPedido}`,
        '',
        'Qualquer dúvida, é só chamar aqui 😊',
      ].join('\n'),
    });
  }

  // Retirada pronta.
  if (retirada && e?.prontoEm && !e.retiradoEm) {
    lista.push({
      id: 'retirar',
      titulo: 'Pronto para retirar',
      texto: [
        `${oi} Aqui é da Uni Bolsas 👜`,
        `Seu pedido *${ref}* está separado e esperando você!`,
        '',
        `📍 ${STORE.name} · ${STORE.unit}`,
        `${STORE.street} · ${STORE.district}`,
        `🕐 ${STORE.hours.join(' · ')}`,
        '',
        'Na retirada, é só informar o número do pedido.',
      ].join('\n'),
    });
  }

  // Pago, ainda separando.
  if (!e?.postadoEm && !e?.prontoEm && !e?.cancelado) {
    lista.push({
      id: 'separando',
      titulo: 'Pedido recebido, estamos separando',
      texto: [
        `${oi} Aqui é da Uni Bolsas 👜`,
        `Recebemos o seu pedido *${ref}* e o pagamento já foi confirmado. Obrigado!`,
        '',
        retirada
          ? `Vamos separar suas peças e te avisamos aqui quando estiverem prontas para retirar (previsão: ${diaCurto(despacharAte)}).`
          : `Estamos separando suas peças e postamos até ${diaCurto(despacharAte)}. Assim que postar, mando o código de rastreio aqui e no seu e-mail.`,
        '',
        `Acompanhe pelo site: ${linkPedido}`,
      ].join('\n'),
    });
  }

  // Nota fiscal.
  if (e?.nota?.danfe) {
    lista.push({
      id: 'nota',
      titulo: 'Nota fiscal',
      texto: [
        `${oi} Aqui é da Uni Bolsas.`,
        `A nota fiscal do seu pedido *${ref}* (NF-e nº ${e.nota.numero}) já está disponível:`,
        e.nota.danfe,
        '',
        'Ela também foi para o seu e-mail.',
      ].join('\n'),
    });
  }

  // Entregue: pós-venda.
  if (e?.entregueEm || e?.retiradoEm) {
    lista.push({
      id: 'pos-venda',
      titulo: 'Pós-venda (depois da entrega)',
      texto: [
        `${oi} Aqui é da Uni Bolsas 👜`,
        `Vimos que o seu pedido *${ref}* chegou. Deu tudo certo com as peças?`,
        '',
        `Quando quiser repor, as novidades estão em ${SITE_URL} (preço de atacado ${PEDIDO_MINIMO_FRASE}, pode misturar modelos).`,
        'Obrigado pela compra! 💛',
      ].join('\n'),
    });
  }

  // Já entregue: a de pós-venda vem primeiro.
  if (e?.entregueEm || e?.retiradoEm) lista.sort((a, b) => Number(b.id === 'pos-venda') - Number(a.id === 'pos-venda'));
  return lista;
}
