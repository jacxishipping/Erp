"use client";

import React, { useState } from "react";
import { AsyncForm, normalizeNumericInput } from "@/components/AsyncForm";
import { FormDialog } from "@/components/FormDialog";
import { DataTable } from "@/components/DataTable";
import { AdminInlineActions } from "@/components/AdminCrudContext";
import { CheckCircle2, Factory, Package, Plus, Printer, Warehouse as WarehouseIcon } from "lucide-react";
import { InventoryTransfer, LangCode, ProcessingBatch, SaltGrade, UserRole, Warehouse, WarehouseStockItem, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { EASY_UX } from "@/lib/easy-ux";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface ProcessingInventoryModuleProps {
  t: TranslationDict; t2: Phase2Dict; lang: LangCode; role: UserRole;
  warehouses: Warehouse[]; warehouseStock: WarehouseStockItem[]; tickets?: WeighbridgeTicket[];
  inventoryTransfers?: InventoryTransfer[]; processingBatches: ProcessingBatch[];
  onCreateBatch: (batch: Omit<ProcessingBatch, "id" | "batchCode" | "shrinkageMt" | "processedAt">) => Promise<void>;
  onCreateTransfer?: (transfer: Omit<InventoryTransfer, "id" | "transferCode" | "createdAt" | "recordedBy">) => Promise<void>;
}

export function ProcessingInventoryModule({
  t, t2, lang, role, warehouses, warehouseStock, tickets = [], inventoryTransfers = [], processingBatches, onCreateBatch, onCreateTransfer,
}: ProcessingInventoryModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const [activeSection, setActiveSection] = useState<"stock" | "batches" | "transfers" | "dispatched">("stock");
  const [showForm, setShowForm] = useState(false);
  const [intakeTonnageMt, setIntakeTonnageMt] = useState(100);
  const [outputTonnageMt, setOutputTonnageMt] = useState(88);
  const [saltGrade, setSaltGrade] = useState<SaltGrade>("REFINED_IODIZED_25KG");
  const [iodinePpm, setIodinePpm] = useState(40);
  const [moistureAfterPct, setMoistureAfterPct] = useState(0.5);
  const [warehouseId, setWarehouseId] = useState(warehouses[1]?.id || "wh-hrt-depot");
  const [trfType, setTrfType] = useState<"TRANSFER" | "SHRINKAGE_ADJUSTMENT">("TRANSFER");
  const [trfFrom, setTrfFrom] = useState("WH-GHR-SITE");
  const [trfTo, setTrfTo] = useState("WH-HRT-CITY");
  const [trfGrade, setTrfGrade] = useState<SaltGrade>("REFINED_IODIZED_25KG");
  const [trfQty, setTrfQty] = useState(25);
  const [trfReason, setTrfReason] = useState("Dispatch staging transfer");

  const shrinkagePreviewMt = Math.max(0, intakeTonnageMt - outputTonnageMt);
  const recoveryPreviewPct = intakeTonnageMt > 0 ? Math.min(100, (outputTonnageMt / intakeTonnageMt) * 100) : 0;
  const iodineInRange = iodinePpm >= 30 && iodinePpm <= 60;

  async function handleSubmit() {
    const wh = warehouses.find((w) => w.id === warehouseId) || warehouses[0];
    await onCreateBatch({ intakeTonnageMt, outputTonnageMt, saltGrade, iodinePpm, moistureAfterPct, warehouseId: wh.id, warehouseCode: wh.code, supervisorName: t.roles[role] });
    setShowForm(false);
  }

  return (
    <div className="space-y-6 anim-enter print-inventory-report">
      <div className="page-header">
        <div>
          <h2 className="page-title">{t2.processing.title}</h2>
          <p className="page-subtitle">{t2.processing.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <button type="button" onClick={() => window.print()} className="btn text-xs">
            <Printer className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            {lang === "fa" ? "چاپ گزارش موجودی" : lang === "ps" ? "د زېرمې راپور چاپ" : "Print Inventory"}
          </button>
          {perms.canManageProcessing && (
            <button
              type="button"
              onClick={() => {
                setActiveSection("batches");
                setShowForm((v) => !v);
              }}
              className="btn btn-primary shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> {t2.processing.newBatchBtn}
            </button>
          )}
        </div>
      </div>

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "stock"}
          onClick={() => setActiveSection("stock")}
          className={`tab-underline ${activeSection === "stock" ? "active" : ""}`}
        >
          <span>{t2.processing.stockTitle}</span>
          <span className="tab-count">{warehouses.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "batches"}
          onClick={() => setActiveSection("batches")}
          className={`tab-underline ${activeSection === "batches" ? "active" : ""}`}
        >
          <span>{t2.processing.batchTableTitle}</span>
          <span className="tab-count">{processingBatches.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "transfers"}
          onClick={() => setActiveSection("transfers")}
          className={`tab-underline ${activeSection === "transfers" ? "active" : ""}`}
        >
          <span>{t2.processing.transferSectionTitle}</span>
          <span className="tab-count">{inventoryTransfers.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "dispatched"}
          onClick={() => setActiveSection("dispatched")}
          className={`tab-underline ${activeSection === "dispatched" ? "active" : ""}`}
        >
          <span>{t2.processing.dispatchedSalt}</span>
        </button>
      </div>

      {/* Guided New Batch Form */}
      {showForm && perms.canManageProcessing && (
        <FormDialog title={t2.processing.newBatchBtn} closeLabel={t.weighbridge.close} onClose={() => setShowForm(false)}>
        <AsyncForm onSubmit={handleSubmit} className="surface p-5 space-y-4 anim-enter" fieldsetClassName="async-fields space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span style={{ color: "var(--text-muted)" }}>{ux.forms.quickPresets}</span>
            {[50, 100, 150, 200].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setIntakeTonnageMt(preset);
                  setOutputTonnageMt(Math.round(preset * 0.88));
                }}
                className={`chip mono ${intakeTonnageMt === preset ? "active" : ""}`}
              >
                {preset} {t.common.mt}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label={t.weighbridge.saltGrade}><select value={saltGrade} onChange={(e) => setSaltGrade(e.target.value as SaltGrade)} className="field w-full">{Object.entries(t.grades).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}</select></Field>
            <Field label={t2.processing.warehouse}><select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="field w-full">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {lang === "fa" ? w.nameFa : lang === "ps" ? w.namePs : w.nameEn}</option>)}</select></Field>
            <Field label={t2.processing.intakeMt}><input type="number" step="0.5" min={1} required value={intakeTonnageMt} onChange={(e) => setIntakeTonnageMt(Number(normalizeNumericInput(e.target.value)))} className="field w-full mono font-semibold" /></Field>
            <Field label={t2.processing.outputMt}><input type="number" step="0.5" min={0.5} max={intakeTonnageMt} required value={outputTonnageMt} onChange={(e) => setOutputTonnageMt(Number(normalizeNumericInput(e.target.value)))} className="field w-full mono font-semibold" /></Field>
            <Field label={t2.processing.iodinePpm}><input type="number" step="0.5" min={0} required value={iodinePpm} onChange={(e) => setIodinePpm(Number(normalizeNumericInput(e.target.value)))} className="field w-full mono" /></Field>
            <Field label={t2.processing.moistureAfter}><input type="number" step="0.1" min={0} required value={moistureAfterPct} onChange={(e) => setMoistureAfterPct(Number(normalizeNumericInput(e.target.value)))} className="field w-full mono" /></Field>
          </div>

          {/* Live Recovery & WHO Iodine Preview */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-xs" style={{ background: "var(--bg-elevated)" }}>
            <div className="flex flex-wrap items-center gap-4 mono">
              <span>{ux.forms.recoveryPreview}: <strong style={{ color: "var(--green)" }}>{recoveryPreviewPct.toFixed(1)}%</strong></span>
              <span>{ux.forms.shrinkagePreview}: <strong style={{ color: "var(--amber)" }}>-{shrinkagePreviewMt.toFixed(1)} {t.common.mt}</strong></span>
            </div>
            <span className="font-medium" style={{ color: iodineInRange ? "var(--green)" : "var(--amber)" }}>
              {iodineInRange ? ux.forms.iodineOk : ux.forms.iodineCheck}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">{t.weighbridge.close}</button>
            <button type="submit" className="btn btn-primary">{t2.processing.submitBatch}</button>
          </div>
        </AsyncForm>
        </FormDialog>
      )}

      {/* Tab Panel: Dispatched Salt */}
      <div className={activeSection === "dispatched" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "dispatched"}>
        <DispatchedSalt tickets={tickets} gradeLabel={(grade) => t.grades[grade]} text={t2.processing} mtLabel={t.common.mt} />
      </div>

      {/* Tab Panel: Warehouse Stockpile Cards */}
      <div className={activeSection === "stock" ? "space-y-3 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "stock"}>
        <h3 className="section-heading">
          <WarehouseIcon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} /> {t2.processing.stockTitle}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {warehouses.map((wh) => {
            const items = warehouseStock.filter((s) => s.warehouseId === wh.id);
            const totalMt = items.reduce((a, b) => a + b.quantityMt, 0);
            const pct = wh.capacityMt > 0 ? Math.min(100, Math.round((totalMt / wh.capacityMt) * 100)) : 0;
            const name = lang === "fa" ? wh.nameFa : lang === "ps" ? wh.namePs : wh.nameEn;
            return (
              <div key={wh.id} className="surface surface-lift p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="code-tag">{wh.code}</span>
                  <div className="flex items-center gap-2">
                    <span className="mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      {formatNumber(totalMt, 1)} / {formatNumber(wh.capacityMt, 0)} {t.common.mt} ({pct}%)
                    </span>
                    <AdminInlineActions entity="warehouses" record={wh as unknown as Record<string, unknown>} />
                  </div>
                </div>
                <p className="text-sm font-semibold">{name}</p>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${pct}%`, background: pct >= 90 ? "var(--amber)" : "var(--accent)" }} />
                </div>
                <div className="space-y-1.5 pt-2.5" style={{ borderTop: "1px solid var(--border-hair)" }}>
                  {items.map((item) => (
                    <div key={`${item.warehouseId}-${item.saltGrade}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate" style={{ color: "var(--text-secondary)" }}>{t.grades[item.saltGrade]}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="mono font-semibold">{formatNumber(item.quantityMt, 1)} {t.common.mt}</span>
                        <AdminInlineActions entity="warehouseStock" record={item as unknown as Record<string, unknown>} />
                      </div>
                    </div>
                  ))}
                  {items.length === 0 ? <p className="text-xs" style={{ color: "var(--text-muted)" }}>—</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tab Panel: Processing Batches Table */}
      <div className={activeSection === "batches" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "batches"}>
        <div className="table-header-icon"><Factory className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} /><span>{t2.processing.batchTableTitle}</span></div>
        <div className="table-wrap">
          <DataTable tableId="processing-batches" name={t2.processing.batchTableTitle} numericColumns={[3, 4, 5, 6]} className="w-full text-start text-xs">
            <thead>
              <tr><th>{t2.processing.batchCode}</th><th>{t.weighbridge.saltGrade}</th><th>{t2.processing.warehouse}</th><th className="text-end">{t2.processing.intakeMt}</th><th className="text-end">{t2.processing.outputMt}</th><th className="text-end">{t2.processing.shrinkageMt}</th><th>{t2.processing.iodinePpm}</th></tr>
            </thead>
            <tbody>
              {processingBatches.map((b) => {
                const foodOk = b.iodinePpm >= 30 && b.iodinePpm <= 60;
                return (
                  <tr key={b.id}>
                    <td className="mono font-semibold">{b.batchCode}</td>
                    <td style={{ color: "var(--text-secondary)" }}><span className="inline-flex items-center gap-1.5"><Package className="h-3.5 w-3.5" /> {t.grades[b.saltGrade]}</span></td>
                    <td className="mono">{b.warehouseCode}</td>
                    <td className="text-end mono">{formatNumber(b.intakeTonnageMt, 1)}</td>
                    <td className="text-end mono font-semibold">{formatNumber(b.outputTonnageMt, 1)}</td>
                    <td className="text-end mono" style={{ color: "var(--amber)" }}>-{formatNumber(b.shrinkageMt, 1)}</td>
                    <td>{foodOk ? <span className="inline-flex items-center gap-1 font-medium" style={{ color: "var(--green)" }}><CheckCircle2 className="h-3.5 w-3.5" /> {b.iodinePpm} ppm ({t2.processing.iodineCompliant})</span> : <span style={{ color: "var(--text-muted)" }}>{b.iodinePpm} ppm ({t2.processing.iodineWarning})</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: Transfers */}
      <div className={activeSection === "transfers" ? "surface p-5 space-y-4 anim-enter" : "hidden print-tab-panel surface p-5 space-y-4"} hidden={activeSection !== "transfers"}>
        <h3 className="section-heading">{t2.processing.transferSectionTitle}</h3>
        {perms.canManageInventory && onCreateTransfer && (
          <AsyncForm
            onSubmit={async () => {
              await onCreateTransfer({ type: trfType, fromWarehouseCode: trfFrom, toWarehouseCode: trfType === "TRANSFER" ? trfTo : undefined, saltGrade: trfGrade, quantityMt: trfQty, reason: trfReason.trim() });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
            fieldsetClassName="async-fields contents"
          >
            <select aria-label={t2.processing.transferType} value={trfType} onChange={(e) => setTrfType(e.target.value as "TRANSFER" | "SHRINKAGE_ADJUSTMENT")} className="field"><option value="TRANSFER">{t2.processing.warehouseTransfer}</option><option value="SHRINKAGE_ADJUSTMENT">{t2.processing.shrinkageAdjustment}</option></select>
            <select aria-label={t2.processing.transferFromWarehouse} value={trfFrom} onChange={(e) => setTrfFrom(e.target.value)} className="field mono">{warehouses.map((w) => <option key={w.code} value={w.code}>{formatTranslationTemplate(t2.processing.transferFromOption, { warehouse: w.code })}</option>)}</select>
            {trfType === "TRANSFER" ? <select aria-label={t2.processing.transferToWarehouse} value={trfTo} onChange={(e) => setTrfTo(e.target.value)} className="field mono">{warehouses.map((w) => <option key={w.code} value={w.code}>{formatTranslationTemplate(t2.processing.transferToOption, { warehouse: w.code })}</option>)}</select> : <input aria-label={t2.processing.shrinkageReason} required value={trfReason} onChange={(e) => setTrfReason(e.target.value)} className="field" placeholder={t2.processing.shrinkageReason} />}
            <select aria-label={t.weighbridge.saltGrade} value={trfGrade} onChange={(e) => setTrfGrade(e.target.value as SaltGrade)} className="field">{Object.entries(t.grades).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}</select>
            <input aria-label={t2.processing.quantityMt} type="number" step="0.5" min={0.5} required value={trfQty} onChange={(e) => setTrfQty(Number(normalizeNumericInput(e.target.value)))} className="field mono" placeholder={t.common.mt} />
            <button type="submit" className="btn btn-primary">{t2.processing.recordTransfer}</button>
          </AsyncForm>
        )}
        <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
          {inventoryTransfers.map((trf) => (
            <div key={trf.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="code-tag">{trf.transferCode}</span>
                <span className="font-medium">
                  {trf.type === "TRANSFER"
                    ? `${trf.fromWarehouseCode} → ${trf.toWarehouseCode}`
                    : trf.type === "SALE_DISPATCH"
                    ? formatTranslationTemplate(t2.processing.saleDispatch, { warehouse: trf.fromWarehouseCode })
                    : formatTranslationTemplate(t2.processing.shrinkageSummary, { warehouse: trf.fromWarehouseCode })}
                </span>
                <span style={{ color: "var(--text-muted)" }}>({t.grades[trf.saltGrade]}) · {trf.reason}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="mono font-semibold" style={{ color: "var(--amber)" }}>{trf.type === "TRANSFER" ? "" : "-"}{trf.quantityMt} {t.common.mt}</span>
                <AdminInlineActions entity="inventoryTransfers" record={trf as unknown as Record<string, unknown>} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DispatchedSalt({ tickets, gradeLabel, text, mtLabel }: { tickets: WeighbridgeTicket[]; gradeLabel: (grade: WeighbridgeTicket["saltGrade"]) => string; text: Phase2Dict["processing"]; mtLabel: string }) {
  const rows = new Map<string, { buyer: string; grade: string; loads: number; netKg: number; valueAfn: number }>();
  for (const ticket of tickets) {
    if (ticket.status === "VOIDED") continue;
    const buyer = ticket.counterpartyName || text.unknownBuyer;
    const key = `${buyer}|${ticket.saltGrade}`;
    const row = rows.get(key) || { buyer, grade: gradeLabel(ticket.saltGrade), loads: 0, netKg: 0, valueAfn: 0 };
    row.loads += 1; row.netKg += ticket.netWeightKg; row.valueAfn += (ticket.netWeightKg / 1000) * (ticket.unitPriceAfnPerMt || 0);
    rows.set(key, row);
  }
  const list = [...rows.values()].sort((a, b) => b.netKg - a.netKg);
  const totalKg = list.reduce((sum, row) => sum + row.netKg, 0);
  return (
    <div className="surface overflow-hidden">
      <div className="table-header-icon justify-between">
        <span>{text.dispatchedSalt}</span>
        <span className="code-tag">{formatNumber(totalKg / 1000, 2)} {mtLabel}</span>
      </div>
      <div className="table-wrap">
        <DataTable tableId="dispatched-salt" name={text.dispatchedSalt} numericColumns={[2, 3, 4]} className="w-full text-start text-xs">
          <thead>
            <tr>
              <th>{text.buyer}</th>
              <th>{text.grade}</th>
              <th className="text-end">{text.loads}</th>
              <th className="text-end">{text.netMt}</th>
              <th className="text-end">{text.value}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => (
              <tr key={`${row.buyer}-${row.grade}`}>
                <td className="font-medium">{row.buyer}</td>
                <td style={{ color: "var(--text-secondary)" }}>{row.grade}</td>
                <td className="text-end mono">{row.loads}</td>
                <td className="text-end mono font-semibold">{formatNumber(row.netKg / 1000, 2)}</td>
                <td className="text-end mono">{formatNumber(row.valueAfn, 0)} ؋</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="field-label">{label}</span>{children}</label>;
}
