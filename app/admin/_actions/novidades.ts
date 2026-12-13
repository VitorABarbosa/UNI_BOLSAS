'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/require-admin';
import { enviarEmail } from '@/lib/contas/email';
import { enviarNovidadesAgora, previaNovidades, pularNovidades } from '@/lib/automacao/novidades-email';

const idsSchema = z.array(z.string().uuid()).min(1).max(30);

type Resultado = { ok: boolean; texto: string };

export async function enviarNovidades(ids: string[]): Promise<Resultado> {
  await requireAdmin();
  const p = idsSchema.safeParse(ids);
  if (!p.success) return { ok: false, texto: 'Escolha pelo menos uma peça.' };
  try {
    const r = await enviarNovidadesAgora(p.data);
    revalidatePath('/admin/clientes');
    if (r.enviados === 0 && !r.restam) return { ok: false, texto: 'Nenhum e-mail saiu. Confira se as peças têm foto e se o Resend está ligado.' };
    return {
      ok: true,
      texto: r.restam
        ? `${r.enviados} e-mails enviados. O resto sai sozinho na próxima checagem.`
        : `Pronto: ${r.enviados} ${r.enviados === 1 ? 'e-mail enviado' : 'e-mails enviados'}.`,
    };
  } catch (e) {
    console.error('[novidades] enviar agora:', e instanceof Error ? e.message : e);
    return { ok: false, texto: 'Não deu para enviar agora. Tente de novo em instantes.' };
  }
}

export async function testarNovidades(ids: string[]): Promise<Resultado> {
  const { user } = await requireAdmin();
  const p = idsSchema.safeParse(ids);
  if (!p.success || !user.email) return { ok: false, texto: 'Escolha pelo menos uma peça.' };
  const email = await previaNovidades(p.data);
  if (!email) return { ok: false, texto: 'As peças escolhidas não têm foto ainda.' };
  const ok = await enviarEmail({ ...email, para: user.email, assunto: `[TESTE] ${email.assunto}` });
  return ok ? { ok: true, texto: `Teste enviado para ${user.email}. É só pra você: nenhuma cliente recebeu.` } : { ok: false, texto: 'O teste não saiu. Confira o Resend em Integrações.' };
}

export async function naoAvisarNovidades(ids: string[]): Promise<Resultado> {
  await requireAdmin();
  const p = idsSchema.safeParse(ids);
  if (!p.success) return { ok: false, texto: 'Escolha pelo menos uma peça.' };
  await pularNovidades(p.data);
  revalidatePath('/admin/clientes');
  return { ok: true, texto: 'Essas peças não vão mais no e-mail de novidades.' };
}
