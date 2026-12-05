"use client";

import React, { useState } from "react";
import { AsyncForm, normalizeNumericInput, normalizePlateInput } from "@/components/AsyncForm";
import { DataTable } from "@/components/DataTable";
import type { AdminEntity } from "@/lib/admin-schema";
import type { TranslationDict } from "@/lib/i18n";
import type { Phase2Dict } from "@/lib/i18n-phase2";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import {
  ConsumableItem,
  CustomerAccount,
  EmployeePayrollRecord,
  ExportShipment,
  GlAccount,
  GovernmentObligation,
  InvoiceRecord,
  JournalRecord,
  MineExpense,
  MineZone,
  WeighbridgeTicket,
  QcLabTest,
  SaltGrade,
  SupplierBill,
  TonnageContract,
} from "@/types/erp";

export const PARITY_TABS = [
  "sales", "customers", "qc", "stores", "exports",
  "accounting", "expenses", "suppliers", "obligations",
] as const;

export type ParityTab =
  | "sales" | "customers" | "qc" | "stores" | "exports"
  | "accounting" | "expenses" | "suppliers" | "obligations";

export function isParityTab(tab: string): tab is ParityTab {
  return (PARITY_TABS as readonly string[]).includes(tab);
}

const GRADES = [
  "INDUSTRIAL_RAW_ROCK", "REFINED_IODIZED_25KG", "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG", "LIVESTOCK_SALT_BLOCK", "DEICING_CHEMICAL",
] as const;

const EXPENSE_CATEGORIES = [
  "EQUIPMENT_REPAIR", "CONTRACTOR_PAYMENT", "OFFICE_ADMIN", "ROAD_TRANSPORT",
  "DIESEL_GENERATOR", "CREW_FOOD_CAMP", "MOBILE_AIRTIME", "MEDICAL",
  "OVERTIME", "BANK_CHARGE", "STAFF_WELFARE", "ROAD_TOLL_CUSTOMS",
  "OFFICE_UTILITIES", "OTHER_OPEX",
];

interface ParityProps {
  t: TranslationDict; t2: Phase2Dict;
  tab: ParityTab; canFinance: boolean; canProcess: boolean; canInventory: boolean; canExport: boolean;
  customers: CustomerAccount[]; contracts: TonnageContract[]; invoices: InvoiceRecord[];
  tickets: WeighbridgeTicket[]; zones: MineZone[]; glAccounts: GlAccount[]; journals: JournalRecord[];
  supplierBills: SupplierBill[]; qcLabTests: QcLabTest[]; exportShipments: ExportShipment[];
  consumables: ConsumableItem[]; governmentObligations: GovernmentObligation[]; mineExpenses: MineExpense[];
  onRun: (action: string, body: Record<string, unknown>) => Promise<void>;
}

export function ParityPage(props: ParityProps) {
  if (props.tab === "sales") return <SalesPage {...props} />;
  if (props.tab === "customers") return <CustomersPage {...props} />;
  if (props.tab === "qc") return <QcPage {...props} />;
  if (props.tab === "stores") return <StoresPage {...props} />;
  if (props.tab === "exports") return <ExportsPage {...props} />;
  if (props.tab === "accounting") return <AccountingPage {...props} />;
  if (props.tab === "expenses") return <ExpensesPage {...props} />;
  if (props.tab === "suppliers") return <SuppliersPage {...props} />;
  return <ObligationsPage {...props} />;
}

