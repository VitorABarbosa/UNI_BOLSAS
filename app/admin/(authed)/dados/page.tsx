import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth/require-admin';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { GraficoHoras, GraficoVisitas } from '@/components/admin/dados/Graficos';
import { pruneOldSummaries } from '@/lib/analytics/store';
import {
  origensAgrupadas,
  periodoComAnterior,
  rotuladorDePaginas,
  top,
  variacao,
} from '@/lib/analytics/resumo';
import { RETAIN_DAYS } from '@/lib/analytics/policy';
import { FAIXAS_DE_TEMPO, PARTES_DA_PAGINA, semLeituras, somarLeituras, type LeiturasDaPagina } from '@/lib/analytics/leitura';
import { nomeCurto } from '@/lib/content/nome-curto';
import { carregarPedidos } from '@/lib/admin/pedidos';

export const metadata = {
  title: 'Visitas do site · Uni Bolsas Admin',
};

// Os números mudam a cada visita — nunca servir uma foto velha.
export const dynamic = 'force-dynamic';

const PERIODOS = [7, 30, 90] as const;

/** Pedidos aprovados no Mercado Pago dentro dos últimos `dias` dias. */
function pagosNosUltimos(pedidos: Awaited<ReturnType<typeof carregarPedidos>>['pedidos'], dias: number) {
  const desde = Date.now() - dias * 86400_000;
  return pedidos.filter(
    (pd) => pd.pagamento.status === 'approved' && Date.parse(pd.pagamento.date_approved ?? pd.pagamento.date_created) >= desde,
  ).length;
}
const n = (v: number) => v.toLocaleString('pt-BR');
const pct = (v: number) => (v * 100).toFixed(1).replace('.', ',') + '%';

