package af.heratsalt.erp.i18n

import af.heratsalt.erp.model.*
import java.text.NumberFormat
import java.util.Locale

data class ErpStrings(
    val brandName: String,
    val brandSub: String,
    // Bottom Nav
    val navDashboard: String,
    val navWeighbridge: String,
    val navExtraction: String,
    val navFinance: String,
    val navMore: String,
    // All 18 Modules
    val modProcessing: String,
    val modSales: String,
    val modCustomers: String,
    val modQc: String,
    val modStores: String,
    val modExports: String,
    val modAccounting: String,
    val modExpenses: String,
    val modSuppliers: String,
    val modObligations: String,
    val modReports: String,
    val modSettings: String,
    val modHrHse: String,
    val modAudit: String,
    // Sections & Status
    val secOperations: String,
    val secFinanceGovernance: String,
    val secPeopleAdmin: String,
    val online: String,
    val offlineMode: String,
    val pendingSync: String,
    val syncNow: String,
    val syncing: String,
    // Common Actions
    val search: String,
    val addNew: String,
    val save: String,
    val cancel: String,
    val next: String,
    val back: String,
    val confirm: String,
    val close: String,
    val all: String,
    val active: String,
    val pending: String,
    val voided: String,
    val paid: String,
    val unpaid: String,
    val sharePdf: String,
    val shareWhatsApp: String,
    val scanQr: String,
    val exportCsv: String,
    // Dashboard
    val kpiExtracted: String,
    val kpiProcessed: String,
    val kpiDispatched: String,
    val kpiRevenue: String,
    val quickActions: String,
    val newTicket: String,
    val logExtraction: String,
    val activeZones: String,
    val weeklyProduction: String,
    val recentActivity: String,
    // Weighbridge
    val ticketWizardTitle: String,
    val stepTruckParty: String,
    val stepGradePricing: String,
    val stepWeightsConfirm: String,
    val truckPlate: String,
    val driverName: String,
    val driverTazkira: String,
    val counterparty: String,
    val grossWeightKg: String,
    val tareWeightKg: String,
    val netWeight: String,
    val issueTicket: String,
    val requestVoid: String,
    val approveVoid: String,
    val voidReason: String,
    val qrVerified: String,
    val qrNotFound: String,
    // Extraction
    val zonesTab: String,
    val logsTab: String,
    val fleetTab: String,
    val rawTonnageMt: String,
    val fuelUsedL: String,
    val moisturePct: String,
    val crewLead: String,
    val equipment: String,
    // Finance
    val pricingCalcTab: String,
    val invoicesTab: String,
    val settlementsTab: String,
    val royaltiesTab: String,
    val landedCost: String,
    val finalPrice: String,
    val estProfit: String,
    val createSaleInvoice: String,
    val settleInvoice: String,
    val postSettlement: String,
    // Auth & Lock
    val signInTitle: String,
    val serverUrlLabel: String,
    val emailLabel: String,
    val passwordLabel: String,
    val signInServer: String,
    val quickOfflineFieldLogin: String,
    val enterPinTitle: String,
    val unlockWithBiometrics: String,
    val wrongPinError: String,
    val setupPinTitle: String,
    val pinSaved: String,
    val signOut: String,
    // Settings
    val languageLabel: String,
    val themeLabel: String,
    val darkTheme: String,
    val lightTheme: String,
    val currencyLabel: String,
    val fxRateLabel: String,
    val securityPinLabel: String,
    val biometricUnlockLabel: String,
    val simulateOfflineLabel: String,
    val companyProfileLabel: String,
)

