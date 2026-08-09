import test from "node:test";
import assert from "node:assert/strict";
import { drawMotionOverlay } from "../src/motion-overlays.js";

const placement = { left: 0, top: 0, scaleX: 1, scaleY: 1 };

function recordingContext() {
  const fills = [];
  const stack = [];
  return {
    fills,
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    save() {
      stack.push({ globalAlpha: this.globalAlpha });
    },
    restore() {
      Object.assign(this, stack.pop());
    },
    translate() {},
    scale() {},
    fillRect(x, y, width, height) {
      fills.push({ x, y, width, height, alpha: this.globalAlpha });
    },
  };
}

test("runtime drawing honors exported playback speed and opacity settings", () => {
  const adjusted = recordingContext();
  assert.equal(drawMotionOverlay(
    adjusted,
    "water-waste/stormwater-pump-station/warning-beacon",
    placement,
    360,
    {
      state: {
        count: 1,
        size: 1,
        speed: 50,
        opacity: 25,
        positions: [[4, 4]],
      },
    },
  ), true);
  assert.ok(adjusted.fills.length > 0);
  assert.ok(adjusted.fills.every(fill => fill.alpha === 0.25));

  const normalSpeed = recordingContext();
  drawMotionOverlay(
    normalSpeed,
    "water-waste/stormwater-pump-station/warning-beacon",
    placement,
    360,
    {
      state: {
        count: 1,
        size: 1,
        speed: 100,
        opacity: 25,
        positions: [[4, 4]],
      },
    },
  );
  assert.equal(normalSpeed.fills.length, 0, "normal speed reaches the warning beacon's blank frame");
});
