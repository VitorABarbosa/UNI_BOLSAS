import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { Bloco, Vazio } from '@/components/admin/ui';
import { diaDe, recebimento, ultimosDias, vendido, type Recebimento } from '@/lib/admin/painel';
import { carregarPedidos } from '@/lib/admin/pedidos';
import { pecasDoPagamento } from '@/lib/checkout/mercadopago';
import { dinheiro } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Financeiro · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

const PERIODOS = [
  { id: '7', nome: '7 dias' },
  { id: '30', nome: '30 dias' },
  { id: 'mes', nome: 'Este mês' },
  { id: 'passado', nome: 'Mês passado' },
] as const;

function intervalo(id: string): [string, string] {
  const hoje = diaDe(Date.now());
  if (id === 'mes') return [`${hoje.slice(0, 7)}-01`, hoje];
  if (id === 'passado') {
    const fim = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
    return [`${fim.slice(0, 7)}-01`, fim];
  }
  return [ultimosDias(id === '7' ? 7 : 30)[0]!, hoje];
}

const curto = (iso: string) => iso.split('-').slice(1).reverse().join('/');
const soma = (l: Recebimento[], k: 'bruto' | 'taxa' | 'liquido') => l.reduce((s, r) => s + r[k], 0);

/** O dinheiro das vendas do site: quanto entrou, quanto ficou em taxa e quando cai. */
export default async function FinanceiroPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const { user } = await requireAdmin();
  const pedido = (await searchParams).periodo;
  const periodo = PERIODOS.some((p) => p.id === pedido) ? pedido! : '30';
  const { pedidos, erro } = await carregarPedidos();

  const pagos = pedidos.filter(vendido);
  const todos = pagos.map(recebimento);
  const [de, ate] = intervalo(periodo);
  const dentro = (dia: string) => dia >= de && dia <= ate;
  const lista = todos.filter((r) => dentro(r.dia));

  const aLiberar = todos.filter((r) => !r.liberado);
  const agenda = [...aLiberar.reduce((m, r) => m.set(r.liberaEm ?? '', (m.get(r.liberaEm ?? '') ?? 0) + r.liquido), new Map<string, number>())].sort((a, b) => (a[0] || '9').localeCompare(b[0] || '9'));
  const formas = [...new Set(lista.map((r) => r.forma))]
    .map((forma) => {
      const l = lista.filter((r) => r.forma === forma);
      return { forma, n: l.length, bruto: soma(l, 'bruto'), taxa: soma(l, 'taxa'), liquido: soma(l, 'liquido') };
    })
    .sort((a, b) => b.bruto - a.bruto);
  const devolvido = pedidos.filter((p) => p.pagamento.status === 'refunded' && dentro(diaDe(p.pagamento.date_created))).reduce((s, p) => s + p.pagamento.transaction_amount, 0);
  const frete = pagos
    .filter((p) => dentro(diaDe(p.pagamento.date_approved ?? p.pagamento.date_created)))
    .reduce((s, p) => s + Math.max(0, p.pagamento.transaction_amount - pecasDoPagamento(p.pagamento).reduce((t, i) => t + Number(i.quantity) * Number(i.unit_price), 0)), 0);
  const bruto = soma(lista, 'bruto');
  const taxa = soma(lista, 'taxa');

  const numeros = [
    { nome: 'Vendido', valor: bruto, sub: `${lista.length} ${lista.length === 1 ? 'venda' : 'vendas'}` },
    { nome: 'Taxas do Mercado Pago', valor: -taxa, sub: bruto ? `${((taxa / bruto) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do vendido` : '' },
    { nome: 'Você recebe', valor: soma(lista, 'liquido'), sub: devolvido ? `fora ${dinheiro(devolvido)} devolvidos` : 'já sem as taxas', forte: true },
    { nome: 'Ainda vai cair', valor: soma(aLiberar, 'liquido'), sub: 'de todas as vendas' },
  ];
  const celula = 'px-2 py-2.5 first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5';

  return (
    <AdminShell user={{ email: user.email ?? '' }} title="Financeiro">
      <div className="space-y-3 p-3 md:space-y-4 md:p-6">
        {erro && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-300">{erro}</p>}
        <nav className="flex w-fit max-w-full overflow-x-auto rounded-lg bg-white p-0.5 ring-1 ring-black/[0.06]" aria-label="Período">
          {PERIODOS.map((p) => (
            <Link
              key={p.id}
              href={`/admin/financeiro?periodo=${p.id}`}
              scroll={false}
              aria-current={p.id === periodo ? 'true' : undefined}
              className={cn('shrink-0 rounded-md px-3 py-1.5 text-[13px]', p.id === periodo ? 'bg-cafe font-medium text-white' : 'text-stone-600 hover:text-ink')}
            >
              {p.nome}
            </Link>
          ))}
        </nav>

        <Bloco>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-stone-100 lg:grid-cols-4">
            {numeros.map((n) => (
              <div key={n.nome} className="min-w-0 bg-white px-4 py-4 md:px-5">
                <dt className="text-[13px] text-stone-600">{n.nome}</dt>
                <dd className={cn('mt-1 truncate text-lg font-semibold tabular-nums tracking-tight md:text-2xl', n.forte ? 'text-green-700' : 'text-ink')}>{dinheiro(n.valor)}</dd>
                <dd className="text-xs text-stone-500">{n.sub}</dd>
              </div>
            ))}
          </dl>
        </Bloco>

        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Bloco titulo="Por forma de pagamento">
            {formas.length === 0 ? (
              <Vazio>Nenhuma venda neste período.</Vazio>
            ) : (
              <div className="overflow-x-auto pb-1.5">
                <table className="mt-1.5 w-full text-left text-[13px] tabular-nums md:text-sm">
                  <thead className="text-xs text-stone-500">
                    <tr>
                      <th className={cn(celula, 'font-medium')}>Forma</th>
                      <th className={cn(celula, 'text-right font-medium')}>Vendas</th>
                      <th className={cn(celula, 'text-right font-medium')}>Vendido</th>
                      <th className={cn(celula, 'text-right font-medium')}>Taxas</th>
                      <th className={cn(celula, 'text-right font-medium')}>Recebe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {formas.map((f) => (
                      <tr key={f.forma}>
                        <td className={celula}>{f.forma}</td>
                        <td className={cn(celula, 'text-right')}>{f.n}</td>
                        <td className={cn(celula, 'text-right')}>{dinheiro(f.bruto)}</td>
                        <td className={cn(celula, 'text-right text-stone-500')}>{dinheiro(f.taxa)}</td>
                        <td className={cn(celula, 'text-right font-semibold')}>{dinheiro(f.liquido)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Bloco>
          <Bloco titulo="Quando o dinheiro cai" dica="Na sua conta do Mercado Pago">
            {agenda.length === 0 ? (
              <Vazio>Nada a liberar: tudo já caiu.</Vazio>
            ) : (
              <ul className="mt-1.5 max-h-72 divide-y divide-stone-100 overflow-y-auto pb-1.5">
                {agenda.map(([dia, valor]) => (
                  <li key={dia} className="flex items-center justify-between px-4 py-2.5 text-sm md:px-5">
                    <span className="text-stone-600">{dia ? curto(dia) : 'Sem data informada'}</span>
                    <span className="font-semibold tabular-nums text-ink">{dinheiro(valor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        </div>

        <Bloco titulo="Vendas do período">
          {lista.length === 0 ? (
            <Vazio>Nenhuma venda neste período.</Vazio>
          ) : (
            <ul className="mt-1.5 divide-y divide-stone-100 pb-1.5">
              {lista.map((r) => (
                <li key={r.ref}>
                  <Link href={`/admin/pedidos/${r.ref}`} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-stone-50 md:px-5">
                    <span className="w-11 shrink-0 text-xs tabular-nums text-stone-500">{curto(r.dia)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{r.quem}</span>
                      <span className="block truncate text-xs text-stone-500">
                        {r.forma} · {r.liberado ? 'já caiu' : r.liberaEm ? `cai em ${curto(r.liberaEm)}` : 'a liberar'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block font-semibold text-ink">{dinheiro(r.liquido)}</span>
                      <span className="block text-xs text-stone-500">de {dinheiro(r.bruto)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Bloco>
        <p className="px-1 text-xs leading-relaxed text-stone-500">
          Vem do Mercado Pago, só das vendas do site.
          {frete > 0 && ` Dentro do vendido, ${dinheiro(frete)} é frete pago pelas clientes.`} O custo das etiquetas e o das bolsas não entram nesta conta.
        </p>
      </div>
    </AdminShell>
  );
}