object Localization {
    private val en = ErpStrings(
        brandName = "Herat Salt ERP",
        brandSub = "Ghoryan & Kuhsan Operations",
        navDashboard = "Dashboard",
        navWeighbridge = "Weighbridge",
        navExtraction = "Extraction",
        navFinance = "Finance",
        navMore = "More",
        modProcessing = "Processing & Stock",
        modSales = "Sales & Pricing",
        modCustomers = "Customers & Contracts",
        modQc = "QC Lab Tests",
        modStores = "Consumable Stores",
        modExports = "Export Shipments",
        modAccounting = "Accounting & GL",
        modExpenses = "Mine Expenses",
        modSuppliers = "Supplier Bills",
        modObligations = "Gov. Obligations",
        modReports = "Reports & Export",
        modSettings = "Settings",
        modHrHse = "HR, Payroll & HSE",
        modAudit = "Audit Trail",
        secOperations = "Mine Operations",
        secFinanceGovernance = "Finance & Compliance",
        secPeopleAdmin = "People, Reports & Admin",
        online = "Online",
        offlineMode = "Offline Site",
        pendingSync = "pending sync",
        syncNow = "Sync now",
        syncing = "Syncing...",
        search = "Search records...",
        addNew = "Add new",
        save = "Save",
        cancel = "Cancel",
        next = "Next",
        back = "Back",
        confirm = "Confirm",
        close = "Close",
        all = "All",
        active = "Active",
        pending = "Pending",
        voided = "Voided",
        paid = "Paid",
        unpaid = "Unpaid",
        sharePdf = "Share PDF",
        shareWhatsApp = "WhatsApp Receipt",
        scanQr = "Scan QR",
        exportCsv = "Export CSV",
        kpiExtracted = "Extracted today",
        kpiProcessed = "Processed stock",
        kpiDispatched = "Dispatched MT",
        kpiRevenue = "Gross revenue",
        quickActions = "Quick actions",
        newTicket = "New Kanta ticket",
        logExtraction = "Log extraction",
        activeZones = "Active mine zones",
        weeklyProduction = "Weekly tonnage",
        recentActivity = "Recent activity",
        ticketWizardTitle = "Issue weighbridge ticket",
        stepTruckParty = "1. Truck & counterparty",
        stepGradePricing = "2. Grade & pricing",
        stepWeightsConfirm = "3. Weights & issue",
        truckPlate = "Truck plate",
        driverName = "Driver name",
        driverTazkira = "Driver Tazkira",
        counterparty = "Buyer / Counterparty",
        grossWeightKg = "Gross weight (kg)",
        tareWeightKg = "Tare weight (kg)",
        netWeight = "Net weight",
        issueTicket = "Issue Kanta ticket",
        requestVoid = "Request void",
        approveVoid = "Approve void",
        voidReason = "Mandatory void reason",
        qrVerified = "Authentic ticket verified",
        qrNotFound = "No matching ticket found locally",
        zonesTab = "Zones",
        logsTab = "Shift logs",
        fleetTab = "Fleet",
        rawTonnageMt = "Raw tonnage (MT)",
        fuelUsedL = "Diesel fuel (L)",
        moisturePct = "Moisture (%)",
        crewLead = "Crew lead",
        equipment = "Equipment",
        pricingCalcTab = "Pricing",
        invoicesTab = "Invoices",
        settlementsTab = "Payments",
        royaltiesTab = "MoMP",
        landedCost = "Landed cost / MT",
        finalPrice = "Final unit price",
        estProfit = "Estimated profit",
        createSaleInvoice = "Create sale & invoice",
        settleInvoice = "Record payment",
        postSettlement = "Post settlement",
        signInTitle = "Operator sign in",
        serverUrlLabel = "ERP server URL",
        emailLabel = "Operator email",
        passwordLabel = "Password",
        signInServer = "Sign in to server",
        quickOfflineFieldLogin = "Quick offline field session",
        enterPinTitle = "Enter 4-digit field PIN",
        unlockWithBiometrics = "Unlock with fingerprint",
        wrongPinError = "Incorrect PIN. Try again.",
        setupPinTitle = "Set 4-digit quick PIN",
        pinSaved = "Quick unlock PIN saved",
        signOut = "Sign out",
        languageLabel = "Language",
        themeLabel = "Appearance",
        darkTheme = "Mine Dark",
        lightTheme = "Warm Paper",
        currencyLabel = "Display currency",
        fxRateLabel = "Daily USD to AFN rate",
        securityPinLabel = "Quick field PIN",
        biometricUnlockLabel = "Biometric unlock",
        simulateOfflineLabel = "Offline site mode",
        companyProfileLabel = "Mine company profile",
    )

