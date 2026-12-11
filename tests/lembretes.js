/* T32: lembrete de treino — escondido na web/PWA; visivel e funcionando no Capacitor nativo e no Windows Electron. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:8765/index.html";
const OUT = process.env.SHOT_DIR || path.join(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });

function capInit(mode) {
  return (cfg) => {
    try {
      localStorage.setItem("atlas-intro", "1");
      if (cfg.lang) localStorage.setItem("atlas-conf", JSON.stringify({ fig: "2d", lang: cfg.lang }));
      else localStorage.setItem("atlas-conf", JSON.stringify({ fig: "2d" }));
    } catch (_) {}
    if (cfg.kind === "cap") {
      window.__capLog = [];
      let permState = cfg.perm || "prompt";
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => "android",
        Plugins: {
          LocalNotifications: {
            async checkPermissions() { window.__capLog.push({ fn: "checkPermissions" }); return { display: permState }; },
            async requestPermissions() {
              permState = cfg.grant === false ? "denied" : "granted";
              window.__capLog.push({ fn: "requestPermissions", result: permState });
              return { display: permState };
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
  };
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];

  // 1) Web / PWA: lembrete precisa ficar escondido
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => { console.error("PAGEERROR:", e.message); errs.push("web: " + e.message); });
    await p.addInitScript(capInit(), { kind: "web" });
    await p.goto(BASE);
    await p.waitForTimeout(300);
    await p.evaluate(() => setTab("conf"));
    await p.waitForTimeout(200);
    const count = await p.locator('[data-cfsw="remind"],[data-cfday],[data-cfin="rtime"]').count();
    assert.strictEqual(count, 0, "Web/PWA must hide workout reminder controls");
    console.log("1 web/PWA hidden: ok");
    await ctx.close();
  }

  // 2) Capacitor Android (pt-BR): liga, pede permissao, escolhe 2 dias + horario + nome do treino, reagenda ao editar ficha, desliga
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "pt-BR", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("cap-pt: " + e.message));
    await p.addInitScript(capInit(), { kind: "cap", perm: "prompt", grant: true });
    await p.goto(BASE);
    await p.waitForTimeout(300);

    // Define 1 treino na segunda (0) e nenhum na quarta (2)
    await p.evaluate(() => {
      plans = [{ id: "p1", name: "Treino A - Peito", days: [0], items: [] }];
      savePlans();
      setTab("conf");
    });
    await p.waitForTimeout(200);

    const row = p.locator('[data-cfsw="remind"]');
    assert.strictEqual(await row.count(), 1, "Native app must show reminder switch");

    // Liga o lembrete -> aciona switch e abre dias + horario
    await p.locator('label.sw:has([data-cfsw="remind"])').click();
    await p.waitForTimeout(250);

    // Tira sexta (4) para ficar exatamente 2 dias: segunda (0) e quarta (2)
    await p.click('[data-cfday="4"]');
    await p.waitForTimeout(200);

    // Altera horario para 19:30
    await p.fill('[data-cfin="rtime"]', "19:30");
    await p.dispatchEvent('[data-cfin="rtime"]', "change");
    await p.waitForTimeout(250);

    // Print 390px da linha "Lembrete de treino" em Configuracoes
    const remRow = p.locator('.cf-row:has([data-cfsw="remind"])');
    await remRow.scrollIntoViewIfNeeded();
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(OUT, "lembrete-390-pt.png") });

    const capLog = await p.evaluate(() => window.__capLog);
    const reqs = capLog.filter(x => x.fn === "requestPermissions");
    assert.ok(reqs.length >= 1, "Must call requestPermissions when enabling from prompt state");
    const chans = capLog.filter(x => x.fn === "createChannel");
    assert.ok(chans.length >= 1 && chans[chans.length - 1].ch.name === "Lembrete de treino", "Channel name must be translated in PT");
    const scheds = capLog.filter(x => x.fn === "schedule");
    assert.ok(scheds.length >= 1, "Must schedule notifications");
    const last = scheds[scheds.length - 1].notifications;
    assert.strictEqual(last.length, 2, "Should schedule 2 notifications for 2 selected days");
    assert.strictEqual(last[0].title, "Hora do treino");
    assert.strictEqual(last[0].body, "Treino A - Peito");
    assert.deepStrictEqual(last[0].schedule.on, { weekday: 2, hour: 19, minute: 30 });
    assert.strictEqual(last[1].title, "Hora do treino");
    assert.ok(!/Treino A/.test(last[1].body), "Wednesday without plan must not reuse Monday workout name");
    assert.deepStrictEqual(last[1].schedule.on, { weekday: 4, hour: 19, minute: 30 });

    // Verifica que editar o treino reagenda com o novo nome
    const schedCountBefore = scheds.length;
    await p.evaluate(() => {
      plans[0].name = "Push A";
      savePlans();
    });
    await p.waitForTimeout(250);
    const capAfterPlan = await p.evaluate(() => window.__capLog);
    const schedsAfter = capAfterPlan.filter(x => x.fn === "schedule");
    assert.ok(schedsAfter.length > schedCountBefore, "Editing plans must trigger reschedule");
    assert.strictEqual(schedsAfter[schedsAfter.length - 1].notifications[0].body, "Push A");

    // Verifica toque minimo dos botoes de dia >= 44px de altura
    const dayHeight = await p.evaluate(() => document.querySelector('[data-cfday="0"]').getBoundingClientRect().height);
    assert.ok(dayHeight >= 44, "Weekday button height must be >= 44px, got " + dayHeight);

    // Desligar cancela os agendamentos
    await p.locator('label.sw:has([data-cfsw="remind"])').click();
    await p.waitForTimeout(200);
    const logOff = await p.evaluate(() => window.__capLog);
    assert.strictEqual(logOff[logOff.length - 1].fn, "cancel", "Turning off must cancel scheduled notifications");
    console.log("2 capacitor PT schedule/reschedule/cancel: ok");
    await ctx.close();
  }

  // 3) Permissao negada: volta switch para desligado
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("cap-deny: " + e.message));
    await p.addInitScript(capInit(), { kind: "cap", perm: "prompt", grant: false, lang: "en" });
    await p.goto(BASE);
    await p.waitForTimeout(300);
    await p.evaluate(() => setTab("conf"));
    await p.waitForTimeout(200);
    await p.locator('label.sw:has([data-cfsw="remind"])').click();
    await p.waitForTimeout(300);
    const isChecked = await p.locator('[data-cfsw="remind"]').isChecked();
    assert.strictEqual(isChecked, false, "Denied permission must revert switch to unchecked");
    console.log("3 permission denied revert: ok");
    await ctx.close();
  }

  // 4) Traducao EN + ES (inclui print 390px dark EN)
  for (const [lang, locale, expectedTitle, expectedCh] of [
    ["en", "en-US", "Workout time", "Workout reminder"],
    ["es", "es-ES", "Hora de entrenar", "Recordatorio de entrenamiento"]
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale, colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(lang + ": " + e.message));
    await p.addInitScript(capInit(), { kind: "cap", perm: "granted", lang });
    await p.goto(BASE);
    await p.waitForTimeout(300);
    await p.evaluate(() => {
      plans = [{ id: "p1", name: "Upper", days: [0], items: [] }];
      CONF.remind = true; CONF.rdays = [0, 2]; CONF.rtime = "07:15"; saveConf(); savePlans(); setTab("conf");
    });
    await p.waitForTimeout(300);
    const labelTxt = await p.locator('.cf-row:has([data-cfsw="remind"]) b').innerText();
    assert.strictEqual(labelTxt, expectedCh);
    const last = await p.evaluate(() => {
      const s = window.__capLog.filter(x => x.fn === "schedule");
      return { ch: window.__capLog.filter(x => x.fn === "createChannel").pop().ch, notifs: s[s.length - 1].notifications };
    });
    assert.strictEqual(last.ch.name, expectedCh);
    assert.strictEqual(last.notifs[0].title, expectedTitle);
    assert.strictEqual(last.notifs[0].body, "Upper");
    if (lang === "en") {
      await p.locator('.cf-row:has([data-cfsw="remind"])').scrollIntoViewIfNeeded();
      await p.waitForTimeout(150);
      await p.screenshot({ path: path.join(OUT, "lembrete-390-dark-en.png") });
    }
    console.log("4 i18n " + lang + ": ok");
    await ctx.close();
  }

  // 5) App Windows (window.muscleDesktop): mostra controle e dispara via notify no dia/hora sem duplicar no mesmo minuto
  {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, locale: "pt-BR", colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("desk: " + e.message));
    await p.addInitScript(capInit(), { kind: "desk" });
    await p.goto(BASE);
    await p.waitForTimeout(300);
    const count = await p.evaluate(() => {
      setTab("conf");
      return document.querySelectorAll('[data-cfsw="remind"]').length;
    });
    assert.strictEqual(count, 1, "Windows desktop must show reminder switch");
    const deskLog = await p.evaluate(() => {
      const now = new Date();
      const d = (now.getDay() + 6) % 7;
      const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
      plans = [{ id: "pc1", name: "Treino PC", days: [d], items: [] }];
      CONF.remind = true; CONF.rdays = [d]; CONF.rtime = hhmm;
      saveConf();
      savePlans();
      syncReminders(false);
      return window.__deskLog;
    });
    assert.strictEqual(deskLog.length, 1, "Desktop notify must fire once in the matching minute");
    assert.strictEqual(deskLog[0].title, "Hora do treino");
    assert.strictEqual(deskLog[0].body, "Treino PC");
    console.log("5 windows desktop notify: ok");
    await ctx.close();
  }

  assert.strictEqual(errs.length, 0, "Page errors occurred: " + errs.join("; "));
  await browser.close();
  console.log("ALL T32 REMINDER CHECKS PASSED");
})().catch(e => { console.error(e); process.exit(1); });
