import type { Metadata } from 'next';
import { Caixa } from '@/components/public/conta/Caixa';
import { FormEsqueci } from '@/components/public/conta/Formularios';

export const metadata: Metadata = { title: 'Esqueci minha senha · Uni Bolsas' };

export default async function EsqueciPage({ searchParams }: { searchParams: Promise<{ criar?: string }> }) {
  // `criar=1`: comprou sem criar senha, não "esqueceu" nada.
  const { criar } = await searchParams;
  return (
    <Caixa
      rotulo="Sua conta"
      titulo={criar ? <>Crie sua senha</> : <>Esqueci a senha</>}
      sub={
        criar
          ? 'Digite o e-mail que você usou na compra. Mandamos um link para você criar a senha e ver seus pedidos.'
          : 'Digite o e-mail da conta. Mandamos um link para você criar uma senha nova.'
      }
    >
      <FormEsqueci />
    </Caixa>
  );
}
