import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const sprites = {
  advisors: ["budget", "community", "environment", "health", "planning", "utilities"],
  buildings: ["farmstead", "homes", "market", "power-clean", "power-dirty", "school", "solar-farm", "substation", "town-hall", "waterfront", "waterworks", "wetland"],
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
