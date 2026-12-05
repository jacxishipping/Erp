package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
fun ExtractionScreen(
    state: ErpUiState,
    openWizardTrigger: Int,
    onLogExtraction: (MineZone, String, ExtractionMethod, Double, String, String, Double, Double, Double, String) -> Unit,
    onUpdateFleet: (String, String, Double, String) -> Unit,
    onUpdateQuarry: (MineZone, (Result<MineZone>) -> Unit) -> Unit,
    onDeleteQuarry: (MineZone, (Result<String>) -> Unit) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var subTab by remember { mutableStateOf("ZONES") }
    var showWizard by remember { mutableStateOf(false) }
    var editingFleet by remember { mutableStateOf<FleetAsset?>(null) }
    var editingZone by remember { mutableStateOf<MineZone?>(null) }
    var deletingZone by remember { mutableStateOf<MineZone?>(null) }
    val canManageZones = state.session?.role == UserRole.MINE_OWNER
    val activeZones = remember(state.erp.zones) { state.erp.zones.filter { it.isActive } }

    LaunchedEffect(openWizardTrigger) {
        if (openWizardTrigger > 0 && state.permissions.canCreateExtractionLog) {
            showWizard = true
        }
    }

    val totalTodayMt = activeZones.sumOf { it.todayExtractedMt }
    val totalTargetMt = activeZones.sumOf { it.dailyTargetMt }.coerceAtLeast(1.0)
    val operationalFleet = state.erp.fleetAssets.count { it.status == "OPERATIONAL" }

    Box(modifier = Modifier.fillMaxSize().background(c.bgMain)) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 92.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.kpiExtracted to Localization.formatMt(totalTodayMt),
                        s.dailyTarget to "${((totalTodayMt / totalTargetMt) * 100).toInt()}%",
                        s.fleetReady to "$operationalFleet / ${state.erp.fleetAssets.size}",
                    ),
                )
            }

            item {
                MineSegmentedTabs(
                    items = listOf(
                        "ZONES" to s.zonesTab,
                        "LOGS" to s.logsTab,
                        "FLEET" to s.fleetTab,
                    ),
                    selected = subTab,
                    onSelect = { subTab = it },
                )
            }

            when (subTab) {
                "ZONES" -> {
                    if (state.erp.zones.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No active mine zones",
                                subtitle = "Sync with the mine office server to load Ghoryan & Kuhsan extraction pits.",
                                icon = Icons.Rounded.Terrain,
                            )
                        }
                    } else {
                        items(state.erp.zones, key = { it.id }) { zone ->
                            val ratio = (zone.todayExtractedMt / zone.dailyTargetMt.coerceAtLeast(1.0)).toFloat()
                            val pct = (ratio * 100).toInt()
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        MineCodeTag(zone.code)
                                        Text(
                                            zone.localizedName(state.lang),
                                            style = MaterialTheme.typography.titleSmall,
                                            color = c.textPrimary,
                                        )
                                    }
                                    if (!zone.isActive) {
                                        MineStatusBadge(s.inactiveLabel, StatusTone.NEUTRAL)
                                    } else {
                                        Text(
                                            "$pct%",
                                            style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                            color = if (ratio >= 0.85f) c.positive else c.accent,
                                        )
                                    }
                                }
                                Spacer(Modifier.height(4.dp))
                                Text("${zone.region} · ${zone.zoneType} · ${zone.gpsCoords}", style = MonoMetaStyle, color = c.textMuted)
                                Spacer(Modifier.height(10.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${Localization.formatMt(zone.todayExtractedMt)} extracted", style = MonoDataStyle, color = c.textPrimary)
                                    Text("Target ${Localization.formatMt(zone.dailyTargetMt)}", style = MonoMetaStyle, color = c.textSecondary)
                                }
                                Spacer(Modifier.height(6.dp))
                                MineProgressBar(progress = ratio, color = if (ratio >= 0.85f) c.positive else c.accent)
                                Spacer(Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        "Reserves: ${Localization.formatMt(zone.estimatedReservesMt)}",
                                        style = MonoMetaStyle,
                                        color = c.textMuted,
                                    )
                                    if (canManageZones) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            IconButton(
                                                onClick = { editingZone = zone },
                                                modifier = Modifier.size(32.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Edit,
                                                    contentDescription = "${s.editAction} ${zone.code}",
                                                    tint = c.accent,
                                                    modifier = Modifier.size(17.dp),
                                                )
                                            }
                                            IconButton(
                                                onClick = { deletingZone = zone },
                                                modifier = Modifier.size(32.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.DeleteOutline,
                                                    contentDescription = "${s.deleteAction} ${zone.code}",
                                                    tint = c.negative,
                                                    modifier = Modifier.size(17.dp),
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                "LOGS" -> {
                    if (state.erp.extractionLogs.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No extraction shift logs yet",
                                subtitle = "Record daily tonnage, fuel consumption, and moisture readings from active pits.",
                                actionLabel = if (state.permissions.canCreateExtractionLog) s.logExtraction else null,
                                onAction = { showWizard = true },
                                icon = Icons.Rounded.Assignment,
                            )
                        }
                    } else {
                        items(state.erp.extractionLogs, key = { it.id }) { log ->
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        MineCodeTag(log.zoneCode)
                                        Text(log.shiftCode.replace('_', ' '), style = MonoMetaStyle, color = c.textSecondary)
                                    }
                                    if (log.syncState != SyncState.SYNCED) {
                                        MineStatusBadge("Offline", StatusTone.WARNING)
                                    } else {
                                        Text(
                                            Localization.formatMt(log.rawTonnageMt),
                                            style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                            color = c.accent,
                                        )
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    "${log.crewLeadName} · ${log.equipmentCode}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = c.textPrimary,
                                )
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    "${log.method.name.replace('_', ' ')} · Fuel ${log.fuelUsedL.toInt()}L · Moisture ${log.moisturePct}%",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.textSecondary,
                                )
                                if (!log.notes.isNullOrBlank()) {
                                    Spacer(Modifier.height(4.dp))
                                    Text(log.notes, style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                                }
                            }
                        }
                    }
                }
                "FLEET" -> {
                    if (state.erp.fleetAssets.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No fleet machinery registered",
                                subtitle = "Excavators, loaders, and dump trucks will appear here after sync.",
                                icon = Icons.Rounded.LocalShipping,
                            )
                        }
                    } else {
                        items(state.erp.fleetAssets, key = { it.id }) { asset ->
                            val tone = when (asset.status) {
                                "OPERATIONAL" -> StatusTone.POSITIVE
                                "SERVICE_DUE", "MAINTENANCE" -> StatusTone.WARNING
                                else -> StatusTone.NEGATIVE
                            }
                            val hrsUntilService = (asset.nextServiceHours - asset.engineHours).toInt()
                            MineCard(
                                onClick = { if (state.permissions.canCreateExtractionLog) editingFleet = asset },
                                contentPadding = PaddingValues(14.dp),
                                accentBorder = asset.status == "SERVICE_DUE",
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(asset.assetCode)
                                    MineStatusBadge(Localization.statusLabel(asset.status, state.lang), tone)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(asset.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Spacer(Modifier.height(3.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(
                                        "Engine: ${asset.engineHours.toInt()}h / ${asset.nextServiceHours.toInt()}h",
                                        style = MonoMetaStyle,
                                        color = c.textSecondary,
                                    )
                                    Text(
                                        if (hrsUntilService > 0) "${hrsUntilService}h left" else "Service overdue",
                                        style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold),
                                        color = if (hrsUntilService <= 25) c.warning else c.textMuted,
                                    )
                                }
                                Spacer(Modifier.height(8.dp))
                                MineProgressBar(
                                    progress = (asset.engineHours / asset.nextServiceHours.coerceAtLeast(1.0)).toFloat(),
                                    color = if (asset.status == "SERVICE_DUE" || hrsUntilService <= 0) c.warning else c.accent,
                                )
                                if (!asset.lastNote.isNullOrBlank()) {
                                    Spacer(Modifier.height(6.dp))
                                    Text(asset.lastNote, style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                                }
                            }
                        }
                    }
                }
            }
        }

        if (state.permissions.canCreateExtractionLog) {
            ExtendedFloatingActionButton(
                onClick = { showWizard = true },
                containerColor = c.accent,
                contentColor = c.accentOn,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
                icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                text = { Text(s.logExtraction, style = MaterialTheme.typography.labelLarge) },
            )
        }
    }

    if (showWizard && state.erp.zones.isNotEmpty()) {
        ModalBottomSheet(onDismissRequest = { showWizard = false }, containerColor = c.bgCard) {
            GuidedExtractionWizard(
                state = state,
                onDismiss = { showWizard = false },
                onSubmit = { zone, shift, method, mt, crew, eq, fuel, hrs, moist, notes ->
                    onLogExtraction(zone, shift, method, mt, crew, eq, fuel, hrs, moist, notes)
                    showWizard = false
                },
            )
        }
    }

    editingFleet?.let { asset ->
        ModalBottomSheet(onDismissRequest = { editingFleet = null }, containerColor = c.bgCard) {
            var nextStatus by remember { mutableStateOf(asset.status) }
            var addedHrs by remember { mutableStateOf("0") }
            var note by remember { mutableStateOf(asset.lastNote ?: "") }
            Column(
                modifier = Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    MineCodeTag(asset.assetCode)
                    Text(asset.name, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                }
                MineFilterRow(
                    items = listOf(
                        "OPERATIONAL" to "Operational",
                        "SERVICE_DUE" to "Service due",
                        "MAINTENANCE" to "Maintenance",
                        "DOWN" to "Down",
                    ),
                    selected = nextStatus,
                    onSelect = { nextStatus = it },
                )
                MineTextField(addedHrs, { addedHrs = it }, "Add engine hours", keyboardType = KeyboardType.Decimal)
                MineTextField(note, { note = it }, "Maintenance note", placeholder = "Oil & air filter replaced")
                MinePrimaryButton(
                    text = s.save,
                    icon = Icons.Rounded.Build,
                    onClick = {
                        onUpdateFleet(asset.id, nextStatus, addedHrs.toDoubleOrNull() ?: 0.0, note)
                        editingFleet = null
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }

    editingZone?.let { zone ->
        EditQuarryDialog(
            zone = zone,
            lang = state.lang,
            onDismiss = { editingZone = null },
            onSave = onUpdateQuarry,
        )
    }

    deletingZone?.let { zone ->
        DeleteQuarryConfirmationDialog(
            zone = zone,
            lang = state.lang,
            onDismiss = { deletingZone = null },
            onConfirmDelete = onDeleteQuarry,
            onDeactivateInstead = onUpdateQuarry,
        )
    }
}

@Composable
private fun GuidedExtractionWizard(
    state: ErpUiState,
    onDismiss: () -> Unit,
    onSubmit: (MineZone, String, ExtractionMethod, Double, String, String, Double, Double, Double, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val selectableZones = remember(state.erp.zones) {
        state.erp.zones.filter { it.isActive }.ifEmpty { state.erp.zones }
    }
    var step by remember { mutableIntStateOf(1) }
    var selectedZone by remember(selectableZones) { mutableStateOf(selectableZones.first()) }
    var shiftCode by remember { mutableStateOf("SHIFT_A_DAY") }
    var method by remember { mutableStateOf(ExtractionMethod.ROCK_BLASTING_CUTTING) }
    var tonnage by remember { mutableStateOf("65.0") }
    var equipment by remember { mutableStateOf(state.erp.fleetAssets.firstOrNull()?.assetCode ?: "EXC-CAT336-02") }
    var crewLead by remember { mutableStateOf(state.session?.fullName ?: "") }
    var fuel by remember { mutableStateOf("180") }
    var engineHrs by remember { mutableStateOf("6.5") }
    var moisture by remember { mutableStateOf("2.2") }
    var notes by remember { mutableStateOf("") }

    val tonnageVal = tonnage.toDoubleOrNull() ?: 0.0

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 8.dp)
            .navigationBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(s.logExtraction, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
        MineStepperHeader(
            steps = listOf(s.stepShortZoneShift, s.stepShortOutputCrew),
            currentStep = step,
            onStepClick = { step = it },
        )

        if (step == 1) {
            Text(s.selectMineZone, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            selectableZones.forEach { z ->
                val active = z.id == selectedZone.id
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) c.accentSubtle else c.bgInput)
                        .border(1.dp, if (active) c.accent else c.borderHair, RoundedCornerShape(10.dp))
                        .clickable { selectedZone = z }
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(z.localizedName(state.lang), style = MaterialTheme.typography.titleSmall, color = if (active) c.accent else c.textPrimary)
                        Text("${z.code} · ${z.region}", style = MonoMetaStyle, color = c.textMuted)
                    }
                    if (active) Icon(Icons.Rounded.Check, contentDescription = null, tint = c.accent)
                }
            }
            MineSegmentedTabs(
                items = listOf("SHIFT_A_DAY" to s.dayShiftLabel, "SHIFT_B_NIGHT" to s.nightShiftLabel),
                selected = shiftCode,
                onSelect = { shiftCode = it },
            )
            MineSegmentedTabs(
                items = listOf(
                    ExtractionMethod.ROCK_BLASTING_CUTTING to s.rockBlastingLabel,
                    ExtractionMethod.SOLAR_EVAPORATION to s.solarBrineLabel,
                ),
                selected = method,
                onSelect = { method = it },
            )
        } else {
            // Quick tonnage chips for fast gloved field entry
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("25", "50", "75", "100", "150")) { preset ->
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (tonnage.startsWith(preset)) c.accentSubtle else c.bgElevated)
                            .border(1.dp, if (tonnage.startsWith(preset)) c.accent else c.borderHair, RoundedCornerShape(8.dp))
                            .clickable { tonnage = "$preset.0" }
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                    ) {
                        Text("$preset MT", style = MonoMetaStyle, color = if (tonnage.startsWith(preset)) c.accent else c.textSecondary)
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MineTextField(tonnage, { tonnage = it }, s.rawTonnageMt, keyboardType = KeyboardType.Decimal, isError = tonnageVal <= 0, modifier = Modifier.weight(1f))
                MineTextField(moisture, { moisture = it }, s.moisturePct, keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MineTextField(fuel, { fuel = it }, s.fuelUsedL, keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                MineTextField(engineHrs, { engineHrs = it }, "Engine hrs", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
            }
            Text(s.equipment, style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
            MineFilterRow(
                items = state.erp.fleetAssets.map { it.assetCode to it.assetCode },
                selected = equipment,
                onSelect = { equipment = it },
            )
            MineTextField(crewLead, { crewLead = it }, s.crewLead)
            MineTextField(notes, { notes = it }, "Shift notes", placeholder = "Seam purity / dust check")
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            MineSecondaryButton(
                text = if (step == 1) s.cancel else s.back,
                onClick = { if (step == 1) onDismiss() else step = 1 },
                modifier = Modifier.weight(1f),
            )
            if (step == 1) {
                MinePrimaryButton(text = s.next, onClick = { step = 2 }, modifier = Modifier.weight(1f))
            } else {
                MinePrimaryButton(
                    text = s.save,
                    enabled = tonnageVal > 0 && crewLead.isNotBlank(),
                    onClick = {
                        onSubmit(
                            selectedZone, shiftCode, method,
                            tonnageVal,
                            crewLead, equipment,
                            fuel.toDoubleOrNull() ?: 0.0,
                            engineHrs.toDoubleOrNull() ?: 0.0,
                            moisture.toDoubleOrNull() ?: 0.0,
                            notes,
                        )
                    },
                    modifier = Modifier.weight(1f),
                )
            }
        }
        Spacer(Modifier.height(14.dp))
    }
}
