/**
 * Cor esgotada (marcada no painel): a bolsa segue no site, mas essa cor não
 * pode ir pra sacola. `esgotadas` vem preenchido pelas consultas de produto.
 */
type ComEsgotadas = { esgotadas?: string[] | null; colors: { id: string }[] };

export function corEsgotada(p: { esgotadas?: string[] | null }, cor: { id?: string } | null | undefined): boolean {
  return Boolean(cor?.id && p.esgotadas?.includes(cor.id));
}

/** Todas as cores esgotadas: a bolsa inteira está sem estoque. */
export function todasEsgotadas(p: ComEsgotadas): boolean {
  return p.colors.length > 0 && p.colors.every((c) => p.esgotadas?.includes(c.id));
}
