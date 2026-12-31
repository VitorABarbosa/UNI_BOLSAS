/**
 * Para onde ir depois do login do painel. Só aceita endereços do próprio
 * painel: um link com `?next=https://outro-site` não leva ninguém para fora.
 */
export function destinoDoPainel(next: string | undefined): string {
  return next && /^\/admin(?:[/?]|$)/.test(next) && !next.startsWith('/admin/login') ? next : '/admin';
}
