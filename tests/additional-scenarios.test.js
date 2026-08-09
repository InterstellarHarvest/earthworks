import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  parseScenarioDocument,
  scenarioPlacementIssues,
  validateScenarioDocument,
} from "../src/scenario-authoring.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const catalog = JSON.parse(readFileSync(`${ROOT}assets/scenarios/catalog.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));
const harbor = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/harbor-loop-authoring.json`, "utf8"));
const delta = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/delta-reach-authoring.json`, "utf8"));
const cedar = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/cedar-junction-authoring.json`, "utf8"));
const tidewater = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/tidewater-bay-authoring.json`, "utf8"));
const pine = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/pine-hollow-authoring.json`, "utf8"));
const sunstone = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/sunstone-heights-authoring.json`, "utf8"));
const prairie = parseScenarioDocument(readFileSync(`${ROOT}assets/scenarios/contracts/prairie-fork-authoring.json`, "utf8"));

const key = cell => `${cell.x},${cell.y}`;

function regionConnected(cells) {
  if (!cells.length) return false;
  const remaining = new Set(cells.map(key));
  const queue = [cells[0]];
  remaining.delete(key(cells[0]));
  while (queue.length) {
    const cell = queue.pop();
    for (const neighbor of [
      { x: cell.x - 1, y: cell.y },
      { x: cell.x + 1, y: cell.y },
      { x: cell.x, y: cell.y - 1 },
      { x: cell.x, y: cell.y + 1 },
    ]) {
      if (!remaining.delete(key(neighbor))) continue;
      queue.push(neighbor);
    }
  }
  return remaining.size === 0;
}

test("scenario catalog routes every authoring document", () => {
  assert.equal(catalog.schemaVersion, 1);
  assert.equal(new Set(catalog.scenarios.map(item => item.id)).size, catalog.scenarios.length);
  assert.ok(catalog.scenarios.some(item => item.id === "riverbend"));
  assert.ok(catalog.scenarios.some(item => item.id === "harbor-loop"));
  assert.ok(catalog.scenarios.some(item => item.id === "delta-reach"));
  assert.ok(catalog.scenarios.some(item => item.id === "cedar-junction"));
  assert.ok(catalog.scenarios.some(item => item.id === "tidewater-bay"));
  assert.ok(catalog.scenarios.some(item => item.id === "pine-hollow"));
  assert.ok(catalog.scenarios.some(item => item.id === "sunstone-heights"));
  assert.ok(catalog.scenarios.some(item => item.id === "prairie-fork"));
  for (const item of catalog.scenarios) {
    assert.ok(existsSync(`${ROOT}${item.authoringDocument}`), item.authoringDocument);
    assert.ok(existsSync(`${ROOT}${item.runtimeSource}`), item.runtimeSource);
    if (item.id !== "riverbend") {
      assert.equal(item.status, "production-player-selectable-with-browser-proof");
      assert.match(item.productionPlayer, new RegExp(`scenarios/play/index\\.html\\?scenario=${item.id}$`));
      assert.ok(existsSync(`${ROOT}${item.productionPlayer.split("?")[0]}`), item.productionPlayer);
    }
    const document = JSON.parse(readFileSync(`${ROOT}${item.authoringDocument}`, "utf8"));
    assert.equal(document.id, item.id);
    assert.deepEqual(validateScenarioDocument(document), []);
  }
});

test("Harbor Loop is a complete circular-economy authoring map", () => {
  assert.equal(harbor.status, "production-player-selectable-with-browser-proof");
  assert.equal(harbor.focus, "circular-economy");
  assert.deepEqual([harbor.world.cols, harbor.world.rows], [20, 20]);
  assert.equal(harbor.objects.length, 11);
  assert.equal(harbor.regions.length, 6);
  assert.ok(harbor.brief.systems.includes("waste"));
  assert.ok(harbor.brief.systems.includes("water"));
  assert.equal(harbor.brief.goals.length, 4);
  for (const object of harbor.objects) {
    assert.deepEqual(scenarioPlacementIssues(harbor, object), [], object.id);
  }
});

