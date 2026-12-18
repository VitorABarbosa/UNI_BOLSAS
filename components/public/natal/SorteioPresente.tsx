'use client';

import { useMemo, useRef, useState } from 'react';
import { ProductPhoto } from '@/components/public/primitives/ProductPhoto';
import type { ProductWithRelations } from '@/lib/queries/products';
import { cardCoverImage } from '@/lib/product-images';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { productPrice } from '@/lib/product-price';
import { todasEsgotadas } from '@/lib/esgotadas';
import { useNatal } from '@/lib/sazonal';

/**
 * "Não sabe o que dar?": uma caixa de presente que o cliente abre com um
 * toque. Ela balança, a tampa voa, solta confete e mostra uma bolsa sorteada
 * do catálogo, com "Ver o presente" (abre a mesma janela rápida dos cards) e
 * "Abrir outro". Só peças com foto e com alguma cor disponível entram.
 *
 * Só no Natal (lib/sazonal); some sozinha no dia 27.
 */
const CONFETES = Array.from({ length: 18 }, (_, i) => ({
  angulo: (i / 18) * 360 + ((i * 37) % 20),
  distancia: 90 + ((i * 29) % 70),
  cor: ['#C9A14A', '#8E1F25', '#3E8E5A', '#F2D28B', '#E04848'][i % 5],
  atraso: (i % 4) * 30,
}));

type Fase = 'fechada' | 'abrindo' | 'aberta';

export function SorteioPresente({
  products,
  onOpenQuickView,
}: {
  products: ProductWithRelations[];
  onOpenQuickView: (product: ProductWithRelations, colorIdx: number) => void;
}) {
  const natal = useNatal();
  const [fase, setFase] = useState<Fase>('fechada');
  const [escolhida, setEscolhida] = useState<ProductWithRelations | null>(null);
  const [rodada, setRodada] = useState(0);
  const ultimas = useRef<string[]>([]);

  const candidatas = useMemo(
    () =>
      products.filter(
        (p) => !todasEsgotadas(p) && cardCoverImage(p, p.colors[0] ?? null) != null,
      ),
    [products],
  );

  if (!natal || candidatas.length === 0) return null;

  const sortear = () => {
    // Evita repetir as últimas peças sorteadas enquanto houver outras.
    const livres = candidatas.filter((p) => !ultimas.current.includes(p.id));
    const lista = livres.length ? livres : candidatas;
    const p = lista[Math.floor(Math.random() * lista.length)] ?? candidatas[0]!;
    ultimas.current = [p.id, ...ultimas.current].slice(0, Math.min(4, candidatas.length - 1));
    return p;
  };

  const abrir = () => {
    if (fase === 'abrindo') return;
    setEscolhida(sortear());
    setRodada((r) => r + 1);
    const semMovimento =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (semMovimento) {
      setFase('aberta');
      return;
    }
    setFase('abrindo');
    window.setTimeout(() => setFase('aberta'), 900);
  };

  const capa = escolhida ? cardCoverImage(escolhida, escolhida.colors[0] ?? null) : null;
  const preco = escolhida ? productPrice(escolhida) : null;

  return (
    <section className="uni-presente uni-section" aria-labelledby="uni-presente-h">
      <div className="uni-container uni-presente-inner">
        <div className="uni-presente-texto">
          <div className="uni-eyebrow uni-eyebrow-wide">Não sabe o que dar?</div>
          <h2 className="uni-h2" id="uni-presente-h">
            Abra um <em>presente.</em>
          </h2>
          <p className="uni-section-lede">
            Toque na caixa e a gente escolhe uma bolsa pra você presentear. Não gostou? Abra outro.
          </p>
        </div>

        <div className={`uni-presente-palco is-${fase}`}>
          {fase !== 'aberta' && (
            <button
              type="button"
              className="uni-presente-caixa"
              onClick={abrir}
              aria-label="Abrir o presente e sortear uma bolsa"
            >
              <span className="uni-presente-tampa" aria-hidden="true">
                <span className="uni-presente-laco" />
              </span>
              <span className="uni-presente-corpo" aria-hidden="true" />
              <span className="uni-presente-dica" aria-hidden="true">
                Toque pra abrir
              </span>
            </button>
          )}

          {fase !== 'fechada' && (
            <div className="uni-presente-confete" key={`c${rodada}`} aria-hidden="true">
              {CONFETES.map((c, i) => (
                <span
                  key={i}
                  style={
                    {
                      background: c.cor,
                      animationDelay: `${c.atraso}ms`,
                      '--x': `${Math.cos((c.angulo * Math.PI) / 180) * c.distancia}px`,
                      '--y': `${Math.sin((c.angulo * Math.PI) / 180) * c.distancia - 40}px`,
                      '--r': `${(i * 47) % 360}deg`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {fase === 'aberta' && escolhida && (
            <div className="uni-presente-revela" key={`r${rodada}`} aria-live="polite">
              <button
                type="button"
                className="uni-presente-foto"
                onClick={() => onOpenQuickView(escolhida, 0)}
                aria-label={`Ver ${escolhida.name}`}
              >
                {capa && (
                  <ProductPhoto
                    src={publicImageUrl(capa.storage_path)}
                    alt={capa.alt}
                    sizes="(max-width: 768px) 70vw, 280px"
                    enquadre={capa.enquadre}
                  />
                )}
              </button>
              <p className="uni-presente-ey">Seu presente é…</p>
              <p className="uni-presente-nome">{escolhida.name}</p>
              {preco && <p className="uni-presente-preco">{preco.currentLabel}</p>}
              <div className="uni-presente-acoes">
                <button
                  type="button"
                  className="uni-presente-btn is-cheio"
                  onClick={() => onOpenQuickView(escolhida, 0)}
                >
                  Ver o presente
                </button>
                <button type="button" className="uni-presente-btn" onClick={abrir}>
                  Abrir outro 🎁
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
