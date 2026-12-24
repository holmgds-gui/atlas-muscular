const CACHE="atlas-v1.80";
/* the 3D body and Three.js are big and rarely change: they live in their own cache that survives app updates
   (a new model gets a new file name, corpo-14.glb / corpo-f-12.glb, and a new cache name, which drops the old model) */
const C3D="atlas-3d-14";   // 1.65: corpo-15 / corpo-f-13 / ossos-4 / ossos-f-5 = the same models with lossless meshopt compression
//   // 0.76: corpo-14.glb / corpo-f-12.glb (skin weights); drops the older models kept since 0.60
// (before)   // 0.43: Three.js now comes from the app itself (vendor/three); same cache name so the models are not downloaded again
const CORE=["./","./index.html","./manifest.webmanifest","./icon-180.png","./icon-192.png","./icon-512.png","./icon-mask-512.png","./logo.png","./logo-l.png","./design2.css?v=1.80","./design2.js?v=1.80","./logo-m.png","./how/pt.json","./how/en.json","./how/es.json","./sync.js","./anilhas/barra.webp","./anilhas/kg10.webp","./anilhas/kg15.webp","./anilhas/kg1_25.webp","./anilhas/kg20.webp","./anilhas/kg25.webp","./anilhas/kg2_5.webp","./anilhas/kg5.webp","./anilhas/lb10.webp","./anilhas/lb25.webp","./anilhas/lb2_5.webp","./anilhas/lb35.webp","./anilhas/lb45.webp","./anilhas/lb5.webp","./anilhas/x10.webp","./anilhas/x15.webp","./anilhas/x20.webp","./anilhas/x25.webp","./anilhas/x5.webp","./anilhas/xl5.webp","./anilhas/xl10.webp","./anilhas/xl15.webp","./anilhas/xl20.webp","./anilhas/xl25.webp","./fonts/fonts.css","./fonts/barlow-condensed-latin-500-normal.woff2","./fonts/barlow-condensed-latin-600-normal.woff2","./fonts/barlow-condensed-latin-700-italic.woff2","./fonts/barlow-condensed-latin-700-normal.woff2","./fonts/barlow-condensed-latin-800-italic.woff2","./fonts/barlow-condensed-latin-800-normal.woff2","./fonts/barlow-condensed-latin-900-italic.woff2","./fonts/barlow-condensed-latin-900-normal.woff2","./fonts/barlow-latin-400-normal.woff2","./fonts/barlow-latin-500-normal.woff2","./fonts/barlow-latin-600-normal.woff2","./fonts/barlow-latin-700-normal.woff2","./fonts/big-shoulders-display-latin-700-normal.woff2","./fonts/big-shoulders-display-latin-800-normal.woff2","./fonts/big-shoulders-display-latin-900-normal.woff2"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:"no-cache"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==C3D).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  // network first for the page (so updates arrive), cache fallback offline
  if(req.mode==="navigate"){
    const app=/\/(index\.html)?$/.test(new URL(req.url).pathname);   // only the app page itself is kept as the offline copy (0.61)
    e.respondWith(fetch(req.url,{cache:"no-cache",credentials:"same-origin"}).then(r=>{if(r.ok&&app&&r.type==="basic"){const c=r.clone();caches.open(CACHE).then(k=>k.put("./index.html",c))}return r}).catch(()=>caches.match("./index.html")));
    return;
  }
  if(/\.glb$/.test(req.url)||req.url.includes("/vendor/three/")){
    e.respondWith(caches.open(C3D).then(c=>c.match(req).then(hit=>hit||fetch(req).then(r=>{if(r.ok)c.put(req,r.clone());return r}))));return}
  // other sites (Google sign-in, the Firestore database, photos; fonts and the Firebase code are kept): straight to the network, never cached (0.23)
  const u=new URL(req.url);
  if(u.origin!==location.origin&&!/^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.(googleapis|gstatic)\.com\/)/.test(req.url))return;
  // cache first for icons, fonts, the Firebase code and everything else of the app
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(k=>k.put(req,c))}return r})));   // errors are never cached (0.61)
});
