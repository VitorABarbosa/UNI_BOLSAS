'use client';

import { useEffect } from 'react';
import { enviarLeitura } from '@/lib/analytics/client';
import { faixaDoTempo, PARTES_DA_PAGINA } from '@/lib/analytics/leitura';

/**
 * Mede a leitura da página da bolsa: quanto tempo ela ficou na tela e até que
 * parte a pessoa desceu. Não renderiza nada.
 *
 * Avisa uma vez por abertura, na primeira vez que a pessoa sai (fecha, troca
 * de app ou vai pra outra página): no navegador do Instagram, esse é o último
 * momento garantido. Página que nunca apareceu na tela não conta — o Instagram
 * às vezes carrega o link antes do toque.
 */
export function MedeLeitura({ path }: { path: string }) {
  useEffect(() => {
    let visivelDesde = document.visibilityState === 'visible' ? performance.now() : null;
    let parte = 0;
    let enviado = false;

    const enviar = () => {
      if (enviado || visivelDesde === null) return;
      enviado = true;
      enviarLeitura(path, { tempo: faixaDoTempo((performance.now() - visivelDesde) / 1000), parte });
    };
    const mudou = () => {
      if (document.visibilityState === 'hidden') enviar();
      else visivelDesde ??= performance.now();
    };

    const alvos = PARTES_DA_PAGINA.map((p) => (p.seletor ? document.querySelector(p.seletor) : null));
    const vigia = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) parte = Math.max(parte, alvos.indexOf(e.target));
    });
    for (const a of alvos) if (a) vigia.observe(a);

    document.addEventListener('visibilitychange', mudou);
    window.addEventListener('pagehide', enviar);
    return () => {
      enviar();
      vigia.disconnect();
      document.removeEventListener('visibilitychange', mudou);
      window.removeEventListener('pagehide', enviar);
    };
  }, [path]);

  return null;
}
