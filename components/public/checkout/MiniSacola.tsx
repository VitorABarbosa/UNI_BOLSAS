'use client';

import Image from 'next/image';
import { usePedido } from '@/hooks/usePedido';
import { formatPriceBRL } from '@/lib/format';
import { abrirPedido, resumoPedido } from '@/lib/pedido';
import { publicImageUrl } from '@/lib/supabase/image-url';

/** No cadastro, a cliente continua vendo o que está comprando. */
export function MiniSacola() {
  const itens = usePedido();
  if (itens.length === 0) return null;
  const { pecas, total } = resumoPedido(itens);
  return (
    <button type="button" className="uni-mini-sacola" onClick={abrirPedido}>
      <span className="uni-mini-sacola-fotos" aria-hidden="true">
        {itens.slice(0, 3).map((i) => (
          <i key={i.key}>{i.image && <Image src={publicImageUrl(i.image)} alt="" fill sizes="56px" />}</i>
        ))}
      </span>
      <span className="uni-mini-sacola-txt">
        <strong>{formatPriceBRL(total)}</strong>
        <small>
          {pecas} {pecas === 1 ? 'peça' : 'peças'}
        </small>
      </span>
      <span className="uni-mini-sacola-ver">Ver sacola</span>
    </button>
  );
}
