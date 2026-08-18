import assert from "node:assert/strict";
import test from "node:test";

import {
  CANVAS_RENDER_QUALITY,
  canvasRenderQuality,
  configureCanvasFrame,
  configureCanvasImageSmoothing,
} from "../src/canvas-render-quality.js";

function contextFor(dataset = {}) {
  const transforms = [];
  return {
    canvas: { dataset },
    imageSmoothingEnabled: null,
    imageSmoothingQuality: "low",
    setTransform: (...values) => transforms.push(values),
    transforms,
  };
}

test("canvas rendering defaults to the approved current pixelated behavior", () => {
  const context = contextFor();
  assert.equal(canvasRenderQuality(context), CANVAS_RENDER_QUALITY.pixelated);
  assert.equal(configureCanvasImageSmoothing(context), false);
  assert.equal(context.imageSmoothingEnabled, false);
  assert.equal(context.imageSmoothingQuality, "low");
});

test("smooth HiDPI mode enables high-quality sampling and logical-coordinate scaling", () => {
  const context = contextFor({ renderQuality: "smooth-hidpi", backingScale: "2" });
  assert.deepEqual(configureCanvasFrame(context), { smooth: true, backingScale: 2 });
  assert.equal(context.imageSmoothingEnabled, true);
  assert.equal(context.imageSmoothingQuality, "high");
  assert.deepEqual(context.transforms, [[2, 0, 0, 2, 0, 0]]);
});

test("invalid backing scales cannot change logical rendering geometry", () => {
  const context = contextFor({ renderQuality: "smooth-hidpi", backingScale: "not-a-number" });
  assert.deepEqual(configureCanvasFrame(context), { smooth: true, backingScale: 1 });
  assert.deepEqual(context.transforms, [[1, 0, 0, 1, 0, 0]]);
});
