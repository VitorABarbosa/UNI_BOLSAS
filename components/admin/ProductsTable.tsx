'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAcao } from '@/hooks/useAcao';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronsUp,
  EyeOff,
  GripVertical,
  Link2,
  ListOrdered,
  MoreHorizontal,
  Pencil,
  Search,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from './ConfirmDialog';
import {
  deleteProduct,
  setProductActive,
  setProductPrice,
  setProductsActive,
  setFeaturedSelection,
  reorderProducts,
} from '@/app/admin/_actions/products';
import { botao, Foto, Selo } from './ui';
import { dinheiro } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SITE_URL } from '@/lib/seo';
import { MAX_FEATURED } from '@/lib/catalog/featured';

const CAMPO = 'h-10 min-w-0 rounded-lg bg-white px-3 text-sm text-ink ring-1 ring-stone-300';

export type ProductListRow = {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  sort_order: number;
  category_id: string;
  category_label: string;
  image_count: number;
  cover_storage_path: string | null;
  featured: boolean;
  price: number;
  /** Unidades vendidas e visitas nos últimos 30 dias. */
  sold: number;
  views: number;
};

type SortKey = 'sort_order' | 'name' | 'price' | 'sold' | 'views';
/** Nestas colunas o primeiro toque mostra os maiores em cima. */
const MAIORES_PRIMEIRO: SortKey[] = ['sold', 'views'];

