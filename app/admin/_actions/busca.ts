'use server';

import { requireAdmin } from '@/lib/auth/require-admin';
import { listarClientes } from '@/lib/admin/clientes';
import { FILA_POR_ID, quemComprou } from '@/lib/admin/painel';
import { carregarPedidos, combina } from '@/lib/admin/pedidos';
import { dinheiro } from '@/lib/format';

export type Achado = { tipo: 'pedido' | 'produto' | 'cliente'; id: string; titulo: string; texto: string; href: string; foto?: string | null };

/** A busca do topo: pedidos, produtos e clientes de uma vez. */
export async function buscarNoPainel(termo: string): Promise<Achado[]> {
  const { supabase } = await requireAdmin();
  const q = termo.trim().slice(0, 80);
  if (q.length < 2) return [];
  const digitos = q.replace(/\D/g, '');
  const contem = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const [pedidos, produtos, clientes] = await Promise.all([
    carregarPedidos().then((r) => r.pedidos.filter((p) => combina(p, q)).slice(0, 6)),
    supabase
      .from('products')
      .select('id, name, active, price_retail, images:product_images(storage_path, sort_order)')
      .ilike('name', contem)
      .order('sort_order')
      .limit(6)
      .then(({ data }) => data ?? []),
    listarClientes()
      .then((lista) =>
        lista
          .filter(
            (c) =>
              [c.email, c.nome, c.empresa, c.cidade].some((x) => x.toLowerCase().includes(q.toLowerCase())) ||
              (digitos.length >= 4 && [c.cnpj, c.telefone].some((x) => x.replace(/\D/g, '').includes(digitos))),
          )
          .slice(0, 4),
      )
      .catch(() => []),
  ]);

  return [
    ...pedidos.map((p): Achado => ({ tipo: 'pedido', id: p.ref, titulo: quemComprou(p), texto: `${p.ref} · ${FILA_POR_ID[p.fila].selo} · ${dinheiro(p.pagamento.transaction_amount)}`, href: `/admin/pedidos/${p.ref}` })),
    ...produtos.map((p): Achado => ({
      tipo: 'produto',
      id: p.id,
      titulo: p.name,
      texto: `${dinheiro(Number(p.price_retail))}${p.active ? '' : ' · fora do site'}`,
      href: `/admin/produtos/${p.id}`,
      foto: [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path ?? null,
    })),
    ...clientes.map((c): Achado => ({ tipo: 'cliente', id: c.id, titulo: c.empresa || c.nome || c.email, texto: [c.email, c.cidade && `${c.cidade}/${c.uf}`].filter(Boolean).join(' · '), href: `/admin/clientes?q=${encodeURIComponent(c.email)}` })),
  ];
}
