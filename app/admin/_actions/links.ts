'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/require-admin';
import { whatsDaCliente } from '@/lib/admin/pedidos';
import { lerLink, novoCodigo, salvarLink, urlDoLink } from '@/lib/checkout/links';
import {
  DIAS_DO_LINK,
  mensagemDoLink,
  novoLinkSchema,
  PREFIXO_AVULSA,
  type ItemDoLink,
  type LinkPagamento,
  type NovoLink,
} from '@/lib/checkout/links-tipos';
import { mercadoPagoConfigurado } from '@/lib/checkout/mercadopago';
import { formatarTelefone } from '@/lib/contas/regras';
import { cardCoverImage } from '@/lib/product-images';
import { listCategories } from '@/lib/queries/categories';
import { listProductsForCheckout } from '@/lib/queries/products';

export type LinkCriado = { ref: string; url: string; mensagem: string; whats: string };
export type RespostaLink = { ok: true; link: LinkCriado } | { ok: false; erro: string };

/** O WhatsApp da cliente já com a mensagem; sem telefone, ele pergunta pra quem mandar. */
const whatsDoLink = (l: LinkPagamento, mensagem: string) =>
  whatsDaCliente(l.telefone, mensagem) ?? `https://wa.me/?text=${encodeURIComponent(mensagem)}`;

/** Cria o link de pagamento com as peças e os preços combinados. */
export async function criarLink(entrada: NovoLink): Promise<RespostaLink> {
  await requireAdmin();
  if (!mercadoPagoConfigurado()) {
    return { ok: false, erro: 'O Mercado Pago ainda não está configurado (falta MERCADOPAGO_ACCESS_TOKEN nas variáveis da Hostinger).' };
  }
  const p = novoLinkSchema.safeParse(entrada);
  if (!p.success) return { ok: false, erro: p.error.issues[0]?.message ?? 'Confira os dados do link.' };
  const d = p.data;

  try {
    const ids = [...new Set(d.itens.map((i) => i.productId).filter((x): x is string => x !== null))];
    const [produtos, categorias] = await Promise.all([
      listProductsForCheckout(ids).then((l) => new Map(l.map((x) => [x.id, x]))),
      listCategories().then((l) => new Set(l.map((c) => c.id))),
    ]);
    const itens: ItemDoLink[] = [];
    for (const i of d.itens) {
      const preco = Math.round(i.preco * 100) / 100;
      if (!i.productId) {
        if (i.nome.length < 2) return { ok: false, erro: 'Dê um nome para a peça que não está no site.' };
        if (!i.categoriaId || !categorias.has(i.categoriaId)) {
          return { ok: false, erro: `Escolha a categoria de "${i.nome}": ela define o código da nota fiscal.` };
        }
        // " · " separa nome, cor e tamanho no título do pagamento.
        const nome = i.nome.replace(/\s*·\s*/g, ' - ');
        itens.push({ id: `${PREFIXO_AVULSA}${i.categoriaId}`, nome, cor: null, tamanho: null, qty: i.qty, preco, imagem: null });
        continue;
      }
      const prod = produtos.get(i.productId);
      if (!prod) return { ok: false, erro: 'Uma das peças saiu do site. Atualize a página e escolha de novo.' };
      const cor = i.cor ? (prod.colors.find((c) => c.name === i.cor) ?? null) : null;
      if (i.cor && !cor) return { ok: false, erro: `A cor ${i.cor} não existe mais em "${prod.name}".` };
      const tamanhos = prod.sizes ?? [];
      const foto = cardCoverImage(prod, cor) ?? prod.images[0] ?? null;
      itens.push({
        id: prod.id,
        nome: prod.name.replace(/\s+/g, ' ').trim(),
        cor: cor?.name ?? null,
        tamanho: i.tamanho && tamanhos.includes(i.tamanho) ? i.tamanho : tamanhos.length === 1 ? tamanhos[0]! : null,
        qty: i.qty,
        preco,
        imagem: foto?.storage_path ?? null,
      });
    }

    const agora = Date.now();
    const link: LinkPagamento = {
      ref: novoCodigo(),
      criadoEm: new Date(agora).toISOString(),
      venceEm: new Date(agora + DIAS_DO_LINK * 24 * 60 * 60 * 1000).toISOString(),
      nome: d.nome,
      telefone: formatarTelefone(d.telefone),
      itens,
      entrega: d.entrega,
      frete: d.entrega === 'envio' ? Math.round(d.frete * 100) / 100 : 0,
    };
    await salvarLink(link);
    revalidatePath('/admin/links');
    const url = urlDoLink(link.ref);
    const mensagem = mensagemDoLink(link, url);
    return { ok: true, link: { ref: link.ref, url, mensagem, whats: whatsDoLink(link, mensagem) } };
  } catch (e) {
    console.error('[admin/links] criar falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos criar o link agora. Tente de novo em instantes.' };
  }
}

/** Cancela um link que ainda não foi pago: a página dele deixa de aceitar pagamento. */
export async function cancelarLink(ref: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  await requireAdmin();
  try {
    const link = await lerLink(ref);
    if (!link) return { ok: false, erro: 'Link não encontrado.' };
    await salvarLink({ ...link, canceladoEm: new Date().toISOString() });
  } catch (e) {
    console.error('[admin/links] cancelar falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos cancelar agora. Tente de novo.' };
  }
  revalidatePath('/admin/links');
  return { ok: true };
}
