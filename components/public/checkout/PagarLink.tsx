'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { SingleBagIcon } from '@/components/public/icons';
import { pagarLink } from '@/app/(public)/pagar/[ref]/_acoes';
import { juntarIguais, pecasDoLink, somaDasPecas, totalDoLink, type ItemDoLink } from '@/lib/checkout/links-tipos';
import { contarPecas } from '@/lib/content/atacado';
import { STORE } from '@/lib/content/store';
import { formatarDocumento, formatarTelefone, SEM_IE, soDigitos, type Perfil } from '@/lib/contas/regras';
import { DICA_IE, SemInscricao } from '@/components/public/checkout/SemInscricao';
import { formatPriceBRL } from '@/lib/format';
import { buscarCep } from '@/lib/frete/cep';
import { publicImageUrl } from '@/lib/supabase/image-url';

const CAMPOS = ['nome', 'email', 'telefone', 'cnpj', 'empresa', 'ie', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;
type Campo = (typeof CAMPOS)[number];
type Dados = Record<Campo, string>;

const MASCARA: Partial<Record<Campo, (v: string) => string>> = {
  cnpj: formatarDocumento,
  telefone: formatarTelefone,
  cep: (v) => soDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2'),
  uf: (v) => v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2),
};

/**
 * A tela do link de pagamento: as peças e o preço já vêm prontos (a loja
 * montou), e a cliente preenche os dados da nota e paga. Uma forma só de
 * pagar: Pix, cartão e boleto aparecem juntos no Mercado Pago, porque o preço
 * combinado é o mesmo em todos.
 */
