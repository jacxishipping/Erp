import crypto from "crypto";
import { getSecret } from "@/lib/auth";
import { getPgPool, type PgQueryRunner } from "@/lib/db";
import {
  fetchMirroredLedgers,
  persistExtractionLogPg,
  persistFinancialEntryPg,
  persistWeighbridgeTicketPg,
  voidWeighbridgeTicketPg,
} from "@/lib/db";
import { readAppSettings, readOperators, readTranslationCatalog } from "@/lib/settings-db";
import type { ErpServerState } from "@/lib/server-store";
import type { StoreActor } from "@/lib/actor";
import type {
  ExtractionLog,
  FinancialEntry,
  HseIncident,
} from "@/types/erp";

const TICKET_IDS: Record<string, string> = {
  "KNT-2026-001842": "d2010000-0000-4000-8000-000000000201",
  "KNT-2026-001843": "d2010000-0000-4000-8000-000000000202",
  "KNT-2026-001844": "d2010000-0000-4000-8000-000000000203",
};

const OPERATOR = "owner@heratsalt.af";

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function stableUuid(key: string): string {
  const bytes = crypto.createHash("sha256").update(key).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function financeId(entry: FinancialEntry): string {
  if (entry.clientSyncId) return entry.clientSyncId;
  const ref = `${entry.hawalaCode || ""} ${entry.bankRef || ""}`;
  if (ref.includes("HW-9921")) return "a1000000-0000-4000-8000-000000000011";
  if (ref.includes("884120")) return "a1000000-0000-4000-8000-000000000012";
  return stableUuid(`finance:${entry.id}:${ref}:${entry.amount}`);
}

function hseId(incident: HseIncident): string {
  if (incident.clientSyncId) return incident.clientSyncId;
  if (incident.description.includes("PM10")) return "b2010000-0000-4000-8000-000000000301";
  if (incident.description.toLowerCase().includes("reversing")) return "b2010000-0000-4000-8000-000000000302";
  return stableUuid(`hse:${incident.zoneCode}:${incident.incidentType}:${incident.description}`);
}

function extractionId(log: ExtractionLog): string {
  if (log.crewLeadName.startsWith("Eng. Ahmadullah")) return "c1010000-0000-4000-8000-000000000101";
  if (log.crewLeadName.startsWith("Zabihullah")) return "c1010000-0000-4000-8000-000000000102";
  if (log.crewLeadName.startsWith("Haji Gulabuddin")) return "c1010000-0000-4000-8000-000000000103";
  return log.clientSyncId;
}

async function userId(email = OPERATOR, runner?: PgQueryRunner): Promise<string | null> {
  const pool = runner ?? getPgPool();
  if (!pool) return null;
  const res = await pool.query(
    "SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1",
    [email]
  );
  if (res.rows[0]?.id) return String(res.rows[0].id);
  const owner = await pool.query("SELECT id FROM users WHERE role = 'MINE_OWNER' LIMIT 1");
  return owner.rows[0]?.id ? String(owner.rows[0].id) : null;
}

function assignIdentities(store: ErpServerState) {
  for (const ticket of store.weighbridgeTickets) {
    const canonical = TICKET_IDS[ticket.ticketNumber];
    if (canonical) ticket.clientSyncId = canonical;
    const net = ticket.grossWeightKg - ticket.tareWeightKg;
    const when = new Date(ticket.weighOutAt).toISOString();
    if (ticket.qrPayloadHash.length !== 64 && Number.isFinite(net)) {
      ticket.qrPayloadHash = crypto
        .createHmac("sha256", getSecret())
        .update(`${ticket.ticketNumber}|${ticket.truckPlate}|${net}|${when}`)
        .digest("hex")
        .toUpperCase();
      ticket.weighOutAt = when;
    }
  }
  for (const log of store.extractionLogs) log.clientSyncId = extractionId(log);
  for (const entry of store.financialLedger) entry.clientSyncId = financeId(entry);
  for (const incident of store.hseIncidents) incident.clientSyncId = hseId(incident);
}

export async function reconcileStore(store: ErpServerState): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) throw new Error("PostgreSQL is not configured.");
  const before = JSON.stringify(store);
  const mirrored = await fetchMirroredLedgers();
  if (mirrored) {
    store.weighbridgeTickets = mirrored.tickets;
    store.extractionLogs = mirrored.extractions;
  }
  await pullOperations(store);
  return before !== JSON.stringify(store);
}

