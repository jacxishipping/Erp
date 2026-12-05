import { randomUUID } from "crypto";
import type { PoolClient } from "pg";
import { StoreActor } from "@/lib/actor";
import { getPgPool } from "@/lib/db";
import { erpStore, persistErpStore } from "@/lib/server-store";
import {
  ConsumableItem,
  CustomerAccount,
  ExportShipment,
  FinancialEntry,
  GovernmentObligation,
  JournalRecord,
  InvoiceRecord,
  MineExpense,
  QcLabTest,
  SaltGrade,
  SupplierBill,
} from "@/types/erp";

const CHART: Array<[string, string, string]> = [
  ["1000", "Herat Cash Desk (AFN)", "ASSET"],
  ["1010", "Azizi / AIB Corporate Bank", "ASSET"],
  ["1020", "Hawala Saraf Clearing", "ASSET"],
  ["1200", "Accounts Receivable (Buyers)", "ASSET"],
  ["1300", "Salt Stockpile & Inventory", "ASSET"],
  ["2000", "Accounts Payable (Suppliers)", "LIABILITY"],
  ["2100", "MoMP Royalty Payable", "LIABILITY"],
  ["2200", "Workforce Payroll Payable", "LIABILITY"],
  ["3000", "Owner Capital & Equity", "EQUITY"],
  ["4000", "Salt Sales Revenue", "REVENUE"],
  ["5000", "Extraction & Diesel COGS", "EXPENSE"],
  ["5100", "Processing, Iodine & Bags", "EXPENSE"],
  ["5200", "MoMP Royalty & Freight Exp.", "EXPENSE"],
];

const GRADES = new Set<SaltGrade>([
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
]);

const CUSTOMER_TYPES = new Set(["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"]);

let operationQueue: Promise<void> = Promise.resolve();

export function runOperation(actor: StoreActor, body: Record<string, unknown>): Promise<string> {
  const result = operationQueue.then(() => executeOperation(actor, body));
  operationQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function executeOperation(actor: StoreActor, body: Record<string, unknown>): Promise<string> {
  const pool = getPgPool();
  if (!pool) throw new Error("Database is not connected.");
  const client = await pool.connect();
  const storeSnapshot = structuredClone(erpStore);

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(784512343)");
    const userId = await actorUserId(client, actor);
    await ensureChart(client);
    const action = String(body.action || "");
    const rawOperationId = String(body.operationId || body.clientSyncId || "");
    const operationId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawOperationId)
      ? rawOperationId.toLowerCase()
      : randomUUID();
    const existing = await client.query(
      "SELECT action, result FROM erp_operations WHERE operation_id = $1",
      [operationId]
    );
    if (existing.rows[0]) {
      const prior = existing.rows[0];
      if (String(prior.action) !== action) {
        throw new Error("This operation ID was already used for a different action.");
      }
      await client.query("COMMIT");
      return String(prior.result);
    }
    body.operationId = operationId;
    const needsUser = !["customer", "contract", "qc", "export", "consumable", "gov", "labor"].includes(action);
    if (needsUser && !userId) throw new Error("The signed-in operator is not in the database.");

    let message: string | undefined;
    if (action === "sale") message = await createSale(client, userId, body);
    else if (action === "customer") message = await addCustomer(client, body);
    else if (action === "contract") message = await addContract(client, body);
    else if (action === "qc") message = await logQc(client, actor, body);
    else if (action === "export") message = await createExport(client, body);
    else if (action === "export-advance") message = await advanceExport(client, userId, body);
    else if (action === "consumable") message = await addConsumable(client, body);
    else if (action === "consumable-adjust") message = await adjustConsumable(client, userId, body);
    else if (action === "expense") message = await recordExpense(client, userId, body);
    else if (action === "bill") message = await addBill(client, userId, body);
    else if (action === "pay-bill") message = await payBill(client, userId, body);
    else if (action === "journal") message = await postJournalAction(client, userId, body);
    else if (action === "gov") message = await addGov(client, userId, body);
    else if (action === "gov-pay") message = await payGov(client, userId, body);
    else if (action === "labor") message = await addLabor(client, userId, body);
    else if (action === "advance") message = await laborAdvance(client, userId, body);
    else if (action === "pay-salary") message = await paySalary(client, userId, body);
    else if (action === "pay-all") message = await payAll(client, userId);
    else if (action === "invoice-payment") message = await receiveInvoicePayment(client, userId, body);
    else if (action === "financial-entry") message = await postFinancialEntry(client, userId, body);
    else if (action === "royalty-status") message = await updateRoyaltyStatus(client, userId, body);
    else if (action === "reverse-journal") message = await reverseJournal(client, userId, body);
    else if (action === "credit-note") message = await issueCreditNote(client, userId, body);
    else throw new Error("Unknown operation.");

    if (message === undefined) throw new Error("Unknown operation.");
    await client.query(
      `INSERT INTO erp_operations (operation_id, action, result, recorded_by)
       VALUES ($1,$2,$3,$4::uuid)
       ON CONFLICT (operation_id) DO NOTHING`,
      [operationId, action, message, userId]
    );
    await client.query("COMMIT");
    persistErpStore(false);
    return message;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    Object.assign(erpStore, storeSnapshot);
    throw explain(err);
  } finally {
    client.release();
  }
}

async function issueCreditNote(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const invoiceId = text(body.invoiceId || body.invoiceNumber);
  const amount = positive(body.amountAfn, "Credit note amount");
  const reason = text(body.reason);
  const result = await pool.query(
    `SELECT i.id, i.subtotal_amount, i.paid_afn, c.id AS customer_id, c.code, c.company_name, c.outstanding_afn,
            p.method AS payment_method
     FROM invoices i JOIN customers c ON c.id = i.customer_id
     LEFT JOIN LATERAL (
       SELECT method FROM financial_ledger
       WHERE invoice_id = i.id AND entry_type = 'RECEIVABLE_PAYMENT'
       ORDER BY recorded_at DESC LIMIT 1
     ) p ON TRUE
     WHERE i.invoice_number = $1 OR i.id::text = $1
     FOR UPDATE`,
    [invoiceId]
  );
  const row = result.rows[0];
  if (!row) throw new Error("Invoice not found.");
  const credits = await pool.query(
    "SELECT COALESCE(SUM(amount_afn_equiv), 0) AS total FROM financial_ledger WHERE invoice_id = $1 AND entry_type = 'CREDIT_NOTE'",
    [row.id]
  );
  const previousCredits = numberOf(credits.rows[0]?.total);
  if (previousCredits + amount > numberOf(row.subtotal_amount)) {
    throw new Error("Credit notes cannot exceed the original invoice total.");
  }
  const fullyPaid = numberOf(row.paid_afn) >= numberOf(row.subtotal_amount);
  const openReceivable = Math.max(0, numberOf(row.subtotal_amount) - numberOf(row.paid_afn));
  if (!fullyPaid && amount > openReceivable) {
    throw new Error("Credit note exceeds the open receivable on this invoice.");
  }
  const nextOutstanding = fullyPaid ? numberOf(row.outstanding_afn) : Math.max(0, Math.round((numberOf(row.outstanding_afn) - amount) * 100) / 100);
  const creditMethod = (["CASH", "BANK_TRANSFER", "HAWALA"].includes(String(body.method))
    ? String(body.method)
    : String(row.payment_method || "CASH")) as FinancialEntry["method"];
  const creditAccount = creditMethod === "CASH" ? "1000" : creditMethod === "BANK_TRANSFER" ? "1010" : "1020";
  const fullyCredited = previousCredits + amount >= numberOf(row.subtotal_amount) - 0.01;
  await pool.query("UPDATE customers SET outstanding_afn = $2 WHERE id = $1", [row.customer_id, nextOutstanding]);
  if (fullyCredited) {
    await pool.query("UPDATE invoices SET status = 'CREDITED' WHERE id = $1", [row.id]);
    const invoice = erpStore.invoices.find((item) => item.id === invoiceId || item.invoiceNumber === invoiceId);
    if (invoice) invoice.status = "CREDITED";
  }
  await postJournal(pool, userId, "4000", fullyPaid ? creditAccount : "1200", amount, `Credit note for ${invoiceId}: ${reason}`);
  await ledger(pool, userId, {
    entryType: "CREDIT_NOTE",
    counterparty: String(row.company_name),
    amount,
    method: creditMethod,
    reference: reason,
    invoiceId: String(row.id),
    clientSyncId: String(body.operationId),
  });
  const customer = erpStore.customers.find((item) => item.code === String(row.code));
  if (customer) customer.outstandingAfn = nextOutstanding;
  return `Issued ${amount} AFN credit note for ${invoiceId}.`;
}

