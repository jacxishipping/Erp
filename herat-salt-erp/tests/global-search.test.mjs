import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSources } from "./helpers/source-loader.mjs";

const source = loadSources();
const {
  normalizeSearchText,
  buildGlobalSearchIndex,
  searchGlobalErp,
} = source.load("lib/global-search.ts");
const { GlobalSearchModal } = source.load("components/GlobalSearch.tsx");

function sampleSearchDataset(lang = "fa") {
  return {
    lang,
    tickets: [
      {
        id: "tkt-1",
        clientSyncId: "sync-tkt-1",
        ticketNumber: "WB-2026-0101",
        direction: "OUTBOUND_DISPATCH",
        status: "ACTIVE",
        truckPlate: "HRT-4421",
        driverName: "احمد شاه",
        driverTazkira: "TZ-9901",
        counterpartyName: "شرکت تجارتی هرات",
        zoneCode: "GHR-PIT-01",
        saltGrade: "INDUSTRIAL_RAW_ROCK",
        destinationType: "HERAT_LOCAL",
        destinationDetail: "شهرک صنعتی هرات",
        grossWeightKg: 35000,
        tareWeightKg: 12000,
        netWeightKg: 23000,
        unitPriceAfnPerMt: 3200,
        lockedUsdToAfn: 71.5,
        scaleDeviceId: "KANTA-GHR-01",
        qrPayloadHash: "hash-1",
        weighOutAt: "2026-12-01T10:00:00Z",
        operatorName: "Operator 1",
        offlineCreatedAt: "2026-12-01T10:00:00Z",
        syncState: "SYNCED",
      },
    ],
    zones: [
      {
        id: "z-1",
        code: "GHR-PIT-01",
        region: "Ghoryan",
        nameEn: "Ghoryan Main Pit",
        nameFa: "معدن اصلی غوریان",
        namePs: "د غوریان اصلي کان",
        zoneType: "PIT",
        gpsCoords: "34.3421 N, 61.4912 E",
        estimatedReservesMt: 120000,
        dailyTargetMt: 150,
        todayExtractedMt: 110,
        isActive: true,
      },
      {
        id: "z-2",
        code: "KHS-PAN-02",
        region: "Kuhsan",
        nameEn: "Kuhsan Brine Pan",
        nameFa: "حوض نمک کوهسان",
        namePs: "د کوهسان د مالګې ډنډ",
        zoneType: "BRINE_PAN",
        gpsCoords: "34.6531 N, 61.1978 E",
        estimatedReservesMt: 80000,
        dailyTargetMt: 90,
        todayExtractedMt: 65,
        isActive: true,
      },
    ],
    extractionLogs: [
      {
        id: "ext-1",
        clientSyncId: "sync-ext-1",
        zoneId: "z-1",
        zoneCode: "GHR-PIT-01",
        shiftCode: "SHIFT_A_DAY",
        logDate: "2026-12-01",
        method: "ROCK_BLASTING_CUTTING",
        rawTonnageMt: 110,
        crewLeadName: "انجنیر فرید",
        equipmentCode: "EX-CAT-320",
        fuelUsedL: 85,
        engineHoursDelta: 7.5,
        moisturePct: 1.8,
        notes: "انفجار بخش شرقی",
        offlineCreatedAt: "2026-12-01T08:00:00Z",
        syncState: "SYNCED",
      },
    ],
    fleetAssets: [
      {
        id: "flt-1",
        assetCode: "EX-CAT-320",
        name: "Caterpillar 320D Excavator",
        category: "EXCAVATOR",
        engineHours: 1420,
        nextServiceHours: 1500,
        status: "OPERATIONAL",
        lastServiceDate: "2026-11-15",
        downtimeHoursMonth: 2,
      },
    ],
    hseIncidents: [
      {
        id: "hse-1",
        zoneCode: "GHR-PIT-01",
        incidentType: "DUST_EXCEEDANCE",
        severity: "LOW",
        description: "گرد و غبار در خط بارگیری",
        ppeCompliant: true,
        reportedBy: "کریم رحیمی",
        reportedAt: "2026-12-01T09:00:00Z",
      },
    ],
    attendanceRecords: [],
    warehouses: [
      {
        id: "wh-1",
        code: "WH-GHR-SITE",
        nameEn: "Ghoryan Site Stockpile",
        nameFa: "گدام ساحوی غوریان",
        namePs: "د غوریان ساحوي ګودام",
        locationType: "ON_SITE_STOCKPILE",
        capacityMt: 5000,
      },
    ],
    warehouseStock: [
      {
        warehouseId: "wh-1",
        warehouseCode: "WH-GHR-SITE",
        saltGrade: "REFINED_IODIZED_25KG",
        quantityMt: 420,
      },
    ],
    processingBatches: [
      {
        id: "b-1",
        batchCode: "BATCH-2026-088",
        intakeTonnageMt: 50,
        outputTonnageMt: 47.5,
        shrinkageMt: 2.5,
        saltGrade: "REFINED_IODIZED_25KG",
        iodinePpm: 42,
        moistureAfterPct: 0.4,
        warehouseId: "wh-1",
        warehouseCode: "WH-GHR-SITE",
        supervisorName: "استاد محمود",
        processedAt: "2026-12-01T11:00:00Z",
      },
    ],
    inventoryTransfers: [
      {
        id: "trf-1",
        transferCode: "TRF-2026-019",
        type: "TRANSFER",
        fromWarehouseCode: "WH-GHR-SITE",
        toWarehouseCode: "WH-HRT-DEPOT",
        saltGrade: "REFINED_IODIZED_25KG",
        quantityMt: 25,
        reason: "ارسال به دیپوی شهر هرات",
        recordedBy: "Supervisor",
        createdAt: "2026-12-01T12:00:00Z",
      },
    ],
    consumables: [
      {
        skuCode: "SKU-BAG-25KG",
        itemName: "بوجی ۲۵ کیلویی نمک آیودین‌دار",
        category: "PACKAGING_BAGS",
        unit: "Bags",
        stockQty: 14500,
        reorderLevel: 3000,
        unitCostAfn: 14,
      },
    ],
  };
}

