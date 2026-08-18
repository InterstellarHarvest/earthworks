import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseUrl = process.env.EARTHWORKS_URL || "http://127.0.0.1:8765";
const executablePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await chromium.launch({ headless: true, executablePath });
try {
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/assets/scenarios/contracts/harbor-loop-authoring.json", route =>
      route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
    await page.goto(`${baseUrl}/scenarios/play/?scenario=harbor-loop&state=initial`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("#runtime-failure").hidden);
    assert.equal(await page.locator("#status").textContent(), "Contract unavailable");
    assert.match(await page.locator("#runtime-failure-copy").textContent(), /Failed to load authored scenario/);
    assert.equal(await page.locator(".map-shell").isHidden(), true);
    assert.equal(await page.locator("#retry-runtime").isEnabled(), true);
    assert.deepEqual(errors, []);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${baseUrl}/scenarios/play/?scenario=harbor-loop&state=initial`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => /Initial pressure/.test(
      document.querySelector("#status")?.textContent || "",
    ));
    assert.doesNotMatch(await page.locator("#status").textContent(), /asset fallback/);
    assert.equal(await page.locator("#runtime-failure").isHidden(), true);
    assert.equal(
      await page.locator("#map").evaluate(canvas =>
        canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some(channel => channel !== 0)),
      true,
    );
    assert.deepEqual(errors, []);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("Permission denied")) },
      });
    });
    await page.goto(`${baseUrl}/scenarios/play/?scenario=harbor-loop&state=recovered`, { waitUntil: "networkidle" });
    await page.locator("#copy-save").click();
    assert.equal(await page.locator("#export-dialog").evaluate(dialog => dialog.open), true);
    assert.match(await page.locator("#export-source").inputValue(), /"scenarioId":"harbor-loop"/);
    assert.equal(await page.locator("#export-source").evaluate(element => document.activeElement === element), true);
    await page.locator("#export-close").click();
    assert.equal(await page.locator("#export-dialog").evaluate(dialog => dialog.open), false);
    assert.deepEqual(errors, []);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"]) {
        Object.defineProperty(Storage.prototype, method, {
          configurable: true,
          value() {
            throw new DOMException("Storage access denied", "SecurityError");
          },
        });
      }
    });
    await page.goto(`${baseUrl}/scenarios/play/?scenario=harbor-loop&state=initial`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector("#session-summary")?.textContent.includes("Loading"));
    assert.match(await page.locator("#session-warning").textContent(), /Local storage is unavailable/);
    await page.locator("#begin-contract").click();
    await page.locator(".project button:not(:disabled)").first().click();
    assert.match(await page.locator("#session-summary").textContent(), /1 active/);
    assert.match(await page.locator("#session-warning").textContent(), /Progress could not be saved locally/);
    assert.deepEqual(errors, []);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"]) {
        Object.defineProperty(Storage.prototype, method, {
          configurable: true,
          value() {
            throw new DOMException("Storage access denied", "SecurityError");
          },
        });
      }
    });
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await page.locator("#start-button").click();
    await page.waitForFunction(() => !document.querySelector("#game-notice").classList.contains("hidden"));
    assert.match(await page.locator("#game-notice").textContent(), /cannot be saved locally/);
    assert.equal(await page.locator("#game-canvas").evaluate(element => document.activeElement === element), true);
    assert.deepEqual(errors, []);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(Storage.prototype, "getItem", {
        configurable: true,
        value() {
          throw new DOMException("Storage access denied", "SecurityError");
        },
      });
    });
    await page.goto(`${baseUrl}/scenarios/`, { waitUntil: "networkidle" });
    assert.equal(await page.locator("[data-scenario]").count(), 8);
    assert.equal(await page.locator("[data-scenario] .badge.invalid").count(), 8);
    assert.equal(await page.locator("[data-scenario] .badge").filter({ hasText: "Storage unavailable" }).count(), 7);
    assert.deepEqual(errors, []);
    await context.close();
  }

  console.log("Verified contract retry, production rendering, clipboard fallback, and denied-storage recovery");
} finally {
  await browser.close();
}