function paymentMethod(body: Record<string, unknown>): { method: FinancialEntry["method"]; account: string; reference: string } {
  const method = String(body.method || "CASH") as FinancialEntry["method"];
  if (!["CASH", "BANK_TRANSFER", "HAWALA"].includes(method)) throw new Error("Choose a valid payment method.");
  const account = method === "CASH" ? "1000" : method === "BANK_TRANSFER" ? "1010" : "1020";
  const reference = String(body.reference || body.hawalaCode || body.bankRef || body.paymentRef || "").trim();
  if (method !== "CASH" && !reference) throw new Error(`${method === "HAWALA" ? "Hawala" : "Bank"} reference is required.`);
  return { method, account, reference };
}

async function receiveInvoicePayment(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const requestedInvoiceId = String(body.invoiceId || body.invoiceNumber || "").trim();
  const amount = positive(body.paymentAfn ?? body.amountAfn, "Payment");
  const { method, account, reference } = paymentMethod(body);
  const result = await pool.query(
    `SELECT i.id, i.invoice_number, i.subtotal_amount, i.paid_afn, i.locked_usd_to_afn,
            c.id AS customer_id, c.code, c.company_name, c.outstanding_afn
     FROM invoices i JOIN customers c ON c.id = i.customer_id
     WHERE ${requestedInvoiceId ? "(i.invoice_number = $1 OR i.id::text = $1)" : "lower(c.company_name) = lower($1) AND i.paid_afn < i.subtotal_amount"}
     FOR UPDATE`,
    [requestedInvoiceId || text(body.counterparty)]
  );
  const invoices = result.rows;
  if (invoices.length === 0) throw new Error(requestedInvoiceId ? "Invoice not found." : "No open invoice was found for that customer.");
  const openTotal = invoices.reduce((sum, row) => sum + Math.max(0, numberOf(row.subtotal_amount) - numberOf(row.paid_afn)), 0);
  if (amount > openTotal) throw new Error(`Payment exceeds the customer's open receivable of ${openTotal} AFN.`);
  let remainingPayment = amount;
  const allocations: Array<{ row: Record<string, unknown>; amount: number; nextPaid: number; status: string }> = [];
  for (const row of invoices) {
    if (remainingPayment <= 0) break;
    const total = numberOf(row.subtotal_amount);
    const allocation = Math.min(remainingPayment, Math.max(0, total - numberOf(row.paid_afn)));
    if (allocation <= 0) continue;
    const nextPaid = Math.round((numberOf(row.paid_afn) + allocation) * 100) / 100;
    allocations.push({ row, amount: allocation, nextPaid, status: nextPaid >= total ? "PAID" : "PARTIAL" });
    remainingPayment = Math.round((remainingPayment - allocation) * 100) / 100;
  }
  const first = allocations[0];
  const customerOutstanding = Math.max(0, Math.round((numberOf(first.row.outstanding_afn) - amount) * 100) / 100);
  await postJournal(pool, userId, account, "1200", amount, `Invoice payment ${first.row.invoice_number} — ${first.row.company_name}`);
  await ledger(pool, userId, {
    entryType: "RECEIVABLE_PAYMENT",
    counterparty: String(first.row.company_name),
    amount: body.originalAmount ? numberOf(body.originalAmount) : amount,
    amountAfnEquiv: amount,
    currency: body.currency === "USD" ? "USD" : "AFN",
    lockedUsdToAfn: body.lockedUsdToAfn ? numberOf(body.lockedUsdToAfn) : undefined,
    method,
    reference: reference || String(first.row.invoice_number),
    invoiceId: allocations.length === 1 ? String(first.row.id) : undefined,
    clientSyncId: String(body.operationId),
  });
  const savedLedger = await pool.query("SELECT id FROM financial_ledger WHERE client_sync_id = $1", [body.operationId]);
  const financialLedgerId = savedLedger.rows[0]?.id;
  if (!financialLedgerId) throw new Error("Payment ledger could not be saved.");
  for (const allocation of allocations) {
    await pool.query("UPDATE invoices SET paid_afn = $2, status = $3 WHERE id = $1", [allocation.row.id, allocation.nextPaid, allocation.status]);
    await pool.query(
      `INSERT INTO invoice_payments (operation_id, invoice_id, financial_ledger_id, amount_afn)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (operation_id, invoice_id) DO NOTHING`,
      [body.operationId, allocation.row.id, financialLedgerId, allocation.amount]
    );
    const invoice = erpStore.invoices.find((item) => item.id === String(allocation.row.invoice_number) || item.invoiceNumber === String(allocation.row.invoice_number));
    if (invoice) {
      invoice.paidAfn = allocation.nextPaid;
      invoice.status = allocation.status as InvoiceRecord["status"];
    }
  }
  await pool.query("UPDATE customers SET outstanding_afn = $2 WHERE id = $1", [first.row.customer_id, customerOutstanding]);
  const customer = erpStore.customers.find((item) => item.code === String(first.row.code));
  if (customer) customer.outstandingAfn = customerOutstanding;
  return `Recorded ${amount} AFN payment across ${allocations.length} invoice(s) for ${first.row.company_name}.`;
}

