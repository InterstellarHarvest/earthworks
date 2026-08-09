import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  RUNTIME_MOTION_OVERLAY_IDS,
  deterministicOverlayState,
  setMotionOverlayDefaults,
} from "../src/motion-overlays.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function pngMetadata(path) {
  const buffer = readFileSync(path);
  assert.deepEqual([...buffer.subarray(1, 4)], [80, 78, 71], `${path} is not a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}

test("non-map advisor portraits remain complete and browser-ready", () => {
  for (const name of ["budget", "community", "environment", "health", "planning", "utilities"]) {
    const image = pngMetadata(`${ROOT}assets/sprites/advisors/${name}.png`);
    assert.ok(image.width >= 24 && image.height >= 24, `${name} is unexpectedly small`);
    assert.equal(image.colorType, 6, `${name} must preserve RGBA transparency`);
  }
});

test("approved map-facing category roots start empty while artwork is pending", () => {
  assert.equal(existsSync(`${ROOT}assets/sprites/legacy-live`), false);
  for (const category of ["buildings", "terrain", "vegetation", "vehicles", "props", "overlays"]) {
    const files = readdirSync(`${ROOT}assets/sprites/${category}`, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith(".png"));
    assert.deepEqual(files, [], `${category} must contain only approved future assets`);
  }
});

test("runtime motion retains approved deterministic coordinate data", () => {
  const approvedDefaults = JSON.parse(readFileSync(`${ROOT}assets/data/motion-overlay-defaults.json`, "utf8"));
  setMotionOverlayDefaults(approvedDefaults);
  assert.ok(RUNTIME_MOTION_OVERLAY_IDS.every(id => approvedDefaults[id]), "every runtime overlay needs approved defaults");

  for (const [id, maximum] of [
    ["elements/marsh/ripple", 3],
    ["elements/marsh/reeds", 4],
    ["elements/marsh/wildlife", 3],
  ]) {
    const first = deterministicOverlayState(id, 6, 15, { randomCountMax: maximum });
    const second = deterministicOverlayState(id, 6, 15, { randomCountMax: maximum });
    assert.deepEqual(first, second, `${id} placement must be deterministic for a tile`);
    assert.ok(first.count >= 0 && first.count <= maximum);
    assert.ok(first.positions.every(point => point.every(Number.isInteger)));
  }
});
