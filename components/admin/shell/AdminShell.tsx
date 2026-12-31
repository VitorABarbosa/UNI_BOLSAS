import { Suspense, type ReactNode } from 'react';
import { carregarPedidos } from '@/lib/admin/pedidos';
import { avisosDoPainel, pendencias } from '@/lib/admin/painel';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopbar } from './AdminTopbar';
import { Sino } from './Sino';

/**
 * A moldura do painel: menu, busca geral e sino. O número de pedidos por fazer
 * e os avisos chegam depois (Suspense), sem segurar a página.
 */
export function AdminShell({ user, title, actions, children }: { user: { email: string }; title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-mesa md:flex print:bg-white">
      <AdminSidebar
        user={user}
        selo={
          <Suspense fallback={null}>
            <SeloPedidos />
          </Suspense>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          title={title}
          actions={actions}
          sino={
            <Suspense fallback={<Sino avisos={[]} />}>
              <Avisos />
            </Suspense>
          }
        />
        <main className="mx-auto w-full min-w-0 max-w-[1320px] flex-1 pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-6 print:max-w-none print:pb-0">{children}</main>
      </div>
    </div>
  );
}

async function SeloPedidos() {
  const { pedidos } = await carregarPedidos();
  const { fazer, atrasados, problema } = pendencias(pedidos);
  if (!fazer) return null;
  return (
    <span className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none text-white ${atrasados || problema ? 'bg-red-600' : 'bg-dado'}`}>
      {fazer > 99 ? '99+' : fazer}
      <span className="sr-only"> por fazer</span>
    </span>
  );
}

async function Avisos() {
  const { pedidos } = await carregarPedidos();
  return <Sino avisos={await avisosDoPainel(pedidos)} />;
}
