'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Aviso } from '@/lib/admin/painel';

const COR = { erro: 'bg-red-600', atencao: 'bg-amber-500', normal: 'bg-stone-400' } as const;

/** O sino: o que está pedindo atenção agora, cada aviso levando ao lugar certo. */
export function Sino({ avisos }: { avisos: Aviso[] }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const urgente = avisos.some((a) => a.tom === 'erro');
  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-label={avisos.length ? `Avisos: ${avisos.length}` : 'Avisos: nenhum'}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink transition-colors hover:bg-stone-100"
      >
        <Bell className="h-5 w-5" />
        {avisos.length > 0 && (
          <span className={cn('absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10.5px] font-semibold leading-none text-white ring-2 ring-white', urgente ? 'bg-red-600' : 'bg-dado')}>
            {avisos.length}
          </span>
        )}
      </button>
      {aberto && (
        <div className="fixed inset-x-3 top-[60px] z-50 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10 md:absolute md:inset-x-auto md:right-0 md:top-12 md:w-[380px]">
          <p className="border-b border-stone-100 px-4 py-3 text-sm font-semibold text-ink">Avisos</p>
          {avisos.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-stone-500">Nada pedindo atenção agora.</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-stone-100 overflow-y-auto">
              {avisos.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} onClick={() => setAberto(false)} className="flex gap-3 px-4 py-3 transition-colors hover:bg-stone-50">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', COR[a.tom])} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{a.titulo}</span>
                      <span className="line-clamp-2 block text-[13px] leading-snug text-stone-600">{a.texto}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
