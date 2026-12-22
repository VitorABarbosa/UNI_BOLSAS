import Image from 'next/image';
import type { CategoryOption } from '@/components/public/home/Catalog/CategoryFilter';
import { ENFEITES } from '@/lib/content/enfeites';
import { todasEsgotadas } from '@/lib/esgotadas';
import { formatPriceBRL } from '@/lib/format';
import { productPrice } from '@/lib/product-price';
import type { ProductWithRelations } from '@/lib/queries/products';

/**
 * Primeira tela do celular no Natal: a guirlanda passa pela borda de baixo do
 * filme e segura três bolas, uma por categoria. Tocar numa delas abre o
 * catálogo já filtrado.
 *
 * Só no celular (o CSS esconde acima de 768px) e só no Natal: no dia 27 volta
 * o título de sempre, em Featured.
 */
export function TopoNatal({
  products,
  categories,
  onCategoria,
}: {
  products: ProductWithRelations[];
  categories: CategoryOption[];
  onCategoria: (slug: string) => void;
}) {
  const bolas = ENFEITES.flatMap((e) => {
    const categoria = categories.find((c) => c.id === e.slug);
    const temPeca = products.some((p) => p.category?.slug === e.slug);
    return categoria && temPeca ? [{ ...e, label: categoria.label }] : [];
  });
  // Peça esgotada não puxa o "a partir de": o preço precisa existir pra comprar.
  const precos = products
    .filter((p) => !todasEsgotadas(p))
    .map((p) => productPrice(p).current)
    .filter((v) => v > 0);

  return (
    <section className="uni-topo-natal" aria-labelledby="uni-topo-natal-h">
      <div className="uni-guirlanda" aria-hidden="true">
        <span /><span /><span /><span /><span /><span />
      </div>
      {bolas.length > 0 && (
        <ul className="uni-enfeites" aria-label="Categorias">
          {bolas.map((b) => (
            <li key={b.slug}>
              <a href="#catalogo-lista" className="uni-enfeite" onClick={() => onCategoria(b.slug)}>
                <span className="uni-enfeite-fio">
                  <span className="uni-enfeite-bola">
                    <Image src={b.foto} alt="" width={130} height={130} loading="eager" />
                  </span>
                </span>
                {b.label}
              </a>
            </li>
          ))}
        </ul>
      )}
      <h2 className="uni-topo-natal-h" id="uni-topo-natal-h">
        Presentes que <em>encantam</em>
      </h2>
      {precos.length > 0 && (
        <p className="uni-topo-natal-p">
          Preço de atacado, a partir de <strong>{formatPriceBRL(Math.min(...precos))}</strong>
        </p>
      )}
      <a href="#catalogo" className="uni-topo-natal-cta">
        Ver presentes
      </a>
    </section>
  );
}
