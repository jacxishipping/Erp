package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProcessingWarehousesScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onRecordBatch: (Double, Double, SaltGrade, Double, Double, Warehouse) -> Unit,
    onRecordTransfer: (String, String, SaltGrade, Double, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var tab by remember { mutableStateOf("STOCK") }
    var showBatchSheet by remember { mutableStateOf(false) }
    var showTransferSheet by remember { mutableStateOf(false) }

    val totalStockMt = state.erp.warehouseStock.sumOf { it.quantityMt }
    val totalCapacityMt = state.erp.warehouses.sumOf { it.capacityMt }.coerceAtLeast(1.0)

    Column(modifier = Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modProcessing,
            subtitle = "${state.erp.warehouses.size} warehouses · ${state.erp.processingBatches.size} batches",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageProcessing) {
                { if (tab == "TRANSFERS") showTransferSheet = true else showBatchSheet = true }
            } else null,
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.totalStockLabel to Localization.formatMt(totalStockMt),
                        s.capacityLabel to "${((totalStockMt / totalCapacityMt) * 100).toInt()}%",
                        s.batchesTab to "${state.erp.processingBatches.size}",
                    ),
                )
            }

            item {
                MineSegmentedTabs(
                    items = listOf("STOCK" to s.stockTab, "BATCHES" to s.batchesTab, "TRANSFERS" to s.transfersTab),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }

            when (tab) {
                "STOCK" -> {
                    if (state.erp.warehouses.isEmpty()) {
                        item {
                            MineEmptyState("No warehouses configured", "Sync with the mine server to load depot stock.", icon = Icons.Rounded.Warehouse)
                        }
                    } else {
                        items(state.erp.warehouses, key = { it.id }) { wh ->
                            val itemsHere = state.erp.warehouseStock.filter { it.warehouseCode == wh.code }
                            val totalHere = itemsHere.sumOf { it.quantityMt }
                            val ratio = (totalHere / wh.capacityMt.coerceAtLeast(1.0)).toFloat()
                            MineCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(wh.code)
                                    Text(
                                        "${Localization.formatMt(totalHere)} / ${wh.capacityMt.toInt()} MT (${(ratio * 100).toInt()}%)",
                                        style = MonoMetaStyle,
                                        color = c.textSecondary,
                                    )
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(wh.localizedName(state.lang), style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                                Spacer(Modifier.height(8.dp))
                                MineProgressBar(progress = ratio, color = if (ratio > 0.85f) c.warning else c.accent)
                                Spacer(Modifier.height(10.dp))
                                itemsHere.forEach { st ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(Localization.saltGradeLabel(st.saltGrade, state.lang), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                                        Text(Localization.formatMt(st.quantityMt), style = MonoDataStyle, color = c.textPrimary)
                                    }
                                }
                            }
                        }
                    }
                }
                "BATCHES" -> {
                    if (state.erp.processingBatches.isEmpty()) {
                        item {
                            MineEmptyState("No processing batches", "Tap + to record washing, iodization, and bagging output.", icon = Icons.Rounded.Factory)
                        }
                    } else {
                        items(state.erp.processingBatches, key = { it.id }) { b ->
                            val yieldPct = if (b.intakeTonnageMt > 0) ((b.outputTonnageMt / b.intakeTonnageMt) * 100).toInt() else 0
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(b.batchCode)
                                    MineStatusBadge("$yieldPct% yield · ${b.warehouseCode}", StatusTone.POSITIVE)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(Localization.saltGradeLabel(b.saltGrade, state.lang), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(
                                    "In: ${b.intakeTonnageMt} MT -> Out: ${b.outputTonnageMt} MT (Shrink ${String.format("%.1f", b.shrinkageMt)} MT)",
                                    style = MonoMetaStyle,
                                    color = c.textSecondary,
                                )
                                Text("Iodine: ${b.iodinePpm} ppm · Moisture: ${b.moistureAfterPct}%", style = MonoMetaStyle, color = c.textMuted)
                            }
                        }
                    }
                }
                "TRANSFERS" -> {
                    if (state.erp.inventoryTransfers.isEmpty()) {
                        item {
                            MineEmptyState("No stock transfers", "Tap + to move refined salt between depots.", icon = Icons.Rounded.SwapHoriz)
                        }
                    } else {
                        items(state.erp.inventoryTransfers, key = { it.id }) { trf ->
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(trf.transferCode)
                                    Text(Localization.formatMt(trf.quantityMt), style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.positive)
                                }
                                Spacer(Modifier.height(6.dp))
                                Text("${trf.fromWarehouseCode} -> ${trf.toWarehouseCode ?: "Adjustment"}", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text("${Localization.saltGradeLabel(trf.saltGrade, state.lang)} · ${trf.reason}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showBatchSheet && state.erp.warehouses.isNotEmpty()) {
        ModalBottomSheet(onDismissRequest = { showBatchSheet = false }, containerColor = c.bgCard) {
            var intake by remember { mutableStateOf("100") }
            var output by remember { mutableStateOf("94") }
            var iodine by remember { mutableStateOf("38") }
            var moisture by remember { mutableStateOf("0.45") }
            var grade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
            var wh by remember { mutableStateOf(state.erp.warehouses.first()) }
            val inVal = intake.toDoubleOrNull() ?: 0.0
            val outVal = output.toDoubleOrNull() ?: 0.0
            val shrinkVal = (inVal - outVal).coerceAtLeast(0.0)
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Record processing batch", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(intake, { intake = it }, "Raw intake (MT)", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                    MineTextField(output, { output = it }, "Refined output (MT)", keyboardType = KeyboardType.Decimal, isError = outVal > inVal, modifier = Modifier.weight(1f))
                }
                if (inVal > 0 && outVal <= inVal) {
                    MineAlertBanner(
                        message = "Estimated yield: ${((outVal / inVal) * 100).toInt()}% · Wash shrinkage: ${String.format("%.1f", shrinkVal)} MT",
                        tone = StatusTone.SKY,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(iodine, { iodine = it }, "Iodine (ppm)", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                    MineTextField(moisture, { moisture = it }, "Moisture (%)", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                }
                MineFilterRow(SaltGrade.entries.map { it to Localization.saltGradeLabel(it, state.lang) }, grade) { grade = it }
                MineFilterRow(state.erp.warehouses.map { it to it.code }, wh) { wh = it }
                MinePrimaryButton(
                    text = s.save,
                    enabled = inVal > 0 && outVal > 0 && outVal <= inVal,
                    onClick = {
                        onRecordBatch(inVal, outVal, grade, iodine.toDoubleOrNull() ?: 35.0, moisture.toDoubleOrNull() ?: 0.5, wh)
                        showBatchSheet = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }

    if (showTransferSheet && state.erp.warehouses.size >= 2) {
        ModalBottomSheet(onDismissRequest = { showTransferSheet = false }, containerColor = c.bgCard) {
            var fromWh by remember { mutableStateOf(state.erp.warehouses.first().code) }
            var toWh by remember { mutableStateOf(state.erp.warehouses.last().code) }
            var grade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
            var qty by remember { mutableStateOf("50") }
            var reason by remember { mutableStateOf("Border staging transfer") }
            val qtyVal = qty.toDoubleOrNull() ?: 0.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Transfer warehouse stock", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineFilterRow(state.erp.warehouses.map { it.code to "From: ${it.code}" }, fromWh) { fromWh = it }
                MineFilterRow(state.erp.warehouses.map { it.code to "To: ${it.code}" }, toWh) { toWh = it }
                if (fromWh == toWh) {
                    MineAlertBanner("Source and destination warehouses must be different.", StatusTone.WARNING)
                }
                MineFilterRow(SaltGrade.entries.map { it to Localization.saltGradeLabel(it, state.lang) }, grade) { grade = it }
                MineTextField(qty, { qty = it }, "Quantity (MT)", keyboardType = KeyboardType.Decimal)
                MineTextField(reason, { reason = it }, "Reason")
                MinePrimaryButton(
                    text = s.save,
                    enabled = fromWh != toWh && qtyVal > 0,
                    onClick = {
                        onRecordTransfer(fromWh, toWh, grade, qtyVal, reason)
                        showTransferSheet = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QcLabScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAddQcTest: (String, SaltGrade, Double, Double, Double, Double) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showAdd by remember { mutableStateOf(false) }

    val passedCount = state.erp.qcLabTests.count { it.status == "PASSED" }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modQc,
            subtitle = "NaCl purity, iodine ppm & moisture verification",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageProcessing) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.labTestsLabel to "${state.erp.qcLabTests.size}",
                        s.passedLabel to "$passedCount",
                        s.passRateLabel to "${if (state.erp.qcLabTests.isEmpty()) 0 else (passedCount * 100 / state.erp.qcLabTests.size)}%",
                    ),
                )
            }
            if (state.erp.qcLabTests.isEmpty()) {
                item {
                    MineEmptyState("No lab tests recorded", "Tap + to log NaCl purity, iodine ppm, and moisture tests.", icon = Icons.Rounded.Science)
                }
            } else {
                items(state.erp.qcLabTests, key = { it.testCode }) { t ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(t.testCode)
                                Text(t.batchCode, style = MonoMetaStyle, color = c.textSecondary)
                            }
                            MineStatusBadge(Localization.statusLabel(t.status, state.lang), if (t.status == "PASSED") StatusTone.POSITIVE else StatusTone.NEGATIVE)
                        }
                        Spacer(Modifier.height(8.dp))
                        Text("NaCl: ${t.naClPurityPct}% · Iodine: ${t.iodinePpm} ppm · Moisture: ${t.moisturePct}%", style = MonoMetaStyle, color = c.textPrimary)
                        Spacer(Modifier.height(3.dp))
                        Text("Insoluble: ${t.insolublePct}% · By ${t.testedBy}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
            }
        }
    }

    if (showAdd) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var batch by remember { mutableStateOf(state.erp.processingBatches.firstOrNull()?.batchCode ?: "BATCH-2026-414") }
            var purity by remember { mutableStateOf("99.1") }
            var moisture by remember { mutableStateOf("0.45") }
            var iodine by remember { mutableStateOf("37.5") }
            var insoluble by remember { mutableStateOf("0.15") }
            var grade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
            val purityVal = purity.toDoubleOrNull() ?: 0.0
            val iodineVal = iodine.toDoubleOrNull() ?: 0.0
            val moistVal = moisture.toDoubleOrNull() ?: 0.0
            val passesSpec = purityVal >= 98.0 && moistVal <= 1.5 && iodineVal in 15.0..60.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Log QC lab test", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(batch, { batch = it }, "Batch code")
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(purity, { purity = it }, "NaCl purity %", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                    MineTextField(iodine, { iodine = it }, "Iodine ppm", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(moisture, { moisture = it }, "Moisture %", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                    MineTextField(insoluble, { insoluble = it }, "Insoluble %", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                }
                MineAlertBanner(
                    message = if (passesSpec) "Meets food-grade iodized salt specification (NaCl >= 98%, Iodine 15-60 ppm)." else "Spec alert: Outside standard food-grade purity/iodine/moisture limits.",
                    tone = if (passesSpec) StatusTone.POSITIVE else StatusTone.WARNING,
                )
                MinePrimaryButton(
                    text = s.save,
                    enabled = batch.isNotBlank() && purityVal > 0,
                    onClick = {
                        onAddQcTest(batch, grade, purityVal, moistVal, iodineVal, insoluble.toDoubleOrNull() ?: 0.2)
                        showAdd = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ConsumableStoresScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAdjustStock: (String, Double) -> Unit,
    onAddItem: (String, String, String, Double, Double, Double) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showAdd by remember { mutableStateOf(false) }
    var filterMode by remember { mutableStateOf("ALL") }

    val lowCount = state.erp.consumables.count { it.stockQty <= it.reorderLevel }
    val displayed = state.erp.consumables.filter { filterMode == "ALL" || it.stockQty <= it.reorderLevel }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modStores,
            subtitle = "Sacks, Potassium Iodate, Diesel & Safety PPE",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageInventory) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.allSkusLabel to "${state.erp.consumables.size}",
                        s.reorderLabel to "$lowCount",
                        s.inStockLabel to "${state.erp.consumables.size - lowCount}",
                    ),
                )
            }
            item {
                MineSegmentedTabs(
                    items = listOf("ALL" to "${s.allSkusLabel} (${state.erp.consumables.size})", "LOW" to "${s.lowStockLabel} ($lowCount)"),
                    selected = filterMode,
                    onSelect = { filterMode = it },
                )
            }
            if (displayed.isEmpty()) {
                item {
                    MineEmptyState("No store consumables match", "All inventory items are above reorder thresholds.", icon = Icons.Rounded.Inventory2)
                }
            } else {
                items(displayed, key = { it.skuCode }) { item ->
                    val low = item.stockQty <= item.reorderLevel
                    MineCard(contentPadding = PaddingValues(14.dp), accentBorder = low) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            MineCodeTag(item.skuCode)
                            MineStatusBadge(if (low) s.reorderLabel else s.inStockLabel, if (low) StatusTone.WARNING else StatusTone.POSITIVE)
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(item.itemName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${item.category} · Reorder <= ${item.reorderLevel.toInt()} ${item.unit}", style = MonoMetaStyle, color = c.textMuted)
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("${item.stockQty.toInt()} ${item.unit}", style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = if (low) c.warning else c.textPrimary)
                            if (state.permissions.canManageInventory) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    MineSecondaryButton("-10", onClick = { onAdjustStock(item.skuCode, -10.0) })
                                    MinePrimaryButton("+50", onClick = { onAdjustStock(item.skuCode, 50.0) })
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAdd) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var name by remember { mutableStateOf("") }
            var cat by remember { mutableStateOf("Packaging") }
            var unit by remember { mutableStateOf("pcs") }
            var qty by remember { mutableStateOf("500") }
            var reorder by remember { mutableStateOf("100") }
            var cost by remember { mutableStateOf("15") }
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Add store consumable", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(name, { name = it }, "Item name")
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(cat, { cat = it }, "Category", modifier = Modifier.weight(1f))
                    MineTextField(unit, { unit = it }, "Unit", modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(qty, { qty = it }, "Opening qty", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                    MineTextField(reorder, { reorder = it }, "Reorder level", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                }
                MineTextField(cost, { cost = it }, "Unit cost (AFN)", keyboardType = KeyboardType.Decimal)
                MinePrimaryButton(
                    text = s.save,
                    enabled = name.isNotBlank(),
                    onClick = {
                        onAddItem(name, cat, unit, qty.toDoubleOrNull() ?: 0.0, reorder.toDoubleOrNull() ?: 0.0, cost.toDoubleOrNull() ?: 0.0)
                        showAdd = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExportShipmentsScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAddShipment: (String, String, String, String, Double, Double) -> Unit,
    onAdvanceStatus: (String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showAdd by remember { mutableStateOf(false) }

    val totalExportMt = state.erp.exportShipments.sumOf { it.tonnageMt }
    val clearedCount = state.erp.exportShipments.count { it.status == "BORDER_CLEARED" || it.status == "DELIVERED" }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modExports,
            subtitle = "Islam Qala & Torghundi Customs Tracking",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = { showAdd = true },
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.shipmentsLabel to "${state.erp.exportShipments.size}",
                        s.dispatchedLabel to Localization.formatMt(totalExportMt),
                        s.clearedLabel to "$clearedCount",
                    ),
                )
            }
            if (state.erp.exportShipments.isEmpty()) {
                item {
                    MineEmptyState("No export shipments", "Tap + to register a cross-border customs declaration.", icon = Icons.Rounded.LocalShipping)
                }
            } else {
                items(state.erp.exportShipments, key = { it.shipmentCode }) { exp ->
                    val tone = when (exp.status) {
                        "DELIVERED" -> StatusTone.POSITIVE
                        "BORDER_CLEARED" -> StatusTone.SKY
                        else -> StatusTone.WARNING
                    }
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            MineCodeTag(exp.shipmentCode)
                            MineStatusBadge(Localization.statusLabel(exp.status, state.lang), tone)
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(exp.buyerName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${exp.borderPost} · Customs ${exp.customsDeclNo}", style = MonoMetaStyle, color = c.textSecondary)
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("${exp.truckPlate} · ${Localization.formatMt(exp.tonnageMt)}", style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                            if (exp.status != "DELIVERED") {
                                MineSecondaryButton(s.advanceStageAction, onClick = { onAdvanceStatus(exp.shipmentCode) })
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAdd) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var decl by remember { mutableStateOf("") }
            var border by remember { mutableStateOf("Islam Qala (Iran)") }
            var buyer by remember { mutableStateOf("") }
            var plate by remember { mutableStateOf("") }
            var mt by remember { mutableStateOf("25") }
            var freight by remember { mutableStateOf("24000") }
            val mtVal = mt.toDoubleOrNull() ?: 0.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Log export shipment", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineSegmentedTabs(
                    items = listOf("Islam Qala (Iran)" to "Islam Qala", "Torghundi (Turkmenistan)" to "Torghundi"),
                    selected = border,
                    onSelect = { border = it },
                )
                MineTextField(buyer, { buyer = it }, "Export buyer")
                MineTextField(decl, { decl = it }, "Customs declaration no.", placeholder = "AFG-ISQ-88300")
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(plate, { plate = it }, s.truckPlate, modifier = Modifier.weight(1f))
                    MineTextField(mt, { mt = it }, "Tonnage (MT)", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                }
                MineTextField(freight, { freight = it }, "Freight cost (AFN)", keyboardType = KeyboardType.Decimal)
                MinePrimaryButton(
                    text = s.save,
                    enabled = buyer.isNotBlank() && plate.isNotBlank() && mtVal > 0,
                    onClick = {
                        onAddShipment(decl, border, buyer, plate, mtVal, freight.toDoubleOrNull() ?: 0.0)
                        showAdd = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}
