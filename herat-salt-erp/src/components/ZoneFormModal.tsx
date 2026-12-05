"use client";

import React, { useState } from "react";
import { LoaderCircle, Mountain, Trash2, X } from "lucide-react";
import { MineZone } from "@/types/erp";

type SupportedLang = "en" | "fa" | "ps";

interface ZoneFormModalProps {
  lang: SupportedLang;
  zone: MineZone | null; // null = create new zone
  initialConfirmDelete?: boolean;
  onSave: (zone: Partial<MineZone>) => Promise<void>;
  onDelete?: (code: string) => Promise<void>;
  onClose: () => void;
}

const COPY: Record<
  SupportedLang,
  {
    editTitle: string;
    addTitle: string;
    code: string;
    region: string;
    type: string;
    nameEn: string;
    nameFa: string;
    namePs: string;
    dailyTarget: string;
    reserves: string;
    gps: string;
    active: string;
    save: string;
    saving: string;
    cancel: string;
    deleteZone: string;
    confirmDeletePrompt: string;
    confirmDeleteBtn: string;
    deleting: string;
    deactivateInstead: string;
  }
> = {
  en: {
    editTitle: "Edit Quarry Zone",
    addTitle: "Add Quarry Zone",
    code: "Zone Code",
    region: "Region",
    type: "Zone Type",
    nameEn: "Zone Name (English)",
    nameFa: "Dari Name (Optional)",
    namePs: "Pashto Name (Optional)",
    dailyTarget: "Daily Target (MT)",
    reserves: "Estimated Reserves (MT)",
    gps: "GPS Coordinates",
    active: "Active zone (shown in Active Quarry Zones)",
    save: "Save Zone",
    saving: "Saving...",
    cancel: "Cancel",
    deleteZone: "Delete Zone",
    confirmDeletePrompt: "Permanently delete this quarry zone?",
    confirmDeleteBtn: "Yes, Delete Zone",
    deleting: "Deleting...",
    deactivateInstead: "Hide (Deactivate) Instead",
  },
  fa: {
    editTitle: "ویرایش ساحه معدن",
    addTitle: "افزودن ساحه معدن",
    code: "کود ساحه",
    region: "ولسوالی / منطقه",
    type: "نوع ساحه",
    nameEn: "نام ساحه (انگلیسی)",
    nameFa: "نام دری (اختیاری)",
    namePs: "نام پشتو (اختیاری)",
    dailyTarget: "هدف روزانه (تن)",
    reserves: "ذخیره تخمینی (تن)",
    gps: "مختصات GPS",
    active: "ساحه فعال (نمایش در ساحات فعال معدن)",
    save: "ذخیره ساحه",
    saving: "در حال ذخیره...",
    cancel: "انصراف",
    deleteZone: "حذف ساحه",
    confirmDeletePrompt: "آیا این ساحه معدن برای همیشه حذف شود؟",
    confirmDeleteBtn: "بله، حذف شود",
    deleting: "در حال حذف...",
    deactivateInstead: "غیرفعال‌سازی به جای حذف",
  },
  ps: {
    editTitle: "د کان ساحه سمه کړئ",
    addTitle: "نوې د کان ساحه زیاته کړئ",
    code: "د ساحې کوډ",
    region: "سیمه",
    type: "د ساحې ډول",
    nameEn: "د ساحې نوم (انګلیسي)",
    nameFa: "دري نوم (اختیاري)",
    namePs: "پښتو نوم (اختیاري)",
    dailyTarget: "ورځنی هدف (ټن)",
    reserves: "اټکلي زېرمه (ټن)",
    gps: "د GPS موقعیت",
    active: "فعاله ساحه (په فعالو ساحو کې ښودل)",
    save: "ساحه خوندي کړئ",
    saving: "خوندي کېږي...",
    cancel: "لغوه",
    deleteZone: "ساحه حذف کړئ",
    confirmDeletePrompt: "ایا دا د کان ساحه د تل لپاره حذف شي؟",
    confirmDeleteBtn: "هو، حذف یې کړئ",
    deleting: "حذف کېږي...",
    deactivateInstead: "پر ځای یې غیرفعاله کړئ",
  },
};

