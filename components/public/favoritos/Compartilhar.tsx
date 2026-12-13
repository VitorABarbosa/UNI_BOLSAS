'use client';

import { useState } from 'react';
import { ShareIcon } from '@/components/public/icons';

/**
 * Manda o link da bolsa: no celular abre a janela de compartilhar do aparelho
 * (WhatsApp, Instagram, mensagens…); no computador, copia o link.
 */
export function Compartilhar({ url, titulo, texto }: { url: string; titulo: string; texto: string }) {
  const [copiado, setCopiado] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const t = document.createElement('textarea');
      t.value = url;
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  const compartilhar = async () => {
    const toque = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (toque) {
      try {
        await navigator.share({ title: titulo, text: texto, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return; // desistiu
      }
    }
    await copiar();
  };

  return (
    <button type="button" className={'uni-pdp-acao' + (copiado ? ' is-copiado' : '')} onClick={compartilhar}>
      <ShareIcon size={17} />
      <span aria-live="polite">{copiado ? 'Link copiado ✓' : 'Compartilhar'}</span>
    </button>
  );
}
