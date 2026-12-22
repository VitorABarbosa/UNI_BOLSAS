/**
 * Bolas de Natal penduradas no topo da home (celular): uma por categoria, com
 * uma peça da loja dentro. `slug` é o da categoria no painel. Categoria sem
 * peça à venda não aparece. Cabem três lado a lado.
 */
export const ENFEITES = [
  { slug: 'bolsas', foto: '/natal/bolsas.webp' },
  { slug: 'mochilas', foto: '/natal/mochilas.webp' },
  { slug: 'esportivas', foto: '/natal/esportivas.webp' },
] as const;
