/* T85 — Apresentação nova (carrossel infinito com academia contínua):
   - abre na 1ª vez, imagens (5 telas + academia) carregam;
   - 6 slides no navegador, 5 no app instalado (standalone, sem Instale);
   - último slide mostra "Começar"/"Get started"/"Empezar" no #inNext e fecha; sem #inStart separado;
   - arrastar e seta do teclado no último dão a volta; voltar no 1º dá a volta;
   - barra (#inNbar) e fundo (#inGymT) sem salto na volta;
   - 360×640 sem corte nos 3 idiomas (pt/en/es);
   - acessibilidade (role=dialog, aria-labelledby=inT0, aria-label i/n, clones aria-hidden, foco inicial #inNext);
   - noanim muda sem animar e desliga ciclo automático do insDemo. */
const BASE = process.env.BASE || "http://127.0.0.1:8765/index.html";
const { chromium } = require("playwright");

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const assert = (c, m) => { if (!c) throw new Error("FAIL: " + m); };

  // 1) Fresh mobile user PT (390x844, browser -> 6 slides incl. Instale)
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "pt-BR", colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => { errs.push("pt: " + e.message); console.error("PAGEERROR:", e.message); });
    const miss = [];
    p.on("response", r => { if (/intro\/|icon-512/.test(r.url()) && !r.ok()) miss.push(r.url()); });

    await p.addInitScript(() => { localStorage.setItem("atlas-login", "1"); localStorage.setItem("atlas-perfil", JSON.stringify({ done: true })); });
    await p.goto(BASE, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.waitForTimeout(450);

    const st0 = await p.evaluate(() => {
      const box = document.querySelector("#intro .in-box");
      const realSlides = [...document.querySelectorAll("#inTrack .in-s:not([data-clone])")];
      const clones = [...document.querySelectorAll("#inTrack .in-s[data-clone]")];
      const nb = document.getElementById("inNbar");
      return {
        role: box.getAttribute("role"),
        labelledBy: box.getAttribute("aria-labelledby"),
        t0: document.getElementById("inT0")?.textContent?.trim(),
        nReal: realSlides.length,
        nSlots: document.querySelectorAll("#inTrack .in-s").length,
        labelsOk: realSlides.every((s, i) => s.getAttribute("aria-label") === `${i + 1}/6`),
        clonesHidden: clones.length === 2 && clones.every(s => s.getAttribute("aria-hidden") === "true"),
        noStart: !document.getElementById("inStart"),
        skipVis: getComputedStyle(document.getElementById("inSkip")).display !== "none",
        nbarBars: nb ? nb.children.length : 0,
        nbarH: nb ? Math.round(nb.getBoundingClientRect().height) : 0,
        nextTxt: document.getElementById("inNext").textContent.trim(),
        gymImg: getComputedStyle(document.getElementById("inGymT")).backgroundImage,
        imgsLoaded: realSlides.flatMap(s => [...s.querySelectorAll("img")]).every(im => im.complete && im.naturalWidth > 0),
        noOld: !document.querySelector(".in-seam,.in-line,.in-hook,.in-hero,#inSpot,#inBars"),
      };
    });
    assert(st0.nReal === 6 && st0.nSlots === 8, "1a slots: " + JSON.stringify(st0));
    assert(st0.role === "dialog" && st0.labelledBy === "inT0" && st0.labelsOk && st0.clonesHidden, "1b a11y: " + JSON.stringify(st0));
    assert(st0.noStart && st0.skipVis && st0.nbarBars === 2 && st0.nbarH === 3, "1c controls/bar: " + JSON.stringify(st0));
    assert(st0.nextTxt === "Próximo" && /gym-dark\.webp/.test(st0.gymImg) && st0.noOld, "1d next/gym/cleanup: " + JSON.stringify(st0));
    assert(st0.imgsLoaded && miss.length === 0, "1e images: " + JSON.stringify({ imgsLoaded: st0.imgsLoaded, miss }));
    console.log("1 fresh layout, a11y & assets OK");

    // Step through to last slide -> #inNext becomes "Começar"
    for (let i = 0; i < st0.nReal - 1; i++) {
      await p.click("#inNext");
      await p.waitForTimeout(480);
    }
    const atLast = await p.evaluate(() => ({
      inI,
      ult: document.getElementById("intro").classList.contains("ult"),
      nextTxt: document.getElementById("inNext").textContent.trim(),
    }));
    assert(atLast.inI === 5 && atLast.ult && atLast.nextTxt === "Começar", "1f at last slide: " + JSON.stringify(atLast));
    console.log("2 last slide shows Começar OK:", atLast);

    // Measure gym & bar at wrap point: slot 7 (clone of slide 0) vs slot 1 (real slide 0) -> ZERO jump!
    const seam = await p.evaluate(() => {
      const t = document.getElementById("inTrack"), w = t.clientWidth;
      const read = (slot) => {
        t.style.scrollBehavior = "auto"; t.style.scrollSnapType = "none";
        t.scrollLeft = slot * w;
        inVisual();
        const gt = new DOMMatrix(getComputedStyle(document.getElementById("inGymT")).transform).m41;
        const b1 = new DOMMatrix(getComputedStyle(document.getElementById("inNbar").children[0]).transform).m41;
        const b2 = new DOMMatrix(getComputedStyle(document.getElementById("inNbar").children[1]).transform).m41;
        return { gt, b1, b2 };
      };
      const clone0 = read(7), real0 = read(1), cloneLast = read(0), realLast = read(6);
      t.style.scrollSnapType = ""; t.style.scrollBehavior = "";
      inJump(6);
      return {
        fwdGymDiff: Math.abs(clone0.gt - real0.gt),
        fwdBarDiff: Math.abs(clone0.b1 - real0.b1),
        backGymDiff: Math.abs(cloneLast.gt - realLast.gt),
        backBarDiff: Math.abs(cloneLast.b1 - realLast.b1),
      };
    });
    assert(seam.fwdGymDiff < 0.5 && seam.fwdBarDiff < 0.5 && seam.backGymDiff < 0.5 && seam.backBarDiff < 0.5, "2b wrap seam jump: " + JSON.stringify(seam));
    console.log("3 gym & bar zero-jump wrap OK:", seam);

    // Drag / scroll forward past last slide -> wraps to slide 0 (stays open!)
    await p.evaluate(() => { const t = document.getElementById("inTrack"); t.scrollTo({ left: t.scrollLeft + 260, behavior: "smooth" }); });
    await p.waitForTimeout(600);
    const wrappedDrag = await p.evaluate(() => ({
      hidden: document.getElementById("intro").hidden,
      inI,
      scrollLeft: Math.round(document.getElementById("inTrack").scrollLeft),
      clientW: document.getElementById("inTrack").clientWidth,
      inLock,
      nextTxt: document.getElementById("inNext").textContent.trim(),
    }));
    assert(!wrappedDrag.hidden && wrappedDrag.inI === 0 && !wrappedDrag.inLock && wrappedDrag.nextTxt === "Próximo", "3b drag wrap failed: " + JSON.stringify(wrappedDrag));
    assert(Math.abs(wrappedDrag.scrollLeft - wrappedDrag.clientW) <= 3, "3b drag wrap jump failed: " + JSON.stringify(wrappedDrag));
    console.log("4 drag past last wraps to 1st OK:", wrappedDrag);

    // Back from slide 0 wraps to last slide (5); ArrowRight from last slide wraps back to 0!
    await p.click("#inBack");
    await p.waitForTimeout(550);
    assert(await p.evaluate(() => inI === 5 && !inLock), "4b wrap back failed");
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(550);
    assert(await p.evaluate(() => inI === 0 && !inLock && !document.getElementById("intro").hidden), "4c ArrowRight wrap forward failed");

    // Go back to last slide and click #inNext ("Começar") -> CLOSES & persists atlas-intro=1!
    await p.click("#inBack");
    await p.waitForTimeout(550);
    await p.click("#inNext");
    await p.waitForTimeout(200);
    const closed = await p.evaluate(() => ({ hidden: document.getElementById("intro").hidden, ls: localStorage.getItem("atlas-intro") }));
    assert(closed.hidden && closed.ls === "1", "5 Começar (#inNext on last) close failed: " + JSON.stringify(closed));
    console.log("5 Começar (#inNext on last) closes + persists OK");

    // Reopen from Settings & test Pular
    await p.evaluate(() => { localStorage.removeItem("atlas-intro"); setTab("conf"); });
    await p.click('[data-cact="intro"]');
    await p.waitForSelector("#intro:not([hidden])");
    await p.click("#inSkip");
    await p.waitForTimeout(150);
    const skipped = await p.evaluate(() => ({ hidden: document.getElementById("intro").hidden, ls: localStorage.getItem("atlas-intro") }));
    assert(skipped.hidden && skipped.ls === "1", "5b Skip close failed: " + JSON.stringify(skipped));
    await ctx.close();
  }

  // 2) Standalone (no Instale slide -> 5 slides; #inNext on 5th shows "Get started" and closes) + noanim
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: "en-US", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("standalone: " + e.message));
    await p.addInitScript(() => {
      localStorage.setItem("atlas-conf", JSON.stringify({ lang: "en", theme: "light", noanim: true }));
      const mm = window.matchMedia.bind(window);
      window.matchMedia = q => /standalone/.test(q) ? { matches: true, media: q, addEventListener(){}, removeEventListener(){} } : mm(q);
    });
    await p.goto(BASE + "?intro", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.waitForTimeout(200);
    const sa = await p.evaluate(() => ({
      nReal: document.querySelectorAll("#inTrack .in-s:not([data-clone])").length,
      instCount: document.querySelectorAll("#insDemo").length,
      sb: getComputedStyle(document.getElementById("inTrack")).scrollBehavior,
      h0: document.querySelector("#inT0")?.textContent?.trim(),
      gymImg: getComputedStyle(document.getElementById("inGymT")).backgroundImage,
    }));
    assert(sa.nReal === 5 && sa.instCount === 0, "6 standalone expected 5 slides without install: " + JSON.stringify(sa));
    assert(sa.sb === "auto" && /gym-light\.webp/.test(sa.gymImg), "6 noanim/light gym: " + JSON.stringify(sa));
    assert(/guesswork/i.test(sa.h0), "6 EN translation: " + sa.h0);

    // Wrap back 0 -> 4 instantly with noanim, check "Get started" (and .ult NOT set since not install slide), then click closes!
    await p.click("#inBack");
    await p.waitForTimeout(100);
    const saLast = await p.evaluate(() => ({
      inI,
      nextTxt: document.getElementById("inNext").textContent.trim(),
      ult: document.getElementById("intro").classList.contains("ult"),
    }));
    assert(saLast.inI === 4 && saLast.nextTxt === "Get started" && !saLast.ult, "6b standalone last slide: " + JSON.stringify(saLast));
    await p.click("#inNext");
    await p.waitForTimeout(150);
    assert(await p.evaluate(() => document.getElementById("intro").hidden), "6c standalone #inNext on last must close");
    console.log("6 standalone (5 slides) + noanim + EN OK");
    await ctx.close();
  }

  // 3) 360x640 across all 3 languages (pt/en/es): nothing clipped horizontally or behind bottom buttons
  for (const [lang, loc, wantStart] of [["pt", "pt-BR", "Começar"], ["en", "en-US", "Get started"], ["es", "es-ES", "Empezar"]]) {
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: loc, colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(`360-${lang}: ` + e.message));
    await p.addInitScript(l => {
      localStorage.setItem("atlas-conf", JSON.stringify({ lang: l, theme: "dark", noanim: true }));
    }, lang);
    await p.goto(BASE + "?intro", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.waitForTimeout(250);
    for (let i = 0; i < 6; i++) {
      await p.evaluate(idx => inGo(idx), i);
      await p.waitForTimeout(80);
      const fit = await p.evaluate(idx => {
        const sl = document.querySelectorAll("#inTrack .in-s:not([data-clone])")[idx];
        const tr = document.getElementById("inTrack").getBoundingClientRect();
        const bot = document.querySelector("#intro .in-bot").getBoundingClientRect();
        const txt = sl.querySelector(".in-txt").getBoundingClientRect();
        const ovX = sl.scrollWidth > sl.clientWidth + 1;
        // Slide 0..4 must fit completely without vertical scroll; slide 5 (install) may scroll cleanly inside .in-s without being behind .in-bot
        if (idx === 5) sl.scrollTop = sl.scrollHeight;
        const lastEl = sl.querySelector(".in-txt > :last-child");
        const lastBot = lastEl ? lastEl.getBoundingClientRect().bottom : txt.bottom;
        return {
          idx, ovX,
          sw: sl.scrollWidth, cw: sl.clientWidth,
          sh: sl.scrollHeight, ch: sl.clientHeight,
          lastBot: Math.round(lastBot),
          trBot: Math.round(tr.bottom),
          botTop: Math.round(bot.top),
          nextTxt: document.getElementById("inNext").textContent.trim(),
        };
      }, i);
      assert(!fit.ovX, `7 360x640 ${lang} slide ${i} overflow-x: ${JSON.stringify(fit)}`);
      assert(fit.trBot <= fit.botTop + 1 && fit.lastBot <= fit.trBot + 2, `7 360x640 ${lang} slide ${i} clipped/under bot: ${JSON.stringify(fit)}`);
      if (i < 5) assert(fit.sh <= fit.ch + 2, `7 360x640 ${lang} slide ${i} needs unexpected scroll: ${JSON.stringify(fit)}`);
      if (i === 5) assert(fit.nextTxt === wantStart, `7 360x640 ${lang} last btn: ${fit.nextTxt}`);
    }
    console.log(`7 360x640 ${lang} all 6 slides fit OK`);
    await ctx.close();
  }

  // 4) PC desktop (1280x800, ES, light, noanim): initial focus on #inNext, modal box centered, insDemo noanim off
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("es-pc: " + e.message));
    await p.addInitScript(() => {
      localStorage.setItem("atlas-conf", JSON.stringify({ lang: "es", theme: "light", noanim: true }));
    });
    await p.goto(BASE + "?intro", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.waitForTimeout(120);
    const focusId = await p.evaluate(() => document.activeElement && document.activeElement.id);
    assert(focusId === "inNext", "8 PC initial focus expected inNext, got " + focusId);
    await p.click("#inBack"); // jumps directly to Instale (last slide)
    await p.waitForTimeout(150);
    const es = await p.evaluate(() => ({
      h0: document.querySelector("#inT0")?.textContent?.trim(),
      hasInst: !!document.getElementById("insDemo"),
      insTZero: insT === 0,
      boxW: Math.round(document.querySelector("#intro .in-box").getBoundingClientRect().width),
      nextTxt: document.getElementById("inNext").textContent.trim(),
    }));
    assert(/tanteo/i.test(es.h0) && es.hasInst && es.insTZero && es.boxW === 440 && es.nextTxt === "Empezar", "8 ES PC + noanim failed: " + JSON.stringify(es));
    console.log("8 ES PC + focus + noanim insDemo OK");
    await ctx.close();
  }

  assert(errs.length === 0, "pageerrors: " + JSON.stringify(errs));
  console.log("errs [] OK");
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
