'use server';

import { z } from 'zod';
import { clienteAtual } from '@/lib/contas/sessao';
import { contasLiberadas } from '@/lib/contas/acesso';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { cardCoverImage } from '@/lib/product-images';
import { productPrice } from '@/lib/product-price';
import { listProductsForCheckout } from '@/lib/queries/products';

const favoritoSchema = z.object({
  productId: z.string().uuid(),
  slug: z.string().max(200),
  name: z.string().max(300),
  image: z.string().max(500).nullable(),
  addedAt: z.string().max(40),
});
const listaSchema = z.array(favoritoSchema).max(200);
export type FavoritoGuardado = z.infer<typeof favoritoSchema>;

const caminho = (id: string) => `favoritos/${id}.json`;

/** Favoritos de quem está logada, pra juntar com os do aparelho (null: ninguém logada). */
export async function favoritosDaConta(): Promise<FavoritoGuardado[] | null> {
  if (!(await contasLiberadas())) return null;
  const cliente = await clienteAtual();
  if (!cliente) return null;
  const salvo = await lerJson<{ itens: FavoritoGuardado[] }>(caminho(cliente.id)).catch(() => null);
  const p = listaSchema.safeParse(salvo?.itens ?? []);
  return p.success ? p.data : [];
}

/** Guarda a lista inteira (a do aparelho, já juntada com a da conta). */
export async function guardarFavoritos(itens: unknown): Promise<void> {
  if (!(await contasLiberadas())) return;
  const cliente = await clienteAtual();
  if (!cliente) return;
  const p = listaSchema.safeParse(itens);
  if (!p.success) return;
  try {
    await gravarJson(caminho(cliente.id), { clienteId: cliente.id, itens: p.data, atualizadoEm: new Date().toISOString() });
  } catch (e) {
    console.error('[favoritos] não guardei:', e instanceof Error ? e.message : e);
  }
}

export type PecaFavorita = { id: string; slug: string; nome: string; foto: string | null; preco: string; de: string | null };

/** Preço e foto de agora das favoritas (as que saíram do ar não voltam). */
export async function pecasFavoritas(ids: unknown): Promise<PecaFavorita[]> {
  const p = z.array(z.string().uuid()).max(200).safeParse(ids);
  if (!p.success || p.data.length === 0) return [];
  const produtos = await listProductsForCheckout(p.data);
  return produtos.map((x) => {
    const preco = productPrice(x);
    return { id: x.id, slug: x.slug, nome: x.name, foto: cardCoverImage(x, x.colors[0] ?? null)?.storage_path ?? null, preco: preco.currentLabel, de: preco.originalLabel };
  });
}
