/* Atlas › seletor de modos (pedido do dono): uma faixa que se arrasta para o lado, na ordem Músculos → Exercícios →
   Grupos → Articulações → Cardio; setas ‹ › e pontinhos; o item do meio vira o modo. Celular, claro e escuro. */
const BASE=process.env.BASE||"http://localhost:8765/index.html";const OUT=require("path").join(__dirname,"out");require("fs").mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];let bad=0;
for(const th of ['dark','light']){const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:th,locale:'pt-BR'});
const p=await ctx.newPage();await p.addInitScript(()=>{try{localStorage.setItem("atlas-intro","1");{const c=JSON.parse(localStorage.getItem("atlas-conf")||"{}");if(!c.fig){c.fig="2d";localStorage.setItem("atlas-conf",JSON.stringify(c))}}}catch(e){}});p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE);await p.waitForTimeout(600);
const st=()=>p.evaluate(()=>{const a=document.getElementById('tab-atlas'),f=document.getElementById('fig').getBoundingClientRect(),cl=document.getElementById('clear').getBoundingClientRect(),ms=document.getElementById('modeSw').getBoundingClientRect();
  return {mode:curMode(),mid:(()=>{const t=document.getElementById('msTrack'),c=t.getBoundingClientRect(),x=c.left+c.width/2;return [...t.querySelectorAll('[data-mode]')].find(b=>{const r=b.getBoundingClientRect();return r.left<=x&&r.right>=x})?.dataset.mode})(),
  dot:[...document.querySelectorAll('#modeSw .ms-dots i')].findIndex(d=>d.classList.contains('on')),order:[...document.querySelectorAll('#msTrack [data-mode]')].map(b=>b.dataset.mode).join(','),
  hid:a.classList.contains('hid'),cov:a.classList.contains('covered'),figH:Math.round(f.height),figW:Math.round(f.width),clearW:Math.round(cl.width),msW:Math.round(ms.width)}});
let s=await st();console.log(th,'início',JSON.stringify(s));if(s.mode!=='mus'||s.mid!=='mus'||s.order!=='mus,ex,grp,art,cd'||!s.hid||s.cov||s.clearW!==0||s.msW===0)bad++;
const musSize={w:s.figW,h:s.figH};
const chkSize=(tag,x)=>{if(!x.hid||x.cov||x.clearW!==0||x.msW===0||Math.abs(x.figW-musSize.w)>2||Math.abs(x.figH-musSize.h)>2){console.log(' erro tamanho/hid em '+tag,JSON.stringify(x));bad++}};
await p.screenshot({path:`${OUT}/modos-${th}-0.png`,clip:{x:0,y:60,width:390,height:150}});
// swipe: scroll the strip one item to the right, as a finger would (all modes open with the figure alone)
for(const want of ['ex','grp','art']){await p.evaluate(()=>{const t=document.getElementById('msTrack'),b=t.querySelector('[aria-pressed="true"]');t.scrollBy({left:b.offsetWidth,behavior:'auto'})});await p.waitForTimeout(want==='ex'?1500:700);
  s=await st();console.log(' arrastou →',JSON.stringify(s));if(s.mode!==want||s.mid!==want)bad++;chkSize(want,s)}
await p.screenshot({path:`${OUT}/modos-${th}-art.png`,clip:{x:0,y:60,width:390,height:150}});
await p.tap('#modeSw [data-step="-1"]');await p.waitForTimeout(700);s=await st();console.log(' seta ‹',JSON.stringify(s));if(s.mode!=='grp'||s.mid!=='grp')bad++;chkSize('seta<grp',s);
await p.tap('#modeSw [data-step="1"]');await p.waitForTimeout(700);s=await st();console.log(' seta ›',JSON.stringify(s));if(s.mode!=='art'||s.mid!=='art')bad++;chkSize('seta>art',s);
// last one: Cardio opens with the figure alone and the strip visible; arrow › wraps out to Músculos without opening the sheet
await p.evaluate(()=>{const t=document.getElementById('msTrack'),b=t.querySelector('[aria-pressed="true"]');t.scrollBy({left:b.offsetWidth,behavior:'auto'})});await p.waitForTimeout(700);
s=await st();console.log(' arrastou → cardio',s.mode);if(s.mode!=='cd')bad++;chkSize('cd',s);
await p.tap('#modeSw [data-step="1"]');await p.waitForTimeout(700);s=await st();console.log(' seta › do cardio',JSON.stringify(s));if(s.mode!=='mus'||s.mid!=='mus')bad++;
// changed elsewhere (tap on the figure) → strip follows; ✕ goes back
await p.evaluate(()=>{setMode('grp')});await p.waitForTimeout(700);await p.evaluate(()=>selectMuscle('biceps_longa'));await p.waitForTimeout(300);await p.tap('#clear');await p.waitForTimeout(800);
s=await st();console.log(' depois de um músculo',JSON.stringify(s));if(s.mode!=='mus'||s.mid!=='mus')bad++;
// ring (owner: "ciclo infinito"): ‹ on Músculos goes to Cardio; raising the sheet shows ✕ which goes back to Músculos
await p.tap('#modeSw [data-step="-1"]');await p.waitForTimeout(700);s=await st();console.log(' ‹ no começo',s.mode);if(s.mode!=='cd')bad++;chkSize('cd-ring',s);
await p.tap('#pGrab');await p.waitForTimeout(500);await p.tap('#pGrab');await p.waitForTimeout(500);
s=await st();console.log(' cardio folhinha subiu',JSON.stringify(s));if(s.hid||!s.cov||s.clearW===0)bad++;
await p.tap('#clear');await p.waitForTimeout(800);s=await st();console.log(' ✕ do cardio',JSON.stringify(s));if(s.mode!=='mus'||s.mid!=='mus')bad++;
// pulling the strip past its start goes to Cardio; pulling past Cardio's end wraps back to Músculos without opening the sheet
await p.evaluate(()=>{const t=document.getElementById('msTrack'),r=t.getBoundingClientRect(),y=r.top+r.height/2,T=x=>new Touch({identifier:1,target:t,clientX:x,clientY:y});t.scrollLeft=0;
  t.dispatchEvent(new TouchEvent('touchstart',{touches:[T(150)],changedTouches:[T(150)],bubbles:true}));t.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[T(260)],bubbles:true}))});
await p.waitForTimeout(700);s=await st();console.log(' puxou para trás no começo',s.mode);if(s.mode!=='cd')bad++;
await p.evaluate(()=>{const t=document.getElementById('msTrack'),r=t.getBoundingClientRect(),y=r.top+r.height/2,T=x=>new Touch({identifier:1,target:t,clientX:x,clientY:y});t.scrollLeft=t.scrollWidth-t.clientWidth;
  t.dispatchEvent(new TouchEvent('touchstart',{touches:[T(260)],changedTouches:[T(260)],bubbles:true}));t.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[T(150)],bubbles:true}))});
await p.waitForTimeout(700);s=await st();console.log(' puxou para frente no cardio',JSON.stringify(s));if(s.mode!=='mus'||s.mid!=='mus')bad++;
await ctx.close()}
console.log('errs',errs);console.log(bad?'FALHOU '+bad:'OK');await b.close();process.exit(bad||errs.length?1:0)})();
