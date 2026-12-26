import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { contasLiberadas } from '@/lib/contas/acesso';
import { clienteAtual } from '@/lib/contas/sessao';
import { Caixa } from '@/components/public/conta/Caixa';
import { Etapas } from '@/components/public/checkout/Etapas';
import { Finalizar } from '@/components/public/checkout/Finalizar';
import { melhorEnvioConfigurado } from '@/lib/frete/melhorenvio';

export const metadata: Metadata = {
  title: 'Finalizar compra · Uni Bolsas',
  robots: { index: false, follow: false },
};

/** Checkout: só com as contas liberadas e a cliente logada. */
export default async function FinalizarPage() {
  if (!(await contasLiberadas())) notFound();
  const cliente = await clienteAtual();
  // Quase todo mundo que chega aqui é cliente nova: abre direto no cadastro
  // (que já entra na conta), com o link "Já tem conta? Entrar".
  if (!cliente) redirect('/conta/cadastro?next=/finalizar');
  return (
    <Caixa largo checkout compra titulo="Finalizar compra">
      <Etapas atual={2} />
      <Finalizar perfil={cliente.perfil} email={cliente.email} freteDisponivel={melhorEnvioConfigurado()} />
    </Caixa>
  );
}
