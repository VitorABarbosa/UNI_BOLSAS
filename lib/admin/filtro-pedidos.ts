import 'server-only';
import { A_FAZER, combina, FILAS, type Fila, type PedidoAdmin } from '@/lib/admin/pedidos';
import { diaDe, prazoDe, ultimosDias } from '@/lib/admin/painel';
import { formaDePagamento } from '@/lib/checkout/mercadopago';

/** Os filtros da tela de pedidos, na URL. A tela e a planilha usam os mesmos. */
export type Aba = 'todos' | 'fazer' | Fila;
export type FiltroPedidos = { aba?: string; q?: string; prazo?: string; dias?: string; forma?: string };

/** As abas de cima; separar, postar, problema e retirada ficam dentro de "A enviar". */
export const DENTRO_DE_FAZER: Fila[] = ['separar', 'postar', 'problema', 'retirar'];
export const FORMAS = ['Pix', 'Cartão', 'Boleto'] as const;
export const DIAS = [7, 30, 90] as const;

export function filtrar(pedidos: PedidoAdmin[], f: FiltroPedidos): { aba: Aba; lista: PedidoAdmin[] } {
  const q = (f.q ?? '').trim();
  const valida = f.aba === 'todos' || f.aba === 'fazer' || FILAS.some((x) => x.id === f.aba);
  const temFazer = pedidos.some((p) => A_FAZER.includes(p.fila));
  // Sem aba escolhida: com busca procura em todos; sem, abre no que está pendente.
  const aba = (valida ? f.aba : q || !temFazer ? 'todos' : 'fazer') as Aba;
  const desde = DIAS.includes(Number(f.dias) as (typeof DIAS)[number]) ? ultimosDias(Number(f.dias))[0]! : null;

  const lista = pedidos
    .filter((p) => (aba === 'todos' ? true : aba === 'fazer' ? A_FAZER.includes(p.fila) : p.fila === aba))
    .filter((p) => !f.prazo || prazoDe(p)?.situacao === f.prazo)
    .filter((p) => !f.forma || formaDePagamento(p.pagamento).startsWith(f.forma))
    .filter((p) => !desde || diaDe(p.pagamento.date_created) >= desde)
    .filter((p) => combina(p, q));
  // No que está por fazer, o mais antigo primeiro: quem pagou antes, recebe antes.
  if (aba === 'fazer' || aba === 'separar' || aba === 'postar') lista.reverse();
  return { aba, lista };
}

/** Monta a URL trocando só o que mudou; valor vazio tira o filtro. */
export function urlDosPedidos(base: FiltroPedidos, troca: FiltroPedidos = {}, caminho = '/admin/pedidos'): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...troca })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${caminho}?${s}` : caminho;
}
