'use client';

import { useNatal } from '@/lib/sazonal';

/**
 * Neve leve por cima do site inteiro: poucos flocos, devagar, sem pegar
 * clique e por baixo do cabeçalho e da sacola. Some com "reduzir movimento"
 * do aparelho e depois do dia 26.
 */
const FLOCOS = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 53) % 100,
  tamanho: 3 + ((i * 7) % 4),
  duracao: 12 + ((i * 5) % 9),
  atraso: -((i * 13) % 12),
  deriva: ((i % 3) - 1) * 18,
}));

export function NeveNatal() {
  if (!useNatal()) return null;
  return (
    <div className="uni-neve is-tela" aria-hidden="true">
      {FLOCOS.map((f, i) => (
        <span
          key={i}
          style={
            {
              left: `${f.left}%`,
              width: f.tamanho,
              height: f.tamanho,
              animationDuration: `${f.duracao}s`,
              animationDelay: `${f.atraso}s`,
              '--deriva': `${f.deriva}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
