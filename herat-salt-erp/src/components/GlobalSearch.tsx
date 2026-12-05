"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Mountain, Package, Scale, Search, X } from "lucide-react";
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
  Warehouse,
  WarehouseStockItem,
  WeighbridgeTicket,
} from "@/types/erp";
import type { ActiveTab } from "@/lib/navigation";
import {
  buildGlobalSearchIndex,
  type GlobalSearchCategory,
  type GlobalSearchItem,
  normalizeSearchText,
  searchGlobalErp,
} from "@/lib/global-search";

interface GlobalSearchCopy {
  dialogTitle: string;
  placeholder: string;
  clearLabel: string;
  closeLabel: string;
  allTab: string;
  weighbridgeTab: string;
  siteLogsTab: string;
  inventoryTab: string;
  modulesSection: string;
  recordsSection: string;
  emptyState: string;
  rtlHint: string;
}

const COPY: Record<LangCode, GlobalSearchCopy> = {
  en: {
    dialogTitle: "Global ERP Search — Weighbridge, Site Logs & Inventory",
    placeholder: "Search ticket #, truck plate, driver, quarry zone, batch, or warehouse…",
    clearLabel: "Clear search",
    closeLabel: "Close search",
    allTab: "All Records",
    weighbridgeTab: "Weighbridge",
    siteLogsTab: "Site Logs",
    inventoryTab: "Inventory",
    modulesSection: "Quick Module Jump",
    recordsSection: "Matching ERP Records",
    emptyState: "No matching weighbridge tickets, site logs, or inventory records found.",
    rtlHint: "Supports English, Dari (دری), Pashto (پښتو), and Persian/Arabic numerals (۰-۹)",
  },
  fa: {
    dialogTitle: "جستجوی سراسری ERP — ترازو، گزارش‌های ساحه و موجودی گدام",
    placeholder: "جستجوی نمبر بل ترازو، پلیت موتر، راننده، ساحه معدن، بچ پروسس یا گدام…",
    clearLabel: "پاک کردن جستجو",
    closeLabel: "بستن جستجو",
    allTab: "همه ریکاردها",
    weighbridgeTab: "ترازو (کانته)",
    siteLogsTab: "گزارش‌های ساحه",
    inventoryTab: "موجودی و گدام",
    modulesSection: "انتقال سریع به بخش‌ها",
    recordsSection: "ریکاردهای یافت‌شده",
    emptyState: "هیچ بل ترازو، گزارش ساحه یا ریکارد موجودی مطابق جستجوی شما یافت نشد.",
    rtlHint: "پشتیبانی کامل از متن راست‌به‌چپ دری، پشتو، انگلیسی و اعداد (۰-۹)",
  },
  ps: {
    dialogTitle: "د ERP عمومي لټون — تله، د ساحې راپورونه او د ګودام زېرمه",
    placeholder: "د تلې بل نمبر، د موټر پلیټ، چلوونکی، د کان ساحه، بسته یا ګودام ولټوئ…",
    clearLabel: "لټون پاک کړئ",
    closeLabel: "لټون بند کړئ",
    allTab: "ټول ریکارډونه",
    weighbridgeTab: "تله (کانټه)",
    siteLogsTab: "د ساحې راپورونه",
    inventoryTab: "زېرمه او ګودام",
    modulesSection: "برخو ته چټک تګ",
    recordsSection: "موندل شوي ریکارډونه",
    emptyState: "ستاسو د لټون سره سم د تلې بل، د ساحې راپور یا زېرمې ریکارډ ونه موندل شو.",
    rtlHint: "د پښتو، دري، انګلیسي او شمېرو (۰-۹) بشپړ ملاتړ",
  },
};

export interface GlobalSearchModuleOption {
  tab: ActiveTab;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ReactNode;
}

export interface GlobalSearchModalProps {
  lang: LangCode;
  initialQuery?: string;
  initialCategory?: GlobalSearchCategory;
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
  modules?: GlobalSearchModuleOption[];
  canAccessTab?: (tab: ActiveTab) => boolean;
  onSelectRecord: (item: GlobalSearchItem) => void;
  onSelectModule?: (tab: ActiveTab) => void;
  onClose: () => void;
}

