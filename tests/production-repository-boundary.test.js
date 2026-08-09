import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(`${ROOT}${path}`, "utf8");
const structuralManifest = JSON.parse(read("assets/data/structural-assets.json"));
const ownerAssignments = JSON.parse(read("assets/data/owner-assignments.json"));
const scenarioCatalog = JSON.parse(read("assets/scenarios/catalog.json"));

test("production data separates pending and ready-to-register paths without staging dependencies", () => {
  assert.equal(structuralManifest.families.length, 44);
  assert.equal(
    structuralManifest.families.reduce((total, family) => total + Object.keys(family.assets).length, 0),
    160,
  );
  assert.doesNotMatch(JSON.stringify(structuralManifest), /assets\/sprites\/staging\//);
  let generatedPendingCount = 0;
  for (const family of structuralManifest.families) {
    for (const [state, asset] of Object.entries(family.assets)) {
      assert.match(asset, /^assets\/sprites\/buildings\//);
      const status = family.artworkStatus[state];
      const productionCopyExpected = ["ready-to-register", "approved"].includes(status);
      const fileExists = existsSync(`${ROOT}${asset}`);
      if (productionCopyExpected) {
        assert.equal(
          fileExists,
          true,
          `${asset} must contain its ${status} production sprite`,
        );
      } else if (fileExists) {
        const slotId = `structure.${family.id}.${state}`;
        const ownerSlot = ownerAssignments.slots[slotId];
        if (ownerSlot?.statusOverride === "marked-for-generation") {
          assert.deepEqual(ownerSlot.assignments, [], `${asset} must await owner approval`);
          continue;
        }
        assert.equal(ownerSlot?.statusOverride, null, `${asset} must clear its generation mark`);
        assert.ok(ownerSlot.assignments.length >= 1, `${asset} must be registered after approval`);
        generatedPendingCount += 1;
      }
    }
  }
  const statusBySlot = new Map(structuralManifest.families.flatMap(family => (
    Object.entries(family.artworkStatus).map(([state, status]) => [
      `structure.${family.id}.${state}`,
      status,
    ])
  )));
  const selectedGeneratedStructureSlots = Object.entries(ownerAssignments.slots)
    .filter(([slotId, slot]) => (
      statusBySlot.get(slotId) === "pending"
      && slot.assignments.some(assignment => assignment.sourceType === "generated")
    )).length;
  assert.equal(
    generatedPendingCount,
    selectedGeneratedStructureSlots,
    "every produced structure slot stays tracked while runtime integration remains disabled",
  );
  assert.equal(existsSync(`${ROOT}assets/data/motion-overlay-defaults.json`), true);
  assert.match(read("src/production-asset-runtime-core.js"), /assets\/data\/runtime-assets\.json/);
  assert.match(read("src/motion-overlays.js"), /assets\/data\/motion-overlay-defaults\.json/);
  assert.doesNotMatch(read("src/ecological-static-details.js"), /assets\/sprites\/staging\//);
});

test("production scenarios load contract documents instead of authoring staging", () => {
  assert.equal(scenarioCatalog.scenarios.length, 8);
  for (const scenario of scenarioCatalog.scenarios) {
    assert.match(scenario.authoringDocument, /^assets\/scenarios\/contracts\//);
    assert.equal(existsSync(`${ROOT}${scenario.authoringDocument}`), true, scenario.authoringDocument);
  }
  assert.doesNotMatch(read("src/authored-scenario-runtime-catalog.js"), /assets\/scenarios\/staging\//);
});

test("repository exclusions keep every staging and review path local-only", () => {
  const ignore = read(".gitignore");
  assert.match(ignore, /assets\/giant city builder - tileset\//);
  assert.match(ignore, /assets\/scenarios\/staging\//);
  assert.match(ignore, /assets\/sprites\/staging\/\*/);
  assert.doesNotMatch(ignore, /!assets\/sprites\/staging\//);
  assert.match(ignore, /\/LICENSE/);
  assert.match(ignore, /source-masters/);
  assert.match(ignore, /\*-contact-sheet\.png/);
  const deploymentVerifier = read("scripts/verify-production-deployment.mjs");
  assert.doesNotMatch(deploymentVerifier, /staging\/future-buildings/);
  assert.doesNotMatch(deploymentVerifier, /staging\/runtime-integration/);
  assert.doesNotMatch(deploymentVerifier, /staging\/motion-overlay-defaults/);
  assert.match(deploymentVerifier, /staging/);
});

test("production catalogs cannot load the licensed vendor source library", () => {
  const productionCatalogs = [
    read("assets/data/structural-assets.json"),
    read("assets/data/element-assets.json"),
    read("assets/data/ecological-topology-contract.json"),
  ].join("\n");
  assert.doesNotMatch(productionCatalogs, /assets\/giant city builder - tileset\//);
});

test("public checkpoint guards reject generated visual evidence and local workspaces", () => {
  const verifier = read("scripts/verify-public-checkpoint-plan.mjs");
  assert.match(verifier, /screenshots?/);
  assert.match(verifier, /contact\[-_ \]\?sheets?/);
  assert.match(verifier, /source-masters?/);
  assert.match(verifier, /source-archive/);
  assert.match(verifier, /source-originals/);
  assert.match(verifier, /runtimeLocalOnlyReferences/);
});

test("CDP fallback audits every production route and enforces the same boundary", () => {
  const verifier = read("scripts/verify-production-runtime-paths-cdp.mjs");
  assert.match(verifier, /routes: routes\.length/);
  assert.match(verifier, /production loaded non-terrain staging resources/);
  assert.match(verifier, /EARTHWORKS_TERRAIN_MODE/);
  assert.match(verifier, /v3 mode must not load any staging resources/);
  assert.match(verifier, /procedural mode unexpectedly loaded the pending production terrain root/);
  assert.match(verifier, /assets\/sprites\/terrain\//);
  assert.match(verifier, /assets\/data\/structural-assets\.json/);
  assert.match(verifier, /assets\/scenarios\/contracts\//);
});

test("deployment verifier distinguishes procedural reset from the atomic v3 terrain cutover", () => {
  const verifier = read("scripts/verify-production-deployment.mjs");
  assert.match(verifier, /EARTHWORKS_TERRAIN_MODE/);
  assert.match(verifier, /procedural mode unexpectedly loaded the pending production terrain root/);
  assert.match(verifier, /v3 mode must not load any staging resources/);
  assert.match(verifier, /v3 mode did not exercise the production terrain pack/);
  assert.match(verifier, /PRODUCTION_DEPLOYMENT_REPORT/);
  assert.match(verifier, /paths,/);
  assert.match(verifier, /Runtime manifest:/);
});
