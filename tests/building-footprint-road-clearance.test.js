import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const readJson = path => JSON.parse(readFileSync(`${ROOT}${path}`, "utf8"));
const catalog = readJson("assets/scenarios/catalog.json");
const manifest = readJson("assets/data/structural-assets.json");

test("every authored building lot stays in bounds and clear of roads and other buildings", () => {
  for (const scenario of catalog.scenarios.filter(item => item.id !== "riverbend")) {
    const document = readJson(scenario.authoringDocument);
    const occupied = new Map();
    for (const object of document.objects) {
      for (let y = object.y; y < object.y + (object.h || 1); y += 1) {
        for (let x = object.x; x < object.x + (object.w || 1); x += 1) {
          assert.ok(
            x >= 0 && y >= 0 && x < document.world.cols && y < document.world.rows,
            `${scenario.id}/${object.id} leaves the map at ${x},${y}`,
          );
          assert.notEqual(document.terrain[y][x], "road", `${scenario.id}/${object.id} occupies road cell ${x},${y}`);
          const key = `${x},${y}`;
          assert.equal(occupied.get(key), undefined, `${scenario.id}/${object.id} overlaps ${occupied.get(key)} at ${key}`);
          occupied.set(key, object.id);
        }
      }
    }
  }
});

test("every declared building family has an exact supported logical footprint", () => {
  const supported = new Set(["1x1", "2x1", "2x2", "3x2", "3x3"]);
  for (const family of manifest.families) {
    const signature = family.footprint.join("x");
    assert.ok(supported.has(signature), `${family.id} uses unsupported ${signature}`);
    assert.ok(family.footprint.every(Number.isInteger), `${family.id} footprint must use whole cells`);
  }
});
