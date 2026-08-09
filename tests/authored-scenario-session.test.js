import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTHORED_SCENARIO_SESSION_VERSION,
  authoredScenarioSessionStorageKey,
  clearAuthoredScenarioSession,
  inspectAuthoredScenarioSession,
  loadAuthoredScenarioSession,
  parseAuthoredScenarioSession,
  saveAuthoredScenarioSession,
  serializeAuthoredScenarioSession,
} from "../src/authored-scenario-session.js";

const state = {
  day: 4,
  funds: 1250000,
  activeProjects: [{ id: "project-a", remaining: 10 }],
  completedProjects: ["project-b"],
  metrics: { habitat: 62, risk: 38 },
  flags: { completed: false, failed: false },
};

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test("authored scenario sessions serialize and parse with scenario isolation", () => {
  const serialized = serializeAuthoredScenarioSession("delta-reach", state);
  const envelope = JSON.parse(serialized);
  assert.equal(envelope.version, AUTHORED_SCENARIO_SESSION_VERSION);
  assert.equal(envelope.scenarioId, "delta-reach");
  assert.match(envelope.savedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(parseAuthoredScenarioSession(serialized, "delta-reach"), state);
  assert.throws(() => parseAuthoredScenarioSession(serialized, "harbor-loop"), /session mismatch/);
  assert.throws(
    () => parseAuthoredScenarioSession({ ...envelope, version: 999 }, "delta-reach"),
    /Unsupported authored scenario session version/,
  );
});

test("storage helpers save, load, and clear independent scenario sessions", () => {
  const storage = memoryStorage();
  saveAuthoredScenarioSession(storage, "delta-reach", state);
  assert.deepEqual(loadAuthoredScenarioSession(storage, "delta-reach"), state);
  assert.equal(loadAuthoredScenarioSession(storage, "harbor-loop"), null);
  assert.match(authoredScenarioSessionStorageKey("delta-reach"), /delta-reach$/);
  clearAuthoredScenarioSession(storage, "delta-reach");
  assert.equal(loadAuthoredScenarioSession(storage, "delta-reach"), null);
});

test("invalid session state is rejected before persistence", () => {
  assert.throws(
    () => serializeAuthoredScenarioSession("delta-reach", { ...state, day: -1 }),
    /non-negative integer/,
  );
  assert.throws(
    () => serializeAuthoredScenarioSession("delta-reach", { ...state, metrics: { habitat: NaN } }),
    /finite numbers/,
  );
});

test("session inspection reports empty, restored, and invalid saves without throwing", () => {
  const storage = memoryStorage();
  assert.deepEqual(inspectAuthoredScenarioSession(storage, "harbor-loop"), {
    status: "empty",
    state: null,
    error: null,
  });
  saveAuthoredScenarioSession(storage, "harbor-loop", state);
  const restored = inspectAuthoredScenarioSession(storage, "harbor-loop");
  assert.equal(restored.status, "restored");
  assert.deepEqual(restored.state, state);
  assert.equal(restored.error, null);
  storage.setItem(authoredScenarioSessionStorageKey("harbor-loop"), "{bad json");
  const invalid = inspectAuthoredScenarioSession(storage, "harbor-loop");
  assert.equal(invalid.status, "invalid");
  assert.equal(invalid.state, null);
  assert.match(invalid.error, /JSON/);
});

test("session inspection reports unavailable storage without throwing", () => {
  const storage = {
    getItem() {
      throw new Error("Storage access denied");
    },
  };
  const result = inspectAuthoredScenarioSession(storage, "harbor-loop");
  assert.equal(result.status, "unavailable");
  assert.equal(result.state, null);
  assert.match(result.error, /Storage access denied/);
});
