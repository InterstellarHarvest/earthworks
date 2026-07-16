import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const animationPrefixes = ["waterfront", "waterworks", "solar", "power-dirty", "power-clean", "farmstead", "market", "substation", "town-hall", "wetland"];
const animationMotionRegions = {
  waterfront: [[108, 48, 58, 74]],
  waterworks: [[30, 50, 48, 35], [91, 77, 52, 38]],
  solar: [[33, 37, 28, 23], [68, 47, 29, 23], [91, 66, 29, 23]],
  "power-dirty": [[52, 0, 68, 58], [121, 53, 18, 23]],
  "power-clean": [[74, 29, 35, 53], [84, 70, 66, 55]],
  farmstead: [[12, 37, 34, 40], [120, 0, 27, 21]],
  market: [[55, 14, 29, 28], [127, 58, 33, 36]],
  substation: [[21, 39, 68, 38], [112, 82, 23, 25]],
  "town-hall": [[52, 0, 29, 34], [64, 32, 29, 29]],
  wetland: [[4, 91, 49, 37], [69, 83, 39, 34], [106, 56, 42, 35]],
};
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

const paeth = (a, b, c) => {
  const estimate = a + b - c;
  const da = Math.abs(estimate - a);
  const db = Math.abs(estimate - b);
  const dc = Math.abs(estimate - c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
};

function pngPixels(path) {
  const buffer = readFileSync(path);
  const chunks = [];
  let offset = 8;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") chunks.push(buffer.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const { width, height, colorType } = pngMetadata(path);
  assert.equal(buffer[24], 8, `${path} must use 8-bit channels`);
  assert.equal(colorType, 6, `${path} must use RGBA pixels`);
  assert.equal(buffer[28], 0, `${path} must be non-interlaced`);
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  let source = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[source];
    source += 1;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[source + x];
      const left = x >= 4 ? pixels[y * stride + x - 4] : 0;
      const above = y ? pixels[(y - 1) * stride + x] : 0;
      const upperLeft = y && x >= 4 ? pixels[(y - 1) * stride + x - 4] : 0;
      const reconstructed = filter === 0 ? value
        : filter === 1 ? value + left
          : filter === 2 ? value + above
            : filter === 3 ? value + Math.floor((left + above) / 2)
              : filter === 4 ? value + paeth(left, above, upperLeft)
                : NaN;
      assert.ok(Number.isFinite(reconstructed), `${path} uses unsupported PNG filter ${filter}`);
      pixels[y * stride + x] = reconstructed & 255;
    }
    source += stride;
  }
  return { width, height, pixels };
}

const insideMotionRegion = (regions, x, y) => regions.some(([left, top, width, height]) =>
  x >= left && x < left + width && y >= top && y < top + height,
);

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

test("animation frames keep every visible pixel outside their motion regions anchored", () => {
  for (const prefix of animationPrefixes) {
    const base = pngPixels(`${ROOT}assets/sprites/buildings/${prefix}-frame-1.png`);
    for (const frame of [2, 3]) {
      const candidate = pngPixels(`${ROOT}assets/sprites/buildings/${prefix}-frame-${frame}.png`);
      let changed = 0;
      for (let y = 0; y < base.height; y += 1) {
        for (let x = 0; x < base.width; x += 1) {
          const index = (y * base.width + x) * 4;
          const bothTransparent = base.pixels[index + 3] === 0 && candidate.pixels[index + 3] === 0;
          const differs = !bothTransparent && [0, 1, 2, 3].some(channel => base.pixels[index + channel] !== candidate.pixels[index + channel]);
          if (!differs) continue;
          changed += 1;
          assert.ok(insideMotionRegion(animationMotionRegions[prefix], x, y), `${prefix} frame ${frame} drifts at ${x},${y}`);
        }
      }
      assert.ok(changed >= 12, `${prefix} frame ${frame} needs a visible functional change`);
    }
  }
});
