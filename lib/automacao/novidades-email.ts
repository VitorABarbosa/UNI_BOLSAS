import 'server-only';
import { gravarJson, lerJson, listarJson } from '@/lib/automacao/armazem';
import { linkDescadastro, saiuDaLista } from '@/lib/automacao/recuperacao';
import { enviarEmail } from '@/lib/contas/email';
import { FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, POSTAGEM } from '@/lib/content/atacado';
import { formatPriceBRL } from '@/lib/format';
import { productPrice } from '@/lib/product-price';
import { listActiveProducts, type ProductWithRelations } from '@/lib/queries/products';
import { SITE_URL } from '@/lib/seo';
import { createAdminClient } from '@/lib/supabase/admin';
import { publicImageUrl } from '@/lib/supabase/image-url';

/**
 * E-mail de novidades: quando uma bolsa nova entra no ar no site, todas as
 * clientes com conta recebem um e-mail com a foto, o preço e o link.
 *
 * "Nova" = produto ATIVO que o site ainda não conhecia. (A importação da
 * Shopee cria os produtos desativados; o que conta é quando a peça é ligada
 * no painel.) Funciona sozinho, na checagem de hora em hora:
 *
 *  - espera {@link ESPERA} depois da peça aparecer, pra juntar num e-mail só
 *    as que forem ativadas em sequência (e dar tempo de arrumar foto/preço);
 *  - manda só de dia (9h às 20h) e no máximo um e-mail de novidades a cada
 *    {@link INTERVALO} — o que chegar no meio entra no próximo;
 *  - peça sem foto não vai (espera a foto).
 *
 * No painel (Clientes → Novidades por e-mail) dá pra mandar na hora ou pular
 * uma peça. Quem clicou em "Sair da lista" não recebe. Cada envio fica em
 * `novidades/anuncios/<id>.json` com quem já recebeu, então uma rodada que
 * cair no meio continua de onde parou, sem mandar duas vezes.
 */

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** Junta as peças ativadas em sequência num e-mail só. */
const ESPERA = 2 * HORA;
/** No máximo um e-mail de novidades a cada X (o resto acumula pro próximo). */
const INTERVALO = 3 * DIA;
/** Peças por e-mail (as mais recentes primeiro). */
const MAX_PECAS = 6;
/** E-mails por rodada (o Resend aceita ~2 por segundo). */
const POR_RODADA = 80;
/** Na primeira vez, peças cadastradas até X atrás ainda contam como novidade. */
const PRIMEIRA_VEZ = 7 * DIA;

const CAMINHO_ESTADO = 'novidades/estado.json';
const caminhoAnuncio = (id: string) => `novidades/anuncios/${id}.json`;

type Estado = {
  /** Peças que já foram avisadas (ou puladas, ou que já estavam no ar). */
  conhecidas: string[];
  /** Peça nova → quando a checagem viu ela no ar pela primeira vez. */
  vistas: Record<string, string>;
  iniciadoEm: string;
};

export type Anuncio = {
  id: string;
  produtos: { id: string; nome: string }[];
  criadoEm: string;
  origem: 'automatico' | 'painel';
  /** Clientes (ids) que já receberam. */
  enviados: string[];
  falhas: number;
  terminadoEm?: string;
};

const utm = (url: string) => `${url}${url.includes('?') ? '&' : '?'}utm_source=email&utm_medium=email&utm_campaign=novidades`;
const limpar = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Nome curto pro assunto: até ~48 caracteres, sem cortar palavra. */
function nomeCurto(nome: string): string {
  const n = limpar(nome);
  if (n.length <= 48) return n;
  const corte = n.slice(0, 48);
  return corte.slice(0, corte.lastIndexOf(' ')).replace(/[\s,;:·-]+$/, '');
}

const temFoto = (p: ProductWithRelations) => p.images.length > 0;

function fotoDe(p: ProductWithRelations): string | null {
  const capa = p.images[0];
  try {
    return capa ? publicImageUrl(capa.storage_path) : null;
  } catch {
    return null;
  }
}

