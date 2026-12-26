import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Caixa } from '@/components/public/conta/Caixa';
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
      rotulo={comprando ? 'Finalizar compra' : 'Varejo e atacado'}
      titulo={<>{comprando ? 'Seus dados para o pedido' : 'Criar conta'}</>}
      sub={
        comprando
          ? 'Só isto, sem criar senha. Depois é escolher a entrega e pagar: suas peças continuam na sacola.'
          : `Com CPF ou CNPJ: compre ${PEDIDO_MINIMO_FRASE}, com preço de atacado e seus dados salvos para os próximos pedidos.`
      }
    >
      <FormCadastro next={comprando ? destino : undefined} />
    </Caixa>
  );
}
