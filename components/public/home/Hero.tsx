'use client';

import { HeroCarousel } from '@/components/public/home/HeroCarousel';
import { NeveNatal } from '@/components/public/natal/NeveNatal';

/**
 * Topo da home: só o filme de fotos. O bloco de texto (título, explicação,
 * botões e os 3 destaques) saiu: empurrava os produtos pra baixo e quase
 * ninguém passava dele — 85% das visitas viam só a home e iam embora. A
 * regra de venda já está na faixa do topo e logo abaixo vêm as peças.
 *
 * O título continua no HTML (escondido da tela) pro Google e leitores de tela.
 */
export function Hero() {
  return (
    <section className="uni-hero is-so-imagem" id="hero" aria-labelledby="uni-hero-titulo">
      <div className="uni-hero-bg" />
      <div className="uni-container">
        <h1 id="uni-hero-titulo" className="sr-only">
          Bolsas no varejo e atacado, com preço de atacado direto do Brás — Uni Bolsas
        </h1>
        <div className="uni-hero-inner">
          <div className="uni-hero-image-frame">
            <HeroCarousel />
            <NeveNatal />
          </div>
        </div>
      </div>
    </section>
  );
}
