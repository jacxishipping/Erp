package af.heratsalt.erp.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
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
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    BrandMonogram(sizeDp = 52)
                    CircularProgressIndicator(color = c.accent, strokeWidth = 2.5.dp, modifier = Modifier.size(28.dp))
                }
            }
            return@HeratSaltErpTheme
        }

        if (state.session == null) {
            LoginScreen(
                state = state,
                onServerLogin = viewModel::loginWithServer,
                onOfflineOperatorSelect = viewModel::loginOfflineOperator,
                onBiometricVerified = { viewModel.setBiometricEnabled(true) },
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

        // Native Android system back handling for overlay scanner, detail modules, and non-home tabs
        BackHandler(enabled = showQrScanner) {
            showQrScanner = false
        }
        BackHandler(enabled = !showQrScanner && detailModule != null) {
            detailModule = null
        }
        BackHandler(enabled = !showQrScanner && detailModule == null && activeTab != RootTab.DASHBOARD) {
            activeTab = RootTab.DASHBOARD
        }

        if (showQrScanner) {
            QrWaybillScannerScreen(
                state = state,
                onLookupQr = viewModel::findTicketByQr,
                onClose = { showQrScanner = false },
            )
            return@HeratSaltErpTheme
        }

        val s = Localization.strings(state.lang)
        val roleSubtitle = state.session?.let { Localization.roleLabel(it.role, state.lang) }

        Scaffold(
            containerColor = c.bgMain,
            snackbarHost = {
                SnackbarHost(hostState = snackbarHostState) { data ->
                    Snackbar(
                        snackbarData = data,
                        shape = RoundedCornerShape(12.dp),
                        containerColor = c.bgElevated,
                        contentColor = c.textPrimary,
                        actionColor = c.accent,
                        modifier = Modifier
                            .padding(horizontal = 12.dp, vertical = 4.dp)
                            .border(1.dp, c.borderHover, RoundedCornerShape(12.dp)),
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
                        subtitle = if (activeTab == RootTab.DASHBOARD) roleSubtitle else null,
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
                AnimatedContent(
                    targetState = detailModule to activeTab,
                    transitionSpec = {
                        fadeIn(animationSpec = tween(180)) togetherWith fadeOut(animationSpec = tween(130))
                    },
                    label = "rootNavContent",
                ) { (activeDetail, currentTab) ->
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
                            ErpModule.ADMIN_DATA -> AdminDataManagerScreen(
                                state = state,
                                onBack = { detailModule = null },
                                onAdminUpdate = viewModel::adminUpdateRecord,
                                onAdminDelete = viewModel::adminDeleteRecord,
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
                                onOpenAdminDataManager = { detailModule = ErpModule.ADMIN_DATA },
                            )
                            else -> detailModule = null
                        }
                    } else {
                        when (currentTab) {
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
                                onUpdateQuarry = viewModel::updateQuarryZone,
                                onDeleteQuarry = viewModel::deleteQuarryZone,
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
                                onUpdateQuarry = viewModel::updateQuarryZone,
                                onDeleteQuarry = viewModel::deleteQuarryZone,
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
}

@Composable
private fun CompactMineTopBar(
    title: String,
    subtitle: String?,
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
    val haptic = LocalHapticFeedback.current
    val infiniteTransition = rememberInfiniteTransition(label = "syncSpin")
    val spinAngle by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Restart),
        label = "syncAngle",
    )
    val showSyncBadge = isOffline || isSyncing || pendingCount > 0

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
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f),
            ) {
                if (!subtitle.isNullOrBlank()) {
                    BrandMonogram(sizeDp = 30)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = c.textMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                // Sync / Offline Indicator shown only when actionable (offline, syncing, or queued records)
                if (showSyncBadge) {
                    val syncToneBg = if (isOffline || pendingCount > 0) c.warningSubtle else c.accentSubtle
                    val syncToneFg = if (isOffline || pendingCount > 0) c.warning else c.accent
                    Row(
                        modifier = Modifier
                            .height(32.dp)
                            .clip(RoundedCornerShape(7.dp))
                            .background(syncToneBg)
                            .clickable(onClick = onSyncClick)
                            .padding(horizontal = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            imageVector = if (isSyncing) Icons.Rounded.Sync else if (isOffline) Icons.Rounded.CloudOff else Icons.Rounded.Sync,
                            contentDescription = "Sync",
                            tint = syncToneFg,
                            modifier = Modifier
                                .size(15.dp)
                                .rotate(if (isSyncing) spinAngle else 0f),
                        )
                        if (pendingCount > 0) {
                            Text("$pendingCount", style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold), color = syncToneFg)
                        }
                    }
                }

                // Minimal Currency Switcher (AFN / USD)
                Box(
                    modifier = Modifier
                        .height(32.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .clickable {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onToggleCurrency()
                        }
                        .padding(horizontal = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = currency.code,
                        style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold),
                        color = c.accent,
                    )
                }

                if (canLock) {
                    IconButton(
                        onClick = onLockClick,
                        modifier = Modifier.size(34.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Lock,
                            contentDescription = "Lock",
                            tint = c.textMuted,
                            modifier = Modifier.size(16.dp),
                        )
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
    val haptic = LocalHapticFeedback.current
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
                .height(60.dp)
                .padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            items.forEach { (tab, icon) ->
                val selected = tab == activeTab
                val contentTint by animateColorAsState(
                    targetValue = if (selected) c.accent else c.textMuted,
                    animationSpec = tween(180),
                    label = "navTint",
                )
                val labelColor by animateColorAsState(
                    targetValue = if (selected) c.textPrimary else c.textMuted,
                    animationSpec = tween(180),
                    label = "navLabel",
                )

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clickable {
                            if (!selected) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onSelect(tab)
                            }
                        },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.SpaceBetween,
                ) {
                    // Clean 2dp top accent indicator bar instead of a rounded capsule pill
                    Box(
                        modifier = Modifier
                            .width(24.dp)
                            .height(2.dp)
                            .background(if (selected) c.accent else Color.Transparent),
                    )
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(
                            imageVector = icon,
                            contentDescription = labels[tab],
                            tint = contentTint,
                            modifier = Modifier.size(20.dp),
                        )
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = labels[tab] ?: "",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = labelColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Spacer(Modifier.height(2.dp))
                }
            }
        }
    }
}
