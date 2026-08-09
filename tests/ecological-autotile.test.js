import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ecologicalCardinalMask,
  ecologicalInsideCorners,
  ecologicalTransitionDrawPlan,
  selectEcologicalTransition,
} from "../src/ecological-autotile.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const catalog = JSON.parse(readFileSync(`${ROOT}assets/data/ecological-topology-contract.json`, "utf8"));

test("autotile selector resolves cardinal masks and diagonal cutouts", () => {
  const wetland = { family: "wetland", condition: "restored" };
  const source = [
    [null, wetland, null],
    [wetland, wetland, null],
    [null, null, null],
  ];
  assert.equal(ecologicalCardinalMask(source, 1, 1), 9);
  assert.deepEqual(ecologicalInsideCorners(catalog, source, 1, 1), ["cutout-nw"]);
  const selected = selectEcologicalTransition(catalog, source, 1, 1);
  assert.equal(selected.slug, "join-nw");
  assert.equal(selected.topologyClass, "outside-corner");
  assert.deepEqual(selected.layers.map(layer => layer.compositeOperation), [
    "source-over",
    "destination-out",
    "source-over",
  ]);
  assert.match(selected.layers[1].asset, /cutout-nw-erase\.png$/);
  assert.match(selected.layers[2].asset, /cutout-nw-edge\.png$/);
});

test("fully surrounded centers select deterministic variations", () => {
  const source = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => "water:clean"));
  const first = selectEcologicalTransition(catalog, source, 1, 1, { scenarioSeed: "riverbend" });
  const repeat = selectEcologicalTransition(catalog, source, 1, 1, { scenarioSeed: "riverbend" });
  assert.equal(first.mask, 15);
  assert.equal(first.slug, "center");
  assert.equal(first.variant, 1);
  assert.deepEqual(first, repeat);
  assert.equal(first.insideCorners.length, 0);
  assert.match(first.primaryAsset, /^assets\/sprites\/terrain\/water\/clean\/center-v1\.png$/);
});

test("asset roots default to the stable canonical terrain root", () => {
  const source = [["water:clean"]];
  const live = selectEcologicalTransition(catalog, source, 0, 0);
  assert.match(live.primaryAsset, /^assets\/sprites\/terrain\//);
  assert.ok(live.layers.every(layer => layer.asset.startsWith("assets/sprites/terrain/")));
});

test("family defaults and unavailable states are explicit", () => {
  const defaulted = selectEcologicalTransition(catalog, [["soil"]], 0, 0);
  assert.equal(defaulted.condition, "remediated");
  assert.throws(
    () => selectEcologicalTransition(catalog, [["soil:radioactive"]], 0, 0),
    /Unavailable ecological condition/,
  );
  assert.throws(
    () => selectEcologicalTransition(catalog, [["lava:hot"]], 0, 0),
    /Unknown ecological family/,
  );
  assert.equal(
    selectEcologicalTransition(catalog, [["lava:hot"]], 0, 0, { allowMissingFamily: true }),
    null,
  );
});

test("draw plans are depth sorted and reference only generated layers", () => {
  const source = [
    ["field:growing", "field:growing", null],
    ["field:growing", "field:growing", "road:permeable"],
    [null, "soil:remediated", "road:permeable"],
  ];
  const plan = ecologicalTransitionDrawPlan(catalog, source, { scenarioSeed: 42 });
  assert.equal(plan.length, 7);
  assert.deepEqual(
    plan.map(item => item.x + item.y),
    [...plan].map(item => item.x + item.y).sort((a, b) => a - b),
  );
  for (const item of plan) {
    for (const layer of item.layers) assert.match(layer.asset, /^assets\/sprites\/terrain\//);
  }
});

test("function-backed sources use explicit dimensions", () => {
  const source = (x, y) => x === y ? "shore:living-shore-restored" : null;
  assert.throws(() => ecologicalTransitionDrawPlan(catalog, source), /explicit/);
  const plan = ecologicalTransitionDrawPlan(catalog, source, { dimensions: { cols: 4, rows: 4 } });
  assert.equal(plan.length, 4);
});
