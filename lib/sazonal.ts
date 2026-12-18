'use client';

import { useSyncExternalStore } from 'react';

/**
 * Tema de Natal: faixa do topo, luzinhas no cabeçalho, neve no topo da home
 * e o título do catálogo. Liga e desliga sozinho por data (horário de
 * Brasília, dias inclusos) — no dia 27 o site volta ao normal sem ninguém
 * publicar nada.
 *
 * Decidido no navegador, não no servidor: páginas geradas uma vez só (Termos,
 * Trocas) ficariam com o tema "congelado" depois do Natal se a data fosse
 * lida na hora de montar o HTML.
 */
const NATAL_DESDE = '2026-12-01';
const NATAL_ATE = '2026-12-26';

const hojeEmSP = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function ehNatal(): boolean {
  const hoje = hojeEmSP();
  return hoje >= NATAL_DESDE && hoje <= NATAL_ATE;
}

const nada = () => () => {};

/** No servidor é sempre `false` (o HTML sai normal); no navegador, a data de hoje. */
export function useNatal(): boolean {
  return useSyncExternalStore(nada, ehNatal, () => false);
}

/**
 * Recado da contagem na faixa do topo: "Faltam 6 dias pro Natal", "Amanhã é
 * Natal", "Feliz Natal!" (dia 25) e "Boas festas" (dia 26).
 */
export function contagemNatal(): string {
  const hoje = hojeEmSP();
  const ano = hoje.slice(0, 4);
  const dias = Math.round((Date.parse(`${ano}-12-25`) - Date.parse(hoje)) / 86_400_000);
  if (dias > 1) return `Faltam ${dias} dias pro Natal`;
  if (dias === 1) return 'Amanhã é Natal';
  if (dias === 0) return 'Feliz Natal!';
  return 'Boas festas';
}
