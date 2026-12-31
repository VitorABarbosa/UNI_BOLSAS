import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { COOKIE_DA_SESSAO } from '@/lib/supabase/cookies';
import type { Database } from '@/types/db';

/**
 * Supabase client for Server Components and Server Actions.
 * `cookies()` is async in Next 15+; await before reading.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: COOKIE_DA_SESSAO,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll is a no-op when called from a Server Component;
            // proxy refreshes the session on the next request.
          }
        },
      },
    },
  );
}
