import 'server-only';
import { SITE_URL } from '@/lib/seo';
import { COMO_COMPRAR_FRASE } from '@/lib/content/atacado';
import { LOJA_FISICA, STORE } from '@/lib/content/store';
import { INSTAGRAM_HANDLE, WHATSAPP_NUMBER } from '@/lib/tokens';

/**
 * E-mails das contas, mandados pelo Resend (resend.com).
 *
 * Por que não o e-mail do próprio Supabase: o de fábrica só entrega pra
 * equipe do projeto e manda uns poucos por hora — cliente de verdade não
 * receberia o link. Aqui o Supabase só GERA o link (sem mandar nada) e quem
 * entrega é o Resend, com o remetente do domínio da loja.
 *
 * Sem `RESEND_API_KEY`:
 *  - em desenvolvimento, o e-mail é escrito no terminal (pra testar);
 *  - fora dele, o envio falha e quem chamou mostra o erro. Nunca finge que
 *    mandou.
 */

/** Endereço da API (trocável só para testes). */
export const RESEND_API = (process.env.RESEND_API_URL || 'https://api.resend.com').replace(/\/+$/, '');

const REMETENTE = process.env.EMAIL_REMETENTE || 'Uni Bolsas <contato@unibolsas.store>';

export type ItemEmail = { nome: string; detalhe?: string; /** null: vitrine, sem quantidade. */ qtd: number | null; valor: string; foto?: string | null };

