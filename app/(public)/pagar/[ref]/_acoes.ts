'use server';

import { randomBytes } from 'node:crypto';
import { contasLiberadas } from '@/lib/contas/acesso';
import { dentroDoLimite, ipDaRequisicao, MINUTO } from '@/lib/contas/limite';
import { ehCpf, enderecoLojaSchema, entrarSchema, exigirInscricao, ieSchema, perfilSchema } from '@/lib/contas/regras';
import { clienteAtual } from '@/lib/contas/sessao';
import { lerLink, urlDoLink } from '@/lib/checkout/links';
import { situacaoDoLink, tituloDoItem, totalDoLink } from '@/lib/checkout/links-tipos';
import { conferirDestino, criarPreferencia, mercadoPagoConfigurado, pagamentosDoPedido } from '@/lib/checkout/mercadopago';
import { registrarPedido } from '@/lib/checkout/meus-pedidos';
import { enderecoEmLinha, enderecoSchema } from '@/lib/checkout/tipos';
import { SITE_URL } from '@/lib/seo';

/**
 * Pagar um link de pagamento. Quem abre não precisa de conta. Do navegador
 * vêm só os dados da cliente: peças, preços e frete saem do link guardado, que
 * só o painel escreve.
 */

const dadosSchema = perfilSchema
  .extend(enderecoLojaSchema.shape)
  .extend({ ie: ieSchema, email: entrarSchema.shape.email })
  .superRefine(exigirInscricao);

export type ResultadoLink = { ok: true; url: string } | { ok: false; erro: string; campos?: Record<string, string> };

/** Depois disso a tela do Mercado Pago fecha, mas a cliente pode abrir outra pelo link. */
const VALIDADE_HORAS = 24;

export async function pagarLink(ref: string, dados: unknown): Promise<ResultadoLink> {
  if (!(await contasLiberadas())) return { ok: false, erro: 'O pagamento pelo site está indisponível no momento.' };
  if (!mercadoPagoConfigurado()) {
    console.error('[link] MERCADOPAGO_ACCESS_TOKEN ausente');
    return { ok: false, erro: 'O pagamento pelo site está indisponível no momento. Fale com a gente pelo WhatsApp.' };
  }
  if (!dentroDoLimite(`link:${await ipDaRequisicao()}`, 15, 10 * MINUTO)) {
    return { ok: false, erro: 'Muitas tentativas seguidas. Espere alguns minutos.' };
  }
  const link = await lerLink(String(ref ?? '')).catch(() => null);
  if (!link || situacaoDoLink(link) !== 'aberto') {
    return { ok: false, erro: 'Este link não vale mais. Peça um novo pelo WhatsApp.' };
  }

  const p = dadosSchema.safeParse(dados);
  if (!p.success) {
    const campos: Record<string, string> = {};
    for (const i of p.error.issues) campos[String(i.path[0])] ??= i.message;
    return { ok: false, erro: 'Confira os campos marcados.', campos };
  }
  const d = p.data;
  const endereco = enderecoSchema.parse(d);
  const envio = link.entrega === 'envio';

  try {
    // O mesmo link pode ser aberto de novo: não cobra duas vezes.
    const anteriores = await pagamentosDoPedido(link.ref);
    if (anteriores.some((x) => ['approved', 'authorized', 'in_process'].includes(x.status))) {
      return { ok: false, erro: 'Este pedido já foi pago ou está em análise. Atualize a página para ver.' };
    }
    const cliente = await clienteAtual().catch(() => null);
    const frete = envio ? link.frete : 0;
    const { url } = await criarPreferencia({
      ref: link.ref,
      itens: [
        ...link.itens.map((i) => ({ id: i.id, title: tituloDoItem(i), quantity: i.qty, unit_price: i.preco })),
        ...(frete > 0 ? [{ id: 'frete', title: 'Frete combinado', quantity: 1, unit_price: frete }] : []),
      ],
      metadata: {
        pedido: link.ref,
        link: 1,
        cliente_id: cliente?.id ?? '',
        cliente_email: d.email,
        cliente_nome: d.nome,
        empresa: d.empresa,
        cnpj: d.cnpj,
        telefone: d.telefone,
        entrega: link.entrega,
        endereco: envio ? enderecoEmLinha(endereco) : '',
        frete: envio ? 'Frete combinado' : '',
        frete_valor: frete,
        nf_cep: d.cep,
        nf_rua: d.rua,
        nf_numero: d.numero,
        nf_complemento: d.complemento,
        nf_bairro: d.bairro,
        nf_cidade: d.cidade,
        nf_uf: d.uf,
        // Inscrição Estadual é de empresa: com CPF, fica vazia.
        nf_ie: ehCpf(d.cnpj) ? '' : d.ie,
        ent_cep: envio ? d.cep : '',
        ent_rua: envio ? d.rua : '',
        ent_numero: envio ? d.numero : '',
        ent_complemento: envio ? d.complemento : '',
        ent_bairro: envio ? d.bairro : '',
        ent_cidade: envio ? d.cidade : '',
        ent_uf: envio ? d.uf : '',
      },
      urlRetorno: urlDoLink(link.ref),
      urlAviso: `${SITE_URL}/api/mercadopago/aviso`,
      validadeHoras: VALIDADE_HORAS,
      // Cada tentativa é uma tela nova (a cliente pode ter corrigido os dados).
      idempotencia: `${link.ref}-${randomBytes(6).toString('hex')}`,
    });
    const destino = conferirDestino(url);
    if (cliente) await registrarPedido(cliente.id, link.ref);
    console.info(`[link] ${link.ref} abriu o pagamento de ${totalDoLink(link).toFixed(2)}`);
    return { ok: true, url: destino };
  } catch (e) {
    console.error('[link] abrir pagamento falhou:', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos.' };
  }
}
