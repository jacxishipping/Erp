import type {
  AttendanceRecord,
  ConsumableItem,
  ExtractionLog,
  FleetAsset,
  HseIncident,
  InventoryTransfer,
  LangCode,
  MineZone,
  ProcessingBatch,
  SaltGrade,
  Warehouse,
  WarehouseStockItem,
  WeighbridgeTicket,
} from "@/types/erp";
import { TRANSLATIONS } from "@/lib/i18n";
import type { ActiveTab } from "@/lib/navigation";

export type GlobalSearchCategory = "all" | "weighbridge" | "site_logs" | "inventory";

export interface GlobalSearchItem {
  id: string;
  category: Exclude<GlobalSearchCategory, "all">;
  kindLabel: string;
  code: string;
  title: string;
  subtitle: string;
  metric: string;
  tab: ActiveTab;
  haystack: string;
  normalizedCode: string;
  normalizedTitle: string;
}

export interface GlobalSearchDataset {
  lang: LangCode;
  tickets: WeighbridgeTicket[];
  zones: MineZone[];
  extractionLogs: ExtractionLog[];
  fleetAssets: FleetAsset[];
  hseIncidents?: HseIncident[];
  attendanceRecords?: AttendanceRecord[];
  warehouses: Warehouse[];
  warehouseStock: WarehouseStockItem[];
  processingBatches: ProcessingBatch[];
  inventoryTransfers: InventoryTransfer[];
  consumables?: ConsumableItem[];
  canAccessTab?: (tab: ActiveTab) => boolean;
}

const KIND_LABELS: Record<
  LangCode,
  {
    weighbridgeTicket: string;
    extractionLog: string;
    quarryZone: string;
    fleetAsset: string;
    hseIncident: string;
    siteAttendance: string;
    warehouseStock: string;
    processingBatch: string;
    inventoryTransfer: string;
    consumableStore: string;
  }
> = {
  en: {
    weighbridgeTicket: "Weighbridge Ticket",
    extractionLog: "Site Extraction Log",
    quarryZone: "Quarry Zone",
    fleetAsset: "Site Machinery",
    hseIncident: "Site HSE Log",
    siteAttendance: "Site Attendance",
    warehouseStock: "Warehouse Stock",
    processingBatch: "Processing Batch",
    inventoryTransfer: "Stock Transfer",
    consumableStore: "Consumable Store",
  },
  fa: {
    weighbridgeTicket: "بل ترازو (کانته)",
    extractionLog: "گزارش استخراج ساحه",
    quarryZone: "ساحه معدن",
    fleetAsset: "ماشین‌آلات ساحه",
    hseIncident: "گزارش ایمنی ساحه",
    siteAttendance: "حاضری ساحه",
    warehouseStock: "موجودی گدام",
    processingBatch: "بچ پروسس نمک",
    inventoryTransfer: "انتقال موجودی",
    consumableStore: "موجودی تحویل‌خانه",
  },
  ps: {
    weighbridgeTicket: "د تلې بل (کانټه)",
    extractionLog: "د ساحې د استخراج راپور",
    quarryZone: "د کان ساحه",
    fleetAsset: "د ساحې ماشینري",
    hseIncident: "د ساحې خوندیتوب راپور",
    siteAttendance: "د ساحې حاضري",
    warehouseStock: "د ګودام زېرمه",
    processingBatch: "د پروسس بسته",
    inventoryTransfer: "د زېرمې لېږد",
    consumableStore: "د تحویل خانې توکي",
  },
};

/**
 * Normalizes English, Dari, and Pashto text for bidirectional search:
 * - Unifies Arabic/Persian/Pashto Yeh, Kaf, Heh, and Alef variants
 * - Converts Eastern Arabic-Indic (٠-٩) and Persian/Pashto (۰-۹) digits to ASCII (0-9)
 * - Strips diacritics, tatweel, ZWNJ/ZWJ, and directional control characters
 */
