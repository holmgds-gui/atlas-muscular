/* Roda passos de JS no Atlas 3D e tira prints, para medir e olhar de perto. Com o app em localhost:8765:
     node tools/revisao/cena.js m '[{"js":"V3.motion(\"hipthrust\",{play:false});V3.still(1);V3.eqInfo()","shot":1}]' /pasta/prefixo
   Cada passo: "js" é avaliado na página (o resultado é impresso); "shot":1 salva prefixo_N.png.
   APIs úteis: V3.motion(k,{play,erro}), V3.still(u), V3.orbit(graus), V3.setTarget(p), V3.place(dx,dy,dz) (câmera = alvo + deslocamento), V3.jointPos(id),
   V3.motionInfo() (pegada, passo…), V3.eqInfo() (roldana, trenó, cabo…), V3.lowest(partes), V3.nearest(partes,p0,p1), V3.bar(). */
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(s=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-sex",s);localStorage.setItem("atlas-conf",JSON.stringify({fig:"3d"}))},process.argv[2]||'m');
await p.goto((process.env.BASE||'http://localhost:8765/index.html'));await p.waitForFunction(()=>window.V3&&V3.rigReady(),null,{timeout:90000});await p.waitForTimeout(1500);
const steps=JSON.parse(process.argv[3]);let i=0;
for(const s of steps){const r=await p.evaluate(s=>eval(s),s.js);if(r!==undefined)console.log(JSON.stringify(r));if(s.shot){await p.waitForTimeout(600);await p.screenshot({path:process.argv[4]+'_'+(i++)+'.png',clip:{x:0,y:130,width:390,height:520}})}}
await b.close()})();
