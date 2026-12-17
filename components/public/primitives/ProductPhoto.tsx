'use client';

import Image from 'next/image';
import type { Enquadre } from '@/lib/catalog/enquadrar';

type ProductPhotoProps = {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
  loading?: 'lazy' | 'eager';
  /** Aplicado só na foto de cima (o parallax do card, por exemplo). */
  style?: React.CSSProperties;
  /** Passa direto pro `next/image` de cima. */
  fetchPriority?: 'high' | 'low' | 'auto';
  /** Enquadramento automático (lib/catalog/enquadrar): recorte em volta da peça ou fundo liso. */
  enquadre?: Enquadre | null;
};

/**
 * Com zoom, a foto aparece maior que o quadro: o `sizes` cresce junto, senão o
 * navegador baixaria uma versão pequena e esticaria. Multiplica só o tamanho
 * final de cada opção ("(max-width: 600px) 48vw" → 48vw × fator).
 */
function sizesComZoom(sizes: string, fator: number): string {
  if (fator <= 1.01) return sizes;
  return sizes
    .split(',')
    .map((parte) => parte.replace(/(\d+(?:\.\d+)?)(vw|px)\s*$/, (_, n: string, u: string) => `${Math.round(Number(n) * fator)}${u}`))
    .join(',');
}

/**
 * Foto de produto que nunca corta a peça.
 *
 * As fotos de anúncio chegam em proporções variadas e o recorte quadrado
 * decepava a bolsa. Aqui a foto entra inteira (`object-fit: contain`) e o
 * espaço que sobra é preenchido por uma cópia desfocada dela mesma — em vez
 * de uma faixa vazia. Foto já quadrada preenche o quadro e o fundo nem
 * aparece.
 *
 * As duas camadas usam a mesma URL, então o navegador baixa um arquivo só.
 */
/**
 * Qualidade das fotos de produto. Acima do padrão (75) porque aqui a textura
 * do material é argumento de venda — precisa estar declarada em
 * `images.qualities` no next.config, senão o otimizador responde 400.
 */
const PHOTO_QUALITY = 90;

export function ProductPhoto({
  src,
  alt,
  sizes,
  className,
  priority,
  loading,
  style,
  fetchPriority,
  enquadre,
}: ProductPhotoProps) {
  // Recorte: a foto inteira é posta maior e deslocada dentro do quadro, de
  // modo que só o quadrado em volta da peça apareça (o quadro corta o resto).
  if (enquadre?.modo === 'recorte') {
    const { x, y, l, a } = enquadre;
    return (
      <div
        className="uni-photo-recorte"
        style={{ left: `${(-x / l) * 100}%`, top: `${(-y / a) * 100}%`, width: `${100 / l}%`, height: `${100 / a}%` }}
      >
        <Image
          src={src}
          alt={alt}
          className={['uni-photo', 'is-recorte', className].filter(Boolean).join(' ')}
          fill
          sizes={sizesComZoom(sizes, 1 / Math.min(l, a))}
          priority={priority}
          loading={loading}
          fetchPriority={fetchPriority}
          quality={PHOTO_QUALITY}
          style={style}
        />
      </div>
    );
  }
  // Foto comprida demais pra cortar: inteira, sobre a cor lisa do fundo dela
  // (no lugar da cópia desfocada).
  if (enquadre?.modo === 'inteira') {
    return (
      <>
        <span className="uni-photo-fundo" style={{ background: enquadre.cor }} aria-hidden="true" />
        <Image
          src={src}
          alt={alt}
          className={['uni-photo', className].filter(Boolean).join(' ')}
          fill
          sizes={sizes}
          priority={priority}
          loading={loading}
          fetchPriority={fetchPriority}
          quality={PHOTO_QUALITY}
          style={style}
        />
      </>
    );
  }
  return (
    <>
      <Image
        src={src}
        alt=""
        aria-hidden="true"
        className="uni-photo-backdrop"
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        fetchPriority={fetchPriority}
        quality={PHOTO_QUALITY}
      />
      <Image
        src={src}
        alt={alt}
        className={['uni-photo', className].filter(Boolean).join(' ')}
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        fetchPriority={fetchPriority}
        quality={PHOTO_QUALITY}
        style={style}
      />
    </>
  );
}