test("normalizeSearchText unifies RTL Arabic/Dari/Pashto character variants, ZWNJ, and Persian/Arabic numerals", () => {
  assert.equal(normalizeSearchText("كوهسانِ شرقي ۰۱۰۱"), "کوهسان شرقی 0101");
  assert.equal(normalizeSearchText("پښتو ې ۍ ١٢٣"), "پښتو ی ی 123");
  assert.equal(normalizeSearchText("آیودین‌دار\u200f"), "ایودیندار");
});

test("global search queries across weighbridge records, site logs, and inventory using RTL text and numerals", () => {
  const index = buildGlobalSearchIndex(sampleSearchDataset("fa"));

  // Weighbridge search via Dari/Persian digits and Arabic Yeh/Kaf variants
  const wbByPersianDigits = searchGlobalErp(index, "۰۱۰۱", "all");
  assert.equal(wbByPersianDigits[0]?.code, "WB-2026-0101");
  assert.equal(wbByPersianDigits[0]?.category, "weighbridge");

  const wbByPlateDigits = searchGlobalErp(index, "۴۴۲۱", "weighbridge");
  assert.equal(wbByPlateDigits.length, 1);
  assert.equal(wbByPlateDigits[0]?.code, "WB-2026-0101");

  const wbByDriver = searchGlobalErp(index, "احمد شاه شهرك", "weighbridge");
  assert.equal(wbByDriver.length, 1);

  // Site logs search (extraction logs, quarry zones, fleet, HSE)
  const siteByZone = searchGlobalErp(index, "كوهسان", "site_logs");
  assert.equal(siteByZone.length, 1);
  assert.equal(siteByZone[0]?.code, "KHS-PAN-02");

  const siteByNotes = searchGlobalErp(index, "انجنير فريد انفجار", "site_logs");
  assert.equal(siteByNotes.length, 1);
  assert.equal(siteByNotes[0]?.kindLabel, "گزارش استخراج ساحه");

  const siteByHse = searchGlobalErp(index, "گرد و غبار", "site_logs");
  assert.equal(siteByHse.length, 1);
  assert.equal(siteByHse[0]?.tab, "hr_hse");

  // Inventory search (warehouse stock, processing batches, transfers, consumables)
  const invByBatchDigits = searchGlobalErp(index, "۰۸۸", "inventory");
  assert.equal(invByBatchDigits.length, 1);
  assert.equal(invByBatchDigits[0]?.code, "BATCH-2026-088");

  const invByTransfer = searchGlobalErp(index, "دیپوی شهر هرات", "inventory");
  assert.equal(invByTransfer.length, 1);
  assert.equal(invByTransfer[0]?.code, "TRF-2026-019");

  const invByConsumable = searchGlobalErp(index, "بوجی ۲۵ کیلویی", "inventory");
  assert.equal(invByConsumable.length, 1);
  assert.equal(invByConsumable[0]?.code, "SKU-BAG-25KG");
});

