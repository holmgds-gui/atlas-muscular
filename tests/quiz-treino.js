/* Quiz "Qual treino é para mim?": combinações → indicado, avisos, compatibilidade atlas-rtq, recolher/abrir em atlas-rtqc. */
const BASE = process.env.BASE || "http://127.0.0.1:8765/index.html";
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const assert = (cond, msg) => { if (!cond) throw new Error("FAIL: " + msg); };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("atlas-intro", "1");
    localStorage.setItem("atlas-conf", JSON.stringify({ lang: "pt", theme: "dark", fig: "2d" }));
  });

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof openPrograms === "function");

  // 1) Verify all RT workouts & new home/bodyweight splits resolve cleanly and match computed equipment
  const dataCheck = await page.evaluate(() => {
    const issues = [];
    for (const w of RT) {
      const items = rtItems(w);
      if (!items.length) issues.push("empty:" + w.id);
      for (const it of items) {
        if (!exInfo(it.name, it.ref)) issues.push(`badref:${w.id}:${it.name}`);
      }
    }
    rtLv = "b";
    const metaCheck = [];
    for (const lv of ["b", "a"]) {
      for (const k of ["hfb", "hul", "cfb", "cuc"]) {
        const sp = RT_SP.find(x => x.k === k);
        const c = { t: "sp", sp: k, k, lv, n: p3(sp.n), d: p3(sp.d), days: sp.w[lv].length, go: "h", week: sp.w[lv] };
        const m = rtMeta(c);
        metaCheck.push({ k, lv, where: m.where, estMin: m.estMin, up: m.up, co: m.co });
      }
    }
    return { issues, metaCheck };
  });
  assert(dataCheck.issues.length === 0, "data issues: " + dataCheck.issues.join(", "));
  for (const mc of dataCheck.metaCheck) {
    const expWhere = (mc.k === "hfb" || mc.k === "hul") ? "casa" : "peso";
    assert(mc.where === expWhere, `${mc.k}:${mc.lv} expected ${expWhere}, got ${mc.where}`);
  }
  console.log("1 data & equipment check OK", dataCheck.metaCheck.length);

  // 2) Test auto-collapse on 5th tap + NO auto-collapse on later edits + typical combinations
  await page.click('.btabs button[data-tab="ficha"]');
  await page.click('button[data-fv="prontos"]');
  await page.waitForSelector('.rt-q');

  const clickQ = async (kv) => {
    await page.click(`.rt-q [data-rtq="${kv}"]`);
    await page.waitForTimeout(80);
  };
  const topRes = async () => page.evaluate(() => ({
    title: document.querySelector('.rt-res h4')?.textContent?.trim(),
    sub: document.querySelector('.rt-res > p.muted-s')?.textContent?.trim(),
    notes: [...document.querySelectorAll('.rt-res .rt-note')].map(e => e.textContent.trim()),
    weekCount: document.querySelectorAll('.rt-res .rt-wk li').length,
  }));

  // 2a) Answering first 4 stays open; 5th tap auto-collapses & scrolls to .rt-res!
  await clickQ("w:casa");
  assert(await page.locator('.rt-qd').count() === 0, "2a pre-5 should not render collapsible summary yet");
  await clickQ("t:45"); await clickQ("d:2"); await clickQ("l:b");
  assert(await page.evaluate(() => document.querySelector('.rt-res') === null), "2a should stay unanswered until goal is tapped");
  // 5th tap -> auto-collapse + scroll
  await clickQ("g:h");
  await page.waitForTimeout(250);
  const autoCol = await page.evaluate(() => {
    const det = document.querySelector('.rt-qd');
    const sum = det.querySelector('.rt-qs');
    const chev = det.querySelector('.chev');
    const cs = getComputedStyle(chev);
    const cr = chev.getBoundingClientRect();
    const rr = document.querySelector('.rt-res').getBoundingClientRect();
    return {
      open: det.open,
      ls: localStorage.getItem('atlas-rtqc'),
      hasRecolherText: sum.textContent.includes('Recolher'),
      chevBorder: cs.borderTopWidth,
      chevBg: cs.backgroundColor,
      chevW: Math.round(cr.width),
      chevH: Math.round(cr.height),
      sumH: Math.round(sum.getBoundingClientRect().height),
      resInView: rr.top >= 0 && rr.top < 360,
    };
  });
  assert(autoCol.open === false && autoCol.ls === "1", "2a 5th tap must auto-collapse + save atlas-rtqc=1: " + JSON.stringify(autoCol));
  assert(!autoCol.hasRecolherText, "2a must not show 'Recolher' text: " + JSON.stringify(autoCol));
  assert(autoCol.chevBorder === "0px" && autoCol.chevBg === "rgba(0, 0, 0, 0)", "2a arrow must have no border/box: " + JSON.stringify(autoCol));
  assert(autoCol.chevW >= 44 && autoCol.chevH >= 44 && autoCol.sumH >= 44, "2a arrow/summary touch >= 44px: " + JSON.stringify(autoCol));
  assert(autoCol.resInView, "2a must scroll to .rt-res: " + JSON.stringify(autoCol));
  let res = await topRes();
  assert(/casa.*corpo inteiro/i.test(res.title), "2a casa 2d -> " + res.title);
  assert(res.notes.length === 0, "2a expected 0 fallback notes, got " + JSON.stringify(res.notes));
  console.log("2a auto-collapse + casa 2d OK:", res.title, autoCol);

  // Reopen summary and verify changing answers with all 5 answered does NOT auto-collapse!
  await page.click('.rt-qd > summary.rt-qs');
  await page.waitForTimeout(250);
  assert(await page.evaluate(() => document.querySelector('.rt-qd').open === true), "2b reopen before comparing");

  // 2b) Casa halteres + 60m + 4d + 6m-2a (m) + h -> hul + label "Intermediário"
  await clickQ("t:60"); await clickQ("d:4"); await clickQ("l:m");
  assert(await page.evaluate(() => document.querySelector('.rt-qd').open === true), "2b changing answer must NOT auto-collapse");
  res = await topRes();
  assert(/casa.*superior/i.test(res.title), "2b casa 4d m -> " + res.title);
  assert(/Intermediário/.test(res.sub), "2b expected 'Intermediário' in result sub: " + res.sub);
  console.log("2b stay-open compare + Intermediário OK:", res.title, res.sub);

  // Verify clicking "Adicionar a semana toda" in quiz adds exact displayed week (4 workouts)
  await page.click('.rt-res [data-rt="week"]');
  await page.waitForTimeout(80);
  const plansAfterAdd = await page.evaluate(() => plans.length);
  assert(plansAfterAdd === 4, "2b add week expected 4 plans, got " + plansAfterAdd);

  // 2c) Peso do corpo + 45m + 2d + b + h -> cfb
  await clickQ("w:peso"); await clickQ("t:45"); await clickQ("d:2"); await clickQ("l:b"); await clickQ("g:h");
  res = await topRes();
  assert(/peso do corpo.*corpo inteiro/i.test(res.title), "2c peso 2d -> " + res.title);
  console.log("2c peso 2d:", res.title);

  // 2d) Peso do corpo + 45m + 3d + m + o (Abdômen e core) -> cuc
  await clickQ("d:3"); await clickQ("l:m"); await clickQ("g:o");
  res = await topRes();
  assert(/peso do corpo.*cima \+ core/i.test(res.title), "2d peso 3d core -> " + res.title);
  console.log("2d peso 3d core:", res.title);

  // 2e) Academia + 30m + 3d + b + p (Perder gordura) -> fat loss reminder (no kcal numbers)
  await clickQ("w:acad"); await clickQ("t:30"); await clickQ("d:3"); await clickQ("l:b"); await clickQ("g:p");
  res = await topRes();
  assert(res.notes.some(n => /alimenta/i.test(n) && /cardio/i.test(n) && !/kcal|caloria/i.test(n)), "2e fat loss note missing: " + JSON.stringify(res.notes));
  console.log("2e fat loss:", res.title, res.notes);

  // 2f) Academia + 45m + 3d + m + c (Saúde) -> WHO 150 min note
  await clickQ("t:45"); await clickQ("l:m"); await clickQ("g:c");
  res = await topRes();
  assert(res.notes.some(n => /OMS/.test(n) && /150 min/.test(n)), "2f health note missing: " + JSON.stringify(res.notes));
  console.log("2f health:", res.title, res.notes);

  // 2g) Academia + 60m + 4d + a + s (Parte de cima) -> high upper ratio plan
  await clickQ("t:60"); await clickQ("d:4"); await clickQ("l:a"); await clickQ("g:s");
  res = await topRes();
  assert(!!res.title, "2g upper -> empty");
  console.log("2g upper 4d a:", res.title);

  // 2h) Academia + 60m + 1d + m + g (Glúteos e pernas) -> 1-day leg/glute workout
  await clickQ("d:1"); await clickQ("l:m"); await clickQ("g:g");
  res = await topRes();
  assert(res.weekCount === 1, "2h 1d glutes expected 1 workout day, got " + res.weekCount);
  console.log("2h 1d glutes:", res.title);

  // 2i) Academia + 90m + 7d + a + h -> never empty (6-day split + notice)
  await clickQ("t:90"); await clickQ("d:7"); await clickQ("l:a"); await clickQ("g:h");
  res = await topRes();
  assert(res.weekCount === 6 && res.notes.length > 0, "2i 7d expected 6d + notice: " + JSON.stringify(res));
  console.log("2i 7d fallback:", res.title, res.notes);

  // 3) Collapse & expand + persistence (atlas-rtqc) + single line check + noanim check
  await clickQ("w:casa"); await clickQ("t:45"); await clickQ("d:4"); await clickQ("l:m"); await clickQ("g:h");
  assert(await page.getAttribute('.rt-qd', 'open') !== null, "3a quiz details should start open");
  await page.click('.rt-qd > summary.rt-qs');
  await page.waitForTimeout(320);
  const colState = await page.evaluate(() => {
    const card = document.querySelector('.rt-q');
    const det = document.querySelector('.rt-qd');
    const sum = det.querySelector('.rt-qs');
    const qst = det.querySelector('.rt-qst');
    const resEl = document.querySelector('.rt-res');
    return {
      open: det.open,
      ls: localStorage.getItem('atlas-rtqc'),
      sumHeight: Math.round(sum.getBoundingClientRect().height),
      overflowX: Math.round(card.getBoundingClientRect().width) > 365 || card.scrollWidth > card.clientWidth + 1,
      qstText: qst.textContent.trim(),
      resVisible: !!resEl && resEl.getBoundingClientRect().height > 50,
    };
  });
  assert(colState.open === false && colState.ls === "1", "3b expected collapsed + ls=1: " + JSON.stringify(colState));
  assert(!colState.overflowX, "3b collapsed card overflowed horizontally: " + JSON.stringify(colState));
  assert(colState.resVisible, "3b .rt-res must stay visible when collapsed");
  assert(colState.sumHeight <= 48, "3b collapsed summary should be 1 line (height=" + colState.sumHeight + ")");
  console.log("3b collapsed OK:", colState);

  // Reload remembers collapsed state
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('.btabs button[data-tab="ficha"]', { state: "visible" });
  await page.click('.btabs button[data-tab="ficha"]');
  await page.waitForSelector('.rt-qd');
  const afterReload = await page.evaluate(() => ({
    open: document.querySelector('.rt-qd')?.open,
    resVisible: (document.querySelector('.rt-res')?.getBoundingClientRect().height || 0) > 50,
  }));
  assert(afterReload.open === false && afterReload.resVisible, "3c reload must stay collapsed with res visible: " + JSON.stringify(afterReload));

  // Reopen with noanim active -> transition must be none
  await page.evaluate(() => document.documentElement.classList.add('noanim'));
  const transDur = await page.evaluate(() => getComputedStyle(document.querySelector('.rt-qd > summary .chev')).transitionDuration);
  assert(transDur === "0s", "3d noanim chev transition expected 0s, got " + transDur);
  await page.click('.rt-qd > summary.rt-qs');
  await page.waitForTimeout(100);
  const reopened = await page.evaluate(() => ({ open: document.querySelector('.rt-qd').open, ls: localStorage.getItem('atlas-rtqc') }));
  assert(reopened.open === true && reopened.ls === "0", "3e reopen expected open + ls=0: " + JSON.stringify(reopened));
  console.log("3 reload & reopen OK");

  // 4) Legacy saved atlas-rtq compatibility ({d:3, g:"r"} without w/t/l) + EN/ES translations
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page2 = await ctx2.newPage();
  page2.on("pageerror", e => errs.push(e.message));
  await page2.addInitScript(() => {
    localStorage.setItem("atlas-intro", "1");
    localStorage.setItem("atlas-conf", JSON.stringify({ lang: "en", theme: "light", fig: "2d" }));
    localStorage.setItem("atlas-rtlv", "b");
    localStorage.setItem("atlas-rtq", JSON.stringify({ d: 3, g: "r" }));
  });
  await page2.goto(BASE, { waitUntil: "domcontentloaded" });
  await page2.waitForFunction(() => typeof rtPick === "function");
  await page2.click('.btabs button[data-tab="ficha"]');
  await page2.click('button[data-fv="prontos"]');
  await page2.waitForSelector('.rt-res h4');
  const legacyRes = await page2.evaluate(() => ({
    q1: document.querySelectorAll('.rt-qq b')[0]?.textContent,
    title: document.querySelector('.rt-res h4')?.textContent,
    nQs: document.querySelectorAll('.rt-qq').length,
  }));
  assert(legacyRes.nQs === 5 && /Where do you train/i.test(legacyRes.q1) && !!legacyRes.title, "4 legacy+EN failed: " + JSON.stringify(legacyRes));
  console.log("4 legacy+EN OK:", legacyRes);

  // ES check
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page3 = await ctx3.newPage();
  page3.on("pageerror", e => errs.push(e.message));
  await page3.addInitScript(() => {
    localStorage.setItem("atlas-intro", "1");
    localStorage.setItem("atlas-conf", JSON.stringify({ lang: "es", theme: "dark", fig: "2d" }));
    localStorage.setItem("atlas-rtq", JSON.stringify({ w: "casa", t: 45, d: 3, l: "m", g: "p" }));
  });
  await page3.goto(BASE, { waitUntil: "domcontentloaded" });
  await page3.waitForFunction(() => typeof rtPick === "function");
  await page3.click('.btabs button[data-tab="ficha"]');
  await page3.click('button[data-fv="prontos"]');
  await page3.waitForSelector('.rt-res .rt-note');
  const esRes = await page3.evaluate(() => ({
    q1: document.querySelectorAll('.rt-qq b')[0]?.textContent,
    sub: document.querySelector('.rt-res > p.muted-s')?.textContent,
    note: document.querySelector('.rt-res .rt-note')?.textContent,
  }));
  assert(/Dónde entrenas/i.test(esRes.q1) && /Intermedio/.test(esRes.sub) && /alimentación/i.test(esRes.note), "4b ES failed: " + JSON.stringify(esRes));
  console.log("4b ES OK:", esRes);

  assert(errs.length === 0, "pageerrors: " + JSON.stringify(errs));
  console.log("errs [] OK");
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
