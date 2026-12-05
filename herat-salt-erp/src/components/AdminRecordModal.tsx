"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Database,
  Loader2,
  Pencil,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  ADMIN_ENTITY_LIST,
  ADMIN_ENTITY_SPECS,
  type AdminEntity,
  type AdminFieldDef,
  getAdminRecordKey,
} from "@/lib/admin-schema";
import type { LangCode } from "@/types/erp";

const COPY: Record<
  LangCode,
  {
    editTitle: string;
    deleteTitle: string;
    deleteWarning: string;
    cancel: string;
    save: string;
    saving: string;
    confirmDelete: string;
    deleting: string;
    managerTitle: string;
    managerSubtitle: string;
    searchPlaceholder: string;
    noRecords: string;
    recordsCount: string;
    edit: string;
    del: string;
    immutableNotice: string;
  }
> = {
  en: {
    editTitle: "Edit Record",
    deleteTitle: "Delete Record",
    deleteWarning:
      "This permanently removes the record from the live ERP database. Linked child entries may be unlinked or removed automatically.",
    cancel: "Cancel",
    save: "Save Changes",
    saving: "Saving…",
    confirmDelete: "Confirm Delete",
    deleting: "Deleting…",
    managerTitle: "Admin Master Data Control",
    managerSubtitle: "Full Mine Owner edit and delete access across every ERP collection",
    searchPlaceholder: "Search records…",
    noRecords: "No matching records in this collection.",
    recordsCount: "records",
    edit: "Edit",
    del: "Delete",
    immutableNotice: "Corrections use reversing journals or credit notes.",
  },
  fa: {
    editTitle: "ویرایش ریکارد",
    deleteTitle: "حذف ریکارد",
    deleteWarning:
      "این ریکارد به‌صورت دایمی از دیتابیس ERP حذف می‌شود. ریکاردهای وابسته ممکن است به‌صورت خودکار جدا یا حذف شوند.",
    cancel: "لغو",
    save: "ذخیره تغییرات",
    saving: "در حال ذخیره…",
    confirmDelete: "تأیید حذف",
    deleting: "در حال حذف…",
    managerTitle: "مدیریت کامل داده‌های مدیر",
    managerSubtitle: "دسترسی کامل مالک معدن برای ویرایش و حذف تمام بخش‌های ERP",
    searchPlaceholder: "جستجوی ریکاردها…",
    noRecords: "هیچ ریکاردی در این بخش یافت نشد.",
    recordsCount: "ریکارد",
    edit: "ویرایش",
    del: "حذف",
    immutableNotice: "اصلاح از طریق ورودی معکوس یا کریدیت نوت انجام می‌شود.",
  },
  ps: {
    editTitle: "ریکارډ سمون",
    deleteTitle: "ریکارډ لرې کول",
    deleteWarning:
      "دا ریکارډ به د ERP ډېټابېس څخه په دایمي توګه لرې شي. تړلي فرعي ریکارډونه به په اتومات ډول جلا یا لرې شي.",
    cancel: "لغوه",
    save: "بدلونونه خوندي کړئ",
    saving: "خوندي کېږي…",
    confirmDelete: "حذف تایید کړئ",
    deleting: "لرې کېږي…",
    managerTitle: "د مدیر بشپړ ډېټا کنټرول",
    managerSubtitle: "د کان مالک لپاره د ټولو ERP ریکارډونو د سمون او حذف بشپړ واک",
    searchPlaceholder: "ریکارډونه ولټوئ…",
    noRecords: "په دې برخه کې هیڅ ریکارډ ونه موندل شو.",
    recordsCount: "ریکارډونه",
    edit: "سمون",
    del: "حذف",
    immutableNotice: "سمون د معکوس ژورنال یا کریدیت نوت له لارې کیږي.",
  },
};

function formatDateInputValue(raw: unknown): string {
  if (!raw) return "";
  const str = String(raw);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function buildInitialForm(
  fields: readonly AdminFieldDef[],
  record: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = record[field.name];
    if (field.type === "boolean") {
      out[field.name] = Boolean(raw);
    } else if (field.type === "number") {
      out[field.name] = raw === undefined || raw === null ? "" : String(raw);
    } else if (field.type === "date") {
      out[field.name] = formatDateInputValue(raw);
    } else if (field.name === "password") {
      out[field.name] = "";
    } else {
      out[field.name] = raw === undefined || raw === null ? "" : String(raw);
    }
  }
  return out;
}

