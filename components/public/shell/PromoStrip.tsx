'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CloseIcon } from '@/components/public/icons';
import { FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';
import { ANO_DA_VIRADA } from '@/lib/content/virada';
import { useVirada } from '@/hooks/useVirada';

/**
 * A faixa do topo diz a regra da casa antes de qualquer outra coisa: varejo e
 * atacado, com preço de atacado já a partir de 1 peça. Na virada do ano ela
 * também leva à brincadeira da home; no celular, onde cabe um recado só, fica
 * só o convite.
 */
export function PromoStrip() {
  const [open, setOpen] = useState(true);
  const virada = useVirada();
  if (!open) return null;
  return (
    <div className="uni-promo-strip" role="region" aria-label="Como vendemos">
      <div className="uni-promo-strip-inner">
        {virada ? (
          <>
            <Link href="/#cor-do-ano" className="uni-promo-virada">
              Feliz {ANO_DA_VIRADA}! Qual é a cor do seu ano?
            </Link>
            <em className="uni-promo-word-optional">
              frete grátis acima de R$ {FRETE_GRATIS_A_PARTIR} · postamos em 24h úteis
            </em>
          </>
        ) : (
          <>
            <span>
              <span className="uni-promo-word-optional">Varejo e atacado · </span>preço de atacado
            </span>
            <em>
              {PEDIDO_MINIMO_FRASE}<span className="uni-promo-word-optional"> · frete grátis acima de R$ {FRETE_GRATIS_A_PARTIR} · postamos em 24h úteis</span>
            </em>
          </>
        )}
        {/* Some no mobile pra faixa caber em uma linha só. */}
        <Link href="/#atacado" className="uni-promo-strip-link uni-promo-word-optional">
          Como comprar
        </Link>
        <button
          className="uni-promo-strip-close"
          onClick={() => setOpen(false)}
          aria-label="Fechar aviso"
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </div>
  );
}
