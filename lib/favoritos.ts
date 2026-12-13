'use client';

import { useSyncExternalStore } from 'react';

/**
 * Bolsas favoritas da cliente. Ficam no aparelho (como a sacola) e, pra quem
 * está logada, também na conta (`SincronizarFavoritos`), pra aparecerem no
 * celular e no computador.
 */
export type Favorito = { productId: string; slug: string; name: string; image: string | null; addedAt: string };

const CHAVE = 'uni-favoritos-v1';
const EVENTO = 'uni-favoritos';
const VAZIO: Favorito[] = [];
const MAXIMO = 200;

let cacheRaw: string | null = null;
let cache: Favorito[] = VAZIO;

const valido = (x: unknown): x is Favorito =>
  Boolean(x && typeof x === 'object' && typeof (x as Favorito).productId === 'string' && typeof (x as Favorito).slug === 'string' && typeof (x as Favorito).name === 'string');

export function lerFavoritos(): Favorito[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CHAVE);
  } catch {
    return cache;
  }
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const p: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(p) ? p.filter(valido) : VAZIO;
  } catch {
    cache = VAZIO;
  }
  return cache;
}

function gravar(lista: Favorito[]): void {
  const raw = JSON.stringify(lista.slice(0, MAXIMO));
  try {
    window.localStorage.setItem(CHAVE, raw);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  cacheRaw = raw;
  cache = lista.slice(0, MAXIMO);
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHAVE) onChange();
  };
  window.addEventListener(EVENTO, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENTO, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useFavoritos(): Favorito[] {
  return useSyncExternalStore(assinar, lerFavoritos, () => VAZIO);
}

export function ehFavorito(lista: Favorito[], productId: string): boolean {
  return lista.some((f) => f.productId === productId);
}

/** Liga/desliga. Devolve se ficou favoritada. */
export function alternarFavorito(peca: Omit<Favorito, 'addedAt'>): boolean {
  const atual = lerFavoritos();
  if (ehFavorito(atual, peca.productId)) {
    gravar(atual.filter((f) => f.productId !== peca.productId));
    return false;
  }
  gravar([{ ...peca, addedAt: new Date().toISOString() }, ...atual]);
  return true;
}

export function tirarFavorito(productId: string): void {
  gravar(lerFavoritos().filter((f) => f.productId !== productId));
}

/** Junta os favoritos guardados na conta com os deste aparelho. */
export function juntarFavoritos(daConta: Favorito[]): void {
  const atual = lerFavoritos();
  const ids = new Set(atual.map((f) => f.productId));
  const novos = daConta.filter((f) => valido(f) && !ids.has(f.productId));
  if (novos.length) gravar([...atual, ...novos].sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt)));
}
