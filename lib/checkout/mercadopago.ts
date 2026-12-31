import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Conversa com a API do Mercado Pago (Checkout Pro).
 *
 * Só o servidor fala com o Mercado Pago, com o Access Token das variáveis de
 * ambiente (`MERCADOPAGO_ACCESS_TOKEN`). O token nunca vai pro navegador.
 *
 * O pedido não fica guardado no nosso banco: ele vive no próprio Mercado
 * Pago. Cada pagamento leva a referência do pedido (`UB-…`) e os dados da
 * cliente em `metadata`; o painel de pedidos e os avisos leem de lá.
 */

/** Só pra teste local (um Mercado Pago de mentira). Em produção, vazio. */
const API = (process.env.MERCADOPAGO_API_URL || 'https://api.mercadopago.com').replace(/\/+$/, '');

export function mercadoPagoConfigurado(): boolean {
  return !!process.env.MERCADOPAGO_ACCESS_TOKEN;
}

class ErroMercadoPago extends Error {
  constructor(
    public status: number,
    corpo: string,
  ) {
    super(`Mercado Pago respondeu ${status}: ${corpo.slice(0, 300)}`);
  }
}

async function mp<T>(caminho: string, init?: RequestInit & { idempotencia?: string }): Promise<T> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado');
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.idempotencia ? { 'X-Idempotency-Key': init.idempotencia } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new ErroMercadoPago(r.status, await r.text());
  return (await r.json()) as T;
}

// ─── Preferência (o "carrinho" que o Mercado Pago cobra) ────────────────────

/** Dados gravados no pagamento. O Mercado Pago aceita só chaves em snake_case. */
export type MetadataPedido = {
  pedido: string;
  cliente_id: string;
  cliente_email: string;
  cliente_nome: string;
  empresa: string;
  cnpj: string;
  telefone: string;
  entrega: 'retirada' | 'envio' | 'combinar';
  endereco: string;
  /** Só com entrega 'envio': serviço escolhido, valor cobrado e caixas a usar. */
  frete?: string;
  frete_valor?: number;
  caixas?: string;
  /** id do serviço no Melhor Envio e as caixas cotadas ("40x30x25:2.14;…") */
  frete_servico_id?: number;
  volumes?: string;
  nf_cep?: string;
  nf_rua?: string;
  nf_numero?: string;
  nf_complemento?: string;
  nf_bairro?: string;
  nf_cidade?: string;
  nf_uf?: string;
  /** Como a cliente escolheu pagar no site: Pix (com desconto) ou cartão/boleto. */
  forma_escolhida?: 'pix' | 'cartao';
  /** Desconto do Pix em % e em reais (já aplicado no preço das peças). */
  desconto_pix?: number;
  desconto_pix_valor?: number;
  /** Inscrição Estadual da cliente (números ou ISENTO), se ela informou. */
  nf_ie?: string;
  /** 1 = veio de um link de pagamento: preço e frete combinados pela loja. */
  link?: number;
  ent_cep?: string;
  ent_rua?: string;
  ent_numero?: string;
  ent_complemento?: string;
  ent_bairro?: string;
  ent_cidade?: string;
  ent_uf?: string;
};

/** Itens do pagamento sem a linha do frete (as peças a separar). */
export function pecasDoPagamento(p: Pagamento) {
  return (p.additional_info?.items ?? []).filter((i) => i.id !== 'frete');
}

/** Como a cliente vai receber, numa frase (painel e e-mails). */
export function entregaEmTexto(m: Partial<MetadataPedido>): string {
  if (m.entrega === 'retirada') return 'Retirada na loja';
  if (m.entrega === 'envio') return `Envio ${m.frete || ''}${m.caixas ? ` · ${m.caixas}` : ''} → ${m.endereco || '—'}`;
  return `Envio com frete a combinar → ${m.endereco || '—'}`;
}

export type ItemPreferencia = {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
};

