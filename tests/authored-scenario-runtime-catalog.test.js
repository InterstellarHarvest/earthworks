import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  AUTHORED_SCENARIO_RUNTIME_IDS,
  authoredScenarioRuntimeDefinition,
  authoredScenarioRuntimeStatus,
  loadAuthoredScenarioRuntime,
} from "../src/authored-scenario-runtime-catalog.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const scenarioCatalog = JSON.parse(readFileSync(`${ROOT}assets/scenarios/catalog.json`, "utf8"));

const localFetch = async source => {
  const path = `${ROOT}${source.replace(/^\.\//, "")}`;
  return {
    ok: true,
    status: 200,
    async json() {
      return JSON.parse(readFileSync(path, "utf8"));
    },
  };
};

test("shared runtime catalog covers every non-Riverbend authored scenario", () => {
  const expected = scenarioCatalog.scenarios
    .filter(scenario => scenario.id !== "riverbend")
    .map(scenario => scenario.id)
    .sort();
  assert.deepEqual([...AUTHORED_SCENARIO_RUNTIME_IDS].sort(), expected);
  assert.throws(() => authoredScenarioRuntimeDefinition("unknown"), /Unknown authored scenario runtime/);
});

test("every shared runtime definition builds a deterministic recovered state", async () => {
  for (const id of AUTHORED_SCENARIO_RUNTIME_IDS) {
    const runtime = await loadAuthoredScenarioRuntime(id, { fetchImpl: localFetch });
    assert.equal(runtime.document.id, id);
    assert.equal(runtime.states.initial.day, 0);
    assert.equal(runtime.states.initial.flags.completed, false);
    assert.equal(runtime.states.recovered.flags.failed, false);
    assert.equal(runtime.states.recovered.flags.completed, true);
    assert.ok(runtime.states.recovered.day > runtime.states.initial.day);
    assert.equal(typeof runtime.adapter.structuralStateRequest, "function");
    assert.equal(typeof runtime.adapter.ecologicalCell, "function");
    assert.ok(Object.keys(runtime.definition.projects).length > 0);
    assert.equal(typeof runtime.definition.canStartProject, "function");
    assert.equal(typeof runtime.definition.startProject, "function");
    assert.equal(typeof runtime.definition.advanceDay, "function");
    assert.equal(typeof runtime.definition.goals, "function");
    const available = Object.keys(runtime.definition.projects)
      .find(projectId => runtime.definition.canStartProject(runtime.states.initial, projectId).ok);
    assert.ok(available, `${id} must offer an initial project`);
    assert.equal(runtime.definition.startProject(runtime.states.initial, available).ok, true);
    runtime.definition.advanceDay(runtime.states.initial);
    assert.equal(runtime.states.initial.day, 1);
    assert.ok(runtime.definition.goals(runtime.states.initial).length > 0);
    assert.match(
      authoredScenarioRuntimeStatus(runtime, "recovered", { operationalOverlaysDrawn: 3 }, 12),
      /3 operational overlays · 12 production sprites/,
    );
    assert.match(
      authoredScenarioRuntimeStatus(runtime, "recovered", { operationalOverlaysDrawn: 3 }, 12, 1),
      /1 asset fallback/,
    );
  }
});
