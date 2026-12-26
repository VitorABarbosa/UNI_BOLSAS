import { formatPriceBRL } from '@/lib/format';

export type LinhaDeFrete = {
  id: string;
  nome: string;
  /** Linha de baixo: o prazo, ou onde retirar. */
  prazo: string;
  preco: number;
  precoOriginal?: number;
  selo?: string;
};

/**
 * As opções de entrega para a cliente escolher: nome, prazo e preço, uma
 * embaixo da outra. A mesma lista na página da bolsa, na sacola e no checkout.
 */
export function ListaFretes({
  grupo,
  opcoes,
  escolhida,
  aoEscolher,
}: {
  /** `name` dos radios: um por lista na tela. */
  grupo: string;
  opcoes: LinhaDeFrete[];
  escolhida: string;
  aoEscolher: (id: string) => void;
}) {
  return (
    <div className="uni-fretes" role="radiogroup" aria-label="Opções de entrega">
      {opcoes.map((o) => (
        <label key={o.id} className={'uni-fretes-op' + (o.id === escolhida ? ' is-sel' : '')}>
          <input type="radio" name={grupo} value={o.id} checked={o.id === escolhida} onChange={() => aoEscolher(o.id)} />
          <span className="uni-fretes-txt">
            <strong>
              {o.nome}
              {o.selo && <em className={o.selo === 'Mais rápido' ? 'is-rapido' : undefined}>{o.selo}</em>}
            </strong>
            <small>{o.prazo}</small>
          </span>
          <b className={o.preco === 0 ? 'is-gratis' : undefined}>
            {o.preco === 0 && o.precoOriginal ? <s>{formatPriceBRL(o.precoOriginal)}</s> : null}
            {o.preco === 0 ? 'Grátis' : formatPriceBRL(o.preco)}
          </b>
        </label>
      ))}
    </div>
  );
}
