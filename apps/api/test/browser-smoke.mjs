import "reflect-metadata";
import assert from "node:assert/strict";
import process from "node:process";
import console from "node:console";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { URL, fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { Test } from "@nestjs/testing";
import { AppModule } from "../dist/app.module.js";
import {
  AUTH_CONFIG,
  AUTH_EMAIL_SENDER,
  AuthService,
} from "../dist/auth/auth.service.js";
import { readAuthConfig } from "../dist/auth/auth.config.js";
import { verifyActionPlans } from "./action-plans-browser.mjs";
import { verifyTasks } from "./tasks-browser.mjs";
import { verifyRecurrence } from "./recurrence-browser.mjs";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error(
    "Use the isolated database runner with CHERRY_BROWSER_TESTS=1.",
  );
const webRoot = fileURLToPath(new URL("../../web/", import.meta.url));
const webRequire = createRequire(join(webRoot, "package.json"));
const { createServer: createViteServer } = await import(
  pathToFileURL(webRequire.resolve("vite")).href
);
const { default: react } = await import(
  pathToFileURL(webRequire.resolve("@vitejs/plugin-react")).href
);
const { default: tailwindcss } = await import(
  pathToFileURL(webRequire.resolve("@tailwindcss/vite")).href
);
const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const deliveries = [];
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(AUTH_CONFIG)
  .useValue(
    readAuthConfig({
      AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_ORIGIN: origin,
    }),
  )
  .overrideProvider(AUTH_EMAIL_SENDER)
  .useValue(async (_email, url) => {
    deliveries.push(url);
  })
  .compile();
const app = module.createNestApplication({ logger: false });
app.setGlobalPrefix("api/v1");
const profileDir = await mkdtemp(join(tmpdir(), "cherry-auth-browser-"));
assert.ok(resolve(profileDir).startsWith(resolve(tmpdir()) + sep));
let vite;
let chrome;
let socket;
try {
  await app.listen(0, "127.0.0.1");
  vite = await createViteServer({
    configFile: false,
    root: webRoot,
    plugins: [react(), tailwindcss()],
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      proxy: { "/api": { target: await app.getUrl() } },
    },
  });
  await vite.listen();
  const executable =
    process.env.CHERRY_BROWSER_EXECUTABLE ??
    (process.platform === "win32"
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
      : "google-chrome");
  chrome = spawn(
    executable,
    [
      "--headless=new",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  let launchError;
  let launchDiagnostics = "";
  chrome.stderr.on("data", (chunk) => {
    launchDiagnostics = (launchDiagnostics + String(chunk)).slice(-4000);
  });
  chrome.once("error", (error) => {
    launchError = error;
  });
  let debuggingPort;
  for (let attempt = 0; attempt < 300; attempt++) {
    if (launchError) throw launchError;
    if (chrome.exitCode !== null || chrome.signalCode !== null)
      throw new Error(
        `Chrome exited during startup (${chrome.exitCode ?? chrome.signalCode}): ${launchDiagnostics}`,
      );
    try {
      debuggingPort = Number(
        (await readFile(join(profileDir, "DevToolsActivePort"), "utf8")).split(
          "\n",
        )[0],
      );
      break;
    } catch {
      await pause(100);
    }
  }
  assert.ok(
    debuggingPort,
    `Chrome debugging endpoint unavailable: ${launchDiagnostics}`,
  );
  const target = await (
    await globalThis.fetch(
      `http://127.0.0.1:${debuggingPort}/json/new?about:blank`,
      { method: "PUT" },
    )
  ).json();
  socket = new globalThis.WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.exceptionThrown")
      errors.push(message.params.exceptionDetails.text);
    const entry = pending.get(message.id);
    if (entry) {
      pending.delete(message.id);
      globalThis.clearTimeout(entry.timer);
      message.error
        ? entry.reject(new Error(message.error.message))
        : entry.resolve(message.result);
    }
  });
  function command(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = globalThis.setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Chrome command timed out: ${method}`));
      }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await command("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    assert.equal(
      result.exceptionDetails,
      undefined,
      "Browser evaluation failed",
    );
    return result.result.value;
  }
  async function waitFor(expression) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(expression)) return;
      await pause(100);
    }
    throw new Error(`Browser condition failed: ${expression}`);
  }
  // Decorative content is hidden from assistive technology and from these labels.
  const visibleLabel =
    "(element => { const copy = element.cloneNode(true); copy.querySelectorAll('[aria-hidden=true]').forEach(item => item.remove()); return copy.textContent; })";
  // A disabled button ignores clicks, so wait for pending operations first.
  async function click(label) {
    // An open dialog makes everything behind it unreachable.
    const button = `Array.from((document.querySelector('dialog:modal') ?? document).querySelectorAll('button')).find(button => ${visibleLabel}(button) === ${JSON.stringify(label)})`;
    await waitFor(`${button}?.disabled === false`);
    await evaluate(`${button}.click()`);
  }
  // Account screens live in the sidebar menu; on mobile, inside the Conta tab.
  async function openAccount(label) {
    await evaluate("document.querySelector('#account-menu-trigger').click()");
    await waitFor("Boolean(document.querySelector('#account-menu'))");
    await click(label);
  }
  const openTab = (view) =>
    evaluate(
      `document.querySelector('.cherry-tabs [data-view=${view}]').click()`,
    );
  async function recordAction(name, action, detail = "") {
    const trigger = JSON.stringify(`[aria-label="Opções de ${name}"]`);
    const item = JSON.stringify(
      `[aria-label="${`${action} ${name} ${detail}`.trim()}"]`,
    );
    await waitFor(
      `document.querySelector(${trigger}) && !document.querySelector(${trigger}).disabled`,
    );
    await evaluate(`document.querySelector(${trigger}).click()`);
    await waitFor(`Boolean(document.querySelector(${item}))`);
    await evaluate(`document.querySelector(${item}).click()`);
  }
  async function requestLink() {
    // Advance only the browser's clock between independent login scenarios.
    // The API's real rate limit and token expiry remain unchanged.
    await evaluate(`
      (() => {
        const cooldown = JSON.parse(
          sessionStorage.getItem("cherry:email-cooldown") ?? "null",
        );
        if (cooldown && cooldown.retryAt > Date.now()) {
          const originalNow = Date.now.bind(Date);
          Date.now = () => Math.max(originalNow(), cooldown.retryAt + 1);
        }
      })()
    `);
    await waitFor(
      "document.querySelector('form button') && !document.querySelector('form button').disabled",
    );
    await evaluate(
      "document.querySelector('#login-email').focus(); document.querySelector('#login-email').select()",
    );
    await command("Input.insertText", {
      text: "browser-smoke@example.invalid",
    });
    await evaluate("document.querySelector('form').requestSubmit()");
    await waitFor(
      "document.body.textContent.includes('Se o endereço puder ser utilizado')",
    );
  }
  await command("Runtime.enable");
  await command("Page.enable");
  const sessionGate = await command("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      const originalFetch = window.fetch.bind(window);
      const sessionReady = new Promise(resolve => {
        window.releaseCherryProfile = resolve;
      });
      window.fetch = async (input, ...options) => {
        if (input === "/api/v1/me") await sessionReady;
        return originalFetch(input, ...options);
      };
    `,
  });
  await command("Page.navigate", { url: origin });
  await waitFor("Boolean(document.querySelector('.cherry-gate'))");
  assert.equal(
    await evaluate("Boolean(document.querySelector('#login-email'))"),
    false,
  );
  await evaluate("window.releaseCherryProfile()");
  await waitFor(
    "document.querySelector('#login-email') && !document.querySelector('form button').disabled",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('label[for=login-email]').textContent",
    ),
    "Seu e-mail",
  );
  assert.equal(
    await evaluate(
      "Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Entrar com Google').disabled",
    ),
    true,
  );
  await waitFor("document.querySelector('.cherry-wordmark')?.naturalWidth > 0");
  const brand = await evaluate(`
    (async () => {
      const wordmark = document.querySelector(".cherry-wordmark");
      const favicon = document.querySelector('link[rel="icon"]');
      if (!wordmark || !favicon) throw new Error("Brand assets missing");
      const icon = new Image();
      icon.src = favicon.href;
      await icon.decode();

      function raster(image, width, height, isIcon) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        let visible = 0;
        let dot = 0;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const index = (y * width + x) * 4;
            if (
              pixels[index + 3] > 128 &&
              (!isIcon || pixels[index] > 200)
            ) {
              visible++;
              if (x >= width * (isIcon ? 0.75 : 0.94)) dot++;
            }
          }
        }
        return { width, visible, dot };
      }

      const fonts = await Promise.all(
        ['400 24px "Bodoni Moda"', "600 16px Manrope",
          '400 12px "IBM Plex Mono"'].map(async (font) => {
          const faces = await document.fonts.load(font);
          return faces.length > 0 && faces.every(face => face.status === "loaded");
        }),
      );
      return {
        fonts,
        iconType: favicon.type,
        wordmarkName: wordmark.alt,
        marks: [96, 112, 148].map(width =>
          raster(wordmark, width, Math.round(width * 1050 / 2940), false)),
        icons: [16, 32, 48].map(size => raster(icon, size, size, true)),
      };
    })()
  `);
  assert.deepEqual(brand.fonts, [true, true, true]);
  assert.equal(brand.iconType, "image/svg+xml");
  assert.equal(brand.wordmarkName, "Cherry");
  for (const sample of [...brand.marks, ...brand.icons]) {
    assert.ok(sample.visible > 0, `Empty asset at ${sample.width}px`);
    assert.ok(sample.dot > 0, `Missing final dot at ${sample.width}px`);
  }
  // The narrow workspace has tabs instead of the wordmark, so check it here.
  for (const width of [320, 390]) {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await waitFor(`innerWidth === ${width}`);
    assert.equal(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
      true,
    );
    assert.ok(
      (await evaluate(
        "document.querySelector('.cherry-wordmark').getBoundingClientRect().width",
      )) >= 96,
      `Wordmark below minimum at ${width}px viewport`,
    );
  }
  await command("Emulation.clearDeviceMetricsOverride");
  assert.equal(
    await evaluate(
      "document.querySelector('#login-email').getBoundingClientRect().height >= 44",
    ),
    true,
  );
  const staleEmail = "stale-link@example.invalid";
  const oldLinkResponse = await globalThis.fetch(
    `${origin}/api/v1/auth/email/request`,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ email: staleEmail }),
    },
  );
  assert.equal(oldLinkResponse.status, 202);
  const oldLink = deliveries.at(-1);
  const replacementResponse = await globalThis.fetch(
    `${origin}/api/v1/auth/email/request`,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ email: staleEmail }),
    },
  );
  assert.equal(replacementResponse.status, 202);
  assert.notEqual(deliveries.at(-1), oldLink);
  await command("Page.removeScriptToEvaluateOnNewDocument", {
    identifier: sessionGate.identifier,
  });
  await command("Page.navigate", { url: oldLink });
  await waitFor(
    "Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Confirmar entrada' && !button.disabled)",
  );
  await click("Confirmar entrada");
  await waitFor(
    "document.body.textContent.includes('Este link não está mais disponível')",
  );
  await click("Voltar para a entrada");
  await waitFor("Boolean(document.querySelector('#login-email'))");
  deliveries.length = 0;
  await requestLink();
  await waitFor(
    "document.querySelector('form button')?.textContent.startsWith('Reenviar em ')",
  );
  assert.equal(
    await evaluate("document.querySelector('form button').disabled"),
    true,
  );
  assert.equal(
    await evaluate(
      "JSON.parse(sessionStorage.getItem('cherry:email-cooldown')).attempts",
    ),
    1,
  );
  await evaluate("document.querySelector('form').requestSubmit()");
  await pause(200);
  assert.equal(deliveries.length, 1);
  await command("Page.navigate", { url: deliveries[0] });
  await waitFor(
    "Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Confirmar entrada' && !button.disabled)",
  );
  assert.equal(await evaluate("location.hash"), "");
  assert.equal(
    await evaluate("Boolean(document.querySelector('#login-email'))"),
    false,
  );
  assert.equal(
    await evaluate("document.querySelector('#auth-title').textContent"),
    "Confirme sua entrada",
  );
  assert.equal(
    await evaluate("fetch('/api/v1/me').then(response => response.status)"),
    401,
  );
  await evaluate(`
    window.originalCherryFetch = window.fetch;
    window.fetch = async (...args) => {
      if (args[0] === "/api/v1/me") {
        await new Promise(resolve => { window.releaseCherryProfile = resolve; });
      }
      return window.originalCherryFetch(...args);
    };
  `);
  await click("Confirmar entrada");
  await waitFor("typeof window.releaseCherryProfile === 'function'");
  assert.equal(
    await evaluate("Boolean(document.querySelector('.cherry-gate'))"),
    true,
  );
  assert.equal(
    await evaluate("Boolean(document.querySelector('#login-email'))"),
    false,
  );
  await evaluate(
    "window.releaseCherryProfile(); window.fetch = window.originalCherryFetch",
  );
  await waitFor("Boolean(document.querySelector('#planning-projects'))");
  assert.equal(
    await evaluate(
      `${visibleLabel}(document.querySelector('nav [aria-current=page]'))`,
    ),
    "Projetos",
  );
  await evaluate(
    "void (window.cherryNavigationMarker = document.querySelector('.cherry-sidebar'))",
  );
  await openAccount("Visão geral");
  await waitFor("document.body.textContent.includes('Conta autenticada')");
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('#planning-areas').closest('[hidden]'))",
    ),
    true,
  );
  await openAccount("Métodos de entrada");
  await waitFor("Boolean(document.querySelector('#auth-methods'))");
  assert.equal(
    await evaluate(
      "window.cherryNavigationMarker === document.querySelector('.cherry-sidebar')",
    ),
    true,
  );
  assert.equal(
    await evaluate("sessionStorage.getItem('cherry:email-cooldown')"),
    null,
  );
  assert.equal(
    await evaluate("document.cookie.includes('session_token')"),
    false,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[aria-label=\"Remover e-mail\"]').disabled",
    ),
    true,
  );
  await click("Áreas");
  await waitFor(
    "!document.querySelector('#planning-areas').closest('[hidden]')",
  );
  assert.equal(
    await evaluate("Boolean(document.querySelector('#auth-methods'))"),
    false,
  );
  for (const width of [320, 390]) {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await waitFor(`innerWidth === ${width}`);
    assert.equal(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
      true,
    );
    assert.deepEqual(
      await evaluate(
        "Array.from(document.querySelectorAll('.cherry-tabs button')).map(tab => [tab.dataset.view, tab.getBoundingClientRect().height >= 44])",
      ),
      [
        ["inbox", true],
        ["projects", true],
        ["areas", true],
        ["overview", true],
      ],
    );
    assert.equal(
      await evaluate(
        "getComputedStyle(document.querySelector('.cherry-sidebar')).display",
      ),
      "none",
    );
  }
  await openTab("overview");
  await waitFor("Boolean(document.querySelector('button.cherry-record'))");
  await evaluate(
    "Array.from(document.querySelectorAll('button.cherry-record')).find(row => row.textContent.startsWith('Dispositivos conectados')).click()",
  );
  await waitFor("Boolean(document.querySelector('#auth-sessions'))");
  assert.equal(
    await evaluate(
      "document.documentElement.scrollWidth <= innerWidth && getComputedStyle(document.querySelector('.cherry-account-tabs')).display === 'none'",
    ),
    true,
  );
  await click("Voltar para Conta");
  await waitFor("Boolean(document.querySelector('button.cherry-record'))");
  await openTab("areas");
  await waitFor(
    "!document.querySelector('#planning-areas').closest('[hidden]')",
  );
  await waitFor(
    "document.querySelector('#planning-areas')?.textContent.includes('Nenhuma área')",
  );
  const filterTop = await evaluate(
    "document.querySelector('#area-filter').getBoundingClientRect().top",
  );
  await click("Nova área");
  await waitFor("Boolean(document.querySelector('dialog:modal'))");
  await waitFor("document.activeElement?.id === 'area-name'");
  assert.equal(
    await evaluate(
      "document.querySelector('#area-filter').getBoundingClientRect().top",
    ),
    filterTop,
  );
  assert.equal(
    await evaluate(
      "(() => { document.querySelector('#area-filter').focus(); return document.activeElement?.id === 'area-name'; })()",
    ),
    true,
  );
  await command("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await command("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await waitFor(
    "!document.querySelector('dialog:modal') && document.activeElement?.id === 'new-area-button'",
  );
  await click("Nova área");
  await waitFor("Boolean(document.querySelector('dialog:modal #area-name'))");
  await waitFor("document.activeElement?.id === 'area-name'");
  await command("Input.insertText", { text: "Área de teste" });
  await evaluate("document.querySelector('#area-color').click()");
  await waitFor("!document.querySelector('#area-color-options').hidden");
  await evaluate("document.querySelector('[aria-label=\"Sálvia\"]').click()");
  assert.equal(
    await evaluate("document.querySelector('[aria-label=\"Sálvia\"]').checked"),
    true,
  );
  await evaluate(
    "document.querySelector('.cherry-dialog-form').requestSubmit()",
  );
  await waitFor(
    "document.querySelector('.cherry-areas-list')?.textContent.includes('Área de teste')",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.cherry-area-marker').style.backgroundColor",
    ),
    "rgb(129, 151, 131)",
  );
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible]')?.textContent.includes('Área criada.')",
  );
  await waitFor("!document.querySelector('.cherry-snackbar[data-visible]')");
  assert.equal(
    await evaluate("document.querySelectorAll('[role=menuitem]').length"),
    0,
  );
  await evaluate("document.querySelector('.cherry-area-menu-trigger').focus()");
  await evaluate(
    "document.querySelector('.cherry-area-menu-trigger').dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}))",
  );
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Editar Área de teste'",
  );
  await evaluate(
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}))",
  );
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Arquivar Área de teste'",
  );
  await evaluate(
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))",
  );
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Opções de Área de teste' && !document.querySelector('[role=menu]')",
  );
  await recordAction("Área de teste", "Editar");
  await waitFor("Boolean(document.querySelector('dialog:modal #area-name'))");
  await waitFor("document.activeElement?.id === 'area-name'");
  await evaluate(
    "document.querySelector('#area-name').focus(); document.querySelector('#area-name').select()",
  );
  await command("Input.insertText", { text: "Área atualizada" });
  assert.equal(
    await evaluate("document.querySelector('[aria-label=\"Sálvia\"]').checked"),
    true,
  );
  await evaluate("document.querySelector('#area-color').click()");
  await waitFor("!document.querySelector('#area-color-options').hidden");
  await evaluate(
    "document.querySelector('input[name=area-color-choice][value=\"\"]').click()",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#area-color').textContent.includes('Sem cor')",
    ),
    true,
  );
  await evaluate(
    "document.querySelector('.cherry-dialog-form').requestSubmit()",
  );
  await waitFor(
    "document.querySelector('.cherry-areas-list')?.textContent.includes('Área atualizada')",
  );
  await recordAction("Área atualizada", "Arquivar");
  await waitFor(
    "document.querySelector('#planning-areas')?.textContent.includes('Nenhuma área')",
  );
  await evaluate(`
    (() => {
      const filter = document.querySelector("#area-filter");
      filter.value = "archived";
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
  await waitFor(
    "Boolean(document.querySelector('[aria-label=\"Opções de Área atualizada\"]'))",
  );
  await recordAction("Área atualizada", "Restaurar");
  await waitFor(
    "document.querySelector('#planning-areas')?.textContent.includes('Nenhuma área arquivada')",
  );
  await evaluate(`
    (() => {
      const filter = document.querySelector("#area-filter");
      filter.value = "active";
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    })()
  `);
  await waitFor(
    "document.querySelector('.cherry-areas-list')?.textContent.includes('Área atualizada')",
  );
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
  // On a phone the menu stays at the right edge of its row, large enough to touch.
  assert.deepEqual(
    await evaluate(`
      (() => {
        const row = document.querySelector('.cherry-area-record').getBoundingClientRect();
        const menu = document.querySelector('.cherry-area-menu-trigger').getBoundingClientRect();
        return {
          mobile: innerWidth === 390,
          right: Math.abs(row.right - menu.right) <= 1,
          touch: menu.width >= 44 && menu.height >= 44,
          fits: document.documentElement.scrollWidth <= innerWidth,
        };
      })()
    `),
    { mobile: true, right: true, touch: true, fits: true },
  );
  // Near the foot of a short phone the menu opens upwards, clear of the tabs.
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 420,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await waitFor("innerHeight === 420");
  await evaluate(`
    (() => {
      const trigger = document.querySelector('.cherry-area-menu-trigger');
      trigger.closest('li').style.marginTop = '400px';
      scrollTo(0, document.documentElement.scrollHeight);
      trigger.click();
    })()
  `);
  await waitFor("Boolean(document.querySelector('[role=menu]'))");
  assert.equal(
    await evaluate(
      "document.querySelector('[role=menu]').getBoundingClientRect().bottom <= document.querySelector('.cherry-tabs').getBoundingClientRect().top && document.querySelector('[role=menu]').getBoundingClientRect().top >= 0",
    ),
    true,
  );
  await evaluate(`
    (() => {
      const trigger = document.querySelector('.cherry-area-menu-trigger');
      trigger.click();
      trigger.closest('li').style.marginTop = '';
      scrollTo(0, 0);
    })()
  `);
  // Exercise a real pointer reorder and keyboard alternative in the desktop shell.
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor("innerWidth === 1200");
  await click("Nova área");
  await waitFor("Boolean(document.querySelector('#area-name'))");
  assert.equal(
    await evaluate("Boolean(document.querySelector('#area-position'))"),
    false,
  );
  await evaluate("document.querySelector('#area-name').focus()");
  await command("Input.insertText", { text: "Segunda área" });
  await evaluate(
    "document.querySelector('.cherry-dialog-form').requestSubmit()",
  );
  await waitFor(
    "document.querySelectorAll('.cherry-area-record').length === 2",
  );
  await waitFor(
    "!document.querySelector('[aria-label=\"Reordenar Segunda área\"]').disabled",
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Reordenar Segunda área\"]').scrollIntoView({ block: 'center' })",
  );
  const points = await evaluate(`
    (() => {
      const handle = document.querySelector('[aria-label="Reordenar Segunda área"]');
      const from = handle.getBoundingClientRect();
      const to = document.querySelector('.cherry-area-record').getBoundingClientRect();
      return { x: from.x + from.width / 2, y: from.y + from.height / 2,
        tx: to.x + from.width / 2, ty: to.y + to.height / 4 };
    })()
  `);
  if (
    await evaluate("matchMedia('(hover: hover) and (pointer: fine)').matches")
  ) {
    await evaluate("document.activeElement?.blur()");
    await command("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 0,
      y: 0,
    });
    await waitFor(
      "getComputedStyle(document.querySelector('.cherry-area-menu-trigger')).opacity === '0'",
    );
    await command("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: points.tx,
      y: points.ty,
    });
    await waitFor(
      "getComputedStyle(document.querySelector('.cherry-area-menu-trigger')).opacity === '1'",
    );
  }
  assert.equal(
    await evaluate(
      `document.elementFromPoint(${points.x}, ${points.y})?.closest('.cherry-area-handle')?.getAttribute('aria-label')`,
    ),
    "Reordenar Segunda área",
  );
  assert.equal(
    await evaluate(
      `document.elementFromPoint(${points.tx}, ${points.ty})?.closest('.cherry-area-record')?.querySelector('strong')?.textContent`,
    ),
    "Área atualizada",
  );
  await command("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: points.x,
    y: points.y,
  });
  await command("Input.dispatchMouseEvent", {
    type: "mousePressed",
    button: "left",
    buttons: 1,
    clickCount: 1,
    x: points.x,
    y: points.y,
  });
  await waitFor("Boolean(document.querySelector('[data-dragging]'))");
  await command("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    button: "left",
    buttons: 1,
    x: points.tx,
    y: points.ty,
  });
  await waitFor("Boolean(document.querySelector('[data-drop=before]'))");
  await command("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    button: "left",
    buttons: 0,
    clickCount: 1,
    x: points.tx,
    y: points.ty,
  });
  await waitFor(
    "document.querySelector('.cherry-area-record strong')?.textContent === 'Segunda área'",
  );
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible]')?.textContent.includes('Ordem atualizada.')",
  );
  await command("Page.reload");
  await waitFor("Boolean(document.querySelector('#planning-projects'))");
  await click("Áreas");
  await waitFor(
    "!window.cherryNavigationMarker && document.querySelector('.cherry-area-record strong')?.textContent === 'Segunda área'",
  );
  await evaluate(`
    (() => {
      const handle = document.querySelector('[aria-label="Reordenar Segunda área"]');
      handle.focus();
      handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    })()
  `);
  await waitFor(
    "document.querySelector('.cherry-area-record strong')?.textContent === 'Área atualizada'",
  );
  await waitFor(
    "document.activeElement?.getAttribute('aria-label') === 'Reordenar Segunda área'",
  );
  const deleteFilterTop = await evaluate(
    "document.querySelector('#area-filter').getBoundingClientRect().top",
  );
  await recordAction("Segunda área", "Excluir");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #area-delete-title'))",
  );
  await waitFor("document.activeElement?.textContent === 'Cancelar'");
  assert.equal(
    await evaluate(
      "document.querySelector('#area-filter').getBoundingClientRect().top",
    ),
    deleteFilterTop,
  );
  await click("Cancelar");
  await waitFor(
    "!document.querySelector('dialog:modal') && document.activeElement?.getAttribute('aria-label') === 'Opções de Segunda área'",
  );
  assert.equal(
    await evaluate("document.querySelectorAll('.cherry-area-record').length"),
    2,
  );
  await recordAction("Segunda área", "Excluir");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #area-delete-title'))",
  );
  await click("Excluir definitivamente");
  await waitFor(
    "document.querySelectorAll('.cherry-area-record').length === 1",
  );
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible]')?.textContent.includes('Área excluída.')",
  );
  // Projects are now the initial workspace; exercise the full planning UI.
  await click("Projetos");
  await waitFor(
    "document.querySelector('#new-project-button') && !document.querySelector('#new-project-button').disabled",
  );
  await click("Novo projeto");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #project-name'))",
  );
  await waitFor("document.activeElement?.id === 'project-name'");
  await command("Input.insertText", { text: "Projeto de teste" });
  await evaluate(`
    (() => {
      document.querySelector("input[name=project-status][value=PLANNED]").click();
      document.querySelector("#project-start").click();
    })()
  `);
  await waitFor("Boolean(document.querySelector('#project-calendar'))");
  const today = await evaluate(
    `fetch('/api/v1/me').then(r => r.json()).then(user => new Intl.DateTimeFormat('en-CA', {timeZone: user.timezone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date()))`,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[aria-label=\"Ano anterior\"]').disabled",
    ),
    true,
  );
  assert.equal(
    await evaluate(
      `Array.from(document.querySelectorAll('[data-calendar-value]')).every(button => button.disabled === (button.dataset.calendarValue < ${JSON.stringify(today.slice(0, 7))}))`,
    ),
    true,
  );
  await click("Dia exato");
  await waitFor(
    "Boolean(document.querySelector('.cherry-calendar-grid[data-mode=day]'))",
  );
  assert.equal(
    await evaluate(
      `Array.from(document.querySelectorAll('[data-calendar-value]')).every(button => button.disabled === (button.dataset.calendarValue < ${JSON.stringify(today)}))`,
    ),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[aria-label=\"Mês anterior\"]').disabled",
    ),
    true,
  );
  await click("Mês aproximado");
  await waitFor(
    "Boolean(document.querySelector('.cherry-calendar-grid[data-mode=month]'))",
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Próximo ano\"]').click()",
  );
  const forecastYear = Number(today.slice(0, 4)) + 1;
  await waitFor(
    `Number(document.querySelector('#project-calendar').dataset.calendarYear) === ${forecastYear}`,
  );
  const forecastMonth = `${forecastYear}-03`;
  const forecastLabel = `março de ${forecastYear}`;
  const forecastPeriod = `a partir de mar ${forecastYear}`;
  await evaluate(
    `document.querySelector('[data-calendar-value="${forecastMonth}"]').click()`,
  );
  await waitFor(
    `document.querySelector('#project-start').textContent.includes(${JSON.stringify(forecastLabel)})`,
  );
  await evaluate("document.querySelector('#project-due').click()");
  await waitFor("Boolean(document.querySelector('#project-calendar'))");
  await click("Dia exato");
  await waitFor(
    "Boolean(document.querySelector('.cherry-calendar-grid[data-mode=day]'))",
  );
  await evaluate("document.querySelector('.cherry-calendar-clear').click()");
  await waitFor("!document.querySelector('#project-calendar')");
  // Every priority is visible and the arrows move between them.
  assert.equal(
    await evaluate(
      "document.querySelectorAll('input[name=project-priority]').length",
    ),
    4,
  );
  await evaluate(
    "document.querySelector('input[name=project-priority][value=LOW]').focus()",
  );
  for (const type of ["keyDown", "keyUp"])
    await command("Input.dispatchKeyEvent", {
      type,
      key: "ArrowRight",
      code: "ArrowRight",
      windowsVirtualKeyCode: 39,
    });
  await waitFor(
    "document.querySelector('input[name=project-priority]:checked')?.value === 'MEDIUM'",
  );
  // Leaving with changes asks first; Escape twice keeps the form.
  for (const expected of [true, false]) {
    for (const type of ["keyDown", "keyUp"])
      await command("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
    await waitFor(
      `document.querySelector('dialog:modal').textContent.includes('Descartar o que você preencheu?') === ${expected}`,
    );
  }
  await click("Salvar projeto");
  await waitFor(
    "document.querySelector('.cherry-project-row')?.textContent.includes('Projeto de teste')",
  );
  await waitFor(
    `document.querySelector('.cherry-project-row')?.textContent.includes(${JSON.stringify(forecastPeriod)})`,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.cherry-project-row').textContent.includes('Sem área')",
    ),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.cherry-state').textContent"),
    "Planejado",
  );
  await waitFor(
    "document.querySelector('.cherry-project-priority[data-priority=MEDIUM]')?.textContent === 'Média'",
  );
  await click("Cards");
  await waitFor(
    "document.querySelector('.cherry-project-card')?.textContent.includes('Projeto de teste') && !document.querySelector('.cherry-project-row')",
  );
  await click("Lista");
  await waitFor("Boolean(document.querySelector('.cherry-project-row'))");
  await command("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await waitFor("innerWidth === 320");
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
  await evaluate(
    "document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]').click()",
  );
  await recordAction("Projeto de teste", "Editar");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #project-name'))",
  );
  assert.equal(
    await evaluate("document.querySelector('#project-start').textContent"),
    forecastLabel,
  );
  assert.equal(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    true,
  );
  await evaluate(`
    Array.from(document.querySelectorAll("input[name=project-area]"))
      .find(option => option.closest("label").textContent === "Área atualizada").click()
  `);
  await click("Salvar projeto");
  await waitFor(
    "document.querySelector('.cherry-project-summary')?.textContent.includes('Área atualizada')",
  );
  await recordAction("Projeto de teste", "Arquivar");
  // Close the project action and run the plan journey while the project is writable.
  await waitFor("Boolean(document.querySelector('#project-transition-title'))");
  await click("Cancelar");
  await verifyActionPlans({
    command,
    evaluate,
    waitFor,
    click,
    recordAction,
    prisma: app.get(AuthService).prisma,
    reauthenticate: async () => {
      await click("Entrar novamente");
      await requestLink();
      await command("Page.navigate", { url: deliveries.at(-1) });
      await waitFor(
        "Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Confirmar entrada' && !button.disabled)",
      );
      await click("Confirmar entrada");
      await waitFor(
        "Boolean(document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]'))",
      );
      await evaluate(
        "document.querySelector('[aria-label=\"Ver projeto Projeto de teste\"]').click()",
      );
    },
  });
  await verifyTasks({
    command,
    evaluate,
    waitFor,
    click,
    recordAction,
    prisma: app.get(AuthService).prisma,
  });
  await verifyRecurrence({
    command,
    evaluate,
    waitFor,
    click,
    prisma: app.get(AuthService).prisma,
  });
  await recordAction("Projeto de teste", "Arquivar");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #project-transition-title'))",
  );
  await click("Arquivar projeto");
  await recordAction("Projeto de teste", "Restaurar");
  const paused =
    "document.querySelector('input[name=restore-project-status][value=PAUSED]')";
  await waitFor(`Boolean(${paused})`);
  await evaluate(`${paused}.click()`);
  await click("Restaurar projeto");
  await waitFor(
    "document.querySelector('.cherry-state')?.textContent === 'Pausado'",
  );
  await click("Voltar para Projetos");
  await waitFor(
    "document.querySelector('.cherry-project-row')?.textContent.includes('Projeto de teste')",
  );
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor("innerWidth === 1200");
  // A 1366x768 laptop leaves about 625px for the page; the menu must fit.
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1366,
    height: 625,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await waitFor("innerWidth === 1366 && innerHeight === 625");
  assert.equal(
    await evaluate(
      "(() => { const sidebar = document.querySelector('.cherry-sidebar'); return sidebar.scrollHeight <= sidebar.clientHeight; })()",
    ),
    true,
  );
  await click("Áreas");
  await waitFor("Boolean(document.querySelector('.cherry-area-record'))");
  const beforeLinkedDelete = await evaluate(
    "document.querySelector('#area-filter').getBoundingClientRect().top",
  );
  await recordAction("Área atualizada", "Excluir");
  await waitFor(
    "Boolean(document.querySelector('dialog:modal #area-delete-title'))",
  );
  await click("Excluir definitivamente");
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible][data-tone=error]')?.textContent.includes('Não foi possível excluir')",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#area-filter').getBoundingClientRect().top",
    ),
    beforeLinkedDelete,
  );
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('#planning-areas .cherry-feedback--error'))",
    ),
    false,
  );
  await waitFor(
    "!document.querySelector('.cherry-snackbar[data-visible][data-tone=error]')",
  );
  await waitFor(
    "document.querySelector('.cherry-area-record strong')?.textContent === 'Área atualizada'",
  );
  // The API asks for a recent sign-in; the interrupted action comes back after
  // the link of the e-mail and still waits for a confirmation.
  await evaluate(`
    window.originalCherryFetch = window.fetch;
    window.cherryRevocations = 0;
    window.fetch = async (...args) => {
      if (args[1]?.method === "DELETE") {
        window.cherryRevocations++;
        return Response.json({ message: "REAUTHENTICATION_REQUIRED" }, { status: 403 });
      }
      return window.originalCherryFetch(...args);
    };
  `);
  await openAccount("Dispositivos conectados");
  await waitFor("Boolean(document.querySelector('#auth-sessions'))");
  await click("Revogar esta sessão");
  await waitFor(
    "document.querySelector('dialog:modal')?.textContent.includes('Você sai do Cherry agora')",
  );
  assert.equal(await evaluate("window.cherryRevocations"), 0);
  await click("Revogar sessão");
  await waitFor(
    "document.querySelector('dialog:modal')?.textContent.includes('Entre novamente para continuar')",
  );
  await click("Receber link de entrada");
  await waitFor(
    "document.querySelector('dialog:modal')?.textContent.includes('Enviamos um link')",
  );
  await command("Page.navigate", { url: deliveries.at(-1) });
  await click("Confirmar entrada");
  await waitFor(
    "document.querySelector('dialog:modal')?.textContent.includes('Revogar o acesso deste dispositivo?')",
  );
  assert.equal(
    await evaluate("localStorage.getItem('cherry:pending-account-action')"),
    null,
  );
  const sessionCount = await evaluate(
    "fetch('/api/v1/auth/sessions').then(r => r.json()).then(items => items.length)",
  );
  await click("Revogar sessão");
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible]')?.textContent.includes('Sessão revogada.') && !document.querySelector('dialog:modal')",
  );
  assert.equal(
    await evaluate(
      "fetch('/api/v1/auth/sessions').then(r => r.json()).then(items => items.length)",
    ),
    sessionCount - 1,
  );
  await evaluate(`
    window.originalCherryFetch = window.fetch;
    window.fetch = async (...args) => {
      if (String(args[0]).startsWith("/api/v1/auth/sessions/")) {
        await new Promise(resolve => { window.releaseCherryAction = resolve; });
      }
      return window.originalCherryFetch(...args);
    };
  `);
  await click("Revogar esta sessão");
  await click("Revogar sessão");
  await waitFor("Boolean(document.querySelector('button[data-busy]'))");
  assert.equal(
    await evaluate("document.querySelectorAll('button[data-busy]').length"),
    1,
  );
  assert.equal(
    await evaluate("document.querySelector('button[data-busy]').textContent"),
    "Revogar sessão",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('button[data-blocked]').length > 0",
    ),
    true,
  );
  await evaluate(
    "window.releaseCherryAction(); window.fetch = window.originalCherryFetch",
  );
  await waitFor(
    "document.querySelector('.cherry-snackbar[data-visible]')?.textContent.includes('Sessão revogada. Entre novamente.')",
  );
  assert.equal(
    await evaluate("fetch('/api/v1/me').then(response => response.status)"),
    401,
  );
  await waitFor("!document.querySelector('.cherry-snackbar[data-visible]')");
  await requestLink();
  await command("Page.navigate", { url: deliveries.at(-1) });
  await waitFor(
    "Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Confirmar entrada' && !button.disabled)",
  );
  await click("Confirmar entrada");
  await waitFor("Boolean(document.querySelector('#planning-areas'))");
  const prisma = app.get(AuthService).prisma;
  const principal = await prisma.authPrincipal.findUniqueOrThrow({
    where: { email: "browser-smoke@example.invalid" },
  });
  await prisma.authStore.updateMany({
    where: { ownerId: principal.id },
    data: { expiresAt: new Date(0) },
  });
  await evaluate("window.dispatchEvent(new Event('focus'))");
  await waitFor(
    "document.body.textContent.includes('Sua sessão foi encerrada')",
  );
  assert.equal(
    await evaluate("Boolean(document.querySelector('#login-email'))"),
    false,
  );
  await click("Entrar novamente");
  await requestLink();
  await command("Page.navigate", { url: deliveries.at(-1) });
  await waitFor(
    "Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Confirmar entrada' && !button.disabled)",
  );
  await click("Confirmar entrada");
  await waitFor("Boolean(document.querySelector('#planning-areas'))");
  await openAccount("Sair");
  await waitFor("document.body.textContent.includes('Você saiu do Cherry.')");
  assert.equal(
    await evaluate("fetch('/api/v1/me').then(response => response.status)"),
    401,
  );
  assert.deepEqual(errors, []);
  console.info(
    "Chrome smoke passed: email request, prefetch-safe confirmation, private session, revocation, expiry, logout, areas, projects, plans, tasks and Inbox, civil month and mobile layout. Email boundary controlled; no real Google login.",
  );
} finally {
  socket?.close();
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const exited = new Promise((resolve) => chrome.once("exit", resolve));
    chrome.kill();
    await exited;
  }
  await vite?.close();
  await app.close();
  await rm(profileDir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
