import Link from 'next/link';
import { ChevronRight, Link2, Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { Desempenho } from '@/components/admin/inicio/Desempenho';
import { Bloco, botao, COR_FILA, Foto, LinkDoBloco, Prazo, Selo, Vazio } from '@/components/admin/ui';
import { NotificacoesCelular } from '@/components/admin/NotificacoesCelular';
import { A_FAZER, carregarPedidos, type PedidoAdmin } from '@/lib/admin/pedidos';
import { desempenho, FILA_POR_ID, pendencias, prazoDe, quemComprou, vendasPorProduto } from '@/lib/admin/painel';
import { periodoComAnterior } from '@/lib/analytics/resumo';
import { pecasDoPagamento } from '@/lib/checkout/mercadopago';
import { fotoDaPeca, fotosDosPedidos } from '@/lib/checkout/meus-pedidos';
import { contarPecas } from '@/lib/content/atacado';
import { dinheiro } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Início · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

const PERIODOS = [1, 7, 30];

/** O dia da loja: primeiro o que falta fazer, depois quanto vendeu e o que vende. */
export default async function AdminInicioPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { user, supabase } = await requireAdmin();
  const pedido = Number((await searchParams).dias);
  const dias = PERIODOS.includes(pedido) ? pedido : 7;

  const [{ pedidos, erro }, visitas, { data: produtos }] = await Promise.all([
    carregarPedidos(),
    // O maior período já traz os menores: 30 dias e os 30 de antes.
    periodoComAnterior(30).catch(() => null),
    supabase.from('products').select('id, slug, name, active, images:product_images(storage_path, sort_order)'),
  ]);

  const p = pendencias(pedidos);
  const dados = desempenho(pedidos, visitas?.byDay ?? {}, dias);
  const proximos = pedidos
    .filter((x) => A_FAZER.includes(x.fila))
    .reverse()
    .slice(0, 5);
  const fotosPedidos = await fotosDosPedidos(proximos.map((x) => x.pagamento)).catch(() => new Map<string, string>());

  const porId = new Map((produtos ?? []).map((x) => [x.id, { ...x, foto: [...(x.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path }]));
  const vendas = vendasPorProduto(pedidos, 30);
  const vendidas = new Map(vendas.map((v) => [v.id, v.qtd]));
  const mais = vendas.slice(0, 5);
  const vistas = [...porId.values()]
    .map((x) => ({ ...x, visitas: visitas?.atual.paths[`/produtos/${x.slug}`] ?? 0, qtd: vendidas.get(x.id) ?? 0 }))
    .filter((x) => x.visitas > 0)
    .sort((a, b) => b.visitas - a.visitas)
    .slice(0, 5);
  const fora = (produtos ?? []).filter((x) => !x.active).length;

  const tarefas: { n: number; nome: string; href: string; tom?: 'erro' | 'acao' }[] = [
    { n: p.separar, nome: 'Separar', href: '/admin/pedidos?aba=separar', tom: 'acao' },
    { n: p.postar, nome: 'Postar', href: '/admin/pedidos?aba=postar', tom: 'acao' },
    { n: p.atrasados, nome: 'Atrasados', href: '/admin/pedidos?aba=fazer&prazo=atrasado', tom: 'erro' },
    { n: p.problema, nome: 'Com problema', href: '/admin/pedidos?aba=problema', tom: 'erro' },
    ...(p.retirar ? [{ n: p.retirar, nome: 'Esperando retirada', href: '/admin/pedidos?aba=retirar', tom: 'acao' as const }] : []),
    { n: p.aguardando, nome: 'Falta pagar', href: '/admin/pedidos?aba=aguardando' },
    { n: p.transito, nome: 'A caminho', href: '/admin/pedidos?aba=transito' },
    { n: fora, nome: 'Fora do site', href: '/admin/produtos?situacao=fora' },
  ];

  return (
    <AdminShell
      user={{ email: user.email ?? '' }}
      title="Início"
      actions={
        <>
          <Link href="/admin/links" className={cn(botao.secundario, 'shrink-0')}>
            <Link2 className="h-4 w-4" /> Link de pagamento
          </Link>
          <Link href="/admin/produtos/novo" className={cn(botao.principal, 'shrink-0')}>
            <Plus className="h-4 w-4" /> Novo produto
          </Link>
        </>
      }
    >
      <div className="space-y-3 p-3 md:space-y-4 md:p-6">
        {erro && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-300">{erro}</p>}

        <Bloco titulo="O que fazer agora">
          <ul className="mt-2 grid grid-cols-4 gap-px overflow-hidden rounded-b-xl bg-stone-100 pt-px md:grid-cols-[repeat(auto-fit,minmax(110px,1fr))]">
            {tarefas.map((t) => (
              <li key={t.nome} className="bg-white">
                <Link href={t.href} className="flex h-full flex-col items-center justify-start gap-0.5 px-1 py-3.5 text-center transition-colors hover:bg-stone-50 md:py-4">
                  <span className={cn('text-[22px] font-semibold leading-none tabular-nums md:text-[26px]', t.n === 0 ? 'text-stone-300' : t.tom === 'erro' ? 'text-red-600' : t.tom === 'acao' ? 'text-dado' : 'text-ink')}>
                    {t.n}
                  </span>
                  <span className="mt-1 text-xs leading-tight text-stone-600 md:text-[13px]">{t.nome}</span>
                </Link>
              </li>
            ))}
            {tarefas.length % 4 !== 0 && <li className="col-span-1 bg-white md:hidden" style={{ gridColumn: `span ${4 - (tarefas.length % 4)}` }} aria-hidden="true" />}
          </ul>
        </Bloco>

        <div className="grid items-start gap-3 md:gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Desempenho dados={dados} dias={dias} />

          <Bloco titulo="Próximos a enviar" acao={proximos.length > 0 && <LinkDoBloco href="/admin/pedidos/separacao">Lista de separação</LinkDoBloco>}>
            {proximos.length === 0 ? (
              <Vazio>{erro ? 'Sem a lista de pedidos agora.' : 'Nenhum pedido esperando por você.'}</Vazio>
            ) : (
              <ul className="mt-2 divide-y divide-stone-100">
                {proximos.map((x) => (
                  <li key={x.ref}>
                    <LinhaProximo p={x} fotos={fotosPedidos} />
                  </li>
                ))}
              </ul>
            )}
            {p.fazer > proximos.length && (
              <div className="border-t border-stone-100 px-4 py-2.5 md:px-5">
                <LinkDoBloco href="/admin/pedidos?aba=fazer">Ver os {p.fazer} pedidos</LinkDoBloco>
              </div>
            )}
          </Bloco>
        </div>

        <NotificacoesCelular compacto />

        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-2">
          <Bloco titulo="Mais vendidos" dica="Unidades nos últimos 30 dias" acao={<LinkDoBloco href="/admin/produtos?ordem=vendidos">Ver todos</LinkDoBloco>}>
            {mais.length === 0 ? (
              <Vazio>Nenhuma venda nos últimos 30 dias.</Vazio>
            ) : (
              <ol className="mt-1.5 pb-1.5">
                {mais.map((v) => (
                  <Produto key={v.id} href={porId.has(v.id) ? `/admin/produtos/${v.id}` : undefined} foto={porId.get(v.id)?.foto} nome={v.nome} numero={`${v.qtd} un.`} sub={dinheiro(v.total)} />
                ))}
              </ol>
            )}
          </Bloco>
          <Bloco titulo="Mais vistos no site" dica="Visitas nos últimos 30 dias" acao={<LinkDoBloco href="/admin/dados">Ver visitas</LinkDoBloco>}>
            {vistas.length === 0 ? (
              <Vazio>Ainda não há visitas registradas nas páginas dos produtos.</Vazio>
            ) : (
              <ol className="mt-1.5 pb-1.5">
                {vistas.map((v) => (
                  <Produto
                    key={v.id}
                    href={`/admin/produtos/${v.id}`}
                    foto={v.foto}
                    nome={v.name}
                    numero={`${v.visitas.toLocaleString('pt-BR')} visitas`}
                    sub={v.qtd ? `${v.qtd} ${v.qtd === 1 ? 'vendida' : 'vendidas'}` : 'nenhuma venda'}
                    atencao={!v.qtd}
                  />
                ))}
              </ol>
            )}
          </Bloco>
        </div>
      </div>
    </AdminShell>
  );
}

function LinhaProximo({ p, fotos }: { p: PedidoAdmin; fotos: Map<string, string> }) {
  const pecas = pecasDoPagamento(p.pagamento);
  const total = pecas.reduce((s, i) => s + Number(i.quantity), 0);
  const prazo = prazoDe(p);
  return (
    <Link href={`/admin/pedidos/${p.ref}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-stone-50 md:px-5">
      <Foto caminho={pecas[0] ? fotoDaPeca(fotos, pecas[0]) : null} tam={44} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">{quemComprou(p)}</span>
          <Selo cor={COR_FILA[p.fila]}>{FILA_POR_ID[p.fila].selo}</Selo>
        </span>
        <span className="block truncate text-xs text-stone-500">
          {contarPecas(total)} · {dinheiro(p.pagamento.transaction_amount)}
        </span>
        {prazo && <Prazo p={prazo} />}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />
    </Link>
  );
}

function Produto({ href, foto, nome, numero, sub, atencao }: { href?: string; foto?: string; nome: string; numero: string; sub: string; atencao?: boolean }) {
  const conteudo = (
    <>
      <Foto caminho={foto} tam={44} />
      <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug text-ink">{nome}</span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-ink">{numero}</span>
        <span className={cn('block text-xs tabular-nums', atencao ? 'text-amber-800' : 'text-stone-500')}>{sub}</span>
      </span>
    </>
  );
  const classe = 'flex items-center gap-3 px-4 py-2 md:px-5';
  return <li>{href ? <Link href={href} className={cn(classe, 'transition-colors hover:bg-stone-50')}>{conteudo}</Link> : <span className={classe}>{conteudo}</span>}</li>;
}
