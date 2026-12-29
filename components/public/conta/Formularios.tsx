'use client';

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  cadastrar,
  confirmarLink,
  criarSenha,
  definirNovaSenha,
  entrar,
  pedirNovaSenha,
  salvarPerfil,
  trocarSenha,
  type Resultado,
} from '@/app/(public)/conta/_acoes';
import { DICA_IE, SemInscricao } from '@/components/public/checkout/SemInscricao';
import { formatarDocumento, formatarTelefone, indoComprar, SEM_IE, SENHA_MIN, soDigitos, type Perfil } from '@/lib/contas/regras';

/* ─── Peças ─────────────────────────────────────────────────────────────── */

function Aviso({ r }: { r: Resultado | null }) {
  if (!r) return null;
  if (r.ok) return r.mensagem ? <p className="uni-conta-aviso is-ok" role="status">{r.mensagem}</p> : null;
  return <p className="uni-conta-aviso is-erro" role="alert">{r.erro}</p>;
}

type CampoProps = {
  nome: string;
  rotulo: string;
  r: Resultado | null;
  tipo?: string;
  auto?: string;
  valor?: string;
  dica?: ReactNode;
  mascara?: (v: string) => string;
  modo?: 'numeric' | 'tel' | 'email' | 'text';
  max?: number;
  /** Campo que pode ficar vazio. */
  opcional?: boolean;
  /** Avisa quem está em volta do que foi digitado. */
  aoMudar?: (v: string) => void;
};

function Campo({ nome, rotulo, r, tipo = 'text', auto, valor, dica, mascara, modo, max, opcional, aoMudar }: CampoProps) {
  const id = useId();
  const erro = r && !r.ok ? r.campos?.[nome] : undefined;
  const [v, setV] = useState(valor ?? '');
  const [ver, setVer] = useState(false);
  const senha = tipo === 'password';
  return (
    <label className={'uni-conta-campo' + (erro ? ' has-erro' : '')} htmlFor={id}>
      <span>{rotulo}</span>
      <div className="uni-conta-input">
        <input
          id={id}
          name={nome}
          type={senha && ver ? 'text' : tipo}
          autoComplete={auto}
          inputMode={modo}
          maxLength={max}
          value={v}
          onChange={(e) => {
            const novo = mascara ? mascara(e.target.value) : e.target.value;
            setV(novo);
            aoMudar?.(novo);
          }}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro || dica ? `${id}-d` : undefined}
          required={!opcional}
        />
        {senha && (
          <button type="button" className="uni-conta-ver" onClick={() => setVer((x) => !x)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>
            {ver ? 'Esconder' : 'Mostrar'}
          </button>
        )}
      </div>
      {(erro || dica) && (
        <small id={`${id}-d`} className={erro ? 'is-erro' : undefined}>
          {erro ?? dica}
        </small>
      )}
    </label>
  );
}

function Enviar({ pendente, linha, children }: { pendente: boolean; /** Botão secundário, só contorno. */ linha?: boolean; children: ReactNode }) {
  return (
    <button type="submit" className={'uni-conta-btn' + (linha ? ' is-linha' : '')} disabled={pendente} aria-busy={pendente}>
      {pendente ? 'Aguarde…' : children}
    </button>
  );
}

const DICA_SENHA = `Pelo menos ${SENHA_MIN} caracteres, com letras e números.`;

/* ─── Formulários ───────────────────────────────────────────────────────── */

export function FormEntrar({ next }: { next?: string }) {
  const [r, acao, pendente] = useActionState(entrar, null);
  return (
    <form action={acao} className="uni-conta-form" noValidate>
      <Aviso r={r} />
      <input type="hidden" name="next" value={next ?? ''} />
      <Campo nome="email" rotulo="E-mail" tipo="email" auto="email" modo="email" r={r} max={254} />
      <Campo nome="senha" rotulo="Senha" tipo="password" auto="current-password" r={r} max={200} />
      <p className="uni-conta-linha-dir">
        <Link href="/conta/esqueci-senha">Esqueci minha senha</Link>
      </p>
      <Enviar pendente={pendente}>Entrar</Enviar>
      <p className="uni-conta-rodape">
        Comprou e ainda não criou senha? <Link href="/conta/esqueci-senha?criar=1">Receba um link por e-mail</Link>
      </p>
      <p className="uni-conta-rodape">
        {indoComprar(next) ? 'Primeira compra?' : 'Ainda não tem conta?'}{' '}
        <Link href={next ? `/conta/cadastro?next=${encodeURIComponent(next)}` : '/conta/cadastro'}>
          {indoComprar(next) ? 'Continuar sem senha' : 'Criar conta'}
        </Link>
      </p>
    </form>
  );
}

