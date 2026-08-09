import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  AUTHORED_SCENARIO_ADVISORS,
  authoredAdvisorForObject,
  authoredScenarioAdvisorView,
} from "../src/authored-scenario-advisors.js";
import {
  AUTHORED_SCENARIO_RUNTIME_IDS,
  authoredScenarioRuntimeDefinition,
} from "../src/authored-scenario-runtime-catalog.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const loadScenario = id => {
  const definition = authoredScenarioRuntimeDefinition(id);
  const document = JSON.parse(readFileSync(`${ROOT}${definition.documentPath.slice(2)}`, "utf8"));
  return { definition, document, state: definition.initialState(document) };
};

test("authored advisor roster reuses every production Riverbend portrait", () => {
  assert.deepEqual(
    AUTHORED_SCENARIO_ADVISORS.map(advisor => advisor.id),
    ["environment", "utilities", "budget", "health", "planning", "community"],
  );
  for (const advisor of AUTHORED_SCENARIO_ADVISORS) {
    assert.ok(existsSync(`${ROOT}${advisor.portrait.slice(2)}`), `${advisor.id} portrait is missing`);
    assert.ok(advisor.name);
    assert.ok(advisor.role);
  }
});

test("every authored scenario produces actionable priority and department reports", () => {
  for (const id of AUTHORED_SCENARIO_RUNTIME_IDS) {
    const { definition, document, state } = loadScenario(id);
    const priority = authoredScenarioAdvisorView(document, definition, state);
    assert.ok(priority.advisor);
    assert.equal(priority.advisorId, priority.primaryAdvisorId);
    assert.ok(priority.goalId);
    assert.ok(priority.message.length > 30);
    assert.ok(priority.recommendation.length > 30);
    assert.ok(priority.recentActivity);

    for (const advisor of AUTHORED_SCENARIO_ADVISORS) {
      const view = authoredScenarioAdvisorView(document, definition, state, advisor.id);
      assert.equal(view.advisorId, advisor.id);
      assert.ok(view.message);
      assert.ok(view.recommendation);
    }
  }
});

test("advisor selection follows inspected infrastructure and terminal outcomes", () => {
  const { definition, document, state } = loadScenario("harbor-loop");
  assert.equal(authoredAdvisorForObject(document.objects.find(object => object.id === "sewage-works")), "utilities");
  assert.equal(authoredAdvisorForObject(document.objects.find(object => object.id === "legacy-landfill")), "environment");

  const budget = authoredScenarioAdvisorView(document, definition, state, "budget");
  assert.match(budget.message, /project reserve/);
  assert.match(budget.message, /daily ledger/);

  state.flags.failed = true;
  const failed = authoredScenarioAdvisorView(document, definition, state);
  assert.equal(failed.advisorId, "community");
  assert.match(failed.message, /failure condition/);
  assert.match(failed.recommendation, /reset the session/);
});
