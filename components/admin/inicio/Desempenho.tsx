'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dinheiro } from '@/lib/format';
import type { Desempenho as Dados, Ponto, Totais } from '@/lib/admin/painel';

type Metrica = keyof Totais;
const METRICAS: { id: Metrica; nome: string }[] = [
  { id: 'vendas', nome: 'Vendas' },
  { id: 'pedidos', nome: 'Pedidos' },
  { id: 'visitas', nome: 'Visitas' },
];
const inteiro = (v: number) => v.toLocaleString('pt-BR');
const mostrar = (m: Metrica, v: number) => (m === 'vendas' ? dinheiro(v) : inteiro(v));
const eixo = (m: Metrica, v: number) => (m === 'vendas' ? (v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR')} mil` : inteiro(v)) : inteiro(v));

const PERIODOS = [
  { dias: 1, nome: 'Hoje' },
  { dias: 7, nome: '7 dias' },
  { dias: 30, nome: '30 dias' },
] as const;

/** Quanto vendeu, com gráfico: tocar num número troca o que o gráfico mostra. */
export function Desempenho({ dados, dias }: { dados: Dados; dias: number }) {
  const [metrica, setMetrica] = useState<Metrica>('vendas');
  const ticket = dados.total.pedidos ? dados.total.vendas / dados.total.pedidos : 0;

  return (
    <section className="rounded-xl bg-white ring-1 ring-black/[0.06]" aria-label="Desempenho">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3.5 md:px-5 md:pt-4">
        <h2 className="text-[15px] font-semibold text-ink">Desempenho</h2>
        <nav className="flex rounded-lg bg-stone-100 p-0.5" aria-label="Período">
          {PERIODOS.map((p) => (
            <Link
              key={p.dias}
              href={p.dias === 7 ? '/admin' : `/admin?dias=${p.dias}`}
              scroll={false}
              aria-current={p.dias === dias ? 'true' : undefined}
              className={cn('rounded-md px-3 py-1 text-[13px]', p.dias === dias ? 'bg-white font-medium text-ink shadow-sm' : 'text-stone-600 hover:text-ink')}
            >
              {p.nome}
            </Link>
          ))}
        </nav>
      </header>

      <div className="mt-3 grid grid-cols-3 border-y border-stone-100" role="tablist" aria-label="O que mostrar no gráfico">
        {METRICAS.map((m) => {
          const aqui = m.id === metrica;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={aqui}
              onClick={() => setMetrica(m.id)}
              className={cn('relative flex min-w-0 flex-col items-start justify-start border-r border-stone-100 px-3 py-3 text-left transition-colors last:border-r-0 md:px-5', aqui ? 'bg-[#FDF8F3]' : 'hover:bg-stone-50')}
            >
              {aqui && <span className="absolute inset-x-0 top-0 h-0.5 bg-dado" aria-hidden="true" />}
              <span className="block text-xs text-stone-600">{m.nome}</span>
              <span className="mt-0.5 block max-w-full truncate text-[17px] font-semibold tabular-nums tracking-tight text-ink md:text-2xl">{mostrar(m.id, dados.total[m.id])}</span>
              <Variacao atual={dados.total[m.id]} antes={dados.antes[m.id]} />
            </button>
          );
        })}
      </div>

      <div className="px-3 pb-3 pt-4 md:px-5">
        <Grafico key={dias} atual={dados.atual} anterior={dados.anterior} metrica={metrica} />
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-dado" aria-hidden="true" /> {dias === 1 ? 'Hoje' : `Últimos ${dias} dias`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-stone-300" aria-hidden="true" /> {dias === 1 ? 'Ontem' : 'Período anterior'}
          </span>
          {ticket > 0 && <span className="ml-auto">Valor médio por pedido: {dinheiro(ticket)}</span>}
        </div>
        <Tabela atual={dados.atual} dias={dias} />
      </div>
    </section>
  );
}

function Variacao({ atual, antes }: { atual: number; antes: number }) {
  if (antes <= 0) return <span className="mt-0.5 block text-xs text-stone-500">{atual > 0 ? 'antes: 0' : 'sem mudança'}</span>;
  const v = Math.round(((atual - antes) / antes) * 100);
  if (v === 0) return <span className="mt-0.5 block text-xs text-stone-500">igual a antes</span>;
  const Seta = v > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={cn('mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium', v > 0 ? 'text-green-700' : 'text-red-700')}>
      <Seta className="h-3 w-3" aria-hidden="true" />
      <span className="sr-only">{v > 0 ? 'subiu' : 'caiu'}</span>
      {Math.abs(v)}%
    </span>
  );
}

/** Largura real do contêiner, para o SVG não distorcer texto nem traço. */
function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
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

/** Escala redonda para o eixo: 0, 10, 20, 50… */
function passoBonito(max: number, inteiros: boolean) {
  const bruto = Math.max(inteiros ? 3 : 1, max) / 3;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / mag;
  return Math.max(inteiros ? 1 : 0, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag);
}

