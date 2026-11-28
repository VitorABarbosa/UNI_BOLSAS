/**
 * Fundo "aesthetic" de cada look: itens que combinam com o tema (xícara e
 * croissant no brunch, taça e brilho na festa...) desenhados em traço fino,
 * na cor do look, espalhados em volta da modelo. Tudo em SVG: não baixa nada.
 */
import type { CSSProperties, ReactNode } from 'react';

const I: Record<string, ReactNode> = {
  taca: <path d="M16 6h16c0 10-3 16-8 16s-8-6-8-16zM24 22v16M17 40h14M17 12h14" />,
  brilho: <path d="M24 6c2 10 8 16 18 18-10 2-16 8-18 18-2-10-8-16-18-18 10-2 16-8 18-18z" />,
  lua: <path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z" />,
  laco: <path d="M24 24c-6-8-16-9-16-1s10 8 16 1zm0 0c6-8 16-9 16-1s-10 8-16 1zm-2 2-4 12m8-12 4 12" />,
  batom: <path d="M17 24h14v18H17zM20 24V13l8-5v16M17 30h14" />,
  estrela: <path d="m24 7 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" />,
  oculos: <path d="M4 22h16v4a7 7 0 0 1-14 0zm24 0h16v4a7 7 0 0 1-14 0zM20 23c2-2 6-2 8 0M4 22l-1-4m45 4 1-4" />,
  flor: (
    <>
      <circle cx="24" cy="24" r="4" />
      <path d="M24 20c-4-8 4-8 0 0zm0 8c-4 8 4 8 0 0zm-4-4c-8-4-8 4 0 0zm8 0c8-4 8 4 0 0zm-7-3c-7-6-9 1 0 0zm6 6c7 6 9-1 0 0zm0-6c6-7-1-9 0 0zm-6 6c-6 7 1 9 0 0z" />
    </>
  ),
  perfume: <path d="M14 20h20v20a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2zM20 20v-5h8v5M22 15v-4h4v4M28 12h6M19 30h10" />,
  sol: (
    <>
      <circle cx="24" cy="24" r="8" />
      <path d="M24 6v6m0 24v6M6 24h6m24 0h6M11 11l4 4m18 18 4 4M37 11l-4 4M15 33l-4 4" />
    </>
  ),
  folha: <path d="M10 40C10 20 22 8 40 8c0 18-12 30-30 32zM10 40 30 18M18 32l-1-8m7 1h-7m12-7-1-6m5 2h-5" />,
  limao: (
    <>
      <circle cx="24" cy="24" r="15" />
      <circle cx="24" cy="24" r="11" />
      <path d="M24 13v22M13 24h22m-19-8 16 16m0-16L16 32" />
    </>
  ),
  concha: <path d="M24 40 8 22c4-10 28-10 32 0zM24 40l-8-21m8 21V14m0 26 8-21m-8 21-13-15m13 15 13-15M20 40h8" />,
  xicara: <path d="M10 20h22v8a11 11 0 0 1-22 0zM32 23h3a5 5 0 0 1 0 10h-4M6 42h30M17 6c-2 3 2 5 0 8m6-8c-2 3 2 5 0 8m6-8c-2 3 2 5 0 8" />,
  caneta: <path d="M34 6l8 8-22 22-10 2 2-10zM30 10l8 8M12 36l-6 6" />,
  relogio: (
    <>
      <circle cx="24" cy="24" r="11" />
      <path d="M24 17v7l5 3M19 13l2-7h6l2 7m-10 22 2 7h6l2-7" />
    </>
  ),
  coracao: <path d="M24 40S8 30 8 18a8 8 0 0 1 16-4 8 8 0 0 1 16 4c0 12-16 22-16 22z" />,
  fone: <path d="M8 30v-6a16 16 0 0 1 32 0v6M8 30h6v10H8zm26 0h6v10h-6z" />,
  aviao: <path d="M42 8 6 22l13 5 5 13 4-9 9 6zM19 27l23-19" />,
  passaporte: (
    <>
      <path d="M12 6h22a2 2 0 0 1 2 2v32a2 2 0 0 1-2 2H12zM18 34h12" />
      <circle cx="24" cy="20" r="6" />
      <path d="M18 20h12M24 14c-3 4-3 8 0 12m0-12c3 4 3 8 0 12" />
    </>
  ),
  pin: (
    <>
      <path d="M24 42S10 28 10 19a14 14 0 0 1 28 0c0 9-14 23-14 23z" />
      <circle cx="24" cy="19" r="5" />
    </>
  ),
  haltere: <path d="M14 16v16M9 19v10M34 16v16M39 19v10M14 24h20" />,
  garrafa: <path d="M19 6h10v5l3 5v24a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V16l3-5zM16 22h16M16 34h16" />,
  tenis: <path d="M5 34v-9l9-9 6 6c5 3 11 3 15 5 5 2 8 5 8 8v3H5zM5 34h38M16 21l3 3m-6 0 3 3m6-2 2-3" />,
  onda: <path d="M4 20c5-6 9-6 14 0s9 6 14 0 9-6 14 0M4 30c5-6 9-6 14 0s9 6 14 0 9-6 14 0" />,
  livro: <path d="M24 12c-6-4-14-4-18-2v28c4-2 12-2 18 2 6-4 14-4 18-2V10c-4-2-12-2-18 2zm0 0v28" />,
  lapis: <path d="m32 6 10 10-24 24H8V30zM28 10l10 10M8 40l4-4" />,
  croissant: <path d="M5 31c4-13 34-13 38 0-4 4-11 6-19 6S9 35 5 31zM15 24l3 11m6-13v14m9-13-3 12M5 31l-1 4m40-4 1 4" />,
  grao: <path d="M24 9c8 0 12 7 12 15s-4 15-12 15-12-7-12-15 4-15 12-15zm0 0c-4 6 4 24 0 30" />,
};

