import 'server-only';
import { esquecerPedidos } from '@/lib/admin/cache-pedidos';
import { avisarNoCelular } from '@/lib/notificar/celular';
import { lerJson, gravarJson, listarJson } from '@/lib/automacao/armazem';
import { ErroAutomacao, type NotaEmitida } from '@/lib/automacao/bling';
import { emitirNotaDoPedido, podeEmitir } from '@/lib/automacao/nota';
import { cancelarNotaFocus } from '@/lib/automacao/focus';
import { gerarEtiqueta, situacaoEnvios, tirarDoCarrinho } from '@/lib/automacao/etiqueta';
import { linkDeRastreio } from '@/lib/automacao/rastreio-link';
import { lembrarPagamentosPendentes } from '@/lib/automacao/lembretes';
import { melhorEnvioConfigurado } from '@/lib/frete/melhorenvio';
import { enviarEmail, passosDoPedido } from '@/lib/contas/email';
import { SITE_URL } from '@/lib/seo';
import { estornarPagamento, formaDePagamento, pagamentosDoPedido, type Pagamento } from '@/lib/checkout/mercadopago';
import { formatPriceBRL } from '@/lib/format';
import { STORE } from '@/lib/content/store';
import { CAIXAS, type Volume } from '@/lib/frete/caixas';
import { caixasDoPedido } from '@/lib/automacao/pecas';
import { ehCpf, recusaPorInscricao } from '@/lib/contas/regras';

/**
 * O que acontece depois que um pedido é pago, sozinho:
 *   1. NF-e no Bling (autorizada na SEFAZ);
 *   2. se for envio: etiqueta no Melhor Envio, com a chave da nota;
 *   3. e-mail pra cliente com a nota;
 *   4. depois, de hora em hora (`/api/automacao/rastreio`): rastreio e
 *      e-mails de "postado" e "entregue".
 *
 * O andamento fica num JSON privado por pedido (`pedidos/UB-….json`). Cada
 * passo só roda se ainda não deu certo, então o aviso repetido do Mercado
 * Pago ou o "Tentar de novo" do painel nunca emitem duas notas nem compram
 * duas etiquetas.
 */

export type EstadoPedido = {
  ref: string;
  pagamentoId: number;
  nota?: NotaEmitida;
  etiqueta?: { envios: string[]; servico: string; em: string; /** Agência onde postar (Jadlog e outras). */ agencia?: string };
  /**
   * Caixas da etiqueta, quando não são as da compra: a loja escolheu outra no
   * painel, ou a conta de hoje precisa de menos. `carrinhoLimpo`: a etiqueta
   * antiga já saiu do carrinho.
   */
  caixa?: { volumes: Volume[]; em: string; carrinhoLimpo?: boolean };
  rastreio?: string[];
  erro?: { etapa: 'nota' | 'etiqueta'; mensagem: string; em: string };
  /**
   * Inscrição Estadual corrigida pela loja depois que a SEFAZ recusou a nota.
   * Vale no lugar da que veio no pagamento, que não dá para mudar.
   */
  ie?: string;
  notaAvisada?: boolean;
  /** Pra mandar os e-mails de atualização sem consultar o Mercado Pago. */
  cliente?: { email: string; nome?: string; entrega?: string };
  /** Envio: quando a transportadora recebeu e quando entregou. */
  postadoEm?: string;
  entregueEm?: string;
  /** Retirada: quando a loja avisou que está pronto e quando a cliente retirou. */
  prontoEm?: string;
  retiradoEm?: string;
  /** E-mails de atualização já mandados (cada um uma vez só). */
  avisos?: { postado?: boolean; entregue?: boolean; pronto?: boolean };
  /** Último problema já avisado à loja por e-mail (pra não repetir a cada hora). */
  problemaAvisado?: string;
  /** Pedido cancelado pela loja, com o dinheiro devolvido. */
  cancelado?: { em: string; motivo: string; valor: number };
  atualizadoEm: string;
};

const caminho = (ref: string) => `pedidos/${ref}.json`;

export async function lerEstado(ref: string): Promise<EstadoPedido | null> {
  return lerJson<EstadoPedido>(caminho(ref));
}

async function salvar(e: EstadoPedido) {
  e.atualizadoEm = new Date().toISOString();
  await gravarJson(caminho(e.ref), e);
  esquecerPedidos();
}

