import 'server-only';
import { lerJson, gravarJson } from '@/lib/automacao/armazem';
import { ErroAutomacao } from '@/lib/automacao/bling';
import { soDigitos } from '@/lib/contas/regras';
import { STORE } from '@/lib/content/store';
import { base, cabecalhosME } from '@/lib/frete/melhorenvio';

/**
 * Agência onde a loja posta, pras transportadoras que exigem uma (Jadlog,
 * Loggi, J&T…; os Correios não). A loja escolhe a preferida de cada uma em
 * Integrações, vendo as mais perto da loja no Brás e as mais perto de casa
 * (o ponto de coleta). Sem escolha, vale a mais perto de casa.
 *
 * Guardado num JSON privado: { "<id da transportadora>": <id da agência> }.
 */
const ARQUIVO = 'config/agencias.json';

export type Agencia = {
  id: number;
  name: string;
  status?: string;
  address?: { address?: string; number?: string | null; district?: string; postal_code?: string; city?: { city?: string } };
};

export type OpcaoAgencia = { id: number; nome: string; endereco: string; /** Busca da agência no Google Maps. */ mapa: string };
export type Transportadora = {
  id: number;
  nome: string;
  escolhida: number | null;
  pertoDaLoja: OpcaoAgencia[];
  pertoDeCasa: OpcaoAgencia[];
};

