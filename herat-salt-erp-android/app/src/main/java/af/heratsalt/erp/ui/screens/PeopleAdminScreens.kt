package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.util.BiometricPromptHelper
import af.heratsalt.erp.util.BiometricStatus
import af.heratsalt.erp.util.WaybillPdfExporter
import af.heratsalt.erp.viewmodel.ErpUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HrHseScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onLogAttendance: (String, String, String, String) -> Unit,
    onLogHseIncident: (String, String, String, String, Boolean) -> Unit,
    onPaySalary: (String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var tab by remember { mutableStateOf("HSE") }
    var showHseSheet by remember { mutableStateOf(false) }

    val pendingPayrollCount = state.erp.payrollRecords.count { it.salaryStatus != "PAID" }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modHrHse,
            subtitle = "Payroll, Biometric Attendance & Mine Safety",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canLogHse) ({ showHseSheet = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.hseSafetyTab to "${state.erp.hseIncidents.size}",
                        s.attendanceTab to "${state.erp.attendanceRecords.size}",
                        s.unpaid to "$pendingPayrollCount",
                    ),
                )
            }
            item {
                MineSegmentedTabs(
                    items = listOf("HSE" to s.hseSafetyTab, "ATTEND" to s.attendanceTab, "PAYROLL" to s.payrollTab),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }
            when (tab) {
                "HSE" -> {
                    if (state.erp.hseIncidents.isEmpty()) {
                        item { MineEmptyState("Zero HSE incidents", "Mine operations are currently clear of reported hazards.", icon = Icons.Rounded.VerifiedUser) }
                    } else {
                        items(state.erp.hseIncidents, key = { it.id }) { inc ->
                            val tone = when (inc.severity) {
                                "CRITICAL", "HIGH" -> StatusTone.NEGATIVE
                                "MEDIUM" -> StatusTone.WARNING
                                else -> StatusTone.SKY
                            }
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        MineCodeTag(inc.zoneCode)
                                        Text(inc.incidentType.replace('_', ' '), style = MonoMetaStyle, color = c.textSecondary)
                                    }
                                    MineStatusBadge(Localization.statusLabel(inc.severity, state.lang), tone)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(inc.description, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    "PPE Compliant: ${if (inc.ppeCompliant) "Yes" else "No"} · By ${inc.reportedBy}",
                                    style = MonoMetaStyle,
                                    color = if (inc.ppeCompliant) c.textMuted else c.warning,
                                )
                            }
                        }
                    }
                }
                "ATTEND" -> {
                    items(state.erp.payrollRecords, key = { it.id }) { emp ->
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(emp.fullName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                    Text("${emp.employeeCode} · ${emp.roleTitle}", style = MonoMetaStyle, color = c.textMuted)
                                }
                                MineSecondaryButton(
                                    text = s.checkInAction,
                                    icon = Icons.Rounded.HowToReg,
                                    onClick = { onLogAttendance(emp.employeeCode, emp.fullName, "SHIFT_A_DAY", "PRESENT") },
                                )
                            }
                        }
                    }
                    item { MineSectionHeader(s.attendanceTab, trailingText = "${state.erp.attendanceRecords.size}") }
                    items(state.erp.attendanceRecords.take(8), key = { it.id }) { att ->
                        MineCard(contentPadding = PaddingValues(12.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("${att.fullName} (${att.employeeCode})", style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                                MineStatusBadge(Localization.statusLabel(att.status, state.lang), StatusTone.POSITIVE)
                            }
                            Spacer(Modifier.height(2.dp))
                            Text("${att.shiftCode} · ${att.checkInAt.take(16).replace('T', ' ')}", style = MonoMetaStyle, color = c.textMuted)
                        }
                    }
                }
                "PAYROLL" -> {
                    items(state.erp.payrollRecords, key = { it.id }) { emp ->
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(emp.employeeCode)
                                    Text(emp.roleTitle, style = MonoMetaStyle, color = c.textSecondary)
                                }
                                MineStatusBadge(Localization.statusLabel(emp.salaryStatus, state.lang), if (emp.salaryStatus == "PAID") StatusTone.POSITIVE else StatusTone.WARNING)
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(emp.fullName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Text("${emp.daysWorked} days · Bonus ${emp.tonBonusAfn.toInt()} · Adv -${emp.advancesDeductionAfn.toInt()}", style = MonoMetaStyle, color = c.textMuted)
                            Spacer(Modifier.height(10.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Net: ${Localization.formatMoney(emp.netPayableAfn, state.currency, state.erp.usdToAfn)}", style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                                if (emp.salaryStatus != "PAID" && state.permissions.canManagePayroll) {
                                    MinePrimaryButton(s.paySalaryAction, onClick = { onPaySalary(emp.id) })
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showHseSheet) {
        ModalBottomSheet(onDismissRequest = { showHseSheet = false }, containerColor = c.bgCard) {
            var zone by remember { mutableStateOf(state.erp.zones.firstOrNull()?.code ?: "GHR-PIT-01") }
            var type by remember { mutableStateOf("NEAR_MISS") }
            var severity by remember { mutableStateOf("LOW") }
            var desc by remember { mutableStateOf("") }
            var ppe by remember { mutableStateOf(true) }
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Log HSE safety report", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineFilterRow(state.erp.zones.map { it.code to it.code }, zone) { zone = it }
                MineFilterRow(listOf("NEAR_MISS" to "Near Miss", "DUST_EXCEEDANCE" to "Dust Check", "EQUIPMENT_HAZARD" to "Hazard", "INJURY" to "Injury"), type) { type = it }
                MineFilterRow(listOf("LOW" to "Low", "MEDIUM" to "Medium", "HIGH" to "High", "CRITICAL" to "Critical"), severity) { severity = it }
                MineTextField(desc, { desc = it }, "Observation / action taken", singleLine = false)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Crew PPE compliant", style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                    Switch(checked = ppe, onCheckedChange = { ppe = it })
                }
                MinePrimaryButton(
                    text = s.save,
                    enabled = desc.isNotBlank(),
                    onClick = {
                        onLogHseIncident(zone, type, severity, desc, ppe)
                        showHseSheet = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
fun ReportsExportScreen(
    state: ErpUiState,
    onBack: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current
    val erp = state.erp

    val totalExtracted = erp.extractionLogs.sumOf { it.rawTonnageMt }
    val totalDispatched = erp.weighbridgeTickets.filter { it.status == TicketStatus.ACTIVE }.sumOf { it.netWeightMt }
    val totalInvoiced = erp.invoices.sumOf { it.totalAfn }
    val totalPaid = erp.invoices.sumOf { it.paidAfn }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modReports,
            subtitle = "Executive tonnage & MoMP audit CSV export",
            onBack = onBack,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard("Logged extraction", Localization.formatMt(totalExtracted), "${erp.extractionLogs.size} shifts", icon = Icons.Rounded.Terrain, modifier = Modifier.weight(1f))
                    KpiCard("Dispatched Kanta", Localization.formatMt(totalDispatched), "${erp.weighbridgeTickets.size} tickets", accentValue = false, icon = Icons.Rounded.Scale, modifier = Modifier.weight(1f))
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard("Total invoiced", Localization.formatMoney(totalInvoiced, state.currency, erp.usdToAfn), "${erp.invoices.size} bills", icon = Icons.Rounded.ReceiptLong, modifier = Modifier.weight(1f))
                    KpiCard("Collected", Localization.formatMoney(totalPaid, state.currency, erp.usdToAfn), "Receivables", accentValue = false, icon = Icons.Rounded.Payments, modifier = Modifier.weight(1f))
                }
            }
            item {
                MineCard {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Icon(Icons.Rounded.TableChart, contentDescription = null, tint = c.accent)
                        Text("Export weighbridge ledger (CSV)", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text("Generates an Excel-compatible CSV audit file ready to share via WhatsApp, email, or MoMP compliance filing.", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    Spacer(Modifier.height(14.dp))
                    MinePrimaryButton(
                        text = s.exportCsv,
                        icon = Icons.Rounded.FileDownload,
                        onClick = {
                            val csv = buildString {
                                appendLine("TicketNumber,Status,Direction,TruckPlate,Driver,Counterparty,Grade,Destination,NetKg,UnitPriceAFN,TotalAFN,Timestamp")
                                erp.weighbridgeTickets.forEach { t ->
                                    appendLine("\"${t.ticketNumber}\",\"${t.status}\",\"${t.direction}\",\"${t.truckPlate}\",\"${t.driverName}\",\"${t.counterpartyName}\",\"${t.saltGrade}\",\"${t.destinationType}\",${t.netWeightKg},${t.unitPriceAfnPerMt},${t.totalValueAfn},\"${t.weighOutAt}\"")
                                }
                            }
                            val file = WaybillPdfExporter.exportCsvReport(context, "herat_salt_weighbridge_report.csv", csv)
                            WaybillPdfExporter.shareFile(context, file, "text/csv", "Herat Salt Mine ERP — Weighbridge Audit CSV", false)
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
fun AuditTrailScreen(
    state: ErpUiState,
    onBack: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var query by remember { mutableStateOf("") }
    val filtered = state.erp.auditLogs.filter {
        query.isBlank() || it.recordRef.contains(query, true) || it.summary.contains(query, true) || it.actorName.contains(query, true)
    }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modAudit,
            subtitle = "Immutable anti-fraud operation history",
            onBack = onBack,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                MineSearchBar(query, { query = it }, s.search)
            }
            if (filtered.isEmpty()) {
                item { MineEmptyState("No audit logs match", "Clear your search filter to view all field events.", icon = Icons.Rounded.History) }
            } else {
                items(filtered, key = { it.id }) { log ->
                    val tone = when {
                        log.action.contains("VOID", true) || log.action.contains("DELETE", true) -> StatusTone.NEGATIVE
                        log.action.contains("CREATE", true) || log.action.contains("ISSUE", true) -> StatusTone.POSITIVE
                        else -> StatusTone.SKY
                    }
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(log.recordRef)
                                MineStatusBadge(log.action.replace('_', ' '), tone)
                            }
                            Text(log.createdAt.take(16).replace('T', ' '), style = MonoMetaStyle, color = c.textMuted)
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(log.summary, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                        Spacer(Modifier.height(2.dp))
                        Text("${log.actorName} · ${log.tableName}", style = MonoMetaStyle, color = c.textSecondary)
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onLanguageChange: (LangCode) -> Unit,
    onDarkThemeChange: (Boolean) -> Unit,
    onCurrencyChange: (CurrencyCode) -> Unit,
    onUpdateFxRate: (Double) -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onSavePin: (String) -> Unit,
    onClearPin: () -> Unit,
    onToggleBiometric: (Boolean) -> Unit,
    onToggleOffline: (Boolean) -> Unit,
    onUpdateCompany: (AppSettings) -> Unit,
    onLockNow: () -> Unit,
    onSignOut: () -> Unit,
    onOpenAdminDataManager: (() -> Unit)? = null,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current
    val bioAvailable = remember(context) {
        BiometricPromptHelper.checkAvailability(context, requireStrong = false) == BiometricStatus.AVAILABLE
    }

    var tab by remember { mutableStateOf("GENERAL") }
    var serverUrl by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var fxText by remember(state.erp.usdToAfn) { mutableStateOf(state.erp.usdToAfn.toString()) }
    var newPin by remember { mutableStateOf("") }
    var companyName by remember(state.erp.appSettings) { mutableStateOf(state.erp.appSettings.companyName) }
    var licenseNo by remember(state.erp.appSettings) { mutableStateOf(state.erp.appSettings.mompLicenseNo) }
    var scaleId by remember(state.erp.appSettings) { mutableStateOf(state.erp.appSettings.scaleDeviceId) }
    var showSignOutConfirm by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modSettings,
            subtitle = "Language, Theme, Sync Server & Quick Unlock",
            onBack = onBack,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item {
                MineSegmentedTabs(
                    items = listOf(
                        "GENERAL" to s.languageLabel,
                        "SECURITY" to s.securityPinLabel,
                        "SYNC" to "Sync & Data",
                    ),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }

            if (tab == "GENERAL") {
                // Language & Theme
                item {
                    MineCard {
                        Text(s.languageLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Spacer(Modifier.height(8.dp))
                        MineSegmentedTabs(
                            items = listOf(LangCode.EN to "English", LangCode.FA to "دری", LangCode.PS to "پښتو"),
                            selected = state.lang,
                            onSelect = onLanguageChange,
                        )
                        Spacer(Modifier.height(14.dp))
                        Text(s.themeLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Spacer(Modifier.height(8.dp))
                        MineSegmentedTabs(
                            items = listOf(true to s.darkTheme, false to s.lightTheme),
                            selected = state.darkTheme,
                            onSelect = onDarkThemeChange,
                        )
                        Spacer(Modifier.height(14.dp))
                        Text(s.currencyLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Spacer(Modifier.height(8.dp))
                        MineSegmentedTabs(
                            items = listOf(CurrencyCode.AFN to "AFN (؋)", CurrencyCode.USD to "USD ($)"),
                            selected = state.currency,
                            onSelect = onCurrencyChange,
                        )
                    }
                }

                // Mine Company Profile
                item {
                    MineCard {
                        Text(s.companyProfileLabel, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Spacer(Modifier.height(10.dp))
                        MineTextField(companyName, { companyName = it }, "Company name")
                        Spacer(Modifier.height(8.dp))
                        MineTextField(licenseNo, { licenseNo = it }, "MoMP license no.")
                        Spacer(Modifier.height(8.dp))
                        MineTextField(scaleId, { scaleId = it }, "Weighbridge device ID")
                        Spacer(Modifier.height(12.dp))
                        MinePrimaryButton(
                            text = s.save,
                            enabled = companyName.isNotBlank(),
                            onClick = {
                                onUpdateCompany(
                                    state.erp.appSettings.copy(
                                        companyName = companyName,
                                        mompLicenseNo = licenseNo,
                                        scaleDeviceId = scaleId,
                                    )
                                )
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            if (tab == "SECURITY") {
                // Quick PIN & Biometric Security
                item {
                    MineCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(s.securityPinLabel, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                            MineStatusBadge(
                                if (state.hasPinConfigured) "PIN Active" else "Not Set",
                                if (state.hasPinConfigured) StatusTone.POSITIVE else StatusTone.NEUTRAL,
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            if (state.hasPinConfigured) "4-digit PIN is active for instant shift unlock." else "Set a 4-digit PIN to quickly unlock at the weighbridge.",
                            style = MaterialTheme.typography.bodySmall,
                            color = c.textSecondary,
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Bottom) {
                            MineTextField(
                                value = newPin,
                                onValueChange = { if (it.length <= 4 && it.all(Char::isDigit)) newPin = it },
                                label = s.setupPinTitle,
                                placeholder = "4 digits",
                                keyboardType = KeyboardType.NumberPassword,
                                isPassword = true,
                                modifier = Modifier.weight(1f),
                            )
                            MinePrimaryButton(
                                text = s.save,
                                enabled = newPin.length == 4,
                                onClick = {
                                    onSavePin(newPin)
                                    newPin = ""
                                },
                            )
                        }
                        if (state.hasPinConfigured) {
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                MineSecondaryButton(s.lockNowAction, icon = Icons.Rounded.Lock, onClick = onLockNow, modifier = Modifier.weight(1f))
                                MineDangerButton(s.clearPinAction, onClick = onClearPin, modifier = Modifier.weight(1f))
                            }
                        }

                        Spacer(Modifier.height(14.dp))
                        HorizontalDivider(color = c.borderHair)
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(s.biometricUnlockLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text(
                                    if (bioAvailable) "Use fingerprint or face unlock" else "Not configured on this device",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = c.textMuted,
                                )
                            }
                            Switch(checked = state.biometricEnabled, enabled = bioAvailable, onCheckedChange = onToggleBiometric)
                        }
                    }
                }

                item {
                    MineDangerButton(
                        text = s.signOut,
                        icon = Icons.AutoMirrored.Rounded.Logout,
                        onClick = { showSignOutConfirm = true },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            if (tab == "SYNC") {
                if (state.session?.role == UserRole.MINE_OWNER && onOpenAdminDataManager != null) {
                    item {
                        MineCard(accentBorder = true) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(Icons.Rounded.Storage, contentDescription = null, tint = c.accent)
                                Text("Admin Master Data Control (27)", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "Direct edit and delete across all 27 ERP collections (quarry zones, Kanta tickets, extraction logs, warehouses, finance, payroll, operators, and audit logs).",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textSecondary,
                            )
                            Spacer(Modifier.height(12.dp))
                            MinePrimaryButton(
                                text = "Open Admin Data Manager",
                                icon = Icons.Rounded.Storage,
                                onClick = onOpenAdminDataManager,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }

                // Server Sync & FX Rate
                item {
                    MineCard {
                        Text("Sync & FX Configuration", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(s.simulateOfflineLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text("Queue all field writes locally in Room SQLite", style = MaterialTheme.typography.bodySmall, color = c.textMuted)
                            }
                            Switch(checked = state.simulateOffline, onCheckedChange = onToggleOffline)
                        }
                        Spacer(Modifier.height(12.dp))
                        MineTextField(serverUrl, { serverUrl = it }, s.serverUrlLabel, keyboardType = KeyboardType.Uri)
                        Spacer(Modifier.height(8.dp))
                        MineSecondaryButton(s.saveServerUrlAction, onClick = { onUpdateServerUrl(serverUrl) }, modifier = Modifier.fillMaxWidth())

                        Spacer(Modifier.height(14.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Bottom) {
                            MineTextField(fxText, { fxText = it }, s.fxRateLabel, keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                            MinePrimaryButton(
                                text = s.lockFxAction,
                                enabled = (fxText.toDoubleOrNull() ?: 0.0) > 0,
                                onClick = { fxText.toDoubleOrNull()?.let(onUpdateFxRate) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showSignOutConfirm) {
        AlertDialog(
            onDismissRequest = { showSignOutConfirm = false },
            containerColor = c.bgCard,
            titleContentColor = c.textPrimary,
            textContentColor = c.textSecondary,
            title = { Text(s.signOut, style = MaterialTheme.typography.titleMedium) },
            text = {
                Text(
                    if (state.pendingSyncCount > 0) {
                        "${state.pendingSyncCount} ${s.pendingSync}. ${s.signOutConfirmQuestion}"
                    } else {
                        s.signOutConfirmQuestion
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            confirmButton = {
                MineDangerButton(
                    text = s.signOut,
                    onClick = {
                        showSignOutConfirm = false
                        onSignOut()
                    },
                )
            },
            dismissButton = {
                MineSecondaryButton(
                    text = s.cancel,
                    onClick = { showSignOutConfirm = false },
                )
            },
        )
    }
}
