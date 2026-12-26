'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BagIcon } from '@/components/public/icons';
import { ProductPhoto } from '@/components/public/primitives/ProductPhoto';
import { familiasDaCor } from '@/lib/content/cores';
import { nomeCurto } from '@/lib/content/nome-curto';
import { ANO_DA_VIRADA, DESEJOS, type Desejo } from '@/lib/content/virada';
import { corEsgotada } from '@/lib/esgotadas';
import { cardCoverImage } from '@/lib/product-images';
import { productPrice } from '@/lib/product-price';
import type { ProductWithRelations } from '@/lib/queries/products';
import { publicImageUrl } from '@/lib/supabase/image-url';

type Peca = { product: ProductWithRelations; colorIdx: number };

/** Traços dos fogos em volta do zero. */
const FOGOS = Array.from({ length: 14 }, (_, i) => ({ giro: (360 / 14) * i, longe: i % 2 === 0 }));

const sortear = (lista: Peca[]) => lista[Math.floor(Math.random() * lista.length)];

/** "Preto Com Rosa" é uma bolsa preta: vale a cor que vem primeiro. */
const familiasDaPrincipal = (nome: string) => familiasDaCor(nome.split(/\s+(?:com|logo)\s+/i)[0] ?? nome);

/**
 * "Qual é a cor do seu 2027?": a pessoa diz o que quer para o ano, os números
 * vestem a cor desse desejo (a tradição da roupa da virada) e uma bolsa dessa
 * cor aparece dentro do zero. Dali ela abre a bolsa, pede outra ou vê o
 * catálogo já filtrado.
 *
 * Só entram desejos que têm bolsa com foto e estoque naquela cor.
 */
