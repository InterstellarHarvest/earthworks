import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const readJson = path => JSON.parse(readFileSync(path, "utf8"));
const provenance = readJson("assets/data/production-art-provenance.json");
const owners = readJson("assets/data/owner-assignments.json");

const sameAssignment = (assignment, record) => (
  assignment.sourceType === "generated"
  && assignment.sourcePath === record.productionPath
  && (assignment.visualVariantId || "default") === record.visualVariantId
  && (assignment.direction || null) === (record.direction || null)
  && (assignment.assetRole || "primary") === record.assetRole
);

test("durable production-art provenance covers every promoted generated sprite", () => {
  assert.equal(provenance.schemaVersion, 1);
  assert.equal(provenance.kind, "earthworks-production-art-provenance");
  assert.equal(provenance.runtimeEnabled, false);
  assert.equal(provenance.records.length, 261);
  assert.equal(new Set(provenance.records.map(record => record.productionPath)).size, 261);

  for (const record of provenance.records) {
    assert.equal(record.approved, true, record.slotId);
    assert.equal(record.approvalSource, "assets/data/production-art-provenance.json");
    assert.match(record.productionPath, /^assets\/sprites\//);
    assert.equal(record.canvas.length, 2, record.productionPath);
    assert.equal(record.anchor.length, 2, record.productionPath);
    assert.equal(record.offset.length, 2, record.productionPath);

    const bytes = readFileSync(record.productionPath);
    assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", record.productionPath);
    assert.deepEqual(
      [bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
      record.canvas,
      record.productionPath,
    );
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      record.sha256,
      record.productionPath,
    );

    const owner = owners.slots[record.slotId];
    assert.ok(owner, record.slotId);
    assert.ok(owner.assignments.some(item => sameAssignment(item, record)), record.productionPath);
  }
});

test("canonical assignments no longer depend on disposable art review files", () => {
  assert.doesNotMatch(JSON.stringify(owners), /review\/art-production/);
});
