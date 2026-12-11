/* Imagens paradas dos movimentos (lista "Com movimento" do modo Exercícios, desde a 1.22).
   Com o app servido em localhost:8765:   node tools/miniaturas.js [m|f|mf] [chave …]
   Para cada movimento: o boneco parado no meio do movimento (u = U abaixo), com a câmera do próprio movimento,
   fundo transparente, recortado num quadrado e salvo em img/mov/<chave>-<m|f>.webp (240 × 240, para 120 px na tela).
   Sem chaves = todos os movimentos (V3.motions()). Rode de novo ao criar ou mudar um movimento. */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),cp=require('child_process');
const SXS=(process.argv[2]||'mf').replace(/[^mf]/g,'').split(''),only=process.argv.slice(3),U=+(process.env.U||0.5);
const DIR=path.join(__dirname,'..','img','mov'),TMP=path.join(require('os').tmpdir(),'atlas-mini');fs.mkdirSync(DIR,{recursive:true});fs.mkdirSync(TMP,{recursive:true});
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
for(const sx of SXS){const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1})).newPage();p.on('pageerror',e=>console.log('ERR',e.message));
  await p.addInitScript(s=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-sex",s);localStorage.setItem("atlas-conf",JSON.stringify({fig:"3d"}))},sx);
  await p.goto(process.env.BASE||'http://localhost:8765/index.html');await p.waitForFunction(()=>window.V3&&V3.rigReady(),null,{timeout:120000});await p.waitForTimeout(1500);
  const keys=only.length?only:await p.evaluate(()=>V3.motions());
  for(const k of keys){const ok=await p.evaluate(k=>V3.motion(k,{play:false}),k);if(!ok){console.log('sem movimento',k);continue}
    await p.waitForTimeout(250);
    const url=await p.evaluate(u=>{V3.still(u);return V3.snap(720,720).toDataURL("image/png")},U);
    const f=path.join(TMP,`${k}-${sx}.png`);fs.writeFileSync(f,Buffer.from(url.split(',')[1],'base64'));
    cp.execFileSync('python3',['-I','-c',`
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGBA')
# frame the body (light grey), not the whole machine (dark), so a tall tower does not make the figure small
r,g,b,a=im.split();lum=Image.merge('RGB',(r,g,b)).convert('L')
body=Image.eval(lum,lambda v:255 if v>105 else 0);body.paste(0,mask=a.point(lambda v:255 if v<200 else 0))
bb=body.getbbox() or a.point(lambda v:255 if v>8 else 0).getbbox()
if not bb: sys.exit('vazio')
x0,y0,x1,y1=bb;w,h=x1-x0,y1-y0;s=int(max(w,h)*1.18);cx,cy=(x0+x1)//2,(y0+y1)//2
sq=Image.new('RGBA',(s,s),(0,0,0,0));sq.paste(im.crop((cx-s//2,cy-s//2,cx-s//2+s,cy-s//2+s)),(0,0))
sq.resize((240,240),Image.LANCZOS).save(sys.argv[2],'WEBP',quality=82,method=6)`,f,path.join(DIR,`${k}-${sx}.webp`)]);
    console.log(sx,k)}
  await p.context().close()}
await b.close()})();
