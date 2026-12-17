import 'server-only';
import { gravarJson, lerJson } from '@/lib/automacao/armazem';
import { novidadesNaHora } from '@/lib/automacao/novidades-email';
import { checarPedidos } from '@/lib/automacao/pedido';
import { recuperarVendas } from '@/lib/automacao/recuperacao';
import { enviarResumosNaHora } from '@/lib/notificar/resumos';
import { enquadrarFotosNovas } from '@/lib/catalog/enquadramento-store';
import { listActiveProducts } from '@/lib/queries/products';

/**
 * A checagem automática: rastreio/postagem/entrega (e os e-mails), nova
 * tentativa de nota/etiqueta, resumos do dia e da semana, lembretes de sacola,
 * e-mail de novidades e o enquadramento das fotos novas. Segura de repetir:
 * cada passo e cada e-mail roda uma vez só.
 *
 * Quem chama:
 *  - o próprio site, de hora em hora (`instrumentation.ts`);
 *  - o GitHub Actions (`/api/automacao/rastreio`), que fica de reserva — ele
 *    atrasa e às vezes roda só 3 vezes por dia.
 * A última rodada fica em `automacao/ultima-checagem.json` (o painel mostra).
 */

export type UltimaChecagem = { inicio: string; fim?: string; origem: 'site' | 'github'; ok?: boolean; erro?: string };

const CAMINHO = 'automacao/ultima-checagem.json';

export async function ultimaChecagem(): Promise<UltimaChecagem | null> {
  return lerJson<UltimaChecagem>(CAMINHO).catch(() => null);
}

export async function rodarChecagem(origem: UltimaChecagem['origem']) {
  const registro: UltimaChecagem = { inicio: new Date().toISOString(), origem };
  await gravarJson(CAMINHO, registro).catch(() => {});
  try {
    const checagem = await checarPedidos();
    // Falhar num destes não derruba a checagem dos pedidos.
    const resumos = await enviarResumosNaHora().catch((e) => {
      console.error('[resumos] falhou:', e instanceof Error ? e.message : e);
      return [] as string[];
    });
    const recuperacao = await recuperarVendas().catch((e) => {
      console.error('[recuperacao] falhou:', e instanceof Error ? e.message : e);
      return { sacolas: 0, cadastros: 0 };
    });
    const novidades = await novidadesNaHora().catch((e) => {
      console.error('[novidades] falhou:', e instanceof Error ? e.message : e);
      return { enviados: 0, pecas: 0 };
    });
    // Fotos novas no painel: enquadramento automático no quadro.
    const enquadramento = await listActiveProducts()
      .then((ps) => enquadrarFotosNovas(ps.flatMap((p) => p.images.map((i) => i.storage_path))))
      .catch((e) => {
        console.error('[enquadramento] falhou:', e instanceof Error ? e.message : e);
        return { novas: 0, falhas: 0 };
      });
    await gravarJson(CAMINHO, { ...registro, fim: new Date().toISOString(), ok: true }).catch(() => {});
    return { ...checagem, resumos, recuperacao, novidades, enquadramento };
  } catch (e) {
    await gravarJson(CAMINHO, { ...registro, fim: new Date().toISOString(), ok: false, erro: e instanceof Error ? e.message.slice(0, 200) : 'erro' }).catch(() => {});
    throw e;
  }
}

const MINUTO = 60 * 1000;
/** Roda de novo quando a última começou há mais que isso. */
const INTERVALO = 55 * MINUTO;
/** Rodada que começou e não terminou há mais que isso: travou, pode rodar de novo. */
const TRAVADA = 20 * MINUTO;

/** Chamado pelo relógio do site a cada poucos minutos: roda se já deu a hora. */
export async function checagemSeDeuAHora(): Promise<boolean> {
  const u = await ultimaChecagem();
  const agora = Date.now();
  if (u) {
    const desde = agora - Date.parse(u.inicio);
    if (desde < INTERVALO) return false;
    if (!u.fim && desde < TRAVADA) return false; // outra ainda rodando
  }
  await rodarChecagem('site');
  return true;
}