/** Itens de cada look, na ordem das posições abaixo. */
const TEMAS: Record<number, string[]> = {
  1: ['taca', 'brilho', 'lua', 'laco', 'batom', 'estrela', 'brilho'],
  2: ['oculos', 'flor', 'laco', 'perfume', 'brilho', 'flor', 'estrela'],
  3: ['sol', 'folha', 'oculos', 'limao', 'concha', 'folha', 'brilho'],
  4: ['xicara', 'caneta', 'oculos', 'relogio', 'folha', 'livro', 'brilho'],
  5: ['caneta', 'perfume', 'relogio', 'laco', 'brilho', 'xicara', 'estrela'],
  6: ['fone', 'oculos', 'coracao', 'flor', 'brilho', 'estrela', 'coracao'],
  7: ['aviao', 'passaporte', 'sol', 'pin', 'estrela', 'oculos', 'brilho'],
  8: ['haltere', 'garrafa', 'tenis', 'brilho', 'coracao', 'fone', 'estrela'],
  9: ['concha', 'sol', 'onda', 'folha', 'oculos', 'limao', 'brilho'],
  10: ['livro', 'lapis', 'coracao', 'flor', 'fone', 'estrela', 'brilho'],
  11: ['xicara', 'croissant', 'grao', 'flor', 'coracao', 'grao', 'brilho'],
  12: ['tenis', 'garrafa', 'haltere', 'brilho', 'fone', 'coracao', 'estrela'],
};

/** [x %, y %, tamanho px, giro °] — fogem do centro, onde fica a modelo. */
const LUGARES = {
  palco: [
    [60, 10, 54, 8],
    [85, 16, 96, 10],
    [95, 40, 60, -8],
    [86, 62, 86, 14],
    [96, 80, 50, -16],
    [45, 90, 56, -12],
    [44, 10, 38, 0],
  ],
  cartao: [
    [80, 20, 54, 12],
    [8, 44, 50, -14],
    [84, 46, 44, -6],
    [12, 70, 46, 10],
    [86, 70, 40, 18],
    [56, 15, 30, -10],
    [6, 30, 24, 0],
  ],
} as const;

export function LookEnfeites({ look, onde }: { look: number; onde: 'palco' | 'cartao' }) {
  const itens = TEMAS[look];
  if (!itens) return null;
  return (
    <div className={`uni-enf uni-enf-${onde}`} aria-hidden="true">
      {LUGARES[onde].map(([x, y, t, g], i) => {
        const nome = itens[i % itens.length]!;
        return (
          <span
            key={i}
            className="uni-enf-i"
            style={{ left: `${x}%`, top: `${y}%`, width: t, height: t, '--g': `${g}deg`, '--d': `${i * -1.3}s` } as CSSProperties}
          >
            <svg viewBox="0 0 48 48">{I[nome]}</svg>
          </span>
        );
      })}
    </div>
  );
}
