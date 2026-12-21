'use client';

import { useEffect } from 'react';

const ARQUIVO_FALHOU = /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module/i;
const WHATS = `https://wa.me/5511988063432?text=${encodeURIComponent('Olá! Tentei abrir o site da Uni Bolsas e a página não carregou.')}`;

/**
 * Última rede de proteção: quando até o "esqueleto" do site falha (o layout
 * raiz), o Next mostra esta tela no lugar do "This page couldn't load".
 *
 * Fica de pé sozinha — estilos aqui mesmo, sem depender do CSS do site, que
 * pode ser justamente o arquivo que não chegou. Se o motivo foi um arquivo do
 * site, recarrega uma vez sozinho (trava contra ciclo no script do layout).
 */
export default function ErroGeral({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    if (ARQUIVO_FALHOU.test(`${error.name} ${error.message}`)) {
      (window as Window & { __uniRecarregar?: () => boolean }).__uniRecarregar?.();
    }
  }, [error]);

  const btn: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    padding: '0 26px',
    borderRadius: 999,
    font: '500 13px/1 system-ui, -apple-system, sans-serif',
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    textDecoration: 'none',
    cursor: 'pointer',
  };

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F4EFE6',
          color: '#111',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: 24,
          boxSizing: 'border-box',
          textAlign: 'center',
        }}
      >
        <main style={{ maxWidth: 420 }}>
          <p style={{ margin: '0 0 18px', fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 26 }}>Uni Bolsas</p>
          <h1 style={{ margin: '0 0 12px', fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 30, lineHeight: 1.15 }}>
            O site não carregou direito.
          </h1>
          <p style={{ margin: '0 0 28px', fontSize: 16, lineHeight: 1.55, color: '#4A443D' }}>
            Às vezes a internet do celular oscila no meio do caminho. Tente de novo: costuma resolver na hora.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ ...btn, border: 'none', background: '#111', color: '#FAF7F1', width: '100%' }}
          >
            Tentar de novo
          </button>
          <a
            href={WHATS}
            target="_blank"
            rel="noopener noreferrer"
            style={{ ...btn, marginTop: 12, width: '100%', boxSizing: 'border-box', border: '1px solid rgba(17,17,17,.28)', color: '#111' }}
          >
            Falar no WhatsApp
          </a>
        </main>
      </body>
    </html>
  );
}
