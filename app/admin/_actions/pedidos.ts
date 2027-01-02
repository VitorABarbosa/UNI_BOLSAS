'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/require-admin';
import { pagamentosDoPedido } from '@/lib/checkout/mercadopago';
import { REF_PEDIDO } from '@/lib/checkout/tipos';
import { cancelarNota, cancelarPedido, comprarEtiquetaCom, corrigirInscricao, lerEstado, marcarEntregue, marcarEnviado, marcarProntoParaRetirar, marcarRetirado, processarPedido } from '@/lib/automacao/pedido';
import { linkDeImpressao } from '@/lib/automacao/etiqueta';
import { precosPorCaixa, type PrecosDeCaixa } from '@/lib/automacao/caixa-envio';
import { CAIXAS, type Volume } from '@/lib/frete/caixas';
import { ieSchema } from '@/lib/contas/regras';

export type RespostaAdmin = { ok: true; url?: string } | { ok: false; erro: string };

/** Roda de novo os passos que faltaram (nota e/ou etiqueta). */
export async function tentarDeNovo(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
  if (!pago) return { ok: false, erro: 'Este pedido não tem pagamento aprovado.' };
  const e = await processarPedido(pago);
  revalidatePath('/admin/pedidos', 'layout');
  return e?.erro ? { ok: false, erro: e.erro.mensagem } : { ok: true };
}

/**
 * Inscrição Estadual da empresa que comprou, quando a SEFAZ recusou a nota:
 * guarda no pedido, emite a nota e compra a etiqueta.
 */
export async function salvarInscricao(ref: string, valor: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const ie = ieSchema.safeParse(String(valor ?? ''));
  if (!ie.success || !ie.data) return { ok: false, erro: 'Digite a Inscrição Estadual, só os números (de 8 a 14).' };
  try {
    const e = await corrigirInscricao(ref, ie.data);
    revalidatePath('/admin/pedidos', 'layout');
    return e.erro ? { ok: false, erro: e.erro.mensagem } : { ok: true };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
}

/** O que a loja digitou no quadro da etiqueta. */
const caixaSchema = z.object({
  peso: z.number().min(0.05).max(100),
  medidas: z
    .object({ comprimento: z.number().min(1).max(200), largura: z.number().min(1).max(200), altura: z.number().min(0.5).max(200) })
    .optional(),
});
const CAIXA_INVALIDA = 'Confira o peso (em kg) e as medidas (em cm) da caixa.';

/** Quanto custa a etiqueta em cada caixa, com o peso informado. Só consulta. */
export async function verPrecosDaCaixa(ref: string, entrada: unknown): Promise<{ ok: true; precos: PrecosDeCaixa } | { ok: false; erro: string }> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const c = caixaSchema.safeParse(entrada);
  if (!c.success) return { ok: false, erro: CAIXA_INVALIDA };
  try {
    const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
    if (!pago) return { ok: false, erro: 'Este pedido não tem pagamento aprovado.' };
    return { ok: true, precos: await precosPorCaixa(pago, await lerEstado(ref), c.data) };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
}

/** Compra com as caixas que o site calculou, quando é mais de uma. */
export async function comprarEtiquetasDoSite(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  return comprar(ref);
}

/** Compra a etiqueta com a caixa escolhida e devolve o link para imprimir. */
export async function comprarEtiqueta(ref: string, entrada: unknown): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const c = caixaSchema.safeParse(entrada);
  if (!c.success || !c.data.medidas) return { ok: false, erro: CAIXA_INVALIDA };
  const { peso, medidas: d } = c.data;
  const nome = CAIXAS.find((x) => x.comprimento === d.comprimento && x.largura === d.largura && x.altura === d.altura)?.nome;
  return comprar(ref, { caixa: nome ?? `${d.comprimento}×${d.largura}×${d.altura}`, ...d, peso });
}

