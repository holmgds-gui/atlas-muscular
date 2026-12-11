/* Treinos prontos: filtro por músculo (Costas), salvar, semana toda e Treinar agora (pt, es, en). */
const BASE=process.env.BASE||"http://localhost:8765/index.html";const OUT=require("path").join(__dirname,"out");require("fs").mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];
for(const [loc,theme] of [['pt-BR','light'],['es-ES','dark'],['en-US','light']]){
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:loc,colorScheme:theme,timezoneId:'America/Sao_Paulo'});
const p=await ctx.newPage();await p.addInitScript(()=>{try{localStorage.setItem("atlas-intro","1");{const c=JSON.parse(localStorage.getItem("atlas-conf")||"{}");if(!c.fig){c.fig="2d";localStorage.setItem("atlas-conf",JSON.stringify(c))}}}catch(e){}});p.on('pageerror',e=>errs.push(loc+' '+e.message));
await p.goto(BASE);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(500);
await p.evaluate(()=>setTab('ficha'));await p.waitForTimeout(200);
await p.screenshot({path:`${OUT}/${loc}-0-meus.png`});
await p.tap('[data-fv="prontos"]');await p.waitForTimeout(200);await p.evaluate(()=>{rtSrc='app';renderFicha()});await p.waitForTimeout(100);
await p.screenshot({path:`${OUT}/${loc}-1-prontos.png`});
// quiz atual (5 perguntas: data-rtq + data-rtqi) + casos de combinação
await p.click('[data-rtq="w:acad"]');await p.click('[data-rtq="t:60"]');await p.click('[data-rtq="d:3"]');await p.click('[data-rtq="l:b"]');await p.click('[data-rtq="g:h"]');await p.waitForTimeout(200);
const qz5=await p.evaluate(()=>({h4:(document.querySelector('.rt-res h4')||{}).textContent,alts:document.querySelectorAll('[data-rtqi]').length,open:document.querySelector('.rt-qd')?.open}));
console.log(loc,'quiz5',qz5);if(!qz5.h4||qz5.alts<1)errs.push(loc+' quiz 5 perguntas');
if(qz5.alts>1){await p.click('[data-rtqi="1"]');await p.waitForTimeout(100);const h4b=await p.evaluate(()=>(document.querySelector('.rt-res h4')||{}).textContent);if(!h4b||h4b===qz5.h4)errs.push(loc+' rtqi não trocou opção')}
const qz=await p.evaluate(()=>{const o=[];for(const [d,g] of [[3,"h"],[2,"f"],[4,"g"],[3,"r"],[5,"h"]]){rtQ={w:"acad",t:60,d,l:"b",g};rtQi=0;renderFicha();o.push(d+g+': '+(document.querySelector('.rt-res h4')||{}).textContent+' / '+document.querySelectorAll('.rt-wk li').length+' dias')}return o});
console.log(loc,'quiz',qz);if(qz.some(x=>x.includes('undefined'))||!qz[4].includes('5 dias'))errs.push(loc+' quiz sem resultado');
// T38: cartão "O que dizem os estudos" (fechado por padrão, lembra estado, abre divisão)
const st0=await p.evaluate(()=>{const d=document.querySelector('.rt-st[data-rk="studies"]');return d?{open:d.open,rows:d.querySelectorAll('[data-rt="gosp"]').length}:null});
if(!st0||st0.open||st0.rows!==4)errs.push(loc+' studies fechado');
await p.click('.rt-st[data-rk="studies"]>summary');await p.waitForTimeout(100);
const st1=await p.evaluate(()=>{renderFicha();return document.querySelector('.rt-st[data-rk="studies"]')?.open});
if(!st1)errs.push(loc+' studies não lembrou aberto');
await p.click('[data-rt="gosp"][data-sp="ulppl"]');await p.waitForTimeout(150);
const ulp=await p.evaluate(()=>({open:document.querySelector('.rt-sp[data-rk="sp:ulppl"]')?.open,ws:document.querySelectorAll('.rt-sp[data-rk="sp:ulppl"] .rt-wh').length}));
if(!ulp.open||ulp.ws!==5)errs.push(loc+' gosp ulppl '+JSON.stringify(ulp));
await p.evaluate(()=>{rtDO.clear();renderFicha()});
const n0=await p.evaluate(()=>{rtQ={w:"acad",t:60,d:3,l:"b",g:"h"};renderFicha();const n=plans.length;document.querySelector('.rt-res [data-rt="week"],.rt-res [data-rt="prog"]').click();return plans.length-n});
console.log(loc,'quiz semana +',n0);if(n0<2)errs.push(loc+' quiz semana');
await p.evaluate(()=>{plans.length=0;savePlans();rtQ={};rtQc=0;renderFicha()});
// filter costas
await p.evaluate(()=>{rtMus='costas';renderFicha()});await p.waitForTimeout(200);
const list=await p.evaluate(()=>[...document.querySelectorAll('.rt-sp')].map(s=>s.querySelector('summary b').textContent+': '+[...s.querySelectorAll('.rt-wh b')].map(x=>x.textContent).join(', ')));
console.log(loc,'b costas',list);
await p.screenshot({path:`${OUT}/${loc}-2-costas.png`});
await p.tap('[data-rt="filters"]');await p.waitForSelector('[data-g="lv:a"]');
await p.tap('[data-g="lv:a"]');await p.tap('[data-g="done"]');await p.waitForTimeout(200);
console.log(loc,'a costas',await p.evaluate(()=>[...document.querySelectorAll('.rt-sp')].map(s=>s.querySelector('summary b').textContent+': '+[...s.querySelectorAll('.rt-wh b')].map(x=>x.textContent).join(', '))));
// open the iso back workout
await p.evaluate(()=>{const b=[...document.querySelectorAll('.rt-wh')].pop();b.click()});await p.waitForTimeout(400);
await p.screenshot({path:`${OUT}/${loc}-3-aberto.png`});
await p.evaluate(()=>document.querySelector('.rt-w.open [data-rt="save"]').click());await p.waitForTimeout(200);
console.log(loc,'saved plans',await p.evaluate(()=>plans.map(x=>x.name+' ('+x.items.length+')')));
// filter all, add week ul advanced
await p.evaluate(()=>{rtMus=null;renderFicha()});await p.waitForTimeout(200);
await p.evaluate(()=>document.querySelector('[data-rt="week"][data-sp="ul"]').click());await p.waitForTimeout(200);
console.log(loc,'after week',await p.evaluate(()=>plans.map(x=>x.name+' '+x.days.join()).join(' | ')));
// train now
await p.evaluate(()=>{document.querySelector('.rt-wh').click()});await p.waitForTimeout(200);
await p.evaluate(()=>document.querySelector('.rt-w.open [data-rt="live"]').click());await p.waitForTimeout(400);
console.log(loc,'live',await p.evaluate(()=>[tab,hView,liveW()&&liveW().title,liveW()&&liveW().items.length]));
await ctx.close()}
console.log('errs',errs);await b.close();process.exit(errs.length?1:0)})();
