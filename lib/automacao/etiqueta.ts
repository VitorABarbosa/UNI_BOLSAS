import 'server-only';
import { STORE } from '@/lib/content/store';
import { WHATSAPP_NUMBER } from '@/lib/tokens';
import { ehCpf, soDigitos } from '@/lib/contas/regras';
import { formatPriceBRL } from '@/lib/format';
import { base, cabecalhosME } from '@/lib/frete/melhorenvio';
import { embalar, fisicoDaPeca, type Volume } from '@/lib/frete/caixas';
import { pecasDoPagamento, type Pagamento } from '@/lib/checkout/mercadopago';
import { ErroAutomacao } from '@/lib/automacao/bling';
import { agenciaPara, textoDaAgencia, type Agencia } from '@/lib/automacao/agencias';

/**
 * Etiqueta automática no Melhor Envio, depois da nota fiscal autorizada.
 *
 *   carrinho (um item por caixa, com a chave da NF-e) → compra com o saldo
 *   da Carteira do Melhor Envio → gerar etiqueta → link do PDF.
 *
 * O token precisa das permissões: cart-read, cart-write, shipping-calculate,
 * shipping-checkout, shipping-generate, shipping-print, shipping-tracking,
 * orders-read.
 *
 * O pedido do site vai como "tag" de cada envio: dá pra achar no painel do
 * Melhor Envio e evita comprar duas vezes.
 */

