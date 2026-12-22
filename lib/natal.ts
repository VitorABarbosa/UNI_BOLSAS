/**
 * Datas do Natal, em horário de Brasília e com os dois dias inclusos.
 *
 * Fica fora de `lib/sazonal.ts` porque aquele arquivo só roda no navegador, e
 * a home precisa saber a data também no servidor: assim o topo já sai certo no
 * HTML, sem trocar de layout depois de aberto.
 */
const NATAL_DESDE = '2026-12-01';
const NATAL_ATE = '2026-12-26';

const hojeEmSP = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function ehNatal(): boolean {
  const hoje = hojeEmSP();
  return hoje >= NATAL_DESDE && hoje <= NATAL_ATE;
}

/** Dias até o dia 25: 1 na véspera, 0 no Natal, negativo depois. */
export function diasProNatal(): number {
  const hoje = hojeEmSP();
  return Math.round((Date.parse(`${hoje.slice(0, 4)}-12-25`) - Date.parse(hoje)) / 86_400_000);
}

/**
 * Recado da contagem na faixa do topo: "Faltam 6 dias pro Natal", "Amanhã é
 * Natal", "Feliz Natal!" (dia 25) e "Boas festas" (dia 26).
 */
export function contagemNatal(): string {
  const dias = diasProNatal();
  if (dias > 1) return `Faltam ${dias} dias pro Natal`;
  if (dias === 1) return 'Amanhã é Natal';
  if (dias === 0) return 'Feliz Natal!';
  return 'Boas festas';
}
