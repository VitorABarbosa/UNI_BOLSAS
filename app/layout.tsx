import type { Metadata, Viewport } from 'next';
import { DM_Sans, DM_Mono, Fraunces } from 'next/font/google';
import { SITE_URL } from '@/lib/seo';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-dm-sans',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-fraunces',
  axes: ['opsz'],
});

// O CSS usa 'DM Mono' em preços, specs e labels técnicos. Sem carregar a
// família aqui, o navegador caía no monospace do sistema (Courier no iOS).
const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-dm-mono',
});

import { DESCRICAO_INICIO, PALAVRAS_CHAVE, TITULO_INICIO } from '@/lib/content/vitrine';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Deixa a página desenhar sob o notch/barra de gestos; o CSS compensa com
  // env(safe-area-inset-*) nos elementos fixos (header, menu, botão flutuante).
  viewportFit: 'cover',
  themeColor: '#F4EFE6',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITULO_INICIO,
  description: DESCRICAO_INICIO,
  keywords: PALAVRAS_CHAVE,
  applicationName: 'Uni Bolsas',
  formatDetection: { telephone: false },
  // Código de verificação do Google (Merchant Center / Search Console): a
  // variável GOOGLE_SITE_VERIFICATION na Hostinger vira a meta tag.
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION.replace(/^.*content="([^"]+)".*$/s, '$1').trim() } }
    : {}),
};

/**
 * Marca o documento como "tem JS" antes da primeira pintura.
 *
 * As animações de entrada (`Reveal`) só devem esconder o conteúdo quando há JS
 * pra revelá-lo depois. Sem isso, um celular com JS lento mostrava a página em
 * branco até a hidratação — e com JS desligado o conteúdo nunca aparecia.
 */
const JS_READY = `document.documentElement.classList.add('js-ready')`;

/**
 * Se um arquivo do site não chega, a página se recupera sozinha.
 *
 * No celular (4G oscilando, navegador do Instagram, CDN da Hostinger) às
 * vezes um dos arquivos JS/CSS do site falha no caminho — ou, logo depois de
 * uma publicação, a página guardada pede um arquivo da versão anterior, que
 * não existe mais. O Next então mostrava "This page couldn't load" e a
 * cliente achava que o site estava fora do ar. Aqui, ao primeiro arquivo do
 * site que falhar, a página recarrega UMA vez (no máximo uma a cada 30s, pra
 * nunca entrar em ciclo); se falhar de novo, as telas de erro
 * (app/(public)/error.tsx e app/global-error.tsx) oferecem "Tentar de novo".
 *
 * Só olha arquivos do próprio site (/_next/static/, scripts e folhas de
 * estilo) e só enquanto a página está abrindo: foto, fonte ou script de
 * terceiro que falhe não recarrega nada, e uma oscilação com a página já
 * aberta (a pessoa lendo) não a tira da tela — se ela tocar em algo que
 * dependia daquele arquivo, o erro cai na tela de erro, que recarrega. Sem
 * internet nenhuma, não recarrega (cairia na tela de "sem conexão").
 */
const RECUPERAR = `(function(){
var K='uni-recarga';
function recarregar(){
if(navigator.onLine===false)return false;
try{var a=Date.now(),u=+sessionStorage.getItem(K)||0;if(a-u<30000)return false;sessionStorage.setItem(K,String(a));}catch(e){return false;}
location.reload();return true;}
window.__uniRecarregar=recarregar;
var CHUNK=/ChunkLoadError|Loading (CSS )?chunk [^ ]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i;
window.addEventListener('error',function(e){
var t=e.target;
if(t&&t!==window&&t.tagName){
var src=t.tagName==='SCRIPT'?t.src:(t.tagName==='LINK'&&t.rel==='stylesheet'?t.href:'');
if(src&&src.indexOf('/_next/static/')>-1&&document.readyState!=='complete')recarregar();
return;}
if(e.message&&CHUNK.test(e.message))recarregar();
},true);
window.addEventListener('unhandledrejection',function(e){
var r=e.reason;var m=r?((r.name||'')+' '+(r.message||r)):'';
if(CHUNK.test(m))recarregar();
});
})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      data-scroll-behavior="smooth"
      lang="pt-BR"
      className={`${dmSans.variable} ${fraunces.variable} ${dmMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: JS_READY }} />
        <script dangerouslySetInnerHTML={{ __html: RECUPERAR }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