export function ZoneFormModal({
  lang,
  zone,
  initialConfirmDelete = false,
  onSave,
  onDelete,
  onClose,
}: ZoneFormModalProps) {
  const c = COPY[lang] ?? COPY.en;
  const isEditing = Boolean(zone);

  const [code, setCode] = useState(zone?.code ?? "");
  const [region, setRegion] = useState<MineZone["region"]>(zone?.region ?? "Ghoryan");
  const [zoneType, setZoneType] = useState<MineZone["zoneType"]>(zone?.zoneType ?? "PIT");
  const [nameEn, setNameEn] = useState(zone?.nameEn ?? "");
  const [nameFa, setNameFa] = useState(zone?.nameFa ?? "");
  const [namePs, setNamePs] = useState(zone?.namePs ?? "");
  const [dailyTargetMt, setDailyTargetMt] = useState(String(zone?.dailyTargetMt ?? 120));
  const [estimatedReservesMt, setEstimatedReservesMt] = useState(String(zone?.estimatedReservesMt ?? 100000));
  const [gpsCoords, setGpsCoords] = useState(zone?.gpsCoords ?? "");
  const [isActive, setIsActive] = useState(zone ? zone.isActive !== false : true);
  const [confirmDelete, setConfirmDelete] = useState(initialConfirmDelete);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSave({
        code: code.trim().toUpperCase(),
        region,
        zoneType,
        nameEn: nameEn.trim(),
        nameFa: nameFa.trim() || nameEn.trim(),
        namePs: namePs.trim() || nameEn.trim(),
        dailyTargetMt: Number(dailyTargetMt) || 0,
        estimatedReservesMt: Number(estimatedReservesMt) || 0,
        gpsCoords: gpsCoords.trim(),
        isActive,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save quarry zone.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!zone || !onDelete) return;
    setError(null);
    setBusy(true);
    try {
      await onDelete(zone.code);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete quarry zone.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivateInstead() {
    if (!zone) return;
    setError(null);
    setBusy(true);
    try {
      await onSave({ ...zone, isActive: false });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate zone.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir={lang === "en" ? "ltr" : "rtl"}
      lang={lang}
      role="dialog"
      aria-modal="true"
      aria-labelledby="zone-modal-title"
      style={{ background: "rgba(6, 5, 4, 0.68)", backdropFilter: "blur(5px)" }}
      onMouseDown={busy ? undefined : onClose}
    >
      <div
        className="surface modal-card w-full max-w-xl p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        style={{ boxShadow: "var(--shadow-xl)", borderColor: "var(--border-hover)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between pb-3.5"
          style={{ borderBottom: "1px solid var(--border-hair)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--accent-subtle)", color: "var(--accent)" }}
            >
              <Mountain className="h-4 w-4" />
            </span>
            <div>
              <h3 id="zone-modal-title" className="text-[15px] font-semibold tracking-tight">
                {isEditing ? c.editTitle : c.addTitle}
              </h3>
              {zone && (
                <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {zone.code}
                </span>
              )}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-ghost btn-icon" aria-label={c.cancel}>
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="alert-banner alert-banner-error text-xs space-y-2" role="alert">
            <p>{error}</p>
            {isEditing && isActive && /extraction logs/i.test(error) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeactivateInstead()}
                className="btn text-xs py-1 px-2.5"
              >
                {c.deactivateInstead}
              </button>
            )}
          </div>
        )}

        {confirmDelete && isEditing && onDelete ? (
          <div
            className="rounded-xl p-4 space-y-3"
            style={{ background: "var(--rose-subtle)", border: "1px solid var(--rose)" }}
          >
            <p className="text-sm font-medium" style={{ color: "var(--rose)" }}>
              {c.confirmDeletePrompt}
            </p>
            <p className="text-xs mono" style={{ color: "var(--text-secondary)" }}>
              {zone?.code} — {lang === "fa" ? zone?.nameFa : lang === "ps" ? zone?.namePs : zone?.nameEn}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
                className="btn btn-ghost text-xs"
              >
                {c.cancel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
                className="btn btn-danger text-xs"
              >
                {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                {busy ? c.deleting : c.confirmDeleteBtn}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="field-label">
                  <span>{c.code}</span>
                  <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  required
                  disabled={isEditing}
                  placeholder="GHR-PIT-04"
                  value={code}
                  onChange={(e) =>
                    setCode(
                      e.target.value
                        .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
                        .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
                        .toUpperCase()
                    )
                  }
                  className="field w-full mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="field-label">{c.region}</span>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value as MineZone["region"])}
                  className="field w-full"
                >
                  <option value="Ghoryan">Ghoryan</option>
                  <option value="Kuhsan">Kuhsan</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="field-label">{c.type}</span>
                <select
                  value={zoneType}
                  onChange={(e) => setZoneType(e.target.value as MineZone["zoneType"])}
                  className="field w-full"
                >
                  <option value="PIT">PIT</option>
                  <option value="TUNNEL">TUNNEL</option>
                  <option value="BRINE_PAN">BRINE_PAN</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="field-label">
                  <span>{c.nameEn}</span>
                  <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  required
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Ghoryan East Pit"
                  className="field w-full"
                />
              </label>
              <label className="block space-y-1">
                <span className="field-label">{c.nameFa}</span>
                <input
                  value={nameFa}
                  onChange={(e) => setNameFa(e.target.value)}
                  className="field w-full"
                />
              </label>
              <label className="block space-y-1">
                <span className="field-label">{c.namePs}</span>
                <input
                  value={namePs}
                  onChange={(e) => setNamePs(e.target.value)}
                  className="field w-full"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="field-label">
                  <span>{c.dailyTarget}</span>
                  <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={dailyTargetMt}
                  onChange={(e) =>
                    setDailyTargetMt(
                      e.target.value
                        .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
                        .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
                    )
                  }
                  className="field w-full mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="field-label">
                  <span>{c.reserves}</span>
                  <span className="field-req" aria-hidden="true">*</span>
                </span>
                <input
                  type="number"
                  min={0}
                  step="100"
                  required
                  value={estimatedReservesMt}
                  onChange={(e) =>
                    setEstimatedReservesMt(
                      e.target.value
                        .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
                        .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
                    )
                  }
                  className="field w-full mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="field-label">{c.gps}</span>
                <input
                  value={gpsCoords}
                  onChange={(e) => setGpsCoords(e.target.value)}
                  placeholder="34.3421 N, 61.4912 E"
                  className="field w-full mono"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>{c.active}</span>
            </label>

            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-3"
              style={{ borderTop: "1px solid var(--border-hair)" }}
            >
              <div>
                {isEditing && onDelete && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                    className="btn btn-danger text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {c.deleteZone}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={busy} onClick={onClose} className="btn btn-ghost text-xs">
                  {c.cancel}
                </button>
                <button type="submit" disabled={busy} className="btn btn-primary text-xs">
                  {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                  {busy ? c.saving : c.save}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
