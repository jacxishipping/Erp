"use client";

import React, { useState } from "react";
import { AsyncForm, normalizeNumericInput } from "@/components/AsyncForm";
import { FormDialog } from "@/components/FormDialog";
import { DataTable } from "@/components/DataTable";
import { AdminInlineActions } from "@/components/AdminCrudContext";
import { Copy, Download, FileText, Landmark, Lock, MessageCircle, Plus, Printer, Wallet, X } from "lucide-react";
import { CurrencyCode, CustomerAccount, FinancialEntry, InvoiceRecord, LangCode, MompRoyaltyAssessment, TonnageContract, UserRole, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { EASY_UX } from "@/lib/easy-ux";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import {
  buildWhatsAppUrl,
  downloadBuyerStatementHtml,
  downloadInvoicePrintableHtml,
  downloadReceiptPrintableHtml,
  formatBuyerStatementText,
  formatInvoiceWhatsAppText,
  formatReceiptWhatsAppText,
} from "@/lib/export-reports";

interface FinanceSalesModuleProps {
  t: TranslationDict;
  t2: Phase2Dict;
  lang?: LangCode;
  currency: CurrencyCode;
  usdToAfn: number;
  role: UserRole;
  customers: CustomerAccount[];
  contracts?: TonnageContract[];
  invoices?: InvoiceRecord[];
  tickets?: WeighbridgeTicket[];
  financialLedger: FinancialEntry[];
  mompRoyalties: MompRoyaltyAssessment[];
  initialOpenForm?: boolean;
  onToast?: (msg: string) => void;
  onCreateEntry: (entry: Omit<FinancialEntry, "id" | "amountAfnEquiv" | "recordedAt"> & { billNumber?: string; royaltyId?: string; clientSyncId: string }) => Promise<void>;
  onUpdateRoyaltyStatus: (royaltyId: string, status: "FILED" | "PAID") => Promise<void>;
  onRecordInvoicePayment?: (invoiceId: string, paymentAfn: number) => Promise<void>;
  onCreditNote?: (invoiceId: string, amountAfn: number) => Promise<void>;
  onExportCsv: () => void;
}

export function FinanceSalesModule({
  t,
  t2,
  lang = "en",
  currency,
  usdToAfn,
  role,
  customers,
  contracts = [],
  invoices = [],
  tickets = [],
  financialLedger,
  mompRoyalties,
  initialOpenForm = false,
  onToast,
  onCreateEntry,
  onUpdateRoyaltyStatus,
  onRecordInvoicePayment,
  onCreditNote,
  onExportCsv,
}: FinanceSalesModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const [showForm, setShowForm] = useState(Boolean(initialOpenForm && perms.canManageFinance));
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerAccount | null>(null);
  const [entryType, setEntryType] = useState<FinancialEntry["entryType"]>("RECEIVABLE_PAYMENT");
  const [sourceId, setSourceId] = useState("");
  const [counterparty, setCounterparty] = useState(customers[0]?.companyName || "");
  const [entryCurrency, setEntryCurrency] = useState<CurrencyCode>("AFN");
  const [amount, setAmount] = useState<string>("");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER" | "HAWALA">("CASH");
  const [hawalaSarafName, setHawalaSarafName] = useState("Saraf Aria (Herat Chowk Gulha)");
  const [hawalaCode, setHawalaCode] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [activeSection, setActiveSection] = useState<"ledger" | "customers" | "contracts" | "royalties">("ledger");

  if (!perms.canViewFinancials) {
    return (
      <div className="surface p-10 text-center space-y-3 anim-enter">
        <div className="mx-auto h-12 w-12 rounded-full flex items-center justify-center" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold">{t2.finance.title}</h3>
        <p className="text-xs max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>{t2.finance.restricted}</p>
      </div>
    );
  }

  const matchedCustomer = customers.find((c) => c.companyName === counterparty);

  function fillBalance(c: CustomerAccount) {
    setCounterparty(c.companyName);
    if (c.outstandingAfn > 0) {
      if (entryCurrency === "USD") {
        setAmount(String(Math.round((c.outstandingAfn / Math.max(usdToAfn, 1)) * 100) / 100));
      } else {
        setAmount(String(Math.round(c.outstandingAfn)));
      }
    }
  }

  async function handleSubmit() {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;
    await onCreateEntry({
      entryType,
      counterparty: counterparty.trim(),
      currency: entryCurrency,
      amount: numericAmount,
      lockedUsdToAfn: usdToAfn,
      method,
      hawalaSarafName: method === "HAWALA" ? hawalaSarafName.trim() : undefined,
      hawalaCode: method === "HAWALA" ? hawalaCode.trim() : undefined,
      bankRef: method === "BANK_TRANSFER" ? bankRef.trim() : undefined,
      billNumber: entryType === "SUPPLIER_BILL" ? sourceId.trim() : undefined,
      royaltyId: entryType === "ROYALTY_PAYMENT" ? sourceId.trim() : undefined,
      clientSyncId: crypto.randomUUID(),
      recordedBy: t.roles[role],
    });
    setShowForm(false);
    setAmount("");
    setSourceId("");
    setHawalaCode("");
    setBankRef("");
  }

  return (
    <div className="space-y-6 anim-enter">
      <div className="page-header">
        <div>
          <h2 className="page-title">{t2.finance.title}</h2>
          <p className="page-subtitle">{t2.finance.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onClick={onExportCsv} className="btn"><Download className="h-3.5 w-3.5" /> {t2.exportCsv}</button>
          {perms.canManageFinance && (
            <button
              type="button"
              onClick={() => {
                setActiveSection("ledger");
                setShowForm((v) => !v);
              }}
              className="btn btn-primary"
            >
              <Plus className="h-3.5 w-3.5" /> {t2.finance.newPaymentBtn}
            </button>
          )}
        </div>
      </div>

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "ledger"}
          onClick={() => setActiveSection("ledger")}
          className={`tab-underline ${activeSection === "ledger" ? "active" : ""}`}
        >
          <span>{t2.finance.ledgerTitle}</span>
          <span className="tab-count">{financialLedger.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "customers"}
          onClick={() => setActiveSection("customers")}
          className={`tab-underline ${activeSection === "customers" ? "active" : ""}`}
        >
          <span>{t.nav.customers}</span>
          <span className="tab-count">{customers.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "contracts"}
          onClick={() => setActiveSection("contracts")}
          className={`tab-underline ${activeSection === "contracts" ? "active" : ""}`}
        >
          <span>{t2.finance.contractsTitle} &amp; {t2.finance.invoicesTitle}</span>
          <span className="tab-count">{contracts.length + invoices.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "royalties"}
          onClick={() => setActiveSection("royalties")}
          className={`tab-underline ${activeSection === "royalties" ? "active" : ""}`}
        >
          <span>{t2.finance.mompTitle}</span>
          <span className="tab-count">{mompRoyalties.length}</span>
        </button>
      </div>

      {/* Simple Guided Payment Form */}
      {showForm && perms.canManageFinance && (
        <FormDialog title={t2.finance.newPaymentBtn} closeLabel={t.weighbridge.close} onClose={() => setShowForm(false)}>
        <AsyncForm onSubmit={handleSubmit} className="surface p-5 sm:p-6 space-y-5 anim-enter" fieldsetClassName="async-fields space-y-5">
          {/* Step 1: Plain-language Type Buttons */}
          <div className="flex flex-wrap gap-2">
            {([
              { id: "RECEIVABLE_PAYMENT" as const, label: ux.wizard.typeCustomerPaid },
              { id: "SUPPLIER_BILL" as const, label: ux.wizard.typePaySupplier },
              { id: "ROYALTY_PAYMENT" as const, label: ux.wizard.typePayRoyalty },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setEntryType(item.id); setSourceId(""); }}
                className={`chip py-1.5 px-3 ${entryType === item.id ? "active" : ""}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {entryType !== "RECEIVABLE_PAYMENT" && (
            <Field label={entryType === "SUPPLIER_BILL" ? "Supplier bill number" : "Royalty period"}>
              {entryType === "ROYALTY_PAYMENT" ? (
                <select required value={sourceId} onChange={(event) => setSourceId(event.target.value)} className="field w-full">
                  <option value="">Select royalty assessment</option>
                  {mompRoyalties.filter((item) => item.status !== "PAID").map((item) => <option key={item.id} value={item.periodLabel}>{item.periodLabel}</option>)}
                </select>
              ) : (
                <input required value={sourceId} onChange={(event) => setSourceId(event.target.value)} className="field w-full" placeholder="AP-2026-0001" />
              )}
            </Field>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label={t2.finance.counterparty}>
              <input
                required
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                list="finance-customers"
                placeholder={ux.wizard.whoPaid}
                className="field w-full"
              />
              <datalist id="finance-customers">
                {customers.map((c) => <option key={c.id} value={c.companyName} />)}
              </datalist>
            </Field>

            <div className="space-y-1.5">
              <span className="field-label">
                <span>{t2.finance.amount}</span>
                <span className="field-req" aria-hidden="true">*</span>
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(normalizeNumericInput(e.target.value))}
                  className="field w-full mono text-base font-semibold"
                />
                <div className="inline-flex p-0.5 rounded-lg gap-0.5 shrink-0" style={{ background: "var(--bg-elevated)" }}>
                  <button type="button" onClick={() => setEntryCurrency("AFN")} className={`chip py-1 px-2 ${entryCurrency === "AFN" ? "active" : ""}`}>AFN</button>
                  <button type="button" onClick={() => setEntryCurrency("USD")} className={`chip py-1 px-2 ${entryCurrency === "USD" ? "active" : ""}`}>USD</button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                {(entryCurrency === "AFN" ? [10000, 25000, 50000, 100000] : [200, 500, 1000, 2500]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className={`chip py-0.5 px-2 mono ${amount === String(preset) ? "active" : ""}`}
                  >
                    {preset.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
              {matchedCustomer && matchedCustomer.outstandingAfn > 0 && (
                <button
                  type="button"
                  onClick={() => fillBalance(matchedCustomer)}
                  className="btn btn-ghost py-0.5 px-1.5 text-[11px]"
                  style={{ color: "var(--accent)" }}
                >
                  {ux.wizard.fillFullBalance} ({formatCurrency(matchedCustomer.outstandingAfn, entryCurrency, usdToAfn)})
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="field-label">{t2.finance.method}</span>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: "CASH" as const, label: t.common.cash },
                  { id: "HAWALA" as const, label: t.common.hawala },
                  { id: "BANK_TRANSFER" as const, label: t.common.bankTransfer },
                ]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`chip py-1.5 px-3 ${method === m.id ? "active" : ""}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {method === "HAWALA" && (
              <>
                <Field label={t2.finance.sarafName}><input required value={hawalaSarafName} onChange={(e) => setHawalaSarafName(e.target.value)} className="field w-full" /></Field>
                <Field label={t2.finance.hawalaCode}><input required value={hawalaCode} onChange={(e) => setHawalaCode(e.target.value)} className="field w-full mono" placeholder={t2.finance.hawalaCodePlaceholder} /></Field>
              </>
            )}
            {method === "BANK_TRANSFER" && (
              <Field label={t2.finance.bankReference}><input required value={bankRef} onChange={(e) => setBankRef(e.target.value)} className="field w-full mono" placeholder={t2.finance.bankReferencePlaceholder} /></Field>
            )}
          </div>

          {/* 1-Click Customer Balance Chips */}
          {entryType === "RECEIVABLE_PAYMENT" && customers.some((c) => c.outstandingAfn > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span style={{ color: "var(--text-muted)" }}>{ux.wizard.balanceOwed}:</span>
              {customers.filter((c) => c.outstandingAfn > 0).slice(0, 5).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => fillBalance(c)}
                  className={`chip ${counterparty === c.companyName ? "active" : ""}`}
                >
                  {c.companyName} ({formatCurrency(c.outstandingAfn, currency, usdToAfn)})
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">{t.weighbridge.close}</button>
            <button type="submit" className="btn btn-primary">{t2.finance.recordPayment}</button>
          </div>
        </AsyncForm>
        </FormDialog>
      )}

      {/* Tab Panel: Customer Cards */}
      <div className={activeSection === "customers" ? "grid grid-cols-1 md:grid-cols-3 gap-4 anim-enter" : "hidden print-tab-panel grid grid-cols-1 md:grid-cols-3 gap-4"} hidden={activeSection !== "customers"}>
        {customers.map((c) => {
          const hasLimit = Number(c.creditLimitAfn) > 0;
          const pct = hasLimit ? Math.min(100, Math.round((c.outstandingAfn / c.creditLimitAfn) * 100)) : 0;
          return (
            <div key={c.id} className="surface surface-lift p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="code-tag">{c.code}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium" style={{ color: "var(--accent)" }}>{t2.finance.customerTypes[c.customerType]}</span>
                  <AdminInlineActions entity="customers" record={c as unknown as Record<string, unknown>} />
                </div>
              </div>
              <h4 className="text-sm font-semibold">{c.companyName}</h4>
              <div className="flex justify-between gap-2 text-xs tnum" style={{ color: "var(--text-secondary)" }}>
                <span>{t2.finance.outstanding}: <strong className="mono" style={{ color: "var(--text-primary)" }}>{formatCurrency(c.outstandingAfn, currency, usdToAfn)}</strong></span>
                {hasLimit && <span className="mono font-medium">{pct}%</span>}
              </div>
              {hasLimit && (
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${pct}%`, background: pct >= 85 ? "var(--rose)" : "var(--accent)" }} />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] mono" style={{ color: "var(--text-muted)" }}>{t2.finance.creditLimit}: {hasLimit ? formatCurrency(c.creditLimitAfn, currency, usdToAfn) : "—"}</p>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(c)}
                  className="btn py-1 px-2.5 text-[11px]"
                >
                  <FileText className="h-3 w-3" style={{ color: "var(--accent)" }} />
                  {ux.statement.viewStatement}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tab Panel: Financial Ledger */}
      <div className={activeSection === "ledger" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "ledger"}>
        <div className="table-header-icon"><Wallet className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} /><span>{t2.finance.ledgerTitle}</span></div>
        <div className="table-wrap">
          <DataTable tableId="financial-ledger" name={t2.finance.ledgerTitle} numericColumns={[4]} className="w-full text-start text-xs">
            <thead>
              <tr><th>{t2.finance.entryType}</th><th>{t2.finance.counterparty}</th><th>{t2.finance.method}</th><th>{t2.finance.reference}</th><th className="text-end">{t2.finance.amount}</th></tr>
            </thead>
            <tbody>
              {financialLedger.map((f) => (
                <tr key={f.id}>
                  <td className="mono font-semibold">{t2.finance.entryTypes[f.entryType]}</td>
                  <td className="font-medium">{f.counterparty}</td>
                  <td style={{ color: "var(--text-secondary)" }}>{paymentMethodLabel(f.method, t)}</td>
                  <td className="mono" style={{ color: "var(--text-muted)" }}>{f.hawalaCode ? `${f.hawalaSarafName} (${f.hawalaCode})` : f.bankRef || t2.finance.cashDeskFallback}</td>
                  <td className="text-end mono font-semibold">
                    {formatCurrency(f.amountAfnEquiv, currency, f.lockedUsdToAfn)}
                    <span className="block text-[10px] font-normal" style={{ color: "var(--text-muted)" }}>({f.amount} {f.currency} @ {f.lockedUsdToAfn})</span>
                    <div className="inline-flex items-center gap-1 mt-1 font-sans">
                      <button
                        type="button"
                        onClick={() => downloadReceiptPrintableHtml(f, currency, f.lockedUsdToAfn, lang)}
                        className="btn btn-ghost py-0.5 px-1.5 text-[10.5px]"
                        title={ux.share.receipt}
                      >
                        <Printer className="h-3 w-3" /> {ux.share.receipt}
                      </button>
                      <a
                        href={buildWhatsAppUrl(formatReceiptWhatsAppText(f, currency, f.lockedUsdToAfn, lang))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost py-0.5 px-1.5 text-[10.5px]"
                        style={{ color: "var(--green)" }}
                        title={ux.share.whatsapp}
                      >
                        <MessageCircle className="h-3 w-3" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: MoMP Royalty */}
      <div className={activeSection === "royalties" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "royalties"}>
        <div className="table-header-icon"><Landmark className="h-3.5 w-3.5" style={{ color: "var(--amber)" }} /><span>{t2.finance.mompTitle}</span></div>
        <div className="table-wrap">
          <DataTable tableId="royalty-assessments" name={t2.finance.mompTitle} numericColumns={[1, 2, 4]} actionColumns={[5]} className="w-full text-start text-xs">
            <thead>
              <tr><th>{t2.finance.period}</th><th className="text-end">{t2.finance.extractedMt}</th><th className="text-end">{t2.finance.exportedMt}</th><th>{t2.finance.borderRef}</th><th className="text-end">{t2.finance.royaltyDue}</th><th className="text-end">{t.weighbridge.actions}</th></tr>
            </thead>
            <tbody>
              {mompRoyalties.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.periodLabel}</td>
                  <td className="text-end mono">{formatNumber(r.extractedMt, 1)}</td>
                  <td className="text-end mono">{formatNumber(r.exportedMt, 1)}</td>
                  <td className="mono" style={{ color: "var(--text-muted)" }}>{r.customsBorderRef}</td>
                  <td className="text-end mono font-semibold">{formatCurrency(r.totalRoyaltyAfn, currency, usdToAfn)}</td>
                  <td className="text-end">
                    {r.status === "PENDING" && perms.canManageFinance ? (
                      <button type="button" onClick={() => onUpdateRoyaltyStatus(r.id, "FILED")} className="btn py-1 px-2.5 text-xs" style={{ color: "var(--amber)" }}>{t2.finance.markFiled}</button>
                    ) : r.status === "FILED" && perms.canManageFinance ? (
                      <button type="button" onClick={() => onUpdateRoyaltyStatus(r.id, "PAID")} className="btn btn-success py-1 px-2.5 text-xs">{t2.finance.markPaid}</button>
                    ) : (
                      <span className="status-dot green">{t2.finance.statuses[r.status]}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: Contracts & Invoices */}
      <div className={activeSection === "contracts" ? "grid grid-cols-1 lg:grid-cols-2 gap-5 anim-enter" : "hidden print-tab-panel grid grid-cols-1 lg:grid-cols-2 gap-5"} hidden={activeSection !== "contracts"}>
        <div className="surface p-5 space-y-3.5">
          <h3 className="section-heading">{t2.finance.contractsTitle}</h3>
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {contracts.map((c) => {
              const pct = c.contractedMt > 0 ? Math.min(100, Math.round((c.deliveredMt / c.contractedMt) * 100)) : 0;
              return (
                <div key={c.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{c.customerName}</span>
                    <div className="flex items-center gap-2">
                      <span className="code-tag">{c.contractCode}</span>
                      <AdminInlineActions entity="contracts" record={c as unknown as Record<string, unknown>} />
                    </div>
                  </div>
                  <div className="flex justify-between gap-2 text-[11px] mono" style={{ color: "var(--text-muted)" }}>
                    <span>{c.deliveredMt} / {c.contractedMt} {t.common.mt} ({t.grades[c.saltGrade]})</span>
                    <span>{formatCurrency(c.tierPriceAfnPerMt, currency, usdToAfn)}/{t.common.mt}</span>
                  </div>
                  <div className="progress-bar"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
            {contracts.length === 0 ? <p className="empty-state">{t2.parity.common.noRecordsYet}</p> : null}
          </div>
        </div>
        <div className="surface p-5 space-y-3.5">
          <h3 className="section-heading">{t2.finance.invoicesTitle}</h3>
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {invoices.map((inv) => {
              const remaining = Math.max(0, inv.totalAfn - inv.paidAfn);
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs">
                  <div className="space-y-0.5">
                    <div className="mono font-semibold">{inv.invoiceNumber} <span className="font-normal" style={{ color: "var(--text-muted)" }}>({inv.ticketNumber})</span></div>
                    <div style={{ color: "var(--text-secondary)" }}>{inv.customerName} · {inv.quantityMt} {t.common.mt}</div>
                    <div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{formatTranslationTemplate(t2.finance.invoicePaidAmount, {
                      paid: formatCurrency(inv.paidAfn, currency, inv.lockedUsdToAfn),
                      total: formatCurrency(inv.totalAfn, currency, inv.lockedUsdToAfn),
                    })}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={inv.status === "PAID" ? "status-dot green" : "status-dot amber"}>{t2.finance.statuses[inv.status]}</span>
                    <button
                      type="button"
                      onClick={() => downloadInvoicePrintableHtml(inv, currency, inv.lockedUsdToAfn, lang)}
                      className="btn py-1 px-2 text-[11px]"
                      title={ux.share.invoiceDoc}
                    >
                      <Printer className="h-3 w-3" />
                    </button>
                    <a
                      href={buildWhatsAppUrl(formatInvoiceWhatsAppText(inv, currency, inv.lockedUsdToAfn, lang))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn py-1 px-2 text-[11px]"
                      style={{ color: "var(--green)" }}
                      title={ux.share.whatsapp}
                    >
                      <MessageCircle className="h-3 w-3" />
                    </a>
                    {remaining > 0 && perms.canManageFinance && onRecordInvoicePayment && (
                      <button type="button" onClick={() => onRecordInvoicePayment(inv.id, remaining)} className="btn btn-primary py-1 px-2.5 text-[11px]">
                        {t2.finance.settleBalance}
                      </button>
                    )}
                    {perms.canManageFinance && onCreditNote && (
                      <button
                        type="button"
                        onClick={() => onCreditNote(inv.invoiceNumber, inv.status === "PAID" ? inv.totalAfn : remaining)}
                        className="btn py-1 px-2.5 text-[11px]"
                      >
                        {t2.parity.sales.creditNote}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {invoices.length === 0 ? <p className="empty-state">{t2.parity.common.noRecordsYet}</p> : null}
          </div>
        </div>
      </div>

      {/* Buyer Statement Slide-Over Drawer */}
      {selectedCustomer && (
        <BuyerStatementDrawer
          customer={selectedCustomer}
          tickets={tickets.filter((tk) => tk.counterpartyName === selectedCustomer.companyName)}
          invoices={invoices.filter((inv) => inv.customerName === selectedCustomer.companyName)}
          payments={financialLedger.filter((f) => f.counterparty === selectedCustomer.companyName)}
          currency={currency}
          usdToAfn={usdToAfn}
          lang={lang}
          t={t}
          t2={t2}
          ux={ux}
          onToast={onToast}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </div>
  );
}

function BuyerStatementDrawer({
  customer,
  tickets,
  invoices,
  payments,
  currency,
  usdToAfn,
  lang,
  t,
  t2,
  ux,
  onToast,
  onClose,
}: {
  customer: CustomerAccount;
  tickets: WeighbridgeTicket[];
  invoices: InvoiceRecord[];
  payments: FinancialEntry[];
  currency: CurrencyCode;
  usdToAfn: number;
  lang: LangCode;
  t: TranslationDict;
  t2: Phase2Dict;
  ux: (typeof EASY_UX)["en"];
  onToast?: (msg: string) => void;
  onClose: () => void;
}) {
  const totalMt = tickets.reduce((s, tk) => s + tk.netWeightKg / 1000, 0);
  const totalBilled = invoices.reduce((s, inv) => s + inv.totalAfn, 0);
  const totalPaid = payments.filter((payment) => payment.entryType === "RECEIVABLE_PAYMENT").reduce((s, p) => s + p.amountAfnEquiv, 0);
  const shareText = formatBuyerStatementText({
    customer,
    tickets,
    invoices,
    payments,
    currency,
    usdToAfn,
    lang,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ background: "rgba(6, 5, 4, 0.62)", backdropFilter: "blur(4px)" }}
      onMouseDown={onClose}
    >
      <div
        className="surface drawer-panel w-full max-w-lg h-full rounded-none p-6 flex flex-col justify-between overflow-y-auto"
        style={{ boxShadow: "var(--shadow-xl)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3 pb-3.5" style={{ borderBottom: "1px solid var(--border-hair)" }}>
            <div>
              <span className="code-tag">{customer.code}</span>
              <h3 className="text-base font-semibold mt-1.5">{customer.companyName}</h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {ux.statement.title} {customer.phone ? `· ${customer.phone}` : ""}
              </p>
            </div>
            <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label={t.weighbridge.close}>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg" style={{ background: "var(--bg-elevated)" }}>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{ux.statement.loadsCount}</div>
              <div className="mono font-semibold text-sm mt-0.5">{tickets.length} ({formatNumber(totalMt, 2)} {t.common.mt})</div>
            </div>
            <div className="p-3 rounded-lg" style={{ background: "var(--bg-elevated)" }}>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{ux.statement.totalBilled}</div>
              <div className="mono font-semibold text-sm mt-0.5">{formatCurrency(totalBilled, currency, usdToAfn)}</div>
            </div>
            <div className="p-3 rounded-lg" style={{ background: "var(--green-subtle)" }}>
              <div className="text-[11px]" style={{ color: "var(--green)" }}>{ux.statement.totalPaid}</div>
              <div className="mono font-semibold text-sm mt-0.5" style={{ color: "var(--green)" }}>{formatCurrency(totalPaid, currency, usdToAfn)}</div>
            </div>
            <div className="p-3 rounded-lg" style={{ background: "var(--accent-subtle)" }}>
              <div className="text-[11px]" style={{ color: "var(--accent)" }}>{ux.statement.remainingBalance}</div>
              <div className="mono font-semibold text-sm mt-0.5" style={{ color: "var(--accent)" }}>{formatCurrency(customer.outstandingAfn, currency, usdToAfn)}</div>
            </div>
          </div>

          {/* Loads */}
          <div className="space-y-2">
            <h4 className="section-heading">{ux.statement.recentLoads}</h4>
            {tickets.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>{ux.statement.noLoads}</p>
            ) : (
              <div className="divide-y rounded-lg px-3" style={{ background: "var(--bg-elevated)", borderColor: "var(--border-hair)" }}>
                {tickets.slice(0, 8).map((tk) => (
                  <div key={tk.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="mono font-semibold">{tk.ticketNumber}</span>
                      <span className="ms-2" style={{ color: "var(--text-secondary)" }}>{tk.truckPlate}</span>
                    </div>
                    <span className="mono font-semibold" style={{ color: "var(--green)" }}>
                      {(tk.netWeightKg / 1000).toFixed(2)} {t.common.mt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Invoices */}
          <div className="space-y-2">
            <h4 className="section-heading">{ux.statement.invoicesList}</h4>
            {invoices.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>{ux.statement.noInvoices}</p>
            ) : (
              <div className="divide-y rounded-lg px-3" style={{ background: "var(--bg-elevated)", borderColor: "var(--border-hair)" }}>
                {invoices.map((inv) => (
                  <div key={inv.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="mono font-semibold">{inv.invoiceNumber}</div>
                      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t2.finance.statuses[inv.status]}</div>
                    </div>
                    <span className="mono font-semibold">{formatCurrency(inv.totalAfn, currency, inv.lockedUsdToAfn)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payments */}
          <div className="space-y-2">
            <h4 className="section-heading">{ux.statement.paymentsList}</h4>
            {payments.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>{ux.statement.noPayments}</p>
            ) : (
              <div className="divide-y rounded-lg px-3" style={{ background: "var(--bg-elevated)", borderColor: "var(--border-hair)" }}>
                {payments.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium">{paymentMethodLabel(p.method, t)}</div>
                      <div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{p.recordedAt.slice(0, 10)} {p.hawalaCode ? `· ${p.hawalaCode}` : ""}</div>
                    </div>
                    <span className="mono font-semibold" style={{ color: "var(--green)" }}>{formatCurrency(p.amountAfnEquiv, currency, p.lockedUsdToAfn)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2.5 pt-4 mt-4" style={{ borderTop: "1px solid var(--border-hair)" }}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareText);
                  onToast?.(ux.share.copied);
                } catch {
                  // ignore
                }
              }}
              className="btn flex-1 justify-center text-xs"
            >
              <Copy className="h-3.5 w-3.5" /> {ux.share.copyText}
            </button>
            <a
              href={buildWhatsAppUrl(shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn flex-1 justify-center text-xs"
              style={{ color: "var(--green)" }}
            >
              <MessageCircle className="h-3.5 w-3.5" /> {ux.share.whatsapp}
            </a>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost">{t.weighbridge.close}</button>
            <button
              type="button"
              onClick={() => downloadBuyerStatementHtml({ customer, tickets, invoices, payments, currency, usdToAfn, lang })}
              className="btn btn-primary text-xs"
            >
              <Download className="h-3.5 w-3.5" /> {ux.share.statementDoc}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="field-label">{label}</span>{children}</label>;
}

function paymentMethodLabel(method: FinancialEntry["method"], t: TranslationDict) {
  const labels: Record<FinancialEntry["method"], string> = {
    CASH: t.common.cash,
    BANK_TRANSFER: t.common.bankTransfer,
    HAWALA: t.common.hawala,
  };
  return labels[method];
}
