/* 1.76: braço acima da cabeça visto de trás — o deltoide da frente e o peito não podem aparecer em lascas por cima das costas.
   Conta os pontos laranja (sinergistas) na faixa dos ombros vista por trás; parado, a regra não pode agir. */
const {chromium}=require("playwright");const BASE=process.env.BASE||"http://localhost:8765/index.html";let bad=0;
const ok=(c,m,x)=>{console.log(c?"ok ":"ERRO",m,x===undefined?"":x);if(!c)bad++};
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
for(const sx of ["m","f"]){const p=await (await b.newContext({viewport:{width:390,height:844},colorScheme:"dark"})).newPage();p.on("pageerror",e=>ok(false,"erro na página",e.message));p.on("console",m=>/THREE.*(shader|program)/i.test(m.text())&&ok(false,"shader",m.text().slice(0,120)));
  await p.addInitScript(s=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-sex",s);localStorage.setItem("atlas-conf",JSON.stringify({fig:"3d"}))},sx);
  await p.goto(BASE);await p.waitForFunction(()=>window.V3&&V3.rigReady(),null,{timeout:120000});
  await p.evaluate(()=>{selectMuscle("peito_superior")});await p.waitForTimeout(400);await p.evaluate(()=>{selectExercise(0);peek=true;render()});await p.waitForTimeout(1200);
  await p.evaluate(()=>{V3.motion("scaption",{play:false});V3.still(1);const a=V3.jointPos("ombro_e"),c=V3.jointPos("ombro_d");V3.setTarget([(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2]);V3.place(0,.2,-.8)});await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>[...document.querySelectorAll("#tab-atlas canvas")].map(c=>c.getBoundingClientRect()).sort((a,b)=>b.width-a.width)[0].toJSON());
  const png=(await p.screenshot({clip:{x:r.x,y:r.y+r.height*.36,width:r.width,height:r.height*.2}})).toString("base64");
  const n=await p.evaluate(async s=>{const i=new Image();i.src="data:image/png;base64,"+s;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;const x=c.getContext("2d");x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let k=0;for(let j=0;j<d.length;j+=4)if(d[j]>150&&d[j+2]<100)k++;return k},png);
  console.log(sx,"pontos coloridos nos ombros:",n);ok(n<+(process.env.MAX||260),"ombro limpo visto de trás ("+sx+")",n);if(process.env.OUT)require("fs").writeFileSync(process.env.OUT+sx+".png",Buffer.from(png,"base64"));await p.close()}
await b.close();console.log(bad?"FALHOU":"OK");process.exit(bad?1:0)})();
