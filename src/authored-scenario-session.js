export const AUTHORED_SCENARIO_SESSION_VERSION = 1;

const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const authoredScenarioSessionStorageKey = scenarioId =>
  `earthworks-authored-scenario-session-v${AUTHORED_SCENARIO_SESSION_VERSION}:${scenarioId}`;

function validateState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new TypeError("Scenario session state must be an object.");
  if (!Number.isInteger(state.day) || state.day < 0) throw new TypeError("Scenario session day must be a non-negative integer.");
  if (typeof state.funds !== "number" || !Number.isFinite(state.funds)) throw new TypeError("Scenario session funds must be finite.");
  if (!Array.isArray(state.activeProjects)) throw new TypeError("Scenario session activeProjects must be an array.");
  if (!Array.isArray(state.completedProjects)) throw new TypeError("Scenario session completedProjects must be an array.");
  if (!state.metrics || typeof state.metrics !== "object" || Array.isArray(state.metrics)) throw new TypeError("Scenario session metrics must be an object.");
  if (!Object.values(state.metrics).every(value => typeof value === "number" && Number.isFinite(value))) {
    throw new TypeError("Scenario session metrics must contain only finite numbers.");
  }
  if (!state.flags || typeof state.flags !== "object" || Array.isArray(state.flags)) throw new TypeError("Scenario session flags must be an object.");
  return state;
}

export function serializeAuthoredScenarioSession(scenarioId, state) {
  if (!scenarioId) throw new TypeError("Scenario session requires an id.");
  validateState(state);
  return JSON.stringify({
    version: AUTHORED_SCENARIO_SESSION_VERSION,
    scenarioId,
    savedAt: new Date().toISOString(),
    state,
  });
}

export function parseAuthoredScenarioSession(source, expectedScenarioId) {
  const session = typeof source === "string" ? JSON.parse(source) : clone(source);
  if (session?.version !== AUTHORED_SCENARIO_SESSION_VERSION) {
    throw new RangeError(`Unsupported authored scenario session version: ${session?.version}.`);
  }
  if (session.scenarioId !== expectedScenarioId) {
    throw new RangeError(`Scenario session mismatch: expected ${expectedScenarioId}, received ${session.scenarioId}.`);
  }
  return clone(validateState(session.state));
}

export function saveAuthoredScenarioSession(storage, scenarioId, state) {
  const serialized = serializeAuthoredScenarioSession(scenarioId, state);
  storage.setItem(authoredScenarioSessionStorageKey(scenarioId), serialized);
  return serialized;
}

export function loadAuthoredScenarioSession(storage, scenarioId) {
  const source = storage.getItem(authoredScenarioSessionStorageKey(scenarioId));
  return source ? parseAuthoredScenarioSession(source, scenarioId) : null;
}

export function inspectAuthoredScenarioSession(storage, scenarioId) {
  let source;
  try {
    source = storage.getItem(authoredScenarioSessionStorageKey(scenarioId));
  } catch (error) {
    return {
      status: "unavailable",
      state: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
  if (!source) return { status: "empty", state: null, error: null };
  try {
    return {
      status: "restored",
      state: parseAuthoredScenarioSession(source, scenarioId),
      error: null,
    };
  } catch (error) {
    return {
      status: "invalid",
      state: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function clearAuthoredScenarioSession(storage, scenarioId) {
  storage.removeItem(authoredScenarioSessionStorageKey(scenarioId));
}
