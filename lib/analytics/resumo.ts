import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { somarLeituras, type LeiturasDaPagina } from './leitura';
import { emptyDay, readAnalytics, spDayHour, type DaySummary } from './store';

/**
 * Números de visitas prontos para o painel e para os relatórios: um período
 * (últimos N dias) somado, comparado com os N dias anteriores.
 */
export type Periodo = {
  dias: string[];
  views: number;
  /** Visitantes distintos (só quem aceitou cookies). */
  pessoas: number;
  /** Visitas sem cookie (não dá pra saber se é a mesma pessoa). */
  anon: number;
  wa: number;
  novos: number;
  voltaram: number;
  paths: Record<string, number>;
  refs: Record<string, number>;
  devices: Record<string, number>;
  hours: Record<string, number>;
  waPaths: Record<string, number>;
  /** Visitas que chegaram a cada etapa da compra (detalhe, sacola, …). */
  etapas: Record<string, number>;
  /** Tempo e rolagem na página de cada bolsa. */
  leituras: Record<string, LeiturasDaPagina>;
  porDia: { dia: string; views: number; wa: number }[];
};

const addInto = (t: Record<string, number>, s: Record<string, number>) => {
  for (const [k, v] of Object.entries(s)) t[k] = (t[k] ?? 0) + v;
};

export function somarDias(byDay: Record<string, DaySummary>, dias: string[]): Periodo {
  const p: Periodo = {
    dias,
    views: 0,
    pessoas: 0,
    anon: 0,
    wa: 0,
    novos: 0,
    voltaram: 0,
    paths: {},
    refs: {},
    devices: {},
    hours: {},
    waPaths: {},
    etapas: {},
    leituras: {},
    porDia: [],
  };
  const vids = new Set<string>();
  for (const dia of dias) {
    const s = { ...emptyDay(), ...(byDay[dia] ?? {}) };
    p.views += s.views;
    p.anon += s.anon;
    p.wa += s.waClicks;
    p.novos += s.newVisitors;
    p.voltaram += s.returning;
    addInto(p.paths, s.paths);
    addInto(p.refs, s.refs);
    addInto(p.devices, s.devices);
    addInto(p.hours, s.hours);
    addInto(p.waPaths, s.waPaths);
    addInto(p.etapas, s.etapas ?? {});
    somarLeituras(p.leituras, s.leituras ?? {});
    for (const v of s.vids) vids.add(v);
    p.porDia.push({ dia, views: s.views, wa: s.waClicks });
  }
  p.pessoas = vids.size;
  return p;
}

/** Os últimos `n` dias (terminando hoje) e os `n` dias antes deles. */
export async function periodoComAnterior(n: number) {
  const byDay = await readAnalytics(n * 2);
  const todos = Object.keys(byDay).sort();
  return {
    atual: somarDias(byDay, todos.slice(-n)),
    anterior: somarDias(byDay, todos.slice(0, -n)),
    byDay,
  };
}

/** Variação em % (null quando não há base de comparação). */
export function variacao(atual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

export function top(rec: Record<string, number>, n: number): [string, number][] {
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

/** "instagram.com" → "Instagram". Domínios desconhecidos ficam como vieram. */
export function nomeDaOrigem(host: string): string {
  const h = host.replace(/^(www|m|l|lm|web)\./, '');
  const conhecidos: [RegExp, string][] = [
    [/instagram\./, 'Instagram'],
    [/facebook\.|fb\.(com|me)/, 'Facebook'],
    [/google\./, 'Google'],
    [/bing\./, 'Bing'],
    [/whatsapp\.|wa\.me/, 'WhatsApp'],
    [/tiktok\./, 'TikTok'],
    [/youtube\.|youtu\.be/, 'YouTube'],
    [/shopee\./, 'Shopee'],
    [/mercadolivre\.|mercadolibre\./, 'Mercado Livre'],
    [/t\.co$|twitter\.|x\.com/, 'X (Twitter)'],
    [/pinterest\./, 'Pinterest'],
    [/linktr\.ee/, 'Linktree'],
  ];
  for (const [re, nome] of conhecidos) if (re.test(h)) return nome;
  return h;
}

/** Junta as origens pelo nome amigável (l.instagram.com + instagram.com). */
export function origensAgrupadas(refs: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [h, n] of Object.entries(refs)) {
    const k = nomeDaOrigem(h);
    out[k] = (out[k] ?? 0) + n;
  }
  return out;
}

/** "/produtos/slug" → nome da peça; "/" → "Página inicial". */
export async function rotuladorDePaginas(): Promise<(p: string) => string> {
  let nomes = new Map<string, string>();
  try {
    const { data } = await createAdminClient().from('products').select('slug, name');
    nomes = new Map((data ?? []).map((p) => [`/produtos/${p.slug}`, p.name as string]));
  } catch {
    /* sem nomes, mostra o caminho */
  }
  const fixos: Record<string, string> = {
    '/': 'Página inicial',
    '/catalogo': 'Catálogo',
    '/finalizar': 'Finalizar pedido',
    '/pagar': 'Link de pagamento',
    '/conta': 'Minha conta',
    '/conta/entrar': 'Entrar',
    '/conta/cadastro': 'Criar conta',
  };
  return (p) => fixos[p] ?? nomes.get(p) ?? p;
}

export const hojeSP = () => spDayHour().day;
