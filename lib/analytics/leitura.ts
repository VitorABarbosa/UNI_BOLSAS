/**
 * Quanto tempo a pessoa ficou na página de uma bolsa e até onde desceu.
 *
 * Só faixas, nunca o tempo exato: é o que basta pra saber se quem chega do
 * anúncio lê a página ou sai antes de ver o preço, e não descreve ninguém.
 * O navegador manda os índices; o servidor só aceita os que existem aqui.
 */
export const FAIXAS_DE_TEMPO = [
  { ate: 5, nome: 'Menos de 5 segundos' },
  { ate: 15, nome: '5 a 15 segundos' },
  { ate: 45, nome: '15 a 45 segundos' },
  { ate: 120, nome: '45 segundos a 2 minutos' },
  { ate: Infinity, nome: 'Mais de 2 minutos' },
] as const;

/** A parte mais baixa da página que apareceu na tela, de cima pra baixo. */
export const PARTES_DA_PAGINA = [
  { seletor: null, nome: 'Só a foto' },
  { seletor: '.uni-pdp .uni-add-btn', nome: 'Viram o botão Comprar' },
  { seletor: '.uni-pdp-descricao', nome: 'Chegaram à descrição' },
  { seletor: '.uni-pdp-related', nome: 'Chegaram às outras bolsas' },
] as const;

export type Leitura = { tempo: number; parte: number };

/** Leituras somadas: quantas em cada faixa de tempo e em cada parte. */
export type LeiturasDaPagina = { tempo: number[]; parte: number[] };

export const faixaDoTempo = (segundos: number) => FAIXAS_DE_TEMPO.findIndex((f) => segundos < f.ate);

export const semLeituras = (): LeiturasDaPagina => ({
  tempo: FAIXAS_DE_TEMPO.map(() => 0),
  parte: PARTES_DA_PAGINA.map(() => 0),
});

const indice = (v: unknown, tamanho: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < tamanho;

export const leituraValida = (tempo: unknown, parte: unknown): Leitura | null =>
  indice(tempo, FAIXAS_DE_TEMPO.length) && indice(parte, PARTES_DA_PAGINA.length) ? { tempo, parte } : null;

export function somarLeituras(em: Record<string, LeiturasDaPagina>, de: Record<string, LeiturasDaPagina>): void {
  for (const [path, l] of Object.entries(de)) {
    const t = (em[path] ??= semLeituras());
    l.tempo.forEach((v, i) => (t.tempo[i] = (t.tempo[i] ?? 0) + v));
    l.parte.forEach((v, i) => (t.parte[i] = (t.parte[i] ?? 0) + v));
  }
}
