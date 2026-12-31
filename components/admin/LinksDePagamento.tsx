'use client';

import { LOJA_FISICA } from '@/lib/content/store';
import Image from 'next/image';
import { ShoppingBag } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useAcao } from '@/hooks/useAcao';
import { cancelarLink, criarLink, type LinkCriado } from '@/app/admin/_actions/links';
import { DIAS_DO_LINK, dividirValor, lerReais, pecasDoLink, totalDoLink } from '@/lib/checkout/links-tipos';
import { contarPecas } from '@/lib/content/atacado';
import { formatarTelefone } from '@/lib/contas/regras';
import { formatPriceBRL } from '@/lib/format';
import { publicImageUrl } from '@/lib/supabase/image-url';

export type PecaDoSite = {
  id: string;
  nome: string;
  preco: number;
  imagem: string | null;
  cores: { nome: string; esgotada: boolean }[];
  tamanhos: string[];
};
type Categoria = { id: string; nome: string };

type Linha = {
  chave: number;
  /** null = peça que não está no site. */
  peca: PecaDoSite | null;
  nome: string;
  categoriaId: string;
  cor: string;
  tamanho: string;
  qty: string;
  preco: string;
};

const campo = 'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base md:text-sm';
const principal = 'rounded-md bg-stone-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50';
const secundario = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-xs font-medium disabled:opacity-50';

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const emReais = (n: number) => n.toFixed(2).replace('.', ',');
const quantas = (v: string) => (/^\d{1,3}$/.test(v.trim()) ? Number(v) : 0);

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    window.prompt('Copie:', texto);
  }
}

function BotaoCopiar({ texto, children, className }: { texto: string; children: string; className: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await copiarTexto(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }}
    >
      {copiado ? 'Copiado ✓' : children}
    </button>
  );
}

