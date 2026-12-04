"use client";

import React, { useState } from "react";
import { DataTable } from "@/components/DataTable";
import { Download, Landmark, Lock, Plus, Wallet } from "lucide-react";
import { CurrencyCode, CustomerAccount, FinancialEntry, InvoiceRecord, LangCode, MompRoyaltyAssessment, TonnageContract, UserRole } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { EASY_UX } from "@/lib/easy-ux";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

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
  financialLedger: FinancialEntry[];
  mompRoyalties: MompRoyaltyAssessment[];
  initialOpenForm?: boolean;
  onCreateEntry: (entry: Omit<FinancialEntry, "id" | "amountAfnEquiv" | "recordedAt">) => Promise<void>;
  onUpdateRoyaltyStatus: (royaltyId: string, status: "FILED" | "PAID") => Promise<void>;
  onRecordInvoicePayment?: (invoiceId: string, paymentAfn: number) => Promise<void>;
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
  financialLedger,
  mompRoyalties,
  initialOpenForm = false,
  onCreateEntry,
  onUpdateRoyaltyStatus,
  onRecordInvoicePayment,
  onExportCsv,
}: FinanceSalesModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const ux = EASY_UX[lang];
  const [showForm, setShowForm] = useState(Boolean(initialOpenForm && perms.canManageFinance));
  const [entryType, setEntryType] = useState<FinancialEntry["entryType"]>("RECEIVABLE_PAYMENT");
  const [counterparty, setCounterparty] = useState(customers[0]?.companyName || "");
  const [entryCurrency, setEntryCurrency] = useState<CurrencyCode>("AFN");
  const [amount, setAmount] = useState<string>("");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER" | "HAWALA">("CASH");
  const [hawalaSarafName, setHawalaSarafName] = useState("Saraf Aria (Herat Chowk Gulha)");
  const [hawalaCode, setHawalaCode] = useState("");
  const [bankRef, setBankRef] = useState("");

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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
      recordedBy: t.roles[role],
    });
    setShowForm(false);
    setAmount("");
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
            <button type="button" onClick={() => setShowForm((v) => !v)} className="btn btn-primary">
              <Plus className="h-3.5 w-3.5" /> {t2.finance.newPaymentBtn}
            </button>
          )}
        </div>
      </div>

      {/* Simple Guided Payment Form */}
      {showForm && perms.canManageFinance && (
        <form onSubmit={handleSubmit} className="surface p-5 sm:p-6 space-y-5 anim-enter">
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
                onClick={() => setEntryType(item.id)}
                className={`chip py-1.5 px-3 ${entryType === item.id ? "active" : ""}`}
              >
                {item.label}
              </button>
            ))}
          </div>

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
              <span className="field-label">{t2.finance.amount}</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="field w-full mono text-base font-semibold"
                />
                <div className="inline-flex p-0.5 rounded-lg gap-0.5 shrink-0" style={{ background: "var(--bg-elevated)" }}>
                  <button type="button" onClick={() => setEntryCurrency("AFN")} className={`chip py-1 px-2 ${entryCurrency === "AFN" ? "active" : ""}`}>AFN</button>
                  <button type="button" onClick={() => setEntryCurrency("USD")} className={`chip py-1 px-2 ${entryCurrency === "USD" ? "active" : ""}`}>USD</button>
                </div>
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
        </form>
      )}

      {/* Customer Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {customers.map((c) => {
          const hasLimit = Number(c.creditLimitAfn) > 0;
          const pct = hasLimit ? Math.min(100, Math.round((c.outstandingAfn / c.creditLimitAfn) * 100)) : 0;
          return (
            <div key={c.id} className="surface surface-lift p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="code-tag">{c.code}</span>
                <span className="text-[11px] font-medium" style={{ color: "var(--accent)" }}>{t2.finance.customerTypes[c.customerType]}</span>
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
              <p className="text-[11px] mono" style={{ color: "var(--text-muted)" }}>{t2.finance.creditLimit}: {hasLimit ? formatCurrency(c.creditLimitAfn, currency, usdToAfn) : "—"}</p>
            </div>
          );
        })}
      </div>

      {/* Financial Ledger */}
      <div className="surface overflow-hidden">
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
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* MoMP Royalty */}
      <div className="surface overflow-hidden">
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

      {/* Contracts & Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface p-5 space-y-3.5">
          <h3 className="section-heading">{t2.finance.contractsTitle}</h3>
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {contracts.map((c) => {
              const pct = c.contractedMt > 0 ? Math.min(100, Math.round((c.deliveredMt / c.contractedMt) * 100)) : 0;
              return (
                <div key={c.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{c.customerName}</span>
                    <span className="code-tag">{c.contractCode}</span>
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
                  <div className="flex items-center gap-2.5">
                    <span className={inv.status === "PAID" ? "status-dot green" : "status-dot amber"}>{t2.finance.statuses[inv.status]}</span>
                    {remaining > 0 && perms.canManageFinance && onRecordInvoicePayment && (
                      <button type="button" onClick={() => onRecordInvoicePayment(inv.id, remaining)} className="btn btn-primary py-1 px-2.5 text-[11px]">
                        {t2.finance.settleBalance}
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
