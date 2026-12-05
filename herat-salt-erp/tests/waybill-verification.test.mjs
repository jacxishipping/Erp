import test from "node:test";
import assert from "node:assert/strict";
import { loadSources, ticket } from "./helpers/source-loader.mjs";

const { assessWaybillVerification } = loadSources().load("lib/waybill-verification.ts");
const seal = "A".repeat(64);
const record = ticket({ netWeightKg: 23000, qrPayloadHash: seal });

function payload(overrides = {}) {
  return JSON.stringify({
    tkt: record.ticketNumber,
    plate: record.truckPlate,
    netKg: record.netWeightKg,
    hash: seal,
    ...overrides,
  });
}

test("manual ticket lookup never claims cryptographic verification", () => {
  const result = assessWaybillVerification(record.ticketNumber, [record]);
  assert.equal(result.status, "LOOKUP");
  assert.equal(result.sealVerified, false);
});

test("a complete exact HMAC payload is verified", () => {
  const result = assessWaybillVerification(payload(), [record]);
  assert.equal(result.status, "VERIFIED");
  assert.equal(result.sealVerified, true);
});

test("changed weight, plate, or seal is tampered", () => {
  for (const changed of [{ netKg: 1 }, { plate: "CHANGED" }, { hash: "B".repeat(64) }]) {
    assert.equal(assessWaybillVerification(payload(changed), [record]).status, "TAMPERED");
  }
});

test("offline payloads remain pending rather than verified", () => {
  const offline = { ...record, qrPayloadHash: "OFFLINE-ABC123" };
  const result = assessWaybillVerification(payload({ hash: offline.qrPayloadHash }), [offline]);
  assert.equal(result.status, "PENDING");
  assert.equal(result.sealVerified, false);
});
