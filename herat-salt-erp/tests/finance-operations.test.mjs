import test from "node:test";
import assert from "node:assert/strict";
import { fakePool, fixture, loadSources, owner } from "./helpers/source-loader.mjs";

test("invoice settlement updates invoice, customer, cash ledger, and balanced journal atomically", async () => {
  const state = fixture();
  const pool = fakePool({
    respond: (sql) => {
      if (sql.includes("FROM invoices i") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "invoice-db-1", subtotal_amount: 100, paid_afn: 0, locked_usd_to_afn: 71.5, customer_id: "db-buyer", code: "CUS-HRT-0001", company_name: "Test Wholesaler", outstanding_afn: 100 }] };
      }
      return undefined;
    },
  });
  const sources = loadSources({ state, pool });
  const { runOperation } = sources.load("lib/operations-store.ts");

  const message = await runOperation(owner, { action: "invoice-payment", invoiceId: "INV-TEST-1", paymentAfn: 40, method: "CASH" });
  const store = sources.load("lib/server-store.ts").erpStore;

  assert.match(message, /40/);
  assert.equal(store.invoices[0].paidAfn, 40);
  assert.equal(store.invoices[0].status, "PARTIAL");
  assert.equal(store.customers[0].outstandingAfn, 60);
  assert.equal(store.financialLedger[0].amountAfnEquiv, 40);
  assert.equal(store.financialLedger[0].invoiceId, "invoice-db-1");
  assert.equal(store.journals[0].debitAccountCode, "1000");
  assert.equal(store.journals[0].creditAccountCode, "1200");
  assert.equal(store.journals[0].amountAfn, 40);
});

test("invoice settlement rejects overpayment without changing state", async () => {
  const state = fixture();
  const pool = fakePool({
    respond: (sql) => {
      if (sql.includes("FROM invoices i") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "invoice-db-1", subtotal_amount: 100, paid_afn: 90, locked_usd_to_afn: 71.5, customer_id: "db-buyer", code: "CUS-HRT-0001", company_name: "Test Wholesaler", outstanding_afn: 10 }] };
      }
      return undefined;
    },
  });
  const sources = loadSources({ state, pool });
  const { runOperation } = sources.load("lib/operations-store.ts");

  await assert.rejects(runOperation(owner, { action: "invoice-payment", invoiceId: "INV-TEST-1", paymentAfn: 20 }), /exceeds the remaining 10/);
  const store = sources.load("lib/server-store.ts").erpStore;
  assert.equal(store.invoices[0].paidAfn, 0);
  assert.equal(store.financialLedger.length, 0);
  assert.equal(store.journals.length, 0);
});

test("government payments and payroll advances appear in the cash ledger", async () => {
  for (const action of ["gov-pay", "advance"]) {
    const state = fixture();
    const pool = fakePool();
    const sources = loadSources({ state, pool });
    const { runOperation } = sources.load("lib/operations-store.ts");
    const body = action === "gov-pay"
      ? { action, obligationCode: "GOV-TEST-1", amountAfn: 100, paymentAccountCode: "1000" }
      : { action, employeeCode: "EMP-TEST-1" };

    await runOperation(owner, body);
    const store = sources.load("lib/server-store.ts").erpStore;

    assert.equal(store.financialLedger.length, 1);
    assert.equal(store.financialLedger[0].entryType, action === "gov-pay" ? "GOVERNMENT_PAYMENT" : "PAYROLL_ADVANCE");
  }
});

test("journal reversal swaps debit and credit accounts", async () => {
  const state = fixture();
  state.journals.push({ entryNumber: "JE-TEST-1", entryDate: "2026-11-30T12:00:00Z", memo: "Original", debitAccountCode: "1000", creditAccountCode: "4000", amountAfn: 25 });
  const sources = loadSources({ state, pool: fakePool() });
  const { runOperation } = sources.load("lib/operations-store.ts");

  await runOperation(owner, { action: "reverse-journal", entryNumber: "JE-TEST-1" });
  const store = sources.load("lib/server-store.ts").erpStore;

  assert.equal(store.journals[0].debitAccountCode, "4000");
  assert.equal(store.journals[0].creditAccountCode, "1000");
  assert.equal(store.journals[0].amountAfn, 25);
  assert.match(store.journals[0].memo, /Reversal of JE-TEST-1/);
});