export async function criarPreferencia(p: {
  ref: string;
  itens: ItemPreferencia[];
  metadata: MetadataPedido;
  urlRetorno: string;
  urlAviso: string;
  /** 'pix': só Pix (as peças já vêm com o desconto); 'cartao': cartão ou boleto, sem Pix. Sem forma: todos. */
  forma?: 'pix' | 'cartao';
  /** Por quanto tempo a tela do Mercado Pago aceita pagamento. */
  validadeHoras?: number;
  /** Só quando o mesmo pedido pode abrir o pagamento mais de uma vez (link de pagamento). */
  idempotencia?: string;
}): Promise<{ id: string; url: string }> {
  const meios =
    p.forma === 'pix'
      ? {
          excluded_payment_types: ['credit_card', 'debit_card', 'prepaid_card', 'ticket', 'atm'].map((id) => ({ id })),
          default_payment_method_id: 'pix',
        }
      : p.forma === 'cartao'
        ? { excluded_payment_types: [{ id: 'bank_transfer' }] }
        : undefined;
  const corpo = {
    items: p.itens.map((i) => ({ ...i, currency_id: 'BRL' })),
    // Sem `payer` de propósito. No ambiente de teste do Mercado Pago, um
    // e-mail real como pagador derruba o pagamento ("uma das partes é de
    // teste"); em produção ele só pré-preencheria o campo. A cliente informa
    // os dados na tela do Mercado Pago, e o e-mail dela já vai em `metadata`.
    external_reference: p.ref,
    metadata: p.metadata,
    back_urls: { success: p.urlRetorno, pending: p.urlRetorno, failure: p.urlRetorno },
    auto_return: 'approved',
    notification_url: p.urlAviso,
    statement_descriptor: 'UNIBOLSAS',
    ...(meios ? { payment_methods: meios } : {}),
    // Pix e boleto liberam o pedido depois; a tela de pagamento vale 3 dias.
    expires: true,
    expiration_date_to: new Date(Date.now() + (p.validadeHoras ?? 72) * 60 * 60 * 1000).toISOString(),
  };
  const r = await mp<{ id: string; init_point: string }>('/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify(corpo),
    idempotencia: p.idempotencia ?? p.ref,
  });
  return { id: r.id, url: r.init_point };
}

/** Só manda a cliente pro Mercado Pago de verdade (em teste local, qualquer endereço). */
export function conferirDestino(url: string): string {
  const destino = new URL(url);
  const teste = !!process.env.MERCADOPAGO_API_URL;
  if (!teste && (destino.protocol !== 'https:' || !/(^|\.)mercadopago\.com(\.br)?$/.test(destino.hostname))) {
    throw new Error(`link de pagamento inesperado: ${destino.hostname}`);
  }
  return destino.toString();
}

// ─── Pagamentos ─────────────────────────────────────────────────────────────

export type Pagamento = {
  id: number;
  status: string;
  status_detail?: string;
  external_reference: string | null;
  date_created: string;
  date_approved: string | null;
  transaction_amount: number;
  payment_type_id?: string;
  installments?: number;
  metadata?: Partial<MetadataPedido> | null;
  additional_info?: { items?: { id?: string; title: string; quantity: string | number; unit_price: string | number }[] } | null;
  /** Pix: página com o QR code e o "copia e cola". */
  point_of_interaction?: { transaction_data?: { ticket_url?: string | null } | null } | null;
  /** Boleto: link do boleto. */
  transaction_details?: { external_resource_url?: string | null; /** O que cai na conta, já sem as taxas. */ net_received_amount?: number } | null;
  /** As taxas do Mercado Pago nesta venda. */
  fee_details?: { type?: string; amount: number; fee_payer?: string }[] | null;
  /** Quando o dinheiro fica disponível na conta do Mercado Pago. */
  money_release_date?: string | null;
  money_release_status?: string | null;
  date_of_expiration?: string | null;
};

export async function buscarPagamento(id: string | number): Promise<Pagamento | null> {
  if (!/^\d{1,20}$/.test(String(id))) return null;
  try {
    return await mp<Pagamento>(`/v1/payments/${id}`);
  } catch (e) {
    if (e instanceof ErroMercadoPago && e.status === 404) return null;
    throw e;
  }
}

/**
 * Devolve o valor integral do pagamento à cliente (estorno). Pix volta na
 * hora; cartão aparece na fatura em até 2 ciclos. Seguro repetir: a chave de
 * idempotência impede devolver duas vezes.
 */
export async function estornarPagamento(id: number): Promise<void> {
  await mp(`/v1/payments/${id}/refunds`, { method: 'POST', body: '{}', idempotencia: `estorno-${id}` });
}

