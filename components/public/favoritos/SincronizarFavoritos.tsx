'use client';

import { useEffect, useRef } from 'react';
import { favoritosDaConta, guardarFavoritos } from '@/app/(public)/conta/_favoritos';
import { useContasVisiveis } from '@/components/public/conta/ContaBotao';
import { juntarFavoritos, useFavoritos } from '@/lib/favoritos';

const JA_JUNTOU = 'uni-favoritos-juntou';

/**
 * Favoritos na conta: ao abrir o site (uma vez por visita), junta os da conta
 * com os do aparelho; depois, cada mudança vai pra conta. Quem não está logada
 * não guarda nada no servidor (ele ignora).
 */
export function SincronizarFavoritos() {
  const lista = useFavoritos();
  const contas = useContasVisiveis();
  const pronto = useRef(false);
  const ultimo = useRef<string | null>(null);

  useEffect(() => {
    if (!contas || pronto.current) return;
    pronto.current = true;
    // Uma vez por visita, depois de entrar na conta.
    let juntou = false;
    try {
      juntou = sessionStorage.getItem(JA_JUNTOU) === '1';
    } catch {}
    if (juntou) return;
    void favoritosDaConta()
      .then((daConta) => {
        if (!daConta) return; // não está logada: tenta de novo na próxima página
        juntarFavoritos(daConta);
        try {
          sessionStorage.setItem(JA_JUNTOU, '1');
        } catch {}
      })
      .catch(() => {});
  }, [contas]);

  useEffect(() => {
    if (!contas) return;
    const chave = JSON.stringify(lista.map((f) => f.productId));
    if (ultimo.current === null) {
      ultimo.current = chave;
      return;
    }
    if (chave === ultimo.current) return;
    const t = setTimeout(() => {
      ultimo.current = chave;
      void guardarFavoritos(lista).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [lista, contas]);

  return null;
}
