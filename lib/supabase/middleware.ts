import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_DA_SESSAO } from '@/lib/supabase/cookies';
import type { Database } from '@/types/db';

/**
 * Cliente do Supabase para o `proxy.ts`: é aqui que a sessão vencida (o token
 * dura uma hora) é renovada e o cookie novo volta para o navegador.
 *
 * ATENÇÃO: peça a resposta com `resposta()` DEPOIS de falar com o Supabase, e
 * nunca guarde a de antes. Renovar cria uma resposta nova, com o cookie novo.
 * Quem devolvia a antiga deixava o navegador com um token já gasto, e a pessoa
 * caía no login a cada hora.
 */
export function createMiddlewareClient(request: NextRequest) {
  let atual = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: COOKIE_DA_SESSAO,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(novos, cabecalhos) {
          // Na requisição: a página desta mesma visita já enxerga a sessão nova.
          novos.forEach(({ name, value }) => request.cookies.set(name, value));
          atual = NextResponse.next({ request });
          // Na resposta: o navegador guarda a sessão nova.
          novos.forEach(({ name, value, options }) => atual.cookies.set(name, value, options));
          Object.entries(cabecalhos ?? {}).forEach(([k, v]) => atual.headers.set(k, v));
        },
      },
    },
  );

  return {
    supabase,
    resposta: () => atual,
    /** Redireciona levando junto o cookie renovado (ou apagado). */
    redirecionar(url: URL) {
      const r = NextResponse.redirect(url);
      atual.cookies.getAll().forEach((c) => r.cookies.set(c));
      r.headers.set('Cache-Control', 'private, no-store');
      return r;
    },
  };
}
