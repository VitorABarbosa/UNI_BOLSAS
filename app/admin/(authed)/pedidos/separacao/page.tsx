import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { BotaoImprimir } from '@/components/admin/PedidoAcoes';
import { Bloco, botao, Foto, Vazio } from '@/components/admin/ui';
import { pecasParaSeparar, prazoDe, quemComprou } from '@/lib/admin/painel';
import { A_FAZER, carregarPedidos } from '@/lib/admin/pedidos';
import { pecasDoPagamento } from '@/lib/checkout/mercadopago';
import { fotoDaPeca, fotosDosPedidos } from '@/lib/checkout/meus-pedidos';
import { contarPecas } from '@/lib/content/atacado';

export const metadata = { title: 'Lista de separação · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

/**
 * As peças de vários pedidos juntas: uma volta só no estoque. Primeiro o total
 * de cada bolsa por cor; depois, o que vai em cada caixa. Pensada para imprimir.
 */
export default async function SeparacaoPage({ searchParams }: { searchParams: Promise<{ refs?: string }> }) {
  const { user } = await requireAdmin();
  const { refs = '' } = await searchParams;
  const escolhidos = new Set(refs.split(',').filter(Boolean));
  const { pedidos, erro } = await carregarPedidos();
  const lista = pedidos.filter((p) => (escolhidos.size ? escolhidos.has(p.ref) : A_FAZER.includes(p.fila))).reverse();
  const pecas = pecasParaSeparar(lista);
  const fotos = await fotosDosPedidos(lista.map((p) => p.pagamento)).catch(() => new Map<string, string>());
  const total = pecas.reduce((s, x) => s + x.qtd, 0);
  const quadrinho = <span className="h-5 w-5 shrink-0 rounded border-2 border-stone-400" aria-hidden="true" />;

  return (
    <AdminShell
      user={{ email: user.email ?? '' }}
      title="Lista de separação"
      actions={
        <>
          <Link href="/admin/pedidos?aba=fazer" className={botao.secundario}>
            Voltar aos pedidos
          </Link>
          {lista.length > 0 && <BotaoImprimir>Imprimir</BotaoImprimir>}
        </>
      }
    >
      <div className="space-y-3 p-3 md:space-y-4 md:p-6 print:space-y-6 print:p-0">
        {erro && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-300">{erro}</p>}
        {lista.length === 0 ? (
          <Bloco>
            <Vazio>Nenhum pedido para separar agora.</Vazio>
          </Bloco>
        ) : (
          <>
            <Bloco titulo={`Pegar no estoque: ${contarPecas(total)}`} dica={`${lista.length} ${lista.length === 1 ? 'pedido' : 'pedidos'}`} className="print:ring-0">
              <ul className="mt-2 divide-y divide-stone-100">
                {pecas.map((x) => (
                  <li key={x.chave} className="flex items-center gap-3 px-4 py-2.5 md:px-5 print:break-inside-avoid">
                    {quadrinho}
                    <Foto caminho={fotoDaPeca(fotos, { id: x.id, title: x.titulo })} tam={56} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-sm text-ink">{x.nome}</span>
                      <span className="block text-sm font-semibold text-ink">{x.detalhe}</span>
                    </span>
                    <span className="shrink-0 text-xl font-semibold tabular-nums text-ink">{x.qtd}</span>
                  </li>
                ))}
              </ul>
            </Bloco>

            <Bloco titulo="O que vai em cada caixa" className="print:ring-0">
              <ul className="mt-2 grid gap-px overflow-hidden rounded-b-xl bg-stone-100 pt-px md:grid-cols-2 print:grid-cols-2">
                {lista.map((p) => {
                  const prazo = prazoDe(p);
                  const m = p.pagamento.metadata ?? {};
                  return (
                    <li key={p.ref} className="bg-white px-4 py-3 md:px-5 print:break-inside-avoid">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/admin/pedidos/${p.ref}`} className="block truncate text-sm font-semibold text-ink hover:underline">
                            {quemComprou(p)}
                          </Link>
                          <p className="text-xs text-stone-500">
                            <span className="font-mono">{p.ref}</span>
                            {m.ent_cidade ? ` · ${m.ent_cidade}/${m.ent_uf}` : ''}
                          </p>
                        </div>
                        {prazo && <span className={`shrink-0 text-xs ${prazo.situacao === 'atrasado' ? 'font-semibold text-red-700' : 'text-stone-500'}`}>até {prazo.dia}</span>}
                      </div>
                      <ul className="mt-2 space-y-1.5">
                        {pecasDoPagamento(p.pagamento).map((i, k) => (
                          <li key={k} className="flex items-center gap-2.5 text-[13px] leading-snug">
                            <span className="h-4 w-4 shrink-0 rounded-sm border-2 border-stone-400" aria-hidden="true" />
                            <strong className="tabular-nums">{Number(i.quantity)}x</strong>
                            <span className="min-w-0 flex-1 truncate">{String(i.title).split(' · ')[0]}</span>
                            <strong className="shrink-0">{String(i.title).split(' · ').slice(1).join(' · ')}</strong>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </Bloco>
          </>
        )}
      </div>
    </AdminShell>
  );
}
