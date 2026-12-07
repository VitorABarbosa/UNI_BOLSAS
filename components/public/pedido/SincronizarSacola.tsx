'use client';

import { useEffect, useRef } from 'react';
import { guardarSacola } from '@/app/(public)/conta/_sacola';
import { usePedido } from '@/hooks/usePedido';

/**
 * Manda a sacola pro servidor (só vale pra quem está logada: o servidor
 * ignora o resto). Uma vez ao abrir a página, se tiver peças, e depois a cada
 * mudança, com uma pequena espera pra juntar cliques seguidos. Sacola vazia ao
 * abrir num aparelho novo não apaga a guardada.
 */
export function SincronizarSacola() {
  const items = usePedido();
  const ultimo = useRef<string | null>(null);

  useEffect(() => {
    const compacto = items.map((i) => ({ productId: i.productId, colorName: i.colorName, size: i.size, qty: i.qty }));
    const chave = JSON.stringify(compacto);
    if (ultimo.current === null && compacto.length === 0) {
      ultimo.current = chave;
      return;
    }
    if (chave === ultimo.current) return;
    const t = setTimeout(() => {
      ultimo.current = chave;
      void guardarSacola(compacto).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [items]);

  return null;
}