test("credit notes reverse revenue and reduce customer outstanding without editing the invoice", async () => {
  const state = fixture();
  const pool = fakePool({
    respond: (sql) => {
      if (sql.includes("FROM invoices i") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "invoice-db-1", subtotal_amount: 100, paid_afn: 0, customer_id: "db-buyer", code: "CUS-HRT-0001", company_name: "Test Wholesaler", outstanding_afn: 100 }] };
      }
      return undefined;
    },
  });
  const sources = loadSources({ state, pool });
  const { runOperation } = sources.load("lib/operations-store.ts");

  await runOperation(owner, { action: "credit-note", invoiceId: "INV-TEST-1", amountAfn: 10, reason: "Damaged bags" });

  const store = sources.load("lib/server-store.ts").erpStore;
  assert.equal(store.invoices[0].totalAfn, 100);
  assert.equal(store.customers[0].outstandingAfn, 90);
  assert.equal(store.financialLedger[0].entryType, "CREDIT_NOTE");
  assert.equal(store.financialLedger[0].invoiceId, "invoice-db-1");
  assert.equal(store.journals[0].debitAccountCode, "4000");
  assert.equal(store.journals[0].creditAccountCode, "1200");
});

test("credit sales cannot exceed buyer limits or available stock", async () => {
  const state = fixture();
  state.customers[0].creditLimitAfn = 50;
  let sources = loadSources({ state, pool: fakePool() });
  let { runOperation } = sources.load("lib/operations-store.ts");
  await assert.rejects(
    runOperation(owner, { action: "sale", customerName: "Test Wholesaler", saltGrade: "INDUSTRIAL_RAW_ROCK", quantityMt: 1, unitPriceAfn: 100 }),
    /credit limit/
  );

  state.customers[0].creditLimitAfn = 0;
  sources = loadSources({ state, pool: fakePool() });
  ({ runOperation } = sources.load("lib/operations-store.ts"));
  await assert.rejects(
    runOperation(owner, { action: "sale", customerName: "Test Wholesaler", saltGrade: "INDUSTRIAL_RAW_ROCK", quantityMt: 200, unitPriceAfn: 100 }),
    /Insufficient INDUSTRIAL_RAW_ROCK stock/
  );
});

test("USD settlements preserve original currency, amount, and locked FX rate", async () => {
  const state = fixture();
  const pool = fakePool({
    respond: (sql) => {
      if (sql.includes("FROM invoices i") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "invoice-db-1", subtotal_amount: 100, paid_afn: 0, locked_usd_to_afn: 70, customer_id: "db-buyer", code: "CUS-HRT-0001", company_name: "Test Wholesaler", outstanding_afn: 100 }] };
      }
      return undefined;
    },
  });
  const sources = loadSources({ state, pool });
  const { runOperation } = sources.load("lib/operations-store.ts");

  await runOperation(owner, { action: "financial-entry", entry: { entryType: "RECEIVABLE_PAYMENT", invoiceId: "INV-TEST-1", amount: 1, currency: "USD", lockedUsdToAfn: 70, method: "CASH" } });

  const store = sources.load("lib/server-store.ts").erpStore;
  assert.equal(store.financialLedger[0].currency, "USD");
  assert.equal(store.financialLedger[0].amount, 1);
  assert.equal(store.financialLedger[0].amountAfnEquiv, 70);
  assert.equal(store.financialLedger[0].lockedUsdToAfn, 70);
  assert.equal(store.invoices[0].paidAfn, 70);
});