    private val fa = ErpStrings(
        brandName = "سیستم معدن نمک هرات",
        brandSub = "عملیات غوریان و کهسان",
        navDashboard = "داشبورد",
        navWeighbridge = "کانته",
        navExtraction = "استخراج",
        navFinance = "مالی",
        navMore = "بیشتر",
        modProcessing = "پروسس و گدام",
        modSales = "فروش و قیمت‌گذاری",
        modCustomers = "مشتریان و قراردادها",
        modQc = "لابراتوار کیفیت",
        modStores = "انبار مصارف",
        modExports = "صادرات مرزی",
        modAccounting = "محاسبه و دفتر کل",
        modExpenses = "مصارف معدن",
        modSuppliers = "بل‌های فروشندگان",
        modObligations = "تعهدات دولتی",
        modReports = "گزارشات و خروجی",
        modSettings = "تنظیمات",
        modHrHse = "منابع بشری و ایمنی",
        modAudit = "گزارش تفتیش",
        secOperations = "عملیات معدن",
        secFinanceGovernance = "مالی و مقررات",
        secPeopleAdmin = "پرسونل، گزارشات و مدیریت",
        online = "آنلاین",
        offlineMode = "ساحه آفلاین",
        pendingSync = "در انتظار همگام‌سازی",
        syncNow = "همگام‌سازی",
        syncing = "در حال همگام‌سازی...",
        search = "جستجوی اسناد...",
        addNew = "ثبت جدید",
        save = "ذخیره",
        cancel = "لغو",
        next = "بعدی",
        back = "قبلی",
        confirm = "تأیید",
        close = "بستن",
        all = "همه",
        active = "فعال",
        pending = "در انتظار",
        voided = "باطل شده",
        paid = "پرداخت شده",
        unpaid = "پرداخت نشده",
        sharePdf = "اشتراک PDF",
        shareWhatsApp = "ارسال در واتساپ",
        scanQr = "اسکن QR",
        exportCsv = "خروجی CSV",
        kpiExtracted = "استخراج امروز",
        kpiProcessed = "موجودی پروسس شده",
        kpiDispatched = "ارسال شده (تن)",
        kpiRevenue = "عاید ناخالص",
        quickActions = "عملیات سریع",
        newTicket = "تکت کانته جدید",
        logExtraction = "ثبت استخراج",
        activeZones = "زون‌های فعال معدن",
        weeklyProduction = "تولید هفته‌وار",
        recentActivity = "فعالیت‌های اخیر",
        ticketWizardTitle = "صدور تکت کانته (بارنامه)",
        stepTruckParty = "۱. موتر و طرف معامله",
        stepGradePricing = "۲. نوع نمک و قیمت",
        stepWeightsConfirm = "۳. وزن و صدور تکت",
        truckPlate = "پلیت موتر",
        driverName = "نام راننده",
        driverTazkira = "تذکره راننده",
        counterparty = "خریدار / طرف معامله",
        grossWeightKg = "وزن مجموعی (کیلوگرام)",
        tareWeightKg = "وزن خالی موتر (کیلوگرام)",
        netWeight = "وزن خالص",
        issueTicket = "صدور تکت کانته",
        requestVoid = "درخواست ابطال",
        approveVoid = "تأیید ابطال",
        voidReason = "دلیل الزامی ابطال",
        qrVerified = "تکت معتبر تأیید شد",
        qrNotFound = "تکت مشابه در دستگاه یافت نشد",
        zonesTab = "زون‌ها",
        logsTab = "ثبت شفت",
        fleetTab = "ماشین‌آلات",
        rawTonnageMt = "مقدار استخراج (تن)",
        fuelUsedL = "مصرف دیزل (لیتر)",
        moisturePct = "رطوبت (٪)",
        crewLead = "سرپرست تیم",
        equipment = "ماشین‌آلات",
        pricingCalcTab = "قیمت‌گذاری",
        invoicesTab = "بل‌ها",
        settlementsTab = "پرداخت‌ها",
        royaltiesTab = "وزارت معادن",
        landedCost = "هزینه تمام‌شد / تن",
        finalPrice = "قیمت نهایی فی تن",
        estProfit = "مفاد تخمینی",
        createSaleInvoice = "ثبت فروش و بل",
        settleInvoice = "ثبت پرداخت",
        postSettlement = "ثبت تصفیه حساب",
        signInTitle = "ورود اپراتور",
        serverUrlLabel = "آدرس سرور ERP",
        emailLabel = "ایمیل اپراتور",
        passwordLabel = "رمز عبور",
        signInServer = "ورود به سرور",
        quickOfflineFieldLogin = "ورود سریع ساحوی (آفلاین)",
        enterPinTitle = "پین ۴ رقمی را وارد کنید",
        unlockWithBiometrics = "باز کردن با اثر انگشت",
        wrongPinError = "پین اشتباه است. دوباره تلاش کنید.",
        setupPinTitle = "تنظیم پین ۴ رقمی سریع",
        pinSaved = "پین ورود سریع ذخیره شد",
        signOut = "خروج از حساب",
        languageLabel = "زبان برنامه",
        themeLabel = "ظاهر برنامه",
        darkTheme = "تاریک معدن",
        lightTheme = "کاغذی روشن",
        currencyLabel = "واحد پولی",
        fxRateLabel = "نرخ روز دالر به افغانی",
        securityPinLabel = "پین ورود سریع",
        biometricUnlockLabel = "ورود با اثر انگشت",
        simulateOfflineLabel = "حالت آفلاین ساحه",
        companyProfileLabel = "مشخصات شرکت معدن",
    )