async function comprar(ref: string, caixa?: Volume): Promise<RespostaAdmin> {
  try {
    const e = await comprarEtiquetaCom(ref, caixa);
    revalidatePath('/admin/pedidos', 'layout');
    if (e.erro) return { ok: false, erro: e.erro.mensagem };
    if (!e.etiqueta) return { ok: false, erro: 'A etiqueta não saiu. Tente de novo em instantes.' };
    // Comprada: se só o PDF falhar, o botão "Imprimir etiqueta" resolve.
    return { ok: true, url: await linkDeImpressao(e.etiqueta.envios).catch(() => undefined) };
  } catch (err) {
    revalidatePath('/admin/pedidos', 'layout');
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
}

/** Link do PDF da etiqueta (o Melhor Envio gera um link novo a cada pedido). */
export async function imprimirEtiqueta(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const e = await lerEstado(ref);
  if (!e?.etiqueta?.envios.length) return { ok: false, erro: 'A etiqueta ainda não foi gerada.' };
  try {
    return { ok: true, url: await linkDeImpressao(e.etiqueta.envios) };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Falha ao gerar o PDF.' };
  }
}

/** Várias etiquetas num PDF só, na ordem em que foram marcadas. */
export async function imprimirEtiquetas(refs: string[]): Promise<RespostaAdmin> {
  await requireAdmin();
  const validos = [...new Set(refs)].filter((r) => REF_PEDIDO.test(r)).slice(0, 100);
  const estados = await Promise.all(validos.map((r) => lerEstado(r).catch(() => null)));
  const envios = estados.flatMap((e) => e?.etiqueta?.envios ?? []);
  if (envios.length === 0) return { ok: false, erro: 'Nenhum desses pedidos tem etiqueta pronta.' };
  try {
    return { ok: true, url: await linkDeImpressao(envios) };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Falha ao gerar o PDF.' };
  }
}

/** Retirada: avisa a cliente (e-mail) que o pedido está separado. */
export async function avisarPronto(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  try {
    await marcarProntoParaRetirar(ref);
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
  revalidatePath('/admin/pedidos', 'layout');
  return { ok: true };
}

/** Retirada: a cliente buscou as peças. */
export async function confirmarRetirada(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  try {
    await marcarRetirado(ref);
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
  revalidatePath('/admin/pedidos', 'layout');
  return { ok: true };
}

/** Envio por fora da automação: informa o código e avisa a cliente. */
export async function informarEnvio(ref: string, codigos: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const lista = String(codigos ?? '')
    .split(/[\s,;]+/)
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  if (lista.length === 0 || lista.some((c) => !/^[A-Z0-9-]{6,40}$/.test(c))) {
    return { ok: false, erro: 'Digite o código de rastreio (só letras e números).' };
  }
  try {
    await marcarEnviado(ref, lista);
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
  revalidatePath('/admin/pedidos', 'layout');
  return { ok: true };
}

/** A loja confirma a entrega. */
export async function confirmarEntrega(ref: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  try {
    await marcarEntregue(ref);
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
  revalidatePath('/admin/pedidos', 'layout');
  return { ok: true };
}

/** Cancela a nota fiscal do pedido. */
export async function cancelarNotaDoPedido(ref: string, justificativa: string): Promise<RespostaAdmin> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const j = String(justificativa ?? '').trim();
  if (j.length < 15 || j.length > 255) return { ok: false, erro: 'Escreva o motivo do cancelamento (de 15 a 255 letras).' };
  try {
    await cancelarNota(ref, j);
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
  revalidatePath('/admin/pedidos', 'layout');
  return { ok: true };
}

export type RespostaCancelamento = { ok: true; avisos: string[] } | { ok: false; erro: string };

/** Cancela o pedido: devolve o dinheiro, cancela a nota e avisa a cliente. */
export async function cancelarPedidoAdmin(ref: string, motivo: string): Promise<RespostaCancelamento> {
  await requireAdmin();
  if (!REF_PEDIDO.test(ref)) return { ok: false, erro: 'Pedido inválido.' };
  const m = String(motivo ?? '').trim();
  if (m.length < 5 || m.length > 200) return { ok: false, erro: 'Escreva o motivo (vai no e-mail para a cliente).' };
  try {
    const { avisos } = await cancelarPedido(ref, m);
    revalidatePath('/admin/pedidos', 'layout');
    return { ok: true, avisos };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : 'Não deu certo.' };
  }
}
