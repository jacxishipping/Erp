"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  DollarSign,
  Download,
  Factory,
  Fuel,
  HardHat,
  Landmark,
  Lock,
  MessageCircle,
  Mountain,
  Pencil,
  Plus,
  Scale,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { ZoneFormModal } from "@/components/ZoneFormModal";
import {
  ConsumableItem,
  CurrencyCode,
  CustomerAccount,
  DailyProductionPoint,
  ExtractionLog,
  FinancialEntry,
  FleetAsset,
  MineZone,
  ProcessingBatch,
  SupplierBill,
  MompRoyaltyAssessment,
  UserRole,
  WeighbridgeTicket,
} from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { EASY_UX } from "@/lib/easy-ux";
import { ActiveTab } from "@/lib/navigation";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import {
  buildWhatsAppUrl,
  downloadShiftSummaryHtml,
  formatShiftSummaryText,
  ShiftSummaryData,
} from "@/lib/export-reports";
import { mineDate } from "@/lib/dashboard";

interface ExecutiveDashboardProps {
  t: TranslationDict;
  currency: CurrencyCode;
  usdToAfn: number;
  role: UserRole;
  operatorName?: string | null;
  zones: MineZone[];
  extractionLogs: ExtractionLog[];
  processingBatches?: ProcessingBatch[];
  tickets: WeighbridgeTicket[];
  weeklySeries: DailyProductionPoint[];
  consumables?: ConsumableItem[];
  customers?: CustomerAccount[];
  supplierBills?: SupplierBill[];
  fleetAssets?: FleetAsset[];
  financialLedger?: FinancialEntry[];
  lang: "en" | "fa" | "ps";
  royaltyRateAfnPerMt?: number;
  mompRoyalties?: MompRoyaltyAssessment[];
  onQuickAction?: (tab: ActiveTab, openForm?: boolean) => void;
  onToast?: (msg: string) => void;
  onSaveZone?: (zone: Partial<MineZone>) => Promise<void>;
  onDeleteZone?: (code: string) => Promise<void>;
}

