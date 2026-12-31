import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

/**
 * Server-side guard for Server Components and Server Actions.
 *
 * - Uses `getUser()` (NOT `getSession()` — `getSession` is unsafe per Supabase guidance,
 *   it doesn't re-validate the JWT against the auth server).
 * - Confirms presence in `admins` table (defense in depth, even with the
 *   `is_admin` JWT claim from `custom_access_token_hook`).
 * - Redirects to `/admin/login` on failure.
 *
 * Returns the authenticated user + the cookie-bound supabase client (so
 * callers don't need to instantiate it again).
 *
 * Note: `redirect()` throws `NEXT_REDIRECT`. Don't wrap calls to this helper
 * in try/catch — let it propagate.
 */
export const requireAdmin = cache(requireAdminSemCache);

/*
 * `cache` (React) faz o layout do painel e a página da mesma requisição
 * dividirem UMA conferência. Antes cada troca de aba fazia getUser + consulta
 * em `admins` duas vezes seguidas — quatro idas ao Supabase antes de começar
 * a buscar os dados da página.
 */
async function requireAdminSemCache() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  // Sem resposta do Supabase não quer dizer sem login: a tela de erro do painel
  // oferece tentar de novo, em vez de pedir a senha.
  if (userError && isAuthRetryableFetchError(userError)) throw new Error('Supabase sem resposta');

  if (userError || !user) {
    redirect('/admin/login');
  }

  const { data: admin } = await supabase
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!admin) {
    redirect('/admin/login?error=unauthorized');
  }

  return { user, supabase };
}

/** Sem redirecionar: diz se quem está logado é administrador. */
export async function ehAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  return !!data;
}