/** As caixas guardadas no pedido ("40x30x25:2.14;…"). */
export function lerVolumes(txt: string | undefined): Volume[] | undefined {
  if (!txt) return undefined;
  const v = txt.split(';').map((parte) => {
    const [dims, peso] = parte.split(':');
    const [comprimento, largura, altura] = (dims ?? '').split('x').map(Number);
    const caixa = CAIXAS.find((c) => c.comprimento === comprimento && c.largura === largura && c.altura === altura)?.nome ?? dims!;
    return { caixa, comprimento: comprimento!, largura: largura!, altura: altura!, peso: Number(peso) };
  });
  return v.every((x) => x.comprimento > 0 && x.peso > 0) ? v : undefined;
}

/** Um processamento por pedido de cada vez (avisos chegam em rajada). */
const emAndamento = new Map<string, Promise<EstadoPedido | null>>();

export function processarPedido(p: Pagamento, ie?: string): Promise<EstadoPedido | null> {
  const ref = p.external_reference;
  if (!ref || p.status !== 'approved') return Promise.resolve(null);
  const atual = emAndamento.get(ref);
  if (atual) return atual;
  const tarefa = processar(p, ie).finally(() => emAndamento.delete(ref));
  emAndamento.set(ref, tarefa);
  return tarefa;
}

async function processar(pago: Pagamento, ie?: string): Promise<EstadoPedido | null> {
  const ref = pago.external_reference!;
  const estado: EstadoPedido = (await lerEstado(ref)) ?? { ref, pagamentoId: pago.id, atualizadoEm: '' };
  // A que a loja acabou de digitar vale sem depender da releitura do arquivo.
  if (ie) estado.ie = ie;
  const p: Pagamento = estado.ie ? { ...pago, metadata: { ...pago.metadata, nf_ie: estado.ie } } : pago;
  const m = p.metadata ?? {};
  estado.pagamentoId = p.id;
  if (m.cliente_email) estado.cliente = { email: m.cliente_email, nome: m.cliente_nome, entrega: m.entrega };

  // 1. Nota fiscal.
  if (!estado.nota) {
    const pode = await podeEmitir();
    if (!pode.ok) {
      estado.erro = { etapa: 'nota', mensagem: pode.motivo, em: new Date().toISOString() };
      await avisarLojaDoProblema(estado);
      await salvar(estado);
      return estado;
    }
    try {
      estado.nota = await emitirNotaDoPedido(p);
      estado.erro = undefined;
      await salvar(estado);
    } catch (e) {
      return falhou(estado, 'nota', e);
    }
  }

  // E-mail da nota pra cliente (uma vez).
  if (estado.nota && !estado.notaAvisada && m.cliente_email) {
    const ok = await enviarEmail({
      para: m.cliente_email,
      pedido: ref,
      assunto: `Nota fiscal do pedido ${ref} · Uni Bolsas`,
      titulo: 'Sua nota fiscal',
      previa: `A NF-e nº ${estado.nota.numero} do pedido ${ref} foi emitida.`,
      passos: passosDoPedido(m.entrega, 2),
      paragrafos: [
        `A nota fiscal do pedido ${ref} foi emitida e autorizada pela SEFAZ.`,
        ...(estado.nota.xml ? [`Arquivo XML (para dar entrada no seu estoque): ${estado.nota.xml}`] : []),
      ],
      destaque: { rotulo: `NF-e nº ${estado.nota.numero} · chave de acesso`, valor: estado.nota.chave.replace(/(\d{4})(?=\d)/g, '$1 '), mono: true },
      botao: estado.nota.danfe ? { texto: 'Ver a nota (DANFE)', url: estado.nota.danfe } : { texto: 'Ver meu pedido', url: `${SITE_URL}/pedido/${ref}` },
      rodape: 'Guarde este e-mail: é o documento fiscal da sua compra.',
    });
    if (ok) {
      estado.notaAvisada = true;
      await salvar(estado);
    }
  }

  // 2. Etiqueta (só envio). No link de pagamento o frete foi combinado por
  // fora: a loja posta como preferir e informa o rastreio no painel.
  if (m.entrega === 'envio' && !m.link && estado.nota && !estado.etiqueta && !estado.postadoEm) {
    if (!melhorEnvioConfigurado() || !m.frete_servico_id) {
      estado.erro = { etapa: 'etiqueta', mensagem: 'Melhor Envio não configurado ou pedido sem serviço de frete.', em: new Date().toISOString() };
      await avisarLojaDoProblema(estado);
      await salvar(estado);
      return estado;
    }
    try {
      const calculada = estado.caixa ? null : await caixasDoPedido(p, lerVolumes(m.volumes));
      if (calculada?.mudou) estado.caixa = { volumes: calculada.volumes, em: new Date().toISOString() };
      if (estado.caixa && !estado.caixa.carrinhoLimpo) {
        await tirarDoCarrinho(ref, estado.nota.chave);
        estado.caixa.carrinhoLimpo = true;
        await salvar(estado);
      }
      const et = await gerarEtiqueta(p, estado.nota.chave, Number(m.frete_servico_id), estado.caixa?.volumes ?? calculada!.volumes);
      estado.etiqueta = { ...et, em: new Date().toISOString() };
      estado.erro = undefined;
      await salvar(estado);
    } catch (e) {
      return falhou(estado, 'etiqueta', e);
    }
  }
  return estado;
}

