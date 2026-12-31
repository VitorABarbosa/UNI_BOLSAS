'use client';

import { LOJA_FISICA } from '@/lib/content/store';
import { useEffect, useState } from 'react';
import { marcarEtapa } from '@/lib/analytics/client';
import { BagIcon, WhatsAppIcon } from '@/components/public/icons';
import { WaLink } from '@/components/public/primitives/WaLink';
import { usePedido } from '@/hooks/usePedido';
import { FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, PEDIDO_MINIMO_FRASE, POSTAGEM, DESCONTO_PIX, TEM_MINIMO } from '@/lib/content/atacado';
import { formatPriceBRL } from '@/lib/format';
import { adicionarAoPedido, abrirPedido, itemKey, QTD_MAXIMA } from '@/lib/pedido';
import { productPrice, type ShopeePricing } from '@/lib/product-price';
import { waProduct } from '@/lib/whatsapp';
import { COMPRA_NO_SITE } from '@/lib/contas/ligado';
import { CalculadoraFrete } from './CalculadoraFrete';
import type { Database } from '@/types/db';

type ProductRow = Database['public']['Tables']['products']['Row'];
type ColorRow = Database['public']['Tables']['product_colors']['Row'];

export type PecaDoPedido = Pick<ProductRow, 'id' | 'slug' | 'name' | 'price_retail'> & {
  shopee?: ShopeePricing;
  /** Ids das cores esgotadas (marcadas no painel). */
  esgotadas?: string[];
};

/** Os dados que entram no pedido, a partir da peça e da escolha na tela. */
export function itemDaPeca(
  product: PecaDoPedido,
  color: Pick<ColorRow, 'name'> | null,
  size: string | undefined,
  image: string | null,
) {
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    colorName: color?.name ?? null,
    size: size ?? null,
    unitPrice: productPrice(product).current,
    image,
  };
}

/**
 * Quantidade + "Adicionar ao pedido", na página da peça e na visualização
 * rápida. A pergunta avulsa no WhatsApp continua ali embaixo, menor: tem quem
 * só queira saber se a cor chegou antes de montar o pedido.
 */
