import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  RuntimeAssetRegistry,
  composeEcologicalSelection,
  ecologicalSelectionAssetPaths,
  futureManifestAssetPaths,
  preloadEcologicalSelection,
} from "../src/runtime-asset-registry.js";
import { selectEcologicalTransition } from "../src/ecological-autotile.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const futureManifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));
const ecologicalCatalog = JSON.parse(readFileSync(`${ROOT}assets/data/ecological-topology-contract.json`, "utf8"));

test("runtime registry deduplicates loads and exposes status", async () => {
  const calls = [];
  const registry = new RuntimeAssetRegistry({
    loadImage: async source => {
      calls.push(source);
      return { source, naturalWidth: 128, naturalHeight: 112 };
    },
  });
  const first = registry.load("one.png");
  const second = registry.load("one.png");
  assert.equal(first, second);
  const image = await first;
  assert.equal(image.source, "one.png");
  assert.deepEqual(calls, ["one.png"]);
  assert.equal(registry.status("one.png"), "ready");
  assert.equal(registry.image("one.png"), image);
  assert.equal(registry.status("missing.png"), "unregistered");
});

test("future manifest path enumeration covers every state exactly once", () => {
  const paths = futureManifestAssetPaths(futureManifest);
  assert.equal(paths.length, 160);
  assert.equal(new Set(paths).size, 160);
});

test("ecological composition executes the declared layer order", async () => {
  const cell = { family: "wetland", condition: "restored" };
  const source = [
    [null, cell],
    [cell, cell],
  ];
  const selection = selectEcologicalTransition(ecologicalCatalog, source, 1, 1);
  assert.deepEqual(selection.insideCorners, ["cutout-nw"]);
  const registry = new RuntimeAssetRegistry({ loadImage: async asset => ({ asset }) });
  const mapped = asset => `ROOT/${asset}`;
  await preloadEcologicalSelection(registry, selection, mapped);
  assert.deepEqual(
    ecologicalSelectionAssetPaths(selection).map(mapped),
    selection.layers.map(layer => `ROOT/${layer.asset}`),
  );

  const operations = [];
  const context = {
    imageSmoothingEnabled: true,
    globalCompositeOperation: "source-over",
    clearRect: (...args) => operations.push(["clear", ...args]),
    drawImage: image => operations.push(["draw", context.globalCompositeOperation, image.asset]),
  };
  const canvas = composeEcologicalSelection(registry, selection, {
    mapSource: mapped,
    canvasFactory: (width, height) => ({ width, height, getContext: () => context }),
  });
  assert.deepEqual([canvas.width, canvas.height], [128, 112]);
  assert.deepEqual(operations.map(operation => operation.slice(0, 2)), [
    ["clear", 0],
    ["draw", "source-over"],
    ["draw", "destination-out"],
    ["draw", "source-over"],
  ]);
  assert.equal(context.globalCompositeOperation, "source-over");
  assert.equal(context.imageSmoothingEnabled, false);
});

test("failed registry loads remain inspectable", async () => {
  const registry = new RuntimeAssetRegistry({
    loadImage: async source => {
      throw new Error(`bad ${source}`);
    },
  });
  await assert.rejects(registry.load("broken.png"), /bad broken/);
  assert.equal(registry.status("broken.png"), "error");
  assert.match(registry.error("broken.png").message, /bad broken/);
});
