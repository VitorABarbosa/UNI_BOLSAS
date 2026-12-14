/**
 * Relógio do site: roda a checagem automática de hora em hora, sem depender
 * do GitHub Actions (que atrasa e às vezes roda só 3 vezes por dia).
 *
 * Confere a cada 10 minutos se a última checagem começou há mais de 55 min;
 * a trava fica no Storage, então o GitHub (que continua de reserva) e o
 * relógio não rodam duas vezes seguidas. Desliga com CHECAGEM_INTERNA=0.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production' || process.env.CHECAGEM_INTERNA === '0') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const { checagemSeDeuAHora } = await import('./lib/automacao/checagem');
  let rodando = false;
  const tique = async () => {
    if (rodando) return;
    rodando = true;
    try {
      if (await checagemSeDeuAHora()) console.log('[relogio] checagem feita');
    } catch (e) {
      console.error('[relogio] checagem falhou:', e instanceof Error ? e.message : e);
    } finally {
      rodando = false;
    }
  };
  // Primeira conferência 2 min depois de o site subir (sem pesar na partida).
  const primeira = Number(process.env.CHECAGEM_PRIMEIRA_MS) || 2 * 60 * 1000;
  setTimeout(() => void tique(), primeira).unref?.();
  setInterval(() => void tique(), 10 * 60 * 1000).unref?.();
}
