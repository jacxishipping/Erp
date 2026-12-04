import test from "node:test";
import assert from "node:assert/strict";
import { loadSources } from "./helpers/source-loader.mjs";

function makeFixtureState() {
  return {
    usdToAfn: 71.5,
    zones: [
      {
        id: "zone-1",
        code: "GHR-PIT-01",
        region: "Ghoryan",
        nameEn: "North Pit",
        nameFa: "گودال شمال",
        namePs: "شمالي کنده",
        zoneType: "PIT",
        gpsCoords: "34.34, 61.49",
        estimatedReservesMt: 400000,
        dailyTargetMt: 180,
        todayExtractedMt: 120,
        isActive: true,
      },
    ],
    fleetAssets: [
      {
        id: "flt-01",
        assetCode: "EXC-01",
        name: "CAT Excavator",
        category: "EXCAVATOR",
        engineHours: 4500,
        nextServiceHours: 5000,
        status: "OPERATIONAL",
        lastServiceDate: "2026-10-01",
        downtimeHoursMonth: 2,
      },
    ],
    extractionLogs: [
      {
        id: "ext-01",
        clientSyncId: "c1010000-0000-4000-8000-000000000101",
        zoneCode: "GHR-PIT-01",
        shiftCode: "SHIFT_A_DAY",
        logDate: "2026-11-18",
        method: "ROCK_BLASTING_CUTTING",
        rawTonnageMt: 120,
        crewLeadName: "Eng. Ahmad",
        fuelUsedL: 340,
        engineHoursDelta: 8,
        moisturePct: 1.5,
        offlineCreatedAt: "2026-11-18T08:00:00Z",
        syncState: "SYNCED",
      },
    ],
    weighbridgeTickets: [
      {
        id: "tkt-01",
        clientSyncId: "d2010000-0000-4000-8000-000000000201",
        ticketNumber: "KNT-2026-0001",
        direction: "OUTBOUND_DISPATCH",
        truckPlate: "HRT-1234",
        driverName: "Karim",
        driverTazkira: "1400-123",
        counterpartyName: "Herat Salt Buyer",
        saltGrade: "INDUSTRIAL_RAW_ROCK",
        destinationType: "HERAT_LOCAL",
        destinationDetail: "Herat City",
        zoneCode: "GHR-PIT-01",
        grossWeightKg: 35000,
        tareWeightKg: 10000,
        netWeightKg: 25000,
        unitPriceAfnPerMt: 3500,
        lockedUsdToAfn: 71.5,
        paymentMethod: "CASH",
        status: "ACTIVE",
        weighOutAt: "2026-11-18T10:00:00Z",
        qrPayloadHash: "ABC",
        syncState: "SYNCED",
      },
    ],
    warehouses: [
      {
        id: "wh-01",
        code: "WH-GHR-SITE",
        nameEn: "Ghoryan Site",
        nameFa: "ساحه غوریان",
        namePs: "د غوریان ساحه",
        locationType: "ON_SITE_STOCKPILE",
        capacityMt: 5000,
      },
    ],
    warehouseStock: [
      {
        warehouseId: "wh-01",
        warehouseCode: "WH-GHR-SITE",
        saltGrade: "INDUSTRIAL_RAW_ROCK",
        quantityMt: 950,
      },
    ],
    processingBatches: [],
    inventoryTransfers: [],
    customers: [
      {
        id: "cus-01",
        code: "CUS-01",
        companyName: "Herat Salt Buyer",
        customerType: "WHOLESALER",
        phone: "0799000000",
        preferredCurrency: "AFN",
        creditLimitAfn: 500000,
        outstandingAfn: 100000,
      },
    ],
    contracts: [],
    invoices: [],
    financialLedger: [],
    mompRoyalties: [],
    mineExpenses: [
      {
        expenseCode: "EXP-2026-001",
        category: "DIESEL_GENERATOR",
        description: "Fuel refill",
        payee: "Herat Fuel Co",
        amountAfn: 45000,
        paymentAccountCode: "1000",
        receiptRef: "RCP-1",
        recordedAt: "2026-11-18T09:00:00Z",
      },
    ],
    glAccounts: [],
    journals: [],
    supplierBills: [],
    qcLabTests: [],
    exportShipments: [],
    consumables: [],
    governmentObligations: [],
    payrollRecords: [
      {
        id: "emp-01",
        employeeCode: "EMP-01",
        fullName: "Nazar",
        tazkiraNo: "1400-555",
        roleTitle: "Pit Operator",
        daysWorked: 20,
        dailyWageAfn: 800,
        tonBonusAfn: 1500,
        overtimeAfn: 500,
        advancesDeductionAfn: 1000,
        salaryStatus: "UNPAID",
        netPayableAfn: 17000,
      },
    ],
    attendanceRecords: [],
    ppeIssuances: [],
    hseIncidents: [],
    operators: [
      {
        email: "owner@heratsalt.af",
        fullName: "Mine Owner",
        role: "MINE_OWNER",
        isActive: true,
        phone: "0790000001",
      },
      {
        email: "clerk@heratsalt.af",
        fullName: "Weighbridge Clerk",
        role: "WEIGHBRIDGE_CLERK",
        isActive: true,
        phone: "0790000002",
      },
    ],
    auditLogs: [
      {
        id: "aud-01",
        action: "CREATE",
        tableName: "weighbridge_tickets",
        recordRef: "KNT-2026-0001",
        actorName: "Owner",
        actorRole: "MINE_OWNER",
        summary: "Initial ticket",
        createdAt: "2026-11-18T10:00:00Z",
      },
    ],
  };
}

