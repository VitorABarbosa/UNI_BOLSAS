import type { ReactNode } from 'react';

/** Moldura das telas de conta: título, linha de apoio e o formulário. */
export function Caixa({
  rotulo,
  titulo,
  sub,
  largo,
  checkout,
  compra,
  children,
}: {
  /** Linha pequena acima do título. A compra não usa: o título já diz tudo. */
  rotulo?: string;
  titulo: ReactNode;
  sub?: ReactNode;
  largo?: boolean;
  /** Mais larga ainda: o checkout tem duas colunas no computador. */
  checkout?: boolean;
  /** Telas da compra: menos espaço em cima, para o formulário aparecer logo. */
  compra?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={'uni-conta uni-section' + (compra ? ' is-compra' : '')}>
      <div className={'uni-conta-caixa' + (largo ? ' is-larga' : '') + (checkout ? ' is-checkout' : '')}>
        {rotulo && <div className="uni-eyebrow uni-eyebrow-wide">{rotulo}</div>}
        <h1 className="uni-conta-titulo">{titulo}</h1>
        {sub && <p className="uni-conta-sub">{sub}</p>}
        {children}
      </div>
    </div>
  );
}
