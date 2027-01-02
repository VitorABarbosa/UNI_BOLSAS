import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createAnonClient } from '@/lib/supabase/anon';
import type { CampaignPricing } from '@/lib/product-price';
import type { Database } from '@/types/db';
import { readFeaturedIds } from '@/lib/catalog/featured-store';
import { lerEsgotadas } from '@/lib/catalog/esgotadas-store';
import { lerEnquadramentos } from '@/lib/catalog/enquadramento-store';
import type { Enquadre } from '@/lib/catalog/enquadrar';

type ProductRow = Database['public']['Tables']['products']['Row'];
type CategoryRow = Database['public']['Tables']['categories']['Row'];
type ColorRow = Database['public']['Tables']['product_colors']['Row'];
type ImageRow = Database['public']['Tables']['product_images']['Row'];

export type ProductWithRelations = ProductRow & {
  category: Pick<CategoryRow, 'slug' | 'label'>;
  colors: ColorRow[];
  /** `enquadre`: enquadramento automático da foto, quando já analisada. */
  images: (ImageRow & { enquadre?: Enquadre | null })[];
  /**
   * Espelho do anúncio na Shopee, de onde sai o "de/por". Ausente quando o
   * produto não está vinculado — ou quando o espelho não pôde ser lido, caso
   * em que o site apenas não mostra promoção.
   */
  shopee?: { price: number | null; original_price: number | null } | null;
  /** Campanhas do painel às quais o produto pertence. */
  campaigns?: { campaign: CampaignPricing | null }[] | null;
  /** Ids das cores marcadas como esgotadas no painel (elas vão pro fim da lista). */
  esgotadas?: string[];
};

/**
 * Marca as cores esgotadas e põe as disponíveis primeiro: a cor que abre
 * selecionada no card e na página é sempre uma que dá pra comprar.
 */
async function comEsgotadas<T extends ProductWithRelations>(lista: T[]): Promise<T[]> {
  const [esgotadas, enquadres] = await Promise.all([lerEsgotadas(), lerEnquadramentos()]);
  return lista.map((p) => {
    // Enquadramento automático de cada foto (lib/catalog/enquadrar).
    const comFotos = enquadres.size
      ? { ...p, images: p.images.map((i) => ({ ...i, enquadre: enquadres.get(i.storage_path) ?? null })) }
      : p;
    const delas = p.colors.filter((c) => esgotadas.has(c.id)).map((c) => c.id);
    if (delas.length === 0) return comFotos;
    const colors = [...p.colors.filter((c) => !esgotadas.has(c.id)), ...p.colors.filter((c) => esgotadas.has(c.id))];
    return { ...comFotos, colors, esgotadas: delas };
  });
}

/**
 * Trechos OPCIONAIS do select — cada um depende de uma tabela que pode não
 * existir no projeto (integração nunca conectada, migration de campanhas
 * ainda não aplicada). Se qualquer uma faltar, o PostgREST rejeita a consulta
 * INTEIRA e a página cai.
 *
 * Por isso a consulta é tentada em degraus: tudo, depois só a Shopee, depois
 * nada. O pior caso vira "o desconto não aparece", nunca "o site não
 * carrega".
 */
const SHOPEE_SELECT = `,
  shopee:shopee_items(price, original_price)`;

const CAMPAIGN_SELECT = `,
  campaigns:campaign_products(campaign:campaigns(id, name, discount_kind, discount_value, starts_at, ends_at, active))`;

/** Do mais completo ao mínimo — a primeira que funcionar é a que vale. */
const SELECT_TIERS = [
  SHOPEE_SELECT + CAMPAIGN_SELECT,
  SHOPEE_SELECT,
  '',
] as const;

const LIST_SELECT = `
  id, slug, name, tagline, badge, price_retail, price_wholesale, sizes, sort_order, active, category_id,
  created_at,
  category:categories(slug, label),
  colors:product_colors(id, name, hex, accent_hex, sort_order, product_id),
  images:product_images(id, color_id, storage_path, alt, sort_order, product_id)
`;

const PDP_SELECT = `
  id, slug, name, tagline, badge, price_retail, price_wholesale,
  description, dimensions, weight, material, sizes, sort_order, active,
  seo_title, seo_description, category_id, created_at, updated_at,
  category:categories(slug, label),
  colors:product_colors(id, name, hex, accent_hex, sort_order, product_id),
  images:product_images(id, color_id, storage_path, alt, sort_order, product_id)
`;

function sortRelations<T extends ProductWithRelations>(p: T): T {
  return {
    ...p,
    colors: [...p.colors].sort((a, b) => a.sort_order - b.sort_order),
    images: [...p.images].sort((a, b) => a.sort_order - b.sort_order),
    // O PostgREST devolve a relação como lista; a unique em product_id
    // garante no máximo um anúncio por produto.
    shopee: Array.isArray(p.shopee) ? (p.shopee[0] ?? null) : (p.shopee ?? null),
    campaigns: p.campaigns ?? null,
  };
}

