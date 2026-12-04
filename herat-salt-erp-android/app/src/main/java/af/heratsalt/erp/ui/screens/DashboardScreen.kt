package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.TicketStatus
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
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val erp = state.erp

    val extractedTodayMt = erp.zones.sumOf { it.todayExtractedMt }
    val targetTodayMt = erp.zones.sumOf { it.dailyTargetMt }.coerceAtLeast(1.0)
    val totalStockMt = erp.warehouseStock.sumOf { it.quantityMt }
    val activeTickets = erp.weighbridgeTickets.filter { it.status == TicketStatus.ACTIVE }
    val dispatchedMt = activeTickets.sumOf { it.netWeightMt }
    val grossRevenueAfn = activeTickets.sumOf { it.totalValueAfn }
    val serviceDueCount = erp.fleetAssets.count { it.status == "SERVICE_DUE" || it.status == "DOWN" }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // 2x2 Executive KPI Grid (Salt Crystal Brass highlight figures)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard(
                        label = s.kpiExtracted,
                        value = Localization.formatMt(extractedTodayMt),
                        subtitle = "${((extractedTodayMt / targetTodayMt) * 100).toInt()}% of ${targetTodayMt.toInt()} MT",
                        accentValue = true,
                        modifier = Modifier.weight(1f),
                    )
                    KpiCard(
                        label = s.kpiProcessed,
                        value = Localization.formatMt(totalStockMt),
                        subtitle = "${erp.warehouses.size} warehouses",
                        accentValue = false,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KpiCard(
                        label = s.kpiDispatched,
                        value = Localization.formatMt(dispatchedMt),
                        subtitle = "${activeTickets.size} active tickets",
                        accentValue = false,
                        modifier = Modifier.weight(1f),
                    )
                    KpiCard(
                        label = s.kpiRevenue,
                        value = if (state.permissions.canViewFinancials) {
                            Localization.formatMoney(grossRevenueAfn, state.currency, erp.usdToAfn)
                        } else {
                            "Restricted"
                        },
                        subtitle = "FX 1 USD = ${erp.usdToAfn} AFN",
                        accentValue = state.permissions.canViewFinancials,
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
                trailingText = if (serviceDueCount > 0) "$serviceDueCount fleet due" else "${erp.zones.size} active",
                onTrailingClick = onOpenZones,
            )
            Spacer(Modifier.height(10.dp))
            MineCard {
                erp.zones.forEachIndexed { idx, zone ->
                    val ratio = (zone.todayExtractedMt / zone.dailyTargetMt.coerceAtLeast(1.0)).toFloat()
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                zone.localizedName(state.lang),
                                style = MaterialTheme.typography.titleSmall,
                                color = c.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                "${zone.code} · ${zone.region} · ${zone.zoneType}",
                                style = MonoMetaStyle,
                                color = c.textMuted,
                            )
                        }
                        Text(
                            "${Localization.formatMt(zone.todayExtractedMt)} / ${zone.dailyTargetMt.toInt()}",
                            style = MonoDataStyle,
                            color = c.accent,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    MineProgressBar(progress = ratio)
                    if (idx < erp.zones.lastIndex) {
                        Spacer(Modifier.height(14.dp))
                        HorizontalDivider(color = c.borderHair)
                        Spacer(Modifier.height(14.dp))
                    }
                }
            }
        }

        // Weekly Production Mini-Bars
        if (erp.weeklySeries.isNotEmpty()) {
            item {
                MineSectionHeader(title = s.weeklyProduction, trailingText = "Extracted vs. Dispatched")
                Spacer(Modifier.height(10.dp))
                MineCard {
                    val maxMt = erp.weeklySeries.maxOf { it.extractedMt }.coerceAtLeast(1.0)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(120.dp),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.Bottom,
                    ) {
                        erp.weeklySeries.forEach { pt ->
                            val extFrac = (pt.extractedMt / maxMt).toFloat().coerceIn(0.1f, 1f)
                            val dspFrac = (pt.dispatchedMt / maxMt).toFloat().coerceIn(0.08f, 1f)
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Bottom,
                                modifier = Modifier.fillMaxHeight(),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.Bottom,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .width(12.dp)
                                            .fillMaxHeight(extFrac)
                                            .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                            .background(c.accent),
                                    )
                                    Box(
                                        modifier = Modifier
                                            .width(12.dp)
                                            .fillMaxHeight(dspFrac)
                                            .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                            .background(c.sky),
                                    )
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(pt.day, style = MonoMetaStyle, color = c.textMuted)
                            }
                        }
                    }
                }
            }
        }

        // Recent Activity Feed
        item {
            MineSectionHeader(title = s.recentActivity)
        }
        items(erp.auditLogs.take(5), key = { it.id }) { log ->
            MineCard(contentPadding = PaddingValues(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(log.recordRef, style = MonoDataStyle, color = c.accent)
                    Text(log.createdAt.take(16).replace('T', ' '), style = MonoMetaStyle, color = c.textMuted)
                }
                Spacer(Modifier.height(4.dp))
                Text(log.summary, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                Spacer(Modifier.height(4.dp))
                Text("${log.actorName} · ${log.action}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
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
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier = modifier
            .heightIn(min = 82.dp)
            .clip(shape)
            .background(if (highlight) c.accentSubtle else c.bgCard)
            .border(1.dp, if (highlight) c.accent else c.borderHair, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (highlight) c.accent else c.textSecondary,
            modifier = Modifier.size(22.dp),
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = if (highlight) c.accent else c.textPrimary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
