"use client";

import { LOJA_FISICA, STORE } from "@/lib/content/store";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  estimarFrete,
  type ResultadoEstimativa,
} from "@/app/(public)/finalizar/_acoes";
import { marcarEtapa } from "@/lib/analytics/client";
import { ListaFretes, type LinhaDeFrete } from "@/components/public/frete/ListaFretes";
import { POSTAGEM } from "@/lib/content/atacado";
import { guardarEscolha, RETIRADA, useEscolhaDeFrete } from "@/lib/frete/escolha";
import type { PedidoItem } from "@/lib/pedido";

/** CEP digitado na página da bolsa ou na sacola: o checkout já abre com ele. */
export const CHAVE_CEP = "uni-cep";

type ItemDoFrete = Pick<
  PedidoItem,
  "productId" | "colorName" | "size" | "qty"
>;

const digitos = (v: string) => v.replace(/\D/g, "").slice(0, 8);
const mascara = (v: string) => {
  const d = digitos(v);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/**
 * Resultados já calculados nesta visita. Abrir a sacola de novo ou voltar pra
 * mesma bolsa não consulta os Correios outra vez.
 */
const calculados = new Map<string, ResultadoEstimativa>();

/**
 * "Quanto fica o frete e quando chega?", antes de qualquer cadastro: na página
 * da bolsa (`lugar="peca"`) e na sacola. Mostra todas as opções pro CEP, mais a
 * retirada sem frete (se houver loja física), e a que ela marcar já vai escolhida pro checkout.
 *
 * Quem já digitou o CEP uma vez não digita de novo: nas próximas bolsas e na
 * sacola o frete aparece sozinho.
 */
export function CalculadoraFrete({
  items,
  lugar,
  aoMudar,
}: {
  items: ItemDoFrete[];
  lugar: "peca" | "sacola";
  /** A opção marcada (a sacola soma no total); null enquanto não há cálculo. */
  aoMudar?: (o: LinhaDeFrete | null) => void;
}) {
  const id = useId();
  const [cep, setCep] = useState("");
  /** O CEP que vale: o salvo de antes, ou o que ela acabou de confirmar. */
  const [cepUsado, setCepUsado] = useState("");
  const [r, setR] = useState<{
    chave: string;
    res: ResultadoEstimativa;
  } | null>(null);
  // A cor não muda o frete: trocar de cor não recalcula.
  const chave = JSON.stringify([
    cepUsado,
    ...items.map((i) => [i.productId, i.size, i.qty]),
  ]);

  useEffect(() => {
    try {
      const salvo = digitos(window.localStorage.getItem(CHAVE_CEP) ?? "");
      if (salvo.length === 8) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o CEP salvo uma vez, depois de montar
        setCep(mascara(salvo));
        setCepUsado(salvo);
      }
    } catch {
      /* sem localStorage: começa vazio */
    }
  }, []);

  const pediu = useRef(false);
  useEffect(() => {
    if (cepUsado.length !== 8) return;
    let vivo = true;
    const pronto = calculados.get(chave);
    // Mudando a quantidade no "+", espera parar antes de consultar.
    const t = window.setTimeout(
      async () => {
        const res =
          pronto ??
          (await estimarFrete(
            items.map(({ productId, colorName, size, qty }) => ({
              productId,
              colorName,
              size,
              qty,
            })),
            cepUsado,
          ).catch(
            (): ResultadoEstimativa => ({
              ok: false,
              erro: "Não conseguimos calcular agora. O frete aparece no próximo passo.",
            }),
          ));
        if (res.ok) calculados.set(chave, res);
        if (vivo) setR({ chave, res });
      },
      pronto || pediu.current ? 0 : 500,
    );
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
    // `chave` resume `items` e o CEP: só consulta quando um deles muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  // O resultado vale pro pedido e pro CEP com que foi calculado.
  const res = r && r.chave === chave ? r.res : null;
  const calculando = cepUsado.length === 8 && !res;

  const marcada = useEscolhaDeFrete();
  const opcoes = useMemo<LinhaDeFrete[]>(
    () =>
      res?.ok
        ? [
            ...res.opcoes.map((o) => ({ ...o, id: String(o.id) })),
            ...(LOJA_FISICA
              ? [{ id: RETIRADA, nome: "Retirar na loja", prazo: `${STORE.district}, São Paulo`, preco: 0 }]
              : []),
          ]
        : [],
    [res],
  );
  // Sem escolha guardada (ou a guardada não atende este CEP): a mais barata.
  const atual = opcoes.find((o) => o.id === marcada) ?? opcoes[0] ?? null;
  useEffect(() => {
    aoMudar?.(atual);
  }, [atual, aoMudar]);

  // Na sacola o resultado aparece abaixo do campo, dentro da parte que rola:
  // só leva a tela até ele se foi ela quem pediu.
  const caixaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!res || !pediu.current) return;
    pediu.current = false;
    caixaRef.current?.scrollIntoView({ block: "nearest" });
  }, [res]);

  const calcular = () => {
    const d = digitos(cep);
    if (d.length !== 8) return;
    pediu.current = true;
    try {
      window.localStorage.setItem(CHAVE_CEP, d);
    } catch {
      /* sem localStorage: só não lembra */
    }
    marcarEtapa("frete");
    // Mesmo CEP depois de um erro: tenta de novo.
    if (d === cepUsado && res && !res.ok) {
      setR(null);
      setCepUsado("");
      window.setTimeout(() => setCepUsado(d), 0);
      return;
    }
    setCepUsado(d);
  };

  return (
    <div className={`uni-frete is-${lugar}`} ref={caixaRef}>
      <form
        className="uni-frete-linha"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
          calcular();
        }}
      >
        <label htmlFor={id}>Frete e prazo de entrega</label>
        <input
          id={id}
          name="cep"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Seu CEP"
          value={cep}
          onChange={(e) => setCep(mascara(e.target.value))}
          maxLength={9}
        />
        <button
          type="submit"
          disabled={calculando || digitos(cep).length !== 8}
        >
          {calculando ? "Calculando" : "Calcular"}
        </button>
      </form>
      <div className="uni-frete-res" aria-live="polite">
        {calculando && <FretesCarregando />}
        {res &&
          (res.ok && atual ? (
            <>
              <ListaFretes grupo={`frete-${lugar}`} opcoes={opcoes} escolhida={atual.id} aoEscolher={guardarEscolha} />
              <p className="uni-frete-nota">
                {/* Na página da bolsa a postagem já aparece logo abaixo. */}
                {lugar === "sacola" && `${POSTAGEM}. `}
                Os prazos já contam o dia da postagem.
              </p>
            </>
          ) : (
            <p className="uni-frete-erro">{res.ok ? "" : res.erro}</p>
          ))}
      </div>
    </div>
  );
}

/** Lugar das opções enquanto a cotação não chega: a tela não pula quando vem. */
export function FretesCarregando() {
  return (
    <div className="uni-fretes is-carregando" role="status" aria-label="Buscando as opções de frete">
      {[0, 1, 2].map((i) => (
        <span key={i} className="uni-fretes-op" aria-hidden="true">
          <i className="uni-esq" />
          <i className="uni-esq uni-esq-linha" />
          <i className="uni-esq uni-esq-linha" />
        </span>
      ))}
    </div>
  );
}