async function postFinancialEntry(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const entry = (body.entry && typeof body.entry === "object" ? body.entry : {}) as Record<string, unknown>;
  const entryType = String(entry.entryType || "");
  if (entryType === "RECEIVABLE_PAYMENT") {
    const currency = String(entry.currency || "AFN");
    const fx = positive(entry.lockedUsdToAfn, "Locked FX rate");
    const amount = positive(entry.amount, "Amount");
    const paymentAfn = currency === "USD" ? Math.round(amount * fx * 100) / 100 : amount;
    return receiveInvoicePayment(pool, userId, { ...entry, paymentAfn, originalAmount: amount, lockedUsdToAfn: fx });
  }
  if (entryType === "SUPPLIER_BILL") {
    return payBill(pool, userId, {
      ...entry,
      paymentRef: entry.paymentRef || entry.hawalaCode || entry.bankRef || entry.reference,
    });
  }
  if (entryType === "ROYALTY_PAYMENT") return payRoyalty(pool, userId, entry);
  if (entryType === "MINE_EXPENSE") return recordExpense(pool, userId, entry);
  if (entryType === "PAYROLL_SALARY") return paySalary(pool, userId, entry);
  throw new Error("Unsupported financial entry type.");
}

async function updateRoyaltyStatus(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  if (String(body.status) === "PAID") return payRoyalty(pool, userId, body);
  const royaltyId = text(body.royaltyId);
  const item = erpStore.mompRoyalties.find((entry) => entry.id === royaltyId || entry.periodLabel === royaltyId);
  if (!item) throw new Error("Royalty assessment not found.");
  if (item.status !== "PENDING" || body.status !== "FILED") throw new Error("Royalty status can only advance from pending to filed.");
  await pool.query("UPDATE momp_royalty_assessments SET status = 'FILED' WHERE period_label = $1", [item.periodLabel]);
  item.status = "FILED";
  return `MoMP Royalty ${item.periodLabel} marked FILED.`;
}

async function payRoyalty(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const royaltyId = text(body.royaltyId || body.periodLabel);
  const royaltyMethod = { ...body, method: body.method || "BANK_TRANSFER" };
  const { method, account, reference } = paymentMethod(royaltyMethod);
  const item = erpStore.mompRoyalties.find((entry) => entry.id === royaltyId || entry.periodLabel === royaltyId);
  if (!item) throw new Error("Royalty assessment not found.");
  if (item.status === "PAID") throw new Error("That royalty is already paid.");
  if (item.totalRoyaltyAfn <= 0) throw new Error("Royalty amount must be greater than zero.");
  await pool.query("UPDATE momp_royalty_assessments SET status = 'PAID' WHERE period_label = $1", [item.periodLabel]);
  await postJournal(pool, userId, "2100", account, item.totalRoyaltyAfn, `MoMP Royalty paid ${item.periodLabel}`);
  await ledger(pool, userId, {
    entryType: "ROYALTY_PAYMENT",
    counterparty: "Ministry of Mines and Petroleum",
    amount: item.totalRoyaltyAfn,
    method,
    reference: reference || item.customsBorderRef || item.periodLabel,
    clientSyncId: String(body.operationId),
  });
  item.status = "PAID";
  return `MoMP Royalty ${item.periodLabel} marked PAID.`;
}

async function reverseJournal(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const entryNumber = text(body.entryNumber);
  const original = erpStore.journals.find((entry) => entry.entryNumber === entryNumber);
  if (!original) throw new Error("Journal entry not found.");
  const reversalNumber = nextCode("JE", erpStore.journals.map((item) => item.entryNumber));
  await postJournal(pool, userId, original.creditAccountCode, original.debitAccountCode, original.amountAfn, `Reversal of ${entryNumber}: ${original.memo}`, reversalNumber, entryNumber);
  return `Posted reversal of ${entryNumber}.`;
}

