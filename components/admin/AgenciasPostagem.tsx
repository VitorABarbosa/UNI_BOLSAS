'use client';

import { useState, useTransition } from 'react';
import { salvarAgenciaPadrao } from '@/app/admin/_actions/nota';
import type { OpcaoAgencia, Transportadora } from '@/lib/automacao/agencias';

/** Uma transportadora: escolher a agência padrão entre as perto da loja e as perto de casa. */
function Escolha({ t }: { t: Transportadora }) {
  const [escolhida, setEscolhida] = useState<number | null>(t.escolhida);
  const [pendente, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const escolher = (id: number | null) => {
    setEscolhida(id);
    setMsg(null);
    start(async () => {
      const r = await salvarAgenciaPadrao(t.id, id);
      setMsg(r.ok ? { ok: true, texto: 'Salvo. Os próximos pedidos dessa transportadora vão pra essa agência.' } : { ok: false, texto: r.erro });
    });
  };

  const opcao = (a: OpcaoAgencia) => (
    <li key={a.id}>
      <label className={`flex cursor-pointer gap-3 rounded-md border px-3 py-2 ${escolhida === a.id ? 'border-stone-900 bg-stone-50' : 'border-stone-200'}`}>
        <input type="radio" name={`agencia-${t.id}`} checked={escolhida === a.id} onChange={() => escolher(a.id)} disabled={pendente} className="mt-1" />
        <span>
          <span className="block font-medium">{a.nome}</span>
          <span className="block text-xs text-stone-500">{a.endereco || 'Endereço não informado'}</span>
        </span>
      </label>
    </li>
  );

  const conhecida = [...t.pertoDaLoja, ...t.pertoDeCasa].some((a) => a.id === escolhida);

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-medium">{t.nome}</legend>
      <label className={`flex cursor-pointer gap-3 rounded-md border px-3 py-2 ${escolhida === null ? 'border-stone-900 bg-stone-50' : 'border-stone-200'}`}>
        <input type="radio" name={`agencia-${t.id}`} checked={escolhida === null} onChange={() => escolher(null)} disabled={pendente} className="mt-1" />
        <span>
          <span className="block font-medium">Automática</span>
          <span className="block text-xs text-stone-500">A mais perto de casa, escolhida a cada pedido.</span>
        </span>
      </label>
      {escolhida !== null && !conhecida && (
        <p className="text-xs text-stone-500">Escolhida hoje: agência nº {escolhida} (fora das listas abaixo).</p>
      )}
      {t.pertoDaLoja.length > 0 && (
        <>
          <div className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-500">Perto da loja (Brás)</div>
          <ul className="space-y-1.5">{t.pertoDaLoja.map(opcao)}</ul>
        </>
      )}
      {t.pertoDeCasa.length > 0 && (
        <>
          <div className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-500">Perto de casa</div>
          <ul className="space-y-1.5">{t.pertoDeCasa.map(opcao)}</ul>
        </>
      )}
      {pendente && <p className="text-xs text-stone-500">Salvando…</p>}
      {msg && <p className={`text-xs ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.texto}</p>}
    </fieldset>
  );
}

export function AgenciasPostagem({ transportadoras }: { transportadoras: Transportadora[] }) {
  return (
    <div className="space-y-5">
      {transportadoras.map((t) => (
        <Escolha key={t.id} t={t} />
      ))}
    </div>
  );
}
