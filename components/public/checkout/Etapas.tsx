const ETAPAS = ['Sacola', 'Seus dados', 'Entrega e pagamento'];

/** Onde a cliente está na compra: a costura avança a cada etapa. */
export function Etapas({ atual }: { atual: 1 | 2 }) {
  return (
    <ol className="uni-etapas" aria-label="Etapas da compra">
      {ETAPAS.map((nome, i) => (
        <li key={nome} className={i < atual ? 'is-feita' : i === atual ? 'is-atual' : undefined} aria-current={i === atual ? 'step' : undefined}>
          {nome}
        </li>
      ))}
    </ol>
  );
}