export function LaborDesk({
  t2, records, zones = [], canPayroll, canFinance, onRun,
}: {
  t2: Phase2Dict;
  records: EmployeePayrollRecord[]; zones: MineZone[]; canPayroll: boolean; canFinance: boolean;
  onRun: (action: string, body: Record<string, unknown>) => Promise<void>;
}) {
  const [fullName, setFullName] = useState("");
  const [roleTitle, setRoleTitle] = useState("Pit Laborer");
  const [siteZone, setSiteZone] = useState(zones[0]?.code || "");
  const [dailyWageAfn, setDailyWageAfn] = useState("");
  const [daysWorked, setDaysWorked] = useState("");
  const [tonBonusAfn, setTonBonusAfn] = useState("");
  const [tazkiraNo, setTazkiraNo] = useState("");
  const [busy, setBusy] = useState(false);
  const unpaid = records.filter((row) => row.salaryStatus !== "PAID");
  return (
    <section className="surface p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="section-heading">{t2.hrHse.laborTitle}</h3>
        {canFinance && (
          <button
            type="button"
            className="btn"
            disabled={busy || unpaid.length === 0}
            onClick={async () => { setBusy(true); try { await onRun("pay-all", {}); } catch { /* shown by the shell */ } finally { setBusy(false); } }}
          >
            {formatTranslationTemplate(t2.hrHse.payAllUnpaid, { count: unpaid.length })}
          </button>
        )}
      </div>
      {canPayroll ? (
        <AsyncForm
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
          fieldsetClassName="async-fields contents"
          savingLabel={t2.parity.common.saving}
          onSubmit={async () => {
            await onRun("labor", {
              fullName: fullName.trim(),
              roleTitle: roleTitle.trim(),
              siteZone,
              dailyWageAfn: Number(dailyWageAfn),
              daysWorked: Number(daysWorked),
              tonBonusAfn: Number(tonBonusAfn),
              tazkiraNo: tazkiraNo.trim(),
            });
            setFullName("");
            setDailyWageAfn("");
            setDaysWorked("");
            setTonBonusAfn("");
            setTazkiraNo("");
          }}
        >
          <Field label={t2.hrHse.laborName} value={fullName} onChange={setFullName} required />
          <Field label={t2.hrHse.laborRole} value={roleTitle} onChange={setRoleTitle} list="labor-roles" required />
          <datalist id="labor-roles">{Object.entries(t2.hrHse.laborRoleSuggestions).map(([value, label]) => <option key={value} value={value} label={label} />)}</datalist>
          <Select label={t2.hrHse.zone} value={siteZone} options={zones.map((z) => z.code)} onChange={setSiteZone} />
          <Field label={t2.hrHse.laborDailyWage} value={dailyWageAfn} onChange={setDailyWageAfn} type="number" min={0} required placeholder="500" />
          <Field label={t2.hrHse.laborDays} value={daysWorked} onChange={setDaysWorked} type="number" min={0} step="0.5" required placeholder="26" />
          <Field label={t2.hrHse.laborTonBonus} value={tonBonusAfn} onChange={setTonBonusAfn} type="number" min={0} placeholder="0" />
          <Field label={t2.hrHse.laborTazkira} value={tazkiraNo} onChange={setTazkiraNo} />
          <button type="submit" className="btn btn-primary self-end" disabled={busy}>{t2.hrHse.addLaborer}</button>
        </AsyncForm>
      ) : <Locked message={t2.hrHse.payrollAccessRequired} />}
      <div className="surface overflow-hidden">
        <div className="table-wrap">
          <DataTable tableId="labor-payments" name={t2.hrHse.laborPayments} numericColumns={[1, 2]} actionColumns={[4]} className="w-full text-xs">
            <thead>
              <tr>
                <th>{t2.hrHse.worker}</th>
                <th className="text-end">{t2.hrHse.laborDays}</th>
                <th className="text-end">{t2.hrHse.netAfn}</th>
                <th>{t2.hrHse.status}</th>
                <th className="text-end"></th>
              </tr>
            </thead>
            <tbody>
              {records.slice(0, 40).map((row) => (
                <tr key={row.employeeCode}>
                  <td>
                    <span className="font-medium">{row.fullName}</span>
                    <div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{row.employeeCode}</div>
                  </td>
                  <td className="text-end mono">{row.daysWorked}</td>
                  <td className="text-end mono font-semibold">{money(row.netPayableAfn)}</td>
                  <td>
                    <span className={row.salaryStatus === "PAID" ? "status-dot green" : "status-dot amber"}>
                      {t2.hrHse.salaryStatuses[row.salaryStatus || "UNPAID"]}
                    </span>
                  </td>
                  <td className="text-end">
                    {canFinance && row.salaryStatus !== "PAID" ? (
                      <span className="inline-flex gap-1.5">
                        <button type="button" className="btn py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("advance", { employeeCode: row.employeeCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.hrHse.advanceAmount}</button>
                        <button type="button" className="btn btn-success py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("pay-salary", { employeeCode: row.employeeCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.hrHse.pay}</button>
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {records.length === 0 ? <Empty message={t2.hrHse.emptyLaborRecords} /> : null}
        </div>
      </div>
    </section>
  );
}

function SalesPage({ t, t2, canFinance, customers, contracts, invoices, tickets = [], onRun }: ParityProps) {
  const [customerName, setCustomerName] = useState("");
  const [saltGrade, setSaltGrade] = useState<SaltGrade>(GRADES[0]);
  const [quantityMt, setQuantityMt] = useState("");
  const [unitPriceAfn, setUnitPriceAfn] = useState("");
  const [payment, setPayment] = useState("CASH");
  const [hawalaRef, setHawalaRef] = useState("");
  const [ticketNumber, setTicketNumber] = useState("");
  const openTickets = tickets.filter((tk) => tk.status === "ACTIVE" && !invoices.some((invoice) => invoice.ticketNumber === tk.ticketNumber));
  const buyer = customers.find((item) => item.companyName === customerName);
  const total = (Number(quantityMt) || 0) * (Number(unitPriceAfn) || 0);
  function priceFor(name: string, grade: string) {
    const contract = contracts.find((item) => item.customerName === name && item.saltGrade === grade && item.status === "ACTIVE");
    if (contract) setUnitPriceAfn(String(contract.tierPriceAfnPerMt));
  }
  function chooseTicket(number: string) {
    setTicketNumber(number);
    const ticket = openTickets.find((item) => item.ticketNumber === number);
    if (!ticket) return;
    setCustomerName(ticket.counterpartyName); setSaltGrade(ticket.saltGrade);
    setQuantityMt((ticket.netWeightKg / 1000).toFixed(3));
    if (ticket.unitPriceAfnPerMt > 0) setUnitPriceAfn(String(ticket.unitPriceAfnPerMt));
    else priceFor(ticket.counterpartyName, ticket.saltGrade);
    setPayment(ticket.paymentMethod || "CREDIT"); setHawalaRef(ticket.hawalaRef || "");
  }
  return (
    <Page title={t2.parity.sales.title} subtitle={t2.parity.sales.subtitle}>
      {canFinance ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("sale", { customerName, saltGrade, quantityMt: Number(quantityMt), unitPriceAfn: Number(unitPriceAfn), payment, hawalaRef: hawalaRef.trim(), ticketNumber });
        setQuantityMt("");
        setHawalaRef("");
        setTicketNumber("");
      }}>
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.kantaTicket} value={ticketNumber} options={[{ value: "", label: t2.parity.sales.selectKantaTicket }, ...openTickets.map((tk) => tk.ticketNumber)]} onChange={chooseTicket} />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.buyer} value={customerName} options={customers.map((item) => item.companyName)} onChange={(name) => { setCustomerName(name); priceFor(name, saltGrade); }} />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.grade} value={saltGrade} options={GRADES.map((value) => ({ value, label: t.grades[value] }))} onChange={(grade) => { setSaltGrade(grade); priceFor(customerName, grade); }} />
        <Field label={t2.parity.sales.tons} value={quantityMt} onChange={setQuantityMt} type="number" min={0.1} required placeholder="25" />
        <Field label={t2.parity.sales.priceAfnPerMt} value={unitPriceAfn} onChange={setUnitPriceAfn} type="number" min={0} required placeholder="2500" />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.payment} value={payment} options={[
          { value: "CASH", label: t.common.cash },
          { value: "CREDIT", label: t2.parity.paymentTypes.CREDIT },
          { value: "BANK_TRANSFER", label: t.common.bankTransfer },
          { value: "HAWALA", label: t.common.hawala },
        ]} onChange={setPayment} />
        {payment === "HAWALA" ? <Field label={t2.parity.sales.hawalaReference} value={hawalaRef} onChange={setHawalaRef} required /> : null}
        <div className="field flex flex-col justify-center self-end text-xs">
          <div className="mono font-semibold" style={{ color: "var(--accent)" }}>{t2.parity.sales.lineTotal} {money(total)}</div>
          {buyer ? <div className="mono text-[11px]" style={{ color: "var(--text-secondary)" }}>{t2.parity.sales.balanceDue} {money(buyer.outstandingAfn)}</div> : null}
        </div>
        <button type="submit" className="btn btn-primary self-end">{t2.parity.sales.recordSale}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        rowKeys={invoices.slice(0, 40).map((row) => row.invoiceNumber)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[2, 3]}
        actionColumns={[5]}
        headers={[t2.parity.sales.invoice, t2.parity.sales.buyer, t2.parity.sales.tons, t2.parity.sales.total, t2.parity.sales.status, ""]}
        rows={invoices.slice(0, 40).map((row) => [
          <span key="inv" className="mono font-medium">{row.invoiceNumber}</span>,
          row.customerName,
          String(row.quantityMt),
          money(row.totalAfn),
          <span key="s" className={row.status === "PAID" ? "status-dot green" : "status-dot amber"}>{t2.parity.statuses[row.status] || row.status}</span>,
          canFinance ? <button key="cn" type="button" className="btn py-1 px-2 text-xs" onClick={async () => onRun("credit-note", { invoiceId: row.invoiceNumber, amountAfn: row.status === "PAID" ? row.totalAfn : Math.max(0, row.totalAfn - row.paidAfn), reason: "Invoice credit note" })}>{t2.parity.sales.creditNote}</button> : null,
        ])}
      />
    </Page>
  );
}

