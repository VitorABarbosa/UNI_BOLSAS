/**
 * Enquadramento automático das fotos de produto no quadro quadrado.
 *
 * As fotos importadas da Shopee chegam de três jeitos que ficavam ruins no
 * card e na página da bolsa:
 *  - quadradas, mas com faixas brancas "embutidas" dos lados (a foto original
 *    era em pé e foi completada com branco): a bolsa ficava estreita;
 *  - de estúdio, com a bolsa pequena no meio de muito fundo liso;
 *  - em pé (3:4, 2:3), que no quadrado ficavam pequenas com borrão dos lados.
 *
 * Aqui a foto é analisada (miniatura de ~160px): corta as bordas lisas de
 * cada lado (faixas e fundo de estúdio), acha onde está a peça e decide:
 *  - `recorte`: um quadrado em volta da peça, com folga (dá zoom quando ela é
 *    pequena e tira as faixas);
 *  - `inteira`: a peça não cabe num quadrado com folga sem cortar; mostra a
 *    foto inteira com o fundo na cor lisa da própria foto (no lugar do
 *    borrão). Nunca corta a peça;
 *  - nada: a foto já preenche o quadro (cena, foto quadrada sem bordas).
 *
 * Funções puras (recebem os pixels), testáveis sem rede; quem baixa e decodifica
 * a imagem é `enquadramento-store.ts`.
 */

export type Enquadre =
  /** Quadrado em frações da largura/altura da foto (x, y: canto; l, a: tamanho). */
  | { modo: 'recorte'; x: number; y: number; l: number; a: number }
  /** Foto inteira sobre o fundo `cor` (#rrggbb). */
  | { modo: 'inteira'; cor: string };

type Pixels = { data: Uint8Array | Buffer; largura: number; altura: number; canais: number };

/** Distância máxima (RGB) pra um pixel contar como "fundo". */
const TOL = 28;
/** Uma linha/coluna é borda lisa quando quase toda ela é da cor de fundo. */
const LISA = 0.992;
/** Folga em volta da peça, em fração do lado dela. */
const FOLGA = 0.08;
/** Zoom máximo (o recorte não fica menor que isto do lado curto da foto). */
const MENOR_RECORTE = 0.55;

function cor(p: Pixels, x: number, y: number): [number, number, number] {
  const i = (y * p.largura + x) * p.canais;
  return [p.data[i]!, p.data[i + 1]!, p.data[i + 2]!];
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** Cor mais comum (mediana por canal) de uma lista de pixels. */
function mediana(cores: [number, number, number][]): [number, number, number] {
  const m = (k: 0 | 1 | 2) => {
    const v = cores.map((c) => c[k]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)] ?? 0;
  };
  return [m(0), m(1), m(2)];
}

function linhaLisa(p: Pixels, fundo: number[], y: number, x0: number, x1: number): boolean {
  let ok = 0;
  for (let x = x0; x < x1; x++) if (dist(cor(p, x, y), fundo) <= TOL) ok++;
  return ok >= (x1 - x0) * LISA;
}

function colunaLisa(p: Pixels, fundo: number[], x: number, y0: number, y1: number): boolean {
  let ok = 0;
  for (let y = y0; y < y1; y++) if (dist(cor(p, x, y), fundo) <= TOL) ok++;
  return ok >= (y1 - y0) * LISA;
}

const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Onde está a peça: o retângulo que sobra depois de tirar as bordas lisas. */
export function areaUtil(p: Pixels) {
  const { largura: W, altura: H } = p;

  // Cor de cada borda (mediana da primeira linha/coluna).
  const topo = mediana(Array.from({ length: W }, (_, x) => cor(p, x, 0)));
  const base = mediana(Array.from({ length: W }, (_, x) => cor(p, x, H - 1)));
  const esq = mediana(Array.from({ length: H }, (_, y) => cor(p, 0, y)));
  const dir = mediana(Array.from({ length: H }, (_, y) => cor(p, W - 1, y)));

  // Anda de cada lado pra dentro enquanto a linha/coluna for lisa.
  let x0 = 0, x1 = W, y0 = 0, y1 = H;
  for (let mudou = true; mudou; ) {
    mudou = false;
    while (x0 < x1 - 2 && colunaLisa(p, esq, x0, y0, y1)) { x0++; mudou = true; }
    while (x1 - 1 > x0 + 2 && colunaLisa(p, dir, x1 - 1, y0, y1)) { x1--; mudou = true; }
    while (y0 < y1 - 2 && linhaLisa(p, topo, y0, x0, x1)) { y0++; mudou = true; }
    while (y1 - 1 > y0 + 2 && linhaLisa(p, base, y1 - 1, x0, x1)) { y1--; mudou = true; }
  }
  return { x0, x1, y0, y1, topo, base, esq, dir };
}

