/* Regressão T39: tradução de "+ Série" (en/es) em Hoje › Registro e prefers-reduced-motion em modais/Arena */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require("playwright");
(async()=>{const b=await chromium.launch();const errs=[];let bad=0;
for(const [loc,want] of [["pt-BR","+ Série"],["en-US","+ Set"],["es-ES","+ Serie"]]){
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:loc,colorScheme:"dark"});
  const p=await ctx.newPage();p.on("pageerror",e=>errs.push(loc+": "+e.message));
  await p.goto(BASE);
  await p.evaluate(lang=>{
    localStorage.setItem("atlas-intro","1");
    localStorage.setItem("atlas-conf",JSON.stringify({lang,fig:"2d"}));
    const f=FAMBY.supino,s={...f.d};
    localStorage.setItem("atlas-workouts",JSON.stringify([{id:"w1",date:isoDate(new Date()),title:"A",planId:null,done:false,notes:"",items:[{name:vName(f,s),ref:mkRef(f,s),target:"8-12",notes:"",sets:[{r:"8",kg:"80"}]}]}]));
  },loc.slice(0,2));
  await p.reload();await p.waitForTimeout(300);
  await p.evaluate(()=>{hView="reg";setTab("treino");openW="w1";renderTreino()});await p.waitForTimeout(200);
  const txt=await p.locator('[data-act="addSet"]').textContent();
  console.log(loc,"addSet:",JSON.stringify(txt));
  if(txt.trim()!==want){console.log("ERRO:",loc,"esperado",want,"veio",txt);bad++}
  await ctx.close();
}
// prefers-reduced-motion: reduce (sem CONF.noanim)
{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",colorScheme:"dark"});
  const p=await ctx.newPage();p.on("pageerror",e=>errs.push("rm: "+e.message));
  await p.addInitScript(()=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-conf",JSON.stringify({fig:"2d"}))});
  await p.goto(BASE);await p.waitForTimeout(300);
  await p.evaluate(()=>{
    const f=FAMBY.supino,s={...f.d};
    plans=[{id:"p1",name:"A",days:[0],items:[{name:vName(f,s),ref:mkRef(f,s),sets:3,reps:"8-12"}]}];
    hView="live";setTab("treino");
    const st=document.querySelector('[data-lv="start"]');if(st)st.click();
  });
  await p.waitForTimeout(150);
  const rm=await p.evaluate(()=>{
    const eye=document.querySelector(".lv-top .eyebrow"),dot=document.querySelector(".d2-live");
    openHelp("treino");
    const modal=document.querySelector("#gSheet");
    return {
      eyebrowBefore:eye?getComputedStyle(eye,"::before").animationName:null,
      d2Live:dot?getComputedStyle(dot).animationName:null,
      modalSheet:modal?getComputedStyle(modal).animationName:null
    };
  });
  console.log("reducedMotion:",JSON.stringify(rm));
  if(rm.eyebrowBefore!=="none"||rm.d2Live!=="none"||rm.modalSheet!=="none"){console.log("ERRO reducedMotion:",rm);bad++}
  await ctx.close();
}
console.log("errs",errs);console.log(bad?"FALHOU "+bad:"OK");await b.close();process.exit(bad||errs.length?1:0)})();
