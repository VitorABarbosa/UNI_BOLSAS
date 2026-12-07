import { emailsDoPedido, type Situacao } from '@/lib/automacao/emails-pedido';

const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

const SELO: Record<Situacao, { texto: string; cor: string }> = {
  aberto: { texto: 'Aberto ✓', cor: 'bg-green-100 text-green-800' },
  clicado: { texto: 'Aberto e clicado ✓', cor: 'bg-green-100 text-green-800' },
  entregue: { texto: 'Chegou ✓', cor: 'bg-green-50 text-green-800' },
  enviado: { texto: 'Enviado', cor: 'bg-stone-100 text-stone-700' },
  atrasado: { texto: 'Entrega atrasada', cor: 'bg-amber-100 text-amber-900' },
  voltou: { texto: 'Voltou (e-mail errado?)', cor: 'bg-red-100 text-red-800' },
  spam: { texto: 'Marcado como spam', cor: 'bg-red-100 text-red-800' },
  falhou: { texto: 'Não saiu', cor: 'bg-red-100 text-red-800' },
  desconhecida: { texto: 'Enviado', cor: 'bg-stone-100 text-stone-700' },
};

/** Tudo o que a cliente recebeu por e-mail sobre o pedido, com o conteúdo e se chegou. */
export async function EmailsDaCliente({ refPedido, emailCliente }: { refPedido: string; emailCliente?: string }) {
  const { itens, aviso } = await emailsDoPedido(refPedido, emailCliente);
  return (
    <div data-emails={itens.length}>
      {itens.length === 0 ? (
        <p className="text-stone-500">Nenhum e-mail registrado para este pedido ainda.</p>
      ) : (
        <ul className="space-y-2">
          {itens.map((e, i) => {
            const selo = SELO[e.situacao];
            return (
              <li key={e.id ?? i} className="rounded-md border">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                    <span className="font-medium">{e.assunto.replace(/ · Uni Bolsas$/, '')}</span>
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${selo.cor}`}>{selo.texto}</span>
                    <span className="ml-auto text-xs text-stone-500">{e.em ? dataHora.format(new Date(e.em)) : ''}</span>
                  </summary>
                  <div className="border-t bg-stone-50 px-3 py-3 text-[13px] leading-relaxed text-stone-700">
                    <div className="mb-2 text-xs text-stone-500">Para: {e.para}</div>
                    {e.paragrafos ? (
                      <>
                        {e.titulo && <div className="mb-1 font-serif text-base text-ink">{e.titulo}</div>}
                        {e.paragrafos.map((p, k) => (
                          <p key={k} className="mb-1.5 whitespace-pre-line">
                            {p}
                          </p>
                        ))}
                        {e.destaque && (
                          <div className="my-2 border-l-2 border-amber-600 bg-white px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-stone-500">{e.destaque.rotulo}</div>
                            <div className="break-all font-mono font-semibold text-ink">{e.destaque.valor}</div>
                            {e.destaque.dica && <div className="text-xs text-stone-500">{e.destaque.dica}</div>}
                          </div>
                        )}
                        {e.itens && e.itens.length > 0 && (
                          <ul className="my-2 space-y-0.5">
                            {e.itens.map((i, k) => (
                              <li key={k}>
                                {i.qtd != null ? `${i.qtd} × ` : ''}{i.nome}
                                {i.detalhe ? ` · ${i.detalhe}` : ''} — {i.valor}
                              </li>
                            ))}
                          </ul>
                        )}
                        {e.resumo && e.resumo.length > 0 && (
                          <div className="my-2">
                            {e.resumo.map(([r, v], k) => (
                              <div key={k} className={`flex justify-between ${k === e.resumo!.length - 1 ? 'font-semibold text-ink' : ''}`}>
                                <span>{r}</span>
                                <span>{v}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {e.botao && (
                          <a href={e.botao.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs underline">
                            Botão do e-mail: {e.botao.texto}
                          </a>
                        )}
                      </>
                    ) : e.texto ? (
                      <pre className="whitespace-pre-wrap font-sans">{e.texto}</pre>
                    ) : (
                      <p className="text-stone-500">Conteúdo não disponível.</p>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {aviso && <p className="mt-2 text-xs text-amber-800">{aviso}</p>}
      <p className="mt-2 text-xs text-stone-500">
        &ldquo;Chegou&rdquo; = entregue na caixa dela. Se ela disser que não achou, peça pra olhar no spam ou em Promoções.
      </p>
    </div>
  );
}
