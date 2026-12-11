/* Revisão dos movimentos do 3D (Como fazer). Com o app servido em localhost:8765:
     node tools/revisao/quadros.js saida.png m agach supino:erro barrafixa@90
   Para cada movimento: quadros em u = 0, .25, .5, .75, 1 com a câmera do próprio movimento + close da mão esquerda.
   Sufixos: ":erro" (versão com o erro comum), ":deep", "@graus" (gira a câmera), "#eixo=valor,..." (variação, ex.: crunch#v=br:erro). Sexo: m ou f.
   Imprime "chave u pegada(cm)" — pegada > 1,2 cm = mão longe da barra/halter. */
const {chromium}=require('playwright');const path=require('path');
const out=process.argv[2],SX=process.argv[3]||'m',keys=process.argv.slice(4);
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1})).newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(s=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-sex",s);localStorage.setItem("atlas-conf",JSON.stringify({fig:"3d"}))},SX);
await p.goto((process.env.BASE||'http://localhost:8765/index.html'));await p.waitForFunction(()=>window.V3&&V3.rigReady(),null,{timeout:90000});await p.waitForTimeout(1500);
const files=[];const tmp=path.dirname(out);let n=0;
for(const kk0 of keys){const [kk,deg]=kk0.split('@');const [kv,deep]=kk.split(':');const [k,vs]=kv.split('#');const vr=vs?Object.fromEntries(vs.split(',').map(x=>x.split('='))):null;const ok=await p.evaluate(([k,d,vr])=>V3.motion(k,{play:false,deep:d==='deep',erro:d==='erro',var:vr}),[k,deep,vr]);if(!ok){console.log('sem movimento',k);continue}if(deg)await p.evaluate(d=>V3.orbit(+d),deg);
  for(const u of [0,0.25,0.5,0.75,1]){const info=await p.evaluate(u=>{V3.still(u);const I=V3.motionInfo();return {g:+(I.grip*100).toFixed(1),gap:I.legGap}},u);
    await p.waitForTimeout(500);const f=`${tmp}/_r${n++}.png`;await p.screenshot({path:f,clip:{x:0,y:130,width:390,height:520}});files.push(f);console.log(k,u,JSON.stringify(info))}
  await p.evaluate(()=>{V3.still(0.5);const t=V3.jointPos('punho_e');V3.setTarget(t);V3.place(0.3,0.25,0.35)});await p.waitForTimeout(500);
  const f=`${tmp}/_r${n++}.png`;await p.screenshot({path:f,clip:{x:0,y:130,width:390,height:520}});files.push(f)}
await b.close();
require('child_process').execSync(`python3 -c "
from PIL import Image
fs='${files.join(',')}'.split(',');ims=[Image.open(f) for f in fs];w,h=ims[0].size;c=6;r=(len(ims)+c-1)//c
o=Image.new('RGB',(w*c,h*r),'white')
for i,im in enumerate(ims):o.paste(im,((i%c)*w,(i//c)*h))
o.resize((w*c*2//3,h*r*2//3)).save('${out}')"`)})();
