import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { contasLiberadas } from '@/lib/contas/acesso';
import { clienteAtual } from '@/lib/contas/sessao';
import { Caixa } from '@/components/public/conta/Caixa';
import { DetalhePedido } from '@/components/public/conta/DetalhePedido';
import { PagarLink } from '@/components/public/checkout/PagarLink';
import { atualizarRastreio, lerEstado } from '@/lib/automacao/pedido';
import { linkParaPagar } from '@/lib/automacao/lembretes';
import { lerLink } from '@/lib/checkout/links';
import { situacaoDoLink, venceNoDia } from '@/lib/checkout/links-tipos';
import {
  buscarPagamento,
  formaDePagamento,
  mercadoPagoConfigurado,
  pagamentoPrincipal,
  pagamentosDoPedido,
  type Pagamento,
} from '@/lib/checkout/mercadopago';
import { fotosDosPedidos } from '@/lib/checkout/meus-pedidos';
import { REF_LINK } from '@/lib/checkout/tipos';
import { STORE } from '@/lib/content/store';
import { formatPriceBRL } from '@/lib/format';
import { waLink } from '@/lib/whatsapp';

const TITULO = 'Seu pedido na Uni Bolsas';
const RESUMO = 'Confira as peças e pague com Pix, cartão ou boleto.';

