/* Arrasto lateral fluido em tudo que é lado a lado (T20): .seg (peteleco e arrasto lento), Sua semana (.wkgrid),
   #chips / #pchips (rolagem sem trocar página + centralizar ao escolher), e proteções (.cint, .lv-rsel, .lv-sets, .dpick). */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require('playwright');

(async()=>{
  const b=await chromium.launch();
  const errs=[];let bad=0;
  const chk=(ok,msg)=>{if(!ok){console.log(' FALHOU:',msg);bad++}};

  for(const th of ['dark','light']){
    const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:th,locale:'pt-BR'});
    const p=await ctx.newPage();
    await p.addInitScript(()=>{
      try{
        localStorage.setItem("atlas-intro","1");
        localStorage.setItem("atlas-login","1");
        const c=JSON.parse(localStorage.getItem("atlas-conf")||"{}");
        if(!c.fig){c.fig="2d";localStorage.setItem("atlas-conf",JSON.stringify(c))}
      }catch(e){}
    });
    p.on('pageerror',e=>errs.push(th+': '+e.message));
    await p.goto(BASE);
    await p.waitForTimeout(500);

    // Helper: dispatch touch swipe with step timing so fast flick vs slow drag are distinguishable
    const swipe=async(sel,dx,{steps=3,stepMs=16,holdMs=0}={})=>{
      await p.evaluate(async([sel,dx,steps,stepMs,holdMs])=>{
        const el=document.querySelector(sel);if(!el)throw new Error('Sem elemento '+sel);
        const r=el.getBoundingClientRect(),x0=r.left+r.width/2,y0=r.top+r.height/2;
        const T=(t,x)=>new Touch({identifier:1,target:t,clientX:x,clientY:y0});
        el.dispatchEvent(new TouchEvent('touchstart',{touches:[T(el,x0)],changedTouches:[T(el,x0)],bubbles:true,cancelable:true}));
        for(let i=1;i<=steps;i++){
          if(stepMs>0)await new Promise(res=>setTimeout(res,stepMs));
          const x=x0+dx*(i/steps);
          el.dispatchEvent(new TouchEvent('touchmove',{touches:[T(el,x)],changedTouches:[T(el,x)],bubbles:true,cancelable:true}));
        }
        if(holdMs>0)await new Promise(res=>setTimeout(res,holdMs));
        const xf=x0+dx;
        el.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[T(el,xf)],bubbles:true,cancelable:true}));
      },[sel,dx,steps,stepMs,holdMs]);
    };

    // 1. .seg: medir tempo/curva de transição da .seg-th e testar peteleco curto vs arrasto lento < metade
    await p.evaluate(()=>{setMode('cd');sheetMove('up');sheetMove('up')});
    await p.waitForTimeout(400);
    const segStyle=await p.evaluate(()=>{
      const th=document.querySelector('#body .seg .seg-th');
      const cs=getComputedStyle(th);
      return {dur:cs.transitionDuration,fn:cs.transitionTimingFunction,cdInt};
    });
    // Medir tempo real do deslize da .seg-th (transitionstart → transitionend) ao trocar de opção
    const segRealMs=await p.evaluate(()=>new Promise(res=>{
      const g=document.querySelector('#body .seg[aria-label="Intensidade"]');
      const b=g.querySelector('[data-cdi="f"]');
      let t0=0;
      const obs=new MutationObserver(()=>{
        const th=document.querySelector('#body .seg[aria-label="Intensidade"] .seg-th');
        if(!th||th._m)return;th._m=1;
        th.addEventListener('transitionstart',()=>{if(!t0)t0=performance.now()},{once:true});
        th.addEventListener('transitionend',()=>{obs.disconnect();res(Math.round(performance.now()-(t0||start)))},{once:true});
      });
      obs.observe(document.getElementById('body'),{childList:true,subtree:true});
      const start=performance.now();
      b.click();
      setTimeout(()=>{obs.disconnect();res(-1)},1000);
    }));
    await p.evaluate(()=>{const b=document.querySelector('#body .seg[aria-label="Intensidade"] [data-cdi="m"]');if(b)b.click()});
    await p.waitForTimeout(300);
    console.log(th,'.seg-th CSS:',JSON.stringify(segStyle),'deslize medido ms:',segRealMs);
    const durMs=parseFloat(segStyle.dur)*1000;
    chk(durMs>=180&&durMs<=220,'duração .seg-th fora de 180-220ms: '+segStyle.dur);
    chk(segRealMs>=150&&segRealMs<=280,'tempo real do deslize .seg-th fora do esperado: '+segRealMs+'ms');
    chk(segStyle.cdInt==='m','cdInt inicial esperado m, veio '+segStyle.cdInt);

    // 1a. Peteleco curto para direita (+34px < metade em ~12ms -> > 0.4 px/ms mesmo com jitter do timer) vai de 'm' para 'f'
    await swipe('#body .seg[aria-label="Intensidade"]',34,{steps:1,stepMs:12,holdMs:0});
    await p.waitForTimeout(300);
    const afterFlickR=await p.evaluate(()=>cdInt);
    console.log(th,'.seg peteleco +34px →',afterFlickR);
    chk(afterFlickR==='f','.seg peteleco curto para direita devia ir para f, foi '+afterFlickR);

    // 1b. Peteleco curto para esquerda (-34px) volta para 'm'
    await swipe('#body .seg[aria-label="Intensidade"]',-34,{steps:1,stepMs:12,holdMs:0});
    await p.waitForTimeout(300);
    const afterFlickL=await p.evaluate(()=>cdInt);
    console.log(th,'.seg peteleco -34px →',afterFlickL);
    chk(afterFlickL==='m','.seg peteleco curto para esquerda devia ir para m, foi '+afterFlickL);

    // 1c. Arrasto lento < metade (+24px com pausa antes de soltar -> v=0) volta para 'm'
    await swipe('#body .seg[aria-label="Intensidade"]',24,{steps:2,stepMs:40,holdMs:140});
    await p.waitForTimeout(300);
    const afterSlow=await p.evaluate(()=>cdInt);
    console.log(th,'.seg arrasto lento +24px →',afterSlow);
    chk(afterSlow==='m','.seg arrasto lento < metade devia voltar para m, foi '+afterSlow);

    // 1d. noAnim respeitado pela .seg-th
    await p.evaluate(()=>document.documentElement.classList.add('noanim'));
    const noAnimDur=await p.evaluate(()=>getComputedStyle(document.querySelector('#body .seg .seg-th')).transitionDuration);
    chk(parseFloat(noAnimDur)===0,'noanim devia zerar transitionDuration da .seg-th, veio '+noAnimDur);
    await p.evaluate(()=>document.documentElement.classList.remove('noanim'));

    // 2. #chips: touch-action:pan-x, overscroll-behavior-x:contain, rola sem trocar página
    await p.evaluate(()=>{setMode('mus');selectMuscle('peito_medial')});
    await p.waitForTimeout(300);
    await p.tap('#eqBtn');
    await p.waitForTimeout(250);
    const chipCss=await p.evaluate(()=>{
      const c=document.getElementById('chips'),cs=getComputedStyle(c);
      return {ta:cs.touchAction,ob:cs.overscrollBehaviorX,sw:c.scrollWidth,cw:c.clientWidth};
    });
    console.log(th,'#chips CSS:',JSON.stringify(chipCss));
    chk(chipCss.ta==='pan-x','#chips touch-action devia ser pan-x, veio '+chipCss.ta);
    chk(chipCss.ob==='contain','#chips overscroll-behavior-x devia ser contain, veio '+chipCss.ob);
    await swipe('#chips',-140,{steps:4,stepMs:20});
    await p.waitForTimeout(200);
    chk((await p.evaluate(()=>tab))==='atlas','arrastar em #chips trocou de aba');
    const lastEq=await p.evaluate(()=>{const bs=[...document.querySelectorAll('#chips button')];return bs[bs.length-1].dataset.eq});
    await p.tap(`#chips [data-eq="${lastEq}"]`);
    await p.waitForTimeout(250);
    await p.tap('#eqBtn');
    await p.waitForTimeout(450);
    const chipVis=await p.evaluate(k=>{
      const c=document.getElementById('chips'),b=c.querySelector(`[data-eq="${k}"]`);
      const cr=c.getBoundingClientRect(),br=b.getBoundingClientRect();
      return {sl:c.scrollLeft,inView:br.left>=cr.left-2&&br.right<=cr.right+2};
    },lastEq);
    console.log(th,'#chips reaberto centralizado:',JSON.stringify(chipVis));
    chk(chipVis.inView,'#chips selecionado devia ficar à vista ao reabrir');

    // 2b. #pchips no picker: escolhe chip mais distante e confirma que rola para ficar à vista
    await p.evaluate(()=>openPicker('Teste',()=>{}));
    await p.waitForTimeout(300);
    const pchipCss=await p.evaluate(()=>{
      const c=document.getElementById('pchips'),cs=getComputedStyle(c);
      return {ta:cs.touchAction,ob:cs.overscrollBehaviorX};
    });
    chk(pchipCss.ta==='pan-x','#pchips touch-action devia ser pan-x, veio '+pchipCss.ta);
    chk(pchipCss.ob==='contain','#pchips overscroll-behavior-x devia ser contain, veio '+pchipCss.ob);
    await p.tap('#pchips [data-pg="panturrilha"]');
    await p.waitForTimeout(450);
    const pchipVis=await p.evaluate(()=>{
      const c=document.getElementById('pchips'),b=c.querySelector('[data-pg="panturrilha"]');
      const cr=c.getBoundingClientRect(),br=b.getBoundingClientRect();
      return {sl:c.scrollLeft,inView:br.left>=cr.left-2&&br.right<=cr.right+2};
    });
    console.log(th,'#pchips escolhido:',JSON.stringify(pchipVis));
    chk(pchipVis.sl>0&&pchipVis.inView,'#pchips selecionado devia rolar e ficar à vista após escolha');
    await p.evaluate(()=>closeModals());

    // 3. Hoje › Sua semana (.wkgrid) + .seg.pview + toque em dia + proteção .cint / .lv-rsel / .lv-sets
    await p.evaluate(()=>{setTab('treino')});
    await p.waitForTimeout(350);

    // 3a. Na semana atual (hWeek===0), arrastar para esquerda (-120px) é bloqueado (› disabled) e fica em hWeek===0
    await swipe('.wkgrid',-120,{steps:3,stepMs:16});
    await p.waitForTimeout(400);
    const wkBlocked=await p.evaluate(()=>({tab,hView,hWeek,tf:document.querySelector('.wkgrid').style.transform}));
    console.log(th,'.wkgrid bloqueado atual:',JSON.stringify(wkBlocked));
    chk(wkBlocked.hWeek===0&&wkBlocked.tab==='treino'&&wkBlocked.hView==='reg','.wkgrid para frente devia bloquear na semana atual sem trocar de página');

    // 3b. Arrastar para direita (+120px) vai para semana anterior (hWeek===-1)
    await swipe('.wkgrid',120,{steps:3,stepMs:16});
    await p.waitForTimeout(400);
    const wkPrev=await p.evaluate(()=>({tab,hView,hWeek}));
    console.log(th,'.wkgrid → semana anterior:',JSON.stringify(wkPrev));
    chk(wkPrev.hWeek===-1&&wkPrev.tab==='treino'&&wkPrev.hView==='reg','.wkgrid arrastar para direita devia ir para hWeek=-1');

    // 3c. Arrastar lento e curto (+30px, <25%) na semana -1 mantém em -1
    await swipe('.wkgrid',30,{steps:2,stepMs:40,holdMs:140});
    await p.waitForTimeout(400);
    chk((await p.evaluate(()=>hWeek))===-1,'.wkgrid arrasto curto <25% devia ficar em hWeek=-1');

    // 3d. Arrastar para esquerda (-120px) a partir de -1 volta para semana 0
    await swipe('.wkgrid',-120,{steps:3,stepMs:16});
    await p.waitForTimeout(400);
    chk((await p.evaluate(()=>hWeek))===0,'.wkgrid arrastar para esquerda de -1 devia voltar para 0');

    // 3e. Toque em um dia da semana (semana anterior, segunda-feira passada) ainda abre o dia
    await swipe('.wkgrid',120,{steps:3,stepMs:16});
    await p.waitForTimeout(400);
    await p.tap('.wkgrid button.wk[data-day]');
    await p.waitForTimeout(300);
    const dayOpened=await p.evaluate(()=>({hDate,hasPast:!!document.querySelector('.pastbox')}));
    console.log(th,'.wk toque no dia:',JSON.stringify(dayOpened));
    chk(!!dayOpened.hDate&&dayOpened.hasPast,'toque em dia da semana devia abrir o dia');
    await p.tap('[data-act="toToday"]');
    await p.waitForTimeout(300);

    // 3f. .seg.pview (Registro | Ao vivo): peteleco curto vai para Ao vivo; lento volta
    await swipe('.seg.hview',34,{steps:1,stepMs:12});
    await p.waitForTimeout(450);
    chk((await p.evaluate(()=>hView))==='live','.seg.hview peteleco curto devia ir para Ao vivo');
    await swipe('.seg.hview',-24,{steps:2,stepMs:40,holdMs:140});
    await p.waitForTimeout(450);
    chk((await p.evaluate(()=>hView))==='live','.seg.hview arrasto lento < metade devia continuar em Ao vivo');
    await swipe('.seg.hview',-34,{steps:1,stepMs:12});
    await p.waitForTimeout(450);
    chk((await p.evaluate(()=>hView))==='reg','.seg.hview peteleco curto de volta devia ir para Registro');

    // 4. Arrastar em .cint (Registro) NÃO troca a página para Ao vivo
    await p.evaluate(()=>{
      const w=startPlan(null,isoDate(new Date()));
      w.items.push({name:'Caminhada',ref:'cardio:walk',target:'',notes:'',sets:[{min:'20',km:'',int:'m'}]});
      openW=w.id;renderTreino();
    });
    await p.waitForTimeout(300);
    await swipe('.cint',-140,{steps:3,stepMs:16});
    await p.waitForTimeout(350);
    const afterCint=await p.evaluate(()=>({tab,hView,openW:!!openW}));
    console.log(th,'após arrasto em .cint:',JSON.stringify(afterCint));
    chk(afterCint.tab==='treino'&&afterCint.hView==='reg'&&afterCint.openW,'arrastar em .cint não devia trocar de página');

    // 5. Arrastar em .lv-rsel e .lv-sets (Ao vivo) NÃO troca a página
    await p.evaluate(()=>{
      openW=null;hView='live';
      const w=startPlan(null,isoDate(new Date()));
      w.items.push({name:'Supino reto',ref:'supino|b=re,e=ba,w=md,g=pr',target:'10',notes:'',sets:[{r:'10',kg:'60',ok:false},{r:'10',kg:'60',ok:false}]});
      live={wid:w.id,i:0,j:0};saveLive();renderTreino();
    });
    await p.waitForTimeout(350);
    await swipe('.lv-rsel',-140,{steps:3,stepMs:16});
    await p.waitForTimeout(350);
    chk((await p.evaluate(()=>[tab,hView].join(',')))==='treino,live','arrastar em .lv-rsel não devia trocar de página');
    await swipe('.lv-sets',-140,{steps:3,stepMs:16});
    await p.waitForTimeout(350);
    chk((await p.evaluate(()=>[tab,hView].join(',')))==='treino,live','arrastar em .lv-sets não devia trocar de página');

    // 6. Arrastar em .dpick (Treinos › Meus treinos) NÃO troca de página
    await p.evaluate(()=>{
      const pl=newPlan();pl.name='Teste';openPlan=pl.id;fView='meus';setTab('ficha');
    });
    await p.waitForTimeout(350);
    await swipe('.dpick',-140,{steps:3,stepMs:16});
    await p.waitForTimeout(350);
    chk((await p.evaluate(()=>[tab,fView].join(',')))==='ficha,meus','arrastar em .dpick não devia trocar de página');

    await ctx.close();
  }

  console.log('errs',errs);
  console.log(bad||errs.length?'FALHOU '+bad:'OK');
  await b.close();
  process.exit(bad||errs.length?1:0);
})();
