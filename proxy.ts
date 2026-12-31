import { NextResponse, type NextRequest } from 'next/server';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { createMiddlewareClient } from '@/lib/supabase/middleware';
import { temSessao } from '@/lib/supabase/cookies';
import { isAdminClaim } from '@/lib/auth/is-admin-claim';

/** Páginas da loja que leem a conta da cliente. */
const DA_CLIENTE = /^\/(conta|finalizar|pedido|pagar)(\/|$)/;

/**
 * Admin gate for /admin/*.
 *
 * Strategy:
 *   1. Bypass `/admin/login` so the login page itself is reachable (and we
 *      avoid redirect loops).
 *   2. Use `getClaims()` (JWT-only — zero DB roundtrip) to read the session
 *      and the `is_admin` claim injected by `custom_access_token_hook`.
 *   3. No session  → redirect to `/admin/login?next=<encoded original path>`.
 *   4. Session but not admin → redirect to `/admin/login?error=unauthorized`.
 *   5. Admin → return `resposta()` from `createMiddlewareClient`, read AFTER
 *      the Supabase call: it carries the refreshed auth cookies back to the
 *      browser. Redirects go through `redirecionar()` for the same reason.
 *
 * Runs on the Node.js runtime (Next 16 `proxy` does not support `edge`).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Contas de cliente: aqui só renova a sessão (o token vence a cada hora e
  // páginas não conseguem gravar cookie). Quem decide o acesso são as
  // próprias páginas e ações, conferindo no Supabase.
  if (DA_CLIENTE.test(pathname)) {
    // Quem não tem conta aberta passa direto, sem esperar nada.
    if (!temSessao(request.cookies.getAll())) return NextResponse.next();
    const { supabase, resposta } = createMiddlewareClient(request);
    await supabase.auth.getClaims();
    const r = resposta();
    r.headers.set('Cache-Control', 'private, no-store');
    return r;
  }

  // Bypass /admin/login itself to avoid redirect loops.
  // This must come BEFORE creating the supabase client to skip wasted work.
  if (pathname === '/admin/login') {
    return NextResponse.next();
  }

  const { supabase, resposta, redirecionar } = createMiddlewareClient(request);

  // getClaims() is JWT-only (zero DB roundtrip) — relies on the
  // custom_access_token_hook injecting `is_admin` at login time.
  const { data, error } = await supabase.auth.getClaims();

  // Supabase fora do ar por um instante não é "sem sessão": deixa passar, e a
  // página (que confere tudo de novo) avisa e oferece tentar outra vez.
  if (error && isAuthRetryableFetchError(error)) return resposta();

  // No session → redirect to login with `next` preserved.
  if (error || !data?.claims) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return redirecionar(url);
  }

  // Has session but not admin → redirect with error code.
  if (!isAdminClaim(data.claims as Record<string, unknown>)) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = '?error=unauthorized';
    return redirecionar(url);
  }

  return resposta();
}

export const config = {
  matcher: ['/admin/:path*', '/conta/:path*', '/finalizar', '/pedido/:path*', '/pagar/:path*'],
};