async function pullOperations(store: ErpServerState) {
  const pool = getPgPool();
  if (!pool) return;
  const [zones, rate, stock, finance, hse, customers, invoices, payroll, expenses] = await Promise.all([
    pool.query(
      `SELECT id::text, code, region, name_en, name_fa, name_ps, zone_type::text,
              COALESCE(gps_coords, '') AS gps_coords, today_extracted_mt,
              estimated_reserves_mt, daily_target_mt, is_active
       FROM mine_zones
       ORDER BY created_at ASC, code ASC`
    ),
    pool.query("SELECT usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1"),
    pool.query("SELECT warehouse_code, salt_grade, quantity_mt, capacity_mt FROM warehouse_stock"),
    pool.query(
      `SELECT client_sync_id::text, invoice_id::text AS invoice_id, entry_type, counterparty, currency::text, amount, locked_usd_to_afn,
              amount_afn_equiv, method::text, hawala_saraf_name, hawala_code, bank_ref, recorded_at
       FROM financial_ledger ORDER BY recorded_at DESC`
    ),
    pool.query(
      `SELECT h.client_sync_id::text, z.code, h.incident_type, h.severity::text, h.description,
              h.ppe_compliant, h.reported_at
       FROM hse_incidents h LEFT JOIN mine_zones z ON z.id = h.zone_id`
    ),
    pool.query(
      `SELECT code, company_name, customer_type, COALESCE(phone, ''), credit_limit_afn, outstanding_afn, preferred_currency::text
       FROM customers`
    ),
    pool.query(
      `SELECT i.invoice_number, COALESCE(t.ticket_number, ''), c.company_name, i.quantity_mt, i.subtotal_amount,
              i.paid_afn, i.locked_usd_to_afn, i.status, i.issued_at
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN weighbridge_tickets t ON t.id = i.ticket_id`
    ),
    pool.query(
      `SELECT employee_code, full_name, tazkira_no, role_title, days_worked, daily_wage_afn, ton_bonus_afn,
              advances_deduction_afn, salary_status
       FROM employees`
    ),
    pool.query(
      `SELECT expense_code, category, description, payee, amount_afn, payment_account_code,
              COALESCE(receipt_ref, '') AS receipt_ref, created_at
       FROM mine_expenses
       ORDER BY created_at DESC`
    ),
  ]);

  const [settings, operators, translationCatalog] = await Promise.all([
    readAppSettings(),
    readOperators(),
    readTranslationCatalog(),
  ]);
  if (settings) store.appSettings = settings;
  store.operators = operators;
  if (translationCatalog) store.translationCatalog = translationCatalog;
  store.mineExpenses = expenses.rows.map((row) => ({
    expenseCode: String(row.expense_code),
    category: String(row.category),
    description: String(row.description || ""),
    payee: String(row.payee || ""),
    amountAfn: num(row.amount_afn),
    paymentAccountCode: String(row.payment_account_code || ""),
    receiptRef: String(row.receipt_ref || ""),
    recordedAt: new Date(String(row.created_at)).toISOString(),
  }));
  if (rate.rows[0]) store.usdToAfn = num(rate.rows[0].usd_to_afn);
  const existingByCode = new Map(store.zones.map((z) => [z.code, z]));
  store.zones = zones.rows.map((row) => {
    const code = String(row.code);
    const prev = existingByCode.get(code);
    const region = row.region === "Kuhsan" ? "Kuhsan" : "Ghoryan";
    const zoneType =
      row.zone_type === "TUNNEL" || row.zone_type === "BRINE_PAN" ? row.zone_type : "PIT";
    return {
      id: prev?.id || String(row.id),
      code,
      region,
      nameEn: String(row.name_en || code),
      nameFa: String(row.name_fa || row.name_en || code),
      namePs: String(row.name_ps || row.name_en || code),
      zoneType,
      gpsCoords: String(row.gps_coords || ""),
      estimatedReservesMt: num(row.estimated_reserves_mt),
      dailyTargetMt: num(row.daily_target_mt),
      todayExtractedMt: num(row.today_extracted_mt) || prev?.todayExtractedMt || 0,
      isActive: Boolean(row.is_active),
    };
  });
  store.warehouseStock = stock.rows.map((row) => ({
    warehouseId: store.warehouses.find((warehouse) => warehouse.code === String(row.warehouse_code))?.id || "",
    warehouseCode: String(row.warehouse_code),
    saltGrade: String(row.salt_grade) as ErpServerState["warehouseStock"][number]["saltGrade"],
    quantityMt: num(row.quantity_mt),
    capacityMt: row.capacity_mt === null ? undefined : num(row.capacity_mt),
  }));
  store.financialLedger = finance.rows
    .filter((row) => String(row.client_sync_id || ""))
    .map((row) => ({
      id: `fin-${String(row.client_sync_id).slice(0, 8)}`,
      clientSyncId: String(row.client_sync_id),
      entryType: row.entry_type,
      counterparty: String(row.counterparty || ""),
      currency: row.currency,
      amount: num(row.amount),
      lockedUsdToAfn: num(row.locked_usd_to_afn),
      amountAfnEquiv: num(row.amount_afn_equiv),
      invoiceId: row.invoice_id ? String(row.invoice_id) : undefined,
      method: row.method,
      hawalaSarafName: row.hawala_saraf_name || undefined,
      hawalaCode: row.hawala_code || undefined,
      bankRef: row.bank_ref || undefined,
      recordedBy: "PostgreSQL",
      recordedAt: new Date(String(row.recorded_at)).toISOString(),
    }));
  store.hseIncidents = hse.rows
    .filter((row) => String(row.client_sync_id || ""))
    .map((row) => ({
      id: `hse-${String(row.client_sync_id).slice(0, 8)}`,
      clientSyncId: String(row.client_sync_id),
      zoneCode: String(row.code || ""),
      incidentType: row.incident_type,
      severity: row.severity,
      description: String(row.description),
      ppeCompliant: Boolean(row.ppe_compliant),
      reportedBy: "PostgreSQL",
      reportedAt: new Date(String(row.reported_at)).toISOString(),
      syncState: "SYNCED",
    }));
  store.customers = customers.rows.map((row) => {
    const code = String(row.code);
    const allowedTypes = ["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"] as const;
    const customerType = allowedTypes.find((item) => item === row.customer_type) ?? "WHOLESALER";
    return {
      id: `cust-${code}`,
      code,
      companyName: String(row.company_name),
      customerType,
      phone: String(row.phone || ""),
      creditLimitAfn: num(row.credit_limit_afn),
      outstandingAfn: num(row.outstanding_afn),
      preferredCurrency: row.preferred_currency === "USD" ? "USD" : "AFN",
    };
  });
  store.invoices = invoices.rows.map((row) => {
    const invoiceNumber = String(row.invoice_number);
    const status = String(row.status);
    return {
      id: `inv-${invoiceNumber}`,
      invoiceNumber,
      ticketNumber: String(row.ticket_number || ""),
      customerName: String(row.company_name),
      quantityMt: num(row.quantity_mt),
      totalAfn: num(row.subtotal_amount),
      paidAfn: num(row.paid_afn),
      lockedUsdToAfn: num(row.locked_usd_to_afn),
      status: status === "PAID" || status === "PARTIAL" ? status : "ISSUED",
      issuedAt: new Date(String(row.issued_at)).toISOString(),
    };
  });
  store.payrollRecords = payroll.rows.map((row) => {
    const employeeCode = String(row.employee_code);
    const days = Number(row.days_worked) || 0;
    const daily = num(row.daily_wage_afn);
    const bonus = num(row.ton_bonus_afn);
    const advances = num(row.advances_deduction_afn);
    const salaryStatus = row.salary_status === "PAID" ? "PAID" : "UNPAID";
    const earned = Math.max(0, Math.round((days * daily + bonus - advances) * 100) / 100);
    return {
      id: `emp-${employeeCode}`,
      employeeCode,
      fullName: String(row.full_name),
      tazkiraNo: String(row.tazkira_no),
      roleTitle: String(row.role_title),
      daysWorked: days,
      dailyWageAfn: daily,
      tonBonusAfn: bonus,
      overtimeAfn: 0,
      advancesDeductionAfn: advances,
      salaryStatus: salaryStatus as "PAID" | "UNPAID",
      netPayableAfn: salaryStatus === "PAID" ? 0 : earned,
    };
  });
  await pullDesktopModules(store);
}

const SALT_GRADES = new Set([
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
]);