/**
 * O e-mail digitado já tem cadastro. Quem comprou sem criar senha não tem o
 * que digitar em "Entrar": por isso o link por e-mail sai daqui mesmo.
 */
function JaTemConta({ email, erro, next }: { email: string; erro: string; next?: string }) {
  const [l, pedir, pedindo] = useActionState(pedirNovaSenha, null);
  const caixa = useRef<HTMLDivElement>(null);
  // O aviso nasce fora da tela em celular pequeno: leva até ele.
  useEffect(() => caixa.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), []);
  const entrarEm = next ? `/conta/entrar?next=${encodeURIComponent(next)}` : '/conta/entrar';
  const mandar = () => {
    const fd = new FormData();
    fd.set('email', email);
    startTransition(() => pedir(fd));
  };
  return (
    <div className="uni-ja-tem" role="alert" ref={caixa}>
      {l?.ok ? (
        <>
          <strong>Link enviado</strong>
          <p>
            Abra o e-mail que mandamos para <b>{email}</b>, crie a senha e volte aqui para entrar. Suas peças continuam na sacola.
          </p>
          <Link className="uni-conta-btn" href={entrarEm}>
            Já criei, entrar
          </Link>
          <p className="uni-conta-pequeno">Não chegou? Olhe o spam.</p>
        </>
      ) : (
        <>
          <strong>{erro}</strong>
          <p>
            Entre com a sua senha. Se você não criou uma, ou esqueceu, mandamos um link para <b>{email}</b>.
          </p>
          <Link className="uni-conta-btn" href={entrarEm}>
            Entrar com senha
          </Link>
          <button type="button" className="uni-conta-btn is-linha" onClick={mandar} disabled={pedindo} aria-busy={pedindo}>
            {pedindo ? 'Enviando…' : 'Receber link por e-mail'}
          </button>
          {l && !l.ok && <small className="uni-conta-erro-solto">{l.erro}</small>}
        </>
      )}
    </div>
  );
}

export function FormCadastro({ next }: { next?: string }) {
  const [r, acao, pendente] = useActionState(cadastrar, null);
  const [aceite, setAceite] = useState(false);
  // No meio da compra não pede senha: a cliente cria depois de pagar.
  const comprando = indoComprar(next);
  const jaTem = r && !r.ok ? r.jaTemConta : undefined;
  return (
    <form action={acao} className="uni-conta-form" noValidate>
      {!jaTem && <Aviso r={r} />}
      <input type="hidden" name="next" value={next ?? ''} />
      <div className="uni-conta-grade">
        <Campo nome="nome" rotulo="Seu nome" auto="name" r={r} max={80} />
        <Campo nome="telefone" rotulo="WhatsApp com DDD" tipo="tel" auto="tel-national" modo="tel" mascara={formatarTelefone} r={r} max={16} />
      </div>
      <Campo
        nome="email"
        rotulo="E-mail"
        tipo="email"
        auto="email"
        modo="email"
        r={r}
        max={254}
        dica={comprando ? 'O comprovante e o rastreio chegam neste e-mail.' : undefined}
      />
      {!comprando && <Campo nome="senha" rotulo="Crie uma senha" tipo="password" auto="new-password" r={r} dica={DICA_SENHA} max={200} />}
      {/* Armadilha pra robô: escondida de gente, fora da ordem do Tab. */}
      <div className="uni-conta-isca" aria-hidden="true">
        <label>
          Site <input type="text" name="site" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <label className={'uni-conta-aceite' + (r && !r.ok && r.campos?.aceite ? ' has-erro' : '')}>
        <input
          type="checkbox"
          name="aceite"
          required
          checked={aceite}
          onChange={(e) => {
            // O React limpa o formulário depois de cada envio e a caixinha volta ao
            // valor inicial: sem isto, um erro no e-mail desmarcava o aceite.
            e.target.defaultChecked = e.target.checked;
            setAceite(e.target.checked);
          }}
        />
        <span>
          Li e aceito os <Link href="/termos" target="_blank">Termos de compra</Link> e a{' '}
          <Link href="/privacidade" target="_blank">Política de Privacidade</Link>. Usamos seus dados para atender seus
          pedidos e avisar de novidades por e-mail (dá pra sair da lista quando quiser).
        </span>
      </label>
      {r && !r.ok && r.campos?.aceite && <small className="uni-conta-erro-solto">{r.campos.aceite}</small>}
      {jaTem && r && !r.ok && <JaTemConta key={jaTem} email={jaTem} erro={r.erro} next={next} />}
      <Enviar pendente={pendente} linha={!!jaTem}>
        {jaTem ? 'Tentar com outro e-mail' : comprando ? 'Continuar para a entrega' : 'Criar conta'}
      </Enviar>
      <p className="uni-conta-rodape">
        {comprando ? 'Já tem senha?' : 'Já tem conta?'}{' '}
        <Link href={next ? `/conta/entrar?next=${encodeURIComponent(next)}` : '/conta/entrar'}>Entrar</Link>
      </p>
    </form>
  );
}

