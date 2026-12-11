/* T43: aviso de aparelho diferente (#hpEq) visível quando movOf devolve eq (pt/en/es, Reduzir animações) e escondido no padrão */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch();
  const errs=[];
  let bad=0;
  const chk=(c,m)=>{console.log((c?" ok  ":" ERRO")+" "+m);if(!c)bad++};

  for(const [lang,loc,expAlt] of [
    ["pt","pt-BR","Animação com halteres"],
    ["en","en-US","Animation with dumbbells"],
    ["es","es-ES","Animación con mancuernas"]
  ]){
    const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:loc,colorScheme:"light",timezoneId:"America/Sao_Paulo"});
    const p=await ctx.newPage();
    p.on("pageerror",e=>errs.push(lang+": "+e.message));
    await p.goto(BASE);
    await p.evaluate((lg)=>{
      localStorage.setItem("atlas-intro","1");
      localStorage.setItem("atlas-login","1");
      localStorage.setItem("atlas-conf",JSON.stringify({lang:lg,fig:"2d"}));
    },lang);
    await p.reload();
    await p.waitForTimeout(300);

    // 1. Rosca alternada com barra (padrao e="ba", l="al") -> #hpEq visivel
    await p.evaluate(()=>openHowPage(FAMBY.rosca,{e:"ba",l:"al"}));
    await p.waitForTimeout(150);
    const alt=await p.evaluate(()=>{
      const el=document.getElementById("hpEq"),st=document.getElementById("hpStage");
      return {hidden:el?.hidden,txt:el?.textContent,hasClass:st?.classList.contains("has-eq"),vis:el?getComputedStyle(el).display!=="none":false};
    });
    chk(!alt.hidden&&alt.vis&&alt.hasClass&&alt.txt===expAlt,`${lang} rosca alternada c/ barra -> "${alt.txt}" (esperado "${expAlt}")`);

    // 2. Rosca direta padrao (e="ba", l="bi") -> #hpEq escondido
    await p.evaluate(()=>{closeHowPage();openHowPage(FAMBY.rosca,{...FAMBY.rosca.d})});
    await p.waitForTimeout(150);
    const pad=await p.evaluate(()=>{
      const el=document.getElementById("hpEq"),st=document.getElementById("hpStage");
      return {hidden:el?.hidden,hasClass:st?.classList.contains("has-eq"),vis:el?getComputedStyle(el).display!=="none":false};
    });
    chk(pad.hidden&&!pad.vis&&!pad.hasClass,`${lang} rosca padrao -> #hpEq escondido (${JSON.stringify(pad)})`);

    await ctx.close();
  }

  // 3. Com "Reduzir animacoes" (noanim: true): comportamento identico
  const ctxNA=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:"pt-BR",colorScheme:"dark",reducedMotion:"reduce"});
  const pNA=await ctxNA.newPage();
  pNA.on("pageerror",e=>errs.push("noanim: "+e.message));
  await pNA.goto(BASE);
  await pNA.evaluate(()=>{
    localStorage.setItem("atlas-intro","1");
    localStorage.setItem("atlas-login","1");
    localStorage.setItem("atlas-conf",JSON.stringify({lang:"pt",fig:"2d",noanim:true}));
  });
  await pNA.reload();
  await pNA.waitForTimeout(300);
  await pNA.evaluate(()=>openHowPage(FAMBY.rosca,{e:"ba",l:"al"}));
  await pNA.waitForTimeout(150);
  const naAlt=await pNA.evaluate(()=>({hidden:document.getElementById("hpEq")?.hidden,txt:document.getElementById("hpEq")?.textContent}));
  chk(!naAlt.hidden&&naAlt.txt==="Animação com halteres",`noanim rosca alternada -> ${JSON.stringify(naAlt)}`);
  await ctxNA.close();

  console.log("errs",errs);
  console.log(bad?"FALHOU "+bad:"OK");
  await b.close();
  process.exit(bad||errs.length?1:0);
})();
