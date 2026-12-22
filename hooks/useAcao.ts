'use client';

import { useCallback, useState, useTransition } from 'react';

/** Depois de a ação terminar, em quantos ms redesenhar a tela. */
const REDESENHAR = [60, 400, 1500];

/**
 * `useTransition` para botões que chamam uma ação do servidor e esperam a
 * página voltar atualizada (`revalidatePath`).
 *
 * Com o React que vem no Next 16.2, às vezes a página nova chega e o React não
 * a mostra até alguma outra coisa mudar na tela: a ação foi feita, mas o botão
 * fica em "Processando…" até recarregar. Uma mudança de estado qualquer
 * destrava, e é isso que este gancho faz quando a ação termina.
 */
export function useAcao(): [boolean, (acao: () => Promise<void>) => void] {
  const [pendente, start] = useTransition();
  const [, redesenhar] = useState(0);
  const rodar = useCallback((acao: () => Promise<void>) => {
    start(async () => {
      try {
        await acao();
      } finally {
        for (const ms of REDESENHAR) setTimeout(() => redesenhar((n) => n + 1), ms);
      }
    });
  }, []);
  return [pendente, rodar];
}
