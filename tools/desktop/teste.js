/* Teste do app Windows (Electron): abre com --user-data-dir temporário e confere
   título, URL, preload, isolamento, userAgent, bloqueio de window.open, geolocalização e versão do Electron. */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execSync } = require("child_process");

let playwright;
try {
  playwright = require("playwright");
} catch {
  const root = execSync("npm root -g", { encoding: "utf8" }).trim();
  playwright = require(path.join(root, "playwright"));
}
const { _electron: electron } = playwright;
const executablePath = require("electron");

const WANT_VER = "45.8.2";
const WANT_URL = "https://holmgds-gui.github.io/atlas-muscular/";

(async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "muscle-atlas-desktop-test-"));
  let app = null;
  let bad = 0;
  const check = (name, ok, detail) => {
    console.log(ok ? " ok " : "FAIL", name, detail === undefined ? "" : JSON.stringify(detail));
    if (!ok) bad++;
  };

  try {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await electron.launch({
      executablePath,
      args: [__dirname, `--user-data-dir=${userData}`],
      env,
    });

    // Troca shell.openExternal por um registrador antes de testar window.open, para não abrir o navegador do dono.
    const hooked = await app.evaluate(({ shell }) => {
      global.__extOpened = [];
      shell.openExternal = async (u) => {
        global.__extOpened.push(u);
      };
      return typeof shell.openExternal === "function";
    });
    check("hook shell.openExternal", hooked);

    const elVer = await app.evaluate(() => process.versions.electron);
    check("process.versions.electron === 45.8.2", elVer === WANT_VER, elVer);

    const win = await app.firstWindow();
    await win.waitForURL(/holmgds-gui\.github\.io\/atlas-muscular/, { timeout: 30000 });
    await win.waitForLoadState("domcontentloaded");

    const title = await win.title();
    check('título "Muscle Atlas"', title === "Muscle Atlas", title);

    const url = win.url();
    check("URL holmgds-gui.github.io/atlas-muscular", url.startsWith(WANT_URL), url);

    const pageInfo = await win.evaluate(() => ({
      mdApp: window.muscleDesktop && window.muscleDesktop.app,
      req: typeof require,
      proc: typeof process,
      ua: navigator.userAgent,
    }));
    check("window.muscleDesktop.app === true", pageInfo.mdApp === true, pageInfo.mdApp);
    check('typeof require === "undefined"', pageInfo.req === "undefined", pageInfo.req);
    check('typeof process === "undefined"', pageInfo.proc === "undefined", pageInfo.proc);
    check('navigator.userAgent sem "Electron"', !/Electron/i.test(pageInfo.ua), pageInfo.ua);

    const openRes = await win.evaluate(() => {
      const w = window.open("https://example.com");
      return w === null;
    });
    await win.waitForTimeout(400);
    const winCount = app.windows().length;
    const extOpened = await app.evaluate(() => global.__extOpened || []);
    check(
      'window.open("https://example.com") bloqueado e sem janela nova',
      openRes === true && winCount === 1 && extOpened.some((u) => /^https:\/\/example\.com\/?$/.test(u)),
      { returnedNull: openRes, winCount, extOpened }
    );

    const geo = await win.evaluate(
      () =>
        new Promise((resolve) => {
          if (!navigator.geolocation) return resolve({ denied: false, reason: "no-geolocation" });
          navigator.geolocation.getCurrentPosition(
            () => resolve({ denied: false, reason: "allowed" }),
            (err) => resolve({ denied: err.code === 1, code: err.code, message: err.message }),
            { timeout: 5000 }
          );
        })
    );
    check("pedido de geolocalização recusado", geo.denied === true, geo);
  } catch (err) {
    console.error("ERRO:", err);
    bad++;
  } finally {
    if (app) {
      try {
        await app.close();
      } catch {}
    }
    try {
      fs.rmSync(userData, { recursive: true, force: true });
    } catch {}
  }

  console.log(bad ? `FALHOU (${bad})` : "OK");
  process.exit(bad ? 1 : 0);
})();
