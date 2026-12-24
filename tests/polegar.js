/* T88: simetria do polegar nas pegadas (masculino e feminino, rosca/agach/terra, u=0.1/0.45/0.9).
   Em rig-4.json / rig-f-4.json o eixo rot de cmc1_d nao e espelho de cmc1_e: sem inversao, o polegar direito abre
   em vez de fechar. A distancia entre if1_<lado> e mcf3_<lado> nas duas maos deve diferir menos de 8 mm. */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:8765/index.html";
const SHOT_PREFIX = process.env.SHOT_PREFIX || "";
if (SHOT_PREFIX) fs.mkdirSync(path.dirname(SHOT_PREFIX), { recursive: true });

const EXS = ["rosca", "agach", "terra"];
const US = [0.1, 0.45, 0.9];
const MAX_DIFF_MM = 8;

(async () => {
  const b = await chromium.launch({
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const errs = [];
  let bad = 0;
  const ok = (c, m) => {
    console.log((c ? " ok  " : "FALHA") + " " + m);
    if (!c) bad++;
  };

  for (const sx of ["m", "f"]) {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: "pt-BR",
      colorScheme: "dark",
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(`${sx}: ${e.message}`));
    await p.addInitScript((s) => {
      localStorage.setItem("atlas-intro", "1");
      localStorage.setItem("atlas-sex", s);
      localStorage.setItem("atlas-conf", JSON.stringify({ fig: "3d" }));
    }, sx);
    await p.goto(BASE);
    await p.waitForFunction(() => window.V3 && V3.keys().length > 10, null, { timeout: 90000 });

    for (const ex of EXS) {
      await p.evaluate((k) => openHowPage(FAMBY[k], {}), ex);
      await p.waitForFunction(() => HP && !HPbusy && HP.rigReady(), null, { timeout: 90000 });
      await p.waitForTimeout(300);

      for (const u of US) {
        const m = await p.evaluate((uu) => {
          HP.still(uu);
          const g = (id) => HP.jointPos(id);
          const dist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000 : null);
          const dd = dist(g("if1_d"), g("mcf3_d"));
          const de = dist(g("if1_e"), g("mcf3_e"));
          return { dd, de, diff: dd != null && de != null ? Math.abs(dd - de) : null };
        }, u);
        const pass = m.diff != null && m.diff < MAX_DIFF_MM;
        ok(
          pass,
          `${sx} ${ex} u=${u}: dir=${m.dd == null ? "?" : m.dd.toFixed(1)}mm esq=${m.de == null ? "?" : m.de.toFixed(1)}mm diff=${m.diff == null ? "?" : m.diff.toFixed(1)}mm (< ${MAX_DIFF_MM}mm)`
        );
      }

      if (SHOT_PREFIX && ex === "rosca") {
        await p.evaluate(() => {
          HP.still(0.45);
          const d = HP.jointPos("mcf3_d"), e = HP.jointPos("mcf3_e");
          HP.setTarget([(d[0] + e[0]) / 2, (d[1] + e[1]) / 2, (d[2] + e[2]) / 2]);
          HP.place(0, 0.08, 0.72);
        });
        await p.waitForTimeout(600);
        await p.screenshot({ path: `${SHOT_PREFIX}${sx}-rosca-maos.png`, clip: { x: 0, y: 60, width: 390, height: 390 } });
      }

      await p.evaluate(() => closeHowPage());
      await p.waitForTimeout(200);
    }

    await ctx.close();
  }

  console.log("errs", JSON.stringify(errs));
  console.log(bad || errs.length ? `FALHOU (${bad})` : "OK");
  await b.close();
  process.exit(bad || errs.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
