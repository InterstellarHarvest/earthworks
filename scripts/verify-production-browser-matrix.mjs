#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUTPUT_ROOT = process.env.BROWSER_MATRIX_OUTPUT_ROOT || "/private/tmp/earthworks-browser-matrix";
const REPORT_PATH = join(OUTPUT_ROOT, "report.json");
const AUTHORED_SCENARIO = process.env.BROWSER_MATRIX_SCENARIO || "harbor-loop";
const NAVIGATION_TIMEOUT = Number(process.env.BROWSER_MATRIX_TIMEOUT || 20_000);
const SUBPATH = "/Earthworks";

const routes = [
  { id: "riverbend", path: "/" },
  { id: "scenario-library", path: "/scenarios/" },
  { id: "authored-scenario", path: `/scenarios/play/?scenario=${AUTHORED_SCENARIO}&state=initial` },
];
const viewports = [
  { id: "desktop", width: 1280, height: 800, reducedMotion: "no-preference" },
  { id: "phone", width: 390, height: 844, reducedMotion: "reduce" },
];
const basePaths = [
  { id: "root", path: "" },
  { id: "subpath", path: SUBPATH },
];

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function discoverPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    "playwright",
    "@playwright/test",
  ].filter(Boolean);
  const nvmRoot = process.env.NVM_DIR || join(process.env.HOME || "", ".nvm");
  const versionsRoot = join(nvmRoot, "versions", "node");
  if (existsSync(versionsRoot)) {
    for (const version of readdirSync(versionsRoot).sort().reverse()) {
      candidates.push(join(versionsRoot, version, "lib", "node_modules", "playwright"));
      candidates.push(join(versionsRoot, version, "lib", "node_modules", "@playwright", "test"));
    }
  }

  const failures = [];
  for (const candidate of [...new Set(candidates)]) {
    try {
      const module = require(candidate);
      const api = module.chromium ? module : module.default;
      if (api?.chromium && api?.firefox && api?.webkit) {
        let version = "unknown";
        try {
          const packagePath = require.resolve(`${candidate}/package.json`);
          version = JSON.parse(readFileSync(packagePath, "utf8")).version;
        } catch {}
        return { api, candidate, version, failures };
      }
      failures.push(`${candidate}: module does not expose Chromium, Firefox, and WebKit`);
    } catch (error) {
      failures.push(`${candidate}: ${error.code || error.message}`);
    }
  }
  return { api: null, candidate: null, version: null, failures };
}

function projectFile(pathname) {
  let relative = decodeURIComponent(pathname);
  if (relative === SUBPATH) relative = "/";
  else if (relative.startsWith(`${SUBPATH}/`)) relative = relative.slice(SUBPATH.length);
  relative = relative.replace(/^\/+/, "");
  let target = resolve(ROOT, normalize(relative));
  if (target !== resolve(ROOT) && !target.startsWith(`${resolve(ROOT)}${sep}`)) return null;
  if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
  return target;
}

async function startStaticServer() {
  const server = createServer((request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      const target = projectFile(url.pathname);
      if (!target || !existsSync(target) || !statSync(target).isFile()) {
        response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        response.end("Not found");
        return;
      }
      response.writeHead(200, {
        "cache-control": "no-store",
        "content-type": mimeTypes[extname(target).toLowerCase()] || "application/octet-stream",
      });
      if (request.method === "HEAD") response.end();
      else createReadStream(target).pipe(response);
    } catch (error) {
      response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      response.end(error.message);
    }
  });
  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  const address = server.address();
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolvePromise, reject) =>
      server.close(error => error ? reject(error) : resolvePromise())),
  };
}

function canvasHasPaint(selector) {
  return selector => {
    const canvas = document.querySelector(selector);
    if (!canvas?.width || !canvas?.height) return false;
    const context = canvas.getContext("2d");
    if (!context) return false;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] !== 0) return true;
    }
    return false;
  };
}