async function me<T>(caminho: string): Promise<T> {
  const r = await fetch(`${base()}${caminho}`, { headers: cabecalhosME(), cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new ErroAutomacao(`Melhor Envio ${r.status} em ${caminho}`);
  return (await r.json()) as T;
}

export const textoDaAgencia = (a: Agencia) => {
  const e = a.address ?? {};
  return [a.name, [e.address, e.number].filter(Boolean).join(', '), e.district, e.city?.city].filter(Boolean).join(' · ');
};

const enderecoDaAgencia = (a: Agencia) => {
  const e = a.address ?? {};
  return [[e.address, e.number].filter(Boolean).join(', '), e.district].filter(Boolean).join(' · ');
};

const mapaDaAgencia = (a: Agencia) => {
  const e = a.address ?? {};
  const q = [a.name, [e.address, e.number].filter(Boolean).join(' '), e.district, e.city?.city ?? STORE.coleta.municipio].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
};

/** Google Maps com todas as agências dos Correios perto de um endereço (vale mesmo sem a lista do Melhor Envio). */
const mapaCorreiosPerto = (endereco: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`agência dos Correios perto de ${endereco}`)}`;

export const MAPA_CORREIOS = {
  loja: mapaCorreiosPerto(`${STORE.street}, ${STORE.district}, São Paulo`),
  casa: mapaCorreiosPerto(`${STORE.coleta.rua}, ${STORE.coleta.bairro}, São Paulo`),
};

export async function lerAgenciasPreferidas(): Promise<Record<string, number>> {
  return (await lerJson<Record<string, number>>(ARQUIVO)) ?? {};
}

export async function salvarAgenciaPreferida(transportadora: number, agencia: number | null): Promise<void> {
  const mapa = await lerAgenciasPreferidas();
  if (agencia) mapa[String(transportadora)] = agencia;
  else delete mapa[String(transportadora)];
  await gravarJson(ARQUIVO, mapa);
}

/** Agências ativas da transportadora na cidade da loja. */
async function agenciasDa(transportadora: number): Promise<Agencia[]> {
  const c = STORE.coleta;
  const lista = await me<Agencia[] | Record<string, Agencia>>(
    `/api/v2/me/shipment/agencies?company=${transportadora}&country=BR&state=${encodeURIComponent(c.uf)}&city=${encodeURIComponent(c.municipio)}`,
  );
  return (Array.isArray(lista) ? lista : Object.values(lista)).filter((a) => a && a.id && (!a.status || a.status === 'available'));
}

/** As `n` agências com CEP mais perto do CEP dado (aproximação: CEPs vizinhos ficam no mesmo bairro). */
function maisPerto(agencias: Agencia[], cep: string, n: number): Agencia[] {
  const alvo = Number(soDigitos(cep));
  const dist = (a: Agencia) => {
    const c = Number(soDigitos(a.address?.postal_code ?? ''));
    return c ? Math.abs(c - alvo) : Number.MAX_SAFE_INTEGER;
  };
  return [...agencias].sort((a, b) => dist(a) - dist(b)).slice(0, n);
}

/**
 * A agência pra postar um serviço: a escolhida em Integrações, a fixada em
 * MELHORENVIO_AGENCIA_<id> ou, sem nenhuma, a mais perto de casa.
 */
export async function agenciaPara(servicoId: number): Promise<Agencia> {
  const servico = await me<{ company?: { id?: number; name?: string } }>(`/api/v2/me/shipment/services/${servicoId}`);
  const empresa = servico.company?.id;
  if (!empresa) throw new ErroAutomacao('O Melhor Envio pediu agência, mas não disse a transportadora do serviço.');
  const todas = await agenciasDa(empresa);
  const fixa = (await lerAgenciasPreferidas().catch(() => ({}) as Record<string, number>))[String(empresa)] || Number(process.env[`MELHORENVIO_AGENCIA_${empresa}`] ?? 0);
  if (fixa) return todas.find((a) => a.id === fixa) ?? { id: fixa, name: `Agência ${fixa}` };
  const melhor = maisPerto(todas, STORE.coleta.cep, 1)[0];
  if (!melhor) {
    throw new ErroAutomacao(
      `Não achamos agência da ${servico.company?.name ?? 'transportadora'} em ${STORE.coleta.municipio}/${STORE.coleta.uf} no Melhor Envio. Gere a etiqueta direto no site do Melhor Envio e informe o rastreio no painel.`,
    );
  }
  return melhor;
}

/** Pro painel: cada transportadora (menos os Correios) com as agências perto da loja e de casa. */
export async function transportadorasComAgencias(): Promise<Transportadora[]> {
  const servicos = await me<{ company?: { id?: number; name?: string } }[]>('/api/v2/me/shipment/services');
  const empresas = new Map<number, string>();
  for (const s of Array.isArray(servicos) ? servicos : []) {
    if (s.company?.id && s.company.id !== 1) empresas.set(s.company.id, s.company.name ?? `Transportadora ${s.company.id}`);
  }
  const escolhidas = await lerAgenciasPreferidas().catch(() => ({}) as Record<string, number>);
  const opcao = (a: Agencia): OpcaoAgencia => ({ id: a.id, nome: a.name, endereco: enderecoDaAgencia(a), mapa: mapaDaAgencia(a) });
  const lista = await Promise.all(
    [...empresas].map(async ([id, nome]) => {
      const agencias = await agenciasDa(id).catch(() => []);
      if (!agencias.length) return null;
      const pertoDaLoja = maisPerto(agencias, STORE.cep, 3).map(opcao);
      const daLoja = new Set(pertoDaLoja.map((a) => a.id));
      const pertoDeCasa = maisPerto(agencias, STORE.coleta.cep, 3 + daLoja.size)
        .filter((a) => !daLoja.has(a.id))
        .slice(0, 3)
        .map(opcao);
      return { id, nome, escolhida: escolhidas[String(id)] ?? null, pertoDaLoja, pertoDeCasa } satisfies Transportadora;
    }),
  );
  return lista.filter((t): t is Transportadora => !!t).sort((a, b) => a.nome.localeCompare(b.nome));
}

/**
 * Pro painel: as agências dos Correios mais perto da loja (Brás) e de casa.
 * A etiqueta dos Correios vale em qualquer uma; a lista é só pra achar a mais
 * prática. Vem do Melhor Envio (id 1 = Correios).
 */
export async function agenciasDosCorreios(): Promise<{ pertoDaLoja: OpcaoAgencia[]; pertoDeCasa: OpcaoAgencia[] }> {
  const todas = await agenciasDa(1);
  const opcao = (a: Agencia): OpcaoAgencia => ({ id: a.id, nome: a.name, endereco: enderecoDaAgencia(a), mapa: mapaDaAgencia(a) });
  return {
    pertoDaLoja: maisPerto(todas, STORE.cep, 6).map(opcao),
    pertoDeCasa: maisPerto(todas, STORE.coleta.cep, 6).map(opcao),
  };
}
