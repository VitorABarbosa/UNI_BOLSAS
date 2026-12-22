import 'server-only';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { gravarJson, lerJson, listarJson } from '@/lib/automacao/armazem';
import { REF_LINK } from '@/lib/checkout/tipos';
import type { LinkPagamento } from '@/lib/checkout/links-tipos';
import { SITE_URL } from '@/lib/seo';

/**
 * Onde os links de pagamento ficam: um JSON privado por link
 * (`links/UB-L….json`), como o andamento dos pedidos.
 *
 * O código do link é sorteado (não segue a hora, como o dos outros pedidos):
 * quem tem o link abre a página sem login, então ele não pode ser adivinhado.
 */

/** Sem 0/O, 1/I/L: dá pra ditar no telefone sem confundir. */
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function novoCodigo(): string {
  let s = 'UB-L';
  for (let i = 0; i < 11; i++) s += LETRAS[randomInt(LETRAS.length)];
  return s;
}

const caminho = (ref: string) => `links/${ref}.json`;

export const urlDoLink = (ref: string) => `${SITE_URL}/pagar/${ref}`;

export async function lerLink(ref: string): Promise<LinkPagamento | null> {
  return REF_LINK.test(ref) ? lerJson<LinkPagamento>(caminho(ref)) : null;
}

export async function salvarLink(l: LinkPagamento): Promise<void> {
  await gravarJson(caminho(l.ref), l);
}

/** Os links mais recentes, do mais novo pro mais antigo. */
export async function listarLinks(limite = 40): Promise<LinkPagamento[]> {
  const arquivos = await listarJson('links', limite);
  const links = await Promise.all(arquivos.map((a) => lerLink(a.nome.replace(/\.json$/, '')).catch(() => null)));
  return links.filter((l): l is LinkPagamento => l !== null).sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
}

// --- nota fiscal de quem comprou sem conta -------------------------------------

/**
 * A nota tem CPF e endereço, então só abre pra dona do pedido (logada) ou pro
 * painel. Quem pagou por um link pode não ter conta: a nota dela sai com uma
 * chave assinada, que só vai no e-mail e no WhatsApp dela (não na página).
 */
function chaveDaNota(ref: string): string | null {
  const segredo = process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return segredo ? createHmac('sha256', segredo).update(`nota:${ref}`).digest('base64url').slice(0, 32) : null;
}

export function chaveDaNotaConfere(ref: string, chave: string | null): boolean {
  const certa = REF_LINK.test(ref) ? chaveDaNota(ref) : null;
  if (!certa || !chave) return false;
  const a = Buffer.from(chave);
  const b = Buffer.from(certa);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Endereço do PDF (ou XML) da nota no nosso site. */
export function urlDaNota(ref: string, formato?: 'xml'): string {
  const q = new URLSearchParams();
  if (formato) q.set('formato', formato);
  const chave = REF_LINK.test(ref) ? chaveDaNota(ref) : null;
  if (chave) q.set('chave', chave);
  return `${SITE_URL}/api/nota/${ref}${q.size ? `?${q}` : ''}`;
}