/**
 * Decide o enquadramento a partir dos pixels (de preferência já reduzidos:
 * ~160px no lado maior). `null` = a foto já fica boa como está.
 */
export function enquadrar(p: Pixels): Enquadre | null {
  const e = decidir(p);
  // Sem efeito visível: recorte do tamanho da foto toda, ou foto quadrada
  // "inteira" (o quadro já é o dela).
  if (e?.modo === 'recorte' && e.l >= 0.985 && e.a >= 0.985) return null;
  if (e?.modo === 'inteira' && p.largura === p.altura) return null;
  return e;
}

function decidir(p: Pixels): Enquadre | null {
  const { largura: W, altura: H } = p;
  if (W < 8 || H < 8) return null;
  const { x0, x1, y0, y1, topo, base, esq, dir } = areaUtil(p);
  const pl = x1 - x0, pa = y1 - y0;
  // Quase tudo é fundo liso (foto lavada, ícone): não mexe.
  if (pl < W * 0.15 || pa < H * 0.15) return null;

  const curto = Math.min(W, H);
  const lado = Math.max(pl, pa) * (1 + 2 * FOLGA);
  const aparou = x0 > 0 || y0 > 0 || x1 < W || y1 < H;

  // A peça cabe inteira num quadrado dentro da foto: recorta em volta dela,
  // com a folga que couber (sem nunca cortar a peça).
  if (Math.max(pl, pa) <= curto) {
    const c = Math.max(Math.min(lado, curto), curto * MENOR_RECORTE);
    // Foto quadrada que já está cheia (corte de menos de 6%) não ganha nada
    // aqui — mas ainda pode ser uma cena entre faixas (logo abaixo).
    if (aparou && !(W === H && c >= curto * 0.94)) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const x = Math.min(Math.max(cx - c / 2, 0), W - c);
      const y = Math.min(Math.max(cy - c / 2, 0), H - c);
      return { modo: 'recorte', x: r3(x / W), y: r3(y / H), l: r3(c / W), a: r3(c / H) };
    }
  }

  // Cena em pé (ou deitada) — foto de ambiente que enche as pontas, não peça
  // sobre fundo liso: recorta o quadrado do meio dela, como no Instagram. Só
  // quando as duas pontas do lado comprido são "cheias" (quase nada da cor de
  // fundo); numa bolsa sobre fundo branco a ponta é quase toda branca e aqui
  // não entra, então a peça nunca é cortada.
  const emPe = pa > pl;
  // As pontas do lado comprido chegam (quase) na borda da foto.
  const encheAsPontas = emPe ? y0 <= H * 0.12 && y1 >= H * 0.88 : x0 <= W * 0.12 && x1 >= W * 0.88;
  if (encheAsPontas && Math.min(pl, pa) / Math.max(pl, pa) >= 0.5) {
    const fundoLado = emPe ? [esq, dir] : [topo, base];
    const cheia = (k: number) => {
      let n = 0, t = 0;
      if (emPe) for (let x = x0; x < x1; x++, t++) { const c = cor(p, x, k); if (dist(c, fundoLado[0]!) > TOL && dist(c, fundoLado[1]!) > TOL) n++; }
      else for (let y = y0; y < y1; y++, t++) { const c = cor(p, k, y); if (dist(c, fundoLado[0]!) > TOL && dist(c, fundoLado[1]!) > TOL) n++; }
      return t ? n / t : 0;
    };
    const ini = emPe ? y0 : x0;
    const fim = (emPe ? y1 : x1) - 1;
    // Sem faixa nenhuma dos lados: a foto é a cena de ponta a ponta (uma peça
    // sobre fundo liso teria as laterais aparadas, ou caberia no quadrado).
    const semFaixas = emPe ? x0 === 0 && x1 === W : y0 === 0 && y1 === H;
    if (semFaixas || (cheia(ini) >= 0.45 && cheia(fim) >= 0.45)) {
      const c = Math.min(pl, pa);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const x = Math.min(Math.max(cx - c / 2, 0), W - c);
      const y = Math.min(Math.max(cy - c / 2, 0), H - c);
      return { modo: 'recorte', x: r3(x / W), y: r3(y / H), l: r3(c / W), a: r3(c / H) };
    }
  }

  // Comprida demais pra um quadrado: foto inteira sobre o fundo liso dela, se
  // as bordas laterais (ou de cima e de baixo) forem lisas e da mesma cor.
  const lateral = pa > pl ? [esq, dir] : [topo, base];
  if (aparou && dist(lateral[0]!, lateral[1]!) <= TOL) {
    return { modo: 'inteira', cor: hex(lateral[0]!.map((v, k) => (v + lateral[1]![k]!) / 2)) };
  }
  return null;
}
