import * as XLSX from "xlsx";
import {
  CurrencyCode,
  CustomerAccount,
  ExtractionLog,
  FinancialEntry,
  HseIncident,
  InvoiceRecord,
  MompRoyaltyAssessment,
  EmployeePayrollRecord,
  WarehouseStockItem,
  WeighbridgeTicket,
  LangCode,
} from "@/types/erp";

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function formatMoneySimple(
  amountAfn: number,
  currency: CurrencyCode,
  usdToAfn: number
): string {
  if (currency === "USD") {
    return `$${(amountAfn / Math.max(usdToAfn, 1)).toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })}`;
  }
  return `${Math.round(amountAfn).toLocaleString()} AFN`;
}

export function exportErpWorkbookXlsx(params: {
  tickets: WeighbridgeTicket[];
  extractionLogs: ExtractionLog[];
  warehouseStock: WarehouseStockItem[];
  financialLedger: FinancialEntry[];
  mompRoyalties: MompRoyaltyAssessment[];
  payrollRecords: EmployeePayrollRecord[];
  hseIncidents: HseIncident[];
}) {
  const wb = XLSX.utils.book_new();

  const kantaSheet = XLSX.utils.json_to_sheet(
    params.tickets.map((t) => ({
      TicketNo: t.ticketNumber,
      Direction: t.direction,
      Status: t.status,
      Plate: t.truckPlate,
      Driver: t.driverName,
      Tazkira: t.driverTazkira,
      Counterparty: t.counterpartyName,
      Grade: t.saltGrade,
      Destination: t.destinationType,
      GrossKg: t.grossWeightKg,
      TareKg: t.tareWeightKg,
      NetKg: t.netWeightKg,
      NetMT: Number((t.netWeightKg / 1000).toFixed(3)),
      PriceAFNPerMT: t.unitPriceAfnPerMt,
      LockedFX: t.lockedUsdToAfn,
      Payment: t.paymentMethod,
      HawalaRef: t.hawalaRef || "",
      QRSeal: t.qrPayloadHash,
    }))
  );
  XLSX.utils.book_append_sheet(wb, kantaSheet, "Weighbridge_Kanta");

  const extSheet = XLSX.utils.json_to_sheet(
    params.extractionLogs.map((e) => ({
      Zone: e.zoneCode,
      Shift: e.shiftCode,
      Date: e.logDate,
      Method: e.method,
      TonnageMT: e.rawTonnageMt,
      CrewLead: e.crewLeadName,
      Equipment: e.equipmentCode,
      DieselLiters: e.fuelUsedL,
      EngineHours: e.engineHoursDelta,
      MoisturePct: e.moisturePct,
    }))
  );
  XLSX.utils.book_append_sheet(wb, extSheet, "Extraction_Logs");

  const stockSheet = XLSX.utils.json_to_sheet(params.warehouseStock);
  XLSX.utils.book_append_sheet(wb, stockSheet, "Warehouse_Stock");

  const finSheet = XLSX.utils.json_to_sheet(params.financialLedger);
  XLSX.utils.book_append_sheet(wb, finSheet, "Hawala_Ledger");

  const mompSheet = XLSX.utils.json_to_sheet(params.mompRoyalties);
  XLSX.utils.book_append_sheet(wb, mompSheet, "MoMP_Royalties");

  const paySheet = XLSX.utils.json_to_sheet(params.payrollRecords);
  XLSX.utils.book_append_sheet(wb, paySheet, "Payroll_AFN");

  const hseSheet = XLSX.utils.json_to_sheet(params.hseIncidents);
  XLSX.utils.book_append_sheet(wb, hseSheet, "HSE_Incidents");

  const date = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Herat-Salt-ERP-Audit-${date}.xlsx`);
}

export function downloadBlobFile(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadJsonBackup(payload: Record<string, unknown>) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  downloadBlobFile(
    `Herat-Salt-ERP-Backup-${stamp}.json`,
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        source: "Herat Salt Mine ERP",
        ...payload,
      },
      null,
      2
    ),
    "application/json;charset=utf-8"
  );
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function formatWaybillWhatsAppText(
  ticket: WeighbridgeTicket,
  lang: LangCode
): string {
  const netMt = (ticket.netWeightKg / 1000).toFixed(2);
  const totalAfn = Math.round(
    (ticket.netWeightKg / 1000) * ticket.unitPriceAfnPerMt
  );
  if (lang === "fa") {
    return [
      `بارنامه رسمی معدن نمک هرات (کانته)`,
      `شماره تکت: ${ticket.ticketNumber}`,
      `موتر: ${ticket.truckPlate} | راننده: ${ticket.driverName}`,
      `مشتری: ${ticket.counterpartyName}`,
      `نوع نمک: ${ticket.saltGrade}`,
      `وزن پر: ${ticket.grossWeightKg.toLocaleString()} kg | وزن خالی: ${ticket.tareWeightKg.toLocaleString()} kg`,
      `وزن خالص: ${ticket.netWeightKg.toLocaleString()} kg (${netMt} تن)`,
      `ارزش کل: ${totalAfn.toLocaleString()} AFN (${ticket.paymentMethod || "—"})`,
      `مهر امنیتی: ${ticket.qrPayloadHash}`,
    ].join("\n");
  }
  if (lang === "ps") {
    return [
      `د هرات د مالګې کان رسمي بارنامه`,
      `د ټکټ نمبر: ${ticket.ticketNumber}`,
      `موټر: ${ticket.truckPlate} | چلوونکی: ${ticket.driverName}`,
      `پیرودونکی: ${ticket.counterpartyName}`,
      `د مالګې ډول: ${ticket.saltGrade}`,
      `ډک وزن: ${ticket.grossWeightKg.toLocaleString()} kg | تش وزن: ${ticket.tareWeightKg.toLocaleString()} kg`,
      `خالص وزن: ${ticket.netWeightKg.toLocaleString()} kg (${netMt} ټنه)`,
      `ټول ارزښت: ${totalAfn.toLocaleString()} AFN (${ticket.paymentMethod || "—"})`,
      `خوندي مهر: ${ticket.qrPayloadHash}`,
    ].join("\n");
  }
  return [
    `HERAT SALT MINE — OFFICIAL WAYBILL`,
    `Ticket: ${ticket.ticketNumber}`,
    `Truck: ${ticket.truckPlate} | Driver: ${ticket.driverName}`,
    `Buyer: ${ticket.counterpartyName}`,
    `Salt Grade: ${ticket.saltGrade}`,
    `Gross: ${ticket.grossWeightKg.toLocaleString()} kg | Tare: ${ticket.tareWeightKg.toLocaleString()} kg`,
    `Net Weight: ${ticket.netWeightKg.toLocaleString()} kg (${netMt} MT)`,
    `Total Value: ${totalAfn.toLocaleString()} AFN (${ticket.paymentMethod || "—"})`,
    `SHA-256 Seal: ${ticket.qrPayloadHash}`,
  ].join("\n");
}

export function formatInvoiceWhatsAppText(
  invoice: InvoiceRecord,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
): string {
  const total = formatMoneySimple(invoice.totalAfn, currency, usdToAfn);
  const paid = formatMoneySimple(invoice.paidAfn, currency, usdToAfn);
  const due = formatMoneySimple(
    Math.max(invoice.totalAfn - invoice.paidAfn, 0),
    currency,
    usdToAfn
  );
  const issued = invoice.issuedAt.slice(0, 10);
  if (lang === "fa") {
    return [
      `بل فروش معدن نمک هرات`,
      `شماره بل: ${invoice.invoiceNumber} | تکت: ${invoice.ticketNumber}`,
      `مشتری: ${invoice.customerName}`,
      `تاریخ صدور: ${issued} | مقدار: ${invoice.quantityMt.toFixed(2)} تن`,
      `مبلغ کل: ${total}`,
      `پرداخت‌شده: ${paid}`,
      `باقی‌مانده: ${due}`,
      `وضعیت: ${invoice.status}`,
    ].join("\n");
  }
  if (lang === "ps") {
    return [
      `د هرات د مالګې کان د پلور بل`,
      `د بل نمبر: ${invoice.invoiceNumber} | ټکټ: ${invoice.ticketNumber}`,
      `پیرودونکی: ${invoice.customerName}`,
      `نېټه: ${issued} | اندازه: ${invoice.quantityMt.toFixed(2)} ټنه`,
      `ټول مبلغ: ${total}`,
      `تادیه شوی: ${paid}`,
      `پاتې حساب: ${due}`,
      `حالت: ${invoice.status}`,
    ].join("\n");
  }
  return [
    `HERAT SALT MINE — OFFICIAL INVOICE`,
    `Invoice No: ${invoice.invoiceNumber} | Ticket: ${invoice.ticketNumber}`,
    `Customer: ${invoice.customerName}`,
    `Issued: ${issued} | Qty: ${invoice.quantityMt.toFixed(2)} MT`,
    `Total: ${total}`,
    `Paid: ${paid}`,
    `Balance Due: ${due}`,
    `Status: ${invoice.status}`,
  ].join("\n");
}

export function formatReceiptWhatsAppText(
  entry: FinancialEntry,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
): string {
  const amount = formatMoneySimple(entry.amountAfnEquiv, currency, usdToAfn);
  const dateStr = entry.recordedAt.slice(0, 10);
  const ref = entry.hawalaCode || entry.bankRef || "";
  if (lang === "fa") {
    return [
      `رسید مالی معدن نمک هرات`,
      `تاریخ: ${dateStr} | روش: ${entry.method}`,
      `طرف حساب: ${entry.counterparty}`,
      `مبلغ: ${amount}`,
      ref ? `مرجع حواله/بانک: ${ref}` : "",
      entry.hawalaSarafName ? `صراف: ${entry.hawalaSarafName}` : "",
      `نوع: ${entry.entryType}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (lang === "ps") {
    return [
      `د هرات د مالګې کان مالي رسید`,
      `نېټه: ${dateStr} | طریقه: ${entry.method}`,
      `حساب لرونکی: ${entry.counterparty}`,
      `مبلغ: ${amount}`,
      ref ? `د حوالې/بانک مرجع: ${ref}` : "",
      entry.hawalaSarafName ? `صراف: ${entry.hawalaSarafName}` : "",
      `ډول: ${entry.entryType}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    `HERAT SALT MINE — PAYMENT RECEIPT`,
    `Date: ${dateStr} | Method: ${entry.method}`,
    `Party: ${entry.counterparty}`,
    `Amount: ${amount}`,
    ref ? `Reference: ${ref}` : "",
    entry.hawalaSarafName ? `Saraf: ${entry.hawalaSarafName}` : "",
    `Type: ${entry.entryType}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatBuyerStatementText(params: {
  customer: CustomerAccount;
  tickets: WeighbridgeTicket[];
  invoices: InvoiceRecord[];
  payments: FinancialEntry[];
  currency: CurrencyCode;
  usdToAfn: number;
  lang: LangCode;
}): string {
  const { customer, tickets, invoices, payments, currency, usdToAfn, lang } =
    params;
  const totalMt = tickets.reduce((s, t) => s + t.netWeightKg / 1000, 0);
  const totalBilled = invoices.reduce((s, i) => s + i.totalAfn, 0);
  const totalPaid = payments.reduce((s, p) => s + p.amountAfnEquiv, 0);
  const bal = formatMoneySimple(customer.outstandingAfn, currency, usdToAfn);
  const billedStr = formatMoneySimple(totalBilled, currency, usdToAfn);
  const paidStr = formatMoneySimple(totalPaid, currency, usdToAfn);

  if (lang === "fa") {
    return [
      `صورت‌حساب مشتری — معدن نمک هرات`,
      `مشتری: ${customer.companyName} (${customer.code})`,
      `تعداد بارگیری: ${tickets.length} (${totalMt.toFixed(2)} تن)`,
      `مجموع بل‌ها: ${billedStr}`,
      `مجموع پرداختی: ${paidStr}`,
      `باقی‌مانده فعلی: ${bal}`,
    ].join("\n");
  }
  if (lang === "ps") {
    return [
      `د پیرودونکي صورت‌حساب — د هرات د مالګې کان`,
      `پیرودونکی: ${customer.companyName} (${customer.code})`,
      `بار شوي موټرونه: ${tickets.length} (${totalMt.toFixed(2)} ټنه)`,
      `ټول بلونه: ${billedStr}`,
      `ټول تادیه شوي: ${paidStr}`,
      `پاتې حساب: ${bal}`,
    ].join("\n");
  }
  return [
    `BUYER STATEMENT — HERAT SALT MINE`,
    `Buyer: ${customer.companyName} (${customer.code})`,
    `Loads: ${tickets.length} (${totalMt.toFixed(2)} MT)`,
    `Total Billed: ${billedStr}`,
    `Total Paid: ${paidStr}`,
    `Remaining Balance: ${bal}`,
  ].join("\n");
}

export interface ShiftSummaryData {
  date: string;
  extractedMt: number;
  processedMt: number;
  dispatchedMt: number;
  activeTickets: number;
  dispatchRevenueAfn: number;
  collectedAfn: number;
  expensesAfn: number;
  dieselUsedL: number;
  pendingVoids: number;
}

export function formatShiftSummaryText(
  summary: ShiftSummaryData,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
): string {
  const rev = formatMoneySimple(summary.dispatchRevenueAfn, currency, usdToAfn);
  const col = formatMoneySimple(summary.collectedAfn, currency, usdToAfn);
  const exp = formatMoneySimple(summary.expensesAfn, currency, usdToAfn);

  if (lang === "fa") {
    return [
      `گزارش پایان شیفت — معدن نمک هرات (${summary.date})`,
      `• استخراج خام: ${summary.extractedMt.toFixed(1)} تن`,
      `• تولید تصفیه‌شده: ${summary.processedMt.toFixed(1)} تن`,
      `• ارسال‌شده (کانته): ${summary.dispatchedMt.toFixed(2)} تن (${summary.activeTickets} تکت)`,
      `• ارزش فروش/ارسال: ${rev}`,
      `• پول نقد و حواله دریافتی: ${col}`,
      `• مصارف ثبت‌شده: ${exp}`,
      `• دیزل مصرف‌شده: ${summary.dieselUsedL.toLocaleString()} لیتر`,
      `• ابطال منتظر تأیید: ${summary.pendingVoids}`,
    ].join("\n");
  }
  if (lang === "ps") {
    return [
      `د شیفټ پای راپور — د هرات د مالګې کان (${summary.date})`,
      `• خام استخراج: ${summary.extractedMt.toFixed(1)} ټنه`,
      `• تصفیه شوی تولید: ${summary.processedMt.toFixed(1)} ټنه`,
      `• لېږل شوی (کانټه): ${summary.dispatchedMt.toFixed(2)} ټنه (${summary.activeTickets} ټکټه)`,
      `• د پلور ارزښت: ${rev}`,
      `• راټولې شوې نغدې/حوالې: ${col}`,
      `• ثبت شوي لګښتونه: ${exp}`,
      `• لګول شوی ډیزل: ${summary.dieselUsedL.toLocaleString()} لیټره`,
      `• انتظار لغوه غوښتنې: ${summary.pendingVoids}`,
    ].join("\n");
  }
  return [
    `END-OF-SHIFT SUMMARY — HERAT SALT MINE (${summary.date})`,
    `• Raw Extracted: ${summary.extractedMt.toFixed(1)} MT`,
    `• Refined Output: ${summary.processedMt.toFixed(1)} MT`,
    `• Dispatched (Kanta): ${summary.dispatchedMt.toFixed(2)} MT (${summary.activeTickets} tickets)`,
    `• Dispatch Value: ${rev}`,
    `• Cash / Hawala Collected: ${col}`,
    `• Mine Expenses: ${exp}`,
    `• Diesel Consumed: ${summary.dieselUsedL.toLocaleString()} L`,
    `• Pending Void Approvals: ${summary.pendingVoids}`,
  ].join("\n");
}

function getLogoUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/logo.png`;
  }
  return "/logo.png";
}

function wrapPrintableDocument(params: {
  title: string;
  subtitle: string;
  lang: LangCode;
  bodyHtml: string;
}): string {
  const isRtl = params.lang === "fa" || params.lang === "ps";
  const dir = isRtl ? "rtl" : "ltr";
  const logoUrl = getLogoUrl();
  const printLabel =
    params.lang === "fa"
      ? "چاپ / ذخیره PDF"
      : params.lang === "ps"
      ? "چاپ / PDF خوندي کول"
      : "Print / Save as PDF";
  return `<!DOCTYPE html>
<html lang="${escapeHtml(params.lang)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: system-ui, Tahoma, Arial, sans-serif; max-width: 780px; margin: 0 auto; padding: 24px; color: #16181c; background: #fff; line-height: 1.55; font-size: 13px; }
    .toolbar { display: flex; justify-content: flex-end; margin-bottom: 16px; }
    .print-btn { background: #1c1917; color: #fff; border: 0; border-radius: 8px; padding: 8px 16px; font-weight: 600; cursor: pointer; }
    .hdr { border-bottom: 2px solid #b45309; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .hdr-brand { display: flex; align-items: center; gap: 12px; }
    .hdr-logo { width: 48px; height: 48px; border-radius: 9999px; object-fit: contain; border: 1.5px solid #d4a84b; background: #fff; flex-shrink: 0; }
    .brand { font-size: 18px; font-weight: 800; color: #1c1917; }
    .sub { font-size: 12px; color: #57534e; margin-top: 2px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
    .box { border: 1px solid #e7e5e4; border-radius: 8px; padding: 10px 12px; background: #fafaf9; }
    .lbl { font-size: 11px; color: #78716c; text-transform: uppercase; letter-spacing: 0.04em; }
    .val { font-size: 15px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #e7e5e4; padding: 7px 8px; text-align: start; font-size: 12px; }
    th { background: #f5f5f4; color: #57534e; font-weight: 700; }
    .mono { font-family: ui-monospace, Menlo, monospace; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px dashed #d6d3d1; font-size: 11px; color: #78716c; display: flex; justify-content: space-between; }
    @media print { .toolbar { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="toolbar"><button class="print-btn" onclick="window.print()">${escapeHtml(printLabel)}</button></div>
  <div class="hdr">
    <div class="hdr-brand">
      <img src="${escapeHtml(logoUrl)}" alt="Herat Salt Mine ERP" class="hdr-logo" onerror="this.style.display='none'" />
      <div>
        <div class="brand">${escapeHtml(params.title)}</div>
        <div class="sub">${escapeHtml(params.subtitle)}</div>
      </div>
    </div>
    <div class="sub mono">${escapeHtml(new Date().toLocaleString())}</div>
  </div>
  ${params.bodyHtml}
  <div class="footer">
    <span>Herat Salt Mine Industrial ERP — Ghoryan &amp; Herat</span>
    <span>MoMP &amp; Financial Audit Copy</span>
  </div>
</body>
</html>`;
}

export function downloadInvoicePrintableHtml(
  invoice: InvoiceRecord,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
) {
  const dueAfn = Math.max(invoice.totalAfn - invoice.paidAfn, 0);
  const html = wrapPrintableDocument({
    title: `Invoice ${invoice.invoiceNumber}`,
    subtitle: `${invoice.customerName} — ${invoice.status}`,
    lang,
    bodyHtml: `
      <div class="grid">
        <div class="box"><div class="lbl">Invoice No</div><div class="val mono">${escapeHtml(invoice.invoiceNumber)}</div></div>
        <div class="box"><div class="lbl">Customer</div><div class="val">${escapeHtml(invoice.customerName)}</div></div>
        <div class="box"><div class="lbl">Ticket / Quantity</div><div class="val mono">${escapeHtml(invoice.ticketNumber)} (${invoice.quantityMt.toFixed(2)} MT)</div></div>
        <div class="box"><div class="lbl">Issued Date</div><div class="val mono">${escapeHtml(invoice.issuedAt.slice(0, 10))}</div></div>
      </div>
      <table>
        <thead><tr><th>Summary</th><th>Amount</th></tr></thead>
        <tbody>
          <tr><td>Total Invoice Amount</td><td class="mono"><strong>${escapeHtml(formatMoneySimple(invoice.totalAfn, currency, usdToAfn))}</strong></td></tr>
          <tr><td>Paid to Date</td><td class="mono">${escapeHtml(formatMoneySimple(invoice.paidAfn, currency, usdToAfn))}</td></tr>
          <tr><td>Remaining Balance Due</td><td class="mono"><strong>${escapeHtml(formatMoneySimple(dueAfn, currency, usdToAfn))}</strong></td></tr>
        </tbody>
      </table>
    `,
  });
  downloadBlobFile(
    `Invoice-${invoice.invoiceNumber}.html`,
    html,
    "text/html;charset=utf-8"
  );
}

export function downloadReceiptPrintableHtml(
  entry: FinancialEntry,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
) {
  const dateStr = entry.recordedAt.slice(0, 10);
  const ref = entry.hawalaCode || entry.bankRef || "—";
  const html = wrapPrintableDocument({
    title: `Payment Receipt — ${entry.counterparty}`,
    subtitle: `${dateStr} | ${entry.method}`,
    lang,
    bodyHtml: `
      <div class="grid">
        <div class="box"><div class="lbl">Counterparty</div><div class="val">${escapeHtml(entry.counterparty)}</div></div>
        <div class="box"><div class="lbl">Amount</div><div class="val mono">${escapeHtml(formatMoneySimple(entry.amountAfnEquiv, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Payment Method</div><div class="val">${escapeHtml(entry.method)}</div></div>
        <div class="box"><div class="lbl">Reference / Hawala</div><div class="val mono">${escapeHtml(ref)}</div></div>
      </div>
      <div class="box">
        <div class="lbl">Entry Type / Recorded By</div>
        <div class="val" style="font-size:13px;font-weight:500;">${escapeHtml(entry.entryType)} — ${escapeHtml(entry.recordedBy)}${entry.hawalaSarafName ? ` (Saraf: ${escapeHtml(entry.hawalaSarafName)})` : ""}</div>
      </div>
    `,
  });
  downloadBlobFile(
    `Receipt-${dateStr}-${entry.id}.html`,
    html,
    "text/html;charset=utf-8"
  );
}

export function downloadBuyerStatementHtml(params: {
  customer: CustomerAccount;
  tickets: WeighbridgeTicket[];
  invoices: InvoiceRecord[];
  payments: FinancialEntry[];
  currency: CurrencyCode;
  usdToAfn: number;
  lang: LangCode;
}) {
  const { customer, tickets, invoices, payments, currency, usdToAfn, lang } =
    params;
  const totalMt = tickets.reduce((s, t) => s + t.netWeightKg / 1000, 0);
  const totalBilled = invoices.reduce((s, i) => s + i.totalAfn, 0);
  const totalPaid = payments.reduce((s, p) => s + p.amountAfnEquiv, 0);

  const ticketRows = tickets
    .map(
      (t) =>
        `<tr><td class="mono">${escapeHtml(t.ticketNumber)}</td><td class="mono">${escapeHtml(t.truckPlate)}</td><td>${escapeHtml(t.saltGrade)}</td><td class="mono">${(t.netWeightKg / 1000).toFixed(2)} MT</td></tr>`
    )
    .join("");

  const paymentRows = payments
    .map(
      (p) =>
        `<tr><td class="mono">${escapeHtml(p.recordedAt.slice(0, 10))}</td><td>${escapeHtml(p.method)}</td><td class="mono">${escapeHtml(p.hawalaCode || p.bankRef || "—")}</td><td class="mono">${escapeHtml(formatMoneySimple(p.amountAfnEquiv, currency, usdToAfn))}</td></tr>`
    )
    .join("");

  const html = wrapPrintableDocument({
    title: `Buyer Statement — ${customer.companyName}`,
    subtitle: `${customer.code} | ${customer.customerType} | Phone: ${customer.phone || "—"}`,
    lang,
    bodyHtml: `
      <div class="grid">
        <div class="box"><div class="lbl">Dispatched Tonnage</div><div class="val mono">${totalMt.toFixed(2)} MT (${tickets.length} loads)</div></div>
        <div class="box"><div class="lbl">Total Billed</div><div class="val mono">${escapeHtml(formatMoneySimple(totalBilled, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Total Paid</div><div class="val mono">${escapeHtml(formatMoneySimple(totalPaid, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Remaining Balance</div><div class="val mono">${escapeHtml(formatMoneySimple(customer.outstandingAfn, currency, usdToAfn))}</div></div>
      </div>
      <h3>Weighbridge Loads</h3>
      <table>
        <thead><tr><th>Ticket</th><th>Plate</th><th>Grade</th><th>Net Weight</th></tr></thead>
        <tbody>${ticketRows || '<tr><td colspan="4">—</td></tr>'}</tbody>
      </table>
      <h3>Payment Receipts</h3>
      <table>
        <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead>
        <tbody>${paymentRows || '<tr><td colspan="4">—</td></tr>'}</tbody>
      </table>
    `,
  });
  downloadBlobFile(
    `Statement-${customer.companyName.replace(/\s+/g, "-")}.html`,
    html,
    "text/html;charset=utf-8"
  );
}

export function downloadShiftSummaryHtml(
  summary: ShiftSummaryData,
  currency: CurrencyCode,
  usdToAfn: number,
  lang: LangCode
) {
  const html = wrapPrintableDocument({
    title: `End-of-Shift Closing Report (${summary.date})`,
    subtitle: "Herat Salt Mine — Daily Operations & Finance Summary",
    lang,
    bodyHtml: `
      <div class="grid">
        <div class="box"><div class="lbl">Raw Extracted</div><div class="val mono">${summary.extractedMt.toFixed(1)} MT</div></div>
        <div class="box"><div class="lbl">Refined Output</div><div class="val mono">${summary.processedMt.toFixed(1)} MT</div></div>
        <div class="box"><div class="lbl">Dispatched (Kanta)</div><div class="val mono">${summary.dispatchedMt.toFixed(2)} MT (${summary.activeTickets} tickets)</div></div>
        <div class="box"><div class="lbl">Dispatch Value</div><div class="val mono">${escapeHtml(formatMoneySimple(summary.dispatchRevenueAfn, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Cash / Hawala Collected</div><div class="val mono">${escapeHtml(formatMoneySimple(summary.collectedAfn, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Mine Expenses</div><div class="val mono">${escapeHtml(formatMoneySimple(summary.expensesAfn, currency, usdToAfn))}</div></div>
        <div class="box"><div class="lbl">Diesel Consumed</div><div class="val mono">${summary.dieselUsedL.toLocaleString()} L</div></div>
        <div class="box"><div class="lbl">Pending Void Approvals</div><div class="val mono">${summary.pendingVoids}</div></div>
      </div>
    `,
  });
  downloadBlobFile(
    `Shift-Summary-${summary.date}.html`,
    html,
    "text/html;charset=utf-8"
  );
}

/**
 * Generates an 80mm thermal gate-pass waybill HTML document and downloads it
 * (with an inline print button so it works cleanly inside sandboxed iframes).
 */
export function printThermalWaybillPdf(
  ticket: WeighbridgeTicket,
  lang: LangCode
) {
  const isRtl = lang === "fa" || lang === "ps";
  const dir = isRtl ? "rtl" : "ltr";
  const logoUrl = getLogoUrl();
  const title =
    lang === "fa"
      ? "بارنامه رسمی معدن نمک هرات (کانته)"
      : lang === "ps"
      ? "د هرات د مالګې کان رسمي بارنامه"
      : "HERAT SALT MINE — OFFICIAL KANTA WAYBILL";

  const html = `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ticket.ticketNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: system-ui, Tahoma, Arial, sans-serif; width: 72mm; margin: 12px auto; color: #000; font-size: 11px; line-height: 1.45; }
    .toolbar { text-align: center; margin-bottom: 8px; }
    .toolbar button { background: #111; color: #fff; border: 0; border-radius: 6px; padding: 6px 12px; cursor: pointer; font-weight: 600; }
    .hdr { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px; }
    .hdr-logo { width: 42px; height: 42px; border-radius: 9999px; object-fit: contain; margin: 0 auto 4px; display: block; border: 1px solid #d4a84b; }
    .row { display: flex; justify-content: space-between; border-bottom: 1px dotted #ccc; padding: 2px 0; }
    .mono { font-family: monospace; font-weight: 700; }
    .net { text-align: center; border: 1.5px solid #000; padding: 6px; margin: 8px 0; font-size: 14px; font-weight: 700; }
    .seal { text-align: center; font-family: monospace; font-size: 10px; border-top: 1px dashed #000; padding-top: 6px; margin-top: 6px; }
    @media print { .toolbar { display: none; } body { margin: 0 auto; } }
  </style>
</head>
<body>
  <div class="toolbar"><button onclick="window.print()">Print / Save PDF</button></div>
  <div class="hdr">
    <img src="${escapeHtml(logoUrl)}" alt="Herat Salt Mine ERP" class="hdr-logo" onerror="this.style.display='none'" />
    <div style="font-weight:700;font-size:13px">${title}</div>
    <div class="mono">${escapeHtml(ticket.ticketNumber)} | ${escapeHtml(ticket.scaleDeviceId)}</div>
    <div>${escapeHtml(new Date(ticket.weighOutAt).toLocaleString())}</div>
  </div>
  <div class="row"><span>Plate:</span><span class="mono">${escapeHtml(ticket.truckPlate)}</span></div>
  <div class="row"><span>Driver:</span><span>${escapeHtml(ticket.driverName)}</span></div>
  <div class="row"><span>Tazkira:</span><span class="mono">${escapeHtml(ticket.driverTazkira)}</span></div>
  <div class="row"><span>Buyer:</span><span>${escapeHtml(ticket.counterpartyName)}</span></div>
  <div class="row"><span>Grade:</span><span>${escapeHtml(ticket.saltGrade)}</span></div>
  <div class="row"><span>Dest:</span><span>${escapeHtml(ticket.destinationType)}</span></div>
  <div class="row"><span>Gross:</span><span class="mono">${ticket.grossWeightKg.toLocaleString()} kg</span></div>
  <div class="row"><span>Tare:</span><span class="mono">${ticket.tareWeightKg.toLocaleString()} kg</span></div>
  <div class="net">NET: ${ticket.netWeightKg.toLocaleString()} kg (${(ticket.netWeightKg / 1000).toFixed(2)} MT)</div>
  <div class="row"><span>FX Lock:</span><span class="mono">1 USD = ${ticket.lockedUsdToAfn} AFN</span></div>
  <div class="row"><span>Payment:</span><span>${escapeHtml(ticket.paymentMethod || "—")} ${escapeHtml(ticket.hawalaRef || "")}</span></div>
  <div class="seal">
    MoMP &amp; Herat Customs Verification<br/>
    SHA256: ${escapeHtml(ticket.qrPayloadHash)}
  </div>
</body>
</html>`;

  downloadBlobFile(
    `Waybill-${ticket.ticketNumber}.html`,
    html,
    "text/html;charset=utf-8"
  );
}
