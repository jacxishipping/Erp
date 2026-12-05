"use client";

import React, { useState } from "react";
import { AsyncForm } from "@/components/AsyncForm";
import { FormDialog } from "@/components/FormDialog";
import { DataTable } from "@/components/DataTable";
import { AdminInlineActions } from "@/components/AdminCrudContext";
import { HardHat, Plus, ShieldAlert, Users } from "lucide-react";
import { AttendanceRecord, CurrencyCode, EmployeePayrollRecord, HseIncident, LangCode, MineZone, PpeIssuance, UserRole } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { EASY_UX } from "@/lib/easy-ux";
import { formatCurrency } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface HrHseModuleProps {
  t: TranslationDict; t2: Phase2Dict; lang?: LangCode; currency: CurrencyCode; usdToAfn: number; role: UserRole;
  zones: MineZone[]; payrollRecords: EmployeePayrollRecord[]; attendanceRecords?: AttendanceRecord[];
  ppeIssuances?: PpeIssuance[]; hseIncidents: HseIncident[];
  laborDeskSlot?: React.ReactNode;
  onCreateIncident: (incident: Omit<HseIncident, "id" | "reportedAt">) => Promise<void>;
  onCheckInAttendance?: (rec: Omit<AttendanceRecord, "id" | "syncState">) => Promise<void>;
  onIssuePpe?: (rec: Omit<PpeIssuance, "id" | "inspector">) => Promise<void>;
}

