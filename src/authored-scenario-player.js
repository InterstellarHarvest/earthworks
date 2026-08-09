import { authoredScenarioSessionView } from "./authored-scenario-session-view.js";

const SPEEDS = new Set([0, 1, 2]);

export function createAuthoredScenarioPlayer(definition, state, options = {}) {
  if (!definition?.projects || typeof definition.startProject !== "function" || typeof definition.advanceDay !== "function") {
    throw new TypeError("Authored scenario player requires a complete runtime definition.");
  }
  if (!state || typeof state !== "object") throw new TypeError("Authored scenario player requires state.");
  const persist = options.persist || (() => {});
  const onChange = options.onChange || (() => {});
  let speed = 0;

  const outcome = () => state.flags.completed ? "completed" : state.flags.failed ? "failed" : "active";
  const commit = type => {
    persist(state);
    onChange({ type, state, speed, outcome: outcome() });
  };

  return {
    get state() {
      return state;
    },
    get speed() {
      return speed;
    },
    get terminal() {
      return outcome() !== "active";
    },
    view() {
      return authoredScenarioSessionView(definition, state);
    },
    setSpeed(nextSpeed) {
      if (!SPEEDS.has(nextSpeed)) throw new RangeError(`Unsupported authored scenario speed: ${nextSpeed}.`);
      speed = this.terminal ? 0 : nextSpeed;
      onChange({ type: "speed", state, speed, outcome: outcome() });
      return speed;
    },
    startProject(projectId) {
      if (this.terminal) return { ok: false, reason: "Scenario ended" };
      const result = definition.startProject(state, projectId);
      if (result?.ok) commit("project");
      return result;
    },
    advance(days = 1) {
      if (!Number.isInteger(days) || days < 1) throw new RangeError("Advance duration must be a positive integer.");
      if (this.terminal) return { ok: false, reason: "Scenario ended", daysAdvanced: 0, outcome: outcome() };
      let daysAdvanced = 0;
      while (daysAdvanced < days && !this.terminal) {
        definition.advanceDay(state);
        daysAdvanced += 1;
      }
      if (this.terminal) speed = 0;
      commit("advance");
      return { ok: true, daysAdvanced, outcome: outcome() };
    },
    tick() {
      if (!speed) return { ok: false, reason: "Paused", daysAdvanced: 0, outcome: outcome() };
      return this.advance(1);
    },
  };
}