/** O cartão que aparece no WhatsApp quando a loja manda o link. */
export const metadata: Metadata = {
  title: TITULO,
  description: RESUMO,
  openGraph: { title: TITULO, description: RESUMO },
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

/**
 * Página do link de pagamento: a loja monta o pedido no painel (Links de
 * pagamento), manda o link e a cliente paga aqui, sem criar conta. Depois de
 * pago, a mesma página mostra o andamento.
 *
 * Abre pra quem tiver o link, então não mostra documento, endereço nem nota.
 */
export default async function PagarPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ payment_id?: string | string[]; outro?: string }>;
}) {
  if (!(await contasLiberadas())) notFound();
  const { ref } = await params;
  if (!REF_LINK.test(ref)) notFound();
  const link = await lerLink(ref);
  if (!link) notFound();
  const { payment_id: idBruto, outro } = await searchParams;
  const ajuda = waLink(`Olá! É sobre o meu pedido ${ref} (link de pagamento).`);
  const precisaDeAjuda = (
    <p className="uni-conta-pequeno">
      Precisa de ajuda?{' '}
      <a href={ajuda} target="_blank" rel="noopener noreferrer">
        Fale com a gente no WhatsApp
      </a>
    </p>
  );

  let pagamento: Pagamento | null = null;
  if (mercadoPagoConfigurado()) {
    try {
      const achados = await pagamentosDoPedido(ref);
      // Acabou de voltar do Mercado Pago: a busca deles demora alguns segundos
      // pra mostrar o pagamento novo, então ele é lido pelo número.
      const id = Array.isArray(idBruto) ? idBruto[0] : idBruto;
      if (id && !achados.some((p) => String(p.id) === id)) {
        const novo = await buscarPagamento(id);
        if (novo?.external_reference === ref) achados.push(novo);
      }
      pagamento = pagamentoPrincipal(achados);
    } catch (e) {
      console.error('[link] consulta falhou:', e instanceof Error ? e.message : e);
      return (
        <Caixa rotulo={`Pedido ${ref}`} titulo={<>Quase lá</>}>
          <div className="uni-conta-feito">
            <p>Não conseguimos consultar o pagamento agora. Atualize a página em instantes.</p>
            {precisaDeAjuda}
          </div>
        </Caixa>
      );
    }
  }
  const status = pagamento?.status;

  if (pagamento && (status === 'approved' || status === 'authorized')) {
    const bruto = await lerEstado(ref).catch(() => null);
    const andamento = bruto ? await atualizarRastreio(bruto) : null;
    return (
      <Caixa
        largo
        rotulo={`Pedido ${ref}`}
        titulo={<>Pedido confirmado</>}
        sub={`${formaDePagamento(pagamento)} aprovado · ${formatPriceBRL(pagamento.transaction_amount)}`}
      >
        <div className="uni-conta-feito">
          <p>
            Recebemos seu pagamento, obrigado! O comprovante e a nota fiscal vão para o seu e-mail.{' '}
            {link.entrega === 'retirada'
              ? `Avisamos quando as peças estiverem prontas para retirar no ${STORE.name}, ${STORE.unitText}.`
              : 'O código de rastreio também chega por lá e aparece aqui embaixo.'}
          </p>
          {precisaDeAjuda}
        </div>
        <DetalhePedido p={pagamento} andamento={andamento} fotos={await fotosDosPedidos([pagamento])} semDadosPessoais />
      </Caixa>
    );
  }

  if (status === 'refunded' || status === 'charged_back' || status === 'in_mediation') {
    return (
      <Caixa rotulo={`Pedido ${ref}`} titulo={<>{status === 'in_mediation' ? 'Pagamento em disputa' : 'Pedido cancelado'}</>}>
        <div className="uni-conta-feito">
          <p>
            {status === 'in_mediation'
              ? 'O Mercado Pago está analisando este pagamento.'
              : 'O valor foi devolvido pelo Mercado Pago. No Pix, volta em minutos; no cartão, aparece na fatura em até 2 ciclos.'}
          </p>
          {precisaDeAjuda}
        </div>
      </Caixa>
    );
  }

  const situacao = situacaoDoLink(link);
  const esperando = pagamento && (status === 'in_process' || status === 'pending') ? pagamento : null;
  if (esperando && (status === 'in_process' || outro !== '1' || situacao !== 'aberto')) {
    const abrir = linkParaPagar(esperando);
    const boleto = esperando.payment_type_id === 'ticket';
    return (
      <Caixa
        largo
        rotulo={`Pedido ${ref}`}
        titulo={<>{status === 'in_process' ? 'Pagamento em análise' : 'Aguardando pagamento'}</>}
        sub={`${formaDePagamento(esperando)} · ${formatPriceBRL(esperando.transaction_amount)}`}
      >
        <div className="uni-conta-feito">
          <p>
            {status === 'in_process'
              ? 'O Mercado Pago está conferindo o pagamento. Assim que aprovar, avisamos por e-mail e começamos a separar.'
              : boleto
                ? 'Assim que o boleto compensar (até 2 dias úteis), seu pedido entra em separação.'
                : 'Assim que o pagamento cair, seu pedido entra em separação. Avisamos por e-mail.'}
          </p>
          {status === 'pending' && abrir && (
            <a className="uni-conta-btn" href={abrir} target="_blank" rel="noopener noreferrer">
              {boleto ? 'Ver o boleto' : 'Abrir o Pix'}
            </a>
          )}
          {status === 'pending' && situacao === 'aberto' && (
            <a className="uni-conta-btn is-linha" href={`/pagar/${ref}?outro=1`}>
              Pagar de outro jeito
            </a>
          )}
          {precisaDeAjuda}
        </div>
        <DetalhePedido p={esperando} andamento={null} fotos={await fotosDosPedidos([esperando])} semDadosPessoais />
      </Caixa>
    );
  }

  if (situacao !== 'aberto') {
    return (
      <Caixa rotulo={`Pedido ${ref}`} titulo={<>Este link não vale mais</>}>
        <div className="uni-conta-feito">
          <p>
            {situacao === 'cancelado' ? 'A loja cancelou este link.' : `Ele valia até ${venceNoDia(link)}.`} Nada foi cobrado. Se ainda quiser as
            peças, peça um link novo.
          </p>
          <a className="uni-conta-btn" href={ajuda} target="_blank" rel="noopener noreferrer">
            Pedir um link novo no WhatsApp
          </a>
          <Link className="uni-conta-btn is-linha" href="/#catalogo">
            Ver o catálogo
          </Link>
        </div>
      </Caixa>
    );
  }

  const cliente = await clienteAtual().catch(() => null);
  const primeiroNome = link.nome.trim().split(/\s+/)[0];
  return (
    <Caixa
      largo
      checkout
      compra
      rotulo={`Pedido ${ref}`}
      titulo={<>{primeiroNome ? `Olá, ${primeiroNome}!` : 'Seu pedido'}</>}
      sub="Confira as peças, preencha seus dados e pague com Pix, cartão ou boleto."
    >
      {status === 'rejected' && (
        <p className="uni-conta-aviso is-erro" role="alert" style={{ marginBottom: 22 }}>
          O pagamento foi recusado e nada foi cobrado. Você pode tentar de novo, com outra forma de pagamento se preferir.
        </p>
      )}
      {esperando && (
        <p className="uni-conta-aviso" style={{ marginBottom: 22 }}>
          Você já gerou um {formaDePagamento(esperando)} para este pedido. Pague só um dos dois.
        </p>
      )}
      <PagarLink
        refPedido={ref}
        itens={link.itens}
        entrega={link.entrega}
        frete={link.frete}
        vence={venceNoDia(link)}
        ajuda={ajuda}
        inicial={{ ...cliente?.perfil, email: cliente?.email }}
      />
    </Caixa>
  );
}
