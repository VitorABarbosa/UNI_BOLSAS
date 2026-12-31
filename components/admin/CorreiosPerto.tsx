'use client';

import { useState } from 'react';
import { LOJA_FISICA } from '@/lib/content/store';
import type { OpcaoAgencia } from '@/lib/automacao/agencias';

type Onde = 'loja' | 'casa';

const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`);

/** Tempo estimado: a pé até ~1,5 km, de carro acima (linha reta × 1,3 pelas ruas). */
function tempo(km: number): string {
  const ruas = km * 1.3;
  if (km <= 1.5) return `~${Math.max(5, Math.round((ruas * 12) / 5) * 5)} min a pé`;
  return `~${Math.max(5, Math.round((ruas * 3 + 3) / 5) * 5)} min de carro`;
}

/**
 * Onde levar os pedidos dos Correios: a etiqueta vale em qualquer agência,
 * então é só escolher a mais prática. Com loja física, filtro entre "perto da
 * loja" e "perto de casa"; cada agência com o botão do mapa.
 */
export function CorreiosPerto({
  pertoDaLoja,
  pertoDeCasa,
  mapaLoja,
  mapaCasa,
  enderecoLoja,
  enderecoCasa,
}: {
  pertoDaLoja: OpcaoAgencia[];
  pertoDeCasa: OpcaoAgencia[];
  mapaLoja: string;
  mapaCasa: string;
  enderecoLoja: string;
  enderecoCasa: string;
}) {
  const [onde, setOnde] = useState<Onde>(LOJA_FISICA ? 'loja' : 'casa');
  const lista = onde === 'loja' ? pertoDaLoja : pertoDeCasa;
  const mapa = onde === 'loja' ? mapaLoja : mapaCasa;

  const aba = (id: Onde, rotulo: string, sub: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={onde === id}
      onClick={() => setOnde(id)}
      className={`flex-1 rounded-md px-3 py-2.5 text-left transition-colors ${
        onde === id ? 'bg-stone-900 text-white' : 'bg-white text-stone-700 hover:bg-stone-100'
      }`}
    >
      <span className="block text-sm font-semibold">{rotulo}</span>
      <span className={`block text-xs ${onde === id ? 'text-stone-300' : 'text-stone-500'}`}>{sub}</span>
    </button>
  );

  return (
    <div className="space-y-3" data-onde={onde}>
      {LOJA_FISICA && (
        <div className="flex gap-1 rounded-lg border bg-stone-50 p-1" role="tablist" aria-label="Agências perto de">
          {aba('loja', '📍 Perto da loja', enderecoLoja)}
          {aba('casa', '🏠 Perto de casa', enderecoCasa)}
        </div>
      )}

      {lista.length > 0 ? (
        <ol className="grid gap-2 sm:grid-cols-2">
          {lista.map((a, i) => (
            <li key={a.id} className="flex items-start gap-3 rounded-lg border bg-white p-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-medium leading-snug">{a.nome}</span>
                  {a.km != null ? (
                    <span className="whitespace-nowrap rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-semibold text-white">≈ {fmtKm(a.km)}</span>
                  ) : (
                    <span className="whitespace-nowrap text-[11px] text-stone-400">calculando distância…</span>
                  )}
                </span>
                {a.km != null && <span className="block text-xs font-medium text-amber-800">{tempo(a.km)}</span>}
                <span className="block text-xs text-stone-500">{a.endereco || 'Endereço não informado'}</span>
                <a href={a.mapa} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-xs font-medium text-stone-900 underline">
                  Abrir no mapa ↗
                </a>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-dashed bg-stone-50 p-3 text-stone-600">
          O Melhor Envio não trouxe a lista de agências agora. Use o mapa abaixo para ver as mais perto.
        </p>
      )}

      <a
        href={mapa}
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-center gap-2 rounded-md border border-stone-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-stone-900 hover:bg-stone-900 hover:text-white"
      >
        Ver todas as agências {onde === 'loja' ? 'perto da loja' : 'perto de casa'} no Google Maps ↗
      </a>
      <p className="text-xs text-stone-500">
        Da mais perto para a mais longe. Distância em linha reta e tempo estimado, só para comparar: o caminho real aparece no mapa. Confira
        o horário antes de ir, porque algumas agências fecham cedo ou não abrem sábado.
      </p>
    </div>
  );
}
