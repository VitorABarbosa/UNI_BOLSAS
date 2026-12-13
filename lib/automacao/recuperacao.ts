import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { gravarJson, lerJson, listarJson } from '@/lib/automacao/armazem';
import { cotarPedido } from '@/lib/checkout/cotacao';
import { listarPagamentos } from '@/lib/checkout/mercadopago';
import type { ItemEnviado } from '@/lib/checkout/tipos';
import { enviarEmail, type ItemEmail } from '@/lib/contas/email';
import { FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, POSTAGEM } from '@/lib/content/atacado';
import { formatPriceBRL } from '@/lib/format';
import { listActiveProducts, listFeaturedProducts } from '@/lib/queries/products';
import { SITE_URL } from '@/lib/seo';
import { createAdminClient } from '@/lib/supabase/admin';
import { publicImageUrl } from '@/lib/supabase/image-url';

/**
 * Recuperação de vendas por e-mail, na checagem de hora em hora:
 *
 *  1. Sacola esquecida: a cliente (logada) deixou peças na sacola e não
 *     comprou. Depois de algumas horas, um e-mail com as peças, as fotos e um
 *     botão que devolve a sacola em qualquer aparelho.
 *  2. Cadastro sem compra: criou a conta, não comprou e nem montou sacola.
 *     Um dia depois, um e-mail de boas-vindas com as mais pedidas e as
 *     condições (mínimo, frete grátis, postagem).
 *
 * Cada cliente recebe no máximo um de cada (a sacola pode lembrar de novo só
 * se mudou e já passou uma semana), e todo e-mail tem "Sair da lista".
 * A sacola fica num JSON privado por cliente (`sacolas/<id>.json`); o que já
 * foi mandado, em `recuperacao/<id>.json`.
 */

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** Espera antes de lembrar a sacola (dá tempo de voltar sozinha). */
const SACOLA_ESPERA = 3 * HORA;
/** Sacola mais velha que isso não é lembrada (já esfriou). */
const SACOLA_LIMITE = 7 * DIA;
/** Intervalo mínimo entre dois lembretes de sacola pra mesma cliente. */
const SACOLA_INTERVALO = 7 * DIA;
/** Cadastro sem compra: a partir de 1 dia e até 10 dias depois de criar a conta. */
const CADASTRO_ESPERA = DIA;
const CADASTRO_LIMITE = 10 * DIA;
/** Teto de e-mails por rodada (cada tipo). */
const POR_RODADA = 25;

export type SacolaGuardada = {
  clienteId: string;
  email: string;
  nome: string;
  itens: ItemEnviado[];
  atualizadoEm: string;
};

type Estado = { sacola?: string; semCompra?: string; descadastrado?: string };

const caminhoSacola = (id: string) => `sacolas/${id}.json`;
const caminhoEstado = (id: string) => `recuperacao/${id}.json`;

export async function guardarSacolaDoCliente(s: SacolaGuardada): Promise<void> {
  await gravarJson(caminhoSacola(s.clienteId), s);
}

// --- sair da lista ------------------------------------------------------------

function segredo(): string {
  return process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'uni-bolsas';
}

export function assinatura(clienteId: string): string {
  return createHmac('sha256', segredo()).update(`lembretes:${clienteId}`).digest('base64url').slice(0, 32);
}

export function linkDescadastro(clienteId: string): string {
  return `${SITE_URL}/api/conta/lembretes?u=${encodeURIComponent(clienteId)}&t=${assinatura(clienteId)}`;
}