    private val ps = ErpStrings(
        brandName = "د هرات مالګې کان سیستم",
        brandSub = "د غوریان او کهسان عملیات",
        navDashboard = "ډشبورډ",
        navWeighbridge = "کانټه",
        navExtraction = "استخراج",
        navFinance = "مالي",
        navMore = "نور",
        modProcessing = "پروسس او ګدام",
        modSales = "پلور او بیه",
        modCustomers = "پېرودونکي او تړونونه",
        modQc = "د کیفیت لابراتوار",
        modStores = "د توکو ګدام",
        modExports = "سرحدي صادرات",
        modAccounting = "محاسبه او دفتر",
        modExpenses = "د کان لګښتونه",
        modSuppliers = "د عرضه کوونکو بیلونه",
        modObligations = "دولتي مکلفیتونه",
        modReports = "راپورونه او صادرات",
        modSettings = "تنظیمات",
        modHrHse = "کارکوونکي او خوندیتوب",
        modAudit = "د پلټنې راپور",
        secOperations = "د کان عملیات",
        secFinanceGovernance = "مالي او مقررات",
        secPeopleAdmin = "کارکوونکي، راپورونه او اداره",
        online = "آنلاین",
        offlineMode = "آفلاین ساحه",
        pendingSync = "همغږۍ ته منتظر",
        syncNow = "همغږي کول",
        syncing = "همغږي کیږي...",
        search = "لټون...",
        addNew = "نوی ثبت",
        save = "خوندي کول",
        cancel = "لغوه",
        next = "بل",
        back = "شاته",
        confirm = "تایید",
        close = "تړل",
        all = "ټول",
        active = "فعال",
        pending = "منتظر",
        voided = "باطل شوی",
        paid = "تادیه شوی",
        unpaid = "ناتادیه",
        sharePdf = "PDF شریکول",
        shareWhatsApp = "واټساپ رسید",
        scanQr = "QR سکن",
        exportCsv = "CSV صادرول",
        kpiExtracted = "نننی استخراج",
        kpiProcessed = "پروسس شوې زېرمه",
        kpiDispatched = "لېږل شوی (ټن)",
        kpiRevenue = "ټول عاید",
        quickActions = "چټک عملیات",
        newTicket = "نوی کانټه ټکټ",
        logExtraction = "د استخراج ثبت",
        activeZones = "فعال د کان زونونه",
        weeklyProduction = "اوونیز تولید",
        recentActivity = "وروستي فعالیتونه",
        ticketWizardTitle = "د کانټې ټکټ صادرول",
        stepTruckParty = "۱. موټر او پېرودونکی",
        stepGradePricing = "۲. د مالګې ډول او بیه",
        stepWeightsConfirm = "۳. وزن او صادرول",
        truckPlate = "د موټر پلېټ",
        driverName = "د چلوونکي نوم",
        driverTazkira = "د چلوونکي تذکره",
        counterparty = "پېرودونکی / شرکت",
        grossWeightKg = "مجموعي وزن (کیلو)",
        tareWeightKg = "د موټر خالي وزن (کیلو)",
        netWeight = "خالص وزن",
        issueTicket = "کانټه ټکټ صادرول",
        requestVoid = "د ابطال غوښتنه",
        approveVoid = "ابطال تاییدول",
        voidReason = "د ابطال اړین دلیل",
        qrVerified = "معتبر ټکټ تایید شو",
        qrNotFound = "ورته ټکټ ونه موندل شو",
        zonesTab = "زونونه",
        logsTab = "شفټ ثبتونه",
        fleetTab = "ماشین آلات",
        rawTonnageMt = "استخراج (ټن)",
        fuelUsedL = "ډیزل (لیتر)",
        moisturePct = "رطوبت (٪)",
        crewLead = "د ډلې مشر",
        equipment = "ماشین آلات",
        pricingCalcTab = "بیه ټاکل",
        invoicesTab = "بیلونه",
        settlementsTab = "تادیات",
        royaltiesTab = "د کانونو وزارت",
        landedCost = "تمام شوی لګښت / ټن",
        finalPrice = "وروستۍ بیه په ټن",
        estProfit = "تخمیني ګټه",
        createSaleInvoice = "پلور او بیل ثبتول",
        settleInvoice = "تادیه ثبتول",
        postSettlement = "حساب تصفیه کول",
        signInTitle = "د کاروونکي ننوتل",
        serverUrlLabel = "د ERP سرور پته",
        emailLabel = "ایمیل",
        passwordLabel = "پټنوم",
        signInServer = "سرور ته ننوتل",
        quickOfflineFieldLogin = "چټک آفلاین ساحوي ننوتل",
        enterPinTitle = "۴ عددي پین دننه کړئ",
        unlockWithBiometrics = "د ګوتې نښې سره خلاصول",
        wrongPinError = "پین ناسم دی. بیا هڅه وکړئ.",
        setupPinTitle = "۴ عددي چټک پین وټاکئ",
        pinSaved = "چټک پین خوندي شو",
        signOut = "وتل",
        languageLabel = "ژبه",
        themeLabel = "بڼه",
        darkTheme = "تور کان",
        lightTheme = "روښانه کاغذ",
        currencyLabel = "اسعار",
        fxRateLabel = "د ډالر او افغانۍ نرخ",
        securityPinLabel = "چټک پین",
        biometricUnlockLabel = "د ګوتې نښه",
        simulateOfflineLabel = "آفلاین ساحوي حالت",
        companyProfileLabel = "د شرکت معلومات",
    )