/** Monta o pedido combinado por fora e gera o link pra cliente pagar pelo site. */
export function NovoLinkDePagamento({ pecas, categorias }: { pecas: PecaDoSite[]; categorias: Categoria[] }) {
  const proxima = useRef(1);
  // "Só o valor": a venda já foi fechada, e listar peça por peça demora.
  const [modo, setModo] = useState<'valor' | 'pecas'>('valor');
  const [valor, setValor] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [tipo, setTipo] = useState(
    () => (categorias.find((c) => /^bolsas?$/i.test(c.nome.trim())) ?? categorias.find((c) => /bolsa/i.test(c.nome)) ?? categorias[0])?.id ?? '',
  );
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [busca, setBusca] = useState('');
  const [entrega, setEntrega] = useState<'retirada' | 'envio'>(LOJA_FISICA ? 'retirada' : 'envio');
  const [frete, setFrete] = useState('');
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [criado, setCriado] = useState<LinkCriado | null>(null);
  const [criando, start] = useAcao();

  const achadas = useMemo(() => {
    const termos = semAcento(busca).split(/\s+/).filter(Boolean);
    if (termos.length === 0) return [];
    return pecas.filter((p) => termos.every((t) => semAcento(p.nome).includes(t))).slice(0, 8);
  }, [busca, pecas]);

  const incluir = (peca: PecaDoSite | null) => {
    setLinhas((l) => [
      ...l,
      { chave: proxima.current++, peca, nome: '', categoriaId: '', cor: '', tamanho: '', qty: '1', preco: peca && peca.preco > 0 ? emReais(peca.preco) : '' },
    ]);
    setBusca('');
    setErro(null);
  };
  const mudar = (chave: number, x: Partial<Linha>) => {
    setLinhas((l) => l.map((i) => (i.chave === chave ? { ...i, ...x } : i)));
    setErro(null);
  };

  const contas =
    modo === 'valor' ? dividirValor(lerReais(valor) ?? 0, quantas(quantidade)) : linhas.map((l) => ({ qty: quantas(l.qty), preco: lerReais(l.preco) ?? 0 }));
  const valorFrete = entrega === 'envio' ? (lerReais(frete) ?? 0) : 0;
  const total = totalDoLink({ itens: contas as Parameters<typeof totalDoLink>[0]['itens'], entrega, frete: valorFrete });

  const criar = () => {
    setErro(null);
    // Campo em branco não pode virar "frete grátis" sem a loja perceber.
    if (entrega === 'envio' && lerReais(frete) === null) {
      setErro('Coloque o valor do frete combinado (0 se for grátis).');
      return;
    }
    start(async () => {
      const r = await criarLink({
        itens:
          modo === 'valor'
            ? contas.map((c) => ({
                productId: null,
                nome: categorias.find((x) => x.id === tipo)?.nome ?? '',
                categoriaId: tipo || null,
                cor: null,
                tamanho: null,
                ...c,
              }))
            : linhas.map((l, k) => ({
                productId: l.peca?.id ?? null,
                nome: l.nome,
                categoriaId: l.categoriaId || null,
                cor: l.cor || null,
                tamanho: l.tamanho || null,
                qty: contas[k]!.qty,
                preco: contas[k]!.preco,
              })),
        entrega,
        frete: valorFrete,
        nome,
        telefone,
      }).catch(() => ({ ok: false as const, erro: 'Sem conexão com o site. Confira a internet e tente de novo.' }));
      if (r.ok) setCriado(r.link);
      else setErro(r.erro);
    });
  };

  const comecarOutro = () => {
    setCriado(null);
    setLinhas([]);
    setValor('');
    setQuantidade('1');
    setEntrega('retirada');
    setFrete('');
    setNome('');
    setTelefone('');
  };

  if (criado) {
    return (
      <section className="space-y-3 rounded-lg border border-green-300 bg-white p-4 text-sm" data-link-criado={criado.ref}>
        <h2 className="text-base font-semibold">Link pronto. Agora é só mandar para a cliente</h2>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-[#e7f6e9] px-3 py-2 font-sans text-[13px] leading-relaxed text-stone-800">
          {criado.mensagem}
        </pre>
        <div className="flex flex-wrap gap-2">
          <a href={criado.whats} target="_blank" rel="noreferrer" className="rounded-md bg-[#25D366] px-4 py-2.5 text-sm font-medium text-white">
            Mandar no WhatsApp
          </a>
          <BotaoCopiar texto={criado.url} className={principal}>
            Copiar só o link
          </BotaoCopiar>
          <BotaoCopiar texto={criado.mensagem} className={secundario}>
            Copiar a mensagem
          </BotaoCopiar>
          <a href={criado.url} target="_blank" rel="noreferrer" className={secundario + ' inline-flex items-center'}>
            Ver como ela vê
          </a>
        </div>
        <button type="button" className="text-xs underline" onClick={comecarOutro}>
          Criar outro link
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-lg border bg-white p-4 text-sm">
      <div>
        <h2 className="text-base font-semibold">Novo link</h2>
        <p className="mt-1 text-stone-500">
          Para venda combinada por fora. A cliente abre o link, preenche os dados dela e paga com Pix, cartão ou boleto, sem criar conta. Pago, o pedido aparece
          em Pedidos.
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 font-medium">O que a cliente vai pagar</legend>
        <div className="flex flex-wrap gap-2">
          {(['valor', 'pecas'] as const).map((m) => (
            <label
              key={m}
              className={`cursor-pointer rounded-md border px-3 py-2 ${modo === m ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300'}`}
            >
              <input
                type="radio"
                name="modo"
                className="sr-only"
                checked={modo === m}
                onChange={() => {
                  setModo(m);
                  setErro(null);
                }}
              />
              {m === 'valor' ? 'Só o valor' : 'Peça por peça'}
            </label>
          ))}
        </div>
        {modo === 'valor' && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <Rotulo texto={entrega === 'envio' ? 'Valor total das peças, sem o frete (R$)' : 'Valor total (R$)'}>
                  <input
                    inputMode="decimal"
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value);
                      setErro(null);
                    }}
                    placeholder="0,00"
                    className={campo}
                  />
                </Rotulo>
              </div>
              <Rotulo texto="Quantas peças">
                <input
                  inputMode="numeric"
                  value={quantidade}
                  onChange={(e) => {
                    setQuantidade(e.target.value.replace(/\D/g, '').slice(0, 3));
                    setErro(null);
                  }}
                  className={campo}
                />
              </Rotulo>
              <Rotulo texto="Tipo">
                <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo}>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </Rotulo>
            </div>
            <p className="text-xs text-stone-500">A quantidade e o tipo vão na nota fiscal.</p>
          </>
        )}
      </fieldset>

      {modo === 'pecas' && (
        <div className="space-y-2">
          <h3 className="font-medium">Peças</h3>
          <div className="relative">
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (achadas[0]) incluir(achadas[0]);
              }}
              placeholder="Buscar peça do site pelo nome"
              aria-label="Buscar peça do site pelo nome"
              className={campo}
            />
            {busca.trim() && (
              <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-md border bg-white shadow-lg">
                {achadas.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => incluir(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-stone-50">
                      <Foto imagem={p.imagem} />
                      <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                      <span className="shrink-0 text-stone-500">{formatPriceBRL(p.preco)}</span>
                    </button>
                  </li>
                ))}
                {achadas.length === 0 && <li className="px-3 py-3 text-stone-500">Nenhuma peça com esse nome no site.</li>}
              </ul>
            )}
          </div>

          {linhas.length > 0 && (
            <ul className="divide-y rounded-md border">
              {linhas.map((l, k) => (
                <li key={l.chave} className="flex gap-3 p-3">
                  <Foto imagem={l.peca?.imagem ?? null} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      {l.peca ? (
                        <span className="line-clamp-2 font-medium">{l.peca.nome}</span>
                      ) : (
                        <input
                          value={l.nome}
                          onChange={(e) => mudar(l.chave, { nome: e.target.value })}
                          placeholder="Nome da peça (vai na nota)"
                          aria-label="Nome da peça"
                          maxLength={120}
                          className={campo}
                        />
                      )}
                      <button
                        type="button"
                        className="shrink-0 py-1 text-xs text-stone-500 underline"
                        onClick={() => setLinhas((x) => x.filter((i) => i.chave !== l.chave))}
                      >
                        Tirar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {l.peca ? (
                        l.peca.cores.length > 0 && (
                          <Rotulo texto="Cor">
                            <select value={l.cor} onChange={(e) => mudar(l.chave, { cor: e.target.value })} className={campo}>
                              <option value="">Sortidas</option>
                              {l.peca.cores.map((c) => (
                                <option key={c.nome} value={c.nome}>
                                  {c.nome}
                                  {c.esgotada ? ' (esgotada no site)' : ''}
                                </option>
                              ))}
                            </select>
                          </Rotulo>
                        )
                      ) : (
                        <Rotulo texto="Categoria">
                          <select value={l.categoriaId} onChange={(e) => mudar(l.chave, { categoriaId: e.target.value })} className={campo}>
                            <option value="">Escolha</option>
                            {categorias.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        </Rotulo>
                      )}
                      {l.peca && l.peca.tamanhos.length > 1 && (
                        <Rotulo texto="Tamanho">
                          <select value={l.tamanho} onChange={(e) => mudar(l.chave, { tamanho: e.target.value })} className={campo}>
                            <option value="">Sortidos</option>
                            {l.peca.tamanhos.map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </Rotulo>
                      )}
                      <Rotulo texto="Quantidade">
                        <input
                          inputMode="numeric"
                          value={l.qty}
                          onChange={(e) => mudar(l.chave, { qty: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                          className={campo}
                        />
                      </Rotulo>
                      <Rotulo texto="Preço de cada (R$)">
                        <input
                          inputMode="decimal"
                          value={l.preco}
                          onChange={(e) => mudar(l.chave, { preco: e.target.value })}
                          placeholder="0,00"
                          className={campo}
                        />
                      </Rotulo>
                    </div>
                    <div className="text-xs text-stone-500">
                      {l.peca && l.peca.preco > 0 && contas[k]!.preco !== l.peca.preco ? `No site: ${formatPriceBRL(l.peca.preco)} · ` : ''}
                      Subtotal <strong className="text-stone-800">{formatPriceBRL(contas[k]!.qty * contas[k]!.preco)}</strong>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={secundario} onClick={() => incluir(null)}>
            + Peça que não está no site
          </button>
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">Entrega</legend>
        <div className="flex flex-wrap items-center gap-2">
          {(LOJA_FISICA ? (['retirada', 'envio'] as const) : (['envio'] as const)).map((e) => (
            <label
              key={e}
              className={`cursor-pointer rounded-md border px-3 py-2 ${entrega === e ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300'}`}
            >
              <input type="radio" name="entrega" className="sr-only" checked={entrega === e} onChange={() => setEntrega(e)} />
              {e === 'retirada' ? 'Retira na loja' : 'Envio'}
            </label>
          ))}
          {entrega === 'envio' && (
            <label className="flex items-center gap-2">
              <span className="text-stone-600">Frete combinado (R$)</span>
              <input
                inputMode="decimal"
                value={frete}
                onChange={(e) => {
                  setFrete(e.target.value);
                  setErro(null);
                }}
                placeholder="0,00"
                className={campo + ' !w-28'}
              />
            </label>
          )}
        </div>
        {entrega === 'envio' && (
          <p className="text-xs text-stone-500">
            Neste pedido a etiqueta não sai sozinha: você posta e coloca o código de rastreio no pedido, e a cliente é avisada.
          </p>
        )}
      </fieldset>

      <div className="space-y-2">
        <h3 className="font-medium">
          Cliente <span className="font-normal text-stone-500">(opcional)</span>
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <Rotulo texto="Nome">
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} className={campo} />
          </Rotulo>
          <Rotulo texto="WhatsApp com DDD">
            <input type="tel" inputMode="tel" value={telefone} onChange={(e) => setTelefone(formatarTelefone(e.target.value))} className={campo} />
          </Rotulo>
        </div>
      </div>

      {erro && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-800">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div>
          <div className="text-lg font-semibold">{formatPriceBRL(total)}</div>
          <div className="text-xs text-stone-500">
            {contarPecas(pecasDoLink(contas))}
            {entrega === 'envio' ? (valorFrete > 0 ? ` + frete de ${formatPriceBRL(valorFrete)}` : '') : ', retirada na loja'} · o link vale {DIAS_DO_LINK} dias
          </div>
        </div>
        <button type="button" className={principal} disabled={criando || (modo === 'valor' ? !lerReais(valor) : linhas.length === 0)} onClick={criar}>
          {criando ? 'Criando…' : 'Criar link'}
        </button>
      </div>
    </section>
  );
}

function Foto({ imagem }: { imagem: string | null }) {
  return (
    <span className="relative flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded border bg-stone-100 text-stone-400">
      {imagem ? <Image src={publicImageUrl(imagem)} alt="" fill sizes="48px" className="object-cover" /> : <ShoppingBag size={18} aria-hidden />}
    </span>
  );
}

function Rotulo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-stone-500">{texto}</span>
      {children}
    </label>
  );
}

/** Ações de um link que ainda não foi pago. */
export function AcoesDoLink({ refLink, quem, url, whats }: { refLink: string; quem: string; url: string; whats: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [cancelando, start] = useAcao();
  return (
    <>
      <a href={whats} target="_blank" rel="noreferrer" className="rounded-md bg-[#25D366] px-3 py-2 text-xs font-medium text-white">
        WhatsApp
      </a>
      <BotaoCopiar texto={url} className={secundario}>
        Copiar link
      </BotaoCopiar>
      <button
        type="button"
        disabled={cancelando}
        className="px-1 py-2 text-xs text-stone-500 underline disabled:opacity-50"
        onClick={() => {
          if (!window.confirm(`Cancelar o link de ${quem}?\n\nSe a cliente já abriu a tela do Mercado Pago, ela ainda consegue pagar por até 24 horas.`))
            return;
          start(async () => {
            setErro(null);
            const r = await cancelarLink(refLink);
            if (!r.ok) setErro(r.erro);
          });
        }}
      >
        {cancelando ? 'Cancelando…' : 'Cancelar'}
      </button>
      {erro && <span className="w-full text-xs text-red-800">{erro}</span>}
    </>
  );
}
