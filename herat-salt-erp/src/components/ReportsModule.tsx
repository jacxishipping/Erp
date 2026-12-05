"use client";

import React, { useMemo, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { Lock } from "lucide-react";
import { CustomerAccount, FinancialEntry, InvoiceRecord, MineExpense, UserRole, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface ReportsModuleProps {
  t: TranslationDict; t2: Phase2Dict; role: UserRole;
  tickets: WeighbridgeTicket[]; customers: CustomerAccount[]; mineExpenses: MineExpense[];
  invoices: InvoiceRecord[]; financialLedger: FinancialEntry[];
}

export function ReportsModule({ t, t2, role, tickets, customers, mineExpenses, invoices = [], financialLedger = [] }: ReportsModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const [activeSection, setActiveSection] = useState<"buyers" | "categories" | "lines">("buyers");

  const sales = useMemo(() => {
    const rows = new Map<string, { buyer: string; loads: number; netKg: number; valueAfn: number }>();
    for (const ticket of tickets) {
      if (ticket.status === "VOIDED" || ticket.direction !== "OUTBOUND_DISPATCH") continue;
      const buyer = ticket.counterpartyName || t2.reports.unknownBuyer;
      const row = rows.get(buyer) || { buyer, loads: 0, netKg: 0, valueAfn: 0 };
      row.loads += 1; row.netKg += ticket.netWeightKg; row.valueAfn += (ticket.netWeightKg / 1000) * ticket.unitPriceAfnPerMt;
      rows.set(buyer, row);
    }
    return [...rows.values()].sort((a, b) => b.valueAfn - a.valueAfn);
  }, [tickets, t2.reports.unknownBuyer]);

  const categories = useMemo(() => {
    const rows = new Map<string, { category: string; count: number; amountAfn: number }>();
    for (const expense of mineExpenses) {
      const row = rows.get(expense.category) || { category: expense.category, count: 0, amountAfn: 0 };
      row.count += 1; row.amountAfn += expense.amountAfn;
      rows.set(expense.category, row);
    }
    return [...rows.values()].sort((a, b) => b.amountAfn - a.amountAfn);
  }, [mineExpenses]);

  if (!perms.canViewFinancials) {
    return (
      <div className="surface p-10 text-center space-y-3 anim-enter">
        <div className="mx-auto h-12 w-12 rounded-full flex items-center justify-center" style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}>
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold">{t2.reports.title}</h3>
        <p className="text-xs max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>{t2.reports.restrictedDescription}</p>
      </div>
    );
  }

  const dispatchedKg = sales.reduce((sum, row) => sum + row.netKg, 0);
  const dispatchedAfn = sales.reduce((sum, row) => sum + row.valueAfn, 0);
  const outstandingAfn = customers.reduce((sum, row) => sum + row.outstandingAfn, 0);
  const expenseAfn = mineExpenses.reduce((sum, row) => sum + row.amountAfn, 0);
  const billedAfn = invoices.reduce((sum, invoice) => sum + invoice.totalAfn, 0);
  const collectedAfn = financialLedger.filter((entry) => entry.entryType === "RECEIVABLE_PAYMENT").reduce((sum, entry) => sum + entry.amountAfnEquiv, 0);
  const creditNotesAfn = financialLedger.filter((entry) => entry.entryType === "CREDIT_NOTE").reduce((sum, entry) => sum + entry.amountAfnEquiv, 0);

  return (
    <div className="space-y-6 anim-enter print-inventory-report">
      <div className="page-header">
        <div>
          <h2 className="page-title">{t2.reports.title}</h2>
          <p className="page-subtitle">{t2.reports.subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Summary label={t2.reports.dispatchedSalt} value={`${formatNumber(dispatchedKg / 1000, 2)} ${t.common.mt}`} accent />
        <Summary label={t2.reports.dispatchValue} value={`${formatNumber(dispatchedAfn, 0)} ؋`} accent />
        <Summary label={t2.reports.buyerBalances} value={`${formatNumber(outstandingAfn, 0)} ؋`} />
        <Summary label={t2.reports.financialReports} value={`${formatNumber(expenseAfn, 0)} ؋`} />
        <Summary label={t2.reports.billedRevenue} value={`${formatNumber(billedAfn, 0)} ؋`} />
        <Summary label={t2.reports.collectedCash} value={`${formatNumber(collectedAfn, 0)} ؋`} />
        <Summary label={t2.reports.creditNotes} value={`${formatNumber(creditNotesAfn, 0)} ؋`} />
        <Summary label={t2.reports.netRevenue} value={`${formatNumber(billedAfn - creditNotesAfn, 0)} ؋`} />
      </div>

      {/* Section Sub-Tabs */}
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "buyers"}
          onClick={() => setActiveSection("buyers")}
          className={`tab-underline ${activeSection === "buyers" ? "active" : ""}`}
        >
          <span>{t2.reports.dispatchedByBuyer}</span>
          <span className="tab-count">{sales.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "categories"}
          onClick={() => setActiveSection("categories")}
          className={`tab-underline ${activeSection === "categories" ? "active" : ""}`}
        >
          <span>{t2.reports.financialReportsByCategory}</span>
          <span className="tab-count">{categories.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "lines"}
          onClick={() => setActiveSection("lines")}
          className={`tab-underline ${activeSection === "lines" ? "active" : ""}`}
        >
          <span>{t2.reports.reportLines}</span>
          <span className="tab-count">{mineExpenses.length}</span>
        </button>
      </div>

      {/* Tab Panel: Dispatched by Buyer */}
      <div className={activeSection === "buyers" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "buyers"}>
        <div className="table-header-icon"><span>{t2.reports.dispatchedByBuyer}</span></div>
        <div className="table-wrap">
          <DataTable tableId="buyer-dispatch-report" name={t2.reports.dispatchedByBuyer} numericColumns={[1, 2, 3]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t2.reports.buyer}</th>
                <th className="text-end">{t2.reports.loads}</th>
                <th className="text-end">{t2.reports.netMt}</th>
                <th className="text-end">{t2.reports.value}</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((row) => (
                <tr key={row.buyer}>
                  <td className="font-medium">{row.buyer}</td>
                  <td className="text-end mono">{row.loads}</td>
                  <td className="text-end mono font-semibold">{formatNumber(row.netKg / 1000, 2)}</td>
                  <td className="text-end mono">{formatNumber(row.valueAfn, 0)} ؋</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: Financial Reports by Category */}
      <div className={activeSection === "categories" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "categories"}>
        <div className="table-header-icon"><span>{t2.reports.financialReportsByCategory}</span></div>
        <div className="table-wrap">
          <DataTable tableId="expense-category-report" name={t2.reports.financialReportsByCategory} numericColumns={[1, 2]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t2.reports.report}</th>
                <th className="text-end">{t2.reports.lines}</th>
                <th className="text-end">{t2.reports.amount}</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((row) => (
                <tr key={row.category}>
                  <td className="font-medium">{t2.reports.expenseCategories[row.category] || row.category}</td>
                  <td className="text-end mono">{row.count}</td>
                  <td className="text-end mono font-semibold">{formatNumber(row.amountAfn, 0)} ؋</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Tab Panel: Expense Report Lines */}
      <div className={activeSection === "lines" ? "surface overflow-hidden anim-enter" : "hidden print-tab-panel surface overflow-hidden"} hidden={activeSection !== "lines"}>
        <div className="table-header-icon"><span>{t2.reports.reportLines}</span></div>
        <div className="table-wrap">
          <DataTable tableId="expense-report-lines" name={t2.reports.reportLines} numericColumns={[4]} dateColumns={[0]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t2.reports.date}</th>
                <th>{t2.reports.report}</th>
                <th>{t2.reports.payee}</th>
                <th>{t2.reports.description}</th>
                <th className="text-end">{t2.reports.amount}</th>
              </tr>
            </thead>
            <tbody>
              {mineExpenses.map((expense) => (
                <tr key={expense.expenseCode}>
                  <td className="mono whitespace-nowrap" style={{ color: "var(--text-muted)" }}>{expense.recordedAt.slice(0, 10)}</td>
                  <td className="whitespace-nowrap font-medium">{t2.reports.expenseCategories[expense.category] || expense.category}</td>
                  <td>{expense.payee}</td>
                  <td style={{ color: "var(--text-secondary)" }}>{expense.description}</td>
                  <td className="text-end mono font-semibold whitespace-nowrap">{formatNumber(expense.amountAfn, 0)} ؋</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="surface surface-lift p-5 space-y-2">
      <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{label}</p>
      <p className="kpi-value mono tnum" style={{ color: accent ? "var(--accent)" : "var(--text-primary)" }}>{value}</p>
    </div>
  );
}
