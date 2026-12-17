'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pecasFavoritas, type PecaFavorita } from '@/app/(public)/conta/_favoritos';
import { HeartIcon } from '@/components/public/icons';
import { tirarFavorito, useFavoritos } from '@/lib/favoritos';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { PEDIDO_MINIMO_CURTO } from '@/lib/content/atacado';

/** As favoritas, com foto e preço de agora (as que saíram do site aparecem marcadas). */
export function ListaFavoritos() {
  const lista = useFavoritos();
  const [atuais, setAtuais] = useState<Map<string, PecaFavorita> | null>(null);
  const ids = lista.map((f) => f.productId).join(',');

  useEffect(() => {
    let vivo = true;
    void pecasFavoritas(ids ? ids.split(',') : [])
      .then((r) => vivo && setAtuais(new Map(r.map((p) => [p.id, p]))))
      .catch(() => vivo && setAtuais(new Map()));
    return () => {
      vivo = false;
    };
  }, [ids]);

  if (lista.length === 0) {
    return (
      <div className="uni-favs-vazio">
        <HeartIcon size={28} />
        <p>Toque no coração de uma bolsa para guardar aqui e achar depois com facilidade.</p>
        <Link href="/#catalogo" className="uni-pedido-btn">
          Ver o catálogo
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="uni-favs-n">
        {lista.length} {lista.length === 1 ? 'bolsa salva' : 'bolsas salvas'} · preço de atacado {PEDIDO_MINIMO_CURTO.toLowerCase()}
      </p>
      <ul className="uni-favs-grid">
        {lista.map((f) => {
          const a = atuais?.get(f.productId);
          const saiu = atuais != null && !a;
          const foto = a?.foto ?? f.image;
          return (
            <li key={f.productId} className={'uni-favs-item' + (saiu ? ' is-saiu' : '')}>
              <Link href={`/produtos/${a?.slug ?? f.slug}`} className="uni-favs-foto" aria-label={`Ver ${f.name}`}>
                {foto ? <Image src={publicImageUrl(foto)} alt="" fill sizes="(max-width: 600px) 48vw, 300px" /> : null}
                {saiu && <span className="uni-favs-saiu">Saiu do site</span>}
              </Link>
              <button type="button" className="uni-fav-card is-salva" aria-label={`Tirar ${f.name} dos favoritos`} onClick={() => tirarFavorito(f.productId)}>
                <HeartIcon size={18} cheio />
              </button>
              <Link href={`/produtos/${a?.slug ?? f.slug}`} className="uni-favs-nome">
                {a?.nome ?? f.name}
              </Link>
              {a && (
                <span className="uni-favs-preco">
                  {a.preco} {a.de && <s>{a.de}</s>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
