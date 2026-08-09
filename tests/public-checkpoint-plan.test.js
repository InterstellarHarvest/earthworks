import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildPublicCheckpointPlan } from "../scripts/verify-public-checkpoint-plan.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("public checkpoint planning rejects the retired v1 terrain mode", () => {
  assert.throws(
    () => buildPublicCheckpointPlan({
      schemaVersion: 1,
      terrainMode: "v1",
      paths: [
        "/",
        "/src/data.js",
        "/assets/sprites/staging/ecological-transitions/catalog.json",
      ],
    }),
    /runtime manifest has no valid terrain mode/,
  );
});

test("public checkpoint verifier encodes the post-cutover production terrain requirement", () => {
  const source = readFileSync(
    `${ROOT}scripts/verify-public-checkpoint-plan.mjs`,
    "utf8",
  );
  assert.match(source, /assets\/sprites\/terrain\//);
  assert.match(source, /public checkpoint may not contain staging files/);
  assert.match(source, /procedural/);
  assert.match(source, /project-level.*outside the approved boundary/);
  assert.match(source, /PRODUCTION_TEST_FILES/);
  assert.match(source, /element-assets\.json/);
  assert.match(source, /auditLocalCheckpointMaterial/);
  assert.match(source, /localOnlyRuntimeReferences/);
  assert.match(source, /localOnlyPackageScriptTargets/);
  assert.match(source, /PASSIVE_LOCAL_DATA_ROOTS/);
});