/** Tenta a consulta do select mais completo ao mais simples. */
async function withShopeeFallback<T>(
  run: (select: string) => PromiseLike<{ data: T | null; error: { message: string } | null }>,
  baseSelect: string,
  label: string,
): Promise<T | null> {
  let lastError: { message: string } | null = null;

  for (const [index, extra] of SELECT_TIERS.entries()) {
    const result = await run(baseSelect + extra);
    if (!result.error) {
      if (index > 0) {
        console.warn(
          `[${label}] tabela de desconto indisponível, seguindo sem ela:`,
          lastError?.message,
        );
      }
      return result.data;
    }
    lastError = result.error;
  }

  throw new Error(`${label} failed: ${lastError?.message ?? 'erro desconhecido'}`);
}

export async function listActiveProducts(): Promise<ProductWithRelations[]> {
  const supabase = await createClient();
  const data = await withShopeeFallback<ProductWithRelations[]>(
    (select) =>
      supabase
        .from('products')
        .select(select)
        .eq('active', true)
        .order('sort_order', { ascending: true })
        .returns<ProductWithRelations[]>(),
    LIST_SELECT,
    'listActiveProducts',
  );
  return comEsgotadas((data ?? []).map(sortRelations));
}

/**
 * As peças escolhidas como destaque no painel, na ordem do catálogo.
 *
 * A seleção vem do Storage (veja `lib/catalog/featured-store`), não de uma
 * coluna. Ids que não correspondem mais a um produto ativo simplesmente não
 * voltam da consulta — a vitrine encolhe, nada quebra.
 */
export async function listFeaturedProducts(): Promise<ProductWithRelations[]> {
  const ids = await readFeaturedIds();
  if (ids.length === 0) return [];

  const supabase = await createClient();
  let data: ProductWithRelations[] | null = null;
  try {
    data = await withShopeeFallback<ProductWithRelations[]>(
      (select) =>
        supabase
          .from('products')
          .select(select)
          .eq('active', true)
          .in('id', ids)
          .order('sort_order', { ascending: true })
          .returns<ProductWithRelations[]>(),
      LIST_SELECT,
      'listFeaturedProducts',
    );
  } catch (err) {
    console.warn(
      '[listFeaturedProducts] destaques indisponíveis, seguindo sem a vitrine:',
      err instanceof Error ? err.message : err,
    );
    return [];
  }
  return comEsgotadas((data ?? []).map(sortRelations));
}

export async function getProductBySlug(
  slug: string,
): Promise<ProductWithRelations | null> {
  const supabase = await createClient();
  const data = await withShopeeFallback<ProductWithRelations>(
    (select) =>
      supabase
        .from('products')
        .select(select)
        .eq('slug', slug)
        .eq('active', true)
        .maybeSingle<ProductWithRelations>(),
    PDP_SELECT,
    'getProductBySlug',
  );
  return data ? (await comEsgotadas([sortRelations(data)]))[0]! : null;
}

export async function listRelatedProducts(
  productId: string,
  categoryId: string,
  limit = 4,
): Promise<ProductWithRelations[]> {
  const supabase = await createClient();
  const data = await withShopeeFallback<ProductWithRelations[]>(
    (select) =>
      supabase
        .from('products')
        .select(select)
        .eq('active', true)
        .eq('category_id', categoryId)
        .neq('id', productId)
        .order('sort_order', { ascending: true })
        .limit(limit)
        .returns<ProductWithRelations[]>(),
    LIST_SELECT,
    'listRelatedProducts',
  );
  return comEsgotadas((data ?? []).map(sortRelations));
}

export type ProductSlugRow = Pick<ProductRow, 'slug' | 'updated_at'>;

/**
 * Slug list for `generateStaticParams` and `sitemap.ts`. Uses an anon-key
 * client because `generateStaticParams` runs at build time, where the
 * cookie-bound SSR client throws.
 */
export async function listProductSlugs(): Promise<ProductSlugRow[]> {
  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from('products')
    .select('slug, updated_at')
    .eq('active', true)
    .order('sort_order', { ascending: true });

  if (error) {
    throw new Error(`listProductSlugs failed: ${error.message}`);
  }
  return data ?? [];
}

/**
 * As peças de um pedido, direto do banco, para o checkout recalcular preço e
 * conferir disponibilidade. Só produtos ativos voltam: peça desativada no
 * painel ("esgotada") some do pedido em vez de ser cobrada.
 */
export async function listProductsForCheckout(ids: string[]): Promise<ProductWithRelations[]> {
  if (ids.length === 0) return [];
  const supabase = createAnonClient();
  const data = await withShopeeFallback<ProductWithRelations[]>(
    (select) =>
      supabase
        .from('products')
        .select(select)
        .eq('active', true)
        .in('id', ids)
        .returns<ProductWithRelations[]>(),
    // Peso e medidas entram pro cálculo do frete (lib/frete/caixas); muitas
    // peças só dizem isso na descrição.
    `${LIST_SELECT.trimEnd()},\n  weight, dimensions, description\n`,
    'listProductsForCheckout',
  );
  return comEsgotadas((data ?? []).map(sortRelations));
}