function Grafico({ atual, anterior, metrica }: { atual: Ponto[]; anterior: Ponto[]; metrica: Metrica }) {
  const [ref, W] = useLargura();
  const [ativo, setAtivo] = useState<number | null>(null);
  const H = 210;
  const pad = { t: 10, r: 14, b: 24, l: 44 };
  const n = atual.length;
  const val = (p: Ponto | undefined) => p?.[metrica] ?? null;
  const max = Math.max(1, ...atual.map((p) => val(p) ?? 0), ...anterior.map((p) => val(p) ?? 0));
  const passo = passoBonito(max, metrica !== 'vendas');
  const topo = Math.ceil(max / passo) * passo;
  const iw = Math.max(1, W - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / topo) * ih;
  const linha = (pts: Ponto[]) =>
    pts
      .map((p, i) => [i, val(p)] as const)
      .filter((q): q is readonly [number, number] => q[1] !== null)
      .map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join('');
  const ultimo = atual.reduce((u, p, i) => (val(p) !== null ? i : u), 0);
  const ticks = Array.from({ length: Math.round(topo / passo) + 1 }, (_, k) => k * passo);
  const marcas = n > 8 ? [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1] : atual.map((_, i) => i);

  const mover = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setAtivo(Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left - pad.l) / iw) * (n - 1)))));
  };
  const a = ativo !== null ? atual[ativo] : undefined;
  const b = ativo !== null ? anterior[ativo] : undefined;
  const nome = METRICAS.find((m) => m.id === metrica)!.nome;

  return (
    <div
      ref={ref}
      className="relative touch-pan-y select-none"
      style={{ height: H }}
      onPointerMove={(e) => mover(e.clientX)}
      onPointerDown={(e) => mover(e.clientX)}
      onPointerLeave={() => setAtivo(null)}
      role="img"
      aria-label={`${nome} por ${n === 24 ? 'hora' : 'dia'}. Os números estão na tabela abaixo.`}
    >
      {W > 0 && (
        <svg width={W} height={H} className="block" aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#D6D3D1' : '#F0EEEC'} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-stone-500 text-[11px] tabular-nums">
                {eixo(metrica, t)}
              </text>
            </g>
          ))}
          <path d={linha(anterior)} fill="none" stroke="#D6D3D1" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={linha(atual)} fill="none" stroke="var(--color-dado)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {val(atual[ultimo]) !== null && <circle cx={x(ultimo)} cy={y(val(atual[ultimo])!)} r={4} fill="var(--color-dado)" stroke="#fff" strokeWidth={2} />}
          {marcas.map((i) => (
            <text key={i} x={x(i)} y={H - 5} textAnchor={n <= 8 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="fill-stone-500 text-[11px]">
              {i === n - 1 && n !== 24 ? 'hoje' : atual[i]!.curto}
            </text>
          ))}
          {ativo !== null && (
            <g>
              <line x1={x(ativo)} x2={x(ativo)} y1={pad.t} y2={pad.t + ih} stroke="#78716C" strokeOpacity={0.5} />
              {val(b) !== null && <circle cx={x(ativo)} cy={y(val(b)!)} r={4} fill="#A8A29E" stroke="#fff" strokeWidth={2} />}
              {val(a) !== null && <circle cx={x(ativo)} cy={y(val(a)!)} r={5} fill="var(--color-dado)" stroke="#fff" strokeWidth={2} />}
            </g>
          )}
        </svg>
      )}
      {a && ativo !== null && (
        <div className="pointer-events-none absolute top-0 z-10 w-[176px] rounded-lg bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-black/10" style={{ left: Math.min(Math.max(0, x(ativo) - 88), Math.max(0, W - 176)) }}>
          <p className="flex items-center justify-between gap-2 text-ink">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-dado" /> {a.rotulo}
            </span>
            <strong className="tabular-nums">{val(a) === null ? '—' : mostrar(metrica, val(a)!)}</strong>
          </p>
          {b && (
            <p className="mt-1 flex items-center justify-between gap-2 text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-stone-400" /> {n === 24 ? 'ontem' : b.rotulo}
              </span>
              <span className="tabular-nums">{mostrar(metrica, val(b) ?? 0)}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Tabela({ atual, dias }: { atual: Ponto[]; dias: number }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="w-fit cursor-pointer rounded py-1 text-stone-600 hover:text-ink">Ver os números em tabela</summary>
      <div className="mt-2 max-h-64 overflow-y-auto">
        <table className="w-full text-left tabular-nums">
          <thead className="sticky top-0 bg-white text-stone-500">
            <tr>
              <th className="py-1.5 font-medium">{dias === 1 ? 'Hora' : 'Dia'}</th>
              <th className="py-1.5 text-right font-medium">Vendas</th>
              <th className="py-1.5 text-right font-medium">Pedidos</th>
              <th className="py-1.5 text-right font-medium">Visitas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {[...atual].reverse().filter((p) => p.vendas !== null).map((p) => (
              <tr key={p.rotulo}>
                <td className="py-1.5">{p.rotulo}</td>
                <td className="py-1.5 text-right">{dinheiro(p.vendas ?? 0)}</td>
                <td className="py-1.5 text-right">{p.pedidos}</td>
                <td className="py-1.5 text-right">{p.visitas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