export function PagarLink({
  refPedido,
  itens,
  entrega,
  frete,
  vence,
  ajuda,
  inicial,
}: {
  refPedido: string;
  itens: ItemDoLink[];
  entrega: 'retirada' | 'envio';
  frete: number;
  vence: string;
  ajuda: string;
  inicial: Partial<Perfil> & { email?: string };
}) {
  const [d, setD] = useState<Dados>(() => Object.fromEntries(CAMPOS.map((k) => [k, inicial[k] ?? ''])) as Dados);
  const [erro, setErro] = useState<{ msg: string; campos: Record<string, string> } | null>(null);
  const [pagando, startPagar] = useTransition();
  const [indo, setIndo] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const cepBuscado = useRef(soDigitos(inicial.cep ?? ''));
  const form = useRef<HTMLFormElement>(null);

  const empresa = soDigitos(d.cnpj).length > 11;
  const total = totalDoLink({ itens, entrega, frete });
  const pecas = pecasDoLink(itens);

  /** CEP completo: preenche rua, bairro e cidade, e pula pro número. */
  const mudouCep = (valor: string) => {
    const cep = soDigitos(valor);
    if (cep.length !== 8 || cep === cepBuscado.current) return;
    cepBuscado.current = cep;
    setBuscandoCep(true);
    buscarCep(cep)
      .then((a) => {
        if (!a || cepBuscado.current !== cep) return;
        setD((x) => ({ ...x, rua: a.rua || x.rua, bairro: a.bairro || x.bairro, cidade: a.cidade, uf: a.uf }));
        limparErros(['cidade', 'uf', ...(a.rua ? (['rua'] as const) : []), ...(a.bairro ? (['bairro'] as const) : [])]);
        form.current?.querySelector<HTMLInputElement>('input[name="numero"]')?.focus();
      })
      .finally(() => setBuscandoCep(false));
  };

  /** Corrigiu os campos: o aviso vermelho deles sai; sem nenhum, sai o aviso geral. */
  const limparErros = (corrigidos: Campo[]) =>
    setErro((e) => {
      if (!e) return e;
      const campos = Object.fromEntries(Object.entries(e.campos).filter(([k]) => !corrigidos.includes(k as Campo)));
      return Object.keys(campos).length > 0 ? { ...e, campos } : null;
    });

  const pagar = () => {
    setErro(null);
    startPagar(async () => {
      const r = await pagarLink(refPedido, empresa ? d : { ...d, empresa: '', ie: '' }).catch(() => ({
        ok: false as const,
        erro: 'Sem conexão com o site. Confira a internet e tente de novo.',
        campos: undefined,
      }));
      if (!r.ok) {
        const campos = r.campos ?? {};
        setErro({ msg: r.erro, campos });
        // Leva a pessoa até o primeiro campo que falta.
        const primeiro = CAMPOS.find((k) => campos[k]);
        if (primeiro) requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>(`input[name="${primeiro}"]`)?.focus());
        return;
      }
      setIndo(true);
      window.location.assign(r.url);
    });
  };

  const campo = (k: Campo, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, dica?: string) => {
    const msg = erro?.campos[k];
    return (
      <label className={'uni-conta-campo' + (msg ? ' has-erro' : '')}>
        <span>{rotulo}</span>
        <div className="uni-conta-input">
          <input
            name={k}
            value={k === 'ie' && d.ie === SEM_IE ? '' : d[k]}
            onChange={(e) => {
              const v = MASCARA[k]?.(e.target.value) ?? e.target.value;
              setD((x) => ({ ...x, [k]: v }));
              if (k === 'cep') mudouCep(v);
              if (msg) limparErros([k]);
            }}
            aria-invalid={msg ? true : undefined}
            {...props}
          />
        </div>
        {(msg || dica) && <small className={msg ? 'is-erro' : undefined}>{msg || dica}</small>}
      </label>
    );
  };

  return (
    <form
      ref={form}
      className="uni-checkout"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pagar();
      }}
    >
      <div className="uni-checkout-grade">
        <div className="uni-checkout-principal">
          <section className="uni-fin-bloco">
            <h2>Seu pedido</h2>
            <ul className="uni-checkout-linhas">
              {juntarIguais(itens).map((i, k) => (
                <li key={k} className="uni-checkout-linha">
                  <span className={'uni-checkout-foto' + (i.imagem ? '' : ' is-vazia')}>
                    {i.imagem ? <Image src={publicImageUrl(i.imagem)} alt="" fill sizes="96px" /> : <SingleBagIcon size={30} />}
                  </span>
                  <div className="uni-checkout-linha-info">
                    <span className="uni-checkout-linha-nome">{i.nome}</span>
                    {(i.cor || i.tamanho) && (
                      <span className="uni-checkout-linha-var">{[i.cor, i.tamanho && `Tam. ${i.tamanho}`].filter(Boolean).join(' · ')}</span>
                    )}
                    <div className="uni-checkout-linha-acoes">
                      <span className="uni-checkout-linha-preco">
                        {i.preco === null ? contarPecas(i.qty) : `${i.qty} × ${formatPriceBRL(i.preco)}`}
                      </span>
                      <span className="uni-checkout-linha-total">{formatPriceBRL(i.subtotal)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="uni-fin-bloco">
            <h2>Seus dados</h2>
            <p className="uni-conta-pequeno">Vão na nota fiscal. Não precisa criar conta.</p>
            <div className="uni-conta-form">
              {campo('nome', 'Nome completo', { autoComplete: 'name', maxLength: 80 })}
              <div className="uni-conta-grade">
                {campo('telefone', 'WhatsApp com DDD', { type: 'tel', inputMode: 'tel', autoComplete: 'tel-national', maxLength: 16 })}
                {campo('cnpj', 'CPF ou CNPJ', { inputMode: 'numeric', autoComplete: 'off', maxLength: 18 })}
              </div>
              {campo('email', 'E-mail', { type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 254 }, 'A confirmação e a nota fiscal chegam nele.')}
              {empresa && (
                <>
                  <div className="uni-conta-grade">
                    {campo('empresa', 'Nome da loja ou razão social (opcional)', { autoComplete: 'organization', maxLength: 120 })}
                    {campo('ie', 'Inscrição Estadual', { inputMode: 'numeric', autoComplete: 'off', maxLength: 20, disabled: d.ie === SEM_IE }, DICA_IE)}
                  </div>
                  <SemInscricao
                    ie={d.ie}
                    mudar={(ie) => {
                      setD((x) => ({ ...x, ie }));
                      limparErros(['ie']);
                    }}
                  />
                </>
              )}
            </div>
          </section>

          <section className="uni-fin-bloco">
            <h2>{entrega === 'envio' ? 'Endereço de entrega' : 'Seu endereço'}</h2>
            <p className="uni-conta-pequeno">
              {entrega === 'envio'
                ? 'Enviamos para cá, com nota fiscal.'
                : `Só para a nota fiscal. Você retira na loja: ${STORE.name}, ${STORE.unitText}, ${STORE.street}, ${STORE.district}.`}
            </p>
            <div className="uni-conta-form">
              {campo('cep', 'CEP', { inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 9 }, buscandoCep ? 'Buscando o endereço…' : undefined)}
              {campo('rua', 'Rua', { autoComplete: 'address-line1', maxLength: 120 })}
              <div className="uni-conta-grade">
                {campo('numero', 'Número', { autoComplete: 'off', maxLength: 20 })}
                {campo('complemento', 'Complemento (opcional)', { autoComplete: 'address-line2', maxLength: 60 })}
              </div>
              {campo('bairro', 'Bairro', { autoComplete: 'address-level3', maxLength: 80 })}
              <div className="uni-conta-grade is-cidade">
                {campo('cidade', 'Cidade', { autoComplete: 'address-level2', maxLength: 80 })}
                {campo('uf', 'UF', { autoComplete: 'address-level1', maxLength: 2 })}
              </div>
            </div>
          </section>
        </div>

        <aside className="uni-checkout-resumo">
          <div className="uni-couro">
          <h2>Resumo</h2>
          <div className="uni-checkout-total">
            <div>
              <span>{contarPecas(pecas)}</span>
              <span>{formatPriceBRL(somaDasPecas(itens))}</span>
            </div>
            <div>
              <span>{entrega === 'envio' ? 'Frete' : 'Retirada na loja'}</span>
              <span>{entrega === 'envio' && frete > 0 ? formatPriceBRL(frete) : 'Grátis'}</span>
            </div>
            <div className="is-grande">
              <span>Total</span>
              <span>{formatPriceBRL(total)}</span>
            </div>
          </div>
          {erro && (
            <p className="uni-fin-erro" role="alert">
              {erro.msg}
            </p>
          )}
          <button type="submit" className="uni-btn-compra uni-checkout-pagar" disabled={pagando || indo}>
            {pagando || indo ? 'Abrindo o Mercado Pago…' : `Pagar ${formatPriceBRL(total)}`}
          </button>
          </div>
          <p className="uni-checkout-nota">
            Pix, cartão ou boleto na tela segura do Mercado Pago. Os dados do cartão não passam pelo nosso site. Este link vale até {vence}.
            <br />
            Ao pagar, você concorda com os{' '}
            <Link href="/termos" target="_blank">
              Termos de compra
            </Link>{' '}
            e a{' '}
            <Link href="/trocas" target="_blank">
              Política de trocas
            </Link>
            .
            <br />
            Dúvidas?{' '}
            <a href={ajuda} target="_blank" rel="noopener noreferrer">
              Fale com a gente no WhatsApp
            </a>
          </p>
        </aside>
      </div>
    </form>
  );
}
