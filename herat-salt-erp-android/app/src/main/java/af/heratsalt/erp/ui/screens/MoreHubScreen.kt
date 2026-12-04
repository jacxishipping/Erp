package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import af.heratsalt.erp.domain.Rbac
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.ErpModule
import af.heratsalt.erp.model.UserRole
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpUiState

private data class HubTileItem(
    val module: ErpModule,
    val title: String,
    val countBadge: String,
    val icon: ImageVector,
)

@Composable
fun MoreHubScreen(
    state: ErpUiState,
    onOpenModule: (ErpModule) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val erp = state.erp
    val role = state.session?.role ?: UserRole.WEIGHBRIDGE_CLERK
    var query by remember { mutableStateOf("") }

    val opsItems = listOf(
        HubTileItem(ErpModule.PROCESSING, s.modProcessing, "${erp.processingBatches.size} batches", Icons.Rounded.Factory),
        HubTileItem(ErpModule.QC, s.modQc, "${erp.qcLabTests.size} tests", Icons.Rounded.Science),
        HubTileItem(ErpModule.STORES, s.modStores, "${erp.consumables.size} SKUs", Icons.Rounded.Inventory2),
        HubTileItem(ErpModule.EXPORTS, s.modExports, "${erp.exportShipments.size} active", Icons.Rounded.LocalShipping),
    ).filter { Rbac.canAccessModule(role, it.module) && (query.isBlank() || it.title.contains(query, true)) }

    val financeItems = listOf(
        HubTileItem(ErpModule.CUSTOMERS, s.modCustomers, "${erp.customers.size} buyers", Icons.Rounded.Groups),
        HubTileItem(ErpModule.ACCOUNTING, s.modAccounting, "${erp.glAccounts.size} GL", Icons.Rounded.AccountBalance),
        HubTileItem(ErpModule.EXPENSES, s.modExpenses, "${erp.mineExpenses.size} items", Icons.Rounded.Payments),
        HubTileItem(ErpModule.SUPPLIERS, s.modSuppliers, "${erp.supplierBills.count { it.status == "UNPAID" }} unpaid", Icons.Rounded.Description),
        HubTileItem(ErpModule.OBLIGATIONS, s.modObligations, "${erp.governmentObligations.size} MoMP", Icons.Rounded.Gavel),
    ).filter { Rbac.canAccessModule(role, it.module) && (query.isBlank() || it.title.contains(query, true)) }

    val adminItems = listOf(
        HubTileItem(ErpModule.ADMIN_DATA, "Admin Master Data", "27 collections", Icons.Rounded.Storage),
        HubTileItem(ErpModule.HR_HSE, s.modHrHse, "${erp.payrollRecords.size} staff", Icons.Rounded.HealthAndSafety),
        HubTileItem(ErpModule.REPORTS, s.modReports, "CSV & Summary", Icons.Rounded.Assessment),
        HubTileItem(ErpModule.AUDIT, s.modAudit, "${erp.auditLogs.size} logs", Icons.Rounded.History),
        HubTileItem(ErpModule.SETTINGS, s.modSettings, state.lang.code.uppercase(), Icons.Rounded.Settings),
    ).filter { Rbac.canAccessModule(role, it.module) && (query.isBlank() || it.title.contains(query, true)) }

    val isOffline = state.simulateOffline || state.session?.isOfflineSession == true
    val noMatches = opsItems.isEmpty() && financeItems.isEmpty() && adminItems.isEmpty()

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Signed-in Operator Summary Card
        item {
            MineCard(contentPadding = PaddingValues(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        BrandMonogram(sizeDp = 42)
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                state.session?.fullName ?: "Field Operator",
                                style = MaterialTheme.typography.titleSmall,
                                color = c.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                Localization.roleLabel(role, state.lang),
                                style = MaterialTheme.typography.bodySmall,
                                color = c.accent,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    MineStatusBadge(
                        if (isOffline) s.offlineMode else s.online,
                        if (isOffline) StatusTone.WARNING else StatusTone.POSITIVE,
                    )
                }
            }
        }

        item {
            MineSearchBar(query = query, onQueryChange = { query = it }, placeholder = s.search)
        }

        if (noMatches) {
            item {
                MineEmptyState(
                    title = s.noMatchingModules,
                    subtitle = s.search,
                    actionLabel = s.clearSearchAction,
                    onAction = { query = "" },
                    icon = Icons.Rounded.SearchOff,
                )
            }
        } else {
            if (opsItems.isNotEmpty()) {
                item { HubCategoryGrid(title = s.secOperations, tiles = opsItems, onOpenModule = onOpenModule) }
            }
            if (financeItems.isNotEmpty()) {
                item { HubCategoryGrid(title = s.secFinanceGovernance, tiles = financeItems, onOpenModule = onOpenModule) }
            }
            if (adminItems.isNotEmpty()) {
                item { HubCategoryGrid(title = s.secPeopleAdmin, tiles = adminItems, onOpenModule = onOpenModule) }
            }
        }
    }
}

@Composable
private fun HubCategoryGrid(
    title: String,
    tiles: List<HubTileItem>,
    onOpenModule: (ErpModule) -> Unit,
) {
    val c = LocalMineColors.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        MineSectionHeader(title = title, trailingText = "${tiles.size}")
        tiles.chunked(2).forEach { pair ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                pair.forEach { tile ->
                    MineCard(
                        onClick = { onOpenModule(tile.module) },
                        contentPadding = PaddingValues(14.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(c.accentSubtle)
                                    .border(1.dp, c.accent.copy(alpha = 0.22f), RoundedCornerShape(9.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(tile.icon, contentDescription = tile.title, tint = c.accent, modifier = Modifier.size(19.dp))
                            }
                            Icon(
                                Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                                contentDescription = null,
                                tint = c.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        Spacer(Modifier.height(12.dp))
                        Text(
                            tile.title,
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(tile.countBadge, style = MonoMetaStyle, color = c.textMuted)
                    }
                }
                if (pair.size == 1) {
                    Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}
