import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Etapas } from '@/components/public/checkout/Etapas';
import { Caixa } from '@/components/public/conta/Caixa';
import { FormEntrar } from '@/components/public/conta/Formularios';
import { clienteAtual } from '@/lib/contas/sessao';
import { destinoSeguro, indoComprar } from '@/lib/contas/regras';

export const metadata: Metadata = { title: 'Entrar · Uni Bolsas' };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const destino = destinoSeguro(next);
  if (await clienteAtual()) redirect(destino);
  const comprando = indoComprar(destino);
  return (
    <Caixa
      compra={comprando}
      rotulo={comprando ? undefined : 'Sua conta'}
      titulo={<>Entrar</>}
      sub={
        comprando
          ? 'Entre para usar seus dados salvos. Suas peças continuam na sacola.'
          : destino.startsWith('/pedido/')
            ? 'Para ver seu pedido, entre com o e-mail que você usou na compra.'
            : 'Acesse com o e-mail e a senha da sua conta.'
      }
    >
      {comprando && <Etapas atual={1} />}
      <FormEntrar next={destino} />
    </Caixa>
  );
}
