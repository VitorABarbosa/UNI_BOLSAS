'use client';

import { useState } from 'react';
import { Catalog } from '@/components/public/home/Catalog';
import { Featured } from '@/components/public/home/Featured';
import type { CategoryOption } from '@/components/public/home/Catalog/CategoryFilter';
import { QuickView } from '@/components/public/quickview/QuickView';
import { LookbookCelular, LookbookChamada, type LookDaVitrine } from '@/components/public/home/Lookbook';
import type { ProductWithRelations } from '@/lib/queries/products';
import { CorDoAno } from '@/components/public/home/CorDoAno';
import { useVirada } from '@/hooks/useVirada';

type HomeContentProps = {
  products: ProductWithRelations[];
  featured: ProductWithRelations[];
  categories: CategoryOption[];
  /** Peças cadastradas há pouco — selo "Novidade" e filtro próprio. */
  newIds: string[];
  /** Looks da passarela (a chamada entre Destaques e catálogo). */
  lookbook?: LookDaVitrine[];
  /** Virada do ano no ar? Vem do servidor pra a seção já sair no HTML (a faixa do topo leva até ela). */
  viradaNoServidor: boolean;
};

type QuickViewState = {
  product: ProductWithRelations;
  colorIdx: number;
} | null;

export function HomeContent({
  products,
  featured,
  categories,
  newIds,
  lookbook = [],
  viradaNoServidor,
}: HomeContentProps) {
  const virada = useVirada(viradaNoServidor);
  // Ficam aqui, e não no catálogo, porque "a cor do seu ano" também filtra.
  const [activeCat, setActiveCat] = useState('todos');
  const [cor, setCor] = useState<string | null>(null);
  const [quickView, setQuickView] = useState<QuickViewState>(null);

  return (
    <>
      {/* Antes do catálogo: é a seleção da casa, e quem chega do hero deve
          bater o olho nela antes de encarar a grade inteira. */}
      <Featured
        products={featured}
        newIds={newIds}
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
      <LookbookChamada looks={lookbook} />
      <Catalog
        products={products}
        categories={categories}
        newIds={newIds}
        activeCat={activeCat}
        onActiveCat={setActiveCat}
        cor={cor}
        onCor={setCor}
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
      {/* Só na virada do ano. Depois do catálogo, pra ajudar quem viu tudo e
          ainda não escolheu. */}
      {virada && (
        <CorDoAno
          products={products}
          onOpenQuickView={(product, colorIdx) =>
            setQuickView({ product, colorIdx })
          }
          onVerCor={(familia) => {
            setActiveCat('todos');
            setCor(familia);
            document.getElementById('catalogo-lista')?.scrollIntoView();
          }}
        />
      )}
      {/* No celular o lookbook vem DEPOIS do catálogo: quem chega quer ver
          as peças primeiro. (No computador, a chamada fica antes e a
          passarela inteira vem depois, em page.tsx.) */}
      <LookbookCelular looks={lookbook} />
      {quickView && (
        <QuickView
          product={quickView.product}
          initialColorIdx={quickView.colorIdx}
          onClose={() => setQuickView(null)}
        />
      )}
    </>
  );
}