function CustomersPage({ t, t2, canFinance, customers, contracts, onRun }: ParityProps) {
  const [activeSection, setActiveSection] = useState<"contracts" | "new_buyer">("contracts");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [customerType, setCustomerType] = useState("WHOLESALER");
  const [contractCustomer, setContractCustomer] = useState(customers[0]?.companyName || "");
  const [saltGrade, setSaltGrade] = useState<SaltGrade>(GRADES[0]);
  const [contractedMt, setContractedMt] = useState("");
  const [tierPriceAfnPerMt, setTierPriceAfnPerMt] = useState("");
  const [validUntil, setValidUntil] = useState("");
  return (
    <Page title={t2.parity.customers.title} subtitle={t2.parity.customers.subtitle}>
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "contracts"}
          onClick={() => setActiveSection("contracts")}
          className={`tab-underline ${activeSection === "contracts" ? "active" : ""}`}
        >
          <span>{t2.parity.customers.openContract}</span>
          <span className="tab-count">{contracts.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "new_buyer"}
          onClick={() => setActiveSection("new_buyer")}
          className={`tab-underline ${activeSection === "new_buyer" ? "active" : ""}`}
        >
          <span>{t2.parity.customers.addBuyer}</span>
          <span className="tab-count">{customers.length}</span>
        </button>
      </div>
      {canFinance ? <>
        <div className={activeSection === "new_buyer" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "new_buyer"}>
          <Form savingText={t2.parity.common.saving} onSubmit={async () => {
            await onRun("customer", { companyName: companyName.trim(), contactName: contactName.trim(), phone: phone.trim(), address: address.trim(), customerType });
            setCompanyName("");
            setContactName("");
            setPhone("");
            setAddress("");
          }}>
            <Field label={t2.parity.customers.buyerName} value={companyName} onChange={setCompanyName} required />
            <Field label={t2.parity.customers.contactPerson} value={contactName} onChange={setContactName} />
            <Field label={t2.parity.customers.phone} value={phone} onChange={setPhone} type="tel" />
            <Field label={t2.parity.customers.heratAddress} value={address} onChange={setAddress} />
            <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.customers.type} value={customerType} options={Object.entries(t2.finance.customerTypes).map(([value, label]) => ({ value, label }))} onChange={setCustomerType} />
            <button type="submit" className="btn btn-primary self-end">{t2.parity.customers.addBuyer}</button>
          </Form>
        </div>
        <div className={activeSection === "contracts" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "contracts"}>
          <Form savingText={t2.parity.common.saving} onSubmit={async () => {
            await onRun("contract", { customerName: contractCustomer, saltGrade, contractedMt: Number(contractedMt), tierPriceAfnPerMt: Number(tierPriceAfnPerMt), validUntil });
            setContractedMt("");
            setTierPriceAfnPerMt("");
          }}>
            <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.buyer} value={contractCustomer} options={customers.map((item) => item.companyName)} onChange={setContractCustomer} />
            <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.sales.grade} value={saltGrade} options={GRADES.map((value) => ({ value, label: t.grades[value] }))} onChange={setSaltGrade} />
            <Field label={`${t2.parity.customers.contracted} ${t.common.mt}`} value={contractedMt} onChange={setContractedMt} type="number" min={1} required />
            <Field label={t2.parity.sales.priceAfnPerMt} value={tierPriceAfnPerMt} onChange={setTierPriceAfnPerMt} type="number" min={1} required />
            <Field label={t2.parity.customers.validUntil} value={validUntil} onChange={setValidUntil} type="date" />
            <button type="submit" className="btn btn-primary self-end">{t2.parity.customers.openContract}</button>
          </Form>
        </div>
      </> : <Locked message={t2.parity.common.roleCannotChange} />}
      <div className={activeSection === "contracts" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "contracts"}>
        <Rows
          adminEntity="contracts"
          rowKeys={contracts.map((row) => row.contractCode)}
          emptyText={t2.parity.common.noRecordsYet}
          numericColumns={[3, 4, 5]}
          headers={[t2.parity.customers.contract, t2.parity.sales.buyer, t2.parity.sales.grade, t2.parity.customers.contracted, t2.parity.customers.delivered, t2.parity.customers.price]}
          rows={contracts.map((row) => [
            <span key="c" className="mono font-medium">{row.contractCode}</span>,
            row.customerName,
            gradeLabel(row.saltGrade, t),
            String(row.contractedMt),
            String(row.deliveredMt),
            money(row.tierPriceAfnPerMt),
          ])}
        />
      </div>
    </Page>
  );
}

