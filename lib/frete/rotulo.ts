/**
 * Como o frete aparece escrito. Nos Correios o que a cliente conhece é o
 * serviço (PAC, SEDEX); nas outras, é a transportadora — os serviços delas
 * têm nomes que não dizem nada (".Package", "Standard").
 *
 * Roda nos dois lados (checkout e servidor).
 */
type Opcao = { nome: string; transportadora: string };

export const ehCorreios = (o: Pick<Opcao, 'transportadora'>) => /correios/i.test(o.transportadora);

/** "PAC", "Jadlog". */
export const freteCurto = (o: Opcao) => (ehCorreios(o) ? o.nome : o.transportadora);

/** "Correios PAC", "Jadlog". */
export const freteCompleto = (o: Opcao) => (ehCorreios(o) ? `${o.transportadora} ${o.nome}` : o.transportadora);

type ComPreco = { id: number; preco: number; prazoMin: number; prazoMax: number };

/**
 * O que ajuda a decidir entre as opções: qual custa menos e qual chega antes.
 * Só com mais de uma opção; a que já sai de graça não precisa de selo.
 */
export function selosDoFrete(opcoes: ComPreco[]): Map<number, 'Mais barato' | 'Mais rápido'> {
  const selos = new Map<number, 'Mais barato' | 'Mais rápido'>();
  if (opcoes.length < 2) return selos;
  const barata = opcoes.reduce((a, b) => (b.preco < a.preco ? b : a));
  const rapida = opcoes.reduce((a, b) => ((b.prazoMax - a.prazoMax || b.prazoMin - a.prazoMin || b.preco - a.preco) < 0 ? b : a));
  if (barata.preco > 0) selos.set(barata.id, 'Mais barato');
  if (rapida.prazoMax < barata.prazoMax) selos.set(rapida.id, 'Mais rápido');
  return selos;
}
