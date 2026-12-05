import type { ActiveTab } from "@/lib/navigation";
import type { LangCode } from "@/types/erp";

export interface EasyUxDict {
  nav: {
    simpleView: string;
    allTools: string;
    moreTools: string;
    hideMoreTools: string;
    quickSearchPlaceholder: string;
    quickSearchTitle: string;
    quickSearchEmpty: string;
    guideBtn: string;
    connectionLabel: string;
    workOffline: string;
    switchAccount: string;
    signInSimple: string;
    showHint: string;
    hideHint: string;
    everydayTasks: string;
    otherModules: string;
  };
  home: {
    greeting: string;
    subGreeting: string;
    whatToDo: string;
    actionWeighTitle: string;
    actionWeighDesc: string;
    actionExtractTitle: string;
    actionExtractDesc: string;
    actionFinanceTitle: string;
    actionFinanceDesc: string;
    actionReportsTitle: string;
    actionReportsDesc: string;
    actionProcessingTitle: string;
    actionProcessingDesc: string;
    actionHrTitle: string;
    actionHrDesc: string;
    showMoreStats: string;
    hideMoreStats: string;
    todaysSummary: string;
  };
  wizard: {
    stepOf: string;
    next: string;
    back: string;
    optionalDetails: string;
    hideOptionalDetails: string;
    recentPlates: string;
    recentBuyers: string;
    useSuggested: string;
    weighStep1: string;
    weighStep2: string;
    weighStep3: string;
    weighStep1Hint: string;
    weighStep2Hint: string;
    weighStep3Hint: string;
    grossMustExceedTare: string;
    quickAddTonnage: string;
    pickZone: string;
    equipmentFuelOptional: string;
    whoPaid: string;
    fillFullBalance: string;
    balanceOwed: string;
    typeCustomerPaid: string;
    typePaySupplier: string;
    typePayRoyalty: string;
  };
  guide: {
    title: string;
    subtitle: string;
    close: string;
    tipShortcut: string;
    steps: Array<{
      tab: ActiveTab;
      title: string;
      summary: string;
      howTo: string;
    }>;
  };
  alerts: {
    title: string;
    subtitle: string;
    allClear: string;
    lowStock: string;
    pendingVoid: string;
    nearCreditLimit: string;
    unpaidBills: string;
    fleetServiceDue: string;
    reviewNow: string;
  };
  share: {
    printPdf: string;
    downloadSheet: string;
    whatsapp: string;
    copyText: string;
    copied: string;
    receipt: string;
    invoiceDoc: string;
    statementDoc: string;
  };
  verifier: {
    button: string;
    title: string;
    subtitle: string;
    placeholder: string;
    checkBtn: string;
    validTitle: string;
    voidPendingTitle: string;
    voidedTitle: string;
    tamperedTitle: string;
    notFoundTitle: string;
    notFoundDesc: string;
    tamperedDesc: string;
    sealMatched: string;
    sealMismatch: string;
    pendingTitle: string;
    lookupTitle: string;
    sealUnchecked: string;
    sampleHint: string;
  };
  statement: {
    viewStatement: string;
    title: string;
    loadsCount: string;
    totalBilled: string;
    totalPaid: string;
    remainingBalance: string;
    recentLoads: string;
    invoicesList: string;
    paymentsList: string;
    noLoads: string;
    noInvoices: string;
    noPayments: string;
  };
  shiftReport: {
    button: string;
    title: string;
    subtitle: string;
    extracted: string;
    processed: string;
    dispatched: string;
    ticketsCount: string;
    revenue: string;
    collected: string;
    expenses: string;
    dieselUsed: string;
    pendingVoids: string;
  };
  forms: {
    quickPresets: string;
    recoveryPreview: string;
    shrinkagePreview: string;
    iodineOk: string;
    iodineCheck: string;
    selectWorker: string;
    selectShift: string;
    shiftDay: string;
    shiftNight: string;
    selectPpeKit: string;
    ppeKitFull: string;
    ppeKitRespirator: string;
    ppeKitHelmet: string;
    logAttendanceBtn: string;
    issuePpeBtn: string;
    backupTitle: string;
    backupDesc: string;
    backupJsonBtn: string;
    backupExcelBtn: string;
    backupSuccess: string;
  };
  pageHints: Record<ActiveTab, string>;
  searchKeywords: Record<ActiveTab, string>;
}

