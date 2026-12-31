import type { ReactNode } from 'react';
import { BuscaGeral } from './BuscaGeral';

export function AdminTopbar({ title, actions, sino }: { title: string; actions?: ReactNode; sino: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-black/[0.07] bg-white print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-[1320px] items-center gap-2 px-4 md:h-[60px] md:gap-4 md:px-6">
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink md:text-lg">{title}</h1>
        {actions && <div className="hidden shrink-0 items-center gap-2 lg:flex">{actions}</div>}
        <BuscaGeral />
        {sino}
      </div>
      {actions && <div className="flex gap-2 overflow-x-auto px-4 pb-2.5 pt-0.5 [scrollbar-width:none] md:px-6 lg:hidden">{actions}</div>}
    </header>
  );
}
