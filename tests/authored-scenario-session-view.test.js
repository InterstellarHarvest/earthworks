import test from "node:test";
import assert from "node:assert/strict";
import { authoredScenarioSessionView } from "../src/authored-scenario-session-view.js";

const definition = {
  projects: {
    "pump-upgrade": { name: "Pump upgrade", days: 20 },
  },
};

test("shared session view normalizes project progress, activity, ledger, and outcome", () => {
  const view = authoredScenarioSessionView(definition, {
    activeProjects: [{ id: "pump-upgrade", remaining: 5 }],
    activity: ["Project authorized.", "Contract opened."],
    ledger: { taxes: 50000, projectOperations: 2500, ignored: "value" },
    metrics: { floodRisk: 38, habitat: 62, ignored: "value" },
    stableDays: 3,
    flags: { completed: false, failed: false },
  });
  assert.deepEqual(view.activeProjects, [{
    id: "pump-upgrade",
    name: "Pump upgrade",
    remaining: 5,
    totalDays: 20,
    progress: 75,
  }]);
  assert.deepEqual(view.activity, ["Project authorized.", "Contract opened."]);
  assert.deepEqual(view.ledger, [
    { id: "taxes", label: "Taxes", value: 50000 },
    { id: "projectOperations", label: "Project Operations", value: 2500 },
  ]);
  assert.deepEqual(view.metrics, [
    { id: "floodRisk", label: "Flood Risk", value: 38 },
    { id: "habitat", label: "Habitat", value: 62 },
  ]);
  assert.equal(view.outcome, "active");
  assert.equal(view.stableDays, 3);
});

test("shared session view reports terminal states and tolerates an unknown active project", () => {
  const view = authoredScenarioSessionView(definition, {
    activeProjects: [{ id: "emergency-work", remaining: 2 }],
    flags: { completed: false, failed: true },
  });
  assert.equal(view.outcome, "failed");
  assert.equal(view.activeProjects[0].name, "Emergency Work");
  assert.equal(view.activeProjects[0].progress, 0);
  assert.deepEqual(view.activity, []);
  assert.deepEqual(view.ledger, []);
  assert.deepEqual(view.metrics, []);
});
