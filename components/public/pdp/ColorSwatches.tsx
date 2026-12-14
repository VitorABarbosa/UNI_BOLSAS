'use client';

import type { Database } from '@/types/db';

type ColorRow = Database['public']['Tables']['product_colors']['Row'];

type ColorSwatchesProps = {
  colors: ColorRow[];
  activeIdx: number;
  onChange: (idx: number) => void;
  /** Ids das cores esgotadas: aparecem riscadas (dá pra ver, não dá pra comprar). */
  esgotadas?: string[];
};

export function ColorSwatches({ colors, activeIdx, onChange, esgotadas }: ColorSwatchesProps) {
  return (
    <div className="uni-qv-swatch-row">
      {colors.map((c, i) => (
        <button
          key={c.id}
          className={'uni-swatch ' + (activeIdx === i ? 'is-selected' : '') + (esgotadas?.includes(c.id) ? ' is-esgotada' : '')}
          style={{
            width: 30,
            height: 30,
            background: c.accent_hex
              ? `linear-gradient(135deg, ${c.hex} 0% 60%, ${c.accent_hex} 60% 100%)`
              : c.hex,
          }}
          onClick={() => onChange(i)}
          aria-label={`Cor ${c.name}${esgotadas?.includes(c.id) ? ' (esgotada)' : ''}`}
          title={esgotadas?.includes(c.id) ? `${c.name} · esgotada` : c.name}
        />
      ))}
    </div>
  );
}
