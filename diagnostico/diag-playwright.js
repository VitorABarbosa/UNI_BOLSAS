const { chromium, devices } = require('playwright');
const fs=require('fs');
const OUT='/home/user/UNI_BOLSAS/diagnostico';
const IG_UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.40.92 (iPhone14,5; iOS 17_5; pt_BR; pt; scale=3.00; 1170x2532; 584751236)";
const prof=process.argv[2];
const ctxOpts = prof==='A' ? {...devices['iPhone 13'],deviceScaleFactor:1} : {viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:IG_UA,deviceScaleFactor:1};
const FORBID=/criar conta|^entrar$|pagar|cadastrar/i;
(async()=>{
 const R=[]; const log=s=>{R.push(s);console.log(s)};
 const b=await chromium.launch(); const c=await b.newContext({...ctxOpts,locale:'pt-BR'});
 // block any non-GET to app's own APIs/Supabase that would write? We only log; but abort POST to supabase auth to be safe
 await c.route('**/*',r=>{const q=r.request(); if(q.method()!=='GET' && /auth\/v1\/(signup|token)|\/rest\/v1\//.test(q.url()) && q.method()!=='OPTIONS'){log(`- (bloqueado por segurança) ${q.method()} ${q.url()}`); return r.abort();} return r.continue();});
 const p=await c.newPage();
 const consoleErr=[],pageErr=[],failed=[];
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')consoleErr.push(`[${m.type()}] ${m.text().slice(0,300)}`)});
 p.on('pageerror',e=>pageErr.push(String(e).slice(0,300)));
 p.on('response',r=>{if(r.status()>=400)failed.push(`${r.status()} ${r.request().method()} ${r.url().slice(0,200)}`)});
 p.on('requestfailed',r=>failed.push(`FALHOU ${r.request?r.method():''} ${r.url().slice(0,200)} (${r.failure()?.errorText})`));
 let n=0; const shot=async(name,full=false)=>{n++;const f=`${prof}-${String(n).padStart(2,'0')}.png`;await p.screenshot({path:`${OUT}/${f}`,fullPage:full});log(`![${name}](${f})`);return f;};
 await p.addInitScript(()=>{window.__lcp=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})}catch(e){window.__lcpErr=String(e)}});
 log(`# Relatório ${prof} — ${prof==='A'?'iPhone 13 (Safari padrão)':'Navegador interno do Instagram (iOS 17.5)'}`);
 log(`Data: ${new Date().toISOString()}  \nUA: \`${await (async()=>ctxOpts.userAgent)()}\`\n`);
 log('## 1. Abrir a home');
 const t0=Date.now(); const resp=await p.goto('https://unibolsas.store/',{waitUntil:'load',timeout:60000}); const tLoad=Date.now()-t0;
 await p.waitForLoadState('networkidle',{timeout:30000}).catch(()=>{}); const tIdle=Date.now()-t0;
 await p.waitForTimeout(1500);
 const perf=await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0]||{};return {ttfb:Math.round(n.responseStart),dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),lcp:Math.round(window.__lcp),lcpErr:window.__lcpErr||null,transfer:n.transferSize,res:performance.getEntriesByType('resource').length,resBytes:performance.getEntriesByType('resource').reduce((a,r)=>a+(r.transferSize||0),0)}});
 log(`- Status HTTP: **${resp.status()}**`);
 log(`- Tempo medido pelo script: load em ${tLoad} ms; rede ociosa em ${tIdle} ms`);
 log(`- Navigation Timing: TTFB ${perf.ttfb} ms · DOMContentLoaded ${perf.dcl} ms · load ${perf.load} ms`);
 log(`- LCP (PerformanceObserver): ${perf.lcp?perf.lcp+' ms':'não reportado'}${perf.lcpErr?' (erro: '+perf.lcpErr+')':''}  _(Chromium emulando; LCP não existe no WebKit/iOS real)_`);
 log(`- Recursos carregados: ${perf.res} (~${Math.round(perf.resBytes/1024)} KB transferidos, sem contar HTML)`);
 await shot('Topo da home');
 log('\n## 2. Banner de cookies / avisos');
 const banner=await p.evaluate(()=>{const out=[];for(const el of document.querySelectorAll('body *')){const cs=getComputedStyle(el);if((cs.position==='fixed'||cs.position==='sticky')&&el.offsetHeight>0&&cs.visibility!=='hidden'&&cs.display!=='none'){const r=el.getBoundingClientRect();if(r.height<10)continue;const t=(el.innerText||'').trim().replace(/\s+/g,' ').slice(0,160);out.push({tag:el.tagName,pos:cs.position,top:Math.round(r.top),h:Math.round(r.height),w:Math.round(r.width),z:cs.zIndex,t,isCookie:/cookie|privacidade|lgpd/i.test(t)})}}return out.filter((o,i,a)=>!a.slice(0,i).some(x=>x.t===o.t&&x.top===o.top))});
 const ck=banner.filter(x=>x.isCookie);
 log(ck.length?`- **Sim**, aparece banner de cookies/privacidade.`:`- Nenhum banner de cookies detectado no carregamento.`);
 for(const x of banner) log(`  - Elemento fixo ${x.tag} (${x.pos}) top=${x.top}px altura=${x.h}px largura=${x.w}px z=${x.z}: "${x.t}"`);
 if(ck.length){const x=ck[0]; log(`- O banner de cookies ocupa ${x.h}px de ${p.viewportSize().height}px da tela (${Math.round(x.h/p.viewportSize().height*100)}%), de y=${x.top} a y=${x.top+x.h}.`);
  const covered=await p.evaluate(([top,h])=>{const ys=[top+5,top+h/2,top+h-5];const o=[];for(const y of ys){for(const x of [40,195,350]){const el=document.elementsFromPoint(x,y);const under=el.find(e=>!e.closest('[class*=ookie]')&&/BUTTON|A|H1|H2|P|IMG/.test(e.tagName));if(under)o.push(under.tagName+':'+(under.innerText||under.alt||'').trim().slice(0,40))}}return [...new Set(o)]},[x.top,x.h]);
  log(`- Elementos da página que ficam por baixo do banner: ${covered.join(' | ')||'—'}`);}
 await shot('Banner de cookies / estado inicial');
 if(ck.length){
  await p.locator('#catalogo').scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  const b1=p.locator('#catalogo button').filter({hasText:/^\s*comprar\s*$/i});
  let blocked=0,tested=0; for(let k=0;k<6;k++){const bb=b1.nth(k); if(!(await bb.isVisible()))continue; const box=await bb.boundingBox(); if(!box||box.y<110||box.y+box.height>p.viewportSize().height)continue; tested++; const hit=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e?(e.closest('button')?e.closest('button').innerText.trim():'')+' <'+e.tagName+' '+(e.className||'').toString().slice(0,40)+'>':''},[box.x+box.width/2,box.y+box.height/2]); if(!/comprar/i.test(hit)){blocked++;log(`- Com o banner aberto, o centro do botão COMPRAR #${k+1} (y=${Math.round(box.y)}) está COBERTO por: ${hit}`);} }
  log(`- Teste com banner aberto, rolado até o catálogo: ${blocked} de ${tested} botões COMPRAR visíveis estão cobertos pelo banner.`);
  await shot('Catálogo com banner de cookies ainda aberto');
  for(const label of [/só o essencial/i,/^\s*aceitar\s*$/i]){
   const btn=p.locator('button').filter({hasText:label}).first(); if(!(await btn.count()))continue;
   const box=await btn.boundingBox(); const info=await p.evaluate(([x,y,w,h])=>{const pts=[[x+w/2,y+h/2],[x+5,y+h/2],[x+w-5,y+h/2]];return pts.map(([a,b])=>{const e=document.elementFromPoint(a,b);return e?(e.closest('.uni-float-wa-wrap')?'WhatsApp flutuante':(e.closest('button')?'botão "'+e.closest('button').innerText.trim()+'"':e.tagName+'.'+(e.className||'').toString().slice(0,30))):'nada'})},[box.x,box.y,box.width,box.height]);
   log(`- Botão "${(await btn.innerText()).trim()}" do banner em y=${Math.round(box.y)}..${Math.round(box.y+box.height)}, x=${Math.round(box.x)}..${Math.round(box.x+box.width)}. O que recebe o toque (centro/esq/dir): ${info.join(' | ')}`);
   try{await btn.tap({timeout:4000});log(`- Toque normal em "${(await btn.innerText().catch(()=>'')).trim()||label}" FUNCIONOU.`);break;}catch(e){const m=(e.message.match(/<[^>]+> (?:from <[^>]+> subtree )?intercepts pointer events/)||[''])[0];log(`- **Toque normal no botão FALHOU** — ${m||e.message.split('\n')[0]}`);}
  }
  if(await p.getByText('Um cafezinho?').isVisible()){const btn=p.locator('button').filter({hasText:/só o essencial/i}).first();await btn.click({force:true});log('- (contorno do script: clique forçado em "Só o essencial" para continuar o teste — um usuário real teria que tocar na parte não coberta do botão)');await p.waitForTimeout(600);}
  log(`- Banner ainda visível após fechar? ${await p.getByText('Um cafezinho?').isVisible()}`);
 }
 log('\n## 3. Catálogo');
 await p.locator('#catalogo').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
 const cat=await p.evaluate(()=>{const s=document.querySelector('#catalogo');const btns=[...s.querySelectorAll('button')].filter(b=>/^comprar$/i.test(b.innerText.trim()));const visible=btns.filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0});const prices=(s.innerText.match(/R\$\s?[\d.,]+/g)||[]);const allBtns=[...document.querySelectorAll('button')].filter(b=>/^comprar$/i.test(b.innerText.trim()));const txt=s.innerText.slice(0,600).replace(/\n+/g,' / ');return {buy:btns.length,buyVis:visible.length,allBuy:allBtns.length,prices:prices.length,samplePrices:[...new Set(prices)].slice(0,8),txt,cards:s.querySelectorAll('article, li, [class*=card]').length}});
 log(`- Botões "COMPRAR" na seção #catalogo: ${cat.buy} (visíveis/renderizados: ${cat.buyVis}); na página toda: ${cat.allBuy}`);
 log(`- Preços encontrados no catálogo: ${cat.prices} ocorrências. Exemplos: ${cat.samplePrices.join(', ')||'NENHUM'}`);
 log(`- Início do texto do catálogo: "${cat.txt.slice(0,400)}…"`);
 await shot('Catálogo');
 log('\n## 4. Tocar em "COMPRAR"');
 const buys=p.locator('#catalogo button').filter({hasText:/^\s*comprar\s*$/i});
 for(let i=0;i<3;i++){
  const btn=buys.nth(i); await btn.scrollIntoViewIfNeeded();
  const name=await btn.evaluate(b=>{let e=b;for(let k=0;k<8&&e;k++){e=e.parentElement;const h=e&&e.querySelector('h2,h3,h4,[class*=title],[class*=nome]');if(h)return h.innerText.trim().slice(0,70)}return '?'});
  const urlBefore=p.url();
  try{await btn.tap({timeout:5000});}catch(e){log(`- Tap #${i+1} falhou (${e.message.split('\n')[0]}); tentando click`);await btn.click({timeout:5000}).catch(e2=>log('  - click também falhou: '+e2.message.split('\n')[0]));}
  await p.waitForTimeout(1200);
  const st=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].filter(e=>e.offsetHeight>0).map(e=>e.innerText.trim().replace(/\s+/g,' ').slice(0,400));const fx=[...document.querySelectorAll('body *')].filter(el=>{const cs=getComputedStyle(el);return cs.position==='fixed'&&el.offsetHeight>30&&cs.display!=='none'&&cs.visibility!=='hidden'}).map(e=>{const r=e.getBoundingClientRect();return `top=${Math.round(r.top)} h=${Math.round(r.height)}: ${e.innerText.trim().replace(/\s+/g,' ').slice(0,200)}`});return {d,fx:[...new Set(fx)].slice(0,6)}});
  log(`\n**Toque ${i+1}** em COMPRAR de "${name}" — URL: ${p.url()}${p.url()!==urlBefore?' (MUDOU)':''}`);
  log(`- Diálogos abertos: ${st.d.length?st.d.map(x=>'"'+x+'"').join(' || '):'nenhum'}`);
  log(`- Elementos fixos na tela: ${st.fx.length?'\n  - '+st.fx.join('\n  - '):'nenhum'}`);
  await shot(`Após COMPRAR #${i+1}`);
  // if a dialog opened with an "adicionar" button, press it
  const add=p.locator('[role=dialog] button, dialog button').filter({hasText:/adicionar|incluir|colocar no pedido|confirmar/i}).first();
  if(await add.count() && await add.isVisible()){const t=(await add.innerText()).trim();await add.click();log(`- No diálogo, toquei em "${t}".`);await p.waitForTimeout(1000);await shot(`Após "${t}" #${i+1}`);}
  // close dialog if still open
  const close=p.locator('[role=dialog] button, dialog button').filter({hasText:/fechar|continuar comprando|×|voltar/i}).first();
  if(i<2 && await close.count() && await close.isVisible()){const t=(await close.innerText()).trim()||(await close.getAttribute('aria-label'));await close.click().catch(()=>{});log(`- Fechei o diálogo com "${t}".`);await p.waitForTimeout(600);}
 }
 // open order drawer
 log('\n### Barra/gaveta do pedido');
 const openOrder=p.locator('header button[aria-label^="Abrir pedido"]').first();
 const orderTxt=await p.evaluate(()=>{const b=document.querySelector('button[aria-label^="Abrir pedido"]')||[...document.querySelectorAll('header button')].find(x=>/pedido/i.test(x.getAttribute('aria-label')||''));return b?('"'+b.innerText.trim()+'" / aria-label: "'+b.getAttribute('aria-label')+'"'):'—'});
 const barTxt=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/ver pedido/i.test(x.innerText)&&x.offsetHeight>0);if(!b)return '—';let e=b;for(let k=0;k<4;k++)e=e.parentElement||e;return e.innerText.trim().replace(/\s+/g,' ').slice(0,200)});
 log(`- Barra inferior do pedido: "${barTxt}"`);
 log(`- Botão "Abrir pedido" no cabeçalho mostra: ${orderTxt}`);
 const dlgOpen=await p.locator('[role=dialog]:visible').count();
 if(await openOrder.count()){await openOrder.click().catch(e=>log('- erro ao abrir pedido: '+e.message.split('\n')[0]));await p.waitForTimeout(1000);}
 const drawer=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].filter(e=>e.offsetHeight>0);return d.map(e=>e.innerText.trim().replace(/\n+/g,' / ').slice(0,900))});
 log(`- Conteúdo da gaveta do pedido: ${drawer.length?'"'+drawer.join(' || ')+'"':'nenhuma gaveta visível'}`);
 await shot('Gaveta do pedido');
 log('\n## 5. Finalizar compra');
 const fin=p.locator('button, a').filter({hasText:/finalizar|fechar pedido|concluir|enviar pedido|continuar|checkout/i}).filter({visible:true});
 const finTexts=await fin.allInnerTexts(); log(`- Botões candidatos: ${finTexts.map(t=>'"'+t.trim().replace(/\s+/g,' ')+'"').join(', ')||'nenhum'}`);
 if(finTexts.length){const target=fin.first(); const t=(await target.innerText()).trim();
  if(FORBID.test(t)) log('- Botão parece enviar formulário; NÃO toquei.');
  else { const popupP=c.waitForEvent('page',{timeout:4000}).catch(()=>null); await target.click().catch(e=>log('- erro: '+e.message.split('\n')[0])); const pop=await popupP; await p.waitForLoadState('networkidle',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(1500);
   log(`- Toquei em "${t}". URL agora: **${p.url()}**${pop?` (abriu nova aba: ${pop.url()})`:''}`);
   const h=await p.evaluate(()=>(document.querySelector('h1,h2')||{}).innerText||''); log(`- Título visível: "${h.trim()}"`);
   await shot('Após Finalizar');}
 }
 log('\n### Página /conta/cadastro (só visualização)');
 const rc=await p.goto('https://unibolsas.store/conta/cadastro',{waitUntil:'networkidle'}); await p.waitForTimeout(1000);
 log(`- Status: ${rc.status()} · URL final: ${p.url()}`);
 const form=await p.evaluate(()=>[...document.querySelectorAll('input,select,textarea')].filter(i=>i.type!=='hidden').map(i=>{const lab=(i.labels&&i.labels[0]?i.labels[0].innerText:'')||i.getAttribute('aria-label')||i.placeholder||i.name;return `${lab.trim().replace(/\s+/g,' ')} [type=${i.type}${i.required?', OBRIGATÓRIO (required)':''}${i.getAttribute('aria-required')==='true'?', aria-required':''}${i.autocomplete?', autocomplete='+i.autocomplete:''}${i.inputMode?', inputmode='+i.inputMode:''}]`}));
 log(`- Campos (${form.length}):\n  - ${form.join('\n  - ')}`);
 const btnsC=await p.evaluate(()=>[...document.querySelectorAll('button,a')].filter(e=>e.offsetHeight>0).map(e=>e.innerText.trim()).filter(Boolean).slice(0,30)); log(`- Botões/links visíveis: ${btnsC.join(' · ')}`);
 const ph=await p.evaluate(()=>document.documentElement.scrollHeight); log(`- Altura total do formulário/página: ${ph}px (tela tem ${p.viewportSize().height}px)`);
 await shot('Cadastro (fullPage)',true);
 log('\n## 6. Página de produto');
 log('### 6a. Navegação real: home → tocar no nome/foto de uma peça');
 await p.goto('https://unibolsas.store/',{waitUntil:'networkidle'}); const ln=p.locator('#catalogo a[href^="/produtos/"]').first(); const href=await ln.getAttribute('href').catch(()=>null); const ce=[]; const hh=r=>{if(r.status()>=400)ce.push(r.status()+' '+r.url().split('/').pop())}; p.on('response',hh);
 if(href){await ln.scrollIntoViewIfNeeded(); await ln.click().catch(e=>log('- erro: '+e.message.split('\n')[0])); await p.waitForLoadState('networkidle').catch(()=>{}); await p.waitForTimeout(1500);} p.off('response',hh);
 log(`- Link tocado: ${href} → URL ${p.url()} · H1="${await p.evaluate(()=>(document.querySelector('h1')||{}).innerText||'')}" ${ce.length?'· erros: '+ce.join(', '):'· sem erros HTTP'}`);
 await shot('Produto via navegação a partir da home');
 log('### 6b. Abrindo a URL do produto direto (como link do Instagram)');
 const pu='https://unibolsas.store/produtos/bolsa-pequena-feminina-com-duas-alcas-compacta-elegante';
 const t1=Date.now(); const rp=await p.goto(pu,{waitUntil:'load'}); await p.waitForLoadState('networkidle',{timeout:20000}).catch(()=>{}); log(`- ${pu}\n- Status ${rp.status()}, carregou em ${Date.now()-t1} ms`);
 await p.waitForTimeout(1000);
 const pr=await p.evaluate(()=>{const vh=innerHeight;const pr=[...document.querySelectorAll('body *')].filter(e=>e.children.length===0&&!/SCRIPT|STYLE|NOSCRIPT/.test(e.tagName)&&e.offsetHeight>0&&/R\$\s?\d/.test(e.innerText||''));const fp=pr[0];const bt=[...document.querySelectorAll('button,a')].filter(e=>/comprar|adicionar/i.test(e.innerText)&&e.offsetHeight>0);const r=b=>{const x=b.getBoundingClientRect();return Math.round(x.top)};return {price:fp?fp.innerText.trim():null,priceTop:fp?r(fp):null,buttons:bt.map(b=>`"${b.innerText.trim().replace(/\s+/g,' ')}" top=${r(b)}px ${r(b)<vh&&r(b)>=0?'(VISÍVEL sem rolar)':'(abaixo da dobra)'} ${getComputedStyle(b).position==='fixed'?'[fixo]':''}`),h1:(document.querySelector('h1')||{}).innerText,vh}});
 log(`- H1: "${pr.h1}"`); log(`- Preço: ${pr.price?`**${pr.price}** (top=${pr.priceTop}px, ${pr.priceTop<pr.vh?'visível sem rolar':'abaixo da dobra'})`:'NÃO encontrado'}`);
 log(`- Botões de compra: ${pr.buttons.length?'\n  - '+pr.buttons.join('\n  - '):'nenhum'}`);
 await shot('Produto (tela inicial)'); await shot('Produto (página inteira)',true);

 log('\n### Repetição: abrir a página de produto mais 4 vezes (testar intermitência)');
 for(const slug of ['bolsa-pequena-feminina-com-duas-alcas-compacta-elegante','bolsa-de-praia-transparente-com-cores-variadas-39x21x21','necessaire-pequena-com-cor-translucida-feminina-bolsa-p','bolsa-feminina-lunea-elegante-com-alca-de-ombro-e-corre']){
  const errs=[]; const h=r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url().split('/').slice(-1)[0])}; p.on('response',h);
  await p.goto('https://unibolsas.store/produtos/'+slug,{waitUntil:'networkidle'}).catch(()=>{}); await p.waitForTimeout(800); p.off('response',h);
  const h1=await p.evaluate(()=>(document.querySelector('h1')||{}).innerText||''); log(`- /produtos/${slug}: H1="${h1.trim().slice(0,60)}" ${errs.length?'· erros: '+errs.join(', '):'· sem erros HTTP'}`);
 }
 await shot('Última página de produto aberta');
 log('\n## 7. Erros e observações técnicas');
 log(`### Erros de console (${consoleErr.length})\n`+(consoleErr.length?consoleErr.map(x=>'- `'+x.replace(/`/g,"'")+'`').join('\n'):'- nenhum'));
 log(`### Erros de página/JS (${pageErr.length})\n`+(pageErr.length?pageErr.map(x=>'- `'+x+'`').join('\n'):'- nenhum'));
 log(`### Requisições com falha / status ≥ 400 (${failed.length})\n`+(failed.length?[...new Set(failed)].map(x=>'- '+x).join('\n'):'- nenhuma'));
 fs.writeFileSync(`${OUT}/relatorio-${prof}.raw.md`,R.join('\n')+'\n');
 await b.close();
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
