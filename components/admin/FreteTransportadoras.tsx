'use client';

import { useState, useTransition } from 'react';
import { compararTransportadoras, salvarTransportadora, type LinhaComparacao, type ResultadoComparacao } from '@/app/admin/_actions/frete';
import { formatPriceBRL } from '@/lib/format';

export type Outra = { chave: string; nome: string; ligada: boolean };

/** Liga/desliga cada transportadora no site e compara os preços na conta da loja. */
export function FreteTransportadoras({ outras }: { outras: Outra[] }) {
  const [ligadas, setLigadas] = useState<Record<string, boolean>>(() => Object.fromEntries(outras.map((o) => [o.chave, o.ligada])));
  const [salvando, salvar] = useTransition();
  const [erro, setErro] = useState('');
  const [comparando, comparar] = useTransition();
  const [res, setRes] = useState<ResultadoComparacao | null>(null);
  const [cep, setCep] = useState('');

  const trocar = (chave: string, ligada: boolean) => {
    setErro('');
    setLigadas((l) => ({ ...l, [chave]: ligada }));
    salvar(async () => {
      const r = await salvarTransportadora(chave, ligada);
      if (!r.ok) {
        setErro(r.erro);
        setLigadas((l) => ({ ...l, [chave]: !ligada }));
      }
    });
  };
  const rodar = (c?: string) => comparar(async () => setRes(await compararTransportadoras(c)));

  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-md border bg-white">
        <li className="flex items-center justify-between gap-3 px-3 py-2.5">
          <span className="font-medium">Correios</span>
          <span className="text-xs text-stone-500">sempre aparece</span>
        </li>
        {outras.map((o) => (
          <li key={o.chave}>
            <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5">
              <span className="font-medium">{o.nome}</span>
              <span className="flex items-center gap-2 text-xs text-stone-500">
                {ligadas[o.chave] ? 'no site, quando sai mais barata' : 'desligada'}
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-stone-900"
                  checked={!!ligadas[o.chave]}
                  disabled={salvando}
                  onChange={(e) => trocar(o.chave, e.target.checked)}
                />
              </span>
            </label>
          </li>
        ))}
      </ul>
      {erro && <p className="text-xs text-red-700">{erro}</p>}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => rodar()} disabled={comparando} className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
            {comparando ? 'Consultando…' : 'Comparar preços agora'}
          </button>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              rodar(cep);
            }}
          >
            <input
              value={cep}
              onChange={(e) => setCep(e.target.value.replace(/\D/g, '').slice(0, 8))}
              inputMode="numeric"
              placeholder="ou um CEP"
              aria-label="CEP para comparar"
              className="w-28 rounded-md border border-stone-300 px-3 py-1.5 text-base sm:text-sm"
            />
            <button type="submit" disabled={comparando || cep.length !== 8} className="rounded-md border border-stone-300 px-3 py-2 text-xs font-medium disabled:opacity-50">
              Ver
            </button>
          </form>
        </div>
        {res && !res.ok && <p className="text-xs text-red-700">{res.erro}</p>}
        {res?.ok && (
          <>
            <ul className="space-y-2">
              {res.linhas.map((l) => (
                <Linha key={l.lugar} l={l} outras={outras} />
              ))}
            </ul>
            <p className="text-xs text-stone-500">Preço de uma bolsa numa caixa pequena, com seguro. O mais barato de cada lugar está em verde.</p>
            {res.semResposta.length > 0 && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Sem preço de <strong>{res.semResposta.join(', ')}</strong>. Normalmente é porque falta ativar a transportadora na sua conta do
                Melhor Envio, escolhendo lá um ponto de postagem perto de você. Depois de ativar, compare de novo.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Linha({ l, outras }: { l: LinhaComparacao; outras: Outra[] }) {
  const itens = [{ nome: 'Correios', c: l.correios }, ...outras.map((o) => ({ nome: o.nome, c: l.outras[o.chave] ?? null }))];
  const menor = Math.min(...itens.map((i) => i.c?.preco ?? Infinity));
  return (
    <li className="rounded-md border bg-white px-3 py-2">
      <div className="font-medium">{l.lugar}</div>
      {l.falhou ? (
        <p className="text-xs text-stone-500">Não respondeu desta vez.</p>
      ) : (
        <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
          {itens.map((i) => (
            <div key={i.nome}>
              <dt className="text-xs text-stone-500">{i.nome}</dt>
              <dd className={i.c && i.c.preco === menor ? 'font-semibold text-green-700' : ''}>
                {i.c ? formatPriceBRL(i.c.preco) : '—'}
                {i.c && <span className="block text-xs font-normal text-stone-500">{i.c.prazo}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}
