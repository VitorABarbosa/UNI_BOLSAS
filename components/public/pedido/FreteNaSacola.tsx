"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  estimarFrete,
  type ResultadoEstimativa,
} from "@/app/(public)/finalizar/_acoes";
import { formatPriceBRL } from "@/lib/format";
import { POSTAGEM } from "@/lib/content/atacado";
import type { PedidoItem } from "@/lib/pedido";

/** CEP digitado na sacola: o checkout já abre com ele preenchido. */
export const CHAVE_CEP = "uni-cep";

const mascara = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/**
 * "Quanto fica o frete?" na sacola, antes de qualquer cadastro. Mostra as
 * opções mais baratas pro CEP e lembra que dá pra retirar no Brás sem frete.
 */
export function FreteNaSacola({ items }: { items: PedidoItem[] }) {
  const [cep, setCep] = useState("");
  const [r, setR] = useState<{
    chave: string;
    res: ResultadoEstimativa;
  } | null>(null);
  const [calculando, start] = useTransition();
  const chave = JSON.stringify(
    items.map((i) => [i.productId, i.colorName, i.size, i.qty]),
  );

  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE_CEP);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o CEP salvo uma vez, depois de montar
      if (salvo) setCep(mascara(salvo));
    } catch {
      /* sem localStorage: começa vazio */
    }
  }, []);

  const calcular = () => {
    const d = cep.replace(/\D/g, "");
    try {
      window.localStorage.setItem(CHAVE_CEP, d);
    } catch {
      /* sem localStorage: só não lembra */
    }
    const enviados = items.map((i) => ({
      productId: i.productId,
      colorName: i.colorName,
      size: i.size,
      qty: i.qty,
    }));
    start(async () => setR({ chave, res: await estimarFrete(enviados, d) }));
  };

  // O resultado vale pro pedido com que foi calculado.
  const res = r && r.chave === chave ? r.res : null;

  // O resultado aparece abaixo do campo, dentro da parte que rola da sacola.
  const caixaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (res) caixaRef.current?.scrollIntoView({ block: "nearest" });
  }, [res]);

  return (
    <div className="uni-frete-sacola" ref={caixaRef}>
      <form
        className="uni-frete-sacola-linha"
        onSubmit={(e) => {
          e.preventDefault();
          calcular();
        }}
      >
        <label htmlFor="uni-frete-cep">Calcular frete</label>
        <input
          id="uni-frete-cep"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          value={cep}
          onChange={(e) => setCep(mascara(e.target.value))}
          maxLength={9}
        />
        <button
          type="submit"
          disabled={calculando || cep.replace(/\D/g, "").length !== 8}
        >
          {calculando ? "…" : "OK"}
        </button>
      </form>
      {res && (
        <div className="uni-frete-sacola-res" role="status">
          {res.ok ? (
            <>
              <ul>
                {res.opcoes.map((o) => (
                  <li key={o.nome}>
                    <span>
                      {o.nome} <small>· {o.prazo}</small>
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
              <p className="uni-frete-sacola-nota">
                <strong>{POSTAGEM}.</strong> Os prazos acima já contam esse dia.
              </p>
            </>
          ) : (
            <p>{res.erro}</p>
          )}
        </div>
      )}
    </div>
  );
}
