'use client';

import { useEffect } from 'react';

/** O painel não abriu (quase sempre a conexão com o banco): tentar de novo, sem perder o login. */
export default function ErroDoPainel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[painel]', error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bone px-6 text-center">
      <h1 className="text-lg font-semibold text-ink">O painel não respondeu agora</h1>
      <p className="max-w-sm text-sm text-stone">Você continua conectado. Costuma ser uma falha rápida na conexão.</p>
      <button type="button" onClick={reset} className="rounded-md bg-ink px-5 py-2.5 text-sm font-medium text-pearl">
        Tentar de novo
      </button>
    </main>
  );
}
