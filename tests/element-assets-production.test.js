import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/element-assets.json`, "utf8"));
const ownerAssignments = JSON.parse(readFileSync(`${ROOT}assets/data/owner-assignments.json`, "utf8"));
const approvedRegistry = JSON.parse(readFileSync(`${ROOT}review/penzilla-pack-catalog/approved-production-registry.json`, "utf8"));
const renderer = readFileSync(`${ROOT}src/renderer.js`, "utf8");

test("canonical element manifest declares every pending direct-sprite family", () => {
  assert.equal(manifest.status, "licensed-pack-source-selection-pending");
  assert.equal(manifest.nativeContract.projection, "penzilla-512x292");
  assert.deepEqual(
    manifest.families.map(family => family.id),
    [
      "passenger-car",
      "municipal-truck",
      "river-boat",
      "tractor",
      "deciduous-tree",
      "conifer-tree",
      "construction-barriers",
      "construction-equipment",
    ],
  );
  assert.equal(
    manifest.families.reduce((total, family) => total + Object.keys(family.assets).length, 0),
    44,
  );
});

test("every element slot uses its canonical category root and approved batches are registered", () => {
  const roots = {
    vehicle: "vehicles",
    boat: "vehicles",
    vegetation: "vegetation",
    construction: "props",
    effect: "overlays",
  };
  const paths = [];
  for (const family of manifest.families) {
    assert.ok(family.assets[family.defaultState], `${family.id} has no default state`);
    for (const [state, source] of Object.entries(family.assets)) {
      assert.match(source, new RegExp(`^assets/sprites/${roots[family.category]}/${family.id}/`));
      assert.doesNotMatch(source, /\/staging\/|\/legacy-live\//);
      assert.equal(family.artworkStatus[state], "pending");
      const generatedTreeState = ["deciduous-tree", "conifer-tree"].includes(family.id)
        && ["sapling", "young", "mature-storm-damaged"].includes(state);
      const generatedWave5State = (
        family.id === "construction-barriers" && ["cones-barriers", "sandbags"].includes(state)
      ) || (
        family.id === "construction-equipment"
          && ["dump-truck", "excavator", "loader", "materials", "pump", "sandbags"].includes(state)
      ) || (
        family.id === "municipal-truck" && ["tanker", "utility"].includes(state)
      ) || (
        family.id === "passenger-car" && state === "electric"
      );
      const generatedWave5DirectionalPair = (
        family.id === "municipal-truck" && ["tanker", "utility"].includes(state)
      ) || (
        family.id === "passenger-car" && state === "electric"
      );
      const productionExists = generatedWave5DirectionalPair
        ? ["front", "back"].every(direction => existsSync(
          `${ROOT}assets/sprites/vehicles/${family.id}/${state}/${direction}.png`,
        ))
        : source.includes("{direction}")
        ? ["front", "back"].every(direction => existsSync(`${ROOT}${source.replace("{direction}", direction)}`))
        : existsSync(`${ROOT}${source}`);
      assert.equal(
        productionExists,
        generatedTreeState || generatedWave5State,
        `${family.id}/${state} filesystem status must match the pending production batch`,
      );
      if (generatedTreeState || generatedWave5State) {
        const slot = ownerAssignments.slots[`element.${family.id}.${state}`];
        assert.equal(slot.statusOverride, null);
        assert.ok(slot.assignments.length >= 1);
        assert.ok(approvedRegistry.records.some(record => record.slotId === `element.${family.id}.${state}`));
      }
      paths.push(source);
    }
  }
  assert.equal(new Set(paths).size, paths.length);
});

test("every mobile state declares four native direction paths", () => {
  const mobileFamilies = manifest.families.filter(
    family => ["vehicle", "boat"].includes(family.category),
  );
  assert.equal(mobileFamilies.length, 4);
  assert.equal(
    mobileFamilies.reduce(
      (total, family) => total + Object.keys(family.assets).length * family.directions.length,
      0,
    ),
    80,
  );
  for (const family of mobileFamilies) {
    assert.deepEqual(family.directions, ["north", "east", "south", "west"]);
    assert.equal(
      family.directionPathTemplate,
      `assets/sprites/vehicles/${family.id}/{state}/{direction}.png`,
    );
  }
});

test("tractor resolves four travel directions from the confirmed front/back pair", () => {
  const tractor = manifest.families.find(family => family.id === "tractor");
  assert.deepEqual(tractor.drawnDirections, ["front", "back"]);
  assert.deepEqual(tractor.travelDirectionMap, {
    north: { drawnDirection: "back", flipX: false },
    east: { drawnDirection: "front", flipX: true },
    south: { drawnDirection: "front", flipX: false },
    west: { drawnDirection: "back", flipX: true },
  });
});

test("Riverbend resolves approved element artwork through the shared runtime", () => {
  assert.match(renderer, /productionAssetRuntime\.requestElementAsset\(/);
  assert.doesNotMatch(renderer, /const spriteSources = \{\};/);
  assert.doesNotMatch(renderer, /assets\/sprites\/(?:legacy-live|staging)\//);
});
