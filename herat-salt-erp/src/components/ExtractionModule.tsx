"use client";

import React, { useState } from "react";
import { AsyncForm, normalizeNumericInput } from "@/components/AsyncForm";
import { DataTable } from "@/components/DataTable";
import { ZoneFormModal } from "@/components/ZoneFormModal";
import { FormDialog } from "@/components/FormDialog";
import { ChevronDown, ChevronUp, Fuel, Mountain, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import {
  ExtractionLog,
  ExtractionMethod,
  FleetAsset,
  MineZone,
  UserRole,
} from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { EASY_UX } from "@/lib/easy-ux";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface ExtractionModuleProps {
  t: TranslationDict;
  lang: "en" | "fa" | "ps";
  role: UserRole;
  zones: MineZone[];
  fleetAssets?: FleetAsset[];
  extractionLogs: ExtractionLog[];
  initialOpenForm?: boolean;
  onCreateExtraction: (
    log: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">
  ) => Promise<void>;
  onFleetMaintenance?: (
    assetId: string,
    action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
    downtimeDeltaHrs: number,
    note: string
  ) => Promise<void>;
  onSaveZone?: (zone: Partial<MineZone>) => Promise<void>;
  onDeleteZone?: (code: string) => Promise<void>;
}

const FLEET_ASSETS = [
  { code: "EXC-CAT336-02", label: "fleetExcavator" },
  { code: "LDR-KOM950-01", label: "fleetWheelLoader" },
  { code: "TRK-HINO-05", label: "fleetDumpTruck" },
  { code: "CRUSH-METSO-01", label: "fleetPrimaryCrusher" },
  { code: "GEN-CAT500-01", label: "fleetGenerator" },
] as const;

export function ExtractionModule({
  t,
  lang,
  role,
  zones,
  fleetAssets = [],
  extractionLogs,
  initialOpenForm = false,
  onCreateExtraction,
  onFleetMaintenance,
  onSaveZone,
  onDeleteZone,
}: ExtractionModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const canManageZones = role === "MINE_OWNER" && Boolean(onSaveZone);
  const [showForm, setShowForm] = useState(Boolean(initialOpenForm && perms.canCreateExtractionLog));
  const [showOptional, setShowOptional] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [zoneModal, setZoneModal] = useState<{
    mode: "add" | "edit" | "delete";
    zone: MineZone | null;
  } | null>(null);

  const [zoneId, setZoneId] = useState(zones[0]?.id || "zone-ghr-01");
  const [shiftCode, setShiftCode] = useState<"SHIFT_A_DAY" | "SHIFT_B_NIGHT">(
    "SHIFT_A_DAY"
  );
  const [method, setMethod] = useState<ExtractionMethod>(
    "ROCK_BLASTING_CUTTING"
  );
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawTonnageMt, setRawTonnageMt] = useState("");
  const [crewLeadName, setCrewLeadName] = useState("");
  const [equipmentCode, setEquipmentCode] = useState(fleetAssets[0]?.assetCode || "EXC-CAT336-02");
  const [fuelUsedL, setFuelUsedL] = useState("0");
  const [engineHoursDelta, setEngineHoursDelta] = useState("8");
  const [moisturePct, setMoisturePct] = useState("2.5");
  const [notes, setNotes] = useState("");
  const [activeSection, setActiveSection] = useState<"zones" | "logs" | "fleet">("zones");

  const recentLeads = [...new Set(extractionLogs.map((l) => l.crewLeadName.trim()).filter(Boolean))].slice(0, 12);

  async function handleSubmit() {
    setErrorMsg(null);
    const selectedZone = zones.find((z) => z.id === zoneId) || zones[0];
    if (!selectedZone) {
      throw new Error(t.extraction.zoneRequired);
    }
    await onCreateExtraction({
      clientSyncId: crypto.randomUUID(),
      zoneId: selectedZone.id,
      zoneCode: selectedZone.code,
      shiftCode,
      logDate,
      method,
      rawTonnageMt: Number(rawTonnageMt),
      crewLeadName: crewLeadName.trim(),
      equipmentCode: (equipmentCode || "EXC-CAT336-02").split(" ")[0],
      fuelUsedL: Number(fuelUsedL) || 0,
      engineHoursDelta: Number(engineHoursDelta) || 0,
      moisturePct: Number(moisturePct) || 0,
      notes: notes.trim() || undefined,
      offlineCreatedAt: new Date().toISOString(),
    });
    setShowForm(false);
    setShowOptional(false);
    setRawTonnageMt("");
    setCrewLeadName("");
    setNotes("");
  }

  async function handleFleetMaintenance(
    assetId: string,
    action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
    downtimeDeltaHrs: number,
    note: string
  ) {
    if (!onFleetMaintenance) return;
    setErrorMsg(null);
    try {
      await onFleetMaintenance(assetId, action, downtimeDeltaHrs, note);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : t.extraction.fleetUpdateFailed);
    }
  }

  return (
    <div className="space-y-6 anim-enter print-site-log">
      <div className="page-header">
        <div>
          <h2 className="page-title">{t.extraction.title}</h2>
          <p className="page-subtitle">{t.extraction.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn text-xs"
          >
            <Printer className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            {lang === "fa" ? "چاپ گزارش ساحه" : lang === "ps" ? "د ساحې راپور چاپ" : "Print Site Logs"}
          </button>
          {canManageZones && (
            <button
              type="button"
              onClick={() => {
                setActiveSection("zones");
                setZoneModal({ mode: "add", zone: null });
              }}
              className="btn text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === "fa" ? "افزودن ساحه" : lang === "ps" ? "ساحه زیاته کړئ" : "Add Zone"}
            </button>
          )}
          {perms.canCreateExtractionLog && (
            <button
              type="button"
              onClick={() => {
                setActiveSection("logs");
                setShowForm((v) => !v);
              }}
              className="btn btn-primary shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.extraction.logExtractionBtn}
            </button>
          )}
        </div>
      </div>

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "zones"}
          onClick={() => setActiveSection("zones")}
          className={`tab-underline ${activeSection === "zones" ? "active" : ""}`}
        >
          <span>{t.extraction.zone}</span>
          <span className="tab-count">{zones.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "logs"}
          onClick={() => setActiveSection("logs")}
          className={`tab-underline ${activeSection === "logs" ? "active" : ""}`}
        >
          <span>{t.nav.extraction}</span>
          <span className="tab-count">{extractionLogs.length}</span>
        </button>
        {fleetAssets.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "fleet"}
            onClick={() => setActiveSection("fleet")}
            className={`tab-underline ${activeSection === "fleet" ? "active" : ""}`}
          >
            <span>{t.extraction.fleetMaintenanceTitle}</span>
            <span className="tab-count">{fleetAssets.length}</span>
          </button>
        )}
      </div>

      {errorMsg ? (
        <div className="alert-banner alert-banner-error" role="alert">
          <span className="text-xs font-medium">{errorMsg}</span>
        </div>
      ) : null}

      {/* Simplified Quick Extraction Form */}
      {showForm && perms.canCreateExtractionLog && (
        <FormDialog title={t.extraction.logExtractionBtn} closeLabel={t.weighbridge.close} onClose={() => setShowForm(false)}>
        <AsyncForm onSubmit={handleSubmit} className="surface p-5 sm:p-6 space-y-5 anim-enter" fieldsetClassName="async-fields space-y-5">
          {/* 1. Pick Quarry Zone visually */}
          <div className="space-y-2">
            <span className="field-label">{ux.wizard.pickZone}</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {zones.map((z) => {
                const selected = z.id === zoneId;
                const name = lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoneId(z.id)}
                    className="p-3 rounded-xl text-start cursor-pointer transition-colors"
                    style={{
                      background: selected ? "var(--accent-subtle)" : "var(--bg-elevated)",
                      border: selected ? "1.5px solid var(--accent)" : "1px solid var(--border-hair)",
                    }}
                  >
                    <div className="text-xs font-semibold" style={{ color: selected ? "var(--accent)" : "var(--text-primary)" }}>
                      {name}
                    </div>
                    <div className="mono text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {z.code} · {formatNumber(z.todayExtractedMt, 1)} / {z.dailyTargetMt} {t.common.mt}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Core fields: Tonnage + Shift + Crew Lead */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block space-y-1">
                <span className="field-label">
                  <span>{t.extraction.rawTonnage}</span>
                  <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  type="number"
                  step="0.1"
                  required
                  min={0.5}
                  placeholder="45"
                  value={rawTonnageMt}
                  onChange={(e) => setRawTonnageMt(normalizeNumericInput(e.target.value))}
                  className="field w-full mono text-base font-semibold"
                />
              </label>
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span style={{ color: "var(--text-muted)" }}>{ux.wizard.quickAddTonnage}</span>
                {[10, 25, 50, 100].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRawTonnageMt(String(amt))}
                    className={`chip py-0.5 px-2 mono ${rawTonnageMt === String(amt) ? "active" : ""}`}
                  >
                    {amt}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="field-label">
                <span>{t.extraction.crewLead}</span>
                <span className="field-req" aria-hidden="true">*</span>
              </span>
              <input
                required
                value={crewLeadName}
                onChange={(e) => setCrewLeadName(e.target.value)}
                list="recent-crew-leads"
                className="field w-full"
                placeholder={t.extraction.crewLeadPlaceholder}
              />
              <datalist id="recent-crew-leads">
                {recentLeads.map((lead) => <option key={lead} value={lead} />)}
              </datalist>
            </label>

            <div className="space-y-1">
              <span className="field-label">{t.extraction.shift}</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg" style={{ background: "var(--bg-elevated)" }}>
                <button
                  type="button"
                  onClick={() => setShiftCode("SHIFT_A_DAY")}
                  className={`chip py-1.5 ${shiftCode === "SHIFT_A_DAY" ? "active" : ""}`}
                >
                  {t.extraction.shiftDay}
                </button>
                <button
                  type="button"
                  onClick={() => setShiftCode("SHIFT_B_NIGHT")}
                  className={`chip py-1.5 ${shiftCode === "SHIFT_B_NIGHT" ? "active" : ""}`}
                >
                  {t.extraction.shiftNight}
                </button>
              </div>
            </div>
          </div>

          {/* 3. Optional Equipment, Fuel & Notes (collapsed by default) */}
          <div>
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              className="btn btn-ghost py-1 px-2 text-xs"
            >
              {showOptional ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showOptional ? ux.wizard.hideOptionalDetails : ux.wizard.equipmentFuelOptional}
            </button>
            {showOptional && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-3 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
                <label className="block space-y-1">
                  <span className="field-label">{t.extraction.method}</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as ExtractionMethod)} className="field w-full">
                    {Object.entries(t.methods).map(([k, label]) => (<option key={k} value={k}>{label}</option>))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="field-label">{t.extraction.date}</span>
                  <input type="date" required value={logDate} onChange={(e) => setLogDate(e.target.value)} className="field w-full" />
                </label>
                <label className="block space-y-1">
                  <span className="field-label">{t.extraction.equipment}</span>
                  <select value={equipmentCode} onChange={(e) => setEquipmentCode(e.target.value)} className="field w-full">
                    {fleetAssets.length > 0
                      ? fleetAssets.map((asset) => (<option key={asset.assetCode} value={asset.assetCode}>{asset.assetCode}</option>))
                      : FLEET_ASSETS.map((asset) => (<option key={asset.code} value={asset.code}>{asset.code} ({t.extraction[asset.label]})</option>))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="field-label">{t.extraction.fuelLiters}</span>
                  <input type="number" min={0} value={fuelUsedL} onChange={(e) => setFuelUsedL(normalizeNumericInput(e.target.value))} className="field w-full mono" />
                </label>
                <label className="block space-y-1">
                  <span className="field-label">{t.extraction.engineHours} / {t.extraction.moisturePct}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" step="0.5" min={0} value={engineHoursDelta} onChange={(e) => setEngineHoursDelta(normalizeNumericInput(e.target.value))} className="field w-full mono" />
                    <input type="number" step="0.1" min={0} value={moisturePct} onChange={(e) => setMoisturePct(normalizeNumericInput(e.target.value))} className="field w-full mono" />
                  </div>
                </label>
                <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
                  <span className="field-label">{t.extraction.notes}</span>
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} className="field w-full" placeholder={t.extraction.notesPlaceholder} />
                </label>
              </div>
            )}
          </div>

          <div
            className="flex justify-end gap-2 pt-3"
            style={{ borderTop: "1px solid var(--border-hair)" }}
          >
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn btn-ghost"
            >
              {t.weighbridge.close}
            </button>
            <button type="submit" className="btn btn-primary">
              {t.extraction.submitLog}
            </button>
          </div>
        </AsyncForm>
        </FormDialog>
      )}

      {/* Tab Panel: Zone Quota Cards */}
      <div className={activeSection === "zones" ? "grid grid-cols-1 md:grid-cols-3 gap-4 anim-enter" : "hidden print-tab-panel grid grid-cols-1 md:grid-cols-3 gap-4"} hidden={activeSection !== "zones"}>
        {zones.map((z) => {
          const pct = z.dailyTargetMt > 0 ? Math.min(100, Math.round((z.todayExtractedMt / z.dailyTargetMt) * 100)) : 0;
          const name = lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn;
          return (
            <div key={z.id} className="surface surface-lift p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="code-tag">{z.code}</span>
                  {z.isActive === false && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
                      {lang === "fa" ? "غیرفعال" : lang === "ps" ? "غیرفعال" : "Inactive"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {z.region} · {z.zoneType}
                  </span>
                  {canManageZones && (
                    <>
                      <button
                        type="button"
                        onClick={() => setZoneModal({ mode: "edit", zone: z })}
                        className="p-1 rounded hover:opacity-80 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title={lang === "fa" ? "ویرایش ساحه" : lang === "ps" ? "ساحه سمه کړئ" : "Edit zone"}
                        aria-label={`Edit ${z.code}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {onDeleteZone && (
                        <button
                          type="button"
                          onClick={() => setZoneModal({ mode: "delete", zone: z })}
                          className="p-1 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: "var(--rose)" }}
                          title={lang === "fa" ? "حذف ساحه" : lang === "ps" ? "ساحه حذف کړئ" : "Delete zone"}
                          aria-label={`Delete ${z.code}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <h3 className="text-sm font-semibold">{name}</h3>
              <div className="flex justify-between text-xs tnum" style={{ color: "var(--text-secondary)" }}>
                <span>
                  {t.extraction.targetProgress}:{" "}
                  <strong className="mono" style={{ color: "var(--text-primary)" }}>
                    {formatNumber(z.todayExtractedMt, 1)} / {z.dailyTargetMt} {t.common.mt}
                  </strong>
                </span>
                <span className="mono font-semibold" style={{ color: pct >= 85 ? "var(--green)" : "var(--accent)" }}>{pct}%</span>
              </div>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${pct}%`, background: pct >= 85 ? "var(--green)" : "var(--accent)" }}
                />
              </div>
              <div
                className="flex justify-between gap-2 text-[11px] mono pt-1"
                style={{ color: "var(--text-muted)" }}
              >
                <span>
                  {t.extraction.reserves}: {formatNumber(z.estimatedReservesMt, 0)}{" "}
                  {t.common.mt}
                </span>
                <span className="truncate">{z.gpsCoords}</span>
              </div>
            </div>
          );
        })}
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

      {/* Tab Panel: Extraction Table */}
      <div className={activeSection === "logs" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "logs"}>
        <div className="table-wrap">
          <DataTable tableId="extraction-logs" name={t.nav.extraction} numericColumns={[5, 6]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t.extraction.zone}</th>
                <th>{t.extraction.shift}</th>
                <th>{t.extraction.method}</th>
                <th>{t.extraction.crewLead}</th>
                <th>{t.extraction.equipment}</th>
                <th className="text-end">{t.extraction.rawTonnage}</th>
                <th className="text-end">{t.extraction.fuelLiters}</th>
                <th>{t.weighbridge.status}</th>
              </tr>
            </thead>
            <tbody>
              {extractionLogs.map((log) => (
                <tr key={log.id}>
                  <td>
                    <span className="inline-flex items-center gap-1.5 mono font-medium">
                      <Mountain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                      {log.zoneCode}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>
                    {log.shiftCode === "SHIFT_A_DAY"
                      ? t.extraction.shiftDay
                      : t.extraction.shiftNight}
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>
                    {t.methods[log.method]}
                  </td>
                  <td className="font-medium">{log.crewLeadName}</td>
                  <td className="mono" style={{ color: "var(--text-muted)" }}>
                    {log.equipmentCode} ({log.engineHoursDelta} {t.common.hours})
                  </td>
                  <td className="text-end mono font-semibold">
                    {formatNumber(log.rawTonnageMt, 1)} {t.common.mt}
                  </td>
                  <td className="text-end mono">
                    <span className="inline-flex items-center gap-1" style={{ color: "var(--amber)" }}>
                      <Fuel className="h-3 w-3" />
                      {log.fuelUsedL} {t.common.liters}
                    </span>
                  </td>
                  <td>
                    <span className={log.syncState === "SYNCED" ? "status-dot green" : "status-dot amber"}>
                      {log.syncState === "SYNCED" ? t.common.synced : t.common.pending}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: Fleet Preventive Maintenance & Breakdown Downtime */}
      {fleetAssets.length > 0 && (
        <div className={activeSection === "fleet" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "fleet"}>
          <div className="table-header-icon justify-between">
            <span>{t.extraction.fleetMaintenanceTitle}</span>
            <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{t.extraction.serviceIntervals}</span>
          </div>
          <div className="table-wrap">
            <DataTable tableId="fleet-maintenance" name={t.extraction.fleetTableName} numericColumns={[1, 2, 3]} actionColumns={[5]} className="w-full text-start text-xs">
              <thead>
                <tr>
                  <th>{t.extraction.asset}</th>
                  <th className="text-end">{t.extraction.engineHoursHeader}</th>
                  <th className="text-end">{t.extraction.nextService}</th>
                  <th className="text-end">{t.extraction.downtimeMonth}</th>
                  <th>{t.weighbridge.status}</th>
                  <th className="text-end">{t.weighbridge.actions}</th>
                </tr>
              </thead>
              <tbody>
                {fleetAssets.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <div className="mono font-medium">{f.assetCode}</div>
                      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{f.name}</div>
                    </td>
                    <td className="text-end mono">{f.engineHours}</td>
                    <td className="text-end mono">{f.nextServiceHours}</td>
                    <td className="text-end mono" style={{ color: "var(--amber)" }}>
                      {f.downtimeHoursMonth} {t.common.hours}
                    </td>
                    <td>
                      <span
                        className={
                          f.status === "OPERATIONAL"
                            ? "status-dot green"
                            : f.status === "SERVICE_DUE"
                            ? "status-dot amber"
                            : "status-dot rose"
                        }
                      >
                        {fleetStatusLabel(f.status, t)}
                      </span>
                    </td>
                    <td className="text-end">
                      {perms.canCreateExtractionLog && onFleetMaintenance && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleFleetMaintenance(
                                f.id,
                                "COMPLETE_SERVICE",
                                0,
                                "Preventive 500-hr service completed"
                              )
                            }
                            className="btn py-1 px-2 text-[11px]"
                          >
                            {t.extraction.completeService}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleFleetMaintenance(
                                f.id,
                                "LOG_BREAKDOWN",
                                2.5,
                                "Logged field breakdown (+2.5h)"
                              )
                            }
                            className="btn btn-danger py-1 px-2 text-[11px]"
                          >
                            {formatTranslationTemplate(t.extraction.logBreakdown, { hours: 2.5 })}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </div>
      )}
    </div>
  );
}

function fleetStatusLabel(status: FleetAsset["status"], t: TranslationDict) {
  const labels: Record<FleetAsset["status"], string> = {
    OPERATIONAL: t.extraction.operational,
    SERVICE_DUE: t.extraction.serviceDue,
    MAINTENANCE: t.extraction.maintenance,
    DOWN: t.extraction.down,
  };
  return labels[status];
}