function QcPage({ t, t2, canProcess, qcLabTests, onRun }: ParityProps) {
  const [batchCode, setBatchCode] = useState("");
  const [saltGrade, setSaltGrade] = useState<SaltGrade>(GRADES[0]);
  const [naClPurityPct, setNaCl] = useState("");
  const [moisturePct, setMoisture] = useState("");
  const [iodinePpm, setIodine] = useState("0");
  const [insolublePct, setInsoluble] = useState("0");
  const pass = qcLabTests.map((row) => {
    const iodized = row.saltGrade.startsWith("REFINED_IODIZED");
    const ok = iodized ? row.naClPurityPct >= 97 && row.iodinePpm >= 30 && row.iodinePpm <= 60 : row.naClPurityPct >= 92;
    return { ...row, result: ok ? "PASS" : "FAIL" };
  });
  return (
    <Page title={t2.parity.qc.title} subtitle={t2.parity.qc.subtitle}>
      {canProcess ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("qc", { batchCode: batchCode.trim(), saltGrade, naClPurityPct: Number(naClPurityPct), moisturePct: Number(moisturePct), iodinePpm: Number(iodinePpm), insolublePct: Number(insolublePct) });
        setBatchCode("");
        setNaCl("");
        setMoisture("");
      }}>
        <Field label={t2.parity.qc.batch} value={batchCode} onChange={setBatchCode} required placeholder="B-2026-01" />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.qc.grade} value={saltGrade} options={GRADES.map((value) => ({ value, label: t.grades[value] }))} onChange={setSaltGrade} />
        <Field label={t2.parity.qc.nacl} value={naClPurityPct} onChange={setNaCl} type="number" min={0} max={100} required placeholder="98.5" />
        <Field label={t2.parity.qc.moisture} value={moisturePct} onChange={setMoisture} type="number" min={0} max={100} required placeholder="0.4" />
        <Field label={t2.parity.qc.iodine} value={iodinePpm} onChange={setIodine} type="number" min={0} />
        <Field label={t2.parity.qc.insoluble} value={insolublePct} onChange={setInsoluble} type="number" min={0} max={100} />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.qc.logTest}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="qcLabTests"
        rowKeys={pass.map((row) => row.testCode)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[3, 4, 5]}
        headers={[t2.parity.qc.test, t2.parity.qc.batch, t2.parity.qc.grade, t2.parity.qc.nacl, t2.parity.qc.moisture, t2.parity.qc.iodine, t2.parity.qc.result]}
        rows={pass.map((row) => [
          <span key="t" className="mono font-medium">{row.testCode}</span>,
          <span key="b" className="mono">{row.batchCode}</span>,
          gradeLabel(row.saltGrade, t),
          String(row.naClPurityPct),
          String(row.moisturePct),
          String(row.iodinePpm),
          <span key="r" className={`status-dot ${row.result === "PASS" ? "green" : "rose"}`}>{t2.parity.statuses[row.result]}</span>,
        ])}
      />
    </Page>
  );
}

function StoresPage({ t2, canInventory, consumables, onRun }: ParityProps) {
  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("SPARE_PARTS");
  const [unit, setUnit] = useState("Units");
  const [stockQty, setStockQty] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("0");
  const [unitCostAfn, setUnitCostAfn] = useState("0");
  const [busy, setBusy] = useState(false);
  return (
    <Page title={t2.parity.stores.title} subtitle={t2.parity.stores.subtitle}>
      {canInventory ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("consumable", { itemName: itemName.trim(), category, unit, stockQty: Number(stockQty), reorderLevel: Number(reorderLevel), unitCostAfn: Number(unitCostAfn) });
        setItemName("");
        setStockQty("0");
        setReorderLevel("0");
        setUnitCostAfn("0");
      }}>
        <Field label={t2.parity.stores.item} value={itemName} onChange={setItemName} required />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.stores.category} value={category} options={Object.entries(t2.parity.consumableCategories).map(([value, label]) => ({ value, label }))} onChange={setCategory} />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.stores.unit} value={unit} options={Object.entries(t2.parity.storeUnits).map(([value, label]) => ({ value, label }))} onChange={setUnit} />
        <Field label={t2.parity.stores.onHand} value={stockQty} onChange={setStockQty} type="number" min={0} required />
        <Field label={t2.parity.stores.reorderAt} value={reorderLevel} onChange={setReorderLevel} type="number" min={0} />
        <Field label={t2.parity.stores.unitCostAfn} value={unitCostAfn} onChange={setUnitCostAfn} type="number" min={0} />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.stores.addItem}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="consumables"
        rowKeys={consumables.map((row) => row.skuCode)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[2, 3]}
        actionColumns={[4]}
        headers={[t2.parity.stores.sku, t2.parity.stores.item, t2.parity.stores.onHand, t2.parity.stores.reorder, ""]}
        rows={consumables.map((row) => [
          <span key="sku" className="mono font-medium">{row.skuCode}</span>,
          row.itemName,
          <span key="q" className="mono font-semibold" style={{ color: row.stockQty <= row.reorderLevel ? "var(--rose)" : undefined }}>{row.stockQty} {row.unit}</span>,
          String(row.reorderLevel),
          <span key="a" className="inline-flex gap-1.5">
            {canInventory ? <button type="button" className="btn py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("consumable-adjust", { skuCode: row.skuCode, direction: "restock" }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.parity.stores.restock}</button> : null}
            {canInventory ? <button type="button" className="btn btn-danger py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("consumable-adjust", { skuCode: row.skuCode, direction: "issue" }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.parity.stores.issue}</button> : null}
          </span>,
        ])}
      />
    </Page>
  );
}

