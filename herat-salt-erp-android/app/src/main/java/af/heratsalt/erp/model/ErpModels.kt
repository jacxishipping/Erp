package af.heratsalt.erp.model

import com.google.gson.annotations.SerializedName

enum class LangCode(val code: String, val displayName: String, val isRtl: Boolean) {
    @SerializedName("en") EN("en", "English", false),
    @SerializedName("fa") FA("fa", "دری (Dari)", true),
    @SerializedName("ps") PS("ps", "پښتو (Pashto)", true);

    companion object {
        fun fromCode(code: String?): LangCode = entries.firstOrNull { it.code.equals(code, true) } ?: EN
    }
}

enum class CurrencyCode(val code: String, val symbol: String) {
    @SerializedName("AFN") AFN("AFN", "؋"),
    @SerializedName("USD") USD("USD", "$");
}

enum class UserRole {
    @SerializedName("MINE_OWNER") MINE_OWNER,
    @SerializedName("SITE_OPS_MANAGER") SITE_OPS_MANAGER,
    @SerializedName("WEIGHBRIDGE_CLERK") WEIGHBRIDGE_CLERK,
    @SerializedName("WAREHOUSE_OFFICER") WAREHOUSE_OFFICER,
    @SerializedName("FINANCE_OFFICER") FINANCE_OFFICER,
    @SerializedName("HSE_COMPLIANCE_OFFICER") HSE_COMPLIANCE_OFFICER,
}

enum class SaltGrade {
    @SerializedName("INDUSTRIAL_RAW_ROCK") INDUSTRIAL_RAW_ROCK,
    @SerializedName("REFINED_IODIZED_25KG") REFINED_IODIZED_25KG,
    @SerializedName("REFINED_IODIZED_50KG") REFINED_IODIZED_50KG,
    @SerializedName("REFINED_IODIZED_1KG") REFINED_IODIZED_1KG,
    @SerializedName("LIVESTOCK_SALT_BLOCK") LIVESTOCK_SALT_BLOCK,
    @SerializedName("DEICING_CHEMICAL") DEICING_CHEMICAL,
}

enum class TicketDirection {
    @SerializedName("INBOUND_SUPPLY") INBOUND_SUPPLY,
    @SerializedName("OUTBOUND_DISPATCH") OUTBOUND_DISPATCH,
}

enum class TicketStatus {
    @SerializedName("ACTIVE") ACTIVE,
    @SerializedName("VOID_PENDING") VOID_PENDING,
    @SerializedName("VOIDED") VOIDED,
}

enum class DestinationType {
    @SerializedName("HERAT_LOCAL") HERAT_LOCAL,
    @SerializedName("DOMESTIC_PROVINCE") DOMESTIC_PROVINCE,
    @SerializedName("ISLAM_QALA_EXPORT") ISLAM_QALA_EXPORT,
    @SerializedName("TORGHUNDI_EXPORT") TORGHUNDI_EXPORT,
}

enum class ExtractionMethod {
    @SerializedName("ROCK_BLASTING_CUTTING") ROCK_BLASTING_CUTTING,
    @SerializedName("SOLAR_EVAPORATION") SOLAR_EVAPORATION,
}

enum class SyncState {
    @SerializedName("SYNCED") SYNCED,
    @SerializedName("PENDING_SYNC") PENDING_SYNC,
}

enum class ErpModule(val id: String) {
    DASHBOARD("dashboard"),
    WEIGHBRIDGE("weighbridge"),
    EXTRACTION("extraction"),
    PROCESSING("processing"),
    FINANCE("finance"),
    SALES("sales"),
    CUSTOMERS("customers"),
    QC("qc"),
    STORES("stores"),
    EXPORTS("exports"),
    ACCOUNTING("accounting"),
    EXPENSES("expenses"),
    SUPPLIERS("suppliers"),
    OBLIGATIONS("obligations"),
    REPORTS("reports"),
    SETTINGS("settings"),
    HR_HSE("hr_hse"),
    AUDIT("audit"),
    ADMIN_DATA("admin_data"),
}

