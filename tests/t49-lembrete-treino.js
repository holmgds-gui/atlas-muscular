/* T49: lembrete de UM treino pelo menu de segurar (Capacitor + Windows desktop; escondido na web; limpeza em cleanP; pt/en/es) */
const assert = require("assert");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:8765/index.html";

function initEnv(cfg) {
  try {
    localStorage.setItem("atlas-intro", "1");
    localStorage.setItem("atlas-login", "1");
    localStorage.setItem("atlas-conf", JSON.stringify({ fig: "2d", theme: cfg.theme || "light", lang: cfg.lang || "pt", remind: false }));
    if (cfg.plans) localStorage.setItem("atlas-plans", JSON.stringify(cfg.plans));
  } catch (_) {}
  if (cfg.kind === "cap") {
    window.__capLog = [];
    let perm = cfg.perm || "prompt";
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: {
        LocalNotifications: {
          async checkPermissions() { window.__capLog.push({ fn: "checkPermissions" }); return { display: perm }; },
          async requestPermissions() {
            perm = cfg.grant === false ? "denied" : "granted";
            window.__capLog.push({ fn: "requestPermissions", result: perm });
            return { display: perm };
          },
          async createChannel(ch) { window.__capLog.push({ fn: "createChannel", ch }); },
          async cancel(arg) { window.__capLog.push({ fn: "cancel", ids: (arg && arg.notifications || []).map(x => x.id) }); },
          async schedule(arg) { window.__capLog.push({ fn: "schedule", notifications: arg && arg.notifications || [] }); return { notifications: [] }; }
        }
      }
    };
  } else if (cfg.kind === "desk") {
    window.__deskLog = [];
    window.muscleDesktop = {
      app: true,
      notify(title, body) { window.__deskLog.push({ title, body }); }
    };
  }
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];

  // 1) Web/PWA sem hasRemind(): item não aparece no menu de segurar
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("web: " + e.message));
    await p.addInitScript(initEnv, {
      kind: "web",
      plans: [{ id: "pw1", name: "Treino Web", days: [0, 2], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    await p.evaluate(() => setTab("ficha"));
    await p.waitForTimeout(200);
    await p.locator('.plan[data-pid="pw1"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    const ctxTxt = await p.locator("#ctx").innerText();
    assert.ok(!/Lembrete deste treino|Lembrete:/i.test(ctxTxt), "Web/PWA context menu must not show T49 reminder item: " + ctxTxt);
    console.log("1 web hidden: ok");
    await ctx.close();
  }

  // 2) Capacitor Android (pt): menu -> abrir folha -> salvar (pede permissao, cria p.rem, agenda ids >= 9200 mesmo com geral off) -> resumo -> desligar -> apagar treino
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "pt-BR", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("cap-pt: " + e.message));
    await p.addInitScript(initEnv, {
      kind: "cap",
      perm: "prompt",
      grant: true,
      plans: [{ id: "p_a", name: "Treino A", days: [0, 4], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    await p.evaluate(() => setTab("ficha"));
    await p.waitForTimeout(200);

    // Menu de segurar exibe "Lembrete deste treino" com icone SVG (sem emoji)
    await p.locator('.plan[data-pid="p_a"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    const itemBefore = p.locator('#ctx button', { hasText: "Lembrete deste treino" });
    assert.strictEqual(await itemBefore.count(), 1, "Context menu must show Lembrete deste treino");
    assert.strictEqual(await itemBefore.locator("svg").count(), 1, "Bell icon must be inline SVG");

    await itemBefore.click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#remSheet").isHidden(), false, "remSheet must open");
    assert.strictEqual(await p.locator('#rBody [data-remact="off"]').count(), 0, "Turn off button must be hidden before saving");

    // Pre-seleciona p.days ([0, 4]); troca para segunda (0) e quarta (2) as 07:30
    assert.strictEqual(await p.locator('#rBody [data-rday="0"]').getAttribute("aria-pressed"), "true");
    assert.strictEqual(await p.locator('#rBody [data-rday="4"]').getAttribute("aria-pressed"), "true");
    await p.click('#rBody [data-rday="4"]');
    await p.click('#rBody [data-rday="2"]');
    await p.fill('#rBody [data-rin="time"]', "07:30");

    // Altura minima de toque >= 44px
    const touchOk = await p.evaluate(() => {
      const dH = document.querySelector('#rBody [data-rday="0"]').getBoundingClientRect().height;
      const bH = document.querySelector('#rBody [data-remact="save"]').getBoundingClientRect().height;
      return dH >= 44 && bH >= 44;
    });
    assert.ok(touchOk, "Day and Save buttons must be >= 44px high");

    await p.click('#rBody [data-remact="save"]');
    await p.waitForTimeout(250);
    assert.strictEqual(await p.locator("#remSheet").isHidden(), true, "remSheet must close on save");

    const saved = await p.evaluate(() => ({
      planRem: plans.find(x => x.id === "p_a").rem,
      lsRem: JSON.parse(localStorage.getItem("atlas-plans")).find(x => x.id === "p_a").rem,
      log: window.__capLog
    }));
    assert.deepStrictEqual(saved.planRem, { d: [0, 2], t: "07:30" });
    assert.deepStrictEqual(saved.lsRem, { d: [0, 2], t: "07:30" });
    assert.ok(saved.log.some(x => x.fn === "requestPermissions"), "Save must request notification permission");
    const sched = saved.log.filter(x => x.fn === "schedule").pop().notifications;
    assert.strictEqual(sched.length, 2, "Must schedule 2 notifications (Mon & Wed)");
    assert.ok(sched.every(n => n.id >= 9200 && n.title === "Hora do treino" && n.body === "Treino A"), "Scheduled IDs >= 9200 with title & workout body");
    assert.deepStrictEqual(sched.map(n => n.schedule.on), [
      { weekday: 2, hour: 7, minute: 30 },
      { weekday: 4, hour: 7, minute: 30 }
    ]);
    const scheduledIds = sched.map(n => n.id);

    // Menu agora mostra o resumo "Lembrete: seg, qua · 07:30"
    await p.locator('.plan[data-pid="p_a"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    const itemAfter = p.locator('#ctx button', { hasText: "Lembrete: seg, qua · 07:30" });
    assert.strictEqual(await itemAfter.count(), 1, "Menu must show saved summary");

    // Reabre e desliga o lembrete -> apaga p.rem e cancela ids antigos
    await itemAfter.click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator('#rBody [data-remact="off"]').count(), 1, "Turn off button must appear when reminder exists");
    const schedCountBeforeOff = await p.evaluate(() => window.__capLog.filter(x => x.fn === "schedule").length);
    await p.click('#rBody [data-remact="off"]');
    await p.waitForTimeout(250);

    const afterOff = await p.evaluate(() => ({
      planRem: plans.find(x => x.id === "p_a").rem,
      schedCount: window.__capLog.filter(x => x.fn === "schedule").length,
      lastCancel: window.__capLog.filter(x => x.fn === "cancel").pop()
    }));
    assert.strictEqual(afterOff.planRem, undefined, "Turn off must delete p.rem");
    assert.strictEqual(afterOff.schedCount, schedCountBeforeOff, "Turn off must not schedule again");
    assert.ok(scheduledIds.every(id => afterOff.lastCancel.ids.includes(id)), "Turn off must cancel old plan IDs");

    // Salva novamente e depois apaga o treino -> cancela os lembretes dele
    await p.locator('.plan[data-pid="p_a"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    await p.locator('#ctx button', { hasText: "Lembrete deste treino" }).click();
    await p.waitForTimeout(150);
    await p.click('#rBody [data-remact="save"]');
    await p.waitForTimeout(250);
    const reschedIds = await p.evaluate(() => window.__capLog.filter(x => x.fn === "schedule").pop().notifications.map(n => n.id));
    const schedBeforeDel = await p.evaluate(() => window.__capLog.filter(x => x.fn === "schedule").length);

    await p.locator('.plan[data-pid="p_a"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    await p.locator('#ctx button', { hasText: "Apagar" }).click();
    await p.waitForTimeout(150);
    await p.click('.plan[data-pid="p_a"] [data-act="delPlan"]');
    await p.waitForTimeout(250);

    const afterDel = await p.evaluate(() => ({
      plansLen: plans.length,
      schedCount: window.__capLog.filter(x => x.fn === "schedule").length,
      lastCancel: window.__capLog.filter(x => x.fn === "cancel").pop()
    }));
    assert.strictEqual(afterDel.plansLen, 0);
    assert.strictEqual(afterDel.schedCount, schedBeforeDel, "Deleting workout must not reschedule its reminders");
    assert.ok(reschedIds.every(id => afterDel.lastCancel.ids.includes(id)), "Deleting workout must cancel its reminder IDs");
    console.log("2 capacitor save/summary/off/delete: ok");
    await ctx.close();
  }

  // 3) Windows Desktop: dispara notificacao do treino mesmo com geral desligado e usa trava por treino sem duplicar
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("desk: " + e.message));
    await p.addInitScript(initEnv, {
      kind: "desk",
      theme: "dark",
      plans: [{ id: "pd1", name: "Push Desktop", days: [0], items: [] }]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    const fired = await p.evaluate(async () => {
      const now = new Date();
      const d = (now.getDay() + 6) % 7;
      const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
      plans[0].rem = { d: [d], t: hhmm };
      savePlans();
      await syncReminders(false);
      return { log: window.__deskLog, lock: localStorage.getItem("atlas-rem-last-pd1") };
    });
    assert.strictEqual(fired.log.length, 1, "Desktop per-workout reminder must fire once in matching minute");
    assert.strictEqual(fired.log[0].title, "Hora do treino");
    assert.strictEqual(fired.log[0].body, "Push Desktop");
    assert.ok(!!fired.lock, "Desktop lock key atlas-rem-last-pd1 must be written");
    console.log("3 windows desktop per-workout notify: ok");
    await ctx.close();
  }

  // 4) cleanP limpa rem invalido e normaliza valido no atlas-plans
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("clean: " + e.message));
    await p.addInitScript(initEnv, {
      kind: "web",
      plans: [
        { id: "c1", name: "Bad str", days: [], items: [], rem: "lixo" },
        { id: "c2", name: "Bad empty", days: [], items: [], rem: { d: [], t: "18:00" } },
        { id: "c3", name: "Bad range", days: [], items: [], rem: { d: [-1, 7, "0", 1.5], t: "18:00" } },
        { id: "c4", name: "Norm", days: [], items: [], rem: { d: [2, 0, 2, 9], t: "9:05" } }
      ]
    });
    await p.goto(BASE);
    await p.waitForTimeout(250);
    const cleaned = await p.evaluate(() => plans.map(x => ({ id: x.id, rem: x.rem })));
    assert.deepStrictEqual(cleaned, [
      { id: "c1", rem: undefined },
      { id: "c2", rem: undefined },
      { id: "c3", rem: undefined },
      { id: "c4", rem: { d: [0, 2], t: "09:05" } }
    ]);
    console.log("4 cleanP invalid rem cleanup: ok");
    await ctx.close();
  }

  // 5) Traducoes en + es
  for (const [lang, locale, menuLbl, sheetTitle, saveTxt, offTxt, summaryTxt, notifTitle] of [
    ["en", "en-US", "Reminder for this workout", "Workout reminder", "Save", "Turn off reminder", "Reminder: mon, wed · 18:00", "Workout time"],
    ["es", "es-ES", "Recordatorio de este entreno", "Recordatorio de este entreno", "Guardar", "Desactivar recordatorio", "Recordatorio: lun, mié · 18:00", "Hora de entrenar"]
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale, colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(lang + ": " + e.message));
    await p.addInitScript(initEnv, {
      kind: "cap",
      perm: "granted",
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
    assert.strictEqual(await p.locator('#ctx button', { hasText: menuLbl }).count(), 1);
    await p.locator('#ctx button', { hasText: menuLbl }).click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator("#rTitle").textContent(), sheetTitle);
    assert.strictEqual(await p.locator('#rBody [data-remact="save"]').textContent(), saveTxt);
    await p.click('#rBody [data-remact="save"]');
    await p.waitForTimeout(250);
    const sched = await p.evaluate(() => window.__capLog.filter(x => x.fn === "schedule").pop().notifications);
    assert.strictEqual(sched[0].title, notifTitle);
    await p.locator('.plan[data-pid="pi1"] .plan-h').click({ button: "right" });
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator('#ctx button', { hasText: summaryTxt }).count(), 1);
    await p.locator('#ctx button', { hasText: summaryTxt }).click();
    await p.waitForTimeout(150);
    assert.strictEqual(await p.locator('#rBody [data-remact="off"]').textContent(), offTxt);
    console.log("5 i18n " + lang + ": ok");
    await ctx.close();
  }

  console.log("errs", errs);
  assert.strictEqual(errs.length, 0, "Page errors: " + errs.join("; "));
  await browser.close();
  console.log("OK");
})().catch(e => { console.error(e); process.exit(1); });
