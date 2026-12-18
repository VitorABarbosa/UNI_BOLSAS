'use client';

import { useNatal } from '@/lib/sazonal';
import { POSTAGEM } from '@/lib/content/atacado';

/** Faixa de "Boas festas" antes do rodapé, só no Natal. */
export function BoasFestas() {
  if (!useNatal()) return null;
  return (
    <section className="uni-boas-festas" aria-label="Boas festas">
      <div className="uni-container">
        <p className="uni-boas-festas-ey">Uni Bolsas deseja</p>
        <p className="uni-boas-festas-h">
          Boas <em>festas.</em>
        </p>
        <p className="uni-boas-festas-sub">
          Presente com preço de atacado, a partir de 1 peça. {POSTAGEM}, com rastreio no seu e-mail.
        </p>
      </div>
    </section>
  );
}