data class OperatorSession(
    val id: String,
    val email: String,
    val fullName: String,
    val role: UserRole,
    val preferredLang: LangCode = LangCode.EN,
    val isOfflineSession: Boolean = true,
)

data class MineZone(
    val id: String,
    val code: String,
    val region: String,
    val nameEn: String,
    val nameFa: String,
    val namePs: String,
    val zoneType: String,
    val gpsCoords: String,
    val estimatedReservesMt: Double,
    val dailyTargetMt: Double,
    val todayExtractedMt: Double,
    val isActive: Boolean = true,
) {
    fun localizedName(lang: LangCode): String = when (lang) {
        LangCode.EN -> nameEn
        LangCode.FA -> nameFa
        LangCode.PS -> namePs
    }
}

data class FleetAsset(
    val id: String,
    val assetCode: String,
    val name: String,
    val category: String,
    val engineHours: Double,
    val nextServiceHours: Double,
    val status: String,
    val lastServiceDate: String,
    val downtimeHoursMonth: Double,
    val lastNote: String? = null,
)

data class ExtractionLog(
    val id: String,
    val clientSyncId: String,
    val zoneId: String,
    val zoneCode: String,
    val shiftCode: String,
    val logDate: String,
    val method: ExtractionMethod,
    val rawTonnageMt: Double,
    val crewLeadName: String,
    val equipmentCode: String,
    val fuelUsedL: Double,
    val engineHoursDelta: Double,
    val moisturePct: Double,
    val notes: String? = null,
    val offlineCreatedAt: String,
    val syncedAt: String? = null,
    val syncState: SyncState = SyncState.SYNCED,
)

data class WeighbridgeTicket(
    val id: String,
    val clientSyncId: String,
    val ticketNumber: String,
    val direction: TicketDirection,
    val status: TicketStatus,
    val truckPlate: String,
    val driverName: String,
    val driverTazkira: String,
    val counterpartyName: String,
    val paymentMethod: String? = "CASH",
    val hawalaRef: String? = null,
    val zoneCode: String? = null,
    val saltGrade: SaltGrade,
    val destinationType: DestinationType,
    val destinationDetail: String,
    val grossWeightKg: Double,
    val tareWeightKg: Double,
    val netWeightKg: Double,
    val unitPriceAfnPerMt: Double,
    val lockedUsdToAfn: Double,
    val scaleDeviceId: String,
    val qrPayloadHash: String,
    val weighOutAt: String,
    val operatorName: String,
    val voidReason: String? = null,
    val voidApprovedBy: String? = null,
    val offlineCreatedAt: String,
    val syncedAt: String? = null,
    val syncState: SyncState = SyncState.SYNCED,
) {
    val netWeightMt: Double get() = netWeightKg / 1000.0
    val totalValueAfn: Double get() = netWeightMt * unitPriceAfnPerMt
    val totalValueUsd: Double get() = if (lockedUsdToAfn > 0) totalValueAfn / lockedUsdToAfn else 0.0
}

data class AuditLogEntry(
    val id: String,
    val tableName: String,
    val recordRef: String,
    val action: String,
    val summary: String,
    val actorName: String,
    val actorRole: UserRole? = null,
    val createdAt: String,
)

data class DailyProductionPoint(
    val day: String,
    val extractedMt: Double,
    val processedMt: Double,
    val dispatchedMt: Double,
)

data class Warehouse(
    val id: String,
    val code: String,
    val nameEn: String,
    val nameFa: String,
    val namePs: String,
    val locationType: String,
    val capacityMt: Double,
) {
    fun localizedName(lang: LangCode): String = when (lang) {
        LangCode.EN -> nameEn
        LangCode.FA -> nameFa
        LangCode.PS -> namePs
    }
}

data class WarehouseStockItem(
    val warehouseId: String,
    val warehouseCode: String,
    val saltGrade: SaltGrade,
    val quantityMt: Double,
)

