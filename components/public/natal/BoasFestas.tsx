'use client';

import { useNatal } from '@/lib/sazonal';
import { POSTAGEM } from '@/lib/content/atacado';

const BOLAS = [
  { x: 7, fio: 34, cor: '#C9A14A' },
  { x: 17, fio: 58, cor: '#FFF8EE' },
  { x: 27, fio: 22, cor: '#3E8E5A' },
  { x: 73, fio: 46, cor: '#3E8E5A' },
  { x: 83, fio: 24, cor: '#C9A14A' },
  { x: 93, fio: 52, cor: '#FFF8EE' },
];

/** Faixa de "Boas festas" antes do rodapé, só no Natal. */
export function BoasFestas() {
  if (!useNatal()) return null;
  return (
    <section className="uni-boas-festas" aria-label="Boas festas">
      {/* Bolas penduradas: balançam quando o mouse ou o dedo passa. */}
      <div className="uni-bolas" aria-hidden="true">
        {BOLAS.map((b, i) => (
          <span key={i} className="uni-bola" style={{ left: `${b.x}%`, '--fio': `${b.fio}px`, '--cor': b.cor } as React.CSSProperties} />
        ))}
      </div>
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
