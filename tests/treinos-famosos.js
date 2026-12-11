/* Treinos dos famosos: cada exercício existe e cada variação é válida; filtros de tipo/fonte; marca no canto;
   "Adicionar o programa todo"; textos traduzidos (pt, en, es). */
const BASE=process.env.BASE||"http://localhost:8765/index.html";const OUT=require("path").join(__dirname,"out");require("fs").mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];let bad=0;
for(const [loc,theme] of [['pt-BR','light'],['en-US','dark'],['es-ES','light']]){
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:loc,colorScheme:theme,timezoneId:'America/Sao_Paulo'});
const p=await ctx.newPage();await p.addInitScript(()=>{try{localStorage.setItem("atlas-intro","1");{const c=JSON.parse(localStorage.getItem("atlas-conf")||"{}");if(!c.fig){c.fig="2d";localStorage.setItem("atlas-conf",JSON.stringify(c))}}}catch(e){}});p.on('pageerror',e=>errs.push(loc+' '+e.message));
await p.goto(BASE);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(500);
if(loc==='pt-BR'){const r=await p.evaluate(()=>{const out=[];let n=0;
  for(const w of RT.filter(w=>w.pg)){n++;for(const [id,ov] of w.it){const f=FAMBY[id];if(!f){out.push(w.id+': família '+id);continue}
    for(const [k,v] of Object.entries(ov)){const ax=f.ax.find(a=>a[0]===k);if(!ax)out.push(w.id+' '+id+': eixo '+k);else if(!ax[3].some(o=>o.k===v))out.push(w.id+' '+id+': '+k+'='+v)}}
    const it=rtItems(w);if(it.some(x=>!exInfo(x.name,x.ref)))out.push(w.id+': exInfo');}
  return {n,progs:RF_P.length,b:RT.filter(w=>w.pg&&w.lv==="b").length,a:RT.filter(w=>w.pg&&w.lv==="a").length,out}});
  const cov=await p.evaluate(()=>RT_GORD.filter(g=>BASIC[g]).flatMap(g=>["b","a"].filter(l=>!RT.some(w=>w.lv===l&&rtTrains(w,g))).map(l=>g+' '+l)));
  console.log('músculos sem treino',cov);if(cov.length)bad++;
  const nm=await p.evaluate(()=>{const t=JSON.stringify(RF_P.map(p=>[p.n,p.d,p.w.map(w=>w[2])]));return ["Arnold","Nippard","Cbum","Olympia","Reddit","Platz","Heath","Coleman","Cutler","Yates","Mentzer","Zane","Reeves","Rippetoe","StrongLifts","Greyskull","GZCL","PHUL","PHAT","Wendler","Texas","Madcow","Heavy Duty","Blood","Strong Curves","Golden Six","Bailey","Gillon","Mattos","Contreras"].filter(x=>t.includes(x))});
  console.log('nomes de pessoas/marcas',nm);if(nm.length)bad++;
  console.log('famosos',r.n,'programas',r.progs,'iniciante',r.b,'avançado',r.a);if(r.out.length){bad++;console.log('PROBLEMAS',r.out)}}
await p.evaluate(()=>setTab('ficha'));await p.tap('[data-fv="prontos"]');await p.waitForTimeout(200);
await p.evaluate(()=>{rtSrc='fam';renderFicha()});await p.waitForTimeout(200);
const c=await p.evaluate(()=>({sec:document.querySelectorAll('.rt-pg').length,app:document.querySelectorAll('.rt-sp:not(.rt-pg)').length,grp:[...document.querySelectorAll('.rt-grp>summary b')].map(x=>x.textContent)}));
console.log(loc,'b fam',c);if(c.app||!c.sec)bad++;
await p.screenshot({path:`${OUT}/${loc}-fam-0.png`});
await p.tap('[data-rt="filters"]');await p.waitForSelector('[data-g="lv:a"]');await p.tap('[data-g="lv:a"]');await p.tap('[data-g="done"]');await p.waitForTimeout(200);
for(const tp of ["fb","ul","ppl","iso","spl"]){await p.evaluate(tp=>{rtTp=tp;renderFicha()},tp);await p.waitForTimeout(100);
  const r=await p.evaluate(tp=>({n:document.querySelectorAll('.rt-wh').length,ok:[...document.querySelectorAll('.rt-wh')].every(b=>RT.find(w=>w.id===b.dataset.id).sp===tp)}),tp);
  console.log(loc,'a',tp,r);if(!r.ok||!r.n)bad++}
await p.evaluate(()=>{rtTp='spl';renderFicha()});await p.waitForTimeout(100);
await p.evaluate(()=>document.querySelector('.rt-wh').click());await p.waitForTimeout(300);
await p.screenshot({path:`${OUT}/${loc}-fam-1-aberto.png`});
await p.evaluate(()=>{rtTp='';renderFicha()});await p.waitForTimeout(100);
await p.evaluate(()=>document.querySelector('[data-rt="prog"][data-pg="phul"]').click());await p.waitForTimeout(200);
const pl=await p.evaluate(()=>plans.map(x=>x.name+' ['+x.days+'] '+x.items.length));console.log(loc,'prog',pl);if(pl.length!==4)bad++;
await p.evaluate(()=>{document.querySelector('[data-id="f_g6_0"]')||0});
// Portuguese left in en/es
if(loc!=='pt-BR'){const pt=await p.evaluate(()=>{const W=["exercícios","séries","Adicionar","Treinos dos famosos","Pernas","Costas","Peito","Ombros","Braços"," e "];const t=document.getElementById('fichaBody').innerText;return W.filter(w=>t.includes(w))});console.log(loc,'pt words',pt)}
await ctx.close()}
console.log('errs',errs);console.log(bad?'FALHOU '+bad:'OK');await b.close();process.exit(bad||errs.length?1:0)})();
