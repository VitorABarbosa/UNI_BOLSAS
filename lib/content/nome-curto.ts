/**
 * Nome curto da peça, pro título da página, da janela e da sacola.
 *
 * Os nomes vêm da Shopee, escritos pra busca de lá ("Bolsa Feminina Véloa Bag
 * Transversal Tiracolo de Mão Elegante Casual com Zíper Material Resistente
 * 20x14x16 cm"): no celular eram cinco linhas antes do preço. Aqui fica só o
 * começo, que é onde está o nome de verdade. O nome completo continua no
 * cadastro, no Google e em "Sobre a peça" — nada é regravado.
 */
const MAX = 44;

/** Daqui pra frente o nome da Shopee vira propaganda ou lista de usos. */
const FIM_DO_NOME =
  /\s*(?:\s[–—]\s|\s--\s|[,!.;]|\s(?:perfeit[ao]|ideal|ótim[ao]|para|com cores variadas|material|estilo|divers[ao]s cores|com diversidade)(?=\s|$))/i;

/** Palavra que não pode ficar pendurada no fim ("Bolsa de Ombro com"). */
const PENDURADA = /\s+(?:de|da|do|das|dos|com|e|em|para|a|o|ou|modelo|\+|\/|-|–)$/i;

export function nomeCurto(nome: string): string {
  const limpo = nome.replace(/\s+/g, ' ').trim();
  const tipo = limpo.split(' ')[0] ?? '';
  let n = limpo
    // "(Tamanho P Pequena!)" vira "P"; os outros parênteses são recado.
    .replace(/\(Tamanho (PP|P|M|G|GG)\b[^)]*\)/i, '$1')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\b(P Pequena|M Média|G Grande)\b/g, (t) => t[0]!)
    .replace(/\s*\b\d+ cores(?:\s+dispon\S*)?/gi, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*\b\d+(?:[.,]\d+)?(?:\s?x\s?\d+(?:[.,]\d+)?)+\s?(?:cm)?\b/gi, '')
    .replace(/\s*\b\d+\s?cm\b/gi, '')
    .replace(/\bModelo\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  // "Bolsa Lunéa Bolsa Transversal": o tipo da peça só precisa aparecer uma vez.
  if (tipo.length > 3) n = n.slice(0, tipo.length) + n.slice(tipo.length).replaceAll(` ${tipo} `, ' ');
  const fim = n.search(FIM_DO_NOME);
  if (fim >= 12) n = n.slice(0, fim);
  if (n.length > MAX) {
    const com = n.search(/\scom\s(?!branc|pret|azul|rosa|vermelh|cinza|marrom)/i);
    n = com >= 18 && com <= MAX ? n.slice(0, com) : n.slice(0, n.lastIndexOf(' ', MAX));
  }
  while (PENDURADA.test(n)) n = n.replace(PENDURADA, '');
  n = n.replace(/[\s,;:/+·–-]+$/, '');
  return n.length >= 8 ? n : limpo;
}
