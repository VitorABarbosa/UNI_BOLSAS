'use client';

import { useEffect, useRef, useState } from 'react';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const rotuloDia = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(a!, m! - 1, d!, 12));
  return `${SEMANA[dt.getUTCDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
};
const curto = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};
const n = (v: number) => v.toLocaleString('pt-BR');

/** Largura real do contêiner, pra desenhar o SVG em pixels (texto e traço sem distorcer). */
function useLargura<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Escala "redonda" pro eixo: 0, 10, 20, 30… */
function passoBonito(max: number) {
  const bruto = Math.max(1, max) / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
}

/**
 * Visitas por dia: área + linha, com linha-guia e quadro ao passar o dedo
 * ou o mouse. O último ponto é hoje (parcial).
 */
export function GraficoVisitas({ porDia }: { porDia: { dia: string; views: number; wa: number }[] }) {
  const [ref, W] = useLargura<HTMLDivElement>();
  const [ativo, setAtivo] = useState<number | null>(null);
  const H = 220;
  const pad = { t: 12, r: 8, b: 26, l: 36 };
  const max = Math.max(1, ...porDia.map((d) => d.views));
  const passo = passoBonito(max);
  const topo = Math.ceil(max / passo) * passo;
  const iw = Math.max(1, W - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (porDia.length <= 1 ? iw / 2 : (i / (porDia.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / topo) * ih;
  const pontos = porDia.map((d, i) => [x(i), y(d.views)] as const);
  const caminho = (pts: (readonly [number, number])[]) =>
    pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
  // Hoje ainda não acabou: o último trecho vai tracejado, pra não parecer queda.
  const fechados = pontos.length > 1 ? pontos.slice(0, -1) : pontos;
  const linha = caminho(fechados);
  const trechoHoje = pontos.length > 1 ? caminho(pontos.slice(-2)) : '';
  const area = fechados.length
    ? `${linha}L${fechados.at(-1)![0]},${pad.t + ih}L${x(0)},${pad.t + ih}Z`
    : '';
  const ticks = Array.from({ length: Math.round(topo / passo) + 1 }, (_, k) => k * passo);
  const marcas = porDia.length > 1 ? [0, Math.floor((porDia.length - 1) / 2), porDia.length - 1] : [0];

  const mover = (clientX: number) => {
    const el = ref.current;
    if (!el || porDia.length === 0) return;
    const r = el.getBoundingClientRect();
    const rel = (clientX - r.left - pad.l) / iw;
    setAtivo(Math.max(0, Math.min(porDia.length - 1, Math.round(rel * (porDia.length - 1)))));
  };

  const a = ativo !== null ? porDia[ativo] : null;
  const hoje = porDia.length - 1;

  return (
    <div
      ref={ref}
      className="relative select-none"
      style={{ height: H }}
      onPointerMove={(e) => mover(e.clientX)}
      onPointerDown={(e) => mover(e.clientX)}
      onPointerLeave={() => setAtivo(null)}
      role="img"
      aria-label={`Visitas por dia: ${porDia.map((d) => `${curto(d.dia)} ${d.views}`).join(', ')}`}
    >
      {W > 0 && (
        <svg width={W} height={H} className="block overflow-visible">
          <defs>
            <linearGradient id="uni-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-leather, #8B5E3C)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--color-leather, #8B5E3C)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-whisper" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-stone font-mono text-[10px]">
                {n(t)}
              </text>
            </g>
          ))}
          <path d={area} fill="url(#uni-area)" />
          <path d={linha} fill="none" stroke="var(--color-leather, #8B5E3C)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {trechoHoje && (
            <path d={trechoHoje} fill="none" stroke="var(--color-leather, #8B5E3C)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
          )}
          {/* Hoje ainda está acontecendo: ponto vazado. */}
          {pontos[hoje] && (
            <circle cx={pontos[hoje][0]} cy={pontos[hoje][1]} r={4} fill="var(--color-pearl, #fff)" stroke="var(--color-leather, #8B5E3C)" strokeWidth={2} />
          )}
          {marcas.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 6}
              textAnchor={i === 0 ? 'start' : i === porDia.length - 1 ? 'end' : 'middle'}
              className="fill-stone font-mono text-[10px]"
            >
              {i === hoje ? 'hoje (parcial)' : curto(porDia[i]!.dia)}
            </text>
          ))}
          {a && ativo !== null && (
            <g>
              <line x1={x(ativo)} x2={x(ativo)} y1={pad.t} y2={pad.t + ih} stroke="var(--color-ink, #111)" strokeOpacity={0.25} strokeDasharray="3 3" />
              <circle cx={x(ativo)} cy={y(a.views)} r={5} fill="var(--color-leather, #8B5E3C)" stroke="var(--color-pearl, #fff)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {a && ativo !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 min-w-[150px] rounded-md border bg-white px-3 py-2 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(0, x(ativo) - 75), Math.max(0, W - 160)),
          }}
        >
          <p className="font-medium text-ink">
            {rotuloDia(a.dia)}
            {ativo === hoje ? ' · até agora' : ''}
          </p>
          <p className="mt-1 text-ink">
            <span className="font-mono">{n(a.views)}</span> visita{a.views === 1 ? '' : 's'}
          </p>
          <p className="text-stone">
            <span className="font-mono">{n(a.wa)}</span> clique{a.wa === 1 ? '' : 's'} no WhatsApp
          </p>
        </div>
      )}
    </div>
  );
}

/** Movimento por hora do dia (0h a 23h), com o pico destacado. */
export function GraficoHoras({ hours }: { hours: Record<string, number> }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const slots = Array.from({ length: 24 }, (_, h) => hours[String(h).padStart(2, '0')] ?? 0);
  const max = Math.max(1, ...slots);
  const pico = slots.indexOf(Math.max(...slots));
  return (
    <div className="relative">
      <div className="flex h-28 items-end gap-[2px]" onPointerLeave={() => setAtivo(null)}>
        {slots.map((v, h) => (
          <button
            key={h}
            type="button"
            aria-label={`${h}h: ${v} visita(s)`}
            onPointerEnter={() => setAtivo(h)}
            onFocus={() => setAtivo(h)}
            onClick={() => setAtivo(h)}
            className="group flex h-full flex-1 items-end"
          >
            <span
              className={
                'block w-full rounded-t-[3px] transition-colors ' +
                (h === pico && v > 0 ? 'bg-leather' : 'bg-leather/35 group-hover:bg-leather/70')
              }
              style={{ height: `${Math.max(2, (v / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-stone">
        <span>0h</span>
        <span>6h</span>
        <span>12h</span>
        <span>18h</span>
        <span>23h</span>
      </div>
      {ativo !== null && (
        <div
          className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-white px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: `${((ativo + 0.5) / 24) * 100}%` }}
        >
          <span className="font-medium text-ink">{ativo}h</span>{' '}
          <span className="text-stone">· {n(slots[ativo]!)} visita{slots[ativo] === 1 ? '' : 's'}</span>
        </div>
      )}
    </div>
  );
}
