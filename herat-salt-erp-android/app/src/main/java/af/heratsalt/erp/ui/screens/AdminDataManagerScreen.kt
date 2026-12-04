package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Storage
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpUiState

data class AdminFieldEntry(
    val name: String,
    val label: String,
    val value: String,
)

data class AdminRecordRow(
    val entity: String,
    val key: String,
    val codeBadge: String,
    val title: String,
    val subtitle: String,
    val fields: List<AdminFieldEntry>,
)

private val ALL_ADMIN_COLLECTIONS: List<Pair<String, String>> = listOf(
    "zones" to "Quarry Zones",
    "fleetAssets" to "Fleet & Machinery",
    "extractionLogs" to "Extraction Logs",
    "weighbridgeTickets" to "Weighbridge (Kanta)",
    "warehouses" to "Warehouses",
    "warehouseStock" to "Warehouse Stock",
    "processingBatches" to "Processing Batches",
    "inventoryTransfers" to "Stock Transfers",
    "customers" to "Buyer Accounts",
    "contracts" to "Tonnage Contracts",
    "invoices" to "Sales Invoices",
    "financialLedger" to "Financial Ledger",
    "mompRoyalties" to "MoMP Royalties",
    "mineExpenses" to "Mine Expenses",
    "glAccounts" to "Chart of Accounts",
    "journals" to "Journal Entries",
    "supplierBills" to "Supplier Bills",
    "qcLabTests" to "QC Lab Tests",
    "exportShipments" to "Export Shipments",
    "consumables" to "Consumable Stores",
    "governmentObligations" to "Gov Obligations",
    "payrollRecords" to "Employee Payroll",
    "attendanceRecords" to "Attendance Logs",
    "ppeIssuances" to "PPE Issuances",
    "hseIncidents" to "HSE Incidents",
    "operators" to "System Operators",
    "auditLogs" to "Audit Trail",
)