export function HrHseModule({
  t, t2, lang = "en", currency, usdToAfn, role, zones, payrollRecords, attendanceRecords = [], ppeIssuances = [], hseIncidents, laborDeskSlot, onCreateIncident, onCheckInAttendance, onIssuePpe,
}: HrHseModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const [activeSection, setActiveSection] = useState<"payroll" | "labor" | "hse" | "attendance">("payroll");
  const [showHseForm, setShowHseForm] = useState(false);
  const [zoneCode, setZoneCode] = useState(zones[0]?.code || "GHR-PIT-01");
  const [incidentType, setIncidentType] = useState<HseIncident["incidentType"]>("DUST_EXCEEDANCE");
  const [severity, setSeverity] = useState<HseIncident["severity"]>("LOW");
  const [description, setDescription] = useState("");
  const [ppeCompliant, setPpeCompliant] = useState(true);

  const [attEmpCode, setAttEmpCode] = useState(payrollRecords[0]?.employeeCode || "");
  const [attShift, setAttShift] = useState<"SHIFT_A_DAY" | "SHIFT_B_NIGHT">("SHIFT_A_DAY");
  const [ppeEmpCode, setPpeEmpCode] = useState(payrollRecords[0]?.employeeCode || "");
  const [ppeKitKey, setPpeKitKey] = useState<"full" | "respirator" | "helmet">("full");

  const activeAttEmp = payrollRecords.find((e) => e.employeeCode === attEmpCode) || payrollRecords[0];
  const activePpeEmp = payrollRecords.find((e) => e.employeeCode === ppeEmpCode) || payrollRecords[0];

  const ppeKitLabels: Record<"full" | "respirator" | "helmet", string> = {
    full: ux.forms.ppeKitFull,
    respirator: ux.forms.ppeKitRespirator,
    helmet: ux.forms.ppeKitHelmet,
  };

  async function handleSubmit() {
    await onCreateIncident({ zoneCode, incidentType, severity, description: description.trim(), ppeCompliant, reportedBy: t.roles[role] });
    setShowHseForm(false);
    setDescription("");
  }

  return (
    <div className="space-y-6 anim-enter">
      <div className="page-header">
        <div>
          <h2 className="page-title">{t2.hrHse.title}</h2>
          <p className="page-subtitle">{t2.hrHse.subtitle}</p>
        </div>
        {perms.canLogHse && (
          <button
            type="button"
            onClick={() => {
              setActiveSection("hse");
              setShowHseForm((v) => !v);
            }}
            className="btn btn-primary shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> {t2.hrHse.logIncidentBtn}
          </button>
        )}
      </div>

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "payroll"}
          onClick={() => setActiveSection("payroll")}
          className={`tab-underline ${activeSection === "payroll" ? "active" : ""}`}
        >
          <span>{t2.hrHse.payrollTitle}</span>
          <span className="tab-count">{payrollRecords.length}</span>
        </button>
        {laborDeskSlot ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === "labor"}
            onClick={() => setActiveSection("labor")}
            className={`tab-underline ${activeSection === "labor" ? "active" : ""}`}
          >
            <span>{t2.hrHse.laborTitle}</span>
          </button>
        ) : null}
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "hse"}
          onClick={() => setActiveSection("hse")}
          className={`tab-underline ${activeSection === "hse" ? "active" : ""}`}
        >
          <span>{t2.hrHse.hseTitle}</span>
          <span className="tab-count">{hseIncidents.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "attendance"}
          onClick={() => setActiveSection("attendance")}
          className={`tab-underline ${activeSection === "attendance" ? "active" : ""}`}
        >
          <span>{t2.hrHse.attendanceTitle} &amp; {t2.hrHse.ppeTitle}</span>
          <span className="tab-count">{attendanceRecords.length + ppeIssuances.length}</span>
        </button>
      </div>

      {laborDeskSlot ? (
        <div className={activeSection === "labor" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "labor"}>
          {laborDeskSlot}
        </div>
      ) : null}

      {/* Log HSE Form */}
      {showHseForm && perms.canLogHse && (
        <FormDialog title={t2.hrHse.logIncidentBtn} closeLabel={t.weighbridge.close} onClose={() => setShowHseForm(false)}>
        <AsyncForm onSubmit={handleSubmit} className="surface p-5 space-y-4 anim-enter" fieldsetClassName="async-fields space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t2.hrHse.zone}><select value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} className="field w-full">{zones.map((z) => <option key={z.id} value={z.code}>{z.code}</option>)}</select></Field>
            <Field label={t2.hrHse.incidentType}><select value={incidentType} onChange={(e) => setIncidentType(e.target.value as HseIncident["incidentType"])} className="field w-full">{Object.entries(t2.hrHse.incidentTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          </div>
          <div className="space-y-1.5">
            <span className="field-label">{t2.hrHse.severity}</span>
            <div className="flex flex-wrap gap-2">
              {(Object.entries(t2.hrHse.severities) as Array<[HseIncident["severity"], string]>).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSeverity(val)}
                  className={`chip py-1.5 px-3 ${severity === val ? "active" : ""}`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <Field label={t2.hrHse.description}><input required value={description} onChange={(e) => setDescription(e.target.value)} className="field w-full" placeholder={t2.hrHse.incidentDescriptionPlaceholder} /></Field>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setPpeCompliant((v) => !v)} className={`toggle ${ppeCompliant ? "on" : ""}`} aria-label={t2.hrHse.ppeCompliant} aria-pressed={ppeCompliant} />
            <span className="text-xs">{t2.hrHse.ppeCompliant}</span>
          </div>
          <div className="flex justify-end gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <button type="button" onClick={() => setShowHseForm(false)} className="btn btn-ghost">{t.weighbridge.close}</button>
            <button type="submit" className="btn btn-primary">{t2.hrHse.submitIncident}</button>
          </div>
        </AsyncForm>
        </FormDialog>
      )}

      {/* Tab Panel: Workforce Payroll */}
      <div className={activeSection === "payroll" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "payroll"}>
        <div className="table-header-icon"><Users className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} /><span>{t2.hrHse.payrollTitle}</span></div>
        <div className="table-wrap">
          <DataTable tableId="payroll-summary" name={t2.hrHse.payrollTitle} numericColumns={[2, 3, 4, 5, 6]} className="w-full text-start text-xs">
            <thead>
              <tr><th>{t2.hrHse.employee}</th><th>{t2.hrHse.roleTitle}</th><th className="text-end">{t2.hrHse.daysWorked}</th><th className="text-end">{t2.hrHse.baseWage}</th><th className="text-end">{t2.hrHse.tonBonus}</th><th className="text-end">{t2.hrHse.deductions}</th><th className="text-end">{t2.hrHse.netPayable}</th></tr>
            </thead>
            <tbody>
              {payrollRecords.map((emp) => (
                <tr key={emp.id}>
                  <td>
                    <div className="font-medium">{emp.fullName}</div>
                    <div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{emp.employeeCode}{emp.tazkiraNo && emp.tazkiraNo !== emp.employeeCode ? ` · ${emp.tazkiraNo}` : ""}{emp.salaryStatus === "PAID" ? ` · ${t2.hrHse.salaryStatuses.PAID}` : ""}</div>
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>{emp.roleTitle}</td>
                  <td className="text-end mono">{emp.daysWorked}</td>
                  <td className="text-end mono">{formatCurrency(emp.dailyWageAfn, currency, usdToAfn)}</td>
                  <td className="text-end mono" style={{ color: "var(--green)" }}>+{formatCurrency(emp.tonBonusAfn + emp.overtimeAfn, currency, usdToAfn)}</td>
                  <td className="text-end mono" style={{ color: "var(--amber)" }}>-{formatCurrency(emp.advancesDeductionAfn, currency, usdToAfn)}</td>
                  <td className="text-end mono font-semibold">{perms.canViewFinancials || perms.canManagePayroll ? formatCurrency(emp.salaryStatus === "PAID" ? 0 : emp.netPayableAfn, currency, usdToAfn) : t.common.rbacRestricted}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {payrollRecords.length === 0 ? <p className="empty-state">{t2.hrHse.emptyPayroll}</p> : null}
        </div>
      </div>

      {/* Tab Panel: HSE Incidents */}
      <div className={activeSection === "hse" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "hse"}>
        <div className="table-header-icon"><HardHat className="h-3.5 w-3.5" style={{ color: "var(--amber)" }} /><span>{t2.hrHse.hseTitle}</span></div>
        <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
          {hseIncidents.map((inc) => (
            <div key={inc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="code-tag">{inc.zoneCode}</span>
                  <span className="text-xs font-semibold">{t2.hrHse.incidentTypes[inc.incidentType]}</span>
                  <span
                    className={
                      inc.severity === "HIGH" || inc.severity === "CRITICAL"
                        ? "status-dot rose text-[11px]"
                        : inc.severity === "MEDIUM"
                        ? "status-dot amber text-[11px]"
                        : "status-dot green text-[11px]"
                    }
                  >
                    {t2.hrHse.severities[inc.severity]}
                  </span>
                </div>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{inc.description}</p>
              </div>
              <div className="text-xs flex items-center gap-2 shrink-0 mono" style={{ color: "var(--text-muted)" }}>
                <ShieldAlert className="h-3.5 w-3.5" style={{ color: inc.ppeCompliant ? "var(--green)" : "var(--amber)" }} />
                <span>{t2.hrHse.ppeCompliant}: {inc.ppeCompliant ? t2.hrHse.ppeStatuses.compliant : t2.hrHse.ppeStatuses.alert} · {new Date(inc.reportedAt).toLocaleTimeString()}</span>
                <AdminInlineActions entity="hseIncidents" record={inc as unknown as Record<string, unknown>} />
              </div>
            </div>
          ))}
          {hseIncidents.length === 0 ? <p className="empty-state">{t2.hrHse.emptyIncidents}</p> : null}
        </div>
      </div>

      {/* Tab Panel: Attendance & PPE Issuance */}
      <div className={activeSection === "attendance" ? "grid grid-cols-1 lg:grid-cols-2 gap-5 anim-enter" : "hidden print-tab-panel grid grid-cols-1 lg:grid-cols-2 gap-5"} hidden={activeSection !== "attendance"}>
        <div className="surface p-5 space-y-3.5">
          <h3 className="section-heading">{t2.hrHse.attendanceTitle}</h3>
          {onCheckInAttendance && activeAttEmp && (
            <AsyncForm
              onSubmit={() =>
                onCheckInAttendance({
                  clientSyncId: crypto.randomUUID(),
                  employeeCode: activeAttEmp.employeeCode,
                  fullName: activeAttEmp.fullName,
                  shiftCode: attShift,
                  method: "BIOMETRIC_FINGERPRINT",
                  checkInAt: new Date().toISOString(),
                  status: "PRESENT",
                })
              }
              className="p-3 rounded-lg space-y-2.5"
              fieldsetClassName="async-fields space-y-2.5"
              style={{ background: "var(--bg-elevated)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label={ux.forms.selectWorker}
                  value={activeAttEmp.employeeCode}
                  onChange={(e) => setAttEmpCode(e.target.value)}
                  className="field text-xs"
                >
                  {payrollRecords.map((emp) => (
                    <option key={emp.id} value={emp.employeeCode}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
                <div className="inline-flex p-0.5 rounded-lg gap-0.5" style={{ background: "var(--bg-surface)" }}>
                  <button type="button" onClick={() => setAttShift("SHIFT_A_DAY")} className={`chip flex-1 py-1 text-[11px] ${attShift === "SHIFT_A_DAY" ? "active" : ""}`}>
                    {ux.forms.shiftDay}
                  </button>
                  <button type="button" onClick={() => setAttShift("SHIFT_B_NIGHT")} className={`chip flex-1 py-1 text-[11px] ${attShift === "SHIFT_B_NIGHT" ? "active" : ""}`}>
                    {ux.forms.shiftNight}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="btn btn-primary w-full justify-center py-1.5 text-xs"
              >
                + {ux.forms.logAttendanceBtn}
              </button>
            </AsyncForm>
          )}
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {attendanceRecords.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-medium">{a.fullName}</span>
                  <span className="block mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>{a.employeeCode} · {t2.hrHse.attendanceMethods[a.method]}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={a.syncState === "SYNCED" ? "status-dot green text-[11px]" : "status-dot amber text-[11px]"}>
                    {t2.hrHse.attendanceStatuses[a.status]} ({t2.hrHse.syncStates[a.syncState]})
                  </span>
                  <AdminInlineActions entity="attendanceRecords" record={a as unknown as Record<string, unknown>} />
                </div>
              </div>
            ))}
            {attendanceRecords.length === 0 ? <p className="empty-state">{t2.hrHse.emptyAttendance}</p> : null}
          </div>
        </div>
        <div className="surface p-5 space-y-3.5">
          <h3 className="section-heading">{t2.hrHse.ppeTitle}</h3>
          {perms.canLogHse && onIssuePpe && activePpeEmp && (
            <AsyncForm
              onSubmit={() =>
                onIssuePpe({
                  employeeCode: activePpeEmp.employeeCode,
                  fullName: activePpeEmp.fullName,
                  items: ppeKitLabels[ppeKitKey],
                  issuedDate: new Date().toISOString().slice(0, 10),
                })
              }
              className="p-3 rounded-lg space-y-2.5"
              fieldsetClassName="async-fields space-y-2.5"
              style={{ background: "var(--bg-elevated)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label={ux.forms.selectWorker}
                  value={activePpeEmp.employeeCode}
                  onChange={(e) => setPpeEmpCode(e.target.value)}
                  className="field text-xs"
                >
                  {payrollRecords.map((emp) => (
                    <option key={emp.id} value={emp.employeeCode}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
                <select
                  aria-label={ux.forms.selectPpeKit}
                  value={ppeKitKey}
                  onChange={(e) => setPpeKitKey(e.target.value as "full" | "respirator" | "helmet")}
                  className="field text-xs"
                >
                  <option value="full">{ux.forms.ppeKitFull}</option>
                  <option value="respirator">{ux.forms.ppeKitRespirator}</option>
                  <option value="helmet">{ux.forms.ppeKitHelmet}</option>
                </select>
              </div>
              <button
                type="submit"
                className="btn btn-primary w-full justify-center py-1.5 text-xs"
              >
                + {ux.forms.issuePpeBtn}
              </button>
            </AsyncForm>
          )}
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {ppeIssuances.map((p) => (
              <div key={p.id} className="py-2.5 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{p.fullName}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>{p.issuedDate}</span>
                    <AdminInlineActions entity="ppeIssuances" record={p as unknown as Record<string, unknown>} />
                  </div>
                </div>
                <div style={{ color: "var(--text-secondary)" }}>{p.items}</div>
              </div>
            ))}
            {ppeIssuances.length === 0 ? <p className="empty-state">{t2.hrHse.emptyPpe}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="field-label">{label}</span>{children}</label>;
}
