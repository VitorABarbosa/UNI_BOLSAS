'use client';

import { HeartIcon } from '@/components/public/icons';
import { alternarFavorito, ehFavorito, useFavoritos, type Favorito } from '@/lib/favoritos';

type Peca = Omit<Favorito, 'addedAt'>;

/** Coração por cima da foto do card. */
export function CoracaoDoCard({ peca }: { peca: Peca }) {
  const salva = ehFavorito(useFavoritos(), peca.productId);
  return (
    <button
      type="button"
      className={'uni-fav-card' + (salva ? ' is-salva' : '')}
      aria-pressed={salva}
      aria-label={salva ? `Tirar ${peca.name} dos favoritos` : `Favoritar ${peca.name}`}
      onClick={(e) => {
        e.stopPropagation();
        alternarFavorito(peca);
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <HeartIcon size={18} cheio={salva} />
    </button>
  );
}

/** "Favoritar" na página da bolsa. */
export function BotaoFavoritar({ peca }: { peca: Peca }) {
  const salva = ehFavorito(useFavoritos(), peca.productId);
  return (
    <button type="button" className={'uni-pdp-acao' + (salva ? ' is-salva' : '')} aria-pressed={salva} onClick={() => alternarFavorito(peca)}>
      <HeartIcon size={17} cheio={salva} />
      {salva ? 'Nos favoritos' : 'Favoritar'}
    </button>
  );
}
