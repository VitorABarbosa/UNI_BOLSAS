'use server';

import { z } from 'zod';
import { clienteAtual } from '@/lib/contas/sessao';
import { contasLiberadas } from '@/lib/contas/acesso';
import { itemEnviadoSchema } from '@/lib/checkout/tipos';
import { guardarSacolaDoCliente } from '@/lib/automacao/recuperacao';

const sacolaSchema = z.array(itemEnviadoSchema).max(100);

/**
 * Guarda a sacola de quem está logada (a de quem não está fica só no
 * navegador). É ela que vira o e-mail "suas peças ainda estão na sacola"
 * se a cliente não comprar. Sacola vazia (comprou ou limpou) apaga o lembrete.
 */
export async function guardarSacola(itens: unknown): Promise<void> {
  if (!(await contasLiberadas())) return;
  const cliente = await clienteAtual();
  if (!cliente) return;
  const p = sacolaSchema.safeParse(itens);
  if (!p.success) return;
  try {
    await guardarSacolaDoCliente({
      clienteId: cliente.id,
      email: cliente.email,
      nome: String(cliente.perfil.nome ?? ''),
      itens: p.data,
      atualizadoEm: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[sacola] não guardei:', e instanceof Error ? e.message : e);
  }
}
