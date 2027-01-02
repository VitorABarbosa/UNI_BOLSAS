/**
 * Como os pedidos são embalados, para calcular o frete.
 *
 * Bolsa é leve e ocupa espaço: no frete, quase sempre manda o "peso cubado"
 * (C × L × A ÷ 6000), não o peso da balança. Caixa grande demais = frete
 * caro à toa. Por isso há três tamanhos, e o pedido vai no menor que serve.
 *
 * AJUSTE AQUI: medidas das caixas que a loja usa. Peso e medida de cada bolsa
 * vêm do cadastro e da descrição dela (`fisicoDaPeca`).
 */

export type Caixa = { nome: string; altura: number; largura: number; comprimento: number; /** peso da caixa vazia */ tara: number };

export const CAIXAS: Caixa[] = [
  { nome: 'P', altura: 25, largura: 30, comprimento: 40, tara: 0.3 },
  { nome: 'M', altura: 30, largura: 40, comprimento: 50, tara: 0.5 },
  { nome: 'G', altura: 40, largura: 50, comprimento: 60, tara: 0.8 },
];

/** Quanto da caixa dá pra ocupar de verdade (bolsa não encaixa sem folga). */
const APROVEITAMENTO = 0.85;
/** Peças numa caixa só, em kg: os Correios aceitam até 30 kg com a embalagem. */
const KG_POR_CAIXA = 28;

/** Médias por categoria, para a peça que não diz medida nem peso em lugar nenhum. */
const MEDIAS: Record<string, Fisico> = {
  bolsas: { litros: 4, kg: 0.5 },
  mochilas: { litros: 7, kg: 0.7 },
  esportivas: { litros: 10, kg: 0.6 },
  malas: { litros: 45, kg: 3 },
  kits: { litros: 6, kg: 0.8 },
};
const MEDIA_PADRAO: Fisico = { litros: 6, kg: 0.6 };
/** Necessaire de plástico (21 × 16 cm): vai vazia e achatada, uma sobre a outra. */
const NECESSAIRE: Fisico = { litros: 0.8, kg: 0.1 };

/** O que a peça ocupa na caixa e quanto pesa. */
export type Fisico = { litros: number; kg: number };

const numero = (txt: string) => Number(txt.replace(',', '.'));