export function ExecutiveDashboard({
  t,
  currency,
  usdToAfn,
  role,
  operatorName,
  zones,
  extractionLogs,
  processingBatches = [],
  tickets,
  weeklySeries,
  consumables = [],
  customers = [],
  supplierBills = [],
  fleetAssets = [],
  financialLedger = [],
  lang,
  royaltyRateAfnPerMt = 350,
  mompRoyalties = [],
  onQuickAction,
  onToast,
  onSaveZone,
  onDeleteZone,
}: ExecutiveDashboardProps) {
  const [showDetailed, setShowDetailed] = useState(false);
  const [showShiftReport, setShowShiftReport] = useState(false);
  const [zoneModal, setZoneModal] = useState<{
    mode: "add" | "edit" | "delete";
    zone: MineZone | null;
  } | null>(null);
  const ux = EASY_UX[lang];
  const perms = ROLE_PERMISSIONS[role];
  const activeZones = zones.filter((z) => z.isActive !== false);
  const canManageZones = role === "MINE_OWNER" && Boolean(onSaveZone);
  const today = mineDate(new Date());
  const todayExtractions = extractionLogs.filter((log) => mineDate(log.logDate) === today);
  const todayBatches = processingBatches.filter((batch) => mineDate(batch.processedAt) === today);
  const totalExtractedToday = todayExtractions.reduce((acc, log) => acc + log.rawTonnageMt, 0);
  const totalFuelToday = todayExtractions.reduce((acc, log) => acc + log.fuelUsedL, 0);
  const fuelPerMt = totalExtractedToday > 0 ? totalFuelToday / totalExtractedToday : 0;
  const activeOutboundTickets = tickets.filter((tk) => tk.status === "ACTIVE" && tk.direction === "OUTBOUND_DISPATCH");
  const todayTickets = activeOutboundTickets.filter((ticket) => mineDate(ticket.weighOutAt) === today);
  const totalDispatchedMt = todayTickets.reduce((acc, tk) => acc + tk.netWeightKg / 1000, 0);
  const totalRevenueAfn = todayTickets.reduce((acc, tk) => acc + (tk.netWeightKg / 1000) * tk.unitPriceAfnPerMt, 0);
  const processedTodayMt = todayBatches.reduce((acc, b) => acc + b.outputTonnageMt, 0);
  const intakeTotalMt = processingBatches.reduce((acc, b) => acc + b.intakeTonnageMt, 0);
  const recoveryPct = intakeTotalMt > 0 ? Math.min(100, (processedTodayMt / intakeTotalMt) * 100) : 0;
  const pendingMompRoyaltyAfn = mompRoyalties.filter((item) => item.status !== "PAID").reduce((sum, item) => sum + item.totalRoyaltyAfn, 0);
  const maxChartVal = Math.max(...weeklySeries.map((d) => Math.max(d.extractedMt, d.processedMt, d.dispatchedMt)), 100);
  const halfChartVal = Math.round(maxChartVal / 2);

  // Smart Needs Attention alerts
  const lowStockCount = consumables.filter((c) => c.stockQty <= c.reorderLevel).length;
  const pendingVoidCount = tickets.filter((tk) => tk.status === "VOID_PENDING").length;
  const nearCreditCount = customers.filter(
    (c) => c.creditLimitAfn > 0 && c.outstandingAfn / c.creditLimitAfn >= 0.85
  ).length;
  const unpaidBillsCount = supplierBills.filter((b) => b.status === "UNPAID").length;
  const fleetDueCount = fleetAssets.filter(
    (f) => f.status === "SERVICE_DUE" || f.status === "DOWN"
  ).length;

  const urgentAlerts: Array<{
    id: string;
    tab: ActiveTab;
    text: string;
    tone: "amber" | "rose";
  }> = [];

  if (pendingVoidCount > 0 && (perms.canApproveVoidTicket || perms.canCreateWeighbridge)) {
    urgentAlerts.push({
      id: "voids",
      tab: "weighbridge",
      text: formatTranslationTemplate(ux.alerts.pendingVoid, { count: pendingVoidCount }),
      tone: "rose",
    });
  }
  if (lowStockCount > 0 && (perms.canManageInventory || perms.canManageProcessing)) {
    urgentAlerts.push({
      id: "stock",
      tab: "stores",
      text: formatTranslationTemplate(ux.alerts.lowStock, { count: lowStockCount }),
      tone: "amber",
    });
  }
  if (nearCreditCount > 0 && perms.canViewFinancials) {
    urgentAlerts.push({
      id: "credit",
      tab: "finance",
      text: formatTranslationTemplate(ux.alerts.nearCreditLimit, { count: nearCreditCount }),
      tone: "rose",
    });
  }
  if (unpaidBillsCount > 0 && perms.canViewFinancials) {
    urgentAlerts.push({
      id: "bills",
      tab: "suppliers",
      text: formatTranslationTemplate(ux.alerts.unpaidBills, { count: unpaidBillsCount }),
      tone: "amber",
    });
  }
  if (fleetDueCount > 0 && perms.canCreateExtractionLog) {
    urgentAlerts.push({
      id: "fleet",
      tab: "extraction",
      text: formatTranslationTemplate(ux.alerts.fleetServiceDue, { count: fleetDueCount }),
      tone: "amber",
    });
  }

  // End-of-shift summary calculations
  const collectedAfn = financialLedger
    .filter((f) => f.entryType === "RECEIVABLE_PAYMENT" && mineDate(f.recordedAt) === today)
    .reduce((sum, f) => sum + f.amountAfnEquiv, 0);
  const expenseTypes = new Set(["SUPPLIER_BILL", "ROYALTY_PAYMENT", "MINE_EXPENSE", "PAYROLL_SALARY", "PAYROLL_ADVANCE", "GOVERNMENT_PAYMENT"]);
  const expensesAfn = financialLedger
    .filter((entry) => expenseTypes.has(entry.entryType) && mineDate(entry.recordedAt) === today)
    .reduce((sum, entry) => sum + entry.amountAfnEquiv, 0);
  const shiftSummary: ShiftSummaryData = {
    date: today,
    extractedMt: totalExtractedToday,
    processedMt: processedTodayMt,
    dispatchedMt: totalDispatchedMt,
    activeTickets: activeOutboundTickets.length,
    dispatchRevenueAfn: totalRevenueAfn,
    collectedAfn,
    expensesAfn,
    dieselUsedL: totalFuelToday,
    pendingVoids: pendingVoidCount,
  };
  const shiftWhatsAppText = formatShiftSummaryText(shiftSummary, currency, usdToAfn, lang);

  async function copyShiftSummary() {
    try {
      await navigator.clipboard.writeText(shiftWhatsAppText);
      onToast?.(ux.share.copied);
    } catch {
      // Fallback ignored silently
    }
  }

  const quickActions: Array<{
    tab: ActiveTab;
    openForm: boolean;
    title: string;
    desc: string;
    icon: React.ReactNode;
    primary?: boolean;
  }> = [];

  if (perms.canCreateWeighbridge) {
    quickActions.push({
      tab: "weighbridge",
      openForm: true,
      title: ux.home.actionWeighTitle,
      desc: ux.home.actionWeighDesc,
      icon: <Scale className="h-5 w-5" />,
      primary: true,
    });
  }
  if (perms.canCreateExtractionLog) {
    quickActions.push({
      tab: "extraction",
      openForm: true,
      title: ux.home.actionExtractTitle,
      desc: ux.home.actionExtractDesc,
      icon: <Mountain className="h-5 w-5" />,
    });
  }
  if (perms.canManageFinance || perms.canViewFinancials) {
    quickActions.push({
      tab: "finance",
      openForm: perms.canManageFinance,
      title: ux.home.actionFinanceTitle,
      desc: ux.home.actionFinanceDesc,
      icon: <DollarSign className="h-5 w-5" />,
    });
  }
  if (perms.canViewFinancials) {
    quickActions.push({
      tab: "reports",
      openForm: false,
      title: ux.home.actionReportsTitle,
      desc: ux.home.actionReportsDesc,
      icon: <BarChart3 className="h-5 w-5" />,
    });
  }
  if ((perms.canManageProcessing || perms.canManageInventory) && quickActions.length < 4) {
    quickActions.push({
      tab: "processing",
      openForm: false,
      title: ux.home.actionProcessingTitle,
      desc: ux.home.actionProcessingDesc,
      icon: <Factory className="h-5 w-5" />,
    });
  }
  if ((perms.canManagePayroll || perms.canLogHse) && quickActions.length < 4) {
    quickActions.push({
      tab: "hr_hse",
      openForm: false,
      title: ux.home.actionHrTitle,
      desc: ux.home.actionHrDesc,
      icon: <HardHat className="h-5 w-5" />,
    });
  }

  const visibleActions = quickActions.slice(0, 4);

  return (
    <div className="space-y-6 anim-enter">
      {/* Friendly Welcome Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">
            {ux.home.greeting}
            {operatorName ? `, ${operatorName}` : ""}
          </h1>
          <p className="page-subtitle">{ux.home.subGreeting}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs mono tnum" style={{ color: "var(--text-secondary)" }}>
            1 USD = {usdToAfn.toFixed(2)} AFN
          </span>
          <button
            type="button"
            onClick={() => setShowShiftReport(true)}
            className="btn py-1.5 px-3 text-xs"
          >
            <ClipboardCheck className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>{ux.shiftReport.button}</span>
          </button>
        </div>
      </div>

      {/* Task-First Quick Action Launchpad */}
      {visibleActions.length > 0 && onQuickAction && (
        <section className="space-y-3" aria-label={ux.home.whatToDo}>
          <h2 className="section-heading">{ux.home.whatToDo}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {visibleActions.map((action) => (
              <button
                key={action.tab}
                type="button"
                onClick={() => onQuickAction(action.tab, action.openForm)}
                className="surface surface-lift p-5 text-start flex flex-col justify-between gap-4 cursor-pointer group"
                style={
                  action.primary
                    ? { borderColor: "color-mix(in srgb, var(--accent) 45%, transparent)" }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <span
                    className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      background: action.primary ? "var(--accent)" : "var(--accent-subtle)",
                      color: action.primary ? "#1A1714" : "var(--accent)",
                    }}
                  >
                    {action.icon}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                    style={{ color: "var(--text-muted)" }}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {action.title}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {action.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Smart Needs Attention Alerts */}
      {urgentAlerts.length > 0 && onQuickAction && (
        <section className="surface p-4 space-y-2.5" aria-label={ux.alerts.title}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: "var(--amber)" }} />
              <h2 className="text-xs font-semibold">{ux.alerts.title}</h2>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                — {ux.alerts.subtitle}
              </span>
            </div>
            <span className="mono text-[11px] font-semibold" style={{ color: "var(--amber)" }}>
              {urgentAlerts.length}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {urgentAlerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => onQuickAction(alert.tab, false)}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-start text-xs cursor-pointer transition-colors"
                style={{
                  background: alert.tone === "rose" ? "var(--rose-subtle)" : "var(--amber-subtle)",
                  border: `1px solid color-mix(in srgb, ${alert.tone === "rose" ? "var(--rose)" : "var(--amber)"} 30%, transparent)`,
                }}
              >
                <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                  {alert.text}
                </span>
                <span
                  className="inline-flex items-center gap-1 font-semibold shrink-0"
                  style={{ color: alert.tone === "rose" ? "var(--rose)" : "var(--amber)" }}
                >
                  {ux.alerts.reviewNow}
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* End-of-Shift Closing Report Modal */}
      {showShiftReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ux.shiftReport.title}
          style={{ background: "rgba(6, 5, 4, 0.65)", backdropFilter: "blur(4px)" }}
          onMouseDown={() => setShowShiftReport(false)}
        >
          <div
            className="surface modal-card w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: "var(--shadow-xl)", borderColor: "var(--border-hover)" }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  {ux.shiftReport.title}
                </h2>
                <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                  {ux.shiftReport.subtitle}
                </p>
              </div>
              <button type="button" onClick={() => setShowShiftReport(false)} className="btn btn-ghost btn-icon" aria-label={ux.guide.close}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <SummaryCell label={ux.shiftReport.extracted} value={`${formatNumber(shiftSummary.extractedMt, 1)} ${t.common.mt}`} />
              <SummaryCell label={ux.shiftReport.processed} value={`${formatNumber(shiftSummary.processedMt, 1)} ${t.common.mt}`} />
              <SummaryCell label={ux.shiftReport.dispatched} value={`${formatNumber(shiftSummary.dispatchedMt, 2)} ${t.common.mt} (${shiftSummary.activeTickets})`} />
              <SummaryCell label={ux.shiftReport.dieselUsed} value={`${formatNumber(shiftSummary.dieselUsedL, 0)} ${t.common.liters}`} />
              {perms.canViewFinancials && (
                <>
                  <SummaryCell label={ux.shiftReport.revenue} value={formatCurrency(shiftSummary.dispatchRevenueAfn, currency, usdToAfn)} accent />
                  <SummaryCell label={ux.shiftReport.collected} value={formatCurrency(shiftSummary.collectedAfn, currency, usdToAfn)} green />
                  <SummaryCell label={ux.shiftReport.expenses} value={formatCurrency(shiftSummary.expensesAfn, currency, usdToAfn)} />
                </>
              )}
              <SummaryCell label={ux.shiftReport.pendingVoids} value={String(shiftSummary.pendingVoids)} />
            </div>

            {shiftSummary.pendingVoids === 0 && (
              <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: "var(--green-subtle)", color: "var(--green)" }}>
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{ux.alerts.allClear}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <button type="button" onClick={copyShiftSummary} className="btn text-xs">
                <Copy className="h-3.5 w-3.5" />
                {ux.share.copyText}
              </button>
              <a
                href={buildWhatsAppUrl(shiftWhatsAppText)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn text-xs"
                style={{ color: "var(--green)" }}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {ux.share.whatsapp}
              </a>
              <button
                type="button"
                onClick={() => downloadShiftSummaryHtml(shiftSummary, currency, usdToAfn, lang)}
                className="btn btn-primary text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                {ux.share.downloadSheet}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Essential Today's Overview (4 clean numbers) */}
      <section className="space-y-3" aria-label={ux.home.todaysSummary}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="section-heading">{ux.home.todaysSummary}</h2>
          <button
            type="button"
            onClick={() => setShowDetailed((v) => !v)}
            className="btn btn-ghost py-1 px-2.5 text-xs"
          >
            {showDetailed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showDetailed ? ux.home.hideMoreStats : ux.home.showMoreStats}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title={t.kpi.extractedToday}
            value={`${formatNumber(totalExtractedToday, 1)} ${t.common.mt}`}
            sub={`${activeZones.length} ${t.kpi.activeZones}`}
            icon={<Mountain className="h-4 w-4" />}
            accent
          />
          <KpiCard
            title={t.kpi.processedToday}
            value={`${formatNumber(processedTodayMt, 1)} ${t.common.mt}`}
            sub={intakeTotalMt > 0 ? `${formatNumber(recoveryPct, 1)}%` : `${processingBatches.length}`}
            icon={<Activity className="h-4 w-4" />}
          />
          <KpiCard
            title={t.kpi.dispatchedToday}
            value={`${formatNumber(totalDispatchedMt, 2)} ${t.common.mt}`}
            sub={formatTranslationTemplate(t.kpi.ticketCount, { count: activeOutboundTickets.length })}
            icon={<Scale className="h-4 w-4" />}
          />
          <KpiCard
            title={t.kpi.revenueToday}
            value={perms.canViewFinancials ? formatCurrency(totalRevenueAfn, currency, usdToAfn) : t.common.rbacRestricted}
            locked={!perms.canViewFinancials}
            sub={perms.canViewFinancials ? `1 USD = ${usdToAfn.toFixed(2)} AFN` : t.common.noPermission}
            icon={<DollarSign className="h-4 w-4" />}
            accent={perms.canViewFinancials}
          />
        </div>
      </section>

      {/* Active Mine Zones — Always easy to scan */}
      <div className="surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="section-heading">{t.kpi.activeZones}</h3>
            <span className="text-xs mono tnum" style={{ color: "var(--text-muted)" }}>
              {activeZones.length}
            </span>
          </div>
          {canManageZones && (
            <button
              type="button"
              onClick={() => setZoneModal({ mode: "add", zone: null })}
              className="btn py-1 px-2.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === "fa" ? "افزودن ساحه" : lang === "ps" ? "ساحه زیاته کړئ" : "Add Zone"}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {activeZones.map((zone) => {
            const pct = zone.dailyTargetMt > 0 ? Math.min(100, Math.round((zone.todayExtractedMt / zone.dailyTargetMt) * 100)) : 0;
            const zoneName = lang === "fa" ? zone.nameFa : lang === "ps" ? zone.namePs : zone.nameEn;
            return (
              <div key={zone.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{zoneName}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      {formatNumber(zone.todayExtractedMt, 1)} / {zone.dailyTargetMt} {t.common.mt}
                    </span>
                    {canManageZones && (
                      <>
                        <button
                          type="button"
                          onClick={() => setZoneModal({ mode: "edit", zone })}
                          className="p-1 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title={lang === "fa" ? "ویرایش ساحه" : lang === "ps" ? "ساحه سمه کړئ" : "Edit zone"}
                          aria-label={`Edit ${zone.code}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {onDeleteZone && (
                          <button
                            type="button"
                            onClick={() => setZoneModal({ mode: "delete", zone })}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: "var(--rose)" }}
                            title={lang === "fa" ? "حذف ساحه" : lang === "ps" ? "ساحه حذف کړئ" : "Delete zone"}
                            aria-label={`Delete ${zone.code}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${pct}%`, background: pct >= 85 ? "var(--green)" : "var(--accent)" }} />
                </div>
                <div className="flex justify-between text-[11px] mono" style={{ color: "var(--text-muted)" }}>
                  <span>{zone.code} · {zone.region}</span>
                  <span>{pct}%</span>
                </div>
              </div>
            );
          })}
          {activeZones.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>—</p>
          ) : null}
        </div>
      </div>

      {zoneModal && onSaveZone && (
        <ZoneFormModal
          lang={lang}
          zone={zoneModal.zone}
          initialConfirmDelete={zoneModal.mode === "delete"}
          onSave={onSaveZone}
          onDelete={onDeleteZone}
          onClose={() => setZoneModal(null)}
        />
      )}

      {/* Expandable Detailed Metrics & 7-Day Chart (Progressive Disclosure) */}
      {showDetailed && (
        <div className="space-y-5 anim-enter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard
              title={t.kpi.fuelEfficiency}
              value={`${formatNumber(fuelPerMt, 2)} ${t.common.liters}/${t.common.mt}`}
              sub={formatTranslationTemplate(t.kpi.dieselConsumed, { value: formatNumber(totalFuelToday, 0), unit: t.common.liters })}
              icon={<Fuel className="h-4 w-4" />}
            />
            <KpiCard
              title={t.kpi.mompRoyalty}
              value={perms.canViewFinancials || perms.canViewCompliance ? formatCurrency(pendingMompRoyaltyAfn, currency, usdToAfn) : t.common.rbacRestricted}
              locked={!perms.canViewFinancials && !perms.canViewCompliance}
              sub={formatTranslationTemplate(t.kpi.royaltyRateAssessment, { rate: royaltyRateAfnPerMt })}
              icon={<Landmark className="h-4 w-4" />}
            />
            <div className="surface surface-lift p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  {t.kpi.plantThroughput}
                </span>
                <span
                  className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: "var(--bg-elevated)", color: "var(--accent)" }}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="space-y-2">
                <div className="kpi-value mono tnum">
                  {intakeTotalMt > 0 ? `${formatNumber(recoveryPct, 1)}%` : `${formatNumber(processedTodayMt, 1)} ${t.common.mt}`}
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.max(0, Math.min(100, recoveryPct))}%`, background: "var(--accent)" }}
                  />
                </div>
                <p className="text-[11.5px] mono" style={{ color: "var(--text-muted)" }}>
                  {formatNumber(processedTodayMt, 1)} / {formatNumber(intakeTotalMt || totalExtractedToday, 1)} {t.common.mt}
                </p>
              </div>
            </div>
          </div>

          <div className="surface p-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h3 className="section-heading">{t.kpi.productionVsDispatch}</h3>
              <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: "var(--text-secondary)" }}>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ background: "var(--accent)" }} />
                  {t.kpi.extractedLabel}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ background: "var(--sky)" }} />
                  {t.kpi.processedLabel}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ background: "var(--green)" }} />
                  {t.kpi.dispatchedLabel}
                </span>
              </div>
            </div>

            <div className="relative pt-2">
              <div className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <span className="mono text-[10px] w-10 text-end shrink-0" style={{ color: "var(--text-muted)" }}>
                    {formatNumber(maxChartVal, 0)}
                  </span>
                  <span className="flex-1 border-b border-dashed" style={{ borderColor: "var(--border-hair)" }} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="mono text-[10px] w-10 text-end shrink-0" style={{ color: "var(--text-muted)" }}>
                    {formatNumber(halfChartVal, 0)}
                  </span>
                  <span className="flex-1 border-b border-dashed" style={{ borderColor: "var(--border-hair)" }} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="mono text-[10px] w-10 text-end shrink-0" style={{ color: "var(--text-muted)" }}>
                    0
                  </span>
                  <span className="flex-1 border-b" style={{ borderColor: "var(--border-hair)" }} />
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-52 ps-12 pt-1">
                {weeklySeries.map((pt) => {
                  const hExt = Math.max(pt.extractedMt > 0 ? 3 : 0, Math.round((pt.extractedMt / maxChartVal) * 100));
                  const hProc = Math.max(pt.processedMt > 0 ? 3 : 0, Math.round((pt.processedMt / maxChartVal) * 100));
                  const hDisp = Math.max(pt.dispatchedMt > 0 ? 3 : 0, Math.round((pt.dispatchedMt / maxChartVal) * 100));
                  return (
                    <div key={pt.day} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div className="flex items-end gap-1 w-full justify-center h-40">
                        <div
                          title={formatTranslationTemplate(t.kpi.chartBarTooltip, { label: t.kpi.extractedLabel, value: pt.extractedMt })}
                          style={{ height: `${hExt}%`, background: "var(--accent)" }}
                          className="w-2.5 sm:w-3.5 rounded-t-[3px] transition-[height] duration-300"
                        />
                        <div
                          title={formatTranslationTemplate(t.kpi.chartBarTooltip, { label: t.kpi.processedLabel, value: pt.processedMt })}
                          style={{ height: `${hProc}%`, background: "var(--sky)" }}
                          className="w-2.5 sm:w-3.5 rounded-t-[3px] transition-[height] duration-300"
                        />
                        <div
                          title={formatTranslationTemplate(t.kpi.chartBarTooltip, { label: t.kpi.dispatchedLabel, value: pt.dispatchedMt })}
                          style={{ height: `${hDisp}%`, background: "var(--green)" }}
                          className="w-2.5 sm:w-3.5 rounded-t-[3px] transition-[height] duration-300"
                        />
                      </div>
                      <span className="mono text-[10.5px] truncate max-w-full" style={{ color: "var(--text-muted)" }}>
                        {pt.day.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
  locked,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  locked?: boolean;
  accent?: boolean;
}) {
  return (
    <div className="surface surface-lift p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          {title}
        </span>
        <span
          className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
          style={{
            background: accent && !locked ? "var(--accent-subtle)" : "var(--bg-elevated)",
            color: locked ? "var(--text-muted)" : accent ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {locked ? <Lock className="h-3.5 w-3.5" /> : icon}
        </span>
      </div>
      <div>
        <div
          className={`font-semibold mono tnum ${locked ? "text-xs" : "kpi-value"}`}
          style={{ color: locked ? "var(--text-muted)" : accent ? "var(--accent)" : "var(--text-primary)" }}
        >
          {value}
        </div>
        <p className="text-[11.5px] mt-1.5 min-h-[16px]" style={{ color: "var(--text-muted)" }}>
          {sub}
        </p>
      </div>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  accent,
  green,
}: {
  label: string;
  value: string;
  accent?: boolean;
  green?: boolean;
}) {
  return (
    <div className="p-3 rounded-lg" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hair)" }}>
      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{label}</div>
      <div
        className="mono font-semibold text-sm mt-1"
        style={{ color: green ? "var(--green)" : accent ? "var(--accent)" : "var(--text-primary)" }}
      >
        {value}
      </div>
    </div>
  );
}
