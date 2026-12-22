'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Reveal } from '@/components/public/primitives/Reveal';
import { ProductCard } from '@/components/public/home/Catalog/ProductCard';
import type { ProductWithRelations } from '@/lib/queries/products';

/**
 * Vitrine das peças escolhidas a dedo no painel ("as que mais vendem").
 *
 * Reusa o card do catálogo de propósito: o cliente reconhece o mesmo objeto,
 * com as mesmas cores, o mesmo preço e o mesmo botão. O que muda é a moldura —
 * um trilho horizontal, não uma grade, porque a seção é uma seleção curta e
 * deve parecer uma vitrine, não um segundo catálogo.
 *
 * Não renderiza nada quando não há destaques: quem não escolheu nenhuma peça
 * no painel simplesmente não ganha uma seção vazia no meio da home.
 *
 * No desktop o trilho ganha setas: mouse não rola de lado, e a barra de
 * rolagem está escondida — sem elas, os cards fora da tela eram inalcançáveis
 * pra quem navega sem trackpad. No celular as setas somem: o dedo já arrasta.
 */
export function Featured({
  products,
  newIds,
  natal,
  onOpenQuickView,
}: {
  products: ProductWithRelations[];
  newIds: string[];
  natal: boolean;
  onOpenQuickView: (product: ProductWithRelations, colorIdx: number) => void;
}) {
  const [selectedColors, setSelectedColors] = useState<Record<string, number>>(
    {},
  );
  const [previewColors, setPreviewColors] = useState<
    Record<string, number | null>
  >({});
  const railRef = useRef<HTMLDivElement>(null);
  const [nav, setNav] = useState({ prev: false, next: false });

  // As setas refletem a posição real: somem na ponta em que não há mais nada.
  const syncNav = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setNav({
      prev: el.scrollLeft > 8,
      next: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    });
  }, []);

  useEffect(() => {
    syncNav();
    window.addEventListener('resize', syncNav);
    return () => window.removeEventListener('resize', syncNav);
  }, [syncNav, products.length]);

  const slide = (dir: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  if (products.length === 0) return null;

  return (
    <section className="uni-featured uni-section" id="destaques">
      <div className="uni-container">
        <Reveal className="uni-featured-head-reveal">
          <div className="uni-featured-head">
            {/* Celular: um título só, encostado na foto do topo, e as bolsas em
                seguida. Antes eram dois títulos (um em cima da foto, outro aqui)
                e nenhuma bolsa aparecia na primeira tela. No Natal quem faz
                esse papel é o TopoNatal, com os enfeites. */}
            {!natal && (
              <div className="uni-featured-topo">
                <h2 className="uni-featured-topo-h">As mais pedidas</h2>
                <p className="uni-featured-topo-p">Direto da nossa loja no Brás</p>
                <a href="#catalogo" className="uni-featured-topo-todas">
                  Ver todas
                </a>
              </div>
            )}
            <div className="uni-section-head uni-featured-head-text">
              <div className="uni-eyebrow uni-eyebrow-wide">
                {natal ? 'Os presentes que mais saem' : 'As mais pedidas'}
              </div>
              <h2 className="uni-h2">
                {natal ? 'Presentes' : 'Destaques'} <em>da casa.</em>
              </h2>
              <p className="uni-section-lede">
                As peças que mais saem do nosso stand no Brás — escolhidas a
                dedo, não por algoritmo.
              </p>
              <a href="#catalogo" className="uni-featured-ver-todas">
                Ver todas as bolsas <span aria-hidden="true">↓</span>
              </a>
            </div>
            {/* As setas moram no cabeçalho, e não flutuando sobre o trilho:
                ali elas cobriam a foto da bolsa — o próprio objeto que a
                seção existe pra mostrar. Aqui também ficam sempre no mesmo
                lugar, em vez de aparecer e sumir em cima do produto. */}
            {(nav.prev || nav.next) && (
              <div className="uni-featured-nav">
                <button
                  type="button"
                  className="uni-featured-arrow"
                  onClick={() => slide(-1)}
                  disabled={!nav.prev}
                  aria-label="Peças anteriores"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
                </button>
                <button
                  type="button"
                  className="uni-featured-arrow"
                  onClick={() => slide(1)}
                  disabled={!nav.next}
                  aria-label="Próximas peças"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
                </button>
              </div>
            )}
          </div>
        </Reveal>
        <div className="uni-featured-frame">
          <div className="uni-featured-rail" ref={railRef} onScroll={syncNav}>
          {products.map((p, i) => (
            <Reveal key={p.id} delay={i * 80} className="uni-featured-item">
              <ProductCard
                product={p}
                isNew={newIds.includes(p.id)}
                selectedColorIdx={selectedColors[p.id] ?? 0}
                previewColorIdx={previewColors[p.id] ?? null}
                onSelectColor={(id, idx) =>
                  setSelectedColors((s) => ({ ...s, [id]: idx }))
                }
                onPreviewColor={(id, idx) =>
                  setPreviewColors((s) => ({ ...s, [id]: idx }))
                }
                onOpenQuickView={onOpenQuickView}
                // A animação de entrada/saída é do filtro do catálogo; aqui a
                // lista é fixa, então nunca há peça entrando nem saindo.
                isLeaving={false}
                isEntering={false}
              />
            </Reveal>
          ))}
          </div>
        </div>
        {/* No celular, a fita de Natal entra no lugar do link de baixo. */}
        {natal && (
          <a href="#catalogo" className="uni-topo-natal-cta">
            Ver presentes
          </a>
        )}
        <a href="#catalogo" className="uni-featured-catalogo">
          <span>
            <strong>Ver o catálogo completo</strong>
            <small>
              Bolsas, mochilas e malas · filtros de cor e preço
            </small>
          </span>
          <span className="uni-featured-catalogo-seta" aria-hidden="true">↓</span>
        </a>
      </div>
    </section>
  );
}
