/**
 * Slides do carousel principal do Hero da Home.
 *
 * Para cada slide:
 *  - `key`:     identificador estável (usado no React key)
 *  - `alt`:     descrição do conteúdo (acessibilidade)
 *  - `tag`:     label curto exibido no canto superior direito do slide
 *  - `image`:   slide de FOTO — caminho a partir de `public/`
 *  - `video`:   slide de VÍDEO — caminho SEM sufixo a partir de `public/`.
 *               O componente monta quatro arquivos a partir dele — `-1080` e
 *               `-720`, cada um em `.webm` e `.mp4` — e o navegador baixa só
 *               um: a resolução pela largura da tela, o formato pelo que ele
 *               sabe tocar.
 *  - `poster`:  capa do slide de vídeo, exibida INSTANTANEAMENTE enquanto o
 *               vídeo ainda não tem frame pra mostrar
 *
 * Cada slide tem OU `image` OU `video`.
 *
 * DATAS (`desde` / `ate`, 'AAAA-MM-DD', horário de Brasília, os dois dias
 * inclusos): slide sazonal entra e sai sozinho, sem ninguém lembrar de mexer.
 * O carrossel usa `slidesNoAr()`, calculado na hora.
 *
 * VÍDEO: o arquivo é servido pelo próprio site, não por um player de terceiro.
 * É o que permite ele começar junto com a página: sem abrir conexão com outro
 * domínio, sem baixar player nenhum antes. Para trocar o filme, gere os quatro
 * arquivos e a capa (veja `scripts/encode-hero-video.md`) e aponte aqui.
 *
 * POSTER: enquanto o vídeo não tem frame, é o poster que aparece — por isso
 * ele nunca deve faltar num slide de vídeo. Use o frame 0 do próprio vídeo:
 * assim a entrada não tem troca visível, o quadro só ganha movimento.
 */

export type HeroSlide = {
  key: string;
  alt: string;
  tag: string;
  image?: string;
  /** Caminho sem sufixo: `-1080`/`-720` × `.webm`/`.mp4` saem daqui. */
  video?: string;
  poster?: string;
  /**
   * Tempo no ar, em ms. Num vídeo, a duração exata dele: o carrossel avança
   * quando o vídeo acaba, e o corte do loop nunca aparece. Sem isso: 10s pra
   * vídeo, 5s pra foto.
   */
  duracaoMs?: number;
  /** Primeiro dia no ar (inclusive). */
  desde?: string;
  /** Último dia no ar (inclusive). */
  ate?: string;
  /**
   * Título e botão por cima do slide, no lado esquerdo (a foto deve deixar
   * esse lado mais calmo). `destaque` sai em itálico, na cor de destaque.
   */
  chamada?: { ey: string; titulo: string; destaque: string; sub: string; cta: string; href: string };
  /** Luzinhas piscando por cima (bokeh), em código — sem vídeo extra. */
  brilhos?: boolean;
};

export const HERO_SLIDES: ReadonlyArray<HeroSlide> = [
  {
    // Natal: abre o carrossel até o dia 26 e sai sozinho (a foto "Coleção"
    // volta no lugar dele no dia 27).
    key: 'natal',
    video: '/hero/natal',
    poster: '/hero/natal-capa.jpg',
    alt: 'Bolsa caramelo de alça trançada numa mesa de Natal, com árvore iluminada ao fundo',
    tag: 'Natal · 2026',
    // 3,4s do vídeo, de ida e volta: a câmera vai e volta sem emenda.
    duracaoMs: 6750,
    ate: '2026-12-26',
    chamada: {
      ey: 'Natal · Uni Bolsas',
      titulo: 'Presentes que',
      destaque: 'encantam.',
      sub: 'Preço de atacado a partir de 1 peça · postamos em 24h úteis',
      cta: 'Ver presentes',
      href: '#destaques',
    },
    brilhos: true,
  },
  {
    key: 'filme',
    video: '/hero/filme',
    // O frame 0 do próprio vídeo: a capa e o primeiro quadro são a mesma
    // imagem, então a entrada do vídeo não tem troca visível.
    poster: '/hero/filme-capa.jpg',
    alt: 'Uni Bolsas em movimento — filme da coleção',
    tag: 'Em movimento',
  },
  {
    key: 'colecao',
    image: '/hero/slide-1.jpg',
    alt: 'Coleção Uni Bolsas 2026',
    tag: 'Coleção · 2026',
    desde: '2026-12-27',
  },
  {
    key: 'atacado',
    image: '/hero/slide-2.jpg',
    alt: 'Uni Bolsas — varejo e atacado no Brás',
    tag: 'Varejo e atacado · Brás',
  },
] as const;

const hojeEmSP = (agora: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);

/** Os slides no ar hoje (respeita `desde` e `ate`). */
export function slidesNoAr(agora: Date = new Date()): HeroSlide[] {
  const hoje = hojeEmSP(agora);
  return HERO_SLIDES.filter((s) => (!s.desde || hoje >= s.desde) && (!s.ate || hoje <= s.ate));
}
