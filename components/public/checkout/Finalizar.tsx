'use client';

import { rotuloDocumento } from '@/lib/contas/regras';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePedido } from '@/hooks/usePedido';
import { mudarQuantidade, QTD_MAXIMA, removerDoPedido } from '@/lib/pedido';
import { freteCompleto } from '@/lib/frete/rotulo';
import { formatPriceBRL } from '@/lib/format';
import { DESCONTO_PIX, FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, POSTAGEM } from '@/lib/content/atacado';
import { STORE } from '@/lib/content/store';
import { waGeneral } from '@/lib/whatsapp';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { cotar, cotarEnvio, iniciarPagamento } from '@/app/(public)/finalizar/_acoes';
import { enderecoCompleto, identidadeCompleta, soDigitos, type Perfil } from '@/lib/contas/regras';
import { buscarCep } from '@/lib/frete/cep';
import { CHAVE_CEP } from '@/components/public/pedido/CalculadoraFrete';
import { nomeCurto } from '@/lib/content/nome-curto';
import type { Cotacao } from '@/lib/checkout/tipos';
import { FormPerfil } from '@/components/public/conta/Formularios';

type OpcaoFrete = { id: number; nome: string; transportadora: string; preco: number; precoOriginal?: number; prazoMin: number; prazoMax: number };

const precoFrete = (o: OpcaoFrete) => (o.preco === 0 ? 'Grátis' : formatPriceBRL(o.preco));
const prazo = (o: OpcaoFrete) => (o.prazoMin === o.prazoMax ? `${o.prazoMax} dias úteis` : `${o.prazoMin} a ${o.prazoMax} dias úteis`);

