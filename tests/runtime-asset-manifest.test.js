import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  resolveRuntimeAsset,
  runtimeAssetStateOptions,
  validateRuntimeAssetManifest,
} from "../src/runtime-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/runtime-assets.json`, "utf8"));

test("runtime asset manifest is deterministic and contains every approved registration", () => {
  execFileSync("python3", ["scripts/build-runtime-asset-manifest.py", "--check", "--enable-runtime"], { cwd: ROOT });
  assert.equal(manifest.runtimeEnabled, true);
  assert.equal(manifest.status, "runtime-enabled");
  assert.deepEqual(validateRuntimeAssetManifest(manifest), []);
  assert.equal(Object.keys(manifest.families).length, 62);
  const records = Object.values(manifest.families)
    .flatMap(family => Object.values(family.states).flat());
  assert.equal(records.length, 362);
  assert.ok(records.every(record => existsSync(`${ROOT}${record.productionPath}`)));
  assert.equal(Object.keys(manifest.families).some(key => key.includes("emissions") || key.startsWith("fx.")), false);
});

test("runtime resolver honors approved state reuse and retired family substitution", () => {
  const waterworks = resolveRuntimeAsset(manifest, "waterworks", { forcedState: "offline" });
  assert.equal(waterworks.state, "baseline");
  assert.match(waterworks.productionPath, /waterworks\/baseline\.png$/);

  const plant = resolveRuntimeAsset(manifest, "gas-combined-cycle", {
    forcedState: "high-emissions-fault",
  });
  assert.equal(plant.familyId, "coal-steam-plant");
  assert.equal(plant.state, "polluting");
  assert.equal(plant.substitutedFrom, "structure.gas-combined-cycle");
});

test("runtime resolver selects directional and cosmetic variants deterministically", () => {
  const westTractor = resolveRuntimeAsset(manifest, "tractor", {
    kind: "element",
    requestedState: "precision-upgraded",
    direction: "west",
  });
  assert.equal(westTractor.direction, "back");
  assert.equal(westTractor.flipX, false);

  const first = resolveRuntimeAsset(manifest, "passenger-car", {
    kind: "element",
    requestedState: "baseline",
    direction: "south",
    seed: "riverbend-car-1",
  });
  const again = resolveRuntimeAsset(manifest, "passenger-car", {
    kind: "element",
    requestedState: "baseline",
    direction: "south",
    seed: "riverbend-car-1",
  });
  assert.deepEqual(first, again);
  assert.equal(first.direction, "front");
  assert.equal(first.flipX, true);
  assert.deepEqual(runtimeAssetStateOptions(manifest, "river", "terrain"), [
    "algae", "clean", "flooded", "low-water", "polluted",
  ]);
});

test("every moving family resolves all four grid directions to the correct isometric facing", () => {
  const families = [
    ["municipal-truck", "utility"],
    ["passenger-car", "baseline"],
    ["river-boat", "recreational"],
    ["tractor", "baseline"],
  ];
  const expected = {
    north: { direction: "back", flipX: true },
    east: { direction: "front", flipX: false },
    south: { direction: "front", flipX: true },
    west: { direction: "back", flipX: false },
  };
  for (const [family, state] of families) {
    for (const [travelDirection, facing] of Object.entries(expected)) {
      const record = resolveRuntimeAsset(manifest, family, {
        kind: "element",
        requestedState: state,
        direction: travelDirection,
        seed: `${family}:${travelDirection}`,
      });
      assert.equal(record.travelDirection, travelDirection, `${family} travel direction`);
      assert.equal(record.direction, facing.direction, `${family} ${travelDirection} drawn direction`);
      assert.equal(record.flipX, facing.flipX, `${family} ${travelDirection} flip`);
    }
  }
});
