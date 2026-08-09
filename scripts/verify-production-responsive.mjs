import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseUrl = process.env.EARTHWORKS_URL || "http://127.0.0.1:8765";
const executablePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const outputRoot = process.env.RESPONSIVE_OUTPUT_ROOT || "/private/tmp/earthworks-responsive";

const cases = [
  {
    id: "briefing-phone",
    path: "/scenarios/play/?scenario=harbor-loop&state=initial",
    viewport: { width: 390, height: 844 },
    selectors: ["#briefing-dialog", "#briefing-content", ".briefing-actions"],
  },
  {
    id: "contracts-phone",
    path: "/scenarios/play/?scenario=harbor-loop&state=recovered",
    viewport: { width: 390, height: 844 },
    selectors: ["#map", "#advisor-panel", ".session"],
  },
  {
    id: "contracts-tablet",
    path: "/scenarios/play/?scenario=harbor-loop&state=recovered",
    viewport: { width: 768, height: 1024 },
    selectors: ["#map", "#advisor-panel", ".session"],
  },
  {
    id: "contracts-laptop",
    path: "/scenarios/play/?scenario=harbor-loop&state=recovered",
    viewport: { width: 1280, height: 720 },
    selectors: ["#map", "#advisor-panel", ".session"],
  },
  {
    id: "library-phone",
    path: "/scenarios/",
    viewport: { width: 390, height: 844 },
    selectors: ["main"],
  },
  {
    id: "riverbend-laptop",
    path: "/",
    viewport: { width: 1280, height: 720 },
    selectors: [".game-frame", "#game-canvas"],
  },
];

const browser = await chromium.launch({ headless: true, executablePath });
try {
  for (const item of cases) {
    const context = await browser.newContext({ viewport: item.viewport });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${baseUrl}${item.path}`, { waitUntil: "networkidle" });
    if (item.id === "riverbend-laptop") {
      await page.evaluate(() => localStorage.removeItem("earthworks-riverbend-v1"));
      await page.reload({ waitUntil: "networkidle" });
    }
    await page.waitForFunction(() => document.readyState === "complete");
    if (item.id === "briefing-phone") {
      await page.waitForFunction(() => document.querySelector("#briefing-dialog")?.open);
    }

    const layout = await page.evaluate(selectors => ({
      viewportWidth: document.documentElement.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
      elements: selectors.map(selector => {
        const element = document.querySelector(selector);
        const rect = element?.getBoundingClientRect();
        return {
          selector,
          exists: Boolean(element),
          left: rect?.left,
          right: rect?.right,
          width: rect?.width,
        };
      }),
      overflow: [...document.querySelectorAll("body *")].map(element => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id,
          className: typeof element.className === "string" ? element.className : "",
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      }).filter(element => element.left < -1 || element.right > document.documentElement.clientWidth + 1).slice(0, 12),
    }), item.selectors);
    assert.ok(
      layout.pageWidth <= layout.viewportWidth + 1,
      `${item.id} horizontally overflows: ${layout.pageWidth}px > ${layout.viewportWidth}px; ${JSON.stringify(layout.overflow)}`,
    );
    for (const element of layout.elements) {
      assert.equal(element.exists, true, `${item.id} is missing ${element.selector}`);
      assert.ok(element.left >= -1, `${item.id} clips the left edge of ${element.selector}`);
      assert.ok(element.right <= layout.viewportWidth + 1, `${item.id} clips the right edge of ${element.selector}`);
      assert.ok(element.width > 0, `${item.id} collapses ${element.selector}`);
    }
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `${outputRoot}-${item.id}.png` });
    await context.close();
    console.log(`Verified ${item.id} at ${item.viewport.width}×${item.viewport.height}`);
  }
} finally {
  await browser.close();
}