function loadAdminModules(state) {
  let persistedCount = 0;
  const sources = loadSources({
    state,
    mocks: {
      "@/lib/db": { getPgPool: () => null },
      "@/lib/server-store": {
        erpStore: state,
        persistErpStore: () => {
          persistedCount += 1;
        },
        generateQrHash: () => "HASH",
      },
    },
  });
  return {
    schema: sources.load("lib/admin-schema.ts"),
    records: sources.load("lib/admin-records.ts"),
    backup: sources.load("lib/backup-restore.ts"),
    getPersistedCount: () => persistedCount,
  };
}

const OWNER = {
  id: "usr-owner",
  email: "owner@heratsalt.af",
  name: "Mine Owner",
  role: "MINE_OWNER",
};

const CLERK = {
  id: "usr-clerk",
  email: "clerk@heratsalt.af",
  name: "Clerk",
  role: "WEIGHBRIDGE_CLERK",
};

test("admin schema defines all 27 collections and computes single & composite keys", () => {
  const { schema } = loadAdminModules(makeFixtureState());
  assert.equal(schema.ADMIN_ENTITY_LIST.length, 27);
  for (const entity of schema.ADMIN_ENTITY_LIST) {
    assert.ok(schema.ADMIN_ENTITY_SPECS[entity], `Missing spec for ${entity}`);
    assert.ok(schema.ADMIN_ENTITY_SPECS[entity].fields.length > 0);
  }
  assert.equal(
    schema.getAdminRecordKey("warehouseStock", {
      warehouseCode: "WH-GHR-SITE",
      saltGrade: "INDUSTRIAL_RAW_ROCK",
    }),
    "WH-GHR-SITE::INDUSTRIAL_RAW_ROCK"
  );
});

test("non-owner roles are rejected on both admin update and admin delete", async () => {
  const state = makeFixtureState();
  const { records } = loadAdminModules(state);

  await assert.rejects(
    records.updateAdminRecord(CLERK, "mineExpenses", "EXP-2026-001", { amountAfn: 1 }),
    /Mine Owner/
  );
  await assert.rejects(
    records.deleteAdminRecord(CLERK, "mineExpenses", "EXP-2026-001"),
    /Mine Owner/
  );
  assert.equal(state.mineExpenses.length, 1);
});

test("unknown entity names are rejected", async () => {
  const { records } = loadAdminModules(makeFixtureState());
  await assert.rejects(
    records.updateAdminRecord(OWNER, "nonExistentTable", "1", {}),
    /Unknown entity collection/
  );
  await assert.rejects(
    records.deleteAdminRecord(OWNER, "nonExistentTable", "1"),
    /Unknown entity collection/
  );
});

test("Mine Owner can edit and cascade-delete quarry zones with linked extraction logs", async () => {
  const state = makeFixtureState();
  const { records, getPersistedCount } = loadAdminModules(state);

  await records.updateAdminRecord(OWNER, "zones", "GHR-PIT-01", {
    nameEn: "Renamed North Pit",
    dailyTargetMt: 250,
    isActive: false,
  });
  assert.equal(state.zones[0].nameEn, "Renamed North Pit");
  assert.equal(state.zones[0].dailyTargetMt, 250);
  assert.equal(state.zones[0].isActive, false);

  await records.deleteAdminRecord(OWNER, "zones", "GHR-PIT-01");
  assert.equal(state.zones.length, 0);
  assert.equal(state.extractionLogs.length, 0);
  assert.ok(getPersistedCount() >= 2);
});

test("Mine Owner can edit weighbridge tickets (recalculating net weight) and delete them", async () => {
  const state = makeFixtureState();
  const { records } = loadAdminModules(state);

  await records.updateAdminRecord(OWNER, "weighbridgeTickets", "tkt-01", {
    grossWeightKg: 40000,
    tareWeightKg: 12000,
    counterpartyName: "Updated Buyer",
  });
  assert.equal(state.weighbridgeTickets[0].netWeightKg, 28000);
  assert.equal(state.weighbridgeTickets[0].counterpartyName, "Updated Buyer");

  await records.deleteAdminRecord(OWNER, "weighbridgeTickets", "tkt-01");
  assert.equal(state.weighbridgeTickets.length, 0);
});