async function pullDesktopModules(store: ErpServerState) {
  const pool = getPgPool();
  if (!pool) return;
  const [accounts, journals, bills, tests, shipments, items, obligations, contracts] = await Promise.all([
    pool.query(
      `SELECT c.code, c.name, c.account_type,
              COALESCE(SUM(l.debit_afn), 0) AS debit_afn,
              COALESCE(SUM(l.credit_afn), 0) AS credit_afn
       FROM chart_of_accounts c
       LEFT JOIN journal_lines l ON l.account_code = c.code
       GROUP BY c.code, c.name, c.account_type
       ORDER BY c.code`
    ),
    pool.query(
      `SELECT e.entry_number, e.reversal_of, e.entry_date, e.memo,
              d.account_code AS debit_code, c.account_code AS credit_code, d.debit_afn AS amount
       FROM journal_entries e
       JOIN LATERAL (
         SELECT account_code, debit_afn FROM journal_lines
         WHERE journal_id = e.id AND debit_afn > 0 ORDER BY id LIMIT 1
       ) d ON TRUE
       JOIN LATERAL (
         SELECT account_code FROM journal_lines
         WHERE journal_id = e.id AND credit_afn > 0 ORDER BY id LIMIT 1
       ) c ON TRUE
       ORDER BY e.entry_date DESC`
    ),
    pool.query(
      `SELECT bill_number, supplier_name, category, amount_afn, due_date, status, COALESCE(payment_ref, '') AS payment_ref
       FROM supplier_bills ORDER BY created_at DESC`
    ),
    pool.query(
      `SELECT test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct, iodine_ppm, insoluble_pct, status, tested_by, tested_at
       FROM qc_lab_tests ORDER BY tested_at DESC`
    ),
    pool.query(
      `SELECT shipment_code, customs_decl_no, border_post, buyer_name, truck_plate, tonnage_mt, freight_afn, status, updated_at
       FROM export_shipments ORDER BY updated_at DESC`
    ),
    pool.query(
      `SELECT sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn
       FROM consumable_items ORDER BY sku_code`
    ),
    pool.query(
      `SELECT obligation_code, title, obligation_type, category, ministry_or_agency, budget_or_due_afn,
              paid_or_spent_afn, due_date, status, COALESCE(reference_doc, '') AS reference_doc
       FROM government_obligations ORDER BY due_date`
    ),
    pool.query(
      `SELECT contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt,
              currency, valid_until, status
       FROM tonnage_contracts`
    ),
  ]);
  const accountTypes = new Set(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]);
  store.glAccounts = accounts.rows
    .filter((row) => accountTypes.has(String(row.account_type)))
    .map((row) => ({
      code: String(row.code),
      name: String(row.name),
      accountType: String(row.account_type) as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE",
      debitAfn: num(row.debit_afn),
      creditAfn: num(row.credit_afn),
    }));
  store.journals = journals.rows.map((row) => ({
    entryNumber: String(row.entry_number),
    reversalOf: row.reversal_of ? String(row.reversal_of) : undefined,
    entryDate: new Date(String(row.entry_date)).toISOString(),
    memo: String(row.memo || ""),
    debitAccountCode: String(row.debit_code),
    creditAccountCode: String(row.credit_code),
    amountAfn: num(row.amount),
  }));
  store.supplierBills = bills.rows.map((row) => ({
    billNumber: String(row.bill_number),
    supplierName: String(row.supplier_name),
    category: String(row.category),
    amountAfn: num(row.amount_afn),
    dueDate: String(row.due_date).slice(0, 10),
    status: row.status === "PAID" ? "PAID" as const : "UNPAID" as const,
    paymentRef: String(row.payment_ref || ""),
  }));
  store.qcLabTests = tests.rows.map((row) => ({
    testCode: String(row.test_code),
    batchCode: String(row.batch_code),
    saltGrade: String(row.salt_grade),
    naClPurityPct: num(row.nacl_purity_pct),
    moisturePct: num(row.moisture_pct),
    iodinePpm: num(row.iodine_ppm),
    insolublePct: num(row.insoluble_pct),
    status: String(row.status),
    testedBy: String(row.tested_by),
    testedAt: new Date(String(row.tested_at)).toISOString(),
  }));
  const shipmentStatus = new Set(["AT_MINE", "IN_TRANSIT", "BORDER_CLEARED", "DELIVERED"]);
  store.exportShipments = shipments.rows.map((row) => ({
    shipmentCode: String(row.shipment_code),
    customsDeclNo: String(row.customs_decl_no),
    borderPost: String(row.border_post),
    buyerName: String(row.buyer_name),
    truckPlate: String(row.truck_plate),
    tonnageMt: num(row.tonnage_mt),
    freightAfn: num(row.freight_afn),
    status: (shipmentStatus.has(String(row.status)) ? String(row.status) : "AT_MINE") as
      "AT_MINE" | "IN_TRANSIT" | "BORDER_CLEARED" | "DELIVERED",
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  }));
  store.consumables = items.rows.map((row) => ({
    skuCode: String(row.sku_code),
    itemName: String(row.item_name),
    category: String(row.category),
    unit: String(row.unit),
    stockQty: num(row.stock_qty),
    reorderLevel: num(row.reorder_level),
    unitCostAfn: num(row.unit_cost_afn),
  }));
  const govTypes = new Set(["CASH_PAYMENT", "BUILD_PROJECT"]);
  const govStatus = new Set(["PENDING", "IN_PROGRESS", "COMPLETED"]);
  store.governmentObligations = obligations.rows.map((row) => ({
    obligationCode: String(row.obligation_code),
    title: String(row.title),
    obligationType: (govTypes.has(String(row.obligation_type)) ? String(row.obligation_type) : "CASH_PAYMENT") as
      "CASH_PAYMENT" | "BUILD_PROJECT",
    category: String(row.category),
    ministryOrAgency: String(row.ministry_or_agency),
    budgetOrDueAfn: num(row.budget_or_due_afn),
    paidOrSpentAfn: num(row.paid_or_spent_afn),
    dueDate: String(row.due_date).slice(0, 10),
    status: (govStatus.has(String(row.status)) ? String(row.status) : "PENDING") as
      "PENDING" | "IN_PROGRESS" | "COMPLETED",
    referenceDoc: String(row.reference_doc || ""),
  }));
  store.contracts = contracts.rows
    .filter((row) => SALT_GRADES.has(String(row.salt_grade)))
    .map((row) => ({
      id: `ctr-${row.contract_code}`,
      contractCode: String(row.contract_code),
      customerName: String(row.customer_name),
      saltGrade: String(row.salt_grade) as ErpServerState["contracts"][number]["saltGrade"],
      contractedMt: num(row.contracted_mt),
      deliveredMt: num(row.delivered_mt),
      tierPriceAfnPerMt: num(row.tier_price_afn_per_mt),
      currency: row.currency === "USD" ? "USD" as const : "AFN" as const,
      validUntil: row.valid_until ? String(row.valid_until).slice(0, 10) : "",
      status: row.status === "COMPLETED" ? "COMPLETED" as const : "ACTIVE" as const,
    }));

  const [fleet, warehouses, batches, transfers, royalties, attendance, ppe] = await Promise.all([
    pool.query(
      `SELECT id::text, asset_code, name, category, engine_hours, next_service_hours,
              status::text, COALESCE(last_service_date::text, '') AS last_service_date,
              downtime_hours_month, COALESCE(last_note, '') AS last_note
       FROM equipment_fleet
       ORDER BY asset_code`
    ),
    pool.query(
      `SELECT id::text, code, name_en, name_fa, name_ps, location_type, capacity_mt
       FROM warehouses
       ORDER BY code`
    ),
    pool.query(
      `SELECT b.id::text, b.batch_code, b.intake_tonnage_mt, b.output_tonnage_mt,
              b.salt_grade::text, b.iodine_ppm, b.moisture_after_pct,
              w.id::text AS warehouse_id, w.code AS warehouse_code,
              COALESCE(u.full_name, 'Supervisor') AS supervisor_name, b.processed_at
       FROM processing_batches b
       JOIN warehouses w ON w.id = b.warehouse_id
       LEFT JOIN users u ON u.id = b.supervisor_id
       ORDER BY b.processed_at DESC`
    ),
    pool.query(
      `SELECT transfer_code AS id, transfer_code, transfer_type, from_warehouse, to_warehouse,
              salt_grade::text, quantity_mt, COALESCE(reason, '') AS reason, recorded_at AS created_at
       FROM inventory_transfers
       ORDER BY recorded_at DESC`
    ),
    pool.query(
      `SELECT id::text, period_label, extracted_mt, exported_mt,
              royalty_rate_afn_mt, total_royalty_afn,
              COALESCE(customs_border_ref, '') AS customs_border_ref, status::text
       FROM momp_royalty_assessments
       ORDER BY period_label DESC`
    ),
    pool.query(
      `SELECT id::text, client_sync_id::text, employee_code, full_name,
              shift_code, method, check_in_at, status::text
       FROM attendance_records
       ORDER BY check_in_at DESC`
    ),
    pool.query(
      `SELECT id::text, employee_code, full_name, items, issued_date::text, inspector
       FROM ppe_issuances
       ORDER BY issued_date DESC`
    ),
  ]);

  {
    store.fleetAssets = fleet.rows.map((row) => ({
      id: String(row.id || `flt-${row.asset_code}`),
      assetCode: String(row.asset_code),
      name: String(row.name),
      category: (["EXCAVATOR", "LOADER", "DUMP_TRUCK", "CRUSHER", "GENERATOR"].includes(String(row.category))
        ? String(row.category)
        : "EXCAVATOR") as ErpServerState["fleetAssets"][number]["category"],
      engineHours: num(row.engine_hours),
      nextServiceHours: num(row.next_service_hours),
      status: (["OPERATIONAL", "SERVICE_DUE", "MAINTENANCE"].includes(String(row.status))
        ? String(row.status)
        : "OPERATIONAL") as ErpServerState["fleetAssets"][number]["status"],
      lastServiceDate: String(row.last_service_date || "").slice(0, 10),
      downtimeHoursMonth: num(row.downtime_hours_month),
      lastNote: row.last_note ? String(row.last_note) : undefined,
    }));
  }

  {
    store.warehouses = warehouses.rows.map((row) => ({
      id: String(row.id),
      code: String(row.code),
      nameEn: String(row.name_en || row.code),
      nameFa: String(row.name_fa || row.name_en || row.code),
      namePs: String(row.name_ps || row.name_en || row.code),
      locationType: (["ON_SITE_STOCKPILE", "HERAT_CITY_DEPOT", "BORDER_STAGING"].includes(String(row.location_type))
        ? String(row.location_type)
        : "ON_SITE_STOCKPILE") as ErpServerState["warehouses"][number]["locationType"],
      capacityMt: num(row.capacity_mt),
    }));
  }

  {
    store.processingBatches = batches.rows
      .filter((row) => SALT_GRADES.has(String(row.salt_grade)))
      .map((row) => {
        const intake = num(row.intake_tonnage_mt);
        const output = num(row.output_tonnage_mt);
        return {
          id: String(row.id || `proc-${row.batch_code}`),
          batchCode: String(row.batch_code),
          intakeTonnageMt: intake,
          outputTonnageMt: output,
          shrinkageMt: Math.max(0, Number((intake - output).toFixed(2))),
          saltGrade: String(row.salt_grade) as ErpServerState["processingBatches"][number]["saltGrade"],
          iodinePpm: num(row.iodine_ppm),
          moistureAfterPct: num(row.moisture_after_pct),
          warehouseId: String(row.warehouse_id),
          warehouseCode: String(row.warehouse_code),
          supervisorName: String(row.supervisor_name),
          processedAt: new Date(String(row.processed_at)).toISOString(),
        };
      });
  }

  {
    store.inventoryTransfers = transfers.rows
      .filter((row) => SALT_GRADES.has(String(row.salt_grade)))
      .map((row) => ({
        id: String(row.id || `trf-${row.transfer_code}`),
        transferCode: String(row.transfer_code),
        type: String(row.transfer_type) === "SALE_DISPATCH"
          ? "SALE_DISPATCH"
          : String(row.transfer_type) === "SHRINKAGE_ADJUSTMENT"
          ? "SHRINKAGE_ADJUSTMENT"
          : "TRANSFER",
        fromWarehouseCode: String(row.from_warehouse),
        toWarehouseCode: row.to_warehouse ? String(row.to_warehouse) : undefined,
        saltGrade: String(row.salt_grade) as ErpServerState["inventoryTransfers"][number]["saltGrade"],
        quantityMt: num(row.quantity_mt),
        reason: String(row.reason || ""),
        recordedBy: "Warehouse Officer",
        createdAt: new Date(String(row.created_at)).toISOString(),
      }));
  }

  {
    store.mompRoyalties = royalties.rows.map((row) => ({
      id: String(row.id || `momp-${row.period_label}`),
      periodLabel: String(row.period_label),
      extractedMt: num(row.extracted_mt),
      exportedMt: num(row.exported_mt),
      royaltyRateAfnPerMt: num(row.royalty_rate_afn_mt),
      totalRoyaltyAfn: num(row.total_royalty_afn),
      customsBorderRef: String(row.customs_border_ref || ""),
      status: (["PENDING", "FILED", "PAID"].includes(String(row.status))
        ? String(row.status)
        : "PENDING") as ErpServerState["mompRoyalties"][number]["status"],
    }));
  }

  {
    store.attendanceRecords = attendance.rows.map((row) => ({
      id: String(row.id || `att-${String(row.client_sync_id).slice(0, 8)}`),
      clientSyncId: String(row.client_sync_id),
      employeeCode: String(row.employee_code),
      fullName: String(row.full_name),
      shiftCode: (row.shift_code === "SHIFT_B_NIGHT" ? "SHIFT_B_NIGHT" : "SHIFT_A_DAY") as ErpServerState["attendanceRecords"][number]["shiftCode"],
      method: (["BIOMETRIC_FINGERPRINT", "TAZKIRA_RFID", "MANUAL_SUPERVISOR"].includes(String(row.method))
        ? String(row.method)
        : "BIOMETRIC_FINGERPRINT") as ErpServerState["attendanceRecords"][number]["method"],
      checkInAt: new Date(String(row.check_in_at)).toISOString(),
      status: (["PRESENT", "LATE", "ABSENT"].includes(String(row.status))
        ? String(row.status)
        : "PRESENT") as ErpServerState["attendanceRecords"][number]["status"],
      syncState: "SYNCED" as const,
    }));
  }

  {
    store.ppeIssuances = ppe.rows.map((row) => ({
      id: String(row.id),
      employeeCode: String(row.employee_code),
      fullName: String(row.full_name),
      items: String(row.items),
      issuedDate: String(row.issued_date).slice(0, 10),
      inspector: String(row.inspector || "HSE Inspector"),
    }));
  }
}

