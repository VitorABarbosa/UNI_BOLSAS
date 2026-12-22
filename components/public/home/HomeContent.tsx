'use client';

import { useState } from 'react';
import { Catalog } from '@/components/public/home/Catalog';
import { Featured } from '@/components/public/home/Featured';
import type { CategoryOption } from '@/components/public/home/Catalog/CategoryFilter';
import { QuickView } from '@/components/public/quickview/QuickView';
import { LookbookCelular, LookbookChamada, type LookDaVitrine } from '@/components/public/home/Lookbook';
import type { ProductWithRelations } from '@/lib/queries/products';
import { SorteioPresente } from '@/components/public/natal/SorteioPresente';
import { TopoNatal } from '@/components/public/natal/TopoNatal';
import { useNatal } from '@/lib/sazonal';

type HomeContentProps = {
  products: ProductWithRelations[];
  featured: ProductWithRelations[];
  categories: CategoryOption[];
  /** Peças cadastradas há pouco — selo "Novidade" e filtro próprio. */
  newIds: string[];
  /** Looks da passarela (a chamada entre Destaques e catálogo). */
  lookbook?: LookDaVitrine[];
  /** É Natal? Vem do servidor pra o topo já sair certo no HTML. */
  natalNoServidor: boolean;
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
  natalNoServidor,
}: HomeContentProps) {
  const natal = useNatal(natalNoServidor);
  // Fica aqui, e não no catálogo, porque os enfeites do topo também filtram.
  const [activeCat, setActiveCat] = useState('todos');
  const [quickView, setQuickView] = useState<QuickViewState>(null);

  return (
    <>
      {natal && (
        <TopoNatal products={products} categories={categories} onCategoria={setActiveCat} />
      )}
      {/* Antes do catálogo: é a seleção da casa, e quem chega do hero deve
          bater o olho nela antes de encarar a grade inteira. */}
      <Featured
        products={featured}
        natal={natal}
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
        onOpenQuickView={(product, colorIdx) =>
          setQuickView({ product, colorIdx })
        }
      />
      {/* Só no Natal: a caixa que sorteia uma bolsa pra presentear. Depois do
          catálogo, pra ajudar quem viu tudo e ainda não escolheu. */}
      <SorteioPresente
        products={products}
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