function ExportsPage({ t2, canExport, customers, tickets = [], exportShipments, onRun }: ParityProps) {
  const [buyerName, setBuyerName] = useState("");
  const [customsDeclNo, setCustoms] = useState("");
  const [truckPlate, setPlate] = useState("");
  const [borderPost, setBorder] = useState("ISLAM_QALA");
  const [tonnageMt, setTons] = useState("");
  const [freightAfn, setFreight] = useState("0");
  const [busy, setBusy] = useState(false);
  const statusColors: Record<string, string> = { "AT_MINE": "amber", "IN_TRANSIT": "amber", "BORDER_CLEARED": "green", "DELIVERED": "green" };
  return (
    <Page title={t2.parity.exports.title} subtitle={t2.parity.exports.subtitle}>
      {canExport ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("export", { buyerName, customsDeclNo: customsDeclNo.trim(), truckPlate: truckPlate.trim(), borderPost, tonnageMt: Number(tonnageMt), freightAfn: Number(freightAfn) });
        setCustoms("");
        setPlate("");
        setTons("");
        setFreight("0");
      }}>
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.exports.buyer} value={buyerName} options={customers.map((item) => item.companyName)} onChange={setBuyerName} />
        <Field label={t2.parity.exports.customsDeclaration} value={customsDeclNo} onChange={setCustoms} required />
        <Field label={t2.parity.exports.truckPlate} value={truckPlate} onChange={(v) => setPlate(normalizePlateInput(v))} list="export-plates" required />
        <datalist id="export-plates">{[...new Set(tickets.map((tk) => tk.truckPlate).filter(Boolean))].slice(0, 40).map((p) => <option key={p} value={p} />)}</datalist>
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.exports.border} value={borderPost} options={Object.entries(t2.parity.borderPosts).map(([value, label]) => ({ value, label }))} onChange={setBorder} />
        <Field label={t2.parity.exports.tons} value={tonnageMt} onChange={setTons} type="number" min={0.1} required />
        <Field label={t2.parity.exports.freightAfn} value={freightAfn} onChange={setFreight} type="number" min={0} />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.exports.createShipment}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="exportShipments"
        rowKeys={exportShipments.map((row) => row.shipmentCode)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[2]}
        actionColumns={[4]}
        headers={[t2.parity.exports.shipment, t2.parity.exports.border, t2.parity.exports.tons, t2.parity.sales.status, ""]}
        rows={exportShipments.map((row) => [
          <span key="sh" className="mono font-medium">{row.shipmentCode}</span>,
          t2.parity.borderPosts[row.borderPost] || row.borderPost,
          String(row.tonnageMt),
          <span key="s" className={`status-dot ${statusColors[row.status] || "amber"}`}>{t2.parity.statuses[row.status] || row.status}</span>,
          <span key="a" className="inline-flex gap-1.5">
            {canExport && row.status !== "DELIVERED" ? <button type="button" className="btn py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("export-advance", { shipmentCode: row.shipmentCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.parity.exports.advance}</button> : null}
          </span>,
        ])}
      />
    </Page>
  );
}

