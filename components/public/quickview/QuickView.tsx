'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ProductPhoto } from '@/components/public/primitives/ProductPhoto';
import { CloseIcon } from '@/components/public/icons';
import { AdicionarAoPedido } from '@/components/public/pedido/AdicionarAoPedido';
import { QuickViewBuyBar } from '@/components/public/pdp/PdpBuyBar';
import { FichaPeca, type Ficha } from '@/components/public/pdp/FichaPeca';
import type { ProductWithRelations } from '@/lib/queries/products';
import { corEsgotada } from '@/lib/esgotadas';
import { cardCoverImage, galleryImages } from '@/lib/product-images';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { PEDIDO_CONTINUAR_EVENT } from '@/lib/pedido';
import { productPrice } from '@/lib/product-price';
import { DESCONTO_PIX, PEDIDO_MINIMO_FRASE, PRECO_DE_TODOS, precoNoPix } from '@/lib/content/atacado';
import { nomeCurto } from '@/lib/content/nome-curto';
import { formatPriceBRL } from '@/lib/format';
import { SITE_URL } from '@/lib/seo';
import { BotaoFavoritar } from '@/components/public/favoritos/BotaoFavorito';
import { Compartilhar } from '@/components/public/favoritos/Compartilhar';

type QuickViewProps = {
  product: ProductWithRelations;
  initialColorIdx: number;
  onClose: () => void;
};

const QV_SIZES = '(max-width: 1080px) 100vw, 700px';

