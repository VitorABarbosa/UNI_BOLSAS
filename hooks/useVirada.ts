'use client';

import { useSyncExternalStore } from 'react';
import { viradaNoAr } from '@/lib/content/virada';

const nada = () => () => {};

/**
 * Virada do ano no ar? No navegador vale a data de hoje: páginas geradas uma
 * vez só (Termos, Trocas) ficariam com o recado "congelado". No servidor sai
 * `noServidor` (a home passa a data de lá, pro HTML já vir certo).
 */
export function useVirada(noServidor = false): boolean {
  return useSyncExternalStore(nada, viradaNoAr, () => noServidor);
}