export function normalizeSearchText(value: string): string {
  if (!value) return "";
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u064a\u0649\u06d0\u06cd]/g, "\u06cc")
    .replace(/\u0643/g, "\u06a9")
    .replace(/[\u0629\u06c1\u06d5]/g, "\u0647")
    .replace(/[\u0622\u0623\u0625]/g, "\u0627")
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) =>
      String(digit.charCodeAt(0) - (digit <= "\u0669" ? 0x660 : 0x6f0))
    )
    .toLocaleLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function allGradeLabels(grade: SaltGrade): string {
  return [
    grade,
    TRANSLATIONS.en.grades[grade],
    TRANSLATIONS.fa.grades[grade],
    TRANSLATIONS.ps.grades[grade],
  ]
    .filter(Boolean)
    .join(" ");
}

function localizedGrade(grade: SaltGrade, lang: LangCode): string {
  return TRANSLATIONS[lang]?.grades?.[grade] ?? TRANSLATIONS.en.grades[grade] ?? grade;
}

function localizedZoneName(zone: MineZone | undefined, lang: LangCode): string {
  if (!zone) return "";
  if (lang === "fa") return zone.nameFa || zone.nameEn;
  if (lang === "ps") return zone.namePs || zone.nameEn;
  return zone.nameEn;
}

function localizedWarehouseName(wh: Warehouse | undefined, lang: LangCode): string {
  if (!wh) return "";
  if (lang === "fa") return wh.nameFa || wh.nameEn;
  if (lang === "ps") return wh.namePs || wh.nameEn;
  return wh.nameEn;
}

