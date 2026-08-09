#!/usr/bin/env node

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename, dirname } from "node:path";
import { PROJECTS, initialState } from "../src/data.js";
import {
  advanceDay,
  canStart,
  runTest,
  setPlantMode,
  startProject,
} from "../src/simulation.js";
import {
  AUTHORED_SCENARIO_RUNTIME_IDS,
  loadAuthoredScenarioRuntime,
} from "../src/authored-scenario-runtime-catalog.js";
import {
  parseAuthoredScenarioSession,
  serializeAuthoredScenarioSession,
} from "../src/authored-scenario-session.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUTPUT = process.env.GAMEPLAY_SOAK_REPORT
  || "/private/tmp/earthworks-gameplay-soak/report.json";
const DEFAULT_RUNS_PER_CONTRACT = 128;
const MAX_AUTHORED_DAYS = 366;
const MAX_RIVERBEND_DAYS = 366;

const clone = value => structuredClone(value);
const terminal = state => state.flags.completed || state.flags.failed;
const activeId = project => project.id ?? project.kind;

function localFetch(source) {
  const path = `${ROOT}${String(source).replace(/^\.\//, "")}`;
  return Promise.resolve({
    ok: existsSync(path),
    status: existsSync(path) ? 200 : 404,
    async json() {
      return JSON.parse(readFileSync(path, "utf8"));
    },
  });
}

function seedHash(source) {
  let hash = 2166136261;
  for (const character of source) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function randomFor(source) {
  let value = seedHash(source);
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ next >>> 15, next | 1);
    next ^= next + Math.imul(next ^ next >>> 7, next | 61);
    return ((next ^ next >>> 14) >>> 0) / 4294967296;
  };
}

function choose(random, values) {
  return values[Math.floor(random() * values.length)];
}

function assertFiniteRecord(record, label) {
  assert.ok(record && typeof record === "object" && !Array.isArray(record), `${label} must be an object`);
  for (const [key, value] of Object.entries(record)) {
    assert.ok(Number.isFinite(value), `${label}.${key} must be finite, received ${value}`);
  }
}

function assertGameplayState(state, projectIds, label) {
  assert.ok(Number.isInteger(state.day) && state.day >= 0, `${label}.day`);
  assert.ok(Number.isFinite(state.funds), `${label}.funds`);
  assert.equal(Number.isNaN(Date.parse(`${state.date}T12:00:00Z`)), false, `${label}.date`);
  assert.equal(Boolean(state.flags.completed && state.flags.failed), false, `${label} has two outcomes`);
  assert.ok(Number.isInteger(state.stableDays) && state.stableDays >= 0, `${label}.stableDays`);
  assert.ok(Array.isArray(state.activeProjects), `${label}.activeProjects`);
  assert.ok(Array.isArray(state.completedProjects), `${label}.completedProjects`);
  assert.equal(
    new Set(state.completedProjects).size,
    state.completedProjects.length,
    `${label} completed a project more than once`,
  );
  const active = state.activeProjects.map(activeId);
  assert.equal(new Set(active).size, active.length, `${label} has duplicate active projects`);
  for (const project of state.activeProjects) {
    assert.ok(projectIds.includes(activeId(project)), `${label} has unknown active project ${activeId(project)}`);
    assert.ok(Number.isInteger(project.remaining) && project.remaining > 0, `${label} active duration`);
  }
  for (const id of state.completedProjects) {
    assert.ok(projectIds.includes(id), `${label} has unknown completed project ${id}`);
    assert.equal(active.includes(id), false, `${label} project ${id} is active and complete`);
  }
  assertFiniteRecord(state.metrics, `${label}.metrics`);
  for (const [metric, value] of Object.entries(state.metrics)) {
    assert.ok(value >= 0 && value <= 100, `${label}.metrics.${metric} left 0..100: ${value}`);
  }
  assertFiniteRecord(state.ledger, `${label}.ledger`);
}

function assertRejectedWithoutMutation(start, state, projectId, label) {
  const before = JSON.stringify(state);
  const result = start(state, projectId);
  assert.equal(result?.ok, false, `${label} unexpectedly accepted ${projectId}`);
  assert.equal(JSON.stringify(state), before, `${label} mutated state after rejecting ${projectId}`);
}