export default async function DadosPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(p)) ? Number(p) : 30;

  const { user } = await requireAdmin();
  // A limpeza do que passou do prazo anda junto com a leitura (uma vez por dia).
  const [{ atual, anterior }, rotulo, , { pedidos }] = await Promise.all([
    periodoComAnterior(dias),
    rotuladorDePaginas(),
    pruneOldSummaries(),
    carregarPedidos(),
  ]);
  const pagos = pagosNosUltimos(pedidos, dias);

  const hoje = atual.porDia.at(-1);
  const ontem = atual.porDia.at(-2);
  const taxa = atual.views ? atual.wa / atual.views : 0;
  const taxaAnt = anterior.views ? anterior.wa / anterior.views : 0;
  const mobile = atual.devices['m'] ?? 0;
  const desktop = atual.devices['d'] ?? 0;
  const totalDev = Math.max(1, mobile + desktop);
  const conhecidos = atual.novos + atual.voltaram;
  const pico = top(atual.hours, 1)[0];
  const media = atual.views / dias;
  const comparado = `vs. ${dias} dias anteriores`;

  return (
    <AdminShell user={{ email: user.email ?? '' }} title="Visitas do site">
      <div className="space-y-5 p-4 md:space-y-6 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone">
            {hoje ? (
              <>
                <span className="font-medium text-ink">Hoje, até agora:</span> {n(hoje.views)} visita
                {hoje.views === 1 ? '' : 's'}
                {ontem ? ` · ontem ${n(ontem.views)}` : ''}
              </>
            ) : null}
          </p>
          <nav className="inline-flex rounded-full border border-whisper bg-white p-1 text-sm" aria-label="Período">
            {PERIODOS.map((d) => (
              <Link
                key={d}
                href={`/admin/dados?p=${d}`}
                aria-current={d === dias ? 'page' : undefined}
                className={
                  'rounded-full px-3.5 py-1.5 transition-colors ' +
                  (d === dias ? 'bg-ink text-bone' : 'text-stone hover:text-ink')
                }
              >
                {d} dias
              </Link>
            ))}
          </nav>
        </div>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Kpi rotulo="Visitas" valor={n(atual.views)} delta={variacao(atual.views, anterior.views)} sub={comparado} />
          <Kpi
            rotulo="Pessoas"
            valor={n(atual.pessoas)}
            delta={variacao(atual.pessoas, anterior.pessoas)}
            sub={atual.anon > 0 ? `+ ${n(atual.anon)} visitas sem cookie` : comparado}
          />
          <Kpi
            rotulo="Cliques no WhatsApp"
            valor={n(atual.wa)}
            delta={variacao(atual.wa, anterior.wa)}
            sub={comparado}
            destaque
          />
          <Kpi
            rotulo="Taxa de clique"
            valor={pct(taxa)}
            delta={taxaAnt > 0 ? Math.round(((taxa - taxaAnt) / taxaAnt) * 100) : null}
            sub="visitas que viram clique no WhatsApp"
          />
        </section>

        {atual.views === 0 && atual.wa === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-stone">
              Ainda não há visitas registradas neste período. Os números aparecem assim que alguém navegar pelo site —
              a contagem é feita pelo próprio site, sem serviço de fora.
            </CardContent>
          </Card>
        ) : (
          <>
            <Funil etapas={atual.etapas} pagos={pagos} />

            <Leitura leituras={atual.leituras} rotulo={rotulo} />

            <Card>
              <CardHeader className="flex-row items-baseline justify-between gap-3 space-y-0 pb-1">
                <CardTitle className="font-serif text-lg font-normal text-ink">Visitas por dia</CardTitle>
                <span className="text-xs text-stone">média de {n(Math.round(media))} por dia</span>
              </CardHeader>
              <CardContent className="pt-2">
                <GraficoVisitas porDia={atual.porDia} />
              </CardContent>
            </Card>

            <section className="grid gap-4 lg:grid-cols-2">
              {/* A pergunta que o catálogo existe pra responder: qual peça
                  fez a pessoa sair da vitrine e ir falar com a loja. */}
              <Ranking
                titulo="Peças que levaram ao WhatsApp"
                vazio="Nenhum clique no WhatsApp neste período."
                linhas={top(atual.waPaths, 8).map(([cam, v]) => [rotulo(cam), v])}
              />
              <Ranking
                titulo="Páginas mais vistas"
                linhas={top(atual.paths, 8).map(([cam, v]) => [rotulo(cam), v])}
              />
            </section>

            <section className="grid gap-4 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="font-serif text-lg font-normal text-ink">Horário de movimento</CardTitle>
                </CardHeader>
                <CardContent>
                  <GraficoHoras hours={atual.hours} />
                  <p className="mt-3 text-xs text-stone">
                    {pico
                      ? `Pico às ${Number(pico[0])}h, com ${n(pico[1])} visita(s) no período. Horário de Brasília.`
                      : 'Ainda sem movimento suficiente pra desenhar o dia.'}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-serif text-lg font-normal text-ink">Aparelhos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
                    <span className="bg-leather" style={{ width: `${(mobile / totalDev) * 100}%` }} />
                    <span className="bg-stone/40" style={{ width: `${(desktop / totalDev) * 100}%` }} />
                  </div>
                  <ul className="space-y-1.5 text-sm">
                    <Legenda cor="bg-leather" rotulo="Celular" valor={mobile} parte={mobile / totalDev} />
                    <Legenda cor="bg-stone/40" rotulo="Computador" valor={desktop} parte={desktop / totalDev} />
                  </ul>
                  {conhecidos > 0 && (
                    <>
                      <p className="border-t border-whisper pt-3 text-xs uppercase tracking-wider text-stone">
                        Quem volta
                      </p>
                      <ul className="space-y-1.5 text-sm">
                        <Legenda
                          cor="bg-leather"
                          rotulo="Primeira visita"
                          valor={atual.novos}
                          parte={atual.novos / conhecidos}
                        />
                        <Legenda
                          cor="bg-stone/40"
                          rotulo="Já tinham vindo"
                          valor={atual.voltaram}
                          parte={atual.voltaram / conhecidos}
                        />
                      </ul>
                    </>
                  )}
                </CardContent>
              </Card>
            </section>

            <Ranking
              titulo="De onde vieram"
              vazio="Só acessos diretos (link digitado, salvo ou compartilhado) neste período."
              linhas={top(origensAgrupadas(atual.refs), 8)}
            />
          </>
        )}

        {/* Não é rodapé decorativo: é a resposta pronta pra quando um cliente
            perguntar "o que vocês guardam sobre mim". */}
        <details className="group rounded-lg border border-whisper bg-white/60">
          <summary className="cursor-pointer list-none px-5 py-4 text-sm text-stone">
            <span className="font-medium text-ink">Privacidade · o que medimos</span>{' '}
            <span className="group-open:hidden">(toque para ver)</span>
          </summary>
          <div className="grid gap-6 px-5 pb-5 text-sm md:grid-cols-2">
            <div>
              <p className="mb-2 font-medium text-ink">O que entra na conta</p>
              <ul className="space-y-1 text-stone">
                <li>· página aberta e horário</li>
                <li>· celular ou computador</li>
                <li>· site de origem (só o domínio)</li>
                <li>· clique no WhatsApp e em qual peça</li>
                <li>· etapas da compra: abrir a bolsa, calcular o frete, sacola, finalizar</li>
                <li>· na página da bolsa: faixa de tempo e até onde desceu, sem saber quem foi</li>
                <li>
                  · um código sorteado, <strong>só de quem aceitou</strong> o aviso de cookies
                </li>
              </ul>
            </div>
            <div>
              <p className="mb-2 font-medium text-ink">O que nunca entra</p>
              <ul className="space-y-1 text-stone">
                <li>· nome, e-mail, telefone, CPF</li>
                <li>· IP (chega no servidor, não é gravado)</li>
                <li>· localização</li>
                <li>· Google Analytics, pixel do Facebook ou similar</li>
              </ul>
            </div>
            <p className="text-stone md:col-span-2">
              Medição própria, sem serviço de terceiros. Os registros individuais viram um resumo do dia e são apagados
              quando o dia fecha; os resumos ficam {RETAIN_DAYS} dias e depois somem sozinhos. Quem recusa cookies entra
              na contagem de visitas, nunca na de pessoas.{' '}
              <Link href="/privacidade" target="_blank" className="text-leather underline">
                Ver a política publicada no site
              </Link>
              .
            </p>
          </div>
        </details>
      </div>
    </AdminShell>
  );
}