export function QuickView({
  product,
  initialColorIdx,
  onClose,
}: QuickViewProps) {
  const [colorIdx, setColorIdx] = useState(initialColorIdx ?? 0);
  const [imgIdx, setImgIdx] = useState(0);
  const [sizeIdx, setSizeIdx] = useState(0);
  // A ficha (descrição, medidas…) vem de /api/produto/<id> ao abrir.
  // Guardada junto do id pra uma resposta atrasada não aparecer na peça
  // errada se a janela trocar de peça no meio do caminho.
  const [fichaCarregada, setFichaCarregada] = useState<{
    id: string;
    ficha: Ficha;
  } | null>(null);
  const ficha =
    fichaCarregada?.id === product.id ? fichaCarregada.ficha : null;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const janelaRef = useRef<HTMLDivElement | null>(null);
  /** Evita que o scroll programático (clique na miniatura) vire "swipe". */
  const syncingRef = useRef(false);

  const color = product.colors[colorIdx] ?? product.colors[0] ?? null;
  const images = galleryImages(product, color);
  const price = productPrice(product);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/produto/${product.id}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Ficha>) : null))
      .then((f) => {
        if (f) setFichaCarregada({ id: product.id, ficha: f });
      })
      // Sem rede ou peça fora do ar: a janela segue com a frase curta.
      .catch(() => {});
    return () => ctrl.abort();
  }, [product.id]);

  useEffect(() => {
    setImgIdx(0);
    stageRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [colorIdx]);

  useEffect(() => {
    // Trava o fundo sem perder a posição da rolagem ao fechar (no iOS,
    // `overflow: hidden` sozinho deixa a página voltar pro topo).
    const scrollY = window.scrollY;
    const body = document.body;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      // Com a sacola aberta por cima, o Esc fecha só ela.
      if (e.key === 'Escape' && !document.querySelector('.uni-pedido-overlay')) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(PEDIDO_CONTINUAR_EVENT, onClose);
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      // Na hora, sem a rolagem animada do site: com ela, a página "voava" do
      // topo até aqui a cada peça fechada, e o checkout abria no meio.
      window.scrollTo({ top: scrollY, behavior: 'instant' });
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(PEDIDO_CONTINUAR_EVENT, onClose);
    };
  }, [onClose]);

  /** Mantém o índice ativo em sincronia com o swipe do usuário. */
  const onStageScroll = () => {
    const el = stageRef.current;
    if (!el || syncingRef.current || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setImgIdx((current) => (current === idx ? current : idx));
  };

  const goToImage = (i: number) => {
    setImgIdx(i);
    const el = stageRef.current;
    if (!el) return;
    syncingRef.current = true;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    window.setTimeout(() => {
      syncingRef.current = false;
    }, 450);
  };

  const sizeForWa =
    product.sizes && product.sizes.length > 1
      ? product.sizes[sizeIdx]
      : undefined;

  return (
    <div
      className="uni-qv-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes ${product.name}`}
    >
      <div className="uni-qv-modal" ref={janelaRef} onClick={(e) => e.stopPropagation()}>
        <button className="uni-qv-close" onClick={onClose} aria-label="Fechar">
          <CloseIcon size={16} />
        </button>
        <div className="uni-qv-gallery">
          <div
            className="uni-qv-thumbs"
            role="tablist"
            aria-label="Imagens da galeria"
          >
            {images.map((img, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={imgIdx === i}
                className={'uni-qv-thumb ' + (imgIdx === i ? 'is-active' : '')}
                onClick={() => goToImage(i)}
              >
                <Image
                  src={publicImageUrl(img.storage_path)}
                  alt={`${product.name} ${color?.name ?? ''} #${i + 1}`}
                  fill
                  sizes="80px"
                />
              </button>
            ))}
          </div>
          {/* Um único palco com scroll-snap: arrasta no celular, é clicado pelas
              miniaturas no desktop. Cada foto é baixada uma vez só. */}
          <div
            className="uni-qv-stage"
            ref={stageRef}
            onScroll={onStageScroll}
            aria-live="polite"
          >
            {images.map((img, i) => (
              <div className="uni-qv-slide" key={i}>
                <ProductPhoto
                  src={publicImageUrl(img.storage_path)}
                  alt={img.alt}
                  sizes={QV_SIZES}
                  priority={i === 0}
                  enquadre={img.enquadre}
                />
              </div>
            ))}
            {images.length === 0 && (
              <div className="uni-qv-slide is-empty">
                <span>Sem imagens disponíveis.</span>
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="uni-qv-dots" role="tablist" aria-label="Foto">
              {images.map((_, i) => (
                <button
                  key={i}
                  role="tab"
                  aria-selected={imgIdx === i}
                  aria-label={`Foto ${i + 1}`}
                  className={'uni-qv-dot ' + (imgIdx === i ? 'is-active' : '')}
                  onClick={() => goToImage(i)}
                />
              ))}
            </div>
          )}
        </div>
        <div className="uni-qv-info">
          <div className="uni-qv-eyebrow">
            {product.category?.label ?? ''}
            {product.badge ? ' · ' + product.badge : ''}
          </div>
          <h2 className="uni-qv-name">{nomeCurto(product.name)}</h2>
          <div className="uni-qv-price-row">
            <span className="uni-qv-price">{price.currentLabel}</span>
            {price.originalLabel && (
              <>
                <s className="uni-qv-price-was">{price.originalLabel}</s>
                <span className="uni-qv-price-off">-{price.discountPct}%</span>
              </>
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
              <div className="uni-qv-swatch-row">
                {product.colors.map((c, i) => (
                  <button
                    key={c.id}
                    className={
                      'uni-swatch ' + (colorIdx === i ? 'is-selected' : '') + (product.esgotadas?.includes(c.id) ? ' is-esgotada' : '')
                    }
                    style={{
                      width: 26,
                      height: 26,
                      background: c.accent_hex
                        ? `linear-gradient(135deg, ${c.hex} 0% 60%, ${c.accent_hex} 60% 100%)`
                        : c.hex,
                    }}
                    onClick={() => setColorIdx(i)}
                    aria-label={`Cor ${c.name}${product.esgotadas?.includes(c.id) ? ' (esgotada)' : ''}`}
                    title={product.esgotadas?.includes(c.id) ? `${c.name} · esgotada` : c.name}
                  />
                ))}
              </div>
            </div>
          )}
          {product.sizes && product.sizes.length > 1 && (
            <div className="uni-qv-size-section">
              <div className="uni-qv-section-label">
                Tamanho: <strong>{product.sizes[sizeIdx]}</strong>
              </div>
              <div className="uni-qv-size-row">
                {product.sizes.map((s, i) => (
                  <button
                    key={s}
                    className={
                      'uni-qv-size-chip ' + (sizeIdx === i ? 'is-selected' : '')
                    }
                    onClick={() => setSizeIdx(i)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          <AdicionarAoPedido
            product={product}
            color={color}
            size={sizeForWa}
            image={cardCoverImage(product, color)?.storage_path ?? null}
            className="uni-qv-cta"
            esgotada={corEsgotada(product, color)}
          />
          {/* Descrição depois do botão de compra: a das peças importadas é uma
              lista longa e empurrava o "Adicionar" para fora da tela. A ficha
              chega logo depois de abrir (não vem com o catálogo); até lá fica
              a frase curta da peça, se houver. */}
          <FichaPeca
            ficha={
              ficha ?? {
                description: null,
                tagline: product.tagline,
                dimensions: null,
                weight: null,
                material: null,
              }
            }
            resumida
          />
        </div>
      </div>
      <QuickViewBuyBar
        janelaRef={janelaRef}
        product={product}
        color={color}
        size={sizeForWa}
        image={cardCoverImage(product, color)?.storage_path ?? null}
      />
    </div>
  );
}
