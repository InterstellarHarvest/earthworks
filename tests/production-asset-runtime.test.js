import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ProductionAssetRuntime,
  riverbendEcologicalCell,
} from "../src/production-asset-runtime.js";
import { RIVER_COLUMNS } from "../src/data.js";
import { RuntimeAssetRegistry } from "../src/runtime-asset-registry.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const runtimeManifest = JSON.parse(readFileSync(`${ROOT}assets/data/runtime-assets.json`, "utf8"));
const state = {
  completedProjects: [],
  metrics: { river: 38, nutrients: 57 },
};

function fakeCanvasFactory(width, height) {
  const operations = [];
  return {
    width,
    height,
    operations,
    getContext: () => ({
      clearRect: (...args) => operations.push(["clearRect", ...args]),
      drawImage: (...args) => operations.push(["drawImage", ...args]),
      set imageSmoothingEnabled(value) {
        operations.push(["imageSmoothingEnabled", value]);
      },
      set globalCompositeOperation(value) {
        operations.push(["globalCompositeOperation", value]);
      },
    }),
  };
}

test("Riverbend ecological states follow simulation recovery", () => {
  assert.deepEqual(riverbendEcologicalCell(RIVER_COLUMNS[0], 4, state), { family: "river", condition: "polluted" });
  assert.deepEqual(
    riverbendEcologicalCell(RIVER_COLUMNS[0], 4, { ...state, metrics: { river: 76, nutrients: 38 } }),
    { family: "river", condition: "clean" },
  );
  assert.deepEqual(
    riverbendEcologicalCell(RIVER_COLUMNS[0], 4, { ...state, metrics: { river: 52, nutrients: 78 } }),
    { family: "river", condition: "algae" },
  );
  assert.deepEqual(riverbendEcologicalCell(7, 18, state), { family: "wetland", condition: "degraded" });
  assert.deepEqual(
    riverbendEcologicalCell(7, 18, { ...state, completedProjects: ["wetlandRestoration"] }),
    { family: "wetland", condition: "restored" },
  );
  assert.deepEqual(riverbendEcologicalCell(0, 0, state), { family: "grass", condition: "baseline" });
});

test("production terrain rendering loads and draws the approved canonical sprite", async () => {
  const loaded = [];
  const registry = new RuntimeAssetRegistry({
    loadImage: async source => {
      loaded.push(source);
      return { source };
    },
  });
  const runtime = new ProductionAssetRuntime({
    registry,
    runtimeManifest,
    canvasFactory: fakeCanvasFactory,
  });
  const draws = [];
  const context = {
    drawImage: (...args) => draws.push(args),
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    globalAlpha: 1,
  };
  let record = runtime.requestTerrainAsset("river", "polluted", { seed: "riverbend:9:4" });
  assert.equal(runtime.drawTerrainAsset(context, record, { x: 400, y: 200 }, { tileW: 56, tileH: 31.9375 }), false);
  await registry.load(record.source);
  record = runtime.requestTerrainAsset("river", "polluted", { seed: "riverbend:9:4" });
  assert.equal(runtime.drawTerrainAsset(context, record, { x: 400, y: 200 }, { tileW: 56, tileH: 31.9375 }), true);
  assert.equal(draws.length, 1);
  assert.deepEqual(loaded, [record.source]);
});

test("approved structural states resolve and request their registered PNG files", async () => {
  const registry = new RuntimeAssetRegistry({ loadImage: async source => ({ source }) });
  const runtime = new ProductionAssetRuntime({ registry, runtimeManifest });
  const approved = runtime.requestFutureAsset("battery-storage", { forcedState: "upgraded" });
  assert.equal(approved.state, "upgraded");
  assert.match(approved.source, /battery-storage\/upgraded\.png$/);
  assert.equal(approved.image, null);
  assert.equal(registry.records.size, 1);
});

test("Riverbend imports production registries without hard-coding future families", () => {
  const renderer = readFileSync(`${ROOT}src/renderer.js`, "utf8");
  const main = readFileSync(`${ROOT}src/main.js`, "utf8");
  assert.match(renderer, /drawRiverbendEcologicalTile/);
  assert.match(main, /loadProductionAssetRuntime/);
  assert.doesNotMatch(renderer, /battery-storage|apartment-highrise|landfill/);
});

test("production pages and Riverbend source do not link excluded local workbenches", () => {
  for (const path of [
    "src/main.js",
    "scenarios/index.html",
    "scenarios/play/index.html",
  ]) {
    const source = readFileSync(`${ROOT}${path}`, "utf8");
    assert.doesNotMatch(source, /scenario-authoring-entry|(?:^|[\"'./])review\//);
  }
});