/** "420 g", "0,5 kg", "1.2kg" → kg. */
export function lerPeso(txt: string | null | undefined): number | null {
  const m = txt?.match(/(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i);
  if (!m) return null;
  const kg = m[2]!.toLowerCase() === 'g' ? numero(m[1]!) / 1000 : numero(m[1]!);
  return kg > 0.01 && kg < 40 ? kg : null;
}

/** "Peso: 520 g" no meio da descrição. "Suporta peso de até 8 kg" não conta. */
function pesoNoTexto(txt: string): number | null {
  for (const m of txt.matchAll(/([^\n]{0,24})\bpeso([^\d\n]{0,15})(\d+(?:[.,]\d+)?\s*(?:kg|g)\b)/gi)) {
    if (/suport|aguent|capacidade|limite|m[áa]xim|at[ée]\b/i.test(m[1]! + m[2]!)) continue;
    const kg = lerPeso(m[3]);
    if (kg) return kg;
  }
  return null;
}

/** Comprimento, altura e largura em cm. Sem a largura, fica `null`. */
type Medidas = [number, number, number | null];
const MEDIDA = /\d+(?:[.,]\d+)?/g;
const plausivel = (n: number) => n >= 3 && n <= 120;

/** "28 × 18 × 9 cm", "54cmx34cmx31cm", "22x27". */
function medidasSoltas(txt: string): Medidas | null {
  const n = (txt.match(MEDIDA) ?? []).map(numero).filter(plausivel);
  return n.length >= 2 ? [n[0]!, n[1]!, n[2] ?? null] : null;
}

/** "Comprimento: 39 cm / Altura: 21 cm / Largura: 21 cm", ou "27 cm de altura". */
function medidasNoTexto(txt: string): Medidas | null {
  const acha = (nome: string) => {
    const m = txt.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*cm\\s+de\\s+(?:${nome})`, 'i')) ?? txt.match(new RegExp(`(?:${nome})[^\\d\\n]{0,20}(\\d+(?:[.,]\\d+)?)\\s*cm`, 'i'));
    const n = m ? numero(m[1]!) : 0;
    return plausivel(n) ? n : null;
  };
  const n = [acha('comprimento'), acha('altura'), acha('largura'), acha('profundidade')].filter((x) => x !== null);
  return n.length >= 2 ? [n[0]!, n[1]!, n[2] ?? null] : null;
}

/** "Bolsa de Praia Transparente 39x21x21cm". */
const medidasNoNome = (nome: string) => {
  const m = nome.match(/\d+(?:[.,]\d+)?(?:\s*(?:cm)?\s*[x×]\s*\d+(?:[.,]\d+)?){1,2}\s*cm/i);
  return m ? medidasSoltas(m[0]) : null;
};

export type DadosDaPeca = {
  nome?: string | null;
  categoria?: string | null;
  /** Campos do cadastro: quando preenchidos, valem mais que a descrição. */
  peso?: string | null;
  medidas?: string | null;
  descricao?: string | null;
};

/**
 * Peso e espaço de UMA peça, do jeito que ela vai na caixa: vazia.
 *
 * Vale o que estiver escrito, nesta ordem: cadastro, descrição, nome. O peso
 * que faltar é estimado pelo tamanho. E a medida do anúncio é a da bolsa
 * cheia, então o espaço depende do tipo:
 * - praia e necessaire (plástico mole): achatada, uns 2,4 cm de altura;
 * - viagem e academia (tecido): dobrada, e quem manda é o peso do tecido;
 * - as outras: a frente inteira, com a lateral apertada a 60%.
 *
 * As contas foram calibradas com as peças da loja: reproduzem as médias usadas
 * antes (4 L e 0,5 kg por bolsa) e os pesos informados das bolsas esportivas.
 */
export function fisicoDaPeca(p: DadosDaPeca): Fisico {
  const nome = p.nome ?? '';
  const descricao = p.descricao ?? '';
  const pesoDito = lerPeso(p.peso) ?? pesoNoTexto(descricao);
  if (/^\s*n[eé]cess?aire/i.test(nome)) return { litros: NECESSAIRE.litros, kg: pesoDito ?? NECESSAIRE.kg };

  const medidas = medidasSoltas(p.medidas ?? '') ?? medidasNoTexto(descricao) ?? medidasNoNome(nome);
  const [c, a, l] = medidas ?? [0, 0, null];

  // Mala rígida não dobra: ocupa o tamanho dela.
  if (p.categoria === 'malas') {
    const media = MEDIAS.malas!;
    return { litros: medidas && l ? (c * a * l) / 1000 : media.litros, kg: pesoDito ?? media.kg };
  }

  if (/transparente|\bpvc\b/i.test(nome) && medidas) {
    const litros = (c * (a + (l ?? a) / 2) * 2.4) / 1000;
    const kit = /necess?aire/i.test(nome) ? NECESSAIRE : { litros: 0, kg: 0 };
    return { litros: litros + kit.litros, kg: pesoDito ?? litros * 0.125 + kit.kg };
  }

  if (p.categoria === 'esportivas' || /\bviagem\b|academia|fitness|\bsport\b/i.test(nome)) {
    const cheia = medidas ? (c * a * (l ?? a)) / 1000 : null;
    const kg = pesoDito ?? (cheia ? 0.18 + cheia * 0.008 : MEDIAS.esportivas!.kg);
    const dobrada = pesoDito || cheia ? kg / 0.06 : MEDIAS.esportivas!.litros;
    return { litros: Math.min(dobrada, cheia ?? Infinity), kg };
  }

  const media = MEDIAS[p.categoria ?? ''] ?? MEDIA_PADRAO;
  if (!medidas) return { litros: media.litros, kg: pesoDito ?? media.kg };
  const [lateral, x, y] = [c, a, l ?? 10].sort((m, n) => m - n) as [number, number, number];
  const pele = 2 * (x * y + x * lateral + y * lateral);
  return { litros: (x * y * Math.max(4, lateral * 0.6)) / 1000, kg: pesoDito ?? 0.2 + pele * 0.00014 };
}

export type Volume = { caixa: string; altura: number; largura: number; comprimento: number; peso: number };

/** Litros que dá pra ocupar de verdade numa caixa dessas medidas. */
export const capacidade = (c: Pick<Caixa, 'altura' | 'largura' | 'comprimento'>) => ((c.altura * c.largura * c.comprimento) / 1000) * APROVEITAMENTO;

/**
 * Distribui as peças em caixas: tudo numa caixa só, a menor que couber; se
 * não couber nem na maior (ou pesar demais), enche caixas e o resto vai na
 * menor que servir.
 */
export function embalar(pecas: (Fisico & { qty: number })[]): Volume[] {
  const litros = pecas.reduce((s, p) => s + p.litros * p.qty, 0);
  const kg = pecas.reduce((s, p) => s + p.kg * p.qty, 0);
  if (litros <= 0) return [];
  const maior = CAIXAS[CAIXAS.length - 1]!;
  const volumes: Volume[] = [];
  let restoL = litros;
  // Peso dividido na proporção do volume de cada caixa.
  const pesoPorLitro = kg / litros;
  const cheia = Math.min(capacidade(maior), KG_POR_CAIXA / pesoPorLitro);
  while (restoL > cheia) {
    volumes.push(volume(CAIXAS.find((c) => capacidade(c) >= cheia) ?? maior, cheia * pesoPorLitro));
    restoL -= cheia;
  }
  const caixa = CAIXAS.find((c) => capacidade(c) >= restoL) ?? maior;
  volumes.push(volume(caixa, restoL * pesoPorLitro));
  return volumes;
}

function volume(c: Caixa, kgPecas: number): Volume {
  return {
    caixa: c.nome,
    altura: c.altura,
    largura: c.largura,
    comprimento: c.comprimento,
    peso: Math.round((kgPecas + c.tara) * 100) / 100,
  };
}

/** "1 caixa P", "2 caixas G + 1 caixa M" — pra quem vai embalar. */
export function resumoCaixas(v: Volume[]): string {
  const cont = new Map<string, number>();
  for (const x of v) cont.set(x.caixa, (cont.get(x.caixa) ?? 0) + 1);
  return [...cont].map(([c, n]) => `${n} ${n === 1 ? 'caixa' : 'caixas'} ${c}`).join(' + ');
}
