'use client';

import { useEffect, useRef } from 'react';

export type CategoryOption = { id: string; label: string };

type CategoryFilterProps = {
  categories: CategoryOption[];
  activeCat: string;
  counts: Record<string, number>;
  onChange: (id: string) => void;
};

export function CategoryFilter({
  categories,
  activeCat,
  counts,
  onChange,
}: CategoryFilterProps) {
  const trilhoRef = useRef<HTMLDivElement>(null);

  // No celular as categorias rolam de lado: a escolhida vem pro meio, mesmo
  // quando a escolha foi feita fora daqui. Rola só o trilho, nunca a página.
  useEffect(() => {
    const trilho = trilhoRef.current;
    const botao = trilho?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!trilho || !botao) return;
    const t = trilho.getBoundingClientRect();
    const b = botao.getBoundingClientRect();
    trilho.scrollBy({ left: b.left + b.width / 2 - (t.left + t.width / 2), behavior: 'smooth' });
  }, [activeCat]);

  return (
    <div
      ref={trilhoRef}
      className="uni-cat-filter"
      role="tablist"
      aria-label="Filtrar por categoria"
    >
      {categories.map((c) => (
        <button
          key={c.id}
          role="tab"
          data-cat={c.id}
          aria-selected={activeCat === c.id}
          className={'uni-cat-btn ' + (activeCat === c.id ? 'is-active' : '')}
          onClick={() => onChange(c.id)}
        >
          {c.label}
          <span className="uni-cat-count">{counts[c.id] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}
