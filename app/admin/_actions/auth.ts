'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { destinoDoPainel } from '@/lib/auth/destino';
import { dentroDoLimite, ipDaRequisicao, zerarLimite } from '@/lib/contas/limite';

const SignInSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha obrigatória'),
  next: z.string().optional(),
});

export type SignInInput = z.input<typeof SignInSchema>;

type ActionResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function signInAction(input: SignInInput): Promise<ActionResult> {
  const parsed = SignInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Dados inválidos',
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  // Freio contra chute de senha: 8 por aparelho e 40 por e-mail (mais folgado,
  // para ninguém de fora conseguir trancar a dona do lado de fora).
  const chaves = [`painel:${await ipDaRequisicao()}`, `painel:${parsed.data.email.toLowerCase()}`];
  const livre = [8, 40].map((max, i) => dentroDoLimite(chaves[i]!, max, 15 * 60 * 1000)).every(Boolean);
  if (!livre) return { ok: false, error: 'Muitas tentativas seguidas. Espere 15 minutos e tente de novo.' };

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error && isAuthRetryableFetchError(error)) {
    return { ok: false, error: 'O login não respondeu agora. Tente de novo em instantes.' };
  }

  if (error || !data.user) {
    return {
      ok: false,
      error: 'E-mail ou senha incorretos.',
      fieldErrors: { password: ['Confira o e-mail e a senha'] },
    };
  }

  const { data: admin } = await supabase
    .from('admins')
    .select('user_id')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (!admin) {
    await supabase.auth.signOut({ scope: 'local' });
    return {
      ok: false,
      error: 'Usuário não autorizado',
      fieldErrors: { email: ['esta conta não tem acesso ao admin'] },
    };
  }

  chaves.forEach(zerarLimite);
  redirect(destinoDoPainel(parsed.data.next));
}

export async function signOutAction(): Promise<void> {
  // Só neste aparelho: sair no computador não derruba o celular.
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/admin/login');
}
