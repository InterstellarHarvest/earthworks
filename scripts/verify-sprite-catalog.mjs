import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CATALOG_PATH = "assets/data/sprite-catalog.json";

function pngDimensions(relativePath) {
  const buffer = readFileSync(`${ROOT}${relativePath}`);
  assert.deepEqual([...buffer.subarray(1, 4)], [80, 78, 71], `${relativePath} is not a PNG`);
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

function sha256(relativePath) {
  return createHash("sha256").update(readFileSync(`${ROOT}${relativePath}`)).digest("hex");
}

export function verifySpriteCatalog(catalog) {
  assert.equal(catalog.schemaVersion, 1);
  assert.equal(catalog.projection.adopted, true);
  assert.deepEqual(catalog.projection.sourceTile, [512, 292]);
  assert.deepEqual(catalog.projection.sourceHalfTile, [256, 146]);
  assert.equal(catalog.projection.defaultCameraScale, 0.125);
  assert.equal(catalog.sourceLibrary.runtimeLoadAllowed, false);
  assert.equal(catalog.sourceLibrary.repositoryPublicationAllowed, false);
  assert.equal(catalog.policy.explicitOwnerSourceMappingReview, true);
  assert.equal(catalog.policy.vendorFilenameMayNotDetermineCanonicalFamily, true);
  assert.equal(catalog.policy.perInstancePlacementOffsetsAllowed, false);
  assert.ok(existsSync(`${ROOT}${catalog.license.notice}`), "third-party notice is missing");

  const ids = new Set();
  const productionPaths = new Set();
  for (const family of catalog.families) {
    assert.ok(!ids.has(family.id), `duplicate family id: ${family.id}`);
    ids.add(family.id);
    assert.equal(family.runtimeEnabled, false, `${family.id} cannot enter runtime before atomic cutover`);
    assert.ok(family.canvas.every(Number.isInteger), `${family.id} canvas must use source pixels`);
    assert.ok(family.anchor.every(Number.isInteger), `${family.id} anchor must use source pixels`);
    assert.ok(family.anchor[0] >= 0 && family.anchor[0] < family.canvas[0]);
    assert.ok(family.anchor[1] >= 0 && family.anchor[1] < family.canvas[1]);
    assert.deepEqual(
      family.anchor,
      [
        family.recommendedAnchor[0] - family.spriteOffsetSourcePixels[0],
        family.recommendedAnchor[1] - family.spriteOffsetSourcePixels[1],
      ],
      `${family.id} canonical anchor must be the approved gallery registration`,
    );
    for (const state of Object.values(family.states)) {
      assert.match(state.source, /^(?!\/)(?!.*\.\.)[A-Za-z0-9_./ -]+\.png$/);
      assert.match(state.approvedIntakePath, /^assets\/sprites\/staging\/licensed-intake\//);
      assert.match(state.productionPath, /^assets\/sprites\/(buildings|terrain|vegetation|vehicles|props|bridges|overlays)\//);
      assert.ok(!productionPaths.has(state.productionPath), `duplicate production path: ${state.productionPath}`);
      productionPaths.add(state.productionPath);
      assert.equal(existsSync(`${ROOT}${state.approvedIntakePath}`), true, state.approvedIntakePath);
      assert.deepEqual(pngDimensions(state.approvedIntakePath), family.canvas);
      assert.equal(sha256(state.approvedIntakePath), state.sha256);
      assert.equal(
        state.ownerDecision,
        "candidate-example",
        "registered pack examples remain candidates until the owner selects a canonical source",
      );
      if (family.runtimeEnabled) {
        assert.equal(existsSync(`${ROOT}${state.productionPath}`), true, state.productionPath);
      }
    }
  }
  return {
    projection: catalog.projection.id,
    families: ids.size,
    states: productionPaths.size,
    runtimeEnabled: catalog.runtimeEnabled,
  };
}

const catalog = JSON.parse(readFileSync(`${ROOT}${CATALOG_PATH}`, "utf8"));
const summary = verifySpriteCatalog(catalog);
console.log(`SPRITE_CATALOG_OK ${JSON.stringify(summary)}`);