async function lerEstado(ativos: ProductWithRelations[], agora: number): Promise<Estado> {
  const salvo = await lerJson<Estado>(CAMINHO_ESTADO).catch(() => null);
  if (salvo) return { ...salvo, vistas: salvo.vistas ?? {} };
  // Primeira vez: o que já estava no ar há mais de uma semana não é novidade.
  const estado: Estado = {
    conhecidas: ativos.filter((p) => !p.created_at || agora - Date.parse(p.created_at) > PRIMEIRA_VEZ).map((p) => p.id),
    vistas: {},
    iniciadoEm: new Date(agora).toISOString(),
  };
  await gravarJson(CAMINHO_ESTADO, estado);
  return estado;
}

/** As peças no ar que ainda não foram avisadas, das mais novas às mais antigas. */
function pendentesDe(ativos: ProductWithRelations[], estado: Estado): ProductWithRelations[] {
  const conhecidas = new Set(estado.conhecidas);
  return ativos
    .filter((p) => !conhecidas.has(p.id))
    .sort((a, b) => Date.parse(b.created_at ?? '0') - Date.parse(a.created_at ?? '0'));
}

/** Quem recebe: contas confirmadas, fora a equipe da loja e quem saiu da lista. */
async function destinatarios(): Promise<{ id: string; email: string; nome: string }[]> {
  const admin = createAdminClient();
  const { data: admins } = await admin.from('admins').select('user_id');
  const daLoja = new Set((admins ?? []).map((x) => x.user_id as string));
  const lista: { id: string; email: string; nome: string }[] = [];
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    for (const u of data.users) {
      if (!u.email || !u.email_confirmed_at || daLoja.has(u.id)) continue;
      lista.push({ id: u.id, email: u.email, nome: String(u.user_metadata?.nome ?? '') });
    }
    if (data.users.length < 200) break;
  }
  const fora = await Promise.all(lista.map((c) => saiuDaLista(c.id)));
  return lista.filter((_, i) => !fora[i]);
}

