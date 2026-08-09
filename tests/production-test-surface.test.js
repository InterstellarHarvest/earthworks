import test from "node:test";
import assert from "node:assert/strict";
import {
  PRODUCTION_TEST_FILES,
  validateProductionTestSurface,
} from "../scripts/verify-production-test-surface.mjs";

test("public production tests are self-contained outside local review and staging trees", () => {
  const report = validateProductionTestSurface();
  assert.equal(report.files, PRODUCTION_TEST_FILES.length);
  assert.ok(report.files >= 30);
  assert.equal(report.localReviewDependencies, 0);
  assert.equal(report.localStagingDependencies, 0);
});