interface AdminEditModalProps {
  entity: AdminEntity;
  record: Record<string, unknown>;
  lang: LangCode;
  onClose: () => void;
  onSave: (
    entity: AdminEntity,
    key: string,
    data: Record<string, unknown>
  ) => Promise<void>;
}

export function AdminEditModal({
  entity,
  record,
  lang,
  onClose,
  onSave,
}: AdminEditModalProps) {
  const spec = ADMIN_ENTITY_SPECS[entity];
  const t = COPY[lang] ?? COPY.en;
  const recordKey = getAdminRecordKey(entity, record);
  const [form, setForm] = useState<Record<string, unknown>>(() =>
    buildInitialForm(spec.fields, record)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const payload: Record<string, unknown> = {};
    for (const field of spec.fields) {
      if (field.readOnly) continue;
      const val = form[field.name];
      if (field.type === "boolean") {
        payload[field.name] = Boolean(val);
      } else if (field.type === "number") {
        if (val === "" || val === undefined || val === null) {
          if (field.required) {
            setError(`${field.label} is required.`);
            return;
          }
          payload[field.name] = 0;
        } else {
          const parsed = Number(val);
          if (!Number.isFinite(parsed)) {
            setError(`${field.label} must be a valid number.`);
            return;
          }
          payload[field.name] = parsed;
        }
      } else {
        const text = String(val ?? "").trim();
        if (field.required && !text) {
          setError(`${field.label} is required.`);
          return;
        }
        if (field.name === "password" && !text) {
          continue;
        }
        payload[field.name] = text;
      }
    }

    setSaving(true);
    try {
      await onSave(entity, recordKey, payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      dir={lang === "en" ? "ltr" : "rtl"}
      lang={lang}
      role="dialog"
      aria-modal="true"
      aria-label={`${t.editTitle}: ${spec.labels[lang]}`}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <Pencil className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 truncate">
                {t.editTitle} · {spec.labels[lang]}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {String(record[spec.titleField] ?? recordKey)} ({recordKey})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {spec.fields.map((field) => {
              const id = `admin-field-${entity}-${field.name}`;
              const val = form[field.name];
              const isWide = field.type === "textarea";

              if (field.type === "boolean") {
                return (
                  <label
                    key={field.name}
                    htmlFor={id}
                    className="sm:col-span-2 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-700">
                      {field.label}
                    </span>
                    <input
                      id={id}
                      type="checkbox"
                      checked={Boolean(val)}
                      disabled={field.readOnly || saving}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, [field.name]: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                  </label>
                );
              }

              return (
                <div key={field.name} className={isWide ? "sm:col-span-2" : ""}>
                  <label
                    htmlFor={id}
                    className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1"
                  >
                    {field.label}
                    {field.required && <span className="text-rose-500 ms-0.5">*</span>}
                  </label>

                  {field.type === "select" && field.options ? (
                    <select
                      id={id}
                      value={String(val ?? "")}
                      disabled={field.readOnly || saving}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {!field.options.includes(String(val ?? "")) && String(val ?? "") && (
                        <option value={String(val)}>{String(val)}</option>
                      )}
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      id={id}
                      rows={3}
                      value={String(val ?? "")}
                      disabled={field.readOnly || saving}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  ) : (
                    <input
                      id={id}
                      type={
                        field.name === "password"
                          ? "password"
                          : field.type === "number"
                            ? "number"
                            : field.type === "date"
                              ? "date"
                              : "text"
                      }
                      step={field.step}
                      value={String(val ?? "")}
                      disabled={field.readOnly || saving}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const nextVal =
                          field.type === "number"
                            ? rawVal
                                .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
                                .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
                                .replace(/\u066B/g, ".")
                            : rawVal;
                        setForm((prev) => ({ ...prev, [field.name]: nextVal }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? t.saving : t.save}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AdminDeleteModalProps {
  entity: AdminEntity;
  record: Record<string, unknown>;
  lang: LangCode;
  onClose: () => void;
  onConfirm: (entity: AdminEntity, key: string) => Promise<void>;
}

export function AdminDeleteModal({
  entity,
  record,
  lang,
  onClose,
  onConfirm,
}: AdminDeleteModalProps) {
  const spec = ADMIN_ENTITY_SPECS[entity];
  const t = COPY[lang] ?? COPY.en;
  const recordKey = getAdminRecordKey(entity, record);
  const title = String(record[spec.titleField] ?? recordKey);
  const subtitle = spec.subtitleField ? String(record[spec.subtitleField] ?? "") : "";
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    setError("");
    setDeleting(true);
    try {
      await onConfirm(entity, recordKey);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete record.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      dir={lang === "en" ? "ltr" : "rtl"}
      lang={lang}
      role="dialog"
      aria-modal="true"
      aria-label={`${t.deleteTitle}: ${spec.labels[lang]}`}
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-start gap-3 px-5 py-4 border-b border-slate-200 bg-rose-50/70">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
            <AlertTriangle className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900">
              {t.deleteTitle} · {spec.labels[lang]}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{t.deleteWarning}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="text-sm font-bold text-slate-900 break-words">{title}</div>
            {subtitle && subtitle !== title && (
              <div className="text-xs text-slate-600 mt-0.5 break-words">{subtitle}</div>
            )}
            <div className="text-[11px] font-mono text-slate-500 mt-1">
              ID / Key: <span dir="ltr" className="inline-block">{recordKey}</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{deleting ? t.deleting : t.confirmDelete}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AdminDataManagerModalProps {
  initialEntity?: AdminEntity;
  lang: LangCode;
  collections: Record<AdminEntity, Record<string, unknown>[]>;
  onClose: () => void;
  onEdit: (entity: AdminEntity, record: Record<string, unknown>) => void;
  onDelete: (entity: AdminEntity, record: Record<string, unknown>) => void;
}

export function AdminDataManagerModal({
  initialEntity = "zones",
  lang,
  collections,
  onClose,
  onEdit,
  onDelete,
}: AdminDataManagerModalProps) {
  const t = COPY[lang] ?? COPY.en;
  const [activeEntity, setActiveEntity] = useState<AdminEntity>(initialEntity);
  const [query, setQuery] = useState("");

  const spec = ADMIN_ENTITY_SPECS[activeEntity];
  const rows = useMemo(() => collections[activeEntity] ?? [], [collections, activeEntity]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) =>
        String(val ?? "").toLowerCase().includes(q)
      )
    );
  }, [rows, query]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
      dir={lang === "en" ? "ltr" : "rtl"}
      lang={lang}
      role="dialog"
      aria-modal="true"
      aria-label={t.managerTitle}
    >
      <div className="w-full max-w-6xl h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-900 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Database className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{t.managerTitle}</h2>
              <p className="text-xs text-slate-300 truncate">{t.managerSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <aside className="md:w-64 shrink-0 border-b md:border-b-0 md:border-e border-slate-200 bg-slate-50 overflow-y-auto p-2.5 flex md:flex-col gap-1">
            {ADMIN_ENTITY_LIST.map((entity) => {
              const itemSpec = ADMIN_ENTITY_SPECS[entity];
              const count = (collections[entity] ?? []).length;
              const selected = entity === activeEntity;
              return (
                <button
                  key={entity}
                  type="button"
                  onClick={() => {
                    setActiveEntity(entity);
                    setQuery("");
                  }}
                  className={`shrink-0 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-start transition-colors cursor-pointer ${
                    selected
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  <span className="truncate">{itemSpec.labels[lang]}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      selected
                        ? "bg-amber-400/25 text-amber-200"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-white">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {spec.labels[lang]}
                </h3>
                <p className="text-xs text-slate-500">
                  {filteredRows.length} / {rows.length} {t.recordsCount}
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 ps-8 pe-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {t.noRecords}
                </div>
              ) : (
                filteredRows.map((row) => {
                  const key = getAdminRecordKey(activeEntity, row);
                  const title = String(row[spec.titleField] ?? key);
                  const subtitle = spec.subtitleField
                    ? String(row[spec.subtitleField] ?? "")
                    : "";
                  const summaryFields = spec.fields
                    .filter(
                      (f) =>
                        f.name !== spec.titleField &&
                        f.name !== spec.subtitleField &&
                        f.name !== "password"
                    )
                    .slice(0, 4);
                  const immutable = activeEntity === "invoices" || activeEntity === "financialLedger" || activeEntity === "journals";

                  return (
                    <div
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/80 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 break-words">
                            {title}
                          </span>
                          {subtitle && subtitle !== title && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono text-slate-600">
                              {subtitle}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          {summaryFields.map((f) => {
                            const val = row[f.name];
                            if (val === undefined || val === null || val === "") return null;
                            return (
                              <span key={f.name}>
                                <span className="text-slate-400">{f.label}:</span>{" "}
                                <span className="font-medium text-slate-700">
                                  {typeof val === "boolean" ? (val ? "Yes" : "No") : String(val)}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {immutable ? (
                          <span className="text-[11px] text-slate-500">{t.immutableNotice}</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEdit(activeEntity, row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{t.edit}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(activeEntity, row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{t.del}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