export function ProductsTable({
  initial,
  categories,
  inicio,
}: {
  initial: ProductListRow[];
  categories: { id: string; label: string }[];
  inicio?: { ordem: SortKey; situacao: 'all' | 'off' };
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [status, setStatus] = useState<'all' | 'on' | 'off' | 'featured'>(
    inicio?.situacao ?? 'all',
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sortKey, setSortKey] = useState<SortKey>(inicio?.ordem ?? 'sort_order');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(
    inicio && MAIORES_PRIMEIRO.includes(inicio.ordem) ? 'desc' : 'asc',
  );
  const [confirm, setConfirm] = useState<{
    id: string;
    name: string;
    imageCount: number;
  } | null>(null);
  const [pending, startTransition] = useAcao();

  /**
   * A VITRINE MORA AQUI, não na prop do servidor.
   *
   * Antes a estrela desenhava `row.featured`, que só mudava depois da ação no
   * servidor mais um `router.refresh()` — dois pulos de rede antes de
   * qualquer pixel mudar. Enquanto isso a tabela inteira ficava desabilitada.
   * O clique parecia não ter funcionado, a pessoa clicava de novo, e o
   * segundo clique desfazia o primeiro.
   *
   * Agora o clique muda a tela na hora e a gravação vai atrás. Se ela falhar,
   * a estrela volta ao que o servidor diz e o erro aparece.
   */
  const serverFeatured = useMemo(
    () => initial.filter((p) => p.featured).map((p) => p.id),
    [initial],
  );
  const [featured, setFeatured] = useState<string[]>(serverFeatured);
  const featuredSet = useMemo(() => new Set(featured), [featured]);
  const [savingFeatured, setSavingFeatured] = useState(false);

  /**
   * A ORDEM DO CATÁLOGO, também no estado do componente.
   *
   * `sort_order` já existia na tabela e o site já ordenava por ele — o que
   * faltava era um jeito de mexer nele sem abrir produto por produto e
   * digitar números na mão.
   *
   * A lista guarda TODOS os produtos, não só os visíveis. É isso que faz o
   * filtro de categoria funcionar: arrastar uma bolsa dentro de "Mochilas"
   * move ela na ordem geral, sem embaralhar o que está escondido pelo filtro.
   */
  const serverOrder = useMemo(
    () =>
      [...initial]
        .sort(
          (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
        )
        .map((p) => p.id),
    [initial],
  );
  const [order, setOrder] = useState<string[]>(serverOrder);
  const orderIndex = useMemo(() => {
    const m = new Map<string, number>();
    order.forEach((id, i) => m.set(id, i));
    return m;
  }, [order]);
  const [reordering, setReordering] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  // Estado, e não ref: a linha arrastada muda de aparência, e o que muda a
  // tela precisa provocar renderização.
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  // O que queremos que a vitrine seja. Fica em ref porque a gravação em curso
  // precisa enxergar cliques que aconteceram depois que ela começou.
  const wanted = useRef<string[]>(serverFeatured);
  const saving = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quando o servidor manda dados novos, ele passa a mandar — a não ser que
  // haja clique nosso ainda não gravado, que não pode ser atropelado por uma
  // recarga disparada por outra ação da tela.
  const serverKey = serverFeatured.join(',');
  useEffect(() => {
    if (saving.current || timer.current) return;
    setFeatured(serverFeatured);
    wanted.current = serverFeatured;
    // serverFeatured é derivado de serverKey; seguir a string evita repetir o
    // efeito a cada render só porque o array é novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const flushFeatured = useCallback(async () => {
    // Uma gravação por vez. Se chegar clique no meio, a que está rodando
    // repete o laço com a lista nova em vez de abrir uma segunda requisição.
    if (saving.current) {
      again.current = true;
      return;
    }
    saving.current = true;
    setSavingFeatured(true);
    try {
      do {
        again.current = false;
        const res = await setFeaturedSelection(wanted.current);
        if (!res.ok) {
          toast.error(res.error);
          setFeatured(serverFeatured);
          wanted.current = serverFeatured;
          again.current = false;
          return;
        }
      } while (again.current);
      router.refresh();
    } finally {
      saving.current = false;
      setSavingFeatured(false);
    }
  }, [router, serverFeatured]);

  /**
   * Aplica a nova vitrine na tela e agenda a gravação. O respiro de 400ms
   * junta a rajada de cliques de quem está montando a seleção numa gravação
   * só — e continua parecendo instantâneo, porque a tela já mudou.
   */
  // --- Ordem do catálogo: mesmo desenho da vitrine ---------------------
  const wantedOrder = useRef<string[]>(serverOrder);
  const savingOrderRef = useRef(false);
  const againOrder = useRef(false);
  const orderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const serverOrderKey = serverOrder.join(',');
  useEffect(() => {
    if (savingOrderRef.current || orderTimer.current) return;
    setOrder(serverOrder);
    wantedOrder.current = serverOrder;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOrderKey]);

  useEffect(
    () => () => {
      if (orderTimer.current) clearTimeout(orderTimer.current);
    },
    [],
  );

  const flushOrder = useCallback(async () => {
    if (savingOrderRef.current) {
      againOrder.current = true;
      return;
    }
    savingOrderRef.current = true;
    setSavingOrder(true);
    try {
      do {
        againOrder.current = false;
        const res = await reorderProducts(wantedOrder.current);
        if (!res.ok) {
          toast.error(res.error);
          setOrder(serverOrder);
          wantedOrder.current = serverOrder;
          againOrder.current = false;
          return;
        }
      } while (againOrder.current);
      router.refresh();
    } finally {
      savingOrderRef.current = false;
      setSavingOrder(false);
    }
  }, [router, serverOrder]);

  /**
   * Um respiro maior que o da vitrine (800ms): arrastar três peças seguidas é
   * um gesto só na cabeça de quem arrasta, e cada arraste pode mexer em
   * dezenas de linhas no banco. Juntar tudo numa gravação vale a espera —
   * que ninguém sente, porque a tabela já se reorganizou na tela.
   */
  const applyOrder = (next: string[]) => {
    setOrder(next);
    wantedOrder.current = next;
    if (orderTimer.current) clearTimeout(orderTimer.current);
    orderTimer.current = setTimeout(() => {
      orderTimer.current = null;
      void flushOrder();
    }, 800);
  };

  const applyFeatured = (next: string[], message: string): boolean => {
    if (next.length > MAX_FEATURED) {
      toast.error(
        `A vitrine cabe ${MAX_FEATURED} peças — tire alguma antes de pôr mais.`,
      );
      return false;
    }
    setFeatured(next);
    wanted.current = next;
    toast.success(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void flushFeatured();
    }, 400);
    return true;
  };

  // Debounce 150ms — search updates fast enough to feel responsive but
  // avoids re-filtering on every keystroke for larger lists.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(t);
  }, [search]);

  const rows = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    let r = initial.filter((p) => {
      if (
        q &&
        !(p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
      )
        return false;
      if (filterCat !== 'all' && p.category_id !== filterCat) return false;
      if (status === 'on' && !p.active) return false;
      if (status === 'off' && p.active) return false;
      if (status === 'featured' && !featuredSet.has(p.id)) return false;
      return true;
    });
    r = [...r].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'sort_order')
        // A posição vem do estado, não da coluna: é ele que muda no instante
        // do arraste, enquanto a coluna só se atualiza depois da gravação.
        cmp =
          (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0) ||
          a.name.localeCompare(b.name);
      else if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else cmp = a[sortKey] - b[sortKey] || b.name.localeCompare(a.name);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return r;
  }, [initial, debouncedSearch, filterCat, status, sortKey, sortDir, featuredSet, orderIndex]);

  const countOn = initial.filter((p) => p.active).length;
  const countOff = initial.length - countOn;
  const countFeatured = featured.length;

  const performDelete = async () => {
    if (!confirm) return;
    const res = await deleteProduct(confirm.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success('Produto excluído');
    setConfirm(null);
    router.refresh();
  };

  const toggleActive = (row: { id: string; name: string; active: boolean }) => {
    startTransition(async () => {
      const res = await setProductActive(row.id, !row.active);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        row.active
          ? `“${row.name}” saiu do site (a importação vai pular)`
          : `“${row.name}” voltou pro site`,
      );
      router.refresh();
    });
  };

  // A seleção acompanha o que está filtrado: marcar "todos" marca o que a
  // pessoa está vendo, nunca o catálogo inteiro escondido atrás do filtro.
  const visibleIds = rows.map((r) => r.id);
  const selectedVisible = visibleIds.filter((id) => selected.has(id));
  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisible.length === visibleIds.length;

  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });

  const bulkSetActive = (active: boolean) => {
    const ids = selectedVisible;
    if (ids.length === 0) return;
    startTransition(async () => {
      const res = await setProductsActive(ids, active);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        active
          ? `${res.data.count} produto(s) de volta no site`
          : `${res.data.count} produto(s) fora do site — a importação vai pular`,
      );
      setSelected(new Set());
      router.refresh();
    });
  };

  const bulkSetFeatured = (on: boolean) => {
    const ids = selectedVisible;
    if (ids.length === 0) return;
    const next = on
      ? [...featured, ...ids.filter((id) => !featuredSet.has(id))]
      : featured.filter((id) => !ids.includes(id));
    const diff = Math.abs(next.length - featured.length);
    if (diff === 0) return;
    const done = applyFeatured(
      next,
      on
        ? `${diff} peça(s) em destaque · ${next.length} na vitrine`
        : `${diff} peça(s) fora dos destaques`,
    );
    // Recusado por não caber: a seleção fica, pra pessoa poder tirar peças e
    // tentar de novo sem remarcar tudo.
    if (done) setSelected(new Set());
  };

  const toggleFeatured = (row: ProductListRow) => {
    const on = featuredSet.has(row.id);
    applyFeatured(
      on ? featured.filter((id) => id !== row.id) : [...featured, row.id],
      on
        ? `“${row.name}” saiu dos destaques`
        : `“${row.name}” entrou nos destaques`,
    );
  };

  /**
   * Move uma peça para junto de outra na ordem GERAL.
   *
   * `depois` decide de que lado ela cai. Trabalhar sobre a lista geral (e não
   * sobre a filtrada) é o que mantém tudo coerente: com o filtro de categoria
   * ligado, o que a pessoa vê são buracos numa fila maior, e a peça precisa
   * aterrissar na fila, não no buraco.
   */
  const moveJunto = (id: string, alvoId: string, depois: boolean) => {
    if (id === alvoId) return;
    const next = order.filter((x) => x !== id);
    const at = next.indexOf(alvoId);
    if (at < 0) return;
    next.splice(depois ? at + 1 : at, 0, id);
    applyOrder(next);
  };

  /** Sobe ou desce uma casa — contando só o que está visível no filtro. */
  const moveUmaCasa = (id: string, dir: -1 | 1) => {
    const visiveis = rows.map((r) => r.id);
    const i = visiveis.indexOf(id);
    const vizinho = visiveis[i + dir];
    if (!vizinho) return;
    moveJunto(id, vizinho, dir === 1);
  };

  const moveParaOTopo = (id: string) => {
    if (order[0] === id) return;
    applyOrder([id, ...order.filter((x) => x !== id)]);
    toast.success('Peça movida para o começo do catálogo');
  };

  const soltarSobre = (alvoId: string) => {
    const id = dragging;
    setDragging(null);
    setDragOver(null);
    if (!id) return;
    // Arrastar para baixo cai depois do alvo; para cima, antes. É o que o
    // dedo espera, e sem isso a peça "não sai do lugar" ao descer uma casa.
    moveJunto(id, alvoId, order.indexOf(id) < order.indexOf(alvoId));
  };

  /** Entrar no modo de ordenar só faz sentido com a lista na ordem real. */
  const alternarOrdenacao = () => {
    setReordering((r) => {
      if (!r) {
        setSortKey('sort_order');
        setSortDir('asc');
        setSelected(new Set());
      }
      return !r;
    });
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(MAIORES_PRIMEIRO.includes(key) ? 'desc' : 'asc');
  };


  /** Link da bolsa pra mandar à cliente: no celular abre o compartilhar (WhatsApp…), no computador copia. */
  const enviarLink = async (row: ProductListRow) => {
    const url = `${SITE_URL}/produtos/${row.slug}`;
    if (!row.active) toast.warning('Esta peça está fora do site: ative antes de mandar o link.');
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: row.name, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado. É só colar no WhatsApp da cliente.');
    } catch {
      window.prompt('Copie o link:', url);
    }
  };

  const menuDe = (row: ProductListRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" disabled={pending}>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => router.push(`/admin/produtos/${row.id}`)}
        >
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void enviarLink(row)}>
          <Link2 className="mr-2 h-4 w-4" /> Enviar link da bolsa
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => moveParaOTopo(row.id)}
        >
          <ChevronsUp className="mr-2 h-4 w-4" /> Mover para o
          começo
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => toggleActive(row)}>
          {row.active ? 'Remover do site' : 'Voltar pro site'}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() =>
            setConfirm({
              id: row.id,
              name: row.name,
              imageCount: row.image_count,
            })
          }
        >
          Excluir definitivamente
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const estrelaDe = (row: ProductListRow) => (
    <button
      type="button"
      onClick={() => toggleFeatured(row)}
      title={
        featuredSet.has(row.id)
          ? 'Tirar da vitrine de destaques'
          : 'Pôr na vitrine de destaques'
      }
      aria-pressed={featuredSet.has(row.id)}
      aria-label={`${featuredSet.has(row.id) ? 'Tirar' : 'Pôr'} “${row.name}” nos destaques`}
      className="group rounded p-1 transition-colors hover:bg-bone-light"
    >
      {/* A estrela apagada era `text-whisper` (#E5DECF) sobre
          fundo osso: praticamente invisível. Quem não enxerga o
          botão não descobre que pode clicar nele. */}
      <Star
        className={
          'h-4 w-4 transition-colors ' +
          (featuredSet.has(row.id)
            ? 'fill-leather text-leather'
            : 'text-stone/45 group-hover:text-leather')
        }
      />
    </button>
  );

  const setasDe = (row: ProductListRow) => (
    <>
      <button
        type="button"
        aria-label={`Subir “${row.name}”`}
        title="Subir uma posição"
        onClick={() => moveUmaCasa(row.id, -1)}
        className="rounded p-1 text-stone transition-colors hover:bg-bone-light hover:text-ink"
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={`Descer “${row.name}”`}
        title="Descer uma posição"
        onClick={() => moveUmaCasa(row.id, 1)}
        className="rounded p-1 text-stone transition-colors hover:bg-bone-light hover:text-ink"
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
    </>
  );

  const ordenarPor = (key: SortKey, rotulo: string, direita = false) => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={cn('inline-flex items-center gap-1 hover:text-ink', direita && 'justify-end', sortKey === key && 'text-ink')}
    >
      {rotulo}
      {sortKey === key ? sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 opacity-50" />}
    </button>
  );
  const acaoEmGrupo = 'inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-[13px] font-medium hover:bg-white/20 disabled:opacity-40';

  return (
    <div className="space-y-3 p-3 md:space-y-4 md:p-6">
      <div className="rounded-xl bg-white ring-1 ring-black/[0.06]">
        {/* Três estados, não um interruptor: depois de tirar produtos do
            site é preciso conseguir listar justamente os que estão fora pra
            conferir — coisa que "só ativos" não permitia. */}
        <div className="flex overflow-x-auto border-b border-stone-200 px-1 [scrollbar-width:none] md:px-3" role="tablist" aria-label="Situação dos produtos">
          {(
            [
              ['all', 'Todos', initial.length],
              ['on', 'No site', countOn],
              ['off', 'Fora do site', countOff],
              ['featured', 'Em destaque', countFeatured],
            ] as const
          ).map(([value, label, n]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={status === value}
              onClick={() => setStatus(value)}
              className={cn(
                'relative shrink-0 whitespace-nowrap px-3 py-3.5 text-sm md:px-4',
                status === value ? 'font-semibold text-ink' : 'text-stone-600 hover:text-ink',
              )}
            >
              {label} <span className="font-normal tabular-nums text-stone-400">{n}</span>
              {status === value && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-leather-dark" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 p-3 md:flex md:p-4">
          <label className="relative col-span-2 min-w-0 md:flex-1">
            <span className="sr-only">Buscar produto</span>
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
            <input
              type="search"
              placeholder="Buscar produto pelo nome"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${CAMPO} w-full pl-9`}
            />
          </label>
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} aria-label="Categoria" className={CAMPO}>
            <option value="all">Categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={alternarOrdenacao} className={cn(reordering ? botao.principal : botao.secundario, 'h-10 whitespace-nowrap')}>
            {reordering ? <Check className="h-4 w-4" /> : <ListOrdered className="h-4 w-4" />}
            {reordering ? 'Concluir' : 'Mudar a ordem'}
          </button>
          <select
            value={`${sortKey}|${sortDir}`}
            onChange={(e) => {
              const [k, d] = e.target.value.split('|') as [SortKey, 'asc' | 'desc'];
              setSortKey(k);
              setSortDir(d);
            }}
            disabled={reordering}
            aria-label="Ordenar a lista por"
            className={`${CAMPO} col-span-2 disabled:opacity-50 md:hidden`}
          >
            <option value="sort_order|asc">Na ordem do site</option>
            <option value="sold|desc">Mais vendidos em 30 dias</option>
            <option value="views|desc">Mais vistos em 30 dias</option>
            <option value="price|asc">Menor preço</option>
            <option value="price|desc">Maior preço</option>
            <option value="name|asc">Nome</option>
          </select>
        </div>
        {/* A estrela sozinha não se explica: quem abre o painel pela primeira
            vez precisa saber o que ela faz e onde o resultado aparece. */}
        <p className={cn('border-t px-4 py-2.5 text-[13px] text-stone-600', reordering ? 'border-leather/20 bg-leather/5' : 'border-stone-100')}>
          {reordering ? (
            <>
              <GripVertical className="mr-1 inline h-4 w-4 -translate-y-px text-leather" />
              Arraste as linhas ou use as setas. Quem fica em cima aparece primeiro no site.
            </>
          ) : (
            <>
              <Star className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px fill-leather text-leather" />
              A estrela põe a peça na vitrine do começo do site ({countFeatured} de {MAX_FEATURED}). Toque no preço para mudar.
            </>
          )}
          {(savingOrder || savingFeatured) && <span className="ml-1.5 text-stone-500">Salvando…</span>}
        </p>
      </div>

      {/* Celular: um cartão por peça, com o que importa à vista (a tabela não
          cabia e escondia o status, o destaque e as ações). */}
      <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-black/[0.06] md:hidden">
        {rows.length === 0 ? (
          <li className="py-10 text-center text-sm text-stone-500">Nenhum produto encontrado.</li>
        ) : (
          rows.map((row) => (
            <li key={row.id} className={cn('flex items-start gap-3 px-3 py-3', selected.has(row.id) && 'bg-[#FDF8F3]')}>
              <Checkbox className="mt-5" aria-label={`Selecionar ${row.name}`} checked={selected.has(row.id)} onChange={() => toggleOne(row.id)} />
              <Link href={`/admin/produtos/${row.id}`} tabIndex={-1} aria-hidden="true" className={cn(!row.active && 'opacity-50')}>
                <Foto caminho={row.cover_storage_path} tam={60} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/produtos/${row.id}`} className="line-clamp-2 text-sm leading-snug text-ink">
                  {row.name}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <PrecoNaLista key={row.price} id={row.id} nome={row.name} valor={row.price} />
                  {!row.active && <Selo cor="bg-stone-200 text-stone-600">Fora do site</Selo>}
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  {row.sold} {row.sold === 1 ? 'vendida' : 'vendidas'} · {row.views.toLocaleString('pt-BR')} visitas
                  {row.image_count === 0 && <span className="font-medium text-red-700"> · sem foto</span>}
                </p>
              </div>
              {reordering ? (
                <div className="flex flex-col">{setasDe(row)}</div>
              ) : (
                <div className="-mr-1.5 flex shrink-0 flex-col items-center">
                  {menuDe(row)}
                  {estrelaDe(row)}
                </div>
              )}
            </li>
          ))
        )}
      </ul>

      <div className="hidden overflow-hidden rounded-xl bg-white ring-1 ring-black/[0.06] md:block">
        <Table>
          <TableHeader>
            <TableRow className="text-xs text-stone-500 hover:bg-transparent [&_th]:h-11 [&_th]:font-medium [&_th]:text-stone-500">
              <TableHead className="w-12 pl-5">
                <Checkbox
                  aria-label="Selecionar todos os produtos da lista"
                  checked={allVisibleSelected}
                  indeterminate={selectedVisible.length > 0 && !allVisibleSelected}
                  onChange={toggleAllVisible}
                  disabled={rows.length === 0}
                />
              </TableHead>
              <TableHead>{ordenarPor('name', 'Produto')}</TableHead>
              <TableHead className="w-[140px]">{ordenarPor('price', 'Preço')}</TableHead>
              <TableHead className="w-[110px] text-right" title="Unidades vendidas nos últimos 30 dias">
                {ordenarPor('sold', 'Vendidas', true)}
              </TableHead>
              <TableHead className="w-[100px] text-right" title="Visitas nos últimos 30 dias">
                {ordenarPor('views', 'Visitas', true)}
              </TableHead>
              <TableHead className="w-[110px] pl-8">No site</TableHead>
              <TableHead className="w-[80px]">Destaque</TableHead>
              <TableHead className="w-[110px]">{ordenarPor('sort_order', 'Ordem')}</TableHead>
              <TableHead className="w-[56px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-sm text-stone-500">
                  Nenhum produto encontrado.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-selected={selected.has(row.id) || undefined}
                  draggable={reordering}
                  onDragStart={() => setDragging(row.id)}
                  onDragEnd={() => {
                    setDragging(null);
                    setDragOver(null);
                  }}
                  onDragOver={(e) => {
                    if (!reordering || !dragging) return;
                    // Sem o preventDefault o navegador recusa a solta e o
                    // arraste volta pro lugar com aquela animação de "não pode".
                    e.preventDefault();
                    if (dragOver !== row.id) setDragOver(row.id);
                  }}
                  onDrop={(e) => {
                    if (!reordering) return;
                    e.preventDefault();
                    soltarSobre(row.id);
                  }}
                  className={cn(
                    'border-stone-100 hover:bg-stone-50',
                    selected.has(row.id) && 'bg-[#FDF8F3]',
                    reordering && 'cursor-grab',
                    dragOver === row.id && 'outline outline-2 -outline-offset-2 outline-leather',
                    dragging === row.id && 'opacity-40',
                  )}
                >
                  <TableCell className="pl-5">
                    <Checkbox aria-label={`Selecionar ${row.name}`} checked={selected.has(row.id)} onChange={() => toggleOne(row.id)} />
                  </TableCell>
                  <TableCell className="py-2.5 whitespace-normal">
                    <Link href={`/admin/produtos/${row.id}`} className={cn('group flex items-center gap-3', !row.active && 'opacity-60')}>
                      <Foto caminho={row.cover_storage_path} tam={52} />
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm leading-snug text-ink group-hover:underline">{row.name}</span>
                        <span className="block text-xs text-stone-500">
                          {row.category_label}
                          {row.image_count === 0 ? <span className="font-medium text-red-700"> · sem foto</span> : ` · ${row.image_count} ${row.image_count === 1 ? 'foto' : 'fotos'}`}
                        </span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <PrecoNaLista key={row.price} id={row.id} nome={row.name} valor={row.price} />
                  </TableCell>
                  <TableCell className={cn('text-right text-sm tabular-nums', row.sold ? 'font-semibold text-ink' : 'text-stone-400')}>{row.sold}</TableCell>
                  <TableCell className={cn('text-right text-sm tabular-nums', row.views ? 'text-ink' : 'text-stone-400')}>{row.views.toLocaleString('pt-BR')}</TableCell>
                  <TableCell className="pl-8">
                    <Switch
                      checked={row.active}
                      disabled={pending}
                      onCheckedChange={() => toggleActive(row)}
                      aria-label={`${row.name}: ${row.active ? 'no site' : 'fora do site'}`}
                      className="data-checked:bg-green-700"
                    />
                  </TableCell>
                  {/* Sem `disabled`: a estrela responde ao clique sempre, e
                      a gravação corre por fora. Era o `disabled` global que
                      apagava a tabela inteira a cada clique. */}
                  <TableCell>{estrelaDe(row)}</TableCell>
                  <TableCell className="text-sm tabular-nums text-stone-500">
                    {reordering ? (
                      // As setas não são enfeite: arrastar não funciona em
                      // tela de toque, e o painel é usado no celular.
                      <div className="flex items-center gap-0.5">
                        <GripVertical className="h-4 w-4 shrink-0 text-stone-400" />
                        <span className="w-6 text-right">{(orderIndex.get(row.id) ?? 0) + 1}</span>
                        {setasDe(row)}
                      </div>
                    ) : (
                      (orderIndex.get(row.id) ?? 0) + 1
                    )}
                  </TableCell>
                  <TableCell>{menuDe(row)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {selectedVisible.length > 0 && (
        <>
          <div className="h-16" aria-hidden="true" />
          <div
            role="region"
            aria-label="Produtos selecionados"
            className="fixed inset-x-3 bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 flex items-center gap-2 overflow-x-auto rounded-xl bg-cafe p-2 pl-4 text-white shadow-2xl [scrollbar-width:none] md:inset-x-auto md:bottom-6 md:left-[calc(50%+116px)] md:-translate-x-1/2"
          >
            <span className="mr-2 shrink-0 text-sm tabular-nums md:mr-4">
              {selectedVisible.length} {selectedVisible.length > 1 ? 'selecionados' : 'selecionado'}
            </span>
            <button type="button" disabled={pending} onClick={() => bulkSetActive(false)} className={acaoEmGrupo}>
              <EyeOff className="h-4 w-4" /> Tirar do site
            </button>
            <button type="button" disabled={pending} onClick={() => bulkSetActive(true)} className={acaoEmGrupo}>
              <Undo2 className="h-4 w-4" /> Voltar pro site
            </button>
            <button type="button" onClick={() => bulkSetFeatured(true)} className={acaoEmGrupo}>
              <Star className="h-4 w-4" /> Destacar
            </button>
            <button type="button" onClick={() => bulkSetFeatured(false)} className={acaoEmGrupo}>
              Tirar destaque
            </button>
            <button type="button" onClick={() => setSelected(new Set())} aria-label="Limpar a seleção" className="shrink-0 rounded-lg p-2 text-white/70 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Excluir definitivamente"
        description={
          confirm ? (
            <>
              Apagar <strong>“{confirm.name}”</strong> sem volta
              {confirm.imageCount > 0 && (
                <>
                  , junto com <strong>{confirm.imageCount} imagem(ns)</strong>
                </>
              )}
              .
              <br />
              <br />
              Se este produto ainda estiver na planilha da Shopee, a próxima
              importação vai <strong>criá-lo de novo</strong>. Para tirá-lo do
              site de forma permanente, use <strong>Remover do site</strong>.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Excluir mesmo assim"
        destructive
        onConfirm={performDelete}
      />
    </div>
  );
}

/** O preço na lista: toque, digite, Enter. Esc desiste. */
function PrecoNaLista({ id, nome, valor }: { id: string; nome: string; valor: number }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [atual, setAtual] = useState(valor);
  const [texto, setTexto] = useState('');
  const [salvando, start] = useAcao();

  if (!editando)
    return (
      <button
        type="button"
        onClick={() => {
          setTexto(atual.toFixed(2).replace('.', ','));
          setEditando(true);
        }}
        aria-label={`Mudar o preço de ${nome}, hoje ${dinheiro(atual)}`}
        className="group -mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-semibold tabular-nums text-ink hover:bg-stone-100"
      >
        {atual > 0 ? dinheiro(atual) : <span className="text-red-700">Sem preço</span>}
        <Pencil className="h-3 w-3 text-stone-400 group-hover:text-ink" />
      </button>
    );

  const salvar = () => {
    const novo = lerPreco(texto);
    if (novo === null) return void toast.error('Digite um preço, como 49,90.');
    if (novo === atual) return setEditando(false);
    const antes = atual;
    setAtual(novo);
    setEditando(false);
    start(async () => {
      const r = await setProductPrice(id, novo);
      if (!r.ok) {
        setAtual(antes);
        toast.error(r.error);
        return;
      }
      toast.success(`${nome}: ${dinheiro(antes)} → ${dinheiro(novo)}`, {
        action: { label: 'Desfazer', onClick: () => void setProductPrice(id, antes).then(() => router.refresh()) },
      });
      router.refresh();
    });
  };

  return (
    <form
      className="inline-flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <span className="text-sm text-stone-500">R$</span>
      <input
        autoFocus
        inputMode="decimal"
        value={texto}
        disabled={salvando}
        onChange={(e) => setTexto(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === 'Escape' && setEditando(false)}
        aria-label={`Preço de ${nome}`}
        className="h-9 w-[84px] rounded-lg bg-white px-2 text-base tabular-nums ring-2 ring-leather outline-none md:text-sm"
      />
      <button type="submit" aria-label="Salvar o preço" className="rounded-lg bg-cafe p-2 text-white hover:bg-leather-dark">
        <Check className="h-4 w-4" />
      </button>
      <button type="button" aria-label="Desistir" onClick={() => setEditando(false)} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100">
        <X className="h-4 w-4" />
      </button>
    </form>
  );
}

/** "1.234,50", "49,9" ou "49.90" → número; texto que não é preço → null. */
function lerPreco(t: string): number | null {
  const limpo = t.replace(/[R$\s]/g, '');
  const n = Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
  return limpo && Number.isFinite(n) && n >= 1 ? Math.round(n * 100) / 100 : null;
}
