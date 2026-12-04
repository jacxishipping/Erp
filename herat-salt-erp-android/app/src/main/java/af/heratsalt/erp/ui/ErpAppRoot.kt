package af.heratsalt.erp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.CurrencyCode
import af.heratsalt.erp.model.ErpModule
import af.heratsalt.erp.ui.components.BrandMonogram
import af.heratsalt.erp.ui.screens.*
import af.heratsalt.erp.ui.theme.HeratSaltErpTheme
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpViewModel

private enum class RootTab { DASHBOARD, WEIGHBRIDGE, EXTRACTION, FINANCE, MORE }

@Composable
fun ErpAppRoot(viewModel: ErpViewModel) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.snackbarMessage) {
        val msg = state.snackbarMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg, duration = SnackbarDuration.Short)
            viewModel.consumeSnackbar()
        }
    }

    HeratSaltErpTheme(darkTheme = state.darkTheme, langCode = state.lang) {
        val c = LocalMineColors.current

        if (state.isLoading) {
            Box(Modifier.fillMaxSize().background(c.bgMain), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = c.accent)
            }
            return@HeratSaltErpTheme
        }

        if (state.session == null) {
            LoginScreen(
                state = state,
                onServerLogin = viewModel::loginWithServer,
                onOfflineOperatorSelect = viewModel::loginOfflineOperator,
                onLanguageChange = viewModel::setLanguage,
                onThemeToggle = { viewModel.setDarkTheme(!state.darkTheme) },
            )
            return@HeratSaltErpTheme
        }

        if (state.isLockedByPin) {
            PinBiometricLockScreen(
                state = state,
                onVerifyPin = viewModel::verifyPinAndUnlock,
                onBiometricSuccess = viewModel::unlockViaBiometric,
                onSignOut = viewModel::signOut,
            )
            return@HeratSaltErpTheme
        }

        var activeTab by remember { mutableStateOf(RootTab.DASHBOARD) }
        var detailModule by remember { mutableStateOf<ErpModule?>(null) }
        var showQrScanner by remember { mutableStateOf(false) }
        var ticketWizardTrigger by remember { mutableIntStateOf(0) }
        var extractionWizardTrigger by remember { mutableIntStateOf(0) }

        if (showQrScanner) {
            QrWaybillScannerScreen(
                state = state,
                onLookupQr = viewModel::findTicketByQr,
                onClose = { showQrScanner = false },
            )
            return@HeratSaltErpTheme
        }

        val s = Localization.strings(state.lang)

        Scaffold(
            containerColor = c.bgMain,
            snackbarHost = {
                SnackbarHost(hostState = snackbarHostState) { data ->
                    Snackbar(
                        snackbarData = data,
                        containerColor = c.bgElevated,
                        contentColor = c.textPrimary,
                        actionColor = c.accent,
                    )
                }
            },
            topBar = {
                if (detailModule == null) {
                    CompactMineTopBar(
                        title = when (activeTab) {
                            RootTab.DASHBOARD -> s.brandName
                            RootTab.WEIGHBRIDGE -> s.navWeighbridge
                            RootTab.EXTRACTION -> s.navExtraction
                            RootTab.FINANCE -> s.navFinance
                            RootTab.MORE -> s.navMore
                        },
                        currency = state.currency,
                        isOffline = state.simulateOffline || state.session?.isOfflineSession == true,
                        pendingCount = state.pendingSyncCount,
                        isSyncing = state.isSyncing,
                        canLock = state.hasPinConfigured || state.biometricEnabled,
                        onToggleCurrency = {
                            viewModel.setCurrency(if (state.currency == CurrencyCode.AFN) CurrencyCode.USD else CurrencyCode.AFN)
                        },
                        onSyncClick = viewModel::syncNow,
                        onLockClick = viewModel::lockNow,
                    )
                }
            },
            bottomBar = {
                if (detailModule == null) {
                    MineBottomNavBar(
                        activeTab = activeTab,
                        onSelect = { activeTab = it },
                        labels = mapOf(
                            RootTab.DASHBOARD to s.navDashboard,
                            RootTab.WEIGHBRIDGE to s.navWeighbridge,
                            RootTab.EXTRACTION to s.navExtraction,
                            RootTab.FINANCE to s.navFinance,
                            RootTab.MORE to s.navMore,
                        ),
                    )
                }
            },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .let { if (detailModule != null) it.statusBarsPadding().navigationBarsPadding() else it },
            ) {
                val activeDetail = detailModule
                if (activeDetail != null) {
                    when (activeDetail) {
                        ErpModule.PROCESSING -> ProcessingWarehousesScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onRecordBatch = viewModel::recordProcessingBatch,
                            onRecordTransfer = viewModel::recordInventoryTransfer,
                        )
                        ErpModule.QC -> QcLabScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAddQcTest = viewModel::addQcTest,
                        )
                        ErpModule.STORES -> ConsumableStoresScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAdjustStock = viewModel::addConsumableOrAdjust,
                            onAddItem = viewModel::addConsumableItem,
                        )
                        ErpModule.EXPORTS -> ExportShipmentsScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAddShipment = viewModel::addExportShipment,
                            onAdvanceStatus = viewModel::advanceExportStatus,
                        )
                        ErpModule.CUSTOMERS -> CustomersContractsScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAddCustomer = viewModel::addCustomer,
                            onAddContract = viewModel::addContract,
                        )
                        ErpModule.ACCOUNTING -> AccountingGlScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onPostJournal = viewModel::postJournalEntry,
                        )
                        ErpModule.EXPENSES -> MineExpensesScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAddExpense = viewModel::addMineExpense,
                        )
                        ErpModule.SUPPLIERS -> SupplierBillsScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onAddBill = viewModel::addSupplierBill,
                            onPayBill = viewModel::paySupplierBill,
                        )
                        ErpModule.OBLIGATIONS -> GovernmentObligationsScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onPayObligation = viewModel::payGovernmentObligation,
                        )
                        ErpModule.HR_HSE -> HrHseScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onLogAttendance = viewModel::logAttendance,
                            onLogHseIncident = viewModel::logHseIncident,
                            onPaySalary = viewModel::payEmployeeSalary,
                        )
                        ErpModule.REPORTS -> ReportsExportScreen(
                            state = state,
                            onBack = { detailModule = null },
                        )
                        ErpModule.AUDIT -> AuditTrailScreen(
                            state = state,
                            onBack = { detailModule = null },
                        )
                        ErpModule.SETTINGS -> SettingsScreen(
                            state = state,
                            onBack = { detailModule = null },
                            onLanguageChange = viewModel::setLanguage,
                            onDarkThemeChange = viewModel::setDarkTheme,
                            onCurrencyChange = viewModel::setCurrency,
                            onUpdateFxRate = viewModel::updateFxRate,
                            onUpdateServerUrl = viewModel::updateServerUrl,
                            onSavePin = viewModel::saveQuickPin,
                            onClearPin = viewModel::clearQuickPin,
                            onToggleBiometric = viewModel::setBiometricEnabled,
                            onToggleOffline = viewModel::setSimulateOffline,
                            onUpdateCompany = viewModel::updateAppSettings,
                            onLockNow = {
                                detailModule = null
                                viewModel.lockNow()
                            },
                            onSignOut = {
                                detailModule = null
                                viewModel.signOut()
                            },
                        )
                        else -> detailModule = null
                    }
                } else {
                    when (activeTab) {
                        RootTab.DASHBOARD -> DashboardScreen(
                            state = state,
                            onQuickNewTicket = {
                                activeTab = RootTab.WEIGHBRIDGE
                                ticketWizardTrigger += 1
                            },
                            onQuickLogExtraction = {
                                activeTab = RootTab.EXTRACTION
                                extractionWizardTrigger += 1
                            },
                            onQuickScanQr = { showQrScanner = true },
                            onSyncNow = viewModel::syncNow,
                            onOpenZones = { activeTab = RootTab.EXTRACTION },
                        )
                        RootTab.WEIGHBRIDGE -> WeighbridgeScreen(
                            state = state,
                            openWizardTrigger = ticketWizardTrigger,
                            onIssueTicket = viewModel::issueWeighbridgeTicket,
                            onRequestVoid = viewModel::requestVoidTicket,
                            onApproveVoid = viewModel::approveVoidTicket,
                            onOpenQrScanner = { showQrScanner = true },
                        )
                        RootTab.EXTRACTION -> ExtractionScreen(
                            state = state,
                            openWizardTrigger = extractionWizardTrigger,
                            onLogExtraction = viewModel::logExtraction,
                            onUpdateFleet = viewModel::updateFleetAsset,
                        )
                        RootTab.FINANCE -> FinanceSalesScreen(
                            state = state,
                            onCreateSaleInvoice = viewModel::createQuickSaleInvoice,
                            onSettleInvoice = viewModel::settleInvoice,
                            onPostSettlement = viewModel::postFinancialSettlement,
                            onAdvanceRoyalty = viewModel::advanceRoyaltyStatus,
                        )
                        RootTab.MORE -> MoreHubScreen(
                            state = state,
                            onOpenModule = { mod -> detailModule = mod },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CompactMineTopBar(
    title: String,
    currency: CurrencyCode,
    isOffline: Boolean,
    pendingCount: Int,
    isSyncing: Boolean,
    canLock: Boolean,
    onToggleCurrency: () -> Unit,
    onSyncClick: () -> Unit,
    onLockClick: () -> Unit,
) {
    val c = LocalMineColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(c.bgSidebar)
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                BrandMonogram(sizeDp = 30)
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // Currency Switcher (AFN / USD)
                Box(
                    modifier = Modifier
                        .height(34.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(c.bgElevated)
                        .border(1.dp, c.borderHair, RoundedCornerShape(8.dp))
                        .clickable(onClick = onToggleCurrency)
                        .padding(horizontal = 10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(currency.code, style = MonoMetaStyle, color = c.accent)
                }

                // Sync / Offline Indicator Button
                Row(
                    modifier = Modifier
                        .height(34.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isOffline || pendingCount > 0) c.warningSubtle else c.positiveSubtle)
                        .clickable(onClick = onSyncClick)
                        .padding(horizontal = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Icon(
                        imageVector = if (isSyncing) Icons.Rounded.Sync else if (isOffline) Icons.Rounded.CloudOff else Icons.Rounded.CloudDone,
                        contentDescription = "Sync",
                        tint = if (isOffline || pendingCount > 0) c.warning else c.positive,
                        modifier = Modifier.size(16.dp),
                    )
                    if (pendingCount > 0) {
                        Text("$pendingCount", style = MonoMetaStyle, color = c.warning)
                    }
                }

                if (canLock) {
                    IconButton(onClick = onLockClick, modifier = Modifier.size(36.dp)) {
                        Icon(Icons.Rounded.Lock, contentDescription = "Lock", tint = c.textSecondary, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
        HorizontalDivider(color = c.borderHair, thickness = 1.dp)
    }
}

@Composable
private fun MineBottomNavBar(
    activeTab: RootTab,
    onSelect: (RootTab) -> Unit,
    labels: Map<RootTab, String>,
) {
    val c = LocalMineColors.current
    val items: List<Pair<RootTab, ImageVector>> = listOf(
        RootTab.DASHBOARD to Icons.Rounded.SpaceDashboard,
        RootTab.WEIGHBRIDGE to Icons.Rounded.Scale,
        RootTab.EXTRACTION to Icons.Rounded.Terrain,
        RootTab.FINANCE to Icons.Rounded.AccountBalanceWallet,
        RootTab.MORE to Icons.Rounded.GridView,
    )

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(c.bgSidebar)
            .navigationBarsPadding(),
    ) {
        HorizontalDivider(color = c.borderHair, thickness = 1.dp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(62.dp)
                .padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            items.forEach { (tab, icon) ->
                val selected = tab == activeTab
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onSelect(tab) }
                        .padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = labels[tab],
                        tint = if (selected) c.accent else c.textMuted,
                        modifier = Modifier.size(22.dp),
                    )
                    Spacer(Modifier.height(3.dp))
                    Text(
                        text = labels[tab] ?: "",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (selected) c.accent else c.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}
