/* T81 — Menu de baixo em pílula (variante C): medidas em 320/390/430 px, pt/en/es, claro/escuro, letra grande,
   toque e arraste nas 4 abas, alça #pGrab, toque fora passa para o conteúdo, nome acessível, alvos >= 44 px,
   sem estouro horizontal, fim da rolagem visível, nav-up e PC preservados. */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:8765/index.html";
const SHOT_DIR = process.env.PILULA_OUT || "";
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

let bad = 0;
const errs = [];
const chk = (ok, msg) => {
  console.log((ok ? " ok  " : " ERRO") + " " + msg);
  if (!ok) bad++;
};

const TABS = ["atlas", "ficha", "treino", "prog"];
const NAMES = {
  pt: ["Atlas", "Treinos", "Hoje", "Progresso"],
  en: ["Atlas", "Workouts", "Today", "Progress"],
  es: ["Atlas", "Entrenos", "Hoy", "Progreso"],
};

(async () => {
  const browser = await chromium.launch();

  const makePage = async ({ w, h, theme, lang, fsMode }) => {
    const loc = lang === "en" ? "en-US" : lang === "es" ? "es-ES" : "pt-BR";
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      isMobile: w <= 900,
      hasTouch: w <= 900,
      deviceScaleFactor: 2,
      colorScheme: theme,
      locale: loc,
      timezoneId: "America/Sao_Paulo",
      serviceWorkers: "block",
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(`${w}/${theme}/${lang}: ${e.message}`));
    await p.addInitScript(
      ({ lang, theme, fsMode }) => {
        localStorage.setItem("atlas-intro", "1");
        localStorage.setItem("atlas-login", "1");
        localStorage.setItem(
          "atlas-conf",
          JSON.stringify({ lang, theme, fig: "2d", fs: fsMode || "m" })
        );
        navigator.vibrate = () => {
          window.__vib = (window.__vib || 0) + 1;
          return true;
        };
      },
      { lang, theme, fsMode }
    );
    await p.goto(BASE);
    await p.waitForTimeout(450);
    await p.evaluate(() => {
      const ob = document.getElementById("onboard");
      if (ob) ob.hidden = true;
    });
    return { ctx, p };
  };

  // 1) Geometria em 320, 390 e 430 px × dark/light (+ prints em 390 e 320)
  for (const vp of [
    { w: 320, h: 640 },
    { w: 390, h: 844 },
    { w: 430, h: 932 },
  ]) {
    for (const theme of ["dark", "light"]) {
      const { ctx, p } = await makePage({ w: vp.w, h: vp.h, theme, lang: "pt" });

      for (let i = 0; i < TABS.length; i++) {
        const t = TABS[i];
        await p.evaluate((t) => setTab(t, true), t);
        await p.waitForTimeout(250);

        const m = await p.evaluate(
          ({ vpW, vpH, idx, t }) => {
            const bar = document.querySelector(".btabs");
            const br = bar.getBoundingClientRect();
            const bcs = getComputedStyle(bar);
            const th = bar.querySelector(".btabs-th");
            const thr = th.getBoundingClientRect();
            const thX = new DOMMatrix(getComputedStyle(th).transform).m41;
            const btns = [...bar.querySelectorAll("button[data-tab]")].map((b) => {
              const r = b.getBoundingClientRect();
              const sp = b.querySelector(".bt-t");
              const sr = sp.getBoundingClientRect();
              const sc = getComputedStyle(sp);
              const sv = b.querySelector("svg").getBoundingClientRect();
              return {
                tab: b.dataset.tab,
                cur: b.getAttribute("aria-current") === "page",
                w: Math.round(r.width * 10) / 10,
                h: Math.round(r.height * 10) / 10,
                top: Math.round(r.top * 10) / 10,
                left: Math.round(r.left * 10) / 10,
                right: Math.round(r.right * 10) / 10,
                sw: b.scrollWidth,
                cw: b.clientWidth,
                txt: b.textContent.trim(),
                spDisp: sc.display,
                spOp: parseFloat(sc.opacity),
                spW: Math.round(sr.width * 10) / 10,
                spH: Math.round(sr.height * 10) / 10,
                spRight: Math.round(sr.right * 10) / 10,
                spLeft: Math.round(sr.left * 10) / 10,
                svgRight: Math.round(sv.right * 10) / 10,
              };
            });
            const pg = document.getElementById("pGrab");
            const pgr = pg.getBoundingClientRect();
            const pgc = getComputedStyle(pg);
            const pgi = pg.querySelector("i").getBoundingClientRect();
            const hitL = document.elementFromPoint(4, br.top + br.height / 2);
            const hitR = document.elementFromPoint(vpW - 4, br.top + br.height / 2);
            return {
              swDoc: document.documentElement.scrollWidth,
              barW: Math.round(br.width * 10) / 10,
              barH: Math.round(br.height * 10) / 10,
              barLeft: Math.round(br.left * 10) / 10,
              barRight: Math.round(vpW - br.right * 10 / 10),
              barRightGap: Math.round((vpW - br.right) * 10) / 10,
              barBot: Math.round((vpH - br.bottom) * 10) / 10,
              barRad: parseFloat(bcs.borderTopLeftRadius),
              thW: Math.round(thr.width * 10) / 10,
              thH: Math.round(thr.height * 10) / 10,
              thX: Math.round(thX * 10) / 10,
              btns,
              pgVis: pgc.visibility,
              pgW: Math.round(pgr.width * 10) / 10,
              pgH: Math.round(pgr.height * 10) / 10,
              pgBot: Math.round(pgr.bottom * 10) / 10,
              pgGapAbovePill: Math.round((br.top - pgi.bottom) * 10) / 10,
              passThroughL: !(hitL && hitL.closest(".btabs")),
              passThroughR: !(hitR && hitR.closest(".btabs")),
              wantX: 5 + idx * 54,
            };
          },
          { vpW: vp.w, vpH: vp.h, idx: i, t }
        );

        const tag = `${vp.w} ${theme} ${t}`;
        chk(m.swDoc <= vp.w, `${tag}: sem estouro horizontal (scrollWidth=${m.swDoc})`);
        chk(
          Math.abs(m.barW - 302) <= 1 &&
            Math.abs(m.barH - 60) <= 1 &&
            m.barRad >= 30 &&
            Math.abs(m.barBot - 14) <= 1,
          `${tag}: pílula 302×60 bottom=14 raio total (${m.barW}×${m.barH} b=${m.barBot} r=${m.barRad})`
        );
        chk(
          Math.abs(m.barLeft - m.barRightGap) <= 1 && m.barLeft >= 8 && m.barRightGap >= 8,
          `${tag}: centrada com >=8px de folga (L=${m.barLeft}, R=${m.barRightGap})`
        );
        chk(
          Math.abs(m.thW - 130) <= 1 && Math.abs(m.thH - 50) <= 1 && Math.abs(m.thX - m.wantX) <= 1,
          `${tag}: polegar 130×50 em x=${m.wantX} (veio ${m.thW}×${m.thH} x=${m.thX})`
        );

        const active = m.btns[i];
        const inactives = m.btns.filter((_, j) => j !== i);
        chk(
          Math.abs(active.w - 130) <= 1 &&
            inactives.every((b) => Math.abs(b.w - 54) <= 1) &&
            m.btns.every((b) => b.w >= 44 && b.h >= 44),
          `${tag}: ativo 130px, demais 54px, todos >=44px (${m.btns.map((b) => b.w + "x" + b.h).join(", ")})`
        );
        chk(
          m.btns.every((b, j) => b.spDisp !== "none" && b.txt === NAMES.pt[j]) &&
            inactives.every((b) => b.spW <= 1 && b.spH <= 1) &&
            active.spOp === 1 &&
            active.sw <= active.cw + 1 &&
            active.spRight <= active.right - 1 &&
            active.spLeft >= active.svgRight - 1,
          `${tag}: nomes acessíveis (sem display:none) e rótulo ativo cabe sem cortar`
        );
        chk(
          m.passThroughL && m.passThroughR,
          `${tag}: toque fora da pílula passa para o conteúdo (L=${m.passThroughL}, R=${m.passThroughR})`
        );

        if (t === "atlas") {
          const minBtnTop = Math.min(...m.btns.map((b) => b.top));
          chk(
            m.pgVis === "visible" &&
              m.pgH >= 44 &&
              m.pgW >= 44 &&
              m.pgBot <= minBtnTop &&
              Math.abs(m.pgGapAbovePill - 6) <= 1.5,
            `${tag}: #pGrab visível, 44px, sem cobrir botões, risquinho 6px acima (h=${m.pgH}, bot=${m.pgBot}<=${minBtnTop}, gap=${m.pgGapAbovePill})`
          );
        } else {
          chk(m.pgVis === "hidden", `${tag}: #pGrab escondido fora do Atlas (${m.pgVis})`);
        }

        if (SHOT_DIR && (vp.w === 390 || vp.w === 320)) {
          await p.screenshot({ path: path.join(SHOT_DIR, `${vp.w}-${theme}-${t}.png`) });
        }
      }

      // Fim da rolagem não fica escondido atrás da pílula (Configurações tem conteúdo rolável)
      await p.evaluate(() => setTab("conf", true));
      await p.waitForTimeout(250);
      const scrollEnd = await p.evaluate(() => {
        const sec = document.getElementById("tab-conf");
        sec.scrollTop = sec.scrollHeight;
        const bar = document.querySelector(".btabs").getBoundingClientRect();
        const wrap = sec.querySelector(".wrap");
        const last = [...wrap.children].filter((el) => getComputedStyle(el).display !== "none").pop();
        const lr = last.getBoundingClientRect();
        return { lastBot: Math.round(lr.bottom), barTop: Math.round(bar.top) };
      });
      chk(
        scrollEnd.lastBot <= scrollEnd.barTop + 2,
        `${vp.w} ${theme}: fim da rolagem acima da pílula (${JSON.stringify(scrollEnd)})`
      );

      await ctx.close();
    }
  }

  // 2) pt / en / es + letra grande (CONF.fs = "l") em 320 e 390 px: Progresso/Progress/Progreso cabem em 130 px
  for (const lang of ["pt", "en", "es"]) {
    for (const fsMode of ["m", "l"]) {
      const { ctx, p } = await makePage({ w: 320, h: 640, theme: "dark", lang, fsMode });
      await p.evaluate(() => setTab("prog", true));
      await p.waitForTimeout(250);
      const r = await p.evaluate(() => {
        const b = document.querySelector('.btabs [data-tab="prog"]');
        const br = b.getBoundingClientRect();
        const sp = b.querySelector(".bt-t");
        const sr = sp.getBoundingClientRect();
        const sv = b.querySelector("svg").getBoundingClientRect();
        const names = [...document.querySelectorAll(".btabs [data-tab]")].map((x) => ({
          t: x.textContent.trim(),
          d: getComputedStyle(x.querySelector(".bt-t")).display,
        }));
        return {
          fsL: document.documentElement.classList.contains("fs-l"),
          w: Math.round(br.width * 10) / 10,
          sw: b.scrollWidth,
          cw: b.clientWidth,
          spW: Math.round(sr.width * 10) / 10,
          fits: sr.right <= br.right - 1 && sr.left >= sv.right - 1 && b.scrollWidth <= b.clientWidth + 1,
          txt: sp.textContent.trim(),
          names,
        };
      });
      chk(
        Math.abs(r.w - 130) <= 1 &&
          r.fits &&
          r.txt === NAMES[lang][3] &&
          r.names.every((n, j) => n.d !== "none" && n.t === NAMES[lang][j]),
        `i18n ${lang} fs=${fsMode}: "${r.txt}" cabe em ${r.w}px sem cortar (${JSON.stringify({ sw: r.sw, cw: r.cw, spW: r.spW })})`
      );
      await ctx.close();
    }
  }

  // 3) Toque, arraste nas 4 abas (com elástico e buzz), FLIP, nav-up e Reduzir animações
  {
    const { ctx, p } = await makePage({ w: 390, h: 844, theme: "dark", lang: "pt" });
    const cdp = await ctx.newCDPSession(p);
    const T = (type, x, y) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });

    // Toque nas 4 abas
    for (const idx of [1, 2, 3, 0]) {
      const t = TABS[idx];
      await p.tap(`.btabs [data-tab="${t}"]`);
      await p.waitForTimeout(360);
      const st = await p.evaluate(() => {
        const th = document.querySelector(".btabs-th");
        return {
          tab,
          x: Math.round(new DOMMatrix(getComputedStyle(th).transform).m41),
          curW: Math.round(document.querySelector('.btabs [aria-current="page"]').getBoundingClientRect().width),
        };
      });
      chk(
        st.tab === t && Math.abs(st.x - (5 + idx * 54)) <= 1 && st.curW === 130,
        `toque -> ${t}: x=${st.x} (esperado ${5 + idx * 54}), w=${st.curW}`
      );
    }

    // Arraste da aba 0 até a aba 3 com elástico além do fim e volta à aba 0
    await p.evaluate(() => {
      window.__vib = 0;
    });
    const b0 = await p.evaluate(() => {
      const r = document.querySelector('.btabs [data-tab="atlas"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await T("touchStart", b0.x, b0.y);
    for (let i = 1; i <= 12; i++) {
      await T("touchMove", b0.x + (210 * i) / 12, b0.y);
      await p.waitForTimeout(16);
    }
    const overR = await p.evaluate(() => ({
      px: Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".btabs-th")).transform).m41),
      vib: window.__vib || 0,
    }));
    await T("touchEnd", b0.x + 210, b0.y);
    await p.waitForTimeout(550);
    const afterR = await p.evaluate(() => ({
      tab,
      x: Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".btabs-th")).transform).m41),
    }));
    chk(
      overR.px > 167 && overR.vib >= 3 && afterR.tab === "prog" && Math.abs(afterR.x - 167) <= 1,
      `arraste 0->3 com elástico e buzz (overR=${JSON.stringify(overR)}, fim=${JSON.stringify(afterR)})`
    );

    // Arraste de volta 3 -> 0 com elástico à esquerda
    const b3 = await p.evaluate(() => {
      const r = document.querySelector('.btabs [data-tab="prog"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await T("touchStart", b3.x, b3.y);
    for (let i = 1; i <= 12; i++) {
      await T("touchMove", b3.x - (210 * i) / 12, b3.y);
      await p.waitForTimeout(16);
    }
    const overL = await p.evaluate(
      () => Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".btabs-th")).transform).m41)
    );
    await T("touchEnd", b3.x - 210, b3.y);
    await p.waitForTimeout(550);
    const afterL = await p.evaluate(() => ({
      tab,
      x: Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".btabs-th")).transform).m41),
    }));
    chk(
      overL < 5 && afterL.tab === "atlas" && Math.abs(afterL.x - 5) <= 1,
      `arraste 3->0 com elástico (overL=${overL}, fim=${JSON.stringify(afterL)})`
    );

    // nav-up (menu no topo) continua igual
    await p.evaluate(() => {
      listOpen = true;
      sheetHid = false;
      render();
    });
    await p.waitForTimeout(500);
    const navUp = await p.evaluate(() => {
      const bar = document.querySelector(".btabs");
      const r = bar.getBoundingClientRect();
      const ws = [...bar.querySelectorAll("[data-tab]")].map((b) => Math.round(b.getBoundingClientRect().width));
      return {
        up: document.documentElement.classList.contains("nav-up"),
        top: Math.round(r.top),
        h: Math.round(r.height),
        pgDisp: getComputedStyle(document.getElementById("pGrab")).display,
        equalW: Math.max(...ws) - Math.min(...ws) <= 2,
      };
    });
    chk(
      navUp.up && navUp.top < 40 && navUp.h === 44 && navUp.pgDisp === "none" && navUp.equalW,
      `nav-up preservado (${JSON.stringify(navUp)})`
    );

    // Volta para baixo e confere Reduzir animações
    await p.evaluate(() => {
      CONF.noanim = true;
      applyConf();
      listOpen = false;
      render();
    });
    await p.waitForTimeout(150);
    const noAnim = await p.evaluate(async () => {
      setTab("treino");
      await Promise.resolve();
      const th = document.querySelector(".btabs-th");
      const lbl = document.querySelector('.btabs [data-tab="treino"] .bt-t');
      return {
        thDur: getComputedStyle(th).transitionDuration,
        lblAnim: getComputedStyle(lbl).animationName,
        x: Math.round(new DOMMatrix(getComputedStyle(th).transform).m41),
      };
    });
    chk(
      noAnim.thDur === "0s" && noAnim.lblAnim === "none" && noAnim.x === 113,
      `Reduzir animações sem movimento (${JSON.stringify(noAnim)})`
    );

    await ctx.close();
  }

  // 4) PC (>900px) inalterado: .btabs oculta, .htabs visível
  {
    const { ctx, p } = await makePage({ w: 1280, h: 800, theme: "dark", lang: "pt" });
    const pc = await p.evaluate(() => ({
      btDisp: getComputedStyle(document.querySelector(".btabs")).display,
      htDisp: getComputedStyle(document.querySelector(".htabs")).display,
    }));
    chk(pc.btDisp === "none" && pc.htDisp !== "none", `PC preservado (${JSON.stringify(pc)})`);
    await ctx.close();
  }

  console.log("errs", JSON.stringify(errs));
  console.log(bad || errs.length ? `FALHOU (${bad})` : "OK");
  await browser.close();
  process.exit(bad || errs.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
