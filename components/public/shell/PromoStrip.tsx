'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CloseIcon } from '@/components/public/icons';
import { FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';
import { contagemNatal, diasProNatal } from '@/lib/natal';
import { useNatal } from '@/lib/sazonal';

/**
 * A faixa do topo diz a regra da casa antes de qualquer outra coisa: varejo e
 * atacado, com preço de atacado já a partir de 1 peça.
 */
export function PromoStrip() {
  const [open, setOpen] = useState(true);
  const natal = useNatal();
  if (!open) return null;
  return (
    <div className="uni-promo-strip" role="region" aria-label="Como vendemos">
      <div className="uni-promo-strip-inner">
        <span>
          {natal ? (
            <>
              <span className="uni-promo-word-optional" aria-hidden="true">🎄 </span>{contagemNatal()}<span className="uni-promo-word-optional"> · preço de atacado</span>
              {/* Perto do Natal o envio pode não chegar a tempo; a retirada, sim. */}
              {diasProNatal() > 0 && <span className="uni-promo-so-celular">. Retire grátis no Brás</span>}
            </>
          ) : (
            <>
              <span className="uni-promo-word-optional">Varejo e atacado · </span>preço de atacado
            </>
          )}
        </span>
        {/* Some no celular durante o Natal: sem o "preço de atacado" do meio, que
            não cabe ali, "faltam 3 dias pro Natal a partir de 1 peça" não fazia
            sentido. */}
        <em className={natal ? 'uni-promo-word-optional' : undefined}>
          {PEDIDO_MINIMO_FRASE}<span className="uni-promo-word-optional"> · frete grátis acima de R$ {FRETE_GRATIS_A_PARTIR} · postamos em 24h úteis</span>
        </em>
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
