import assert from "node:assert/strict";
import test from "node:test";

import { authoredObjectInDirection } from "../src/authored-scenario-keyboard.js";

const document = {
  world: {
    cols: 8,
    rows: 8,
    width: 800,
    height: 500,
    tileW: 64,
    tileH: 32,
    originX: 400,
    originY: 50,
  },
};

const objects = [
  { id: "north", x: 1, y: 1 },
  { id: "center", x: 3, y: 3 },
  { id: "east", x: 5, y: 3 },
  { id: "south", x: 5, y: 5 },
];

test("authored map keyboard selection follows visual directions", () => {
  assert.equal(authoredObjectInDirection(document, objects, "center", "ArrowRight").id, "east");
  assert.equal(authoredObjectInDirection(document, objects, "center", "ArrowUp").id, "north");
  assert.equal(authoredObjectInDirection(document, objects, "east", "ArrowDown").id, "south");
  assert.equal(authoredObjectInDirection(document, objects, "north", "ArrowLeft").id, "north");
});

test("authored map keyboard selection has deterministic entry and ignores unrelated keys", () => {
  assert.equal(authoredObjectInDirection(document, objects, null, "ArrowRight").id, "north");
  assert.equal(authoredObjectInDirection(document, objects, null, "ArrowLeft").id, "south");
  assert.equal(authoredObjectInDirection(document, objects, null, "Enter"), null);
  assert.equal(authoredObjectInDirection(document, [], null, "ArrowRight"), null);
});
