'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ABAS, GRUPOS } from './menu';
import { SignOutButton } from './SignOutButton';

const ativo = (pathname: string, i: { href: string; exact: boolean }) => (i.exact ? pathname === i.href : pathname.startsWith(i.href));

function Navegacao({ pathname, selo, aoClicar }: { pathname: string; selo: ReactNode; aoClicar?: () => void }) {
  const linha = 'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors';
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Menu do painel">
      {GRUPOS.map((g) => (
        <div key={g.titulo}>
          <div className="px-3 pb-1.5 text-xs text-white/45">{g.titulo}</div>
          <div className="space-y-0.5">
            {g.itens.map((i) => {
              const aqui = ativo(pathname, i);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={aoClicar}
                  aria-current={aqui ? 'page' : undefined}
                  className={cn(linha, aqui ? 'bg-white/[0.12] font-medium text-white' : 'text-white/75 hover:bg-white/[0.06] hover:text-white')}
                >
                  {aqui && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-caramel" aria-hidden="true" />}
                  <i.icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{i.label}</span>
                  {i.href === '/admin/pedidos' && selo}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      <a href="/" target="_blank" rel="noopener noreferrer" className={cn(linha, 'text-white/75 hover:bg-white/[0.06] hover:text-white')}>
        <ExternalLink className="h-[18px] w-[18px]" />
        Ver o site
      </a>
    </nav>
  );
}

function Rodape({ email }: { email: string }) {
  return (
    <div className="border-t border-white/10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
      <Link href="/admin/seguranca" className="block truncate rounded-lg px-3 py-1.5 text-xs text-white/60 hover:text-white" title={email}>
        {email}
      </Link>
      <SignOutButton />
    </div>
  );
}

/** Menu lateral no computador; no celular, abas embaixo e o menu inteiro em "Mais". */
export function AdminSidebar({ user, selo }: { user: { email: string }; selo: ReactNode }) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);

  // Fecha o menu do celular com Esc e trava a rolagem do fundo enquanto aberto.
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('keydown', esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = antes;
    };
  }, [aberto]);

  const marca = (
    <Link href="/admin" onClick={() => setAberto(false)} className="font-serif text-xl italic text-white">
      Uni Bolsas
    </Link>
  );
  const emMais = !ABAS.some((a) => ativo(pathname, a));

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col bg-cafe md:flex print:hidden">
        <div className="flex h-[60px] shrink-0 items-center px-6">{marca}</div>
        <Navegacao pathname={pathname} selo={selo} />
        <Rodape email={user.email} />
      </aside>

      <nav
        aria-label="Atalhos do painel"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-black/10 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {ABAS.map((i) => {
          const aqui = ativo(pathname, i);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={aqui ? 'page' : undefined}
              className={cn('relative flex h-[58px] flex-col items-center justify-center gap-1 text-[11px]', aqui ? 'font-semibold text-leather-dark' : 'text-stone-500')}
            >
              <i.icon className={cn('h-[21px] w-[21px]', aqui && 'stroke-[2.25]')} />
              {i.label}
              {i.href === '/admin/pedidos' && <span className="absolute left-1/2 top-1 ml-1 flex">{selo}</span>}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-expanded={aberto}
          className={cn('flex h-[58px] flex-col items-center justify-center gap-1 text-[11px]', emMais ? 'font-semibold text-leather-dark' : 'text-stone-500')}
        >
          <Menu className="h-[21px] w-[21px]" />
          Mais
        </button>
      </nav>

      {aberto && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu do painel">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[290px] max-w-[85vw] flex-col bg-cafe shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between pl-6 pr-3">
              {marca}
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar menu" className="rounded-lg p-2 text-white/80 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <Navegacao pathname={pathname} selo={selo} aoClicar={() => setAberto(false)} />
            <Rodape email={user.email} />
          </div>
        </div>
      )}
    </>
  );
}