const EASY_UX_EN: EasyUxDict = {
  nav: {
    simpleView: "Simple View",
    allTools: "All Tools",
    moreTools: "More tools",
    hideMoreTools: "Show fewer tools",
    quickSearchPlaceholder: "Find a task or page…",
    quickSearchTitle: "Jump to any page or task",
    quickSearchEmpty: "No matching page found. Try searching 'truck', 'salt', 'money', or 'staff'.",
    guideBtn: "Help",
    connectionLabel: "Connection",
    workOffline: "Work offline",
    switchAccount: "Switch account",
    signInSimple: "Sign in",
    showHint: "Show page tip",
    hideHint: "Hide tip",
    everydayTasks: "Everyday",
    otherModules: "More tools",
  },
  home: {
    greeting: "Welcome back",
    subGreeting: "Pick a task below to get started, or check today's numbers at a glance.",
    whatToDo: "What would you like to do?",
    actionWeighTitle: "Weigh a Truck",
    actionWeighDesc: "Create a new scale ticket & printable QR waybill in 3 simple steps",
    actionExtractTitle: "Log Salt Extraction",
    actionExtractDesc: "Record today's raw salt tonnage from a quarry zone",
    actionFinanceTitle: "Record a Payment",
    actionFinanceDesc: "Log customer cash, Hawala, bank transfer, or settle an invoice",
    actionReportsTitle: "Reports & Export",
    actionReportsDesc: "View daily summaries, profit reports, or download Excel sheets",
    actionProcessingTitle: "Salt Processing & Stock",
    actionProcessingDesc: "Record refining batches or move salt between warehouses",
    actionHrTitle: "Staff & Safety",
    actionHrDesc: "Mark worker attendance, manage payroll, or log a safety check",
    showMoreStats: "Show detailed charts & metrics",
    hideMoreStats: "Hide detailed metrics",
    todaysSummary: "Today's overview",
  },
  wizard: {
    stepOf: "Step {current} of {total}",
    next: "Next",
    back: "Back",
    optionalDetails: "More options (optional)",
    hideOptionalDetails: "Hide extra options",
    recentPlates: "Recent trucks:",
    recentBuyers: "Recent buyers:",
    useSuggested: "Use suggested price",
    weighStep1: "Truck & Buyer",
    weighStep2: "Salt & Weight",
    weighStep3: "Price & Issue",
    weighStep1Hint: "Enter the truck plate, driver, and buyer — or tap a recent one to fill automatically.",
    weighStep2Hint: "Choose the salt grade and enter loaded (Gross) and empty (Tare) truck weights.",
    weighStep3Hint: "Confirm the price per metric ton and payment method, then issue the ticket.",
    grossMustExceedTare: "Loaded weight (Gross) must be higher than empty weight (Tare).",
    quickAddTonnage: "Quick amounts:",
    pickZone: "1. Select quarry zone",
    equipmentFuelOptional: "Equipment, fuel & notes (optional)",
    whoPaid: "Select buyer or enter name",
    fillFullBalance: "Fill full balance",
    balanceOwed: "Owes",
    typeCustomerPaid: "Customer Paid Us",
    typePaySupplier: "Pay a Supplier",
    typePayRoyalty: "Pay MoMP Royalty",
  },
  guide: {
    title: "Quick Start Guide",
    subtitle: "Everything you need for daily mine work in plain steps.",
    close: "Done",
    tipShortcut: "Tip: Press Ctrl + K (or click Search in the sidebar) anytime to jump straight to any screen.",
    steps: [
      {
        tab: "weighbridge",
        title: "1. Weighing Trucks (Kanta)",
        summary: "Use this whenever a truck enters or leaves with salt.",
        howTo: "Click 'New Ticket', enter truck plate & buyer, type Gross & Tare weights (Net weight calculates automatically), confirm price, and print the QR waybill.",
      },
      {
        tab: "extraction",
        title: "2. Daily Quarry Extraction",
        summary: "Log how many tons were dug from each salt pit today.",
        howTo: "Click 'Log Extraction', pick the quarry zone, tap or type the metric tons extracted, enter the crew lead, and save.",
      },
      {
        tab: "finance",
        title: "3. Collecting Payments & Invoices",
        summary: "Track who owes money and record cash, Hawala, or bank transfers.",
        howTo: "Click 'Record Payment' to log incoming money, or click 'Settle Balance' next to any unpaid invoice to mark it paid in one click.",
      },
      {
        tab: "processing",
        title: "4. Refining & Warehouse Stock",
        summary: "Track raw salt turned into iodized 25kg/50kg bags and warehouse transfers.",
        howTo: "Record a processing batch when raw salt is refined, or transfer stock from Ghoryan mine to Herat City depot.",
      },
      {
        tab: "reports",
        title: "5. Daily Reports & Excel",
        summary: "Download clean summaries for management or government inspections.",
        howTo: "Open Reports to view revenue, buyer balances, and expenses, or export everything to Excel with one click.",
      },
    ],
  },
  alerts: {
    title: "Needs Attention",
    subtitle: "Urgent mine items requiring action today",
    allClear: "Everything looks good — no urgent alerts right now.",
    lowStock: "{count} store item(s) below reorder level",
    pendingVoid: "{count} weighbridge void request(s) awaiting approval",
    nearCreditLimit: "{count} buyer(s) near or over credit limit",
    unpaidBills: "{count} unpaid supplier bill(s) open",
    fleetServiceDue: "{count} machine(s) due for service or down",
    reviewNow: "Review",
  },
  share: {
    printPdf: "Print / Save PDF",
    downloadSheet: "Download Printable Sheet",
    whatsapp: "WhatsApp",
    copyText: "Copy for WhatsApp",
    copied: "Copied to clipboard for WhatsApp",
    receipt: "Receipt",
    invoiceDoc: "Print Invoice",
    statementDoc: "Download Statement",
  },
  verifier: {
    button: "Verify Ticket / QR",
    title: "Gate Ticket & QR Verifier",
    subtitle: "Type a ticket number (e.g. KNT-...) or paste scanned QR text to verify load weight and seal.",
    placeholder: "Enter KNT-2026-... or paste scanned QR JSON",
    checkBtn: "Verify",
    validTitle: "Authentic Active Ticket",
    voidPendingTitle: "Warning: Void Approval Pending",
    voidedTitle: "INVALID — Ticket Voided",
    tamperedTitle: "TAMPER ALERT — QR Does Not Match",
    notFoundTitle: "Ticket Not Found",
    notFoundDesc: "No weighbridge record matches that ticket number in this system.",
    tamperedDesc: "The scanned weight or SHA-256 seal differs from the official weighbridge record.",
    sealMatched: "SHA-256 seal & weight verified",
    sealMismatch: "QR payload mismatch detected",
    pendingTitle: "Offline Waybill — Server Verification Pending",
    lookupTitle: "Record Found — QR Seal Not Checked",
    sealUnchecked: "Seal not cryptographically checked",
    sampleHint: "Tip: Click any active ticket below to test verification.",
  },
  statement: {
    viewStatement: "View Statement",
    title: "Buyer Statement & History",
    loadsCount: "Truck Loads",
    totalBilled: "Total Billed",
    totalPaid: "Total Paid",
    remainingBalance: "Remaining Balance",
    recentLoads: "Weighbridge Loads",
    invoicesList: "Invoices",
    paymentsList: "Payment Receipts",
    noLoads: "No weighbridge tickets linked to this buyer yet.",
    noInvoices: "No invoices recorded for this buyer yet.",
    noPayments: "No payments recorded for this buyer yet.",
  },
  shiftReport: {
    button: "End-of-Shift Report",
    title: "End-of-Shift Closing Summary",
    subtitle: "One-click daily operational & cash summary ready to print or share with management.",
    extracted: "Extracted (Raw)",
    processed: "Refined Output",
    dispatched: "Dispatched (Net)",
    ticketsCount: "Active Tickets",
    revenue: "Dispatch Value",
    collected: "Cash / Hawala Collected",
    expenses: "Mine Expenses",
    dieselUsed: "Diesel Consumed",
    pendingVoids: "Pending Void Approvals",
  },
  forms: {
    quickPresets: "Quick tonnage:",
    recoveryPreview: "Yield",
    shrinkagePreview: "Shrinkage",
    iodineOk: "Within WHO standard (30–60 ppm)",
    iodineCheck: "Check WHO range (30–60 ppm)",
    selectWorker: "Worker",
    selectShift: "Shift",
    shiftDay: "Day Shift",
    shiftNight: "Night Shift",
    selectPpeKit: "Safety Gear Kit",
    ppeKitFull: "Full Kit (Helmet, Vest, Mask, Gloves, Boots)",
    ppeKitRespirator: "Respirator Mask + Safety Gloves",
    ppeKitHelmet: "Hard Hat + High-Vis Vest",
    logAttendanceBtn: "Check In Worker",
    issuePpeBtn: "Issue PPE Kit",
    backupTitle: "One-Click Data Backup",
    backupDesc: "Download a full timestamped JSON snapshot of all ERP records or an Excel audit workbook before closing the day.",
    backupJsonBtn: "Download JSON Backup",
    backupExcelBtn: "Export Excel Workbook",
    backupSuccess: "ERP JSON backup downloaded",
  },
  pageHints: {
    dashboard: "Start here: pick a quick task below or review today's extraction, dispatch, and sales totals.",
    weighbridge: "Weigh trucks entering or leaving the mine. Click 'New Ticket' for a guided 3-step entry, or click 'Waybill' on any row to print its QR slip.",
    extraction: "Track salt extracted from each quarry zone today and keep heavy machinery servicing up to date.",
    processing: "Record refined salt batches (iodized bags, rock salt) and move stock between mine and city warehouses.",
    finance: "See customer balances, record Cash/Hawala/Bank payments, settle invoices, and track MoMP royalties.",
    sales: "Create direct salt sales orders with automatic cost-plus pricing and invoice generation.",
    customers: "View and manage wholesale buyers, credit limits, and outstanding balances.",
    qc: "Log lab purity (NaCl %), moisture, and iodine checks for refined salt batches.",
    stores: "Track diesel fuel, woven salt bags, iodine supplies, and spare parts stock levels.",
    exports: "Track border shipments and customs clearance through Islam Qala and Torghundi.",
    accounting: "View double-entry General Ledger accounts, trial balance, and journal entries.",
    expenses: "Record day-to-day mine operating expenses such as fuel, maintenance, and camp costs.",
    suppliers: "Track vendor bills owed to fuel, packaging, and machinery suppliers.",
    obligations: "Monitor Ministry of Mines (MoMP) commitments, royalties, and community build projects.",
    reports: "Review executive summaries, profitability, and export spreadsheets for accounting.",
    settings: "Manage company profile, license details, USD/AFN rate, operator accounts, and custom translations.",
    hr_hse: "Mark daily worker attendance, calculate wages/bonuses, issue safety gear (PPE), and log incidents.",
    audit: "Read-only security log showing every important action taken across the ERP.",
  },
  searchKeywords: {
    dashboard: "home overview start summary kpi today dashboard خانه خلاصه صفحه اصلی کور",
    weighbridge: "weigh truck kanta scale ticket waybill qr weight gross tare وزن موتر کانته تکت ترازو بارنامه",
    extraction: "quarry pit dig mine raw salt tonnage shift excavator fuel استخراج معدن کارگاه نمک خام تیل",
    processing: "refine factory iodine bag warehouse stock transfer inventory پروسس فابریکه گدام ذخیره انتقال بوجی",
    finance: "money cash hawala bank invoice payment royalty collect balance مالیه پیسه حواله بانک بل پرداخت عواید",
    sales: "sell order invoice buyer price quote فروش سفارش مشتری قیمت",
    customers: "buyer client wholesaler credit balance debt مشتری خریدار قرض",
    qc: "lab quality test purity moisture iodine nacl لابراتوار کیفیت خلوص آیودین",
    stores: "consumable diesel bag spare part store sku گدام مواد مصرفی دیزل بوجی پرزه",
    exports: "border customs iran turkmenistan islam qala torghundi shipment صادرات گمرک سرحد اسلام قلعه تورغندی",
    accounting: "ledger journal debit credit trial balance accounts محاسبه دفتر کل بیلانس",
    expenses: "cost spend diesel bill expense مصارف هزینه",
    suppliers: "vendor bill payable supplier فروشنده بل تامین کننده",
    obligations: "government momp ministry contract commitment تعهدات دولتی وزارت معادن",
    reports: "excel export pdf summary profit report گزارش راپور اکسل مفاد",
    settings: "config company license user password translation language backup تنظیمات شرکت لایسنس یوزر ترجمه بکاپ",
    hr_hse: "staff worker employee salary payroll attendance safety ppe accident کارمندان معاش حاضری ایمنی",
    audit: "log history security who changed audit تفتیش تاریخچه امنیت",
  },
};