function montarEmail(pecas: ProductWithRelations[], cliente: { id: string; email: string; nome: string }) {
  const nome = limpar(cliente.nome).split(' ')[0] ?? '';
  const uma = pecas.length === 1;
  const primeira = pecas[0]!;
  const vitrine = pecas.map((p) => {
    const preco = productPrice(p);
    return {
      nome: limpar(p.name),
      preco: preco.currentLabel,
      de: preco.originalLabel,
      foto: fotoDe(p),
      url: utm(`${SITE_URL}/produtos/${p.slug}`),
    };
  });
  return {
    para: cliente.email,
    assunto: uma ? `Chegou: ${nomeCurto(primeira.name)} · Uni Bolsas` : `Chegaram ${pecas.length} novidades · Uni Bolsas`,
    titulo: uma ? (nome ? `${nome}, chegou novidade` : 'Chegou novidade') : nome ? `${nome}, chegaram novidades` : 'Chegaram novidades',
    previa: uma
      ? `${nomeCurto(primeira.name)} já está no site, a partir de ${PEDIDO_MINIMO} peças.`
      : `${pecas.map((p) => nomeCurto(p.name)).slice(0, 2).join(', ')} e mais. Já no site.`,
    paragrafos: [
      uma
        ? 'Acabou de chegar na nossa loja do Brás e já está no site, com fotos e preço de atacado:'
        : `Acabaram de chegar ${pecas.length} modelos na nossa loja do Brás, e já estão no site com fotos e preço de atacado:`,
    ],
    vitrine,
    destaque: {
      rotulo: 'Como funciona o atacado',
      valor: `Mínimo de ${PEDIDO_MINIMO} peças, pode misturar modelos e cores`,
      dica: `${POSTAGEM} · frete grátis acima de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)} · Pix, cartão ou boleto, com nota fiscal`,
    },
    botao: uma
      ? { texto: 'Ver a novidade', url: vitrine[0]!.url }
      : { texto: 'Ver as novidades', url: utm(`${SITE_URL}/`) + '#catalogo' },
    rodape: 'Você recebe este e-mail porque tem conta na Uni Bolsas. Dúvidas? É só responder este e-mail.',
    descadastro: linkDescadastro(cliente.id),
  };
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Manda o anúncio pra quem ainda não recebeu (até {@link POR_RODADA} por vez). */
async function continuarAnuncio(a: Anuncio, ativos: ProductWithRelations[]): Promise<number> {
  const porId = new Map(ativos.map((p) => [p.id, p]));
  const pecas = a.produtos.map((x) => porId.get(x.id)).filter((p): p is ProductWithRelations => Boolean(p));
  const terminar = async () => {
    a.terminadoEm = new Date().toISOString();
    await gravarJson(caminhoAnuncio(a.id), a);
  };
  if (pecas.length === 0) {
    await terminar(); // as peças saíram do ar no meio do caminho
    return 0;
  }
  const ja = new Set(a.enviados);
  const faltam = (await destinatarios()).filter((c) => !ja.has(c.id));
  let n = 0;
  for (const c of faltam.slice(0, POR_RODADA)) {
    try {
      if (await enviarEmail(montarEmail(pecas, c))) {
        a.enviados.push(c.id);
        n++;
      } else a.falhas++;
    } catch (e) {
      a.falhas++;
      console.error('[novidades] envio', c.id, e instanceof Error ? e.message : e);
    }
    // Guarda a cada envio: se a rodada cair, ninguém recebe duas vezes.
    await gravarJson(caminhoAnuncio(a.id), a);
    await pausa(600);
  }
  if (faltam.length <= POR_RODADA) await terminar();
  return n;
}

async function listarAnuncios(): Promise<Anuncio[]> {
  const arquivos = await listarJson('novidades/anuncios').catch(() => []);
  const lidos = await Promise.all(arquivos.map((a) => lerJson<Anuncio>(caminhoAnuncio(a.nome.replace(/\.json$/, ''))).catch(() => null)));
  return lidos.filter((a): a is Anuncio => Boolean(a)).sort((x, y) => Date.parse(y.criadoEm) - Date.parse(x.criadoEm));
}

async function criarAnuncio(pecas: ProductWithRelations[], origem: Anuncio['origem'], estado: Estado, agora: number): Promise<Anuncio> {
  const a: Anuncio = {
    id: `${new Date(agora).toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${Math.random().toString(36).slice(2, 6)}`,
    produtos: pecas.map((p) => ({ id: p.id, nome: limpar(p.name) })),
    criadoEm: new Date(agora).toISOString(),
    origem,
    enviados: [],
    falhas: 0,
  };
  await gravarJson(caminhoAnuncio(a.id), a);
  marcarConhecidas(estado, pecas.map((p) => p.id));
  await gravarJson(CAMINHO_ESTADO, estado);
  return a;
}

function marcarConhecidas(estado: Estado, ids: string[]) {
  estado.conhecidas = [...new Set([...estado.conhecidas, ...ids])];
  for (const id of ids) delete estado.vistas[id];
}

function horaEmSP(agora: number): number {
  return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(new Date(agora)));
}

/** Quando o automático vai mandar as pendentes (ou por que ainda não). */
function proximoEnvio(pendentes: ProductWithRelations[], estado: Estado, ultimo: Anuncio | undefined, agora: number): number | null {
  const prontas = pendentes.filter(temFoto);
  if (prontas.length === 0) return null;
  const vista = Math.min(...prontas.map((p) => Date.parse(estado.vistas[p.id] ?? new Date(agora).toISOString())));
  let quando = Math.max(vista + ESPERA, ultimo ? Date.parse(ultimo.criadoEm) + INTERVALO : 0, agora);
  // Só de dia: 9h às 20h no horário de Brasília.
  for (let i = 0; i < 48 && (horaEmSP(quando) < 9 || horaEmSP(quando) >= 20); i++) quando += HORA;
  return quando;
}

