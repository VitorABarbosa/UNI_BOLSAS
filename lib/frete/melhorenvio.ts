import 'server-only';
import { STORE } from '@/lib/content/store';
import { soDigitos } from '@/lib/contas/regras';
import type { Volume } from '@/lib/frete/caixas';

/**
 * Cotação de frete no Melhor Envio (Correios, Jadlog e outras).
 *
 * Token: melhorenvio.com.br → Configurações → Permissões de acesso → gerar
 * token com "shipping-calculate". Vai em `MELHORENVIO_TOKEN`, só no servidor.
 * `MELHORENVIO_AMBIENTE=sandbox` usa o ambiente de testes deles.
 */

export function base(): string {
  if (process.env.MELHORENVIO_API_URL) return process.env.MELHORENVIO_API_URL.replace(/\/+$/, '');
  return process.env.MELHORENVIO_AMBIENTE === 'sandbox' ? 'https://sandbox.melhorenvio.com.br' : 'https://melhorenvio.com.br';
}

/** Cabeçalhos de toda chamada ao Melhor Envio. */
export function cabecalhosME(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.MELHORENVIO_TOKEN}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    // O Melhor Envio pede nome da aplicação e um contato técnico.
    'User-Agent': `Uni Bolsas (${process.env.MELHORENVIO_CONTATO || 'contato@unibolsas.store'})`,
  };
}

export function melhorEnvioConfigurado(): boolean {
  return !!process.env.MELHORENVIO_TOKEN;
}

export type OpcaoFrete = {
  id: number;
  nome: string;
  transportadora: string;
  /** id da transportadora no Melhor Envio (1 = Correios). */
  empresaId: number;
  preco: number;
  /** dias úteis, já com o dia de separação somado */
  prazoMin: number;
  prazoMax: number;
  /** Frete grátis: quanto custaria (o `preco` vira 0). */
  precoOriginal?: number;
};

type RespostaServico = {
  id: number;
  name: string;
  price?: string;
  custom_price?: string;
  delivery_time?: number;
  custom_delivery_time?: number;
  delivery_range?: { min: number; max: number };
  custom_delivery_range?: { min: number; max: number };
  company?: { id?: number; name: string };
  error?: string;
};

export type PedidoDeFrete = { cepDestino: string; volumes: Volume[]; valorDeclarado: number };

/**
 * Serviços que a loja não consegue despachar sozinha: os de coleta (alguém
 * teria que esperar o caminhão) e o "Centralizado" da Jadlog, que só aceita a
 * caixa num ponto específico do Melhor Envio.
 */
const SERVICO_FORA = /coleta|centraliz/i;

/** Dia útil que a loja leva pra separar antes de postar. */
const DIAS_SEPARACAO = 1;

/**
 * Cota o envio de `volumes` (as caixas já montadas) da origem da loja até o
 * CEP. Devolve as opções sem erro de TODAS as transportadoras ativas na conta
 * do Melhor Envio, da mais barata pra mais cara. O que a cliente vê é
 * decidido em `opcoesDoSite` (lib/frete/transportadoras.ts).
 */
export async function cotarFrete(p: PedidoDeFrete): Promise<OpcaoFrete[]> {
  const token = process.env.MELHORENVIO_TOKEN;
  if (!token) throw new Error('MELHORENVIO_TOKEN não configurado');
  const corpo = {
    from: { postal_code: soDigitos(STORE.coleta.cep) },
    to: { postal_code: soDigitos(p.cepDestino) },
    volumes: p.volumes.map((v) => ({ height: v.altura, width: v.largura, length: v.comprimento, weight: v.peso })),
    options: {
      // Seguro pelo valor das peças: sem ele, extravio não é ressarcido.
      insurance_value: Math.round(p.valorDeclarado * 100) / 100,
      receipt: false,
      own_hand: false,
    },
  };
  const r = await fetch(`${base()}/api/v2/me/shipment/calculate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      // O Melhor Envio pede nome da aplicação e um contato técnico.
      'User-Agent': `Uni Bolsas (${process.env.MELHORENVIO_CONTATO || 'contato@unibolsas.store'})`,
    },
    body: JSON.stringify(corpo),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) throw new Error(`Melhor Envio respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const lista = (await r.json()) as RespostaServico[];
  return (Array.isArray(lista) ? lista : [])
    .filter((s) => !s.error && Number(s.custom_price ?? s.price) > 0)
    .filter((s) => !SERVICO_FORA.test(s.name))
    .map((s) => {
      const faixa = s.custom_delivery_range ?? s.delivery_range;
      const dias = s.custom_delivery_time ?? s.delivery_time ?? faixa?.max ?? 0;
      return {
        id: s.id,
        nome: s.name,
        transportadora: s.company?.name ?? '',
        empresaId: s.company?.id ?? 0,
        preco: Math.round(Number(s.custom_price ?? s.price) * 100) / 100,
        prazoMin: (faixa?.min ?? dias) + DIAS_SEPARACAO,
        prazoMax: (faixa?.max ?? dias) + DIAS_SEPARACAO,
      };
    })
    .sort((a, b) => a.preco - b.preco);
}

export function prazoEmTexto(o: Pick<OpcaoFrete, 'prazoMin' | 'prazoMax'>): string {
  return o.prazoMin === o.prazoMax ? `${o.prazoMax} dias úteis` : `${o.prazoMin} a ${o.prazoMax} dias úteis`;
}
