import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseUrl = process.env.EARTHWORKS_URL || "http://127.0.0.1:8765";
const executablePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await chromium.launch({ headless: true, executablePath });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400 && !response.url().endsWith("/favicon.ico")) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("earthworks-riverbend-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#game-canvas");
    return canvas?.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some(channel => channel !== 0);
  });

  assert.equal(await page.locator("html").getAttribute("data-reduced-motion"), "true");
  assert.equal(await page.locator("#start-button").evaluate(element => document.activeElement === element), true);
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await page.locator("#intro-scenarios-button").evaluate(element => document.activeElement === element),
    true,
  );

  await page.locator("#start-button").click();
  assert.equal(await page.locator("#intro-screen").evaluate(element => element.classList.contains("hidden")), true);
  assert.equal(await page.locator("#game-canvas").evaluate(element => document.activeElement === element), true);

  await page.keyboard.press("ArrowRight");
  assert.match(await page.locator("#map-selection-status").textContent(), /selected/);
  assert.equal(await page.locator("#radial-menu").evaluate(element => element.classList.contains("hidden")), false);
  await page.keyboard.press("Enter");
  const firstAction = page.locator("#radial-menu .radial-action").first();
  assert.equal(await firstAction.evaluate(element => document.activeElement === element), true);

  const firstActionId = await firstAction.getAttribute("data-radial");
  await page.keyboard.press("ArrowRight");
  assert.notEqual(
    await page.locator("#radial-menu [role=menuitem]:focus").getAttribute("data-radial"),
    firstActionId,
  );
  await firstAction.focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#modal-backdrop").evaluate(element => element.classList.contains("hidden")), false);
  assert.equal(await page.locator("#modal-close").evaluate(element => document.activeElement === element), true);

  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await page.locator("#game-modal").evaluate(element => element.contains(document.activeElement)),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#modal-backdrop").evaluate(element => element.classList.contains("hidden")), true);
  assert.equal(
    await page.locator(`#radial-menu [data-radial="${firstActionId}"]`).evaluate(element => document.activeElement === element),
    true,
  );

  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#radial-menu").evaluate(element => element.classList.contains("hidden")), true);
  assert.equal(await page.locator("#game-canvas").evaluate(element => document.activeElement === element), true);

  await page.locator("#help-button").click();
  assert.equal(await page.locator("#modal-close").evaluate(element => document.activeElement === element), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#help-button").evaluate(element => document.activeElement === element), true);

  await page.locator('[data-panel="advisors"]').click();
  const selectedAdvisor = page.locator('[role="tab"][aria-selected="true"]');
  await selectedAdvisor.focus();
  const advisorBefore = await selectedAdvisor.getAttribute("data-advisor");
  await page.keyboard.press("ArrowDown");
  assert.notEqual(
    await page.locator('[role="tab"][aria-selected="true"]').getAttribute("data-advisor"),
    advisorBefore,
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator('[data-panel="advisors"]').evaluate(element => document.activeElement === element),
    true,
  );

  const frameA = await page.locator("#game-canvas").screenshot();
  await page.waitForTimeout(400);
  const frameB = await page.locator("#game-canvas").screenshot();
  assert.equal(frameA.equals(frameB), true, "reduced motion freezes Riverbend canvas animation");
  assert.deepEqual(errors, []);
  console.log("Verified Riverbend map, radial-menu, modal-focus, advisor tabs, shortcut-isolation, and reduced-motion accessibility");
} finally {
  await browser.close();
}