function finalDigest(state) {
  return JSON.stringify({
    day: state.day,
    date: state.date,
    funds: state.funds,
    activeProjects: state.activeProjects,
    completedProjects: state.completedProjects,
    stableDays: state.stableDays,
    flags: state.flags,
    metrics: state.metrics,
    ledger: state.ledger,
  });
}

function validateAuthoredProjectDurations(runtime) {
  let validated = 0;
  let prerequisiteRejections = 0;
  for (const [id, project] of Object.entries(runtime.definition.projects)) {
    if ((project.prerequisites || []).length) {
      const blocked = runtime.definition.initialState(runtime.document);
      blocked.funds = 1_000_000_000;
      assertRejectedWithoutMutation(
        runtime.definition.startProject,
        blocked,
        id,
        `${runtime.id}/${id}/missing-prerequisite`,
      );
      prerequisiteRejections += 1;
    }
    const state = runtime.definition.initialState(runtime.document);
    state.funds = 1_000_000_000;
    state.completedProjects = [...(project.prerequisites || [])];
    const started = runtime.definition.startProject(state, id);
    assert.equal(started.ok, true, `${runtime.id}/${id} should start with prerequisites met`);
    for (let elapsed = 1; elapsed < project.days; elapsed += 1) {
      runtime.definition.advanceDay(state);
      assert.ok(
        state.activeProjects.some(active => active.id === id),
        `${runtime.id}/${id} completed before day ${project.days}`,
      );
      assertGameplayState(
        state,
        Object.keys(runtime.definition.projects),
        `${runtime.id}/${id}/day-${elapsed}`,
      );
    }
    runtime.definition.advanceDay(state);
    assert.ok(state.completedProjects.includes(id), `${runtime.id}/${id} did not complete on schedule`);
    assert.equal(state.activeProjects.some(active => active.id === id), false);
    assertRejectedWithoutMutation(
      runtime.definition.startProject,
      state,
      id,
      `${runtime.id}/${id}/duplicate-complete`,
    );
    validated += 1;
  }
  return { validated, prerequisiteRejections };
}

function authoredRandomRun(runtime, runIndex) {
  const random = randomFor(`${runtime.id}:${runIndex}`);
  const state = runtime.definition.initialState(runtime.document);
  const projectIds = Object.keys(runtime.definition.projects);
  const policy = ["aggressive", "sparse", "delayed"][runIndex % 3];
  assertRejectedWithoutMutation(
    runtime.definition.startProject,
    state,
    "__unknown-project__",
    `${runtime.id}/${runIndex}/unknown`,
  );
  const unfunded = clone(state);
  unfunded.funds = 0;
  assertRejectedWithoutMutation(
    runtime.definition.startProject,
    unfunded,
    choose(random, projectIds),
    `${runtime.id}/${runIndex}/unfunded`,
  );
  let duplicateChecked = false;
  let saveChecked = false;
  while (!terminal(state) && state.day < MAX_AUTHORED_DAYS) {
    const attemptChance = policy === "aggressive"
      ? 0.65
      : policy === "sparse"
        ? 0.08
        : state.day >= 160
          ? 0.38
          : 0;
    const attempts = random() < attemptChance
      ? policy === "aggressive" ? 1 + Math.floor(random() * 3) : 1
      : 0;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const id = choose(random, projectIds);
      const result = runtime.definition.startProject(state, id);
      if (result.ok && !duplicateChecked) {
        assertRejectedWithoutMutation(
          runtime.definition.startProject,
          state,
          id,
          `${runtime.id}/${runIndex}/duplicate-active`,
        );
        duplicateChecked = true;
      }
    }
    runtime.definition.advanceDay(state);
    assertGameplayState(state, projectIds, `${runtime.id}/${runIndex}/day-${state.day}`);
    if (!saveChecked && state.day >= 7) {
      const restored = parseAuthoredScenarioSession(
        serializeAuthoredScenarioSession(runtime.id, state),
        runtime.id,
      );
      assert.deepEqual(restored, state, `${runtime.id}/${runIndex} save round trip`);
      saveChecked = true;
    }
  }
  assert.equal(terminal(state), true, `${runtime.id}/${runIndex} did not reach an outcome`);
  return state;
}

