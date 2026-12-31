import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AcoesDoLink, NovoLinkDePagamento, type PecaDoSite } from '@/components/admin/LinksDePagamento';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { carregarPedidos, whatsDaCliente } from '@/lib/admin/pedidos';
import { listarLinks, urlDoLink } from '@/lib/checkout/links';
import { mensagemDoLink, pecasDoLink, situacaoDoLink, totalDoLink, venceNoDia, type LinkPagamento } from '@/lib/checkout/links-tipos';
import { formaDePagamento, statusEmPortugues, type Pagamento } from '@/lib/checkout/mercadopago';
import { contarPecas } from '@/lib/content/atacado';
import { dinheiro } from '@/lib/format';
import { cardCoverImage } from '@/lib/product-images';
import { productPrice } from '@/lib/product-price';
import { listCategories } from '@/lib/queries/categories';
import { listActiveProducts } from '@/lib/queries/products';

export const metadata = { title: 'Links de pagamento · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/**
 * Venda fechada por fora (WhatsApp, balcão) e paga pelo site: a loja monta o
 * pedido com o preço combinado e manda o link. Pago, ele vira um pedido normal
 * em Pedidos.
 */
export default async function LinksPage() {
  const { user } = await requireAdmin();
  const [produtos, categorias, links, { pedidos, erro }] = await Promise.all([
    listActiveProducts(),
    listCategories(),
    listarLinks().catch((e) => {
      console.error('[admin/links]', e instanceof Error ? e.message : e);
      return null;
    }),
    carregarPedidos(),
  ]);
  const pagamentos = new Map(pedidos.map((p) => [p.ref, p.pagamento]));
  const pecas: PecaDoSite[] = produtos.map((p) => ({
    id: p.id,
    nome: p.name.replace(/\s+/g, ' ').trim(),
    preco: productPrice(p).current,
    imagem: (cardCoverImage(p, null) ?? p.images[0])?.storage_path ?? null,
    cores: p.colors.map((c) => ({ nome: c.name, esgotada: !!p.esgotadas?.includes(c.id) })),
    tamanhos: p.sizes ?? [],
  }));

  return (
    <AdminShell user={{ email: user.email ?? '' }} title="Links de pagamento">
      <div className="max-w-4xl space-y-6 p-4 md:p-6">
        {erro && <p className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{erro}</p>}
        <NovoLinkDePagamento pecas={pecas} categorias={categorias.map((c) => ({ id: c.id, nome: c.label }))} />

        <section>
          <h2 className="mb-2 text-sm font-semibold">Links criados</h2>
          {links === null ? (
            <p className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm text-stone-500">Não foi possível carregar os links agora. Atualize a página em instantes.</p>
          ) : links.length === 0 ? (
            <p className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm text-stone-500">Nenhum link ainda. Quando criar o primeiro, ele aparece aqui.</p>
          ) : (
            <ul className="space-y-2">
              {links.map((l) => (
                <LinhaLink key={l.ref} l={l} pagamento={pagamentos.get(l.ref)} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

function selo(l: LinkPagamento, p: Pagamento | undefined): { texto: string; cor: string } {
  if (p && ['approved', 'authorized'].includes(p.status)) return { texto: `Pago · ${formaDePagamento(p)}`, cor: 'bg-green-100 text-green-800' };
  if (p && ['refunded', 'charged_back', 'in_mediation'].includes(p.status)) return { texto: statusEmPortugues(p.status), cor: 'bg-stone-200 text-stone-600' };
  const s = situacaoDoLink(l);
  if (p?.status === 'in_process') return { texto: 'Pagamento em análise', cor: 'bg-amber-100 text-amber-900' };
  if (p?.status === 'pending') return { texto: `${formaDePagamento(p)} gerado, falta pagar`, cor: 'bg-amber-100 text-amber-900' };
  if (s === 'cancelado') return { texto: 'Cancelado', cor: 'bg-stone-200 text-stone-600' };
  if (s === 'vencido') return { texto: 'Venceu', cor: 'bg-stone-200 text-stone-600' };
  if (p?.status === 'rejected') return { texto: 'Pagamento recusado', cor: 'bg-red-100 text-red-800' };
  return { texto: 'Esperando a cliente', cor: 'bg-sky-100 text-sky-900' };
}

function LinhaLink({ l, pagamento }: { l: LinkPagamento; pagamento: Pagamento | undefined }) {
  const s = selo(l, pagamento);
  const pago = !!pagamento && ['approved', 'authorized', 'refunded', 'charged_back', 'in_mediation'].includes(pagamento.status);
  const aberto = !pago && situacaoDoLink(l) === 'aberto';
  const url = urlDoLink(l.ref);
  const mensagem = mensagemDoLink(l, url);
  const quem = l.nome || pagamento?.metadata?.cliente_nome || 'Sem nome';
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-white ring-1 ring-black/[0.06] px-4 py-3 text-sm md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium">{quem}</span>
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${s.cor}`}>{s.texto}</span>
        </div>
        <div className="mt-0.5 text-xs text-stone-500">
          {contarPecas(pecasDoLink(l.itens))} · {l.entrega === 'retirada' ? 'Retirada' : 'Envio'} · criado em {dataHora.format(new Date(l.criadoEm))}
          {aberto ? ` · vale até ${venceNoDia(l)}` : ''}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <span className="mr-2 font-semibold">{dinheiro(totalDoLink(l))}</span>
        {pago ? (
          <Link href={`/admin/pedidos/${l.ref}`} className="rounded-md border border-stone-900 px-3 py-2 text-xs font-medium">
            Ver pedido
          </Link>
        ) : (
          aberto && (
            <AcoesDoLink
              refLink={l.ref}
              quem={quem}
              url={url}
              whats={whatsDaCliente(l.telefone, mensagem) ?? `https://wa.me/?text=${encodeURIComponent(mensagem)}`}
            />
          )
        )}
      </div>
    </li>
  );
}
