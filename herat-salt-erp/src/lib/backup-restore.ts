import { StoreActor } from "@/lib/actor";
import { erpStore, persistErpStore, type ErpServerState } from "@/lib/server-store";
import { DEFAULT_APP_SETTINGS, type AppSettings, type OperatorAccount } from "@/types/erp";
import { restoreStoreSnapshotPg } from "@/lib/pg-mirror";

const RESTORABLE_ARRAY_KEYS = [
  "zones",
  "fleetAssets",
  "extractionLogs",
  "weighbridgeTickets",
  "warehouses",
  "warehouseStock",
  "inventoryTransfers",
  "processingBatches",
  "customers",
  "contracts",
  "invoices",
  "financialLedger",
  "mompRoyalties",
  "glAccounts",
  "journals",
  "supplierBills",
  "qcLabTests",
  "exportShipments",
  "consumables",
  "governmentObligations",
  "mineExpenses",
  "payrollRecords",
  "attendanceRecords",
  "ppeIssuances",
  "hseIncidents",
] as const;

type RestorableArrayKey = (typeof RESTORABLE_ARRAY_KEYS)[number];

const MAX_RECORDS_PER_COLLECTION = 25000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeSettings(raw: unknown, current: AppSettings): AppSettings {
  if (!isPlainObject(raw)) return current;
  const base = { ...DEFAULT_APP_SETTINGS, ...current };
  return {
    companyName:
      typeof raw.companyName === "string" && raw.companyName.trim()
        ? raw.companyName.trim().slice(0, 160)
        : base.companyName,
    mompLicenseNo:
      typeof raw.mompLicenseNo === "string" && raw.mompLicenseNo.trim()
        ? raw.mompLicenseNo.trim().slice(0, 120)
        : base.mompLicenseNo,
    taxIdTin:
      typeof raw.taxIdTin === "string" && raw.taxIdTin.trim()
        ? raw.taxIdTin.trim().slice(0, 120)
        : base.taxIdTin,
    mompRoyaltyRateAfnPerMt:
      Number.isFinite(Number(raw.mompRoyaltyRateAfnPerMt)) && Number(raw.mompRoyaltyRateAfnPerMt) >= 0
        ? Number(raw.mompRoyaltyRateAfnPerMt)
        : base.mompRoyaltyRateAfnPerMt,
    defaultMarginPct:
      Number.isFinite(Number(raw.defaultMarginPct)) && Number(raw.defaultMarginPct) >= 0
        ? Number(raw.defaultMarginPct)
        : base.defaultMarginPct,
    scaleDeviceId:
      typeof raw.scaleDeviceId === "string" && raw.scaleDeviceId.trim()
        ? raw.scaleDeviceId.trim().slice(0, 80)
        : base.scaleDeviceId,
  };
}

export async function restoreErpBackup(
  actor: StoreActor,
  payload: unknown
): Promise<{
  restoredCollections: number;
  totalRecords: number;
  collections: string[];
  mode: "replace" | "merge";
}> {
  if (actor.role !== "MINE_OWNER") {
    throw new Error("RBAC: Only the Mine Owner (Admin) can restore backups.");
  }

  if (!isPlainObject(payload)) {
    throw new Error("Invalid backup file: expected a JSON object.");
  }

  const root: Record<string, unknown> = isPlainObject(payload.data)
    ? payload.data
    : payload;

  // Support both `weighbridgeTickets` (internal store key) and `tickets` (exported backup key)
  const normalized: Record<string, unknown> = { ...root };
  if (!("weighbridgeTickets" in normalized) && Array.isArray(normalized.tickets)) {
    normalized.weighbridgeTickets = normalized.tickets;
  }

  const matchedKeys: RestorableArrayKey[] = [];
  for (const key of RESTORABLE_ARRAY_KEYS) {
    if (key in normalized && normalized[key] !== undefined) {
      const candidate = normalized[key];
      if (!Array.isArray(candidate)) {
        throw new Error(`Invalid backup format: '${key}' must be an array.`);
      }
      if (candidate.length > MAX_RECORDS_PER_COLLECTION) {
        throw new Error(`Collection '${key}' exceeds maximum allowed size (${MAX_RECORDS_PER_COLLECTION}).`);
      }
      for (const item of candidate) {
        if (!isPlainObject(item)) {
          throw new Error(`Invalid record inside '${key}': every item must be an object.`);
        }
      }
      matchedKeys.push(key);
    }
  }

  if (matchedKeys.length === 0) {
    throw new Error("Backup file does not contain any recognizable ERP data collections.");
  }

  let totalRecords = 0;
  const nextStore = structuredClone(erpStore);
  const writableStore = nextStore as unknown as Record<string, unknown>;
  for (const key of matchedKeys) {
    const list = (normalized[key] as Record<string, unknown>[]).map((item) => ({ ...item }));
    writableStore[key] = list;
    totalRecords += list.length;
  }

  if (normalized.usdToAfn !== undefined) {
    const rate = Number(normalized.usdToAfn);
    if (Number.isFinite(rate) && rate > 1 && rate < 10000) {
      nextStore.usdToAfn = rate;
    }
  }

  if (normalized.appSettings !== undefined) {
    nextStore.appSettings = sanitizeSettings(normalized.appSettings, nextStore.appSettings);
  }

  // If operators are included in backup, merge without locking out existing MINE_OWNER accounts
  if (Array.isArray(normalized.operators)) {
    const existingOwners = nextStore.operators.filter((op) => op.role === "MINE_OWNER");
    const importedOps: OperatorAccount[] = [];
    for (const rawOp of normalized.operators) {
      if (!isPlainObject(rawOp)) continue;
      const email = String(rawOp.email ?? "").trim().toLowerCase();
      const fullName = String(rawOp.fullName ?? "").trim();
      const role = String(rawOp.role ?? "") as OperatorAccount["role"];
      if (!email || !fullName) continue;
      importedOps.push({
        email,
        fullName,
        role: role || "WEIGHBRIDGE_CLERK",
        isActive: rawOp.isActive !== undefined ? Boolean(rawOp.isActive) : true,
        phone: String(rawOp.phone ?? "").trim(),
      });
    }
    for (const owner of existingOwners) {
      const importedOwner = importedOps.find((op) => op.email.toLowerCase() === owner.email.toLowerCase());
      if (!importedOwner) {
        importedOps.unshift(owner);
      } else {
        importedOwner.role = "MINE_OWNER";
        importedOwner.isActive = true;
      }
    }
    if (importedOps.length > 0) {
      nextStore.operators = importedOps;
    }
  }

  // Ensure weeklySeries remains an array
  if (!Array.isArray((nextStore as ErpServerState).weeklySeries)) {
    nextStore.weeklySeries = [];
  }

  nextStore.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tableName: "erp_store",
    recordRef: `BACKUP-${new Date().toISOString().slice(0, 10)}`,
    action: "ADMIN_RESTORE_BACKUP",
    summary: `Admin restored JSON backup (${matchedKeys.length} collections, ${totalRecords} records)`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });

  const mode = RESTORABLE_ARRAY_KEYS.every((key) => matchedKeys.includes(key)) ? "replace" : "merge";
  await restoreStoreSnapshotPg(nextStore, actor, mode === "replace");
  Object.assign(erpStore, nextStore);
  persistErpStore(false, true);

  return {
    restoredCollections: matchedKeys.length,
    totalRecords,
    collections: matchedKeys,
    mode,
  };
}