function authoredInactionRun(runtime) {
  const state = runtime.definition.initialState(runtime.document);
  const projectIds = Object.keys(runtime.definition.projects);
  while (!terminal(state) && state.day < MAX_AUTHORED_DAYS) {
    runtime.definition.advanceDay(state);
    assertGameplayState(state, projectIds, `${runtime.id}/inaction/day-${state.day}`);
  }
  assert.equal(state.flags.failed, true, `${runtime.id} inaction should fail`);
  assert.equal(state.flags.completed, false, `${runtime.id} inaction should not complete`);
  return state;
}

function authoredRecoveryRun(runtime) {
  const state = runtime.definition.initialState(runtime.document);
  runtime.definition.recover(state);
  assertGameplayState(state, Object.keys(runtime.definition.projects), `${runtime.id}/recovery`);
  assert.equal(state.flags.completed, true, `${runtime.id} recovery should complete`);
  assert.equal(state.flags.failed, false, `${runtime.id} recovery should not fail`);
  return state;
}

function validateRiverbendProjectDurations() {
  let validated = 0;
  let prerequisiteRejections = 0;
  for (const [id, project] of Object.entries(PROJECTS)) {
    if (project.requires || project.requiresAny) {
      const blocked = initialState();
      blocked.funds = 1_000_000_000;
      assertRejectedWithoutMutation(startProject, blocked, id, `riverbend/${id}/missing-evidence`);
      prerequisiteRejections += 1;
    }
    const state = initialState();
    state.funds = 1_000_000_000;
    runTest(state, "air");
    runTest(state, "water");
    runTest(state, "farm");
    assert.equal(startProject(state, id).ok, true, `riverbend/${id} should start`);
    for (let elapsed = 1; elapsed < project.days; elapsed += 1) {
      advanceDay(state);
      assert.ok(
        state.activeProjects.some(active => active.kind === id),
        `riverbend/${id} completed before day ${project.days}`,
      );
      assertGameplayState(state, Object.keys(PROJECTS), `riverbend/${id}/day-${elapsed}`);
    }
    advanceDay(state);
    assert.ok(state.completedProjects.includes(id), `riverbend/${id} did not complete on schedule`);
    assertRejectedWithoutMutation(startProject, state, id, `riverbend/${id}/duplicate-complete`);
    validated += 1;
  }
  return { validated, prerequisiteRejections };
}

function riverbendRecoveryRun() {
  const state = initialState();
  for (const test of ["air", "water", "farm"]) assert.equal(runTest(state, test).ok, true);
  for (const id of ["scrubber", "cooling", "precisionFarm", "wetlandRestoration"]) {
    assert.equal(startProject(state, id).ok, true, `riverbend recovery ${id}`);
  }
  while (!terminal(state) && state.day < MAX_RIVERBEND_DAYS) {
    advanceDay(state);
    assertGameplayState(state, Object.keys(PROJECTS), `riverbend/recovery/day-${state.day}`);
  }
  assert.equal(state.flags.completed, true, "Riverbend recovery should complete");
  assert.equal(state.flags.failed, false, "Riverbend recovery should not fail");
  return state;
}

function riverbendInactionRun() {
  const state = initialState();
  while (!terminal(state) && state.day < MAX_RIVERBEND_DAYS) {
    advanceDay(state);
    assertGameplayState(state, Object.keys(PROJECTS), `riverbend/inaction/day-${state.day}`);
  }
  assert.equal(state.flags.failed, true, "Riverbend inaction should reach a contract failure");
  assert.equal(state.flags.completed, false);
  return state;
}

function riverbendRandomRun(runIndex) {
  const random = randomFor(`riverbend:${runIndex}`);
  const state = initialState();
  const projectIds = Object.keys(PROJECTS);
  assertRejectedWithoutMutation(startProject, state, "__unknown-project__", `riverbend/${runIndex}/unknown`);
  let duplicateChecked = false;
  while (!terminal(state) && state.day < MAX_RIVERBEND_DAYS) {
    if (state.day < 24 && random() < 0.16) {
      runTest(state, choose(random, ["air", "water", "farm"]));
    }
    if (random() < 0.08) setPlantMode(state, choose(random, ["full", "reduced", "offline"]));
    if (random() < 0.55) {
      const id = choose(random, projectIds);
      const result = startProject(state, id);
      if (result.ok && !duplicateChecked) {
        assertRejectedWithoutMutation(startProject, state, id, `riverbend/${runIndex}/duplicate-active`);
        duplicateChecked = true;
      }
    }
    advanceDay(state);
    assertGameplayState(state, projectIds, `riverbend/${runIndex}/day-${state.day}`);
  }
  assert.equal(terminal(state), true, `riverbend/${runIndex} did not reach an outcome`);
  return state;
}

