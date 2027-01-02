import { ehCpf, recusaPorInscricao, rotuloDocumento, SEM_IE } from '@/lib/contas/regras';
import Image from 'next/image';
import { Suspense } from 'react';
import { EmailsDaCliente } from '@/components/admin/EmailsDaCliente';
import { MensagensWhats } from '@/components/admin/MensagensWhats';
import { mensagensDoPedido } from '@/lib/admin/mensagens';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { BotaoImprimir, PedidoAcoes } from '@/components/admin/PedidoAcoes';
import { CancelarNota } from '@/components/admin/CancelarNota';
import { CancelarPedido } from '@/components/admin/CancelarPedido';
import { ComprarEtiqueta } from '@/components/admin/ComprarEtiqueta';
import { InscricaoEstadual } from '@/components/admin/InscricaoEstadual';
import { formaDePagamento, pagamentosDoPedido, pecasDoPagamento, statusEmPortugues, type Pagamento } from '@/lib/checkout/mercadopago';
import { REF_PEDIDO } from '@/lib/checkout/tipos';
import { fotoDaPeca, fotosDosPedidos } from '@/lib/checkout/meus-pedidos';
import { atualizarRastreio, impedeEtiqueta, lerEstado, type EstadoPedido } from '@/lib/automacao/pedido';
import { precosPorCaixa } from '@/lib/automacao/caixa-envio';
import { melhorEnvioConfigurado } from '@/lib/frete/melhorenvio';
import { resumoCaixas } from '@/lib/frete/caixas';
import { linkDeRastreio } from '@/lib/automacao/rastreio-link';
import { erroDeConfiguracao, FILAS, filaDo, whatsDaCliente } from '@/lib/admin/pedidos';
import { recebimento } from '@/lib/admin/painel';
import { botao, COR_FILA, Selo } from '@/components/admin/ui';
import { dinheiro } from '@/lib/format';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { PrazoDoPedido } from '@/components/admin/PrazoDoPedido';

