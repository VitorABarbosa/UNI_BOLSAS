'use client';

import { useEffect, useState } from 'react';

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
 */
export function useRolandoPraBaixo(desdePx = 120) {
  const [descendo, setDescendo] = useState(false);
  useEffect(() => {
    let ultimo = window.scrollY;
    let quadro = 0;
    const ler = () => {
      quadro = 0;
      const y = window.scrollY;
      const d = y - ultimo;
      if (Math.abs(d) < LIMIAR_PX) return;
      setDescendo(d > 0 && y > desdePx);
      ultimo = y;
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(ler);
    };
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => {
      window.removeEventListener('scroll', aoRolar);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [desdePx]);
  return descendo;
}
