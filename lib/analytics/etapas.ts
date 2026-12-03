import 'server-only';
import { headers } from 'next/headers';
import { recordHit, type Etapa } from './store';

/**
 * Conta uma etapa da compra que acontece no servidor (cadastro feito,
 * pagamento iniciado). Anônimo: sem id de visitante, como as visitas de quem
 * recusa cookies. Nunca derruba a ação que chamou.
 */
export async function registrarEtapa(etapa: Etapa, path = '/'): Promise<void> {
  try {
    const ua = (await headers()).get('user-agent') ?? '';
    await recordHit({
      path,
      ref: null,
      device: /Mobi|Android|iPhone/i.test(ua) ? 'm' : 'd',
      vid: null,
      kind: 'etapa',
      etapa,
      isNew: false,
    });
  } catch {
    /* medição nunca atrapalha a compra */
  }
}