export function GlobalSearchModal({
  lang,
  initialQuery = "",
  initialCategory = "all",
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
  modules = [],
  canAccessTab,
  onSelectRecord,
  onSelectModule,
  onClose,
}: GlobalSearchModalProps) {
  const copy = COPY[lang] ?? COPY.en;
  const dir = lang === "en" ? "ltr" : "rtl";

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<GlobalSearchCategory>(initialCategory);

  const index = useMemo(
    () =>
      buildGlobalSearchIndex({
        lang,
        tickets,
        zones,
        extractionLogs,
        fleetAssets,
        hseIncidents,
        attendanceRecords,
        warehouses,
        warehouseStock,
        processingBatches,
        inventoryTransfers,
        consumables,
        canAccessTab,
      }),
    [
      lang,
      tickets,
      zones,
      extractionLogs,
      fleetAssets,
      hseIncidents,
      attendanceRecords,
      warehouses,
      warehouseStock,
      processingBatches,
      inventoryTransfers,
      consumables,
      canAccessTab,
    ]
  );

  const categoryCounts = useMemo(() => {
    const allMatches = searchGlobalErp(index, query, "all", 500);
    return {
      all: allMatches.length,
      weighbridge: allMatches.filter((i) => i.category === "weighbridge").length,
      site_logs: allMatches.filter((i) => i.category === "site_logs").length,
      inventory: allMatches.filter((i) => i.category === "inventory").length,
    };
  }, [index, query]);

  const results = useMemo(
    () => searchGlobalErp(index, query, category, 36),
    [index, query, category]
  );

  const matchingModules = useMemo(() => {
    if (!modules.length || category !== "all") return [];
    const norm = normalizeSearchText(query);
    if (!norm) return modules.slice(0, 4);
    const tokens = norm.split(" ").filter(Boolean);
    return modules
      .filter((m) => {
        const hay = normalizeSearchText(`${m.label} ${m.hint} ${m.keywords}`);
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 4);
  }, [modules, query, category]);

  const categoryIcon = (cat: GlobalSearchItem["category"]) => {
    if (cat === "weighbridge") return <Scale className="h-3.5 w-3.5 shrink-0" />;
    if (cat === "site_logs") return <Mountain className="h-3.5 w-3.5 shrink-0" />;
    return <Package className="h-3.5 w-3.5 shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 sm:pt-20"
      dir={dir}
      lang={lang}
      role="dialog"
      aria-modal="true"
      aria-label={copy.dialogTitle}
      style={{ background: "rgba(6, 5, 4, 0.68)", backdropFilter: "blur(5px)" }}
      onMouseDown={onClose}
    >
      <div
        className="surface modal-card w-full max-w-2xl overflow-hidden"
        style={{ boxShadow: "var(--shadow-xl)", borderColor: "var(--border-hover)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Search Input Header with RTL-aware text entry */}
        <div
          className="flex items-center gap-2.5 px-4 py-3"
          style={{ borderBottom: "1px solid var(--border-hair)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} aria-hidden="true" />
          <input
            autoFocus
            type="search"
            dir={dir}
            lang={lang}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (results.length > 0) {
                  onSelectRecord(results[0]);
                } else if (matchingModules.length > 0 && onSelectModule) {
                  onSelectModule(matchingModules[0].tab);
                }
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
            placeholder={copy.placeholder}
            aria-label={copy.dialogTitle}
            className="w-full bg-transparent border-0 outline-none text-sm text-start"
            style={{ color: "var(--text-primary)", unicodeBidi: "plaintext" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="btn btn-ghost py-1 px-2 text-[11px]"
              aria-label={copy.clearLabel}
            >
              {copy.clearLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-icon shrink-0"
            aria-label={copy.closeLabel}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Tabs: All / Weighbridge / Site Logs / Inventory */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          style={{ background: "var(--bg-elevated)", borderBottom: "1px solid var(--border-hair)" }}
        >
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={copy.dialogTitle}>
            {(
              [
                { id: "all", label: copy.allTab, count: categoryCounts.all },
                { id: "weighbridge", label: copy.weighbridgeTab, count: categoryCounts.weighbridge },
                { id: "site_logs", label: copy.siteLogsTab, count: categoryCounts.site_logs },
                { id: "inventory", label: copy.inventoryTab, count: categoryCounts.inventory },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={category === tab.id}
                onClick={() => setCategory(tab.id)}
                className={`chip inline-flex items-center gap-1.5 ${category === tab.id ? "active" : ""}`}
              >
                <span>{tab.label}</span>
                <span className="mono text-[10.5px] tnum opacity-80">({tab.count})</span>
              </button>
            ))}
          </div>
          <span className="text-[11px] hidden sm:inline" style={{ color: "var(--text-muted)" }}>
            {copy.rtlHint}
          </span>
        </div>

        {/* Search Results Body */}
        <div className="max-h-[62vh] overflow-y-auto p-3 space-y-3">
          {/* Matching ERP records across Weighbridge, Site Logs, and Inventory */}
          <div className="space-y-1.5">
            <div className="px-2 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              {copy.recordsSection} ({results.length})
            </div>
            {results.length === 0 ? (
              <p className="empty-state text-xs">{copy.emptyState}</p>
            ) : (
              <div className="space-y-1" role="list">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    onClick={() => onSelectRecord(item)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-start cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
                    style={{ border: "1px solid var(--border-hair)" }}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className="mt-0.5 h-7 w-7 rounded-md flex items-center justify-center shrink-0"
                        style={{ background: "var(--accent-subtle)", color: "var(--accent)" }}
                      >
                        {categoryIcon(item.category)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="code-tag" dir="ltr">
                            {item.code}
                          </span>
                          <span className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                            {item.title}
                          </span>
                          <span
                            className="text-[10.5px] px-1.5 py-0.5 rounded"
                            style={{ background: "var(--bg-elevated)", color: "var(--text-secondary)" }}
                          >
                            {item.kindLabel}
                          </span>
                        </div>
                        <div className="text-[11.5px] truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="mono text-xs font-semibold tnum" dir="ltr" style={{ color: "var(--accent)" }}>
                        {item.metric}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
                        style={{ color: "var(--text-muted)" }}
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick Module Navigation */}
          {matchingModules.length > 0 && onSelectModule && (
            <div className="space-y-1.5 pt-2" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <div className="px-2 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {copy.modulesSection}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {matchingModules.map((mod) => (
                  <button
                    key={mod.tab}
                    type="button"
                    onClick={() => onSelectModule(mod.tab)}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-start cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0" style={{ color: "var(--accent)" }}>
                        {mod.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                          {mod.label}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                          {mod.hint}
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
                      style={{ color: "var(--text-muted)" }}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
