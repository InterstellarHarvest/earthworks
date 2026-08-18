import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WORLD, isRoadCell } from "../src/data.js";
import { riverbendRoadTopology } from "../src/production-asset-runtime.js";
import {
  ROAD_TOPOLOGIES,
  roadConnectionsAt,
  roadTopologyForConnections,
  roadTopologyForTerrain,
} from "../src/road-topology.js";
import { resolveRuntimeAsset } from "../src/runtime-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/runtime-assets.json`, "utf8"));

const EXPECTED_TOPOLOGIES = new Map([
  [["n", "s"], "straight-ns"],
  [["e", "w"], "straight-ew"],
  [["n", "e"], "corner-ne"],
  [["e", "s"], "corner-es"],
  [["s", "w"], "corner-sw"],
  [["w", "n"], "corner-wn"],
  [["n", "e", "s"], "t-nes"],
  [["e", "s", "w"], "t-esw"],
  [["s", "w", "n"], "t-swn"],
  [["w", "n", "e"], "t-wne"],
  [["n", "e", "s", "w"], "cross-nesw"],
]);

test("all supported connected-edge masks select the approved topology names", () => {
  for (const [connections, topology] of EXPECTED_TOPOLOGIES) {
    assert.equal(roadTopologyForConnections(connections), topology);
  }
  assert.deepEqual([...ROAD_TOPOLOGIES].sort(), [...EXPECTED_TOPOLOGIES.values()].sort());
  assert.throws(() => roadTopologyForConnections([]), /require 2–4 connected edges/);
  assert.throws(() => roadTopologyForConnections(["n"]), /require 2–4 connected edges/);
});

test("map-edge roads continue beyond the map and legacy access spurs do not require endcaps", () => {
  const terrain = [
    ["road", "road", "road"],
    ["grass", "road", "grass"],
    ["grass", "grass", "grass"],
  ];
  assert.equal(roadTopologyForTerrain(terrain, 0, 0), "t-wne");
  assert.equal(roadTopologyForTerrain(terrain, 1, 0), "cross-nesw");
  assert.throws(() => roadTopologyForTerrain(terrain, 1, 1), /require 2–4 connected edges/);
  assert.equal(
    roadTopologyForTerrain(terrain, 1, 1, { continueThroughLegacyEndpoint: true }),
    "straight-ns",
  );
  assert.deepEqual(
    roadConnectionsAt(0, 0, {
      cols: 3,
      rows: 3,
      isRoad: (x, y) => terrain[y]?.[x] === "road",
    }),
    ["n", "e", "w"],
  );
});

test("each road condition registers and resolves all 11 approved production tiles", () => {
  const conditions = ["baseline", "cracked", "flooded", "green-street", "permeable", "repaired"];
  const road = manifest.families["terrain.road"];
  assert.equal(road.topologyMode, "baked-connected-edge-topologies");
  assert.equal(road.topologyRequestField, "geometryVariantId");
  assert.deepEqual([...road.topologies].sort(), [...ROAD_TOPOLOGIES].sort());

  for (const condition of conditions) {
    const records = road.states[condition];
    assert.equal(records.length, 11, condition);
    assert.deepEqual(records.map(record => record.geometryVariantId).sort(), [...ROAD_TOPOLOGIES].sort());
    for (const topology of ROAD_TOPOLOGIES) {
      const record = resolveRuntimeAsset(manifest, "road", {
        kind: "terrain",
        requestedState: condition,
        geometryVariantId: topology,
      });
      assert.equal(record.geometryVariantId, topology);
      assert.deepEqual(record.canvas, [512, 512]);
      assert.deepEqual(record.anchor, [256, 362]);
      assert.deepEqual(record.offset, [0, 0]);
      assert.ok(existsSync(`${ROOT}${record.productionPath}`));
      assert.match(record.productionPath, new RegExp(`terrain_road_.+_${topology.replaceAll("-", "_")}\\.png$`));
    }
  }
});

test("every Riverbend road cell resolves a supported baked topology", () => {
  const observed = new Set();
  for (let y = 0; y < WORLD.rows; y += 1) {
    for (let x = 0; x < WORLD.cols; x += 1) {
      if (!isRoadCell(x, y)) continue;
      const topology = riverbendRoadTopology(x, y);
      assert.ok(ROAD_TOPOLOGIES.includes(topology), `${x},${y}: ${topology}`);
      observed.add(topology);
    }
  }
  assert.ok(observed.has("straight-ew"));
  assert.ok(observed.has("straight-ns"));
  assert.ok(observed.has("t-esw"));
  assert.ok(observed.has("cross-nesw"));
});
