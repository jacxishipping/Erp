"use client";

import React, { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageCircle,
  Printer,
  QrCode,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { normalizeNumericInput, normalizePlateInput } from "@/components/AsyncForm";
import { DataTable } from "@/components/DataTable";
import { Dialog } from "@/components/Dialog";
import { CurrencyCode, CustomerAccount, DestinationType, LangCode, MineZone, SaltGrade, TicketDirection, TicketStatus, UserRole, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { EASY_UX } from "@/lib/easy-ux";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { buildWhatsAppUrl, formatWaybillWhatsAppText, printThermalWaybillPdf } from "@/lib/export-reports";
import { calculateSaltPriceQuote } from "@/lib/pricing-engine";

interface WeighbridgeModuleProps {
  t: TranslationDict;
  lang?: LangCode;
  currency: CurrencyCode;
  usdToAfn: number;
  role: UserRole;
  tickets: WeighbridgeTicket[];
  customers?: CustomerAccount[];
  zones?: MineZone[];
  scaleDeviceId?: string;
  initialOpenForm?: boolean;
  onToast?: (msg: string) => void;
  onCreateTicket: (ticket: Omit<WeighbridgeTicket, "id" | "ticketNumber" | "netWeightKg" | "qrPayloadHash" | "syncedAt" | "syncState"> & { ticketNumber?: string }) => Promise<void>;
  onVoidAction: (ticketId: string, action: "REQUEST" | "APPROVE", reason: string) => Promise<void>;
}

export function WeighbridgeModule({
  t,
  lang = "en",
  currency,
  usdToAfn,
  role,
  tickets,
  customers = [],
  zones = [],
  scaleDeviceId = "KANTA-GHR-01",
  initialOpenForm = false,
  onToast,
  onCreateTicket,
  onVoidAction,
}: WeighbridgeModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const [showForm, setShowForm] = useState(Boolean(initialOpenForm && perms.canCreateWeighbridge));
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedWaybill, setSelectedWaybill] = useState<WeighbridgeTicket | null>(null);
  const [showVerifier, setShowVerifier] = useState(false);
  const [verifyInput, setVerifyInput] = useState("");
  const [voidDraft, setVoidDraft] = useState<{ ticket: WeighbridgeTicket; reason: string } | null>(null);
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scaleStatus, setScaleStatus] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | TicketStatus>("ALL");

  const [direction, setDirection] = useState<TicketDirection>("OUTBOUND_DISPATCH");
  const [scaleSerial, setScaleSerial] = useState("");
  const [weighAt, setWeighAt] = useState(() => localDateTimeValue(new Date()));
  const [truckPlate, setTruckPlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverTazkira, setDriverTazkira] = useState("");
  const [counterpartyName, setCounterpartyName] = useState("");
  const [zoneCode, setZoneCode] = useState(zones[0]?.code || "GHR-PIT-01");
  const [saltGrade, setSaltGrade] = useState<SaltGrade>("INDUSTRIAL_RAW_ROCK");
  const [destinationType, setDestinationType] = useState<DestinationType>("HERAT_LOCAL");
  const [destinationDetail, setDestinationDetail] = useState("");
  const [grossWeightKg, setGrossWeightKg] = useState("");
  const [tareWeightKg, setTareWeightKg] = useState("");
  const [unitPriceAfnPerMt, setUnitPriceAfnPerMt] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"" | "CASH" | "BANK_TRANSFER" | "HAWALA">("");
  const [hawalaRef, setHawalaRef] = useState("");

  async function captureLiveKantaScale() {
    try {
      const res = await fetch("http://127.0.0.1:4100/weight");
      if (!res.ok) throw new Error("Bridge offline");
      const data = await res.json();
      setGrossWeightKg(String(data.weightKg));
      setScaleStatus(formatTranslationTemplate(t.weighbridge.lockedScaleWeight, {
        weight: data.weightKg,
        device: data.scaleDeviceId,
        mode: data.mode,
      }));
    } catch {
      setScaleStatus(t.weighbridge.scaleBridgeUnavailable);
    }
  }

  const grossKg = Number(grossWeightKg) || 0;
  const tareKg = Number(tareWeightKg) || 0;
  const pricePerMt = Number(unitPriceAfnPerMt) || 0;
  const netKg = Math.max(0, grossKg - tareKg);
  const slipTotal = (netKg / 1000) * pricePerMt;
  const [targetMarginPct, setTargetMarginPct] = useState<number>(25);

  const liveQuote = useMemo(() => calculateSaltPriceQuote({
    customerName: counterpartyName, saltGrade, destination: destinationType, quantityMt: netKg / 1000, targetMarginPct, usdToAfn,
  }), [counterpartyName, saltGrade, destinationType, netKg, targetMarginPct, usdToAfn]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => statusFilter === "ALL" || ticket.status === statusFilter);
  }, [tickets, statusFilter]);

  const knownPlates = uniqueValues(tickets.map((tk) => tk.truckPlate));
  const knownDrivers = uniqueValues(tickets.map((tk) => tk.driverName));
  const knownBuyers = uniqueValues([...customers.map((c) => c.companyName), ...tickets.map((tk) => tk.counterpartyName)]);

  function pickPlate(rawPlate: string) {
    const plate = normalizePlateInput(rawPlate);
    setTruckPlate(plate);
    const prev = tickets.find((tk) => tk.truckPlate === plate);
    if (prev) {
      if (!driverName && prev.driverName) setDriverName(prev.driverName);
      if (!driverTazkira && prev.driverTazkira) setDriverTazkira(prev.driverTazkira);
      if (!tareWeightKg && prev.tareWeightKg > 0) setTareWeightKg(String(prev.tareWeightKg));
    }
  }
  function chooseDriver(name: string) {
    setDriverName(name);
    const known = tickets.find((tk) => tk.driverName === name && tk.driverTazkira);
    if (known) setDriverTazkira(known.driverTazkira);
  }
  function chooseBuyer(name: string) {
    setCounterpartyName(name);
    if (pricePerMt > 0) return;
    const last = tickets.find((tk) => tk.counterpartyName === name && tk.unitPriceAfnPerMt > 0);
    if (last) setUnitPriceAfnPerMt(String(last.unitPriceAfnPerMt));
  }

  const canProceedStep1 = Boolean(truckPlate.trim() && driverName.trim() && counterpartyName.trim());
  const canProceedStep2 = grossKg > tareKg && tareKg > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    if (grossKg <= tareKg || tareKg <= 0) {
      setErrorMsg(t.weighbridge.grossWeightValidation);
      setStep(2);
      return;
    }
    const weighed = new Date(weighAt);
    if (Number.isNaN(weighed.getTime())) {
      setErrorMsg(t.weighbridge.weighTimeValidation);
      return;
    }
    setSubmitting(true);
    try {
      await onCreateTicket({
        clientSyncId: crypto.randomUUID(),
        ticketNumber: scaleSerial.trim() || undefined,
        direction,
        status: "ACTIVE",
        truckPlate: truckPlate.trim(),
        driverName: driverName.trim(),
        driverTazkira: driverTazkira.trim() || "—",
        counterpartyName: counterpartyName.trim(),
        paymentMethod: paymentMethod || undefined,
        hawalaRef: paymentMethod === "HAWALA" ? hawalaRef.trim() : undefined,
        zoneCode,
        saltGrade,
        destinationType,
        destinationDetail: destinationDetail.trim(),
        grossWeightKg: grossKg,
        tareWeightKg: tareKg,
        unitPriceAfnPerMt: pricePerMt,
        lockedUsdToAfn: usdToAfn,
        scaleDeviceId,
        weighOutAt: weighed.toISOString(),
        operatorName: t.roles[role],
        offlineCreatedAt: weighed.toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.weighbridge.ticketIssueFailed);
      return;
    } finally {
      setSubmitting(false);
    }
    setShowForm(false);
    setStep(1);
    setShowAdvanced(false);
    setScaleSerial("");
    setTruckPlate("");
    setDriverName("");
    setDriverTazkira("");
    setCounterpartyName("");
    setGrossWeightKg("");
    setTareWeightKg("");
    setUnitPriceAfnPerMt("");
    setHawalaRef("");
    setDestinationDetail("");
  }

  async function handleVoidClick(ticket: WeighbridgeTicket, action: "REQUEST" | "APPROVE") {
    setErrorMsg(null);
    if (action === "REQUEST") {
      setVoidDraft({ ticket, reason: "" });
      return;
    }
    try {
      await onVoidAction(ticket.id, "APPROVE", ticket.voidReason || "Approved by supervisor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.weighbridge.voidActionFailed);
    }
  }

  async function submitVoidRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!voidDraft || !voidDraft.reason.trim()) return;
    setVoidSubmitting(true);
    setErrorMsg(null);
    try {
      await onVoidAction(voidDraft.ticket.id, "REQUEST", voidDraft.reason.trim());
      setVoidDraft(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.weighbridge.voidActionFailed);
    } finally {
      setVoidSubmitting(false);
    }
  }

  const wizardSteps = [
    { id: 1 as const, label: ux.wizard.weighStep1, hint: ux.wizard.weighStep1Hint },
    { id: 2 as const, label: ux.wizard.weighStep2, hint: ux.wizard.weighStep2Hint },
    { id: 3 as const, label: ux.wizard.weighStep3, hint: ux.wizard.weighStep3Hint },
  ];

  return (
    <div className="space-y-6 anim-enter print-weighbridge-report">
      {/* Header */}
      <div className="page-header print-hide-when-waybill-open">
        <div>
          <h2 className="page-title">{t.weighbridge.title}</h2>
          <p className="page-subtitle">{t.weighbridge.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn text-xs"
          >
            <Printer className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>{lang === "fa" ? "چاپ جدول (A4/A5)" : lang === "ps" ? "جدول چاپ (A4/A5)" : "Print Ledger"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setVerifyInput("");
              setShowVerifier(true);
            }}
            className="btn text-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--green)" }} />
            {ux.verifier.button}
          </button>
          {perms.canCreateWeighbridge && (
            <button
              type="button"
              onClick={() => {
                setShowForm((v) => !v);
                setStep(1);
              }}
              className="btn btn-primary"
            >
              <Scale className="h-3.5 w-3.5" /> {t.weighbridge.newTicketBtn}
            </button>
          )}
        </div>
      </div>

      {/* Anti-fraud notice */}
      <div className="alert-banner alert-banner-warning justify-start">
        <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: "var(--amber)" }} />
        <span className="text-xs" style={{ color: "var(--text-primary)" }}>{t.weighbridge.antiFraudNotice}</span>
      </div>

      {errorMsg && (
        <div className="alert-banner alert-banner-error justify-start" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="text-xs font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Guided 3-Step Ticket Wizard */}
      {showForm && perms.canCreateWeighbridge && (
        <form onSubmit={handleSubmit} className="surface p-5 sm:p-6 space-y-5 anim-enter">
          {/* Stepper Bar */}
          <div className="space-y-2 pb-4" style={{ borderBottom: "1px solid var(--border-hair)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {wizardSteps.map((ws) => {
                  const done = step > ws.id;
                  const active = step === ws.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        if (ws.id === 1) setStep(1);
                        else if (ws.id === 2 && canProceedStep1) setStep(2);
                        else if (ws.id === 3 && canProceedStep1 && canProceedStep2) setStep(3);
                      }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                      style={{
                        background: active ? "var(--accent-subtle)" : done ? "var(--green-subtle)" : "var(--bg-elevated)",
                        color: active ? "var(--accent)" : done ? "var(--green)" : "var(--text-muted)",
                        border: active ? "1px solid color-mix(in srgb, var(--accent) 40%, transparent)" : "1px solid transparent",
                      }}
                    >
                      <span
                        className="h-5 w-5 rounded-full inline-flex items-center justify-center text-[11px] font-semibold"
                        style={{
                          background: active ? "var(--accent)" : done ? "var(--green)" : "var(--border-hover)",
                          color: active || done ? "#1A1714" : "var(--text-primary)",
                        }}
                      >
                        {done ? <Check className="h-3 w-3" /> : ws.id}
                      </span>
                      <span>{ws.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="text-xs mono" style={{ color: "var(--text-muted)" }}>
                {formatTranslationTemplate(ux.wizard.stepOf, { current: step, total: 3 })}
              </span>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {wizardSteps[step - 1].hint}
            </p>
          </div>

          {/* STEP 1: Truck & Buyer */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Direction Segmented Control */}
              <div className="inline-flex p-1 rounded-lg gap-1" style={{ background: "var(--bg-elevated)" }}>
                {(["OUTBOUND_DISPATCH", "INBOUND_SUPPLY"] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDirection(dir)}
                    className={`chip py-1.5 px-3 ${direction === dir ? "active" : ""}`}
                  >
                    {dir === "OUTBOUND_DISPATCH" ? t.weighbridge.outbound : t.weighbridge.inbound}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t.weighbridge.truckPlate}>
                  <input
                    required
                    value={truckPlate}
                    onChange={(e) => pickPlate(e.target.value)}
                    className="field w-full mono"
                    list="plates"
                    placeholder={t.weighbridge.truckPlatePlaceholder}
                  />
                  <datalist id="plates">{knownPlates.map((p) => <option key={p} value={p} />)}</datalist>
                </Field>
                <Field label={t.weighbridge.counterparty}>
                  <input
                    required
                    value={counterpartyName}
                    onChange={(e) => chooseBuyer(e.target.value)}
                    className="field w-full"
                    list="buyers"
                  />
                  <datalist id="buyers">{knownBuyers.map((n) => <option key={n} value={n} />)}</datalist>
                </Field>
                <Field label={t.weighbridge.driverName}>
                  <input
                    required
                    value={driverName}
                    onChange={(e) => chooseDriver(e.target.value)}
                    className="field w-full"
                    list="drivers"
                  />
                  <datalist id="drivers">{knownDrivers.map((n) => <option key={n} value={n} />)}</datalist>
                </Field>
                <Field label={t.weighbridge.driverTazkira}>
                  <input
                    value={driverTazkira}
                    onChange={(e) => setDriverTazkira(normalizeNumericInput(e.target.value))}
                    className="field w-full mono"
                    placeholder={t.weighbridge.driverTazkiraPlaceholder}
                  />
                </Field>
              </div>

              {/* 1-Click Recent Plates & Buyers */}
              {knownPlates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span style={{ color: "var(--text-muted)" }}>{ux.wizard.recentPlates}</span>
                  {knownPlates.slice(0, 5).map((p) => (
                    <button key={p} type="button" onClick={() => pickPlate(p)} className={`chip mono ${truckPlate === p ? "active" : ""}`}>
                      {p}
                    </button>
                  ))}
                </div>
              )}
              {knownBuyers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span style={{ color: "var(--text-muted)" }}>{ux.wizard.recentBuyers}</span>
                  {knownBuyers.slice(0, 5).map((b) => (
                    <button key={b} type="button" onClick={() => chooseBuyer(b)} className={`chip ${counterpartyName === b ? "active" : ""}`}>
                      {b}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Salt & Weight */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t.weighbridge.saltGrade}>
                  <select value={saltGrade} onChange={(e) => setSaltGrade(e.target.value as SaltGrade)} className="field w-full">
                    {Object.entries(t.grades).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
                  </select>
                </Field>
                <Field label={t.weighbridge.destination}>
                  <select value={destinationType} onChange={(e) => setDestinationType(e.target.value as DestinationType)} className="field w-full">
                    {Object.entries(t.destinations).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <Field label={t.weighbridge.grossKg}>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    placeholder="37000"
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(normalizeNumericInput(e.target.value))}
                    className="field w-full mono text-base font-semibold"
                  />
                </Field>
                <Field label={t.weighbridge.tareKg}>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    placeholder="12000"
                    value={tareWeightKg}
                    onChange={(e) => setTareWeightKg(normalizeNumericInput(e.target.value))}
                    className="field w-full mono text-base font-semibold"
                  />
                </Field>
                <div
                  className="surface p-3.5 text-center"
                  style={{
                    background: canProceedStep2 ? "var(--green-subtle)" : "var(--bg-elevated)",
                    borderColor: canProceedStep2 ? "color-mix(in srgb, var(--green) 40%, transparent)" : "var(--border-hair)",
                  }}
                >
                  <div className="text-[11px] font-medium" style={{ color: canProceedStep2 ? "var(--green)" : "var(--text-muted)" }}>
                    {t.weighbridge.netKg}
                  </div>
                  <div className="mono font-semibold text-base mt-0.5" style={{ color: canProceedStep2 ? "var(--green)" : "var(--text-primary)" }}>
                    {formatNumber(netKg, 0)} {t.common.kg} ({(netKg / 1000).toFixed(2)} {t.common.mt})
                  </div>
                </div>
              </div>

              {grossWeightKg && tareWeightKg && !canProceedStep2 && (
                <p className="text-xs font-medium" style={{ color: "var(--rose)" }}>
                  {ux.wizard.grossMustExceedTare}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={captureLiveKantaScale} className="btn text-xs">
                  <Scale className="h-3.5 w-3.5" style={{ color: "var(--green)" }} /> {t.weighbridge.captureScaleWeight}
                </button>
                {scaleStatus && <span className="mono text-[11px]" style={{ color: "var(--green)" }}>{scaleStatus}</span>}
              </div>
            </div>
          )}

          {/* STEP 3: Price & Issue */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Compact Summary Strip */}
              <div className="flex flex-wrap items-center gap-3 text-xs p-3 rounded-lg" style={{ background: "var(--bg-elevated)" }}>
                <span className="mono font-semibold">{truckPlate}</span>
                <span aria-hidden="true">·</span>
                <span>{counterpartyName}</span>
                <span aria-hidden="true">·</span>
                <span>{t.grades[saltGrade]}</span>
                <span aria-hidden="true">·</span>
                <span className="mono font-semibold" style={{ color: "var(--green)" }}>
                  {(netKg / 1000).toFixed(2)} {t.common.mt}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <Field label={t.weighbridge.unitPriceAfn}>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder={String(liveQuote.finalUnitPriceAfn)}
                    value={unitPriceAfnPerMt}
                    onChange={(e) => setUnitPriceAfnPerMt(normalizeNumericInput(e.target.value))}
                    className="field w-full mono text-base font-semibold"
                  />
                </Field>
                <div
                  className="surface p-3.5 flex items-center justify-between gap-3"
                  style={{ background: "var(--accent-subtle)", borderColor: "color-mix(in srgb, var(--accent) 35%, transparent)" }}
                >
                  <div>
                    <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{t.weighbridge.ticketTotal}</div>
                    <div className="mono font-semibold text-lg" style={{ color: "var(--accent)" }}>
                      {formatCurrency(slipTotal, currency, usdToAfn)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUnitPriceAfnPerMt(String(liveQuote.finalUnitPriceAfn))}
                    className="btn py-1.5 px-2.5 text-xs shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                    {ux.wizard.useSuggested} ({liveQuote.finalUnitPriceAfn.toLocaleString()})
                  </button>
                </div>
              </div>

              {/* Payment Method Quick Buttons */}
              <div className="space-y-1.5">
                <span className="field-label">{t.weighbridge.paymentMethod}</span>
                <div className="flex flex-wrap gap-2">
                  {([
                    { value: "" as const, label: t.weighbridge.unpaid },
                    { value: "CASH" as const, label: t.common.cash },
                    { value: "HAWALA" as const, label: t.common.hawala },
                    { value: "BANK_TRANSFER" as const, label: t.common.bankTransfer },
                  ]).map((pm) => (
                    <button
                      key={pm.value || "UNPAID"}
                      type="button"
                      onClick={() => setPaymentMethod(pm.value)}
                      className={`chip py-1.5 px-3 ${paymentMethod === pm.value ? "active" : ""}`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === "HAWALA" && (
                <Field label={t.weighbridge.hawalaRef}>
                  <input value={hawalaRef} onChange={(e) => setHawalaRef(e.target.value)} className="field w-full mono" placeholder={t.weighbridge.hawalaCodePlaceholder} />
                </Field>
              )}

              {/* Optional / Advanced Fields (Collapsed by default so beginners stay focused) */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="btn btn-ghost py-1 px-2 text-xs"
                >
                  {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showAdvanced ? ux.wizard.hideOptionalDetails : ux.wizard.optionalDetails}
                </button>
                {showAdvanced && (
                  <div className="mt-3 space-y-4 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <Field label={t.weighbridge.scaleSerial}><input value={scaleSerial} onChange={(e) => setScaleSerial(normalizePlateInput(e.target.value))} className="field w-full mono" placeholder={t.weighbridge.scaleSerialPlaceholder} maxLength={32} /></Field>
                      <Field label={t.weighbridge.weighTime}><input type="datetime-local" required value={weighAt} onChange={(e) => setWeighAt(e.target.value)} className="field w-full" /></Field>
                      <Field label={t.weighbridge.zone}><select value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} className="field w-full">{zones.length === 0 ? <option value="GHR-PIT-01">GHR-PIT-01</option> : null}{zones.map((z) => <option key={z.code} value={z.code}>{z.code} — {lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn}</option>)}</select></Field>
                      <Field label={t.weighbridge.destinationDetail}><input value={destinationDetail} onChange={(e) => setDestinationDetail(e.target.value)} className="field w-full" /></Field>
                    </div>
                    <div className="terminal p-4 mono text-xs space-y-2">
                      <div>
                        {formatTranslationTemplate(t.weighbridge.pricingBreakdown, {
                          extraction: liveQuote.extractionAfn,
                          processing: liveQuote.processingIodineAfn,
                          bags: liveQuote.packagingAfn,
                          royalty: liveQuote.mompRoyaltyAfn,
                          freight: liveQuote.transportAfn,
                        })}{" "}
                        <span className="font-semibold" style={{ color: "var(--amber)" }}>
                          {formatTranslationTemplate(t.weighbridge.landedCost, { landed: liveQuote.landedCostPerMtAfn })}
                        </span>
                      </div>
                      <div style={{ color: "var(--green)" }}>
                        {formatTranslationTemplate(t.weighbridge.suggestedPrice, {
                          source: liveQuote.pricingSource,
                          priceAfn: liveQuote.finalUnitPriceAfn.toLocaleString(),
                          priceUsd: liveQuote.finalUnitPriceUsd,
                          profit: formatCurrency(liveQuote.estimatedProfitAfn, currency, usdToAfn),
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <label className="text-[11px] flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                          {t.weighbridge.marginPercent}
                          <input type="number" min={0} max={100} value={targetMarginPct} onChange={(e) => setTargetMarginPct(Number(normalizeNumericInput(e.target.value)))} className="field w-16 py-1 px-2 text-xs mono" />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (step === 1) setShowForm(false);
                else setStep((prev) => (prev === 3 ? 2 : 1));
              }}
              className="btn btn-ghost"
            >
              {step > 1 && <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />}
              {step === 1 ? t.weighbridge.close : ux.wizard.back}
            </button>

            {step < 3 ? (
              <button
                type="button"
                disabled={(step === 1 && !canProceedStep1) || (step === 2 && !canProceedStep2)}
                onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
                className="btn btn-primary"
              >
                <span>{ux.wizard.next}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            ) : (
              <button type="submit" disabled={submitting} className="btn btn-primary">
                <Check className="h-3.5 w-3.5" />
                {t.weighbridge.issueTicket}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Tickets Table */}
      <div className="surface overflow-hidden print-hide-when-waybill-open">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print" style={{ borderBottom: "1px solid var(--border-hair)" }}>
          <div className="flex flex-wrap items-center gap-1">
            {(["ALL", "ACTIVE", "VOID_PENDING", "VOIDED"] as const).map((st) => (
              <button type="button" key={st} onClick={() => setStatusFilter(st)} className={`chip ${statusFilter === st ? "active" : ""}`}>
                {st === "ALL" ? t.weighbridge.allTickets : st === "ACTIVE" ? t.common.active : st === "VOID_PENDING" ? t.common.voidPending : t.common.voided}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <DataTable key={perms.canViewFinancials ? "finance" : "operations"} tableId="weighbridge-tickets" name={t.nav.weighbridge} numericColumns={perms.canViewFinancials ? [5, 6] : [5]} actionColumns={[perms.canViewFinancials ? 8 : 7]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t.weighbridge.ticketNo}</th>
                <th>{t.weighbridge.truckPlate}</th>
                <th>{t.weighbridge.counterparty}</th>
                <th>{t.weighbridge.saltGrade}</th>
                <th>{t.weighbridge.destination}</th>
                <th className="text-end">{t.weighbridge.netKg}</th>
                {perms.canViewFinancials && <th className="text-end">{t.weighbridge.value}</th>}
                <th>{t.weighbridge.status}</th>
                <th className="text-end">{t.weighbridge.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.map((tk) => {
                const valueAfn = (tk.netWeightKg / 1000) * tk.unitPriceAfnPerMt;
                return (
                  <tr key={tk.id}>
                    <td>
                      <div className="mono font-medium">{tk.ticketNumber}</div>
                      <span className={tk.syncState === "SYNCED" ? "status-dot green text-[10.5px]" : "status-dot amber text-[10.5px]"}>{tk.syncState === "SYNCED" ? t.common.synced : t.common.pending}</span>
                    </td>
                    <td><div className="mono font-medium">{tk.truckPlate}</div><div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{tk.driverName}</div></td>
                    <td className="max-w-[180px] truncate">{tk.counterpartyName}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{t.grades[tk.saltGrade]}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{t.destinations[tk.destinationType]}</td>
                    <td className="text-end mono font-semibold">{formatNumber(tk.netWeightKg, 0)} {t.common.kg}</td>
                    {perms.canViewFinancials && <td className="text-end mono">{formatCurrency(valueAfn, currency, tk.lockedUsdToAfn)}</td>}
                    <td><StatusBadge status={tk.status} t={t} /></td>
                    <td className="text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => setSelectedWaybill(tk)} className="btn py-1 px-2 text-xs"><QrCode className="h-3.5 w-3.5" /> {t.weighbridge.viewWaybill}</button>
                        {tk.status === "ACTIVE" && perms.canRequestVoidTicket && (
                          <button type="button" onClick={() => handleVoidClick(tk, "REQUEST")} className="btn py-1 px-2 text-xs" style={{ color: "var(--amber)" }}>
                            {t.weighbridge.requestVoid}
                          </button>
                        )}
                        {tk.status === "VOID_PENDING" && perms.canApproveVoidTicket && (
                          <button type="button" onClick={() => handleVoidClick(tk, "APPROVE")} className="btn btn-danger py-1 px-2 text-xs">
                            {t.weighbridge.approveVoid}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Void Request Accessible Dialog */}
      {voidDraft && (
        <Dialog label={t.weighbridge.requestVoid} onClose={() => setVoidDraft(null)} busy={voidSubmitting}>
          <form onSubmit={submitVoidRequest} className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" style={{ color: "var(--amber)" }} />
                <h3 className="text-sm font-semibold">{t.weighbridge.requestVoid}</h3>
              </div>
              <button type="button" onClick={() => setVoidDraft(null)} disabled={voidSubmitting} className="btn btn-ghost btn-icon" aria-label={t.weighbridge.close}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="code-tag">{voidDraft.ticket.ticketNumber}</span>
              <span style={{ color: "var(--text-secondary)" }}>{voidDraft.ticket.truckPlate} · {voidDraft.ticket.counterpartyName}</span>
            </div>
            <label className="block space-y-1.5">
              <span className="field-label">{t.weighbridge.voidReasonPrompt}</span>
              <textarea
                required
                rows={3}
                value={voidDraft.reason}
                onChange={(e) => setVoidDraft({ ...voidDraft, reason: e.target.value })}
                className="field w-full resize-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <button type="button" onClick={() => setVoidDraft(null)} disabled={voidSubmitting} className="btn btn-ghost">
                {t.weighbridge.close}
              </button>
              <button type="submit" disabled={voidSubmitting || !voidDraft.reason.trim()} className="btn btn-danger">
                {t.weighbridge.requestVoid}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {/* Waybill Drawer (A5 Thermal & 80mm Printable Ticket) */}
      {selectedWaybill && (
        <div
          className="fixed inset-0 z-50 flex justify-end print-waybill-overlay"
          style={{ background: "rgba(6, 5, 4, 0.62)", backdropFilter: "blur(4px)" }}
          onMouseDown={() => setSelectedWaybill(null)}
        >
          <div
            className="surface drawer-panel print-ticket-a5 w-full max-w-md h-full rounded-none p-6 flex flex-col justify-between overflow-y-auto"
            style={{ boxShadow: "var(--shadow-xl)" }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3.5" style={{ borderBottom: "1px solid var(--border-hair)" }}>
                <div className="flex items-center gap-3">
                  <BrandLogo size={38} />
                  <div>
                    <h3 className="text-[15px] font-semibold">{t.weighbridge.waybillTitle}</h3>
                    <p className="mono text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>{selectedWaybill.ticketNumber} · {selectedWaybill.scaleDeviceId}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setSelectedWaybill(null)} className="btn btn-ghost btn-icon no-print" aria-label={t.weighbridge.close}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex justify-center p-4 rounded-xl bg-white" style={{ border: "1px solid var(--border-hair)" }}>
                <QRCodeSVG value={JSON.stringify({ tkt: selectedWaybill.ticketNumber, plate: selectedWaybill.truckPlate, netKg: selectedWaybill.netWeightKg, hash: selectedWaybill.qrPayloadHash })} size={140} />
              </div>
              <div className="terminal p-3 mono text-[11px] text-center break-all">
                {t.weighbridge.qrSealLabel}: {selectedWaybill.qrPayloadHash}
              </div>
              <div className="space-y-2.5 text-xs">
                <Row label={t.weighbridge.truckPlate} val={selectedWaybill.truckPlate} mono />
                <Row label={t.weighbridge.driverName} val={selectedWaybill.driverName} />
                <Row label={t.weighbridge.driverTazkira} val={selectedWaybill.driverTazkira} mono />
                <Row label={t.weighbridge.counterparty} val={selectedWaybill.counterpartyName} />
                <Row label={t.weighbridge.saltGrade} val={t.grades[selectedWaybill.saltGrade]} />
                <Row label={t.weighbridge.destination} val={t.destinations[selectedWaybill.destinationType]} />
              </div>
              <div className="grid grid-cols-3 gap-2 surface p-3.5 text-center" style={{ background: "var(--bg-elevated)" }}>
                <div>
                  <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{t.weighbridge.grossKg}</div>
                  <div className="mono font-semibold text-sm mt-0.5">{formatNumber(selectedWaybill.grossWeightKg, 0)}</div>
                </div>
                <div>
                  <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{t.weighbridge.tareKg}</div>
                  <div className="mono font-semibold text-sm mt-0.5">{formatNumber(selectedWaybill.tareWeightKg, 0)}</div>
                </div>
                <div>
                  <div className="text-[10.5px]" style={{ color: "var(--green)" }}>{t.weighbridge.netKg}</div>
                  <div className="mono font-semibold text-sm mt-0.5" style={{ color: "var(--green)" }}>{formatNumber(selectedWaybill.netWeightKg, 0)} {t.common.kg}</div>
                </div>
              </div>
            </div>
            <div className="space-y-2.5 pt-4 mt-4 no-print" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(formatWaybillWhatsAppText(selectedWaybill, lang));
                      onToast?.(ux.share.copied);
                    } catch {
                      // ignore clipboard errors
                    }
                  }}
                  className="btn flex-1 justify-center text-xs"
                >
                  <Copy className="h-3.5 w-3.5" /> {ux.share.copyText}
                </button>
                <a
                  href={buildWhatsAppUrl(formatWaybillWhatsAppText(selectedWaybill, lang))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn flex-1 justify-center text-xs"
                  style={{ color: "var(--green)" }}
                >
                  <MessageCircle className="h-3.5 w-3.5" /> {ux.share.whatsapp}
                </a>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setSelectedWaybill(null)} className="btn btn-ghost">{t.weighbridge.close}</button>
                <button type="button" onClick={() => window.print()} className="btn"><Printer className="h-3.5 w-3.5" /> {lang === "fa" ? "چاپ مستقیم (A5)" : lang === "ps" ? "مستقیم چاپ (A5)" : "Print A5 Ticket"}</button>
                <button type="button" onClick={() => printThermalWaybillPdf(selectedWaybill, lang)} className="btn btn-primary"><Printer className="h-3.5 w-3.5" /> {t.weighbridge.printThermalPdf}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Gate Ticket & QR Verifier Modal */}
      {showVerifier && (
        <GateVerifierDialog
          tickets={tickets}
          input={verifyInput}
          onChangeInput={setVerifyInput}
          onClose={() => setShowVerifier(false)}
          t={t}
          ux={ux}
        />
      )}
    </div>
  );
}

function GateVerifierDialog({
  tickets,
  input,
  onChangeInput,
  onClose,
  t,
  ux,
}: {
  tickets: WeighbridgeTicket[];
  input: string;
  onChangeInput: (v: string) => void;
  onClose: () => void;
  t: TranslationDict;
  ux: (typeof EASY_UX)["en"];
}) {
  const raw = input.trim();
  let parsedTicketNo = raw;
  let scannedHash: string | null = null;
  let scannedNetKg: number | null = null;

  if (raw.startsWith("{")) {
    try {
      const obj = JSON.parse(raw) as { tkt?: string; hash?: string; netKg?: number };
      if (obj.tkt) parsedTicketNo = String(obj.tkt).trim();
      if (obj.hash) scannedHash = String(obj.hash).trim();
      if (typeof obj.netKg === "number") scannedNetKg = obj.netKg;
    } catch {
      // treat as plain ticket string
    }
  }

  const matched = raw
    ? tickets.find(
        (tk) =>
          tk.ticketNumber.toLowerCase() === parsedTicketNo.toLowerCase() ||
          tk.qrPayloadHash.toLowerCase() === raw.toLowerCase()
      ) || null
    : null;

  const isTampered =
    Boolean(matched) &&
    ((scannedHash !== null && scannedHash !== matched!.qrPayloadHash) ||
      (scannedNetKg !== null && Math.round(scannedNetKg) !== Math.round(matched!.netWeightKg)));

  return (
    <Dialog label={ux.verifier.title} onClose={onClose}>
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" style={{ color: "var(--green)" }} />
              {ux.verifier.title}
            </h3>
            <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
              {ux.verifier.subtitle}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label={t.weighbridge.close}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          autoFocus
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder={ux.verifier.placeholder}
          className="field w-full mono text-xs"
        />

        {tickets.length > 0 && !raw && (
          <div className="space-y-1.5">
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>{ux.verifier.sampleHint}</p>
            <div className="flex flex-wrap gap-1.5">
              {tickets.slice(0, 4).map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() =>
                    onChangeInput(
                      JSON.stringify({
                        tkt: tk.ticketNumber,
                        plate: tk.truckPlate,
                        netKg: tk.netWeightKg,
                        hash: tk.qrPayloadHash,
                      })
                    )
                  }
                  className="chip mono text-[11px]"
                >
                  {tk.ticketNumber}
                </button>
              ))}
            </div>
          </div>
        )}

        {raw && !matched && (
          <div className="p-4 rounded-xl space-y-1" style={{ background: "var(--rose-subtle)", border: "1px solid color-mix(in srgb, var(--rose) 35%, transparent)" }}>
            <div className="text-xs font-semibold flex items-center gap-2" style={{ color: "var(--rose)" }}>
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {ux.verifier.notFoundTitle}
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{ux.verifier.notFoundDesc}</p>
          </div>
        )}

        {matched && (
          <div
            className="p-4 rounded-xl space-y-3"
            style={{
              background: isTampered || matched.status === "VOIDED"
                ? "var(--rose-subtle)"
                : matched.status === "VOID_PENDING"
                ? "var(--amber-subtle)"
                : "var(--green-subtle)",
              border: `1px solid color-mix(in srgb, ${
                isTampered || matched.status === "VOIDED"
                  ? "var(--rose)"
                  : matched.status === "VOID_PENDING"
                  ? "var(--amber)"
                  : "var(--green)"
              } 35%, transparent)`,
            }}
          >
            <div
              className="text-xs font-semibold flex items-center gap-2"
              style={{
                color: isTampered || matched.status === "VOIDED"
                  ? "var(--rose)"
                  : matched.status === "VOID_PENDING"
                  ? "var(--amber)"
                  : "var(--green)",
              }}
            >
              {isTampered || matched.status !== "ACTIVE" ? (
                <ShieldAlert className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>
                {isTampered
                  ? ux.verifier.tamperedTitle
                  : matched.status === "VOIDED"
                  ? ux.verifier.voidedTitle
                  : matched.status === "VOID_PENDING"
                  ? ux.verifier.voidPendingTitle
                  : ux.verifier.validTitle}
              </span>
            </div>
            {isTampered && (
              <p className="text-xs" style={{ color: "var(--rose)" }}>{ux.verifier.tamperedDesc}</p>
            )}
            <div className="space-y-1.5 text-xs">
              <Row label={t.weighbridge.ticketNo} val={matched.ticketNumber} mono />
              <Row label={t.weighbridge.truckPlate} val={matched.truckPlate} mono />
              <Row label={t.weighbridge.counterparty} val={matched.counterpartyName} />
              <Row label={t.weighbridge.saltGrade} val={t.grades[matched.saltGrade]} />
              <Row label={t.weighbridge.netKg} val={`${formatNumber(matched.netWeightKg, 0)} ${t.common.kg} (${(matched.netWeightKg / 1000).toFixed(2)} ${t.common.mt})`} mono />
            </div>
            <div className="mono text-[11px]" style={{ color: isTampered ? "var(--rose)" : "var(--green)" }}>
              {isTampered ? ux.verifier.sealMismatch : ux.verifier.sealMatched} · {matched.qrPayloadHash}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function uniqueValues(values: string[]) { return [...new Set(values.map((v) => v.trim()).filter(Boolean))].slice(0, 80); }
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1"><span className="field-label">{label}</span>{children}</label>;
}
function Row({ label, val, mono }: { label: string; val: string; mono?: boolean }) {
  return <div className="flex justify-between gap-3 pb-2" style={{ borderBottom: "1px solid var(--border-hair)" }}><span style={{ color: "var(--text-muted)" }}>{label}</span><span className={`font-medium text-end ${mono ? "mono" : ""}`}>{val}</span></div>;
}
function StatusBadge({ status, t }: { status: WeighbridgeTicket["status"]; t: TranslationDict }) {
  if (status === "ACTIVE") return <span className="status-dot green">{t.common.active}</span>;
  if (status === "VOID_PENDING") return <span className="status-dot amber">{t.common.voidPending}</span>;
  return <span className="status-dot rose">{t.common.voided}</span>;
}
