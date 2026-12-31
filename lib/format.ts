/** Truncate a string to `max` chars (whitespace-collapsed) with an ellipsis. */
export function truncate(str: string, max: number): string {
  const clean = str.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

/** Format a number as Brazilian-style price: 89.5 -> "R$ 89,50". */
export function formatPriceBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

const REAL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** O mesmo, com ponto de milhar, para o painel: 1432.01 -> "R$ 1.432,01". */
export const dinheiro = (value: number): string => REAL.format(value);
