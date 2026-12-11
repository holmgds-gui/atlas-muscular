/* Carrossel infinito V3: abre na 1ª vez, imagens carregam, sem caixa nos textos, última->primeira, arrastar não trava, Começar/Pular marcam atlas-intro, standalone sem Instale, noanim sem automático. */
const BASE = process.env.BASE || "http://127.0.0.1:8765/index.html";
const { chromium } = require("playwright");

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const assert = (c, m) => { if (!c) throw new Error("FAIL: " + m); };

  // 1) Fresh mobile user PT (browser -> 6 slides incl. Instale)
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "pt-BR", colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => { errs.push("pt: " + e.message); console.error("PAGEERROR:", e.message); });
    const miss = [];
    p.on("response", r => { if (/intro\/|icon-512/.test(r.url()) && !r.ok()) miss.push(r.url()); });

    await p.addInitScript(() => { localStorage.setItem("atlas-login", "1"); localStorage.setItem("atlas-perfil", JSON.stringify({ done: true })); });
    await p.goto(BASE, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.waitForTimeout(400);

    const st0 = await p.evaluate(() => {
      const realSlides = [...document.querySelectorAll('#inTrack .in-s:not([data-clone])')];
      const hooks = realSlides[0].querySelectorAll('.in-hook').length;
      const txtBg = getComputedStyle(realSlides[0].querySelector('.in-txt')).backgroundColor;
      const txtBorder = getComputedStyle(realSlides[0].querySelector('.in-txt')).borderTopWidth;
      const startVis = getComputedStyle(document.getElementById('inStart')).display !== 'none';
      const skipVis = getComputedStyle(document.getElementById('inSkip')).display !== 'none';
      const barsOn = document.querySelectorAll('#inBars i.on').length;
      return {
        nReal: realSlides.length,
        nSlots: document.querySelectorAll('#inTrack .in-s').length,
        hooks, txtBg, txtBorder, startVis, skipVis, barsOn,
        hasStatReal: document.querySelector('#inTrack').textContent.includes('98%'),
        imgsLoaded: realSlides.flatMap(s => [...s.querySelectorAll('img')]).every(im => im.complete && im.naturalWidth > 0),
        seamsCount: realSlides.filter(s => s.querySelector('.in-seam')).length,
        linesCount: realSlides.filter(s => s.querySelector('.in-line')).length,
      };
    });
    assert(st0.nReal === 6 && st0.nSlots === 8, "1a slots: " + JSON.stringify(st0));
    assert(st0.hooks === 3, "1b expected 3 opening pills: " + st0.hooks);
    assert(st0.txtBg === "rgba(0, 0, 0, 0)" && st0.txtBorder === "0px", "1c text must have no box: " + JSON.stringify(st0));
    assert(st0.startVis && st0.skipVis && st0.barsOn === 1, "1d start/skip/bars: " + JSON.stringify(st0));
    assert(st0.hasStatReal && st0.seamsCount === 6 && st0.linesCount === 6, "1e seams/lines/stat: " + JSON.stringify(st0));
    assert(st0.imgsLoaded && miss.length === 0, "1f images: " + JSON.stringify({ imgsLoaded: st0.imgsLoaded, miss }));
    console.log("1 fresh layout & assets OK");

    // Step through to last slide -> Começar still visible on last slide
    for (let i = 0; i < st0.nReal - 1; i++) {
      await p.click("#inNext");
      await p.waitForTimeout(480);
    }
    const atLast = await p.evaluate(() => ({
      inI, barsOn: document.querySelectorAll('#inBars i.on').length,
      startVis: document.getElementById('inStart').getBoundingClientRect().width > 50,
    }));
    assert(atLast.inI === st0.nReal - 1 && atLast.barsOn === st0.nReal && atLast.startVis, "1g at last slide: " + JSON.stringify(atLast));

    // Infinite loop forward: click Próximo from last slide -> loops cleanly back to slide 0!
    await p.click("#inNext");
    await p.waitForTimeout(550);
    const wrappedFwd = await p.evaluate(() => ({
      hidden: document.getElementById('intro').hidden,
      inI,
      barsOn: document.querySelectorAll('#inBars i.on').length,
      scrollLeft: Math.round(document.getElementById('inTrack').scrollLeft),
      clientW: document.getElementById('inTrack').clientWidth,
      inLock,
    }));
    assert(!wrappedFwd.hidden && wrappedFwd.inI === 0 && wrappedFwd.barsOn === 1, "1h wrap forward failed: " + JSON.stringify(wrappedFwd));
    assert(Math.abs(wrappedFwd.scrollLeft - wrappedFwd.clientW) <= 3, "1h wrap jump failed: " + JSON.stringify(wrappedFwd));
    assert(!wrappedFwd.inLock, "1h inLock left true");
    console.log("2 infinite wrap forward OK:", wrappedFwd);

    // Infinite loop backward: click Back from slide 0 -> wraps to last slide (inN - 1)!
    await p.click("#inBack");
    await p.waitForTimeout(550);
    const wrappedBack = await p.evaluate(() => ({
      inI,
      scrollLeft: Math.round(document.getElementById('inTrack').scrollLeft),
      clientW: document.getElementById('inTrack').clientWidth,
      inN,
      inLock,
    }));
    assert(wrappedBack.inI === wrappedBack.inN - 1 && !wrappedBack.inLock, "2b wrap back failed: " + JSON.stringify(wrappedBack));
    console.log("3 infinite wrap backward OK:", wrappedBack);

    // Drag / swipe gesture does not get stuck ("arrastar não trava")
    const swipe = async (dx) => {
      const box = await p.locator("#inTrack").boundingBox();
      const y = box.y + box.height * 0.45, x0 = box.x + box.width * 0.5;
      await p.mouse.move(x0, y);
      await p.mouse.down();
      for (let k = 1; k <= 8; k++) {
        await p.mouse.move(x0 + (dx * k) / 8, y);
        await p.waitForTimeout(16);
      }
      await p.mouse.up();
      await p.waitForTimeout(350);
    };
    // Simulate real wheel/touch scroll forward past last slide -> wraps cleanly and remains interactive!
    await p.evaluate(() => { const t = document.getElementById("inTrack"); t.scrollTo({ left: t.scrollLeft + 260, behavior: "smooth" }); });
    await p.waitForTimeout(550);
    // Swipe/scroll forward once more to confirm drag/scroll isn't jammed after wrap!
    const beforeNext = await p.evaluate(() => inI);
    await p.click("#inNext");
    await p.waitForTimeout(450);
    const afterNext = await p.evaluate(() => ({ inI, inLock }));
    assert(afterNext.inI === (beforeNext + 1) % 6 && !afterNext.inLock, "3b stuck after wrap drag: " + JSON.stringify({ beforeNext, afterNext }));
    // Swipe via mouse move shouldn't throw or freeze
    await swipe(-60);

    // "Começar" closes & persists atlas-intro=1
    await p.click("#inStart");
    await p.waitForTimeout(150);
    const closed = await p.evaluate(() => ({ hidden: document.getElementById("intro").hidden, ls: localStorage.getItem("atlas-intro") }));
    assert(closed.hidden && closed.ls === "1", "4 Começar close failed: " + JSON.stringify(closed));
    console.log("4 Começar close + persistence OK");

    // Reopen from Settings & test Pular
    await p.evaluate(() => { localStorage.removeItem("atlas-intro"); setTab("conf"); });
    await p.click('[data-cact="intro"]');
    await p.waitForSelector("#intro:not([hidden])");
    await p.click("#inSkip");
    await p.waitForTimeout(150);
    const skipped = await p.evaluate(() => ({ hidden: document.getElementById("intro").hidden, ls: localStorage.getItem("atlas-intro") }));
    assert(skipped.hidden && skipped.ls === "1", "4b Skip close failed: " + JSON.stringify(skipped));
    await ctx.close();
  }

  // 2) Standalone (no Instale slide -> 5 slides, wraps 5 -> 1) + noanim (no auto timer, instant transitions)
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
      nReal: document.querySelectorAll('#inTrack .in-s:not([data-clone])').length,
      instCount: document.querySelectorAll('#insDemo').length,
      sb: getComputedStyle(document.getElementById('inTrack')).scrollBehavior,
      h0: document.querySelector('#inT0')?.textContent,
    }));
    assert(sa.nReal === 5 && sa.instCount === 0, "5 standalone expected 5 slides without install: " + JSON.stringify(sa));
    assert(sa.sb === "auto", "5 noanim expected scrollBehavior=auto: " + sa.sb);
    assert(/guesswork/i.test(sa.h0), "5 EN translation: " + sa.h0);

    // Loop back from 0 -> 4 and forward from 4 -> 0 with noanim
    await p.click("#inBack");
    await p.waitForTimeout(100);
    assert(await p.evaluate(() => inI) === 4, "5 noanim wrap back failed");
    await p.click("#inNext");
    await p.waitForTimeout(100);
    assert(await p.evaluate(() => inI) === 0, "5 noanim wrap fwd failed");
    console.log("5 standalone + noanim + EN OK");
    await ctx.close();
  }

  // 3) ES translations + desktop modal + noanim off insDemo check
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("es: " + e.message));
    await p.addInitScript(() => {
      localStorage.setItem("atlas-conf", JSON.stringify({ lang: "es", theme: "light", noanim: true }));
    });
    await p.goto(BASE + "?intro", { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#intro:not([hidden]) .in-s");
    await p.click("#inBack"); // jumps directly to Instale (last slide)
    await p.waitForTimeout(150);
    const es = await p.evaluate(() => ({
      h0: document.querySelector('#inT0')?.textContent,
      hasInst: !!document.getElementById('insDemo'),
      insTZero: insT === 0, // noanim must keep auto-cycle off
    }));
    assert(/tanteo/i.test(es.h0) && es.hasInst && es.insTZero, "6 ES + noanim failed: " + JSON.stringify(es));
    console.log("6 ES + noanim insDemo OK");
    await ctx.close();
  }

  assert(errs.length === 0, "pageerrors: " + JSON.stringify(errs));
  console.log("errs [] OK");
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