test("Harbor Loop regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of harbor.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one region`);
      ownership.add(key(cell));
    }
  }
});

test("Harbor Loop objects resolve real completed-pack assets and forced states", () => {
  for (const object of harbor.objects) {
    const forcedState = harbor.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) {
      assert.equal(resolved.state, forcedState);
      assert.equal(resolved.source, "forcedState");
    }
  }
});

test("Delta Reach is a complete floodplain-resilience authoring map", () => {
  assert.equal(delta.status, "production-player-selectable-with-browser-proof");
  assert.equal(delta.focus, "floodplain-resilience");
  assert.deepEqual([delta.world.cols, delta.world.rows], [22, 20]);
  assert.equal(delta.objects.length, 13);
  assert.equal(delta.regions.length, 10);
  assert.ok(delta.brief.systems.includes("flooding"));
  assert.ok(delta.brief.systems.includes("habitat"));
  assert.equal(delta.brief.goals.length, 6);
  for (const object of delta.objects) {
    assert.deepEqual(scenarioPlacementIssues(delta, object), [], object.id);
  }
});

test("Delta Reach regions are exclusive, continuous, and cover every ecological family it declares", () => {
  const ownership = new Set();
  for (const region of delta.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Delta Reach region`);
      ownership.add(key(cell));
    }
  }
  assert.deepEqual(
    [...new Set(delta.regions.map(region => region.kind).filter(kind => ["river", "shore", "wetland", "forest"].includes(kind)))].sort(),
    ["forest", "river", "shore", "wetland"],
  );
});

test("Delta Reach objects and initial damage states resolve through the shared manifest", () => {
  for (const object of delta.objects) {
    const forcedState = delta.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});

test("Cedar Junction is a complete clean-transportation authoring map", () => {
  assert.equal(cedar.status, "production-player-selectable-with-browser-proof");
  assert.equal(cedar.focus, "clean-transportation");
  assert.deepEqual([cedar.world.cols, cedar.world.rows], [22, 20]);
  assert.equal(cedar.objects.length, 16);
  assert.equal(cedar.regions.length, 9);
  assert.ok(cedar.brief.systems.includes("transportation"));
  assert.ok(cedar.brief.systems.includes("housing"));
  assert.ok(cedar.brief.systems.includes("grid"));
  assert.equal(cedar.brief.goals.length, 7);
  for (const object of cedar.objects) {
    assert.deepEqual(scenarioPlacementIssues(cedar, object), [], object.id);
  }
});

test("Cedar Junction regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of cedar.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Cedar Junction region`);
      ownership.add(key(cell));
    }
  }
});

test("Cedar Junction objects and initial states resolve through the shared manifest", () => {
  for (const object of cedar.objects) {
    const forcedState = cedar.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});

test("Tidewater Bay is a complete coastal water-security authoring map", () => {
  assert.equal(tidewater.status, "production-player-selectable-with-browser-proof");
  assert.equal(tidewater.focus, "coastal-water-security");
  assert.deepEqual([tidewater.world.cols, tidewater.world.rows], [22, 20]);
  assert.equal(tidewater.objects.length, 16);
  assert.equal(tidewater.regions.length, 12);
  assert.ok(tidewater.brief.systems.includes("water-supply"));
  assert.ok(tidewater.brief.systems.includes("water-quality"));
  assert.ok(tidewater.brief.systems.includes("habitat"));
  assert.equal(tidewater.brief.goals.length, 7);
  for (const object of tidewater.objects) {
    assert.deepEqual(scenarioPlacementIssues(tidewater, object), [], object.id);
  }
});

test("Tidewater Bay regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of tidewater.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Tidewater Bay region`);
      ownership.add(key(cell));
    }
  }
});

