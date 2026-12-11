/* T40: garante >= 44 px de toque nos botões do #restPill, Ao vivo e página Como fazer, em claro e escuro (390 px) */
const BASE=process.env.BASE||"http://localhost:8765/index.html";
const {chromium}=require("playwright");
(async()=>{const b=await chromium.launch();const errs=[];let bad=0;
const chk=(c,m)=>{console.log((c?" ok  ":" ERRO")+" "+m);if(!c)bad++};
for(const th of ["light","dark"]){
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:th,locale:"pt-BR",timezoneId:"America/Sao_Paulo"});
  const p=await ctx.newPage();p.on("pageerror",e=>errs.push(th+": "+e.message));
  await p.goto(BASE);
  await p.evaluate(()=>{
    localStorage.setItem("atlas-intro","1");
    localStorage.setItem("atlas-conf",JSON.stringify({lang:"pt",fig:"2d",name:"Gui"}));
    const f=FAMBY.supino,s={...f.d};
    localStorage.setItem("atlas-plans",JSON.stringify([{id:"p1",name:"Push A",days:[0],items:[{name:vName(f,s),ref:mkRef(f,s),sets:3,reps:"8-12"}]}]));
    localStorage.setItem("atlas-rank",JSON.stringify({bw:80,man:[]}));
  });
  await p.reload();await p.waitForTimeout(350);

  // 1. Ao vivo: Iniciar -> .lv-rsel button, details.how summary, .how-pg.mv, .lv-list button >= 44px
  await p.evaluate(()=>{hView="live";setTab("treino")});await p.waitForTimeout(200);
  await p.click('[data-lv="start"]');await p.waitForTimeout(250);
  const liveMeas=await p.evaluate(()=>{
    const bx=el=>el?(()=>{const r=el.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)}})():null;
    const rsel=[...document.querySelectorAll(".lv-rsel button")].map(bx);
    const list=[...document.querySelectorAll(".lv-list button")].map(bx);
    return {
      rsel,
      howSum:bx(document.querySelector("details.how summary")),
      howBtn:bx(document.querySelector(".lv-mhead .how-pg")),
      list
    };
  });
  chk(liveMeas.rsel.length===4&&liveMeas.rsel.every(x=>x.h>=44),`${th} .lv-rsel >= 44px: ${JSON.stringify(liveMeas.rsel)}`);
  chk(liveMeas.howSum&&liveMeas.howSum.h>=44,`${th} Como fazer summary >= 44px: ${JSON.stringify(liveMeas.howSum)}`);
  chk(liveMeas.howBtn&&liveMeas.howBtn.h>=44,`${th} Ver movimento >= 44px: ${JSON.stringify(liveMeas.howBtn)}`);
  chk(liveMeas.list.length>=1&&liveMeas.list.every(x=>x.h>=44),`${th} .lv-list >= 44px: ${JSON.stringify(liveMeas.list)}`);

  // 2. #restPill em Progresso > Forca: botoes >= 44x44 e sem sobrepor .btabs
  await p.evaluate(()=>{pView="kg";setTab("prog")});await p.waitForTimeout(1150);
  const pillMeas=await p.evaluate(()=>{
    const pill=document.getElementById("restPill"),nav=document.querySelector(".btabs");
    const pr=pill.getBoundingClientRect(),nr=nav.getBoundingClientRect();
    const btns=[...pill.querySelectorAll("button")].map(x=>{const r=x.getBoundingClientRect();return {k:x.dataset.rp,w:Math.round(r.width),h:Math.round(r.height)}});
    return {hidden:pill.hidden,bottom:Math.round(pr.bottom),navTop:Math.round(nr.top),btns};
  });
  chk(!pillMeas.hidden&&pillMeas.bottom<=pillMeas.navTop,`${th} #restPill acima da barra inferior: ${JSON.stringify(pillMeas)}`);
  chk(pillMeas.btns.length===2&&pillMeas.btns.every(x=>x.w>=44&&x.h>=44),`${th} #restPill botoes >= 44x44: ${JSON.stringify(pillMeas.btns)}`);

  // 3. Pagina Como fazer: Voltar, Vista, Erro comum >= 44px + credito visivel
  await p.evaluate(()=>{setTab("atlas");selectMuscle("peito_medial");selectExercise(0)});await p.waitForTimeout(200);
  await p.click(".how-pg");await p.waitForTimeout(500);
  const hpgMeas=await p.evaluate(()=>{
    const bx=el=>el?(()=>{const r=el.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)}})():null;
    const cr=document.querySelector("#howPg .v3cred");
    return {
      back:bx(document.getElementById("hpBack")),
      ang:bx(document.querySelector('[data-hpang="next"]')),
      err:bx(document.querySelector("#howPg .hp-err")),
      credOp:cr?parseFloat(getComputedStyle(cr).opacity):0
    };
  });
  chk(hpgMeas.back&&hpgMeas.back.w>=44&&hpgMeas.back.h>=44,`${th} hpBack >= 44px: ${JSON.stringify(hpgMeas.back)}`);
  chk(hpgMeas.ang&&hpgMeas.ang.h>=44,`${th} hpAng >= 44px: ${JSON.stringify(hpgMeas.ang)}`);
  chk(hpgMeas.err&&hpgMeas.err.h>=44,`${th} hpErr >= 44px: ${JSON.stringify(hpgMeas.err)}`);
  chk(hpgMeas.credOp>=0.9,`${th} credito BodyParts3D opacity >= 0.9: ${hpgMeas.credOp}`);

  await ctx.close();
}
console.log("errs",errs);console.log(bad?"FALHOU "+bad:"OK");await b.close();process.exit(bad||errs.length?1:0)})();
