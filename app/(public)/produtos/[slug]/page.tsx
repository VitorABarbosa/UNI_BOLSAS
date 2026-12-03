import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  getProductBySlug,
  listRelatedProducts,
} from '@/lib/queries/products';
import { PdpContent } from '@/components/public/pdp/PdpContent';
import { RelatedProducts } from '@/components/public/pdp/RelatedProducts';
import { truncate } from '@/lib/format';
import { SITE_NAME, SITE_URL } from '@/lib/seo';
import { PEDIDO_MINIMO } from '@/lib/content/atacado';
import { JsonLd } from '@/components/public/primitives/JsonLd';
import { descricaoPecaPadrao, tituloPeca } from '@/lib/content/vitrine';
import { dadosCaminho, dadosPeca } from '@/lib/dados-estruturados';

/*
 * Renderizada a cada visita. O layout do site lê cookies (conta, preferência
 * de cookies), então a página já era dinâmica no ar. Antes ela também tinha
 * `generateStaticParams` + `revalidate`: se o Supabase falhasse justo na hora
 * do build, a rota virava "estática sob demanda" e toda página de produto
 * respondia erro 500 (DYNAMIC_SERVER_USAGE) até o próximo deploy. Declarando
 * dinâmica, ela não depende do banco estar de pé durante o build.
 */
export const dynamic = 'force-dynamic';

type RouteParams = { slug: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  // "no atacado" no título: é a palavra que a lojista digita no Google.
  const title = product.seo_title ?? tituloPeca(product.name);
  const description =
    product.seo_description ??
    truncate(
      product.description?.trim() ||
        product.tagline?.trim() ||
        descricaoPecaPadrao(product.name),
      160,
    );
  const url = `${SITE_URL}/produtos/${slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: 'pt_BR',
      type: 'website',
      images: [
        {
          url: `/produtos/${slug}/opengraph-image`,
          width: 1200,
          height: 630,
        },
      ],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<RouteParams>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const related = await listRelatedProducts(
    product.id,
    product.category_id,
    4,
  );
  return (
    <>
      <JsonLd data={[dadosPeca(product), dadosCaminho(product)]} />
      <PdpContent product={product} />
      <RelatedProducts products={related} />
    </>
  );
}
