import 'server-only';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { RESEND_API } from '@/lib/contas/email';

/**
 * Histórico dos e-mails que a cliente recebeu sobre um pedido: o que foi
 * escrito (igual ao que ela viu) e, pelo Resend, se chegou, foi aberto ou
 * voltou. Guardado num JSON privado por pedido (`emails/UB-….json`).
 *
 * E-mails mandados antes deste histórico existir são procurados direto no
 * Resend (pelo destinatário e pelo código do pedido no assunto).
 */

export type RegistroEmail = {
  em: string;
  para: string;
  assunto: string;
  titulo: string;
  paragrafos: string[];
  botao: { texto: string; url: string } | null;
  destaque?: { rotulo: string; valor: string; dica?: string } | null;
  itens?: { nome: string; detalhe?: string; qtd: number | null; valor: string }[] | null;
  resumo?: [string, string][] | null;
  /** O Resend aceitou o envio. */
  ok: boolean;
  /** id no Resend (pra consultar se chegou). */
  id: string | null;
};

export type Situacao = 'entregue' | 'aberto' | 'clicado' | 'enviado' | 'atrasado' | 'voltou' | 'spam' | 'falhou' | 'desconhecida';

export type EmailDoPedido = Omit<RegistroEmail, 'paragrafos' | 'titulo'> & {
  titulo: string | null;
  paragrafos: string[] | null;
  /** Texto do e-mail, quando veio do Resend (e-mails antigos). */
  texto: string | null;
  situacao: Situacao;
};

const caminho = (ref: string) => `emails/${ref}.json`;

export async function registrarEmailDoPedido(ref: string, r: RegistroEmail): Promise<void> {
  const lista = (await lerJson<RegistroEmail[]>(caminho(ref))) ?? [];
  lista.push(r);
  await gravarJson(caminho(ref), lista);
}

const SITUACAO: Record<string, Situacao> = {
  sent: 'enviado',
  queued: 'enviado',
  scheduled: 'enviado',
  delivered: 'entregue',
  opened: 'aberto',
  clicked: 'clicado',
  delivery_delayed: 'atrasado',
  bounced: 'voltou',
  failed: 'falhou',
  complained: 'spam',
};

type EmailResend = { id: string; to?: string[]; subject?: string; created_at?: string; last_event?: string; text?: string | null };

async function resend<T>(caminhoApi: string): Promise<{ ok: true; dados: T } | { ok: false; status: number; motivo?: string }> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) return { ok: false, status: 0 };
  try {
    const r = await fetch(`${RESEND_API}${caminhoApi}`, {
      headers: { Authorization: `Bearer ${chave}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) {
      const j = (await r.json().catch(() => ({}))) as { name?: string; message?: string };
      return { ok: false, status: r.status, motivo: [j.name, j.message].filter(Boolean).join(': ').slice(0, 200) };
    }
    return { ok: true, dados: (await r.json()) as T };
  } catch {
    return { ok: false, status: -1 };
  }
}

/**
 * Os e-mails do pedido com a situação de cada um. `aviso` explica quando não
 * deu pra consultar o Resend (ex.: chave só de envio).
 */
export async function emailsDoPedido(ref: string, emailCliente: string | undefined): Promise<{ itens: EmailDoPedido[]; aviso: string | null }> {
  const guardados = (await lerJson<RegistroEmail[]>(caminho(ref)).catch(() => null)) ?? [];
  let aviso: string | null = null;
  let semPermissao = false;
  let motivo = '';

  // Situação de cada um guardado.
  const itens: EmailDoPedido[] = await Promise.all(
    guardados.map(async (g) => {
      let situacao: Situacao = g.ok ? 'desconhecida' : 'falhou';
      if (g.ok && g.id) {
        const r = await resend<EmailResend>(`/emails/${encodeURIComponent(g.id)}`);
        if (r.ok) situacao = SITUACAO[r.dados.last_event ?? ''] ?? 'enviado';
        else if (r.status === 401 || r.status === 403) {
          semPermissao = true;
          motivo ||= r.motivo ?? '';
        }
      }
      return { ...g, texto: null, situacao };
    }),
  );

  // E-mails antigos (antes do histórico): procura no Resend.
  if (emailCliente && !semPermissao) {
    const lista = await resend<{ data?: EmailResend[] }>('/emails?limit=100');
    if (lista.ok) {
      const conhecidos = new Set(guardados.map((g) => g.id).filter(Boolean));
      const alvo = emailCliente.toLowerCase();
      const achados = (lista.dados.data ?? []).filter(
        (e) => !conhecidos.has(e.id) && (e.subject ?? '').includes(ref) && (e.to ?? []).some((t) => t.toLowerCase().includes(alvo)),
      );
      const completos = await Promise.all(
        achados.map(async (e) => {
          const r = await resend<EmailResend>(`/emails/${encodeURIComponent(e.id)}`);
          const d = r.ok ? r.dados : e;
          return {
            em: d.created_at ?? e.created_at ?? '',
            para: (d.to ?? e.to ?? []).join(', '),
            assunto: d.subject ?? e.subject ?? '',
            titulo: null,
            paragrafos: null,
            botao: null,
            ok: true,
            id: e.id,
            texto: d.text ?? null,
            situacao: SITUACAO[d.last_event ?? e.last_event ?? ''] ?? 'enviado',
          } satisfies EmailDoPedido;
        }),
      );
      itens.push(...completos);
    } else if (lista.status === 401 || lista.status === 403) {
      semPermissao = true;
      motivo ||= lista.motivo ?? '';
    }
  }

  if (semPermissao) {
    aviso =
      `O Resend não deixou consultar os e-mails com a chave da Hostinger (chave terminada em …${(process.env.RESEND_API_KEY ?? '').slice(-4)}${motivo ? `; resposta: ${motivo}` : ''}). Confira se é a chave "Full access" e se o deploy foi refeito depois da troca.`;
  } else if (!process.env.RESEND_API_KEY) {
    aviso = 'Sem RESEND_API_KEY: os e-mails não estão sendo enviados.';
  }

  itens.sort((a, b) => (a.em < b.em ? -1 : 1));
  return { itens, aviso };
}
