import type { EstadoPedido } from '@/lib/automacao/pedido';
import type { Pagamento } from '@/lib/checkout/mercadopago';
import { diaCurto, prazosDoPedido, situacaoDespacho } from '@/lib/admin/prazos';

const COR = {
  atrasado: 'border-red-300 bg-red-50 text-red-900',
  hoje: 'border-amber-300 bg-amber-50 text-amber-900',
  ok: 'border-stone-200 bg-stone-50 text-stone-800',
  feito: 'border-emerald-200 bg-emerald-50 text-emerald-900',
};

/**
 * As datas que importam no pedido, em destaque: até quando postar (ou deixar
 * separado, na retirada) e até quando o frete escolhido prometeu entregar.
 */
export function PrazoDoPedido({ pagamento, estado }: { pagamento: Pagamento; estado: EstadoPedido | null }) {
  const retirada = pagamento.metadata?.entrega === 'retirada';
  const { despacharAte, chegaAte, chegaDe } = prazosDoPedido(pagamento);
  const concluido = !!(estado?.entregueEm || estado?.retiradoEm);
  const feito = retirada ? !!estado?.prontoEm : !!estado?.postadoEm;
  const situacao = feito || concluido ? 'feito' : situacaoDespacho(despacharAte);

  const verbo = retirada ? 'Deixar separado até' : 'Postar até';
  const aviso =
    situacao === 'atrasado' ? ' · atrasado' : situacao === 'hoje' ? ' · é hoje' : situacao === 'feito' ? (retirada ? ' · separado ✓' : ' · postado ✓') : '';

  return (
    <div className="mb-3 space-y-2" data-prazo={situacao}>
      <div className={`rounded-md border px-3 py-2 ${COR[situacao]}`}>
        <div className="text-xs uppercase tracking-wide opacity-70">{verbo}</div>
        <div className="text-base font-semibold">
          {diaCurto(despacharAte)}
          <span className="font-normal">{aviso}</span>
        </div>
      </div>
      {chegaAte && (
        <div className="rounded-md border border-stone-200 px-3 py-2">
          <div className="text-xs uppercase tracking-wide text-stone-500">Prometido à cliente: chega até</div>
          <div className="text-base font-semibold">
            {diaCurto(chegaAte)}
            {chegaDe && chegaDe !== chegaAte && <span className="font-normal text-stone-500"> (a partir de {diaCurto(chegaDe)})</span>}
          </div>
          {concluido && <div className="text-xs text-emerald-700">Entregue ✓</div>}
        </div>
      )}
      <p className="text-xs text-stone-500">Dias úteis contados do pagamento, sem fins de semana e feriados nacionais.</p>
    </div>
  );
}
