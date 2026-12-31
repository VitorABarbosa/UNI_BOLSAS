import 'server-only';
import { after } from 'next/server';
import { lerJson, gravarJson } from '@/lib/automacao/armazem';
import { ErroAutomacao } from '@/lib/automacao/bling';
import { soDigitos } from '@/lib/contas/regras';
import { LOJA_FISICA, STORE } from '@/lib/content/store';
import { base, cabecalhosME } from '@/lib/frete/melhorenvio';

/**
 * Agência onde a loja posta, pras transportadoras que exigem uma (Jadlog,
 * Loggi, J&T…; os Correios não). A loja escolhe a preferida de cada uma em
 * Integrações, vendo as mais perto da loja e as mais perto de casa
 * (o ponto de coleta). Sem escolha, vale a mais perto de casa.
 *
 * Guardado num JSON privado: { "<id da transportadora>": <id da agência> }.
 */
const ARQUIVO = 'config/agencias.json';

export type Agencia = {
  id: number;
  name: string;
  status?: string;
  address?: {
    address?: string;
    number?: string | null;
    district?: string;
    postal_code?: string;
    city?: { city?: string };
    latitude?: string | number | null;
    longitude?: string | number | null;
  };
};

export type OpcaoAgencia = {
  id: number;
  nome: string;
  endereco: string;
  /** Busca da agência no Google Maps. */
  mapa: string;
  /** Distância aproximada, em km (null enquanto o endereço não foi localizado). */
  km?: number | null;
};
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

/** Resposta de `temAgencia` por transportadora: a lista quase não muda. */
const comPonto = new Map<number, { ate: number; tem: boolean }>();
const consultando = new Map<number, Promise<boolean>>();
/** Quanto a cliente, esperando o frete, aguarda a lista de pontos. */
const ESPERA_PONTOS = 3_000;

/**
 * A transportadora tem onde deixar a caixa na cidade da loja? Na dúvida (erro
 * ou demora), não. A consulta que demorou continua, e vale para a próxima.
 */