export function FormEsqueci() {
  const [r, acao, pendente] = useActionState(pedirNovaSenha, null);
  if (r?.ok) {
    return (
      <div className="uni-conta-feito" role="status">
        <h2>Confira seu e-mail</h2>
        <p>
          Se existir uma conta com <strong>{r.mensagem}</strong>, mandamos um link para criar uma senha nova. O link só funciona
          uma vez.
        </p>
        <p className="uni-conta-pequeno">Não chegou? Olhe o spam, ou peça de novo daqui a alguns minutos.</p>
        <Link className="uni-conta-btn is-linha" href="/conta/entrar">
          Voltar para o login
        </Link>
      </div>
    );
  }
  return (
    <form action={acao} className="uni-conta-form" noValidate>
      <Aviso r={r} />
      <Campo nome="email" rotulo="E-mail da conta" tipo="email" auto="email" modo="email" r={r} max={254} />
      <Enviar pendente={pendente}>Mandar link</Enviar>
      <p className="uni-conta-rodape">
        Lembrou? <Link href="/conta/entrar">Entrar</Link>
      </p>
    </form>
  );
}

export function FormConfirmar({ tipo, t }: { tipo: string; t: string }) {
  const [r, acao, pendente] = useActionState(confirmarLink, null);
  return (
    <form action={acao} className="uni-conta-form">
      <Aviso r={r} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="t" value={t} />
      <Enviar pendente={pendente}>{tipo === 'senha' ? 'Continuar para a nova senha' : 'Ativar minha conta'}</Enviar>
      {r && !r.ok && (
        <p className="uni-conta-rodape">
          {tipo === 'senha' ? <Link href="/conta/esqueci-senha">Pedir outro link</Link> : <Link href="/conta/entrar">Ir para o login</Link>}
        </p>
      )}
    </form>
  );
}

export function FormNovaSenha() {
  const [r, acao, pendente] = useActionState(definirNovaSenha, null);
  return (
    <form action={acao} className="uni-conta-form" noValidate>
      <Aviso r={r} />
      <Campo nome="senha" rotulo="Nova senha" tipo="password" auto="new-password" r={r} dica={DICA_SENHA} max={200} />
      <Campo nome="confirmar" rotulo="Repita a nova senha" tipo="password" auto="new-password" r={r} max={200} />
      <Enviar pendente={pendente}>Salvar nova senha</Enviar>
    </form>
  );
}

/**
 * Primeira senha de quem comprou sem criar uma: na página do pedido (depois
 * de pagar) e em Minha conta. Fica sempre montada: ao salvar, a página
 * recarrega os dados e `semSenha` vira falso, mas a confirmação continua.
 */
export function CriarSenha({ semSenha, email, texto }: { semSenha: boolean; email: string; texto: string }) {
  const [r, acao, pendente] = useActionState(criarSenha, null);
  if (r?.ok) {
    return (
      <p className="uni-conta-aviso is-ok uni-criar-senha-feito" role="status">
        {r.mensagem}
      </p>
    );
  }
  if (!semSenha) return null;
  return (
    <section className="uni-criar-senha" id="criar-senha" aria-labelledby="criar-senha-t">
      <h2 id="criar-senha-t">Crie sua senha</h2>
      <p>{texto}</p>
      <form action={acao} className="uni-conta-form" noValidate>
        <Aviso r={r} />
        {/* Só para o celular guardar a senha junto com o e-mail certo. */}
        <input type="text" name="usuario" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" className="uni-conta-isca" />
        <Campo nome="senha" rotulo="Sua senha" tipo="password" auto="new-password" r={r} dica={DICA_SENHA} max={200} />
        <Enviar pendente={pendente}>Salvar senha</Enviar>
      </form>
    </section>
  );
}

