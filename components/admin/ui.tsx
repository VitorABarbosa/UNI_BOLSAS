import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { publicImageUrl } from '@/lib/supabase/image-url';
import type { Fila } from '@/lib/admin/pedidos';

/** Um bloco do painel: título, ação à direita e o conteúdo. */
export function Bloco({ titulo, dica, acao, children, className, id }: { titulo?: string; dica?: string; acao?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn('rounded-xl bg-white ring-1 ring-black/[0.06]', className)}>
      {titulo && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pt-3.5 md:px-5 md:pt-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">{titulo}</h2>
            {dica && <p className="text-xs text-stone-500">{dica}</p>}
          </div>
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

export function LinkDoBloco({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-my-1 rounded-md py-1 text-[13px] font-medium text-leather underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

/** Foto de produto num quadrado; sem foto, um quadrado neutro. */
export function Foto({ caminho, tam = 48, className }: { caminho?: string | null; tam?: number; className?: string }) {
  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-lg bg-stone-100 ring-1 ring-black/5', className)} style={{ width: tam, height: tam }}>
      {caminho && <Image src={publicImageUrl(caminho)} alt="" fill sizes={`${tam}px`} className="object-cover" />}
    </span>
  );
}

export const COR_FILA: Record<Fila, string> = {
  separar: 'bg-amber-100 text-amber-900',
  postar: 'bg-sky-100 text-sky-900',
  retirar: 'bg-violet-100 text-violet-900',
  transito: 'bg-sky-50 text-sky-800',
  problema: 'bg-red-100 text-red-800',
  aguardando: 'bg-stone-100 text-stone-700',
  concluido: 'bg-green-100 text-green-800',
  cancelado: 'bg-stone-200 text-stone-600',
};

export function Selo({ children, cor }: { children: ReactNode; cor: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', cor)}>{children}</span>;
}

export const COR_PRAZO = { atrasado: 'text-red-700', hoje: 'text-amber-800', ok: 'text-stone-500' } as const;

/** "Postar até sex., 05/12", em vermelho quando passou. */
export function Prazo({ p }: { p: { situacao: 'atrasado' | 'hoje' | 'ok'; dia: string } }) {
  return (
    <span className={cn('text-xs', p.situacao !== 'ok' && 'font-semibold', COR_PRAZO[p.situacao])}>
      {p.situacao === 'atrasado' ? `Atrasado, era ${p.dia}` : p.situacao === 'hoje' ? 'Postar hoje' : `Postar até ${p.dia}`}
    </span>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-stone-500 md:px-5">{children}</p>;
}

export const botao = {
  principal: 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-cafe px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-leather-dark disabled:opacity-50',
  secundario: 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-[13px] font-medium text-ink ring-1 ring-stone-300 transition-colors hover:ring-stone-500 disabled:opacity-50',
};
