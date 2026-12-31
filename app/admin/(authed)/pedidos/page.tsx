import Link from 'next/link';
import { ClipboardList, FileDown, Link2 } from 'lucide-react';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { FiltrosPedidos } from '@/components/admin/pedidos/FiltrosPedidos';
import { ListaPedidos, type PedidoNaLista } from '@/components/admin/pedidos/ListaPedidos';
import { botao } from '@/components/admin/ui';
import { ultimaChecagem } from '@/lib/automacao/checagem';
import { formaDePagamento, pecasDoPagamento, statusEmPortugues } from '@/lib/checkout/mercadopago';
import { fotoDaPeca, fotosDosPedidos } from '@/lib/checkout/meus-pedidos';
import { DENTRO_DE_FAZER, filtrar, FORMAS, urlDosPedidos, type Aba, type FiltroPedidos } from '@/lib/admin/filtro-pedidos';
import { FILA_POR_ID, pendencias, prazoDe, quemComprou, vendido } from '@/lib/admin/painel';
import { carregarPedidos, erroDeConfiguracao, whatsDaCliente, type Fila, type PedidoAdmin } from '@/lib/admin/pedidos';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Pedidos · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/**
 * Os pedidos do site, separados pelo que a loja precisa fazer. A fonte é o
 * Mercado Pago (cada pagamento leva o código do pedido e os dados da
 * cliente) mais o andamento salvo de cada pedido.
 */
