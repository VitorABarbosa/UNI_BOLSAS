/**
 * O cookie que mantém a pessoa logada (painel e conta de cliente).
 *
 * - `httpOnly`: nenhum script da página consegue ler. Uma extensão ou um
 *   script malicioso não leva a sessão embora.
 * - `secure`: só viaja por HTTPS.
 * - `sameSite: 'lax'`: outro site não consegue agir em nome de quem está logado.
 * - `maxAge`: 400 dias, o teto dos navegadores. A cada renovação ele recomeça,
 *   então quem usa o aparelho continua dentro.
 *
 * Por ser `httpOnly`, o navegador não fala mais direto com o Supabase usando a
 * sessão: tudo passa pelo servidor (o envio de fotos usa um endereço assinado,
 * em `lib/upload.ts`).
 */
export const COOKIE_DA_SESSAO = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 400 * 24 * 60 * 60,
};

/** O nome do cookie da sessão começa sempre assim (`sb-<projeto>-auth-token`). */
export const temSessao = (cookies: { name: string }[]) => cookies.some((c) => c.name.startsWith('sb-'));
