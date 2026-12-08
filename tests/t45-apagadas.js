/* T45: opções impossíveis com o aparelho escolhido ficam apagadas (disabled/aria-disabled), resetam ao trocar o aparelho e não quebram treinos salvos */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch();
  const errs=[];
  let bad=0;
  const chk=(c,m)=>{console.log((c?" ok  ":" ERRO")+" "+m);if(!c)bad++};

  for(const th of ["light","dark"]){
    const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:th,locale:"pt-BR",timezoneId:"America/Sao_Paulo"});
    const p=await ctx.newPage();
    p.on("pageerror",e=>errs.push(th+": "+e.message));
    await p.goto(BASE);
    await p.evaluate((t)=>{
      localStorage.setItem("atlas-intro","1");
      localStorage.setItem("atlas-login","1");
      localStorage.setItem("atlas-conf",JSON.stringify({fig:"2d",theme:t}));
      // treino salvo antigo com combinação "impossível" (martelo na barra reta + supino aberto c/ halteres)
      localStorage.setItem("atlas-plans",JSON.stringify([{
        id:"w_t45_old",name:"Treino antigo T45",days:[],
        items:[
          {name:"Rosca martelo · barra reta",ref:"rosca|g=ne,e=ba,w=md,p=fr,l=bi",sets:3,reps:"10"},
          {name:"Supino · barra reta · aberta",ref:"supino|b=re,e=ha,w=ab,g=pr",sets:3,reps:"8"}
        ]
      }]));
    },th);
    await p.reload();
    await p.waitForTimeout(350);

    // 1. Cartão exCard: rosca com barra reta
    await p.evaluate(()=>{
      selectMuscle("biceps_longa");
      const i=filtered().findIndex(x=>x.f.id==="rosca");
      selectExercise(i);
    });
    await p.waitForTimeout(150);
    await p.click('.ex.sel [data-ax="e"][data-o="ba"]');
    await p.waitForTimeout(150);

    const rb=await p.evaluate(()=>{
      const q=(ax,o)=>document.querySelector(`.ex.sel [data-ax="${ax}"][data-o="${o}"]`);
      const st=el=>el?{dis:el.disabled,aria:el.getAttribute("aria-disabled"),op:parseFloat(getComputedStyle(el).opacity)}:null;
      return {ne:st(q("g","ne")),al:st(q("l","al")),un:st(q("l","un")),su:st(q("g","su")),bi:st(q("l","bi"))};
    });
    chk(rb.ne.dis&&rb.ne.aria==="true"&&rb.ne.op<=0.4&&rb.al.dis&&rb.un.dis&&!rb.su.dis&&!rb.bi.dis,`${th} exCard rosca barra reta apaga g=ne,l=al,l=un (${JSON.stringify(rb)})`);

    // Clicar em botão apagado (force + click JS) não muda a seleção
    await p.evaluate(()=>{
      document.querySelector('.ex.sel [data-ax="l"][data-o="al"]').click();
      document.querySelector('.ex.sel [data-ax="g"][data-o="ne"]').click();
    });
    await p.waitForTimeout(100);
    const selAfterDisabled=await p.evaluate(()=>{const x=filtered()[curEx];return {...x.sel}});
    chk(selAfterDisabled.l==="bi"&&selAfterDisabled.g==="su",`${th} exCard clique em apagado não altera sel (${JSON.stringify(selAfterDisabled)})`);

    // Trocar barra reta -> halteres reativa tudo e alternado funciona
    await p.click('.ex.sel [data-ax="e"][data-o="ha"]');
    await p.waitForTimeout(150);
    const rh=await p.evaluate(()=>{
      const q=(ax,o)=>document.querySelector(`.ex.sel [data-ax="${ax}"][data-o="${o}"]`);
      return {neDis:q("g","ne").disabled,alDis:q("l","al").disabled,unDis:q("l","un").disabled};
    });
    chk(!rh.neDis&&!rh.alDis&&!rh.unDis,`${th} exCard rosca halteres reativa opções (${JSON.stringify(rh)})`);

    await p.click('.ex.sel [data-ax="l"][data-o="al"]');
    await p.waitForTimeout(150);
    chk(await p.evaluate(()=>filtered()[curEx].sel.l==="al"),`${th} exCard rosca halteres seleciona l=al`);

    // Estar em alternado e trocar para barra reta -> volta para dois braços ("bi")
    await p.click('.ex.sel [data-ax="e"][data-o="ba"]');
    await p.waitForTimeout(150);
    const backBar=await p.evaluate(()=>({e:filtered()[curEx].sel.e,l:filtered()[curEx].sel.l}));
    chk(backBar.e==="ba"&&backBar.l==="bi",`${th} exCard alternado -> barra reta volta l para bi (${JSON.stringify(backBar)})`);

    // Supino com halteres: larguras ab/fe apagadas e volta w->md ao trocar de ab c/ barra -> halteres
    await p.evaluate(()=>{selectMuscle("peito_medial");selectExercise(filtered().findIndex(x=>x.f.id==="supino"))});
    await p.waitForTimeout(150);
    await p.click('.ex.sel [data-ax="e"][data-o="ba"]');
    await p.click('.ex.sel [data-ax="w"][data-o="ab"]');
    await p.click('.ex.sel [data-ax="e"][data-o="ha"]');
    await p.waitForTimeout(150);
    const sup=await p.evaluate(()=>({
      w:filtered()[curEx].sel.w,
      abDis:document.querySelector('.ex.sel [data-ax="w"][data-o="ab"]').disabled,
      feDis:document.querySelector('.ex.sel [data-ax="w"][data-o="fe"]').disabled,
      mdDis:document.querySelector('.ex.sel [data-ax="w"][data-o="md"]').disabled
    }));
    chk(sup.w==="md"&&sup.abDis&&sup.feDis&&!sup.mdDis,`${th} exCard supino halteres apaga ab/fe e reseta w (${JSON.stringify(sup)})`);

    // 2. Montagem de treino (.pfam .vopts)
    await p.evaluate(()=>{openPicker("Teste",()=>{});pickOpen="rosca";pickSel={...FAMBY.rosca.d};renderPList()});
    await p.waitForTimeout(150);
    const pb=await p.evaluate(()=>({
      neDis:document.querySelector('#plist [data-pax="g"][data-o="ne"]').disabled,
      alDis:document.querySelector('#plist [data-pax="l"][data-o="al"]').disabled
    }));
    chk(pb.neDis&&pb.alDis,`${th} picker rosca barra reta apaga g=ne e l=al`);
    await p.evaluate(()=>{document.querySelector('#plist [data-pax="l"][data-o="al"]').click()});
    chk(await p.evaluate(()=>pickSel.l==="bi"),`${th} picker clique em apagado não muda pickSel`);
    await p.click('#plist [data-pax="e"][data-o="ha"]');
    await p.click('#plist [data-pax="l"][data-o="al"]');
    await p.click('#plist [data-pax="e"][data-o="ba"]');
    await p.waitForTimeout(150);
    chk(await p.evaluate(()=>pickSel.e==="ba"&&pickSel.l==="bi"),`${th} picker alternado -> barra volta l para bi`);
    await p.evaluate(()=>closeModals());
    await p.waitForTimeout(150);

    // 3. Treino salvo antigo com combinação impossível abre sem erro
    await p.evaluate(()=>{setTab("ficha")});
    await p.waitForTimeout(250);
    await p.click('#fichaBody [data-act="toggle"][data-pid="w_t45_old"]');
    await p.waitForTimeout(200);
    const modalText=await p.evaluate(()=>document.getElementById("fichaBody").innerText);
    chk(/Rosca/i.test(modalText)&&/Supino/i.test(modalText),`${th} treino salvo antigo abre sem erro (${modalText.length} chars)`);

    // 4. Nenhum preset pre-configurado do catálogo det cai em optOff
    if(th==="light"){
      const presetBad=await p.evaluate(()=>{
        const bad=[];
        for(const [mid,m] of Object.entries(M)){
          for(const x of (m.x||[])){
            const f=FAMBY[x.f?.id];if(!f)continue;
            for(const [k] of f.ax)if(optOff(f,x.pre,k,x.pre[k]))bad.push(mid+":"+f.id+":"+k+"="+x.pre[k]);
          }
        }
        return bad;
      });
      chk(presetBad.length===0,`presets do catálogo compatíveis com optOff (problemas=${JSON.stringify(presetBad)})`);
    }

    await ctx.close();
  }

  console.log("errs",errs);
  console.log(bad?"FALHOU "+bad:"OK");
  await b.close();
  process.exit(bad||errs.length?1:0);
})();
