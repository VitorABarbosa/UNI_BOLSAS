import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Arquivos JSON PRIVADOS no Storage do Supabase (bucket `site-config`, o
 * mesmo dos destaques). Guarda o que precisa durar entre um pedido e outro
 * sem tabela nova: a conexão com o Bling e o andamento de cada pedido
 * (nota, etiqueta, rastreio).
 *
 * O bucket é privado e só a chave de serviço (no servidor) lê e grava.
 */
const BUCKET = 'site-config';

async function garantirBucket(supabase: ReturnType<typeof createAdminClient>) {
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (data) {
    // Defesa: este bucket guarda token do Bling. Se alguém o deixou público,
    // não gravamos nada sensível nele.
    if (data.public) throw new Error(`o bucket ${BUCKET} está público; deixe-o privado antes de usar a automação`);
    return;
  }
  const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists/i.test(error.message)) throw new Error(`não consegui criar ${BUCKET}: ${error.message}`);
}

/**
 * O que este servidor gravou há pouco. A CDN do Supabase continua devolvendo a
 * versão antiga de um arquivo por até um minuto depois da gravação, mesmo com
 * `no-cache` ou com um endereço diferente: quem grava e relê em seguida pegava
 * o arquivo velho e, ao salvar, apagava o que tinha acabado de gravar.
 */
const VALE_POR = 90_000;
const global = globalThis as typeof globalThis & { __jsonGravado?: Map<string, { texto: string; em: number }> };
const gravados = (global.__jsonGravado ??= new Map());

function gravadoHaPouco(caminho: string): string | null {
  for (const [k, g] of gravados) if (Date.now() - g.em > VALE_POR) gravados.delete(k);
  return gravados.get(caminho)?.texto ?? null;
}

export async function lerJson<T>(caminho: string): Promise<T | null> {
  const recente = gravadoHaPouco(caminho);
  if (recente !== null) return JSON.parse(recente) as T;
  const supabase = createAdminClient();
  const { data, error } = await supabase.storage.from(BUCKET).download(caminho);
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as T;
  } catch {
    return null;
  }
}

export async function gravarJson(caminho: string, valor: unknown): Promise<void> {
  const supabase = createAdminClient();
  await garantirBucket(supabase);
  const texto = JSON.stringify(valor);
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, texto, {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(`gravação de ${caminho} falhou: ${error.message}`);
  gravados.set(caminho, { texto, em: Date.now() });
}

/** Arquivos .json de uma pasta, dos mais recentes pros mais antigos. */
export async function listarJson(pasta: string, limite = 500): Promise<{ nome: string; atualizadoEm: string }[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(pasta, { limit: limite, sortBy: { column: 'updated_at', order: 'desc' } });
  if (error) throw new Error(`listagem de ${pasta} falhou: ${error.message}`);
  return (data ?? [])
    .filter((f) => f.name.endsWith('.json'))
    .map((f) => ({ nome: f.name, atualizadoEm: f.updated_at ?? f.created_at ?? new Date().toISOString() }));
}