export function CorDoAno({
  products,
  onOpenQuickView,
  onVerCor,
}: {
  products: ProductWithRelations[];
  onOpenQuickView: (product: ProductWithRelations, colorIdx: number) => void;
  /** Filtra o catálogo pela família de cor e leva até ele. */
  onVerCor: (familia: string) => void;
}) {
  const [escolha, setEscolha] = useState<{ desejo: Desejo; peca: Peca; vez: number } | null>(null);
  const ultimas = useRef<string[]>([]);
  const numeros = useRef<HTMLDivElement>(null);
  const resposta = useRef<HTMLDivElement>(null);

  // No celular a resposta pode cair fora da tela: sobe só o que falta, sem
  // esconder a bolsa que acabou de aparecer no zero.
  const vez = escolha?.vez ?? 0;
  useEffect(() => {
    if (!vez || !numeros.current || !resposta.current) return;
    const topo = document.querySelector('.uni-header')?.getBoundingClientRect().bottom ?? 0;
    const falta = resposta.current.getBoundingClientRect().bottom + 12 - window.innerHeight;
    const folga = numeros.current.getBoundingClientRect().top - topo - 8;
    const subir = Math.min(falta, folga);
    if (subir > 0) window.scrollBy({ top: subir });
  }, [vez]);

  const porFamilia = useMemo(() => {
    const m = new Map<string, Peca[]>();
    for (const product of products) {
      const vistas = new Set<string>();
      product.colors.forEach((c, colorIdx) => {
        if (corEsgotada(product, c) || !product.images.some((i) => i.color_id === c.id)) return;
        for (const f of familiasDaPrincipal(c.name)) {
          if (vistas.has(f)) continue;
          vistas.add(f);
          m.set(f, [...(m.get(f) ?? []), { product, colorIdx }]);
        }
      });
    }
    return m;
  }, [products]);

  const desejos = DESEJOS.filter((d) => porFamilia.has(d.familia));
  if (desejos.length < 3) return null;

  const escolher = (desejo: Desejo) => {
    const todas = porFamilia.get(desejo.familia)!;
    // Não repete as últimas enquanto houver outras dessa cor.
    const novas = todas.filter((p) => !ultimas.current.includes(p.product.id));
    const lista = novas.length > 0 ? novas : todas.filter((p) => p.product.id !== escolha?.peca.product.id);
    const peca = sortear(lista) ?? todas[0]!;
    ultimas.current = [peca.product.id, ...ultimas.current].slice(0, 4);
    setEscolha((e) => ({ desejo, peca, vez: (e?.vez ?? 0) + 1 }));
  };

  const d = escolha?.desejo;
  const peca = escolha?.peca;
  const capa = peca ? cardCoverImage(peca.product, peca.product.colors[peca.colorIdx]) : null;
  const abrir = () => peca && onOpenQuickView(peca.product, peca.colorIdx);
  const [n1, , n3, n4] = ANO_DA_VIRADA;

  return (
    <section
      className={'uni-cor-ano' + (d ? ' is-escolhida' : '')}
      id="cor-do-ano"
      aria-labelledby="uni-cor-ano-h"
      style={d ? ({ '--cor': d.hex, '--tinta': d.tinta, '--fundo': d.fundo } as React.CSSProperties) : undefined}
    >
      <div className="uni-container uni-cor-ano-grade">
        <div className="uni-cor-ano-num" ref={numeros}>
          <span aria-hidden="true">{n1}</span>
          <div className="uni-cor-ano-zero">
            {escolha && (
              <span className="uni-cor-ano-fogos" key={`f${escolha.vez}`} aria-hidden="true">
                {FOGOS.map((f) => (
                  <i key={f.giro} className={f.longe ? 'is-longe' : undefined} style={{ '--giro': `${f.giro}deg` } as React.CSSProperties} />
                ))}
              </span>
            )}
            {peca && capa ? (
              <button type="button" className="uni-cor-ano-foto" key={escolha!.vez} onClick={abrir} aria-label={`Ver ${nomeCurto(peca.product.name)}`}>
                <ProductPhoto src={publicImageUrl(capa.storage_path)} alt={capa.alt} sizes="(max-width: 900px) 45vw, 260px" enquadre={capa.enquadre} />
              </button>
            ) : (
              <span className="uni-cor-ano-vazio" aria-hidden="true">
                <BagIcon size={44} />
              </span>
            )}
          </div>
          <span aria-hidden="true">{n3}</span>
          <span aria-hidden="true">{n4}</span>
        </div>

        <div className="uni-cor-ano-lado">
          <h2 className="uni-cor-ano-h" id="uni-cor-ano-h">
            Qual é a cor do seu {ANO_DA_VIRADA}?
          </h2>
          <p className="uni-cor-ano-p">Dizem que a cor da virada chama o que você quer para o ano. O que você quer mais?</p>
          <div className="uni-cor-ano-desejos" role="group" aria-label="O que você quer para o ano">
            {desejos.map((x) => (
              <button key={x.familia} type="button" aria-pressed={x === d} onClick={() => escolher(x)}>
                <i style={{ background: x.hex }} aria-hidden="true" />
                {x.desejo}
              </button>
            ))}
          </div>
          <div className="uni-cor-ano-res" aria-live="polite" ref={resposta}>
            {d && peca && (
              <div key={escolha!.vez}>
                <p className="uni-cor-ano-pede">
                  {d.desejo} pede {d.cor}.
                </p>
                <p className="uni-cor-ano-bolsa">
                  {nomeCurto(peca.product.name)} <b>{productPrice(peca.product).currentLabel}</b>
                </p>
                <div className="uni-cor-ano-acoes">
                  <button type="button" className="is-cheio" onClick={abrir}>
                    Ver esta bolsa
                  </button>
                  {porFamilia.get(d.familia)!.length > 1 && (
                    <button type="button" onClick={() => escolher(d)}>
                      Mostrar outra
                    </button>
                  )}
                </div>
                <button type="button" className="uni-cor-ano-todas" onClick={() => onVerCor(d.familia)}>
                  Ver todas nessa cor
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
