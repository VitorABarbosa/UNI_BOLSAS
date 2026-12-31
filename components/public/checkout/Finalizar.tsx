'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePedido } from '@/hooks/usePedido';
import { mudarQuantidade, removerDoPedido } from '@/lib/pedido';
import { guardarEscolha, lerEscolha, RETIRADA } from '@/lib/frete/escolha';
import { freteCompleto, freteCurto, selosDoFrete } from '@/lib/frete/rotulo';
import { formatPriceBRL } from '@/lib/format';
import { DESCONTO_PIX, FRETE_GRATIS_A_PARTIR, PEDIDO_MINIMO, POSTAGEM } from '@/lib/content/atacado';
import { LOJA_FISICA, STORE } from '@/lib/content/store';
import { waGeneral } from '@/lib/whatsapp';
import { publicImageUrl } from '@/lib/supabase/image-url';
import { cotar, cotarEnvio, iniciarPagamento } from '@/app/(public)/finalizar/_acoes';
import { salvarPerfil } from '@/app/(public)/conta/_acoes';
import {
  documentoValido,
  enderecoCompleto,
  FALTA_IE,
  formatarDocumento,
  identidadeCompleta,
  rotuloDocumento,
  SEM_IE,
  soDigitos,
  type Perfil,
} from '@/lib/contas/regras';
import { DICA_IE, SemInscricao } from '@/components/public/checkout/SemInscricao';
import { buscarCep } from '@/lib/frete/cep';
import { HomeIcon, LockIcon, StoreIcon, TrashIcon } from '@/components/public/icons';
import { ListaFretes } from '@/components/public/frete/ListaFretes';
import { CHAVE_CEP, FretesCarregando } from '@/components/public/pedido/CalculadoraFrete';
import { Quantidade } from '@/components/public/pedido/PedidoDrawer';
import { nomeCurto } from '@/lib/content/nome-curto';
import type { Cotacao } from '@/lib/checkout/tipos';
import { FormPerfil } from '@/components/public/conta/Formularios';

type OpcaoFrete = { id: number; nome: string; transportadora: string; preco: number; precoOriginal?: number; prazoMin: number; prazoMax: number };

const precoFrete = (o: OpcaoFrete) => (o.preco === 0 ? 'Grátis' : formatPriceBRL(o.preco));
const prazo = (o: OpcaoFrete) => (o.prazoMin === o.prazoMax ? `${o.prazoMax} dias úteis` : `${o.prazoMin} a ${o.prazoMax} dias úteis`);

