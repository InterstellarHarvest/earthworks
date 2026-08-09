import test from "node:test";
import assert from "node:assert/strict";
import { createAuthoredScenarioPlayer } from "../src/authored-scenario-player.js";

function fixture() {
  const definition = {
    projects: { pump: { name: "Pump", days: 2 } },
    startProject(state, id) {
      if (id !== "pump") return { ok: false, reason: "Unknown project" };
      state.activeProjects.push({ id, remaining: 2 });
      return { ok: true };
    },
    advanceDay(state) {
      state.day += 1;
      for (const project of state.activeProjects) project.remaining -= 1;
      if (state.activeProjects.some(project => project.remaining === 0)) {
        state.completedProjects.push("pump");
        state.activeProjects = [];
        state.flags.completed = true;
      }
    },
  };
  const state = {
    day: 0,
    funds: 100,
    activeProjects: [],
    completedProjects: [],
    metrics: { resilience: 20 },
    activity: [],
    ledger: {},
    flags: { completed: false, failed: false },
  };
  return { definition, state };
}

test("authored scenario player owns project, speed, tick, persistence, and terminal flow", () => {
  const { definition, state } = fixture();
  const events = [];
  let saves = 0;
  const player = createAuthoredScenarioPlayer(definition, state, {
    persist: saved => {
      assert.equal(saved, state);
      saves += 1;
    },
    onChange: event => events.push(event.type),
  });
  assert.equal(player.speed, 0);
  assert.deepEqual(player.tick(), { ok: false, reason: "Paused", daysAdvanced: 0, outcome: "active" });
  assert.equal(player.setSpeed(1), 1);
  assert.equal(player.startProject("pump").ok, true);
  assert.equal(player.tick().daysAdvanced, 1);
  assert.equal(player.view().activeProjects[0].progress, 50);
  const result = player.tick();
  assert.deepEqual(result, { ok: true, daysAdvanced: 1, outcome: "completed" });
  assert.equal(player.terminal, true);
  assert.equal(player.speed, 0);
  assert.equal(player.startProject("pump").reason, "Scenario ended");
  assert.equal(saves, 3);
  assert.deepEqual(events, ["speed", "project", "advance", "advance"]);
});

test("authored scenario player validates speed and advance duration", () => {
  const { definition, state } = fixture();
  const player = createAuthoredScenarioPlayer(definition, state);
  assert.throws(() => player.setSpeed(4), /Unsupported authored scenario speed/);
  assert.throws(() => player.advance(0), /positive integer/);
  state.flags.failed = true;
  assert.equal(player.setSpeed(2), 0);
  assert.equal(player.advance(1).reason, "Scenario ended");
});
