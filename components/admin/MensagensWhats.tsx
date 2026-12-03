'use client';

import { useState } from 'react';

export type MensagemPronta = { id: string; titulo: string; texto: string; whats: string | null };

/** Mensagens prontas pra cliente: escolhe, confere, copia ou abre direto no WhatsApp dela. */
export function MensagensWhats({ mensagens }: { mensagens: MensagemPronta[] }) {
  const [sel, setSel] = useState(mensagens[0]?.id ?? '');
  const [copiado, setCopiado] = useState<string | null>(null);
  const atual = mensagens.find((x) => x.id === sel) ?? mensagens[0];
  if (!atual) return <p className="text-stone-500">Nenhuma mensagem para esta etapa.</p>;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(atual.texto);
    } catch {
      window.prompt('Copie a mensagem:', atual.texto);
    }
    setCopiado(atual.id);
    setTimeout(() => setCopiado(null), 2500);
  };

  return (
    <div className="space-y-3">
      {mensagens.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Mensagens">
          {mensagens.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === atual.id}
              onClick={() => setSel(x.id)}
              className={`rounded-full border px-3 py-1 text-xs ${x.id === atual.id ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 text-stone-700'}`}
            >
              {x.titulo}
            </button>
          ))}
        </div>
      )}
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border bg-[#e7f6e9] px-3 py-2 font-sans text-[13px] leading-relaxed text-stone-800">
        {atual.texto}
      </pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copiar} className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-white">
          {copiado === atual.id ? 'Copiado ✓' : 'Copiar mensagem'}
        </button>
        {atual.whats ? (
          <a href={atual.whats} target="_blank" rel="noreferrer" className="rounded-md bg-[#25D366] px-4 py-2 text-xs font-medium text-white">
            Abrir no WhatsApp dela
          </a>
        ) : (
          <span className="self-center text-xs text-stone-500">Sem telefone no pedido: copie e mande pelo WhatsApp.</span>
        )}
      </div>
    </div>
  );
}
