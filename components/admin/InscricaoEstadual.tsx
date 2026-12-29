'use client';

import { useState } from 'react';
import { useAcao } from '@/hooks/useAcao';
import { salvarInscricao } from '@/app/admin/_actions/pedidos';
import { SEM_IE, soDigitos } from '@/lib/contas/regras';

/**
 * A SEFAZ recusou a nota de uma empresa: a loja preenche a Inscrição Estadual
 * certa, a nota sai e a etiqueta é comprada em seguida.
 */
export function InscricaoEstadual({
  refPedido,
  cnpj,
  atual,
  whats,
  temEnvio,
}: {
  refPedido: string;
  cnpj: string;
  atual: string;
  /** Link do WhatsApp com a pergunta já escrita. */
  whats: string | null;
  temEnvio: boolean;
}) {
  const [ie, setIe] = useState(atual === SEM_IE ? '' : atual);
  const [semIe, setSemIe] = useState(atual === SEM_IE);
  const [pendente, start] = useAcao();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <form
      className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const r = await salvarInscricao(refPedido, semIe ? SEM_IE : ie);
          setMsg(r.ok ? { ok: true, texto: temEnvio ? 'Nota emitida e etiqueta comprada.' : 'Nota emitida.' } : { ok: false, texto: r.erro });
        });
      }}
    >
      <div>
        <h2 className="font-semibold text-stone-900">Inscrição Estadual da empresa</h2>
        <p className="mt-1 text-stone-700">
          A compra foi no CNPJ {cnpj}. Se a empresa tem Inscrição Estadual, a SEFAZ só aceita a nota com ela. Peça o número à cliente ou consulte no Sintegra do estado dela.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs text-stone-700">
          Inscrição Estadual (só números)
          <input
            name="ie"
            value={ie}
            onChange={(e) => setIe(e.target.value)}
            disabled={semIe}
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            className="rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm disabled:bg-stone-100"
          />
        </label>
        <button
          type="submit"
          disabled={pendente || (!semIe && soDigitos(ie).length < 8)}
          className="rounded-md bg-stone-900 px-3 py-2.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {pendente ? 'Emitindo…' : 'Salvar e emitir a nota'}
        </button>
        {whats && (
          <a href={whats} target="_blank" rel="noopener noreferrer" className="rounded-md bg-green-600 px-3 py-2.5 text-xs font-medium text-white">
            Pedir no WhatsApp
          </a>
        )}
      </div>
      <label className="flex items-center gap-2 text-xs text-stone-700">
        <input type="checkbox" checked={semIe} onChange={(e) => setSemIe(e.target.checked)} className="h-4 w-4" />A empresa não tem Inscrição Estadual
      </label>
      {temEnvio && <p className="text-xs text-stone-600">Com a nota aprovada, a etiqueta é comprada em seguida, com o saldo do Melhor Envio.</p>}
      {msg && (
        <p role="status" className={`text-xs font-medium ${msg.ok ? 'text-green-800' : 'text-red-700'}`}>
          {msg.texto}
        </p>
      )}
    </form>
  );
}
