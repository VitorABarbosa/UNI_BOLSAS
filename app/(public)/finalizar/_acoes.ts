'use server';

import { LOJA_FISICA } from '@/lib/content/store';
import { randomBytes } from 'node:crypto';
import { contasLiberadas } from '@/lib/contas/acesso';
import { clienteAtual } from '@/lib/contas/sessao';
import { dentroDoLimite, ipDaRequisicao, MINUTO } from '@/lib/contas/limite';
import { DESCONTO_PIX, FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, precoNoPix } from '@/lib/content/atacado';
import { SITE_URL } from '@/lib/seo';
import { cotarPedido } from '@/lib/checkout/cotacao';
import { conferirDestino, criarPreferencia, mercadoPagoConfigurado } from '@/lib/checkout/mercadopago';
import { registrarPedido } from '@/lib/checkout/meus-pedidos';
import { embalar, resumoCaixas, type Volume } from '@/lib/frete/caixas';
import { melhorEnvioConfigurado, prazoEmTexto, type OpcaoFrete } from '@/lib/frete/melhorenvio';
import { opcoesDoSite } from '@/lib/frete/transportadoras';
import { freteCompleto, freteCurto, selosDoFrete } from '@/lib/frete/rotulo';
import { enderecoCompleto, identidadeCompleta, soDigitos } from '@/lib/contas/regras';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { registrarEtapa } from '@/lib/analytics/etapas';
import {
  enderecoEmLinha,
  enderecoSchema,
  itensEnviadosSchema,
  type Cotacao,
  type EntregaTipo,
} from '@/lib/checkout/tipos';

/**
 * Ações do checkout. Regras que o navegador não consegue burlar:
 *  - só cliente logada e com os dados da loja preenchidos;
 *  - preço, total e disponibilidade recalculados aqui, a partir do banco;
 *  - mínimo de peças conferido aqui também;
 *  - o link de pagamento só sai do Mercado Pago (nunca montado a partir de
 *    algo que veio do navegador).
 */

export type ResultadoCotacao = { ok: true; cotacao: Cotacao } | { ok: false; erro: string };

export async function cotar(itens: unknown): Promise<ResultadoCotacao> {
  if (!(await contasLiberadas())) return { ok: false, erro: 'Compra pelo site ainda não está disponível.' };
  if (!(await clienteAtual())) return { ok: false, erro: 'Entre na sua conta para continuar.' };
  const p = itensEnviadosSchema.safeParse(itens);
  if (!p.success) return { ok: false, erro: 'Seu pedido está vazio.' };
  try {
    return { ok: true, cotacao: await cotarPedido(p.data) };
  } catch (e) {
    console.error('[checkout] cotação falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos carregar seu pedido agora. Tente de novo.' };
  }
}

export type ResultadoFrete =
  | { ok: true; opcoes: OpcaoFrete[]; caixas: string }
  | { ok: false; erro: string; semCalculo?: boolean };

/** A partir de FRETE_GRATIS_A_PARTIR em peças, a opção mais barata sai de graça. */
function comFreteGratis(opcoes: OpcaoFrete[], totalPecas: number): OpcaoFrete[] {
  if (totalPecas < FRETE_GRATIS_A_PARTIR || opcoes.length === 0) return opcoes;
  const maisBarata = opcoes.reduce((a, b) => (b.preco < a.preco ? b : a));
  return opcoes
    .map((o) => (o.id === maisBarata.id ? { ...o, preco: 0, precoOriginal: o.preco } : o))
    .sort((a, b) => a.preco - b.preco);
}

/** Volumes do pedido e as opções de frete pro CEP. Tudo recalculado aqui. */
async function freteDoPedido(cotacao: Cotacao, cep: string): Promise<{ volumes: Volume[]; opcoes: OpcaoFrete[] }> {
  const volumes = embalar(cotacao.linhas.map((l) => ({ ...l.fisico, qty: l.qty })));
  const opcoes = comFreteGratis(await opcoesDoSite({ cepDestino: cep, volumes, valorDeclarado: cotacao.total }), cotacao.total);
  return { volumes, opcoes };
}

/**
 * O Melhor Envio recusou os dados (400/422). Caixas e valor saem do nosso
 * banco, então o que está errado é o CEP: dizer isso, em vez de "tente mais
 * tarde", que não ia resolver.
 */
const cepRecusado = (e: unknown) => e instanceof Error && /respondeu (400|422)\b/.test(e.message);
const CEP_RECUSADO = 'Não achamos esse CEP. Confira os números, ou use o de uma rua próxima.';

