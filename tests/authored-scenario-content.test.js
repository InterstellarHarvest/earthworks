import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCENARIO_IDS = [
  "cedar-junction",
  "delta-reach",
  "harbor-loop",
  "pine-hollow",
  "prairie-fork",
  "sunstone-heights",
  "tidewater-bay",
];

const documents = SCENARIO_IDS.map(id => JSON.parse(
  readFileSync(`${ROOT}assets/scenarios/contracts/${id}-authoring.json`, "utf8"),
));

test("authored goal labels state inclusive thresholds accurately and consistently", () => {
  for (const document of documents) {
    for (const goal of document.brief.goals) {
      assert.match(goal.label, new RegExp(`${goal.target}%`), `${document.id}:${goal.id}`);
      if (goal.direction === "maximum") {
        assert.match(goal.label, /^Keep .+ at or below \d+%$/, `${document.id}:${goal.id}`);
      } else {
        assert.match(goal.label, /^Reach at least \d+% .+$/, `${document.id}:${goal.id}`);
      }
    }
  }
});

test("authored names and descriptions are complete player-facing copy", () => {
  const implementationJargon = /\b(?:overburdened|design throughput|operating reserve|post-flood drinking-water resilience|coastal receiving water|heat-safe|public-health|backup-power|fixed-income|hazmat|water-grid)\b/i;

  for (const document of documents) {
    assert.ok(document.name.trim(), `${document.id}: scenario name`);
    assert.match(document.brief.headline, /\.$/, `${document.id}: headline`);

    for (const item of [...document.objects, ...document.regions]) {
      assert.ok(item.name.trim(), `${document.id}:${item.id}: name`);
      assert.match(item.description, /\.$/, `${document.id}:${item.id}: description`);
      assert.doesNotMatch(item.description, implementationJargon, `${document.id}:${item.id}`);
    }
  }
});
