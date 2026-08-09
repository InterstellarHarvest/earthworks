import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { acquireLocalStorage } from "../src/browser-storage.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("local storage acquisition returns an available storage object", () => {
  const storage = { getItem() {}, setItem() {}, removeItem() {} };
  assert.deepEqual(acquireLocalStorage({ localStorage: storage }), {
    available: true,
    storage,
    error: null,
  });
});

test("local storage acquisition contains a denied property getter", () => {
  const scope = {};
  Object.defineProperty(scope, "localStorage", {
    get() {
      throw new DOMException("Blocked by browser privacy settings", "SecurityError");
    },
  });
  assert.deepEqual(acquireLocalStorage(scope), {
    available: false,
    storage: null,
    error: "Blocked by browser privacy settings",
  });
});

test("production scenario pages acquire storage before session inspection", () => {
  const library = readFileSync(`${ROOT}scenarios/index.html`, "utf8");
  const player = readFileSync(`${ROOT}scenarios/play/index.html`, "utf8");

  assert.match(library, /acquireLocalStorage\(window\)/);
  assert.match(library, /inspectAuthoredScenarioSession\(storageAccess\.storage,id\)/);
  assert.doesNotMatch(library, /inspectAuthoredScenarioSession\(localStorage/);

  assert.match(player, /const localStore=storageAccess\.storage/);
  assert.match(player, /inspectAuthoredScenarioSession\(localStore,selected\)/);
  assert.match(player, /\["empty","unavailable"\]\.includes\(restoration\.status\)/);
  assert.doesNotMatch(player, /inspectAuthoredScenarioSession\(localStorage/);
});