export async function cotarEnvio(itens: unknown, cep: string): Promise<ResultadoFrete> {
  if (!(await contasLiberadas())) return { ok: false, erro: 'Compra pelo site ainda não está disponível.' };
  const cliente = await clienteAtual();
  if (!cliente) return { ok: false, erro: 'Entre na sua conta para continuar.' };
  if (!melhorEnvioConfigurado()) return { ok: false, erro: 'Cálculo de frete indisponível.', semCalculo: true };
  if (soDigitos(String(cep ?? '')).length !== 8) return { ok: false, erro: 'Digite o CEP com 8 números.' };
  if (!dentroDoLimite(`frete:${cliente.id}`, 20, 10 * MINUTO)) return { ok: false, erro: 'Muitas consultas seguidas. Espere alguns minutos.' };
  const p = itensEnviadosSchema.safeParse(itens);
  if (!p.success) return { ok: false, erro: 'Seu pedido está vazio.' };
  try {
    const cotacao = await cotarPedido(p.data);
    if (cotacao.linhas.length === 0) return { ok: false, erro: 'Seu pedido está vazio.' };
    const { volumes, opcoes } = await freteDoPedido(cotacao, cep);
    if (opcoes.length === 0) {
      return { ok: false, erro: 'Ainda não entregamos nesse CEP com este pedido. Fale com a gente no WhatsApp.', semCalculo: true };
    }
    return { ok: true, opcoes, caixas: resumoCaixas(volumes) };
  } catch (e) {
    console.error('[frete] cotação falhou:', e instanceof Error ? e.message : e);
    if (cepRecusado(e)) return { ok: false, erro: CEP_RECUSADO };
    return { ok: false, erro: 'Não conseguimos calcular o frete agora. Tente de novo em instantes ou fale com a gente no WhatsApp.', semCalculo: true };
  }
}

export type ResultadoEstimativa =
  | { ok: true; opcoes: { id: number; nome: string; preco: number; precoOriginal?: number; prazo: string; selo?: string }[] }
  | { ok: false; erro: string };

/**
 * Frete na página da bolsa e na sacola, ANTES de criar conta: quem chega pelo
 * Instagram quer saber quanto fica com o frete antes de preencher qualquer coisa. Mesmo cálculo do
 * checkout (peças e caixas lidas do banco), só que sem login — por isso o
 * freio é por IP. Devolve todas as opções, da mais barata para a mais cara.
 */
export async function estimarFrete(itens: unknown, cep: string): Promise<ResultadoEstimativa> {
  if (!(await contasLiberadas())) return { ok: false, erro: 'Frete calculado no próximo passo.' };
  if (!melhorEnvioConfigurado()) return { ok: false, erro: 'O frete é calculado no próximo passo.' };
  if (soDigitos(String(cep ?? '')).length !== 8) return { ok: false, erro: 'Digite o CEP com 8 números.' };
  const ip = await ipDaRequisicao();
  if (!dentroDoLimite(`frete-sacola:${ip}`, 40, 10 * MINUTO)) return { ok: false, erro: 'Muitas consultas seguidas. Espere alguns minutos.' };
  const p = itensEnviadosSchema.safeParse(itens);
  if (!p.success) return { ok: false, erro: 'Coloque uma peça no pedido para calcular.' };
  try {
    const cotacao = await cotarPedido(p.data);
    if (cotacao.linhas.length === 0) return { ok: false, erro: 'Coloque uma peça no pedido para calcular.' };
    const { opcoes } = await freteDoPedido(cotacao, soDigitos(cep));
    if (opcoes.length === 0) return { ok: false, erro: 'Ainda não entregamos nesse CEP. Fale com a gente no WhatsApp.' };
    const selos = selosDoFrete(opcoes);
    return {
      ok: true,
      opcoes: opcoes.map((o) => ({
        id: o.id,
        nome: freteCurto(o),
        preco: o.preco,
        precoOriginal: o.precoOriginal,
        prazo: prazoEmTexto(o),
        selo: selos.get(o.id),
      })),
    };
  } catch (e) {
    console.error('[frete] estimativa da sacola falhou:', e instanceof Error ? e.message : e);
    if (cepRecusado(e)) return { ok: false, erro: CEP_RECUSADO };
    return { ok: false, erro: 'Não conseguimos calcular agora. O frete aparece no próximo passo.' };
  }
}

export type ResultadoPagamento =
  | { ok: true; url: string }
  | { ok: false; erro: string; campos?: Record<string, string> };

