/**
 * A virada do ano no site: "Qual é a cor do seu 2027?" (depois do catálogo) e
 * o recado na faixa do topo. Entra e sai sozinha pela data (horário de
 * Brasília, os dois dias inclusos).
 *
 * As cores são as da tradição brasileira para a roupa da virada, e cada uma
 * leva às bolsas daquela família de cor (lib/content/cores).
 */
export const ANO_DA_VIRADA = '2027';
const DESDE = '2026-12-26';
const ATE = '2027-01-10';

export function viradaNoAr(agora: Date = new Date()): boolean {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
  return hoje >= DESDE && hoje <= ATE;
}

export type Desejo = {
  /** Família de cor em lib/content/cores: é o filtro do catálogo. */
  familia: string;
  desejo: string;
  cor: string;
  /** Cor dos números e do botão. O texto por cima é sempre claro ou escuro (`tinta`). */
  hex: string;
  tinta: string;
  /** O fundo da seção quando este é o escolhido. */
  fundo: string;
};

export const DESEJOS: Desejo[] = [
  { familia: 'branco', desejo: 'Paz', cor: 'branco', hex: '#FFFFFF', tinta: '#2A2724', fundo: '#DCD3C3' },
  { familia: 'rosa', desejo: 'Amor', cor: 'rosa', hex: '#D9738A', tinta: '#2A1015', fundo: '#FBECEF' },
  { familia: 'vermelho', desejo: 'Paixão', cor: 'vermelho', hex: '#B3202F', tinta: '#FFFFFF', fundo: '#FAE9E7' },
  { familia: 'amarelo', desejo: 'Dinheiro', cor: 'amarelo', hex: '#DDA51E', tinta: '#2B1F04', fundo: '#FCF3DA' },
  { familia: 'verde', desejo: 'Esperança', cor: 'verde', hex: '#3F7A4C', tinta: '#FFFFFF', fundo: '#E8F1E6' },
  { familia: 'azul', desejo: 'Harmonia', cor: 'azul', hex: '#2F5D9B', tinta: '#FFFFFF', fundo: '#E7EEF6' },
  { familia: 'roxo', desejo: 'Inspiração', cor: 'roxo', hex: '#6D4A8C', tinta: '#FFFFFF', fundo: '#F0EAF5' },
  { familia: 'marrom', desejo: 'Estabilidade', cor: 'marrom', hex: '#7A4E2D', tinta: '#FFFFFF', fundo: '#F3EADF' },
  { familia: 'preto', desejo: 'Poder', cor: 'preto', hex: '#1B1918', tinta: '#FFFFFF', fundo: '#E9E5DF' },
];
