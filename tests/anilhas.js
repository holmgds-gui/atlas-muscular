/* T75: semana na barra, corpo anotado (Hoje), carga montada com anilhas (Ao vivo) e semana em sete corpos (Progresso). kg e lb, 2D e 3D. */
const BASE=process.env.BASE||"http://localhost:8765/index.html";const OUT=require("path").join(__dirname,"out");require("fs").mkdirSync(OUT,{recursive:true});
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});const errs=[];let bad=0;const chk=(c,m)=>{if(!c){bad++;console.log(' FALHOU',m)}};
for(const [unit,fig] of [['kg','2d'],['lb','2d'],['kg','3d']]){const T=unit+' '+fig,ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'pt-BR',serviceWorkers:'block'});const p=await ctx.newPage();p.setDefaultTimeout(90000);
 p.on('pageerror',e=>errs.push(T+' '+e.message));p.on('response',r=>r.status()>=400&&errs.push(T+' '+r.status()+' '+r.url()));
 await p.addInitScript(([u,f])=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-login","1");if(!localStorage.getItem("atlas-conf"))localStorage.setItem("atlas-conf",JSON.stringify({fig:f,unit:u}))},[unit,fig]);
 await p.goto(BASE);await p.waitForTimeout(900);
 await p.evaluate(()=>{PERFIL.done=1;const F=id=>FAMS.find(x=>x.id===id),it=(id,n)=>{const f=F(id);return {name:vName(f,f.d),ref:mkRef(f,f.d),sets:n,reps:"8-12"}};
  plans=[{id:"pA",name:"Peito e costas",days:[todayIdx()],items:[it("supino",4),it("remcurv",4),it("elevlat",3)]}];workouts=[];
  const d=new Date(Date.now()-7*864e5),w=startPlan(plans[0],isoDate(d));w.items.forEach(x=>x.sets.forEach(s=>{s.r="9";s.kg="60"}));w.done=true;savePlans();saveW();setTab("treino")});
 // semana e corpo anotado
 await p.waitForSelector('.ab-st.ok');let s=await p.evaluate(()=>({hoje:getComputedStyle(document.querySelector('.wk.today small')).color===getComputedStyle(document.querySelector('.ab-x.on em')).color&&!document.querySelector('.wk.today .wkp').children.length,linhas:document.querySelectorAll('.ab-l path').length,rows:document.querySelectorAll('.ab-x').length,off:document.querySelectorAll('.ab-x.off').length,
   dentro:[...document.querySelectorAll('.ab-l circle')].every(c=>+c.getAttribute('cx')>150&&+c.getAttribute('cx')<390&&+c.getAttribute('cy')>0&&+c.getAttribute('cy')<document.querySelector('.ab-st').clientHeight),over:document.documentElement.scrollWidth-innerWidth}));
 console.log(T,'corpo',JSON.stringify(s));chk(s.hoje,'hoje em vermelho, sem silhueta');chk(s.rows===3&&s.linhas===2&&s.off===1,'frente: 2 linhas e 1 de costas');chk(s.dentro,'pontos no corpo');chk(s.over<=0,'estouro');
 await p.click('[data-abv]');await p.waitForSelector('.ab[data-side="b"] .ab-st.ok');s=await p.evaluate(()=>[...document.querySelectorAll('.ab-l circle')].map(c=>+c.getAttribute('cx')));chk(s.length===1&&s[0]>150,'costas: 1 linha '+s);
 await p.evaluate(()=>{hWeek=-1;renderTreino()});s=await p.evaluate(()=>document.querySelector('.wk.did .wkp img')?.getAttribute('src'));chk(s==='anilhas/x15.webp','11 séries = anilha 15, veio '+s);await p.evaluate(()=>{hWeek=0;renderTreino()});
 // ao vivo: 60 kg sugeridos; põe, tira, digita, salva
 await p.click('.ab [data-lv="start"]');await p.waitForSelector('#lvBar');const bar=async()=>{await p.waitForTimeout(750);return p.evaluate(()=>({kg:$("lvKg").value,ph:$("lvKg").placeholder,pl:[...document.querySelectorAll('#lvBar .b3p img')].map(i=>i.getAttribute('src').match(/(kg|lb)([\d_]+)/)[2]).join(),cap:$("lvCap").textContent,sav:liveW().items[live.i].sets[live.j].kg}))};
 s=await bar();console.log(T,'sugestão',JSON.stringify(s));chk(s.kg===''&&(unit==='kg'?s.pl==='20':s.pl.length>0),'sugestão na barra');
 await p.fill('#lvKg',unit==='kg'?'20':'45');s=await bar();chk(s.pl==='','só a barra');
 await p.click('[data-lv="plOn"][data-v="10"]');await p.click('[data-lv="plOn"][data-v="10"]');s=await bar();console.log(T,'10+10',JSON.stringify(s));chk(s.pl==='10,10'&&s.kg===(unit==='kg'?'60':'85'),'10+10 fica 10+10');chk(unit==='kg'?s.sav==='60':Math.abs(+s.sav-38.555)<.01,'salvo em kg '+s.sav);
 await p.click('[data-lv="plOn"][data-v="2.5"]');s=await bar();chk(s.pl==='10,10,2_5'&&s.kg===(unit==='kg'?'65':'90'),'mais 2,5');
 chk(await p.evaluate(()=>{const f=document.querySelector('#lvBar .b3s:last-child .b3w').getBoundingClientRect(),q=document.querySelector('#lvBar .b3s:last-child .b3p').getBoundingClientRect();return f.left>q.left+q.width*.35&&f.left<q.left+q.width*.7&&f.right>q.right}),'a barra sai pelo furo');await p.evaluate(()=>document.querySelector('#lvBar [data-j="0"]').click());s=await bar();chk(s.pl==='10,2_5'&&s.kg===(unit==='kg'?'45':'70'),'tirou uma de 10');
 await p.fill('#lvKg',unit==='kg'?'71':'71');s=await bar();chk(/não fecha/.test(s.cap),'resto avisado: '+s.cap);
 for(let i=0;i<14;i++)await p.evaluate(()=>document.querySelector('[data-lv="plOn"]').click());s=await bar();chk(s.pl.split(',').length<=14,'barra cheia');console.log(T,'cheia',s.kg);
 await p.fill('#lvKg',unit==='kg'?'82.5':'185');await p.click('[data-lv="rp"] >> nth=5');const r=await p.inputValue('#lvR');await p.click('[data-lv="setDone"]');s=await p.evaluate(()=>({s:liveW().items[0].sets[0],j:live.j}));console.log(T,'salva',JSON.stringify(s),r);chk(s.s.ok&&s.s.r===r&&s.j===1&&Math.abs(+s.s.kg-(unit==='kg'?82.5:83.915))<.01,'série salva');
 await p.evaluate(()=>{live.i=2;live.j=0;renderTreino()});chk(!await p.$('#lvBar'),'halter sem barra');await p.fill('#lvKg','10');await p.click('[data-lv="kg+"]');s=await p.inputValue('#lvKg');chk(s===(unit==='kg'?'12':'15'),'passo do halter '+s);
 // progresso
 await p.evaluate(()=>{const w=liveW();w.items.forEach(x=>x.sets.forEach(q=>{q.r="8";q.ok=true}));liveFinish(w);liveSum=null;pMode="week";setTab("prog")});
 chk(!await p.isVisible('.pb-w'),'sete corpos fechados por padrão');await p.click('.pb-d summary');
 await p.waitForFunction(()=>document.querySelectorAll('.pb-w i>*').length===7);s=await p.evaluate(()=>({n:document.querySelectorAll('.pb-n li').length,t:document.querySelector('.pb-w .today').classList.contains('none')}));chk(s.n>=3&&!s.t,'semana em corpos '+JSON.stringify(s));
 await p.click('.pb-w .today');s=await p.evaluate(()=>[pMode,pOff,document.querySelector('.pb-w [aria-pressed="true"]')?.className]);chk(s[0]==='day'&&s[1]===0,'abre o dia '+s);await p.click('.pb-w .today');chk(await p.evaluate(()=>pMode==='week'&&pOff===0),'volta para a semana');chk(await p.isVisible('.pb-w')&&await p.evaluate(()=>LS.get('atlas-pbdays',false)===true),'aberto fica guardado');
 // hoje já feito
 await p.evaluate(()=>{hView="reg";setTab("treino")});chk(await p.$('.ab [data-open]')&&await p.$('.wk.today .wkp img'),'feito: ver séries e anilha de hoje');
 await p.screenshot({path:`${OUT}/anilhas-${unit}-${fig}.png`});await ctx.close()}
console.log('errs',errs);console.log(bad||errs.length?'FALHOU '+(bad+errs.length):'ok');await b.close();process.exit(bad||errs.length?1:0)})();
