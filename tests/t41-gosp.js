/* T41: botões gosp do card "O que dizem os estudos" preservam filtros quando a divisão aparece e só limpam quando ela some */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch();
  const errs=[];
  let bad=0;
  const chk=(c,m)=>{console.log((c?" ok  ":" ERRO")+" "+m);if(!c)bad++};

  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:"pt-BR",colorScheme:"light",timezoneId:"America/Sao_Paulo"});
  const p=await ctx.newPage();
  p.on("pageerror",e=>errs.push(e.message));
  await p.goto(BASE);
  await p.evaluate(()=>{
    localStorage.setItem("atlas-intro","1");
    localStorage.setItem("atlas-conf",JSON.stringify({lang:"pt",fig:"2d"}));
  });
  await p.reload();
  await p.waitForTimeout(350);

  await p.evaluate(()=>setTab("ficha"));
  await p.waitForTimeout(150);
  await p.tap('[data-fv="prontos"]');
  await p.waitForTimeout(150);

  // 1. Escolhe filtros que mantem a divisao ulppl visivel (src:app + mus:costas)
  await p.tap('[data-rt="filters"]');
  await p.waitForSelector('[data-g="src:app"]');
  await p.tap('[data-g="src:app"]');
  await p.tap('[data-g="mus:costas"]');
  await p.tap('[data-g="done"]');
  await p.waitForTimeout(150);

  // Abre o card de estudos e toca em "5 -> Superior / inferior + PPL"
  await p.click('.rt-st[data-rk="studies"] > summary');
  await p.waitForTimeout(100);
  await p.click('[data-rt="gosp"][data-sp="ulppl"]');
  await p.waitForTimeout(200);

  const caso1=await p.evaluate(()=>({
    open:document.querySelector('.rt-sp[data-rk="sp:ulppl"]')?.open||false,
    rtTp,rtSrc,rtMus,
    lsTp:LS.get("atlas-rttp",""),
    lsSrc:LS.get("atlas-rtsrc",""),
    fn:document.querySelector(".rt-fn")?.textContent||""
  }));
  chk(caso1.open,"caso 1: ulppl abriu com src=app e mus=costas");
  chk(caso1.rtSrc==="app"&&caso1.rtMus==="costas"&&caso1.rtTp==="","caso 1: filtros preservados em memoria: "+JSON.stringify(caso1));
  chk(caso1.lsSrc==="app"&&caso1.lsTp==="","caso 1: filtros preservados no LS: "+JSON.stringify(caso1));
  chk(caso1.fn==="2","caso 1: contador de filtros continua 2 ("+caso1.fn+")");

  // 1b. Filtro por tipo igual ao gosp (tp:ulppl) tambem deve preservar rtTp e atlas-rttp
  await p.tap('[data-rt="filters"]');
  await p.waitForSelector('[data-g="tp:ulppl"]');
  await p.tap('[data-g="tp:ulppl"]');
  await p.tap('[data-g="done"]');
  await p.waitForTimeout(150);
  await p.click('[data-rt="gosp"][data-sp="ulppl"]');
  await p.waitForTimeout(200);

  const caso1b=await p.evaluate(()=>({
    open:document.querySelector('.rt-sp[data-rk="sp:ulppl"]')?.open||false,
    rtTp,rtSrc,rtMus,
    lsTp:LS.get("atlas-rttp",""),
    lsSrc:LS.get("atlas-rtsrc","")
  }));
  chk(caso1b.open&&caso1b.rtTp==="ulppl"&&caso1b.lsTp==="ulppl"&&caso1b.rtSrc==="app"&&caso1b.rtMus==="costas",
    "caso 1b: tp=ulppl preservado ao tocar gosp=ulppl: "+JSON.stringify(caso1b));

  // 2a. Filtro que esconde a divisao (tp:fb, depois toca gosp=ulppl) -> limpa filtros e abre ulppl
  await p.tap('[data-rt="filters"]');
  await p.waitForSelector('[data-g="tp:fb"]');
  await p.tap('[data-g="tp:fb"]');
  await p.tap('[data-g="done"]');
  await p.waitForTimeout(150);
  await p.click('[data-rt="gosp"][data-sp="ulppl"]');
  await p.waitForTimeout(200);

  const caso2a=await p.evaluate(()=>({
    open:document.querySelector('.rt-sp[data-rk="sp:ulppl"]')?.open||false,
    rtTp,rtSrc,rtMus,
    lsTp:LS.get("atlas-rttp",""),
    lsSrc:LS.get("atlas-rtsrc",""),
    fn:document.querySelector(".rt-fn")?.textContent||""
  }));
  chk(caso2a.open,"caso 2a: ulppl abriu quando tp=fb escondia a divisao");
  chk(caso2a.rtTp===""&&caso2a.rtSrc===""&&caso2a.rtMus===null,"caso 2a: filtros limpos em memoria: "+JSON.stringify(caso2a));
  chk(caso2a.lsTp===""&&caso2a.lsSrc==="","caso 2a: filtros limpos no LS: "+JSON.stringify(caso2a));
  chk(caso2a.fn==="","caso 2a: sem contador de filtros ativo");

  // 2b. Filtro por fonte fam + mus (esconde divisoes do app) -> limpa e abre ul
  await p.tap('[data-rt="filters"]');
  await p.waitForSelector('[data-g="src:fam"]');
  await p.tap('[data-g="src:fam"]');
  await p.tap('[data-g="mus:costas"]');
  await p.tap('[data-g="done"]');
  await p.waitForTimeout(150);
  await p.click('[data-rt="gosp"][data-sp="ul"]');
  await p.waitForTimeout(200);

  const caso2b=await p.evaluate(()=>({
    open:document.querySelector('.rt-sp[data-rk="sp:ul"]')?.open||false,
    rtTp,rtSrc,rtMus,
    lsTp:LS.get("atlas-rttp",""),
    lsSrc:LS.get("atlas-rtsrc","")
  }));
  chk(caso2b.open&&caso2b.rtTp===""&&caso2b.rtSrc===""&&caso2b.rtMus===null&&caso2b.lsTp===""&&caso2b.lsSrc==="",
    "caso 2b: ul abriu e limpou src=fam + mus=costas: "+JSON.stringify(caso2b));

  await ctx.close();
  console.log("errs",errs);
  console.log(bad?"FALHOU "+bad:"OK");
  await b.close();
  process.exit(bad||errs.length?1:0);
})();
