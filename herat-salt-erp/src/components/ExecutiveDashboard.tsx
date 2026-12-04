"use client";

import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Factory,
  Fuel,
  HardHat,
  Landmark,
  Lock,
  Mountain,
  Scale,
  TrendingUp,
} from "lucide-react";
import {
  CurrencyCode,
  DailyProductionPoint,
  ExtractionLog,
  MineZone,
  ProcessingBatch,
  UserRole,
  WeighbridgeTicket,
} from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { EASY_UX } from "@/lib/easy-ux";
import { ActiveTab } from "@/lib/navigation";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { formatTranslationTemplate } from "@/lib/runtime-translations";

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
  lang: "en" | "fa" | "ps";
  royaltyRateAfnPerMt?: number;
  onQuickAction?: (tab: ActiveTab, openForm?: boolean) => void;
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
  lang,
  royaltyRateAfnPerMt = 350,
  onQuickAction,
}: ExecutiveDashboardProps) {
  const [showDetailed, setShowDetailed] = useState(false);
  const ux = EASY_UX[lang];
  const perms = ROLE_PERMISSIONS[role];
  const totalExtractedToday = extractionLogs.reduce((acc, log) => acc + log.rawTonnageMt, 0);
  const totalFuelToday = extractionLogs.reduce((acc, log) => acc + log.fuelUsedL, 0);
  const fuelPerMt = totalExtractedToday > 0 ? totalFuelToday / totalExtractedToday : 0;
  const activeOutboundTickets = tickets.filter((tk) => tk.status === "ACTIVE" && tk.direction === "OUTBOUND_DISPATCH");
  const totalDispatchedMt = activeOutboundTickets.reduce((acc, tk) => acc + tk.netWeightKg / 1000, 0);
  const totalRevenueAfn = activeOutboundTickets.reduce((acc, tk) => acc + (tk.netWeightKg / 1000) * tk.unitPriceAfnPerMt, 0);
  const processedTodayMt = processingBatches.reduce((acc, b) => acc + b.outputTonnageMt, 0);
  const intakeTotalMt = processingBatches.reduce((acc, b) => acc + b.intakeTonnageMt, 0);
  const recoveryPct = intakeTotalMt > 0 ? Math.min(100, (processedTodayMt / intakeTotalMt) * 100) : 0;
  const pendingMompRoyaltyAfn = totalExtractedToday * royaltyRateAfnPerMt;
  const maxChartVal = Math.max(...weeklySeries.map((d) => Math.max(d.extractedMt, d.processedMt, d.dispatchedMt)), 100);
  const halfChartVal = Math.round(maxChartVal / 2);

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
        <div className="text-xs mono tnum" style={{ color: "var(--text-secondary)" }}>
          1 USD = {usdToAfn.toFixed(2)} AFN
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
            sub={`${zones.length} ${t.kpi.activeZones}`}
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
          <h3 className="section-heading">{t.kpi.activeZones}</h3>
          <span className="text-xs mono tnum" style={{ color: "var(--text-muted)" }}>
            {zones.length}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {zones.map((zone) => {
            const pct = zone.dailyTargetMt > 0 ? Math.min(100, Math.round((zone.todayExtractedMt / zone.dailyTargetMt) * 100)) : 0;
            const zoneName = lang === "fa" ? zone.nameFa : lang === "ps" ? zone.namePs : zone.nameEn;
            return (
              <div key={zone.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{zoneName}</span>
                  <span className="mono text-[11px] shrink-0" style={{ color: "var(--text-secondary)" }}>
                    {formatNumber(zone.todayExtractedMt, 1)} / {zone.dailyTargetMt} {t.common.mt}
                  </span>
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
          {zones.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>—</p>
          ) : null}
        </div>
      </div>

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
