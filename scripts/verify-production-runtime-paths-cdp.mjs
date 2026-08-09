#!/usr/bin/env node

import assert from "node:assert/strict";

const baseUrl = process.env.EARTHWORKS_URL || "http://127.0.0.1:8765";
const cdpUrl = process.env.EARTHWORKS_CDP_URL || "http://127.0.0.1:9333";
const terrainMode = process.env.EARTHWORKS_TERRAIN_MODE || "procedural";
assert.ok(["procedural", "v3"].includes(terrainMode), `unsupported EARTHWORKS_TERRAIN_MODE: ${terrainMode}`);
const routes = [
  ["riverbend", "/"],
  ["scenario-library", "/scenarios/"],
  ["harbor-loop", "/scenarios/play/?scenario=harbor-loop&state=initial"],
  ["delta-reach", "/scenarios/play/?scenario=delta-reach&state=initial"],
  ["cedar-junction", "/scenarios/play/?scenario=cedar-junction&state=initial"],
  ["tidewater-bay", "/scenarios/play/?scenario=tidewater-bay&state=initial"],
  ["pine-hollow", "/scenarios/play/?scenario=pine-hollow&state=initial"],
  ["sunstone-heights", "/scenarios/play/?scenario=sunstone-heights&state=initial"],
  ["prairie-fork", "/scenarios/play/?scenario=prairie-fork&state=initial"],
];

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function openTarget(url) {
  const response = await fetch(`${cdpUrl}/json/new?${encodeURIComponent(url)}`, { method: "PUT" });
  if (!response.ok) throw new Error(`CDP target creation failed: ${response.status}`);
  return response.json();
}

async function auditRoute(id, path) {
  const target = await openTarget(new URL(path, baseUrl).href);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let serial = 0;
  let lastNetworkActivity = Date.now();
  const pendingCommands = new Map();
  const pendingRequests = new Set();
  const paths = new Set();
  const failures = [];
  const exceptions = [];
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const waiter = pendingCommands.get(message.id);
      if (!waiter) return;
      pendingCommands.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
      return;
    }
    const { method, params = {} } = message;
    if (method === "Network.requestWillBeSent") {
      const requestUrl = new URL(params.request.url);
      if (requestUrl.origin === new URL(baseUrl).origin) {
        pendingRequests.add(params.requestId);
        paths.add(requestUrl.pathname);
        lastNetworkActivity = Date.now();
      }
    } else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") {
      pendingRequests.delete(params.requestId);
      lastNetworkActivity = Date.now();
      if (method === "Network.loadingFailed" && !params.canceled) failures.push(params.errorText);
    } else if (method === "Network.responseReceived") {
      const { response } = params;
      if (response.status >= 400 && !response.url.endsWith("/favicon.ico")) {
        failures.push(`${response.status} ${response.url}`);
      }
    } else if (method === "Runtime.exceptionThrown") {
      exceptions.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    }
  });

  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const commandId = ++serial;
    pendingCommands.set(commandId, { resolve, reject });
    socket.send(JSON.stringify({ id: commandId, method, params }));
  });

  try {
    await command("Network.enable");
    await command("Runtime.enable");
    await command("Page.enable");
    await command("Page.reload", { ignoreCache: true });
    let ready = false;
    for (let attempt = 0; attempt < 150; attempt += 1) {
      const result = await command("Runtime.evaluate", {
        expression: `(() => {
          if (document.querySelector("#runtime-failure:not([hidden])")) return "failure";
          if (document.querySelectorAll("#scenario-grid [data-scenario]").length >= 8) return "ready";
          const canvas = document.querySelector("#game-canvas, #map");
          if (!canvas) return "";
          const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
          return pixels.some(channel => channel !== 0) ? "ready" : "";
        })()`,
        returnByValue: true,
      });
      if (result.result.value === "failure") throw new Error(`${id} exposed its runtime failure panel`);
      if (result.result.value === "ready") {
        ready = true;
        break;
      }
      await wait(100);
    }
    assert.equal(ready, true, `${id} did not reach a painted production state`);
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (Date.now() - lastNetworkActivity >= 500) break;
      await wait(100);
    }
    assert.deepEqual(exceptions, [], `${id} raised page exceptions`);
    assert.deepEqual(failures, [], `${id} had request failures`);
    return [...paths];
  } finally {
    await command("Page.close").catch(() => {});
    socket.close();
  }
}

const allPaths = new Set();
for (const [id, path] of routes) {
  const paths = await auditRoute(id, path);
  for (const value of paths) allPaths.add(value);
}

const paths = [...allPaths].sort();
const staging = paths.filter(path => path.startsWith("/assets/sprites/staging/"));
const allowedStaging = [];
assert.deepEqual(staging, allowedStaging, "production loaded non-terrain staging resources");
if (terrainMode === "procedural") {
  assert.deepEqual(
    paths.filter(path => path.startsWith("/assets/sprites/terrain/")),
    [],
    "procedural mode unexpectedly loaded the pending production terrain root",
  );
} else {
  assert.deepEqual(staging, [], "v3 mode must not load any staging resources");
  assert.ok(
    paths.some(path => path.startsWith("/assets/sprites/terrain/")),
    "v3 mode did not exercise the production terrain pack",
  );
}
assert.deepEqual(
  paths.filter(path => path.startsWith("/assets/scenarios/staging/")),
  [],
  "production loaded staging scenario documents",
);
assert.deepEqual(
  paths.filter(path => path.startsWith("/review/")),
  [],
  "production loaded review resources",
);
assert.deepEqual(
  paths.filter(path => path.includes("/ecological-transitions-v2/")),
  [],
  "production loaded the unapproved ecological v2 candidate",
);
for (const required of [
  "/assets/data/structural-assets.json",
  "/assets/data/motion-overlay-defaults.json",
]) assert.ok(paths.includes(required), `production did not load ${required}`);
assert.ok(
  paths.some(path => path.startsWith("/assets/scenarios/contracts/")),
  "production did not load contract documents",
);

console.log(JSON.stringify({
  routes: routes.length,
  uniquePaths: paths.length,
  terrainMode,
  liveStagingPaths: staging.length,
  liveStagingRoots: [],
  productionTerrainRoot: terrainMode === "v3" ? "/assets/sprites/terrain/" : null,
  productionStructuralManifest: true,
  productionMotionDefaults: true,
  productionScenarioContracts: true,
}, null, 2));
