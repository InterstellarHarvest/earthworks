import test from "node:test";
import assert from "node:assert/strict";
import {
  buildingAdjacentTerrainEdges,
  buildingSpriteFlipX,
  resolveRoadFacingOrientation,
  roadFacingOrientation,
} from "../src/building-orientation.js";

const document = {
  terrain: [
    ["grass", "grass", "grass", "grass"],
    ["grass", "grass", "road", "grass"],
    ["grass", "grass", "road", "grass"],
    ["grass", "grass", "grass", "grass"],
  ],
};
const object = { id: "school", x: 0, y: 1, w: 2, h: 2 };

test("road-facing authoring detects logical grid edges without changing placement", () => {
  assert.deepEqual(buildingAdjacentTerrainEdges(document, object), ["east"]);
  assert.deepEqual(
    resolveRoadFacingOrientation(document, object, {
      baselineEdge: "south",
      mirroredEdge: "east",
    }),
    roadFacingOrientation("east", true),
  );
  assert.equal(buildingSpriteFlipX({ ...object, orientation: roadFacingOrientation("east", true) }), true);
  assert.equal(buildingSpriteFlipX(object), false);
});

test("road-facing resolution declines unsupported sides instead of inventing a rotation", () => {
  assert.equal(
    resolveRoadFacingOrientation(document, object, {
      baselineEdge: "north",
      mirroredEdge: "west",
    }),
    null,
  );
});
