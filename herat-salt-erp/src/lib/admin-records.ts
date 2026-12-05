import { StoreActor } from "@/lib/actor";
import { getPgPool, hashPasswordScrypt } from "@/lib/db";
import { isAdminEntity, type AdminEntity } from "@/lib/admin-schema";
import { erpStore, generateQrHash, persistErpStore } from "@/lib/server-store";
import type { PoolClient } from "pg";
import type {
  AttendanceRecord,
  AuditLogEntry,
  ConsumableItem,
  CustomerAccount,
  EmployeePayrollRecord,
  ExportShipment,
  ExtractionLog,
  FinancialEntry,
  FleetAsset,
  GlAccount,
  GovernmentObligation,
  HseIncident,
  InventoryTransfer,
  InvoiceRecord,
  JournalRecord,
  MineExpense,
  MineZone,
  MompRoyaltyAssessment,
  OperatorAccount,
  PpeIssuance,
  ProcessingBatch,
  QcLabTest,
  SaltGrade,
  SupplierBill,
  TonnageContract,
  UserRole,
  Warehouse,
  WeighbridgeTicket,
} from "@/types/erp";

function requireAdmin(actor: StoreActor) {
  if (actor.role !== "MINE_OWNER") {
    throw new Error("RBAC: Only the Mine Owner (Admin) can edit or delete records.");
  }
}

function assertMutableEntity(entity: AdminEntity) {
  if (entity === "invoices") throw new Error("Invoices are immutable. Use the credit-note operation instead.");
  if (entity === "financialLedger" || entity === "journals") {
    throw new Error("Financial records are immutable. Post a reversing journal instead.");
  }
}

function str(val: unknown, fallback = ""): string {
  const s = String(val ?? fallback).trim();
  return s.slice(0, 500);
}