function AccountingPage({ t2, canFinance, glAccounts, journals, onRun }: ParityProps) {
  const [activeSection, setActiveSection] = useState<"gl" | "journals">("gl");
  const codes = glAccounts.map((row) => row.code);
  const [debitAccountCode, setDebit] = useState(codes[0] || "5000");
  const [creditAccountCode, setCredit] = useState(codes.find((c) => c !== debitAccountCode) || "1000");
  const [amountAfn, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const assets = glAccounts.filter((r) => r.accountType === "ASSET").reduce((s, r) => s + r.debitAfn - r.creditAfn, 0);
  const liabilities = glAccounts.filter((r) => r.accountType === "LIABILITY").reduce((s, r) => s + r.creditAfn - r.debitAfn, 0);
  const equity = glAccounts.filter((r) => r.accountType === "EQUITY").reduce((s, r) => s + r.creditAfn - r.debitAfn, 0);
  const revenue = glAccounts.filter((r) => r.accountType === "REVENUE").reduce((s, r) => s + r.creditAfn - r.debitAfn, 0);
  const expense = glAccounts.filter((r) => r.accountType === "EXPENSE").reduce((s, r) => s + r.debitAfn - r.creditAfn, 0);
  return (
    <Page title={t2.parity.accounting.title} subtitle={t2.parity.accounting.subtitle}>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <Stat label={t2.parity.accounting.assets} value={money(assets)} accent />
        <Stat label={t2.parity.accounting.liabilities} value={money(liabilities)} />
        <Stat label={t2.parity.accounting.equity} value={money(equity)} />
        <Stat label={t2.parity.accounting.revenue} value={money(revenue)} accent />
        <Stat label={t2.parity.accounting.expenses} value={money(expense)} />
      </div>
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "gl"}
          onClick={() => setActiveSection("gl")}
          className={`tab-underline ${activeSection === "gl" ? "active" : ""}`}
        >
          <span>{t2.parity.accounting.account}</span>
          <span className="tab-count">{glAccounts.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "journals"}
          onClick={() => setActiveSection("journals")}
          className={`tab-underline ${activeSection === "journals" ? "active" : ""}`}
        >
          <span>{t2.parity.accounting.journal}</span>
          <span className="tab-count">{journals.length}</span>
        </button>
      </div>
      {canFinance ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("journal", { debitAccountCode, creditAccountCode, amountAfn: Number(amountAfn), memo: memo.trim() });
        setAmount("");
        setMemo("");
      }}>
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.accounting.debit} value={debitAccountCode} options={accountOptions(glAccounts)} onChange={setDebit} />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.accounting.credit} value={creditAccountCode} options={accountOptions(glAccounts)} onChange={setCredit} />
        <Field label={t2.parity.accounting.amountAfn} value={amountAfn} onChange={setAmount} type="number" min={1} required />
        <Field label={t2.parity.accounting.memo} value={memo} onChange={setMemo} required />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.accounting.postJournal}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <div className={activeSection === "gl" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "gl"}>
        <Rows
          adminEntity="glAccounts"
          rowKeys={glAccounts.map((row) => row.code)}
          emptyText={t2.parity.common.noRecordsYet}
          numericColumns={[3, 4]}
          headers={[t2.parity.accounting.account, t2.parity.accounting.name, t2.parity.accounting.type, t2.parity.accounting.debitColumn, t2.parity.accounting.creditColumn]}
          rows={glAccounts.map((row) => [
            <span key="acc" className="mono font-medium">{row.code}</span>,
            row.name,
            t2.parity.accountTypes[row.accountType] || row.accountType,
            money(row.debitAfn),
            money(row.creditAfn),
          ])}
        />
      </div>
      <div className={activeSection === "journals" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "journals"}>
        <Rows
          rowKeys={journals.slice(0, 40).map((row) => row.entryNumber)}
          emptyText={t2.parity.common.noRecordsYet}
          numericColumns={[3]}
          actionColumns={[5]}
          headers={[t2.parity.accounting.journal, t2.parity.accounting.debitColumn, t2.parity.accounting.creditColumn, t2.parity.accounting.amount, t2.parity.accounting.memoColumn, ""]}
          rows={journals.slice(0, 40).map((row) => [
            <span key="j" className="mono font-medium">{row.entryNumber}</span>,
            <span key="d" className="mono">{row.debitAccountCode}</span>,
            <span key="c" className="mono">{row.creditAccountCode}</span>,
            money(row.amountAfn),
            row.memo,
            canFinance ? <button key="rev" type="button" className="btn py-1 px-2 text-xs" onClick={async () => onRun("reverse-journal", { entryNumber: row.entryNumber })}>{t2.parity.accounting.reverseJournal}</button> : null,
          ])}
        />
      </div>
    </Page>
  );
}

function ExpensesPage({ t2, canFinance, glAccounts, mineExpenses, onRun }: ParityProps) {
  const payees = [...new Set(mineExpenses.map((r) => r.payee).filter(Boolean))].slice(0, 40);
  const payAccounts = glAccounts.filter((r) => ["1000", "1010", "1020"].includes(r.code)).map((r) => r.code);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [payee, setPayee] = useState("");
  const [amountAfn, setAmount] = useState("");
  const [paymentAccountCode, setAccount] = useState(payAccounts[0] || "1000");
  const [receiptRef, setReceipt] = useState("");
  return (
    <Page title={t2.parity.expenses.title} subtitle={t2.parity.expenses.subtitle}>
      {canFinance ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("expense", { category, description: description.trim(), payee: payee.trim(), amountAfn: Number(amountAfn), paymentAccountCode, receiptRef: receiptRef.trim() });
        setDescription("");
        setPayee("");
        setAmount("");
        setReceipt("");
      }}>
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.expenses.category} value={category} options={EXPENSE_CATEGORIES.map((value) => ({ value, label: t2.reports.expenseCategories[value] || value }))} onChange={setCategory} />
        <Field label={t2.parity.expenses.description} value={description} onChange={setDescription} required />
        <Field label={t2.parity.expenses.payee} value={payee} onChange={setPayee} list="expense-payees" required />
        <datalist id="expense-payees">{payees.map((n) => <option key={n} value={n} />)}</datalist>
        <Field label={t2.parity.expenses.amountAfn} value={amountAfn} onChange={setAmount} type="number" min={1} required />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.expenses.paidFrom} value={paymentAccountCode} options={payAccounts.length ? payAccounts : ["1000", "1010", "1020"]} onChange={setAccount} />
        <Field label={t2.parity.expenses.receipt} value={receiptRef} onChange={setReceipt} />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.expenses.recordExpense}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="mineExpenses"
        rowKeys={mineExpenses.slice(0, 40).map((row) => row.expenseCode)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[3]}
        headers={[t2.parity.expenses.code, t2.parity.expenses.category, t2.parity.expenses.payee, t2.parity.expenses.amount, t2.parity.expenses.account]}
        rows={mineExpenses.slice(0, 40).map((row) => [
          <span key="e" className="mono font-medium">{row.expenseCode}</span>,
          t2.reports.expenseCategories[row.category] || row.category,
          row.payee,
          money(row.amountAfn),
          <span key="a" className="mono">{row.paymentAccountCode}</span>,
        ])}
      />
    </Page>
  );
}

