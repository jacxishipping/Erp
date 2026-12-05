"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { applyTranslationOverrides, flattenTranslations, formatTranslationTemplate, validateTranslationCatalog } from "@/lib/runtime-translations";
import { TRANSLATIONS } from "@/lib/i18n";
import type { TranslationDict } from "@/lib/i18n";
import { PHASE2_TRANSLATIONS } from "@/lib/i18n-phase2";
import type { Phase2Dict } from "@/lib/i18n-phase2";
import { DATA_TABLE_LABELS } from "@/lib/data-table-labels";
import { UI_TEXT } from "@/lib/ui-text";
import { EASY_UX } from "@/lib/easy-ux";
import { Database, Download, FileSpreadsheet, Lock, Plus, Trash2, Upload } from "lucide-react";
import { ZoneFormModal } from "@/components/ZoneFormModal";
import { useAdminCrud } from "@/components/AdminCrudContext";
import {
  AppSettings,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
  LangCode,
  MineZone,
  OperatorAccount,
  TranslationCatalog,
  UserRole,
  Warehouse,
} from "@/types/erp";

interface SettingsSnapshot {
  appSettings: AppSettings;
  translationCatalog: TranslationCatalog;
  usdToAfn: number;
  zones: MineZone[];
  warehouses: Warehouse[];
  customers: CustomerAccount[];
  operators: OperatorAccount[];
}

interface SettingsModuleProps {
  t: TranslationDict;
  t2: Phase2Dict;
  role: UserRole;
  lang: LangCode;
  onLanguageChange: (lang: LangCode) => void;
  loadSettings: () => Promise<SettingsSnapshot>;
  saveSettings: (body: Record<string, unknown>) => Promise<string | null>;
  onChanged: () => Promise<void>;
  onDownloadBackup?: () => void;
  onRestoreBackup?: (payload: Record<string, unknown>) => Promise<void>;
  onExportExcel?: () => void;
  dataRevision?: number;
}

const ROLES: UserRole[] = [
  "MINE_OWNER",
  "SITE_OPS_MANAGER",
  "WEIGHBRIDGE_CLERK",
  "WAREHOUSE_OFFICER",
  "FINANCE_OFFICER",
  "HSE_COMPLIANCE_OFFICER",
];