async function verifyReducedMotion(page, expected) {
  const matches = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  assert.equal(matches, expected, `prefers-reduced-motion should be ${expected}`);
}

async function verifyRiverbend(page, reducedMotion) {
  await page.waitForFunction(canvasHasPaint("#game-canvas"), "#game-canvas");
  await page.waitForFunction(() => document.activeElement?.id === "start-button");
  assert.equal(await page.locator("#intro-screen").evaluate(element => !element.classList.contains("hidden")), true);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#intro-screen")?.classList.contains("hidden"));
  assert.equal(await page.locator("#game-canvas").evaluate(element => document.activeElement === element), true);

  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("#map-selection-status")?.textContent.trim());
  assert.equal(await page.locator("#radial-menu").evaluate(element => element.classList.contains("hidden")), false);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#radial-menu .radial-action").first().evaluate(
    element => document.activeElement === element,
  ), true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#game-canvas").evaluate(element => document.activeElement === element), true);

  const help = page.locator("#help-button");
  await help.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector("#modal-backdrop")?.classList.contains("hidden"));
  assert.equal(await page.locator("#modal-close").evaluate(element => document.activeElement === element), true);
  await page.keyboard.press("Escape");
  assert.equal(await help.evaluate(element => document.activeElement === element), true);

  await verifyReducedMotion(page, reducedMotion);
  if (reducedMotion) {
    const firstFrame = await page.locator("#game-canvas").screenshot();
    await page.waitForTimeout(300);
    const secondFrame = await page.locator("#game-canvas").screenshot();
    assert.equal(firstFrame.equals(secondFrame), true, "Riverbend canvas should remain still with reduced motion");
  }
  return {
    canvas: await page.locator("#game-canvas").evaluate(element => ({
      width: element.width,
      height: element.height,
      label: element.getAttribute("aria-label"),
    })),
    keyboard: ["intro dialog", "map selection", "radial menu", "report dialog", "focus restoration"],
  };
}

