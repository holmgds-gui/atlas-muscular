/* T77 — movimento: o botão afunda na hora; o que o dedo solta continua de onde está (cartão, janela, página, aba, semana) */
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});let bad=0;const chk=(c,t)=>{console.log((c?'ok ':'FALHOU ')+t);if(!c)bad++};
const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'pt-BR',serviceWorkers:'block'}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-login","1");localStorage.setItem("atlas-conf",JSON.stringify({fig:"2d"}))});
await p.goto(process.env.BASE||'http://localhost:8080/index.html');await p.waitForTimeout(1500);
await p.evaluate(()=>{document.getElementById('onboard').hidden=true;plans=[{id:"t1",name:"Teste",days:[],items:["Supino reto","Rosca direta","Agachamento","Remada"].map(n=>({name:n,sets:3,reps:"10"}))}];savePlans();openPlan="t1";setTab('ficha');renderFicha()});await p.waitForTimeout(900);
const cdp=await c.newCDPSession(p),T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
const drag=async(x0,y0,x1,y1,n=8,hold=0)=>{await T('touchStart',x0,y0);for(let i=1;i<=n;i++){await T('touchMove',x0+(x1-x0)*i/n,y0+(y1-y0)*i/n);await p.waitForTimeout(14)}if(hold)await p.waitForTimeout(hold)};
/* grava a posição a cada quadro */
const rec=(expr,ms=800)=>p.evaluate(([expr,ms])=>{window._rec=new Promise(ok=>{const f=new Function('return '+expr),R=[],t0=performance.now();const g=()=>{let v=null;try{v=f()}catch(e){}R.push(v);performance.now()-t0<ms?requestAnimationFrame(g):ok(R)};g()})},[expr,ms]);
const got=async()=>(await p.evaluate(()=>window._rec)).filter(v=>v!=null);
const smooth=(R,from,to,n)=>{const between=R.filter(v=>v>Math.min(from,to)+2&&v<Math.max(from,to)-2);chk(Math.abs(R[0]-from)<Math.abs(to-from)*.75+6&&between.length>=2&&Math.abs(R[R.length-1]-to)<2,n+' desliza ('+[R[0],R[2],R[5],R[R.length-1]].map(Math.round)+')')};
/* mola */
const sp=await p.evaluate(()=>{const g=(d,v,f)=>{const S=spring(d,v,f),m=S.css.match(/linear\((.*)\)/);return {ms:S.ms,max:Math.max(...m[1].split(',').map(Number))}};return {tap:g(200,0),fling:g(200,2),flat:g(200,3,true)}});
chk(sp.tap.max<=1&&sp.flat.max<=1&&sp.fling.max>1.01&&sp.fling.max<1.4&&sp.tap.ms<620,'mola: toque não quica, arremesso passa um pouco '+JSON.stringify(sp));
/* aperto */
await cdp.send('DOM.enable');await cdp.send('CSS.enable');const {root}=await cdp.send('DOM.getDocument',{depth:0});
for(const s of ['#fichaBody .btn.primary','.btabs [data-tab="treino"]','#gearBtn']){const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:s});await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:['active']});await p.waitForTimeout(250);
  const r=await p.evaluate(s=>{const c=getComputedStyle(document.querySelector(s));return [c.transitionDuration.split(',')[0],c.transform]},s);chk(r[0]==='0.1s'&&/0\.97/.test(r[1]),'aperto rápido '+s+' '+r);await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:[]})}
