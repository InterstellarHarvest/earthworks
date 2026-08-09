import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

export const PRODUCTION_TEST_FILES = Object.freeze([
  "tests/additional-scenarios.test.js",
  "tests/assets.test.js",
  "tests/authored-scenario-advisors.test.js",
  "tests/authored-scenario-briefing.test.js",
  "tests/authored-scenario-content.test.js",
  "tests/authored-scenario-inspection.test.js",
  "tests/authored-scenario-keyboard.test.js",
  "tests/authored-scenario-player.test.js",
  "tests/authored-scenario-renderer.test.js",
  "tests/authored-scenario-runtime-catalog.test.js",
  "tests/authored-scenario-session-view.test.js",
  "tests/authored-scenario-session.test.js",
  "tests/browser-compatibility-contract.test.js",
  "tests/browser-storage.test.js",
  "tests/building-footprint-road-clearance.test.js",
  "tests/cedar-junction-simulation.test.js",
  "tests/delta-reach-simulation.test.js",
  "tests/element-assets-production.test.js",
  "tests/future-asset-resolver.test.js",
  "tests/gameplay-soak.test.js",
  "tests/harbor-loop-simulation.test.js",
  "tests/isometric-footprint.test.js",
  "tests/motion-overlay-runtime-controls.test.js",
  "tests/pine-hollow-simulation.test.js",
  "tests/placement.test.js",
  "tests/prairie-fork-simulation.test.js",
  "tests/production-repository-boundary.test.js",
  "tests/production-art-provenance.test.js",
  "tests/project-sites.test.js",
  "tests/riverbend-accessibility.test.js",
  "tests/scenario-authoring.test.js",
  "tests/simulation.test.js",
  "tests/sunstone-heights-simulation.test.js",
  "tests/tidewater-bay-simulation.test.js",
  "tests/traffic.test.js",
  "tests/sprite-catalog.test.js",
]);

export function validateProductionTestSurface() {
  assert.equal(
    new Set(PRODUCTION_TEST_FILES).size,
    PRODUCTION_TEST_FILES.length,
    "production test files must be unique",
  );
  for (const relativePath of PRODUCTION_TEST_FILES) {
    const path = `${ROOT}${relativePath}`;
    assert.ok(existsSync(path), `missing production test: ${relativePath}`);
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, /(?:^|["'`])review\//, `${relativePath} requires local review material`);
    assert.doesNotMatch(
      source,
      /assets\/(?:sprites|scenarios)\/staging\//,
      `${relativePath} requires local staging material`,
    );
  }
  return {
    files: PRODUCTION_TEST_FILES.length,
    localReviewDependencies: 0,
    localStagingDependencies: 0,
  };
}

function run() {
  const report = validateProductionTestSurface();
  const result = spawnSync(
    process.execPath,
    ["--test", ...PRODUCTION_TEST_FILES],
    {
      cwd: ROOT,
      encoding: "utf8",
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `production test surface exited ${result.status}`);
  console.log(JSON.stringify(report));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
