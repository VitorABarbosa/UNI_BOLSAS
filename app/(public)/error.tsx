'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { waLink } from '@/lib/whatsapp';

/** Arquivo do site que não chegou (conexão oscilando ou versão antiga em cache). */
const ARQUIVO_FALHOU = /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module/i;

/**
 * Quando uma página do site quebra no caminho, a cliente vê isto — com o
 * topo e o rodapé do site no lugar — em vez do "This page couldn't load" do
 * Next, que parecia site fora do ar.
 *
 * Se o motivo foi um arquivo do site que não chegou, tenta recarregar sozinho
 * uma vez (a trava contra ciclo mora no script de app/layout.tsx). O botão
 * recarrega a página inteira: no erro vindo do servidor (banco lento, por
 * exemplo), só "re-renderizar" mostraria o mesmo erro.
 */
export default function ErroDaPagina({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    if (ARQUIVO_FALHOU.test(`${error.name} ${error.message}`)) {
      (window as Window & { __uniRecarregar?: () => boolean }).__uniRecarregar?.();
    }
  }, [error]);

  return (
    <section className="uni-erro">
      <div className="uni-container">
        <p className="uni-erro-ey">Ops, deu um tropeço</p>
        <h1 className="uni-erro-h">
          Esta página não <em>carregou.</em>
        </h1>
        <p className="uni-erro-p">
          Às vezes a internet do celular oscila no meio do caminho. Tente de novo: costuma resolver na hora.
        </p>
        <div className="uni-erro-acoes">
          <button type="button" className="uni-erro-btn is-cheio" onClick={() => window.location.reload()}>
            Tentar de novo
          </button>
          <Link href="/" className="uni-erro-btn">
            Ir para o início
          </Link>
        </div>
        <a
          className="uni-erro-wa"
          href={waLink('Olá! Tentei abrir o site da Uni Bolsas e a página não carregou.')}
          target="_blank"
          rel="noopener noreferrer"
        >
          Continua sem abrir? Fale com a gente no WhatsApp
        </a>
      </div>
    </section>
  );
}
