'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BagIcon, CloseIcon, TrashIcon, WhatsAppIcon } from '@/components/public/icons';
import { usePedido } from '@/hooks/usePedido';
import { marcarEtapa, sendHit } from '@/lib/analytics/client';
import { gaEvent } from '@/lib/analytics/google';
import { AVISO_FRETE_GRATIS_A_PARTIR, DESCONTO_PIX, FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, precoNoPix, TEM_MINIMO } from '@/lib/content/atacado';
import { corDaBolinha } from '@/lib/content/cores';
import { formatPriceBRL } from '@/lib/format';
import {
  abrirPedido,
  continuarComprando,
  limparPedido,
  linkDoPedido,
  linkPedidoWhatsApp,
  noNavegadorDeApp,
  restaurarPedidoDoLink,
  mudarQuantidade,
  PEDIDO_ABRIR_EVENT,
  PEDIDO_ADICIONADO_EVENT,
  QTD_MAXIMA,
  readContato,
  removerDoPedido,
  resumoPedido,
  variacao,
  writeContato,
  type PedidoContato,
} from '@/lib/pedido';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { useContasVisiveis } from '@/components/public/conta/ContaBotao';
import { waGeneral } from '@/lib/whatsapp';
import type { LinhaDeFrete } from '@/components/public/frete/ListaFretes';
import { CalculadoraFrete } from './CalculadoraFrete';
import { nomeCurto } from '@/lib/content/nome-curto';

/** Páginas em que a barra do pedido sairia do caminho (ou já é o próprio pedido). */
const SEM_BARRA = ['/finalizar', '/pedido/', '/pagar/', '/conta'];

/**
 * A gaveta do pedido (a sacola), montada uma vez no layout público.
 *
 * Qualquer parte do site a abre com `abrirPedido()` (o ícone do cabeçalho, a
 * barra do pedido), e ela abre SOZINHA quando uma peça entra: quem toca em
 * "Comprar" vê a sacola com a peça marcada e escolhe entre finalizar e
 * continuar comprando. (Antes era só um aviso na barra de baixo, que ficava
 * escondido atrás da janela da peça: parecia que o botão não funcionava.)
 *
 * Fechada e com peças, a barra fixa embaixo mostra o resumo, quantas faltam
 * pro mínimo e o próximo passo ("Ver pedido" ou "Finalizar compra").
 */