async function createSale(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const customerName = text(body.customerName);
  const grade = gradeOf(body.saltGrade);
  const qty = positive(body.quantityMt, "Quantity");
  const rawPrice =
    numberOf(body.unitPriceAfn) > 0
      ? numberOf(body.unitPriceAfn)
      : qty > 0 && numberOf(body.totalAfn) > 0
        ? numberOf(body.totalAfn) / qty
        : 0;
  const price = positive(rawPrice, "Price");
  const payment = String(body.payment || "CREDIT");
  if (!["CASH", "BANK_TRANSFER", "HAWALA", "CREDIT"].includes(payment)) throw new Error("Choose a valid sale payment method.");
  const paidNow = payment === "CASH" || payment === "BANK_TRANSFER" || payment === "HAWALA";
  const debitAccount = payment === "CASH" ? "1000" : payment === "BANK_TRANSFER" ? "1010" : payment === "HAWALA" ? "1020" : "1200";
  const hawalaRef = payment === "HAWALA" ? text(body.hawalaRef) : "";
  const linkedTicket = String(body.ticketNumber || "").trim();
  let customer = erpStore.customers.find(
    (item) => item.companyName.toLowerCase() === customerName.toLowerCase()
  );
  if (!customer) {
    const code = nextCode("CUS-HRT", erpStore.customers.map((item) => item.code));
    await pool.query(
      `INSERT INTO customers (code, company_name, customer_type, credit_limit_afn, outstanding_afn, preferred_currency)
       VALUES ($1,$2,'WHOLESALER',0,0,'AFN')
       ON CONFLICT (code) DO NOTHING`,
      [code, customerName]
    );
    customer = {
      id: `cust-${code}`,
      code,
      companyName: customerName,
      customerType: "WHOLESALER",
      phone: "",
      creditLimitAfn: 0,
      outstandingAfn: 0,
      preferredCurrency: "AFN",
    };
    erpStore.customers.unshift(customer);
  }
  const dbCustomer = await pool.query("SELECT id FROM customers WHERE code = $1", [customer.code]);
  if (!dbCustomer.rows[0]) throw new Error("That buyer is not in the database.");
  const total = Math.round(qty * price);
  if (!paidNow && customer.creditLimitAfn > 0 && customer.outstandingAfn + total > customer.creditLimitAfn) {
    throw new Error(`Credit sale exceeds ${customer.companyName}'s credit limit.`);
  }
  const fx = await exchange(pool);
  const invoiceNumber = nextCode("INV", erpStore.invoices.map((item) => item.invoiceNumber));
  let ticketId: string | null = null;
  if (linkedTicket && linkedTicket !== "DIRECT-SALE") {
    const ticket = await pool.query("SELECT id, status, net_weight_kg FROM weighbridge_tickets WHERE ticket_number = $1 FOR UPDATE", [linkedTicket]);
    if (!ticket.rows[0]) throw new Error("Linked weighbridge ticket was not found.");
    if (ticket.rows[0].status !== "ACTIVE") throw new Error("Only an active weighbridge ticket can be invoiced.");
    if (Math.abs(numberOf(ticket.rows[0].net_weight_kg) / 1000 - qty) > 0.001) {
      throw new Error("Sale quantity must match the linked ticket's net weight.");
    }
    ticketId = String(ticket.rows[0].id);
  }
  const contractResult = await pool.query(
    `SELECT contract_code, contracted_mt, delivered_mt, tier_price_afn_per_mt, valid_until
     FROM tonnage_contracts
     WHERE lower(customer_name) = lower($1) AND salt_grade = $2 AND status = 'ACTIVE'
     ORDER BY contract_code LIMIT 1 FOR UPDATE`,
    [customer.companyName, grade]
  );
  const contractRow = contractResult.rows[0];
  if (contractRow) {
    const validUntil = contractRow.valid_until ? String(contractRow.valid_until).slice(0, 10) : "";
    if (validUntil && validUntil < new Date().toISOString().slice(0, 10)) {
      throw new Error(`Contract ${contractRow.contract_code} has expired.`);
    }
    if (numberOf(contractRow.delivered_mt) + qty > numberOf(contractRow.contracted_mt)) {
      throw new Error(`Sale exceeds contract ${contractRow.contract_code}'s remaining tonnage.`);
    }
    if (Math.abs(price - numberOf(contractRow.tier_price_afn_per_mt)) > 0.01) {
      throw new Error(`Sale price must match contract ${contractRow.contract_code}'s tier price.`);
    }
  }
  const insertedInvoice = await pool.query(
    `INSERT INTO invoices (
       invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
       unit_price, quantity_mt, subtotal_amount, paid_afn, status, issued_by
    ) VALUES ($1,$2,$3,'AFN',$4,$5,$6,$7,$8,$9,$10,$11)
    RETURNING id`,
    [
      invoiceNumber,
      dbCustomer.rows[0].id,
      ticketId,
      fx.id,
      fx.rate,
      price,
      qty,
      total,
      paidNow ? total : 0,
      paidNow ? "PAID" : "ISSUED",
      userId,
    ]
  );
  await dispatchStock(pool, userId, grade, qty, invoiceNumber, String(insertedInvoice.rows[0].id));
  await postJournal(pool, userId, debitAccount, "4000", total, `Spot sale ${invoiceNumber} — ${customer.companyName}`);
  if (paidNow) {
    await ledger(pool, userId, {
      entryType: "RECEIVABLE_PAYMENT",
      counterparty: customer.companyName,
      amount: total,
      method: payment === "BANK_TRANSFER" ? "BANK_TRANSFER" : payment === "HAWALA" ? "HAWALA" : "CASH",
      reference: hawalaRef || invoiceNumber,
      invoiceId: String(insertedInvoice.rows[0].id),
      clientSyncId: String(body.operationId),
    });
  } else {
    await pool.query("UPDATE customers SET outstanding_afn = outstanding_afn + $2 WHERE code = $1", [customer.code, total]);
    customer.outstandingAfn += total;
  }
  if (contractRow) {
    await pool.query(
      `UPDATE tonnage_contracts SET delivered_mt = delivered_mt + $3,
         status = CASE WHEN delivered_mt + $3 >= contracted_mt THEN 'COMPLETED' ELSE status END
       WHERE lower(customer_name) = lower($1) AND salt_grade = $2 AND status = 'ACTIVE'`,
      [customer.companyName, grade, qty]
    );
    const contract = erpStore.contracts.find((item) => item.contractCode === String(contractRow.contract_code));
    if (contract) {
      contract.deliveredMt = Math.round((contract.deliveredMt + qty) * 1000) / 1000;
      if (contract.deliveredMt >= contract.contractedMt) contract.status = "COMPLETED";
    }
  }
  erpStore.invoices.unshift({
    id: `inv-${invoiceNumber}`,
    invoiceNumber,
    ticketNumber: linkedTicket,
    customerName: customer.companyName,
    quantityMt: qty,
    totalAfn: total,
    paidAfn: paidNow ? total : 0,
    lockedUsdToAfn: fx.rate,
    status: paidNow ? "PAID" : "ISSUED",
    issuedAt: new Date().toISOString(),
  });
  return paidNow ? `Recorded paid sale ${invoiceNumber}.` : `Recorded credit sale ${invoiceNumber}.`;
}

async function dispatchStock(pool: PoolClient, userId: string | null, grade: string, quantity: number, invoiceNumber: string, invoiceId: string) {
  const stock = await pool.query(
    `SELECT s.warehouse_code, w.id AS warehouse_id, s.salt_grade, s.quantity_mt
     FROM warehouse_stock s JOIN warehouses w ON w.code = s.warehouse_code
     WHERE s.salt_grade = $1 AND s.quantity_mt > 0
     ORDER BY s.warehouse_code
     FOR UPDATE`,
    [grade]
  );
  const available = stock.rows.reduce((sum, row) => sum + numberOf(row.quantity_mt), 0);
  if (available + 0.000001 < quantity) {
    throw new Error(`Insufficient ${grade} stock: ${available} MT available, ${quantity} MT requested.`);
  }
  let remaining = quantity;
  for (const row of stock.rows) {
    if (remaining <= 0) break;
    const dispatched = Math.min(remaining, numberOf(row.quantity_mt));
    const nextQuantity = Math.round((numberOf(row.quantity_mt) - dispatched) * 1000) / 1000;
    await pool.query(
      "UPDATE warehouse_stock SET quantity_mt = $3, updated_at = NOW() WHERE warehouse_code = $1 AND salt_grade = $2",
      [row.warehouse_code, grade, nextQuantity]
    );
    await pool.query(
      `INSERT INTO inventory_transfers (transfer_code, transfer_type, from_warehouse, salt_grade, quantity_mt, reason)
       VALUES ($1,'SALE_DISPATCH',$2,$3,$4,$5)
       ON CONFLICT (transfer_code) DO NOTHING`,
      [`${invoiceNumber}-${row.warehouse_code}`, row.warehouse_code, grade, dispatched, `Sale ${invoiceNumber}`]
    );
    await pool.query(
      `INSERT INTO inventory_ledger (client_sync_id, warehouse_id, salt_grade, delta_mt, reason, reference_id, recorded_by)
       VALUES ($1,$2,$3,$4,'SALE_DISPATCH',$5::uuid,$6::uuid)`,
      [randomUUID(), row.warehouse_id, grade, -dispatched, invoiceId, userId]
    );
    const item = erpStore.warehouseStock.find((entry) => entry.warehouseCode === row.warehouse_code && entry.saltGrade === grade);
    if (item) item.quantityMt = nextQuantity;
    erpStore.inventoryTransfers.unshift({
      id: `sale-${invoiceNumber}-${row.warehouse_code}`,
      transferCode: `${invoiceNumber}-${row.warehouse_code}`,
      type: "SALE_DISPATCH",
      fromWarehouseCode: String(row.warehouse_code),
      saltGrade: grade as SaltGrade,
      quantityMt: dispatched,
      reason: `Sale ${invoiceNumber}`,
      recordedBy: "ERP",
      createdAt: new Date().toISOString(),
    });
    remaining = Math.round((remaining - dispatched) * 1000) / 1000;
  }
}