data class InventoryTransfer(
    val id: String,
    val transferCode: String,
    val type: String,
    val fromWarehouseCode: String,
    val toWarehouseCode: String? = null,
    val saltGrade: SaltGrade,
    val quantityMt: Double,
    val reason: String,
    val recordedBy: String,
    val createdAt: String,
)

data class ProcessingBatch(
    val id: String,
    val batchCode: String,
    val intakeTonnageMt: Double,
    val outputTonnageMt: Double,
    val shrinkageMt: Double,
    val saltGrade: SaltGrade,
    val iodinePpm: Double,
    val moistureAfterPct: Double,
    val warehouseId: String,
    val warehouseCode: String,
    val supervisorName: String,
    val processedAt: String,
)

data class CustomerAccount(
    val id: String,
    val code: String,
    val companyName: String,
    val customerType: String,
    val phone: String,
    val creditLimitAfn: Double,
    val outstandingAfn: Double,
    val preferredCurrency: CurrencyCode = CurrencyCode.AFN,
)

data class TonnageContract(
    val id: String,
    val contractCode: String,
    val customerName: String,
    val saltGrade: SaltGrade,
    val contractedMt: Double,
    val deliveredMt: Double,
    val tierPriceAfnPerMt: Double,
    val currency: CurrencyCode = CurrencyCode.AFN,
    val validUntil: String,
    val status: String = "ACTIVE",
)

data class InvoiceRecord(
    val id: String,
    val invoiceNumber: String,
    val ticketNumber: String,
    val customerName: String,
    val quantityMt: Double,
    val totalAfn: Double,
    val paidAfn: Double,
    val lockedUsdToAfn: Double,
    val status: String,
    val issuedAt: String,
)

data class FinancialEntry(
    val id: String,
    val clientSyncId: String? = null,
    val entryType: String,
    val counterparty: String,
    val currency: CurrencyCode,
    val amount: Double,
    val lockedUsdToAfn: Double,
    val amountAfnEquiv: Double,
    val method: String,
    val hawalaSarafName: String? = null,
    val hawalaCode: String? = null,
    val bankRef: String? = null,
    val recordedBy: String,
    val recordedAt: String,
)

data class MompRoyaltyAssessment(
    val id: String,
    val periodLabel: String,
    val extractedMt: Double,
    val exportedMt: Double,
    val royaltyRateAfnPerMt: Double,
    val totalRoyaltyAfn: Double,
    val customsBorderRef: String,
    val status: String,
)

data class AppSettings(
    val companyName: String = "Herat Salt Mine Co. (Ghoryan & Kuhsan)",
    val mompLicenseNo: String = "MOMP-HRT-2026-0419",
    val taxIdTin: String = "AFG-TIN-9048211",
    val scaleDeviceId: String = "KANTA-GHR-01",
    val mompRoyaltyRateAfnPerMt: Double = 350.0,
    val defaultMarginPct: Double = 25.0,
)

data class OperatorAccount(
    val email: String,
    val fullName: String,
    val role: UserRole,
    val isActive: Boolean = true,
    val phone: String = "",
)

data class GlAccount(
    val code: String,
    val name: String,
    val accountType: String,
    val debitAfn: Double,
    val creditAfn: Double,
)

data class JournalRecord(
    val entryNumber: String,
    val entryDate: String,
    val memo: String,
    val debitAccountCode: String,
    val creditAccountCode: String,
    val amountAfn: Double,
)

data class SupplierBill(
    val billNumber: String,
    val supplierName: String,
    val category: String,
    val amountAfn: Double,
    val dueDate: String,
    val status: String,
    val paymentRef: String = "",
)

data class QcLabTest(
    val testCode: String,
    val batchCode: String,
    val saltGrade: String,
    val naClPurityPct: Double,
    val moisturePct: Double,
    val iodinePpm: Double,
    val insolublePct: Double,
    val status: String,
    val testedBy: String,
    val testedAt: String,
)

data class ExportShipment(
    val shipmentCode: String,
    val customsDeclNo: String,
    val borderPost: String,
    val buyerName: String,
    val truckPlate: String,
    val tonnageMt: Double,
    val freightAfn: Double,
    val status: String,
    val updatedAt: String,
)