function SuppliersPage({ t2, canFinance, supplierBills, onRun }: ParityProps) {
  const [activeSection, setActiveSection] = useState<"bills" | "pay">("bills");
  const [supplierName, setSupplier] = useState("");
  const [category, setCategory] = useState("SPARE_PARTS");
  const [amountAfn, setAmount] = useState("");
  const [dueDate, setDue] = useState("");
  const [paymentRef, setRef] = useState("");
  const [billNumber, setBill] = useState(supplierBills.find((r) => r.status === "UNPAID")?.billNumber || "");
  return (
    <Page title={t2.parity.suppliers.title} subtitle={t2.parity.suppliers.subtitle}>
      <div className="section-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "bills"}
          onClick={() => setActiveSection("bills")}
          className={`tab-underline ${activeSection === "bills" ? "active" : ""}`}
        >
          <span>{t2.parity.suppliers.addBill}</span>
          <span className="tab-count">{supplierBills.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "pay"}
          onClick={() => setActiveSection("pay")}
          className={`tab-underline ${activeSection === "pay" ? "active" : ""}`}
        >
          <span>{t2.parity.suppliers.payByHawala}</span>
          <span className="tab-count">{supplierBills.filter((r) => r.status === "UNPAID").length}</span>
        </button>
      </div>
      {canFinance ? <>
        <div className={activeSection === "bills" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "bills"}>
          <Form savingText={t2.parity.common.saving} onSubmit={async () => {
            await onRun("bill", { supplierName: supplierName.trim(), category, amountAfn: Number(amountAfn), dueDate });
            setSupplier("");
            setAmount("");
            setDue("");
          }}>
            <Field label={t2.parity.suppliers.supplier} value={supplierName} onChange={setSupplier} required />
            <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.suppliers.category} value={category} options={Object.entries(t2.parity.consumableCategories).map(([value, label]) => ({ value, label }))} onChange={setCategory} />
            <Field label={t2.parity.suppliers.amountAfn} value={amountAfn} onChange={setAmount} type="number" min={1} required />
            <Field label={t2.parity.suppliers.dueDate} value={dueDate} onChange={setDue} type="date" />
            <button type="submit" className="btn btn-primary self-end">{t2.parity.suppliers.addBill}</button>
          </Form>
        </div>
        <div className={activeSection === "pay" ? "space-y-4 anim-enter" : "hidden print-tab-panel"} hidden={activeSection !== "pay"}>
          <Form savingText={t2.parity.common.saving} onSubmit={async () => {
            await onRun("pay-bill", { billNumber, paymentRef: paymentRef.trim() });
            setRef("");
          }}>
            <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.suppliers.unpaidBill} value={billNumber} options={supplierBills.filter((r) => r.status === "UNPAID").map((r) => r.billNumber)} onChange={setBill} />
            <Field label={t2.parity.suppliers.hawalaReference} value={paymentRef} onChange={setRef} required />
            <button type="submit" className="btn btn-primary self-end">{t2.parity.suppliers.payByHawala}</button>
          </Form>
        </div>
      </> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="supplierBills"
        rowKeys={supplierBills.map((row) => row.billNumber)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[2]}
        headers={[t2.parity.suppliers.bill, t2.parity.suppliers.supplier, t2.parity.suppliers.amount, t2.parity.suppliers.status]}
        rows={supplierBills.map((row) => [
          <span key="b" className="mono font-medium">{row.billNumber}</span>,
          row.supplierName,
          money(row.amountAfn),
          <span key="s" className={`status-dot ${row.status === "PAID" ? "green" : "amber"}`}>{t2.parity.statuses[row.status]}{row.paymentRef ? ` · ${row.paymentRef}` : ""}</span>,
        ])}
      />
    </Page>
  );
}

function ObligationsPage({ t2, canFinance, glAccounts, governmentObligations, onRun }: ParityProps) {
  const payAccounts = glAccounts.filter((r) => ["1000", "1010", "1020"].includes(r.code)).map((r) => r.code);
  const [title, setTitle] = useState("");
  const [obligationType, setType] = useState("CASH_PAYMENT");
  const [category, setCategory] = useState("CSR");
  const [ministryOrAgency, setMinistry] = useState("MoMP");
  const [budgetOrDueAfn, setBudget] = useState("");
  const [dueDate, setDue] = useState("");
  const [amountAfn, setAmount] = useState("");
  const [paymentAccountCode, setAccount] = useState(payAccounts[0] || "1000");
  const [busy, setBusy] = useState(false);
  const statusColors: Record<string, string> = { "PENDING": "amber", "IN_PROGRESS": "amber", "COMPLETED": "green" };
  return (
    <Page title={t2.parity.obligations.title} subtitle={t2.parity.obligations.subtitle}>
      {canFinance ? <Form savingText={t2.parity.common.saving} onSubmit={async () => {
        await onRun("gov", { title: title.trim(), obligationType, category, ministryOrAgency: ministryOrAgency.trim(), budgetOrDueAfn: Number(budgetOrDueAfn), dueDate });
        setTitle("");
        setBudget("");
        setDue("");
      }}>
        <Field label={t2.parity.obligations.titleField} value={title} onChange={setTitle} required />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.obligations.type} value={obligationType} options={Object.entries(t2.parity.obligationTypes).map(([value, label]) => ({ value, label }))} onChange={setType} />
        <Select emptyLabel={t2.parity.common.noneYet} label={t2.parity.obligations.category} value={category} options={Object.entries(t2.parity.obligationCategories).map(([value, label]) => ({ value, label }))} onChange={setCategory} />
        <Field label={t2.parity.obligations.ministry} value={ministryOrAgency} onChange={setMinistry} required />
        <Field label={t2.parity.obligations.budgetAfn} value={budgetOrDueAfn} onChange={setBudget} type="number" min={0} required />
        <Field label={t2.parity.obligations.dueDate} value={dueDate} onChange={setDue} type="date" />
        <button type="submit" className="btn btn-primary self-end">{t2.parity.obligations.addObligation}</button>
      </Form> : <Locked message={t2.parity.common.roleCannotChange} />}
      <Rows
        adminEntity="governmentObligations"
        rowKeys={governmentObligations.map((row) => row.obligationCode)}
        emptyText={t2.parity.common.noRecordsYet}
        numericColumns={[2, 3]}
        actionColumns={[5]}
        headers={[t2.parity.obligations.code, t2.parity.obligations.titleField, t2.parity.obligations.budget, t2.parity.obligations.spent, t2.parity.suppliers.status, ""]}
        rows={governmentObligations.map((row) => [
          <span key="o" className="mono font-medium">{row.obligationCode}</span>,
          row.title,
          money(row.budgetOrDueAfn),
          money(row.paidOrSpentAfn),
          <span key="s" className={`status-dot ${statusColors[row.status] || "amber"}`}>{t2.parity.statuses[row.status]}</span>,
          <span key="a" className="inline-flex gap-1.5">
            {canFinance && row.status !== "COMPLETED" ? (
              <span className="inline-flex gap-1.5 items-center">
                <input className="field text-xs w-24 mono py-1" inputMode="decimal" data-numeric="true" value={amountAfn} placeholder={t2.parity.obligations.amountPlaceholder} onChange={(event) => setAmount(normalizeNumericInput(event.target.value))} />
                <select className="field text-xs py-1" value={paymentAccountCode} onChange={(event) => setAccount(event.target.value)}>{(payAccounts.length ? payAccounts : ["1000"]).map((code) => <option key={code}>{code}</option>)}</select>
                <button type="button" className="btn py-1 px-2 text-xs" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("gov-pay", { obligationCode: row.obligationCode, amountAfn: Number(amountAfn), paymentAccountCode }); setAmount(""); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>{t2.parity.obligations.recordSpend}</button>
              </span>
            ) : null}
          </span>,
        ])}
      />
    </Page>
  );
}

