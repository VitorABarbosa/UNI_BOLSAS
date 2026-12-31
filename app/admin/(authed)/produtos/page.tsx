import Link from 'next/link';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth/require-admin';
import { botao } from '@/components/admin/ui';
import { carregarPedidos } from '@/lib/admin/pedidos';
import { vendasPorProduto } from '@/lib/admin/painel';
import { periodoComAnterior } from '@/lib/analytics/resumo';
import { readFeaturedIds } from '@/lib/catalog/featured-store';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import {
  ProductsTable,
  type ProductListRow,
} from '@/components/admin/ProductsTable';

export const metadata = {
  title: 'Produtos · Uni Bolsas Admin',
};

/**
 * Nunca servir esta página de cache. É a tela onde o admin muda as coisas e
 * confere o resultado no mesmo segundo: uma versão guardada aqui mostraria o
 * estado anterior ao clique que a pessoa acabou de dar.
 */
export const dynamic = 'force-dynamic';

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ ordem?: string; situacao?: string }> }) {
  const { user, supabase } = await requireAdmin();
  const { ordem, situacao } = await searchParams;

  const [
    { data: rawProducts, error: productsError },
    { data: cats, error: catsError },
    featuredIds,
    { pedidos },
    visitas,
  ] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, slug, name, active, price_retail, sort_order, category_id, category:categories(id, label), images:product_images(storage_path, sort_order)',
      )
      .order('sort_order', { ascending: true }),
    supabase.from('categories').select('id, label').order('sort_order'),
    // A seleção da vitrine vem do Storage, não de uma coluna.
    readFeaturedIds(),
    carregarPedidos(),
    periodoComAnterior(30).catch(() => null),
  ]);
  if (productsError) throw productsError;
  if (catsError) throw catsError;

  const featuredSet = new Set(featuredIds);
  const vendidas = new Map(vendasPorProduto(pedidos, 30).map((v) => [v.id, v.qtd]));

  const rows: ProductListRow[] = (rawProducts ?? []).map((p) => {
    const sortedImgs = (p.images ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      active: p.active,
      sort_order: p.sort_order,
      category_id: p.category_id,
      category_label:
        (p.category as unknown as { label: string } | null)?.label ?? '—',
      image_count: sortedImgs.length,
      cover_storage_path: sortedImgs[0]?.storage_path ?? null,
      featured: featuredSet.has(p.id),
      price: Number(p.price_retail) || 0,
      sold: vendidas.get(p.id) ?? 0,
      views: visitas?.atual.paths[`/produtos/${p.slug}`] ?? 0,
    };
  });

  return (
    <AdminShell
      user={{ email: user.email ?? '' }}
      title="Produtos"
      actions={
        <>
          <Link href="/admin/importar" className={`${botao.secundario} shrink-0`}>
            <FileSpreadsheet className="h-4 w-4" /> Importar planilha
          </Link>
          <Link href="/admin/produtos/novo" className={`${botao.principal} shrink-0`}>
            <Plus className="h-4 w-4" /> Novo produto
          </Link>
        </>
      }
    >
      <ProductsTable
        key={`${ordem}|${situacao}`}
        initial={rows}
        categories={cats ?? []}
        inicio={{ ordem: ordem === 'vendidos' ? 'sold' : 'sort_order', situacao: situacao === 'fora' ? 'off' : 'all' }}
      />
    </AdminShell>
  );
}
