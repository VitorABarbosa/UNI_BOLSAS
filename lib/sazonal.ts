'use client';

import { useSyncExternalStore } from 'react';
import { ehNatal } from '@/lib/natal';

/**
 * Tema de Natal: faixa do topo, luzinhas no cabeçalho, enfeites no topo da
 * home e o título do catálogo. Liga e desliga sozinho por data (lib/natal) —
 * no dia 27 o site volta ao normal sem ninguém publicar nada.
 *
 * Decidido no navegador, não no servidor: páginas geradas uma vez só (Termos,
 * Trocas) ficariam com o tema "congelado" depois do Natal se a data fosse
 * lida na hora de montar o HTML.
 */
const nada = () => () => {};

/**
 * No navegador, a data de hoje. No servidor é `false` (o HTML sai normal), a
 * não ser que a página diga outra coisa: a home passa `ehNatal()`. Se o HTML
 * for de ontem (cópia guardada), o navegador corrige ao abrir.
 */
export function useNatal(noServidor = false): boolean {
  return useSyncExternalStore(nada, ehNatal, () => noServidor);
}
