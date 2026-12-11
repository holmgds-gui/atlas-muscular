/* T51: lembrete no calendário (.ics) no iPhone/navegador (sem hasRemind()); T49 preservado quando hasRemind() é true */
const assert = require("assert");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:8765/index.html";

function initEnv(cfg) {
  try {
    localStorage.setItem("atlas-intro", "1");
    localStorage.setItem("atlas-login", "1");
    localStorage.setItem("atlas-conf", JSON.stringify({ fig: "2d", theme: cfg.theme || "light", lang: cfg.lang || "pt", rtime: cfg.rtime || "18:00" }));
    if (cfg.plans) localStorage.setItem("atlas-plans", JSON.stringify(cfg.plans));
  } catch (_) {}
  if (cfg.desk) {
    window.muscleDesktop = { app: true, notify() {} };
  }
  window.__icsBlobs = [];
  const origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    if (obj && typeof obj.text === "function" && /calendar/i.test(obj.type || "")) {
      obj.text().then(t => window.__icsBlobs.push(t));
    }
    return origCreate(obj);
  };
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const cspErrs = [];

  // 1) Navegador / sem hasRemind(): item "Lembrete no calendário", folha modo cal, gera .ics valido, não grava p.rem
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "pt-BR", colorScheme: "light", acceptDownloads: true });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("cal-pt: " + e.message));
    p.on("console", m => { if (/Content.Security.Policy|Refused to/i.test(m.text())) cspErrs.push(m.text()); });
    await p.addInitScript(initEnv, {
      theme: "light",
      lang: "pt",
      rtime: "18:30",
      plans: [{ id: "pc1", name: "Push; A, B\\C", days: [0, 4], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    await p.evaluate(() => setTab("ficha"));
    await p.waitForTimeout(200);

    await p.locator('.plan[data-pid="pc1"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    const calItem = p.locator("#ctx button", { hasText: "Lembrete no calendário" });
    assert.strictEqual(await calItem.count(), 1, "Must show Lembrete no calendário when !hasRemind()");
    assert.strictEqual(await calItem.locator("svg").count(), 1, "Must show SVG bell icon");
    assert.strictEqual(await p.locator("#ctx button", { hasText: "Lembrete deste treino" }).count(), 0);

    await calItem.click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#remSheet").isHidden(), false);
    assert.strictEqual(await p.locator("#rTitle").textContent(), "Lembrete no calendário");
    assert.strictEqual(await p.locator('#rBody [data-remact="cal"]').textContent(), "Adicionar ao calendário");
    assert.strictEqual(await p.locator('#rBody [data-remact="save"]').count(), 0);
    assert.strictEqual(await p.locator('#rBody [data-remact="off"]').count(), 0);
    assert.ok(/app Calendário/i.test(await p.locator("#rBody").innerText()), "Must explain Calendar app note");

    // Pre-selecionado com p.days [0, 4] e CONF.rtime 18:30; ajusta para [0, 2] e 07:30
    assert.strictEqual(await p.locator('#rBody [data-rday="0"]').getAttribute("aria-pressed"), "true");
    assert.strictEqual(await p.locator('#rBody [data-rday="4"]').getAttribute("aria-pressed"), "true");
    assert.strictEqual(await p.locator('#rBody [data-rin="time"]').inputValue(), "18:30");
    await p.click('#rBody [data-rday="4"]');
    await p.click('#rBody [data-rday="2"]');
    await p.fill('#rBody [data-rin="time"]', "07:30");

    const touchOk = await p.evaluate(() => {
      const dH = document.querySelector('#rBody [data-rday="0"]').getBoundingClientRect().height;
      const bH = document.querySelector('#rBody [data-remact="cal"]').getBoundingClientRect().height;
      return dH >= 44 && bH >= 44;
    });
    assert.ok(touchOk, "Day and calendar buttons must be >= 44px");

    const plansBefore = await p.evaluate(() => localStorage.getItem("atlas-plans"));
    const dlPromise = p.waitForEvent("download");
    await p.click('#rBody [data-remact="cal"]');
    const dl = await dlPromise;
    assert.strictEqual(dl.suggestedFilename(), "treino.ics");
    await p.waitForTimeout(200);

    const after = await p.evaluate(() => ({
      hidden: document.getElementById("remSheet").hidden,
      toast: document.getElementById("toast").textContent,
      planRem: plans[0].rem,
      lsPlans: localStorage.getItem("atlas-plans"),
      ics: window.__icsBlobs[window.__icsBlobs.length - 1]
    }));
    assert.strictEqual(after.hidden, true, "remSheet must close");
    assert.strictEqual(after.toast, "Abra o arquivo para adicionar ao Calendário");
    assert.strictEqual(after.planRem, undefined, "p.rem must not be written");
    assert.strictEqual(after.lsPlans, plansBefore, "atlas-plans in localStorage must not change");

    const ics = after.ics;
    assert.ok(ics && ics.includes("\r\n"), "ICS must use CRLF");
    assert.ok(!/(?<!\r)\n/.test(ics), "ICS must not have bare LF");
    assert.ok(ics.includes("BEGIN:VCALENDAR\r\n") && ics.includes("END:VCALENDAR\r\n"));
    assert.ok(ics.includes("BEGIN:VEVENT\r\n") && ics.includes("END:VEVENT\r\n"));
    assert.ok(/UID:atlas-pc1-\d+@muscleatlas\r\n/.test(ics), "ICS UID format");
    assert.ok(ics.includes("DURATION:PT1H\r\n"));
    assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=MO,WE\r\n"), "RRULE must list MO,WE: " + ics);
    assert.ok(ics.includes("SUMMARY:Treino: Push\\; A\\, B\\\\C\r\n"), "SUMMARY must escape \\ ; ,");
    assert.ok(ics.includes("BEGIN:VALARM\r\n") && ics.includes("ACTION:DISPLAY\r\n") && ics.includes("TRIGGER:PT0M\r\n") && ics.includes("END:VALARM\r\n"));

    const m = ics.match(/DTSTART:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})\r\n/);
    assert.ok(m, "DTSTART must be local YYYYMMDDTHHMMSS without Z");
    const dt = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    assert.ok(dt.getTime() > Date.now() - 60000, "DTSTART must be in the future");
    assert.strictEqual(+m[4], 7);
    assert.strictEqual(+m[5], 30);
    const wd = (dt.getDay() + 6) % 7;
    assert.ok(wd === 0 || wd === 2, "DTSTART weekday must be Mon (0) or Wed (2), got " + wd);

    console.log("1 calendar .ics pt-BR: ok");
    await ctx.close();
  }

  // 2) Com hasRemind(): continua mostrando item da T49 (sem "Lembrete no calendário")
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("desk: " + e.message));
    await p.addInitScript(initEnv, {
      desk: true,
      plans: [{ id: "pd1", name: "Treino PC", days: [1], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    await p.evaluate(() => setTab("ficha"));
    await p.waitForTimeout(200);
    await p.locator('.plan[data-pid="pd1"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#ctx button", { hasText: "Lembrete deste treino" }).count(), 1);
    assert.strictEqual(await p.locator("#ctx button", { hasText: "Lembrete no calendário" }).count(), 0);
    console.log("2 hasRemind keeps T49 item: ok");
    await ctx.close();
  }

  // 3) Traduções en + es
  for (const [lang, locale, menuTxt, titleTxt, btnTxt, sumPrefix, toastTxt] of [
    ["en", "en-US", "Calendar reminder", "Calendar reminder", "Add to calendar", "SUMMARY:Workout: Upper", "Open the file to add to Calendar"],
    ["es", "es-ES", "Recordatorio en el calendario", "Recordatorio en el calendario", "Agregar al calendario", "SUMMARY:Entreno: Upper", "Abre el archivo para agregar al Calendario"]
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale, colorScheme: "dark", acceptDownloads: true });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(lang + ": " + e.message));
    await p.addInitScript(initEnv, {
      lang,
      theme: "dark",
      plans: [{ id: "pi1", name: "Upper", days: [0, 2], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    await p.evaluate(() => setTab("ficha"));
    await p.waitForTimeout(200);
    await p.locator('.plan[data-pid="pi1"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#ctx button", { hasText: menuTxt }).count(), 1);
    await p.locator("#ctx button", { hasText: menuTxt }).click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#rTitle").textContent(), titleTxt);
    assert.strictEqual(await p.locator('#rBody [data-remact="cal"]').textContent(), btnTxt);
    const dlPromise = p.waitForEvent("download");
    await p.click('#rBody [data-remact="cal"]');
    await dlPromise;
    await p.waitForTimeout(150);
    const res = await p.evaluate(() => ({
      toast: document.getElementById("toast").textContent,
      ics: window.__icsBlobs[window.__icsBlobs.length - 1]
    }));
    assert.strictEqual(res.toast, toastTxt);
    assert.ok(res.ics.includes(sumPrefix + "\r\n"));
    console.log("3 i18n " + lang + ": ok");
    await ctx.close();
  }

  assert.strictEqual(cspErrs.length, 0, "CSP errors: " + cspErrs.join("; "));
  assert.strictEqual(errs.length, 0, "Page errors: " + errs.join("; "));
  await browser.close();
  console.log("OK");
})().catch(e => { console.error(e); process.exit(1); });
