/* T34: fluxo de 1ª vez — carrossel -> login (Pular) -> 4 telas de perfil -> plano salvo em Meus treinos */
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const { chromium } = require("playwright");

let bad = 0;
const errs = [];
const ok = (c, m) => { console.log((c ? " ok  " : " ERRO") + " " + m); if (!c) bad++; };
const vis = (p, id) => p.evaluate(id => !document.getElementById(id).hidden, id);

(async () => {
  const b = await chromium.launch();

  // 1) Fluxo completo PT-BR: carrossel -> login -> Pular -> 4 telas -> plano montado
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "pt-BR", colorScheme: "light" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("pt: " + e.message));
    await p.goto(BASE);
    await p.waitForTimeout(500);

    ok(await vis(p, "intro") && !(await vis(p, "login")) && !(await vis(p, "onboard")), "1ª vez abre carrossel antes de tudo");
    await p.click("#inSkip");
    await p.waitForTimeout(250);

    ok(!(await vis(p, "intro")) && await vis(p, "login"), "Pular carrossel abre tela de login");
    const lgText = await p.textContent('[data-lg="skip"]');
    ok(lgText.trim() === "Pular" && await p.locator('[data-lg="google"]').count() === 1 && await p.locator(".em-form").count() === 1, "Login mantém Google, e-mail e botão Pular");
    await p.click('[data-lg="skip"]');
    await p.waitForTimeout(250);

    ok(!(await vis(p, "login")) && await vis(p, "onboard"), "Pular login abre perfil (tela 1)");
    ok((await p.textContent("#onbT")).includes("corpo"), "Tela 1 = Conte sobre seu corpo");

    // Seleciona sexo, roda e edição inline no valor central
    await p.click('[data-onbsx="f"]');
    await p.click('[data-onbv="age:27"]');
    ok(await p.evaluate(() => CONF.age === 27), "Toque na roda altera idade (27)");
    await p.click('[data-onbv="age:27"][aria-selected="true"]');
    await p.fill(".onb-drum-ed", "30");
    await p.keyboard.press("Enter");
    ok(await p.evaluate(() => CONF.age === 30), "Toque no centro abre edição numérica (30)");
    await p.dispatchEvent('.onb-drum[data-onbk="bw"]', "wheel", { deltaY: 120 });
    await p.waitForTimeout(100);
    await p.click('[data-onb="next"]');

    // Tela 2: objetivo
    ok((await p.textContent("#onbT")).includes("objetivo"), "Tela 2 = Objetivo principal");
    await p.click('[data-onbgo="f"]');
    await p.click('[data-onb="next"]');

    // Tela 3: rotina
    ok((await p.textContent("#onbT")).includes("treinar"), "Tela 3 = Quando treinar");
    await p.click('[data-onbd="4"]');
    await p.click('[data-onbm="60"]');
    await p.fill('[data-onbin="rtime"]', "07:30");
    await p.dispatchEvent('[data-onbin="rtime"]', "change");
    await p.click('[data-onb="next"]');

    // Tela 4: experiência + local + músculos
    ok((await p.textContent("#onbT")).includes("Experiência"), "Tela 4 = Experiência e onde treina");
    await p.click('[data-onbex="ava"]');
    await p.click('[data-onbw="acad"]');
    await p.click('[data-onbmu="costas"]');
    await p.click('[data-onb="next"]');

    // Tela 5: plano pronto (sem Pular no rodapé, só Fazer depois no topo + CTA principal)
    ok((await p.textContent("#onbT")).includes("pronto"), "Tela 5 = Seu plano está pronto");
    ok((await p.locator('[data-onb="skip"]').count()) === 0, "Última tela não mostra Pular no rodapé");
    ok((await p.locator('[data-onb="later"]').count()) === 1, "Última tela mantém Fazer depois no topo");
    await p.click('[data-onb="finish"]');
    await p.waitForTimeout(300);

    const saved = await p.evaluate(() => ({
      hidden: document.getElementById("onboard").hidden,
      tab,
      plansCount: plans.length,
      done: PERFIL.done,
      exp: CONF.exp,
      rtime: CONF.rtime,
      goal: CONF.goal,
      lsPerfil: !!localStorage.getItem("atlas-perfil")
    }));
    ok(saved.hidden && saved.tab === "ficha" && saved.plansCount > 0 && saved.done && saved.exp === "ava" && saved.rtime === "07:30" && saved.lsPerfil, "Salvar plano e começar cria plano em Meus treinos e grava atlas-perfil");

    // Configurações -> Refazer perfil (verifica aviso no botão e substituição sem duplicar)
    const manualId = await p.evaluate(() => {
      plans.push({ id: "manual_t36", name: "Treino manual", days: [6], items: [{ name: "Supino reto", ref: "supino|", sets: 3, reps: "8-12" }] });
      savePlans();
      return "manual_t36";
    });
    const firstPerfCount = await p.evaluate(() => plans.filter(x => x.src === "perfil").length);
    await p.evaluate(() => setTab("conf"));
    await p.waitForTimeout(200);
    await p.click('[data-cact="perfil"]');
    await p.waitForTimeout(200);
    ok(await vis(p, "onboard"), "Configurações › Refazer perfil reabre onboarding");
    await p.click('[data-onb="next"]');
    await p.click('[data-onbgo="h"]');
    await p.click('[data-onb="next"]');
    await p.click('[data-onbd="2"]');
    await p.click('[data-onb="next"]');
    await p.click('[data-onb="next"]');
    const replaceBtn = (await p.textContent('[data-onb="finish"]')).trim();
    ok(replaceBtn.includes("troca o plano anterior"), `Botão final avisa que troca o plano anterior (${replaceBtn})`);
    await p.click('[data-onb="finish"]');
    await p.waitForTimeout(250);
    const redoState = await p.evaluate(mid => ({
      total: plans.length,
      perfCount: plans.filter(x => x.src === "perfil").length,
      hasManual: plans.some(x => x.id === mid),
      lsCleanedPerf: cleanP(LS.get("atlas-plans", [])).filter(x => x.src === "perfil").length
    }), manualId);
    ok(redoState.perfCount === 2 && firstPerfCount > 0 && redoState.hasManual && redoState.total === 3 && redoState.lsCleanedPerf === 2,
      `Refazer perfil troca só planos do perfil e mantém treino manual (${JSON.stringify(redoState)})`);

    await p.reload();
    await p.waitForTimeout(450);
    ok(!(await vis(p, "intro")) && !(await vis(p, "login")) && !(await vis(p, "onboard")), "Após recarregar não reabre carrossel, login nem perfil");
    await ctx.close();
  }

  // 2) Caminho Fazer depois / Pular
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push("skip: " + e.message));
    await p.goto(BASE);
    await p.waitForTimeout(450);
    await p.click("#inSkip");
    await p.click('[data-lg="skip"]');
    await p.click('[data-onb="skip"]');
    ok(await p.evaluate(() => onbStep === 1), "Botão Pular avança tela");
    await p.click('[data-onb="later"]');
    await p.waitForTimeout(200);
    const st = await p.evaluate(() => ({ hidden: document.getElementById("onboard").hidden, done: PERFIL.done, plans: plans.length }));
    ok(st.hidden && st.done && st.plans === 0, "Fazer depois fecha sem criar planos e chega ao app");
    await ctx.close();
  }

  // 3) Textos em EN e ES
  for (const [lang, skipTxt, laterTxt, saveTxt, goalTxt] of [
    ["en", "Skip", "Do later", "Save plan & start", "Get stronger"],
    ["es", "Saltar", "Luego", "Guardar plan y empezar", "Ganar fuerza"]
  ]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "en" ? "en-US" : "es-ES" });
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(lang + ": " + e.message));
    await p.addInitScript(l => localStorage.setItem("atlas-conf", JSON.stringify({ lang: l })), lang);
    await p.goto(BASE);
    await p.waitForTimeout(400);
    await p.evaluate(() => openLogin());
    const lgSkip = (await p.textContent('[data-lg="skip"]')).trim();
    await p.evaluate(() => { $("login").hidden = true; openOnb(1); });
    const hasGoal = (await p.textContent("#onbBox")).includes(goalTxt);
    await p.evaluate(() => openOnb(4));
    const later = (await p.textContent('[data-onb="later"]')).trim();
    const save = (await p.textContent('[data-onb="finish"]')).trim();
    ok(lgSkip === skipTxt && later === laterTxt && save === saveTxt && hasGoal, `${lang.toUpperCase()}: textos traduzidos corretamente`);
    await ctx.close();
  }

  await b.close();
  if (errs.length) { console.error("ERROS JS:", errs); process.exit(1); }
  console.log(bad ? `${bad} FALHAS` : "TUDO CERTO (T34 primeira vez)");
  process.exit(bad ? 1 : 0);
})();
