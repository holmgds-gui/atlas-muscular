/* 1.78: the page goes to the very end of the phone screen, with the pill just above the home indicator, and the style
   files carry the version of sw.js (a new page never opens with the old cached style).
   Uso: BASE=http://127.0.0.1:8765/index.html node tests/fim-da-tela.js */
const {chromium}=require("playwright"),fs=require("fs"),path=require("path");
const BASE=process.env.BASE||"http://localhost:8765/index.html",R=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
let bad=0;const ok=(c,m)=>{console.log((c?"ok   ":"ERRO ")+m);if(!c)bad++};
(async()=>{
  const v=R("sw.js").match(/atlas-v([\d.]+)/)[1],html=R("index.html"),sw=R("sw.js");
  for(const f of ["design2.css","design2.js"])ok(html.includes(`"${f}?v=${v}"`)&&sw.includes(`"./${f}?v=${v}"`),`${f} com a versão ${v} no index.html e no sw.js`);
  const b=await chromium.launch();
  for(const [n,w,h,top,bottom,ios,gap] of [["iPhone",390,844,47,34,true,26],["iPhone pequeno",375,667,20,0,true,14],["Android",412,915,30,48,false,58]]){
    const c=await b.newContext({viewport:{width:w,height:h},screen:{width:w,height:h},serviceWorkers:"block",isMobile:true,hasTouch:true});const p=await c.newPage();
    const cdp=await c.newCDPSession(p);await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top,bottom}});
    if(ios)await p.addInitScript(()=>Object.defineProperty(navigator,"standalone",{get:()=>true}));
    await p.addInitScript(()=>localStorage.setItem("atlas-intro","1"));
    await p.goto(BASE);await p.waitForFunction(()=>typeof setTab==="function");
    for(const t of ["atlas","ficha","treino","prog"]){await p.evaluate(t=>setTab(t),t);await p.waitForFunction(t=>!document.getElementById("tab-"+t).classList.contains("tab-in"),t);await p.waitForTimeout(300);
      const r=await p.evaluate(t=>[document.getElementById("tab-"+t).getBoundingClientRect().bottom,innerHeight-document.querySelector(".btabs").getBoundingClientRect().bottom],t);
      ok(Math.abs(r[0]-h)<1&&Math.abs(r[1]-gap)<1,`${n} · ${t}: página até ${r[0]} de ${h}, pílula a ${r[1]} px do fim`)}
    await c.close()}
  await b.close();process.exit(bad?1:0)})();