/** Os pagamentos mais recentes, do mais novo pro mais antigo. */
export async function listarPagamentos(limite = 50): Promise<Pagamento[]> {
  // De 100 em 100 (o máximo seguro por consulta), até o limite pedido.
  const todos = new Map<number, Pagamento>();
  for (let offset = 0; offset < limite; offset += 100) {
    const q = new URLSearchParams({ sort: 'date_created', criteria: 'desc', limit: String(Math.min(100, limite - offset)), offset: String(offset) });
    const r = await mp<{ results: Pagamento[] }>(`/v1/payments/search?${q}`);
    const pagina = r.results ?? [];
    const antes = todos.size;
    for (const p of pagina) todos.set(p.id, p);
    if (pagina.length < 100 || todos.size === antes) break;
  }
  return [...todos.values()];
}

/** Os pagamentos de um pedido (pode haver mais de um: Pix recusado, depois cartão). */
export async function pagamentosDoPedido(ref: string): Promise<Pagamento[]> {
  const q = new URLSearchParams({ external_reference: ref, sort: 'date_created', criteria: 'desc' });
  const r = await mp<{ results: Pagamento[] }>(`/v1/payments/search?${q}`);
  return r.results ?? [];
}

/** Ordem de importância: um pagamento aprovado vale mais que um recusado antes dele. */
const PESO: Record<string, number> = { approved: 5, authorized: 4, in_process: 3, pending: 3, in_mediation: 2, refunded: 2, charged_back: 2, rejected: 1, cancelled: 1 };

/** O pagamento que representa o pedido, entre todas as tentativas. */
export function pagamentoPrincipal(pagamentos: Pagamento[]): Pagamento | null {
  return [...pagamentos].sort((a, b) => (PESO[b.status] ?? 0) - (PESO[a.status] ?? 0))[0] ?? null;
}

/** O mesmo, só entre os desta cliente. */
export function melhorPagamento(pagamentos: Pagamento[], clienteId: string): Pagamento | null {
  return pagamentoPrincipal(pagamentos.filter((p) => p.metadata?.cliente_id === clienteId));
}

// ─── Aviso (webhook) ────────────────────────────────────────────────────────

/**
 * Confere a assinatura do aviso do Mercado Pago (cabeçalho `x-signature`),
 * com a "assinatura secreta" da tela de Webhooks do painel deles.
 *
 * Formato: `ts=<tempo>,v1=<hmac>`; o HMAC-SHA256 é feito sobre
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`.
 */
export function assinaturaValida(p: { assinatura: string | null; requestId: string | null; dataId: string; segredo: string }): boolean {
  if (!p.assinatura) return false;
  const partes = Object.fromEntries(
    p.assinatura.split(',').map((kv) => {
      const [k, ...v] = kv.split('=');
      return [k?.trim(), v.join('=').trim()];
    }),
  );
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  const id = /^[a-z0-9]+$/i.test(p.dataId) ? p.dataId.toLowerCase() : p.dataId;
  let manifesto = `id:${id};`;
  if (p.requestId) manifesto += `request-id:${p.requestId};`;
  manifesto += `ts:${ts};`;
  const esperado = createHmac('sha256', p.segredo).update(manifesto).digest('hex');
  const a = Buffer.from(esperado, 'hex');
  const b = Buffer.from(v1.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// ─── Textos ─────────────────────────────────────────────────────────────────

export function statusEmPortugues(s: string): string {
  return (
    {
      approved: 'Pago',
      authorized: 'Autorizado',
      pending: 'Aguardando pagamento',
      in_process: 'Em análise',
      in_mediation: 'Em disputa',
      rejected: 'Recusado',
      cancelled: 'Cancelado',
      refunded: 'Devolvido',
      charged_back: 'Estornado',
    } as Record<string, string>
  )[s] ?? s;
}

export function formaDePagamento(p: Pagamento): string {
  const t = p.payment_type_id;
  if (t === 'bank_transfer') return 'Pix';
  if (t === 'ticket') return 'Boleto';
  if (t === 'credit_card') return p.installments && p.installments > 1 ? `Cartão ${p.installments}x` : 'Cartão';
  if (t === 'debit_card') return 'Débito';
  if (t === 'account_money') return 'Saldo Mercado Pago';
  return t ?? '—';
}