async function addCustomer(pool: PoolClient, body: Record<string, unknown>) {
  const companyName = text(body.companyName);
  const phone = String(body.phone || "").trim();
  const contactName = String(body.contactName || "").trim();
  const address = String(body.address || "").trim();
  const customerType = CUSTOMER_TYPES.has(String(body.customerType)) ? String(body.customerType) : "WHOLESALER";
  const creditLimitAfn = Math.max(0, numberOf(body.creditLimitAfn));
  const preferredCurrency = String(body.preferredCurrency || "AFN").toUpperCase() === "USD" ? "USD" : "AFN";
  const code = nextCode("CUS-HRT", erpStore.customers.map((item) => item.code));
  await pool.query(
    `INSERT INTO customers (code, company_name, contact_name, phone, address_herat, customer_type, credit_limit_afn, outstanding_afn, preferred_currency)
     VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8)`,
    [code, companyName, contactName || null, phone || null, address || null, customerType, creditLimitAfn, preferredCurrency]
  );
  const customer: CustomerAccount = {
    id: `cust-${code}`,
    code,
    companyName,
    customerType: customerType as CustomerAccount["customerType"],
    phone,
    creditLimitAfn,
    outstandingAfn: 0,
    preferredCurrency,
  };
  erpStore.customers.unshift(customer);
  return `Added buyer ${companyName}.`;
}

async function addContract(pool: PoolClient, body: Record<string, unknown>) {
  const customerName = text(body.customerName);
  const existingCustomer = erpStore.customers.find(
    (item) => item.companyName.toLowerCase() === customerName.toLowerCase()
  );
  if (!existingCustomer) {
    throw new Error("Add the buyer before opening a contract.");
  }
  const canonicalCustomerName = existingCustomer.companyName;
  const grade = gradeOf(body.saltGrade);
  const contractedMt = positive(body.contractedMt, "Contracted tons");
  const price = positive(body.tierPriceAfnPerMt, "Price");
  const validUntil = String(body.validUntil || "").slice(0, 10);
  const code = nextCode("CTR", erpStore.contracts.map((item) => item.contractCode));
  await pool.query(
    `INSERT INTO tonnage_contracts (
       contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt, currency, valid_until, status
     ) VALUES ($1,$2,$3,$4,0,$5,'AFN',$6,'ACTIVE')`,
    [code, canonicalCustomerName, grade, contractedMt, price, validUntil || null]
  );
  erpStore.contracts.unshift({
    id: `ctr-${code}`,
    contractCode: code,
    customerName: canonicalCustomerName,
    saltGrade: grade,
    contractedMt,
    deliveredMt: 0,
    tierPriceAfnPerMt: price,
    currency: "AFN",
    validUntil,
    status: "ACTIVE",
  });
  return `Opened contract ${code}.`;
}