test("Tidewater Bay objects and initial states resolve through the shared manifest", () => {
  for (const object of tidewater.objects) {
    const forcedState = tidewater.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});

test("Pine Hollow is a complete forest-watershed authoring map", () => {
  assert.equal(pine.status, "production-player-selectable-with-browser-proof");
  assert.equal(pine.focus, "forest-watershed-resilience");
  assert.deepEqual([pine.world.cols, pine.world.rows], [22, 20]);
  assert.equal(pine.objects.length, 14);
  assert.equal(pine.regions.length, 15);
  assert.ok(pine.brief.systems.includes("wildfire"));
  assert.ok(pine.brief.systems.includes("water-quality"));
  assert.ok(pine.brief.systems.includes("agriculture"));
  assert.equal(pine.brief.goals.length, 8);
  for (const object of pine.objects) {
    assert.deepEqual(scenarioPlacementIssues(pine, object), [], object.id);
  }
});

test("Pine Hollow regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of pine.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Pine Hollow region`);
      ownership.add(key(cell));
    }
  }
});

test("Pine Hollow objects and initial states resolve through the shared manifest", () => {
  for (const object of pine.objects) {
    const forcedState = pine.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});

test("Sunstone Heights is a complete heat-health authoring map", () => {
  assert.equal(sunstone.status, "production-player-selectable-with-browser-proof");
  assert.equal(sunstone.focus, "heat-health-resilience");
  assert.deepEqual([sunstone.world.cols, sunstone.world.rows], [22, 20]);
  assert.equal(sunstone.objects.length, 17);
  assert.equal(sunstone.regions.length, 9);
  assert.ok(sunstone.brief.systems.includes("extreme-heat"));
  assert.ok(sunstone.brief.systems.includes("public-health"));
  assert.ok(sunstone.brief.systems.includes("housing"));
  assert.equal(sunstone.brief.goals.length, 8);
  for (const object of sunstone.objects) {
    assert.deepEqual(scenarioPlacementIssues(sunstone, object), [], object.id);
  }
});

test("Sunstone Heights regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of sunstone.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Sunstone Heights region`);
      ownership.add(key(cell));
    }
  }
});

test("Sunstone Heights objects and initial states resolve through the shared manifest", () => {
  for (const object of sunstone.objects) {
    const forcedState = sunstone.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});

test("Prairie Fork is a complete agricultural-watershed authoring map", () => {
  assert.equal(prairie.status, "production-player-selectable-with-browser-proof");
  assert.equal(prairie.focus, "agricultural-watershed");
  assert.deepEqual([prairie.world.cols, prairie.world.rows], [22, 20]);
  assert.equal(prairie.objects.length, 15);
  assert.equal(prairie.regions.length, 15);
  assert.ok(prairie.brief.systems.includes("nutrients"));
  assert.ok(prairie.brief.systems.includes("soil"));
  assert.ok(prairie.brief.systems.includes("agriculture"));
  assert.equal(prairie.brief.goals.length, 8);
  for (const object of prairie.objects) {
    assert.deepEqual(scenarioPlacementIssues(prairie, object), [], object.id);
  }
});

test("Prairie Fork regions are exclusive and cardinally continuous", () => {
  const ownership = new Set();
  for (const region of prairie.regions) {
    assert.ok(regionConnected(region.cells), `${region.id} must be continuous`);
    for (const cell of region.cells) {
      assert.ok(!ownership.has(key(cell)), `${key(cell)} belongs to more than one Prairie Fork region`);
      ownership.add(key(cell));
    }
  }
});

test("Prairie Fork objects and initial states resolve through the shared manifest", () => {
  for (const object of prairie.objects) {
    const forcedState = prairie.assetStateOverrides[object.id];
    const resolved = resolveFutureAsset(manifest, object.assetFamily, { forcedState });
    assert.equal(resolved.familyId, object.assetFamily);
    assert.ok(
      ["pending", "ready-to-register"].includes(resolved.artworkStatus),
      `${object.id} artwork must remain pending or ready to register, never runtime-approved`,
    );
    assert.deepEqual(resolved.footprint, [object.w, object.h]);
    if (forcedState) assert.equal(resolved.state, forcedState);
  }
});
