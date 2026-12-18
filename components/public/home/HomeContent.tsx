'use client';

import { useState } from 'react';
import { Catalog } from '@/components/public/home/Catalog';
import { Featured } from '@/components/public/home/Featured';
import type { CategoryOption } from '@/components/public/home/Catalog/CategoryFilter';
import { QuickView } from '@/components/public/quickview/QuickView';
import { LookbookCelular, LookbookChamada, type LookDaVitrine } from '@/components/public/home/Lookbook';
import type { ProductWithRelations } from '@/lib/queries/products';
import { SorteioPresente } from '@/components/public/natal/SorteioPresente';
type HomeContentProps = {
  products: ProductWithRelations[];
  featured: ProductWithRelations[];
  categories: CategoryOption[];
  /** Peças cadastradas há pouco — selo "Novidade" e filtro próprio. */
  newIds: string[];
  /** Looks da passarela (a chamada entre Destaques e catálogo). */
  lookbook?: LookDaVitrine[];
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
}: HomeContentProps) {
  const [quickView, setQuickView] = useState<QuickViewState>(null);

  return (
    <>
      {/* Antes do catálogo: é a seleção da casa, e quem chega do hero deve
          bater o olho nela antes de encarar a grade inteira. */}
      <Featured
        products={featured}
        totalCatalogo={products.length}
        newIds={newIds}
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
      {/* Só no Natal: a caixa que sorteia uma bolsa pra presentear. */}
      <SorteioPresente
        products={products}
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
      <LookbookChamada looks={lookbook} />
      <Catalog
        products={products}
        categories={categories}
        newIds={newIds}
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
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
