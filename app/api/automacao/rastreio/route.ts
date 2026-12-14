import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { rodarChecagem } from '@/lib/automacao/checagem';

/**
 * Checagem automática dos pedidos. O próprio site roda de hora em hora
 * (instrumentation.ts); esta rota é a reserva, chamada pelo GitHub Actions
 * (.github/workflows/pedidos.yml) com `Authorization: Bearer $CRON_SECRET`.
 *
 * Atualiza rastreio/postagem/entrega dos pedidos enviados (e manda os
 * e-mails de atualização) e tenta de novo nota/etiqueta que tinham falhado.
 * Também manda o resumo do dia (a partir das 20h) e o da semana (segunda,
 * a partir das 8h), no celular e por e-mail, os lembretes de sacola e o
 * e-mail de novidades quando uma bolsa nova entra no ar.
 * É seguro chamar quantas vezes for: cada passo e cada e-mail roda uma vez.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function autorizado(req: NextRequest): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || segredo.length < 16) return false;
  const a = Buffer.from(req.headers.get('authorization') ?? '');
  const b = Buffer.from(`Bearer ${segredo}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ ok: false, erro: 'CRON_SECRET não configurado' }, { status: 503 });
  if (!autorizado(req)) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await rodarChecagem('github')) });
  } catch (e) {
    console.error('[checagem] falhou:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