const EASY_UX_FA: EasyUxDict = {
  nav: {
    simpleView: "نمای ساده",
    allTools: "همه بخش‌ها",
    moreTools: "بخش‌های بیشتر",
    hideMoreTools: "نمایش کمتر",
    quickSearchPlaceholder: "جستجوی کار یا صفحه…",
    quickSearchTitle: "رفتن سریع به هر صفحه یا کار",
    quickSearchEmpty: "موردی یافت نشد. کلماتی مثل «وزن»، «نمک»، «پرداخت» یا «معاش» را امتحان کنید.",
    guideBtn: "راهنما",
    connectionLabel: "اتصال",
    workOffline: "کار آفلاین",
    switchAccount: "تغییر حساب",
    signInSimple: "ورود",
    showHint: "نمایش راهنمای صفحه",
    hideHint: "پنهان کردن راهنما",
    everydayTasks: "کارهای روزمره",
    otherModules: "سایر ابزارها",
  },
  home: {
    greeting: "خوش آمدید",
    subGreeting: "یک کار را از پایین انتخاب کنید یا آمار امروز را در یک نگاه ببینید.",
    whatToDo: "امروز چه کاری می‌خواهید انجام دهید؟",
    actionWeighTitle: "وزن کردن موتر (کانته)",
    actionWeighDesc: "صدور تکت ترازو و بارنامه QR در ۳ مرحله ساده",
    actionExtractTitle: "ثبت استخراج نمک",
    actionExtractDesc: "ثبت مقدار نمک خام استخراج‌شده امروز از ساحه معدن",
    actionFinanceTitle: "ثبت پرداخت یا فروش",
    actionFinanceDesc: "ثبت پول نقد، حواله، انتقال بانکی یا تصفیه بل مشتری",
    actionReportsTitle: "گزارش‌ها و اکسل",
    actionReportsDesc: "مشاهده خلاصه روزانه، مفاد و دانلود فایل اکسل",
    actionProcessingTitle: "پروسس و گدام نمک",
    actionProcessingDesc: "ثبت تولید نمک آیودین‌دار یا انتقال موجودی بین گدام‌ها",
    actionHrTitle: "کارمندان و ایمنی",
    actionHrDesc: "ثبت حاضری روزانه، معاش کارگران یا گزارش ایمنی",
    showMoreStats: "نمایش نمودارها و آمار تفصیلی",
    hideMoreStats: "پنهان کردن آمار تفصیلی",
    todaysSummary: "خلاصه امروز",
  },
  wizard: {
    stepOf: "مرحله {current} از {total}",
    next: "بعدی",
    back: "قبلی",
    optionalDetails: "گزینه‌های بیشتر (اختیاری)",
    hideOptionalDetails: "بستن گزینه‌های اضافی",
    recentPlates: "موترهای اخیر:",
    recentBuyers: "مشتریان اخیر:",
    useSuggested: "استفاده از قیمت پیشنهادی",
    weighStep1: "موتر و مشتری",
    weighStep2: "نمک و وزن",
    weighStep3: "قیمت و صدور",
    weighStep1Hint: "نمبر پلیت موتر، راننده و مشتری را وارد کنید یا از لیست اخیر انتخاب نمایید.",
    weighStep2Hint: "نوع نمک را انتخاب کنید و وزن پر (Gross) و وزن خالی (Tare) موتر را وارد کنید.",
    weighStep3Hint: "قیمت فی تن و روش پرداخت را تأیید کنید و تکت را صادر نمایید.",
    grossMustExceedTare: "وزن پر (Gross) باید بیشتر از وزن خالی (Tare) باشد.",
    quickAddTonnage: "مقدار سریع:",
    pickZone: "۱. انتخاب ساحه معدن",
    equipmentFuelOptional: "ماشین‌آلات، تیل و یادداشت (اختیاری)",
    whoPaid: "انتخاب مشتری یا نوشتن نام",
    fillFullBalance: "پر کردن تمام باقی‌مانده",
    balanceOwed: "باقی‌مانده",
    typeCustomerPaid: "دریافت از مشتری",
    typePaySupplier: "پرداخت به فروشنده",
    typePayRoyalty: "پرداخت رویالتی دولت",
  },
  guide: {
    title: "راهنمای سریع استفاده",
    subtitle: "همه کارهای روزمره معدن با قدم‌های ساده.",
    close: "بستن",
    tipShortcut: "نکته: هر زمان Ctrl + K را بزنید تا سریع به هر صفحه بروید.",
    steps: [
      {
        tab: "weighbridge",
        title: "۱. وزن کردن موترها (کانته)",
        summary: "هر بار که موتر بارگیری یا تخلیه می‌شود از این بخش استفاده کنید.",
        howTo: "روی «تکت جدید» کلیک کنید، پلیت و مشتری را بنویسید، وزن پر و خالی را بزنید (وزن خالص خودکار حساب می‌شود) و بارنامه QR را چاپ کنید.",
      },
      {
        tab: "extraction",
        title: "۲. ثبت استخراج روزانه",
        summary: "مقدار نمک استخراج‌شده از هر ساحه معدن را ثبت کنید.",
        howTo: "روی «ثبت استخراج» کلیک کنید، ساحه را انتخاب کنید، مقدار تن را بزنید و ذخیره نمایید.",
      },
      {
        tab: "finance",
        title: "۳. دریافت پول و تصفیه بل‌ها",
        summary: "حساب مشتریان، پول نقد، حواله و بل‌های باقی‌مانده را مدیریت کنید.",
        howTo: "برای ثبت پول جدید روی «ثبت پرداخت» کلیک کنید یا کنار هر بل روی «تصفیه» بزنید.",
      },
      {
        tab: "processing",
        title: "۴. پروسس و موجودی گدام",
        summary: "تبدیل نمک خام به بوجی‌های ۲۵ و ۵۰ کیلویی و انتقال بین گدام‌ها.",
        howTo: "بچ پروسس جدید ثبت کنید یا موجودی را از معدن غوریان به گدام شهر هرات انتقال دهید.",
      },
      {
        tab: "reports",
        title: "۵. گزارش‌ها و خروجی اکسل",
        summary: "دریافت گزارش‌های آماده برای مدیریت و بررسی‌های مالی.",
        howTo: "بخش گزارش‌ها را باز کنید تا فروش، مصارف و خروجی اکسل را ببینید.",
      },
    ],
  },
  alerts: {
    title: "نیازمند توجه فوری",
    subtitle: "موارد مهم امروز که نیاز به پیگیری دارند",
    allClear: "همه‌چیز مرتب است — هیچ هشدار فوری وجود ندارد.",
    lowStock: "{count} قلم مواد مصرفی کمتر از حد سفارش است",
    pendingVoid: "{count} درخواست ابطال تکت منتظر تأیید است",
    nearCreditLimit: "{count} مشتری نزدیک یا بالاتر از سقف اعتبار است",
    unpaidBills: "{count} بل فروشنده هنوز پرداخت نشده است",
    fleetServiceDue: "{count} ماشین نیاز به سرویس یا تعمیر دارد",
    reviewNow: "بررسی",
  },
  share: {
    printPdf: "چاپ / ذخیره PDF",
    downloadSheet: "دانلود نسخه چاپی",
    whatsapp: "واتساپ",
    copyText: "کپی متن برای واتساپ",
    copied: "متن برای ارسال در واتساپ کپی شد",
    receipt: "رسید",
    invoiceDoc: "چاپ بل",
    statementDoc: "دانلود صورت‌حساب",
  },
  verifier: {
    button: "بررسی تکت / QR",
    title: "تأیید تکت و QR دروازه",
    subtitle: "شماره تکت (مثل KNT-...) را وارد کنید یا متن QR اسکن‌شده را برای بررسی اصالت وزن و مهر بچسبانید.",
    placeholder: "شماره KNT-2026-... یا متن QR را وارد کنید",
    checkBtn: "بررسی",
    validTitle: "تکت معتبر و فعال است",
    voidPendingTitle: "هشدار: در انتظار تأیید ابطال",
    voidedTitle: "نامعتبر — این تکت باطل شده است",
    tamperedTitle: "هشدار دستکاری — اطلاعات QR مطابقت ندارد",
    notFoundTitle: "تکت یافت نشد",
    notFoundDesc: "هیچ تکت ترازویی با این شماره در سیستم ثبت نشده است.",
    tamperedDesc: "وزن خالص یا مهر SHA-256 اسکن‌شده با رکورد اصلی ترازو مطابقت ندارد.",
    sealMatched: "مهر SHA-256 و وزن خالص تأیید شد",
    sealMismatch: "عدم تطابق در اطلاعات QR شناسایی شد",
    pendingTitle: "تکت آفلاین — تأیید سرور در انتظار",
    lookupTitle: "ریکارد یافت شد — مهر QR بررسی نشت",
    sealUnchecked: "مهر رمزنگاری بررسی نشت",
    sampleHint: "نکته: برای آزمایش سریع روی یکی از تکت‌های زیر کلیک کنید.",
  },
  statement: {
    viewStatement: "صورت‌حساب",
    title: "صورت‌حساب و تاریخچه مشتری",
    loadsCount: "تعداد بارگیری",
    totalBilled: "مجموع بل‌ها",
    totalPaid: "مجموع پرداختی",
    remainingBalance: "باقی‌مانده حساب",
    recentLoads: "تکت‌های ترازو (کانته)",
    invoicesList: "بل‌ها و فاکتورها",
    paymentsList: "رسیدهای پرداخت",
    noLoads: "هنوز تکت ترازویی برای این مشتری ثبت نشده است.",
    noInvoices: "هنوز بلی برای این مشتری ثبت نشده است.",
    noPayments: "هنوز پرداختی برای این مشتری ثبت نشده است.",
  },
  shiftReport: {
    button: "گزارش پایان شیفت",
    title: "خلاصه بستن شیفت روزانه",
    subtitle: "گزارش کامل تولید، ارسال و پول نقد امروز آماده چاپ یا ارسال به مدیریت.",
    extracted: "استخراج خام",
    processed: "تولید تصفیه‌شده",
    dispatched: "ارسال‌شده (خالص)",
    ticketsCount: "تکت‌های فعال",
    revenue: "ارزش فروش/ارسال",
    collected: "پول نقد و حواله دریافتی",
    expenses: "مصارف معدن",
    dieselUsed: "مصرف دیزل",
    pendingVoids: "ابطال‌های منتظر تأیید",
  },
  forms: {
    quickPresets: "مقدار سریع:",
    recoveryPreview: "بازدهی",
    shrinkagePreview: "افت تولید",
    iodineOk: "مطابق معیار WHO (۳۰ تا ۶۰ ppm)",
    iodineCheck: "محدوده استاندارد WHO (۳۰ تا ۶۰ ppm) را بررسی کنید",
    selectWorker: "کارمند",
    selectShift: "شیفت",
    shiftDay: "شیفت روز",
    shiftNight: "شیفت شب",
    selectPpeKit: "بسته وسایل ایمنی",
    ppeKitFull: "بسته کامل (کلاه، واسکت، ماسک، دستکش، بوت)",
    ppeKitRespirator: "ماسک تنفسی + دستکش ایمنی",
    ppeKitHelmet: "کلاه ایمنی + واسکت شبرنگ",
    logAttendanceBtn: "ثبت حاضری کارمند",
    issuePpeBtn: "تحویل وسایل ایمنی",
    backupTitle: "نسخه پشتیبان فوری (Backup)",
    backupDesc: "قبل از پایان روز یک نسخه کامل JSON از همه اطلاعات سیستم یا فایل اکسل دانلود کنید.",
    backupJsonBtn: "دانلود بکاپ JSON",
    backupExcelBtn: "خروجی فایل اکسل",
    backupSuccess: "فایل بکاپ JSON سیستم دانلود شد",
  },
  pageHints: {
    dashboard: "از اینجا شروع کنید: یک کار سریع انتخاب کنید یا خلاصه تولید و فروش امروز را ببینید.",
    weighbridge: "وزن کردن موترهای ورودی و خروجی معدن. روی «تکت جدید» بزنید تا در ۳ مرحله ساده تکت صادر شود.",
    extraction: "مقدار نمک استخراج‌شده امروز در هر ساحه معدن و وضعیت سرویس ماشین‌آلات را پیگیری کنید.",
    processing: "ثبت بچ‌های تصفیه و آیودین‌زنی نمک و مدیریت انتقال موجودی بین گدام‌ها.",
    finance: "مشاهده طلبات مشتریان، ثبت پرداخت‌های نقدی/حواله/بانکی، تصفیه بل‌ها و رویالتی وزارت معادن.",
    sales: "ثبت سفارش فروش مستقیم نمک با محاسبه خودکار قیمت تمام‌شده و صدور بل.",
    customers: "مدیریت مشتریان عمده، سقف اعتبار و باقی‌مانده حساب‌ها.",
    qc: "ثبت آزمایش‌های کیفیت لابراتوار (خلوص NaCl، رطوبت و آیودین).",
    stores: "کنترل موجودی دیزل، بوجی‌ها، آیودین و پرزه‌جات ماشین‌آلات.",
    exports: "پیگیری محموله‌های صادراتی و ترخیص گمرکی از اسلام‌قلعه و تورغندی.",
    accounting: "دفتر کل حسابداری، بیلانس آزمایشی و ثبت‌های ژورنال دوطرفه.",
    expenses: "ثبت مصارف روزمره معدن مانند تیل، ترمیمات و هزینه‌های کمپ.",
    suppliers: "پیگیری بل‌های پرداختنی به فروشندگان تیل، بوجی و قطعات.",
    obligations: "نظارت بر تعهدات دولتی وزارت معادن و پروژه‌های عام‌المنفعه.",
    reports: "مشاهده گزارش‌های مدیریتی، سود و زیان و دانلود فایل اکسل.",
    settings: "تنظیمات شرکت، جواز، نرخ دالر، حساب‌های کاربری و ویرایش ترجمه‌ها.",
    hr_hse: "ثبت حاضری روزانه، محاسبه معاش و بونس، توزیع وسایل ایمنی و ثبت حوادث.",
    audit: "گزارش امنیتی و غیرقابل تغییر از تمام عملیات انجام‌شده در سیستم.",
  },
  searchKeywords: EASY_UX_EN.searchKeywords,
};