type EnderecoForm = { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
const ENDERECO_VAZIO: EnderecoForm = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/**
 * A tela de finalizar compra. Os valores mostrados aqui vêm do servidor
 * (`cotar`), não do que o navegador guardou: é exatamente o que o Mercado
 * Pago vai cobrar.
 *
 * Entrega: envio com frete calculado (Melhor Envio), que já vem marcado — quem
 * chega pelo Instagram quer receber em casa —, ou retirada na loja.
 * Não existe "frete a combinar": se o frete não puder ser calculado, a
 * cliente retira na loja ou tira a dúvida no WhatsApp.
 */
export function Finalizar({ perfil, email, freteDisponivel }: { perfil: Partial<Perfil>; email: string; freteDisponivel: boolean }) {
  const itens = usePedido();
  const enviados = useMemo(
    () => itens.map((i) => ({ productId: i.productId, colorName: i.colorName, size: i.size, qty: i.qty })),
    [itens],
  );
  const chave = JSON.stringify(enviados);
  const qtyNaSacola = useMemo(() => new Map(itens.map((i) => [i.key, i.qty])), [itens]);

  const [cotacao, setCotacao] = useState<{ chave: string; c: Cotacao } | null>(null);
  const [erroCotacao, setErroCotacao] = useState<string | null>(null);
  const [modo, setModo] = useState<'retirada' | 'enviar'>(freteDisponivel ? 'enviar' : 'retirada');
  // `?forma=cartao` (vindo do "Prefiro pagar com cartão") já abre no cartão.
  const [forma, setForma] = useState<'pix' | 'cartao'>(() =>
    DESCONTO_PIX > 0 && !(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('forma') === 'cartao') ? 'pix' : 'cartao',
  );
  const [servico, setServico] = useState<number | null>(null);
  const [fretes, setFretes] = useState<{ cep: string; chave: string; opcoes: OpcaoFrete[] } | null>(null);
  const [freteMsg, setFreteMsg] = useState<string | null>(null);
  const [calculando, startCalcular] = useTransition();
  // O endereço vem da conta (salvo na última compra); dá pra trocar.
  const [end, setEnd] = useState<EnderecoForm>(() => ({
    ...ENDERECO_VAZIO,
    cep: perfil.cep ?? '',
    rua: perfil.rua ?? '',
    numero: perfil.numero ?? '',
    complemento: perfil.complemento ?? '',
    bairro: perfil.bairro ?? '',
    cidade: perfil.cidade ?? '',
    uf: perfil.uf ?? '',
  }));
  const [erro, setErro] = useState<{ msg: string; campos?: Record<string, string> } | null>(null);
  const [pagando, startPagar] = useTransition();
  const [indo, setIndo] = useState(false);
  const [editandoDados, setEditandoDados] = useState(false);
  const temEnderecoSalvo = enderecoCompleto(perfil);
  // Na retirada, o endereço só aparece se a conta ainda não tem um (a nota
  // fiscal precisa dele) ou se a cliente pedir pra trocar.
  const [trocandoEndereco, setTrocandoEndereco] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const cepBuscado = useRef(soDigitos(perfil.cep ?? ''));
  const numeroRef = useRef<HTMLInputElement>(null);

  // CEP digitado na página da bolsa ou na sacola (antes do cadastro): já entra no endereço.
  useEffect(() => {
    if (perfil.cep) return;
    try {
      const salvo = window.localStorage.getItem(CHAVE_CEP);
      if (salvo && soDigitos(salvo).length === 8) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- preenche uma vez com o CEP da sacola
        setEnd((x) => (x.cep ? x : { ...x, cep: salvo }));
        const d = soDigitos(salvo);
        cepBuscado.current = d;
        buscarCep(d).then((a) => {
          if (a && cepBuscado.current === d) setEnd((x) => ({ ...x, rua: a.rua || x.rua, bairro: a.bairro || x.bairro, cidade: a.cidade, uf: a.uf }));
        });
      }
    } catch {
      /* sem localStorage: segue sem */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura
  }, []);

  const calcularFrete = (valor = end.cep) => {
    setFreteMsg(null);
    const cep = soDigitos(valor);
    if (cep.length !== 8) {
      setFreteMsg('Digite o CEP com 8 números.');
      return;
    }
    startCalcular(async () => {
      const r = await cotarEnvio(enviados, cep);
      if (r.ok) {
        setFretes({ cep, chave, opcoes: r.opcoes });
        setServico(r.opcoes[0]?.id ?? null);
      } else {
        setFretes(null);
        setServico(null);
        setFreteMsg(r.erro);
      }
    });
  };

  /**
   * Calcula o frete sozinho sempre que faltar: ao abrir com o CEP já
   * preenchido, ao completar o CEP, ao marcar "Receber em casa" e
   * quando a quantidade muda (espera parar de mexer). Cada combinação de CEP e
   * pedido é tentada uma vez; se falhar, o botão "Calcular frete" repete.
   */
  const cepDigitado = soDigitos(end.cep);
  const pedidoPronto = cotacao?.chave === chave;
  const tentado = useRef('');
  useEffect(() => {
    const alvo = `${cepDigitado}|${chave}`;
    if (modo !== 'enviar' || cepDigitado.length !== 8 || !pedidoPronto || tentado.current === alvo) return;
    if (fretes && fretes.cep === cepDigitado && fretes.chave === chave) return;
    const t = window.setTimeout(() => {
      tentado.current = alvo;
      calcularFrete(cepDigitado);
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `calcularFrete` só usa o que está na lista
  }, [modo, cepDigitado, chave, pedidoPronto, fretes]);

  useEffect(() => {
    if (enviados.length === 0) return;
    let vivo = true;
    cotar(enviados).then((r) => {
      if (!vivo) return;
      if (r.ok) {
        setCotacao({ chave, c: r.cotacao });
        setErroCotacao(null);
      } else setErroCotacao(r.erro);
    });
    return () => {
      vivo = false;
    };
    // `chave` resume `enviados`: só recota quando o pedido muda de verdade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const dadosOk = identidadeCompleta(perfil);

  if (itens.length === 0) {
    return (
      <div className="uni-conta-feito">
        <p>Sua sacola está vazia.</p>
        <Link className="uni-conta-btn" href="/#catalogo">
          Ver o catálogo
        </Link>
      </div>
    );
  }

  if (erroCotacao) return <p className="uni-conta-aviso is-erro" role="alert">{erroCotacao}</p>;
  // Enquanto recalcula (mudou a quantidade), mostra a conta anterior apagada
  // em vez de sumir com a tela.
  const c = cotacao?.c;
  if (!c) return <p className="uni-conta-pequeno" aria-busy="true">Conferindo preços e disponibilidade…</p>;
  const atualizando = cotacao.chave !== chave;

  const keysValidas = new Set(c.linhas.map((l) => l.key));
  const faltam = Math.max(0, PEDIDO_MINIMO - c.pecas);

  // O frete calculado só vale pro CEP e pro pedido com que foi calculado.
  const fretesValidos = fretes && fretes.cep === soDigitos(end.cep) && fretes.chave === chave ? fretes : null;
  const opcaoSel = fretesValidos && servico != null ? (fretesValidos.opcoes.find((o) => o.id === servico) ?? null) : null;
  const freteEscolhido = modo === 'retirada' || !!opcaoSel;
  const fretePreco = modo === 'enviar' && opcaoSel ? opcaoSel.preco : 0;
  const noPix = forma === 'pix' && DESCONTO_PIX > 0;
  const descontoPix = Math.round((c.total - c.totalPix) * 100) / 100;
  const totalPix = c.totalPix + fretePreco;
  const totalCartao = c.total + fretePreco;
  const totalAgora = noPix ? totalPix : totalCartao;

  /** CEP completo: busca rua/bairro/cidade (o frete se calcula sozinho). */
  const mudouCep = (valor: string) => {
    const d = soDigitos(valor);
    if (d.length !== 8 || d === cepBuscado.current) return;
    cepBuscado.current = d;
    setBuscandoCep(true);
    buscarCep(d)
      .then((a) => {
        if (!a || cepBuscado.current !== d) return;
        setEnd((x) => ({ ...x, rua: a.rua || x.rua, bairro: a.bairro || x.bairro, cidade: a.cidade, uf: a.uf }));
        setErro((er) => (er?.campos ? { ...er, campos: { ...er.campos, rua: '', bairro: '', cidade: '', uf: '' } } : er));
        numeroRef.current?.focus();
      })
      .finally(() => setBuscandoCep(false));
  };

  const mostraEndereco = modo === 'enviar' || !temEnderecoSalvo || trocandoEndereco;

  const pagar = () => {
    setErro(null);
    startPagar(async () => {
      const r = await iniciarPagamento({
        itens: enviados,
        entrega: modo === 'retirada' ? 'retirada' : 'envio',
        endereco: mostraEndereco ? end : undefined,
        servicoFrete: modo === 'enviar' && opcaoSel ? opcaoSel.id : undefined,
        forma,
      });
      if (!r.ok) {
        setErro({ msg: r.erro, campos: r.campos });
        return;
      }
      setIndo(true);
      window.location.assign(r.url);
    });
  };

  const campo = (k: keyof EnderecoForm, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const msg = erro?.campos?.[k];
    return (
      <label className={'uni-conta-campo' + (msg ? ' has-erro' : '')}>
        <span>{rotulo}</span>
        <div className="uni-conta-input">
          <input
            name={k}
            value={end[k]}
            ref={k === 'numero' ? numeroRef : undefined}
            onChange={(e) => {
              const v = k === 'uf' ? e.target.value.toUpperCase().slice(0, 2) : e.target.value;
              setEnd((x) => ({ ...x, [k]: v }));
              if (k === 'cep') mudouCep(v);
              // Corrigiu o campo: o aviso vermelho dele sai.
              if (msg) setErro((er) => (er ? { ...er, campos: { ...er.campos, [k]: '' } } : er));
            }}
            aria-invalid={msg ? true : undefined}
            {...props}
          />
        </div>
        {msg && <small className="is-erro">{msg}</small>}
      </label>
    );
  };

  return (
    <div className="uni-checkout">
      {c.removidas.length > 0 && (
        <div className="uni-conta-aviso is-erro" role="alert">
          <p style={{ margin: '0 0 8px' }}>Algumas peças não estão mais disponíveis do jeito que foram escolhidas:</p>
          <ul style={{ margin: '0 0 10px', paddingLeft: 18 }}>
            {c.removidas.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <button
            type="button"
            className="uni-conta-btn is-linha"
            onClick={() => itens.filter((i) => !keysValidas.has(i.key)).forEach((i) => removerDoPedido(i.key))}
          >
            Tirar essas peças do pedido
          </button>
        </div>
      )}

      <div className="uni-checkout-grade">
        <div className="uni-checkout-principal">
          <section className="uni-conta-bloco is-primeiro">
            <h2>
              Peças <small className="uni-checkout-conta">{c.pecas} {c.pecas === 1 ? 'peça' : 'peças'}</small>
            </h2>
            <ul className={'uni-checkout-linhas' + (atualizando ? ' is-atualizando' : '')}>
              {c.linhas.map((l) => {
                const qty = qtyNaSacola.get(l.key) ?? l.qty;
                return (
                  <li key={l.key} className="uni-checkout-linha">
                    <Link href={`/produtos/${l.slug}`} className="uni-checkout-foto" tabIndex={-1} aria-hidden="true">
                      {l.imagem && <Image src={publicImageUrl(l.imagem)} alt="" fill sizes="96px" />}
                    </Link>
                    <div className="uni-checkout-linha-info">
                      <Link href={`/produtos/${l.slug}`} className="uni-checkout-linha-nome">
                        {nomeCurto(l.nome)}
                      </Link>
                      {(l.cor || l.tamanho) && (
                        <span className="uni-checkout-linha-var">
                          {l.corHex && <i style={{ background: l.corHex }} aria-hidden="true" />}
                          {[l.cor, l.tamanho && `Tam. ${l.tamanho}`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                      <span className="uni-checkout-linha-preco">{formatPriceBRL(l.unitPrice)} cada</span>
                      <div className="uni-checkout-linha-acoes">
                        <div className="uni-qty is-small" role="group" aria-label={`Quantidade de ${nomeCurto(l.nome)}`}>
                          <button type="button" onClick={() => mudarQuantidade(l.key, qty - 1)} aria-label="Diminuir quantidade" disabled={qty <= 1}>
                            −
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={QTD_MAXIMA}
                            value={qty}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (n >= 1) mudarQuantidade(l.key, n);
                            }}
                            aria-label="Quantidade"
                          />
                          <button type="button" onClick={() => mudarQuantidade(l.key, qty + 1)} aria-label="Aumentar quantidade">
                            +
                          </button>
                        </div>
                        <button type="button" className="uni-checkout-remover" onClick={() => removerDoPedido(l.key)}>
                          Remover
                        </button>
                      </div>
                    </div>
                    <b className="uni-checkout-linha-total">{formatPriceBRL(l.subtotal)}</b>
                  </li>
                );
              })}
            </ul>
            <p className="uni-conta-pequeno">
              <Link href="/#catalogo">+ Adicionar mais peças</Link>
            </p>
          </section>

          <section className="uni-conta-bloco">
            <h2>Seus dados</h2>
            {dadosOk && !editandoDados ? (
              <p className="uni-checkout-dados">
                <strong>{perfil.empresa || perfil.nome}</strong> · {rotuloDocumento(perfil.cnpj)} {perfil.cnpj}
                <br />
                {perfil.empresa ? `${perfil.nome} · ` : ''}
                {perfil.telefone} · {email}
                <br />
                <button type="button" className="uni-checkout-link" onClick={() => setEditandoDados(true)}>
                  Alterar dados
                </button>
              </p>
            ) : (
              <div className="uni-checkout-perfil">
                {!dadosOk && perfil.nome && perfil.telefone && (
                  <p className="uni-checkout-falta">
                    <strong>Falta só o CPF ou CNPJ</strong> (vai na nota fiscal). Se for loja, informe também o nome dela.
                  </p>
                )}
                <FormPerfil
                  perfil={perfil}
                  semEndereco
                  textoBotao={dadosOk ? 'Salvar dados' : 'Continuar'}
                  aoSalvar={() => setEditandoDados(false)}
                />
              </div>
            )}
          </section>

          <section className="uni-conta-bloco">
            <h2>Como receber</h2>
            <div className="uni-checkout-opcoes" role="radiogroup" aria-label="Como receber">
              <label
                className={'uni-checkout-opcao' + (modo === 'enviar' ? ' is-sel' : '') + (freteDisponivel ? '' : ' is-off')}
              >
                <input
                  type="radio"
                  name="entrega"
                  checked={modo === 'enviar'}
                  onChange={() => setModo('enviar')}
                  disabled={!freteDisponivel}
                />
                <span>
                  <strong>Receber em casa</strong>
                  <small>
                    {freteDisponivel
                      ? c.total >= FRETE_GRATIS_A_PARTIR
                        ? `Frete grátis neste pedido (opção mais barata), com seguro. ${POSTAGEM}.`
                        : `Frete pelo CEP, com seguro. ${POSTAGEM}. Grátis a partir de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)} em peças.`
                      : 'Em breve. Por enquanto, retire na loja.'}
                  </small>
                </span>
                <em>{opcaoSel ? precoFrete(opcaoSel) : freteDisponivel ? 'pelo CEP' : ''}</em>
              </label>
              <label className={'uni-checkout-opcao' + (modo === 'retirada' ? ' is-sel' : '')}>
                <input type="radio" name="entrega" checked={modo === 'retirada'} onChange={() => setModo('retirada')} />
                <span>
                  <strong>Retirar na loja</strong>
                  <small>
                    {STORE.name}, {STORE.unitText} · {STORE.street}, {STORE.district}. Avisamos quando estiver separado.
                  </small>
                </span>
                <em className="is-gratis">Grátis</em>
              </label>
            </div>

            {modo === 'retirada' && temEnderecoSalvo && !trocandoEndereco && (
              <p className="uni-conta-pequeno uni-checkout-nf">
                Nota fiscal no seu endereço: {perfil.rua}, {perfil.numero} · {perfil.cidade}/{perfil.uf}.{' '}
                <button type="button" className="uni-checkout-link" onClick={() => setTrocandoEndereco(true)}>
                  Trocar
                </button>
              </p>
            )}

            {mostraEndereco && (
              <div className="uni-checkout-endereco">
                <h3 className="uni-checkout-subtitulo">
                  {modo === 'enviar' ? 'Endereço de entrega' : 'Seu endereço'}
                  <small>
                    {modo === 'enviar'
                      ? 'Vai na etiqueta e na nota fiscal, e fica salvo para as próximas compras.'
                      : 'Vai na nota fiscal e fica salvo para as próximas compras.'}
                  </small>
                </h3>
                <div className="uni-checkout-cep">
                  {campo('cep', 'CEP', { inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 9 })}
                  {modo === 'enviar' ? (
                    <button type="button" className="uni-conta-btn is-linha" onClick={() => calcularFrete()} disabled={calculando}>
                      {calculando ? 'Calculando…' : fretesValidos ? 'Recalcular' : 'Calcular frete'}
                    </button>
                  ) : (
                    <span className="uni-conta-pequeno uni-checkout-cep-dica">{buscandoCep ? 'Buscando…' : ''}</span>
                  )}
                </div>
                {modo === 'enviar' && freteMsg && (
                  <p className="uni-conta-aviso is-erro" role="alert">
                    {freteMsg}
                  </p>
                )}
                {modo === 'enviar' && fretesValidos && (
                  <div className="uni-checkout-opcoes is-fretes" role="radiogroup" aria-label="Opções de frete">
                    {fretesValidos.opcoes.map((o) => (
                      <label key={o.id} className={'uni-checkout-opcao' + (servico === o.id ? ' is-sel' : '')}>
                        <input type="radio" name="frete" checked={servico === o.id} onChange={() => setServico(o.id)} />
                        <span>
                          <strong>
                            {freteCompleto(o)}
                          </strong>
                          <small>Chega em {prazo(o)} depois do pagamento</small>
                        </span>
                        <em className={o.preco === 0 ? 'is-gratis' : undefined}>
                          {o.precoOriginal ? <s>{formatPriceBRL(o.precoOriginal)}</s> : null} {precoFrete(o)}
                        </em>
                      </label>
                    ))}
                  </div>
                )}
                {campo('rua', 'Rua', { autoComplete: 'address-line1', maxLength: 120 })}
                <div className="uni-conta-grade">
                  {campo('numero', 'Número', { autoComplete: 'address-line2', maxLength: 20 })}
                  {campo('complemento', 'Complemento (opcional)', { maxLength: 60 })}
                </div>
                {campo('bairro', 'Bairro', { maxLength: 80 })}
                <div className="uni-conta-grade is-cidade">
                  {campo('cidade', 'Cidade', { autoComplete: 'address-level2', maxLength: 80 })}
                  {campo('uf', 'UF', { autoComplete: 'address-level1', maxLength: 2 })}
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className={'uni-checkout-resumo' + (atualizando ? ' is-atualizando' : '')} aria-busy={atualizando}>
          <h2>Resumo do pedido</h2>
          <ul className="uni-checkout-miniaturas" aria-hidden="true">
            {c.linhas.slice(0, 6).map((l) => (
              <li key={l.key}>
                {l.imagem && <Image src={publicImageUrl(l.imagem)} alt="" fill sizes="48px" />}
                <span>{qtyNaSacola.get(l.key) ?? l.qty}</span>
              </li>
            ))}
            {c.linhas.length > 6 && <li className="is-mais">+{c.linhas.length - 6}</li>}
          </ul>
          {DESCONTO_PIX > 0 && (
            <fieldset className="uni-checkout-forma">
              <legend>Como quer pagar</legend>
              <label className={noPix ? 'is-sel' : ''}>
                <input type="radio" name="forma" checked={noPix} onChange={() => setForma('pix')} />
                <span>
                  <strong>
                    Pix <em>{DESCONTO_PIX}% off</em>
                  </strong>
                  <small>Aprovado na hora</small>
                </span>
                <b>{formatPriceBRL(totalPix)}</b>
              </label>
              <label className={!noPix ? 'is-sel' : ''}>
                <input type="radio" name="forma" checked={!noPix} onChange={() => setForma('cartao')} />
                <span>
                  <strong>Cartão ou boleto</strong>
                  <small>Crédito, débito ou boleto, sem desconto</small>
                </span>
                <b>{formatPriceBRL(totalCartao)}</b>
              </label>
            </fieldset>
          )}
          <div className="uni-checkout-total">
            <div>
              <span>
                Peças ({c.pecas})
              </span>
              <span>{formatPriceBRL(c.total)}</span>
            </div>
            {noPix && descontoPix > 0 && (
              <div className="is-desconto">
                <span>Desconto no Pix ({DESCONTO_PIX}%)</span>
                <span>− {formatPriceBRL(descontoPix)}</span>
              </div>
            )}
            <div>
              <span>Frete{modo === 'enviar' && opcaoSel ? ` · ${freteCompleto(opcaoSel)}` : ''}</span>
              <span>{modo === 'retirada' ? 'Grátis' : opcaoSel ? precoFrete(opcaoSel) : 'Calcule pelo CEP'}</span>
            </div>
            <div className="is-grande">
              <span>Total</span>
              <span>{formatPriceBRL(totalAgora)}</span>
            </div>
          </div>

          {erro && (
            <p className="uni-conta-aviso is-erro" role="alert">
              {erro.msg}
            </p>
          )}
          {faltam > 0 ? (
            <button type="button" className="uni-conta-btn" disabled>
              Faltam {faltam} {faltam === 1 ? 'peça' : 'peças'} para o mínimo de {PEDIDO_MINIMO}
            </button>
          ) : (
            <button
              type="button"
              className="uni-conta-btn uni-checkout-pagar"
              disabled={!dadosOk || pagando || indo || atualizando || c.removidas.length > 0 || !freteEscolhido}
              onClick={pagar}
            >
              {pagando || indo
                ? 'Abrindo o Mercado Pago…'
                : !freteEscolhido
                  ? 'Calcule o frete para continuar'
                  : `Pagar ${formatPriceBRL(totalAgora)} ${noPix ? 'no Pix' : DESCONTO_PIX > 0 ? 'no cartão ou boleto' : 'com Mercado Pago'}`}
            </button>
          )}
          {noPix && faltam === 0 && (
            <p className="uni-checkout-trocar">
              Vai pagar com cartão?{' '}
              <button type="button" onClick={() => setForma('cartao')}>
                Trocar para cartão ou boleto
              </button>
              <small>No Pix, a tela do Mercado Pago só mostra o Pix (é ele que tem o desconto).</small>
            </p>
          )}
          <p className="uni-conta-pequeno uni-checkout-nota">
            {DESCONTO_PIX > 0
              ? `O pagamento é na tela segura do Mercado Pago${noPix ? ', com o QR code do Pix' : ''}. Os dados do cartão não passam pelo nosso site.`
              : 'Pix, cartão ou boleto na tela segura do Mercado Pago. Os dados do cartão não passam pelo nosso site.'}
            <br />
            Ao pagar, você concorda com os <Link href="/termos" target="_blank">Termos de compra</Link> e a{' '}
            <Link href="/trocas" target="_blank">Política de trocas</Link>.
            <br />
            Dúvidas?{' '}
            <a href={waGeneral} target="_blank" rel="noopener noreferrer">
              Fale com a gente no WhatsApp
            </a>
          </p>
        </aside>
      </div>
    </div>
  );
}
