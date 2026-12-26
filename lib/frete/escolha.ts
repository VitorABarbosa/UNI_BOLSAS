'use client';

import { useSyncExternalStore } from 'react';

/**
 * O jeito de receber que a cliente marcou, antes mesmo de ter conta: na página
 * da bolsa ou na sacola. O checkout já abre com ele. Fica só no aparelho dela.
 */
const CHAVE = 'uni-frete';
const EVENTO = 'uni-frete-mudou';
/** Escolha "Retirar na loja" (as outras são o id do serviço no Melhor Envio). */
export const RETIRADA = 'retirada';

/** O id do serviço, 'retirada', ou '' quando ela ainda não escolheu. */
export function lerEscolha(): string {
  try {
    return window.localStorage.getItem(CHAVE) ?? '';
  } catch {
    return '';
  }
}

export function guardarEscolha(id: string): void {
  try {
    window.localStorage.setItem(CHAVE, id);
  } catch {
    /* sem localStorage: vale só o padrão */
  }
  window.dispatchEvent(new Event(EVENTO));
}

const assinar = (avisar: () => void) => {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener('storage', avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener('storage', avisar);
  };
};

export const useEscolhaDeFrete = (): string => useSyncExternalStore(assinar, lerEscolha, () => '');