type EnderecoForm = { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
const CAMPOS_ENDERECO = ['cep', 'rua', 'numero', 'bairro', 'cidade', 'uf'] as const;
const ENDERECO_VAZIO: EnderecoForm = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/**
 * A tela de finalizar compra. Os valores mostrados aqui vêm do servidor
 * (`cotar`), não do que o navegador guardou: é exatamente o que o Mercado
 * Pago vai cobrar.
 *
 * Entrega: envio com frete calculado (Melhor Envio), que já vem marcado — quem
 * chega pelo Instagram quer receber em casa —, ou retirada, se houver loja
 * física (LOJA_FISICA).
 * Não existe "frete a combinar": se o frete não puder ser calculado, a
 * cliente tira a dúvida no WhatsApp.
 *
 * A tela pede só o que falta: o endereço salvo aparece resumido, e quem se
 * cadastrou na compra preenche aqui o CPF ou CNPJ da nota, sem um passo
 * "salvar". O botão de pagar nunca fica apagado sem explicação: tocando nele,
 * a tela vai até o que falta.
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
  const [modo, setModo] = useState<'retirada' | 'enviar'>(freteDisponivel || !LOJA_FISICA ? 'enviar' : 'retirada');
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
  /** CPF ou CNPJ da nota (e a inscrição da empresa), para a conta que ainda não tem. */
  const [doc, setDoc] = useState(() => ({ cnpj: perfil.cnpj ?? '', empresa: perfil.empresa ?? '', ie: perfil.ie ?? '' }));
  const temEnderecoSalvo = enderecoCompleto(perfil);
  // Com um endereço completo na conta ele aparece resumido, e o formulário só
  // abre se a cliente pedir pra trocar.
  const [trocandoEndereco, setTrocandoEndereco] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const cepBuscado = useRef(soDigitos(perfil.cep ?? ''));
  const raiz = useRef<HTMLDivElement>(null);
  /** O botão de pagar do resumo está na tela? No celular, sem ele, entra a barra de baixo. */
  const [botaoNaTela, setBotaoNaTela] = useState(true);

  // Marcou "Retirar na loja" na página da bolsa ou na sacola: já abre assim.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a escolha só existe no aparelho dela
    if (LOJA_FISICA && lerEscolha() === RETIRADA) setModo('retirada');
  }, []);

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
        // A que ela marcou antes, se atende este CEP; senão, a mais barata.
        const marcada = r.opcoes.find((o) => String(o.id) === lerEscolha());
        setServico((marcada ?? r.opcoes[0])?.id ?? null);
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
   * pedido é tentada uma vez; se falhar, o botão "Tentar de novo" repete.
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
  const carregou = !!cotacao;
  useEffect(() => {
    const botao = raiz.current?.querySelector('.uni-checkout-pagar');
    if (!botao || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([e]) => setBotaoNaTela(!!e?.isIntersecting), { threshold: 0.4 });
    obs.observe(botao);
    return () => obs.disconnect();
  }, [carregou]);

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

  /** Leva a tela e o cursor até o campo. */
  const irPara = (campo: string) =>
    requestAnimationFrame(() => {
      const el = raiz.current?.querySelector<HTMLInputElement>(`input[name="${campo}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    });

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
      })
      .finally(() => setBuscandoCep(false));
  };

  const cepCompleto = cepDigitado.length === 8;
  const enderecoAberto = !temEnderecoSalvo || trocandoEndereco;
  const mandaEndereco = modo === 'enviar' || enderecoAberto;
  // Conta sem nome ou WhatsApp (raro): pede tudo no formulário da conta.
  const soFaltaDoc = !dadosOk && !!perfil.nome && !!perfil.telefone;
  const docEmpresa = soDigitos(doc.cnpj).length > 11;

  /** O primeiro campo que falta, com o recado que aparece nele. */
  const oQueFalta = (): { msg: string; campos: Record<string, string>; ir: string } | null => {
    const falta = (campo: string, msg: string) => ({ msg, campos: { [campo]: msg }, ir: campo });
    if (mandaEndereco && !cepCompleto) return falta('cep', 'Digite o CEP, com 8 números.');
    if (modo === 'enviar' && !opcaoSel) return { msg: freteMsg ?? 'Escolha a entrega.', campos: {}, ir: 'cep' };
    if (mandaEndereco) {
      const nomes = { cep: 'o CEP', rua: 'a rua', numero: 'o número', bairro: 'o bairro', cidade: 'a cidade', uf: 'o estado' };
      const vazios = CAMPOS_ENDERECO.filter((k) => !end[k].trim());
      if (vazios.length > 0) {
        return {
          msg: `No endereço, falta ${vazios.map((k) => nomes[k]).join(', ').replace(/, ([^,]*)$/, ' e $1')}.`,
          campos: Object.fromEntries(vazios.map((k) => [k, 'Preencha este campo'])),
          ir: vazios[0]!,
        };
      }
    }
    if (soFaltaDoc && !documentoValido(doc.cnpj)) {
      return falta('cnpj', soDigitos(doc.cnpj) ? 'Confira os números do CPF ou CNPJ.' : 'Falta o CPF ou CNPJ, que vai na nota fiscal.');
    }
    if (soFaltaDoc && docEmpresa && !doc.ie.trim()) return falta('ie', FALTA_IE);
    if (!dadosOk && !soFaltaDoc) return { msg: 'Complete e salve seus dados para a nota fiscal.', campos: {}, ir: 'cnpj' };
    return null;
  };

  const pagar = () => {
    const falta = oQueFalta();
    if (falta) {
      if (CAMPOS_ENDERECO.some((k) => falta.campos[k])) setTrocandoEndereco(true);
      setErro({ msg: falta.msg, campos: falta.campos });
      irPara(falta.ir);
      return;
    }
    setErro(null);
    const recusou = (msg: string, campos?: Record<string, string>) => {
      if (campos && CAMPOS_ENDERECO.some((k) => campos[k])) setTrocandoEndereco(true);
      setErro({ msg, campos });
      const primeiro = campos && [...CAMPOS_ENDERECO, 'cnpj', 'ie'].find((k) => campos[k]);
      if (primeiro) irPara(primeiro);
    };
    startPagar(async () => {
      if (soFaltaDoc) {
        const fd = new FormData();
        const dados = { nome: perfil.nome!, telefone: perfil.telefone!, cnpj: doc.cnpj, ...(docEmpresa ? { empresa: doc.empresa, ie: doc.ie } : {}) };
        for (const [k, v] of Object.entries(dados)) fd.set(k, v);
        const p = await salvarPerfil(null, fd);
        if (!p.ok) return recusou(p.erro, p.campos);
      }
      const r = await iniciarPagamento({
        itens: enviados,
        entrega: modo === 'retirada' ? 'retirada' : 'envio',
        endereco: mandaEndereco ? end : undefined,
        servicoFrete: modo === 'enviar' && opcaoSel ? opcaoSel.id : undefined,
        forma,
      });
      if (!r.ok) return recusou(r.erro, r.campos);
      setIndo(true);
      window.location.assign(r.url);
    });
  };

  const entrada = (
    nome: string,
    rotulo: string,
    valor: string,
    mudar: (v: string) => void,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    dica?: string,
  ) => {
    const msg = erro?.campos?.[nome];
    return (
      <label className={'uni-conta-campo' + (msg ? ' has-erro' : '')}>
        <span>{rotulo}</span>
        <div className="uni-conta-input">
          <input
            name={nome}
            value={valor}
            onChange={(e) => {
              mudar(e.target.value);
              // Corrigiu o campo: o aviso vermelho dele sai; sem mais nenhum, sai o geral.
              if (msg) {
                setErro((er) => {
                  const campos = Object.fromEntries(Object.entries(er?.campos ?? {}).filter(([k, v]) => v && k !== nome));
                  return er && Object.keys(campos).length > 0 ? { ...er, campos } : null;
                });
              }
            }}
            aria-invalid={msg ? true : undefined}
            {...props}
          />
        </div>
        {(msg || dica) && <small className={msg ? 'is-erro' : undefined}>{msg || dica}</small>}
      </label>
    );
  };
  const campo = (k: keyof EnderecoForm, rotulo: string, props?: React.InputHTMLAttributes<HTMLInputElement>, dica?: string) =>
    entrada(
      k,
      rotulo,
      end[k],
      (bruto) => {
        const v = k === 'uf' ? bruto.toUpperCase().slice(0, 2) : bruto;
        setEnd((x) => ({ ...x, [k]: v }));
        if (k === 'cep') mudouCep(v);
      },
      props,
      dica,
    );

  const selos = fretesValidos ? selosDoFrete(fretesValidos.opcoes) : null;
  const ocupado = pagando || indo;
  const travado = ocupado || atualizando || c.removidas.length > 0 || calculando;
  const textoPagar = ocupado
    ? 'Abrindo o Mercado Pago…'
    : calculando
      ? 'Calculando o frete…'
      : freteEscolhido
        ? `Pagar ${formatPriceBRL(totalAgora)}`
        : 'Informe o CEP para continuar';

  return (
    <div className="uni-checkout" ref={raiz}>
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
            Tirar essas peças da sacola
          </button>
        </div>
      )}

      <div className="uni-checkout-grade">
        <div className="uni-checkout-principal">
          <section className="uni-fin-bloco">
            <div className="uni-fin-cab">
              <h2>Sua sacola</h2>
              <Link href="/#catalogo">Adicionar mais</Link>
            </div>
            <ul className={'uni-checkout-linhas' + (atualizando ? ' is-atualizando' : '')}>
              {c.linhas.map((l) => {
                const qty = qtyNaSacola.get(l.key) ?? l.qty;
                return (
                  <li key={l.key} className="uni-checkout-linha">
                    <Link href={`/produtos/${l.slug}`} className="uni-checkout-foto" tabIndex={-1} aria-hidden="true">
                      {l.imagem && <Image src={publicImageUrl(l.imagem)} alt="" fill sizes="112px" />}
                    </Link>
                    <div className="uni-checkout-linha-info">
                      <Link href={`/produtos/${l.slug}`} className="uni-checkout-linha-nome">
                        {nomeCurto(l.nome)}
                      </Link>
                      {(l.cor || l.tamanho) && (
                        <span className="uni-checkout-linha-var">
                          {l.corHex && <i style={{ background: l.corHex }} aria-hidden="true" />}
                          {[l.cor, l.tamanho && `tam. ${l.tamanho}`].filter(Boolean).join(', ')}
                        </span>
                      )}
                      <div className="uni-checkout-linha-acoes">
                        <Quantidade nome={nomeCurto(l.nome)} qty={qty} aoMudar={(n) => mudarQuantidade(l.key, n)} />
                        <span className="uni-checkout-linha-total">
                          {formatPriceBRL(l.subtotal)}
                          {l.qty > 1 && <small>{formatPriceBRL(l.unitPrice)} cada</small>}
                        </span>
                      </div>
                    </div>
                    <button type="button" className="uni-checkout-remover" onClick={() => removerDoPedido(l.key)} aria-label={`Remover ${nomeCurto(l.nome)}`}>
                      <TrashIcon size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="uni-fin-bloco">
            <h2>Entrega</h2>
            {LOJA_FISICA && (
              <div className="uni-fin-modo" role="radiogroup" aria-label="Como receber">
                <label className={(modo === 'enviar' ? 'is-sel' : '') + (freteDisponivel ? '' : ' is-off')}>
                  <input
                    type="radio"
                    name="entrega"
                    checked={modo === 'enviar'}
                    onChange={() => {
                      setModo('enviar');
                      if (opcaoSel) guardarEscolha(String(opcaoSel.id));
                      else if (lerEscolha() === RETIRADA) guardarEscolha('');
                    }}
                    disabled={!freteDisponivel}
                  />
                  <HomeIcon size={22} />
                  <span>{freteDisponivel ? 'Receber em casa' : 'Envio em breve'}</span>
                </label>
                <label className={modo === 'retirada' ? 'is-sel' : ''}>
                  <input
                    type="radio"
                    name="entrega"
                    checked={modo === 'retirada'}
                    onChange={() => {
                      setModo('retirada');
                      guardarEscolha(RETIRADA);
                    }}
                  />
                  <StoreIcon size={22} />
                  <span>Retirar na loja</span>
                </label>
              </div>
            )}

            {modo === 'retirada' && (
              <p className="uni-fin-loja">
                <strong>
                  {STORE.name}, {STORE.unitText}
                </strong>
                {STORE.street}, {STORE.district}. Grátis: avisamos quando estiver separado.
              </p>
            )}

            {!enderecoAberto && (
              <div className="uni-fin-resumo">
                <p>
                  <strong>
                    {end.rua}, {end.numero}
                    {end.complemento ? `, ${end.complemento}` : ''}
                  </strong>
                  {end.bairro}, {end.cidade}/{end.uf}. <span>CEP {end.cep}</span>
                  {modo === 'retirada' && <small>Endereço da nota fiscal</small>}
                </p>
                <button type="button" className="uni-checkout-link" onClick={() => setTrocandoEndereco(true)}>
                  Trocar
                </button>
              </div>
            )}

            {enderecoAberto && (
              <div className="uni-checkout-endereco">
                {modo === 'retirada' && <p className="uni-fin-dica">Seu endereço vai na nota fiscal e fica salvo para a próxima compra.</p>}
                <div className="uni-fin-cep">
                  {campo('cep', modo === 'enviar' ? 'CEP de entrega' : 'CEP', { inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 9, placeholder: '00000-000' })}
                  {buscandoCep && <span className="uni-fin-dica">Buscando o endereço…</span>}
                </div>
              </div>
            )}

            {modo === 'enviar' && cepCompleto && (calculando || (!fretesValidos && !freteMsg)) && <FretesCarregando />}
            {modo === 'enviar' && freteMsg && !calculando && (
              <div className="uni-conta-aviso is-erro" role="alert">
                {freteMsg}{' '}
                <button type="button" className="uni-checkout-link" onClick={() => calcularFrete()}>
                  Tentar de novo
                </button>
              </div>
            )}
            {modo === 'enviar' && fretesValidos && !calculando && (
              <>
                <ListaFretes
                  grupo="frete"
                  opcoes={fretesValidos.opcoes.map((o) => ({
                    id: String(o.id),
                    nome: freteCurto(o),
                    prazo: `Chega em ${prazo(o)}`,
                    preco: o.preco,
                    precoOriginal: o.precoOriginal,
                    selo: selos?.get(o.id),
                  }))}
                  escolhida={String(servico ?? '')}
                  aoEscolher={(id) => {
                    setServico(Number(id));
                    guardarEscolha(id);
                  }}
                />
                <p className="uni-fin-dica">
                  {POSTAGEM}, com seguro e rastreio.
                  {c.total < FRETE_GRATIS_A_PARTIR ? ` Frete grátis a partir de ${formatPriceBRL(FRETE_GRATIS_A_PARTIR)} em peças.` : ''}
                </p>
              </>
            )}

            {enderecoAberto && cepCompleto && (
              <div className="uni-checkout-endereco">
                {campo('rua', 'Rua', { autoComplete: 'address-line1', maxLength: 120 })}
                <div className="uni-fin-par">
                  {campo('numero', 'Número', { autoComplete: 'off', maxLength: 20 })}
                  {campo('complemento', 'Complemento', { autoComplete: 'address-line2', maxLength: 60, placeholder: 'Opcional' })}
                </div>
                {campo('bairro', 'Bairro', { autoComplete: 'address-level3', maxLength: 80 })}
                <div className="uni-conta-grade is-cidade">
                  {campo('cidade', 'Cidade', { autoComplete: 'address-level2', maxLength: 80 })}
                  {campo('uf', 'UF', { autoComplete: 'address-level1', maxLength: 2 })}
                </div>
              </div>
            )}
          </section>

          <section className="uni-fin-bloco">
            <h2>Nota fiscal</h2>
            {dadosOk && !editandoDados ? (
              <div className="uni-fin-resumo uni-checkout-dados">
                <p>
                  <strong>{perfil.empresa || perfil.nome}</strong>
                  {rotuloDocumento(perfil.cnpj)} {perfil.cnpj}
                  <br />
                  {email}
                </p>
                <button type="button" className="uni-checkout-link" onClick={() => setEditandoDados(true)}>
                  Trocar
                </button>
              </div>
            ) : soFaltaDoc ? (
              <div className="uni-checkout-perfil">
                {entrada(
                  'cnpj',
                  'CPF ou CNPJ',
                  doc.cnpj,
                  (v) => setDoc((x) => ({ ...x, cnpj: formatarDocumento(v) })),
                  { inputMode: 'numeric', autoComplete: 'off', maxLength: 18 },
                  `A nota sai em nome de ${perfil.nome} e chega em ${email}.`,
                )}
                {docEmpresa && (
                  <>
                    <div className="uni-conta-grade">
                      {entrada('empresa', 'Nome da loja ou razão social', doc.empresa, (v) => setDoc((x) => ({ ...x, empresa: v })), {
                        autoComplete: 'organization',
                        maxLength: 120,
                        placeholder: 'Opcional',
                      })}
                      {entrada(
                        'ie',
                        'Inscrição Estadual',
                        doc.ie === SEM_IE ? '' : doc.ie,
                        (v) => setDoc((x) => ({ ...x, ie: v })),
                        { inputMode: 'numeric', autoComplete: 'off', maxLength: 20, disabled: doc.ie === SEM_IE },
                        DICA_IE,
                      )}
                    </div>
                    <SemInscricao
                      ie={doc.ie}
                      mudar={(ie) => {
                        setDoc((x) => ({ ...x, ie }));
                        if (erro?.campos?.ie) setErro(null);
                      }}
                    />
                  </>
                )}
              </div>
            ) : (
              <div className="uni-checkout-perfil">
                <FormPerfil perfil={perfil} semEndereco textoBotao="Salvar dados" aoSalvar={() => setEditandoDados(false)} />
              </div>
            )}
          </section>

          {DESCONTO_PIX > 0 && (
            <section className="uni-fin-bloco">
              <h2>Pagamento</h2>
              <div className="uni-checkout-forma" role="radiogroup" aria-label="Como quer pagar">
                <label className={noPix ? 'is-sel' : ''}>
                  <input type="radio" name="forma" checked={noPix} onChange={() => setForma('pix')} />
                  <strong>
                    Pix <em>{DESCONTO_PIX}% off</em>
                  </strong>
                  <b>{formatPriceBRL(totalPix)}</b>
                  <small>Aprovado na hora</small>
                </label>
                <label className={!noPix ? 'is-sel' : ''}>
                  <input type="radio" name="forma" checked={!noPix} onChange={() => setForma('cartao')} />
                  <strong>Cartão ou boleto</strong>
                  <b>{formatPriceBRL(totalCartao)}</b>
                  <small>Crédito, débito ou boleto</small>
                </label>
              </div>
            </section>
          )}
        </div>

        <aside className={'uni-checkout-resumo' + (atualizando ? ' is-atualizando' : '')} aria-busy={atualizando}>
          <div className="uni-couro">
            <h2>Resumo</h2>
            <div className="uni-checkout-total">
              <div>
                <span>
                  {c.pecas} {c.pecas === 1 ? 'peça' : 'peças'}
                </span>
                <span>{formatPriceBRL(c.total)}</span>
              </div>
              {noPix && descontoPix > 0 && (
                <div className="is-desconto">
                  <span>Desconto no Pix</span>
                  <span>− {formatPriceBRL(descontoPix)}</span>
                </div>
              )}
              <div>
                <span>{modo === 'retirada' ? 'Retirada na loja' : opcaoSel ? `Frete ${freteCompleto(opcaoSel)}` : 'Frete'}</span>
                <span>{modo === 'retirada' ? 'Grátis' : opcaoSel ? precoFrete(opcaoSel) : 'pelo CEP'}</span>
              </div>
              <div className="is-grande">
                <span>Total{noPix ? ' no Pix' : ''}</span>
                <span>{formatPriceBRL(totalAgora)}</span>
              </div>
            </div>
            {erro && (
              <p className="uni-fin-erro" role="alert">
                {erro.msg}
              </p>
            )}
            {faltam > 0 ? (
              <button type="button" className="uni-btn-compra" disabled>
                Faltam {faltam} {faltam === 1 ? 'peça' : 'peças'} para o mínimo de {PEDIDO_MINIMO}
              </button>
            ) : (
              <button type="button" className="uni-btn-compra uni-checkout-pagar" disabled={travado} aria-busy={ocupado} onClick={pagar}>
                {freteEscolhido && !ocupado && !calculando && <LockIcon size={18} />}
                {textoPagar}
              </button>
            )}
          </div>
          <p className="uni-checkout-nota">
            {noPix ? 'O QR code do Pix aparece' : 'Você preenche o cartão ou gera o boleto'} na tela segura do Mercado Pago. Ao pagar, você concorda com os{' '}
            <Link href="/termos" target="_blank">
              Termos de compra
            </Link>{' '}
            e a{' '}
            <Link href="/trocas" target="_blank">
              Política de trocas
            </Link>
            .
          </p>
          <p className="uni-checkout-nota">
            Dúvidas?{' '}
            <a href={waGeneral} target="_blank" rel="noopener noreferrer">
              Fale com a gente no WhatsApp
            </a>
          </p>
        </aside>
      </div>

      {faltam === 0 && (
        <div className={'uni-fin-barra' + (botaoNaTela ? ' is-escondida' : '')} inert={botaoNaTela}>
          <span>
            <strong>{formatPriceBRL(totalAgora)}</strong>
            <small>{freteEscolhido ? (noPix ? 'no Pix, com a entrega' : 'com a entrega') : 'sem o frete'}</small>
          </span>
          <button type="button" className="uni-btn-compra" disabled={travado} onClick={pagar}>
            {ocupado ? 'Abrindo…' : 'Pagar'}
          </button>
        </div>
      )}
    </div>
  );
}
