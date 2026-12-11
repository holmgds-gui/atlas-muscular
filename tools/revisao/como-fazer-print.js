/* Print da página "Como fazer" (agachamento) no celular, tema escuro e claro, com o botão de vista girado 3 vezes.
     node tools/revisao/como-fazer-print.js /pasta/de/saida    → ui-dark.png e ui-light.png */
const {chromium}=require('playwright');const S=process.argv[2];
(async()=>{const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
for(const theme of ['dark','light']){const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'pt-BR',colorScheme:theme})).newPage();
await p.addInitScript(()=>{localStorage.setItem("atlas-intro","1");localStorage.setItem("atlas-sex","m");localStorage.setItem("atlas-conf",JSON.stringify({fig:"3d"}))});
await p.goto((process.env.BASE||'http://localhost:8765/index.html'));await p.waitForTimeout(1500);
await p.evaluate(()=>openHowPage(FAMBY.agach,{}));await p.waitForFunction(()=>HP&&!HPbusy&&HP.rigReady()&&HP.motionInfo(),null,{timeout:120000});await p.waitForTimeout(1500);
if(theme==='dark'){await p.click('[data-hpang="next"]');await p.click('[data-hpang="next"]');await p.click('[data-hpang="next"]');await p.waitForTimeout(1200)}
await p.screenshot({path:`${S}/ui-${theme}.png`,clip:{x:0,y:0,width:390,height:620}});await p.close()}
await b.close()})();