/* cartão do treino */
const h=await p.evaluate(()=>{const e=document.querySelector('.fi-drag');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),a=[...document.querySelectorAll('.fi')].map(x=>x.getBoundingClientRect().top);return{x:r.x+r.width/2,y:r.y+r.height/2,st:a[1]-a[0]}});
await drag(h.x,h.y,h.x,h.y+h.st*1.35,8,130);const topo=await p.evaluate(()=>document.querySelector('.fi-lift').getBoundingClientRect().top);
await rec(`[...document.querySelectorAll('.fi')].find(x=>/Supino/.test(x.innerText))?.getBoundingClientRect().top`);await T('touchEnd');let R=await got();
chk(await p.evaluate(()=>plans[0].items[1].name==='Supino reto'),'ordem salva');smooth(R,topo,R[R.length-1],'cartão solto');
/* página ao lado: solta no meio, volta, e o dedo pega de novo no caminho */
await drag(300,420,230,420,6,130);await rec(`new DOMMatrix(getComputedStyle($('tab-ficha')).transform).m41`,700);await T('touchEnd');R=await got();smooth(R,R[0],0,'página volta');
await drag(300,420,210,420,6,130);await T('touchEnd');await p.waitForTimeout(40);await T('touchStart',300,420);const m0=await p.evaluate(()=>new DOMMatrix(getComputedStyle($('tab-ficha')).transform).m41);await T('touchMove',298,420);await p.waitForTimeout(250);
const m1=await p.evaluate(()=>new DOMMatrix(getComputedStyle($('tab-ficha')).transform).m41);chk(m0<-2&&Math.abs(m1-m0)<4,'página pega no meio da volta '+[m0,m1].map(Math.round));await T('touchEnd');await p.waitForTimeout(700);
chk(await p.evaluate(()=>!document.querySelector('.sw-clone')&&!$('tab-ficha').style.transform&&fView==='meus'),'página limpa depois');
await drag(320,420,90,420,5);await T('touchEnd');await p.waitForTimeout(600);chk(await p.evaluate(()=>fView==='prontos'&&!document.querySelector('.sw-clone')),'arremesso troca de página');
await p.evaluate(()=>{fView='meus';setTab('atlas');setTab('ficha')});await p.waitForTimeout(500);
/* janela de baixo */
const abre=()=>p.evaluate(()=>{openPicker?openPicker(()=>{}):0}).catch(()=>{});
const tem=await p.evaluate(()=>{const b=document.querySelector('#tab-ficha .help');b.click();return !!document.querySelector('.modal:not([hidden]) .sheet')});chk(tem,'janela abre');
await p.waitForTimeout(90);const S=`new DOMMatrix(getComputedStyle(document.querySelector('.modal:not([hidden]) .sheet')).transform).m42`;const ab=await p.evaluate(S);chk(ab>5,'janela sobe deslizando '+Math.round(ab));await p.waitForTimeout(600);
const g=await p.evaluate(()=>{const r=document.querySelector('.modal:not([hidden]) .sh-grab').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
await drag(g.x,g.y,g.x,g.y+70,6,130);await rec(S);await T('touchEnd');R=await got();smooth(R,70,0,'janela volta');chk(Math.min(...R)>=-.6,'janela não passa do lugar');
await drag(g.x,g.y,g.x,g.y+60,3);await T('touchEnd');await p.waitForTimeout(450);chk(await p.evaluate(()=>!document.querySelector('.modal:not([hidden]),.modal.closing')),'puxão rápido fecha a janela');
/* barra de baixo: a pílula para embaixo do dedo e desliza até a aba */
const bt=await p.evaluate(()=>['ficha','treino'].map(t=>{const r=document.querySelector(`.btabs [data-tab="${t}"]`).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}}));
await drag(bt[0].x,bt[0].y,bt[0].x+(bt[1].x-bt[0].x)*.72,bt[0].y,6,130);await rec(`new DOMMatrix(getComputedStyle(document.querySelector('.btabs-th')).transform).m41`);await T('touchEnd');R=await got();
smooth(R,R[0],await p.evaluate(()=>document.querySelector('.btabs [data-tab="treino"]').offsetLeft),'pílula da barra');chk(await p.evaluate(()=>tab==='treino'),'aba trocada');
/* semana */
const w=await p.evaluate(()=>{hView="reg";renderTreino();const e=document.querySelector('.wkgrid');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width*.6,y:r.y+r.height*.4}});await p.waitForTimeout(900);
await drag(w.x,w.y,w.x+60,w.y,6,130);await rec(`new DOMMatrix(getComputedStyle(document.querySelector('.wkgrid')).transform).m41`);await T('touchEnd');R=await got();smooth(R,60,0,'semana volta');
/* Como fazer: a folha estica no fim, desliza até o nível e a página sai pelo lado */
await p.evaluate(()=>openHowPage(FAMBY[parseRef('supino').f.id],{}));await p.waitForTimeout(900);
const q=await p.evaluate(()=>{const r=$('hpGrab').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
await drag(q.x,q.y,q.x,q.y-230,8,130);await rec(`$('hpSh').getBoundingClientRect().top`);await T('touchEnd');R=await got();await p.waitForTimeout(700);const fim=await p.evaluate(()=>$('hpSh').getBoundingClientRect().top);chk(fim<R[0]-20&&fim>150,'folha do Como fazer assenta no nível '+Math.round(fim));chk(await p.evaluate(()=>hpLv===2)&&!R.some((v,i)=>i&&v>R[i-1]+3),'folha no nível alto, sem pular para trás');
const sai=await p.evaluate(()=>{closeHowPage();const e=$('howPg');void getComputedStyle(e).transform;const a=e.getAnimations().find(a=>a.transitionProperty==='transform');if(!a)return -1;a.pause();a.currentTime=60;const x=e.getBoundingClientRect().left;a.play();return x});chk(sai>20&&sai<390,'Como fazer sai deslizando '+Math.round(sai));await p.waitForTimeout(900);chk(await p.evaluate(()=>getComputedStyle($('howPg')).display==='none'),'Como fazer some no fim');
/* painel do Atlas puxado pelo menu: a lista já vem junto, o menu não passa por cima do boneco e o painel não cai de volta */
await p.evaluate(()=>{setTab('atlas');sheetHid=true;listOpen=false;render()});await p.waitForTimeout(700);
const pg=await p.evaluate(()=>{const r=document.querySelector('.btabs').getBoundingClientRect();return{y:r.top+12,topo:r.top}});await T('touchStart',250,pg.y);let voa=0,vazio=0;
for(let i=1;i<=24;i++){await T('touchMove',250,pg.y-i*24);await p.waitForTimeout(12);const q=await p.evaluate(()=>{const b=document.querySelector('.btabs'),r=b.getBoundingClientRect();return{t:r.top,o:+getComputedStyle(b).opacity,b:$('body').offsetHeight}});if(i>1&&!q.b)vazio++;if(q.o>.05&&q.t>40&&q.t<pg.topo-20)voa++}
chk(!vazio,'painel puxado já mostra a lista');chk(!voa,'menu não voa por cima do boneco');await T('touchEnd');await p.waitForTimeout(700);
chk(await p.evaluate(()=>listOpen&&$('tab-atlas').classList.contains('covered')&&document.documentElement.classList.contains('nav-up')&&getComputedStyle(document.querySelector('.btabs')).opacity==='1'),'puxar até o alto abre a lista, menu no topo');
/* sem animação: nada desliza */
await p.evaluate(()=>{CONF.noanim=true;applyConf()});chk(await p.evaluate(()=>spring(200,2).ms===0),'Reduzir animações desliga a mola');
console.log('errs',JSON.stringify(errs));if(errs.length)bad++;await b.close();console.log(bad?'FALHAS '+bad:'ok');process.exit(bad?1:0)})().catch(e=>{console.log(e);process.exit(1)});
