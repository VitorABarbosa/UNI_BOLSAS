'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useAcao } from '@/hooks/useAcao';
import { enviarNovidades, naoAvisarNovidades, testarNovidades } from '@/app/admin/_actions/novidades';
import type { PainelNovidades } from '@/lib/automacao/novidades-email';

const dataHora = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Novidades por e-mail: as peças novas que ainda não foram avisadas, e os envios feitos. */
export function NovidadesEmail({ painel }: { painel: PainelNovidades }) {
  const comFoto = painel.pendentes.filter((p) => !p.semFoto);
  const [marcadas, setMarcadas] = useState<string[]>(comFoto.slice(0, 6).map((p) => p.id));
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useAcao();

  const rodar = (acao: (ids: string[]) => Promise<{ ok: boolean; texto: string }>, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    setAviso(null);
    iniciar(async () => setAviso(await acao(marcadas)));
  };
  const alternar = (id: string) => setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : m.length >= 6 ? m : [...m, id]));

  return (
    <section className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm" data-novidades={painel.pendentes.length}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">✉️ Novidades por e-mail</h2>
        <span className="text-xs text-stone-500">
          {painel.destinatarios} {painel.destinatarios === 1 ? 'cliente recebe' : 'clientes recebem'} (contas confirmadas, fora quem saiu da lista)
        </span>
      </div>
      <p className="mt-1 text-xs text-stone-600">
        Toda bolsa que você <strong>ativa</strong> no site vai sozinha num e-mail com foto, preço e link. O site espera 2 horas pra juntar as
        peças ativadas em sequência, manda só entre 9h e 20h e no máximo um e-mail a cada 3 dias.
      </p>

      {painel.pendentes.length === 0 ? (
        <p className="mt-3 rounded-md bg-stone-50 p-3 text-stone-600">Nenhuma peça nova esperando. Quando você ativar uma bolsa, ela aparece aqui.</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">Esperando para avisar ({painel.pendentes.length})</span>
            {painel.proximo && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Envio automático: {dataHora.format(new Date(painel.proximo))}</span>}
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {painel.pendentes.map((p) => (
              <li key={p.id}>
                <label className={`flex items-center gap-3 rounded-md border p-2 ${p.semFoto ? 'opacity-60' : 'cursor-pointer'} ${marcadas.includes(p.id) ? 'border-stone-900' : ''}`}>
                  <input type="checkbox" disabled={p.semFoto} checked={marcadas.includes(p.id)} onChange={() => alternar(p.id)} />
                  <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded bg-stone-100">
                    {p.foto && <Image src={p.foto} alt="" fill sizes="48px" className="object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 leading-snug">{p.nome}</span>
                    <span className="text-xs text-stone-500">{p.semFoto ? 'Sem foto: entra quando tiver foto' : p.preco}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pendente || marcadas.length === 0 || painel.destinatarios === 0}
              onClick={() => rodar(enviarNovidades, `Mandar agora o e-mail com ${marcadas.length} ${marcadas.length === 1 ? 'peça' : 'peças'} para ${painel.destinatarios} clientes?`)}
              className="rounded-md bg-cafe px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {pendente ? 'Enviando…' : `Enviar agora para ${painel.destinatarios} clientes`}
            </button>
            <button type="button" disabled={pendente || marcadas.length === 0} onClick={() => rodar(testarNovidades)} className="rounded-md border px-4 py-2 text-xs font-medium disabled:opacity-50">
              Mandar um teste pra mim
            </button>
            <button
              type="button"
              disabled={pendente || marcadas.length === 0}
              onClick={() => rodar(naoAvisarNovidades, 'Essas peças não vão no e-mail de novidades. Continuar?')}
              className="rounded-md px-3 py-2 text-xs text-stone-600 underline disabled:opacity-50"
            >
              Não avisar estas
            </button>
          </div>
          <p className="mt-1 text-xs text-stone-500">Até 6 peças por e-mail. As marcadas vão no envio, no teste ou no &ldquo;não avisar&rdquo;.</p>
        </>
      )}
      {aviso && <p className={`mt-2 rounded-md p-2 text-xs ${aviso.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{aviso.texto}</p>}

      {painel.anuncios.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-stone-700">Envios feitos ({painel.anuncios.length})</summary>
          <ul className="mt-2 space-y-1 text-xs text-stone-600">
            {painel.anuncios.map((a) => (
              <li key={a.id} className="rounded bg-stone-50 px-2 py-1.5">
                <strong>{dataHora.format(new Date(a.criadoEm))}</strong> · {a.enviados} {a.enviados === 1 ? 'cliente' : 'clientes'}
                {a.falhas > 0 && ` · ${a.falhas} não saíram`}
                {a.emAndamento && ' · enviando…'} · {a.origem === 'painel' ? 'enviado pelo painel' : 'automático'}
                <div className="truncate text-stone-500">{a.produtos.join(' · ')}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