export default async function PedidosPage({ searchParams }: { searchParams: Promise<FiltroPedidos & { bling?: string }> }) {
  const { user } = await requireAdmin();
  const { bling, ...f } = await searchParams;
  const [{ pedidos, erro }, checagem] = await Promise.all([carregarPedidos(), ultimaChecagem()]);
  const { aba, lista } = filtrar(pedidos, f);
  const q = (f.q ?? '').trim();
  const p = pendencias(pedidos);
  const n = (x: Fila) => pedidos.filter((y) => y.fila === x).length;

  const emFazer = aba === 'fazer' || DENTRO_DE_FAZER.includes(aba as Fila);
  const abas: { id: Aba; nome: string; n: number }[] = [
    { id: 'todos', nome: 'Todos', n: pedidos.length },
    { id: 'aguardando', nome: 'Falta pagar', n: p.aguardando },
    { id: 'fazer', nome: 'A enviar', n: p.fazer },
    { id: 'transito', nome: 'A caminho', n: p.transito },
    { id: 'concluido', nome: 'Concluídos', n: n('concluido') },
    { id: 'cancelado', nome: 'Cancelados', n: n('cancelado') },
  ];
  const etapas: { nome: string; n: number; href: string; aqui: boolean; tom?: string }[] = [
    { nome: 'Tudo', n: p.fazer, href: urlDosPedidos(f, { aba: 'fazer', prazo: '' }), aqui: aba === 'fazer' && !f.prazo },
    { nome: 'Separar', n: p.separar, href: urlDosPedidos(f, { aba: 'separar', prazo: '' }), aqui: aba === 'separar' },
    { nome: 'Postar', n: p.postar, href: urlDosPedidos(f, { aba: 'postar', prazo: '' }), aqui: aba === 'postar' },
    { nome: 'Com problema', n: p.problema, href: urlDosPedidos(f, { aba: 'problema', prazo: '' }), aqui: aba === 'problema', tom: 'erro' },
    { nome: 'Atrasados', n: p.atrasados, href: urlDosPedidos(f, { aba: 'fazer', prazo: 'atrasado' }), aqui: f.prazo === 'atrasado', tom: 'erro' },
    { nome: 'Postar hoje', n: p.hoje, href: urlDosPedidos(f, { aba: 'fazer', prazo: 'hoje' }), aqui: f.prazo === 'hoje' },
    { nome: 'Esperando retirada', n: p.retirar, href: urlDosPedidos(f, { aba: 'retirar', prazo: '' }), aqui: aba === 'retirar' },
  ].filter((e, i) => i === 0 || e.n > 0 || e.aqui);

  const fotos = await fotosDosPedidos(lista.map((x) => x.pagamento)).catch(() => new Map<string, string>());
  const filtrado = !!(q || f.dias || f.forma || f.prazo);

  return (
    <AdminShell
      user={{ email: user.email ?? '' }}
      title="Pedidos"
      actions={
        <>
          <Link href="/admin/links" className={cn(botao.secundario, 'shrink-0')}>
            <Link2 className="h-4 w-4" /> Link de pagamento
          </Link>
          <a href={urlDosPedidos({ ...f, aba }, {}, '/admin/pedidos/exportar')} className={cn(botao.secundario, 'shrink-0')}>
            <FileDown className="h-4 w-4" /> Planilha
          </a>
          <Link href="/admin/pedidos/separacao" className={cn(botao.principal, 'shrink-0')}>
            <ClipboardList className="h-4 w-4" /> Lista de separação
          </Link>
        </>
      }
    >
      <div className="space-y-3 p-3 md:space-y-4 md:p-6">
        {bling && (
          <p className="rounded-xl bg-white p-3 text-sm ring-1 ring-black/[0.06]">
            O Bling agora fica em{' '}
            <Link className="underline" href={`/admin/integracoes?bling=${encodeURIComponent(bling)}`}>
              Integrações
            </Link>
            .
          </p>
        )}
        {erro && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-300">{erro}</p>}

        <div className="rounded-xl bg-white ring-1 ring-black/[0.06]">
          <nav className="flex overflow-x-auto border-b border-stone-200 px-1 [scrollbar-width:none] md:px-3" aria-label="Situação dos pedidos">
            {abas.map((a) => {
              const aqui = a.id === aba || (a.id === 'fazer' && emFazer);
              return (
                <Link
                  key={a.id}
                  href={urlDosPedidos(f, { aba: a.id, prazo: '' })}
                  aria-current={aqui ? 'page' : undefined}
                  className={cn('relative shrink-0 whitespace-nowrap px-3 py-3.5 text-sm md:px-4', aqui ? 'font-semibold text-ink' : 'text-stone-600 hover:text-ink')}
                >
                  {a.nome} <span className={cn('tabular-nums', a.id === 'fazer' && a.n > 0 ? 'font-semibold text-dado' : 'text-stone-400')}>{a.n}</span>
                  {aqui && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-leather-dark" aria-hidden="true" />}
                </Link>
              );
            })}
          </nav>
          <div className="space-y-3 p-3 md:p-4">
            <FiltrosPedidos key={`${aba}|${q}|${f.dias}|${f.forma}`} aba={aba} q={q} dias={f.dias ?? ''} forma={f.forma ?? ''} prazo={f.prazo ?? ''} formas={FORMAS} />
            {emFazer && (
              <nav className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" aria-label="Etapa do envio">
                {etapas.map((e) => (
                  <Link
                    key={e.nome}
                    href={e.href}
                    aria-current={e.aqui ? 'page' : undefined}
                    className={cn(
                      'shrink-0 rounded-full px-3 py-1.5 text-[13px]',
                      e.aqui ? 'bg-cafe text-white' : e.tom === 'erro' && e.n > 0 ? 'bg-red-50 text-red-800 hover:bg-red-100' : 'bg-stone-100 text-stone-700 hover:bg-stone-200',
                    )}
                  >
                    {e.nome} <span className="tabular-nums opacity-70">{e.n}</span>
                  </Link>
                ))}
              </nav>
            )}
          </div>
        </div>

        {lista.length > 0 ? (
          <ListaPedidos key={`${aba}|${f.prazo}`} pedidos={lista.map((x) => naLista(x, fotos))} />
        ) : (
          !erro && (
            <div className="rounded-xl bg-white px-6 py-14 text-center ring-1 ring-black/[0.06]">
              <p className="text-sm text-stone-600">{filtrado ? 'Nenhum pedido com esses filtros.' : emFazer ? 'Nada para enviar. Tudo em dia.' : 'Nenhum pedido aqui.'}</p>
              {filtrado && (
                <Link href={urlDosPedidos({ aba })} className="mt-3 inline-block text-sm font-medium text-leather underline underline-offset-4">
                  Limpar os filtros
                </Link>
              )}
            </div>
          )
        )}
        <UltimaChecagemInfo c={checagem} />
      </div>
    </AdminShell>
  );
}

function naLista(p: PedidoAdmin, fotos: Map<string, string>): PedidoNaLista {
  const m = p.pagamento.metadata ?? {};
  const nome = String(m.cliente_nome ?? '').split(' ')[0] || 'tudo bem';
  return {
    ref: p.ref,
    quem: quemComprou(p),
    lugar: m.ent_cidade ? `${m.ent_cidade}/${m.ent_uf}` : '',
    quando: dataHora.format(new Date(p.pagamento.date_created)),
    fila: p.fila,
    selo: vendido(p) ? FILA_POR_ID[p.fila].selo : statusEmPortugues(p.pagamento.status),
    prazo: prazoDe(p),
    total: p.pagamento.transaction_amount,
    forma: formaDePagamento(p.pagamento),
    entrega: m.entrega === 'retirada' ? 'Retirada na loja' : (m.frete ?? 'Envio').split(' · ')[0]!,
    whats: whatsDaCliente(m.telefone, `Olá, ${nome}! Aqui é da Uni Bolsas, sobre o seu pedido ${p.ref}.`),
    erro: p.fila === 'problema' || erroDeConfiguracao(p.estado) ? (p.estado?.erro?.mensagem ?? null) : null,
    temEtiqueta: !!p.estado?.etiqueta?.envios.length && !p.estado.entregueEm,
    link: !!m.link,
    itens: pecasDoPagamento(p.pagamento).map((i) => {
      const [titulo = '', ...resto] = String(i.title).split(' · ');
      return { nome: titulo, detalhe: resto.join(' · '), qtd: Number(i.quantity) || 0, foto: fotoDaPeca(fotos, i) ?? null };
    }),
  };
}

const horaCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Quando o site conferiu os pedidos pela última vez (rastreio, e-mails, notas). */
function UltimaChecagemInfo({ c }: { c: Awaited<ReturnType<typeof ultimaChecagem>> }) {
  if (!c) return <p className="text-xs text-stone-500">A checagem automática ainda não rodou desde a última atualização do site.</p>;
  // eslint-disable-next-line react-hooks/purity -- página dinâmica: a hora de agora é a da requisição
  const min = Math.max(0, Math.round((Date.now() - Date.parse(c.inicio)) / 60000));
  const quando = min < 1 ? 'agora há pouco' : min < 60 ? `há ${min} min` : horaCurta.format(new Date(c.inicio));
  const atrasada = min > 90;
  return (
    <p className={`text-xs ${c.ok === false || atrasada ? 'text-amber-800' : 'text-stone-500'}`} data-checagem={c.origem}>
      Checagem automática (rastreio, e-mails, notas): {quando}
      {c.ok === false ? ' · deu erro, tenta de novo na próxima hora' : c.fim ? ' ✓' : ' · rodando…'}
      {atrasada && ' · atrasada: o site pode ter reiniciado, ela volta sozinha'}. Roda de hora em hora.
    </p>
  );
}