export async function pushStore(store: ErpServerState, runner?: PgQueryRunner, complete = false): Promise<void> {
  if (!runner) {
    const pool = getPgPool();
    if (!pool) throw new Error("PostgreSQL is not configured.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(784512342)");
      await pushStore(store, client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    return;
  }
  const queryRunner = runner;
  const run = async (sql: string, params: unknown[] = []): Promise<void> => {
    await queryRunner.query(sql, params);
  };
  assignIdentities(store);
  const actor = (await userId(OPERATOR, queryRunner)) || "";
  if (!actor) throw new Error("No active owner is available for PostgreSQL attribution.");

  for (const zone of store.zones) {
    await run(
      `INSERT INTO mine_zones (
         code, region, name_en, name_fa, name_ps, zone_type, gps_coords,
         today_extracted_mt, estimated_reserves_mt, daily_target_mt, is_active
       ) VALUES ($1,$2,$3,$4,$5,$6::zone_type,$7,$8,$9,$10,$11)
       ON CONFLICT (code) DO UPDATE SET
         region = EXCLUDED.region,
         name_en = EXCLUDED.name_en,
         name_fa = EXCLUDED.name_fa,
         name_ps = EXCLUDED.name_ps,
         zone_type = EXCLUDED.zone_type,
         gps_coords = COALESCE(EXCLUDED.gps_coords, mine_zones.gps_coords),
         today_extracted_mt = EXCLUDED.today_extracted_mt,
         estimated_reserves_mt = EXCLUDED.estimated_reserves_mt,
         daily_target_mt = EXCLUDED.daily_target_mt,
         is_active = EXCLUDED.is_active`,
      [
        zone.code,
        zone.region,
        zone.nameEn,
        zone.nameFa,
        zone.namePs,
        zone.zoneType,
        zone.gpsCoords || null,
        zone.todayExtractedMt,
        zone.estimatedReservesMt,
        zone.dailyTargetMt,
        zone.isActive,
      ]
    );
  }

  for (const warehouse of store.warehouses) {
    await run(
      `INSERT INTO warehouses (code, name_en, name_fa, name_ps, location_type, capacity_mt)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (code) DO UPDATE SET
         name_en = EXCLUDED.name_en,
         name_fa = EXCLUDED.name_fa,
         name_ps = EXCLUDED.name_ps,
         location_type = EXCLUDED.location_type,
         capacity_mt = EXCLUDED.capacity_mt`,
      [warehouse.code, warehouse.nameEn, warehouse.nameFa, warehouse.namePs, warehouse.locationType, warehouse.capacityMt]
    );
  }

  await run(
    `INSERT INTO exchange_rates (rate_date, usd_to_afn, source)
     VALUES (CURRENT_DATE, $1, 'ERP')
     ON CONFLICT (rate_date) DO UPDATE SET usd_to_afn = EXCLUDED.usd_to_afn`,
    [store.usdToAfn]
  );

  for (const asset of store.fleetAssets) {
    await run(
      `INSERT INTO equipment_fleet (asset_code, name, category, engine_hours, status, last_service_date, next_service_hours, downtime_hours_month, last_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (asset_code) DO UPDATE SET
         engine_hours = EXCLUDED.engine_hours,
         status = EXCLUDED.status,
         next_service_hours = EXCLUDED.next_service_hours,
         downtime_hours_month = EXCLUDED.downtime_hours_month,
         last_note = EXCLUDED.last_note`,
      [
        asset.assetCode,
        asset.name,
        asset.category,
        asset.engineHours,
        asset.status,
        asset.lastServiceDate || null,
        asset.nextServiceHours,
        asset.downtimeHoursMonth,
        asset.lastNote || null,
      ]
    );
  }

  for (const ticket of store.weighbridgeTickets) {
    const status = ticket.status === "VOIDED" ? "VOID_PENDING" : ticket.status;
    {
      await persistWeighbridgeTicketPg({
        clientSyncId: ticket.clientSyncId,
        ticketNumber: ticket.ticketNumber,
        direction: ticket.direction,
        truckPlate: ticket.truckPlate,
        driverName: ticket.driverName,
        driverTazkira: ticket.driverTazkira,
        saltGrade: ticket.saltGrade,
        destinationType: ticket.destinationType,
        destinationDetail: ticket.destinationDetail,
        grossWeightKg: ticket.grossWeightKg,
        tareWeightKg: ticket.tareWeightKg,
        scaleDeviceId: ticket.scaleDeviceId || "KANTA-GHR-01",
        qrPayloadHash: ticket.qrPayloadHash,
        weighOutAt: new Date(ticket.weighOutAt).toISOString(),
        offlineCreatedAt: ticket.offlineCreatedAt || ticket.weighOutAt,
        zoneCode: ticket.zoneCode,
        operatorEmail: OPERATOR,
        counterpartyName: ticket.counterpartyName,
        paymentMethod: ticket.paymentMethod,
        hawalaRef: ticket.hawalaRef,
        unitPriceAfnPerMt: ticket.unitPriceAfnPerMt,
        lockedUsdToAfn: ticket.lockedUsdToAfn,
        status,
      }, queryRunner);
      if (ticket.status === "VOID_PENDING" || ticket.status === "VOIDED") {
        await voidWeighbridgeTicketPg({
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
          reason: ticket.voidReason || "Void recorded in the ERP ledger",
          approverEmail: ticket.status === "VOIDED" ? OPERATOR : undefined,
        }, queryRunner);
      }
    }
  }

  for (const log of store.extractionLogs) {
    {
      await persistExtractionLogPg({
        clientSyncId: log.clientSyncId,
        zoneCode: log.zoneCode,
        shiftCode: log.shiftCode,
        logDate: log.logDate || new Date(log.offlineCreatedAt).toISOString().slice(0, 10),
        method: log.method,
        rawTonnageMt: log.rawTonnageMt,
        crewLeadName: log.crewLeadName,
        fuelUsedL: log.fuelUsedL,
        engineHoursDelta: log.engineHoursDelta,
        moisturePct: log.moisturePct,
        offlineCreatedAt: log.offlineCreatedAt,
        operatorEmail: OPERATOR,
      }, queryRunner);
    }
  }

  for (const item of store.warehouseStock) {
    await run(
      `INSERT INTO warehouse_stock (warehouse_code, salt_grade, quantity_mt, capacity_mt)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (warehouse_code, salt_grade) DO UPDATE SET
         quantity_mt = EXCLUDED.quantity_mt,
         capacity_mt = EXCLUDED.capacity_mt,
         updated_at = NOW()`,
      [item.warehouseCode, item.saltGrade, item.quantityMt, null]
    );
  }

  for (const transfer of store.inventoryTransfers) {
    await run(
      `INSERT INTO inventory_transfers (transfer_code, transfer_type, from_warehouse, to_warehouse, salt_grade, quantity_mt, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (transfer_code) DO NOTHING`,
      [
        transfer.transferCode,
        transfer.type,
        transfer.fromWarehouseCode,
        transfer.toWarehouseCode || null,
        transfer.saltGrade,
        transfer.quantityMt,
        transfer.reason,
      ]
    );
  }

  for (const batch of store.processingBatches) {
    await run(
      `INSERT INTO processing_batches (
         batch_code, intake_tonnage_mt, output_tonnage_mt, salt_grade, iodine_ppm, moisture_after_pct, warehouse_id, supervisor_id
       )
       SELECT $1,$2,$3,$4::salt_grade,$5,$6, w.id, $7::uuid
       FROM warehouses w WHERE w.code = $8
       ON CONFLICT (batch_code) DO NOTHING`,
      [
        batch.batchCode,
        batch.intakeTonnageMt,
        batch.outputTonnageMt,
        batch.saltGrade,
        batch.iodinePpm,
        batch.moistureAfterPct,
        actor,
        batch.warehouseCode,
      ]
    );
  }

  for (const customer of store.customers) {
    await run(
      `INSERT INTO customers (code, company_name, customer_type, credit_limit_usd, credit_limit_afn, outstanding_afn, preferred_currency, phone)
       VALUES ($1,$2,$3,$4,$5,$6,'AFN',$7)
       ON CONFLICT (code) DO UPDATE SET
         credit_limit_afn = EXCLUDED.credit_limit_afn,
         outstanding_afn = EXCLUDED.outstanding_afn`,
      [
        customer.code,
        customer.companyName,
        customer.customerType,
        Math.round((customer.creditLimitAfn / Math.max(store.usdToAfn, 1)) * 100) / 100,
        customer.creditLimitAfn,
        customer.outstandingAfn,
        customer.phone || null,
      ]
    );
  }

  for (const contract of store.contracts) {
    await run(
      `INSERT INTO tonnage_contracts (contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt, currency, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (contract_code) DO UPDATE SET
         delivered_mt = EXCLUDED.delivered_mt,
         status = EXCLUDED.status`,
      [
        contract.contractCode,
        contract.customerName,
        contract.saltGrade,
        contract.contractedMt,
        contract.deliveredMt,
        contract.tierPriceAfnPerMt,
        contract.currency,
        contract.status,
      ]
    );
  }

  const rate = await queryRunner.query("SELECT id FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  const rateId = rate.rows[0]?.id ? String(rate.rows[0].id) : null;

  if (complete) {
  for (const account of store.glAccounts) {
    await run(
      `INSERT INTO chart_of_accounts (code, name, account_type)
       VALUES ($1,$2,$3)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, account_type = EXCLUDED.account_type`,
      [account.code, account.name, account.accountType]
    );
  }

  for (const journal of store.journals) {
    const saved = await queryRunner.query(
      `INSERT INTO journal_entries (entry_number, reversal_of, entry_date, memo, posted_by)
       VALUES ($1,$2,$3,$4,$5::uuid)
       ON CONFLICT (entry_number) DO UPDATE SET reversal_of = EXCLUDED.reversal_of, entry_date = EXCLUDED.entry_date, memo = EXCLUDED.memo
       RETURNING id`,
      [journal.entryNumber, journal.reversalOf || null, journal.entryDate, journal.memo, actor]
    );
    const journalId = saved.rows[0]?.id;
    if (!journalId) throw new Error(`Unable to restore journal ${journal.entryNumber}.`);
    await run("DELETE FROM journal_lines WHERE journal_id = $1", [journalId]);
    await run(
      `INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn)
       VALUES ($1,$2,$3,0), ($1,$4,0,$3)`,
      [journalId, journal.debitAccountCode, journal.amountAfn, journal.creditAccountCode]
    );
  }

  for (const expense of store.mineExpenses) {
    await run(
      `INSERT INTO mine_expenses (
         expense_code, category, description, payee, amount_afn,
         payment_account_code, receipt_ref, recorded_by, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::uuid,$9)
       ON CONFLICT (expense_code) DO UPDATE SET
         category = EXCLUDED.category, description = EXCLUDED.description,
         payee = EXCLUDED.payee, amount_afn = EXCLUDED.amount_afn,
         payment_account_code = EXCLUDED.payment_account_code, receipt_ref = EXCLUDED.receipt_ref`,
      [expense.expenseCode, expense.category, expense.description, expense.payee, expense.amountAfn, expense.paymentAccountCode, expense.receiptRef || null, actor, expense.recordedAt]
    );
  }
  }

  for (const invoice of store.invoices) {
    if (!rateId || invoice.quantityMt <= 0) continue;
    await run(
      `INSERT INTO invoices (
         invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
         unit_price, quantity_mt, subtotal_amount, status, issued_by, paid_afn
       )
       SELECT $1, c.id, t.id, 'AFN', $2::uuid, $3, $4, $5, $6, $7, $8::uuid, $9
       FROM customers c
       LEFT JOIN weighbridge_tickets t ON t.ticket_number = $10
       WHERE c.company_name = $11
       ON CONFLICT (invoice_number) DO UPDATE SET
         paid_afn = EXCLUDED.paid_afn,
         status = EXCLUDED.status`,
      [
        invoice.invoiceNumber,
        rateId,
        invoice.lockedUsdToAfn || store.usdToAfn,
        invoice.totalAfn / invoice.quantityMt,
        invoice.quantityMt,
        invoice.totalAfn,
        invoice.status,
        actor,
        invoice.paidAfn,
        invoice.ticketNumber,
        invoice.customerName,
      ]
    );
  }

  for (const entry of store.financialLedger) {
    {
      await persistFinancialEntryPg({ ...entry, clientSyncId: entry.clientSyncId }, OPERATOR, queryRunner);
    }
  }

  for (const royalty of store.mompRoyalties) {
    const match = /^(\d{4})-(\d{2})/.exec(royalty.periodLabel);
    const start = match ? `${match[1]}-${match[2]}-01` : new Date().toISOString().slice(0, 10);
    const end = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).toISOString().slice(0, 10) : start;
    await run(
      `INSERT INTO momp_royalty_assessments (
         period_label, period_start, period_end, extracted_mt, exported_mt, royalty_rate_afn_mt, total_royalty_afn, customs_border_ref, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (period_label) DO UPDATE SET status = EXCLUDED.status`,
      [
        royalty.periodLabel,
        start,
        end,
        royalty.extractedMt,
        royalty.exportedMt,
        royalty.royaltyRateAfnPerMt,
        royalty.totalRoyaltyAfn,
        royalty.customsBorderRef,
        royalty.status,
      ]
    );
  }

  for (const employee of store.payrollRecords) {
    await run(
      `INSERT INTO employees (
         employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn,
         days_worked, advances_deduction_afn, salary_status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (employee_code) DO UPDATE SET
         days_worked = EXCLUDED.days_worked,
         daily_wage_afn = EXCLUDED.daily_wage_afn,
         ton_bonus_afn = EXCLUDED.ton_bonus_afn,
         advances_deduction_afn = EXCLUDED.advances_deduction_afn,
         salary_status = EXCLUDED.salary_status`,
      [
        employee.employeeCode,
        employee.fullName,
        employee.tazkiraNo || employee.employeeCode,
        employee.roleTitle,
        employee.dailyWageAfn,
        employee.tonBonusAfn,
        employee.daysWorked,
        employee.advancesDeductionAfn,
        employee.salaryStatus === "PAID" ? "PAID" : "UNPAID",
      ]
    );
  }

  for (const row of store.attendanceRecords) {
    await run(
      `INSERT INTO attendance_records (client_sync_id, employee_code, full_name, shift_code, method, check_in_at, status, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [row.clientSyncId, row.employeeCode, row.fullName, row.shiftCode, row.method, row.checkInAt, row.status, actor]
    );
  }

  for (const ppe of store.ppeIssuances) {
    await run(
      `INSERT INTO ppe_issuances (employee_code, full_name, items, issued_date, inspector)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (employee_code, issued_date, items) DO NOTHING`,
      [ppe.employeeCode, ppe.fullName, ppe.items, ppe.issuedDate, ppe.inspector]
    );
  }

  for (const incident of store.hseIncidents) {
    await run(
      `INSERT INTO hse_incidents (client_sync_id, zone_id, incident_type, severity, description, ppe_compliant, reported_by, reported_at)
       SELECT $1, z.id, $3, $4::hse_severity, $5, $6, $7, $8
       FROM mine_zones z WHERE z.code = $2
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [
        incident.clientSyncId,
        incident.zoneCode,
        incident.incidentType,
        incident.severity,
        incident.description,
        incident.ppeCompliant,
        actor,
        incident.reportedAt,
      ]
    );
  }

  if (complete) {
  for (const bill of store.supplierBills) {
    await run(
      `INSERT INTO supplier_bills (bill_number, supplier_name, category, amount_afn, due_date, status, payment_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (bill_number) DO UPDATE SET
         supplier_name = EXCLUDED.supplier_name, category = EXCLUDED.category,
         amount_afn = EXCLUDED.amount_afn, due_date = EXCLUDED.due_date,
         status = EXCLUDED.status, payment_ref = EXCLUDED.payment_ref`,
      [bill.billNumber, bill.supplierName, bill.category, bill.amountAfn, bill.dueDate, bill.status, bill.paymentRef || null]
    );
  }

  for (const test of store.qcLabTests) {
    await run(
      `INSERT INTO qc_lab_tests (
         test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct,
         iodine_ppm, insoluble_pct, status, tested_by, tested_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (test_code) DO UPDATE SET
         batch_code = EXCLUDED.batch_code, salt_grade = EXCLUDED.salt_grade,
         nacl_purity_pct = EXCLUDED.nacl_purity_pct, moisture_pct = EXCLUDED.moisture_pct,
         iodine_ppm = EXCLUDED.iodine_ppm, insoluble_pct = EXCLUDED.insoluble_pct,
         status = EXCLUDED.status, tested_by = EXCLUDED.tested_by, tested_at = EXCLUDED.tested_at`,
      [test.testCode, test.batchCode, test.saltGrade, test.naClPurityPct, test.moisturePct, test.iodinePpm, test.insolublePct, test.status, test.testedBy, test.testedAt]
    );
  }

  for (const shipment of store.exportShipments) {
    await run(
      `INSERT INTO export_shipments (
         shipment_code, customs_decl_no, border_post, buyer_name, truck_plate,
         tonnage_mt, freight_afn, status, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (shipment_code) DO UPDATE SET
         customs_decl_no = EXCLUDED.customs_decl_no, border_post = EXCLUDED.border_post,
         buyer_name = EXCLUDED.buyer_name, truck_plate = EXCLUDED.truck_plate,
         tonnage_mt = EXCLUDED.tonnage_mt, freight_afn = EXCLUDED.freight_afn,
         status = EXCLUDED.status, updated_at = EXCLUDED.updated_at`,
      [shipment.shipmentCode, shipment.customsDeclNo, shipment.borderPost, shipment.buyerName, shipment.truckPlate, shipment.tonnageMt, shipment.freightAfn, shipment.status, shipment.updatedAt]
    );
  }

  for (const item of store.consumables) {
    await run(
      `INSERT INTO consumable_items (sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (sku_code) DO UPDATE SET
         item_name = EXCLUDED.item_name, category = EXCLUDED.category, unit = EXCLUDED.unit,
         stock_qty = EXCLUDED.stock_qty, reorder_level = EXCLUDED.reorder_level,
         unit_cost_afn = EXCLUDED.unit_cost_afn, updated_at = NOW()`,
      [item.skuCode, item.itemName, item.category, item.unit, item.stockQty, item.reorderLevel, item.unitCostAfn]
    );
  }

  for (const obligation of store.governmentObligations) {
    await run(
      `INSERT INTO government_obligations (
         obligation_code, title, obligation_type, category, ministry_or_agency,
         budget_or_due_afn, paid_or_spent_afn, due_date, status, reference_doc
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (obligation_code) DO UPDATE SET
         title = EXCLUDED.title, obligation_type = EXCLUDED.obligation_type,
         category = EXCLUDED.category, ministry_or_agency = EXCLUDED.ministry_or_agency,
         budget_or_due_afn = EXCLUDED.budget_or_due_afn,
         paid_or_spent_afn = EXCLUDED.paid_or_spent_afn, due_date = EXCLUDED.due_date,
         status = EXCLUDED.status, reference_doc = EXCLUDED.reference_doc, updated_at = NOW()`,
      [obligation.obligationCode, obligation.title, obligation.obligationType, obligation.category, obligation.ministryOrAgency, obligation.budgetOrDueAfn, obligation.paidOrSpentAfn, obligation.dueDate, obligation.status, obligation.referenceDoc || null]
    );
  }
  }
}

let pushChain: Promise<void> = Promise.resolve();

export function schedulePgPush(store: ErpServerState) {
  const snapshot = structuredClone(store);
  pushChain = pushChain.catch(() => undefined).then(() => pushStore(snapshot));
  void pushChain.catch((error) => {
    console.error("pg-mirror push failed", error instanceof Error ? error.message : error);
  });
}

export async function flushPgPush(): Promise<void> {
  try {
    await pushChain;
  } catch (error) {
    pushChain = Promise.resolve();
    throw error;
  }
}

export async function restoreStoreSnapshotPg(
  store: ErpServerState,
  actor: StoreActor,
  replace = false
): Promise<void> {
  await flushPgPush();
  const pool = getPgPool();
  if (!pool) throw new Error("PostgreSQL is not configured.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(784512342)");
    await client.query("SELECT set_config('erp.actor_id', $1, true)", [actor.id]);
    if (replace) {
      await client.query("ALTER TABLE weighbridge_tickets DISABLE TRIGGER USER");
      await client.query("ALTER TABLE financial_ledger DISABLE TRIGGER USER");
      for (const table of [
        "journal_lines",
        "journal_entries",
        "invoices",
        "financial_ledger",
        "processing_batches",
        "inventory_transfers",
        "warehouse_stock",
        "hse_incidents",
        "extraction_logs",
        "attendance_records",
        "ppe_issuances",
        "momp_royalty_assessments",
        "supplier_bills",
        "qc_lab_tests",
        "export_shipments",
        "consumable_items",
        "government_obligations",
        "mine_expenses",
        "employees",
        "weighbridge_tickets",
        "tonnage_contracts",
        "customers",
        "equipment_fleet",
        "mine_zones",
        "chart_of_accounts",
      ]) {
        await client.query(`DELETE FROM ${table}`);
      }
      await client.query(
        "DELETE FROM warehouses w WHERE NOT EXISTS (SELECT 1 FROM inventory_ledger i WHERE i.warehouse_id = w.id)"
      );
    }
    await pushStore(store, client, true);
    if (replace) {
      await client.query("ALTER TABLE weighbridge_tickets ENABLE TRIGGER USER");
      await client.query("ALTER TABLE financial_ledger ENABLE TRIGGER USER");
    }
    await client.query(
      `INSERT INTO app_settings (
         id, company_name, momp_license_no, tax_id_tin, scale_device_id,
         momp_royalty_rate_afn_mt, default_margin_pct
       ) VALUES (1,$1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET
         company_name = EXCLUDED.company_name,
         momp_license_no = EXCLUDED.momp_license_no,
         tax_id_tin = EXCLUDED.tax_id_tin,
         scale_device_id = EXCLUDED.scale_device_id,
         momp_royalty_rate_afn_mt = EXCLUDED.momp_royalty_rate_afn_mt,
         default_margin_pct = EXCLUDED.default_margin_pct,
         updated_at = NOW()`,
      [
        store.appSettings.companyName,
        store.appSettings.mompLicenseNo,
        store.appSettings.taxIdTin,
        store.appSettings.scaleDeviceId,
        store.appSettings.mompRoyaltyRateAfnPerMt,
        store.appSettings.defaultMarginPct,
      ]
    );
    for (const operator of store.operators) {
      await client.query(
        `INSERT INTO users (full_name, email, role, password_hash, is_active, phone)
         VALUES ($2,$1,$3::user_role,'DISABLED',$4,$5)
         ON CONFLICT (email) DO UPDATE SET
           full_name = EXCLUDED.full_name, role = EXCLUDED.role,
           is_active = EXCLUDED.is_active, phone = EXCLUDED.phone, updated_at = NOW()`,
        [operator.email, operator.fullName, operator.role, operator.isActive, operator.phone || null]
      );
    }
    await client.query(
      `INSERT INTO audit_logs (table_name, record_id, action, new_data, actor_id)
       VALUES ('erp_store', $1, 'ADMIN_RESTORE_BACKUP', $2::jsonb, $3::uuid)`,
      [
        `BACKUP-${new Date().toISOString().slice(0, 10)}`,
        JSON.stringify({ restoredAt: new Date().toISOString(), actor: actor.email }),
        actor.id,
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