/** Na checagem de hora em hora: continua envios em andamento e manda as novidades prontas. */
export async function novidadesNaHora(agora = Date.now()): Promise<{ enviados: number; pecas: number }> {
  const ativos = await listActiveProducts();
  const estado = await lerEstado(ativos, agora);
  const anuncios = await listarAnuncios();

  let enviados = 0;
  for (const a of anuncios.filter((x) => !x.terminadoEm)) enviados += await continuarAnuncio(a, ativos);

  const pendentes = pendentesDe(ativos, estado);
  let mudou = false;
  for (const p of pendentes) {
    if (!estado.vistas[p.id]) {
      estado.vistas[p.id] = new Date(agora).toISOString();
      mudou = true;
    }
  }
  // Peça que saiu do ar antes de ser avisada: esquece que foi vista.
  const noAr = new Set(ativos.map((p) => p.id));
  for (const id of Object.keys(estado.vistas)) {
    if (!noAr.has(id)) {
      delete estado.vistas[id];
      mudou = true;
    }
  }
  if (mudou) await gravarJson(CAMINHO_ESTADO, estado);

  const quando = proximoEnvio(pendentes, estado, anuncios[0], agora);
  if (quando == null || quando > agora) return { enviados, pecas: 0 };
  const pecas = pendentes.filter(temFoto).slice(0, MAX_PECAS);
  const a = await criarAnuncio(pecas, 'automatico', estado, agora);
  enviados += await continuarAnuncio(a, ativos);
  return { enviados, pecas: pecas.length };
}

// --- painel ---------------------------------------------------------------------

export type PainelNovidades = {
  pendentes: { id: string; nome: string; foto: string | null; preco: string; semFoto: boolean }[];
  proximo: string | null;
  destinatarios: number;
  anuncios: { id: string; criadoEm: string; origem: Anuncio['origem']; produtos: string[]; enviados: number; falhas: number; emAndamento: boolean }[];
};

export async function painelNovidades(agora = Date.now()): Promise<PainelNovidades> {
  const ativos = await listActiveProducts();
  const estado = await lerEstado(ativos, agora);
  const anuncios = await listarAnuncios();
  const pendentes = pendentesDe(ativos, estado);
  const quando = proximoEnvio(pendentes, estado, anuncios[0], agora);
  return {
    pendentes: pendentes.map((p) => ({ id: p.id, nome: limpar(p.name), foto: fotoDe(p), preco: productPrice(p).currentLabel, semFoto: !temFoto(p) })),
    proximo: quando == null ? null : new Date(quando).toISOString(),
    destinatarios: (await destinatarios()).length,
    anuncios: anuncios.slice(0, 10).map((a) => ({
      id: a.id,
      criadoEm: a.criadoEm,
      origem: a.origem,
      produtos: a.produtos.map((p) => p.nome),
      enviados: a.enviados.length,
      falhas: a.falhas,
      emAndamento: !a.terminadoEm,
    })),
  };
}

/** "Enviar agora" do painel: manda as peças escolhidas já, fora da espera. */
export async function enviarNovidadesAgora(ids: string[], agora = Date.now()): Promise<{ enviados: number; restam: boolean }> {
  const ativos = await listActiveProducts();
  const estado = await lerEstado(ativos, agora);
  const escolhidas = new Set(ids);
  const pecas = pendentesDe(ativos, estado).filter((p) => escolhidas.has(p.id) && temFoto(p)).slice(0, MAX_PECAS);
  if (pecas.length === 0) return { enviados: 0, restam: false };
  const a = await criarAnuncio(pecas, 'painel', estado, agora);
  const enviados = await continuarAnuncio(a, ativos);
  return { enviados, restam: !a.terminadoEm };
}

/** "Não avisar" do painel: a peça deixa de ser novidade pro e-mail. */
export async function pularNovidades(ids: string[], agora = Date.now()): Promise<void> {
  const ativos = await listActiveProducts();
  const estado = await lerEstado(ativos, agora);
  marcarConhecidas(estado, ids);
  await gravarJson(CAMINHO_ESTADO, estado);
}

/** O e-mail como as clientes vão receber (pro teste do painel). */
export async function previaNovidades(ids: string[], nome = ''): Promise<ReturnType<typeof montarEmail> | null> {
  const ativos = await listActiveProducts();
  const escolhidas = new Set(ids);
  const pecas = ativos.filter((p) => escolhidas.has(p.id) && temFoto(p)).slice(0, MAX_PECAS);
  if (pecas.length === 0) return null;
  return montarEmail(pecas, { id: '00000000-0000-4000-8000-000000000000', email: '', nome });
}