test("GlobalSearchModal renders RTL input and category tabs for Dari and Pashto", () => {
  for (const lang of ["fa", "ps"]) {
    const html = renderToStaticMarkup(
      React.createElement(GlobalSearchModal, {
        ...sampleSearchDataset(lang),
        initialQuery: "غوریان",
        onSelectRecord: () => {},
        onClose: () => {},
      })
    );
    assert.ok(html.includes(`dir="rtl"`), `GlobalSearchModal missing dir="rtl" for ${lang}`);
    assert.ok(html.includes(`lang="${lang}"`), `GlobalSearchModal missing lang="${lang}"`);
    assert.ok(html.includes(`type="search"`));
    assert.ok(html.includes("WB-2026-0101"));
    assert.ok(html.includes("GHR-PIT-01"));
    assert.ok(html.includes("WH-GHR-SITE"));
    assert.match(html, /rtl:rotate-180/);
  }
});

test("print CSS rules format A5 thermal tickets and A4 reports while stripping sidebar and navigation chrome", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { projectRoot } = await import("./helpers/source-loader.mjs");
  const css = fs.readFileSync(path.join(projectRoot, "src/app/globals.css"), "utf8");

  assert.match(css, /@page\s*\{\s*size:\s*A4\s+portrait/i);
  assert.match(css, /@page\s+a5-ticket\s*\{\s*size:\s*A5\s+portrait/i);
  assert.match(css, /@media\s+print/);
  assert.ok(css.includes(".erp-sidebar"));
  assert.ok(css.includes(".erp-shell > div > header"));
  assert.ok(css.includes(".print-ticket-a5"));
  assert.ok(css.includes(".print-site-log"));
  assert.ok(css.includes(".print-inventory-report"));
  assert.ok(css.includes(".print-weighbridge-report"));

  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { WeighbridgeModule } = source.load("components/WeighbridgeModule.tsx");
  const { ExtractionModule } = source.load("components/ExtractionModule.tsx");
  const { ProcessingInventoryModule } = source.load("components/ProcessingInventoryModule.tsx");
  const data = sampleSearchDataset("fa");

  const wbHtml = renderToStaticMarkup(
    React.createElement(WeighbridgeModule, {
      t: TRANSLATIONS.fa,
      lang: "fa",
      currency: "AFN",
      usdToAfn: 71.5,
      role: "MINE_OWNER",
      tickets: data.tickets,
      customers: [],
      zones: data.zones,
      onCreateTicket: async () => {},
      onVoidAction: async () => {},
    })
  );
  assert.ok(wbHtml.includes("print-weighbridge-report"));

  const extHtml = renderToStaticMarkup(
    React.createElement(ExtractionModule, {
      t: TRANSLATIONS.fa,
      lang: "fa",
      role: "MINE_OWNER",
      zones: data.zones,
      fleetAssets: data.fleetAssets,
      extractionLogs: data.extractionLogs,
      onCreateExtraction: async () => {},
    })
  );
  assert.ok(extHtml.includes("print-site-log"));

  const invHtml = renderToStaticMarkup(
    React.createElement(ProcessingInventoryModule, {
      t: TRANSLATIONS.fa,
      t2: PHASE2_TRANSLATIONS.fa,
      lang: "fa",
      role: "MINE_OWNER",
      warehouses: data.warehouses,
      warehouseStock: data.warehouseStock,
      tickets: data.tickets,
      inventoryTransfers: data.inventoryTransfers,
      processingBatches: data.processingBatches,
      onCreateBatch: async () => {},
    })
  );
  assert.ok(invHtml.includes("print-inventory-report"));
});

