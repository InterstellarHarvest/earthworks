import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  futureAssetStateOptions,
  resolveFutureAsset,
  resolveFutureAssetBatch,
  validateFutureAssetManifest,
} from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));
const ownerAssignments = JSON.parse(
  readFileSync(`${ROOT}assets/data/owner-assignments.json`, "utf8"),
);
const approvedRegistry = JSON.parse(
  readFileSync(`${ROOT}review/penzilla-pack-catalog/approved-production-registry.json`, "utf8"),
);
const approvedSlotIds = new Set(approvedRegistry.records.map(record => record.slotId));

test("structural manifest preserves pending needs and non-runtime registration candidates", () => {
  assert.equal(manifest.status, "licensed-pack-source-selection-pending");
  assert.equal(manifest.runtimeIntegrated, false);
  assert.equal(manifest.version, 3);
  assert.equal("canvas" in manifest, false);
  assert.equal("anchor" in manifest, false);
  assert.equal(manifest.nativeContract.projection, "penzilla-512x292");
  assert.equal(manifest.integrationBoundary.productionShell, "scenarios/play/index.html");
  assert.equal(manifest.integrationBoundary.artworkStatus, "pending");
  assert.equal(manifest.integrationBoundary.legacyCorrectivePlacementRemoved, true);
  assert.deepEqual(validateFutureAssetManifest(manifest), []);
  assert.equal(manifest.families.length, 44);
  assert.equal(
    manifest.families.reduce((total, family) => total + Object.keys(family.assets).length, 0),
    160,
  );
  let generatedPendingCount = 0;
  for (const family of manifest.families) {
    assert.ok(
      ["licensed-pack-mapping-pending", "supplemental-baseline-ready"].includes(family.lifecycle),
      `${family.id} has unexpected transitional lifecycle ${family.lifecycle}`,
    );
    assert.equal(Object.keys(family.artworkStatus).length, Object.keys(family.assets).length);
    assert.equal("statePlacements" in family, false);
    assert.equal("placementReview" in family, false);
    for (const [state, asset] of Object.entries(family.assets)) {
      assert.match(asset, new RegExp(`^assets/sprites/buildings/${family.id}/`));
      const status = family.artworkStatus[state];
      assert.ok(
        ["pending", "ready-to-register"].includes(status),
        `${family.id}/${state} has unexpected transitional status ${status}`,
      );
      const fileExists = existsSync(`${ROOT}${asset}`);
      if (status === "ready-to-register") {
        assert.equal(
          fileExists,
          true,
          `${family.id}/${state} must contain its non-runtime registration candidate`,
        );
      } else if (fileExists) {
        const slotId = `structure.${family.id}.${state}`;
        const ownerSlot = ownerAssignments.slots[slotId];
        if (ownerSlot?.statusOverride === "marked-for-generation") {
          assert.deepEqual(ownerSlot.assignments, [], `${family.id}/${state} must await owner approval`);
          assert.equal(approvedSlotIds.has(slotId), false, `${family.id}/${state} must not be registered before approval`);
          continue;
        }
        assert.equal(ownerSlot?.statusOverride, null, `${family.id}/${state} must clear its generation mark`);
        assert.ok(ownerSlot.assignments.length >= 1, `${family.id}/${state} must be registered`);
        assert.ok(approvedSlotIds.has(slotId), `${family.id}/${state} must have approval evidence`);
        generatedPendingCount += 1;
      }
    }
  }
  const generatedPendingSlots = new Set(
    approvedRegistry.records
      .map(record => record.slotId)
      .filter(slotId => {
        if (!slotId.startsWith("structure.")) return false;
        const [, familyId, ...stateParts] = slotId.split(".");
        const family = manifest.families.find(item => item.id === familyId);
        return family?.artworkStatus[stateParts.join(".")] === "pending";
      }),
  );
  assert.equal(
    generatedPendingCount,
    generatedPendingSlots.size,
    "every approved generated structure output remains tracked before runtime integration",
  );
  const townHall = manifest.families.find(family => family.id === "town-hall");
  assert.equal("canvas" in townHall, false);
  assert.equal("anchor" in townHall, false);
});

test("resolver honors force, requested, candidate, alias, and fallback precedence", () => {
  const forced = resolveFutureAsset(manifest, "battery-storage", {
    forcedState: "FAULT",
    requestedState: "upgraded",
  });
  assert.equal(forced.state, "fault");
  assert.equal(forced.source, "forcedState");
  assert.equal(forced.artworkStatus, "pending");
  assert.equal(forced.canvas, null);
  assert.equal(forced.anchor, null);
  assert.equal("placement" in forced, false);
  assert.equal("placementReview" in forced, false);

  const requested = resolveFutureAsset(manifest, "battery-storage", {
    requestedState: "upgraded",
    candidateStates: ["fault"],
  });
  assert.equal(requested.state, "upgraded");
  assert.equal(requested.source, "requestedState");

  const candidate = resolveFutureAsset(manifest, "battery-storage", {
    requestedState: "not-a-state",
    candidateStates: ["offline", "fault"],
  });
  assert.equal(candidate.state, "fault");
  assert.equal(candidate.source, "candidateStates");

  const alias = resolveFutureAsset(manifest, "landfill", { requestedState: "default" });
  assert.equal(alias.state, "baseline-active");
  assert.equal(alias.fallbackUsed, false);

  const fallback = resolveFutureAsset(manifest, "landfill", { requestedState: "unknown" });
  assert.equal(fallback.state, "baseline-active");
  assert.equal(fallback.source, "familyFallback");
  assert.equal(fallback.fallbackUsed, true);

  const townHall = resolveFutureAsset(manifest, "town-hall");
  assert.equal(townHall.canvas, null);
  assert.equal(townHall.anchor, null);
});

test("forced state errors are visible while optional lookup can decline fallback", () => {
  assert.throws(
    () => resolveFutureAsset(manifest, "hotel", { forcedState: "burned" }),
    /Cannot force hotel/,
  );
  assert.throws(() => resolveFutureAsset(manifest, "not-a-family"), /Unknown asset family/);
  assert.equal(resolveFutureAsset(manifest, "not-a-family", { allowMissingFamily: true }), null);
  assert.equal(
    resolveFutureAsset(manifest, "hotel", { requestedState: "burned", allowFallback: false }),
    null,
  );
});

test("resolver exposes state options and resolves batches deterministically", () => {
  assert.deepEqual(
    futureAssetStateOptions(manifest, "stormwater-pump-station"),
    ["baseline", "offline", "upgraded"],
  );
  const result = resolveFutureAssetBatch(manifest, [
    { familyId: "stormwater-pump-station", requestedState: "offline" },
    { familyId: "detached-home-cottage", candidateStates: ["flood-damaged"] },
  ]);
  assert.deepEqual(result.map(item => [item.familyId, item.state]), [
    ["stormwater-pump-station", "offline"],
    ["detached-home-cottage", "flood-damaged"],
  ]);
});
