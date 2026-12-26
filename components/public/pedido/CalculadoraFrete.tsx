"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  estimarFrete,
  type ResultadoEstimativa,
} from "@/app/(public)/finalizar/_acoes";
import { marcarEtapa } from "@/lib/analytics/client";
import { formatPriceBRL } from "@/lib/format";
import { POSTAGEM } from "@/lib/content/atacado";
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
 * da bolsa (`lugar="peca"`) e na sacola. Mostra as opções mais baratas pro CEP
 * e lembra que dá pra retirar no Brás sem frete.
 *
 * Quem já digitou o CEP uma vez não digita de novo: nas próximas bolsas e na
 * sacola o frete aparece sozinho.
 */
export function CalculadoraFrete({
  items,
  lugar,
}: {
  items: ItemDoFrete[];
  lugar: "peca" | "sacola";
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
        <label htmlFor={id}>
          {lugar === "peca" ? "Frete e prazo de entrega" : "Calcular frete"}
        </label>
        <input
          id={id}
          name="cep"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder={lugar === "peca" ? "Seu CEP" : "00000-000"}
          value={cep}
          onChange={(e) => setCep(mascara(e.target.value))}
          maxLength={9}
        />
        <button
          type="submit"
          disabled={calculando || digitos(cep).length !== 8}
        >
          {calculando ? "…" : lugar === "peca" ? "Calcular" : "OK"}
        </button>
      </form>
      <div className="uni-frete-res" role="status">
        {calculando && <p>Calculando o frete…</p>}
        {res &&
          (res.ok ? (
            <>
              <ul>
                {res.opcoes.map((o) => (
                  <li key={o.nome}>
                    <span>
                      {lugar === "peca" ? (
                        <>
                          <span className="uni-frete-chega">Chega em </span>
                          {o.prazo} <small>· {o.nome}</small>
                        </>
                      ) : (
                        <>
                          {o.nome} <small>· {o.prazo}</small>
                        </>
                      )}
                    </span>
                    <strong>
                      {o.preco === 0 ? (
                        <>
                          {o.precoOriginal ? (
                            <s>{formatPriceBRL(o.precoOriginal)}</s>
                          ) : null}{" "}
                          Grátis
                        </>
                      ) : (
                        formatPriceBRL(o.preco)
                      )}
                    </strong>
                  </li>
                ))}
                <li>
                  <span>Retirar na loja (Brás)</span>
                  <strong>Grátis</strong>
                </li>
              </ul>
              <p className="uni-frete-nota">
                {/* Na página da bolsa a postagem já aparece logo abaixo. */}
                {lugar === "sacola" && <strong>{POSTAGEM}. </strong>}
                Os prazos acima já contam o dia da postagem.
              </p>
            </>
          ) : (
            <p>{res.erro}</p>
          ))}
      </div>
    </div>
  );
}