export function SettingsModule({ t, t2, role, lang, onLanguageChange, loadSettings, saveSettings, onChanged, onDownloadBackup, onRestoreBackup, onExportExcel, dataRevision = 0 }: SettingsModuleProps) {
  const labels = t2.settings;
  const ux = EASY_UX[lang];
  const admin = useAdminCrud();
  const loadFailed = labels.loadFailed;
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [company, setCompany] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [usdToAfn, setUsdToAfn] = useState(71.5);
  const [translationCatalog, setTranslationCatalog] = useState<TranslationCatalog>({ en: {}, fa: {}, ps: {} });
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ui = useMemo(() => applyTranslationOverrides(UI_TEXT[lang], translationCatalog[lang]), [lang, translationCatalog]);
  const [showAddZone, setShowAddZone] = useState(false);
  const [activeSection, setActiveSection] = useState<"general" | "zones" | "warehouses" | "buyers" | "operators" | "translations">("general");
  const [newOperator, setNewOperator] = useState<OperatorAccount & { password: string }>({
    email: "",
    fullName: "",
    role: "WEIGHBRIDGE_CLERK",
    isActive: true,
    phone: "",
    password: "",
  });

  useEffect(() => {
    if (role !== "MINE_OWNER") return;
    let cancel = false;
    loadSettings()
      .then((data) => {
        if (cancel) return;
        setSnapshot(data);
        setCompany(data.appSettings);
        setUsdToAfn(data.usdToAfn);
        setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
      })
      .catch(() => setError(loadFailed));
    return () => {
      cancel = true;
    };
  }, [role, loadSettings, loadFailed, dataRevision]);

  async function commit(body: Record<string, unknown>, success: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const failure = await saveSettings(body);
      if (failure) {
        setError(failure);
        return false;
      }
      setMessage(success);
      await onChanged();
      const data = await loadSettings();
      setSnapshot(data);
      setCompany(data.appSettings);
      setUsdToAfn(data.usdToAfn);
      setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : labels.saveFailed);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (role !== "MINE_OWNER") {
    return (
      <div className="space-y-6 anim-enter">
        <div className="surface p-10 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-full flex items-center justify-center" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
            <Lock className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold">{labels.title}</h3>
          <p className="text-xs max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>
            {labels.restrictedDescription}
          </p>
        </div>
        <LanguagePreference labels={labels} lang={lang} onLanguageChange={onLanguageChange} />
      </div>
    );
  }

  if (!snapshot) {
    return <div className="surface p-8 text-sm" style={{ color: "var(--text-secondary)" }}>{labels.loading}</div>;
  }

  return (
    <div className="space-y-6 anim-enter">
      <div className="page-header">
        <div>
          <h2 className="page-title">{labels.title}</h2>
          <p className="page-subtitle">{labels.description}</p>
        </div>
      </div>
      {message ? <div role="status" className="alert-banner alert-banner-success text-xs font-medium" style={{ color: "var(--green)" }}>{message}</div> : null}
      {error ? <p role="alert" className="form-feedback form-error">{error}</p> : null}
      {busy && <div role="status" className="alert-banner text-xs" style={{ color: "var(--text-secondary)" }}>{ui.saving}</div>}

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "general"}
          onClick={() => setActiveSection("general")}
          className={`tab-underline ${activeSection === "general" ? "active" : ""}`}
        >
          <span>{labels.companyRates}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "zones"}
          onClick={() => setActiveSection("zones")}
          className={`tab-underline ${activeSection === "zones" ? "active" : ""}`}
        >
          <span>{labels.quarryZones}</span>
          <span className="tab-count">{snapshot.zones.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "warehouses"}
          onClick={() => setActiveSection("warehouses")}
          className={`tab-underline ${activeSection === "warehouses" ? "active" : ""}`}
        >
          <span>{labels.warehouses}</span>
          <span className="tab-count">{snapshot.warehouses.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "buyers"}
          onClick={() => setActiveSection("buyers")}
          className={`tab-underline ${activeSection === "buyers" ? "active" : ""}`}
        >
          <span>{labels.buyers}</span>
          <span className="tab-count">{snapshot.customers.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "operators"}
          onClick={() => setActiveSection("operators")}
          className={`tab-underline ${activeSection === "operators" ? "active" : ""}`}
        >
          <span>{labels.operators}</span>
          <span className="tab-count">{snapshot.operators.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "translations"}
          onClick={() => setActiveSection("translations")}
          className={`tab-underline ${activeSection === "translations" ? "active" : ""}`}
        >
          <span>{labels.translationsTitle}</span>
        </button>
      </div>

      {/* Tab Panel: General, Backup & Admin Data */}
      <div className={activeSection === "general" ? "space-y-6 anim-enter" : "hidden print-tab-panel space-y-6"} hidden={activeSection !== "general"}>
        <LanguagePreference labels={labels} lang={lang} onLanguageChange={onLanguageChange} />
        {admin?.isAdmin && (
          <section className="surface p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h3 className="section-heading flex items-center gap-2">
                <Database className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                {lang === "fa"
                  ? "مدیریت کامل داده‌های مدیر"
                  : lang === "ps"
                    ? "د مدیر بشپړ ډېټا کنټرول"
                    : "Admin Master Data Control"}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {lang === "fa"
                  ? "ویرایش و حذف مستقیم تمام ریکاردهای ERP (ساحات، کانته، استخراج، مالی، انبار، مصارف، پرسونل، کاربران و گزارش تفتیش)."
                  : lang === "ps"
                    ? "د ټولو ERP ریکارډونو مستقیم سمون او حذف (ساحې، کانټه، استخراج، مالي، انبار، لګښتونه، کارکوونکي، کاروونکي او تفتیش)."
                    : "Edit or delete any record across all 27 ERP collections including zones, tickets, extraction logs, inventory, finance, payroll, users, and audit logs."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => admin.openManager("zones")}
              className="btn btn-primary text-xs shrink-0"
            >
              <Database className="h-3.5 w-3.5" />
              {lang === "fa"
                ? "باز کردن مدیریت داده‌ها"
                : lang === "ps"
                  ? "د ډېټا مدیر خلاص کړئ"
                  : "Open Admin Data Manager"}
            </button>
          </section>
        )}
        {(onDownloadBackup || onRestoreBackup || onExportExcel) && (
          <section className="surface p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h3 className="section-heading flex items-center gap-2">
                <Database className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                {ux.forms.backupTitle}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {ux.forms.backupDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onExportExcel && (
                <button type="button" onClick={onExportExcel} className="btn text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" style={{ color: "var(--green)" }} />
                  {ux.forms.backupExcelBtn}
                </button>
              )}
              {onRestoreBackup && (
                <label className="btn text-xs cursor-pointer">
                  <Upload className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  {lang === "fa"
                    ? "بازیابی نسخه پشتیبان JSON"
                    : lang === "ps"
                      ? "د JSON بیک اپ بیرته راوستل"
                      : "Restore JSON Backup"}
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    disabled={busy}
                    onChange={async (event) => {
                      const inputEl = event.currentTarget;
                      const file = inputEl.files?.[0];
                      inputEl.value = "";
                      if (!file) return;
                      setBusy(true);
                      setError(null);
                      setMessage(null);
                      try {
                        const rawText = await file.text();
                        const parsed = JSON.parse(rawText) as Record<string, unknown>;
                        await onRestoreBackup(parsed);
                        const data = await loadSettings();
                        setSnapshot(data);
                        setCompany(data.appSettings);
                        setUsdToAfn(data.usdToAfn);
                        setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
                        setMessage(
                          lang === "fa"
                            ? "نسخه پشتیبان با موفقیت بازیابی شد."
                            : lang === "ps"
                              ? "بیک اپ په بریالیتوب سره بیرته راوستل شو."
                              : "Database backup restored successfully."
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : lang === "fa"
                              ? "بازیابی فایل پشتیبان ناموفق بود."
                              : lang === "ps"
                                ? "د بیک اپ فایل بیرته راوستل ناکام شول."
                                : "Failed to restore backup file."
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </label>
              )}
              {onDownloadBackup && (
                <button
                  type="button"
                  onClick={() => {
                    onDownloadBackup();
                    setMessage(ux.forms.backupSuccess);
                  }}
                  className="btn btn-primary text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  {ux.forms.backupJsonBtn}
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Tab Panel: Translations Catalog */}
      <div className={activeSection === "translations" ? "space-y-6 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "translations"}>
        <TranslationsEditor
          labels={labels}
          catalog={translationCatalog}
          onSave={(catalog) => commit({ section: "translations", catalog }, t2.settings.translationsSaved)}
        />
      </div>

      <fieldset disabled={busy} className="async-fields space-y-6">
        <section
          className={activeSection === "general" ? "surface p-5 space-y-4 anim-enter" : "hidden print-tab-panel surface p-5 space-y-4"}
          hidden={activeSection !== "general"}
        >
          <h3 className="section-heading">
            {labels.companyRates}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            <Field label={labels.companyName} value={company.companyName} onChange={(value) => setCompany({ ...company, companyName: value })} />
            <Field label={labels.mompLicense} value={company.mompLicenseNo} onChange={(value) => setCompany({ ...company, mompLicenseNo: value })} />
            <Field label={labels.taxId} value={company.taxIdTin} onChange={(value) => setCompany({ ...company, taxIdTin: value })} />
            <Field label={labels.scaleDevice} value={company.scaleDeviceId} onChange={(value) => setCompany({ ...company, scaleDeviceId: value })} />
            <Field label={labels.royaltyRate} value={String(company.mompRoyaltyRateAfnPerMt)} onChange={(value) => setCompany({ ...company, mompRoyaltyRateAfnPerMt: Number(value) })} />
            <Field label={labels.targetMargin} value={String(company.defaultMarginPct)} onChange={(value) => setCompany({ ...company, defaultMarginPct: Number(value) })} />
            <Field label={labels.usdToAfn} value={String(usdToAfn)} onChange={(value) => setUsdToAfn(Number(value))} />
          </div>
          <button
            className="btn btn-primary"
            onClick={() => commit({ section: "company", ...company, usdToAfn }, labels.companySaved)}
          >
            {labels.saveCompanyRates}
          </button>
        </section>

        <section
          className={activeSection === "zones" ? "space-y-3 anim-enter" : "hidden print-tab-panel space-y-3"}
          hidden={activeSection !== "zones"}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="section-heading">
              {labels.quarryZones}
            </h3>
            <button type="button" className="btn btn-primary text-xs py-1.5 px-3" onClick={() => setShowAddZone(true)}>
              <Plus className="h-3.5 w-3.5" />
              {lang === "fa" ? "افزودن ساحه" : lang === "ps" ? "نوې ساحه" : "Add Zone"}
            </button>
          </div>
          {snapshot.zones.map((zone) => (
            <ZoneEditor
              key={zone.code + JSON.stringify(zone)}
              labels={labels}
              lang={lang}
              zone={zone}
              onSave={(next) => commit({ section: "zone", ...next }, formatTranslationTemplate(labels.zoneSaved, { code: next.code }))}
              onDelete={(code) =>
                commit(
                  { section: "delete_zone", code },
                  lang === "fa" ? `ساحه ${code} حذف شد.` : lang === "ps" ? `ساحه ${code} حذف شوه.` : `Deleted quarry zone ${code}.`
                )
              }
            />
          ))}
          {snapshot.zones.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noZones}</p> : null}
        </section>
        {showAddZone && (
          <ZoneFormModal
            lang={lang}
            zone={null}
            onSave={async (next) => {
              const ok = await commit(
                { section: "zone", ...next },
                formatTranslationTemplate(labels.zoneSaved, { code: String(next.code || "") })
              );
              if (!ok) throw new Error(labels.saveFailed);
            }}
            onClose={() => setShowAddZone(false)}
          />
        )}

        <section
          className={activeSection === "warehouses" ? "space-y-3 anim-enter" : "hidden print-tab-panel space-y-3"}
          hidden={activeSection !== "warehouses"}
        >
          <h3 className="section-heading">
            {labels.warehouses}
          </h3>
          {snapshot.warehouses.map((warehouse) => (
            <WarehouseEditor
              key={warehouse.code + JSON.stringify(warehouse)}
              labels={labels}
              lang={lang}
              warehouse={warehouse}
              onSave={(next) => commit({ section: "warehouse", ...next }, formatTranslationTemplate(labels.warehouseSaved, { code: next.code }))}
              onDelete={admin?.isAdmin ? () => admin.openDelete("warehouses", warehouse as unknown as Record<string, unknown>) : undefined}
            />
          ))}
          {snapshot.warehouses.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noWarehouses}</p> : null}
        </section>

        <section
          className={activeSection === "buyers" ? "space-y-3 anim-enter" : "hidden print-tab-panel space-y-3"}
          hidden={activeSection !== "buyers"}
        >
          <h3 className="section-heading">
            {labels.buyers}
          </h3>
          {snapshot.customers.map((customer) => (
            <CustomerEditor
              key={customer.code + JSON.stringify(customer)}
              labels={labels}
              lang={lang}
              customerTypes={t2.finance.customerTypes}
              customer={customer}
              onSave={(next) => commit({ section: "customer", ...next }, formatTranslationTemplate(labels.buyerSaved, { name: next.companyName }))}
              onDelete={admin?.isAdmin ? () => admin.openDelete("customers", customer as unknown as Record<string, unknown>) : undefined}
            />
          ))}
          {snapshot.customers.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noBuyers}</p> : null}
        </section>

        <section
          className={activeSection === "operators" ? "surface p-5 space-y-4 anim-enter" : "hidden print-tab-panel surface p-5 space-y-4"}
          hidden={activeSection !== "operators"}
        >
          <h3 className="section-heading">
            {labels.operators}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <Field label={labels.newOperatorName} value={newOperator.fullName} onChange={(value) => setNewOperator({ ...newOperator, fullName: value })} />
            <Field label={labels.email} value={newOperator.email} onChange={(value) => setNewOperator({ ...newOperator, email: value })} />
            <Select label={labels.role} value={newOperator.role} options={ROLES.map((value) => ({ value, label: t.roles[value] }))} onChange={(value) => setNewOperator({ ...newOperator, role: value as UserRole })} />
            <Field label={labels.password} value={newOperator.password} onChange={(value) => setNewOperator({ ...newOperator, password: value })} />
            <button
              className="btn btn-primary self-end"
              onClick={async () => {
                const saved = await commit({ section: "operator", ...newOperator }, labels.operatorSaved);
                if (saved) {
                  setNewOperator({ email: "", fullName: "", role: "WEIGHBRIDGE_CLERK", isActive: true, phone: "", password: "" });
                }
              }}
            >
              {labels.addOperator}
            </button>
          </div>
          {snapshot.operators.map((operator) => (
            <OperatorEditor
              key={operator.email + JSON.stringify(operator)}
              labels={labels}
              lang={lang}
              roles={t.roles}
              operator={operator}
              onSave={(next) => commit({ section: "operator", ...next }, labels.operatorSaved)}
              onDelete={admin?.isAdmin ? () => admin.openDelete("operators", operator as unknown as Record<string, unknown>) : undefined}
            />
          ))}
          {snapshot.operators.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noOperators}</p> : null}
        </section>
      </fieldset>
    </div>
  );
}

function TranslationsEditor({
  catalog,
  onSave,
  labels,
}: {
  catalog: TranslationCatalog;
  onSave: (catalog: TranslationCatalog) => Promise<boolean>;
  labels: Phase2Dict["settings"];
}) {
  const [activeLang, setActiveLang] = useState<LangCode>("en");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<TranslationCatalog>(catalog);
  const [error, setError] = useState<string | null>(null);

  const defaults = {
    en: { ...flattenTranslations(TRANSLATIONS.en), ...flattenTranslations(PHASE2_TRANSLATIONS.en), ...flattenTranslations(UI_TEXT.en), ...flattenTranslations(DATA_TABLE_LABELS.en) },
    fa: { ...flattenTranslations(TRANSLATIONS.fa), ...flattenTranslations(PHASE2_TRANSLATIONS.fa), ...flattenTranslations(UI_TEXT.fa), ...flattenTranslations(DATA_TABLE_LABELS.fa) },
    ps: { ...flattenTranslations(TRANSLATIONS.ps), ...flattenTranslations(PHASE2_TRANSLATIONS.ps), ...flattenTranslations(UI_TEXT.ps), ...flattenTranslations(DATA_TABLE_LABELS.ps) },
  } satisfies Record<LangCode, Record<string, string>>;

  const rows = Object.entries(defaults[activeLang])
    .filter(([key, value]) => {
      const needle = query.trim().toLowerCase();
      return !needle || key.toLowerCase().includes(needle) || value.toLowerCase().includes(needle) || String(draft[activeLang][key] || "").toLowerCase().includes(needle);
    })
    .sort(([left], [right]) => left.localeCompare(right));

  function setValue(key: string, value: string) {
    setDraft((current) => {
      const next = { ...current[activeLang] };
      if (value) next[key] = value;
      else delete next[key];
      return { ...current, [activeLang]: next };
    });
  }

  async function save() {
    try {
      const validated = validateTranslationCatalog(draft);
      for (const lang of ["en", "fa", "ps"] as const) {
        for (const key of Object.keys(validated[lang])) {
          if (!(key in defaults[lang])) {
            throw new Error(formatTranslationTemplate(labels.unknownTranslationKey, { language: lang, key }));
          }
        }
      }
      setError(null);
      await onSave(validated);
    } catch (failure) {
      setError(translationEditorError(failure, labels.translationSaveFailed, labels));
    }
  }

  function resetLanguage() {
    setDraft((current) => ({ ...current, [activeLang]: {} }));
  }

  function exportCatalog() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "herat-salt-erp-translations.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importCatalog(file: File) {
    try {
      const imported = validateTranslationCatalog(JSON.parse(await file.text()));
      for (const lang of ["en", "fa", "ps"] as const) {
        for (const key of Object.keys(imported[lang])) {
          if (!(key in defaults[lang])) {
            throw new Error(formatTranslationTemplate(labels.unknownTranslationKey, { language: lang, key }));
          }
        }
      }
      setDraft(imported);
      setError(null);
    } catch (failure) {
      setError(translationEditorError(failure, labels.translationImportFailed, labels));
    }
  }

  return (
    <section className="surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="section-heading">{labels.translationsTitle}</h3>
          <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>{labels.translationsDescription}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="btn cursor-pointer">
            {labels.import}
            <input className="sr-only" type="file" accept=".json,application/json" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCatalog(file);
            }} />
          </label>
          <button type="button" className="btn" onClick={exportCatalog}>{labels.export}</button>
          <button type="button" className="btn" onClick={resetLanguage}>{formatTranslationTemplate(labels.resetLanguage, { language: labels.languages[activeLang] })}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>{labels.saveTranslations}</button>
        </div>
      </div>
      {error && <p role="alert" className="form-feedback form-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {(["en", "fa", "ps"] as const).map((lang) => (
          <button key={lang} type="button" className={`chip ${activeLang === lang ? "active" : ""}`} onClick={() => setActiveLang(lang)}>
            {labels.languages[lang]}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">{labels.searchTranslations}</span>
        <input className="field w-full max-w-md text-xs" type="search" aria-label={labels.searchTranslations} placeholder={labels.searchPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="max-h-[420px] overflow-auto" style={{ borderTop: "1px solid var(--border-hair)" }}>
        {rows.map(([key, defaultValue]) => (
          <label key={key} className="grid grid-cols-1 md:grid-cols-2 gap-3 py-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
            <span className="min-w-0">
              <code className="block text-[10px] break-all" style={{ color: "var(--text-muted)" }}>{key}</code>
              <span className="block text-xs mt-1">{defaultValue}</span>
            </span>
            <input
              className="field w-full text-xs"
              value={draft[activeLang][key] ?? ""}
              placeholder={defaultValue}
              onChange={(event) => setValue(key, event.target.value)}
            />
          </label>
        ))}
        {rows.length === 0 ? <p className="py-4 text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noTranslationMatches}</p> : null}
      </div>
    </section>
  );
}

function translationEditorError(
  failure: unknown,
  fallback: string,
  labels: Phase2Dict["settings"],
) {
  if (!(failure instanceof Error)) return fallback;
  const message = failure.message;
  if (message === "Translation catalog must be an object.") return labels.invalidCatalog;
  const languageMatch = message.match(/^([a-z]{2}) translations must be an object\.$/);
  if (languageMatch) return formatTranslationTemplate(labels.invalidLanguageCatalog, { language: languageMatch[1] });
  const invalidKeyMatch = message.match(/^Invalid translation key: (.+)$/);
  if (invalidKeyMatch) return formatTranslationTemplate(labels.invalidTranslationKey, { key: invalidKeyMatch[1] });
  const unknownKeyMatch = message.match(/^Unknown translation key: (.+)$/);
  if (unknownKeyMatch) return formatTranslationTemplate(labels.unknownCatalogKey, { key: unknownKeyMatch[1] });
  const invalidValueMatch = message.match(/^Translation value for (.+) must be a string\.$/);
  if (invalidValueMatch) return formatTranslationTemplate(labels.invalidTranslationValue, { key: invalidValueMatch[1] });
  const longValueMatch = message.match(/^Translation value for (.+) is too long\.$/);
  if (longValueMatch) return formatTranslationTemplate(labels.translationValueTooLong, { key: longValueMatch[1] });
  return fallback;
}

function LanguagePreference({ labels, lang, onLanguageChange }: { labels: Phase2Dict["settings"]; lang: LangCode; onLanguageChange: (lang: LangCode) => void }) {
  return (
    <section className="surface p-5 space-y-3">
      <h3 className="section-heading">
        {labels.languageSection}
      </h3>
      <label className="block space-y-1 max-w-sm">
        <span className="field-label">{labels.applicationLanguage}</span>
        <select
          aria-label={labels.applicationLanguage}
          className="field w-full text-xs"
          value={lang}
          onChange={(event) => onLanguageChange(event.target.value as LangCode)}
        >
          {(["en", "fa", "ps"] as const).map((value) => <option key={value} value={value}>{labels.languages[value]}</option>)}
        </select>
      </label>
      <p className="text-[11.5px]" style={{ color: "var(--text-muted)" }}>
        {labels.languageStorageHint}
      </p>
    </section>
  );
}

function ZoneEditor({
  zone,
  onSave,
  onDelete,
  labels,
  lang,
}: {
  zone: MineZone;
  onSave: (zone: MineZone) => void;
  onDelete: (code: string) => void;
  labels: Phase2Dict["settings"];
  lang: LangCode;
}) {
  const [draft, setDraft] = useState(zone);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  return (
    <div className="surface p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="code-tag">{draft.code}</span>
        <label className="text-xs flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          {labels.active}
        </label>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
        <Field label={labels.englishName} value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label={labels.dariName} value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label={labels.pashtoName} value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select label={labels.region} value={draft.region} options={Object.entries(labels.regions).map(([value, label]) => ({ value, label }))} onChange={(value) => setDraft({ ...draft, region: value as MineZone["region"] })} />
        <Select label={labels.zoneType} value={draft.zoneType} options={Object.entries(labels.zoneTypes).map(([value, label]) => ({ value, label }))} onChange={(value) => setDraft({ ...draft, zoneType: value as MineZone["zoneType"] })} />
        <Field label={labels.gps} value={draft.gpsCoords} onChange={(value) => setDraft({ ...draft, gpsCoords: value })} />
        <Field label={labels.reserves} value={String(draft.estimatedReservesMt)} onChange={(value) => setDraft({ ...draft, estimatedReservesMt: Number(value) })} />
        <Field label={labels.dailyTarget} value={String(draft.dailyTargetMt)} onChange={(value) => setDraft({ ...draft, dailyTargetMt: Number(value) })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" className="btn" onClick={() => onSave(draft)}>{labels.saveZone}</button>
        {confirmingDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: "var(--rose)" }}>
              {lang === "fa" ? "حذف شود؟" : lang === "ps" ? "حذف شي؟" : "Confirm delete?"}
            </span>
            <button type="button" className="btn btn-ghost text-xs py-1 px-2" onClick={() => setConfirmingDelete(false)}>
              {lang === "fa" ? "انصراف" : lang === "ps" ? "لغوه" : "Cancel"}
            </button>
            <button
              type="button"
              className="btn btn-danger text-xs py-1 px-2.5"
              onClick={() => {
                setConfirmingDelete(false);
                onDelete(draft.code);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {lang === "fa" ? "بله، حذف" : lang === "ps" ? "هو، حذف" : "Delete"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-danger text-xs"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {lang === "fa" ? "حذف ساحه" : lang === "ps" ? "ساحه حذف کړئ" : "Delete Zone"}
          </button>
        )}
      </div>
    </div>
  );
}

function WarehouseEditor({ warehouse, onSave, onDelete, labels, lang }: { warehouse: Warehouse; onSave: (warehouse: Warehouse) => void; onDelete?: () => void; labels: Phase2Dict["settings"]; lang: LangCode }) {
  const [draft, setDraft] = useState(warehouse);
  return (
    <div className="surface p-5 space-y-3.5">
      <span className="code-tag">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
        <Field label={labels.englishName} value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label={labels.dariName} value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label={labels.pashtoName} value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select
          label={labels.location}
          value={draft.locationType}
          options={Object.entries(labels.warehouseLocations).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, locationType: value as Warehouse["locationType"] })}
        />
        <Field label={labels.capacity} value={String(draft.capacityMt)} onChange={(value) => setDraft({ ...draft, capacityMt: Number(value) })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn" onClick={() => onSave(draft)}>{labels.saveWarehouse}</button>
        {onDelete && (
          <button type="button" className="btn btn-danger text-xs" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
            {lang === "fa" ? "حذف گدام" : lang === "ps" ? "ګدام حذف کړئ" : "Delete Warehouse"}
          </button>
        )}
      </div>
    </div>
  );
}

function CustomerEditor({ customer, onSave, onDelete, labels, lang, customerTypes }: { customer: CustomerAccount; onSave: (customer: CustomerAccount) => void; onDelete?: () => void; labels: Phase2Dict["settings"]; lang: LangCode; customerTypes: Phase2Dict["finance"]["customerTypes"] }) {
  const [draft, setDraft] = useState(customer);
  return (
    <div className="surface p-5 space-y-3.5">
      <span className="code-tag">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <Field label={labels.buyer} value={draft.companyName} onChange={(value) => setDraft({ ...draft, companyName: value })} />
        <Field label={labels.phone} value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
        <Select
          label={labels.type}
          value={draft.customerType}
          options={Object.entries(customerTypes).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, customerType: value as CustomerAccount["customerType"] })}
        />
        <Select
          label={labels.currency}
          value={draft.preferredCurrency}
          options={Object.entries(labels.currencies).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, preferredCurrency: value as CustomerAccount["preferredCurrency"] })}
        />
        <Field label={labels.creditLimit} value={String(draft.creditLimitAfn)} onChange={(value) => setDraft({ ...draft, creditLimitAfn: Number(value) })} />
        <Field label={labels.outstanding} value={String(draft.outstandingAfn)} onChange={(value) => setDraft({ ...draft, outstandingAfn: Number(value) })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn" onClick={() => onSave(draft)}>{labels.saveBuyer}</button>
        {onDelete && (
          <button type="button" className="btn btn-danger text-xs" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
            {lang === "fa" ? "حذف مشتری" : lang === "ps" ? "پېرودونکی حذف کړئ" : "Delete Buyer"}
          </button>
        )}
      </div>
    </div>
  );
}

