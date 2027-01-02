'use client';

import { useState } from 'react';
import { useAcao } from '@/hooks/useAcao';
import { botao } from '@/components/admin/ui';
import { abrirDepois } from '@/lib/abrir-depois';
import { dinheiro } from '@/lib/format';
import { cn } from '@/lib/utils';
import { comprarEtiqueta, verPrecosDaCaixa } from '@/app/admin/_actions/pedidos';
import type { PrecosDeCaixa } from '@/lib/automacao/caixa-envio';

const PROPRIA = 'propria';
const numero = (txt: string) => Number(txt.replace(',', '.'));
const texto = (n: number) => String(n).replace('.', ',');
const campo = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base tabular-nums md:text-sm';

/**
 * A loja embala, pesa, escolhe a caixa e vê quanto a etiqueta custa antes de
 * comprar. O preço vem do Melhor Envio, na conta da loja.
 */
export function ComprarEtiqueta({ refPedido, inicio, erro }: { refPedido: string; inicio: PrecosDeCaixa | null; erro?: string }) {
  const [precos, setPrecos] = useState(inicio);
  const [peso, setPeso] = useState(inicio ? texto(inicio.peso) : '');
  const [escolha, setEscolha] = useState<string | null>(inicio?.sugerida ?? null);
  const guardada = inicio?.opcoes.find((o) => o.id === PROPRIA);
  const [medidas, setMedidas] = useState({
    comprimento: guardada ? texto(guardada.comprimento) : '',
    largura: guardada ? texto(guardada.largura) : '',
    altura: guardada ? texto(guardada.altura) : '',
  });
  const [vendo, startVer] = useAcao();
  const [comprando, startComprar] = useAcao();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(erro ? { ok: false, texto: erro } : null);

  const propria = { comprimento: numero(medidas.comprimento), largura: numero(medidas.largura), altura: numero(medidas.altura) };
  const propriaOk = Object.values(propria).every((n) => n > 0);
  const cotadaPropria = precos?.opcoes.find((o) => o.id === PROPRIA);
  const propriaEmDia = !!cotadaPropria && cotadaPropria.comprimento === propria.comprimento && cotadaPropria.largura === propria.largura && cotadaPropria.altura === propria.altura;
  const pesoOk = numero(peso) > 0;
  const pesoEmDia = !!precos && numero(peso) === precos.peso;
  // Mudou o peso ou a medida: o preço na tela não vale mais.
  const emDia = pesoEmDia && (escolha !== PROPRIA || propriaEmDia);
  const opcao = precos?.opcoes.find((o) => o.id === escolha);
  const preco = emDia ? (opcao?.preco ?? null) : null;
  const ocupado = vendo || comprando;

  const ver = () =>
    startVer(async () => {
      setMsg(null);
      const r = await verPrecosDaCaixa(refPedido, { peso: numero(peso), ...(propriaOk ? { medidas: propria } : {}) });
      if (!r.ok) return setMsg({ ok: false, texto: r.erro });
      setPrecos(r.precos);
      setPeso(texto(r.precos.peso));
      setEscolha((a) => a ?? r.precos.sugerida);
    });

  const comprar = () =>
    startComprar(async () => {
      if (!opcao || preco === null) return;
      setMsg(null);
      await abrirDepois(async () => {
        const { comprimento, largura, altura } = opcao;
        const r = await comprarEtiqueta(refPedido, { peso: precos!.peso, medidas: { comprimento, largura, altura } });
        setMsg(r.ok ? { ok: true, texto: 'Etiqueta comprada. Ela abriu em outra aba para imprimir.' } : { ok: false, texto: r.erro });
        return r.ok ? (r.url ?? null) : null;
      });
    });

  return (
    <form
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (emDia) comprar();
        else ver();
      }}
    >
      <p className="text-stone-600">
        Embale, pese e escolha a caixa que usou. O valor sai da carteira do Melhor Envio só quando você clicar em comprar.
        {precos?.antes && (
          <>
            {' '}
            Na compra, o site tinha separado <b className="font-semibold text-ink">{precos.antes.caixas}</b>
            {precos.antes.preco !== null && <> ({dinheiro(precos.antes.preco)})</>}.
          </>
        )}
      </p>
      {precos?.naoCabe && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          Pelo tamanho das peças, este pedido pode precisar de mais de uma caixa. Aqui dá para comprar uma só. Para mais, compre no site do Melhor Envio e informe os códigos de rastreio abaixo.
        </p>
      )}

      <label className="block max-w-[220px] text-xs text-stone-600">
        Peso da caixa fechada, em kg
        <input className={cn(campo, 'mt-1')} value={peso} onChange={(ev) => setPeso(ev.target.value)} inputMode="decimal" autoComplete="off" name="peso" />
      </label>

      <fieldset disabled={ocupado} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <legend className="sr-only">Caixa usada</legend>
        {[...(precos?.opcoes.filter((o) => o.id !== PROPRIA) ?? []), null].map((o) => {
          const id = o?.id ?? PROPRIA;
          const marcada = escolha === id;
          const valor = o ? o.preco : (cotadaPropria?.preco ?? null);
          const valeu = pesoEmDia && (o ? true : propriaEmDia);
          return (
            <label
              key={id}
              className={cn(
                'flex cursor-pointer items-start gap-2.5 rounded-lg p-3 ring-1 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cafe',
                marcada ? 'bg-amber-50/60 ring-2 ring-cafe' : 'ring-stone-300 hover:ring-stone-500',
              )}
            >
              <input type="radio" name="caixa" className="mt-0.5 h-4 w-4 accent-cafe" checked={marcada} onChange={() => setEscolha(id)} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{o?.nome ?? 'Outra medida'}</span>
                <span className="block text-xs text-stone-500">{o ? `${o.comprimento} × ${o.largura} × ${o.altura} cm` : 'Digite as medidas'}</span>
                {o?.aperta && <span className="mt-0.5 block text-xs text-amber-800">As peças podem não caber</span>}
              </span>
              <span className={cn('shrink-0 font-semibold tabular-nums', !valeu && 'text-stone-400')}>
                {!valeu || (!o && !cotadaPropria) ? '–' : valor === null ? <span className="text-xs font-normal text-stone-500">Não aceita</span> : dinheiro(valor)}
              </span>
            </label>
          );
        })}
      </fieldset>

      {escolha === PROPRIA && (
        <div className="grid max-w-md grid-cols-3 gap-2">
          {(['comprimento', 'largura', 'altura'] as const).map((k) => (
            <label key={k} className="text-xs text-stone-600">
              {k === 'comprimento' ? 'Comprimento' : k === 'largura' ? 'Largura' : 'Altura'} (cm)
              <input className={cn(campo, 'mt-1')} value={medidas[k]} onChange={(ev) => setMedidas({ ...medidas, [k]: ev.target.value })} inputMode="decimal" autoComplete="off" name={k} />
            </label>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {emDia ? (
          <button type="submit" disabled={ocupado || preco === null} className={cn(botao.principal, 'min-h-11 md:min-h-0')}>
            {comprando ? 'Comprando…' : preco === null ? 'Comprar etiqueta' : `Comprar etiqueta · ${dinheiro(preco)}`}
          </button>
        ) : (
          <button type="submit" disabled={ocupado || !pesoOk || (escolha === PROPRIA && !propriaOk)} className={cn(botao.principal, 'min-h-11 md:min-h-0')}>
            {vendo ? 'Vendo o preço…' : 'Ver o preço'}
          </button>
        )}
        {precos && <span className="text-xs text-stone-500">{precos.servico}, com seguro no valor das peças</span>}
      </div>
      {msg && (
        <p role="status" className={cn('font-medium', msg.ok ? 'text-green-800' : 'text-red-700')}>
          {msg.texto}
        </p>
      )}
    </form>
  );
}
