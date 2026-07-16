import test from "node:test";
import assert from "node:assert/strict";
import { BUILDINGS, LAND_REGIONS, canPlaceBuilding, isRoadCell, placementIssue, regionAtTile, terrainKind } from "../src/data.js";

test("every Riverbend building obeys its terrain and access rules", () => {
  for (const building of BUILDINGS) {
    assert.equal(placementIssue(building), null, `${building.id}: ${placementIssue(building)}`);
    assert.equal(canPlaceBuilding(building), true);
  }
});

test("terrain-restricted structures reject implausible sites", () => {
  const waterwheelOnLand = { id: "test-wheel", kind: "waterwheel", name: "Test waterwheel", x: 1, y: 1 };
  const treatmentAwayFromWater = { id: "test-works", kind: "treatment", name: "Test works", x: 0, y: 0 };
  assert.match(placementIssue(waterwheelOnLand, []), /water terrain/);
  assert.match(placementIssue(treatmentAwayFromWater, []), /beside water/);
});

test("the main road crosses the river as a bridge without changing river terrain", () => {
  assert.equal(isRoadCell(8, 9), true);
  assert.equal(isRoadCell(9, 9), true);
  assert.equal(terrainKind(8, 9), "water");
  assert.equal(terrainKind(9, 9), "water");
});

test("the generating station occupies solid ground with operating clearance", () => {
  const plant = BUILDINGS.find(building => building.id === "power-plant");
  for (let dx = 0; dx < plant.w; dx += 1) {
    for (let dy = 0; dy < plant.h; dy += 1) assert.equal(terrainKind(plant.x + dx, plant.y + dy), "concrete");
  }
  const crowdedSolar = { id: "crowded-solar", kind: "solarSite", name: "Crowded solar", x: 14, y: 14, w: 2, h: 2 };
  assert.match(placementIssue(crowdedSolar, [plant]), /operating clearance/);
});

test("landscape regions are continuous selectable areas without overlapping ownership", () => {
  const claimed = new Set();
  for (const region of LAND_REGIONS) {
    assert.ok(region.cells.length >= 4, `${region.id} is unexpectedly small`);
    for (const cell of region.cells) {
      const key = `${cell.x},${cell.y}`;
      assert.equal(claimed.has(key), false, `${key} belongs to more than one landscape region`);
      claimed.add(key);
      assert.equal(regionAtTile(cell.x, cell.y)?.id, region.id);
    }
  }
});