export async function runGameplaySoak(options = {}) {
  const runsPerContract = options.runsPerContract ?? DEFAULT_RUNS_PER_CONTRACT;
  assert.ok(Number.isInteger(runsPerContract) && runsPerContract >= 3);
  const contracts = [];
  const riverbendProjects = validateRiverbendProjectDurations();
  let projectDurationsValidated = riverbendProjects.validated;
  let prerequisiteRejectionsValidated = riverbendProjects.prerequisiteRejections;

  const riverbendRuns = [
    { strategy: "recovery", state: riverbendRecoveryRun() },
    { strategy: "inaction", state: riverbendInactionRun() },
  ];
  for (let run = 2; run < runsPerContract; run += 1) {
    const first = riverbendRandomRun(run);
    const replay = riverbendRandomRun(run);
    assert.equal(finalDigest(replay), finalDigest(first), `riverbend/${run} is nondeterministic`);
    riverbendRuns.push({ strategy: "seeded-random", state: first });
  }
  contracts.push({
    id: "riverbend",
    runs: riverbendRuns.length,
    completed: riverbendRuns.filter(run => run.state.flags.completed).length,
    failed: riverbendRuns.filter(run => run.state.flags.failed).length,
    inactionFailureDay: riverbendRuns[1].state.day,
    recoveryCompletionDay: riverbendRuns[0].state.day,
  });

  for (const id of AUTHORED_SCENARIO_RUNTIME_IDS) {
    const runtime = await loadAuthoredScenarioRuntime(id, { fetchImpl: localFetch });
    const projectValidation = validateAuthoredProjectDurations(runtime);
    projectDurationsValidated += projectValidation.validated;
    prerequisiteRejectionsValidated += projectValidation.prerequisiteRejections;
    const runs = [
      { strategy: "recovery", state: authoredRecoveryRun(runtime) },
      { strategy: "inaction", state: authoredInactionRun(runtime) },
    ];
    for (let run = 2; run < runsPerContract; run += 1) {
      const first = authoredRandomRun(runtime, run);
      const replay = authoredRandomRun(runtime, run);
      assert.equal(finalDigest(replay), finalDigest(first), `${id}/${run} is nondeterministic`);
      runs.push({ strategy: "seeded-random", state: first });
    }
    contracts.push({
      id,
      runs: runs.length,
      completed: runs.filter(run => run.state.flags.completed).length,
      failed: runs.filter(run => run.state.flags.failed).length,
      inactionFailureDay: runs[1].state.day,
      recoveryCompletionDay: runs[0].state.day,
    });
  }

  const report = {
    schemaVersion: 1,
    status: "pass",
    deterministic: true,
    contracts: contracts.length,
    runsPerContract,
    totalRuns: contracts.reduce((total, contract) => total + contract.runs, 0),
    projectDurationsValidated,
    prerequisiteRejectionsValidated,
    checks: [
      "recovery completion",
      "inaction failure",
      "seeded random action sequences",
      "repeatable final states",
      "finite bounded metrics and ledgers",
      "exclusive terminal outcomes",
      "unknown, duplicate, prerequisite, and unaffordable project rejection",
      "exact project completion durations",
      "authored save/load round trips",
    ],
    results: contracts,
  };
  if (options.writeReport !== false) {
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
  }
  return report;
}

if (basename(process.argv[1] || "") === "verify-gameplay-soak.mjs") {
  const report = await runGameplaySoak();
  assert.ok(report.totalRuns >= 1_000, `soak must execute at least 1,000 runs, received ${report.totalRuns}`);
  console.log(JSON.stringify(report, null, 2));
  console.log(`Gameplay soak report: ${OUTPUT}`);
}
