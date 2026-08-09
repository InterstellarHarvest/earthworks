import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { verifySpriteCatalog } from "../scripts/verify-sprite-catalog.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const catalog = JSON.parse(readFileSync(`${ROOT}assets/data/sprite-catalog.json`, "utf8"));

test("licensed sprite catalog records the adopted pack projection with production selection empty", () => {
  const summary = verifySpriteCatalog(catalog);
  assert.deepEqual(summary, {
    projection: "penzilla-512x292",
    families: 0,
    states: 0,
    runtimeEnabled: false,
  });
});

test("source-to-family assignments remain explicit and reviewable", () => {
  assert.equal(catalog.policy.explicitOwnerSourceMappingReview, true);
  assert.equal(catalog.policy.vendorFilenameMayNotDetermineCanonicalFamily, true);
  assert.deepEqual(catalog.families, []);
});