data class ConsumableItem(
    val skuCode: String,
    val itemName: String,
    val category: String,
    val unit: String,
    val stockQty: Double,
    val reorderLevel: Double,
    val unitCostAfn: Double,
)

data class GovernmentObligation(
    val obligationCode: String,
    val title: String,
    val obligationType: String,
    val category: String,
    val ministryOrAgency: String,
    val budgetOrDueAfn: Double,
    val paidOrSpentAfn: Double,
    val dueDate: String,
    val status: String,
    val referenceDoc: String,
)

data class MineExpense(
    val expenseCode: String,
    val category: String,
    val description: String,
    val payee: String,
    val amountAfn: Double,
    val paymentAccountCode: String,
    val receiptRef: String,
    val recordedAt: String,
)

data class EmployeePayrollRecord(
    val id: String,
    val employeeCode: String,
    val fullName: String,
    val tazkiraNo: String,
    val roleTitle: String,
    val daysWorked: Int,
    val dailyWageAfn: Double,
    val tonBonusAfn: Double,
    val overtimeAfn: Double,
    val advancesDeductionAfn: Double,
    val netPayableAfn: Double,
    val salaryStatus: String = "UNPAID",
)

data class AttendanceRecord(
    val id: String,
    val clientSyncId: String,
    val employeeCode: String,
    val fullName: String,
    val shiftCode: String,
    val method: String,
    val checkInAt: String,
    val status: String,
    val syncState: SyncState = SyncState.SYNCED,
)

data class PpeIssuance(
    val id: String,
    val employeeCode: String,
    val fullName: String,
    val items: String,
    val issuedDate: String,
    val inspector: String,
)

data class HseIncident(
    val id: String,
    val clientSyncId: String? = null,
    val zoneCode: String,
    val incidentType: String,
    val severity: String,
    val description: String,
    val ppeCompliant: Boolean,
    val reportedBy: String,
    val reportedAt: String,
    val syncState: SyncState = SyncState.SYNCED,
)

data class ErpServerState(
    val usdToAfn: Double = 71.5,
    val zones: List<MineZone> = emptyList(),
    val fleetAssets: List<FleetAsset> = emptyList(),
    val extractionLogs: List<ExtractionLog> = emptyList(),
    val weighbridgeTickets: List<WeighbridgeTicket> = emptyList(),
    val auditLogs: List<AuditLogEntry> = emptyList(),
    val weeklySeries: List<DailyProductionPoint> = emptyList(),
    val warehouses: List<Warehouse> = emptyList(),
    val warehouseStock: List<WarehouseStockItem> = emptyList(),
    val inventoryTransfers: List<InventoryTransfer> = emptyList(),
    val processingBatches: List<ProcessingBatch> = emptyList(),
    val customers: List<CustomerAccount> = emptyList(),
    val contracts: List<TonnageContract> = emptyList(),
    val invoices: List<InvoiceRecord> = emptyList(),
    val financialLedger: List<FinancialEntry> = emptyList(),
    val mompRoyalties: List<MompRoyaltyAssessment> = emptyList(),
    val payrollRecords: List<EmployeePayrollRecord> = emptyList(),
    val attendanceRecords: List<AttendanceRecord> = emptyList(),
    val ppeIssuances: List<PpeIssuance> = emptyList(),
    val hseIncidents: List<HseIncident> = emptyList(),
    val mineExpenses: List<MineExpense> = emptyList(),
    val appSettings: AppSettings = AppSettings(),
    val operators: List<OperatorAccount> = emptyList(),
    val glAccounts: List<GlAccount> = emptyList(),
    val journals: List<JournalRecord> = emptyList(),
    val supplierBills: List<SupplierBill> = emptyList(),
    val qcLabTests: List<QcLabTest> = emptyList(),
    val exportShipments: List<ExportShipment> = emptyList(),
    val consumables: List<ConsumableItem> = emptyList(),
    val governmentObligations: List<GovernmentObligation> = emptyList(),
)