/**
 * A SEFAZ recusou a nota por causa da Inscrição Estadual: a loja informa a
 * certa (ou que não tem) e a nota é emitida de novo; a etiqueta vem em seguida.
 */
export async function corrigirInscricao(ref: string, ie: string): Promise<EstadoPedido> {
  const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
  if (!pago) throw new ErroAutomacao('Este pedido não tem pagamento aprovado.');
  if (ehCpf(pago.metadata?.cnpj)) throw new ErroAutomacao('Esta compra foi com CPF: a nota não leva Inscrição Estadual.');
  // Se a checagem de hora em hora estiver neste pedido, espera: ela regravaria
  // o andamento sem a correção.
  await emAndamento.get(ref);
  const estado = await estadoOuNovo(ref);
  if (estado.cancelado) throw new ErroAutomacao('Este pedido foi cancelado.');
  if (estado.nota) throw new ErroAutomacao('A nota deste pedido já foi emitida.');
  estado.ie = ie;
  await salvar(estado);
  return (await processarPedido(pago, ie)) ?? estado;
}

/** Por que a etiqueta deste pedido não pode ser comprada pelo painel ('' = pode). */
export function impedeEtiqueta(p: Pagamento, e: EstadoPedido | null): string {
  const m = p.metadata ?? {};
  if (p.status !== 'approved') return 'Este pedido não tem pagamento aprovado.';
  if (e?.cancelado) return 'Este pedido foi cancelado.';
  if (m.entrega !== 'envio' || m.link || !m.frete_servico_id) return 'Este pedido não tem etiqueta pelo site.';
  if (!e?.nota || e.nota.cancelada) return 'A nota fiscal ainda não saiu. A etiqueta precisa dela.';
  if (e.etiqueta) return 'A etiqueta deste pedido já foi comprada.';
  if (e.postadoEm) return 'Este pedido já foi enviado.';
  return '';
}

/**
 * A loja pesou e mediu a caixa: compra a etiqueta com ela. Sem `caixa`, vale a
 * conta do site, com quantas caixas precisar. A escolha fica guardada: se
 * faltar saldo, a próxima tentativa usa a mesma.
 */
export async function comprarEtiquetaCom(ref: string, caixa?: Volume): Promise<EstadoPedido> {
  const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
  if (!pago) throw new ErroAutomacao('Este pedido não tem pagamento aprovado.');
  // Espera a checagem de hora em hora, se ela estiver neste pedido.
  await emAndamento.get(ref);
  const estado = await estadoOuNovo(ref);
  const motivo = impedeEtiqueta(pago, estado);
  if (motivo) throw new ErroAutomacao(motivo);
  const volumes = caixa ? [caixa] : (await caixasDoPedido(pago, lerVolumes(pago.metadata?.volumes))).volumes;
  estado.caixa = { volumes, em: new Date().toISOString() };
  await salvar(estado);
  return (await processarPedido(pago)) ?? estado;
}

async function falhou(estado: EstadoPedido, etapa: 'nota' | 'etiqueta', e: unknown): Promise<EstadoPedido> {
  const mensagem = e instanceof ErroAutomacao ? e.message : e instanceof Error ? `Erro inesperado: ${e.message}` : 'Erro inesperado';
  console.error(`[automacao] ${estado.ref} ${etapa}:`, mensagem);
  estado.erro = { etapa, mensagem, em: new Date().toISOString() };
  await avisarLojaDoProblema(estado);
  await salvar(estado);
  return estado;
}

