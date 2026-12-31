import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { blingConectado, blingConfigurado } from '@/lib/automacao/bling';
import { statusDasIntegracoes } from '@/lib/admin/status';
import { emProducao, focusConfigurada } from '@/lib/automacao/focus';
import { NotaTeste } from '@/components/admin/NotaTeste';
import { NcmPorCategoria } from '@/components/admin/NcmPorCategoria';
import { categoriasComNcm } from '@/lib/automacao/ncm';
import { NotificacoesCelular } from '@/components/admin/NotificacoesCelular';
import { ResumoAgora } from '@/components/admin/ResumoAgora';
import { aparelhos } from '@/lib/notificar/celular';
import { AgenciasPostagem } from '@/components/admin/AgenciasPostagem';
import { agenciasDosCorreios, MAPA_CORREIOS, transportadorasComAgencias, type OpcaoAgencia, type Transportadora } from '@/lib/automacao/agencias';
import { CorreiosPerto } from '@/components/admin/CorreiosPerto';
import { STORE } from '@/lib/content/store';
import { melhorEnvioConfigurado } from '@/lib/frete/melhorenvio';
import { OUTRAS, transportadorasDesligadas } from '@/lib/frete/transportadoras';
import { FreteTransportadoras } from '@/components/admin/FreteTransportadoras';

export const metadata = { title: 'Integrações · Uni Bolsas Admin' };
export const dynamic = 'force-dynamic';

