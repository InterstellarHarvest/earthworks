import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runGameplaySoak } from "../scripts/verify-gameplay-soak.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("gameplay soak contract covers deterministic outcomes and state corruption risks", () => {
  const source = readFileSync(`${ROOT}scripts/verify-gameplay-soak.mjs`, "utf8");
  assert.match(source, /DEFAULT_RUNS_PER_CONTRACT = 128/);
  assert.match(source, /AUTHORED_SCENARIO_RUNTIME_IDS/);
  assert.match(source, /riverbendRecoveryRun/);
  assert.match(source, /authoredInactionRun/);
  assert.match(source, /assertRejectedWithoutMutation/);
  assert.match(source, /serializeAuthoredScenarioSession/);
  assert.match(source, /projectDurationsValidated/);
  assert.match(source, /nondeterministic/);
  assert.match(source, /at least 1,000 runs/);
});

test("scoped gameplay soak executes all eight contracts", async () => {
  const report = await runGameplaySoak({ runsPerContract: 4, writeReport: false });
  assert.equal(report.status, "pass");
  assert.equal(report.deterministic, true);
  assert.equal(report.contracts, 8);
  assert.equal(report.totalRuns, 32);
  assert.ok(report.projectDurationsValidated > 80);
  assert.ok(report.prerequisiteRejectionsValidated > 20);
  assert.deepEqual(report.results.map(result => result.id), [
    "riverbend",
    "harbor-loop",
    "delta-reach",
    "cedar-junction",
    "tidewater-bay",
    "pine-hollow",
    "sunstone-heights",
    "prairie-fork",
  ]);
  for (const result of report.results) {
    assert.ok(result.completed >= 1, `${result.id} recovery coverage`);
    assert.ok(result.failed >= 1, `${result.id} failure coverage`);
  }
});
