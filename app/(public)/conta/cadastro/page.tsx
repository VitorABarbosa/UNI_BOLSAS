import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Caixa } from '@/components/public/conta/Caixa';
import { Etapas } from '@/components/public/checkout/Etapas';
import { MiniSacola } from '@/components/public/checkout/MiniSacola';
import { FormCadastro } from '@/components/public/conta/Formularios';
import { clienteAtual } from '@/lib/contas/sessao';
import { destinoSeguro, indoComprar } from '@/lib/contas/regras';
import { PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';

export const metadata: Metadata = { title: 'Criar conta · Uni Bolsas' };

export default async function CadastroPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const destino = destinoSeguro(next);
  if (await clienteAtual()) redirect(destino);
  const comprando = indoComprar(destino);
  return (
    <Caixa
      largo
      compra={comprando}
      rotulo={comprando ? undefined : 'Varejo e atacado'}
      titulo={comprando ? 'Seus dados' : 'Criar conta'}
      sub={
        comprando
          ? 'Não precisa criar senha. Na próxima tela você escolhe a entrega e paga.'
          : `Com CPF ou CNPJ: compre ${PEDIDO_MINIMO_FRASE}, com preço de atacado e seus dados salvos para os próximos pedidos.`
      }
    >
      {comprando && (
        <>
          <Etapas atual={1} />
          <MiniSacola />
        </>
      )}
      <FormCadastro next={comprando ? destino : undefined} />
    </Caixa>
  );
}