async function logQc(pool: PoolClient, actor: StoreActor, body: Record<string, unknown>) {
  const grade = gradeOf(body.saltGrade);
  const batchCode = text(body.batchCode);
  const nacl = numberOf(body.naClPurityPct);
  const moisture = numberOf(body.moisturePct);
  const iodine = numberOf(body.iodinePpm);
  const insoluble = numberOf(body.insolublePct);
  const iodized = grade.startsWith("REFINED_IODIZED");
  const status = iodized
    ? nacl >= 97 && moisture <= 3 && iodine >= 30 && iodine <= 60
      ? "PASS_FOOD_GRADE"
      : "FAIL_REPROCESS"
    : nacl >= 92
      ? "PASS_INDUSTRIAL"
      : "FAIL_REPROCESS";
  const code = nextCode("QC", erpStore.qcLabTests.map((item) => item.testCode));
  await pool.query(
    `INSERT INTO qc_lab_tests (test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct, iodine_ppm, insoluble_pct, status, tested_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [code, batchCode, grade, nacl, moisture, iodine, insoluble, status, actor.name]
  );
  const test: QcLabTest = {
    testCode: code,
    batchCode,
    saltGrade: grade,
    naClPurityPct: nacl,
    moisturePct: moisture,
    iodinePpm: iodine,
    insolublePct: insoluble,
    status,
    testedBy: actor.name,
    testedAt: new Date().toISOString(),
  };
  erpStore.qcLabTests.unshift(test);
  return `${code} is ${status}.`;
}

async function createExport(pool: PoolClient, body: Record<string, unknown>) {
  const buyerName = text(body.buyerName);
  const customsDeclNo = text(body.customsDeclNo);
  const truckPlate = text(body.truckPlate);
  const border = body.borderPost === "TORGHUNDI" ? "TORGHUNDI" : "ISLAM_QALA";
  const tonnage = positive(body.tonnageMt, "Tonnage");
  const freight = Math.max(0, numberOf(body.freightAfn));
  const code = nextCode("EXP", erpStore.exportShipments.map((item) => item.shipmentCode));
  await pool.query(
    `INSERT INTO export_shipments (shipment_code, customs_decl_no, border_post, buyer_name, truck_plate, tonnage_mt, freight_afn, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'AT_MINE')`,
    [code, customsDeclNo, border, buyerName, truckPlate, tonnage, freight]
  );
  const shipment: ExportShipment = {
    shipmentCode: code,
    customsDeclNo,
    borderPost: border,
    buyerName,
    truckPlate,
    tonnageMt: tonnage,
    freightAfn: freight,
    status: "AT_MINE",
    updatedAt: new Date().toISOString(),
  };
  erpStore.exportShipments.unshift(shipment);
  return `Created shipment ${code}.`;
}

async function advanceExport(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.shipmentCode);
  const ship = erpStore.exportShipments.find((item) => item.shipmentCode === code);
  if (!ship || ship.status === "DELIVERED") throw new Error("That shipment cannot move further.");
  const next = ship.status === "AT_MINE" ? "IN_TRANSIT" : ship.status === "IN_TRANSIT" ? "BORDER_CLEARED" : "DELIVERED";
  await pool.query("UPDATE export_shipments SET status = $2, updated_at = NOW() WHERE shipment_code = $1", [code, next]);
  ship.status = next;
  ship.updatedAt = new Date().toISOString();
  if (next === "BORDER_CLEARED" && ship.freightAfn > 0) {
    await postJournal(pool, userId, "5200", "1020", ship.freightAfn, `Export customs and freight cleared — ${code} (${ship.customsDeclNo})`);
  }
  return `${code} is now ${next}.`;
}

async function addConsumable(pool: PoolClient, body: Record<string, unknown>) {
  const itemName = text(body.itemName);
  const category = String(body.category || "OTHER").slice(0, 40);
  const unit = String(body.unit || "Units").trim() || "Units";
  const stockQty = Math.max(0, numberOf(body.stockQty));
  const reorderLevel = Math.max(0, numberOf(body.reorderLevel));
  const unitCostAfn = Math.max(0, numberOf(body.unitCostAfn));
  const sku = nextCode("STR", erpStore.consumables.map((item) => item.skuCode));
  await pool.query(
    `INSERT INTO consumable_items (sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [sku, itemName, category, unit, stockQty, reorderLevel, unitCostAfn]
  );
  const item: ConsumableItem = { skuCode: sku, itemName, category, unit, stockQty, reorderLevel, unitCostAfn };
  erpStore.consumables.unshift(item);
  return `Added store item ${itemName}.`;
}

async function adjustConsumable(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const sku = text(body.skuCode);
  const item = erpStore.consumables.find((row) => row.skuCode === sku);
  if (!item) throw new Error("That store item was not found.");
  const explicitDelta = numberOf(body.deltaQty);
  const hasExplicitDelta = body.deltaQty !== undefined && Number.isFinite(Number(body.deltaQty)) && explicitDelta !== 0;
  const restock = hasExplicitDelta ? explicitDelta > 0 : body.direction === "restock";
  const delta = hasExplicitDelta
    ? Math.abs(explicitDelta)
    : item.unit.toLowerCase() === "liters"
      ? 500
      : item.unit.toLowerCase() === "bags"
        ? 1000
        : 10;
  item.stockQty = restock
    ? Math.round((item.stockQty + delta) * 10) / 10
    : Math.max(0, Math.round((item.stockQty - delta) * 10) / 10);
  await pool.query("UPDATE consumable_items SET stock_qty = $2, updated_at = NOW() WHERE sku_code = $1", [sku, item.stockQty]);
  if (restock) {
    const cost = Math.round(delta * item.unitCostAfn);
    if (cost > 0) {
      const expense = item.category === "PACKAGING_BAGS" || item.category === "POTASSIUM_IODATE" ? "5100" : "5000";
      await postJournal(pool, userId, expense, "1000", cost, `Store restock +${delta} ${item.unit} ${item.itemName}`);
    }
  }
  return restock ? `Restocked ${item.itemName}.` : `Issued ${item.itemName}.`;
}

async function recordExpense(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const amount = positive(body.amountAfn, "Amount");
  const category = String(body.category || "OTHER_OPEX").slice(0, 40);
  const description = String(body.description || category).trim() || category;
  const payee = String(body.payee || "Site Vendor").trim() || "Site Vendor";
  const account = accountCode(body.paymentAccountCode, "1000");
  const receipt = String(body.receiptRef || "-").trim() || "-";
  const code = nextCode("EXP-OP", erpStore.mineExpenses.map((item) => item.expenseCode));
  const debit = category === "ROAD_TOLL_CUSTOMS" ? "5200" : category === "OFFICE_UTILITIES" || category === "OTHER_OPEX" ? "5100" : "5000";
  await pool.query(
    `INSERT INTO mine_expenses (expense_code, category, description, payee, amount_afn, payment_account_code, receipt_ref, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [code, category, description, payee, amount, account, receipt, userId]
  );
  await postJournal(pool, userId, debit, account, amount, `Mine expense ${code} (${category}): ${description}`);
  const method = account === "1000" ? "CASH" : account === "1010" ? "BANK_TRANSFER" : "HAWALA";
  await ledger(pool, userId, { entryType: "MINE_EXPENSE", counterparty: payee, amount, method, reference: `${code} / ${receipt}`, clientSyncId: String(body.operationId) });
  const expense: MineExpense = {
    expenseCode: code,
    category,
    description,
    payee,
    amountAfn: amount,
    paymentAccountCode: account,
    receiptRef: receipt,
    recordedAt: new Date().toISOString(),
  };
  erpStore.mineExpenses.unshift(expense);
  return `Recorded expense ${code}.`;
}

async function addBill(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const supplierName = text(body.supplierName);
  const category = String(body.category || "OTHER").slice(0, 40);
  const amount = positive(body.amountAfn, "Amount");
  const dueDate = String(body.dueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const code = nextCode("AP", erpStore.supplierBills.map((item) => item.billNumber));
  await pool.query(
    `INSERT INTO supplier_bills (bill_number, supplier_name, category, amount_afn, due_date, status)
     VALUES ($1,$2,$3,$4,$5,'UNPAID')`,
    [code, supplierName, category, amount, dueDate]
  );
  const debit = category === "PACKAGING_BAGS" || category === "POTASSIUM_IODATE" ? "5100" : "5000";
  await postJournal(pool, userId, debit, "2000", amount, `Supplier bill ${code} — ${supplierName}`);
  const bill: SupplierBill = { billNumber: code, supplierName, category, amountAfn: amount, dueDate, status: "UNPAID", paymentRef: "" };
  erpStore.supplierBills.unshift(bill);
  return `Recorded unpaid bill ${code}.`;
}

async function payBill(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.billNumber);
  const bill = erpStore.supplierBills.find((item) => item.billNumber === code);
  if (!bill || bill.status === "PAID") throw new Error("That bill is already paid.");
  const paymentRef = text(body.paymentRef);
  const account = accountCode(body.paymentAccountCode, "1020");
  const method = account === "1000" ? "CASH" : account === "1010" ? "BANK_TRANSFER" : "HAWALA";
  await pool.query("UPDATE supplier_bills SET status = 'PAID', payment_ref = $2 WHERE bill_number = $1", [code, paymentRef]);
  await postJournal(pool, userId, "2000", account, bill.amountAfn, `Paid supplier bill ${code} via ${method} ${paymentRef}`);
  await ledger(pool, userId, {
    entryType: "SUPPLIER_BILL",
    counterparty: bill.supplierName,
    amount: bill.amountAfn,
    method,
    reference: paymentRef,
    clientSyncId: String(body.operationId),
  });
  bill.status = "PAID";
  bill.paymentRef = paymentRef;
  return `Paid ${code}.`;
}

async function postJournalAction(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const debit = accountCode(body.debitAccountCode, "");
  const credit = accountCode(body.creditAccountCode, "");
  if (!debit || !credit) throw new Error("Choose both accounts.");
  if (debit === credit) throw new Error("Debit and credit accounts must be different.");
  const amount = positive(body.amountAfn, "Amount");
  const memo = text(body.memo);
  const code = nextCode("JE", erpStore.journals.map((item) => item.entryNumber));
  await postJournal(pool, userId, debit, credit, amount, memo, code);
  return `Posted journal ${code}.`;
}

async function addGov(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const title = text(body.title);
  const obligationType = body.obligationType === "BUILD_PROJECT" ? "BUILD_PROJECT" : "CASH_PAYMENT";
  const category = String(body.category || "OTHER_GOV").slice(0, 40);
  const ministry = String(body.ministryOrAgency || "MoMP").trim() || "MoMP";
  const budget = positive(body.budgetOrDueAfn, "Budget");
  const dueDate = String(body.dueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const code = nextCode("GOV", erpStore.governmentObligations.map((item) => item.obligationCode));
  const reference = `MOMP-CL-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
  await pool.query(
    `INSERT INTO government_obligations (
       obligation_code, title, obligation_type, category, ministry_or_agency, budget_or_due_afn, paid_or_spent_afn, due_date, status, reference_doc
     ) VALUES ($1,$2,$3,$4,$5,$6,0,$7,'PENDING',$8)`,
    [code, title, obligationType, category, ministry, budget, dueDate, reference]
  );
  await postJournal(pool, userId, "5200", "2100", budget, `Government obligation accrued ${code}: ${title}`);
  const row: GovernmentObligation = {
    obligationCode: code,
    title,
    obligationType,
    category,
    ministryOrAgency: ministry,
    budgetOrDueAfn: budget,
    paidOrSpentAfn: 0,
    dueDate,
    status: "PENDING",
    referenceDoc: reference,
  };
  erpStore.governmentObligations.unshift(row);
  return `Added obligation ${code}.`;
}

async function payGov(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.obligationCode);
  const row = erpStore.governmentObligations.find((item) => item.obligationCode === code);
  if (!row) throw new Error("That obligation was not found.");
  const amount = positive(body.amountAfn, "Amount");
  const remaining = Math.max(0, row.budgetOrDueAfn - row.paidOrSpentAfn);
  if (amount > remaining) throw new Error(`Payment exceeds the remaining ${remaining} AFN on ${code}.`);
  const account = accountCode(body.paymentAccountCode, "1000");
  const paid = Math.round(row.paidOrSpentAfn + amount);
  const status = paid >= row.budgetOrDueAfn ? "COMPLETED" : "IN_PROGRESS";
  await pool.query(
    "UPDATE government_obligations SET paid_or_spent_afn = $2, status = $3, updated_at = NOW() WHERE obligation_code = $1",
    [code, paid, status]
  );
  await postJournal(pool, userId, "2100", account, amount, `Government obligation paid ${code}: ${row.title}`);
  await ledger(pool, userId, {
    entryType: "GOVERNMENT_PAYMENT",
    counterparty: row.ministryOrAgency,
    amount,
    method: account === "1000" ? "CASH" : account === "1010" ? "BANK_TRANSFER" : "HAWALA",
    reference: row.referenceDoc || code,
    clientSyncId: String(body.operationId),
  });
  row.paidOrSpentAfn = paid;
  row.status = status;
  return `${code} paid amount is now ${paid.toLocaleString("en-US")} AFN.`;
}

async function addLabor(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const fullName = text(body.fullName);
  const daily = positive(body.dailyWageAfn, "Daily wage");
  const roleTitle = String(body.roleTitle || "Pit Laborer").trim() || "Pit Laborer";
  const days = Math.max(1, Math.round(numberOf(body.daysWorked) || 1));
  const bonus = Math.max(0, numberOf(body.tonBonusAfn));
  const zone = String(body.siteZone || "").trim();
  const code = nextCode("EMP-GHR", erpStore.payrollRecords.map((item) => item.employeeCode));
  const tazkira = String(body.tazkiraNo || "").trim() || code;
  await pool.query(
    `INSERT INTO employees (
       employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn, site_zone,
       days_worked, advances_deduction_afn, salary_status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,'UNPAID')`,
    [code, fullName, tazkira, roleTitle, daily, bonus, zone || null, days]
  );
  const net = Math.max(0, Math.round(days * daily + bonus));
  await postJournal(pool, userId, "5000", "2200", net, `Payroll accrued for ${fullName} (${code})`);
  erpStore.payrollRecords.unshift({
    id: `emp-${code}`,
    employeeCode: code,
    fullName,
    tazkiraNo: tazkira,
    roleTitle,
    daysWorked: days,
    dailyWageAfn: daily,
    tonBonusAfn: bonus,
    overtimeAfn: 0,
    advancesDeductionAfn: 0,
    netPayableAfn: net,
    salaryStatus: "UNPAID",
  });
  return `Registered ${fullName} (${code}).`;
}

async function laborAdvance(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.employeeCode);
  const employee = erpStore.payrollRecords.find((item) => item.employeeCode === code);
  if (!employee) throw new Error("That worker was not found.");
  const amount = 2000;
  employee.advancesDeductionAfn += amount;
  employee.netPayableAfn = Math.max(
    0,
    Math.round(employee.daysWorked * employee.dailyWageAfn + employee.tonBonusAfn + employee.overtimeAfn - employee.advancesDeductionAfn)
  );
  await pool.query(
    "UPDATE employees SET advances_deduction_afn = advances_deduction_afn + $2 WHERE employee_code = $1",
    [code, amount]
  );
  await postJournal(pool, userId, "2200", "1000", amount, `Labor salary advance (2,000 AFN) to ${employee.fullName} (${code})`);
  await ledger(pool, userId, {
    entryType: "PAYROLL_ADVANCE",
    counterparty: employee.fullName,
    amount,
    method: "CASH",
    reference: `ADV-${code}`,
    clientSyncId: String(body.operationId),
  });
  return `Issued 2,000 AFN advance to ${employee.fullName}.`;
}

