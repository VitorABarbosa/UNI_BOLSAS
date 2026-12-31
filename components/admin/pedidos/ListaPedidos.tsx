'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ClipboardList, MessageCircle, Printer, X } from 'lucide-react';
import { useAcao } from '@/hooks/useAcao';
import { imprimirEtiquetas } from '@/app/admin/_actions/pedidos';
import { botao, COR_FILA, Foto, Prazo, Selo } from '@/components/admin/ui';
import type { Fila } from '@/lib/admin/pedidos';
import { abrirDepois } from '@/lib/abrir-depois';
import { dinheiro } from '@/lib/format';
import { cn } from '@/lib/utils';

export type PedidoNaLista = {
  ref: string;
  quem: string;
  lugar: string;
  quando: string;
  fila: Fila;
  selo: string;
  prazo: { situacao: 'atrasado' | 'hoje' | 'ok'; dia: string } | null;
  total: number;
  forma: string;
  entrega: string;
  whats: string | null;
  erro: string | null;
  temEtiqueta: boolean;
  link: boolean;
  itens: { nome: string; detalhe: string; qtd: number; foto: string | null }[];
};

const MAX_ITENS = 3;

/** A lista de pedidos, com seleção para imprimir várias etiquetas de uma vez. */
export function ListaPedidos({ pedidos }: { pedidos: PedidoNaLista[] }) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [pendente, start] = useAcao();
  const [msg, setMsg] = useState<string | null>(null);

  const naTela = pedidos.filter((p) => marcados.has(p.ref));
  const comEtiqueta = naTela.filter((p) => p.temEtiqueta).map((p) => p.ref);
  const todos = pedidos.length > 0 && naTela.length === pedidos.length;

  const alternar = (ref: string) =>
    setMarcados((s) => {
      const n = new Set(s);
      if (!n.delete(ref)) n.add(ref);
      return n;
    });

  const imprimir = (refs: string[]) =>
    start(async () => {
      setMsg(null);
      await abrirDepois(async () => {
        const r = await imprimirEtiquetas(refs);
        if (r.ok) return r.url ?? null;
        setMsg(r.erro);
        return null;
      });
    });

  return (
    <div className={cn(naTela.length > 0 && 'pb-20')}>
      <div className="flex items-center gap-3 px-4 py-2 text-[13px] text-stone-600 md:px-5">
        <label className="flex cursor-pointer items-center gap-2.5 py-1">
          <input
            type="checkbox"
            checked={todos}
            onChange={() => setMarcados(todos ? new Set() : new Set(pedidos.map((p) => p.ref)))}
            className="h-[18px] w-[18px] accent-[var(--color-leather-dark)]"
          />
          Selecionar {pedidos.length === 1 ? 'o pedido' : `os ${pedidos.length}`}
        </label>
      </div>
      {msg && (
        <p role="alert" className="mx-4 mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200 md:mx-5">
          {msg}
        </p>
      )}
      <ul className="space-y-2.5">
        {pedidos.map((p) => (
          <li key={p.ref} className={cn('overflow-hidden rounded-xl bg-white ring-1 transition-shadow', marcados.has(p.ref) ? 'ring-2 ring-leather' : 'ring-black/[0.06]')}>
            <div className="flex items-center gap-2.5 border-b border-stone-100 bg-stone-50/70 px-4 py-2 md:px-5">
              <input
                type="checkbox"
                checked={marcados.has(p.ref)}
                onChange={() => alternar(p.ref)}
                aria-label={`Selecionar o pedido de ${p.quem}`}
                className="h-[18px] w-[18px] shrink-0 accent-[var(--color-leather-dark)]"
              />
              <span className="min-w-0 truncate text-sm font-semibold text-ink">{p.quem}</span>
              {p.lugar && <span className="hidden truncate text-xs text-stone-500 sm:inline">{p.lugar}</span>}
              {p.whats && (
                <a href={p.whats} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${p.quem}`} title="Chamar no WhatsApp" className="shrink-0 rounded p-1 text-whatsapp-dark hover:bg-stone-200/60">
                  <MessageCircle className="h-4 w-4" />
                </a>
              )}
              <span className="ml-auto shrink-0 text-xs text-stone-500">
                <span className="hidden md:inline">
                  <span className="font-mono">{p.ref}</span>
                  {' · '}
                </span>
                {p.quando}
              </span>
            </div>
            <div className="grid gap-x-5 gap-y-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_130px_170px_150px] md:items-center md:px-5">
              <Link href={`/admin/pedidos/${p.ref}`} className="block min-w-0 space-y-2">
                {p.itens.slice(0, MAX_ITENS).map((i, k) => (
                  <span key={k} className="flex items-center gap-3">
                    <Foto caminho={i.foto} tam={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{i.nome}</span>
                      <span className="block truncate text-xs text-stone-500">{i.detalhe}</span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-ink">x{i.qtd}</span>
                  </span>
                ))}
                {p.itens.length > MAX_ITENS && <span className="block text-xs text-stone-500">e mais {p.itens.length - MAX_ITENS}</span>}
              </Link>
              <div className="flex items-baseline justify-between gap-3 border-t border-stone-100 pt-2.5 md:block md:border-0 md:pt-0">
                <span className="text-sm font-semibold tabular-nums text-ink">{dinheiro(p.total)}</span>
                <span className="text-xs text-stone-500 md:block">
                  {p.forma}
                  {p.link ? ' · link' : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 md:flex-col md:items-start">
                <Selo cor={COR_FILA[p.fila]}>{p.selo}</Selo>
                {p.prazo ? <Prazo p={p.prazo} /> : <span className="text-xs text-stone-500">{p.entrega}</span>}
              </div>
              <div className="flex gap-2 md:flex-col">
                {p.fila === 'postar' && p.temEtiqueta ? (
                  <button type="button" disabled={pendente} onClick={() => imprimir([p.ref])} className={cn(botao.principal, 'flex-1')}>
                    <Printer className="h-4 w-4" /> Etiqueta
                  </button>
                ) : null}
                <Link href={`/admin/pedidos/${p.ref}`} className={cn(p.fila === 'problema' || p.fila === 'separar' ? botao.principal : botao.secundario, 'flex-1')}>
                  {p.fila === 'problema' ? 'Resolver' : 'Abrir pedido'}
                </Link>
              </div>
              {p.erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] leading-snug text-red-800 md:col-span-4">{p.erro}</p>}
            </div>
          </li>
        ))}
      </ul>

      {naTela.length > 0 && (
        <div className="fixed inset-x-3 bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 flex items-center gap-2 rounded-xl bg-cafe p-2 pl-4 text-white shadow-2xl md:inset-x-auto md:bottom-6 md:left-[calc(50%+116px)] md:-translate-x-1/2" role="region" aria-label="Pedidos selecionados">
          <span className="mr-auto text-sm tabular-nums md:mr-4">
            {naTela.length}
            <span className="hidden sm:inline">{naTela.length === 1 ? ' selecionado' : ' selecionados'}</span>
          </span>
          <Link href={`/admin/pedidos/separacao?refs=${naTela.map((p) => p.ref).join(',')}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-[13px] font-medium hover:bg-white/20">
            <ClipboardList className="h-4 w-4" /> Separação
          </Link>
          <button
            type="button"
            disabled={pendente || comEtiqueta.length === 0}
            onClick={() => imprimir(comEtiqueta)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[13px] font-medium text-ink disabled:opacity-40"
          >
            <Printer className="h-4 w-4" /> {pendente ? 'Abrindo…' : `Etiquetas (${comEtiqueta.length})`}
          </button>
          <button type="button" onClick={() => setMarcados(new Set())} aria-label="Limpar a seleção" className="rounded-lg p-2 text-white/70 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
