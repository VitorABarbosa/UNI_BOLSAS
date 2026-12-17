'use client';

import { useEffect, useState } from 'react';
import { COMPRA_NO_SITE } from '@/lib/contas/ligado';
import { BagIcon } from '@/components/public/icons';
import {
  itemDaPeca,
  type PecaDoPedido,
} from '@/components/public/pedido/AdicionarAoPedido';
import { usePedido } from '@/hooks/usePedido';
import { PEDIDO_MINIMO_CURTO } from '@/lib/content/atacado';
import { abrirPedido, adicionarAoPedido, resumoPedido } from '@/lib/pedido';
import { productPrice } from '@/lib/product-price';
import { corEsgotada } from '@/lib/esgotadas';
import type { Database } from '@/types/db';

type ColorRow = Database['public']['Tables']['product_colors']['Row'];

type PdpBuyBarProps = {
  product: PecaDoPedido;
  color: Pick<ColorRow, 'name' | 'id'> | null;
  size?: string;
  image: string | null;
};

/**
 * Barra fixa no rodapé — só aparece no celular (CSS).
 *
 * O bloco de quantidade fica no meio da página, depois da descrição e das
 * medidas; esta barra acompanha a rolagem pra peça entrar no pedido de onde a
 * pessoa estiver. Com o pedido já começado, ela também leva até ele.
 */
export function PdpBuyBar({ product, color, size, image }: PdpBuyBarProps) {
  const price = productPrice(product);
  const { pecas } = resumoPedido(usePedido());
  const esgotada = corEsgotada(product, color);
  // Some enquadrando o botão "Comprar" da própria página: dois "Comprar" na
  // mesma tela, um em cima do outro, confundiam. Volta quando ele sai de vista.
  const [botaoNaTela, setBotaoNaTela] = useState(false);
  useEffect(() => {
    const alvo = document.querySelector('.uni-pdp .uni-add-row');
    if (!alvo || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([e]) => setBotaoNaTela(Boolean(e?.isIntersecting)), { threshold: 0.2 });
    obs.observe(alvo);
    return () => obs.disconnect();
  }, []);
  return (
    <div className={'uni-pdp-buybar' + (botaoNaTela ? ' is-escondida' : '')} inert={botaoNaTela}>
      <div className="uni-pdp-buybar-price">
        <span className="uni-pdp-buybar-label">
          {price.isPromo
            ? `${price.originalLabel} · -${price.discountPct}%`
            : PEDIDO_MINIMO_CURTO}
        </span>
        <strong className={price.isPromo ? 'is-promo' : undefined}>
          {price.currentLabel}
        </strong>
      </div>
      {pecas > 0 && (
        <button
          type="button"
          className="uni-pdp-buybar-pedido"
          onClick={abrirPedido}
          aria-label={`Ver pedido, ${pecas} ${pecas === 1 ? 'peça' : 'peças'}`}
        >
          <BagIcon size={18} />
          <span>{pecas}</span>
        </button>
      )}
      <button
        type="button"
        className="uni-pdp-buybar-cta"
        disabled={esgotada}
        onClick={() => !esgotada && adicionarAoPedido(itemDaPeca(product, color, size, image))}
      >
        {esgotada ? (
          'Cor esgotada'
        ) : (
          <>
            <BagIcon size={16} />
            {COMPRA_NO_SITE ? 'Comprar' : 'Adicionar'}
          </>
        )}
      </button>
    </div>
  );
}