function Page({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="space-y-6 anim-enter">
      <div className="page-header">
        <div>
          <h2 className="page-title">{title}</h2>
          <p className="page-subtitle">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Form({ children, onSubmit, savingText }: { children: React.ReactNode; onSubmit: () => Promise<void>; savingText: string }) {
  return (
    <AsyncForm
      className="surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
      fieldsetClassName="async-fields contents"
      savingLabel={savingText}
      onSubmit={onSubmit}
    >
      {children}
    </AsyncForm>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  list,
  required,
  min,
  max,
  step,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  list?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
}) {
  const isNumeric = type === "number" || type === "tel";
  return (
    <label className="block space-y-1">
      <span className="field-label">
        <span>{label}</span>
        {required ? <span className="field-req" aria-hidden="true">*</span> : null}
      </span>
      <input
        className={`field w-full text-xs ${isNumeric ? "mono" : ""}`}
        type={type}
        inputMode={type === "number" ? "decimal" : type === "tel" ? "tel" : undefined}
        value={value}
        list={list}
        required={required}
        min={min}
        max={max}
        step={step ?? (type === "number" ? "any" : undefined)}
        placeholder={placeholder}
        onChange={(event) => onChange(isNumeric ? normalizeNumericInput(event.target.value) : event.target.value)}
      />
    </label>
  );
}

type SelectOption<Value extends string> = Value | { value: Value; label: string };

function Select<Value extends string>({ label, value, options, onChange, emptyLabel = "None yet" }: { label: string; value: Value; options: readonly SelectOption<Value>[]; onChange: (value: Value) => void; emptyLabel?: string }) {
  return (
    <label className="block space-y-1">
      <span className="field-label">{label}</span>
      <select className="field w-full text-xs" value={value} onChange={(event) => {
        const selected = options.find((option) => (typeof option === "string" ? option : option.value) === event.target.value);
        if (selected !== undefined) onChange(typeof selected === "string" ? selected : selected.value);
      }}>
        {options.length === 0 ? <option value="">{emptyLabel}</option> : null}
        {options.map((option) => {
          const item = typeof option === "string" ? { value: option, label: option } : option;
          return <option key={item.value} value={item.value}>{item.label}</option>;
        })}
      </select>
    </label>
  );
}

function Rows({
  headers,
  rows,
  emptyText,
  numericColumns = [],
  actionColumns = [],
  adminEntity,
  rowKeys,
}: {
  headers: string[];
  rows: (string | React.ReactNode)[][];
  emptyText: string;
  numericColumns?: readonly number[];
  actionColumns?: readonly number[];
  adminEntity?: AdminEntity;
  rowKeys?: string[];
}) {
  return (
    <div className="surface overflow-hidden">
      <div className="table-wrap">
        <DataTable
          tableId={headers.join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-")}
          name={headers.join(", ")}
          numericColumns={numericColumns}
          actionColumns={actionColumns}
          adminEntity={adminEntity}
          className="w-full text-xs"
        >
          <thead>
            <tr>
              {headers.map((h, index) => (
                <th key={`${h}-${index}`} className={numericColumns.includes(index) || actionColumns.includes(index) ? "text-end" : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={rowKeys?.[i] ?? `r-${i}`}>
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className={
                      numericColumns.includes(j)
                        ? "text-end mono font-medium"
                        : actionColumns.includes(j)
                        ? "text-end"
                        : undefined
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </DataTable>
        {rows.length === 0 ? <Empty message={emptyText} /> : null}
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="surface surface-lift p-4 space-y-1.5">
      <div className="text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>{label}</div>
      <div className="mono text-base font-semibold tnum" style={{ color: accent ? "var(--accent)" : "var(--text-primary)" }}>{value}</div>
    </div>
  );
}

function Empty({ message }: { message: string }) { return <p className="empty-state">{message}</p>; }
function Locked({ message }: { message: string }) { return <div className="alert-banner text-xs" style={{ color: "var(--text-secondary)" }}>{message}</div>; }
function accountOptions(accounts: GlAccount[]) { return accounts.map((row) => row.code); }
function gradeLabel(grade: string, t: TranslationDict) {
  return Object.entries(t.grades).find(([value]) => value === grade)?.[1] || grade;
}
function money(value: number) { return `${Math.round(value).toLocaleString("en-US")} ؋`; }
