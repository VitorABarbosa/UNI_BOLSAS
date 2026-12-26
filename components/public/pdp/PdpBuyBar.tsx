'use client';

import { useEffect, useState, type RefObject } from 'react';
import { COMPRA_NO_SITE } from '@/lib/contas/ligado';
import { BagIcon } from '@/components/public/icons';
import {
  itemDaPeca,
  type PecaDoPedido,
} from '@/components/public/pedido/AdicionarAoPedido';
import { usePedido } from '@/hooks/usePedido';
import { useRolandoPraBaixo } from '@/hooks/useRolandoPraBaixo';
import { abrirPedido, adicionarAoPedido, resumoPedido } from '@/lib/pedido';
import { productPrice } from '@/lib/product-price';
import { DESCONTO_PIX, precoNoPix } from '@/lib/content/atacado';
import { formatPriceBRL } from '@/lib/format';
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
 * Leva a peça pro pedido de onde a pessoa estiver e, com o pedido começado,
 * leva até ele. Pra nunca ficar no caminho, ela sai de cena:
 *  - enquanto o "Comprar" da própria página está na tela (dois iguais, um
 *    em cima do outro, confundiam);
 *  - enquanto a pessoa ROLA PRA BAIXO lendo (a descrição e as medidas ficam
 *    livres) — basta subir um pouco que ela volta;
 *  - quando chegam as outras peças, o "Boas festas" ou o rodapé: ali a pessoa
 *    já passou desta bolsa, e a barra cobria os cards e os links;
 *  - (no CSS) com sacola, menu ou foto ampliada abertos, e com o teclado
 *    aberto num campo.
 */
export function PdpBuyBar({ product, color, size, image }: PdpBuyBarProps) {
  const [botaoNaTela, setBotaoNaTela] = useState(false);
  const [passouDaPeca, setPassouDaPeca] = useState(false);
  const descendo = useRolandoPraBaixo();

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const botao = document.querySelector('.uni-pdp .uni-add-row');
    const obsBotao = new IntersectionObserver(([e]) => setBotaoNaTela(Boolean(e?.isIntersecting)), { threshold: 0.2 });
    if (botao) obsBotao.observe(botao);

    // O que vem depois da peça: basta um deles aparecer pra barra sair.
    const naTela = new Set<Element>();
    const obsFim = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) naTela.add(e.target);
        else naTela.delete(e.target);
      }
      setPassouDaPeca(naTela.size > 0);
    });
    document.querySelectorAll('.uni-pdp-related, .uni-boas-festas, .uni-footer').forEach((el) => obsFim.observe(el));
    return () => {
      obsBotao.disconnect();
      obsFim.disconnect();
    };
  }, []);

  const escondida = botaoNaTela || passouDaPeca || descendo;
  return (
    <div className={'uni-pdp-buybar' + (escondida ? ' is-escondida' : '')} inert={escondida}>
      <BarraConteudo product={product} color={color} size={size} image={image} />
    </div>
  );
}

/**
 * A mesma barra, dentro da janela da peça (a que abre ao tocar numa bolsa do
 * catálogo). Quem rola ali é a janela, não a página.
 */
export function QuickViewBuyBar({
  janelaRef,
  ...peca
}: PdpBuyBarProps & { janelaRef: RefObject<HTMLElement | null> }) {
  const [botaoNaTela, setBotaoNaTela] = useState(false);
  const descendo = useRolandoPraBaixo(24, janelaRef);

  useEffect(() => {
    const botao = janelaRef.current?.querySelector('.uni-add-row');
    if (!botao || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([e]) => setBotaoNaTela(Boolean(e?.isIntersecting)), { threshold: 0.2 });
    obs.observe(botao);
    return () => obs.disconnect();
  }, [janelaRef]);

  const escondida = botaoNaTela || descendo;
  return (
    <div
      className={'uni-qv-barra' + (escondida ? ' is-escondida' : '')}
      inert={escondida}
      onClick={(e) => e.stopPropagation()}
    >
      <BarraConteudo {...peca} />
    </div>
  );
}

/** Preço, atalho pra sacola (com a contagem) e "Comprar". */
function BarraConteudo({ product, color, size, image }: PdpBuyBarProps) {
  const price = productPrice(product);
  const { pecas } = resumoPedido(usePedido());
  const esgotada = corEsgotada(product, color);
  return (
    <>
      <div className="uni-pdp-buybar-price">
        <span className="uni-pdp-buybar-label">
          {price.isPromo
            ? `${price.originalLabel} · -${price.discountPct}%`
            : COMPRA_NO_SITE && DESCONTO_PIX > 0
              ? `${formatPriceBRL(precoNoPix(price.current))} no Pix`
              : 'Preço de atacado'}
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
    </>
  );
}
