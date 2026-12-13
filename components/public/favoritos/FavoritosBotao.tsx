'use client';

import Link from 'next/link';
import { HeartIcon } from '@/components/public/icons';
import { useFavoritos } from '@/lib/favoritos';

/** Atalho do topo pros favoritos — só aparece quando há alguma. */
export function FavoritosBotao() {
  const n = useFavoritos().length;
  if (n === 0) return null;
  return (
    <Link href="/favoritos" className="uni-pedido-icone uni-fav-topo" aria-label={`Favoritos, ${n} ${n === 1 ? 'bolsa' : 'bolsas'}`} prefetch={false}>
      <HeartIcon size={19} cheio />
      <span className="uni-pedido-icone-n">{n > 99 ? '99+' : n}</span>
    </Link>
  );
}
