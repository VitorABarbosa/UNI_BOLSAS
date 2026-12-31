import 'server-only';
import { formaDePagamento, pecasDoPagamento, type Pagamento } from '@/lib/checkout/mercadopago';
import { corDoTitulo } from '@/lib/checkout/meus-pedidos';
import { A_FAZER, erroDeConfiguracao, FILAS, type Fila, type PedidoAdmin } from '@/lib/admin/pedidos';
import { diaCurto, prazosDoPedido, situacaoDespacho } from '@/lib/admin/prazos';
import { statusDasIntegracoes } from '@/lib/admin/status';
import type { DaySummary } from '@/lib/analytics/store';

/**
 * As contas do painel: o que está pendente, quanto vendeu, o que vendeu mais e
 * o dinheiro do Mercado Pago. Tudo sai da mesma lista de pedidos, então os
 * números de uma tela sempre batem com os da outra.
 */

const TZ = 'America/Sao_Paulo';
const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const fmtHora = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
export const diaDe = (quando: string | number | Date) => fmtDia.format(new Date(quando));
const horaDe = (quando: string | number | Date) => Number(fmtHora.format(new Date(quando)));

/** Os últimos `n` dias no horário de São Paulo, terminando hoje (ou `antes` dias atrás). */
export function ultimosDias(n: number, antes = 0): string[] {
  const hoje = new Date(`${diaDe(Date.now())}T12:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => new Date(hoje - (n - 1 - i + antes) * 864e5).toISOString().slice(0, 10));
}

/** Quando a venda conta: na aprovação do pagamento. */
export const quandoVendeu = (p: Pagamento) => p.date_approved ?? p.date_created;
export const vendido = (p: PedidoAdmin) => p.pagamento.status === 'approved' || p.pagamento.status === 'authorized';

/** Situação do prazo de postagem (só de quem ainda está com a loja). */
export function prazoDe(p: PedidoAdmin) {
  if (!A_FAZER.includes(p.fila)) return null;
  const { despacharAte } = prazosDoPedido(p.pagamento);
  return { situacao: situacaoDespacho(despacharAte), dia: diaCurto(despacharAte) };
}

// ─── Pendências ─────────────────────────────────────────────────────────────

export function pendencias(pedidos: PedidoAdmin[]) {
  const n = (f: Fila) => pedidos.filter((p) => p.fila === f).length;
  const prazos = pedidos.map(prazoDe);
  return {
    separar: n('separar'),
    postar: n('postar'),
    problema: n('problema'),
    retirar: n('retirar'),
    aguardando: n('aguardando'),
    transito: n('transito'),
    fazer: pedidos.filter((p) => A_FAZER.includes(p.fila)).length,
    atrasados: prazos.filter((x) => x?.situacao === 'atrasado').length,
    hoje: prazos.filter((x) => x?.situacao === 'hoje').length,
  };
}

export type Aviso = { id: string; tom: 'erro' | 'atencao' | 'normal'; titulo: string; texto: string; href: string };

/** O sino está em toda tela: a situação das integrações é relida a cada minuto. */
let integracoes: { em: number; valor: ReturnType<typeof statusDasIntegracoes> } | null = null;
function integracoesGuardadas() {
  if (!integracoes || Date.now() - integracoes.em > 60_000) integracoes = { em: Date.now(), valor: statusDasIntegracoes().catch(() => []) };
  return integracoes.valor;
}

const quemComprou = (p: PedidoAdmin) => String(p.pagamento.metadata?.empresa || p.pagamento.metadata?.cliente_nome || p.ref);

/** O que merece um aviso no sino, do mais urgente ao menos. */
export async function avisosDoPainel(pedidos: PedidoAdmin[]): Promise<Aviso[]> {
  const avisos: Aviso[] = [];
  for (const p of pedidos.filter((x) => x.fila === 'problema').slice(0, 5)) {
    avisos.push({ id: `p-${p.ref}`, tom: 'erro', titulo: `Pedido travado: ${quemComprou(p)}`, texto: p.estado?.erro?.mensagem ?? 'Nota ou etiqueta falhou.', href: `/admin/pedidos/${p.ref}` });
  }
  const { atrasados, hoje, separar } = pendencias(pedidos);
  if (atrasados) avisos.push({ id: 'atrasados', tom: 'erro', titulo: atrasados === 1 ? '1 pedido atrasado' : `${atrasados} pedidos atrasados`, texto: 'Passou do dia de postar.', href: '/admin/pedidos?aba=fazer&prazo=atrasado' });
  if (hoje) avisos.push({ id: 'hoje', tom: 'atencao', titulo: hoje === 1 ? '1 pedido para postar hoje' : `${hoje} pedidos para postar hoje`, texto: 'O prazo termina hoje.', href: '/admin/pedidos?aba=fazer&prazo=hoje' });
  if (separar) avisos.push({ id: 'separar', tom: 'normal', titulo: separar === 1 ? '1 pedido pago para separar' : `${separar} pedidos pagos para separar`, texto: 'Veja a lista de separação.', href: '/admin/pedidos/separacao' });
  if (pedidos.some((p) => erroDeConfiguracao(p.estado))) avisos.push({ id: 'nota', tom: 'atencao', titulo: 'Pedidos sem nota automática', texto: 'A emissão ainda não está ligada.', href: '/admin/integracoes' });
  for (const i of (await integracoesGuardadas()).filter((x) => !x.ok)) {
    avisos.push({ id: `i-${i.nome}`, tom: 'atencao', titulo: `Falta configurar: ${i.nome}`, texto: i.falta ?? i.texto, href: '/admin/integracoes' });
  }
  return avisos;
}

// ─── Desempenho ─────────────────────────────────────────────────────────────

export type Ponto = { rotulo: string; curto: string; vendas: number | null; pedidos: number | null; visitas: number | null };
export type Totais = { vendas: number; pedidos: number; visitas: number };
export type Desempenho = { atual: Ponto[]; anterior: Ponto[]; total: Totais; antes: Totais; comparado: string };

const SEMANA = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const curtoDe = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const rotuloDe = (iso: string) => `${SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${curtoDe(iso)}`;

const somar = (pts: Ponto[]): Totais =>
  pts.reduce((t, p) => ({ vendas: t.vendas + (p.vendas ?? 0), pedidos: t.pedidos + (p.pedidos ?? 0), visitas: t.visitas + (p.visitas ?? 0) }), { vendas: 0, pedidos: 0, visitas: 0 });

/**
 * Vendas, pedidos e visitas do período, ponto a ponto, com o período anterior
 * do mesmo tamanho. Um dia só vira 24 horas, e ontem é contado até a hora de
 * agora: comparar meio dia com um dia inteiro mostraria queda todo dia.
 */
export function desempenho(pedidos: PedidoAdmin[], visitas: Record<string, DaySummary>, dias: number): Desempenho {
  const pagos = pedidos.filter(vendido).map((p) => ({ dia: diaDe(quandoVendeu(p.pagamento)), hora: horaDe(quandoVendeu(p.pagamento)), valor: p.pagamento.transaction_amount }));

  if (dias === 1) {
    const agora = horaDe(Date.now());
    const serie = (dia: string, ate: number): Ponto[] =>
      Array.from({ length: 24 }, (_, h) => {
        const v = pagos.filter((x) => x.dia === dia && x.hora === h);
        const passou = h <= ate;
        return {
          rotulo: `${h}h`,
          curto: `${h}h`,
          vendas: passou ? v.reduce((s, x) => s + x.valor, 0) : null,
          pedidos: passou ? v.length : null,
          visitas: passou ? (visitas[dia]?.hours?.[String(h).padStart(2, '0')] ?? 0) : null,
        };
      });
    const [ontem, hoje] = ultimosDias(2) as [string, string];
    const atual = serie(hoje, agora);
    const anterior = serie(ontem, 23);
    return { atual, anterior, total: somar(atual), antes: somar(anterior.slice(0, agora + 1)), comparado: 'ontem até esta hora' };
  }

  const serie = (lista: string[]): Ponto[] =>
    lista.map((dia) => {
      const v = pagos.filter((x) => x.dia === dia);
      return { rotulo: rotuloDe(dia), curto: curtoDe(dia), vendas: v.reduce((s, x) => s + x.valor, 0), pedidos: v.length, visitas: visitas[dia]?.views ?? 0 };
    });
  const atual = serie(ultimosDias(dias));
  const anterior = serie(ultimosDias(dias, dias));
  return { atual, anterior, total: somar(atual), antes: somar(anterior), comparado: `${dias} dias anteriores` };
}

export type VendaDoProduto = { id: string; nome: string; qtd: number; total: number };

/** Quantas unidades de cada produto saíram nos últimos `dias` dias. */
export function vendasPorProduto(pedidos: PedidoAdmin[], dias: number): VendaDoProduto[] {
  const desde = ultimosDias(dias)[0]!;
  const mapa = new Map<string, VendaDoProduto>();
  for (const p of pedidos) {
    if (!vendido(p) || diaDe(quandoVendeu(p.pagamento)) < desde) continue;
    for (const i of pecasDoPagamento(p.pagamento)) {
      const nome = String(i.title ?? '').split(' · ')[0] || 'Peça';
      const id = String(i.id ?? nome);
      const v = mapa.get(id) ?? { id, nome, qtd: 0, total: 0 };
      v.qtd += Number(i.quantity) || 0;
      v.total += (Number(i.quantity) || 0) * (Number(i.unit_price) || 0);
      mapa.set(id, v);
    }
  }
  return [...mapa.values()].sort((a, b) => b.qtd - a.qtd || b.total - a.total);
}

// ─── Separação ──────────────────────────────────────────────────────────────

export type PecaParaSeparar = { chave: string; id: string; titulo: string; nome: string; detalhe: string; qtd: number; pedidos: string[] };

/** As peças de vários pedidos juntas, por produto, cor e tamanho. */
export function pecasParaSeparar(pedidos: PedidoAdmin[]): PecaParaSeparar[] {
  const mapa = new Map<string, PecaParaSeparar>();
  for (const p of pedidos) {
    for (const i of pecasDoPagamento(p.pagamento)) {
      const chave = `${i.id}|${i.title}`;
      const [nome = '', ...resto] = String(i.title).split(' · ');
      const x = mapa.get(chave) ?? { chave, id: String(i.id ?? ''), titulo: String(i.title), nome, detalhe: resto.join(' · '), qtd: 0, pedidos: [] };
      x.qtd += Number(i.quantity) || 0;
      if (!x.pedidos.includes(p.ref)) x.pedidos.push(p.ref);
      mapa.set(chave, x);
    }
  }
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome) || (corDoTitulo(a.titulo) ?? '').localeCompare(corDoTitulo(b.titulo) ?? ''));
}

// ─── Dinheiro ───────────────────────────────────────────────────────────────

export type Recebimento = {
  ref: string;
  quem: string;
  dia: string;
  forma: string;
  bruto: number;
  taxa: number;
  liquido: number;
  /** Quando o Mercado Pago libera (ou liberou) o dinheiro. */
  liberaEm: string | null;
  liberado: boolean;
};

const grupoDaForma = (p: Pagamento) => formaDePagamento(p).replace(/ \d+x$/, '');

export function recebimento(p: PedidoAdmin): Recebimento {
  const g = p.pagamento;
  const cobrado = (g.fee_details ?? []).filter((f) => f.fee_payer !== 'payer').reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const informado = Number(g.transaction_details?.net_received_amount) || 0;
  const liquido = informado > 0 ? informado : g.transaction_amount - cobrado;
  return {
    ref: p.ref,
    quem: quemComprou(p),
    dia: diaDe(quandoVendeu(g)),
    forma: grupoDaForma(g),
    bruto: g.transaction_amount,
    taxa: Math.max(0, g.transaction_amount - liquido),
    liquido,
    liberaEm: g.money_release_date ? diaDe(g.money_release_date) : null,
    liberado: g.money_release_status === 'released' || (!!g.money_release_date && Date.parse(g.money_release_date) <= Date.now()),
  };
}

export const FILA_POR_ID = Object.fromEntries(FILAS.map((f) => [f.id, f])) as Record<Fila, (typeof FILAS)[number]>;
export { quemComprou };