export function PedidoDrawer() {
  const items = usePedido();
  const [aberto, setAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [aviso, setAviso] = useState<{ key: string; name: string; qty: number } | null>(null);
  const [contato, setContato] = useState<PedidoContato>({ nome: '', local: '' });
  const painelRef = useRef<HTMLDivElement>(null);
  const novaRef = useRef<HTMLLIElement>(null);
  const voltarFocoRef = useRef<HTMLElement | null>(null);

  const fechar = useCallback(() => setAberto(false), []);
  /* Fecha também a janela da peça, se a sacola foi aberta por cima dela: a
     página volta destravada e no mesmo ponto antes de seguir caminho. */
  const fecharTudo = useCallback(() => {
    setAberto(false);
    continuarComprando();
  }, []);

  useEffect(() => {
    const abrir = () => {
      voltarFocoRef.current = document.activeElement as HTMLElement | null;
      setContato(readContato());
      setEnviado(false);
      setAberto(true);
    };
    const onAbrir = () => {
      setAviso(null);
      abrir();
    };
    const onAdd = (e: Event) => {
      const d = (e as CustomEvent<{ key: string; name: string; qty: number }>).detail;
      setAviso(d);
      abrir();
      gaEvent('pedido_adicionar', { peca: d.name, quantidade: d.qty });
    };
    window.addEventListener(PEDIDO_ABRIR_EVENT, onAbrir);
    window.addEventListener(PEDIDO_ADICIONADO_EVENT, onAdd);
    // Chegou por um "link do pedido" (copiado no navegador do Instagram):
    // as peças entram nesta sacola e ela já abre.
    // No checkout as peças voltam direto pra tela; a sacola não precisa abrir por cima.
    if (restaurarPedidoDoLink() && !window.location.pathname.startsWith('/finalizar')) abrirPedido();
    return () => {
      window.removeEventListener(PEDIDO_ABRIR_EVENT, onAbrir);
      window.removeEventListener(PEDIDO_ADICIONADO_EVENT, onAdd);
    };
  }, []);

  // Gaveta aberta: trava a página de trás, Esc fecha, e o foco entra no painel
  // e volta pro botão que abriu quando ela fecha.
  useEffect(() => {
    if (!aberto) return;
    // Com a janela da peça por baixo, a página já está travada por ela, e é
    // ela quem destrava. Mexer aqui deixava a página travada pra sempre quando
    // as duas fechavam juntas.
    const travar = document.body.style.overflow !== 'hidden';
    if (travar) document.body.style.overflow = 'hidden';
    painelRef.current?.focus();
    // Sacola comprida: a peça que acabou de entrar já aparece na tela.
    novaRef.current?.scrollIntoView({ block: 'nearest' });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
    };
    window.addEventListener('keydown', onKey);
    const voltar = voltarFocoRef.current;
    return () => {
      if (travar) document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
      voltar?.focus?.();
    };
  }, [aberto, fechar]);

  const { pecas, total, faltam } = resumoPedido(items);
  /* Com as contas ligadas (ou na prévia), a compra é pelo site: o botão vira
     "Finalizar compra" e o WhatsApp fica só para dúvidas. Desligadas, tudo
     continua como sempre, pelo WhatsApp. */
  const compraNoSite = useContasVisiveis();
  /** O frete marcado na sacola: entra no total antes mesmo do checkout. */
  const [frete, setFrete] = useState<LinhaDeFrete | null>(null);
  // Sem pedido mínimo, a barra mostra o caminho até o frete grátis — mas só de
  // quem já está perto dele. Com poucas peças, mostra o preço no Pix.
  const faltaFrete = Math.max(0, FRETE_GRATIS_A_PARTIR - total);
  const progresso = TEM_MINIMO ? Math.min(1, pecas / PEDIDO_MINIMO) : Math.min(1, total / FRETE_GRATIS_A_PARTIR);
  const mostraCaminho = TEM_MINIMO || total >= AVISO_FRETE_GRATIS_A_PARTIR;
  const valorFrete = compraNoSite && frete ? frete.preco : 0;
  const totalPix = items.reduce((s, i) => s + precoNoPix(i.unitPrice) * i.qty, 0);
  const pathname = usePathname() ?? '';
  const escondeBarra = SEM_BARRA.some((r) => pathname === r || pathname.startsWith(r.endsWith('/') ? r : r + '/'));

  const mudarContato = (campo: keyof PedidoContato, valor: string) => {
    const novo = { ...contato, [campo]: valor };
    setContato(novo);
    writeContato(novo);
  };

  const enviar = () => {
    // Cada peça conta como um clique de WhatsApp nela: é o que o painel usa
    // pra dizer quais modelos mais viram pedido.
    for (const slug of new Set(items.map((i) => i.slug))) {
      sendHit({ path: `/produtos/${slug}`, kind: 'wa' });
    }
    gaEvent('pedido_enviado', { pecas, modelos: items.length, valor: total });
    setEnviado(true);
  };

  return (
    <>
      {pecas > 0 && !aberto && !escondeBarra && (
        <div
          className={'uni-pedido-fixa' + (progresso >= 1 ? ' is-pronto' : '')}
          role="region"
          aria-label="Sua sacola"
        >
          <button
            type="button"
            className="uni-pedido-fixa-info"
            onClick={abrirPedido}
            aria-label={`Ver sacola: ${pecas} ${pecas === 1 ? 'peça' : 'peças'}, ${formatPriceBRL(total)}`}
          >
            <span className="uni-pedido-fixa-icone" aria-hidden="true">
              <BagIcon size={18} />
              <span>{pecas > 99 ? '99+' : pecas}</span>
            </span>
            <span className="uni-pedido-fixa-texto">
              <span className="uni-pedido-fixa-linha1" role="status">
                <strong>
                  {pecas} {pecas === 1 ? 'peça' : 'peças'}
                </strong>{' '}
                <span className="uni-pedido-fixa-total">{formatPriceBRL(total)}</span>
              </span>
              <span className="uni-pedido-fixa-linha2">
                {faltam > 0
                  ? `Falta${faltam === 1 ? '' : 'm'} ${faltam} ${faltam === 1 ? 'peça' : 'peças'} (qualquer modelo) pro mínimo de ${PEDIDO_MINIMO}`
                  : TEM_MINIMO
                    ? 'Pedido mínimo atingido ✓'
                    : !mostraCaminho
                      ? compraNoSite && DESCONTO_PIX > 0
                        ? `${formatPriceBRL(totalPix)} no Pix`
                        : 'Toque para ver'
                      : faltaFrete > 0
                        ? `Faltam ${formatPriceBRL(faltaFrete)} pro frete grátis`
                        : 'Frete grátis ✓'}
              </span>
              {mostraCaminho && (
                <span className="uni-pedido-fixa-progresso" aria-hidden="true">
                  <span style={{ width: `${progresso * 100}%` }} />
                </span>
              )}
            </span>
          </button>
          {compraNoSite && faltam === 0 ? (
            <Link href="/finalizar" className="uni-pedido-fixa-cta" onClick={() => marcarEtapa('finalizar')}>
              Finalizar
            </Link>
          ) : (
            <button type="button" className="uni-pedido-fixa-cta" onClick={abrirPedido}>
              {faltam === 0 ? 'Enviar pedido' : 'Ver sacola'}
            </button>
          )}
        </div>
      )}
      {aberto && (
        <div className="uni-pedido-overlay" onClick={fechar}>
          <div
            className="uni-pedido"
            role="dialog"
            aria-modal="true"
            aria-labelledby="uni-pedido-titulo"
            tabIndex={-1}
            ref={painelRef}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="uni-pedido-head">
              <div>
                <h2 id="uni-pedido-titulo">Sua sacola</h2>
                {items.length > 0 && (
                  <p className={'uni-pedido-sub' + (aviso ? ' is-ok' : '')} role="status">
                    {aviso
                      ? `${aviso.qty > 1 ? `${aviso.qty} peças adicionadas` : 'Peça adicionada'}`
                      : `${pecas} ${pecas === 1 ? 'peça' : 'peças'}`}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="uni-pedido-close"
                onClick={fechar}
                aria-label="Fechar sacola"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            {items.length === 0 ? (
              <div className="uni-pedido-vazio">
                <BagIcon size={40} />
                <p>Ainda não tem nenhuma bolsa aqui.</p>
                <Link href="/#catalogo" className="uni-pedido-btn" onClick={fechar}>
                  Ver as bolsas
                </Link>
              </div>
            ) : (
              <>
                {mostraCaminho && (
                  <div className="uni-pedido-meta">
                    <p>
                      {faltam > 0 ? (
                        <>
                          Faltam <strong>{faltam}</strong>{' '}
                          {faltam === 1 ? 'peça' : 'peças'} pro pedido mínimo de{' '}
                          {PEDIDO_MINIMO}.
                        </>
                      ) : TEM_MINIMO ? (
                        <>
                          Pedido mínimo atingido · <strong>{pecas} peças</strong>
                        </>
                      ) : faltaFrete > 0 ? (
                        <>
                          Faltam <strong>{formatPriceBRL(faltaFrete)}</strong> pro frete grátis.
                        </>
                      ) : (
                        <>
                          <strong>Frete grátis</strong> neste pedido ✓
                        </>
                    )}
                  </p>
                  <div
                    className="uni-pedido-barra"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progresso * 100)}
                    aria-label={TEM_MINIMO ? 'Pedido mínimo' : 'Caminho até o frete grátis'}
                  >
                    <span style={{ clipPath: `inset(0 ${(1 - progresso) * 100}% 0 0)` }} />
                  </div>
                </div>
                )}

                {/* Peças, frete e o resto rolam juntos; no rodapé fica só o
                    total e os dois botões. Com o frete e os links também
                    fixos, no celular sobrava uma fresta pras peças. */}
                <div className="uni-pedido-corpo">
                  <ul className="uni-pedido-lista">
                    {items.map((item) => {
                      const v = variacao(item);
                      const nova = item.key === aviso?.key;
                      return (
                        <li
                          key={item.key}
                          ref={nova ? novaRef : undefined}
                          className={'uni-pedido-item' + (nova ? ' is-nova' : '')}
                        >
                          <Link
                            href={`/produtos/${item.slug}`}
                            className="uni-pedido-thumb"
                            onClick={fecharTudo}
                            tabIndex={-1}
                            aria-hidden="true"
                          >
                            {item.image && (
                              <Image
                                src={publicImageUrl(item.image)}
                                alt=""
                                fill
                                sizes="112px"
                              />
                            )}
                          </Link>
                          <div className="uni-pedido-item-info">
                            <Link
                              href={`/produtos/${item.slug}`}
                              className="uni-pedido-item-nome"
                              onClick={fecharTudo}
                            >
                              {nomeCurto(item.name)}
                            </Link>
                            {v && (
                              <span className="uni-pedido-item-var">
                                <i style={{ background: corDaBolinha(item.colorName) }} aria-hidden="true" />
                                {v}
                              </span>
                            )}
                            <div className="uni-pedido-item-acoes">
                              <Quantidade
                                nome={nomeCurto(item.name)}
                                qty={item.qty}
                                aoMudar={(n) => mudarQuantidade(item.key, n)}
                              />
                              <span className="uni-pedido-item-sub">
                                {formatPriceBRL(item.qty * item.unitPrice)}
                                {item.qty > 1 && <small>{formatPriceBRL(item.unitPrice)} cada</small>}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="uni-pedido-remover"
                            onClick={() => removerDoPedido(item.key)}
                            aria-label={`Remover ${nomeCurto(item.name)}`}
                          >
                            <TrashIcon size={18} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!compraNoSite && (
                  <div className="uni-pedido-campos">
                    <label>
                      <span>Nome ou loja (opcional)</span>
                      <input
                        type="text"
                        value={contato.nome}
                        onChange={(e) => mudarContato('nome', e.target.value)}
                        autoComplete="organization"
                        maxLength={80}
                      />
                    </label>
                    <label>
                      <span>CEP ou cidade (opcional)</span>
                      <input
                        type="text"
                        value={contato.local}
                        onChange={(e) => mudarContato('local', e.target.value)}
                        autoComplete="postal-code"
                        maxLength={60}
                      />
                    </label>
                  </div>
                  )}
                  <div className="uni-pedido-extras">
                    {compraNoSite && <CalculadoraFrete items={items} lugar="sacola" aoMudar={setFrete} />}
                    {compraNoSite && <AvisoNavegadorDeApp items={items} />}
                    {!compraNoSite && (
                      <p className="uni-pedido-obs">Preços do site. Disponibilidade e frete são confirmados na conversa.</p>
                    )}
                    <div className="uni-pedido-links">
                      {compraNoSite && (
                        <a href={waGeneral} target="_blank" rel="noopener noreferrer" className="uni-pedido-duvida">
                          Dúvidas no WhatsApp
                        </a>
                      )}
                      {!enviado && (
                        <button
                          type="button"
                          className="uni-pedido-limpar"
                          onClick={() => {
                            if (window.confirm('Tirar todas as peças da sacola?')) {
                              limparPedido();
                            }
                          }}
                        >
                          Esvaziar sacola
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="uni-pedido-foot uni-couro">
                  <div className="uni-pedido-total">
                    <span>
                      Total
                      {compraNoSite && (
                        <small>
                          {frete
                            ? frete.preco === 0
                              ? `${frete.nome}, grátis`
                              : `com frete ${frete.nome}, ${formatPriceBRL(frete.preco)}`
                            : 'sem o frete'}
                        </small>
                      )}
                    </span>
                    <strong>
                      {formatPriceBRL(total + valorFrete)}
                      {compraNoSite && DESCONTO_PIX > 0 && <small>{formatPriceBRL(totalPix + valorFrete)} no Pix</small>}
                    </strong>
                  </div>
                  {/* Sem mínimo, o topo da sacola já mostra o caminho até o frete grátis. */}
                  {compraNoSite && TEM_MINIMO && (
                    <p className={'uni-pedido-gratis' + (total >= FRETE_GRATIS_A_PARTIR ? ' is-ok' : '')}>
                      {total >= FRETE_GRATIS_A_PARTIR
                        ? 'Frete grátis neste pedido ✓'
                        : `Faltam ${formatPriceBRL(FRETE_GRATIS_A_PARTIR - total)} para frete grátis (pedidos a partir de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)})`}
                    </p>
                  )}
                  {enviado ? (
                    <div className="uni-pedido-enviado" role="status">
                      <p>
                        Abrimos o WhatsApp com o seu pedido. Depois de enviar a
                        mensagem, pode limpar a lista.
                      </p>
                      <div className="uni-pedido-enviado-acoes">
                        <button
                          type="button"
                          className="uni-pedido-btn is-ghost"
                          onClick={() => {
                            limparPedido();
                            fechar();
                          }}
                        >
                          Limpar pedido
                        </button>
                        <button
                          type="button"
                          className="uni-pedido-btn"
                          onClick={() => setEnviado(false)}
                        >
                          Voltar ao pedido
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {compraNoSite ? (
                        faltam > 0 ? (
                          <button type="button" className="uni-pedido-enviar is-site" disabled>
                            Adicione mais {faltam} {faltam === 1 ? 'peça' : 'peças'} pra
                            finalizar
                          </button>
                        ) : (
                          <Link
                            href="/finalizar"
                            className="uni-pedido-enviar is-site"
                            onClick={() => {
                              marcarEtapa('finalizar');
                              fecharTudo();
                            }}
                          >
                            Finalizar compra
                          </Link>
                        )
                      ) : faltam > 0 ? (
                        <button type="button" className="uni-pedido-enviar" disabled>
                          Adicione mais {faltam} {faltam === 1 ? 'peça' : 'peças'} pra
                          enviar
                        </button>
                      ) : (
                        <a
                          href={linkPedidoWhatsApp(items, contato)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="uni-pedido-enviar"
                          onClick={enviar}
                        >
                          <WhatsAppIcon size={18} />
                          Enviar pedido pelo WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        className="uni-pedido-continuar"
                        onClick={fecharTudo}
                      >
                        Continuar comprando
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Menos, número e mais. O "menos" para em 1: tirar é na lixeira. */
export function Quantidade({ nome, qty, aoMudar }: { nome: string; qty: number; aoMudar: (n: number) => void }) {
  return (
    <div className="uni-qty is-small" role="group" aria-label={`Quantidade de ${nome}`}>
      <button type="button" onClick={() => aoMudar(qty - 1)} aria-label="Diminuir quantidade" disabled={qty <= 1}>
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={QTD_MAXIMA}
        value={qty}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (n >= 1) aoMudar(n);
        }}
        aria-label="Quantidade"
      />
      <button type="button" onClick={() => aoMudar(qty + 1)} aria-label="Aumentar quantidade">
        +
      </button>
    </div>
  );
}

/** O ícone do pedido no cabeçalho, com a contagem de peças. */
export function PedidoBotao({ className }: { className?: string }) {
  const items = usePedido();
  const { pecas } = resumoPedido(items);
  return (
    <button
      type="button"
      className={'uni-pedido-icone ' + (className ?? '')}
      onClick={abrirPedido}
      aria-label={
        pecas > 0
          ? `Abrir sacola, ${pecas} ${pecas === 1 ? 'peça' : 'peças'}`
          : 'Abrir sacola'
      }
    >
      <BagIcon size={20} />
      {pecas > 0 && <span className="uni-pedido-icone-n">{pecas > 99 ? '99+' : pecas}</span>}
    </button>
  );
}

/**
 * Dentro do Instagram/Facebook: a sacola fica presa no navegador do app. Quem
 * preferir pagar pelo Safari/Chrome copia o link do pedido e abre lá — as
 * peças vão juntas.
 */
function AvisoNavegadorDeApp({ items }: { items: ReturnType<typeof usePedido> }) {
  const [noApp, setNoApp] = useState(false);
  const [copiado, setCopiado] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- o navegador só é conhecido depois de montar
  useEffect(() => setNoApp(noNavegadorDeApp()), []);
  if (!noApp || items.length === 0) return null;
  const copiar = async () => {
    const link = linkDoPedido(items);
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      window.prompt('Copie o link do seu pedido:', link);
    }
  };
  return (
    <div className="uni-pedido-app">
      <p>
        Você está no navegador do Instagram. Pode finalizar aqui mesmo — ou, se preferir pagar pelo Safari ou Chrome,
        copie o link do pedido e abra lá: as peças vão juntas.
      </p>
      <button type="button" onClick={copiar}>
        {copiado ? 'Link copiado ✓' : 'Copiar link do pedido'}
      </button>
    </div>
  );
}