async function paySalary(pool: PoolClient, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.employeeCode);
  const employee = erpStore.payrollRecords.find((item) => item.employeeCode === code);
  if (!employee || employee.salaryStatus === "PAID") throw new Error("That salary is already paid.");
  const net = employee.netPayableAfn;
  const today = new Date().toISOString().slice(0, 10);
  await pool.query(
    "UPDATE employees SET salary_status = 'PAID', last_paid_date = $2 WHERE employee_code = $1",
    [code, today]
  );
  if (net > 0) {
      await postJournal(pool, userId, "2200", "1000", net, `Monthly salary paid to ${employee.fullName} (${code}, ${employee.daysWorked} days)`);
    await ledger(pool, userId, {
      entryType: "PAYROLL_SALARY",
      counterparty: employee.fullName,
      amount: net,
      method: "CASH",
      reference: `SAL-${code}`,
      clientSyncId: String(body.operationId),
    });
  }
  employee.salaryStatus = "PAID";
  employee.netPayableAfn = 0;
  return `Paid ${net.toLocaleString("en-US")} AFN to ${employee.fullName}.`;
}

async function payAll(pool: PoolClient, userId: string | null) {
  const unpaid = erpStore.payrollRecords.filter((item) => item.salaryStatus !== "PAID");
  if (unpaid.length === 0) return "All worker salaries are already paid.";
  const total = Math.round(unpaid.reduce((sum, item) => sum + item.netPayableAfn, 0));
  const today = new Date().toISOString().slice(0, 10);
  const codes = unpaid.map((item) => item.employeeCode);
  await pool.query(
    "UPDATE employees SET salary_status = 'PAID', last_paid_date = $2 WHERE employee_code = ANY($1::text[])",
    [codes, today]
  );
  if (total > 0) {
    await postJournal(pool, userId, "2200", "1000", total, `Bulk monthly payroll run (${unpaid.length} mine workers)`);
    for (const employee of unpaid) {
      if (employee.netPayableAfn > 0) {
        await ledger(pool, userId, {
          entryType: "PAYROLL_SALARY",
          counterparty: employee.fullName,
          amount: employee.netPayableAfn,
          method: "CASH",
          reference: `SAL-${employee.employeeCode}`,
        });
      }
    }
  }
  for (const employee of unpaid) {
    employee.salaryStatus = "PAID";
    employee.netPayableAfn = 0;
  }
  return `Paid ${unpaid.length} salaries (${total.toLocaleString("en-US")} AFN).`;
}

