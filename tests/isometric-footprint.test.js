import test from "node:test";
import assert from "node:assert/strict";
import {
  drawGroundContainedSprite,
  isometricFootprint,
  isometricFootprintPlacement,
} from "../src/isometric-footprint.js";

const geometry = { tileW: 56, tileH: 28 };
const project = (x, y) => ({
  x: 640 + (x - y) * geometry.tileW / 2,
  y: 112 + (x + y) * geometry.tileH / 2,
});

test("one-tile footprints use all four tile edges and the bottom tip as baseline", () => {
  const object = { x: 4, y: 7 };
  const center = project(4, 7);
  assert.deepEqual(isometricFootprint(project, object, geometry), [
    { x: center.x, y: center.y - 14 },
    { x: center.x + 28, y: center.y },
    { x: center.x, y: center.y + 14 },
    { x: center.x - 28, y: center.y },
  ]);
  const placement = isometricFootprintPlacement(project, object, geometry);
  assert.deepEqual(placement.center, center);
  assert.equal(placement.anchorX, center.x);
  assert.equal(placement.baseline, center.y + 14);
});

test("multi-tile footprints center horizontally and anchor at their true lower edge", () => {
  const object = { x: 2, y: 3, w: 3, h: 2 };
  const placement = isometricFootprintPlacement(project, object, geometry, {
    xOffset: 5,
    baselineOffset: 3,
  });
  assert.deepEqual(placement.center, project(3, 3.5));
  assert.deepEqual(placement.footprintBottom, project(4, 4));
  assert.equal(placement.anchorX, placement.center.x + 5);
  assert.equal(placement.baseline, placement.footprintBottom.y + 17);
  assert.equal(placement.footprint.length, 4);
});

test("missing and invalid footprint dimensions normalize to one tile", () => {
  const normal = isometricFootprintPlacement(project, { x: 1, y: 1 }, geometry);
  const invalid = isometricFootprintPlacement(
    project,
    { x: 1, y: 1, w: 0, h: Number.NaN },
    geometry,
  );
  assert.deepEqual(invalid, normal);
});

test("ground-contact rows clip to the lot while upper silhouettes remain uncut", () => {
  const calls = [];
  const context = {
    globalAlpha: 1,
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    beginPath: () => calls.push("beginPath"),
    moveTo: () => calls.push("moveTo"),
    lineTo: () => calls.push("lineTo"),
    closePath: () => calls.push("closePath"),
    clip: () => calls.push("clip"),
    drawImage: (...args) => calls.push(["drawImage", ...args]),
  };
  const object = { x: 2, y: 3, w: 2, h: 2 };
  const placement = {
    ...isometricFootprintPlacement(project, object, geometry),
    scale: 0.8,
  };
  drawGroundContainedSprite(
    context,
    { naturalWidth: 171, naturalHeight: 171 },
    placement,
    isometricFootprint(project, object, geometry),
    92,
  );
  assert.equal(calls.filter(call => Array.isArray(call) && call[0] === "drawImage").length, 2);
  assert.equal(calls.filter(call => call === "clip").length, 1);
});