test("Mine Owner can edit and delete composite-key warehouseStock, payroll, expenses, and audit logs", async () => {
  const state = makeFixtureState();
  const { records } = loadAdminModules(state);

  await records.updateAdminRecord(OWNER, "warehouseStock", "WH-GHR-SITE::INDUSTRIAL_RAW_ROCK", {
    quantityMt: 1250,
  });
  assert.equal(state.warehouseStock[0].quantityMt, 1250);
  await records.deleteAdminRecord(OWNER, "warehouseStock", "WH-GHR-SITE::INDUSTRIAL_RAW_ROCK");
  assert.equal(state.warehouseStock.length, 0);

  await records.updateAdminRecord(OWNER, "payrollRecords", "EMP-01", {
    daysWorked: 25,
    dailyWageAfn: 1000,
    tonBonusAfn: 2000,
    overtimeAfn: 0,
    advancesDeductionAfn: 1000,
    salaryStatus: "UNPAID",
  });
  assert.equal(state.payrollRecords[0].netPayableAfn, 26000);
  await records.deleteAdminRecord(OWNER, "payrollRecords", "EMP-01");
  assert.equal(state.payrollRecords.length, 0);

  await records.updateAdminRecord(OWNER, "mineExpenses", "EXP-2026-001", {
    amountAfn: 52000,
  });
  assert.equal(state.mineExpenses[0].amountAfn, 52000);
  await records.deleteAdminRecord(OWNER, "mineExpenses", "EXP-2026-001");
  assert.equal(state.mineExpenses.length, 0);

  await records.deleteAdminRecord(OWNER, "auditLogs", "aud-01");
  assert.ok(!state.auditLogs.some((a) => a.id === "aud-01"));
});

test("Mine Owner cannot self-delete own operator account but can delete other operators", async () => {
  const state = makeFixtureState();
  const { records } = loadAdminModules(state);

  await assert.rejects(
    records.deleteAdminRecord(OWNER, "operators", "owner@heratsalt.af"),
    /currently signed-in admin/i
  );

  await records.deleteAdminRecord(OWNER, "operators", "clerk@heratsalt.af");
  assert.equal(state.operators.length, 1);
  assert.equal(state.operators[0].email, "owner@heratsalt.af");
});

test("JSON backup restore enforces RBAC, validates structure, restores collections, and preserves Mine Owner operator", async () => {
  const state = makeFixtureState();
  const { backup, getPersistedCount } = loadAdminModules(state);

  await assert.rejects(
    backup.restoreErpBackup(CLERK, { zones: [] }),
    /Mine Owner/
  );

  await assert.rejects(
    backup.restoreErpBackup(OWNER, { invalidField: "noop" }),
    /recognizable ERP data collections/
  );

  await assert.rejects(
    backup.restoreErpBackup(OWNER, { zones: "not-an-array" }),
    /'zones' must be an array/
  );

  const res = await backup.restoreErpBackup(OWNER, {
    usdToAfn: 74.25,
    zones: [
      {
        id: "zone-khs",
        code: "KHS-PAN-01",
        region: "Kuhsan",
        nameEn: "Kuhsan Solar Pan",
        nameFa: "حوض کوهسان",
        namePs: "د کوهسان حوض",
        zoneType: "BRINE_PAN",
        gpsCoords: "34.65, 61.19",
        estimatedReservesMt: 200000,
        dailyTargetMt: 100,
        todayExtractedMt: 85,
        isActive: true,
      },
    ],
    tickets: [
      {
        id: "tkt-restored",
        ticketNumber: "KNT-2026-9999",
        truckPlate: "HRT-9999",
        grossWeightKg: 30000,
        tareWeightKg: 10000,
        netWeightKg: 20000,
      },
    ],
    operators: [
      {
        email: "finance@heratsalt.af",
        fullName: "Finance Officer",
        role: "FINANCE_OFFICER",
        isActive: true,
        phone: "0790000009",
      },
    ],
  });

  assert.equal(res.restoredCollections, 2);
  assert.equal(res.totalRecords, 2);
  assert.equal(state.usdToAfn, 74.25);
  assert.equal(state.zones.length, 1);
  assert.equal(state.zones[0].code, "KHS-PAN-01");
  assert.equal(state.weighbridgeTickets.length, 1);
  assert.equal(state.weighbridgeTickets[0].ticketNumber, "KNT-2026-9999");
  assert.ok(state.operators.some((op) => op.email === "owner@heratsalt.af" && op.role === "MINE_OWNER"));
  assert.ok(state.auditLogs.some((log) => log.action === "ADMIN_RESTORE_BACKUP"));
  assert.ok(getPersistedCount() >= 1);
});