function reqStr(val: unknown, label: string): string {
  const s = str(val);
  if (!s) throw new Error(`${label} is required.`);
  return s;
}

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function nonNeg(val: unknown, label: string, fallback = 0): number {
  const n = val === undefined || val === null || val === "" ? fallback : Number(val);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be zero or greater.`);
  return n;
}

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  const s = String(val ?? "").trim() as T;
  return allowed.includes(s) ? s : fallback;
}

function recordAudit(actor: StoreActor, tableName: string, recordRef: string, action: "ADMIN_UPDATE" | "ADMIN_DELETE", summary: string) {
  erpStore.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tableName,
    recordRef,
    action,
    summary,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
}

async function withPgTx(fn: (client: PoolClient) => Promise<void>): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await fn(client);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function withTriggersBypassed(
  client: PoolClient,
  table: "weighbridge_tickets" | "financial_ledger",
  fn: () => Promise<void>
): Promise<void> {
  // Static allowlisted DDL only — never dynamic user input
  if (table === "weighbridge_tickets") {
    await client.query("ALTER TABLE weighbridge_tickets DISABLE TRIGGER USER");
    try {
      await fn();
    } finally {
      await client.query("ALTER TABLE weighbridge_tickets ENABLE TRIGGER USER");
    }
  } else {
    await client.query("ALTER TABLE financial_ledger DISABLE TRIGGER USER");
    try {
      await fn();
    } finally {
      await client.query("ALTER TABLE financial_ledger ENABLE TRIGGER USER");
    }
  }
}

const SALT_GRADES: readonly SaltGrade[] = [
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
];

const ROLES: readonly UserRole[] = [
  "MINE_OWNER",
  "SITE_OPS_MANAGER",
  "WEIGHBRIDGE_CLERK",
  "WAREHOUSE_OFFICER",
  "FINANCE_OFFICER",
  "HSE_COMPLIANCE_OFFICER",
];

export async function updateAdminRecord(
  actor: StoreActor,
  entityRaw: string,
  keyRaw: string,
  data: Record<string, unknown>
): Promise<{ entity: AdminEntity; key: string; record: unknown }> {
  requireAdmin(actor);
  if (!isAdminEntity(entityRaw)) throw new Error("Unknown entity collection.");
  const entity: AdminEntity = entityRaw;
  const key = str(keyRaw);
  if (!key) throw new Error("Record key is required.");
  assertMutableEntity(entity);

  switch (entity) {
    case "zones": {
      const target = erpStore.zones.find((z) => z.code === key || z.id === key);
      if (!target) throw new Error("Quarry zone not found.");
      const nameEn = reqStr(data.nameEn ?? target.nameEn, "English name");
      const next: MineZone = {
        ...target,
        region: pickEnum(data.region, ["Ghoryan", "Kuhsan"] as const, target.region),
        zoneType: pickEnum(data.zoneType, ["PIT", "TUNNEL", "BRINE_PAN"] as const, target.zoneType),
        nameEn,
        nameFa: str(data.nameFa ?? target.nameFa) || nameEn,
        namePs: str(data.namePs ?? target.namePs) || nameEn,
        gpsCoords: str(data.gpsCoords ?? target.gpsCoords),
        dailyTargetMt: nonNeg(data.dailyTargetMt, "Daily target", target.dailyTargetMt),
        todayExtractedMt: nonNeg(data.todayExtractedMt, "Today extracted", target.todayExtractedMt),
        estimatedReservesMt: nonNeg(data.estimatedReservesMt, "Reserves", target.estimatedReservesMt),
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : target.isActive,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE mine_zones SET
             region = $2, name_en = $3, name_fa = $4, name_ps = $5,
             zone_type = $6::zone_type, gps_coords = $7,
             daily_target_mt = $8, today_extracted_mt = $9,
             estimated_reserves_mt = $10, is_active = $11
           WHERE code = $1`,
          [next.code, next.region, next.nameEn, next.nameFa, next.namePs, next.zoneType, next.gpsCoords, next.dailyTargetMt, next.todayExtractedMt, next.estimatedReservesMt, next.isActive]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "mine_zones", next.code, "ADMIN_UPDATE", `Admin updated quarry zone ${next.code}`);
      persistErpStore(false);
      return { entity, key: next.code, record: target };
    }

    case "fleetAssets": {
      const target = erpStore.fleetAssets.find((f) => f.id === key || f.assetCode === key);
      if (!target) throw new Error("Fleet asset not found.");
      const next: FleetAsset = {
        ...target,
        name: reqStr(data.name ?? target.name, "Machine name"),
        category: pickEnum(data.category, ["EXCAVATOR", "DUMP_TRUCK", "LOADER", "CRUSHER", "GENERATOR"] as const, target.category),
        status: pickEnum(data.status, ["OPERATIONAL", "SERVICE_DUE", "MAINTENANCE", "DOWN"] as const, target.status),
        engineHours: nonNeg(data.engineHours, "Engine hours", target.engineHours),
        nextServiceHours: nonNeg(data.nextServiceHours, "Next service hours", target.nextServiceHours),
        downtimeHoursMonth: nonNeg(data.downtimeHoursMonth, "Downtime hours", target.downtimeHoursMonth),
        lastServiceDate: str(data.lastServiceDate ?? target.lastServiceDate),
        lastNote: str(data.lastNote ?? target.lastNote) || undefined,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE equipment_fleet SET
             name = $2, category = $3, status = $4, engine_hours = $5,
             next_service_hours = $6, downtime_hours_month = $7, last_service_date = $8
           WHERE asset_code = $1`,
          [next.assetCode, next.name, next.category, next.status, next.engineHours, next.nextServiceHours, next.downtimeHoursMonth, next.lastServiceDate || null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "equipment_fleet", next.assetCode, "ADMIN_UPDATE", `Admin updated machine ${next.assetCode}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "extractionLogs": {
      const target = erpStore.extractionLogs.find((l) => l.id === key || l.clientSyncId === key);
      if (!target) throw new Error("Extraction log not found.");
      const zoneCode = reqStr(data.zoneCode ?? target.zoneCode, "Zone code").toUpperCase();
      const zone = erpStore.zones.find((z) => z.code.toUpperCase() === zoneCode);
      const rawTonnageMt = nonNeg(data.rawTonnageMt, "Raw tonnage", target.rawTonnageMt);
      if (rawTonnageMt <= 0) throw new Error("Raw tonnage must be greater than zero.");
      const next: ExtractionLog = {
        ...target,
        zoneCode,
        zoneId: zone?.id ?? target.zoneId,
        shiftCode: pickEnum(data.shiftCode, ["SHIFT_A_DAY", "SHIFT_B_NIGHT"] as const, target.shiftCode),
        logDate: str(data.logDate ?? target.logDate) || target.logDate,
        method: pickEnum(data.method, ["ROCK_BLASTING_CUTTING", "SOLAR_EVAPORATION"] as const, target.method),
        rawTonnageMt,
        crewLeadName: reqStr(data.crewLeadName ?? target.crewLeadName, "Crew lead"),
        equipmentCode: str(data.equipmentCode ?? target.equipmentCode),
        fuelUsedL: nonNeg(data.fuelUsedL, "Fuel used", target.fuelUsedL),
        engineHoursDelta: nonNeg(data.engineHoursDelta, "Engine hours", target.engineHoursDelta),
        moisturePct: nonNeg(data.moisturePct, "Moisture", target.moisturePct),
        notes: str(data.notes ?? target.notes) || undefined,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE extraction_logs SET
             zone_id = COALESCE((SELECT id FROM mine_zones WHERE code = $2 LIMIT 1), zone_id),
             shift_code = $3, log_date = $4::date, method = $5::extraction_method,
             raw_tonnage_mt = $6, crew_lead_name = $7, fuel_used_l = $8,
             engine_hours_delta = $9, moisture_pct = $10, notes = $11
           WHERE client_sync_id::text = $1 OR id::text = $1`,
          [target.clientSyncId || target.id, next.zoneCode, next.shiftCode, next.logDate, next.method, next.rawTonnageMt, next.crewLeadName, next.fuelUsedL, next.engineHoursDelta, next.moisturePct, next.notes ?? null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "extraction_logs", next.zoneCode, "ADMIN_UPDATE", `Admin updated extraction log (${next.rawTonnageMt} MT)`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "weighbridgeTickets": {
      const target = erpStore.weighbridgeTickets.find((t) => t.id === key || t.ticketNumber === key);
      if (!target) throw new Error("Weighbridge ticket not found.");
      const grossWeightKg = nonNeg(data.grossWeightKg, "Gross weight", target.grossWeightKg);
      const tareWeightKg = nonNeg(data.tareWeightKg, "Tare weight", target.tareWeightKg);
      if (grossWeightKg <= tareWeightKg) throw new Error("Gross weight must exceed tare weight.");
      const netWeightKg = grossWeightKg - tareWeightKg;
      const truckPlate = reqStr(data.truckPlate ?? target.truckPlate, "Truck plate").toUpperCase();
      const next: WeighbridgeTicket = {
        ...target,
        direction: pickEnum(data.direction, ["OUTBOUND_DISPATCH", "INBOUND_SUPPLY"] as const, target.direction),
        status: pickEnum(data.status, ["ACTIVE", "VOID_PENDING", "VOIDED"] as const, target.status),
        truckPlate,
        driverName: reqStr(data.driverName ?? target.driverName, "Driver name"),
        driverTazkira: str(data.driverTazkira ?? target.driverTazkira),
        counterpartyName: reqStr(data.counterpartyName ?? target.counterpartyName, "Counterparty"),
        saltGrade: pickEnum(data.saltGrade, SALT_GRADES, target.saltGrade),
        destinationType: pickEnum(data.destinationType, ["HERAT_LOCAL", "DOMESTIC_PROVINCE", "ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT"] as const, target.destinationType),
        destinationDetail: str(data.destinationDetail ?? target.destinationDetail),
        zoneCode: str(data.zoneCode ?? target.zoneCode) || undefined,
        grossWeightKg,
        tareWeightKg,
        netWeightKg,
        unitPriceAfnPerMt: nonNeg(data.unitPriceAfnPerMt, "Unit price", target.unitPriceAfnPerMt),
        paymentMethod: pickEnum(data.paymentMethod, ["CASH", "BANK_TRANSFER", "HAWALA"] as const, target.paymentMethod || "CASH"),
        hawalaRef: str(data.hawalaRef ?? target.hawalaRef) || undefined,
        voidReason: str(data.voidReason ?? target.voidReason) || undefined,
        qrPayloadHash: generateQrHash({
          ticketNumber: target.ticketNumber,
          truckPlate,
          netWeightKg,
          weighOutAt: target.weighOutAt,
        }),
      };
      await withPgTx(async (client) => {
        await withTriggersBypassed(client, "weighbridge_tickets", async () => {
          await client.query(
            `UPDATE weighbridge_tickets SET
               direction = $2::ticket_direction,
               status = $3::ticket_status,
               truck_plate = $4,
               driver_name = $5,
               driver_tazkira = $6,
               supplier_name = $7,
               salt_grade = $8::salt_grade,
               destination_type = $9::destination_type,
               destination_detail = $10,
               gross_weight_kg = $11,
               tare_weight_kg = $12,
               qr_payload_hash = $13,
               void_reason = $14
             WHERE ticket_number = $1`,
            [
              next.ticketNumber,
              next.direction,
              next.status,
              next.truckPlate,
              next.driverName,
              next.driverTazkira,
              next.counterpartyName,
              next.saltGrade,
              next.destinationType,
              next.destinationDetail,
              next.grossWeightKg,
              next.tareWeightKg,
              next.qrPayloadHash,
              next.voidReason ?? null,
            ]
          );
        });
      });
      Object.assign(target, next);
      recordAudit(actor, "weighbridge_tickets", next.ticketNumber, "ADMIN_UPDATE", `Admin updated ticket ${next.ticketNumber}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "warehouses": {
      const target = erpStore.warehouses.find((w) => w.code === key || w.id === key);
      if (!target) throw new Error("Warehouse not found.");
      const nameEn = reqStr(data.nameEn ?? target.nameEn, "English name");
      const next: Warehouse = {
        ...target,
        nameEn,
        nameFa: str(data.nameFa ?? target.nameFa) || nameEn,
        namePs: str(data.namePs ?? target.namePs) || nameEn,
        locationType: pickEnum(data.locationType, ["ON_SITE_STOCKPILE", "HERAT_CITY_DEPOT", "BORDER_STAGING"] as const, target.locationType),
        capacityMt: nonNeg(data.capacityMt, "Capacity", target.capacityMt),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE warehouses SET name_en = $2, name_fa = $3, name_ps = $4, location_type = $5, capacity_mt = $6 WHERE code = $1`,
          [next.code, next.nameEn, next.nameFa, next.namePs, next.locationType, next.capacityMt]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "warehouses", next.code, "ADMIN_UPDATE", `Admin updated warehouse ${next.code}`);
      persistErpStore(false);
      return { entity, key: next.code, record: target };
    }

    case "warehouseStock": {
      const [warehouseCode, saltGrade] = key.split("::");
      const target = erpStore.warehouseStock.find((s) => s.warehouseCode === warehouseCode && s.saltGrade === saltGrade);
      if (!target) throw new Error("Warehouse stock item not found.");
      const quantityMt = nonNeg(data.quantityMt, "Quantity (MT)", target.quantityMt);
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE warehouse_stock SET quantity_mt = $3, updated_at = NOW() WHERE warehouse_code = $1 AND salt_grade = $2`,
          [target.warehouseCode, target.saltGrade, quantityMt]
        );
      });
      target.quantityMt = quantityMt;
      recordAudit(actor, "warehouse_stock", `${target.warehouseCode}:${target.saltGrade}`, "ADMIN_UPDATE", `Admin set stock to ${quantityMt} MT`);
      persistErpStore(false);
      return { entity, key, record: target };
    }

    case "processingBatches": {
      const target = erpStore.processingBatches.find((b) => b.id === key || b.batchCode === key);
      if (!target) throw new Error("Processing batch not found.");
      const intakeTonnageMt = nonNeg(data.intakeTonnageMt, "Intake tonnage", target.intakeTonnageMt);
      const outputTonnageMt = nonNeg(data.outputTonnageMt, "Output tonnage", target.outputTonnageMt);
      if (intakeTonnageMt <= 0 || outputTonnageMt <= 0) throw new Error("Intake and output must be greater than zero.");
      const warehouseCode = reqStr(data.warehouseCode ?? target.warehouseCode, "Warehouse code");
      const wh = erpStore.warehouses.find((w) => w.code === warehouseCode);
      const next: ProcessingBatch = {
        ...target,
        saltGrade: pickEnum(data.saltGrade, SALT_GRADES, target.saltGrade),
        warehouseCode,
        warehouseId: wh?.id ?? target.warehouseId,
        intakeTonnageMt,
        outputTonnageMt,
        shrinkageMt: Math.max(0, Math.round((intakeTonnageMt - outputTonnageMt) * 1000) / 1000),
        iodinePpm: nonNeg(data.iodinePpm, "Iodine ppm", target.iodinePpm),
        moistureAfterPct: nonNeg(data.moistureAfterPct, "Moisture", target.moistureAfterPct),
        supervisorName: str(data.supervisorName ?? target.supervisorName) || target.supervisorName,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE processing_batches SET
             intake_tonnage_mt = $2, output_tonnage_mt = $3, salt_grade = $4::salt_grade,
             iodine_ppm = $5, moisture_after_pct = $6,
             warehouse_id = COALESCE((SELECT id FROM warehouses WHERE code = $7 LIMIT 1), warehouse_id)
           WHERE batch_code = $1`,
          [next.batchCode, next.intakeTonnageMt, next.outputTonnageMt, next.saltGrade, next.iodinePpm, next.moistureAfterPct, next.warehouseCode]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "processing_batches", next.batchCode, "ADMIN_UPDATE", `Admin updated batch ${next.batchCode}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "inventoryTransfers": {
      const target = erpStore.inventoryTransfers.find((t) => t.id === key || t.transferCode === key);
      if (!target) throw new Error("Inventory transfer not found.");
      const next: InventoryTransfer = {
        ...target,
        type: pickEnum(data.type, ["TRANSFER", "SHRINKAGE_ADJUSTMENT"] as const, target.type),
        fromWarehouseCode: reqStr(data.fromWarehouseCode ?? target.fromWarehouseCode, "From warehouse"),
        toWarehouseCode: str(data.toWarehouseCode ?? target.toWarehouseCode) || undefined,
        saltGrade: pickEnum(data.saltGrade, SALT_GRADES, target.saltGrade),
        quantityMt: nonNeg(data.quantityMt, "Quantity", target.quantityMt),
        reason: reqStr(data.reason ?? target.reason, "Reason"),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE inventory_transfers SET
             transfer_type = $2, from_warehouse = $3, to_warehouse = $4,
             salt_grade = $5, quantity_mt = $6, reason = $7
           WHERE transfer_code = $1`,
          [next.transferCode, next.type, next.fromWarehouseCode, next.toWarehouseCode ?? null, next.saltGrade, next.quantityMt, next.reason]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "inventory_transfers", next.transferCode, "ADMIN_UPDATE", `Admin updated transfer ${next.transferCode}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "customers": {
      const target = erpStore.customers.find((c) => c.code === key || c.id === key);
      if (!target) throw new Error("Customer not found.");
      const next: CustomerAccount = {
        ...target,
        companyName: reqStr(data.companyName ?? target.companyName, "Company name"),
        customerType: pickEnum(data.customerType, ["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"] as const, target.customerType),
        phone: str(data.phone ?? target.phone),
        preferredCurrency: pickEnum(data.preferredCurrency, ["AFN", "USD"] as const, target.preferredCurrency),
        creditLimitAfn: nonNeg(data.creditLimitAfn, "Credit limit", target.creditLimitAfn),
        outstandingAfn: nonNeg(data.outstandingAfn, "Outstanding balance", target.outstandingAfn),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE customers SET
             company_name = $2, customer_type = $3, phone = $4,
             preferred_currency = $5::currency_code, credit_limit_afn = $6, outstanding_afn = $7
           WHERE code = $1`,
          [next.code, next.companyName, next.customerType, next.phone || null, next.preferredCurrency, next.creditLimitAfn, next.outstandingAfn]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "customers", next.code, "ADMIN_UPDATE", `Admin updated customer ${next.companyName}`);
      persistErpStore(false);
      return { entity, key: next.code, record: target };
    }

    case "contracts": {
      const target = erpStore.contracts.find((c) => c.contractCode === key || c.id === key);
      if (!target) throw new Error("Contract not found.");
      const next: TonnageContract = {
        ...target,
        customerName: reqStr(data.customerName ?? target.customerName, "Customer name"),
        saltGrade: pickEnum(data.saltGrade, SALT_GRADES, target.saltGrade),
        contractedMt: nonNeg(data.contractedMt, "Contracted MT", target.contractedMt),
        deliveredMt: nonNeg(data.deliveredMt, "Delivered MT", target.deliveredMt),
        tierPriceAfnPerMt: nonNeg(data.tierPriceAfnPerMt, "Tier price", target.tierPriceAfnPerMt),
        currency: pickEnum(data.currency, ["AFN", "USD"] as const, target.currency),
        validUntil: str(data.validUntil ?? target.validUntil),
        status: pickEnum(data.status, ["ACTIVE", "COMPLETED"] as const, target.status),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE tonnage_contracts SET
             customer_name = $2, salt_grade = $3, contracted_mt = $4, delivered_mt = $5,
             tier_price_afn_per_mt = $6, currency = $7, valid_until = $8, status = $9
           WHERE contract_code = $1`,
          [next.contractCode, next.customerName, next.saltGrade, next.contractedMt, next.deliveredMt, next.tierPriceAfnPerMt, next.currency, next.validUntil || null, next.status]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "tonnage_contracts", next.contractCode, "ADMIN_UPDATE", `Admin updated contract ${next.contractCode}`);
      persistErpStore(false);
      return { entity, key: next.contractCode, record: target };
    }

    case "invoices": {
      const target = erpStore.invoices.find((i) => i.invoiceNumber === key || i.id === key);
      if (!target) throw new Error("Invoice not found.");
      const quantityMt = nonNeg(data.quantityMt, "Quantity", target.quantityMt);
      const totalAfn = nonNeg(data.totalAfn, "Total AFN", target.totalAfn);
      const paidAfn = nonNeg(data.paidAfn, "Paid AFN", target.paidAfn);
      const next: InvoiceRecord = {
        ...target,
        customerName: reqStr(data.customerName ?? target.customerName, "Customer name"),
        ticketNumber: str(data.ticketNumber ?? target.ticketNumber),
        quantityMt,
        totalAfn,
        paidAfn,
        status: pickEnum(data.status, ["ISSUED", "PARTIAL", "PAID"] as const, target.status),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE invoices SET
             quantity_mt = $2, subtotal_amount = $3, paid_afn = $4, status = $5,
             unit_price = CASE WHEN $2 > 0 THEN $3 / $2 ELSE unit_price END
           WHERE invoice_number = $1`,
          [next.invoiceNumber, next.quantityMt, next.totalAfn, next.paidAfn, next.status]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "invoices", next.invoiceNumber, "ADMIN_UPDATE", `Admin updated invoice ${next.invoiceNumber}`);
      persistErpStore(false);
      return { entity, key: next.invoiceNumber, record: target };
    }

    case "financialLedger": {
      const target = erpStore.financialLedger.find((f) => f.id === key || f.clientSyncId === key);
      if (!target) throw new Error("Financial ledger entry not found.");
      const currency = pickEnum(data.currency, ["AFN", "USD"] as const, target.currency);
      const amount = nonNeg(data.amount, "Amount", target.amount);
      if (amount <= 0) throw new Error("Amount must be greater than zero.");
      const lockedUsdToAfn = num(data.lockedUsdToAfn, target.lockedUsdToAfn) || erpStore.usdToAfn;
      const amountAfnEquiv = currency === "USD" ? Math.round(amount * lockedUsdToAfn * 100) / 100 : amount;
      const next: FinancialEntry = {
        ...target,
        entryType: pickEnum(data.entryType, ["RECEIVABLE_PAYMENT", "SUPPLIER_BILL", "ROYALTY_PAYMENT", "MINE_EXPENSE", "PAYROLL_SALARY"] as const, target.entryType),
        counterparty: reqStr(data.counterparty ?? target.counterparty, "Counterparty"),
        currency,
        amount,
        lockedUsdToAfn,
        amountAfnEquiv,
        method: pickEnum(data.method, ["CASH", "BANK_TRANSFER", "HAWALA"] as const, target.method),
        hawalaSarafName: str(data.hawalaSarafName ?? target.hawalaSarafName) || undefined,
        hawalaCode: str(data.hawalaCode ?? target.hawalaCode) || undefined,
        bankRef: str(data.bankRef ?? target.bankRef) || undefined,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE financial_ledger SET
             entry_type = $2, counterparty = $3, currency = $4::currency_code,
             amount = $5, locked_usd_to_afn = $6, amount_afn_equiv = $7,
             method = $8::payment_method, hawala_saraf_name = $9, hawala_code = $10, bank_ref = $11
           WHERE client_sync_id::text = $1 OR id::text = $1`,
          [target.clientSyncId || target.id, next.entryType, next.counterparty, next.currency, next.amount, next.lockedUsdToAfn, next.amountAfnEquiv, next.method, next.hawalaSarafName ?? null, next.hawalaCode ?? null, next.bankRef ?? null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "financial_ledger", target.id, "ADMIN_UPDATE", `Admin updated ledger entry for ${next.counterparty}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "mompRoyalties": {
      const target = erpStore.mompRoyalties.find((r) => r.id === key || r.periodLabel === key);
      if (!target) throw new Error("MoMP royalty record not found.");
      const next: MompRoyaltyAssessment = {
        ...target,
        extractedMt: nonNeg(data.extractedMt, "Extracted MT", target.extractedMt),
        exportedMt: nonNeg(data.exportedMt, "Exported MT", target.exportedMt),
        royaltyRateAfnPerMt: nonNeg(data.royaltyRateAfnPerMt, "Royalty rate", target.royaltyRateAfnPerMt),
        totalRoyaltyAfn: nonNeg(data.totalRoyaltyAfn, "Total royalty", target.totalRoyaltyAfn),
        customsBorderRef: str(data.customsBorderRef ?? target.customsBorderRef),
        status: pickEnum(data.status, ["PENDING", "FILED", "PAID"] as const, target.status),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE momp_royalty_assessments SET
             extracted_mt = $2, exported_mt = $3, royalty_rate_afn_mt = $4,
             total_royalty_afn = $5, customs_border_ref = $6, status = $7
           WHERE period_label = $1`,
          [next.periodLabel, next.extractedMt, next.exportedMt, next.royaltyRateAfnPerMt, next.totalRoyaltyAfn, next.customsBorderRef, next.status]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "momp_royalty_assessments", next.periodLabel, "ADMIN_UPDATE", `Admin updated MoMP royalty ${next.periodLabel}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "mineExpenses": {
      const target = erpStore.mineExpenses.find((e) => e.expenseCode === key);
      if (!target) throw new Error("Mine expense not found.");
      const amountAfn = nonNeg(data.amountAfn, "Amount", target.amountAfn);
      if (amountAfn <= 0) throw new Error("Expense amount must be greater than zero.");
      const next: MineExpense = {
        ...target,
        category: reqStr(data.category ?? target.category, "Category"),
        description: reqStr(data.description ?? target.description, "Description"),
        payee: reqStr(data.payee ?? target.payee, "Payee"),
        amountAfn,
        paymentAccountCode: reqStr(data.paymentAccountCode ?? target.paymentAccountCode, "Account code"),
        receiptRef: str(data.receiptRef ?? target.receiptRef),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE mine_expenses SET
             category = $2, description = $3, payee = $4, amount_afn = $5,
             payment_account_code = $6, receipt_ref = $7
           WHERE expense_code = $1`,
          [next.expenseCode, next.category, next.description, next.payee, next.amountAfn, next.paymentAccountCode, next.receiptRef || null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "mine_expenses", next.expenseCode, "ADMIN_UPDATE", `Admin updated expense ${next.expenseCode}`);
      persistErpStore(false);
      return { entity, key: next.expenseCode, record: target };
    }

    case "glAccounts": {
      const target = erpStore.glAccounts.find((a) => a.code === key);
      if (!target) throw new Error("GL account not found.");
      const next: GlAccount = {
        ...target,
        name: reqStr(data.name ?? target.name, "Account name"),
        accountType: pickEnum(data.accountType, ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] as const, target.accountType),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE chart_of_accounts SET name = $2, account_type = $3 WHERE code = $1`,
          [next.code, next.name, next.accountType]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "chart_of_accounts", next.code, "ADMIN_UPDATE", `Admin updated GL account ${next.code}`);
      persistErpStore(false);
      return { entity, key: next.code, record: target };
    }

    case "journals": {
      const target = erpStore.journals.find((j) => j.entryNumber === key);
      if (!target) throw new Error("Journal entry not found.");
      const amountAfn = nonNeg(data.amountAfn, "Amount", target.amountAfn);
      if (amountAfn <= 0) throw new Error("Journal amount must be greater than zero.");
      const next: JournalRecord = {
        ...target,
        memo: reqStr(data.memo ?? target.memo, "Memo"),
        debitAccountCode: reqStr(data.debitAccountCode ?? target.debitAccountCode, "Debit account"),
        creditAccountCode: reqStr(data.creditAccountCode ?? target.creditAccountCode, "Credit account"),
        amountAfn,
      };
      await withPgTx(async (client) => {
        const res = await client.query(
          `UPDATE journal_entries SET memo = $2 WHERE entry_number = $1 RETURNING id`,
          [next.entryNumber, next.memo]
        );
        const jId = res.rows[0]?.id as string | undefined;
        if (jId) {
          await client.query("DELETE FROM journal_lines WHERE journal_id = $1", [jId]);
          await client.query(
            `INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn)
             VALUES ($1, $2, $3, 0), ($1, $4, 0, $3)`,
            [jId, next.debitAccountCode, next.amountAfn, next.creditAccountCode]
          );
        }
      });
      Object.assign(target, next);
      recordAudit(actor, "journal_entries", next.entryNumber, "ADMIN_UPDATE", `Admin updated journal ${next.entryNumber}`);
      persistErpStore(false);
      return { entity, key: next.entryNumber, record: target };
    }

    case "supplierBills": {
      const target = erpStore.supplierBills.find((b) => b.billNumber === key);
      if (!target) throw new Error("Supplier bill not found.");
      const amountAfn = nonNeg(data.amountAfn, "Amount", target.amountAfn);
      if (amountAfn <= 0) throw new Error("Bill amount must be greater than zero.");
      const next: SupplierBill = {
        ...target,
        supplierName: reqStr(data.supplierName ?? target.supplierName, "Supplier name"),
        category: reqStr(data.category ?? target.category, "Category"),
        amountAfn,
        dueDate: str(data.dueDate ?? target.dueDate) || target.dueDate,
        status: pickEnum(data.status, ["UNPAID", "PAID"] as const, target.status),
        paymentRef: str(data.paymentRef ?? target.paymentRef),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE supplier_bills SET
             supplier_name = $2, category = $3, amount_afn = $4,
             due_date = $5::date, status = $6, payment_ref = $7
           WHERE bill_number = $1`,
          [next.billNumber, next.supplierName, next.category, next.amountAfn, next.dueDate, next.status, next.paymentRef || null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "supplier_bills", next.billNumber, "ADMIN_UPDATE", `Admin updated supplier bill ${next.billNumber}`);
      persistErpStore(false);
      return { entity, key: next.billNumber, record: target };
    }

    case "qcLabTests": {
      const target = erpStore.qcLabTests.find((q) => q.testCode === key);
      if (!target) throw new Error("QC lab test not found.");
      const next: QcLabTest = {
        ...target,
        batchCode: reqStr(data.batchCode ?? target.batchCode, "Batch code"),
        saltGrade: reqStr(data.saltGrade ?? target.saltGrade, "Salt grade"),
        naClPurityPct: nonNeg(data.naClPurityPct, "NaCl purity", target.naClPurityPct),
        moisturePct: nonNeg(data.moisturePct, "Moisture", target.moisturePct),
        iodinePpm: nonNeg(data.iodinePpm, "Iodine", target.iodinePpm),
        insolublePct: nonNeg(data.insolublePct, "Insoluble", target.insolublePct),
        status: reqStr(data.status ?? target.status, "Status"),
        testedBy: str(data.testedBy ?? target.testedBy) || target.testedBy,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE qc_lab_tests SET
             batch_code = $2, salt_grade = $3, nacl_purity_pct = $4, moisture_pct = $5,
             iodine_ppm = $6, insoluble_pct = $7, status = $8, tested_by = $9
           WHERE test_code = $1`,
          [next.testCode, next.batchCode, next.saltGrade, next.naClPurityPct, next.moisturePct, next.iodinePpm, next.insolublePct, next.status, next.testedBy]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "qc_lab_tests", next.testCode, "ADMIN_UPDATE", `Admin updated QC test ${next.testCode}`);
      persistErpStore(false);
      return { entity, key: next.testCode, record: target };
    }

    case "exportShipments": {
      const target = erpStore.exportShipments.find((s) => s.shipmentCode === key);
      if (!target) throw new Error("Export shipment not found.");
      const next: ExportShipment = {
        ...target,
        customsDeclNo: reqStr(data.customsDeclNo ?? target.customsDeclNo, "Customs declaration"),
        borderPost: reqStr(data.borderPost ?? target.borderPost, "Border post"),
        buyerName: reqStr(data.buyerName ?? target.buyerName, "Buyer name"),
        truckPlate: reqStr(data.truckPlate ?? target.truckPlate, "Truck plate"),
        tonnageMt: nonNeg(data.tonnageMt, "Tonnage", target.tonnageMt),
        freightAfn: nonNeg(data.freightAfn, "Freight", target.freightAfn),
        status: pickEnum(data.status, ["AT_MINE", "IN_TRANSIT", "BORDER_CLEARED", "DELIVERED"] as const, target.status),
        updatedAt: new Date().toISOString(),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE export_shipments SET
             customs_decl_no = $2, border_post = $3, buyer_name = $4, truck_plate = $5,
             tonnage_mt = $6, freight_afn = $7, status = $8, updated_at = NOW()
           WHERE shipment_code = $1`,
          [next.shipmentCode, next.customsDeclNo, next.borderPost, next.buyerName, next.truckPlate, next.tonnageMt, next.freightAfn, next.status]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "export_shipments", next.shipmentCode, "ADMIN_UPDATE", `Admin updated shipment ${next.shipmentCode}`);
      persistErpStore(false);
      return { entity, key: next.shipmentCode, record: target };
    }

    case "consumables": {
      const target = erpStore.consumables.find((c) => c.skuCode === key);
      if (!target) throw new Error("Consumable item not found.");
      const next: ConsumableItem = {
        ...target,
        itemName: reqStr(data.itemName ?? target.itemName, "Item name"),
        category: reqStr(data.category ?? target.category, "Category"),
        unit: reqStr(data.unit ?? target.unit, "Unit"),
        stockQty: nonNeg(data.stockQty, "Stock qty", target.stockQty),
        reorderLevel: nonNeg(data.reorderLevel, "Reorder level", target.reorderLevel),
        unitCostAfn: nonNeg(data.unitCostAfn, "Unit cost", target.unitCostAfn),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE consumable_items SET
             item_name = $2, category = $3, unit = $4,
             stock_qty = $5, reorder_level = $6, unit_cost_afn = $7
           WHERE sku_code = $1`,
          [next.skuCode, next.itemName, next.category, next.unit, next.stockQty, next.reorderLevel, next.unitCostAfn]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "consumable_items", next.skuCode, "ADMIN_UPDATE", `Admin updated store item ${next.skuCode}`);
      persistErpStore(false);
      return { entity, key: next.skuCode, record: target };
    }

    case "governmentObligations": {
      const target = erpStore.governmentObligations.find((o) => o.obligationCode === key);
      if (!target) throw new Error("Government obligation not found.");
      const next: GovernmentObligation = {
        ...target,
        title: reqStr(data.title ?? target.title, "Title"),
        obligationType: pickEnum(data.obligationType, ["CASH_PAYMENT", "BUILD_PROJECT"] as const, target.obligationType),
        category: reqStr(data.category ?? target.category, "Category"),
        ministryOrAgency: reqStr(data.ministryOrAgency ?? target.ministryOrAgency, "Ministry/Agency"),
        budgetOrDueAfn: nonNeg(data.budgetOrDueAfn, "Budget/Due", target.budgetOrDueAfn),
        paidOrSpentAfn: nonNeg(data.paidOrSpentAfn, "Paid/Spent", target.paidOrSpentAfn),
        dueDate: str(data.dueDate ?? target.dueDate) || target.dueDate,
        status: pickEnum(data.status, ["PENDING", "IN_PROGRESS", "COMPLETED"] as const, target.status),
        referenceDoc: str(data.referenceDoc ?? target.referenceDoc),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE government_obligations SET
             title = $2, obligation_type = $3, category = $4, ministry_or_agency = $5,
             budget_or_due_afn = $6, paid_or_spent_afn = $7, due_date = $8::date,
             status = $9, reference_doc = $10
           WHERE obligation_code = $1`,
          [next.obligationCode, next.title, next.obligationType, next.category, next.ministryOrAgency, next.budgetOrDueAfn, next.paidOrSpentAfn, next.dueDate, next.status, next.referenceDoc || null]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "government_obligations", next.obligationCode, "ADMIN_UPDATE", `Admin updated obligation ${next.obligationCode}`);
      persistErpStore(false);
      return { entity, key: next.obligationCode, record: target };
    }

    case "payrollRecords": {
      const target = erpStore.payrollRecords.find((e) => e.employeeCode === key || e.id === key);
      if (!target) throw new Error("Employee record not found.");
      const daysWorked = nonNeg(data.daysWorked, "Days worked", target.daysWorked);
      const dailyWageAfn = nonNeg(data.dailyWageAfn, "Daily wage", target.dailyWageAfn);
      const tonBonusAfn = nonNeg(data.tonBonusAfn, "Ton bonus", target.tonBonusAfn);
      const overtimeAfn = nonNeg(data.overtimeAfn, "Overtime", target.overtimeAfn);
      const advancesDeductionAfn = nonNeg(data.advancesDeductionAfn, "Advances deduction", target.advancesDeductionAfn);
      const salaryStatus = pickEnum(data.salaryStatus, ["UNPAID", "PAID"] as const, target.salaryStatus || "UNPAID");
      const earned = Math.max(0, Math.round((daysWorked * dailyWageAfn + tonBonusAfn + overtimeAfn - advancesDeductionAfn) * 100) / 100);
      const next: EmployeePayrollRecord = {
        ...target,
        fullName: reqStr(data.fullName ?? target.fullName, "Full name"),
        tazkiraNo: str(data.tazkiraNo ?? target.tazkiraNo) || target.employeeCode,
        roleTitle: reqStr(data.roleTitle ?? target.roleTitle, "Role title"),
        daysWorked,
        dailyWageAfn,
        tonBonusAfn,
        overtimeAfn,
        advancesDeductionAfn,
        salaryStatus,
        netPayableAfn: salaryStatus === "PAID" ? 0 : earned,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE employees SET
             full_name = $2, tazkira_no = $3, role_title = $4, days_worked = $5,
             daily_wage_afn = $6, ton_bonus_afn = $7, advances_deduction_afn = $8, salary_status = $9
           WHERE employee_code = $1`,
          [next.employeeCode, next.fullName, next.tazkiraNo, next.roleTitle, next.daysWorked, next.dailyWageAfn, next.tonBonusAfn, next.advancesDeductionAfn, next.salaryStatus]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "employees", next.employeeCode, "ADMIN_UPDATE", `Admin updated employee ${next.fullName}`);
      persistErpStore(false);
      return { entity, key: next.employeeCode, record: target };
    }

    case "attendanceRecords": {
      const target = erpStore.attendanceRecords.find((a) => a.id === key || a.clientSyncId === key);
      if (!target) throw new Error("Attendance record not found.");
      const next: AttendanceRecord = {
        ...target,
        employeeCode: reqStr(data.employeeCode ?? target.employeeCode, "Employee code"),
        fullName: reqStr(data.fullName ?? target.fullName, "Full name"),
        shiftCode: pickEnum(data.shiftCode, ["SHIFT_A_DAY", "SHIFT_B_NIGHT"] as const, target.shiftCode),
        method: pickEnum(data.method, ["BIOMETRIC_FINGERPRINT", "TAZKIRA_RFID"] as const, target.method),
        status: pickEnum(data.status, ["PRESENT", "LATE", "ABSENT"] as const, target.status),
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE attendance_records SET
             employee_code = $2, full_name = $3, shift_code = $4, method = $5, status = $6
           WHERE client_sync_id::text = $1`,
          [target.clientSyncId, next.employeeCode, next.fullName, next.shiftCode, next.method, next.status]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "attendance_records", next.employeeCode, "ADMIN_UPDATE", `Admin updated attendance for ${next.fullName}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "ppeIssuances": {
      const target = erpStore.ppeIssuances.find((p) => p.id === key);
      if (!target) throw new Error("PPE issuance not found.");
      const prevCode = target.employeeCode;
      const prevDate = target.issuedDate;
      const prevItems = target.items;
      const next: PpeIssuance = {
        ...target,
        employeeCode: reqStr(data.employeeCode ?? target.employeeCode, "Employee code"),
        fullName: reqStr(data.fullName ?? target.fullName, "Full name"),
        items: reqStr(data.items ?? target.items, "PPE items"),
        issuedDate: str(data.issuedDate ?? target.issuedDate) || target.issuedDate,
        inspector: str(data.inspector ?? target.inspector) || target.inspector,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE ppe_issuances SET employee_code = $4, full_name = $5, items = $6, issued_date = $7, inspector = $8
           WHERE employee_code = $1 AND issued_date = $2 AND items = $3`,
          [prevCode, prevDate, prevItems, next.employeeCode, next.fullName, next.items, next.issuedDate, next.inspector]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "ppe_issuances", next.employeeCode, "ADMIN_UPDATE", `Admin updated PPE issuance for ${next.fullName}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "hseIncidents": {
      const target = erpStore.hseIncidents.find((h) => h.id === key || h.clientSyncId === key);
      if (!target) throw new Error("HSE incident not found.");
      const next: HseIncident = {
        ...target,
        zoneCode: reqStr(data.zoneCode ?? target.zoneCode, "Zone code"),
        incidentType: pickEnum(data.incidentType, ["NEAR_MISS", "INJURY", "DUST_EXCEEDANCE", "EQUIPMENT_HAZARD"] as const, target.incidentType),
        severity: pickEnum(data.severity, ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const, target.severity),
        description: reqStr(data.description ?? target.description, "Description"),
        ppeCompliant: data.ppeCompliant !== undefined ? Boolean(data.ppeCompliant) : target.ppeCompliant,
        reportedBy: str(data.reportedBy ?? target.reportedBy) || target.reportedBy,
      };
      await withPgTx(async (client) => {
        await client.query(
          `UPDATE hse_incidents SET
             zone_id = COALESCE((SELECT id FROM mine_zones WHERE code = $2 LIMIT 1), zone_id),
             incident_type = $3, severity = $4::hse_severity, description = $5, ppe_compliant = $6
           WHERE client_sync_id::text = $1 OR id::text = $1`,
          [target.clientSyncId || target.id, next.zoneCode, next.incidentType, next.severity, next.description, next.ppeCompliant]
        );
      });
      Object.assign(target, next);
      recordAudit(actor, "hse_incidents", target.id, "ADMIN_UPDATE", `Admin updated HSE incident in ${next.zoneCode}`);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }

    case "operators": {
      const target = erpStore.operators.find((o) => o.email.toLowerCase() === key.toLowerCase());
      if (!target) throw new Error("Operator account not found.");
      const next: OperatorAccount = {
        ...target,
        fullName: reqStr(data.fullName ?? target.fullName, "Full name"),
        role: pickEnum(data.role, ROLES, target.role),
        phone: str(data.phone ?? target.phone),
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : target.isActive,
      };
      const newPassword = str(data.password);
      await withPgTx(async (client) => {
        if (newPassword) {
          if (newPassword.length < 8) throw new Error("New password must be at least 8 characters.");
          const hash = hashPasswordScrypt(newPassword);
          await client.query(
            `UPDATE users SET full_name = $2, role = $3::user_role, phone = $4, is_active = $5, password_hash = $6, updated_at = NOW()
             WHERE lower(email) = lower($1)`,
            [next.email, next.fullName, next.role, next.phone || null, next.isActive, hash]
          );
        } else {
          await client.query(
            `UPDATE users SET full_name = $2, role = $3::user_role, phone = $4, is_active = $5, updated_at = NOW()
             WHERE lower(email) = lower($1)`,
            [next.email, next.fullName, next.role, next.phone || null, next.isActive]
          );
        }
      });
      Object.assign(target, next);
      recordAudit(actor, "users", next.email, "ADMIN_UPDATE", `Admin updated operator ${next.email}`);
      persistErpStore(false);
      return { entity, key: next.email, record: target };
    }

    case "auditLogs": {
      const target = erpStore.auditLogs.find((a) => a.id === key);
      if (!target) throw new Error("Audit log entry not found.");
      const next: AuditLogEntry = {
        ...target,
        recordRef: reqStr(data.recordRef ?? target.recordRef, "Record ref"),
        action: reqStr(data.action ?? target.action, "Action"),
        summary: reqStr(data.summary ?? target.summary, "Summary"),
      };
      Object.assign(target, next);
      persistErpStore(false);
      return { entity, key: target.id, record: target };
    }
  }
}

export async function deleteAdminRecord(
  actor: StoreActor,
  entityRaw: string,
  keyRaw: string
): Promise<{ entity: AdminEntity; key: string; deleted: true }> {
  requireAdmin(actor);
  if (!isAdminEntity(entityRaw)) throw new Error("Unknown entity collection.");
  const entity: AdminEntity = entityRaw;
  const key = str(keyRaw);
  if (!key) throw new Error("Record key is required.");
  assertMutableEntity(entity);

  switch (entity) {
    case "zones": {
      const idx = erpStore.zones.findIndex((z) => z.code === key || z.id === key);
      if (idx === -1) throw new Error("Quarry zone not found.");
      const zone = erpStore.zones[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM mine_zones WHERE code = $1 LIMIT 1", [zone.code]);
        const zoneId = res.rows[0]?.id as string | undefined;
        if (zoneId) {
          await client.query("DELETE FROM extraction_logs WHERE zone_id = $1", [zoneId]);
          await withTriggersBypassed(client, "weighbridge_tickets", async () => {
            await client.query("UPDATE weighbridge_tickets SET zone_id = NULL WHERE zone_id = $1", [zoneId]);
          });
          await client.query("UPDATE hse_incidents SET zone_id = NULL WHERE zone_id = $1", [zoneId]);
          await client.query("DELETE FROM mine_zones WHERE id = $1", [zoneId]);
        }
      });
      erpStore.zones.splice(idx, 1);
      erpStore.extractionLogs = erpStore.extractionLogs.filter((l) => l.zoneCode.toUpperCase() !== zone.code.toUpperCase());
      recordAudit(actor, "mine_zones", zone.code, "ADMIN_DELETE", `Admin deleted quarry zone ${zone.code}`);
      persistErpStore(false);
      return { entity, key: zone.code, deleted: true };
    }

    case "fleetAssets": {
      const idx = erpStore.fleetAssets.findIndex((f) => f.id === key || f.assetCode === key);
      if (idx === -1) throw new Error("Fleet asset not found.");
      const asset = erpStore.fleetAssets[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM equipment_fleet WHERE asset_code = $1 LIMIT 1", [asset.assetCode]);
        const assetId = res.rows[0]?.id as string | undefined;
        if (assetId) {
          await client.query("UPDATE extraction_logs SET equipment_id = NULL WHERE equipment_id = $1", [assetId]);
          await client.query("DELETE FROM equipment_fleet WHERE id = $1", [assetId]);
        }
      });
      erpStore.fleetAssets.splice(idx, 1);
      recordAudit(actor, "equipment_fleet", asset.assetCode, "ADMIN_DELETE", `Admin deleted machine ${asset.assetCode}`);
      persistErpStore(false);
      return { entity, key: asset.id, deleted: true };
    }

    case "extractionLogs": {
      const idx = erpStore.extractionLogs.findIndex((l) => l.id === key || l.clientSyncId === key);
      if (idx === -1) throw new Error("Extraction log not found.");
      const log = erpStore.extractionLogs[idx];
      await withPgTx(async (client) => {
        await client.query(
          "DELETE FROM extraction_logs WHERE client_sync_id::text = $1 OR id::text = $1",
          [log.clientSyncId || log.id]
        );
      });
      erpStore.extractionLogs.splice(idx, 1);
      recordAudit(actor, "extraction_logs", log.zoneCode, "ADMIN_DELETE", `Admin deleted extraction log (${log.rawTonnageMt} MT)`);
      persistErpStore(false);
      return { entity, key: log.id, deleted: true };
    }

    case "weighbridgeTickets": {
      const idx = erpStore.weighbridgeTickets.findIndex((t) => t.id === key || t.ticketNumber === key);
      if (idx === -1) throw new Error("Weighbridge ticket not found.");
      const ticket = erpStore.weighbridgeTickets[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM weighbridge_tickets WHERE ticket_number = $1 LIMIT 1", [ticket.ticketNumber]);
        const ticketId = res.rows[0]?.id as string | undefined;
        if (ticketId) {
          await client.query("UPDATE invoices SET ticket_id = NULL WHERE ticket_id = $1", [ticketId]);
          await withTriggersBypassed(client, "weighbridge_tickets", async () => {
            await client.query("DELETE FROM weighbridge_tickets WHERE id = $1", [ticketId]);
          });
        }
      });
      erpStore.weighbridgeTickets.splice(idx, 1);
      recordAudit(actor, "weighbridge_tickets", ticket.ticketNumber, "ADMIN_DELETE", `Admin deleted ticket ${ticket.ticketNumber}`);
      persistErpStore(false);
      return { entity, key: ticket.id, deleted: true };
    }

    case "warehouses": {
      const idx = erpStore.warehouses.findIndex((w) => w.code === key || w.id === key);
      if (idx === -1) throw new Error("Warehouse not found.");
      const wh = erpStore.warehouses[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM warehouses WHERE code = $1 LIMIT 1", [wh.code]);
        const whId = res.rows[0]?.id as string | undefined;
        if (whId) {
          await client.query("DELETE FROM processing_batches WHERE warehouse_id = $1", [whId]);
          await client.query("DELETE FROM inventory_ledger WHERE warehouse_id = $1", [whId]);
          await client.query("DELETE FROM warehouse_stock WHERE warehouse_code = $1", [wh.code]);
          await client.query("DELETE FROM warehouses WHERE id = $1", [whId]);
        }
      });
      erpStore.warehouses.splice(idx, 1);
      erpStore.warehouseStock = erpStore.warehouseStock.filter((s) => s.warehouseCode !== wh.code);
      erpStore.processingBatches = erpStore.processingBatches.filter((b) => b.warehouseCode !== wh.code);
      recordAudit(actor, "warehouses", wh.code, "ADMIN_DELETE", `Admin deleted warehouse ${wh.code}`);
      persistErpStore(false);
      return { entity, key: wh.code, deleted: true };
    }

    case "warehouseStock": {
      const [warehouseCode, saltGrade] = key.split("::");
      const idx = erpStore.warehouseStock.findIndex((s) => s.warehouseCode === warehouseCode && s.saltGrade === saltGrade);
      if (idx === -1) throw new Error("Warehouse stock item not found.");
      const item = erpStore.warehouseStock[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM warehouse_stock WHERE warehouse_code = $1 AND salt_grade = $2", [item.warehouseCode, item.saltGrade]);
      });
      erpStore.warehouseStock.splice(idx, 1);
      recordAudit(actor, "warehouse_stock", `${item.warehouseCode}:${item.saltGrade}`, "ADMIN_DELETE", `Admin deleted stock row ${item.warehouseCode} (${item.saltGrade})`);
      persistErpStore(false);
      return { entity, key, deleted: true };
    }

    case "processingBatches": {
      const idx = erpStore.processingBatches.findIndex((b) => b.id === key || b.batchCode === key);
      if (idx === -1) throw new Error("Processing batch not found.");
      const batch = erpStore.processingBatches[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM processing_batches WHERE batch_code = $1", [batch.batchCode]);
      });
      erpStore.processingBatches.splice(idx, 1);
      recordAudit(actor, "processing_batches", batch.batchCode, "ADMIN_DELETE", `Admin deleted processing batch ${batch.batchCode}`);
      persistErpStore(false);
      return { entity, key: batch.id, deleted: true };
    }

    case "inventoryTransfers": {
      const idx = erpStore.inventoryTransfers.findIndex((t) => t.id === key || t.transferCode === key);
      if (idx === -1) throw new Error("Inventory transfer not found.");
      const trf = erpStore.inventoryTransfers[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM inventory_transfers WHERE transfer_code = $1", [trf.transferCode]);
      });
      erpStore.inventoryTransfers.splice(idx, 1);
      recordAudit(actor, "inventory_transfers", trf.transferCode, "ADMIN_DELETE", `Admin deleted inventory transfer ${trf.transferCode}`);
      persistErpStore(false);
      return { entity, key: trf.id, deleted: true };
    }

    case "customers": {
      const idx = erpStore.customers.findIndex((c) => c.code === key || c.id === key);
      if (idx === -1) throw new Error("Customer not found.");
      const customer = erpStore.customers[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM customers WHERE code = $1 LIMIT 1", [customer.code]);
        const custId = res.rows[0]?.id as string | undefined;
        if (custId) {
          await withTriggersBypassed(client, "weighbridge_tickets", async () => {
            await client.query("UPDATE weighbridge_tickets SET customer_id = NULL WHERE customer_id = $1", [custId]);
          });
          await client.query(
            "UPDATE financial_ledger SET invoice_id = NULL WHERE invoice_id IN (SELECT id FROM invoices WHERE customer_id = $1)",
            [custId]
          );
          await client.query("DELETE FROM invoices WHERE customer_id = $1", [custId]);
          await client.query("DELETE FROM customers WHERE id = $1", [custId]);
        }
      });
      erpStore.customers.splice(idx, 1);
      erpStore.invoices = erpStore.invoices.filter((i) => i.customerName !== customer.companyName);
      recordAudit(actor, "customers", customer.code, "ADMIN_DELETE", `Admin deleted customer ${customer.companyName}`);
      persistErpStore(false);
      return { entity, key: customer.code, deleted: true };
    }

    case "contracts": {
      const idx = erpStore.contracts.findIndex((c) => c.contractCode === key || c.id === key);
      if (idx === -1) throw new Error("Contract not found.");
      const contract = erpStore.contracts[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM tonnage_contracts WHERE contract_code = $1", [contract.contractCode]);
      });
      erpStore.contracts.splice(idx, 1);
      recordAudit(actor, "tonnage_contracts", contract.contractCode, "ADMIN_DELETE", `Admin deleted contract ${contract.contractCode}`);
      persistErpStore(false);
      return { entity, key: contract.contractCode, deleted: true };
    }

    case "invoices": {
      const idx = erpStore.invoices.findIndex((i) => i.invoiceNumber === key || i.id === key);
      if (idx === -1) throw new Error("Invoice not found.");
      const inv = erpStore.invoices[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM invoices WHERE invoice_number = $1 LIMIT 1", [inv.invoiceNumber]);
        const invId = res.rows[0]?.id as string | undefined;
        if (invId) {
          await client.query("UPDATE financial_ledger SET invoice_id = NULL WHERE invoice_id = $1", [invId]);
          await client.query("DELETE FROM invoices WHERE id = $1", [invId]);
        }
      });
      erpStore.invoices.splice(idx, 1);
      recordAudit(actor, "invoices", inv.invoiceNumber, "ADMIN_DELETE", `Admin deleted invoice ${inv.invoiceNumber}`);
      persistErpStore(false);
      return { entity, key: inv.invoiceNumber, deleted: true };
    }

    case "financialLedger": {
      const idx = erpStore.financialLedger.findIndex((f) => f.id === key || f.clientSyncId === key);
      if (idx === -1) throw new Error("Financial ledger entry not found.");
      const entry = erpStore.financialLedger[idx];
      await withPgTx(async (client) => {
        await withTriggersBypassed(client, "financial_ledger", async () => {
          await client.query(
            "DELETE FROM financial_ledger WHERE client_sync_id::text = $1 OR id::text = $1",
            [entry.clientSyncId || entry.id]
          );
        });
      });
      erpStore.financialLedger.splice(idx, 1);
      recordAudit(actor, "financial_ledger", entry.id, "ADMIN_DELETE", `Admin deleted ledger entry for ${entry.counterparty}`);
      persistErpStore(false);
      return { entity, key: entry.id, deleted: true };
    }

    case "mompRoyalties": {
      const idx = erpStore.mompRoyalties.findIndex((r) => r.id === key || r.periodLabel === key);
      if (idx === -1) throw new Error("MoMP royalty record not found.");
      const royalty = erpStore.mompRoyalties[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM momp_royalty_assessments WHERE period_label = $1", [royalty.periodLabel]);
      });
      erpStore.mompRoyalties.splice(idx, 1);
      recordAudit(actor, "momp_royalty_assessments", royalty.periodLabel, "ADMIN_DELETE", `Admin deleted MoMP royalty ${royalty.periodLabel}`);
      persistErpStore(false);
      return { entity, key: royalty.id, deleted: true };
    }

    case "mineExpenses": {
      const idx = erpStore.mineExpenses.findIndex((e) => e.expenseCode === key);
      if (idx === -1) throw new Error("Mine expense not found.");
      const exp = erpStore.mineExpenses[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM mine_expenses WHERE expense_code = $1", [exp.expenseCode]);
      });
      erpStore.mineExpenses.splice(idx, 1);
      recordAudit(actor, "mine_expenses", exp.expenseCode, "ADMIN_DELETE", `Admin deleted expense ${exp.expenseCode}`);
      persistErpStore(false);
      return { entity, key: exp.expenseCode, deleted: true };
    }

    case "glAccounts": {
      if (erpStore.journals.some((entry) => entry.debitAccountCode === key || entry.creditAccountCode === key) || erpStore.mineExpenses.some((entry) => entry.paymentAccountCode === key)) {
        throw new Error("This GL account is referenced by financial records and cannot be deleted.");
      }
      const idx = erpStore.glAccounts.findIndex((a) => a.code === key);
      if (idx === -1) throw new Error("GL account not found.");
      const acc = erpStore.glAccounts[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM journal_lines WHERE account_code = $1", [acc.code]);
        await client.query("DELETE FROM mine_expenses WHERE payment_account_code = $1", [acc.code]);
        await client.query("DELETE FROM chart_of_accounts WHERE code = $1", [acc.code]);
      });
      erpStore.glAccounts.splice(idx, 1);
      erpStore.mineExpenses = erpStore.mineExpenses.filter((e) => e.paymentAccountCode !== acc.code);
      recordAudit(actor, "chart_of_accounts", acc.code, "ADMIN_DELETE", `Admin deleted GL account ${acc.code}`);
      persistErpStore(false);
      return { entity, key: acc.code, deleted: true };
    }

    case "journals": {
      const idx = erpStore.journals.findIndex((j) => j.entryNumber === key);
      if (idx === -1) throw new Error("Journal entry not found.");
      const journal = erpStore.journals[idx];
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM journal_entries WHERE entry_number = $1 LIMIT 1", [journal.entryNumber]);
        const jId = res.rows[0]?.id as string | undefined;
        if (jId) {
          await client.query("DELETE FROM journal_lines WHERE journal_id = $1", [jId]);
          await client.query("DELETE FROM journal_entries WHERE id = $1", [jId]);
        }
      });
      erpStore.journals.splice(idx, 1);
      recordAudit(actor, "journal_entries", journal.entryNumber, "ADMIN_DELETE", `Admin deleted journal ${journal.entryNumber}`);
      persistErpStore(false);
      return { entity, key: journal.entryNumber, deleted: true };
    }

    case "supplierBills": {
      const idx = erpStore.supplierBills.findIndex((b) => b.billNumber === key);
      if (idx === -1) throw new Error("Supplier bill not found.");
      const bill = erpStore.supplierBills[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM supplier_bills WHERE bill_number = $1", [bill.billNumber]);
      });
      erpStore.supplierBills.splice(idx, 1);
      recordAudit(actor, "supplier_bills", bill.billNumber, "ADMIN_DELETE", `Admin deleted supplier bill ${bill.billNumber}`);
      persistErpStore(false);
      return { entity, key: bill.billNumber, deleted: true };
    }

    case "qcLabTests": {
      const idx = erpStore.qcLabTests.findIndex((q) => q.testCode === key);
      if (idx === -1) throw new Error("QC lab test not found.");
      const testRec = erpStore.qcLabTests[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM qc_lab_tests WHERE test_code = $1", [testRec.testCode]);
      });
      erpStore.qcLabTests.splice(idx, 1);
      recordAudit(actor, "qc_lab_tests", testRec.testCode, "ADMIN_DELETE", `Admin deleted QC test ${testRec.testCode}`);
      persistErpStore(false);
      return { entity, key: testRec.testCode, deleted: true };
    }

    case "exportShipments": {
      const idx = erpStore.exportShipments.findIndex((s) => s.shipmentCode === key);
      if (idx === -1) throw new Error("Export shipment not found.");
      const ship = erpStore.exportShipments[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM export_shipments WHERE shipment_code = $1", [ship.shipmentCode]);
      });
      erpStore.exportShipments.splice(idx, 1);
      recordAudit(actor, "export_shipments", ship.shipmentCode, "ADMIN_DELETE", `Admin deleted export shipment ${ship.shipmentCode}`);
      persistErpStore(false);
      return { entity, key: ship.shipmentCode, deleted: true };
    }

    case "consumables": {
      const idx = erpStore.consumables.findIndex((c) => c.skuCode === key);
      if (idx === -1) throw new Error("Consumable item not found.");
      const item = erpStore.consumables[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM consumable_items WHERE sku_code = $1", [item.skuCode]);
      });
      erpStore.consumables.splice(idx, 1);
      recordAudit(actor, "consumable_items", item.skuCode, "ADMIN_DELETE", `Admin deleted store item ${item.skuCode}`);
      persistErpStore(false);
      return { entity, key: item.skuCode, deleted: true };
    }

    case "governmentObligations": {
      const idx = erpStore.governmentObligations.findIndex((o) => o.obligationCode === key);
      if (idx === -1) throw new Error("Government obligation not found.");
      const obl = erpStore.governmentObligations[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM government_obligations WHERE obligation_code = $1", [obl.obligationCode]);
      });
      erpStore.governmentObligations.splice(idx, 1);
      recordAudit(actor, "government_obligations", obl.obligationCode, "ADMIN_DELETE", `Admin deleted obligation ${obl.obligationCode}`);
      persistErpStore(false);
      return { entity, key: obl.obligationCode, deleted: true };
    }

    case "payrollRecords": {
      const idx = erpStore.payrollRecords.findIndex((e) => e.employeeCode === key || e.id === key);
      if (idx === -1) throw new Error("Employee record not found.");
      const emp = erpStore.payrollRecords[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM employees WHERE employee_code = $1", [emp.employeeCode]);
      });
      erpStore.payrollRecords.splice(idx, 1);
      recordAudit(actor, "employees", emp.employeeCode, "ADMIN_DELETE", `Admin deleted employee ${emp.fullName}`);
      persistErpStore(false);
      return { entity, key: emp.employeeCode, deleted: true };
    }

    case "attendanceRecords": {
      const idx = erpStore.attendanceRecords.findIndex((a) => a.id === key || a.clientSyncId === key);
      if (idx === -1) throw new Error("Attendance record not found.");
      const rec = erpStore.attendanceRecords[idx];
      await withPgTx(async (client) => {
        await client.query("DELETE FROM attendance_records WHERE client_sync_id::text = $1", [rec.clientSyncId]);
      });
      erpStore.attendanceRecords.splice(idx, 1);
      recordAudit(actor, "attendance_records", rec.employeeCode, "ADMIN_DELETE", `Admin deleted attendance for ${rec.fullName}`);
      persistErpStore(false);
      return { entity, key: rec.id, deleted: true };
    }

    case "ppeIssuances": {
      const idx = erpStore.ppeIssuances.findIndex((p) => p.id === key);
      if (idx === -1) throw new Error("PPE issuance not found.");
      const ppe = erpStore.ppeIssuances[idx];
      await withPgTx(async (client) => {
        await client.query(
          "DELETE FROM ppe_issuances WHERE employee_code = $1 AND issued_date = $2 AND items = $3",
          [ppe.employeeCode, ppe.issuedDate, ppe.items]
        );
      });
      erpStore.ppeIssuances.splice(idx, 1);
      recordAudit(actor, "ppe_issuances", ppe.employeeCode, "ADMIN_DELETE", `Admin deleted PPE issuance for ${ppe.fullName}`);
      persistErpStore(false);
      return { entity, key: ppe.id, deleted: true };
    }

    case "hseIncidents": {
      const idx = erpStore.hseIncidents.findIndex((h) => h.id === key || h.clientSyncId === key);
      if (idx === -1) throw new Error("HSE incident not found.");
      const inc = erpStore.hseIncidents[idx];
      await withPgTx(async (client) => {
        await client.query(
          "DELETE FROM hse_incidents WHERE client_sync_id::text = $1 OR id::text = $1",
          [inc.clientSyncId || inc.id]
        );
      });
      erpStore.hseIncidents.splice(idx, 1);
      recordAudit(actor, "hse_incidents", inc.id, "ADMIN_DELETE", `Admin deleted HSE incident in ${inc.zoneCode}`);
      persistErpStore(false);
      return { entity, key: inc.id, deleted: true };
    }

    case "operators": {
      const idx = erpStore.operators.findIndex((o) => o.email.toLowerCase() === key.toLowerCase());
      if (idx === -1) throw new Error("Operator account not found.");
      const op = erpStore.operators[idx];
      if (op.email.toLowerCase() === actor.email.toLowerCase()) {
        throw new Error("Cannot delete your own currently signed-in admin account.");
      }
      await withPgTx(async (client) => {
        const res = await client.query("SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1", [op.email]);
        const uid = res.rows[0]?.id as string | undefined;
        if (uid) {
          const ownerRes = await client.query("SELECT id FROM users WHERE role = 'MINE_OWNER' AND id <> $1 LIMIT 1", [uid]);
          const fallbackId = ownerRes.rows[0]?.id as string | undefined;
          if (fallbackId) {
            await client.query("UPDATE exchange_rates SET locked_by = $2 WHERE locked_by = $1", [uid, fallbackId]);
            await client.query("UPDATE extraction_logs SET created_by = $2 WHERE created_by = $1", [uid, fallbackId]);
            await client.query("UPDATE processing_batches SET supervisor_id = $2 WHERE supervisor_id = $1", [uid, fallbackId]);
            await client.query("UPDATE inventory_ledger SET recorded_by = $2 WHERE recorded_by = $1", [uid, fallbackId]);
            await withTriggersBypassed(client, "weighbridge_tickets", async () => {
              await client.query("UPDATE weighbridge_tickets SET operator_id = $2 WHERE operator_id = $1", [uid, fallbackId]);
              await client.query("UPDATE weighbridge_tickets SET void_approved_by = $2 WHERE void_approved_by = $1", [uid, fallbackId]);
            });
            await client.query("UPDATE invoices SET issued_by = $2 WHERE issued_by = $1", [uid, fallbackId]);
            await client.query("UPDATE financial_ledger SET recorded_by = $2 WHERE recorded_by = $1", [uid, fallbackId]);
            await client.query("UPDATE momp_royalty_assessments SET filed_by = $2 WHERE filed_by = $1", [uid, fallbackId]);
            await client.query("UPDATE hse_incidents SET reported_by = $2 WHERE reported_by = $1", [uid, fallbackId]);
            await client.query("UPDATE journal_entries SET posted_by = $2 WHERE posted_by = $1", [uid, fallbackId]);
            await client.query("UPDATE mine_expenses SET recorded_by = $2 WHERE recorded_by = $1", [uid, fallbackId]);
            await client.query("UPDATE attendance_records SET recorded_by = $2 WHERE recorded_by = $1", [uid, fallbackId]);
          }
          await client.query("DELETE FROM users WHERE id = $1", [uid]);
        }
      });
      erpStore.operators.splice(idx, 1);
      recordAudit(actor, "users", op.email, "ADMIN_DELETE", `Admin deleted operator ${op.email}`);
      persistErpStore(false);
      return { entity, key: op.email, deleted: true };
    }

    case "auditLogs": {
      const idx = erpStore.auditLogs.findIndex((a) => a.id === key);
      if (idx === -1) throw new Error("Audit log entry not found.");
      erpStore.auditLogs.splice(idx, 1);
      persistErpStore(false);
      return { entity, key, deleted: true };
    }
  }
}