    fun strings(lang: LangCode): ErpStrings = when (lang) {
        LangCode.EN -> en
        LangCode.FA -> fa
        LangCode.PS -> ps
    }

    fun saltGradeLabel(grade: SaltGrade, lang: LangCode): String = when (grade) {
        SaltGrade.INDUSTRIAL_RAW_ROCK -> when (lang) {
            LangCode.EN -> "Industrial Raw Rock"
            LangCode.FA -> "سنگ نمک صنعتی خام"
            LangCode.PS -> "خام صنعتي ډبرینه مالګه"
        }
        SaltGrade.REFINED_IODIZED_25KG -> when (lang) {
            LangCode.EN -> "Refined Iodized 25kg"
            LangCode.FA -> "نمک آیودین‌دار تصفیه‌شده ۲۵ کیلو"
            LangCode.PS -> "تصفیه شوې آیودین مالګه ۲۵ کیلو"
        }
        SaltGrade.REFINED_IODIZED_50KG -> when (lang) {
            LangCode.EN -> "Refined Iodized 50kg"
            LangCode.FA -> "نمک آیودین‌دار ۵۰ کیلو"
            LangCode.PS -> "آیودین مالګه ۵۰ کیلو"
        }
        SaltGrade.REFINED_IODIZED_1KG -> when (lang) {
            LangCode.EN -> "Refined Iodized 1kg Retail"
            LangCode.FA -> "نمک آیودین‌دار ۱ کیلو بسته‌بندی"
            LangCode.PS -> "آیودین مالګه ۱ کیلو بسته"
        }
        SaltGrade.LIVESTOCK_SALT_BLOCK -> when (lang) {
            LangCode.EN -> "Livestock Salt Block"
            LangCode.FA -> "بلاک نمک مالداری"
            LangCode.PS -> "د څارویو مالګې بلاک"
        }
        SaltGrade.DEICING_CHEMICAL -> when (lang) {
            LangCode.EN -> "De-icing & Chemical"
            LangCode.FA -> "نمک ضد یخ و کیمیاوی"
            LangCode.PS -> "ضد یخ او کیمیاوي مالګه"
        }
    }