async function me<T>(caminho: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${base()}${caminho}`, { ...init, headers: cabecalhosME(), cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  const texto = await r.text();
  if (r.status === 401 || r.status === 403) {
    // O token de cotar frete não serve pra comprar etiqueta: faltam permissões.
    throw new ErroAutomacao(
      `O token do Melhor Envio não tem permissão para comprar etiquetas (${r.status} em ${caminho}). Gere um token novo no Melhor Envio (Integrações → Permissões de acesso → Gerar token) marcando todas as permissões de carrinho e envio, troque o MELHORENVIO_TOKEN na Hostinger e clique em "Comprar etiqueta".`,
    );
  }
  if (!r.ok) throw new ErroAutomacao(`Melhor Envio ${r.status} em ${caminho}: ${mensagemME(texto)}`);
  return (texto ? JSON.parse(texto) : {}) as T;
}

function mensagemME(texto: string): string {
  try {
    const j = JSON.parse(texto) as { message?: string; error?: string; errors?: Record<string, string[]> };
    const detalhes = j.errors ? Object.values(j.errors).flat().join(' · ') : '';
    return [j.message || j.error, detalhes].filter(Boolean).join(' — ').slice(0, 400) || texto.slice(0, 200);
  } catch {
    return texto.slice(0, 200);
  }
}

type EnvioME = { id: string; status?: string; price?: number | string };

/**
 * Envios deste pedido numa lista do Melhor Envio (a resposta vem paginada ou
 * como lista). Reconhece pela tag do pedido ou pela chave da nota.
 */
async function doPedido(caminho: string, ref: string, chaveNota: string): Promise<EnvioME[]> {
  const r = await me<{ data?: EnvioME[] } | EnvioME[]>(caminho);
  return (Array.isArray(r) ? r : (r.data ?? [])).filter((o) => {
    if (!o?.id || o.status === 'canceled') return false;
    const texto = JSON.stringify(o);
    return texto.includes(`"${ref}"`) || (!!chaveNota && texto.includes(chaveNota));
  });
}

export type EtiquetaGerada = { envios: string[]; servico: string; /** Onde postar (transportadoras com agência). */ agencia?: string };

/** Remetente: a loja, saindo do ponto de coleta. */
function remetente() {
  const c = STORE.coleta;
  const email = (process.env.PEDIDOS_EMAIL ?? '').split(',')[0]?.trim() || 'contato@unibolsas.store';
  return {
    name: STORE.razaoSocial,
    phone: WHATSAPP_NUMBER.replace(/^55/, ''),
    email,
    company_document: soDigitos(STORE.cnpj),
    ...(STORE.inscricaoEstadual ? { state_register: soDigitos(STORE.inscricaoEstadual) } : {}),
    address: c.logradouro,
    number: c.numero,
    complement: c.complemento,
    district: c.bairro,
    city: c.municipio,
    state_abbr: c.uf,
    country_id: 'BR',
    postal_code: soDigitos(c.cep),
  };
}

/** Volumes do pedido, montados pelas peças pagas (mesma conta do checkout). */
function volumesDoPedido(p: Pagamento): Volume[] {
  return embalar(
    pecasDoPagamento(p).map((i) => ({ ...fisicoDaPeca({ nome: i.title, categoria: null }), qty: Number(i.quantity) })),
  );
}

/**
 * Tira do carrinho do Melhor Envio o que ficou deste pedido sem pagar. Usado
 * quando a loja troca a caixa: sem isso, a compra reaproveitaria a etiqueta
 * antiga, com a medida (e o preço) errada.
 *
 * Só termina se o carrinho ficar mesmo sem o pedido; senão, avisa e não compra.
 */
export async function tirarDoCarrinho(ref: string, chaveNota: string): Promise<void> {
  let falha: unknown;
  for (let volta = 0; volta < 3; volta++) {
    const itens = await doPedido('/api/v2/me/cart', ref, chaveNota);
    if (itens.length === 0) return;
    if (volta > 0) await new Promise((ok) => setTimeout(ok, 1_000));
    for (const o of itens) {
      await me(`/api/v2/me/cart/${encodeURIComponent(o.id)}`, { method: 'DELETE' }).catch((e: unknown) => {
        falha = e;
      });
    }
  }
  if ((await doPedido('/api/v2/me/cart', ref, chaveNota)).length === 0) return;
  // Falta de permissão do token tem aviso próprio, com o que fazer.
  if (falha instanceof ErroAutomacao && /não tem permissão/.test(falha.message)) throw falha;
  throw new ErroAutomacao('Não consegui tirar a etiqueta antiga do carrinho do Melhor Envio, então não comprei a nova. Apague a antiga no carrinho de lá e clique em "Comprar etiqueta".');
}

/**
 * Compra e gera a etiqueta. `servicoId` é o serviço que a cliente escolheu;
 * `volumes` vem do pedido (as mesmas caixas cotadas no checkout).
 */
export async function gerarEtiqueta(p: Pagamento, chaveNota: string, servicoId: number, volumes?: Volume[]): Promise<EtiquetaGerada> {
  const m = p.metadata ?? {};
  const ref = p.external_reference!;
  const caixas = volumes && volumes.length ? volumes : volumesDoPedido(p);
  const valorPecas = pecasDoPagamento(p).reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0);

  // Já comprado antes (repetição do aviso, "tentar de novo")? Reaproveita.
  // A busca pode não olhar as tags: sem resultado, procura entre os mais recentes.
  let comprados = await doPedido(`/api/v2/me/orders?q=${encodeURIComponent(ref)}`, ref, chaveNota).catch(() => []);
  if (comprados.length === 0) comprados = await doPedido('/api/v2/me/orders', ref, chaveNota).catch(() => []);
  let ids = comprados.map((o) => o.id);
  let custo = 0;

  // Ficou no carrinho sem pagar (faltou saldo)? Usa a mesma: o Melhor Envio
  // recusa pôr de novo uma nota que já está no carrinho.
  if (ids.length === 0) {
    const noCarrinho = await doPedido('/api/v2/me/cart', ref, chaveNota);
    ids = noCarrinho.map((o) => o.id);
    custo = noCarrinho.reduce((s, o) => s + (Number(o.price) || 0), 0);
  }

  let agencia: Agencia | undefined;
  if (ids.length === 0 || (comprados.length === 0 && ids.length < caixas.length)) {
    // Fora dos Correios, a etiqueta já sai com o ponto onde deixar a caixa:
    // sem ele o Melhor Envio recusa, e nem sempre diz que o motivo é esse.
    if (m.frete && !/^correios/i.test(m.frete)) {
      agencia = await agenciaPara(servicoId).catch((e: unknown) => {
        console.error('[etiqueta] ponto de postagem:', e instanceof Error ? e.message : e);
        return undefined;
      });
    }
    const destinatario = {
      name: m.empresa || m.cliente_nome,
      phone: soDigitos(m.telefone ?? ''),
      email: m.cliente_email,
      // Melhor Envio: CPF vai em `document`, CNPJ em `company_document`.
      ...(ehCpf(m.cnpj) ? { document: soDigitos(m.cnpj ?? '') } : { company_document: soDigitos(m.cnpj ?? '') }),
      ...(!ehCpf(m.cnpj) && soDigitos(m.nf_ie ?? '') ? { state_register: soDigitos(m.nf_ie ?? '') } : {}),
      address: m.ent_rua,
      number: m.ent_numero,
      complement: m.ent_complemento ?? '',
      district: m.ent_bairro,
      city: m.ent_cidade,
      state_abbr: m.ent_uf,
      country_id: 'BR',
      postal_code: soDigitos(m.ent_cep ?? ''),
    };
    if (!destinatario.address || !destinatario.postal_code) throw new ErroAutomacao('Pedido sem endereço de entrega completo.');
    for (const v of caixas.slice(ids.length)) {
      const corpo = (agencia?: number) =>
        JSON.stringify({
          service: servicoId,
          ...(agencia ? { agency: agencia } : {}),
          from: remetente(),
          to: destinatario,
          volumes: [{ height: v.altura, width: v.largura, length: v.comprimento, weight: v.peso }],
          options: {
            // Seguro dividido entre as caixas, proporcional ao peso.
            insurance_value: Math.round(((valorPecas * v.peso) / caixas.reduce((s, x) => s + x.peso, 0)) * 100) / 100,
            receipt: false,
            own_hand: false,
            reverse: false,
            non_commercial: false,
            invoice: { key: chaveNota },
            platform: 'Uni Bolsas',
            tags: [{ tag: ref, url: null }],
          },
        });
      let item: EnvioME;
      try {
        item = await me<EnvioME>('/api/v2/me/cart', { method: 'POST', body: corpo(agencia?.id) });
      } catch (e) {
        // Transportadora que exige agência: escolhe uma e tenta de novo.
        if (e instanceof Error && /j[áa] est[áa] em outro item do seu carrinho/i.test(e.message)) {
          throw new ErroAutomacao('Ficou uma etiqueta deste pedido no carrinho do Melhor Envio, sem pagar, e ele não aceita outra com a mesma nota. Não pague por lá: escolha a caixa em "Comprar a etiqueta", aqui no pedido, e o site troca a antiga pela certa.');
        }
        if (agencia || !(e instanceof Error && /ag[êe]ncia|agency/i.test(e.message))) throw e;
        agencia = await agenciaPara(servicoId);
        item = await me<EnvioME>('/api/v2/me/cart', { method: 'POST', body: corpo(agencia.id) });
      }
      ids.push(item.id);
      custo += Number(item.price) || 0;
    }
  }

  const status = await me<Record<string, { status: string }>>(`/api/v2/me/shipment/tracking`, {
    method: 'POST',
    body: JSON.stringify({ orders: ids }),
  }).catch(() => ({}) as Record<string, { status: string }>);
  const aComprar = ids.filter((id) => !['released', 'posted', 'delivered', 'paid'].includes(status[id]?.status ?? ''));
  if (aComprar.length > 0) {
    await me('/api/v2/me/shipment/checkout', { method: 'POST', body: JSON.stringify({ orders: aComprar }) }).catch((e: Error) => {
      throw new ErroAutomacao(
        /saldo|balance|insufficient/i.test(e.message)
          ? `Saldo insuficiente na Carteira do Melhor Envio${custo > 0 ? `: a etiqueta custa ${formatPriceBRL(custo)}` : ''}. Coloque saldo e clique em "Comprar etiqueta" (o site também tenta sozinho, de hora em hora).`
          : e.message,
      );
    });
  }
  const aGerar = ids.filter((id) => !['released', 'posted', 'delivered'].includes(status[id]?.status ?? ''));
  if (aGerar.length > 0) {
    await me('/api/v2/me/shipment/generate', { method: 'POST', body: JSON.stringify({ orders: aGerar }) });
  }
  ids = [...new Set(ids)];
  return { envios: ids, servico: m.frete ?? '', ...(agencia ? { agencia: textoDaAgencia(agencia) } : {}) };
}

/** Link (temporário) do PDF das etiquetas pra imprimir. */
export async function linkDeImpressao(envios: string[]): Promise<string> {
  const r = await me<{ url: string }>('/api/v2/me/shipment/print', {
    method: 'POST',
    body: JSON.stringify({ mode: 'private', orders: envios }),
  });
  return r.url;
}

/** Situação de cada envio no Melhor Envio (status, código e datas). */
export type SituacaoEnvio = { id: string; status: string; codigo: string; postadoEm: string | null; entregueEm: string | null };

export async function situacaoEnvios(envios: string[]): Promise<SituacaoEnvio[]> {
  const r = await me<
    Record<string, { status?: string; tracking?: string | null; melhorenvio_tracking?: string | null; posted_at?: string | null; delivered_at?: string | null }>
  >('/api/v2/me/shipment/tracking', { method: 'POST', body: JSON.stringify({ orders: envios }) });
  return envios.map((id) => {
    const o = r[id] ?? {};
    return {
      id,
      status: o.status ?? '',
      codigo: o.tracking || o.melhorenvio_tracking || '',
      postadoEm: o.posted_at ?? null,
      entregueEm: o.delivered_at ?? null,
    };
  });
}

/** Códigos de rastreio, quando a transportadora já liberou. */
export async function rastreios(envios: string[]): Promise<string[]> {
  return (await situacaoEnvios(envios)).map((s) => s.codigo).filter(Boolean);
}
