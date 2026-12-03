# Diagnóstico de compra — perfil B: Navegador interno do Instagram (UA Instagram 330, iOS 17.5, 390x844)

> Teste automatizado com Playwright (Chromium emulando celular, deviceScaleFactor 1) em https://unibolsas.store, sem criar conta, sem login, sem pagamento.

**Resumo rápido**
- Home abre (HTTP 200); catálogo mostra preços; "COMPRAR" adiciona peças e a barra do pedido aparece corretamente.
- "FINALIZAR COMPRA" → `/conta/entrar?next=/finalizar` (precisa de conta).
- ❌ Página de produto aberta direto mostra **"This page couldn't load"** (chunk JS 404).
- ⚠️ Botão "SÓ O ESSENCIAL" do aviso de cookies coberto pelo botão do WhatsApp.

UA: `Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.40.92 (iPhone14,5; iOS 17_5; pt_BR; pt; scale=3.00; 1170x2532; 584751236)`

## 1. Abrir a home
- Status HTTP: **200**
- Tempo medido pelo script: load em 891 ms; rede ociosa em 3004 ms
- Navigation Timing: TTFB 561 ms · DOMContentLoaded 665 ms · load 885 ms
- LCP (PerformanceObserver): 1788 ms  _(Chromium emulando; LCP não existe no WebKit/iOS real)_
- Recursos carregados: 93 (~7424 KB transferidos, sem contar HTML)
![Topo da home](B-01.png)

## 2. Banner de cookies / avisos
- **Sim**, aparece banner de cookies/privacidade.
  - Elemento fixo HEADER (sticky) top=41px altura=61px largura=390px z=50: "Uni Bolsas"
  - Elemento fixo DIV (sticky) top=1890px altura=66px largura=390px z=30: "TODOS 37 NOVIDADES 4 BOLSAS 21 MOCHILAS 4 ESPORTIVAS 12"
  - Elemento fixo DIV (fixed) top=502px altura=330px largura=294px z=90: "Um cafezinho? Não temos. Cookies, sim. Contamos quantas pessoas visitam o site e quais bolsas despertam mais interesse — por conta própria e pelo Google Analyti"
- O banner de cookies ocupa 330px de 844px da tela (39%), de y=502 a y=832.
- Elementos da página que ficam por baixo do banner: P:Compre bolsas, mochilas e malas no ataca | A:TIRAR DÚVIDAS | SPAN:TIRAR DÚVIDAS | MAIN:SHOPPING 900 · BRÁS · SÃO PAULO
Bolsas n
![Banner de cookies / estado inicial](B-02.png)
- Com o banner aberto, o centro do botão COMPRAR #5 (y=540) está COBERTO por:  <P uni-cookie-title>
- Teste com banner aberto, rolado até o catálogo: 1 de 2 botões COMPRAR visíveis estão cobertos pelo banner.
![Catálogo com banner de cookies ainda aberto](B-03.png)
- Botão "SÓ O ESSENCIAL" do banner em y=726..786, x=136..287. O que recebe o toque (centro/esq/dir): WhatsApp flutuante | botão "SÓ O ESSENCIAL" | WhatsApp flutuante
- **Toque normal no botão FALHOU** — </div> intercepts pointer events
- Botão "ACEITAR" do banner em y=726..786, x=31..126. O que recebe o toque (centro/esq/dir): botão "ACEITAR" | botão "ACEITAR" | botão "ACEITAR"
- Toque normal em "ACEITAR" FUNCIONOU.
- Banner ainda visível após fechar? false

## 3. Catálogo
- Botões "COMPRAR" na seção #catalogo: 12 (visíveis/renderizados: 12); na página toda: 32
- Preços encontrados no catálogo: 12 ocorrências. Exemplos: R$ 29,99, R$ 12,99, R$ 19,99, R$ 69,99, R$ 44,99, R$ 34,99, R$ 24,99
- Início do texto do catálogo: "O CATÁLOGO / Bolsas em foco. / TODOS / 37 / NOVIDADES / 4 / BOLSAS / 21 / MOCHILAS / 4 / ESPORTIVAS / 12 / Cor / Preço / Ordenar: / Destaques / Bolsa de Praia Transparente Com Cores Variadas 39x21x21cm / R$ 29,99 / Atacado · mín. 3 peças / COMPRAR / NOVIDADE / Necessaire Pequena com Cor Translúcida Feminina Bolsa Praia Viagem / R$ 12,99 / Atacado · mín. 3 peças / COMPRAR / NOVIDADE / Bolsa Pequena…"
![Catálogo](B-04.png)

