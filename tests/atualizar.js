/* Atualização automática PWA (0.92): sobe um servidor HTTP local real, alterna a versão em sw.js de 0.92 → 0.93 e confere que:
   (1) na 1ª instalação não recarrega;
   (2) com Ao vivo ativo não recarrega nem ao ocultar/trocar de aba;
   (3) sem Ao vivo recarrega ao ficar oculto e volta exatamente na mesma aba. */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const SW_SRC = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };

(async () => {
  let swTag = "atlas-v0.92";
  const srv = http.createServer((req, res) => {
    const p = req.url.split("?")[0];
    const rel = p === "/" ? "index.html" : p.replace(/^\/+/, "");
    if (rel === "sw.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(SW_SRC.replace(/atlas-v[\d.]+/, swTag));
    }
    const fp = path.join(ROOT, rel);
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404); return res.end();
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const BASE = `http://127.0.0.1:${srv.address().port}/index.html`;

  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", serviceWorkers: "allow" });
  const p = await ctx.newPage();
  const errs = [];
  let bad = 0;
  p.on("pageerror", e => errs.push("pageerror: " + e.message));

  try {
    await p.addInitScript(() => {
      try {
        localStorage.setItem("atlas-intro", "1");
        localStorage.setItem("atlas-conf", JSON.stringify({ lang: "pt", fig: "2d" }));
      } catch (_) {}
    });

    let navCount = 0;
    p.on("framenavigated", f => { if (f === p.mainFrame()) navCount++; });

    // 1) 1ª visita: instala SW inicial (sem controller prévio → não recarrega sozinho)
    await p.goto(BASE, { waitUntil: "domcontentloaded" });
    const hasSw = await p.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true).catch(() => false));
    await p.waitForTimeout(400);
    console.log("1ª instalação SW ready:", hasSw, "navs:", navCount);
    if (!hasSw || navCount !== 1) bad++;

    // 2ª carga já com controller ativo (had === true)
    await p.reload({ waitUntil: "domcontentloaded" });
    const ctrlBefore = await p.evaluate(() => !!navigator.serviceWorker.controller);
    console.log("controller ativo no 2º load:", ctrlBefore);
    if (!ctrlBefore) bad++;

    navCount = 0;
    await p.evaluate(() => {
      window.__aliveMark = "sess-1";
      setTab("treino");
      live = { w: { id: "live_t", date: isoDate(new Date()), title: "Ao vivo", items: [] }, i: 0, j: 0 };
    });
    await p.waitForTimeout(250);

    // 2) Publica nova versão 0.93 em sw.js com Ao vivo ativo
    swTag = "atlas-v0.93";
    await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    });
    await p.waitForFunction(() => swPending === true, null, { timeout: 20000 }).catch(() => {
      console.log("FALHA: swPending não ativou");
      bad++;
    });

    // Ocultar página e trocar de aba COM Ao vivo ativo → NÃO pode recarregar
    await p.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      setTab("ficha");
    });
    await p.waitForTimeout(400);
    const stillAlive = await p.evaluate(() => window.__aliveMark === "sess-1" && swPending === true && tab === "ficha");
    console.log("bloqueou reload durante Ao vivo:", stillAlive, "navs:", navCount);
    if (!stillAlive || navCount > 0) bad++;

    // 3) Encerra Ao vivo e oculta página → recarrega e volta na aba "ficha"
    const navP = p.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 });
    await p.evaluate(() => {
      live = null;
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await navP;
    await p.waitForTimeout(300);

    const afterReload = await p.evaluate(() => ({
      tab,
      fichaVis: !document.getElementById("tab-ficha").hidden,
      fresh: window.__aliveMark === undefined
    }));
    console.log("após reload seguro:", JSON.stringify(afterReload));
    if (afterReload.tab !== "ficha" || !afterReload.fichaVis || !afterReload.fresh) bad++;
  } finally {
    await ctx.close();
    await b.close();
    srv.close();
  }

  console.log("errs", errs);
  console.log(bad || errs.length ? "FALHOU" : "OK");
  process.exit(bad || errs.length ? 1 : 0);
})();