export function buildGlobalSearchIndex(dataset: GlobalSearchDataset): GlobalSearchItem[] {
  const {
    lang,
    tickets,
    zones,
    extractionLogs,
    fleetAssets,
    hseIncidents = [],
    attendanceRecords = [],
    warehouses,
    warehouseStock,
    processingBatches,
    inventoryTransfers,
    consumables = [],
    canAccessTab = () => true,
  } = dataset;

  const kinds = KIND_LABELS[lang] ?? KIND_LABELS.en;
  const zoneByCode = new Map<string, MineZone>();
  for (const z of zones) zoneByCode.set(z.code, z);

  const warehouseByCode = new Map<string, Warehouse>();
  for (const w of warehouses) warehouseByCode.set(w.code, w);

  const items: GlobalSearchItem[] = [];

  const pushItem = (raw: Omit<GlobalSearchItem, "haystack" | "normalizedCode" | "normalizedTitle"> & { searchTerms: Array<string | number | undefined | null> }) => {
    if (!canAccessTab(raw.tab)) return;
    const haystack = normalizeSearchText(
      [raw.code, raw.title, raw.subtitle, raw.metric, raw.kindLabel, ...raw.searchTerms]
        .filter((v) => v !== undefined && v !== null && v !== "")
        .join(" ")
    );
    items.push({
      id: raw.id,
      category: raw.category,
      kindLabel: raw.kindLabel,
      code: raw.code,
      title: raw.title,
      subtitle: raw.subtitle,
      metric: raw.metric,
      tab: raw.tab,
      haystack,
      normalizedCode: normalizeSearchText(raw.code),
      normalizedTitle: normalizeSearchText(raw.title),
    });
  };

  // 1. Weighbridge records
  for (const tkt of tickets) {
    const netMt = (tkt.netWeightKg / 1000).toFixed(2);
    const zone = tkt.zoneCode ? zoneByCode.get(tkt.zoneCode) : undefined;
    pushItem({
      id: `wb:${tkt.id || tkt.ticketNumber}`,
      category: "weighbridge",
      kindLabel: kinds.weighbridgeTicket,
      code: tkt.ticketNumber,
      title: `${tkt.counterpartyName} · ${tkt.truckPlate}`,
      subtitle: `${tkt.driverName} · ${localizedGrade(tkt.saltGrade, lang)} · ${tkt.destinationDetail}`,
      metric: `${netMt} MT`,
      tab: "weighbridge",
      searchTerms: [
        tkt.driverTazkira,
        tkt.direction,
        tkt.status,
        tkt.destinationType,
        tkt.zoneCode,
        zone?.nameEn,
        zone?.nameFa,
        zone?.namePs,
        tkt.operatorName,
        tkt.scaleDeviceId,
        tkt.hawalaRef,
        tkt.netWeightKg,
        netMt,
        allGradeLabels(tkt.saltGrade),
      ],
    });
  }

  // 2. Site logs: Extraction logs, Quarry zones, Fleet machinery, HSE incidents, Attendance
  for (const log of extractionLogs) {
    const zone = zoneByCode.get(log.zoneCode);
    const zName = localizedZoneName(zone, lang) || log.zoneCode;
    pushItem({
      id: `ext:${log.id || `${log.zoneCode}-${log.logDate}`}`,
      category: "site_logs",
      kindLabel: kinds.extractionLog,
      code: log.zoneCode,
      title: `${zName} · ${log.crewLeadName}`,
      subtitle: `${log.logDate} · ${log.equipmentCode}${log.notes ? ` · ${log.notes}` : ""}`,
      metric: `${log.rawTonnageMt} MT`,
      tab: "extraction",
      searchTerms: [
        zone?.nameEn,
        zone?.nameFa,
        zone?.namePs,
        zone?.region,
        log.shiftCode,
        log.method,
        log.fuelUsedL,
        log.moisturePct,
        log.notes,
      ],
    });
  }

  for (const zone of zones) {
    const zName = localizedZoneName(zone, lang);
    pushItem({
      id: `zone:${zone.id || zone.code}`,
      category: "site_logs",
      kindLabel: kinds.quarryZone,
      code: zone.code,
      title: zName,
      subtitle: `${zone.region} · ${zone.zoneType} · ${zone.gpsCoords}`,
      metric: `${zone.todayExtractedMt} / ${zone.dailyTargetMt} MT`,
      tab: "extraction",
      searchTerms: [zone.nameEn, zone.nameFa, zone.namePs, zone.region, zone.zoneType, zone.estimatedReservesMt],
    });
  }

  for (const asset of fleetAssets) {
    pushItem({
      id: `fleet:${asset.id || asset.assetCode}`,
      category: "site_logs",
      kindLabel: kinds.fleetAsset,
      code: asset.assetCode,
      title: asset.name,
      subtitle: `${asset.category} · ${asset.status}${asset.lastNote ? ` · ${asset.lastNote}` : ""}`,
      metric: `${asset.engineHours} hrs`,
      tab: "extraction",
      searchTerms: [asset.lastServiceDate, asset.nextServiceHours, asset.lastNote],
    });
  }

  for (const inc of hseIncidents) {
    const zone = zoneByCode.get(inc.zoneCode);
    pushItem({
      id: `hse:${inc.id}`,
      category: "site_logs",
      kindLabel: kinds.hseIncident,
      code: inc.zoneCode,
      title: `${inc.incidentType} (${inc.severity})`,
      subtitle: `${inc.description} · ${inc.reportedBy}`,
      metric: inc.reportedAt.slice(0, 10),
      tab: "hr_hse",
      searchTerms: [zone?.nameEn, zone?.nameFa, zone?.namePs, inc.incidentType, inc.severity, inc.description, inc.reportedBy],
    });
  }

  for (const att of attendanceRecords) {
    pushItem({
      id: `att:${att.id}`,
      category: "site_logs",
      kindLabel: kinds.siteAttendance,
      code: att.employeeCode,
      title: att.fullName,
      subtitle: `${att.shiftCode} · ${att.method} · ${att.status}`,
      metric: att.checkInAt.slice(0, 10),
      tab: "hr_hse",
      searchTerms: [att.employeeCode, att.fullName, att.shiftCode, att.method, att.status],
    });
  }

  // 3. Inventory: Warehouse stock, Processing batches, Stock transfers, Consumable stores
  for (const stock of warehouseStock) {
    const wh = warehouseByCode.get(stock.warehouseCode);
    const whName = localizedWarehouseName(wh, lang) || stock.warehouseCode;
    pushItem({
      id: `stock:${stock.warehouseCode}:${stock.saltGrade}`,
      category: "inventory",
      kindLabel: kinds.warehouseStock,
      code: stock.warehouseCode,
      title: `${whName} · ${localizedGrade(stock.saltGrade, lang)}`,
      subtitle: `${wh?.locationType ?? "WAREHOUSE"} · ${stock.saltGrade}`,
      metric: `${stock.quantityMt} MT`,
      tab: "processing",
      searchTerms: [
        wh?.nameEn,
        wh?.nameFa,
        wh?.namePs,
        wh?.locationType,
        allGradeLabels(stock.saltGrade),
        stock.quantityMt,
      ],
    });
  }

  for (const batch of processingBatches) {
    const wh = warehouseByCode.get(batch.warehouseCode);
    const whName = localizedWarehouseName(wh, lang) || batch.warehouseCode;
    pushItem({
      id: `batch:${batch.id || batch.batchCode}`,
      category: "inventory",
      kindLabel: kinds.processingBatch,
      code: batch.batchCode,
      title: `${localizedGrade(batch.saltGrade, lang)} · ${whName}`,
      subtitle: `${batch.supervisorName} · Iodine ${batch.iodinePpm} ppm · ${batch.processedAt.slice(0, 10)}`,
      metric: `${batch.outputTonnageMt} MT`,
      tab: "processing",
      searchTerms: [
        batch.warehouseCode,
        wh?.nameEn,
        wh?.nameFa,
        wh?.namePs,
        allGradeLabels(batch.saltGrade),
        batch.intakeTonnageMt,
        batch.outputTonnageMt,
        batch.iodinePpm,
      ],
    });
  }

  for (const trf of inventoryTransfers) {
    pushItem({
      id: `trf:${trf.id || trf.transferCode}`,
      category: "inventory",
      kindLabel: kinds.inventoryTransfer,
      code: trf.transferCode,
      title: `${trf.fromWarehouseCode}${trf.toWarehouseCode ? ` → ${trf.toWarehouseCode}` : ""} · ${localizedGrade(trf.saltGrade, lang)}`,
      subtitle: `${trf.reason} · ${trf.recordedBy}`,
      metric: `${trf.quantityMt} MT`,
      tab: "processing",
      searchTerms: [
        trf.type,
        trf.fromWarehouseCode,
        trf.toWarehouseCode,
        allGradeLabels(trf.saltGrade),
        trf.reason,
        trf.recordedBy,
      ],
    });
  }

  for (const item of consumables) {
    const targetTab: ActiveTab = canAccessTab("stores") ? "stores" : "processing";
    pushItem({
      id: `sku:${item.skuCode}`,
      category: "inventory",
      kindLabel: kinds.consumableStore,
      code: item.skuCode,
      title: item.itemName,
      subtitle: `${item.category} · Reorder ≤ ${item.reorderLevel} ${item.unit}`,
      metric: `${item.stockQty} ${item.unit}`,
      tab: targetTab,
      searchTerms: [item.skuCode, item.itemName, item.category, item.unit, item.stockQty],
    });
  }

  return items;
}

export function searchGlobalErp(
  items: readonly GlobalSearchItem[],
  query: string,
  category: GlobalSearchCategory = "all",
  limit = 40
): GlobalSearchItem[] {
  const scoped = category === "all" ? items : items.filter((item) => item.category === category);
  const normalizedQuery = normalizeSearchText(query);

  if (!normalizedQuery) {
    return scoped.slice(0, limit);
  }

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  const scored: Array<{ item: GlobalSearchItem; score: number }> = [];

  for (const item of scoped) {
    if (!tokens.every((token) => item.haystack.includes(token))) {
      continue;
    }
    let score = 10;
    if (item.normalizedCode === normalizedQuery) {
      score += 100;
    } else if (item.normalizedCode.startsWith(normalizedQuery)) {
      score += 60;
    } else if (item.normalizedCode.includes(normalizedQuery)) {
      score += 35;
    }
    if (item.normalizedTitle.startsWith(normalizedQuery)) {
      score += 30;
    } else if (item.normalizedTitle.includes(normalizedQuery)) {
      score += 15;
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