function OperatorEditor({
  operator,
  onSave,
  onDelete,
  labels,
  lang,
  roles,
}: {
  operator: OperatorAccount;
  onSave: (operator: OperatorAccount & { password: string }) => void;
  onDelete?: () => void;
  labels: Phase2Dict["settings"];
  lang: LangCode;
  roles: TranslationDict["roles"];
}) {
  const [draft, setDraft] = useState({ ...operator, password: "" });
  return (
    <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
      <Field label={labels.newOperatorName} value={draft.fullName} onChange={(value) => setDraft({ ...draft, fullName: value })} />
      <Field label={labels.email} value={draft.email} onChange={() => undefined} disabled />
      <Field label={labels.phone} value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
      <Select label={labels.role} value={draft.role} options={ROLES.map((value) => ({ value, label: roles[value] }))} onChange={(value) => setDraft({ ...draft, role: value as UserRole })} />
      <Field label={labels.newPassword} value={draft.password} onChange={(value) => setDraft({ ...draft, password: value })} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs flex items-center gap-1.5">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          {labels.active}
        </label>
        <button className="btn" onClick={() => onSave(draft)}>{labels.save}</button>
        {onDelete && (
          <button
            type="button"
            className="btn btn-danger py-1.5 px-2 text-xs"
            onClick={onDelete}
            title={lang === "fa" ? "حذف کاربر" : lang === "ps" ? "کاروونکی حذف کړئ" : "Delete user"}
            aria-label={lang === "fa" ? "حذف کاربر" : lang === "ps" ? "کاروونکی حذف کړئ" : "Delete user"}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, disabled = false }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <label className="block space-y-1">
      <span className="field-label">{label}</span>
      <input className="field w-full text-xs" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<string | { value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="field-label">{label}</span>
      <select className="field w-full text-xs" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => {
          const item = typeof option === "string" ? { value: option, label: option } : option;
          return <option key={item.value} value={item.value}>{item.label}</option>;
        })}
      </select>
    </label>
  );
}
