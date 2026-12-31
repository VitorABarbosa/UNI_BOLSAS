import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { SairDosOutros, TrocarSenha } from '@/components/admin/Seguranca';
import { NotificacoesCelular } from '@/components/admin/NotificacoesCelular';
import { Bloco } from '@/components/admin/ui';

export const metadata = { title: 'Conta e segurança · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

export default async function SegurancaPage() {
  const { user } = await requireAdmin();
  const email = user.email ?? '';
  return (
    <AdminShell user={{ email }} title="Conta e segurança">
      <div className="grid items-start gap-3 p-3 md:gap-4 md:p-6 lg:grid-cols-2">
        <Bloco titulo="Trocar a senha" dica={email}>
          <div className="px-4 pb-5 pt-3 md:px-5">
            <TrocarSenha email={email} />
          </div>
        </Bloco>
        <div className="space-y-3 md:space-y-4">
          <Bloco titulo="Aparelhos conectados">
            <div className="space-y-3 px-4 pb-5 pt-1.5 text-sm leading-relaxed text-stone-600 md:px-5">
              <p>Este aparelho fica conectado até você tocar em “Sair deste aparelho”. Perdeu um celular ou entrou num computador de outra pessoa? Encerre os outros aqui.</p>
              <SairDosOutros />
            </div>
          </Bloco>
          <NotificacoesCelular />
        </div>
      </div>
    </AdminShell>
  );
}
