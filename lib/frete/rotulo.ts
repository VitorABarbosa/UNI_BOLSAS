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
