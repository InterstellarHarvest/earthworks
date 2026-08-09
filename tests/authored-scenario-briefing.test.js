import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  authoredProjectEffects,
  authoredProjectPrerequisites,
  authoredScenarioBriefing,
} from "../src/authored-scenario-briefing.js";
import {
  AUTHORED_SCENARIO_RUNTIME_IDS,
  authoredScenarioRuntimeDefinition,
} from "../src/authored-scenario-runtime-catalog.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("every production contract builds a complete player briefing", () => {
  for (const id of AUTHORED_SCENARIO_RUNTIME_IDS) {
    const definition = authoredScenarioRuntimeDefinition(id);
    const document = JSON.parse(readFileSync(`${ROOT}${definition.documentPath.slice(2)}`, "utf8"));
    const state = definition.initialState(document);
    const briefing = authoredScenarioBriefing(document, definition, state);
    assert.equal(briefing.name, definition.name);
    assert.ok(briefing.headline);
    assert.ok(briefing.systems.length >= 4);
    assert.equal(briefing.goals.length, definition.goals(state).length);
    assert.ok(briefing.goals.every(goal => goal.label && goal.progress));
    assert.equal(briefing.projectCount, Object.keys(definition.projects).length);
    assert.equal(briefing.funds, state.funds);
    assert.match(briefing.failureNotice, /contract can end/i);
  }
});

test("project presentation exposes modeled effects and named prerequisites", () => {
  const definition = authoredScenarioRuntimeDefinition("harbor-loop");
  const effects = authoredProjectEffects({ effects: { floodRisk: -18, support: 3 } });
  assert.deepEqual(
    effects.map(effect => effect.summary),
    ["Flood Risk −18", "Support +3"],
  );
  assert.deepEqual(
    authoredProjectPrerequisites(definition.projects["landfill-transition"], definition.projects),
    [
      { id: "recycling-expansion", name: "Materials-recovery expansion" },
      { id: "compost-controls", name: "Organics controls and markets" },
    ],
  );
});