export function AdicionarAoPedido({
  product,
  color,
  size,
  image,
  className,
  esgotada = false,
}: {
  product: PecaDoPedido;
  color: Pick<ColorRow, 'name'> | null;
  size?: string;
  image: string | null;
  className?: string;
  /** A cor escolhida esgotou: o botão fica desligado. */
  esgotada?: boolean;
}) {
  // Abriu os detalhes de uma peça (janela ou página): etapa do caminho de compra.
  useEffect(() => marcarEtapa('detalhe'), []);
  const [qty, setQty] = useState(1);
  const pedido = usePedido();
  const key = itemKey(product.id, color?.name ?? null, size ?? null);
  const naLista = pedido.find((i) => i.key === key)?.qty ?? 0;
  const price = productPrice(product);

  const clamp = (n: number) => Math.max(1, Math.min(QTD_MAXIMA, Math.floor(n) || 1));

  return (
    <div className={'uni-add ' + (className ?? '')}>
      <div className="uni-add-row">
        <div className="uni-qty" role="group" aria-label="Quantidade">
          <button
            type="button"
            onClick={() => setQty((q) => clamp(q - 1))}
            disabled={qty <= 1}
            aria-label="Diminuir quantidade"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={QTD_MAXIMA}
            value={qty}
            onChange={(e) => setQty(clamp(Number(e.target.value)))}
            aria-label="Quantidade"
          />
          <button
            type="button"
            onClick={() => setQty((q) => clamp(q + 1))}
            aria-label="Aumentar quantidade"
          >
            +
          </button>
        </div>
        <button
          type="button"
          className="uni-add-btn"
          disabled={esgotada}
          onClick={() => {
            if (esgotada) return;
            adicionarAoPedido(itemDaPeca(product, color, size, image), qty);
            setQty(1);
          }}
        >
          {esgotada ? (
            'Cor esgotada · escolha outra'
          ) : (
            <>
              <BagIcon size={17} />
              {COMPRA_NO_SITE ? 'Comprar' : 'Adicionar ao pedido'}
              <span className="uni-add-btn-preco"> · {price.currentLabel}</span>
            </>
          )}
        </button>
      </div>
      <p className="uni-add-note">
        {naLista > 0 ? (
          <>
            Você já tem <strong>{naLista}</strong> desta na sacola.{' '}
            <button type="button" className="uni-add-link" onClick={abrirPedido}>
              Ver sacola
            </button>
          </>
        ) : (
          <>{TEM_MINIMO ? `Pedido mínimo de ${PEDIDO_MINIMO} peças, somando todos os modelos.` : 'Lojista? Mesmo preço de atacado em qualquer quantidade, com nota fiscal.'}</>
        )}
      </p>
      {COMPRA_NO_SITE && !esgotada && (
        <CalculadoraFrete
          lugar="peca"
          items={[{ productId: product.id, colorName: color?.name ?? null, size: size ?? null, qty }]}
        />
      )}
      {COMPRA_NO_SITE && (
        <p className="uni-postagem">
          <strong>{POSTAGEM}</strong>
          <span>depois do pagamento, com rastreio no seu e‑mail</span>
        </p>
      )}
      {COMPRA_NO_SITE && (
        <ul className="uni-confianca" aria-label="Como funciona a compra">
          <li>Pagamento seguro pelo Mercado Pago</li>
          <li>{DESCONTO_PIX > 0 ? `Pix com ${DESCONTO_PIX}% off, cartão ou boleto` : 'Pix, cartão ou boleto'}</li>
          <li>Envio para todo o Brasil</li>
          <li>Nota fiscal</li>
        </ul>
      )}
      {COMPRA_NO_SITE ? (
        <details className="uni-add-faq">
          <summary>Dúvidas rápidas</summary>
          <dl>
            <dt>Posso comprar só uma?</dt>
            <dd>Pode. Vendemos no varejo e no atacado, {PEDIDO_MINIMO_FRASE}, e o preço é o mesmo: o de atacado.</dd>
            <dt>Sou lojista. Posso comprar para revender?</dt>
            <dd>Pode. Compre em qualquer quantidade, misturando modelos e cores, com nota fiscal.</dd>
            <dt>Quanto fica o frete?</dt>
            <dd>
              Coloque o seu CEP logo acima, embaixo do botão Comprar, sem precisar de cadastro. Acima de {formatPriceBRL(FRETE_GRATIS_A_PARTIR)} em peças, o frete
              é grátis.{LOJA_FISICA ? ' Ou retire grátis na loja.' : ''}
            </dd>
            <dt>Em quanto tempo chega?</dt>
            <dd>{POSTAGEM} depois do pagamento. Depois disso é o prazo da entrega, que aparece no cálculo do frete (já contando a postagem).</dd>
            <dt>Como pago? É seguro?</dt>
            <dd>Pix, cartão ou boleto pelo Mercado Pago, com nota fiscal. Os dados do cartão não passam pelo nosso site.</dd>
            <dt>E se vier com defeito?</dt>
            <dd>Trocamos peça com defeito de fabricação avisada em até 7 dias depois de receber.</dd>
          </dl>
          <WaLink href={waProduct(product, color, size)} trackPath={`/produtos/${product.slug}`} className="uni-add-ask">
            <WhatsAppIcon size={14} />
            Não achou a resposta? Pergunte no WhatsApp
          </WaLink>
        </details>
      ) : (
        <WaLink
          href={waProduct(product, color, size)}
          trackPath={`/produtos/${product.slug}`}
          className="uni-add-ask"
        >
          <WhatsAppIcon size={14} />
          Tirar dúvida sobre esta peça
        </WaLink>
      )}
    </div>
  );
}
