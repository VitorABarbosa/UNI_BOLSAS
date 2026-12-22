'use client';

import { useEffect, useState, type RefObject } from 'react';

/** Pequenos tremores (e o "quique" do iPhone) não contam como rolagem. */
const LIMIAR_PX = 16;

/**
 * `true` enquanto a pessoa desce a página; volta a `false` assim que ela sobe
 * um pouco. Perto do topo (`desdePx`) nunca conta como descendo: é ali que
 * ela chega.
 *
 * Usado pelo que fica fixo por cima do conteúdo no celular (barra de compra
 * da peça, botão do WhatsApp): sai de cena enquanto a pessoa lê/olha,
 * volta quando ela sobe procurando.
 *
 * `quemRola`: o elemento com rolagem própria (a janela da peça). Sem ele, é a
 * página.
 */
export function useRolandoPraBaixo(desdePx = 120, quemRola?: RefObject<HTMLElement | null>) {
  const [descendo, setDescendo] = useState(false);
  useEffect(() => {
    const caixa = quemRola?.current ?? null;
    const alvo: HTMLElement | Window = caixa ?? window;
    const posicao = () => (caixa ? caixa.scrollTop : window.scrollY);
    let ultimo = posicao();
    let quadro = 0;
    const ler = () => {
      quadro = 0;
      const y = posicao();
      const d = y - ultimo;
      if (Math.abs(d) < LIMIAR_PX) return;
      setDescendo(d > 0 && y > desdePx);
      ultimo = y;
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(ler);
    };
    alvo.addEventListener('scroll', aoRolar, { passive: true });
    return () => {
      alvo.removeEventListener('scroll', aoRolar);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [desdePx, quemRola]);
  return descendo;
}