export const metadata = { title: 'Pedido · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const PESO: Record<string, number> = { approved: 5, authorized: 4, in_process: 3, pending: 3, in_mediation: 2, refunded: 2, charged_back: 2, rejected: 1, cancelled: 1 };

function Bloco({ titulo, children, className = '' }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm md:p-5 ${className}`}>
      <h2 className="mb-2.5 text-[15px] font-semibold text-ink">{titulo}</h2>
      {children}
    </section>
  );
}

/** O quadro da etiqueta já com os preços; o resto da página não espera por ele. */
async function QuadroDaEtiqueta({ refPedido, pagamento, estado }: { refPedido: string; pagamento: Pagamento; estado: EstadoPedido | null }) {
  const inicio = await precosPorCaixa(pagamento, estado).catch((err: unknown) => (err instanceof Error ? err.message : 'Não deu certo.'));
  return typeof inicio === 'string' ? <ComprarEtiqueta refPedido={refPedido} inicio={null} erro={inicio} /> : <ComprarEtiqueta refPedido={refPedido} inicio={inicio} />;
}

export default async function PedidoAdminPage({ params }: { params: Promise<{ ref: string }> }) {
  const { user } = await requireAdmin();
  const { ref } = await params;
  if (!REF_PEDIDO.test(ref)) notFound();

  let pagamentos: Pagamento[] = [];
  try {
    pagamentos = await pagamentosDoPedido(ref);
  } catch (e) {
    console.error('[admin/pedido]', e instanceof Error ? e.message : e);
  }
  const p = [...pagamentos].sort((a, b) => (PESO[b.status] ?? 0) - (PESO[a.status] ?? 0))[0];
  if (!p) {
    return (
      <AdminShell user={{ email: user.email ?? '' }} title={`Pedido ${ref}`}>
        <div className="p-6 text-sm">
          Não encontramos pagamento para este pedido (ou o Mercado Pago não respondeu).{' '}
          <Link className="underline" href="/admin/pedidos">
            Voltar aos pedidos
          </Link>
        </div>
      </AdminShell>
    );
  }

  const m = p.metadata ?? {};
  const pago = p.status === 'approved' || p.status === 'authorized';
  const bruto = pago || p.status === 'refunded' ? await lerEstado(ref).catch(() => null) : null;
  const e = bruto ? await atualizarRastreio(bruto) : null;
  const fila = FILAS.find((f) => f.id === filaDo(p, e))!;
  const recebido = recebimento({ ref, pagamento: p, estado: e, fila: fila.id });
  const pecas = pecasDoPagamento(p);
  const totalPecas = pecas.reduce((s, i) => s + Number(i.quantity), 0);
  const subtotal = pecas.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0);
  const fotos = await fotosDosPedidos([p]).catch(() => new Map<string, string>());
  const retirada = m.entrega === 'retirada';
  const whats = whatsDaCliente(m.telefone, `Olá, ${String(m.cliente_nome ?? '').split(' ')[0] || 'tudo bem'}! Aqui é da Uni Bolsas, sobre o seu pedido ${ref}.`);

  // A inscrição que vale: a corrigida pela loja ou a que a cliente informou.
  const ie = e?.ie || m.nf_ie || '';
  const recusada = pago && !e?.cancelado && !e?.nota && e?.erro?.etapa === 'nota' && /rejeitada|recusou a nota/i.test(e.erro.mensagem);
  const pedirInscricao = recusada && !ehCpf(m.cnpj) && (!ie || recusaPorInscricao(e!.erro!.mensagem));

  const escolheCaixa = melhorEnvioConfigurado() && impedeEtiqueta(p, e) === '';

  const etapas: { feito: boolean; titulo: string; quando?: string }[] = [
    { feito: true, titulo: 'Pedido feito', quando: dataHora.format(new Date(p.date_created)) },
    { feito: pago, titulo: pago ? `Pago · ${formaDePagamento(p)}` : statusEmPortugues(p.status), quando: p.date_approved ? dataHora.format(new Date(p.date_approved)) : undefined },
    {
      feito: !!e?.nota && !e.nota.cancelada,
      titulo: e?.nota ? `Nota fiscal nº ${e.nota.numero}${e.nota.cancelada ? ' (CANCELADA)' : ''}` : 'Nota fiscal',
      quando: e?.nota?.cancelada ? `cancelada em ${dataHora.format(new Date(e.nota.cancelada))}` : undefined,
    },
    ...(retirada
      ? [
          { feito: !!e?.prontoEm, titulo: 'Pronto para retirar (cliente avisada)', quando: e?.prontoEm ? dataHora.format(new Date(e.prontoEm)) : undefined },
          { feito: !!e?.retiradoEm, titulo: 'Retirado', quando: e?.retiradoEm ? dataHora.format(new Date(e.retiradoEm)) : undefined },
        ]
      : [
          // Link de pagamento: o frete foi combinado por fora, não há etiqueta automática.
          ...(m.link ? [] : [{ feito: !!e?.etiqueta, titulo: 'Etiqueta', quando: e?.etiqueta ? dataHora.format(new Date(e.etiqueta.em)) : undefined }]),
          { feito: !!e?.postadoEm, titulo: 'Postado', quando: e?.postadoEm ? dataHora.format(new Date(e.postadoEm)) : undefined },
          { feito: !!e?.entregueEm, titulo: 'Entregue', quando: e?.entregueEm ? dataHora.format(new Date(e.entregueEm)) : undefined },
        ]),
  ];

  return (
    <AdminShell
      user={{ email: user.email ?? '' }}
      title={`Pedido ${ref}`}
      actions={
        <span className="flex gap-2 print:hidden">
          <Link href="/admin/pedidos" className={botao.secundario}>
            Voltar aos pedidos
          </Link>
          {pago && <BotaoImprimir>Imprimir separação</BotaoImprimir>}
        </span>
      }
    >
      <div className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xl font-semibold">{m.empresa || m.cliente_nome}</span>
          <Selo cor={COR_FILA[fila.id]}>{pago ? fila.selo : statusEmPortugues(p.status)}</Selo>
          {!!m.link && <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">Link de pagamento</span>}
          <span className="text-sm text-stone-500">{fila.dica}</span>
        </div>

        {(e?.cancelado || p.status === 'refunded') && (
          <p className="rounded-md border border-stone-300 bg-stone-100 p-3 text-sm">
            Pedido cancelado{e?.cancelado ? ` em ${dataHora.format(new Date(e.cancelado.em))} · ${dinheiro(e.cancelado.valor)} devolvido · motivo: ${e.cancelado.motivo}` : ' (valor devolvido pelo Mercado Pago)'}.
          </p>
        )}

        {e?.erro && !e.cancelado && (
          <p className={`rounded-md border p-3 text-sm print:hidden ${erroDeConfiguracao(e) ? 'border-stone-300 bg-stone-50 text-stone-700' : 'border-red-300 bg-red-50 text-red-800'}`}>
            {erroDeConfiguracao(e) ? 'ℹ ' : '⚠ '}
            {e.erro.mensagem}
            {erroDeConfiguracao(e) && !retirada ? ' Enquanto isso, você pode enviar por fora e informar o código de rastreio abaixo.' : ''}
          </p>
        )}

        {pedirInscricao && (
          <InscricaoEstadual
            refPedido={ref}
            cnpj={m.cnpj ?? ''}
            atual={ie}
            temEnvio={m.entrega === 'envio' && !m.link}
            whats={whatsDaCliente(
              m.telefone,
              `Olá, ${String(m.cliente_nome ?? '').split(' ')[0] || 'tudo bem'}! Aqui é da Uni Bolsas. Seu pedido ${ref} está pago. Para emitir a nota fiscal, preciso da Inscrição Estadual da empresa (CNPJ ${m.cnpj}). Pode me mandar o número, por favor?`,
            )}
          />
        )}

        {escolheCaixa && (
          <Bloco titulo="Comprar a etiqueta" className="print:hidden">
            <Suspense fallback={<p className="text-stone-500">Vendo o preço de cada caixa…</p>}>
              <QuadroDaEtiqueta refPedido={ref} pagamento={p} estado={e} />
            </Suspense>
          </Bloco>
        )}

        {pago && (
          <Bloco titulo="O que fazer" className="print:hidden">
            <PedidoAcoes
              refPedido={ref}
              s={{
                entrega: retirada ? 'retirada' : 'envio',
                temEtiqueta: !!e?.etiqueta,
                temErro: !!e?.erro || !e,
                escolheCaixa,
                postado: !!e?.postadoEm,
                entregue: !!e?.entregueEm,
                pronto: !!e?.prontoEm,
                retirado: !!e?.retiradoEm,
              }}
            />
          </Bloco>
        )}

        {/* No celular, uma coluna na ordem do que importa; no computador, o pedido à esquerda e o resumo à direita. */}
        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-3">
          <div className="contents lg:col-span-2 lg:block lg:space-y-4">
            <Bloco titulo={`Peças para separar · ${totalPecas}`} className="order-1">
              <ul className="divide-y">
                {pecas.map((i, k) => {
                  const [nome, ...resto] = i.title.split(' · ');
                  const foto = fotoDaPeca(fotos, i);
                  return (
                    <li key={k} className="flex items-center gap-3 py-2">
                      <span className="hidden h-5 w-5 shrink-0 border-2 border-stone-500 print:inline-block" aria-hidden="true" />
                      <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded border bg-stone-100">
                        {foto && <Image src={publicImageUrl(foto)} alt="" fill sizes="48px" className="object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-medium leading-snug">{nome}</span>
                        <span className="block text-xs text-stone-500">{resto.join(' · ')}</span>
                      </span>
                      <span className="text-lg font-semibold">{Number(i.quantity)}×</span>
                      <span className="w-20 shrink-0 text-right tabular-nums text-stone-600 md:w-24">{dinheiro(Number(i.unit_price) * Number(i.quantity))}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 space-y-1 border-t pt-3">
                <div className="flex justify-between">
                  <span>Peças{Number(m.desconto_pix) > 0 ? ` (já com ${m.desconto_pix}% do Pix)` : ''}</span>
                  <span>{dinheiro(subtotal)}</span>
                </div>
                {Number(m.desconto_pix_valor) > 0 && (
                  <div className="flex justify-between text-green-800">
                    <span>Desconto no Pix ({m.desconto_pix}%)</span>
                    <span>− {dinheiro(Number(m.desconto_pix_valor))}</span>
                  </div>
                )}
                {Number(m.frete_valor) > 0 && (
                  <div className="flex justify-between">
                    <span>{m.link ? m.frete : `Frete · ${m.frete}`}</span>
                    <span>{dinheiro(Number(m.frete_valor))}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-semibold">
                  <span>Total</span>
                  <span>{dinheiro(p.transaction_amount)}</span>
                </div>
              </div>
            </Bloco>

            {pago && !e?.cancelado && (
              <Bloco titulo="Mensagem para o WhatsApp da cliente" className="order-4 print:hidden">
                <MensagensWhats
                  mensagens={mensagensDoPedido(p, e).map((x) => ({ ...x, whats: whatsDaCliente(m.telefone, x.texto) }))}
                />
              </Bloco>
            )}

            <Bloco titulo="E-mails para a cliente" className="order-6 print:hidden">
              <Suspense fallback={<p className="text-stone-500">Carregando os e-mails…</p>}>
                <EmailsDaCliente refPedido={ref} emailCliente={m.cliente_email} />
              </Suspense>
            </Bloco>
          </div>
          <div className="contents lg:block lg:space-y-4">
            <Bloco titulo="Andamento" className="order-2">
              <ol className="space-y-2">
                {etapas.map((t) => (
                  <li key={t.titulo} className="flex gap-2">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${t.feito ? 'bg-green-700 text-white' : 'border border-stone-300'}`}>
                      {t.feito ? '✓' : ''}
                    </span>
                    <span>
                      <span className={t.feito ? 'font-medium' : 'text-stone-500'}>{t.titulo}</span>
                      {t.quando && <span className="block text-xs text-stone-500">{t.quando}</span>}
                    </span>
                  </li>
                ))}
              </ol>
              {(e?.nota || e?.rastreio?.length) && (
                <div className="mt-3 space-y-1 border-t pt-3 text-xs">
                  {e?.nota?.danfe && (
                    <a className="block underline" href={e.nota.danfe} target="_blank" rel="noopener noreferrer">
                      Ver nota (PDF)
                    </a>
                  )}
                  {e?.nota?.xml && (
                    <a className="block underline" href={e.nota.xml}>
                      Baixar XML
                    </a>
                  )}
                  {e?.nota && <div className="break-all font-mono text-stone-500">{e.nota.chave}</div>}
                  {e?.nota?.provedor === 'focus' && (
                    <div className="pt-1 print:hidden">
                      <CancelarNota refPedido={ref} cancelada={!!e.nota.cancelada} />
                    </div>
                  )}
                  {e?.rastreio?.map((c) => (
                    <a key={c} className="block underline" href={linkDeRastreio(c)} target="_blank" rel="noopener noreferrer">
                      Rastreio {c}
                    </a>
                  ))}
                </div>
              )}
            </Bloco>

            <Bloco titulo="Entrega" className="order-3">
              {pago && !e?.cancelado && <PrazoDoPedido pagamento={p} estado={e} />}
              {retirada ? (
                <div>Retirada na loja</div>
              ) : (
                <>
                  <div className="font-medium">{m.frete || 'Envio'}</div>
                  {e?.etiqueta?.agencia && (
                    <div className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-amber-900">
                      <span className="font-medium">Levar a caixa em:</span> {e.etiqueta.agencia}
                      <Link href="/admin/integracoes#agencias" className="ml-2 text-xs underline print:hidden">
                        trocar a agência padrão
                      </Link>
                    </div>
                  )}
                  <div className="mt-1">{m.endereco}</div>
                  {(e?.caixa || m.caixas) && <div className="mt-1 text-stone-500">Caixas: {e?.caixa ? resumoCaixas(e.caixa.volumes) : m.caixas}</div>}
                </>
              )}
            </Bloco>

            <Bloco titulo="Cliente" className="order-5">
              {m.empresa && <div className="font-medium">{m.empresa}</div>}
              <div>{rotuloDocumento(m.cnpj)} {m.cnpj}</div>
              {!ehCpf(m.cnpj) && ie && <div>{ie === SEM_IE ? 'Sem Inscrição Estadual' : `Inscrição Estadual ${ie}`}</div>}
              <div>{m.cliente_nome}</div>
              <div>{m.telefone}</div>
              <div className="break-all">{m.cliente_email}</div>
              <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                {whats && (
                  <a href={whats} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-600 px-3 py-2 text-xs font-medium text-white">
                    WhatsApp
                  </a>
                )}
                {m.cliente_email && (
                  <a href={`mailto:${m.cliente_email}?subject=${encodeURIComponent(`Pedido ${ref} · Uni Bolsas`)}`} className="rounded-md border px-3 py-2 text-xs">
                    E-mail
                  </a>
                )}
                {m.cliente_email && (
                  <Link href={`/admin/pedidos?aba=todos&q=${encodeURIComponent(m.cliente_email)}`} className="rounded-md border px-3 py-2 text-xs">
                    Outros pedidos
                  </Link>
                )}
              </div>
            </Bloco>

            <Bloco titulo="Pagamento" className="order-7">
              <div>
                {statusEmPortugues(p.status)} · {formaDePagamento(p)}
              </div>
              <div className="text-stone-500">Mercado Pago nº {p.id}</div>
              {pago && (
                <div className="mt-2.5 space-y-1 border-t border-stone-100 pt-2.5 tabular-nums">
                  <div className="flex justify-between text-stone-600">
                    <span>Taxas do Mercado Pago</span>
                    <span>− {dinheiro(recebido.taxa)}</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Você recebe</span>
                    <span>{dinheiro(recebido.liquido)}</span>
                  </div>
                  {recebido.liberaEm && (
                    <div className="text-xs text-stone-500">
                      {recebido.liberado ? 'Já caiu na conta' : `Cai em ${recebido.liberaEm.split('-').reverse().join('/')}`}
                    </div>
                  )}
                </div>
              )}
              {pagamentos.length > 1 && <div className="mt-1 text-xs text-stone-500">{pagamentos.length - 1} tentativa(s) anterior(es) de pagamento.</div>}
            </Bloco>

            {pago && !e?.cancelado && (
              <Bloco titulo="Cancelar" className="order-8 print:hidden">
                <CancelarPedido refPedido={ref} valor={dinheiro(p.transaction_amount)} />
              </Bloco>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