export function assinaturaValida(clienteId: string, t: string): boolean {
  const a = Buffer.from(assinatura(clienteId));
  const b = Buffer.from(String(t ?? ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function descadastrar(clienteId: string): Promise<void> {
  const e = (await lerJson<Estado>(caminhoEstado(clienteId))) ?? {};
  e.descadastrado ??= new Date().toISOString();
  await gravarJson(caminhoEstado(clienteId), e);
}

/** Pediu pra sair da lista (vale pros lembretes e pras novidades). */
export async function saiuDaLista(clienteId: string): Promise<boolean> {
  return Boolean((await lerJson<Estado>(caminhoEstado(clienteId)).catch(() => null))?.descadastrado);
}

// --- montagem dos e-mails -------------------------------------------------------

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? '';

const foto = (caminho: string | null) => {
  try {
    return caminho ? publicImageUrl(caminho) : null;
  } catch {
    return null;
  }
};

/** Link que devolve a sacola em qualquer aparelho (o mesmo formato do "Copiar link do pedido"). */
function linkDaSacola(linhas: { productId: string; slug: string; nome: string; cor: string | null; tamanho: string | null; qty: number; unitPrice: number; imagem: string | null }[]): string {
  const curto = linhas.map((l) => [l.productId, l.slug, l.nome, l.cor, l.tamanho, l.qty, l.unitPrice, l.imagem]);
  return `${SITE_URL}/?pedido=${Buffer.from(JSON.stringify(curto)).toString('base64url')}`;
}

async function emailDaSacola(s: SacolaGuardada): Promise<boolean> {
  const cotacao = await cotarPedido(s.itens);
  if (cotacao.linhas.length === 0) return false; // as peças saíram do ar
  const itens: ItemEmail[] = cotacao.linhas.map((l) => ({
    nome: l.nome,
    detalhe: [l.cor, l.tamanho && `Tam. ${l.tamanho}`].filter(Boolean).join(' · ') || undefined,
    qtd: l.qty,
    valor: formatPriceBRL(l.subtotal),
    foto: foto(l.imagem),
  }));
  const faltam = Math.max(0, PEDIDO_MINIMO - cotacao.pecas);
  const faltaFrete = FRETE_GRATIS_A_PARTIR - cotacao.total;
  const nome = primeiroNome(s.nome);
  return enviarEmail({
    para: s.email,
    assunto: 'Suas peças ainda estão na sacola · Uni Bolsas',
    titulo: nome ? `${nome}, suas peças estão esperando` : 'Suas peças estão esperando',
    previa: `${cotacao.pecas} ${cotacao.pecas === 1 ? 'peça' : 'peças'} na sua sacola · ${formatPriceBRL(cotacao.total)}`,
    paragrafos: [
      'Você separou estas peças na Uni Bolsas e não finalizou. Guardamos tudo pra você: é só voltar e concluir.',
      faltam > 0
        ? `Faltam ${faltam} ${faltam === 1 ? 'peça' : 'peças'} para o mínimo de ${PEDIDO_MINIMO}, e pode misturar modelos e cores.`
        : faltaFrete > 0
          ? `Faltam ${formatPriceBRL(faltaFrete)} para o frete grátis pelos Correios.`
          : 'Seu pedido já tem frete grátis pelos Correios.',
    ],
    itens,
    resumo: [
      ['Peças', String(cotacao.pecas)],
      ['Total das peças', formatPriceBRL(cotacao.total)],
    ],
    destaque: { rotulo: 'Por que finalizar hoje', valor: `${POSTAGEM}`, dica: `Pix, cartão ou boleto · nota fiscal · frete grátis acima de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)}` },
    botao: { texto: 'Finalizar minha compra', url: linkDaSacola(cotacao.linhas) },
    rodape: 'O botão abre o site com as suas peças já na sacola, em qualquer celular ou computador. Os preços são confirmados na hora de pagar.',
    descadastro: linkDescadastro(s.clienteId),
  });
}

async function maisPedidas(): Promise<ItemEmail[]> {
  let produtos = await listFeaturedProducts().catch(() => []);
  if (produtos.length < 3) produtos = [...produtos, ...(await listActiveProducts().catch(() => []))];
  const ids = [...new Set(produtos.map((p) => p.id))].slice(0, 4);
  if (ids.length === 0) return [];
  const cotacao = await cotarPedido(ids.map((productId) => ({ productId, colorName: null, size: null, qty: 1 })));
  return cotacao.linhas.map((l) => ({ nome: l.nome, detalhe: 'cada, no atacado', qtd: null, valor: formatPriceBRL(l.unitPrice), foto: foto(l.imagem) }));
}

async function emailSemCompra(u: { id: string; email: string; nome: string }, vitrine: ItemEmail[]): Promise<boolean> {
  const nome = primeiroNome(u.nome);
  return enviarEmail({
    para: u.email,
    assunto: 'As mais pedidas da semana · Uni Bolsas',
    titulo: nome ? `${nome}, separamos as mais pedidas` : 'Separamos as mais pedidas',
    previa: `Atacado a partir de ${PEDIDO_MINIMO} peças, misturando modelos · frete grátis acima de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)}`,
    paragrafos: [
      'Sua conta na Uni Bolsas está pronta. Estas são as bolsas que mais saem da nossa loja no Brás agora:',
    ],
    itens: vitrine,
    destaque: {
      rotulo: 'Como funciona o atacado',
      valor: `Mínimo de ${PEDIDO_MINIMO} peças, pode misturar modelos e cores`,
      dica: `${POSTAGEM} · frete grátis acima de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)} · Pix, cartão ou boleto, com nota fiscal`,
    },
    botao: { texto: 'Ver as novidades', url: `${SITE_URL}/#catalogo` },
    rodape: 'Ficou com alguma dúvida? Responda este e-mail ou fale com a gente no WhatsApp.',
    descadastro: linkDescadastro(u.id),
  });
}

// --- a rodada ------------------------------------------------------------------

/** Quem já comprou (ou tem pagamento em andamento) e desde quando. */
async function comprasPorCliente(): Promise<Map<string, number>> {
  const mapa = new Map<string, number>();
  for (const p of await listarPagamentos(300).catch(() => [])) {
    const id = p.metadata?.cliente_id;
    if (!id || !['approved', 'authorized', 'in_process', 'pending'].includes(p.status)) continue;
    mapa.set(id, Math.max(mapa.get(id) ?? 0, Date.parse(p.date_created)));
  }
  return mapa;
}

export async function recuperarVendas(agora = Date.now()): Promise<{ sacolas: number; cadastros: number }> {
  const compras = await comprasPorCliente();
  const estados = new Map<string, Estado>();
  const estadoDe = async (id: string) => {
    if (!estados.has(id)) estados.set(id, (await lerJson<Estado>(caminhoEstado(id)).catch(() => null)) ?? {});
    return estados.get(id)!;
  };

  // 1. Sacolas esquecidas.
  let sacolas = 0;
  const comSacola = new Set<string>();
  for (const a of await listarJson('sacolas').catch(() => [])) {
    const s = await lerJson<SacolaGuardada>(`sacolas/${a.nome}`).catch(() => null);
    if (!s?.itens?.length) continue;
    comSacola.add(s.clienteId);
    const idade = agora - Date.parse(s.atualizadoEm);
    if (idade < SACOLA_ESPERA || idade > SACOLA_LIMITE) continue;
    if ((compras.get(s.clienteId) ?? 0) >= Date.parse(s.atualizadoEm) - HORA) continue; // comprou depois de montar
    const e = await estadoDe(s.clienteId);
    if (e.descadastrado) continue;
    if (e.sacola && (Date.parse(e.sacola) > Date.parse(s.atualizadoEm) || agora - Date.parse(e.sacola) < SACOLA_INTERVALO)) continue;
    if (sacolas >= POR_RODADA) break;
    try {
      if (await emailDaSacola(s)) {
        e.sacola = new Date(agora).toISOString();
        await gravarJson(caminhoEstado(s.clienteId), e);
        sacolas++;
      }
    } catch (err) {
      console.error('[recuperacao] sacola', s.clienteId, err instanceof Error ? err.message : err);
    }
  }

  // 2. Cadastro sem compra (e sem sacola: essa já tem o lembrete dela).
  let cadastros = 0;
  const admin = createAdminClient();
  const { data: admins } = await admin.from('admins').select('user_id');
  const daLoja = new Set((admins ?? []).map((x) => x.user_id as string));
  let vitrine: ItemEmail[] | null = null;
  for (let page = 1; page <= 10 && cadastros < POR_RODADA; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) {
      if (!u.email || !u.email_confirmed_at || daLoja.has(u.id) || compras.has(u.id) || comSacola.has(u.id)) continue;
      const idade = agora - Date.parse(u.created_at);
      if (idade < CADASTRO_ESPERA || idade > CADASTRO_LIMITE) continue;
      const e = await estadoDe(u.id);
      if (e.descadastrado || e.semCompra) continue;
      vitrine ??= await maisPedidas().catch(() => []);
      if (vitrine.length === 0) break;
      try {
        if (await emailSemCompra({ id: u.id, email: u.email, nome: String(u.user_metadata?.nome ?? '') }, vitrine)) {
          e.semCompra = new Date(agora).toISOString();
          await gravarJson(caminhoEstado(u.id), e);
          cadastros++;
        }
      } catch (err) {
        console.error('[recuperacao] cadastro', u.id, err instanceof Error ? err.message : err);
      }
      if (cadastros >= POR_RODADA) break;
    }
    if (data.users.length < 200) break;
  }
  return { sacolas, cadastros };
}