@Composable
fun AdminDataManagerScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAdminUpdate: (String, String, Map<String, String>) -> Unit,
    onAdminDelete: (String, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var selectedEntity by remember { mutableStateOf("zones") }
    var searchQuery by remember { mutableStateOf("") }
    var editingRow by remember { mutableStateOf<AdminRecordRow?>(null) }
    var deletingRow by remember { mutableStateOf<AdminRecordRow?>(null) }

    val erp = state.erp
    val collectionChips = remember(erp) {
        ALL_ADMIN_COLLECTIONS.map { (entity, label) ->
            val count = buildRowsForEntity(erp, entity).size
            entity to "$label ($count)"
        }
    }

    val rows = remember(erp, selectedEntity, searchQuery) {
        val all = buildRowsForEntity(erp, selectedEntity)
        if (searchQuery.isBlank()) {
            all
        } else {
            val q = searchQuery.trim()
            all.filter { row ->
                row.codeBadge.contains(q, ignoreCase = true) ||
                    row.title.contains(q, ignoreCase = true) ||
                    row.subtitle.contains(q, ignoreCase = true)
            }
        }
    }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = "Admin Master Data (27)",
            subtitle = "Full Mine Owner Edit & Delete Control",
            onBack = onBack,
        )

        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                MineFilterRow(
                    items = collectionChips,
                    selected = selectedEntity,
                    onSelect = { selectedEntity = it },
                )
            }

            item {
                MineSearchBar(
                    query = searchQuery,
                    onQueryChange = { searchQuery = it },
                    placeholder = s.search,
                )
            }

            if (rows.isEmpty()) {
                item {
                    MineEmptyState(
                        title = "No records in this collection",
                        subtitle = "Switch collection or clear search filter.",
                        icon = Icons.Rounded.Storage,
                    )
                }
            } else {
                items(rows, key = { "${it.entity}:${it.key}" }) { row ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            MineCodeTag(row.codeBadge)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                MineSecondaryButton(
                                    text = s.editQuarryAction,
                                    icon = Icons.Rounded.Edit,
                                    onClick = { editingRow = row },
                                )
                                MineDangerButton(
                                    text = s.deleteQuarryAction,
                                    icon = Icons.Rounded.DeleteOutline,
                                    onClick = { deletingRow = row },
                                )
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = row.title,
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = c.textPrimary,
                        )
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = row.subtitle,
                            style = MonoMetaStyle,
                            color = c.textSecondary,
                        )
                    }
                }
            }
        }
    }

    editingRow?.let { target ->
        AdminEditRecordDialog(
            row = target,
            saveLabel = s.save,
            cancelLabel = s.cancel,
            onDismiss = { editingRow = null },
            onSave = { updatedMap ->
                onAdminUpdate(target.entity, target.key, updatedMap)
                editingRow = null
            },
        )
    }

    deletingRow?.let { target ->
        AlertDialog(
            onDismissRequest = { deletingRow = null },
            containerColor = c.bgCard,
            titleContentColor = c.textPrimary,
            textContentColor = c.textSecondary,
            title = {
                Text(
                    text = "${s.deleteQuarryAction}: ${target.codeBadge}",
                    style = MaterialTheme.typography.titleMedium,
                )
            },
            text = {
                Text(
                    text = "Permanently remove ${target.title} (${target.codeBadge}) from ERP database?",
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            confirmButton = {
                MineDangerButton(
                    text = s.deleteQuarryAction,
                    onClick = {
                        onAdminDelete(target.entity, target.key)
                        deletingRow = null
                    },
                )
            },
            dismissButton = {
                MineSecondaryButton(
                    text = s.cancel,
                    onClick = { deletingRow = null },
                )
            },
        )
    }
}

@Composable
private fun AdminEditRecordDialog(
    row: AdminRecordRow,
    saveLabel: String,
    cancelLabel: String,
    onDismiss: () -> Unit,
    onSave: (Map<String, String>) -> Unit,
) {
    val c = LocalMineColors.current
    val fieldValues = remember(row.entity, row.key) {
        mutableStateMapOf<String, String>().apply {
            row.fields.forEach { put(it.name, it.value) }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.bgCard,
        titleContentColor = c.textPrimary,
        textContentColor = c.textSecondary,
        title = {
            Column {
                Text(
                    text = "Edit ${row.codeBadge}",
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                )
                Text(
                    text = row.title,
                    style = MonoMetaStyle,
                    color = c.textMuted,
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                row.fields.forEach { field ->
                    MineTextField(
                        value = fieldValues[field.name] ?: "",
                        onValueChange = { fieldValues[field.name] = it },
                        label = field.label,
                    )
                }
            }
        },
        confirmButton = {
            MinePrimaryButton(
                text = saveLabel,
                onClick = { onSave(fieldValues.toMap()) },
            )
        },
        dismissButton = {
            MineSecondaryButton(
                text = cancelLabel,
                onClick = onDismiss,
            )
        },
    )
}

private fun buildRowsForEntity(erp: ErpServerState, entity: String): List<AdminRecordRow> {
    return when (entity) {
        "zones" -> erp.zones.map { z ->
            AdminRecordRow(
                entity = entity,
                key = z.code,
                codeBadge = z.code,
                title = z.nameEn,
                subtitle = "${z.region} · ${z.zoneType} · Target ${z.dailyTargetMt.toInt()} MT/d · ${if (z.isActive) "Active" else "Inactive"}",
                fields = listOf(
                    AdminFieldEntry("nameEn", "English Name", z.nameEn),
                    AdminFieldEntry("nameFa", "Dari Name", z.nameFa),
                    AdminFieldEntry("namePs", "Pashto Name", z.namePs),
                    AdminFieldEntry("region", "Region (Ghoryan / Kuhsan)", z.region),
                    AdminFieldEntry("zoneType", "Type (PIT / TUNNEL / BRINE_PAN)", z.zoneType),
                    AdminFieldEntry("gpsCoords", "GPS Coordinates", z.gpsCoords),
                    AdminFieldEntry("dailyTargetMt", "Daily Target (MT)", z.dailyTargetMt.toString()),
                    AdminFieldEntry("todayExtractedMt", "Today Extracted (MT)", z.todayExtractedMt.toString()),
                    AdminFieldEntry("estimatedReservesMt", "Reserves (MT)", z.estimatedReservesMt.toString()),
                    AdminFieldEntry("isActive", "Active (true / false)", z.isActive.toString()),
                ),
            )
        }
        "fleetAssets" -> erp.fleetAssets.map { f ->
            AdminRecordRow(
                entity = entity,
                key = f.id,
                codeBadge = f.assetCode,
                title = f.name,
                subtitle = "${f.category} · ${f.status} · ${f.engineHours} hrs",
                fields = listOf(
                    AdminFieldEntry("name", "Machine Name", f.name),
                    AdminFieldEntry("category", "Category", f.category),
                    AdminFieldEntry("status", "Status (OPERATIONAL / SERVICE_DUE / MAINTENANCE / DOWN)", f.status),
                    AdminFieldEntry("engineHours", "Engine Hours", f.engineHours.toString()),
                    AdminFieldEntry("nextServiceHours", "Next Service Hours", f.nextServiceHours.toString()),
                    AdminFieldEntry("downtimeHoursMonth", "Downtime Hours (Month)", f.downtimeHoursMonth.toString()),
                    AdminFieldEntry("lastServiceDate", "Last Service Date", f.lastServiceDate),
                    AdminFieldEntry("lastNote", "Maintenance Note", f.lastNote ?: ""),
                ),
            )
        }
        "extractionLogs" -> erp.extractionLogs.map { l ->
            AdminRecordRow(
                entity = entity,
                key = l.id,
                codeBadge = l.zoneCode,
                title = "${l.rawTonnageMt} MT · ${l.crewLeadName}",
                subtitle = "${l.logDate} · ${l.shiftCode} · ${l.equipmentCode}",
                fields = listOf(
                    AdminFieldEntry("zoneCode", "Zone Code", l.zoneCode),
                    AdminFieldEntry("shiftCode", "Shift (SHIFT_A_DAY / SHIFT_B_NIGHT)", l.shiftCode),
                    AdminFieldEntry("logDate", "Date (YYYY-MM-DD)", l.logDate),
                    AdminFieldEntry("rawTonnageMt", "Raw Tonnage (MT)", l.rawTonnageMt.toString()),
                    AdminFieldEntry("crewLeadName", "Crew Lead", l.crewLeadName),
                    AdminFieldEntry("equipmentCode", "Equipment Code", l.equipmentCode),
                    AdminFieldEntry("fuelUsedL", "Diesel Used (L)", l.fuelUsedL.toString()),
                    AdminFieldEntry("engineHoursDelta", "Engine Hours Delta", l.engineHoursDelta.toString()),
                    AdminFieldEntry("moisturePct", "Moisture %", l.moisturePct.toString()),
                    AdminFieldEntry("notes", "Notes", l.notes ?: ""),
                ),
            )
        }
        "weighbridgeTickets" -> erp.weighbridgeTickets.map { t ->
            AdminRecordRow(
                entity = entity,
                key = t.id,
                codeBadge = t.ticketNumber,
                title = "${t.truckPlate} · ${t.counterpartyName}",
                subtitle = "Net ${t.netWeightKg.toInt()} kg · ${t.saltGrade.name} · ${t.status.name}",
                fields = listOf(
                    AdminFieldEntry("truckPlate", "Truck Plate", t.truckPlate),
                    AdminFieldEntry("driverName", "Driver Name", t.driverName),
                    AdminFieldEntry("driverTazkira", "Driver Tazkira", t.driverTazkira),
                    AdminFieldEntry("counterpartyName", "Buyer / Counterparty", t.counterpartyName),
                    AdminFieldEntry("grossWeightKg", "Gross Weight (kg)", t.grossWeightKg.toString()),
                    AdminFieldEntry("tareWeightKg", "Tare Weight (kg)", t.tareWeightKg.toString()),
                    AdminFieldEntry("unitPriceAfnPerMt", "Unit Price (AFN/MT)", t.unitPriceAfnPerMt.toString()),
                    AdminFieldEntry("status", "Status (ACTIVE / VOID_PENDING / VOIDED)", t.status.name),
                ),
            )
        }
        "warehouses" -> erp.warehouses.map { w ->
            AdminRecordRow(
                entity = entity,
                key = w.code,
                codeBadge = w.code,
                title = w.nameEn,
                subtitle = "${w.locationType} · Capacity ${w.capacityMt.toInt()} MT",
                fields = listOf(
                    AdminFieldEntry("nameEn", "English Name", w.nameEn),
                    AdminFieldEntry("nameFa", "Dari Name", w.nameFa),
                    AdminFieldEntry("namePs", "Pashto Name", w.namePs),
                    AdminFieldEntry("locationType", "Location Type", w.locationType),
                    AdminFieldEntry("capacityMt", "Capacity (MT)", w.capacityMt.toString()),
                ),
            )
        }
        "warehouseStock" -> erp.warehouseStock.map { s ->
            val compositeKey = "${s.warehouseCode}::${s.saltGrade.name}"
            AdminRecordRow(
                entity = entity,
                key = compositeKey,
                codeBadge = s.warehouseCode,
                title = s.saltGrade.name,
                subtitle = "Stock: ${s.quantityMt} MT",
                fields = listOf(
                    AdminFieldEntry("quantityMt", "Quantity (MT)", s.quantityMt.toString()),
                ),
            )
        }
        "processingBatches" -> erp.processingBatches.map { b ->
            AdminRecordRow(
                entity = entity,
                key = b.id,
                codeBadge = b.batchCode,
                title = "${b.saltGrade.name} · ${b.outputTonnageMt} MT",
                subtitle = "Warehouse ${b.warehouseCode} · Iodine ${b.iodinePpm} ppm · ${b.supervisorName}",
                fields = listOf(
                    AdminFieldEntry("warehouseCode", "Warehouse Code", b.warehouseCode),
                    AdminFieldEntry("intakeTonnageMt", "Intake Tonnage (MT)", b.intakeTonnageMt.toString()),
                    AdminFieldEntry("outputTonnageMt", "Output Tonnage (MT)", b.outputTonnageMt.toString()),
                    AdminFieldEntry("iodinePpm", "Iodine (ppm)", b.iodinePpm.toString()),
                    AdminFieldEntry("moistureAfterPct", "Moisture %", b.moistureAfterPct.toString()),
                    AdminFieldEntry("supervisorName", "Supervisor", b.supervisorName),
                ),
            )
        }
        "inventoryTransfers" -> erp.inventoryTransfers.map { t ->
            AdminRecordRow(
                entity = entity,
                key = t.id,
                codeBadge = t.transferCode,
                title = "${t.fromWarehouseCode} -> ${t.toWarehouseCode ?: "ADJUST"}",
                subtitle = "${t.quantityMt} MT · ${t.saltGrade.name} · ${t.reason}",
                fields = listOf(
                    AdminFieldEntry("fromWarehouseCode", "From Warehouse", t.fromWarehouseCode),
                    AdminFieldEntry("toWarehouseCode", "To Warehouse", t.toWarehouseCode ?: ""),
                    AdminFieldEntry("quantityMt", "Quantity (MT)", t.quantityMt.toString()),
                    AdminFieldEntry("reason", "Reason", t.reason),
                ),
            )
        }
        "customers" -> erp.customers.map { c ->
            AdminRecordRow(
                entity = entity,
                key = c.code,
                codeBadge = c.code,
                title = c.companyName,
                subtitle = "${c.customerType} · Bal: ${c.outstandingAfn.toInt()} AFN · Limit: ${c.creditLimitAfn.toInt()} AFN",
                fields = listOf(
                    AdminFieldEntry("companyName", "Company Name", c.companyName),
                    AdminFieldEntry("customerType", "Customer Type", c.customerType),
                    AdminFieldEntry("phone", "Phone", c.phone),
                    AdminFieldEntry("creditLimitAfn", "Credit Limit (AFN)", c.creditLimitAfn.toString()),
                    AdminFieldEntry("outstandingAfn", "Outstanding (AFN)", c.outstandingAfn.toString()),
                ),
            )
        }
        "contracts" -> erp.contracts.map { c ->
            AdminRecordRow(
                entity = entity,
                key = c.contractCode,
                codeBadge = c.contractCode,
                title = c.customerName,
                subtitle = "${c.deliveredMt}/${c.contractedMt} MT · ${c.tierPriceAfnPerMt.toInt()} AFN/MT · ${c.status}",
                fields = listOf(
                    AdminFieldEntry("customerName", "Customer Name", c.customerName),
                    AdminFieldEntry("contractedMt", "Contracted (MT)", c.contractedMt.toString()),
                    AdminFieldEntry("deliveredMt", "Delivered (MT)", c.deliveredMt.toString()),
                    AdminFieldEntry("tierPriceAfnPerMt", "Tier Price (AFN/MT)", c.tierPriceAfnPerMt.toString()),
                    AdminFieldEntry("validUntil", "Valid Until (YYYY-MM-DD)", c.validUntil),
                    AdminFieldEntry("status", "Status (ACTIVE / COMPLETED)", c.status),
                ),
            )
        }
        "invoices" -> erp.invoices.map { i ->
            AdminRecordRow(
                entity = entity,
                key = i.invoiceNumber,
                codeBadge = i.invoiceNumber,
                title = i.customerName,
                subtitle = "${i.quantityMt} MT · Total ${i.totalAfn.toInt()} AFN · Paid ${i.paidAfn.toInt()} AFN · ${i.status}",
                fields = listOf(
                    AdminFieldEntry("customerName", "Customer Name", i.customerName),
                    AdminFieldEntry("ticketNumber", "Ticket Number", i.ticketNumber),
                    AdminFieldEntry("quantityMt", "Quantity (MT)", i.quantityMt.toString()),
                    AdminFieldEntry("totalAfn", "Total (AFN)", i.totalAfn.toString()),
                    AdminFieldEntry("paidAfn", "Paid (AFN)", i.paidAfn.toString()),
                    AdminFieldEntry("status", "Status (ISSUED / PARTIAL / PAID)", i.status),
                ),
            )
        }
        "financialLedger" -> erp.financialLedger.map { f ->
            AdminRecordRow(
                entity = entity,
                key = f.id,
                codeBadge = f.method,
                title = "${f.counterparty} (${f.entryType})",
                subtitle = "${f.amount} ${f.currency.code} (${f.amountAfnEquiv.toInt()} AFN)",
                fields = listOf(
                    AdminFieldEntry("entryType", "Entry Type", f.entryType),
                    AdminFieldEntry("counterparty", "Counterparty", f.counterparty),
                    AdminFieldEntry("amount", "Amount (${f.currency.code})", f.amount.toString()),
                    AdminFieldEntry("method", "Method (CASH / BANK_TRANSFER / HAWALA)", f.method),
                    AdminFieldEntry("hawalaSarafName", "Hawala Saraf", f.hawalaSarafName ?: ""),
                    AdminFieldEntry("hawalaCode", "Hawala / Ref Code", f.hawalaCode ?: ""),
                ),
            )
        }
        "mompRoyalties" -> erp.mompRoyalties.map { r ->
            AdminRecordRow(
                entity = entity,
                key = r.id,
                codeBadge = r.periodLabel,
                title = "Royalty ${r.totalRoyaltyAfn.toInt()} AFN (${r.status})",
                subtitle = "Extracted ${r.extractedMt} MT · Exported ${r.exportedMt} MT · ${r.customsBorderRef}",
                fields = listOf(
                    AdminFieldEntry("extractedMt", "Extracted (MT)", r.extractedMt.toString()),
                    AdminFieldEntry("exportedMt", "Exported (MT)", r.exportedMt.toString()),
                    AdminFieldEntry("royaltyRateAfnPerMt", "Rate (AFN/MT)", r.royaltyRateAfnPerMt.toString()),
                    AdminFieldEntry("totalRoyaltyAfn", "Total Royalty (AFN)", r.totalRoyaltyAfn.toString()),
                    AdminFieldEntry("customsBorderRef", "Customs Border Ref", r.customsBorderRef),
                    AdminFieldEntry("status", "Status (PENDING / FILED / PAID)", r.status),
                ),
            )
        }
        "mineExpenses" -> erp.mineExpenses.map { e ->
            AdminRecordRow(
                entity = entity,
                key = e.expenseCode,
                codeBadge = e.expenseCode,
                title = "${e.category} · ${e.payee}",
                subtitle = "${e.amountAfn.toInt()} AFN · ${e.description}",
                fields = listOf(
                    AdminFieldEntry("category", "Category", e.category),
                    AdminFieldEntry("description", "Description", e.description),
                    AdminFieldEntry("payee", "Payee", e.payee),
                    AdminFieldEntry("amountAfn", "Amount (AFN)", e.amountAfn.toString()),
                    AdminFieldEntry("paymentAccountCode", "Account Code", e.paymentAccountCode),
                    AdminFieldEntry("receiptRef", "Receipt Ref", e.receiptRef),
                ),
            )
        }
        "glAccounts" -> erp.glAccounts.map { a ->
            AdminRecordRow(
                entity = entity,
                key = a.code,
                codeBadge = a.code,
                title = a.name,
                subtitle = "${a.accountType} · Dr ${a.debitAfn.toInt()} / Cr ${a.creditAfn.toInt()} AFN",
                fields = listOf(
                    AdminFieldEntry("name", "Account Name", a.name),
                    AdminFieldEntry("accountType", "Type (ASSET / LIABILITY / EQUITY / REVENUE / EXPENSE)", a.accountType),
                ),
            )
        }
        "journals" -> erp.journals.map { j ->
            AdminRecordRow(
                entity = entity,
                key = j.entryNumber,
                codeBadge = j.entryNumber,
                title = j.memo,
                subtitle = "Dr ${j.debitAccountCode} / Cr ${j.creditAccountCode} · ${j.amountAfn.toInt()} AFN",
                fields = listOf(
                    AdminFieldEntry("memo", "Memo", j.memo),
                    AdminFieldEntry("debitAccountCode", "Debit Account Code", j.debitAccountCode),
                    AdminFieldEntry("creditAccountCode", "Credit Account Code", j.creditAccountCode),
                    AdminFieldEntry("amountAfn", "Amount (AFN)", j.amountAfn.toString()),
                ),
            )
        }
        "supplierBills" -> erp.supplierBills.map { b ->
            AdminRecordRow(
                entity = entity,
                key = b.billNumber,
                codeBadge = b.billNumber,
                title = b.supplierName,
                subtitle = "${b.category} · ${b.amountAfn.toInt()} AFN · Due ${b.dueDate} · ${b.status}",
                fields = listOf(
                    AdminFieldEntry("supplierName", "Supplier Name", b.supplierName),
                    AdminFieldEntry("category", "Category", b.category),
                    AdminFieldEntry("amountAfn", "Amount (AFN)", b.amountAfn.toString()),
                    AdminFieldEntry("dueDate", "Due Date (YYYY-MM-DD)", b.dueDate),
                    AdminFieldEntry("status", "Status (UNPAID / PAID)", b.status),
                    AdminFieldEntry("paymentRef", "Payment Ref", b.paymentRef),
                ),
            )
        }
        "qcLabTests" -> erp.qcLabTests.map { q ->
            AdminRecordRow(
                entity = entity,
                key = q.testCode,
                codeBadge = q.testCode,
                title = "Batch ${q.batchCode} · ${q.status}",
                subtitle = "NaCl ${q.naClPurityPct}% · Moisture ${q.moisturePct}% · Iodine ${q.iodinePpm} ppm",
                fields = listOf(
                    AdminFieldEntry("batchCode", "Batch Code", q.batchCode),
                    AdminFieldEntry("saltGrade", "Salt Grade", q.saltGrade),
                    AdminFieldEntry("naClPurityPct", "NaCl Purity %", q.naClPurityPct.toString()),
                    AdminFieldEntry("moisturePct", "Moisture %", q.moisturePct.toString()),
                    AdminFieldEntry("iodinePpm", "Iodine (ppm)", q.iodinePpm.toString()),
                    AdminFieldEntry("insolublePct", "Insoluble %", q.insolublePct.toString()),
                    AdminFieldEntry("status", "Status (PASSED / HOLD)", q.status),
                ),
            )
        }
        "exportShipments" -> erp.exportShipments.map { s ->
            AdminRecordRow(
                entity = entity,
                key = s.shipmentCode,
                codeBadge = s.shipmentCode,
                title = "${s.buyerName} (${s.borderPost})",
                subtitle = "${s.truckPlate} · ${s.tonnageMt} MT · ${s.status}",
                fields = listOf(
                    AdminFieldEntry("customsDeclNo", "Customs Declaration No", s.customsDeclNo),
                    AdminFieldEntry("borderPost", "Border Post", s.borderPost),
                    AdminFieldEntry("buyerName", "Buyer Name", s.buyerName),
                    AdminFieldEntry("truckPlate", "Truck Plate", s.truckPlate),
                    AdminFieldEntry("tonnageMt", "Tonnage (MT)", s.tonnageMt.toString()),
                    AdminFieldEntry("freightAfn", "Freight (AFN)", s.freightAfn.toString()),
                    AdminFieldEntry("status", "Status (AT_MINE / IN_TRANSIT / BORDER_CLEARED / DELIVERED)", s.status),
                ),
            )
        }
        "consumables" -> erp.consumables.map { c ->
            AdminRecordRow(
                entity = entity,
                key = c.skuCode,
                codeBadge = c.skuCode,
                title = c.itemName,
                subtitle = "${c.category} · Qty ${c.stockQty} ${c.unit} · Reorder ${c.reorderLevel}",
                fields = listOf(
                    AdminFieldEntry("itemName", "Item Name", c.itemName),
                    AdminFieldEntry("category", "Category", c.category),
                    AdminFieldEntry("unit", "Unit", c.unit),
                    AdminFieldEntry("stockQty", "Stock Qty", c.stockQty.toString()),
                    AdminFieldEntry("reorderLevel", "Reorder Level", c.reorderLevel.toString()),
                    AdminFieldEntry("unitCostAfn", "Unit Cost (AFN)", c.unitCostAfn.toString()),
                ),
            )
        }
        "governmentObligations" -> erp.governmentObligations.map { o ->
            AdminRecordRow(
                entity = entity,
                key = o.obligationCode,
                codeBadge = o.obligationCode,
                title = o.title,
                subtitle = "${o.ministryOrAgency} · ${o.paidOrSpentAfn.toInt()}/${o.budgetOrDueAfn.toInt()} AFN · ${o.status}",
                fields = listOf(
                    AdminFieldEntry("title", "Title", o.title),
                    AdminFieldEntry("obligationType", "Type (CASH_PAYMENT / BUILD_PROJECT)", o.obligationType),
                    AdminFieldEntry("category", "Category", o.category),
                    AdminFieldEntry("ministryOrAgency", "Ministry / Agency", o.ministryOrAgency),
                    AdminFieldEntry("budgetOrDueAfn", "Budget / Due (AFN)", o.budgetOrDueAfn.toString()),
                    AdminFieldEntry("paidOrSpentAfn", "Paid / Spent (AFN)", o.paidOrSpentAfn.toString()),
                    AdminFieldEntry("dueDate", "Due Date (YYYY-MM-DD)", o.dueDate),
                    AdminFieldEntry("status", "Status (PENDING / IN_PROGRESS / COMPLETED)", o.status),
                    AdminFieldEntry("referenceDoc", "Reference Document", o.referenceDoc),
                ),
            )
        }
        "payrollRecords" -> erp.payrollRecords.map { p ->
            AdminRecordRow(
                entity = entity,
                key = p.employeeCode,
                codeBadge = p.employeeCode,
                title = p.fullName,
                subtitle = "${p.roleTitle} · ${p.daysWorked}d · Net ${p.netPayableAfn.toInt()} AFN · ${p.salaryStatus}",
                fields = listOf(
                    AdminFieldEntry("fullName", "Full Name", p.fullName),
                    AdminFieldEntry("tazkiraNo", "Tazkira No", p.tazkiraNo),
                    AdminFieldEntry("roleTitle", "Role Title", p.roleTitle),
                    AdminFieldEntry("daysWorked", "Days Worked", p.daysWorked.toString()),
                    AdminFieldEntry("dailyWageAfn", "Daily Wage (AFN)", p.dailyWageAfn.toString()),
                    AdminFieldEntry("tonBonusAfn", "Ton Bonus (AFN)", p.tonBonusAfn.toString()),
                    AdminFieldEntry("advancesDeductionAfn", "Advances Deduction (AFN)", p.advancesDeductionAfn.toString()),
                    AdminFieldEntry("salaryStatus", "Salary Status (UNPAID / PAID)", p.salaryStatus),
                ),
            )
        }
        "attendanceRecords" -> erp.attendanceRecords.map { a ->
            AdminRecordRow(
                entity = entity,
                key = a.id,
                codeBadge = a.employeeCode,
                title = a.fullName,
                subtitle = "${a.shiftCode} · ${a.status} · ${a.checkInAt.take(16).replace('T', ' ')}",
                fields = listOf(
                    AdminFieldEntry("employeeCode", "Employee Code", a.employeeCode),
                    AdminFieldEntry("fullName", "Full Name", a.fullName),
                    AdminFieldEntry("shiftCode", "Shift Code", a.shiftCode),
                    AdminFieldEntry("status", "Status (PRESENT / LATE / ABSENT)", a.status),
                ),
            )
        }
        "ppeIssuances" -> erp.ppeIssuances.map { p ->
            AdminRecordRow(
                entity = entity,
                key = p.id,
                codeBadge = p.employeeCode,
                title = "${p.fullName} — ${p.items}",
                subtitle = "${p.issuedDate} · Inspector: ${p.inspector}",
                fields = listOf(
                    AdminFieldEntry("employeeCode", "Employee Code", p.employeeCode),
                    AdminFieldEntry("fullName", "Full Name", p.fullName),
                    AdminFieldEntry("items", "PPE Items", p.items),
                    AdminFieldEntry("issuedDate", "Issued Date", p.issuedDate),
                    AdminFieldEntry("inspector", "Inspector", p.inspector),
                ),
            )
        }
        "hseIncidents" -> erp.hseIncidents.map { h ->
            AdminRecordRow(
                entity = entity,
                key = h.id,
                codeBadge = h.zoneCode,
                title = "${h.incidentType} (${h.severity})",
                subtitle = h.description,
                fields = listOf(
                    AdminFieldEntry("zoneCode", "Zone Code", h.zoneCode),
                    AdminFieldEntry("incidentType", "Incident Type", h.incidentType),
                    AdminFieldEntry("severity", "Severity (LOW / MEDIUM / HIGH / CRITICAL)", h.severity),
                    AdminFieldEntry("description", "Description", h.description),
                    AdminFieldEntry("ppeCompliant", "PPE Compliant (true / false)", h.ppeCompliant.toString()),
                    AdminFieldEntry("reportedBy", "Reported By", h.reportedBy),
                ),
            )
        }
        "operators" -> erp.operators.map { op ->
            AdminRecordRow(
                entity = entity,
                key = op.email,
                codeBadge = op.role.name,
                title = op.fullName,
                subtitle = "${op.email} · ${if (op.isActive) "Active" else "Inactive"}",
                fields = listOf(
                    AdminFieldEntry("fullName", "Full Name", op.fullName),
                    AdminFieldEntry("phone", "Phone", op.phone),
                    AdminFieldEntry("role", "Role", op.role.name),
                    AdminFieldEntry("isActive", "Active (true / false)", op.isActive.toString()),
                ),
            )
        }
        "auditLogs" -> erp.auditLogs.map { a ->
            AdminRecordRow(
                entity = entity,
                key = a.id,
                codeBadge = a.action,
                title = "${a.tableName} · ${a.recordRef}",
                subtitle = "${a.summary} (${a.actorName})",
                fields = listOf(
                    AdminFieldEntry("tableName", "Table Name", a.tableName),
                    AdminFieldEntry("recordRef", "Record Ref", a.recordRef),
                    AdminFieldEntry("action", "Action", a.action),
                    AdminFieldEntry("summary", "Summary", a.summary),
                    AdminFieldEntry("actorName", "Actor Name", a.actorName),
                ),
            )
        }
        else -> emptyList()
    }
}
