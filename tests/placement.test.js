import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILDINGS,
  LAND_REGIONS,
  RIVERBEND_ELEMENT_RULES,
  TREE_PLACEMENTS,
  WORLD,
  buildingAtCell,
  buildingFootprintCells,
  canPlaceBuilding,
  elementPlacementIssue,
  isRoadCell,
  placementIssue,
  regionAtTile,
  terrainKind,
} from "../src/data.js";

test("every Riverbend building obeys its terrain and access rules", () => {
  for (const building of BUILDINGS) {
    assert.deepEqual([building.w, building.h], [2, 2], `${building.id} must own its authored 2×2 lot`);
    assert.equal(placementIssue(building), null, `${building.id}: ${placementIssue(building)}`);
    assert.equal(canPlaceBuilding(building), true);
  }
});

test("every Riverbend tree occupies open grass and never a road, field, water cell, or building lot", () => {
  assert.ok(TREE_PLACEMENTS.length > 0);
  for (const tree of TREE_PLACEMENTS) {
    assert.equal(elementPlacementIssue(tree), null, `${tree.id}: ${elementPlacementIssue(tree)}`);
    assert.equal(terrainKind(tree.x, tree.y), "grass");
    assert.equal(isRoadCell(tree.x, tree.y), false);
    assert.equal(buildingAtCell(tree.x, tree.y), null);
  }
  assert.match(
    elementPlacementIssue({ id: "road-tree", kind: "tree", x: 3, y: 18 }),
    /requires grass terrain, not road/,
  );
  const buildingCell = buildingFootprintCells(BUILDINGS.find(building => building.id === "market"))[0];
  assert.match(
    elementPlacementIssue({ id: "lot-tree", kind: "tree", ...buildingCell }),
    /overlaps a building lot/,
  );
});

test("all Riverbend mobile and landscape element types have explicit terrain contracts", () => {
  assert.deepEqual(
    Object.keys(RIVERBEND_ELEMENT_RULES).sort(),
    ["car", "ferry", "tractor", "tree", "truck"],
  );
  assert.deepEqual(RIVERBEND_ELEMENT_RULES.car.on, ["road"]);
  assert.deepEqual(RIVERBEND_ELEMENT_RULES.truck.on, ["road"]);
  assert.deepEqual(RIVERBEND_ELEMENT_RULES.tractor.on, ["farm"]);
  assert.deepEqual(RIVERBEND_ELEMENT_RULES.ferry.on, ["water"]);
});

test("the expanded Riverbend board remains fully inside its fixed canvas", () => {
  const left = WORLD.originX - WORLD.rows * WORLD.tileW / 2;
  const right = WORLD.originX + WORLD.cols * WORLD.tileW / 2;
  const top = WORLD.originY - WORLD.tileH / 2;
  const bottom = WORLD.originY + (WORLD.cols + WORLD.rows - 2) * WORLD.tileH / 2 + WORLD.tileH / 2 + 30;
  assert.deepEqual([WORLD.cols, WORLD.rows], [20, 20]);
  assert.ok(left >= 48, `left board edge ${left} is too close to the canvas`);
  assert.ok(right <= WORLD.width - 48, `right board edge ${right} is too close to the canvas`);
  assert.ok(top >= 48, `top board edge ${top} is too close to the canvas`);
  assert.ok(bottom <= WORLD.height - 48, `bottom board edge ${bottom} is too close to the canvas`);
});

test("terrain-restricted structures reject implausible sites", () => {
  const waterwheelOnLand = { id: "test-wheel", kind: "waterwheel", name: "Test waterwheel", x: 1, y: 1 };
  const treatmentAwayFromWater = { id: "test-works", kind: "treatment", name: "Test works", x: 4, y: 8 };
  assert.match(placementIssue(waterwheelOnLand, []), /water terrain/);
  assert.match(placementIssue(treatmentAwayFromWater, []), /beside water/);
});

test("the main road crosses the river as a bridge without changing river terrain", () => {
  assert.equal(isRoadCell(9, 10), true);
  assert.equal(isRoadCell(10, 10), true);
  assert.equal(terrainKind(9, 10), "water");
  assert.equal(terrainKind(10, 10), "water");
});

test("the generating station occupies solid ground with operating clearance", () => {
  const plant = BUILDINGS.find(building => building.id === "power-plant");
  for (let dx = 0; dx < plant.w; dx += 1) {
    for (let dy = 0; dy < plant.h; dy += 1) assert.equal(terrainKind(plant.x + dx, plant.y + dy), "concrete");
  }
  const crowdedSolar = { id: "crowded-solar", kind: "solarSite", name: "Crowded solar", x: 11, y: 17, w: 2, h: 2 };
  assert.match(placementIssue(crowdedSolar, [plant]), /operating clearance/);
});

test("the waterworks occupies land beside both its river intake and access road", () => {
  const treatment = BUILDINGS.find(building => building.id === "treatment");
  const footprint = [];
  for (let dx = 0; dx < treatment.w; dx += 1) {
    for (let dy = 0; dy < treatment.h; dy += 1) {
      const cell = { x: treatment.x + dx, y: treatment.y + dy };
      footprint.push(cell);
      assert.notEqual(terrainKind(cell.x, cell.y), "water");
    }
  }
  const neighbors = footprint.flatMap(({ x, y }) => [
    { x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 },
  ]);
  assert.ok(neighbors.some(({ x, y }) => terrainKind(x, y) === "water"));
  assert.ok(neighbors.some(({ x, y }) => isRoadCell(x, y)));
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