const EASY_UX_PS: EasyUxDict = {
  nav: {
    simpleView: "اسانه بڼه",
    allTools: "ټولې برخې",
    moreTools: "نورې برخې",
    hideMoreTools: "لږ ښودل",
    quickSearchPlaceholder: "د کار یا پاڼې لټون…",
    quickSearchTitle: "هرې پاڼې یا کار ته چټک تلل",
    quickSearchEmpty: "څه ونه موندل شول. د «وزن»، «مالګه»، «تادیه» یا «معاش» لټون وکړئ.",
    guideBtn: "لارښود",
    connectionLabel: "اړیکه",
    workOffline: "آفلاین کار",
    switchAccount: "حساب بدلول",
    signInSimple: "ننوتل",
    showHint: "د پاڼې لارښود ښودل",
    hideHint: "لارښود پټول",
    everydayTasks: "ورځني کارونه",
    otherModules: "نور وسایل",
  },
  home: {
    greeting: "ښه راغلاست",
    subGreeting: "د پیل لپاره لاندې یو کار وټاکئ یا د نن ورځې لنډیز وګورئ.",
    whatToDo: "نن څه کول غواړئ؟",
    actionWeighTitle: "د موټر وزن کول (کانټه)",
    actionWeighDesc: "په ۳ اسانه پړاوونو کې د ترازو ټکټ او QR بارنامه جوړول",
    actionExtractTitle: "د مالګې استخراج ثبتول",
    actionExtractDesc: "د نن ورځې د خامې مالګې ټناژ ثبتول",
    actionFinanceTitle: "تادیه یا پلور ثبتول",
    actionFinanceDesc: "نغدې پیسې، حواله، بانکي انتقال یا د بل تصفیه ثبتول",
    actionReportsTitle: "راپورونه او اکسل",
    actionReportsDesc: "ورځني راپورونه، ګټه او د اکسل فایل ډاونلوډول",
    actionProcessingTitle: "پروسس او ګودام",
    actionProcessingDesc: "د تصفیه شوې مالګې ثبت او د ګودامونو ترمنځ انتقال",
    actionHrTitle: "کارکوونکي او خوندیتوب",
    actionHrDesc: "ورځنۍ حاضري، معاشونه او د خوندیتوب راپور ثبتول",
    showMoreStats: "تفصیلي ګرافونه او شمېرې ښودل",
    hideMoreStats: "تفصیلي شمېرې پټول",
    todaysSummary: "د نن ورځې لنډیز",
  },
  wizard: {
    stepOf: "پړاو {current} له {total}",
    next: "بل",
    back: "شاته",
    optionalDetails: "نور انتخابونه (اختیاري)",
    hideOptionalDetails: "اضافي انتخابونه پټول",
    recentPlates: "وروستي موټرونه:",
    recentBuyers: "وروستي پیرودونکي:",
    useSuggested: "وړاندیز شوې بیه کارول",
    weighStep1: "موټر او پیرودونکی",
    weighStep2: "مالګه او وزن",
    weighStep3: "بیه او صادرول",
    weighStep1Hint: "د موټر پلیټ، چلوونکی او پیرودونکی ولیکئ یا له وروستیو لیست څخه وټاکئ.",
    weighStep2Hint: "د مالګې ډول وټاکئ او ډک (Gross) او تش (Tare) وزن ولیکئ.",
    weighStep3Hint: "د هر ټن بیه او د تادیې طریقه تایید کړئ او ټکټ صادر کړئ.",
    grossMustExceedTare: "ډک وزن (Gross) باید له تش وزن (Tare) څخه زیات وي.",
    quickAddTonnage: "چټکه اندازه:",
    pickZone: "۱. د کان ساحه وټاکئ",
    equipmentFuelOptional: "ماشینري، تېل او یادښت (اختیاري)",
    whoPaid: "پیرودونکی وټاکئ یا نوم ولیکئ",
    fillFullBalance: "ټول پاتې مبلغ ډکول",
    balanceOwed: "پاتې حساب",
    typeCustomerPaid: "له پیرودونکي پیسې اخیستل",
    typePaySupplier: "عرضه کوونکي ته تادیه",
    typePayRoyalty: "د دولت رویالټي تادیه",
  },
  guide: {
    title: "د چټک کارونې لارښود",
    subtitle: "د کان ټول ورځني کارونه په اسانه پړاوونو کې.",
    close: "بندول",
    tipShortcut: "لارښوونه: هر وخت Ctrl + K کېکاږئ ترڅو هرې پاڼې ته ژر لاړ شئ.",
    steps: [
      {
        tab: "weighbridge",
        title: "۱. د موټرو وزن کول (کانټه)",
        summary: "کله چې موټر له مالګې سره راځي یا ځي دا برخه وکاروئ.",
        howTo: "په «نوی ټکټ» کلیک وکړئ، پلیټ او پیرودونکی ولیکئ، ډک او تش وزن داخل کړئ او QR بارنامه چاپ کړئ.",
      },
      {
        tab: "extraction",
        title: "۲. ورځنی استخراج ثبتول",
        summary: "له هرې ساحې څخه د را ایستل شوې مالګې اندازه ثبت کړئ.",
        howTo: "په «استخراج ثبتول» کلیک وکړئ، ساحه وټاکئ، ټناژ ولیکئ او خوندي یې کړئ.",
      },
      {
        tab: "finance",
        title: "۳. پیسې او بلونه تصفیه کول",
        summary: "نغدې پیسې، حواله، بانکي انتقال او د پیرودونکو حسابونه وڅارئ.",
        howTo: "د نوې تادیې لپاره «تادیه ثبتول» کېکاږئ یا د هر بل ترڅنګ په «تصفیه» کلیک وکړئ.",
      },
      {
        tab: "processing",
        title: "۴. پروسس او ګودام",
        summary: "د آیوډین لرونکې مالګې تولید او د ګودامونو ترمنځ انتقال ثبت کړئ.",
        howTo: "نوی پروسس بچ ثبت کړئ یا ذخیره له غوریان څخه هرات ښار ته انتقال کړئ.",
      },
      {
        tab: "reports",
        title: "۵. راپورونه او اکسل",
        summary: "د مدیریت او مالي چارو لپاره تیار راپورونه ترلاسه کړئ.",
        howTo: "د راپورونو برخه پرانیزئ ترڅو پلور، لګښتونه او اکسل فایل وګورئ.",
      },
    ],
  },
  alerts: {
    title: "بیړنۍ پاملرنه",
    subtitle: "د نن ورځې هغه موارد چې سمدستي پاملرنې ته اړتیا لري",
    allClear: "هر څه سم دي — هیڅ بیړنی خبرتیا نشته.",
    lowStock: "{count} مصرفي مواد له ټاکلي حده کم دي",
    pendingVoid: "{count} د ټکټ لغوه کولو غوښتنې تایید ته په تمه دي",
    nearCreditLimit: "{count} پیرودونکي د کرېډیټ حد ته نږدې یا ترې اوښتي",
    unpaidBills: "{count} د عرضه کوونکو نا تادیه شوي بلونه",
    fleetServiceDue: "{count} ماشینونه سرویس یا ترمیم ته اړتیا لري",
    reviewNow: "کتل",
  },
  share: {
    printPdf: "چاپ / PDF خوندي کول",
    downloadSheet: "چاپي پاڼه ډاونلوډول",
    whatsapp: "واټساپ",
    copyText: "د واټساپ لپاره کاپي کول",
    copied: "متن د واټساپ لپاره کاپي شو",
    receipt: "رسید",
    invoiceDoc: "د بل چاپ",
    statementDoc: "صورت‌حساب ډاونلوډول",
  },
  verifier: {
    button: "د ټکټ / QR تصدیق",
    title: "د دروازې ټکټ او QR تصدیق کوونکی",
    subtitle: "د ټکټ نمبر (لکه KNT-...) ولیکئ یا سکین شوی QR متن ولګوئ ترڅو وزن او مهر تایید کړئ.",
    placeholder: "KNT-2026-... یا سکین شوی QR متن ولیکئ",
    checkBtn: "تصدیق",
    validTitle: "معتبر او فعال ټکټ دی",
    voidPendingTitle: "خبرداری: د لغوه کېدو په تمه دی",
    voidedTitle: "نامعتبر — دا ټکټ لغوه شوی دی",
    tamperedTitle: "د لاسوهنې خبرداری — QR سمون نه خوري",
    notFoundTitle: "ټکټ ونه موندل شو",
    notFoundDesc: "په دې سیسټم کې له دې نمبر سره هیڅ د ترازو ټکټ نشته.",
    tamperedDesc: "سکین شوی وزن یا SHA-256 مهر د ترازو له اصلي ریکارډ سره توپیر لري.",
    sealMatched: "SHA-256 مهر او خالص وزن تایید شو",
    sealMismatch: "په QR معلوماتو کې توپیر وموندل شو",
    pendingTitle: "آفلاین ټکټ — سرور تایید منتظر",
    lookupTitle: "ریکارد موندل شو — QR مهر نه چیکيدل",
    sealUnchecked: "رمزنگاری مهر نه چیکيدل",
    sampleHint: "لارښوونه: د چټکې ازموینې لپاره لاندې پر کوم فعال ټکټ کلیک وکړئ.",
  },
  statement: {
    viewStatement: "صورت‌حساب",
    title: "د پیرودونکي صورت‌حساب او تاریخچه",
    loadsCount: "بار شوي موټرونه",
    totalBilled: "ټول بلونه",
    totalPaid: "ټول تادیه شوي",
    remainingBalance: "پاتې حساب",
    recentLoads: "د ترازو ټکټونه (کانټه)",
    invoicesList: "بلونه او انوایسونه",
    paymentsList: "د تادیې رسیدونه",
    noLoads: "تر اوسه د دې پیرودونکي لپاره د ترازو ټکټ نشته.",
    noInvoices: "تر اوسه د دې پیرودونکي لپاره بل نشته.",
    noPayments: "تر اوسه د دې پیرودونکي لپاره تادیه نشته.",
  },
  shiftReport: {
    button: "د شیفټ پای راپور",
    title: "د ورځني شیفټ پای لنډیز",
    subtitle: "د نن ورځې د تولید، لیږد او نغدو پیسو لنډیز د چاپ او شریکولو لپاره چمتو دی.",
    extracted: "استخراج (خام)",
    processed: "تصفیه شوی تولید",
    dispatched: "لېږل شوی (خالص)",
    ticketsCount: "فعال ټکټونه",
    revenue: "د پلور/لېږد ارزښت",
    collected: "راټولې شوې نغدې/حوالې",
    expenses: "د کان لګښتونه",
    dieselUsed: "لګول شوی ډیزل",
    pendingVoids: "انتظار لغوه غوښتنې",
  },
  forms: {
    quickPresets: "چټک ټناژ:",
    recoveryPreview: "حاصالت",
    shrinkagePreview: "کمښت",
    iodineOk: "د WHO معیار سره سم (۳۰–۶۰ ppm)",
    iodineCheck: "د WHO معیار (۳۰–۶۰ ppm) وګورئ",
    selectWorker: "کارکوونکی",
    selectShift: "شیفټ",
    shiftDay: "د ورځې شیفټ",
    shiftNight: "د شپې شیفټ",
    selectPpeKit: "د خوندیتوب وسایل",
    ppeKitFull: "بشپړ سیټ (خولۍ، واسکټ، ماسک، دستکشې، بوټان)",
    ppeKitRespirator: "تنفسي ماسک + د خوندیتوب دستکشې",
    ppeKitHelmet: "سخته خولۍ + روښانه واسکټ",
    logAttendanceBtn: "حاضري ثبتول",
    issuePpeBtn: "وسایل سپارل",
    backupTitle: "د معلوماتو چټک بکاپ (Backup)",
    backupDesc: "د ورځې له پای ته رسېدو مخکې د ټولو معلوماتو JSON نسخه یا د اکسل فایل ډاونلوډ کړئ.",
    backupJsonBtn: "د JSON بکاپ ډاونلوډول",
    backupExcelBtn: "د اکسل فایل صادرول",
    backupSuccess: "د سیسټم JSON بکاپ ډاونلوډ شو",
  },
  pageHints: {
    dashboard: "له دې ځایه پیل وکړئ: یو چټک کار وټاکئ یا د نن ورځې تولید او پلور لنډیز وګورئ.",
    weighbridge: "د کان د موټرو وزن کول. د ۳ اسانه پړاوونو لپاره «نوی ټکټ» کېکاږئ.",
    extraction: "د هرې ساحې ورځنی استخراج او د ماشینونو سرویس وڅارئ.",
    processing: "د مالګې تصفیه او د ګودامونو ترمنځ انتقال ثبت کړئ.",
    finance: "د پیرودونکو حسابونه، نغدي/حواله/بانکي تادیات، بلونه او رویالټي مدیریت کړئ.",
    sales: "په اتومات بیه او بل سره د مالګې مستقیم پلور ثبت کړئ.",
    customers: "د عمده پیرودونکو لیست، کرېډیټ حد او پاتې حسابونه وګورئ.",
    qc: "د لابراتوار کیفیت، خلوص، رطوبت او آیوډین معاینات ثبت کړئ.",
    stores: "د ډیزل، بوجیو، آیوډین او پرزو موجودي وڅارئ.",
    exports: "د اسلام‌قلعه او تورغندی له لارې صادرات او ګمرکي چارې وڅارئ.",
    accounting: "عمومي لیجر، توازن او د ژورنال ثبتونه وګورئ.",
    expenses: "د کان ورځني لګښتونه لکه تېل، ترمیم او کمپ مصارف ثبت کړئ.",
    suppliers: "د عرضه کوونکو بلونه او تادیات مدیریت کړئ.",
    obligations: "د کانونو وزارت تعهدات او عامه پروژې وڅارئ.",
    reports: "د مدیریت راپورونه، ګټه او د اکسل فایل ترلاسه کړئ.",
    settings: "د شرکت معلومات، جواز، د ډالر نرخ، کاروونکي او ژباړې تنظیم کړئ.",
    hr_hse: "د کارکوونکو حاضري، معاشونه، خوندیتوب وسایل او پېښې ثبت کړئ.",
    audit: "په سیسټم کې د ټولو ترسره شویو کارونو خوندي تاریخچه.",
  },
  searchKeywords: EASY_UX_EN.searchKeywords,
};

export const EASY_UX: Record<LangCode, EasyUxDict> = {
  en: EASY_UX_EN,
  fa: EASY_UX_FA,
  ps: EASY_UX_PS,
};

export const CORE_SIMPLE_TABS: ActiveTab[] = [
  "dashboard",
  "weighbridge",
  "extraction",
  "finance",
  "reports",
];
