import test from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/data.js";
import { advanceDay, runTest, setPlantMode, startProject } from "../src/simulation.js";

test("daily ticks advance the calendar and finances", () => {
  const state = initialState();
  const funds = state.funds;
  advanceDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.date, "2032-03-02");
  assert.equal(state.funds, funds + state.ledger.net);
});

test("evidence unlocks the three source-control projects", () => {
  const state = initialState();
  assert.equal(startProject(state, "scrubber").ok, false);
  runTest(state, "air");
  runTest(state, "water");
  runTest(state, "farm");
  assert.equal(startProject(state, "scrubber").ok, true);
  assert.equal(startProject(state, "cooling").ok, true);
  assert.equal(startProject(state, "precisionFarm").ok, true);
});

test("a balanced recovery plan can complete Riverbend", () => {
  const state = initialState();
  runTest(state, "air");
  runTest(state, "water");
  runTest(state, "farm");
  startProject(state, "scrubber");
  startProject(state, "cooling");
  startProject(state, "precisionFarm");
  startProject(state, "wetlandRestoration");
  for (let day = 0; day < 260 && !state.flags.completed; day += 1) {
    advanceDay(state);
  }
  assert.equal(state.flags.completed, true);
  assert.ok(state.metrics.air >= 70);
  assert.ok(state.metrics.river >= 65);
  assert.ok(state.metrics.nutrients <= 28);
});

test("an extended plant shutdown exceeds the intertie limit", () => {
  const state = initialState();
  setPlantMode(state, "offline");
  for (let day = 0; day < 14; day += 1) advanceDay(state);
  assert.equal(state.flags.failed, true);
  assert.ok(state.metrics.reliability < 70);
});