export function FormPerfil({
  perfil,
  aoSalvar,
  semEndereco,
  textoBotao = 'Salvar dados',
}: {
  perfil: Partial<Perfil>;
  aoSalvar?: () => void;
  semEndereco?: boolean;
  textoBotao?: string;
}) {
  const [r, acao, pendente] = useActionState(async (prev: Resultado | null, fd: FormData) => {
    const res = await salvarPerfil(prev, fd);
    if (res.ok) aoSalvar?.();
    return res;
  }, null);
  const [cnpj, setCnpj] = useState(perfil.cnpj ?? '');
  const [semIe, setSemIe] = useState(perfil.ie === SEM_IE);
  // CPF não tem Inscrição Estadual: a pergunta só aparece com CNPJ.
  const empresa = soDigitos(cnpj).length > 11;
  return (
    <form action={acao} className="uni-conta-form" noValidate>
      <Aviso r={r} />
      <div className="uni-conta-grade">
        <Campo nome="nome" rotulo="Seu nome" auto="name" valor={perfil.nome} r={r} max={80} />
        <Campo nome="empresa" rotulo="Loja ou razão social (se tiver)" auto="organization" valor={perfil.empresa} r={r} max={120} opcional />
        <Campo nome="cnpj" rotulo="CPF ou CNPJ" modo="numeric" mascara={formatarDocumento} valor={perfil.cnpj} r={r} max={18} aoMudar={setCnpj} />
        <Campo nome="telefone" rotulo="WhatsApp com DDD" tipo="tel" auto="tel-national" modo="tel" mascara={formatarTelefone} valor={perfil.telefone} r={r} max={16} />
      </div>
      {empresa && !semIe && (
        <Campo nome="ie" rotulo="Inscrição Estadual" modo="numeric" valor={perfil.ie === SEM_IE ? '' : perfil.ie} r={r} max={20} dica={DICA_IE} />
      )}
      {empresa && <SemInscricao ie={semIe ? SEM_IE : ''} mudar={(ie) => setSemIe(ie === SEM_IE)} />}
      {/* Vai no formulário mesmo quando o campo não aparece: "não tem", ou vazio para CPF. */}
      {(!empresa || semIe) && <input type="hidden" name="ie" value={empresa ? SEM_IE : ''} />}
      {!semEndereco && (
        <>
          <p className="uni-conta-pequeno" style={{ margin: '4px 0 -4px' }}>
            Endereço (vai na nota fiscal). Se ficar em branco, ele é salvo na sua primeira compra:
          </p>
          <div className="uni-conta-grade">
            <Campo nome="cep" rotulo="CEP" modo="numeric" auto="postal-code" valor={perfil.cep} r={r} max={9} opcional />
            <Campo nome="numero" rotulo="Número" auto="address-line2" valor={perfil.numero} r={r} max={20} opcional />
          </div>
          <Campo nome="rua" rotulo="Rua" auto="address-line1" valor={perfil.rua} r={r} max={120} opcional />
          <div className="uni-conta-grade">
            <Campo nome="complemento" rotulo="Complemento (opcional)" valor={perfil.complemento} r={r} max={60} opcional />
            <Campo nome="bairro" rotulo="Bairro" valor={perfil.bairro} r={r} max={80} opcional />
          </div>
          <div className="uni-conta-grade is-cidade">
            <Campo nome="cidade" rotulo="Cidade" auto="address-level2" valor={perfil.cidade} r={r} max={80} opcional />
            <Campo nome="uf" rotulo="UF" auto="address-level1" valor={perfil.uf} r={r} max={2} mascara={(v) => v.toUpperCase().slice(0, 2)} opcional />
          </div>
        </>
      )}
      <Enviar pendente={pendente}>{textoBotao}</Enviar>
    </form>
  );
}

export function FormTrocarSenha() {
  const [r, acao, pendente] = useActionState(trocarSenha, null);
  // Depois de trocar com sucesso, o formulário volta vazio (chave nova).
  return (
    <form key={r?.ok ? 'feito' : 'aberto'} action={acao} className="uni-conta-form" noValidate>
      <Aviso r={r} />
      <Campo nome="atual" rotulo="Senha atual" tipo="password" auto="current-password" r={r} dica="A que você usa para entrar no site." max={200} />
      <Campo nome="senha" rotulo="Nova senha" tipo="password" auto="new-password" r={r} dica={DICA_SENHA} max={200} />
      <Campo nome="confirmar" rotulo="Repita a nova senha" tipo="password" auto="new-password" r={r} max={200} />
      <Enviar pendente={pendente}>Trocar senha</Enviar>
    </form>
  );
}
