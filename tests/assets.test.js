import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const animationPrefixes = ["waterfront", "waterworks", "solar", "power-dirty", "power-clean", "farmstead", "market", "substation", "town-hall", "wetland"];
const sprites = {
  advisors: ["budget", "community", "environment", "health", "planning", "utilities"],
  buildings: [
    "farmstead", "homes", "market", "power-clean", "power-dirty", "school", "solar-farm", "substation", "town-hall", "waterfront", "waterworks", "wetland",
    ...animationPrefixes.flatMap(prefix => [1, 2, 3].map(frame => `${prefix}-frame-${frame}`)),
  ],
  props: ["barriers", "boat", "car", "concrete", "farm", "grass", "marsh", "road", "shore", "smoke", "soil", "tractor", "tree-conifer", "tree-deciduous", "truck", "water"],
};

function pngMetadata(path) {
  const buffer = readFileSync(path);
  assert.deepEqual([...buffer.subarray(1, 4)], [80, 78, 71], `${path} is not a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}

test("production sprite library is complete and browser-ready", () => {
  for (const [group, names] of Object.entries(sprites)) {
    for (const name of names) {
      const path = `${ROOT}assets/sprites/${group}/${name}.png`;
      const image = pngMetadata(path);
      assert.ok(image.width >= 24 && image.height >= 24, `${name} is unexpectedly small`);
      assert.equal(image.colorType, 6, `${name} must preserve RGBA transparency`);
    }
  }
});

test("building animation frames have consistent dimensions and distinct pixels", () => {
  for (const prefix of animationPrefixes) {
    const hashes = [];
    for (let frame = 1; frame <= 3; frame += 1) {
      const path = `${ROOT}assets/sprites/buildings/${prefix}-frame-${frame}.png`;
      const image = pngMetadata(path);
      assert.deepEqual([image.width, image.height], [171, 171]);
      hashes.push(createHash("sha256").update(readFileSync(path)).digest("hex"));
    }
    assert.equal(new Set(hashes).size, 3, `${prefix} frames must contain visible changes`);
  }
});
