package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.MineZone
import af.heratsalt.erp.model.TicketStatus
import af.heratsalt.erp.model.UserRole
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpUiState

@Composable
fun DashboardScreen(
    state: ErpUiState,
    onQuickNewTicket: () -> Unit,
    onQuickLogExtraction: () -> Unit,
    onQuickScanQr: () -> Unit,
    onSyncNow: () -> Unit,
    onOpenZones: () -> Unit,
    onUpdateQuarry: (MineZone, (Result<MineZone>) -> Unit) -> Unit = { _, cb -> cb(Result.failure(UnsupportedOperationException())) },
    onDeleteQuarry: (MineZone, (Result<String>) -> Unit) -> Unit = { _, cb -> cb(Result.failure(UnsupportedOperationException())) },
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val erp = state.erp
    val canManageZones = state.session?.role == UserRole.MINE_OWNER
    val activeZones = remember(erp.zones) { erp.zones.filter { it.isActive } }
    var editingZone by remember { mutableStateOf<MineZone?>(null) }
    var deletingZone by remember { mutableStateOf<MineZone?>(null) }

    val extractedTodayMt = activeZones.sumOf { it.todayExtractedMt }
    val targetTodayMt = activeZones.sumOf { it.dailyTargetMt }.coerceAtLeast(1.0)
    val totalStockMt = erp.warehouseStock.sumOf { it.quantityMt }
    val activeTickets = erp.weighbridgeTickets.filter { it.status == TicketStatus.ACTIVE }
    val dispatchedMt = activeTickets.sumOf { it.netWeightMt }
    val grossRevenueAfn = activeTickets.sumOf { it.totalValueAfn }
    val serviceDueCount = erp.fleetAssets.count { it.status == "SERVICE_DUE" || it.status == "DOWN" }
    val isOffline = state.simulateOffline || state.session?.isOfflineSession == true
    var selectedDayIndex by remember(erp.weeklySeries.size) { mutableIntStateOf(erp.weeklySeries.lastIndex.coerceAtLeast(0)) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Mine Office Operational Status Strip
        item {
            MineCard(contentPadding = PaddingValues(14.dp), accentBorder = state.pendingSyncCount > 0) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = erp.appSettings.companyName,
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = "${erp.appSettings.mompLicenseNo} · 1 USD = ${erp.usdToAfn} AFN",
                            style = MonoMetaStyle,
                            color = c.textMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    MineStatusBadge(
                        text = if (state.pendingSyncCount > 0) "${state.pendingSyncCount} ${s.pending}" else if (isOffline) s.offlineMode else s.online,
                        tone = if (isOffline || state.pendingSyncCount > 0) StatusTone.WARNING else StatusTone.POSITIVE,
                    )
                }
            }
        }

        // 2x2 Executive KPI Grid (Salt Crystal Brass highlight figures)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard(
                        label = s.kpiExtracted,
                        value = Localization.formatMt(extractedTodayMt),
                        subtitle = "${((extractedTodayMt / targetTodayMt) * 100).toInt()}% of ${targetTodayMt.toInt()} MT",
                        accentValue = true,
                        icon = Icons.Rounded.Terrain,
                        modifier = Modifier.weight(1f),
                    )
                    KpiCard(
                        label = s.kpiProcessed,
                        value = Localization.formatMt(totalStockMt),
                        subtitle = "${erp.warehouses.size} warehouses",
                        accentValue = false,
                        icon = Icons.Rounded.Warehouse,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard(
                        label = s.kpiDispatched,
                        value = Localization.formatMt(dispatchedMt),
                        subtitle = "${activeTickets.size} active tickets",
                        accentValue = false,
                        icon = Icons.Rounded.LocalShipping,
                        modifier = Modifier.weight(1f),
                    )
                    KpiCard(
                        label = s.kpiRevenue,
                        value = if (state.permissions.canViewFinancials) {
                            Localization.formatMoney(grossRevenueAfn, state.currency, erp.usdToAfn)
                        } else {
                            s.restrictedLabel
                        },
                        subtitle = "FX 1 USD = ${erp.usdToAfn} AFN",
                        accentValue = state.permissions.canViewFinancials,
                        icon = Icons.Rounded.Payments,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // One-Tap Field Quick Actions
        item {
            MineSectionHeader(title = s.quickActions)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (state.permissions.canCreateWeighbridge) {
                    QuickActionTile(
                        icon = Icons.Rounded.Scale,
                        label = s.newTicket,
                        highlight = true,
                        onClick = onQuickNewTicket,
                        modifier = Modifier.weight(1f),
                    )
                }
                if (state.permissions.canCreateExtractionLog) {
                    QuickActionTile(
                        icon = Icons.Rounded.Terrain,
                        label = s.logExtraction,
                        highlight = false,
                        onClick = onQuickLogExtraction,
                        modifier = Modifier.weight(1f),
                    )
                }
                QuickActionTile(
                    icon = Icons.Rounded.QrCodeScanner,
                    label = s.scanQr,
                    highlight = false,
                    onClick = onQuickScanQr,
                    modifier = Modifier.weight(1f),
                )
                QuickActionTile(
                    icon = Icons.Rounded.Sync,
                    label = if (state.pendingSyncCount > 0) "${s.syncNow} (${state.pendingSyncCount})" else s.syncNow,
                    highlight = state.pendingSyncCount > 0,
                    onClick = onSyncNow,
                    modifier = Modifier.weight(1f),
                )
            }
        }

        // Active Mine Zones Progress (Ghoryan & Kuhsan)
        item {
            MineSectionHeader(
                title = s.activeZones,
                trailingText = if (serviceDueCount > 0) "$serviceDueCount fleet due" else "${activeZones.size} active",
                onTrailingClick = onOpenZones,
            )
            Spacer(Modifier.height(10.dp))
            if (activeZones.isEmpty()) {
                MineEmptyState(
                    title = "No active mine zones",
                    subtitle = "Open Extraction or sync with the server to manage Ghoryan & Kuhsan pits.",
                    icon = Icons.Rounded.Terrain,
                )
            } else {
                MineCard {
                    activeZones.forEachIndexed { idx, zone ->
                        val ratio = (zone.todayExtractedMt / zone.dailyTargetMt.coerceAtLeast(1.0)).toFloat()
                        val pct = (ratio * 100).toInt()
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    MineCodeTag(zone.code)
                                    Text(
                                        zone.localizedName(state.lang),
                                        style = MaterialTheme.typography.titleSmall,
                                        color = c.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Spacer(Modifier.height(3.dp))
                                Text(
                                    "${zone.region} · ${zone.zoneType} · $pct%",
                                    style = MonoMetaStyle,
                                    color = c.textMuted,
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            Column(horizontalAlignment = Alignment.End) {
                                Text(
                                    "${Localization.formatMt(zone.todayExtractedMt)} / ${zone.dailyTargetMt.toInt()}",
                                    style = MonoDataStyle,
                                    color = c.accent,
                                )
                                if (canManageZones) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                                        IconButton(
                                            onClick = { editingZone = zone },
                                            modifier = Modifier.size(30.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Edit,
                                                contentDescription = "${s.editAction} ${zone.code}",
                                                tint = c.accent,
                                                modifier = Modifier.size(16.dp),
                                            )
                                        }
                                        IconButton(
                                            onClick = { deletingZone = zone },
                                            modifier = Modifier.size(30.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.DeleteOutline,
                                                contentDescription = "${s.deleteAction} ${zone.code}",
                                                tint = c.negative,
                                                modifier = Modifier.size(16.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        MineProgressBar(
                            progress = ratio,
                            color = if (ratio >= 0.85f) c.positive else c.accent,
                        )
                        if (idx < activeZones.lastIndex) {
                            Spacer(Modifier.height(14.dp))
                            HorizontalDivider(color = c.borderHair)
                            Spacer(Modifier.height(14.dp))
                        }
                    }
                }
            }
        }

        // Interactive Weekly Production Chart with Legend, Gridlines & Tap-to-Inspect Day
        if (erp.weeklySeries.isNotEmpty()) {
            item {
                val safeIdx = selectedDayIndex.coerceIn(0, erp.weeklySeries.lastIndex)
                val activePoint = erp.weeklySeries[safeIdx]
                MineSectionHeader(
                    title = s.weeklyProduction,
                    trailingText = "${activePoint.day}: ${activePoint.extractedMt.toInt()} / ${activePoint.dispatchedMt.toInt()} MT",
                )
                Spacer(Modifier.height(10.dp))
                MineCard {
                    // Legend + Selected Day Readout
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            ChartLegendItem(label = s.extractedLabel, color = c.accent)
                            ChartLegendItem(label = s.dispatchedLabel, color = c.sky)
                        }
                        Text(
                            text = "${activePoint.day} · ${Localization.formatMt(activePoint.extractedMt)}",
                            style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold),
                            color = c.accent,
                        )
                    }
                    Spacer(Modifier.height(14.dp))

                    val maxMt = erp.weeklySeries.maxOf { maxOf(it.extractedMt, it.dispatchedMt) }.coerceAtLeast(1.0)
                    val gridColor = c.borderHair

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(146.dp),
                    ) {
                        // Subtle 50% and 100% horizontal reference guide lines
                        Canvas(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(114.dp)
                                .align(Alignment.TopCenter),
                        ) {
                            val dash = PathEffect.dashPathEffect(floatArrayOf(6f, 6f), 0f)
                            drawLine(gridColor, Offset(0f, 0f), Offset(size.width, 0f), strokeWidth = 1f, pathEffect = dash)
                            drawLine(gridColor, Offset(0f, size.height * 0.5f), Offset(size.width, size.height * 0.5f), strokeWidth = 1f, pathEffect = dash)
                            drawLine(gridColor, Offset(0f, size.height), Offset(size.width, size.height), strokeWidth = 1f)
                        }

                        Row(
                            modifier = Modifier.fillMaxSize(),
                            horizontalArrangement = Arrangement.SpaceEvenly,
                            verticalAlignment = Alignment.Bottom,
                        ) {
                            erp.weeklySeries.forEachIndexed { idx, pt ->
                                val isSelected = idx == safeIdx
                                val extFrac = (pt.extractedMt / maxMt).toFloat().coerceIn(0.10f, 1f)
                                val dspFrac = (pt.dispatchedMt / maxMt).toFloat().coerceIn(0.08f, 1f)
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Bottom,
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxHeight()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (isSelected) c.accentSubtle.copy(alpha = 0.55f) else Color.Transparent)
                                        .clickable { selectedDayIndex = idx }
                                        .padding(horizontal = 2.dp, vertical = 4.dp),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.Bottom,
                                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .padding(top = 6.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .width(11.dp)
                                                .fillMaxHeight(extFrac)
                                                .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                                .background(if (isSelected) c.accent else c.accent.copy(alpha = 0.65f)),
                                        )
                                        Box(
                                            modifier = Modifier
                                                .width(11.dp)
                                                .fillMaxHeight(dspFrac)
                                                .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                                .background(if (isSelected) c.sky else c.sky.copy(alpha = 0.6f)),
                                        )
                                    }
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        pt.day,
                                        style = MonoMetaStyle.copy(
                                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                        ),
                                        color = if (isSelected) c.accent else c.textMuted,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Recent Activity Feed
        item {
            MineSectionHeader(title = s.recentActivity, trailingText = "${erp.auditLogs.size} events")
        }
        items(erp.auditLogs.take(5), key = { it.id }) { log ->
            val actionTone = when {
                log.action.contains("VOID", true) || log.action.contains("DELETE", true) -> StatusTone.NEGATIVE
                log.action.contains("CREATE", true) || log.action.contains("ISSUE", true) || log.action.contains("PAID", true) -> StatusTone.POSITIVE
                log.action.contains("SYNC", true) || log.action.contains("UPDATE", true) -> StatusTone.SKY
                else -> StatusTone.NEUTRAL
            }
            MineCard(contentPadding = PaddingValues(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MineCodeTag(log.recordRef)
                        MineStatusBadge(log.action.replace('_', ' '), actionTone)
                    }
                    Text(log.createdAt.take(16).replace('T', ' '), style = MonoMetaStyle, color = c.textMuted)
                }
                Spacer(Modifier.height(8.dp))
                Text(log.summary, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                Spacer(Modifier.height(4.dp))
                Text("${log.actorName} · ${log.tableName}", style = MonoMetaStyle, color = c.textSecondary)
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
private fun ChartLegendItem(label: String, color: Color) {
    val c = LocalMineColors.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(color))
        Text(label, style = MaterialTheme.typography.labelSmall, color = c.textSecondary)
    }
}

@Composable
private fun QuickActionTile(
    icon: ImageVector,
    label: String,
    highlight: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = LocalMineColors.current
    val haptic = LocalHapticFeedback.current
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier = modifier
            .heightIn(min = 90.dp)
            .clip(shape)
            .background(if (highlight) c.accentSubtle else c.bgCard)
            .border(1.dp, if (highlight) c.accent.copy(alpha = 0.65f) else c.borderHair, shape)
            .clickable {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onClick()
            }
            .padding(horizontal = 8.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(if (highlight) c.accent else c.bgElevated),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (highlight) c.accentOn else c.accent,
                modifier = Modifier.size(19.dp),
            )
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = if (highlight) FontWeight.SemiBold else FontWeight.Medium,
            color = if (highlight) c.accent else c.textPrimary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
    }
}