async function ensureChart(pool: PoolClient) {
  for (const [code, name, accountType] of CHART) {
    await pool.query(
      `INSERT INTO chart_of_accounts (code, name, account_type)
       VALUES ($1,$2,$3)
       ON CONFLICT (code) DO NOTHING`,
      [code, name, accountType]
    );
    if (!erpStore.glAccounts.some((account) => account.code === code)) {
      erpStore.glAccounts.push({
        code,
        name,
        accountType: accountType as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE",
        debitAfn: 0,
        creditAfn: 0,
      });
    }
  }
}

async function postJournal(
  pool: PoolClient,
  userId: string | null,
  debit: string,
  credit: string,
  amount: number,
  memo: string,
  entryNumber = nextCode("JE", erpStore.journals.map((item) => item.entryNumber)),
  reversalOf?: string
) {
  const inserted = await pool.query(
    `INSERT INTO journal_entries (entry_number, reversal_of, memo, posted_by)
     VALUES ($1,$2,$3,$4) RETURNING id, entry_date`,
    [entryNumber, reversalOf || null, memo, userId]
  );
  const journalId = inserted.rows[0].id;
  await pool.query(
    "INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn) VALUES ($1,$2,$3,0)",
    [journalId, debit, amount]
  );
  await pool.query(
    "INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn) VALUES ($1,$2,0,$3)",
    [journalId, credit, amount]
  );
  const entry: JournalRecord = {
    entryNumber,
    reversalOf,
    entryDate: new Date(String(inserted.rows[0].entry_date)).toISOString(),
    memo,
    debitAccountCode: debit,
    creditAccountCode: credit,
    amountAfn: amount,
  };
  erpStore.journals.unshift(entry);
  bumpAccount(debit, amount, 0);
  bumpAccount(credit, 0, amount);
}

async function ledger(
  pool: PoolClient,
  userId: string | null,
  input: { entryType: FinancialEntry["entryType"]; counterparty: string; amount: number; amountAfnEquiv?: number; currency?: "AFN" | "USD"; lockedUsdToAfn?: number; method: FinancialEntry["method"]; reference: string; invoiceId?: string; clientSyncId?: string }
) {
  const fx = input.lockedUsdToAfn || erpStore.usdToAfn || 71.5;
  const amountAfnEquiv = input.amountAfnEquiv ?? input.amount;
  const id = input.clientSyncId || randomUUID();
  await pool.query(
    `INSERT INTO financial_ledger (
      client_sync_id, invoice_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
       method, hawala_code, bank_ref, recorded_by
    ) VALUES ($1,$2::uuid,$3,$4,$5::currency_code,$6,$7,$8,$9::payment_method,$10,$11,$12)`,
    [
      id,
      input.invoiceId || null,
      input.entryType,
      input.counterparty,
      input.currency || "AFN",
      input.amount,
      fx,
      amountAfnEquiv,
      input.method,
      input.method === "HAWALA" ? input.reference : null,
      input.method === "BANK_TRANSFER" ? input.reference : null,
      userId,
    ]
  );
  erpStore.financialLedger.unshift({
    id: `fin-${id.slice(0, 8)}`,
    clientSyncId: id,
    entryType: input.entryType,
    counterparty: input.counterparty,
    currency: input.currency || "AFN",
    amount: input.amount,
    lockedUsdToAfn: fx,
    amountAfnEquiv,
    invoiceId: input.invoiceId,
    method: input.method,
    hawalaCode: input.method === "HAWALA" ? input.reference : undefined,
    bankRef: input.method === "BANK_TRANSFER" ? input.reference : undefined,
    recordedBy: "ERP",
    recordedAt: new Date().toISOString(),
  });
  return erpStore.financialLedger[0];
}

async function exchange(pool: PoolClient) {
  const existing = await pool.query("SELECT id, usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  if (existing.rows[0]) return { id: existing.rows[0].id as string, rate: Number(existing.rows[0].usd_to_afn) };
  const created = await pool.query(
    `INSERT INTO exchange_rates (rate_date, usd_to_afn, source) VALUES (CURRENT_DATE, $1, 'ERP') RETURNING id, usd_to_afn`,
    [erpStore.usdToAfn || 71.5]
  );
  return { id: created.rows[0].id as string, rate: Number(created.rows[0].usd_to_afn) };
}

async function actorUserId(pool: PoolClient, actor: StoreActor) {
  if (/^[0-9a-f-]{36}$/i.test(actor.id)) {
    const hit = await pool.query("SELECT id FROM users WHERE id = $1", [actor.id]);
    if (hit.rows[0]) return String(hit.rows[0].id);
  }
  const byEmail = await pool.query("SELECT id FROM users WHERE lower(email) = lower($1)", [actor.email]);
  return byEmail.rows[0] ? String(byEmail.rows[0].id) : null;
}

function bumpAccount(code: string, debit: number, credit: number) {
  const account = erpStore.glAccounts.find((item) => item.code === code);
  if (!account) return;
  account.debitAfn += debit;
  account.creditAfn += credit;
}

function nextCode(prefix: string, taken: string[]) {
  const year = new Date().getFullYear();
  const used = new Set(taken);
  let n = used.size + 1;
  let code = prefix.startsWith("CUS") || prefix.startsWith("EMP") || prefix.startsWith("EXP-OP") || prefix.startsWith("GOV") || prefix.startsWith("STR")
    ? `${prefix}-${String(n).padStart(prefix === "GOV" ? 3 : 4, "0")}`
    : `${prefix}-${year}-${String(n).padStart(4, "0")}`;
  while (used.has(code)) {
    n += 1;
    code = prefix.startsWith("CUS") || prefix.startsWith("EMP") || prefix.startsWith("EXP-OP") || prefix.startsWith("GOV") || prefix.startsWith("STR")
      ? `${prefix}-${String(n).padStart(prefix === "GOV" ? 3 : 4, "0")}`
      : `${prefix}-${year}-${String(n).padStart(4, "0")}`;
  }
  return code;
}

function gradeOf(value: unknown): SaltGrade {
  const grade = String(value || "");
  if (!GRADES.has(grade as SaltGrade)) throw new Error("Choose a salt grade.");
  return grade as SaltGrade;
}

function accountCode(value: unknown, fallback: string) {
  const code = String(value || fallback).trim();
  if (!/^[0-9]{4}$/.test(code)) throw new Error("Choose a chart account.");
  return code;
}

function text(value: unknown) {
  const next = String(value || "").trim();
  if (!next) throw new Error("A required field is empty.");
  return next.slice(0, 160);
}

function numberOf(value: unknown) {
  const next = Number(value);
  return Number.isFinite(next) ? next : 0;
}

function positive(value: unknown, label: string) {
  const next = numberOf(value);
  if (next <= 0) throw new Error(`${label} must be greater than zero.`);
  return next;
}

function explain(err: unknown): Error {
  const pg = err as { code?: string };
  if (pg.code === "23503") return new Error("A required account, buyer, or user is missing.");
  if (pg.code === "23505") return new Error("That record already exists.");
  if (pg.code === "23514") return new Error("The amount or status is not valid.");
  return err instanceof Error ? err : new Error("Save failed.");
}
