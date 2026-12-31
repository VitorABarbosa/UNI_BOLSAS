'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Loader2, Receipt, Search, Users, X } from 'lucide-react';
import { buscarNoPainel, type Achado } from '@/app/admin/_actions/busca';
import { Foto } from '@/components/admin/ui';
import { cn } from '@/lib/utils';
import { GRUPOS } from './menu';

const GRUPO = { tela: 'Ir para', pedido: 'Pedidos', produto: 'Produtos', cliente: 'Clientes' } as const;
type Item = Omit<Achado, 'tipo'> & { tipo: keyof typeof GRUPO };

const TELAS: Item[] = GRUPOS.flatMap((g) => g.itens.map((i) => ({ tipo: 'tela' as const, id: i.href, titulo: i.label, texto: g.titulo, href: i.href })));
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A busca do topo: acha pedido, produto, cliente ou tela. Abre com Ctrl+K. */
export function BuscaGeral() {
  const router = useRouter();
  const [aberta, setAberta] = useState(false);
  const [q, setQ] = useState('');
  const [resposta, setResposta] = useState<{ q: string; itens: Achado[] }>({ q: '', itens: [] });
  const [sel, setSel] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const termo = q.trim();
  const buscando = termo.length >= 2 && resposta.q !== termo;

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAberta(true);
      }
    };
    document.addEventListener('keydown', atalho);
    return () => document.removeEventListener('keydown', atalho);
  }, []);

  useEffect(() => {
    if (!aberta) return;
    campo.current?.focus();
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, [aberta]);

  useEffect(() => {
    if (termo.length < 2) return;
    let vivo = true;
    const t = window.setTimeout(() => {
      buscarNoPainel(termo)
        .then((itens) => vivo && setResposta({ q: termo, itens }))
        .catch(() => vivo && setResposta({ q: termo, itens: [] }));
    }, 250);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [termo]);

  const telas = termo ? TELAS.filter((t) => semAcento(t.titulo).includes(semAcento(termo))).slice(0, 4) : TELAS.slice(0, 6);
  const itens: Item[] = [...telas, ...(termo.length >= 2 ? resposta.itens : [])];
  const atual = Math.min(sel, Math.max(0, itens.length - 1));

  const fechar = () => {
    setAberta(false);
    setQ('');
    setSel(0);
  };
  const ir = (i: Item | undefined) => {
    if (!i) return;
    fechar();
    router.push(i.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        aria-label="Buscar no painel"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink transition-colors hover:bg-stone-100 md:w-[230px] md:justify-start xl:w-[300px] md:gap-2.5 md:bg-stone-100 md:px-3 md:text-sm md:text-stone-500 md:hover:bg-stone-200/70"
      >
        <Search className="h-5 w-5 md:h-4 md:w-4" />
        <span className="hidden min-w-0 truncate md:inline">Buscar pedido, produto, cliente</span>
        <kbd className="ml-auto hidden shrink-0 whitespace-nowrap rounded border border-stone-300 bg-white px-1.5 font-sans text-[11px] text-stone-500 xl:inline">Ctrl K</kbd>
      </button>
      {aberta && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Buscar no painel">
          <button type="button" tabIndex={-1} aria-label="Fechar a busca" className="absolute inset-0 bg-cafe/50" onClick={fechar} />
          <div className="absolute inset-x-0 top-0 flex max-h-[85vh] flex-col bg-white shadow-2xl md:left-1/2 md:top-[10vh] md:w-[620px] md:-translate-x-1/2 md:rounded-2xl">
            <div className="flex items-center gap-2 border-b border-stone-200 px-4">
              {buscando ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-stone-400" /> : <Search className="h-5 w-5 shrink-0 text-stone-400" />}
              <input
                ref={campo}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') fechar();
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSel(Math.min(atual + 1, itens.length - 1));
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSel(Math.max(atual - 1, 0));
                  }
                  if (e.key === 'Enter') ir(itens[atual]);
                }}
                placeholder="Nome, código, CPF/CNPJ, telefone ou produto"
                aria-label="Buscar no painel"
                autoComplete="off"
                enterKeyHint="search"
                className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-stone-400"
              />
              <button type="button" onClick={fechar} aria-label="Fechar a busca" className="-mr-2 rounded-lg p-2 text-stone-500 hover:bg-stone-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="overflow-y-auto p-2">
              {itens.map((i, n) => (
                <li key={`${i.tipo}-${i.id}`}>
                  {i.tipo !== itens[n - 1]?.tipo && <p className="px-3 pb-1 pt-3 text-xs font-medium text-stone-500 first:pt-1">{GRUPO[i.tipo]}</p>}
                  <button
                    type="button"
                    onClick={() => ir(i)}
                    onPointerMove={() => n !== atual && setSel(n)}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', n === atual && 'bg-stone-100')}
                  >
                    {i.tipo === 'produto' && <Foto caminho={i.foto} tam={36} />}
                    {i.tipo === 'pedido' && <Receipt className="h-4 w-4 shrink-0 text-stone-500" />}
                    {i.tipo === 'cliente' && <Users className="h-4 w-4 shrink-0 text-stone-500" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{i.titulo}</span>
                      {i.tipo !== 'tela' && <span className="block truncate text-xs text-stone-500">{i.texto}</span>}
                    </span>
                  </button>
                </li>
              ))}
              {termo.length >= 2 && !buscando && itens.length === 0 && <li className="px-3 py-8 text-center text-sm text-stone-500">Nada encontrado para “{termo}”.</li>}
              {buscando && resposta.itens.length === 0 && <li className="px-3 py-4 text-sm text-stone-500">Buscando…</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