export async function temAgencia(transportadora: number): Promise<boolean> {
  if (!transportadora) return false;
  const c = comPonto.get(transportadora);
  if (c && c.ate > Date.now()) return c.tem;
  let consulta = consultando.get(transportadora);
  if (!consulta) {
    consulta = agenciasDa(transportadora)
      .then((l) => {
        comPonto.set(transportadora, { ate: Date.now() + 12 * 60 * 60_000, tem: l.length > 0 });
        return l.length > 0;
      })
      .catch((e: unknown) => {
        console.error('[agencias] pontos da transportadora', transportadora, e instanceof Error ? e.message : e);
        comPonto.set(transportadora, { ate: Date.now() + 5 * 60_000, tem: false });
        return false;
      })
      .finally(() => consultando.delete(transportadora));
    consultando.set(transportadora, consulta);
  }
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const demorou = new Promise<boolean>((r) => {
    relogio = setTimeout(() => r(false), ESPERA_PONTOS);
  });
  return Promise.race([consulta, demorou]).finally(() => clearTimeout(relogio));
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
      const pertoDaLoja = (LOJA_FISICA ? maisPerto(agencias, STORE.cep, 3) : []).map(opcao);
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

// --- distância ----------------------------------------------------------------
// Localiza endereços no OpenStreetMap (Nominatim, gratuito) e guarda o
// resultado pra sempre (`config/geo.json`): cada endereço é procurado uma vez.
// O Nominatim pede no máximo 1 consulta por segundo, então cada abertura do
// painel localiza só alguns endereços novos; os outros entram nas próximas.

type Ponto = { lat: number; lng: number };
const ARQ_GEO = 'config/geo.json';
const NOMINATIM = () => (process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');
/** Quantos endereços novos localizar por abertura do painel (~1 por segundo). */
const NOVOS_POR_VEZ = 6;

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function localizar(q: string): Promise<Ponto | null> {
  const u = `${NOMINATIM()}/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, {
    headers: { 'User-Agent': 'UniBolsas-painel/1.0 (unibolsas.store)', 'Accept-Language': 'pt-BR' },
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) return null;
  const [p] = (await r.json()) as { lat?: string; lon?: string }[];
  const lat = Number(p?.lat), lng = Number(p?.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** Linha reta entre dois pontos, em km. */
function kmEntre(a: Ponto, b: Ponto): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const consultaDaAgencia = (a: Agencia) => {
  const e = a.address ?? {};
  return [[e.address, e.number].filter(Boolean).join(', '), e.district, e.city?.city ?? 'São Paulo', 'SP'].filter(Boolean).join(', ');
};

const pontoDoME = (a: Agencia): Ponto | null => {
  const lat = Number(a.address?.latitude), lng = Number(a.address?.longitude);
  return a.address?.latitude != null && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lat, lng } : null;
};

/**
 * Pro painel: as agências dos Correios mais perto da loja e de casa,
 * em ordem de distância (km aproximado). A etiqueta dos Correios vale em
 * qualquer uma; a lista é só pra achar a mais prática. Vem do Melhor Envio
 * (id 1 = Correios).
 */
export async function agenciasDosCorreios(): Promise<{ pertoDaLoja: OpcaoAgencia[]; pertoDeCasa: OpcaoAgencia[] }> {
  const todas = await agenciasDa(1);
  const geo = (await lerJson<Record<string, Ponto | null>>(ARQ_GEO).catch(() => null)) ?? {};
  let novos = 0;
  let mudou = false;
  const pendentes: string[] = [];
  const ponto = async (q: string): Promise<Ponto | null> => {
    if (q in geo) return geo[q] ?? null;
    if (novos >= NOVOS_POR_VEZ) {
      pendentes.push(q);
      return null;
    }
    if (novos > 0) await espera(1100);
    novos++;
    const p = await localizar(q).catch(() => null);
    geo[q] = p;
    mudou = true;
    return p;
  };

  const origens = {
    loja: await ponto(`${STORE.street}, ${STORE.district}, São Paulo, SP`),
    casa: await ponto(`${STORE.coleta.rua}, ${STORE.coleta.bairro}, São Paulo, SP`),
  };

  // Candidatas: as mais perto pelo CEP de cada ponto (o resto está longe demais pra importar).
  const candidatas = [...new Map([...maisPerto(todas, STORE.cep, 20), ...maisPerto(todas, STORE.coleta.cep, 20)].map((a) => [a.id, a])).values()];
  const pontos = new Map<number, Ponto | null>();
  for (const a of candidatas) pontos.set(a.id, pontoDoME(a) ?? (await ponto(consultaDaAgencia(a))));
  if (mudou) await gravarJson(ARQ_GEO, geo).catch(() => undefined);
  // O que não deu tempo de localizar agora continua depois da página pronta (1 por segundo).
  if (pendentes.length) {
    after(async () => {
      for (const q of pendentes.slice(0, 40)) {
        await espera(1100);
        geo[q] = await localizar(q).catch(() => null);
      }
      await gravarJson(ARQ_GEO, geo).catch(() => undefined);
    });
  }

  const lista = (origem: Ponto | null, cep: string): OpcaoAgencia[] => {
    const porCep = maisPerto(candidatas, cep, 20);
    const comKm = porCep.map((a, ordemCep) => {
      const p = pontos.get(a.id);
      const km = origem && p ? Math.round(kmEntre(origem, p) * 10) / 10 : null;
      return { a, km, ordemCep };
    });
    // Com distância primeiro (da menor pra maior); as ainda sem, depois, pela ordem do CEP.
    comKm.sort((x, y) => (x.km ?? Infinity) - (y.km ?? Infinity) || x.ordemCep - y.ordemCep);
    return comKm.slice(0, 10).map(({ a, km }) => ({ id: a.id, nome: a.name, endereco: enderecoDaAgencia(a), mapa: mapaDaAgencia(a), km }));
  };

  return { pertoDaLoja: lista(origens.loja, STORE.cep), pertoDeCasa: lista(origens.casa, STORE.coleta.cep) };
}
