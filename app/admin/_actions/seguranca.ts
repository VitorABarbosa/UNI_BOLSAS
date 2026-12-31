'use server';

import { requireAdmin } from '@/lib/auth/require-admin';
import { dentroDoLimite } from '@/lib/contas/limite';
import { senhaSchema } from '@/lib/contas/regras';
import { supabaseSemSessao } from '@/lib/contas/sessao';

export type RespostaSeguranca = { ok: boolean; texto: string };

/** Troca a senha do painel e encerra os outros aparelhos. */
export async function trocarSenhaDoPainel(_: RespostaSeguranca | null, fd: FormData): Promise<RespostaSeguranca> {
  const { user, supabase } = await requireAdmin();
  if (!dentroDoLimite(`painel-senha:${user.id}`, 5, 15 * 60 * 1000)) return { ok: false, texto: 'Muitas tentativas seguidas. Espere 15 minutos.' };
  const [atual, nova, repetir] = ['atual', 'nova', 'repetir'].map((k) => String(fd.get(k) ?? ''));
  const p = senhaSchema.safeParse(nova);
  if (!p.success) return { ok: false, texto: `${p.error.issues[0]!.message}.` };
  if (nova !== repetir) return { ok: false, texto: 'As duas senhas novas não são iguais.' };

  // Confere a senha atual sem mexer na sessão deste aparelho. A troca usa esse
  // acesso recém-feito: o Supabase pode recusar troca com sessão de dias atrás.
  const avulso = supabaseSemSessao();
  const { error: errada } = await avulso.auth.signInWithPassword({ email: user.email!, password: atual! });
  if (errada) {
    // Só "credenciais inválidas" quer dizer senha errada; o resto é o Supabase fora do ar ou no limite.
    if (errada.code === 'invalid_credentials') return { ok: false, texto: 'A senha atual não confere.' };
    console.error('[painel] conferir senha:', errada.code, errada.message);
    return { ok: false, texto: 'Não foi possível conferir a senha agora. Tente de novo em alguns minutos.' };
  }

  const { error } = await avulso.auth.updateUser({ password: nova });
  if (error) {
    await avulso.auth.signOut({ scope: 'local' });
    if (error.code === 'same_password') return { ok: false, texto: 'A senha nova é igual à atual.' };
    if (error.code === 'weak_password') return { ok: false, texto: 'Escolha uma senha mais forte.' };
    console.error('[painel] trocar senha:', error.code, error.message);
    return { ok: false, texto: 'Não foi possível trocar agora. Tente de novo em instantes.' };
  }
  await supabase.auth.signOut({ scope: 'others' });
  return { ok: true, texto: 'Senha trocada. Os outros aparelhos precisam entrar de novo.' };
}

/** Encerra a sessão em todos os aparelhos, menos neste. */
export async function sairDosOutrosAparelhos(): Promise<RespostaSeguranca> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  return error ? { ok: false, texto: 'Não deu certo agora. Tente de novo.' } : { ok: true, texto: 'Pronto: só este aparelho continua conectado.' };
}
