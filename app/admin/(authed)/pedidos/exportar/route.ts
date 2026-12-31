import { ehAdmin } from '@/lib/auth/require-admin';
import { filtrar, type FiltroPedidos } from '@/lib/admin/filtro-pedidos';
import { diaDe, FILA_POR_ID, recebimento, vendido } from '@/lib/admin/painel';
import { carregarPedidos } from '@/lib/admin/pedidos';
import { formaDePagamento, pecasDoPagamento, statusEmPortugues } from '@/lib/checkout/mercadopago';

export const dynamic = 'force-dynamic';

const numero = (v: number) => v.toFixed(2).replace('.', ',');
/** Aspas dobradas, e um apóstrofo em texto que o Excel leria como fórmula. */
const celula = (v: unknown) => {
  const s = String(v ?? '').replace(/[\r\n]+/g, ' ');
  return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** Os pedidos da tela (com os mesmos filtros) numa planilha que o Excel abre direto. */
export async function GET(req: Request) {
  if (!(await ehAdmin())) return new Response('Entre no painel para baixar.', { status: 401 });
  const { pedidos, erro } = await carregarPedidos();
  if (erro) return new Response(erro, { status: 502 });
  const { lista } = filtrar(pedidos, Object.fromEntries(new URL(req.url).searchParams) as FiltroPedidos);

  const cabecalho = ['Pedido', 'Data', 'Situação', 'Cliente', 'Empresa', 'CPF/CNPJ', 'Telefone', 'E-mail', 'Cidade', 'UF', 'Entrega', 'Peças', 'Itens', 'Pagamento', 'Total', 'Taxas', 'Líquido', 'Nota', 'Rastreio'];
  const linhas = lista.map((p) => {
    const m = p.pagamento.metadata ?? {};
    const pecas = pecasDoPagamento(p.pagamento);
    const r = vendido(p) ? recebimento(p) : null;
    return [
      p.ref,
      diaDe(p.pagamento.date_created).split('-').reverse().join('/'),
      vendido(p) ? FILA_POR_ID[p.fila].selo : statusEmPortugues(p.pagamento.status),
      m.cliente_nome,
      m.empresa,
      m.cnpj,
      m.telefone,
      m.cliente_email,
      m.ent_cidade,
      m.ent_uf,
      m.entrega === 'retirada' ? 'Retirada' : (m.frete ?? 'Envio'),
      pecas.reduce((s, i) => s + Number(i.quantity), 0),
      pecas.map((i) => `${i.quantity}x ${i.title}`).join(' | '),
      formaDePagamento(p.pagamento),
      numero(p.pagamento.transaction_amount),
      r ? numero(r.taxa) : '',
      r ? numero(r.liquido) : '',
      p.estado?.nota?.numero,
      p.estado?.rastreio?.join(' '),
    ];
  });
  // O BOM faz o Excel ler os acentos; ponto e vírgula é o separador dele em português.
  const csv = '\uFEFF' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="pedidos-${diaDe(Date.now())}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
}
