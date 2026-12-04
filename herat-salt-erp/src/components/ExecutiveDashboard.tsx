"use client";

import React from "react";
import {
  Activity,
  DollarSign,
  Fuel,
  Landmark,
  Lock,
  Mountain,
  Scale,
  ShieldCheck,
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
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { formatTranslationTemplate } from "@/lib/runtime-translations";

interface ExecutiveDashboardProps {
  t: TranslationDict;
  currency: CurrencyCode;
  usdToAfn: number;
  role: UserRole;
  zones: MineZone[];
  extractionLogs: ExtractionLog[];
  processingBatches?: ProcessingBatch[];
  tickets: WeighbridgeTicket[];
  weeklySeries: DailyProductionPoint[];
  lang: "en" | "fa" | "ps";
  royaltyRateAfnPerMt?: number;
}

export function ExecutiveDashboard({
  t,
  currency,
  usdToAfn,
  role,
  zones,
  extractionLogs,
  processingBatches = [],
  tickets,
  weeklySeries,
  lang,
  royaltyRateAfnPerMt = 350,
}: ExecutiveDashboardProps) {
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

  return (
    <div className="space-y-6 anim-enter">
      {/* Compliance & Exchange Rate Banner */}
      <div className="alert-banner alert-banner-success flex-col sm:flex-row items-start sm:items-center">
        <div className="flex items-start gap-3">
          <span
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{ background: "var(--green-subtle)", color: "var(--green)" }}
          >
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              {t.kpi.complianceBannerTitle}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {t.kpi.complianceBannerSub}
            </p>
          </div>
        </div>
        <div className="code-tag shrink-0 py-1 px-2.5">
          1 USD = {usdToAfn.toFixed(2)} AFN
        </div>
      </div>

      {/* Primary KPI Grid */}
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

      {/* Secondary KPIs */}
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

      {/* Chart & Zone Quotas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 7-Day Production vs Dispatch Chart */}
        <div className="lg:col-span-2 surface p-5 flex flex-col justify-between">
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
            {/* Subtle horizontal scale reference lines */}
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

        {/* Active Mine Zones */}
        <div className="surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="section-heading">{t.kpi.activeZones}</h3>
            <span className="status-dot green text-[11px]">{t.kpi.live}</span>
          </div>
          <div className="space-y-4">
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
      </div>

      {/* Site Scale & Sync Status Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface px-4 py-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="code-tag">KANTA-GHR-01</span>
              <span className="status-dot green text-[11px]">{t.kpi.terminalOnline}</span>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{t.kpi.weighbridgeTelemetry}</p>
          </div>
        </div>
        <div className="surface px-4 py-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="code-tag">SYNC-ENGINE</span>
              <span className="badge badge-amber">{t.kpi.terminalIdempotent}</span>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {formatTranslationTemplate(t.kpi.syncTelemetry, { tickets: tickets.length, logs: extractionLogs.length })}
            </p>
          </div>
        </div>
      </div>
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
