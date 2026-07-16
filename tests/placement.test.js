import test from "node:test";
import assert from "node:assert/strict";
import { BUILDINGS, canPlaceBuilding, isRoadCell, placementIssue, terrainKind } from "../src/data.js";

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