/** O que está ligado no site e o que falta, num lugar só. */
export default async function IntegracoesPage({ searchParams }: { searchParams: Promise<{ bling?: string }> }) {
  const { user } = await requireAdmin();
  const { bling: aviso } = await searchParams;
  const itens = await statusDasIntegracoes();
  const categorias = await categoriasComNcm().catch(() => []);
  const ativos = await aparelhos().catch(() => []);
  const comEnvio = melhorEnvioConfigurado();
  let transportadoras: Transportadora[] = [];
  let erroAgencias = false;
  let correios: { pertoDaLoja: OpcaoAgencia[]; pertoDeCasa: OpcaoAgencia[] } = { pertoDaLoja: [], pertoDeCasa: [] };
  if (comEnvio) {
    const [t, c] = await Promise.allSettled([transportadorasComAgencias(), agenciasDosCorreios()]);
    if (t.status === 'fulfilled') transportadoras = t.value;
    else {
      erroAgencias = true;
      console.error('[integracoes] agências:', t.reason instanceof Error ? t.reason.message : t.reason);
    }
    if (c.status === 'fulfilled') correios = c.value;
    else console.error('[integracoes] agências dos Correios:', c.reason instanceof Error ? c.reason.message : c.reason);
  }
  const desligadas = comEnvio ? await transportadorasDesligadas(true) : [];
  const bling = blingConfigurado() ? await blingConectado().catch(() => ({ conectado: false })) : null;

  return (
    <AdminShell user={{ email: user.email ?? '' }} title="Integrações">
      <div className="max-w-3xl space-y-4 p-4 md:p-6">
        <p className="text-sm text-stone-600">
          Tudo o que o site usa para vender sozinho. Verde está funcionando; o resto diz o que falta. As chaves ficam nas variáveis da
          Hostinger e nunca aparecem aqui.
        </p>
        <ul className="space-y-2">
          {itens.map((i) => (
            <li key={i.nome} className="flex gap-3 rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  i.ok ? 'bg-green-600 text-white' : 'bg-amber-100 text-amber-900'
                }`}
                aria-label={i.ok ? 'Funcionando' : 'Pendente'}
              >
                {i.ok ? '✓' : '!'}
              </span>
              <div>
                <div className="font-medium">{i.nome}</div>
                <div className="text-stone-600">{i.texto}</div>
                {!i.ok && i.falta && <div className="mt-1 text-amber-800">{i.falta}</div>}
              </div>
            </li>
          ))}
        </ul>

        {comEnvio && (
          <section id="frete" className="space-y-3 rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
            <div>
              <h2 className="text-base font-semibold">🚚 Frete no site · transportadoras</h2>
              <p className="mt-1 text-stone-600">
                O cliente vê os Correios e todas as que estiverem ligadas aqui, com preço e prazo, e escolhe. Se for uma destas, você deixa a
                caixa num ponto dessa transportadora, não nos Correios: o endereço aparece no pedido. Pedido grande, com mais de uma caixa,
                vai só pelos Correios.
              </p>
            </div>
            <FreteTransportadoras outras={OUTRAS.map((t) => ({ chave: t.chave, nome: t.nome, ligada: !desligadas.includes(t.chave) }))} />
          </section>
        )}

        {comEnvio && (
          <section id="correios" className="space-y-3 rounded-lg border-2 border-amber-300 bg-amber-50/40 p-4 text-sm">
            <div>
              <h2 className="text-base font-semibold">📦 Onde postar os pedidos · Correios</h2>
              <p className="mt-1 text-stone-600">
                A etiqueta dos Correios vale em <strong>qualquer agência</strong>: é só escolher a mais prática no dia. Entregue a caixa no
                balcão, peça o comprovante e pronto, o rastreio chega sozinho para a cliente.
              </p>
            </div>
            <CorreiosPerto
              pertoDaLoja={correios.pertoDaLoja}
              pertoDeCasa={correios.pertoDeCasa}
              mapaLoja={MAPA_CORREIOS.loja}
              mapaCasa={MAPA_CORREIOS.casa}
              enderecoLoja={`${STORE.name} · ${STORE.district}`}
              enderecoCasa={`${STORE.coleta.bairro}`}
            />
          </section>
        )}

        <section className="space-y-3 rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
          <h2 className="font-medium">Notificações e resumos</h2>
          <p className="text-stone-600">
            Cada celular ativado recebe um aviso na tela a cada venda paga e quando um pedido travar. Todo dia, a partir das 20h, chega o
            resumo do dia; na segunda de manhã, o da semana (também por e-mail, se o e-mail da loja estiver configurado).
          </p>
          <NotificacoesCelular />
          <div className="text-stone-600">
            {ativos.length ? (
              <>
                <div className="mb-1 font-medium text-ink">Aparelhos ativados ({ativos.length})</div>
                <ul className="space-y-0.5">
                  {ativos.map((a) => (
                    <li key={a.sub.endpoint}>
                      {a.nome} · {a.email} · desde {new Date(a.desde).toLocaleDateString('pt-BR')}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              'Nenhum aparelho ativado ainda.'
            )}
          </div>
          <ResumoAgora />
        </section>

        <section className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
          <div className="font-medium">NCM por categoria (nota fiscal)</div>
          <p className="mt-1 mb-3 text-stone-600">
            O código fiscal do tipo de produto. Cada peça sai na nota com o NCM da categoria dela. Confira na nota de compra do fornecedor
            (coluna NCM) ou com o contador. Comuns: bolsa sintética 4202.22.10 · bolsa de tecido 4202.22.20 · bolsa de couro 4202.21.00 ·
            mochila 4202.92.00.
          </p>
          {categorias.length ? <NcmPorCategoria categorias={categorias} /> : <p className="text-stone-500">Nenhuma categoria cadastrada.</p>}
        </section>

        {comEnvio && (
          <details id="agencias" className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
            <summary className="cursor-pointer font-medium">Onde deixar as caixas das outras transportadoras (Jadlog, Loggi, J&T…)</summary>
            <p className="mt-2 mb-3 text-stone-600">
              Os Correios aceitam a caixa em qualquer agência. As outras transportadoras pedem, na compra da etiqueta, a agência onde a
              loja vai deixar a caixa. Escolha a de cada uma: vale para os próximos pedidos e aparece no pedido como &ldquo;Levar a caixa
              em&rdquo;.
            </p>
            {erroAgencias ? (
              <p className="text-red-700">O Melhor Envio não respondeu a lista de agências agora. Recarregue a página em instantes.</p>
            ) : transportadoras.length ? (
              <AgenciasPostagem transportadoras={transportadoras} />
            ) : (
              <p className="text-stone-500">Nenhuma transportadora com agência em São Paulo no Melhor Envio.</p>
            )}
          </details>
        )}

        {focusConfigurada() && (
          <section className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
            <div className="font-medium">Nota fiscal · Focus NFe</div>
            {emProducao() ? (
              <p className="mt-1 text-stone-600">Em produção: cada venda paga gera a nota de verdade, sozinha.</p>
            ) : (
              <>
                <p className="mt-1 mb-3 text-stone-600">
                  Modo de teste (homologação). Os pedidos reais ainda não emitem nota. Emita uma nota de teste: se a SEFAZ autorizar, o
                  certificado e os dados fiscais estão certos, e basta mudar <code>FOCUSNFE_AMBIENTE</code> para <code>producao</code> (e
                  trocar o token pelo de produção).
                </p>
                <NotaTeste />
              </>
            )}
          </section>
        )}

        {!focusConfigurada() && (
          <section className="rounded-xl bg-white ring-1 ring-black/[0.06] p-4 text-sm">
            <div className="font-medium">Conexão com o Bling (nota fiscal)</div>
            {aviso === 'ok' && <div className="mt-1 text-green-700">Bling conectado com sucesso.</div>}
            {aviso && aviso !== 'ok' && <div className="mt-1 text-red-700">Não deu certo conectar o Bling ({aviso}). Tente de novo.</div>}
            {!bling ? (
              <p className="mt-1 text-stone-600">Primeiro coloque BLING_CLIENT_ID e BLING_CLIENT_SECRET nas variáveis da Hostinger.</p>
            ) : (
              <a href="/api/bling/conectar" className="mt-3 inline-block rounded-md bg-cafe px-4 py-2 text-xs font-medium text-white">
                {bling.conectado ? 'Reconectar Bling' : 'Conectar Bling'}
              </a>
            )}
          </section>
        )}
      </div>
    </AdminShell>
  );
}