export type Email = {
  para: string | string[];
  assunto: string;
  titulo: string;
  paragrafos: string[];
  botao?: { texto: string; url: string };
  rodape?: string;
  /** Texto curto que aparece ao lado do assunto na caixa de entrada. */
  previa?: string;
  /** Andamento do pedido, em bolinhas: as feitas ficam cheias. */
  passos?: { texto: string; feito: boolean }[];
  /** Caixa em destaque (código de rastreio, chave da nota, endereço…). */
  destaque?: { rotulo: string; valor: string; dica?: string; mono?: boolean };
  /** Peças do pedido, com foto. */
  itens?: ItemEmail[];
  /** Linhas do resumo (a última é o total, em negrito). */
  resumo?: [string, string][];
  /** Peças em destaque, com foto grande e link (e-mail de novidades). */
  vitrine?: { nome: string; preco: string; de?: string | null; foto: string | null; url: string }[];
  /** Lembretes (sacola, cadastro sem compra): link pra sair da lista. */
  descadastro?: string;
  /** Pra onde vai a resposta (ex.: o aviso de venda responde direto pra cliente). */
  responderPara?: string;
  /** E-mail pra cliente sobre este pedido (UB-…): fica guardado e aparece no painel. */
  pedido?: string;
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const COR = { fundo: '#F4EFE6', papel: '#FFFFFF', tinta: '#111111', texto: '#2A2724', suave: '#6E665C', linha: '#E5DECF', couro: '#8B5A3C', caramelo: '#C9934A', osso: '#FAF7F1' };
const SERIFA = "Georgia,'Times New Roman',serif";
const SANS = 'Arial,Helvetica,sans-serif';
const LOGO = `${SITE_URL}/LOGO_UNI_BOLSAS_PNG.png`;

function blocoPassos(passos: NonNullable<Email['passos']>): string {
  const largura = Math.floor(100 / passos.length);
  const celulas = passos
    .map((p) => {
      const cor = p.feito ? COR.couro : COR.linha;
      return `<td width="${largura}%" align="center" valign="top" style="padding:0 2px">
<div style="width:14px;height:14px;border-radius:7px;background:${cor};margin:0 auto 6px;line-height:14px;font-size:9px;color:#fff;font-family:${SANS}">${p.feito ? '&#10003;' : '&nbsp;'}</div>
<div style="font:${p.feito ? 600 : 400} 11px/1.3 ${SANS};color:${p.feito ? COR.texto : COR.suave}">${esc(p.texto)}</div></td>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px"><tr>${celulas}</tr></table>`;
}

function blocoDestaque(d: NonNullable<Email['destaque']>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px"><tr><td style="background:${COR.osso};border:1px solid ${COR.linha};border-left:3px solid ${COR.caramelo};padding:14px 16px">
<div style="font:600 10px/1 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${COR.suave};margin:0 0 8px">${esc(d.rotulo)}</div>
<div style="font:${d.mono ? `600 17px/1.35 'Courier New',monospace` : `600 16px/1.4 ${SANS}`};color:${COR.tinta};${d.mono ? 'word-break:break-all' : 'overflow-wrap:break-word'}">${esc(d.valor)}</div>
${d.dica ? `<div style="font:12px/1.5 ${SANS};color:${COR.suave};margin-top:6px">${esc(d.dica)}</div>` : ''}
</td></tr></table>`;
}

function blocoItens(itens: ItemEmail[]): string {
  const linhas = itens
    .map(
      (i) => `<tr>
<td width="60" valign="top" style="padding:12px 12px 12px 0;border-top:1px solid ${COR.linha}">${
        i.foto
          ? `<img src="${esc(i.foto)}" width="56" height="56" alt="" style="display:block;width:56px;height:56px;object-fit:cover;border:1px solid ${COR.linha}">`
          : `<div style="width:56px;height:56px;background:${COR.fundo}"></div>`
      }</td>
<td valign="top" style="padding:12px 8px 12px 0;border-top:1px solid ${COR.linha};font:14px/1.4 ${SANS};color:${COR.texto}">${esc(i.nome)}${
        i.detalhe ? `<div style="font:12px/1.4 ${SANS};color:${COR.suave};margin-top:2px">${esc(i.detalhe)}</div>` : ''
      }${i.qtd != null ? `<div style="font:12px/1.4 ${SANS};color:${COR.suave};margin-top:2px">${i.qtd} ${i.qtd === 1 ? 'peça' : 'peças'}</div>` : ''}</td>
<td valign="top" align="right" style="padding:12px 0;border-top:1px solid ${COR.linha};font:600 14px/1.4 ${SANS};color:${COR.tinta};white-space:nowrap">${esc(i.valor)}</td>
</tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0">${linhas}</table>`;
}

function blocoVitrine(pecas: NonNullable<Email['vitrine']>): string {
  return pecas
    .map(
      (p) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0"><tr><td>
${p.foto ? `<a href="${esc(p.url)}" style="text-decoration:none"><img src="${esc(p.foto)}" width="498" alt="${esc(p.nome)}" style="display:block;width:100%;max-width:498px;height:auto;border:1px solid ${COR.linha}"></a>` : ''}
<p style="font:400 19px/1.3 ${SERIFA};color:${COR.tinta};margin:14px 0 6px"><a href="${esc(p.url)}" style="color:${COR.tinta};text-decoration:none">${esc(p.nome)}</a></p>
<p style="font:600 15px/1.4 ${SANS};color:${COR.tinta};margin:0 0 8px">${p.de ? `<span style="font-weight:400;color:${COR.suave};text-decoration:line-through">${esc(p.de)}</span> ` : ''}${esc(p.preco)} <span style="font-weight:400;font-size:12px;color:${COR.suave}">preço de atacado</span></p>
<a href="${esc(p.url)}" style="font:600 12px/1 ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${COR.couro};text-decoration:none">Ver o modelo →</a>
</td></tr></table>`,
    )
    .join('');
}

function blocoResumo(resumo: [string, string][]): string {
  const linhas = resumo
    .map(([rotulo, valor], k) => {
      const total = k === resumo.length - 1;
      const estilo = total ? `font:700 16px/1.4 ${SANS};color:${COR.tinta};padding:12px 0 0;border-top:1px solid ${COR.tinta}` : `font:14px/1.4 ${SANS};color:${COR.texto};padding:4px 0`;
      return `<tr><td style="${estilo}">${esc(rotulo)}</td><td align="right" style="${estilo}">${esc(valor)}</td></tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 8px;border-top:1px solid ${COR.linha};padding-top:8px">${linhas}</table>`;
}

function html(e: Email): string {
  const wa = `https://wa.me/${WHATSAPP_NUMBER}`;
  const previa = e.previa ?? e.paragrafos[0] ?? '';
  const botao = e.botao
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 10px"><tr><td style="background:${COR.tinta}">
<a href="${esc(e.botao.url)}" style="display:inline-block;padding:16px 30px;font:600 13px/1 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${COR.fundo};text-decoration:none">${esc(e.botao.texto)}</a></td></tr></table>
${
        // Link curto: mostra por extenso. Link enorme (ex.: o da sacola) vira só um texto clicável.
        e.botao.url.length <= 90
          ? `<p style="font:11px/1.5 ${SANS};color:${COR.suave};margin:0 0 4px">Se o botão não abrir: <a href="${esc(e.botao.url)}" style="color:${COR.suave};word-break:break-all">${esc(e.botao.url)}</a></p>`
          : `<p style="font:11px/1.5 ${SANS};color:${COR.suave};margin:0 0 4px">Se o botão não abrir, <a href="${esc(e.botao.url)}" style="color:${COR.suave}">toque aqui</a>.</p>`
      }`
    : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(e.assunto)}</title></head>
<body style="margin:0;padding:0;background:${COR.fundo}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COR.fundo}">${esc(previa)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.fundo}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td valign="middle"><a href="${SITE_URL}" style="text-decoration:none"><img src="${LOGO}" width="30" height="30" alt="" style="display:inline-block;vertical-align:middle;border:0"> <span style="font:italic 24px/1 ${SERIFA};color:${COR.tinta};vertical-align:middle">Uni Bolsas</span></a></td>
    <td valign="middle" align="right" style="font:600 10px/1 ${SANS};letter-spacing:.18em;color:${COR.couro};text-transform:uppercase">Varejo e atacado</td>
  </tr></table>
</td></tr>
<tr><td style="background:${COR.papel};border:1px solid ${COR.linha};border-top:3px solid ${COR.tinta};padding:34px 30px 30px">
  ${e.passos?.length ? blocoPassos(e.passos) : ''}
  <h1 style="font:400 28px/1.2 ${SERIFA};margin:0 0 16px;color:${COR.tinta}">${esc(e.titulo)}</h1>
  ${e.paragrafos.map((p) => `<p style="font:15px/1.6 ${SANS};color:${COR.texto};margin:0 0 12px">${esc(p)}</p>`).join('')}
  ${e.destaque ? blocoDestaque(e.destaque) : ''}
  ${e.itens?.length ? blocoItens(e.itens) : ''}
  ${e.vitrine?.length ? blocoVitrine(e.vitrine) : ''}
  ${e.resumo?.length ? blocoResumo(e.resumo) : ''}
  ${botao}
  <p style="font:12px/1.5 ${SANS};color:${COR.suave};margin:24px 0 0;padding-top:16px;border-top:1px solid ${COR.linha}">${esc(e.rodape ?? 'Se não foi você, pode ignorar este e-mail: nada muda na sua conta.')}</p>
</td></tr>
<tr><td align="center" style="padding:22px 10px 6px">
  <a href="${wa}" style="display:inline-block;margin:0 0 14px;padding:10px 18px;border:1px solid ${COR.couro};font:600 12px/1 ${SANS};letter-spacing:.08em;color:${COR.couro};text-decoration:none">Falar no WhatsApp</a>
  <p style="font:12px/1.6 ${SANS};color:${COR.suave};margin:0">${LOJA_FISICA ? `${esc(`${STORE.name} · ${STORE.unit}`)}<br>${esc(`${STORE.street} · ${STORE.district} · ${STORE.city}`)}` : 'Loja online · envio para todo o Brasil'}<br>
  <a href="https://instagram.com/${INSTAGRAM_HANDLE}" style="color:${COR.suave}">@${INSTAGRAM_HANDLE}</a> · <a href="${SITE_URL}" style="color:${COR.suave}">${esc(SITE_URL.replace(/^https?:\/\//, ''))}</a></p>
  <p style="font:10px/1.5 ${SANS};color:#9A9184;margin:10px 0 0">${esc(`${STORE.razaoSocial} · CNPJ ${STORE.cnpj}`)}</p>
  ${e.descadastro ? `<p style="font:10px/1.5 ${SANS};color:#9A9184;margin:8px 0 0">Não quer receber estes e-mails? <a href="${esc(e.descadastro)}" style="color:#9A9184">Sair da lista</a></p>` : ''}
</td></tr>
</table></td></tr></table></body></html>`;
}

function texto(e: Email): string {
  return [
    e.titulo,
    '',
    ...e.paragrafos,
    ...(e.destaque ? ['', `${e.destaque.rotulo}: ${e.destaque.valor}`, ...(e.destaque.dica ? [e.destaque.dica] : [])] : []),
    ...(e.itens?.length ? ['', ...e.itens.map((i) => `${i.qtd != null ? `${i.qtd} × ` : ''}${i.nome}${i.detalhe ? ` (${i.detalhe})` : ''} — ${i.valor}`)] : []),
    ...(e.vitrine?.length ? ['', ...e.vitrine.map((p) => `${p.nome} — ${p.preco}: ${p.url}`)] : []),
    ...(e.resumo?.length ? ['', ...e.resumo.map(([r, v]) => `${r}: ${v}`)] : []),
    ...(e.botao ? ['', `${e.botao.texto}: ${e.botao.url}`] : []),
    '',
    e.rodape ?? 'Se não foi você, ignore este e-mail.',
    '',
    `Uni Bolsas · ${LOJA_FISICA ? `${STORE.name}, ${STORE.unit} · ${STORE.street}, ${STORE.district}` : 'loja online, envio para todo o Brasil'} · WhatsApp wa.me/${WHATSAPP_NUMBER}`,
    ...(e.descadastro ? ['', `Não quer receber estes e-mails? ${e.descadastro}`] : []),
  ].join('\n');
}

export async function enviarEmail(e: Email): Promise<boolean> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) {
    if (process.env.NODE_ENV === 'development' || process.env.CONTAS_EMAIL_NO_TERMINAL === '1') {
      console.log(`[email] para=${e.para} assunto="${e.assunto}"${e.botao ? ` link=${e.botao.url}` : ''}`);
      await guardarNoPedido(e, true, null);
      return true;
    }
    console.error('[email] RESEND_API_KEY não configurada; e-mail não enviado.');
    return false;
  }
  try {
    const r = await fetch(`${RESEND_API}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: REMETENTE,
        to: Array.isArray(e.para) ? e.para : [e.para],
        subject: e.assunto,
        html: html(e),
        text: texto(e),
        ...(e.responderPara ? { reply_to: e.responderPara } : {}),
        // "Cancelar inscrição" do próprio Gmail/Outlook, com um clique.
        ...(e.descadastro ? { headers: { 'List-Unsubscribe': `<${e.descadastro}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      // O corpo da resposta não leva dado da cliente; ajuda a achar o erro de configuração.
      console.error(`[email] Resend recusou (${r.status}): ${(await r.text()).slice(0, 300)}`);
      await guardarNoPedido(e, false, null);
      return false;
    }
    const id = ((await r.json().catch(() => ({}))) as { id?: string }).id ?? null;
    await guardarNoPedido(e, true, id);
    return true;
  } catch (err) {
    console.error('[email] falha ao falar com o Resend:', err instanceof Error ? err.message : err);
    await guardarNoPedido(e, false, null);
    return false;
  }
}

/** Guarda o e-mail no histórico do pedido (nunca derruba o envio). */
async function guardarNoPedido(e: Email, ok: boolean, id: string | null): Promise<void> {
  if (!e.pedido) return;
  try {
    const { registrarEmailDoPedido } = await import('@/lib/automacao/emails-pedido');
    await registrarEmailDoPedido(e.pedido, {
      em: new Date().toISOString(),
      para: Array.isArray(e.para) ? e.para.join(', ') : e.para,
      assunto: e.assunto,
      titulo: e.titulo,
      paragrafos: e.paragrafos,
      botao: e.botao ?? null,
      destaque: e.destaque ?? null,
      itens: e.itens ?? null,
      resumo: e.resumo ?? null,
      ok,
      id,
    });
  } catch (err) {
    console.error('[email] não guardei no histórico do pedido:', err instanceof Error ? err.message : err);
  }
}

/** As 4 bolinhas do andamento do pedido, com as `feitos` primeiras cheias. */
export function passosDoPedido(entrega: string | undefined, feitos: number): NonNullable<Email['passos']> {
  const nomes = entrega === 'retirada' ? ['Pago', 'Nota fiscal', 'Separado', 'Retirado'] : ['Pago', 'Nota fiscal', 'Postado', 'Entregue'];
  return nomes.map((texto, k) => ({ texto, feito: k < feitos }));
}

/** Link de uso único que volta pro site. `tipo` diz o que o link confirma. */
export function linkDeConfirmacao(tipo: 'cadastro' | 'senha', tokenHash: string): string {
  const u = new URL('/conta/confirmar', SITE_URL);
  u.searchParams.set('tipo', tipo);
  u.searchParams.set('t', tokenHash);
  return u.toString();
}

export const emails = {
  confirmarCadastro: (para: string, nome: string, url: string): Email => ({
    para,
    assunto: 'Confirme seu e-mail · Uni Bolsas',
    titulo: `Olá, ${nome.split(' ')[0]}!`,
    paragrafos: ['Falta só um passo para ativar sua conta na Uni Bolsas.', 'O link só funciona uma vez.'],
    botao: { texto: 'Confirmar meu e-mail', url },
    rodape: 'Se você não criou conta na Uni Bolsas, ignore este e-mail: sem a confirmação, a conta não é ativada.',
  }),
  boasVindas: (para: string, nome: string, semSenha = false): Email => ({
    para,
    assunto: 'Sua conta na Uni Bolsas está pronta',
    titulo: `Olá, ${nome.split(' ')[0]}!`,
    paragrafos: [
      'Sua conta na Uni Bolsas foi criada. Seus dados ficam salvos para os próximos pedidos.',
      `${COMO_COMPRAR_FRASE} Qualquer dúvida, é só chamar no WhatsApp.`,
      ...(semSenha ? ['Você não precisa de senha para terminar a compra. Quando quiser acompanhar seus pedidos em outro aparelho, crie a sua em Minha conta.'] : []),
    ],
    botao: { texto: 'Ver o catálogo', url: new URL('/#catalogo', SITE_URL).toString() },
    rodape: semSenha
      ? 'Se não foi você que fez este cadastro, responda este e-mail.'
      : 'Para entrar no site, use este e-mail e a senha que você criou. Se não foi você que criou a conta, responda este e-mail.',
  }),
  contaJaExiste: (para: string): Email => ({
    para,
    assunto: 'Você já tem conta na Uni Bolsas',
    titulo: 'Você já tem uma conta',
    paragrafos: ['Alguém tentou criar uma conta com este e-mail, mas ele já está cadastrado.', 'Se foi você e esqueceu a senha, crie uma nova pelo botão abaixo.'],
    botao: { texto: 'Criar nova senha', url: new URL('/conta/esqueci-senha', SITE_URL).toString() },
  }),
  redefinirSenha: (para: string, url: string): Email => ({
    para,
    assunto: 'Crie sua senha · Uni Bolsas',
    titulo: 'Crie sua senha',
    paragrafos: ['Recebemos um pedido para criar uma senha nova para a sua conta. Toque no botão para escolher.', 'O link só funciona uma vez, e um pedido novo cancela o anterior.'],
    botao: { texto: 'Criar minha senha', url },
    rodape: 'Se você não pediu, ignore este e-mail: nada muda na sua conta.',
  }),
  senhaCriada: (para: string): Email => ({
    para,
    assunto: 'Sua senha foi criada · Uni Bolsas',
    titulo: 'Sua senha foi criada',
    paragrafos: ['Agora você entra na Uni Bolsas em qualquer aparelho, com este e-mail e a senha que acabou de criar.'],
    botao: { texto: 'Ver meus pedidos', url: new URL('/conta', SITE_URL).toString() },
    rodape: 'Se não foi você, use “Esqueci minha senha” na tela de entrar para recuperar a conta.',
  }),
  senhaAlterada: (para: string): Email => ({
    para,
    assunto: 'Sua senha foi alterada · Uni Bolsas',
    titulo: 'Sua senha foi alterada',
    paragrafos: ['A senha da sua conta na Uni Bolsas acabou de ser trocada, e as outras sessões abertas foram encerradas.'],
    botao: { texto: 'Não fui eu: recuperar a conta', url: new URL('/conta/esqueci-senha', SITE_URL).toString() },
    rodape: 'Se foi você, não precisa fazer nada.',
  }),
};