## 4. Tocar em "COMPRAR"

**Toque 1** em COMPRAR de "Bolsa de Praia Transparente Com Cores Variadas 39x21x21cm" — URL: https://unibolsas.store/
- Diálogos abertos: nenhum
- Elementos fixos na tela: 
  - top=644 h=114: Fale com a gente · respondemos em até 5min
  - top=774 h=70: 1 ✓ Peça adicionada Faltam 2 peças pro mínimo de 3 VER PEDIDO
![Após COMPRAR #1](B-05.png)

**Toque 2** em COMPRAR de "Bolsa Pequena Feminina com Duas Alças – Compacta, Elegante e Prática p" — URL: https://unibolsas.store/
- Diálogos abertos: nenhum
- Elementos fixos na tela: 
  - top=644 h=114: Fale com a gente · respondemos em até 5min
  - top=774 h=70: 2 ✓ Peça adicionada Falta 1 peça pro mínimo de 3 VER PEDIDO
![Após COMPRAR #2](B-06.png)

**Toque 3** em COMPRAR de "Mochila Feminina (Tamanho Pequeno) Texturizada Pequena Casual Elegante" — URL: https://unibolsas.store/
- Diálogos abertos: nenhum
- Elementos fixos na tela: 
  - top=644 h=114: Fale com a gente · respondemos em até 5min
  - top=774 h=70: 3 ✓ Peça adicionada Pedido mínimo atingido ✓ FINALIZAR COMPRA
![Após COMPRAR #3](B-07.png)

### Barra/gaveta do pedido
- Barra inferior do pedido: "—"
- Botão "Abrir pedido" no cabeçalho mostra: "3" / aria-label: "Abrir pedido, 3 peças"
- Conteúdo da gaveta do pedido: "Seu pedido / Pedido mínimo atingido · 3 peças / Bolsa de Praia Transparente Com Cores Variadas 39x21x21cm / Laranja / R$ 29,99 cada / − / + / Remover / R$ 29,99 / Bolsa Pequena Feminina com Duas Alças – Compacta, Elegante e Prática para o Dia a Dia / Branca / R$ 29,99 cada / − / + / Remover / R$ 29,99 / Mochila Feminina (Tamanho Pequeno) Texturizada Pequena Casual Elegante com Bolso Diversas Cores! / Rosa / R$ 29,99 cada / − / + / Remover / R$ 29,99 / Total estimado · 3 peças / R$ 89,97 / Frete e forma de pagamento você escolhe no próximo passo. / FINALIZAR COMPRA / Dúvidas? Fale com a gente no WhatsApp / Limpar pedido"
![Gaveta do pedido](B-08.png)

## 5. Finalizar compra
- Botões candidatos: "FINALIZAR COMPRA"
- Toquei em "FINALIZAR COMPRA". URL agora: **https://unibolsas.store/conta/entrar?next=/finalizar**
- Título visível: "Entrar"
![Após Finalizar](B-09.png)

### Página /conta/cadastro (só visualização)
- Status: 200 · URL final: https://unibolsas.store/conta/cadastro
- Campos (8):
  - Seu nome [type=text, OBRIGATÓRIO (required), autocomplete=name]
  - Loja ou razão social (se tiver) [type=text, autocomplete=organization]
  - CPF ou CNPJ [type=text, OBRIGATÓRIO (required), inputmode=numeric]
  - WhatsApp com DDD [type=tel, OBRIGATÓRIO (required), autocomplete=tel-national, inputmode=tel]
  - E-mail [type=email, OBRIGATÓRIO (required), autocomplete=email, inputmode=email]
  - Crie uma senha MOSTRAR Pelo menos 8 caracteres, com letras e números. [type=password, OBRIGATÓRIO (required), autocomplete=new-password]
  - Site [type=text, autocomplete=off]
  - Li e aceito os Termos de compra e a Política de Privacidade. Usamos seus dados só para atender seus pedidos. [type=checkbox, OBRIGATÓRIO (required)]
- Botões/links visíveis: Uni Bolsas · 3 · MOSTRAR · Termos de compra · Política de Privacidade · CRIAR CONTA · Entrar · (11) 98806-3432 · @uni_bolsas · CHAMAR · COMO CHEGAR · CATÁLOGO · LOOKBOOK · COMO COMPRAR · DÚVIDAS · CATÁLOGO EM PDF · MINHA CONTA · Termos · Trocas · Privacidade · Preferências de cookies
- Altura total do formulário/página: 1842px (tela tem 844px)
![Cadastro (fullPage)](B-10.png)

## 6. Página de produto
### 6a. Navegação real: home → tocar no nome/foto de uma peça
- Link tocado: null → URL https://unibolsas.store/ · H1="Bolsas no atacado,
direto do Brás." · sem erros HTTP
![Produto via navegação a partir da home](B-11.png)
### 6b. Abrindo a URL do produto direto (como link do Instagram)
- https://unibolsas.store/produtos/bolsa-pequena-feminina-com-duas-alcas-compacta-elegante
- Status 200, carregou em 2050 ms
- H1: "This page couldn’t load"
- Preço: NÃO encontrado
- Botões de compra: nenhum
![Produto (tela inicial)](B-12.png)
![Produto (página inteira)](B-13.png)

### Repetição: abrir a página de produto mais 4 vezes (testar intermitência)
- /produtos/bolsa-pequena-feminina-com-duas-alcas-compacta-elegante: H1="This page couldn’t load" · erros: 404 page-0331cc13bfd347c1.js
- /produtos/bolsa-de-praia-transparente-com-cores-variadas-39x21x21: H1="This page couldn’t load" · erros: 404 page-0331cc13bfd347c1.js
- /produtos/necessaire-pequena-com-cor-translucida-feminina-bolsa-p: H1="This page couldn’t load" · erros: 404 page-0331cc13bfd347c1.js
- /produtos/bolsa-feminina-lunea-elegante-com-alca-de-ombro-e-corre: H1="Bolsa Feminina Lunéa Elegante com Alça de Ombro e Corrente D" · erros: 404 page-0331cc13bfd347c1.js
![Última página de produto aberta](B-14.png)


## Verificações com curl
- `curl -sI https://unibolsas.store/conta/cadastro` → `HTTP/2 200`
- `curl -sI https://unibolsas.store/finalizar` → `HTTP/2 307  location: /conta/entrar?next=/finalizar` (redireciona para o login quando não há sessão)
- `curl -s https://unibolsas.store/ | grep -o 'Comprar\|Adicionar ao pedido\|Entrar' | sort | uniq -c` →
```
     47 Comprar
```
  (O texto "Comprar" aparece 47× no HTML inicial; "Adicionar ao pedido" e "Entrar" não aparecem na home.)

## 7. Observações (coisas estranhas)
1. **Página de produto quebrada (GRAVE).** Abrindo qualquer `/produtos/...` direto (como num link do Instagram/WhatsApp), a tela mostra só **"This page couldn't load — Reload / Back"** (em inglês, sem preço, sem botão de comprar). Causa: o arquivo `/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js` volta **404 com `content-type: text/plain`** e `cache-control: no-store` (resposta vem da origem, não do cache da CDN) → `ChunkLoadError`. Falhou em quase todas as aberturas nas rodadas de teste (só 1 abertura funcionou numa rodada anterior). Curiosamente, o mesmo arquivo pedido por `curl` ou pelo cliente HTTP do Playwright volta 200 (`application/javascript`, cache HIT na Hostinger) — só o navegador (Chromium) recebe 404. Não consegui testar no WebKit real (não instalado aqui), então vale abrir num iPhone de verdade para confirmar; mas como o HTML é renderizado no servidor e depois "quebra" ao hidratar, o risco é alto. Hipótese: build/deploy inconsistente na Hostinger (o HTML aponta para um chunk que a origem nem sempre tem) ou regra do servidor para caminhos com `(` `)` `[` `]`.
2. **Botão "SÓ O ESSENCIAL" do aviso de cookies fica coberto pelo botão flutuante do WhatsApp.** O centro e a ponta direita do botão recebem o toque do WhatsApp (`.uni-float-wa-wrap`); só a borda esquerda funciona. Quem tenta recusar cookies acaba abrindo o WhatsApp. "ACEITAR" funciona normalmente.
3. **Aviso de cookies grande**: ocupa ~330px de altura (≈ metade da tela no iPhone 13 com barras do Safari) e cobre parte do catálogo, incluindo botões "COMPRAR" de alguns cards enquanto não é fechado.
4. **"Finalizar compra" exige login/cadastro**: leva para `/conta/entrar?next=/finalizar`. Quem é novo precisa criar conta com 7 campos obrigatórios (nome, CPF/CNPJ, WhatsApp, e-mail, senha, aceite dos termos) antes de ver frete/pagamento — é um degrau grande para quem vem do Instagram. O pedido (3 peças) foi mantido (contador "3" no cabeçalho na tela de login/cadastro).
5. **Campo "Site" no cadastro** (`autocomplete=off`, não obrigatório) parece ser um campo-armadilha anti-robô (honeypot). Vale conferir se ele fica mesmo escondido para pessoas e leitores de tela e não aparece no autopreenchimento do iPhone.
6. Os cards do catálogo **não têm link `<a href="/produtos/...">`** no próprio card (o detalhe é aberto por botão "→ Ver detalhes"); os links para `/produtos/` aparecem em outras seções. Não é erro, só registro.
7. Fluxo de adicionar funciona bem: cada "COMPRAR" adiciona 1 peça sem abrir janela, aparece a barra inferior "✓ Peça adicionada · Faltam N peças pro mínimo de 3 · VER PEDIDO" e, ao chegar em 3, vira "Pedido mínimo atingido ✓ · FINALIZAR COMPRA". A gaveta do pedido mostra itens, cores, quantidade, total (R$ 89,97) e "Frete e forma de pagamento você escolhe no próximo passo".
8. O botão flutuante do WhatsApp também fica por cima de parte dos cards e logo acima da barra do pedido; ocupa bastante espaço na tela pequena.
9. Home pesada: ~93 recursos e ~7,4 MB transferidos (vídeo do hero + imagens). O vídeo `hero/filme-720.webm` aparece como abortado (normal quando o navegador troca a fonte, mas vale checar).
10. Observação do script: o aviso de cookies foi fechado tocando em "ACEITAR" (porque "Só o essencial" estava coberto). Nenhum formulário foi preenchido ou enviado.

## Erros técnicos capturados (console, JS, rede)
### Erros de console (10)
- `[error] Failed to load resource: the server responded with a status of 404 (Not Found)`
- `[error] Refused to execute script from 'https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js' because its MIME type ('text/plain') is not executable, and strict MIME type checking is enabled.`
- `[error] Failed to load resource: the server responded with a status of 404 (Not Found)`
- `[error] Refused to execute script from 'https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js' because its MIME type ('text/plain') is not executable, and strict MIME type checking is enabled.`
- `[error] Failed to load resource: the server responded with a status of 404 (Not Found)`
- `[error] Refused to execute script from 'https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js' because its MIME type ('text/plain') is not executable, and strict MIME type checking is enabled.`
- `[error] Failed to load resource: the server responded with a status of 404 (Not Found)`
- `[error] Refused to execute script from 'https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js' because its MIME type ('text/plain') is not executable, and strict MIME type checking is enabled.`
- `[error] Failed to load resource: the server responded with a status of 404 (Not Found)`
- `[error] Refused to execute script from 'https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js' because its MIME type ('text/plain') is not executable, and strict MIME type checking is enabled.`
### Erros de página/JS (4)
- `ChunkLoadError: Loading chunk 8014 failed.
(error: https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js)`
- `ChunkLoadError: Loading chunk 8014 failed.
(error: https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js)`
- `ChunkLoadError: Loading chunk 8014 failed.
(error: https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js)`
- `ChunkLoadError: Loading chunk 8014 failed.
(error: https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js)`
### Requisições com falha / status ≥ 400 (12)
- FALHOU  https://unibolsas.store/hero/filme-720.webm (net::ERR_ABORTED)
- 404 GET https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js
- FALHOU  https://unibolsas.store/_next/static/chunks/app/(public)/produtos/%5Bslug%5D/page-0331cc13bfd347c1.js (net::ERR_ABORTED)