export async function iniciarPagamento(entrada: {
  itens: unknown;
  entrega: EntregaTipo;
  endereco?: unknown;
  /** id do serviço do Melhor Envio escolhido (só com entrega 'envio'). */
  servicoFrete?: number;
  /** Pix (com desconto) ou cartão/boleto. */
  forma?: 'pix' | 'cartao';
}): Promise<ResultadoPagamento> {
  if (!(await contasLiberadas())) return { ok: false, erro: 'Compra pelo site ainda não está disponível.' };
  if (!mercadoPagoConfigurado()) {
    console.error('[checkout] MERCADOPAGO_ACCESS_TOKEN ausente');
    return { ok: false, erro: 'O pagamento pelo site está indisponível no momento. Fale com a gente pelo WhatsApp.' };
  }
  const cliente = await clienteAtual();
  if (!cliente) return { ok: false, erro: 'Sua sessão terminou. Entre de novo na sua conta.' };
  const perfil = cliente.perfil;
  const { nome, empresa, cnpj, telefone } = perfil;
  if (!identidadeCompleta(perfil) || !nome || !cnpj || !telefone) {
    return { ok: false, erro: 'Complete seus dados da nota fiscal antes de pagar: nome, WhatsApp e CPF ou CNPJ (com CNPJ, também a Inscrição Estadual).' };
  }
  if (!dentroDoLimite(`pagar:${cliente.id}`, 10, 10 * MINUTO)) {
    return { ok: false, erro: 'Muitas tentativas seguidas. Espere alguns minutos.' };
  }

  const itens = itensEnviadosSchema.safeParse(entrada.itens);
  if (!itens.success) return { ok: false, erro: 'Seu pedido está vazio.' };

  // Só retirada ou envio com frete calculado: não existe mais "frete a combinar".
  if (entrada.entrega !== 'retirada' && entrada.entrega !== 'envio') {
    return { ok: false, erro: 'Escolha como quer receber.' };
  }
  // Página aberta de antes, com a retirada ainda marcada.
  if (entrada.entrega === 'retirada' && !LOJA_FISICA) {
    return { ok: false, erro: 'Agora todos os pedidos vão por envio. Recarregue a página e escolha a entrega pelo CEP.' };
  }
  // Endereço: o que a cliente digitou agora (obrigatório no envio) ou o
  // guardado na conta. Ele vai na nota e, se veio digitado, fica salvo na
  // conta pra próxima compra — não existe mais um passo "salvar dados".
  type Endereco = import('@/lib/checkout/tipos').Endereco;
  let informado: Endereco | null = null;
  if (entrada.endereco !== undefined || entrada.entrega === 'envio') {
    const e = enderecoSchema.safeParse(entrada.endereco);
    if (!e.success) {
      const campos: Record<string, string> = {};
      for (const i of e.error.issues) campos[String(i.path[0])] ??= i.message;
      return { ok: false, erro: entrada.entrega === 'envio' ? 'Confira o endereço de entrega.' : 'Confira o seu endereço.', campos };
    }
    informado = e.data;
  }
  const salvo: Endereco | null = enderecoCompleto(perfil)
    ? {
        cep: perfil.cep!, rua: perfil.rua!, numero: perfil.numero!, complemento: perfil.complemento ?? '',
        bairro: perfil.bairro!, cidade: perfil.cidade!, uf: perfil.uf as Endereco['uf'],
      }
    : null;
  const enderecoNota = informado ?? salvo;
  if (!enderecoNota) return { ok: false, erro: 'Preencha seu endereço: ele vai na nota fiscal.' };
  let endereco = '';
  let cepEnvio = '';
  let entregaEm: Endereco | null = null;
  if (entrada.entrega === 'envio' && informado) {
    endereco = enderecoEmLinha(informado);
    cepEnvio = informado.cep;
    entregaEm = informado;
  }

  let cotacao: Cotacao;
  try {
    cotacao = await cotarPedido(itens.data);
  } catch (e) {
    console.error('[checkout] cotação falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos conferir seu pedido agora. Tente de novo.' };
  }
  if (cotacao.removidas.length > 0) {
    return { ok: false, erro: 'Algumas peças mudaram de disponibilidade. Recarregue a página para ver o pedido atualizado.' };
  }
  if (cotacao.pecas < PEDIDO_MINIMO) {
    return { ok: false, erro: PEDIDO_MINIMO > 1 ? `O pedido mínimo é de ${PEDIDO_MINIMO} peças.` : 'Seu pedido está vazio.' };
  }

  // Frete calculado: cota de novo AQUI. O preço do frete nunca vem do navegador.
  let frete: { opcao: OpcaoFrete; caixas: string; volumes: Volume[] } | null = null;
  if (entrada.entrega === 'envio') {
    if (!melhorEnvioConfigurado()) return { ok: false, erro: 'Envio indisponível no momento. Fale com a gente no WhatsApp.' };
    try {
      const { volumes, opcoes } = await freteDoPedido(cotacao, cepEnvio);
      const opcao = opcoes.find((o) => o.id === entrada.servicoFrete);
      if (!opcao) return { ok: false, erro: 'O frete escolhido mudou. Calcule o frete de novo.' };
      frete = { opcao, caixas: resumoCaixas(volumes), volumes };
    } catch (e) {
      console.error('[frete] recotação falhou:', e instanceof Error ? e.message : e);
      return { ok: false, erro: 'Não conseguimos confirmar o frete agora. Tente de novo em instantes.' };
    }
  }

  // Pix com desconto só quando o desconto está ligado; o preço com desconto é
  // calculado aqui, peça por peça (é o que vai pro Mercado Pago e pra nota).
  const forma: 'pix' | 'cartao' = entrada.forma === 'pix' && DESCONTO_PIX > 0 ? 'pix' : 'cartao';
  const precoDaPeca = (v: number) => (forma === 'pix' ? precoNoPix(v) : v);
  const descontoPix = forma === 'pix' ? Math.round((cotacao.total - cotacao.totalPix) * 100) / 100 : 0;

  const ref = `UB-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
  try {
    const { url } = await criarPreferencia({
      ref,
      itens: cotacao.linhas.map((l) => ({
        id: l.productId,
        title: [l.nome, l.cor, l.tamanho && `Tam. ${l.tamanho}`].filter(Boolean).join(' · ').slice(0, 250),
        quantity: l.qty,
        unit_price: precoDaPeca(l.unitPrice),
      })).concat(
        frete && frete.opcao.preco > 0
          ? [{
              id: 'frete',
              title: `Frete · ${freteCompleto(frete.opcao)} (${prazoEmTexto(frete.opcao)})`.slice(0, 250),
              quantity: 1,
              unit_price: frete.opcao.preco,
            }]
          : [],
      ),
      metadata: {
        pedido: ref,
        cliente_id: cliente.id,
        cliente_email: cliente.email,
        cliente_nome: nome,
        empresa: empresa ?? '',
        cnpj,
        telefone,
        entrega: entrada.entrega,
        endereco,
        frete: frete ? `${freteCompleto(frete.opcao)} · ${prazoEmTexto(frete.opcao)}${frete.opcao.precoOriginal ? ' · frete grátis' : ''}` : '',
        frete_valor: frete ? frete.opcao.preco : 0,
        caixas: frete?.caixas ?? '',
        frete_servico_id: frete?.opcao.id ?? 0,
        volumes: frete ? frete.volumes.map((v) => `${v.comprimento}x${v.largura}x${v.altura}:${v.peso}`).join(';') : '',
        // Endereço da loja (nota fiscal) e de entrega (etiqueta), separados
        // em campos: a automação de NF e etiqueta precisa deles assim.
        nf_cep: enderecoNota.cep,
        nf_rua: enderecoNota.rua,
        nf_numero: enderecoNota.numero,
        nf_complemento: enderecoNota.complemento ?? '',
        nf_bairro: enderecoNota.bairro,
        nf_cidade: enderecoNota.cidade,
        nf_uf: enderecoNota.uf,
        nf_ie: perfil.ie ?? '',
        forma_escolhida: forma,
        desconto_pix: forma === 'pix' ? DESCONTO_PIX : 0,
        desconto_pix_valor: descontoPix,
        ent_cep: entregaEm?.cep ?? '',
        ent_rua: entregaEm?.rua ?? '',
        ent_numero: entregaEm?.numero ?? '',
        ent_complemento: entregaEm?.complemento ?? '',
        ent_bairro: entregaEm?.bairro ?? '',
        ent_cidade: entregaEm?.cidade ?? '',
        ent_uf: entregaEm?.uf ?? '',
      },
      urlRetorno: `${SITE_URL}/pedido/${ref}`,
      urlAviso: `${SITE_URL}/api/mercadopago/aviso`,
      forma,
    });
    const destino = conferirDestino(url);
    await registrarPedido(cliente.id, ref);
    if (informado) await guardarEndereco(informado);
    await registrarEtapa('pagamento', '/finalizar');
    return { ok: true, url: destino };
  } catch (e) {
    console.error('[checkout] criar preferência falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos.' };
  }
}

/**
 * Guarda na conta o endereço usado na compra: na próxima, ele já vem
 * preenchido. Falhar aqui não atrapalha o pagamento.
 */
async function guardarEndereco(e: import('@/lib/checkout/tipos').Endereco) {
  try {
    const { error } = await (await createClient()).auth.updateUser({
      data: { cep: e.cep, rua: e.rua, numero: e.numero, complemento: e.complemento ?? '', bairro: e.bairro, cidade: e.cidade, uf: e.uf },
    });
    if (error) console.error('[checkout] guardar endereço falhou:', error.code, error.message);
    revalidatePath('/conta');
  } catch (err) {
    console.error('[checkout] guardar endereço falhou:', err instanceof Error ? err.message : err);
  }
}