    fun destinationLabel(dest: DestinationType, lang: LangCode): String = when (dest) {
        DestinationType.HERAT_LOCAL -> when (lang) {
            LangCode.EN -> "Herat Local"
            LangCode.FA -> "بازار محلی هرات"
            LangCode.PS -> "د هرات سیمه‌ییز بازار"
        }
        DestinationType.DOMESTIC_PROVINCE -> when (lang) {
            LangCode.EN -> "Domestic Province"
            LangCode.FA -> "ولایات داخلی"
            LangCode.PS -> "کورني ولایتونه"
        }
        DestinationType.ISLAM_QALA_EXPORT -> when (lang) {
            LangCode.EN -> "Islam Qala Export"
            LangCode.FA -> "صادرات اسلام‌قلعه"
            LangCode.PS -> "د اسلام‌قلعه صادرات"
        }
        DestinationType.TORGHUNDI_EXPORT -> when (lang) {
            LangCode.EN -> "Torghundi Export"
            LangCode.FA -> "صادرات تورغندی"
            LangCode.PS -> "د تورغونډۍ صادرات"
        }
    }

    fun roleLabel(role: UserRole, lang: LangCode): String = when (role) {
        UserRole.MINE_OWNER -> when (lang) {
            LangCode.EN -> "Mine Owner"
            LangCode.FA -> "مالک معدن"
            LangCode.PS -> "د کان مالک"
        }
        UserRole.SITE_OPS_MANAGER -> when (lang) {
            LangCode.EN -> "Site Ops Manager"
            LangCode.FA -> "مدیر عملیات ساحه"
            LangCode.PS -> "د ساحې عملیاتو مدیر"
        }
        UserRole.WEIGHBRIDGE_CLERK -> when (lang) {
            LangCode.EN -> "Weighbridge Clerk"
            LangCode.FA -> "مأمور کانته"
            LangCode.PS -> "د کانټې کارمند"
        }
        UserRole.WAREHOUSE_OFFICER -> when (lang) {
            LangCode.EN -> "Warehouse Officer"
            LangCode.FA -> "مسئول گدام"
            LangCode.PS -> "د ګدام مسؤل"
        }
        UserRole.FINANCE_OFFICER -> when (lang) {
            LangCode.EN -> "Finance Officer"
            LangCode.FA -> "مسئول مالی"
            LangCode.PS -> "مالي مسؤل"
        }
        UserRole.HSE_COMPLIANCE_OFFICER -> when (lang) {
            LangCode.EN -> "HSE & Compliance"
            LangCode.FA -> "ایمنی و مقررات"
            LangCode.PS -> "خوندیتوب او مقررات"
        }
    }

    fun formatMoney(amountAfn: Double, currency: CurrencyCode, usdToAfn: Double): String {
        val fx = if (usdToAfn > 0) usdToAfn else 71.5
        val nf = NumberFormat.getNumberInstance(Locale.US)
        return if (currency == CurrencyCode.USD) {
            nf.maximumFractionDigits = 2
            nf.minimumFractionDigits = 0
            "$${nf.format(amountAfn / fx)}"
        } else {
            nf.maximumFractionDigits = 0
            "${nf.format(amountAfn)} AFN"
        }
    }

    fun formatMt(mt: Double): String = String.format(Locale.US, "%,.1f MT", mt)
    fun formatKg(kg: Double): String = String.format(Locale.US, "%,.0f kg", kg)
}
