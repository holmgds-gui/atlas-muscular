/* Hoje (registro): segurar um cartão de exercício e arrastar muda a ordem (pedido do dono na 1.22, no lugar de ↑ ↓).
   Também confere a faixa das séries e o "Ver no boneco" vermelho sem contorno. Usa o mouse (o Playwright não arrasta com toque). */
const BASE=process.env.BASE||"http://localhost:8765/index.html";const OUT=require("path").join(__dirname,"out");require("fs").mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];let bad=0;
for(const th of ['dark','light']){const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:th,locale:'pt-BR',timezoneId:'America/Sao_Paulo'});
const p=await ctx.newPage();await p.addInitScript(()=>{try{localStorage.setItem("atlas-intro","1");const c=JSON.parse(localStorage.getItem("atlas-conf")||"{}");c.fig="2d";localStorage.setItem("atlas-conf",JSON.stringify(c))}catch(e){}});p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE);await p.waitForTimeout(600);
await p.evaluate(()=>{const nw=startPlan(null);nw.title="Teste";
  ["supino","remcurv","puxada"].forEach(id=>{const f=FAMS.find(x=>x.id===id);nw.items.push(mkItem(vName(f,f.d),3,"8-12",mkRef(f,f.d)))});
  /* one exercise whose chosen variation has no movement, to see "Ver no boneco" */
  const nm=FAMS.flatMap(f=>[f]).find(f=>!movOf(f,f.d));if(nm)nw.items.push(mkItem(vName(nm,nm.d),3,"8-12",mkRef(nm,nm.d)));
  saveW();setTab("treino");openW=nw.id;renderTreino()});
await p.waitForTimeout(400);
const order=()=>p.evaluate(()=>curW().items.map(i=>i.name.split(" · ")[0]));
if(await p.$('#treinoBody [data-act="up"],#treinoBody [data-act="down"]')){console.log('ainda tem ↑ ↓');bad++}
if((await p.$$('#treinoBody .sets.rg .rg-set')).length<9){console.log('faixa das séries');bad++}
const pg=await p.evaluate(()=>{const b=document.querySelector('#treinoBody .how-pg:not(.mv)');if(!b)return null;const s=getComputedStyle(b);return {bc:s.borderTopColor,c:s.color,acc:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()}});
console.log(th,'ver no boneco',JSON.stringify(pg));if(pg&&!/rgba\(0, 0, 0, 0\)|transparent/.test(pg.bc)){console.log('ainda tem contorno');bad++}
const o0=await order();console.log(th,o0.join(' | '));
const C=async k=>(await p.$$('#treinoBody .rg-card'))[k];
const head=async k=>{const c=await C(k);await c.scrollIntoViewIfNeeded();const h=await c.$('.wx-n');return h.boundingBox()};
// a quick tap-drag (no hold) does nothing: it is a scroll
let a=await head(0);await p.mouse.move(a.x+20,a.y+a.height/2);await p.mouse.down();await p.mouse.move(a.x+20,a.y+200,{steps:6});await p.mouse.up();await p.waitForTimeout(300);
if((await order()).join()!==o0.join()){console.log('mexeu sem segurar');bad++}
// hold the 1st, drag it below the 2nd
a=await head(0);
await p.mouse.move(a.x+20,a.y+a.height/2);await p.mouse.down();await p.waitForTimeout(450);
const lifted=await p.evaluate(()=>!!document.querySelector('.rg-card.rg-lift'));if(!lifted){console.log('não levantou');bad++}
// while carried the cards fold to their title: go just past the middle of the 2nd one
const c1=await (await C(1)).boundingBox(),c0=await (await C(0)).boundingBox();await p.screenshot({path:`${OUT}/reordenar-hoje-${th}-levantou.png`});
await p.mouse.move(a.x+20,a.y+a.height/2+(c1.y+c1.height/2-(c0.y+c0.height/2))+12,{steps:14});await p.waitForTimeout(250);
await p.screenshot({path:`${OUT}/reordenar-hoje-${th}-arrastando.png`});
await p.mouse.up();await p.waitForTimeout(400);
let o=await order();console.log(' ',o.join(' | '));if(o[1]!==o0[0]||o[0]!==o0[1]){console.log('ordem errada');bad++}
const saved=await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem("atlas-workouts")||"[]").find(x=>x.id===openW);return w&&w.items.map(i=>i.name.split(" · ")[0])});
if(!saved||saved.join()!==o.join()){console.log('não salvou',saved);bad++}
// hold still and let go: nothing changes
a=await head(2);await p.mouse.move(a.x+20,a.y+a.height/2);await p.mouse.down();await p.waitForTimeout(450);await p.mouse.up();await p.waitForTimeout(300);
await p.evaluate(()=>window.ctxClose&&ctxClose());
if((await order()).join()!==o.join()){console.log('mudou ao só segurar');bad++}
await p.screenshot({path:`${OUT}/reordenar-hoje-${th}-depois.png`});
await ctx.close()}
console.log('errs',errs);console.log(bad?'FALHOU '+bad:'OK');await b.close();process.exit(bad||errs.length?1:0)})();
