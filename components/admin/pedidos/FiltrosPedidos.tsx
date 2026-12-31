'use client';

import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { Search } from 'lucide-react';

const campo = 'h-10 rounded-lg bg-white px-3 text-sm text-ink ring-1 ring-stone-300';

/** Busca, período e forma de pagamento. Escolher já filtra, sem botão. */
export function FiltrosPedidos({ aba, q, dias, forma, prazo, formas }: { aba: string; q: string; dias: string; forma: string; prazo: string; formas: readonly string[] }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const aplicar = () => {
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(form.current!)) if (typeof v === 'string' && v.trim()) p.set(k, v.trim());
    router.push(`/admin/pedidos?${p}`, { scroll: false });
  };
  return (
    <form
      ref={form}
      role="search"
      className="grid grid-cols-2 gap-2 md:flex"
      onSubmit={(e) => {
        e.preventDefault();
        aplicar();
      }}
    >
      <input type="hidden" name="aba" value={aba} />
      {prazo && <input type="hidden" name="prazo" value={prazo} />}
      <label className="relative col-span-2 min-w-0 md:flex-1">
        <span className="sr-only">Buscar pedido</span>
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
        <input name="q" type="search" defaultValue={q} placeholder="Nome, código, CPF/CNPJ, e-mail ou telefone" enterKeyHint="search" className={`${campo} w-full pl-9`} />
      </label>
      <select name="dias" defaultValue={dias} onChange={aplicar} aria-label="Período" className={campo}>
        <option value="">Qualquer data</option>
        <option value="7">Últimos 7 dias</option>
        <option value="30">Últimos 30 dias</option>
        <option value="90">Últimos 90 dias</option>
      </select>
      <select name="forma" defaultValue={forma} onChange={aplicar} aria-label="Forma de pagamento" className={campo}>
        <option value="">Todas as formas</option>
        {formas.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
    </form>
  );
}