/** E-mails da loja (PEDIDOS_EMAIL), separados por vírgula. */
export function emailsDaLoja(): string[] {
  return (process.env.PEDIDOS_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Avisa a loja por e-mail que um pedido travou (nota ou etiqueta). Um e-mail
 * por problema: a checagem de hora em hora não repete o mesmo aviso.
 */
async function avisarLojaDoProblema(estado: EstadoPedido): Promise<void> {
  const erro = estado.erro;
  const loja = emailsDaLoja();
  if (!erro || estado.problemaAvisado === erro.mensagem) return;
  const celulares = await avisarNoCelular({
    titulo: `⚠ Pedido ${estado.ref} travou`,
    texto: `${erro.etapa === 'nota' ? 'Nota fiscal' : 'Etiqueta'}: ${erro.mensagem}`.slice(0, 180),
    url: `/admin/pedidos/${estado.ref}`,
  });
  if (!loja.length) {
    if (celulares > 0) estado.problemaAvisado = erro.mensagem;
    return;
  }
  const oQueFazer =
    erro.etapa === 'etiqueta'
      ? /saldo/i.test(erro.mensagem)
        ? 'Coloque saldo na carteira do Melhor Envio e clique em "Comprar etiqueta" no pedido. Ou envie por fora e informe o código de rastreio no painel.'
        : 'Abra o pedido no painel e clique em "Comprar etiqueta". Se continuar, envie por fora e informe o código de rastreio no painel.'
      : /não está configurad/i.test(erro.mensagem)
        ? 'Confira em Integrações o que falta configurar. Depois, clique em "Tentar de novo" no pedido.'
        : recusaPorInscricao(erro.mensagem)
          ? 'Peça a Inscrição Estadual à cliente, abra o pedido no painel, preencha em "Inscrição Estadual da empresa" e clique em "Salvar e emitir a nota". A etiqueta sai em seguida.'
          : 'Abra o pedido no painel, confira o motivo e clique em "Tentar de novo". Se a SEFAZ recusou a nota, mande o motivo para o contador.';
  const ok = await enviarEmail({
    para: loja,
    assunto: `⚠ Pedido ${estado.ref} travou: ${erro.etapa === 'nota' ? 'nota fiscal' : 'etiqueta'}`,
    titulo: `Pedido ${estado.ref} precisa de atenção`,
    paragrafos: [`Etapa: ${erro.etapa === 'nota' ? 'nota fiscal' : 'etiqueta de envio'}.`, `Motivo: ${erro.mensagem}`, oQueFazer],
    botao: { texto: 'Abrir o pedido no painel', url: `${SITE_URL}/admin/pedidos/${estado.ref}` },
    rodape: 'Você recebe este aviso uma vez por problema.',
  }).catch(() => false);
  if (ok || celulares > 0) estado.problemaAvisado = erro.mensagem;
}

/** Primeiro nome, pra saudação do e-mail. */
const primeiroNome = (e: EstadoPedido) => (e.cliente?.nome ?? '').trim().split(/\s+/)[0] ?? '';

/**
 * Consulta o Melhor Envio e atualiza rastreio, postagem e entrega. Manda o
 * e-mail de "postado" e o de "entregue" (uma vez cada). Chamado ao abrir o
 * pedido e de hora em hora pela checagem automática.
 */
export async function atualizarRastreio(estado: EstadoPedido): Promise<EstadoPedido> {
  if (!estado.etiqueta?.envios.length || !melhorEnvioConfigurado()) return estado;
  let mudou = false;
  try {
    const sit = await situacaoEnvios(estado.etiqueta.envios);
    const codigos = sit.map((s) => s.codigo).filter(Boolean);
    if (codigos.length && codigos.join() !== (estado.rastreio ?? []).join()) {
      estado.rastreio = codigos;
      mudou = true;
    }
    const postado = sit.some((s) => s.postadoEm || ['posted', 'delivered'].includes(s.status));
    if (postado && !estado.postadoEm) {
      estado.postadoEm = sit.map((s) => s.postadoEm).find(Boolean) ?? new Date().toISOString();
      mudou = true;
    }
    const entregue = sit.length > 0 && sit.every((s) => s.entregueEm || s.status === 'delivered');
    if (entregue && !estado.entregueEm) {
      estado.entregueEm = sit.map((s) => s.entregueEm).find(Boolean) ?? new Date().toISOString();
      mudou = true;
    }
  } catch {
    // Sem rastreio ainda (etiqueta não postada) ou Melhor Envio fora: tenta na próxima.
  }

  if (await enviarAvisos(estado)) mudou = true;
  if (mudou) await salvar(estado);
  return estado;
}

/** E-mails de "a caminho" e "entregue", cada um uma vez. Diz se mandou algum. */
async function enviarAvisos(estado: EstadoPedido): Promise<boolean> {
  let enviou = false;
  const email = estado.cliente?.email;
  const ola = primeiroNome(estado) ? `Olá, ${primeiroNome(estado)}!` : 'Olá!';
  if (email && estado.postadoEm && estado.rastreio?.length && !estado.avisos?.postado && !estado.entregueEm) {
    const ok = await enviarEmail({
      para: email,
      pedido: estado.ref,
      assunto: `Pedido ${estado.ref} a caminho · Uni Bolsas`,
      titulo: 'Seu pedido está a caminho',
      previa: `Código de rastreio: ${estado.rastreio.join(', ')}`,
      passos: passosDoPedido('envio', 3),
      paragrafos: [ola, `Postamos o pedido ${estado.ref}${estado.etiqueta?.servico ? ` (${estado.etiqueta?.servico})` : ''}. Agora é só acompanhar.`],
      destaque: {
        rotulo: estado.rastreio.length > 1 ? 'Códigos de rastreio' : 'Código de rastreio',
        valor: estado.rastreio.join('  ·  '),
        dica: 'O rastreio pode levar algumas horas para mostrar a primeira movimentação.',
        mono: true,
      },
      botao: { texto: 'Rastrear a entrega', url: linkDeRastreio(estado.rastreio[0]!) },
      rodape: 'Avisamos de novo por e-mail quando a entrega for concluída.',
    });
    if (ok) {
      estado.avisos = { ...estado.avisos, postado: true };
      enviou = true;
    }
  }
  if (email && estado.entregueEm && !estado.avisos?.entregue) {
    const ok = await enviarEmail({
      para: email,
      pedido: estado.ref,
      assunto: `Pedido ${estado.ref} entregue · Uni Bolsas`,
      titulo: 'Pedido entregue!',
      previa: `A entrega do pedido ${estado.ref} foi concluída.`,
      passos: passosDoPedido('envio', 4),
      paragrafos: [
        ola,
        `A entrega do pedido ${estado.ref} foi concluída.`,
        'Confira as peças. Se alguma vier com defeito, fale com a gente em até 7 dias.',
        'Quando quiser repor o estoque, as novidades estão no site.',
      ],
      botao: { texto: 'Ver as novidades', url: `${SITE_URL}/#catalogo` },
      rodape: 'Obrigado por comprar com a Uni Bolsas.',
    });
    if (ok) {
      // O de "postado" não faz mais sentido depois de entregue.
      estado.avisos = { ...estado.avisos, entregue: true, postado: true };
      enviou = true;
    }
  }
  return enviou;
}

/**
 * Envio feito por fora da automação (ex.: etiqueta comprada direto no site
 * do Melhor Envio ou dos Correios): a loja informa o código de rastreio e a
 * cliente recebe o e-mail "a caminho".
 */
export async function marcarEnviado(ref: string, codigos: string[]): Promise<EstadoPedido> {
  const estado = await estadoOuNovo(ref);
  estado.rastreio = codigos;
  estado.postadoEm ??= new Date().toISOString();
  // Enviado por fora: a etiqueta automática não é mais necessária.
  if (estado.erro?.etapa === 'etiqueta') estado.erro = undefined;
  await enviarAvisos(estado);
  await salvar(estado);
  return estado;
}

/** A loja confirma a entrega (quando não veio pelo Melhor Envio). */
export async function marcarEntregue(ref: string): Promise<EstadoPedido> {
  const estado = await estadoOuNovo(ref);
  estado.postadoEm ??= new Date().toISOString();
  estado.entregueEm ??= new Date().toISOString();
  await enviarAvisos(estado);
  await salvar(estado);
  return estado;
}

/** Retirada: a loja avisa que está pronto (e-mail pra cliente). */
export async function marcarProntoParaRetirar(ref: string): Promise<EstadoPedido> {
  const estado = await estadoOuNovo(ref);
  estado.prontoEm ??= new Date().toISOString();
  if (estado.cliente?.email && !estado.avisos?.pronto) {
    const ola = primeiroNome(estado) ? `Olá, ${primeiroNome(estado)}!` : 'Olá!';
    const ok = await enviarEmail({
      para: estado.cliente.email,
      pedido: ref,
      assunto: `Pedido ${ref} pronto para retirar · Uni Bolsas`,
      titulo: 'Pronto para retirar',
      previa: `Seu pedido ${ref} está separado esperando você no ${STORE.name}.`,
      passos: passosDoPedido('retirada', 3),
      paragrafos: [ola, `Seu pedido ${ref} está separado e esperando você. Na retirada, informe o número do pedido.`],
      destaque: {
        rotulo: 'Onde retirar',
        valor: `${STORE.name} · ${STORE.unit}`,
        dica: `${STORE.street}, ${STORE.district}, ${STORE.city} · ${STORE.hours.join(' · ')}`,
      },
      botao: { texto: 'Ver meu pedido', url: `${SITE_URL}/pedido/${ref}` },
      rodape: 'Dúvidas? Responda este e-mail ou fale com a gente no WhatsApp.',
    });
    if (ok) estado.avisos = { ...estado.avisos, pronto: true };
  }
  await salvar(estado);
  return estado;
}

/** Retirada: a cliente buscou as peças. */
export async function marcarRetirado(ref: string): Promise<EstadoPedido> {
  const estado = await estadoOuNovo(ref);
  estado.prontoEm ??= new Date().toISOString();
  estado.retiradoEm ??= new Date().toISOString();
  await salvar(estado);
  return estado;
}

/** O andamento salvo, ou um novo a partir do pagamento aprovado. */
async function estadoOuNovo(ref: string): Promise<EstadoPedido> {
  const salvo = await lerEstado(ref);
  if (salvo?.cliente) return salvo;
  const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
  if (!pago) throw new ErroAutomacao('Este pedido não tem pagamento aprovado.');
  const m = pago.metadata ?? {};
  const e: EstadoPedido = salvo ?? { ref, pagamentoId: pago.id, atualizadoEm: '' };
  if (m.cliente_email) e.cliente = { email: m.cliente_email, nome: m.cliente_nome, entrega: m.entrega };
  return e;
}

/**
 * A checagem de hora em hora: atualiza o rastreio dos pedidos enviados e
 * ainda não entregues, e tenta de novo nota/etiqueta que tinham falhado (ex.:
 * saldo do Melhor Envio que acabou e foi recarregado).
 */
export async function checarPedidos(): Promise<{ vistos: number; rastreados: number; refeitos: number; lembretes: number }> {
  const LIMITE_DIAS = 45;
  const arquivos = await listarJson('pedidos');
  const recentes = arquivos.filter((a) => Date.now() - Date.parse(a.atualizadoEm) < LIMITE_DIAS * 24 * 60 * 60 * 1000);
  let rastreados = 0;
  let refeitos = 0;
  // Pendência de configuração (nota não ligada): só vale tentar quando ligar.
  const notaLigada = (await podeEmitir()).ok;
  for (const a of recentes) {
    const ref = a.nome.replace(/\.json$/, '');
    const e = await lerEstado(ref).catch(() => null);
    if (!e || e.cancelado) continue;
    try {
      const soConfiguracao = e.erro?.etapa === 'nota' && /não está configurad|não está conectad/i.test(e.erro.mensagem);
      // Nota recusada pela Inscrição Estadual: repetir igual dá o mesmo erro, e
      // a SEFAZ bloqueia quem insiste ("consumo indevido"). Espera a loja.
      if (e.erro?.etapa === 'nota' && recusaPorInscricao(e.erro.mensagem)) continue;
      if (e.erro && refeitos < 10 && (!soConfiguracao || notaLigada)) {
        const pago = (await pagamentosDoPedido(ref)).find((p) => p.status === 'approved');
        if (pago) {
          refeitos++;
          await processarPedido(pago);
        }
        continue;
      }
      if (e.etiqueta && !e.entregueEm) {
        rastreados++;
        await atualizarRastreio(e);
      }
    } catch (err) {
      console.error(`[checagem] ${ref}:`, err instanceof Error ? err.message : err);
    }
  }
  // Pix e boletos gerados e não pagos: um lembrete por pedido.
  const lembretes = await lembrarPagamentosPendentes().catch((err) => {
    console.error('[checagem] lembretes:', err instanceof Error ? err.message : err);
    return 0;
  });
  return { vistos: recentes.length, rastreados, refeitos, lembretes };
}

/** Cancela a nota do pedido (Focus NFe; a SEFAZ aceita em até 24 h). */
export async function cancelarNota(ref: string, justificativa: string): Promise<EstadoPedido> {
  const estado = await lerEstado(ref);
  if (!estado?.nota) throw new ErroAutomacao('Este pedido não tem nota emitida.');
  if (estado.nota.provedor !== 'focus') throw new ErroAutomacao('Esta nota foi emitida pelo Bling: cancele por lá.');
  if (estado.nota.cancelada) return estado;
  await cancelarNotaFocus(ref, justificativa);
  estado.nota = { ...estado.nota, cancelada: new Date().toISOString() };
  await salvar(estado);
  return estado;
}

/**
 * Cancela o pedido de uma vez: devolve o dinheiro pelo Mercado Pago, cancela a
 * nota (se ainda der: a SEFAZ aceita até 24 h) e avisa a cliente. Devolve os
 * avisos do que a loja ainda precisa fazer à mão.
 */
export async function cancelarPedido(ref: string, motivo: string): Promise<{ estado: EstadoPedido; avisos: string[] }> {
  const pagamentos = await pagamentosDoPedido(ref);
  const pago = pagamentos.find((p) => p.status === 'approved' || p.status === 'authorized');
  const salvo = await lerEstado(ref);
  if (!pago) {
    if (salvo?.cancelado) return { estado: salvo, avisos: [] };
    throw new ErroAutomacao('Este pedido não tem pagamento aprovado para devolver.');
  }
  const estado = await estadoOuNovo(ref);
  const avisos: string[] = [];

  // 1. O dinheiro de volta (se falhar, nada mais é feito).
  try {
    await estornarPagamento(pago.id);
  } catch (e) {
    throw new ErroAutomacao(`O Mercado Pago não aceitou a devolução: ${e instanceof Error ? e.message : 'erro desconhecido'}`);
  }
  estado.cancelado = { em: new Date().toISOString(), motivo, valor: pago.transaction_amount };
  estado.erro = undefined;
  await salvar(estado);

  // 2. A nota fiscal.
  if (estado.nota && !estado.nota.cancelada) {
    if (estado.nota.provedor !== 'focus') {
      avisos.push('A nota foi emitida pelo Bling: cancele por lá.');
    } else {
      try {
        const justificativa = `Pedido cancelado e valor devolvido: ${motivo}`.slice(0, 255);
        await cancelarNotaFocus(ref, justificativa.padEnd(15, '.'));
        estado.nota = { ...estado.nota, cancelada: new Date().toISOString() };
        await salvar(estado);
      } catch (e) {
        avisos.push(
          `A nota nº ${estado.nota.numero} não pôde ser cancelada (${e instanceof Error ? e.message : 'erro'}). Depois de 24 h a SEFAZ não aceita cancelamento: peça ao contador uma nota de devolução.`,
        );
      }
    }
  }

  // 3. A etiqueta (o Melhor Envio devolve o valor à carteira quando cancelada lá).
  if (estado.etiqueta && !estado.postadoEm) {
    avisos.push('A etiqueta já tinha sido comprada: cancele no site do Melhor Envio para o valor voltar à carteira.');
  }

  // 4. A cliente.
  if (estado.cliente?.email) {
    const nome = (estado.cliente.nome ?? '').trim().split(/\s+/)[0];
    const pix = pago.payment_type_id === 'bank_transfer' || pago.payment_type_id === 'account_money';
    await enviarEmail({
      para: estado.cliente.email,
      pedido: ref,
      assunto: `Pedido ${ref} cancelado · Uni Bolsas`,
      titulo: 'Pedido cancelado',
      paragrafos: [
        nome ? `Olá, ${nome}!` : 'Olá!',
        `Cancelamos o pedido ${ref} e devolvemos ${formatPriceBRL(pago.transaction_amount)} (${formaDePagamento(pago)}).`,
        pix
          ? 'O valor volta para a conta de origem do pagamento, normalmente em poucos minutos.'
          : 'No cartão, a devolução aparece na fatura em até 2 ciclos, dependendo do banco.',
        `Motivo: ${motivo}`,
      ],
      botao: { texto: 'Ver o pedido', url: `${SITE_URL}/pedido/${ref}` },
      rodape: 'Dúvidas? Responda este e-mail ou fale com a gente no WhatsApp.',
    }).catch(() => false);
  }
  return { estado, avisos };
}
