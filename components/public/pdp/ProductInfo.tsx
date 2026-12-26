'use client';

import type { ProductWithRelations } from '@/lib/queries/products';
import { ColorSwatches } from './ColorSwatches';
import { SizePicker } from './SizePicker';
import { FichaPeca } from './FichaPeca';
import { AdicionarAoPedido } from '@/components/public/pedido/AdicionarAoPedido';
import { corEsgotada } from '@/lib/esgotadas';
import { cardCoverImage } from '@/lib/product-images';
import { productPrice } from '@/lib/product-price';
import { DESCONTO_PIX, PEDIDO_MINIMO_FRASE, PRECO_DE_TODOS, precoNoPix } from '@/lib/content/atacado';
import { nomeCurto } from '@/lib/content/nome-curto';
import { formatPriceBRL } from '@/lib/format';
import { SITE_URL } from '@/lib/seo';
import { BotaoFavoritar } from '@/components/public/favoritos/BotaoFavorito';
import { Compartilhar } from '@/components/public/favoritos/Compartilhar';

type ProductInfoProps = {
  product: ProductWithRelations;
  colorIdx: number;
  sizeIdx: number;
  onColorChange: (idx: number) => void;
  onSizeChange: (idx: number) => void;
};

export function ProductInfo({
  product,
  colorIdx,
  sizeIdx,
  onColorChange,
  onSizeChange,
}: ProductInfoProps) {
  const color = product.colors[colorIdx] ?? product.colors[0] ?? null;
  const price = productPrice(product);
  const sizeForWa =
    product.sizes && product.sizes.length > 1
      ? product.sizes[sizeIdx]
      : undefined;

  return (
    <div className="uni-qv-info">
      <div className="uni-qv-eyebrow">
        {product.category?.label ?? ''}
        {product.badge ? ' · ' + product.badge : ''}
      </div>
      <h1 className="uni-pdp-name">{nomeCurto(product.name)}</h1>
      <div className="uni-qv-price-row">
        <span className="uni-qv-price">{price.currentLabel}</span>
        {price.originalLabel && (
          <>
            <s className="uni-qv-price-was">{price.originalLabel}</s>
            <span className="uni-qv-price-off">-{price.discountPct}%</span>
          </>
        )}
        {price.campaignName && (
          <span className="uni-qv-price-campaign">{price.campaignName}</span>
        )}
        {DESCONTO_PIX > 0 && (
          <span className="uni-qv-price-pix">
            ou <strong>{formatPriceBRL(precoNoPix(price.current))}</strong> no Pix ({DESCONTO_PIX}% off)
          </span>
        )}
        <span className="uni-qv-price-w">
          {product.price_wholesale ? `Atacado · ${product.price_wholesale}` : PRECO_DE_TODOS}
        </span>
      </div>
      <div className="uni-pdp-acoes">
        <BotaoFavoritar
          peca={{ productId: product.id, slug: product.slug, name: product.name, image: cardCoverImage(product, color)?.storage_path ?? null }}
        />
        <Compartilhar
          url={`${SITE_URL}/produtos/${product.slug}`}
          titulo={product.name}
          texto={`${product.name} · ${price.currentLabel}, preço de atacado ${PEDIDO_MINIMO_FRASE} (varejo e atacado)`}
        />
      </div>
      {/* Peça sem cor cadastrada (comum nas importadas) não mostra "Cor: —". */}
      {product.colors.length > 0 && (
        <div className="uni-qv-color-section">
          <div className="uni-qv-section-label">
            Cor: <strong>{color?.name ?? '—'}</strong>
{corEsgotada(product, color) && <span className="uni-cor-esgotada"> · Esgotada</span>}
          </div>
          <ColorSwatches
            colors={product.colors}
            activeIdx={colorIdx}
            onChange={onColorChange}
            esgotadas={product.esgotadas}
          />
        </div>
      )}
      {product.sizes && product.sizes.length > 1 && (
        <div className="uni-qv-size-section">
          <div className="uni-qv-section-label">
            Tamanho: <strong>{product.sizes[sizeIdx]}</strong>
          </div>
          <SizePicker
            sizes={product.sizes}
            activeIdx={sizeIdx}
            onChange={onSizeChange}
          />
        </div>
      )}
      <AdicionarAoPedido
        product={product}
        color={color}
        size={sizeForWa}
        image={cardCoverImage(product, color)?.storage_path ?? null}
        esgotada={corEsgotada(product, color)}
      />
      {/* Descrição DEPOIS da cor e do botão: as da Shopee são longas e, no
          celular, empurravam a escolha da cor e o "Comprar" pra muito longe. */}
      {[nomeCurto(product.name) !== product.name ? product.name : null, product.description, product.tagline, product.dimensions, product.weight, product.material].some((v) => v?.trim()) && (
        <section className="uni-pdp-descricao" aria-label="Descrição da peça">
          <h2 className="uni-pdp-descricao-titulo">Sobre a peça</h2>
          {nomeCurto(product.name) !== product.name && <p className="uni-pdp-nome-completo">{product.name}</p>}
          <FichaPeca ficha={product} resumida limite={{ chars: 320, linhas: 6 }} />
        </section>
      )}
    </div>
  );
}
