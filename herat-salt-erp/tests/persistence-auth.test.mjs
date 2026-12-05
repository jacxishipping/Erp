import test from "node:test";
import assert from "node:assert/strict";
import { fakePool, fixture, loadSources, owner, ticket } from "./helpers/source-loader.mjs";

test("persisted operational records survive a server reload", () => {
  const state = fixture();
  state.weighbridgeTickets.push(ticket({ ticketNumber: "KNT-2026-001845" }));
  state.extractionLogs.push({ clientSyncId: "real-extraction" });
  state.hseIncidents.push({ clientSyncId: "real-hse" });

  const sources = loadSources({ state });
  const loaded = sources.load("lib/server-store.ts");

  assert.equal(loaded.erpStore.weighbridgeTickets.length, 1);
  assert.equal(loaded.erpStore.customers.length, 1);
  assert.equal(loaded.erpStore.extractionLogs.length, 1);
  assert.equal(loaded.erpStore.hseIncidents.length, 1);
});

test("request authentication uses the current active database identity and role", async () => {
  const calls = [];
  const pool = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      return {
        rows: [{ id: owner.id, email: owner.email, full_name: "Current Owner", role: "WEIGHBRIDGE_CLERK" }],
      };
    },
  };
  const sources = loadSources({
    mocks: {
      "@/lib/auth": {
        verifyJwt: () => ({ ...owner, sub: owner.id, fullName: "Stale Owner", role: "MINE_OWNER" }),
      },
      "@/lib/db": { getPgPool: () => pool },
    },
  });
  const { requireActor } = sources.load("lib/api-auth.ts");
  const request = new Request("http://localhost/api", { headers: { Authorization: "Bearer valid" } });

  const actor = await requireActor(request);

  assert.equal(actor.role, "WEIGHBRIDGE_CLERK");
  assert.equal(actor.name, "Current Owner");
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /is_active = TRUE/);
});

test("request authentication rejects removed users and reports database outages", async () => {
  for (const scenario of ["missing", "outage"]) {
    const pool = {
      query: async () => {
        if (scenario === "outage") throw new Error("offline");
        return { rows: [] };
      },
    };
    const sources = loadSources({
      mocks: {
        "@/lib/auth": {
          verifyJwt: () => ({ ...owner, sub: owner.id, fullName: owner.name, role: owner.role }),
        },
        "@/lib/db": { getPgPool: () => pool },
      },
    });
    const { requireActor } = sources.load("lib/api-auth.ts");
    const request = new Request("http://localhost/api", { headers: { Authorization: "Bearer valid" } });

    await assert.rejects(
      requireActor(request),
      (error) => error.status === (scenario === "missing" ? 401 : 503)
    );
  }
});

test("hydration refreshes on every request and never hides database failures", async () => {
  let attempts = 0;
  const sources = loadSources({
    pool: { query: async () => ({ rows: [] }) },
    mocks: {
      "@/lib/pg-mirror": {
        flushPgPush: async () => {},
        reconcileStore: async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("offline");
          return false;
        },
        schedulePgPush: () => {},
      },
    },
  });
  const { ensureStoreHydrated } = sources.load("lib/server-store.ts");

  await assert.rejects(ensureStoreHydrated(), /offline/);
  await ensureStoreHydrated();
  await ensureStoreHydrated();

  assert.equal(attempts, 3);
});

test("failed durable backup restore leaves the live store unchanged", async () => {
  const state = fixture();
  const originalCustomer = state.customers[0].companyName;
  const sources = loadSources({
    state,
    mocks: {
      "@/lib/pg-mirror": {
        reconcileStore: async () => false,
        schedulePgPush: () => {},
        restoreStoreSnapshotPg: async () => {
          throw new Error("restore failed");
        },
      },
    },
  });
  const { erpStore } = sources.load("lib/server-store.ts");
  const { restoreErpBackup } = sources.load("lib/backup-restore.ts");

  await assert.rejects(
    restoreErpBackup(owner, { customers: [{ ...state.customers[0], companyName: "Restored Buyer" }] }),
    /restore failed/
  );

  assert.equal(erpStore.customers[0].companyName, originalCustomer);
});

test("PostgreSQL backup restore rolls back the complete transaction on failure", async () => {
  const pool = fakePool({ failOn: /INSERT INTO customers/ });
  const sources = loadSources({ pool, realMirror: true });
  const { restoreStoreSnapshotPg } = sources.load("lib/pg-mirror.ts");

  await assert.rejects(restoreStoreSnapshotPg(fixture(), owner, true), /Injected database failure/);

  const statements = pool.calls.map((call) => call.sql);
  assert.ok(statements.includes("ROLLBACK"));
  assert.ok(!statements.includes("COMMIT"));
});

test("a complete exported backup requests transactional replacement", async () => {
  const state = fixture();
  let replace = false;
  const sources = loadSources({
    state,
    mocks: {
      "@/lib/pg-mirror": {
        reconcileStore: async () => false,
        schedulePgPush: () => {},
        flushPgPush: async () => {},
        restoreStoreSnapshotPg: async (_store, _actor, shouldReplace) => {
          replace = shouldReplace;
        },
      },
    },
  });
  const { restoreErpBackup } = sources.load("lib/backup-restore.ts");
  const keys = [
    "zones", "fleetAssets", "extractionLogs", "weighbridgeTickets", "warehouses", "warehouseStock",
    "inventoryTransfers", "processingBatches", "customers", "contracts", "invoices", "financialLedger",
    "mompRoyalties", "glAccounts", "journals", "supplierBills", "qcLabTests", "exportShipments",
    "consumables", "governmentObligations", "mineExpenses", "payrollRecords", "attendanceRecords",
    "ppeIssuances", "hseIncidents",
  ];
  const payload = Object.fromEntries(keys.map((key) => [key, state[key]]));

  const result = await restoreErpBackup(owner, payload);

  assert.equal(result.mode, "replace");
  assert.equal(replace, true);
});
