import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseUrl = process.env.EARTHWORKS_URL || "http://127.0.0.1:8765";
const executablePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const terrainMode = process.env.EARTHWORKS_TERRAIN_MODE || "procedural";
const reportPath = process.env.PRODUCTION_DEPLOYMENT_REPORT || "";
assert.ok(["procedural", "v3"].includes(terrainMode), `unsupported EARTHWORKS_TERRAIN_MODE: ${terrainMode}`);
const productionOrigin = new URL(baseUrl).origin;
const deploymentBasePath = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).pathname.replace(/\/$/, "");

function projectPath(pathname) {
  if (!deploymentBasePath) return pathname;
  if (pathname === deploymentBasePath) return "/";
  if (pathname.startsWith(`${deploymentBasePath}/`)) return pathname.slice(deploymentBasePath.length);
  return null;
}

const authoredScenarios = [
  "harbor-loop",
  "delta-reach",
  "cedar-junction",
  "tidewater-bay",
  "pine-hollow",
  "sunstone-heights",
  "prairie-fork",
];

const cases = [
  {
    id: "riverbend",
    path: "/",
    ready: async page => {
      await page.waitForFunction(() => {
        const canvas = document.querySelector("#game-canvas");
        return canvas?.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some(channel => channel !== 0);
      });
    },
  },
  {
    id: "scenario-library",
    path: "/scenarios/",
    ready: async page => {
      await page.waitForFunction(() => document.querySelectorAll("[data-scenario]").length === 8);
    },
  },
  ...authoredScenarios.map(id => ({
    id,
    path: `/scenarios/play/?scenario=${id}`,
    ready: async page => {
      await page.waitForFunction(() => {
        const status = document.querySelector("#status");
        const canvas = document.querySelector("#map");
        return status
          && !status.textContent.includes("Loading")
          && !document.querySelector("#runtime-failure:not([hidden])")
          && canvas
          && canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some(channel => channel !== 0);
      });
    },
  })),
];

const browser = await chromium.launch({ headless: true, executablePath });
try {
  const allPaths = new Set();
  const reports = [];

  for (const route of cases) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const failures = [];

    page.on("pageerror", error => failures.push(`pageerror: ${error.message}`));
    page.on("console", message => {
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) {
        failures.push(`console: ${message.text()}`);
      }
    });
    page.on("requestfailed", request => {
      failures.push(`request: ${request.url()} ${request.failure()?.errorText || "failed"}`);
    });
    page.on("response", response => {
      const url = new URL(response.url());
      const relativePath = url.origin === productionOrigin ? projectPath(url.pathname) : null;
      if (relativePath) allPaths.add(relativePath);
      if (url.origin === productionOrigin && !relativePath && !url.pathname.endsWith("/favicon.ico")) {
        failures.push(`off-base response: ${response.status()} ${url.pathname}`);
      }
      if (response.status() >= 400 && !url.pathname.endsWith("/favicon.ico")) {
        failures.push(`response: ${response.status()} ${url.pathname}`);
      }
    });

    await page.goto(`${baseUrl}${route.path}`, { waitUntil: "networkidle" });
    await route.ready(page);

    const report = await page.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      const localOrigin = location.origin;
      const localResources = resources.filter(resource => new URL(resource.name).origin === localOrigin);
      const decodedBytes = localResources.reduce((sum, resource) => sum + resource.decodedBodySize, 0);
      return {
        resources: localResources.length,
        decodedMiB: Number((decodedBytes / 1024 / 1024).toFixed(2)),
        externalOrigins: [...new Set(resources
          .map(resource => new URL(resource.name))
          .filter(url => url.origin !== localOrigin)
          .map(url => url.origin))],
      };
    });

    assert.deepEqual(report.externalOrigins, [], `${route.id} made external runtime requests`);
    assert.deepEqual(failures, [], `${route.id} has production load failures`);
    reports.push({ id: route.id, ...report });
    await context.close();
  }

  const paths = [...allPaths].sort();
  const reviewDependencies = paths.filter(path => path.startsWith("/review/"));
  const candidateV2Dependencies = paths.filter(path => path.includes("/ecological-transitions-v2/"));
  const liveStagingDependencies = paths.filter(path => path.startsWith("/assets/sprites/staging/"));
  const allowedLiveStaging = [];
  const unexpectedLiveStaging = liveStagingDependencies;

  assert.deepEqual(reviewDependencies, [], "production entry points loaded review-only resources");
  assert.deepEqual(candidateV2Dependencies, [], "production entry points loaded the unapproved v2 topology candidate");
  assert.deepEqual(unexpectedLiveStaging, [], "production loaded an undocumented staging dependency");
  for (const prefix of allowedLiveStaging) {
    assert.ok(
      liveStagingDependencies.some(path => prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix),
      `documented live staging dependency was not exercised: ${prefix}`,
    );
  }
  if (terrainMode === "procedural") {
    assert.deepEqual(
      paths.filter(path => path.startsWith("/assets/sprites/terrain/")),
      [],
      "procedural mode unexpectedly loaded the pending production terrain root",
    );
  } else {
    assert.deepEqual(liveStagingDependencies, [], "v3 mode must not load any staging resources");
    assert.ok(
      paths.some(path => path.startsWith("/assets/sprites/terrain/")),
      "v3 mode did not exercise the production terrain pack",
    );
  }
  for (const required of [
    "/assets/data/structural-assets.json",
    "/assets/data/motion-overlay-defaults.json",
    "/assets/scenarios/contracts/",
  ]) {
    assert.ok(
      paths.some(path => required.endsWith("/") ? path.startsWith(required) : path === required),
      `production path was not exercised: ${required}`,
    );
  }

  const summary = {
    productionRoutes: reports.length,
    deploymentBasePath: deploymentBasePath || "/",
    terrainMode,
    uniqueLocalPaths: paths.length,
    liveStagingPaths: liveStagingDependencies.length,
    liveStagingRoots: [],
    productionTerrainRoot: terrainMode === "v3" ? "/assets/sprites/terrain/" : null,
  };
  if (reportPath) {
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify({
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      baseUrl,
      ...summary,
      routes: reports,
      paths,
    }, null, 2)}\n`);
  }
  for (const report of reports) console.log(JSON.stringify(report));
  console.log(JSON.stringify(summary));
  if (reportPath) console.log(`Runtime manifest: ${reportPath}`);
  console.log("Verified all production entry points, local-only loading, documented live staging roots, and v2 isolation");
} finally {
  await browser.close();
}