/**
 * Caminho da compra: quantas visitas chegaram a cada etapa e quanto passou de
 * uma etapa pra próxima. É aqui que aparece onde as pessoas desistem.
 */
function Funil({ etapas, pagos }: { etapas: Record<string, number>; pagos: number }) {
  const linhas: [string, number][] = [
    ['Abriram os detalhes de uma bolsa', etapas['detalhe'] ?? 0],
    ['Colocaram no pedido', etapas['sacola'] ?? 0],
    ['Tocaram em Finalizar', etapas['finalizar'] ?? 0],
    ['Preencheram os dados (conta criada)', etapas['cadastro'] ?? 0],
    ['Foram para o pagamento', etapas['pagamento'] ?? 0],
    ['Pagaram', pagos],
  ];
  const max = Math.max(1, ...linhas.map(([, v]) => v));
  const semDados = linhas.slice(0, 5).every(([, v]) => v === 0);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-serif text-lg font-normal text-ink">Caminho da compra</CardTitle>
      </CardHeader>
      <CardContent>
        {semDados ? (
          <p className="text-sm text-stone">
            As etapas da compra começaram a ser medidas agora. Em poucos dias aparece aqui quantas pessoas abrem uma
            bolsa, colocam no pedido, finalizam e pagam — e onde desistem.
          </p>
        ) : (
          <ol className="space-y-3">
            {linhas.map(([rot, v], i) => {
              const antes = i > 0 ? linhas[i - 1]![1] : null;
              const passou = antes ? Math.round((v / antes) * 100) : null;
              return (
                <li key={rot} className="text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-ink">{rot}</span>
                    <span className="shrink-0 font-mono text-xs text-ink">
                      {n(v)}
                      {passou !== null && <span className="text-stone"> · {passou}% da etapa anterior</span>}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-whisper/70">
                    <div
                      className={'h-full rounded-full ' + (i === linhas.length - 1 ? 'bg-emerald-700/80' : 'bg-leather/70')}
                      style={{ width: `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-3 text-xs text-stone">
          Cada etapa conta uma vez por visita. &ldquo;Pagaram&rdquo; vem do Mercado Pago (pedidos aprovados no período).
          {(etapas['frete'] ?? 0) > 0 && <> No caminho, {n(etapas['frete']!)} calcularam o frete.</>}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Dentro da página da bolsa: quem abre lê ou sai logo? Responde se o anúncio
 * traz gente interessada e se a página mostra o "Comprar" antes de a pessoa ir
 * embora.
 */
function Leitura({
  leituras,
  rotulo,
}: {
  leituras: Record<string, LeiturasDaPagina>;
  rotulo: (cam: string) => string;
}) {
  const soma = (v: number[]) => v.reduce((t, x) => t + x, 0);
  const todas: Record<string, LeiturasDaPagina> = {};
  for (const l of Object.values(leituras)) somarLeituras(todas, { total: l });
  const { tempo, parte } = todas['total'] ?? semLeituras();
  const total = soma(tempo);
  const parteDe = (v: number, de: number) => `${Math.round((v / Math.max(1, de)) * 100)}%`;
  // Quem chegou à descrição também passou pelo "Comprar": soma dali pra baixo.
  const chegou = (l: number[], i: number) => soma(l.slice(i));
  const bolsas = Object.entries(leituras)
    .map(([cam, l]) => ({ cam, l, abriu: soma(l.tempo) }))
    .sort((a, b) => b.abriu - a.abriu)
    .slice(0, 6);
  const barra = (rot: string, v: number, forte: boolean) => (
    <li key={rot} className="text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-ink">{rot}</span>
        <span className="shrink-0 font-mono text-xs text-ink">
          {parteDe(v, total)} <span className="text-stone">· {n(v)}</span>
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-whisper/70">
        <div
          className={'h-full rounded-full ' + (forte ? 'bg-leather' : 'bg-leather/55')}
          style={{ width: `${(v / Math.max(1, total)) * 100}%` }}
        />
      </div>
    </li>
  );
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-serif text-lg font-normal text-ink">Dentro da página da bolsa</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="text-sm text-stone">
            O tempo e a rolagem começaram a ser medidos agora. Conforme as pessoas abrirem as bolsas, aparece aqui
            quanto tempo ficam e até onde descem.
          </p>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <p className="mb-2.5 text-xs uppercase tracking-wider text-stone">Quanto tempo ficam</p>
                <ol className="space-y-2.5">
                  {FAIXAS_DE_TEMPO.map((f, i) => barra(f.nome, tempo[i] ?? 0, i >= 2))}
                </ol>
              </div>
              <div>
                <p className="mb-2.5 text-xs uppercase tracking-wider text-stone">Até onde descem</p>
                <ol className="space-y-2.5">
                  {PARTES_DA_PAGINA.map((x, i) =>
                    barra(x.nome, i === 0 ? (parte[0] ?? 0) : chegou(parte, i), i > 0),
                  )}
                </ol>
              </div>
            </div>
            <div className="mt-5 overflow-x-auto border-t border-whisper pt-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-stone">
                    <th className="pb-2 pr-3 font-normal">Bolsa</th>
                    <th className="pb-2 pr-3 text-right font-normal">Leituras</th>
                    <th className="pb-2 pr-3 text-right font-normal">15 s ou mais</th>
                    <th className="pb-2 text-right font-normal">Viram o Comprar</th>
                  </tr>
                </thead>
                <tbody>
                  {bolsas.map(({ cam, l, abriu }) => (
                    <tr key={cam} className="border-t border-whisper/70">
                      <td className="py-2 pr-3 text-ink">{nomeCurto(rotulo(cam))}</td>
                      <td className="py-2 pr-3 text-right font-mono text-xs">{n(abriu)}</td>
                      <td className="py-2 pr-3 text-right font-mono text-xs">{parteDe(chegou(l.tempo, 2), abriu)}</td>
                      <td className="py-2 text-right font-mono text-xs">{parteDe(chegou(l.parte, 1), abriu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="mt-3 text-xs text-stone">
          Conta uma vez por abertura, até a pessoa sair da página pela primeira vez. Não identifica ninguém.
        </p>
      </CardContent>
    </Card>
  );
}

function Delta({ v }: { v: number | null }) {
  if (v === null) return <span className="text-xs text-stone">sem base de comparação</span>;
  if (v === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-stone">
        <Minus className="h-3.5 w-3.5" aria-hidden="true" /> igual
      </span>
    );
  const sobe = v > 0;
  return (
    <span
      className={
        'inline-flex items-center gap-0.5 text-xs font-medium ' + (sobe ? 'text-emerald-700' : 'text-red-700')
      }
    >
      {sobe ? (
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {sobe ? '+' : ''}
      {v}%
    </span>
  );
}

function Kpi({
  rotulo,
  valor,
  delta,
  sub,
  destaque,
}: {
  rotulo: string;
  valor: string;
  delta: number | null;
  sub: string;
  destaque?: boolean;
}) {
  return (
    <Card className={destaque ? 'border-leather/40 bg-[#FBF7F0]' : undefined}>
      <CardContent className="p-4 md:p-5">
        <p className="text-xs uppercase tracking-wider text-stone">{rotulo}</p>
        <p className={'mt-2 font-serif text-3xl md:text-4xl ' + (destaque ? 'text-leather' : 'text-ink')}>{valor}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <Delta v={delta} />
          <span className="text-[11px] text-stone">{sub}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Ranking({ titulo, linhas, vazio }: { titulo: string; linhas: [string, number][]; vazio?: string }) {
  const max = Math.max(1, ...linhas.map(([, v]) => v));
  const total = linhas.reduce((t, [, v]) => t + v, 0);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-serif text-lg font-normal text-ink">{titulo}</CardTitle>
      </CardHeader>
      <CardContent>
        {linhas.length === 0 ? (
          <p className="text-sm text-stone">{vazio ?? 'Nada por aqui ainda.'}</p>
        ) : (
          <ol className="space-y-2.5">
            {linhas.map(([rot, v], i) => (
              <li
                key={rot}
                className="text-sm"
                title={`${rot}: ${n(v)} (${Math.round((v / Math.max(1, total)) * 100)}%)`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="w-4 shrink-0 font-mono text-[11px] text-stone">{i + 1}</span>
                    <span className="truncate text-ink">{rot}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-ink">{n(v)}</span>
                </div>
                <div className="ml-6 mt-1 h-1.5 rounded-full bg-whisper/70">
                  <div
                    className={'h-full rounded-full ' + (i === 0 ? 'bg-leather' : 'bg-leather/55')}
                    style={{ width: `${(v / max) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

function Legenda({ cor, rotulo, valor, parte }: { cor: string; rotulo: string; valor: number; parte: number }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-ink">
        <span className={'h-2.5 w-2.5 rounded-full ' + cor} aria-hidden="true" />
        {rotulo}
      </span>
      <span className="font-mono text-xs text-stone">
        {n(valor)} · {Math.round(parte * 100)}%
      </span>
    </li>
  );
}
