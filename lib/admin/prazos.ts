import type { Pagamento } from '@/lib/checkout/mercadopago';

/**
 * Datas de cada pedido pro painel: até quando a loja precisa despachar (ou
 * separar, na retirada) e até quando o frete escolhido prometeu entregar.
 *
 * O prazo do frete vem do texto gravado no pagamento ("Correios PAC · 6 a 8
 * dias úteis") e já inclui o dia de separação. Conta dias úteis a partir do
 * pagamento aprovado, pulando sábados, domingos e feriados nacionais.
 */

/** Dia útil que a loja leva pra separar antes de postar (o mesmo do frete). */
const DIAS_SEPARACAO = 1;

const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
/** "2026-12-03" no fuso de São Paulo. */
const diaSP = (d: Date) => fmtDia.format(d);

function pascoa(ano: number): Date {
  // Algoritmo de Meeus/Jones/Butcher.
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const cacheFeriados = new Map<number, Set<string>>();
function feriados(ano: number): Set<string> {
  let s = cacheFeriados.get(ano);
  if (s) return s;
  const p = pascoa(ano);
  const desloca = (n: number) => new Date(p.getTime() + n * 864e5).toISOString().slice(0, 10);
  s = new Set([
    ...['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((md) => `${ano}-${md}`),
    desloca(-48), // segunda de carnaval
    desloca(-47), // terça de carnaval
    desloca(-2), // sexta-feira santa
    desloca(60), // Corpus Christi
  ]);
  cacheFeriados.set(ano, s);
  return s;
}

function ehDiaUtil(iso: string): boolean {
  const d = new Date(`${iso}T12:00:00Z`);
  const semana = d.getUTCDay();
  return semana !== 0 && semana !== 6 && !feriados(d.getUTCFullYear()).has(iso);
}

/** Soma `n` dias úteis a um dia "AAAA-MM-DD". */
export function somarDiasUteis(iso: string, n: number): string {
  let d = new Date(`${iso}T12:00:00Z`);
  let falta = n;
  while (falta > 0) {
    d = new Date(d.getTime() + 864e5);
    if (ehDiaUtil(d.toISOString().slice(0, 10))) falta--;
  }
  return d.toISOString().slice(0, 10);
}

/** "6 a 8 dias úteis" → {min: 6, max: 8}. */
export function prazoDoTexto(texto: string | undefined): { min: number; max: number } | null {
  const r = /(\d+)(?:\s*a\s*(\d+))?\s*dias?\s*úte/i.exec(texto ?? '');
  if (!r) return null;
  const min = Number(r[1]);
  return { min, max: Number(r[2] ?? r[1]) };
}

export type Prazos = {
  /** Até quando a loja precisa postar (envio) ou deixar separado (retirada). */
  despacharAte: string;
  /** Envio: até quando o frete escolhido promete entregar. */
  chegaAte: string | null;
  chegaDe: string | null;
};

export function prazosDoPedido(p: Pagamento): Prazos {
  const base = diaSP(new Date(p.date_approved || p.date_created));
  const despacharAte = somarDiasUteis(base, DIAS_SEPARACAO);
  const prazo = p.metadata?.entrega === 'envio' ? prazoDoTexto(p.metadata?.frete) : null;
  return {
    despacharAte,
    chegaAte: prazo ? somarDiasUteis(base, prazo.max) : null,
    chegaDe: prazo ? somarDiasUteis(base, prazo.min) : null,
  };
}

export const hojeSP = () => diaSP(new Date());

const fmtCurto = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
/** "2026-12-05" → "sex., 05/12". */
export const diaCurto = (iso: string) => fmtCurto.format(new Date(`${iso}T12:00:00Z`));

/** Situação do prazo de despacho: atrasado, vence hoje ou no prazo. */
export function situacaoDespacho(despacharAte: string, hoje = hojeSP()): 'atrasado' | 'hoje' | 'ok' {
  return hoje > despacharAte ? 'atrasado' : hoje === despacharAte ? 'hoje' : 'ok';
}