async function verifyScenarioLibrary(page, reducedMotion) {
  await page.waitForFunction(() => document.querySelectorAll("[data-scenario]").length === 8);
  assert.equal(await page.locator("[data-scenario]").count(), 8);
  const firstLink = page.locator("[data-scenario] .actions a").first();
  await firstLink.focus();
  assert.equal(await firstLink.evaluate(element => document.activeElement === element), true);
  await verifyReducedMotion(page, reducedMotion);
  await page.waitForFunction(() => [...document.images].every(image =>
    image.complete && image.naturalWidth > 0 && image.naturalHeight > 0));
  const imageCount = await page.locator("img").count();
  const expectedUrl = await firstLink.evaluate(element => element.href);
  await Promise.all([
    page.waitForURL(expectedUrl, { waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
  assert.equal(page.url(), expectedUrl, `Enter should follow ${expectedUrl}`);
  return { cards: 8, images: imageCount, keyboard: ["card action focus", "Enter activation"] };
}

async function verifyAuthoredScenario(page, reducedMotion) {
  await page.waitForFunction(canvasHasPaint("#map"), "#map");
  await page.waitForFunction(() => document.querySelector("#briefing-dialog")?.open);
  await page.waitForFunction(() => document.activeElement?.id === "begin-contract");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector("#briefing-dialog")?.open);
  assert.equal(await page.locator("#map").evaluate(element => document.activeElement === element), true);

  const before = await page.locator("#inspection").textContent();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(previous =>
    document.querySelector("#inspection")?.textContent !== previous, before);
  const briefingButton = page.locator("#open-briefing");
  await briefingButton.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#briefing-dialog")?.open);
  assert.equal(await page.locator("#begin-contract").evaluate(element => document.activeElement === element), true);
  await page.keyboard.press("Escape");
  assert.equal(await briefingButton.evaluate(element => document.activeElement === element), true);
  await verifyReducedMotion(page, reducedMotion);
  return {
    scenario: AUTHORED_SCENARIO,
    canvas: await page.locator("#map").evaluate(element => ({
      width: element.width,
      height: element.height,
      label: element.getAttribute("aria-label"),
    })),
    keyboard: ["briefing dialog", "map selection", "Escape", "focus restoration"],
  };
}

async function routeVerification(page, route, reducedMotion) {
  if (route.id === "riverbend") return verifyRiverbend(page, reducedMotion);
  if (route.id === "scenario-library") return verifyScenarioLibrary(page, reducedMotion);
  return verifyAuthoredScenario(page, reducedMotion);
}

function listenForFailures(page, origin, basePath) {
  const failures = [];
  const resources = new Set();
  page.on("pageerror", error => failures.push(`pageerror: ${error.message}`));
  page.on("console", message => {
    if (message.type() === "error") failures.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", request => {
    failures.push(`requestfailed: ${request.url()} ${request.failure()?.errorText || "unknown failure"}`);
  });
  page.on("response", response => {
    const url = new URL(response.url());
    if (url.origin !== origin) {
      failures.push(`external response: ${response.status()} ${url.href}`);
      return;
    }
    resources.add(url.pathname);
    if (response.status() >= 400 && !url.pathname.endsWith("/favicon.ico")) {
      failures.push(`response: ${response.status()} ${url.pathname}`);
    }
    if (basePath && url.pathname !== basePath && !url.pathname.startsWith(`${basePath}/`)) {
      failures.push(`off-base response: ${response.status()} ${url.pathname}`);
    }
  });
  return { failures, resources };
}

async function imageReport(page) {
  return page.evaluate(() => [...document.images].map(image => ({
    alt: image.alt,
    complete: image.complete,
    height: image.naturalHeight,
    src: image.currentSrc || image.src,
    width: image.naturalWidth,
  })));
}

function browserContextOptions(engine, viewport) {
  return {
    viewport: { width: viewport.width, height: viewport.height },
    reducedMotion: viewport.reducedMotion,
    hasTouch: viewport.id === "phone",
    ...(viewport.id === "phone" && engine !== "firefox" ? { isMobile: true } : {}),
  };
}

async function runCase(browser, engine, server, route, viewport, basePath) {
  const id = `${engine}-${basePath.id}-${viewport.id}-${route.id}`;
  const url = `${server.origin}${basePath.path}${route.path}`;
  const context = await browser.newContext(browserContextOptions(engine, viewport));
  const page = await context.newPage();
  page.setDefaultTimeout(NAVIGATION_TIMEOUT);
  const observed = listenForFailures(page, server.origin, basePath.path);
  try {
    const response = await page.goto(url, { waitUntil: "networkidle" });
    assert.equal(response?.status(), 200, `${url} should return 200`);
    const details = await routeVerification(page, route, viewport.reducedMotion === "reduce");
    const images = route.id === "scenario-library" ? [] : await imageReport(page);
    const brokenImages = images.filter(image => !image.complete || image.width === 0 || image.height === 0);
    assert.deepEqual(brokenImages, [], `broken images: ${JSON.stringify(brokenImages)}`);
    assert.deepEqual(observed.failures, [], `browser errors: ${JSON.stringify(observed.failures)}`);
    return {
      id,
      status: "passed",
      engine,
      basePath: basePath.id,
      viewport: viewport.id,
      route: route.id,
      url,
      resources: observed.resources.size,
      images: route.id === "scenario-library" ? details.images : images.length,
      details,
    };
  } catch (error) {
    const screenshot = join(OUTPUT_ROOT, `${id}.png`);
    try {
      await page.screenshot({ path: screenshot, fullPage: true });
    } catch {}
    return {
      id,
      status: "failed",
      engine,
      basePath: basePath.id,
      viewport: viewport.id,
      route: route.id,
      url,
      error: error.stack || error.message,
      observedFailures: observed.failures,
      screenshot,
    };
  } finally {
    await context.close();
  }
}

async function runStorageDenialCase(browser, engine, server, route) {
  const id = `${engine}-storage-denied-${route.id}`;
  const url = `${server.origin}${route.path}`;
  const context = await browser.newContext(browserContextOptions(engine, {
    id: "phone",
    width: 390,
    height: 844,
    reducedMotion: "reduce",
  }));
  await context.addInitScript(() => {
    const denied = () => {
      throw new DOMException("Blocked by browser privacy settings", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { configurable: true, get: denied });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(Math.min(NAVIGATION_TIMEOUT, 5_000));
  const observed = listenForFailures(page, server.origin, "");
  try {
    const response = await page.goto(url, { waitUntil: "networkidle" });
    assert.equal(response?.status(), 200, `${url} should return 200`);
    const details = await routeVerification(page, route, true);
    assert.deepEqual(observed.failures, [], `storage denial caused browser errors: ${JSON.stringify(observed.failures)}`);
    return { id, status: "passed", engine, route: route.id, url, details };
  } catch (error) {
    const screenshot = join(OUTPUT_ROOT, `${id}.png`);
    try {
      await page.screenshot({ path: screenshot, fullPage: true });
    } catch {}
    return {
      id,
      status: "failed",
      engine,
      route: route.id,
      url,
      error: error.stack || error.message,
      observedFailures: observed.failures,
      screenshot,
    };
  } finally {
    await context.close();
  }
}

mkdirSync(OUTPUT_ROOT, { recursive: true });
const startedAt = new Date().toISOString();
const discovery = discoverPlaywright();
const report = {
  schemaVersion: 1,
  startedAt,
  finishedAt: null,
  playwright: {
    available: Boolean(discovery.api),
    module: discovery.candidate,
    version: discovery.version,
    discoveryFailures: discovery.failures,
  },
  configuration: {
    authoredScenario: AUTHORED_SCENARIO,
    basePaths: basePaths.map(item => item.path || "/"),
    routes: routes.map(item => item.path),
    viewports,
  },
  engines: [],
  cases: [],
  summary: {},
};

let server;
try {
  if (!discovery.api) {
    for (const name of ["chromium", "firefox", "webkit"]) {
      report.engines.push({
        name,
        status: "unavailable",
        reason: "Playwright is not resolvable. Set PLAYWRIGHT_MODULE to an installed Playwright package.",
      });
    }
  } else {
    server = await startStaticServer();
    for (const name of ["chromium", "firefox", "webkit"]) {
      const browserType = discovery.api[name];
      const executablePath = browserType.executablePath();
      if (!existsSync(executablePath)) {
        report.engines.push({
          name,
          status: "unavailable",
          executablePath,
          reason: "The Playwright browser binary is not installed.",
        });
        continue;
      }

      let browser;
      try {
        browser = await browserType.launch({ headless: true });
        report.engines.push({ name, status: "available", executablePath });
      } catch (error) {
        report.engines.push({
          name,
          status: "unavailable",
          executablePath,
          reason: `Launch failed: ${error.message}`,
        });
        continue;
      }

      try {
        for (const basePath of basePaths) {
          for (const viewport of viewports) {
            for (const route of routes) {
              const result = await runCase(browser, name, server, route, viewport, basePath);
              report.cases.push(result);
              console.log(`${result.status.toUpperCase()} ${result.id}`);
            }
          }
        }
        for (const route of routes) {
          const result = await runStorageDenialCase(browser, name, server, route);
          report.cases.push(result);
          console.log(`${result.status.toUpperCase()} ${result.id}`);
        }
      } finally {
        await browser.close();
      }
    }
  }
} finally {
  if (server) await server.close();
  report.finishedAt = new Date().toISOString();
  report.summary = {
    enginesAvailable: report.engines.filter(item => item.status === "available").length,
    enginesUnavailable: report.engines.filter(item => item.status === "unavailable").length,
    passed: report.cases.filter(item => item.status === "passed").length,
    failed: report.cases.filter(item => item.status === "failed").length,
  };
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Report: ${REPORT_PATH}`);
  console.log(JSON.stringify(report.summary));
}

if (report.summary.failed > 0) process.exitCode = 1;
