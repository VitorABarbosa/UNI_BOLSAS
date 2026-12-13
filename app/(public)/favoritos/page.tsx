import type { Metadata } from 'next';
import { ListaFavoritos } from '@/components/public/favoritos/ListaFavoritos';

export const metadata: Metadata = {
  title: 'Favoritos · Uni Bolsas',
  description: 'As bolsas que você salvou na Uni Bolsas.',
  robots: { index: false },
};

export default function FavoritosPage() {
  return (
    <div className="uni-section uni-favs">
      <div className="uni-container">
        <div className="uni-eyebrow uni-eyebrow-wide">Salvas por você</div>
        <h1 className="uni-h1">
          Seus <em>favoritos.</em>
        </h1>
        <ListaFavoritos />
      </div>
    </div>
  );
}
