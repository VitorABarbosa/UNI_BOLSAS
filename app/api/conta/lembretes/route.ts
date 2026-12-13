import { type NextRequest } from 'next/server';
import { assinaturaValida, descadastrar } from '@/lib/automacao/recuperacao';
import { SITE_URL } from '@/lib/seo';

/** "Sair da lista" dos e-mails de lembrete e de novidades (sacola esquecida, cadastro sem compra, peças novas). */
export const dynamic = 'force-dynamic';

const pagina = (titulo: string, texto: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo} · Uni Bolsas</title></head>
<body style="margin:0;background:#F4EFE6;font-family:Arial,sans-serif;color:#2A2724">
<div style="max-width:440px;margin:15vh auto;padding:32px 28px;background:#fff;border:1px solid #E5DECF;border-top:3px solid #111">
<p style="font:italic 22px Georgia,serif;margin:0 0 20px;color:#111">Uni Bolsas</p>
<h1 style="font:400 24px/1.25 Georgia,serif;margin:0 0 12px;color:#111">${titulo}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">${texto}</p>
<a href="${SITE_URL}" style="display:inline-block;background:#111;color:#F4EFE6;padding:14px 24px;text-decoration:none;font-size:12px;letter-spacing:.14em;text-transform:uppercase">Voltar ao site</a>
</div></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );

/** "Cancelar inscrição" de um clique do Gmail/Outlook (cabeçalho List-Unsubscribe-Post). */
export async function POST(req: NextRequest) {
  const u = req.nextUrl.searchParams.get('u') ?? '';
  const t = req.nextUrl.searchParams.get('t') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(u) || !assinaturaValida(u, t)) return new Response(null, { status: 400 });
  try {
    await descadastrar(u);
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get('u') ?? '';
  const t = req.nextUrl.searchParams.get('t') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(u) || !assinaturaValida(u, t)) {
    return pagina('Link inválido', 'Este link não é válido. Se quiser parar de receber lembretes, responda qualquer e-mail nosso.', 400);
  }
  try {
    await descadastrar(u);
  } catch (e) {
    console.error('[lembretes] descadastro falhou:', e instanceof Error ? e.message : e);
    return pagina('Não deu certo', 'Tente de novo em alguns minutos.', 500);
  }
  return pagina('Pronto', 'Você não vai mais receber lembretes de sacola nem de novidades. Os e-mails dos seus pedidos (confirmação, nota fiscal e rastreio) continuam chegando normalmente.');
}
