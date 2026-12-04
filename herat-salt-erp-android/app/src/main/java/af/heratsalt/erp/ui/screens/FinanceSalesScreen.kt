package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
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
import af.heratsalt.erp.domain.PricingEngine
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.KpiValueStyle
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.viewmodel.ErpUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FinanceSalesScreen(
    state: ErpUiState,
    onCreateSaleInvoice: (String, Double, Double, SaltGrade) -> Unit,
    onSettleInvoice: (String, Double, String, String?) -> Unit,
    onPostSettlement: (String, String, CurrencyCode, Double, String, String?, String?) -> Unit,
    onAdvanceRoyalty: (String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var subTab by remember { mutableStateOf("PRICING") }
    var settlingInvoice by remember { mutableStateOf<InvoiceRecord?>(null) }
    var showSettlementSheet by remember { mutableStateOf(false) }

    // Pricing Calculator state
    var customerName by remember { mutableStateOf(state.erp.customers.firstOrNull()?.companyName ?: "") }
    var saltGrade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
    var destination by remember { mutableStateOf(DestinationType.ISLAM_QALA_EXPORT) }
    var quantityText by remember { mutableStateOf("100") }
    var marginText by remember { mutableStateOf(state.erp.appSettings.defaultMarginPct.toInt().toString()) }

    val qtyMt = quantityText.toDoubleOrNull() ?: 0.0
    val marginPct = marginText.toDoubleOrNull() ?: 25.0
    val quote = PricingEngine.calculateSaltPriceQuote(
        customerName = customerName,
        saltGrade = saltGrade,
        destination = destination,
        quantityMt = qtyMt,
        targetMarginPct = marginPct,
        usdToAfn = state.erp.usdToAfn,
        contracts = state.erp.contracts,
        royaltyRateAfnPerMt = state.erp.appSettings.mompRoyaltyRateAfnPerMt,
    )

    if (!state.permissions.canViewFinancials && !state.permissions.canViewCompliance) {
        Box(modifier = Modifier.fillMaxSize().background(c.bgMain).padding(20.dp), contentAlignment = Alignment.Center) {
            MineEmptyState(
                title = "Finance access restricted",
                subtitle = "Your role (${Localization.roleLabel(state.session?.role ?: UserRole.WEIGHBRIDGE_CLERK, state.lang)}) does not include financial ledger permissions.",
                icon = Icons.Rounded.Lock,
            )
        }
        return
    }

    val totalInvoicedAfn = state.erp.invoices.sumOf { it.totalAfn }
    val totalCollectedAfn = state.erp.invoices.sumOf { it.paidAfn }
    val totalReceivableAfn = (totalInvoicedAfn - totalCollectedAfn).coerceAtLeast(0.0)

    Box(modifier = Modifier.fillMaxSize().background(c.bgMain)) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 92.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.invoicedLabel to Localization.formatMoney(totalInvoicedAfn, state.currency, state.erp.usdToAfn),
                        s.collectedLabel to Localization.formatMoney(totalCollectedAfn, state.currency, state.erp.usdToAfn),
                        s.dueLabel to Localization.formatMoney(totalReceivableAfn, state.currency, state.erp.usdToAfn),
                    ),
                )
            }

            item {
                MineSegmentedTabs(
                    items = listOf(
                        "PRICING" to s.pricingCalcTab,
                        "INVOICES" to s.invoicesTab,
                        "LEDGER" to s.settlementsTab,
                        "ROYALTIES" to s.royaltiesTab,
                    ),
                    selected = subTab,
                    onSelect = { subTab = it },
                )
            }

            when (subTab) {
                "PRICING" -> {
                    item {
                        MineCard {
                            Text("Cost-Plus & Contract Salt Pricing", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                            Spacer(Modifier.height(10.dp))
                            if (state.erp.customers.isNotEmpty()) {
                                Text("Quick select buyer", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                Spacer(Modifier.height(6.dp))
                                MineFilterRow(
                                    items = state.erp.customers.map { it.companyName to it.companyName },
                                    selected = customerName,
                                    onSelect = { customerName = it },
                                )
                                Spacer(Modifier.height(10.dp))
                            }
                            MineTextField(customerName, { customerName = it }, s.counterparty)
                            Spacer(Modifier.height(10.dp))
                            Text("Salt grade", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            Spacer(Modifier.height(6.dp))
                            MineFilterRow(
                                items = SaltGrade.entries.map { it to Localization.saltGradeLabel(it, state.lang) },
                                selected = saltGrade,
                                onSelect = { saltGrade = it },
                            )
                            Spacer(Modifier.height(10.dp))
                            Text("Destination", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                            Spacer(Modifier.height(6.dp))
                            MineFilterRow(
                                items = DestinationType.entries.map { it to Localization.destinationLabel(it, state.lang) },
                                selected = destination,
                                onSelect = { destination = it },
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                MineTextField(quantityText, { quantityText = it }, "Quantity (MT)", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                                MineTextField(marginText, { marginText = it }, "Target margin %", keyboardType = KeyboardType.Number, modifier = Modifier.weight(1f))
                            }
                            Spacer(Modifier.height(14.dp))

                            // Terminal Cost Breakdown Block (from DESIGN.md)
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(c.bgTerminal)
                                    .border(1.dp, c.borderHover, RoundedCornerShape(12.dp))
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(quote.pricingSource, style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold), color = c.accent)
                                QuoteLine("Extraction + Processing", "${(quote.extractionAfn + quote.processingIodineAfn).toInt()} AFN/MT")
                                QuoteLine("Packaging + MoMP Royalty", "${(quote.packagingAfn + quote.mompRoyaltyAfn).toInt()} AFN/MT")
                                QuoteLine("Corridor Freight", "${quote.transportAfn.toInt()} AFN/MT")
                                QuoteLine(s.landedCost, "${quote.landedCostPerMtAfn.toInt()} AFN/MT")
                                HorizontalDivider(color = c.borderHair, modifier = Modifier.padding(vertical = 4.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
                                    Column {
                                        Text(s.finalPrice, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                        Text(
                                            Localization.formatMoney(quote.finalUnitPriceAfn, state.currency, state.erp.usdToAfn) + "/MT",
                                            style = KpiValueStyle,
                                            color = c.accent,
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("Order Total", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                                        Text(
                                            Localization.formatMoney(quote.totalOrderAfn, state.currency, state.erp.usdToAfn),
                                            style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                            color = c.textPrimary,
                                        )
                                        Text(
                                            "${s.estProfit}: ${Localization.formatMoney(quote.estimatedProfitAfn, state.currency, state.erp.usdToAfn)}",
                                            style = MonoMetaStyle,
                                            color = c.positive,
                                        )
                                    }
                                }
                            }

                            if (state.permissions.canManageFinance) {
                                Spacer(Modifier.height(14.dp))
                                MinePrimaryButton(
                                    text = s.createSaleInvoice,
                                    icon = Icons.Rounded.ReceiptLong,
                                    enabled = qtyMt > 0 && customerName.isNotBlank(),
                                    onClick = { onCreateSaleInvoice(customerName, qtyMt, quote.totalOrderAfn, saltGrade) },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }
                "INVOICES" -> {
                    if (state.erp.invoices.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No sales invoices",
                                subtitle = "Generate a quote in the Pricing tab or issue an outbound weighbridge ticket.",
                                icon = Icons.Rounded.ReceiptLong,
                            )
                        }
                    } else {
                        items(state.erp.invoices, key = { it.id }) { inv ->
                            val due = (inv.totalAfn - inv.paidAfn).coerceAtLeast(0.0)
                            val tone = when (inv.status) {
                                "PAID" -> StatusTone.POSITIVE
                                "PARTIAL" -> StatusTone.WARNING
                                else -> StatusTone.SKY
                            }
                            MineCard(
                                onClick = { if (due > 0 && state.permissions.canManageFinance) settlingInvoice = inv },
                                contentPadding = PaddingValues(14.dp),
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(inv.invoiceNumber)
                                    MineStatusBadge(Localization.statusLabel(inv.status, state.lang), tone)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(inv.customerName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Text("${inv.ticketNumber} · ${Localization.formatMt(inv.quantityMt)}", style = MonoMetaStyle, color = c.textMuted)
                                Spacer(Modifier.height(8.dp))
                                HorizontalDivider(color = c.borderHair)
                                Spacer(Modifier.height(8.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${s.invoicedLabel}: ${Localization.formatMoney(inv.totalAfn, state.currency, inv.lockedUsdToAfn)}", style = MonoDataStyle, color = c.textPrimary)
                                    Text(
                                        if (due > 0) "${s.dueLabel}: ${Localization.formatMoney(due, state.currency, inv.lockedUsdToAfn)}" else s.settledLabel,
                                        style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                        color = if (due > 0) c.warning else c.positive,
                                    )
                                }
                                if (due > 0 && state.permissions.canManageFinance) {
                                    Spacer(Modifier.height(6.dp))
                                    Text("Tap to record cash, bank, or Hawala settlement", style = MaterialTheme.typography.labelSmall, color = c.accent)
                                }
                            }
                        }
                    }
                }
                "LEDGER" -> {
                    if (state.erp.financialLedger.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No ledger settlements",
                                subtitle = "Post Cash, Bank, or Hawala receipts using the button below.",
                                icon = Icons.Rounded.AccountBalanceWallet,
                            )
                        }
                    } else {
                        items(state.erp.financialLedger, key = { it.id }) { entry ->
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(entry.entryType.replace('_', ' '), accent = false)
                                    MineStatusBadge(Localization.statusLabel(entry.method, state.lang), if (entry.method == "HAWALA") StatusTone.SKY else StatusTone.NEUTRAL)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(entry.counterparty, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    Localization.formatMoney(entry.amountAfnEquiv, state.currency, entry.lockedUsdToAfn),
                                    style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                    color = c.positive,
                                )
                                if (!entry.hawalaSarafName.isNullOrBlank() || !entry.hawalaCode.isNullOrBlank()) {
                                    Spacer(Modifier.height(3.dp))
                                    Text(
                                        "Hawala: ${entry.hawalaSarafName ?: ""} ${entry.hawalaCode ?: ""}".trim(),
                                        style = MonoMetaStyle,
                                        color = c.textSecondary,
                                    )
                                }
                            }
                        }
                    }
                }
                "ROYALTIES" -> {
                    if (state.erp.mompRoyalties.isEmpty()) {
                        item {
                            MineEmptyState(
                                title = "No MoMP royalty filings",
                                subtitle = "Ministry of Mines & Petroleum tonnage royalty periods will appear here.",
                                icon = Icons.Rounded.Gavel,
                            )
                        }
                    } else {
                        items(state.erp.mompRoyalties, key = { it.id }) { roy ->
                            val tone = when (roy.status) {
                                "PAID" -> StatusTone.POSITIVE
                                "FILED" -> StatusTone.SKY
                                else -> StatusTone.WARNING
                            }
                            MineCard(contentPadding = PaddingValues(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(roy.periodLabel, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                                    MineStatusBadge(Localization.statusLabel(roy.status, state.lang), tone)
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    "${s.extractedLabel}: ${Localization.formatMt(roy.extractedMt)} · ${s.dispatchedLabel}: ${Localization.formatMt(roy.exportedMt)}",
                                    style = MonoMetaStyle,
                                    color = c.textSecondary,
                                )
                                Text("Border Ref: ${roy.customsBorderRef}", style = MonoMetaStyle, color = c.textMuted)
                                Spacer(Modifier.height(10.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        Localization.formatMoney(roy.totalRoyaltyAfn, state.currency, state.erp.usdToAfn),
                                        style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                        color = c.accent,
                                    )
                                    if (roy.status != "PAID" && state.permissions.canManageFinance) {
                                        MineSecondaryButton(
                                            text = if (roy.status == "PENDING") s.markFiledAction else s.markPaidAction,
                                            onClick = { onAdvanceRoyalty(roy.id) },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (subTab == "LEDGER" && state.permissions.canManageFinance) {
            ExtendedFloatingActionButton(
                onClick = { showSettlementSheet = true },
                containerColor = c.accent,
                contentColor = c.accentOn,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
                icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                text = { Text(s.postSettlement, style = MaterialTheme.typography.labelLarge) },
            )
        }
    }

    // Settle Invoice Bottom Sheet
    settlingInvoice?.let { inv ->
        ModalBottomSheet(onDismissRequest = { settlingInvoice = null }, containerColor = c.bgCard) {
            val remaining = (inv.totalAfn - inv.paidAfn).coerceAtLeast(0.0)
            var amountText by remember { mutableStateOf(remaining.toLong().toString()) }
            var method by remember { mutableStateOf("HAWALA") }
            var hawalaRef by remember { mutableStateOf("") }
            val payVal = amountText.toDoubleOrNull() ?: 0.0
            Column(
                modifier = Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("${s.settleInvoice} — ${inv.invoiceNumber}", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                Text("${inv.customerName} · Remaining ${Localization.formatMoney(remaining, state.currency, inv.lockedUsdToAfn)}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                MineTextField(amountText, { amountText = it }, "Payment amount (AFN)", keyboardType = KeyboardType.Number, isError = payVal <= 0)
                MineFilterRow(
                    items = listOf("CASH" to "Cash", "HAWALA" to "Hawala", "BANK_TRANSFER" to "Bank"),
                    selected = method,
                    onSelect = { method = it },
                )
                if (method == "HAWALA") {
                    MineTextField(hawalaRef, { hawalaRef = it }, "Hawala code / Saraf", placeholder = "HW-9940")
                }
                MinePrimaryButton(
                    text = s.confirm,
                    enabled = payVal > 0,
                    onClick = {
                        onSettleInvoice(inv.id, payVal, method, hawalaRef)
                        settlingInvoice = null
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }

    // Post General Settlement (Cash / Bank / Hawala)
    if (showSettlementSheet) {
        ModalBottomSheet(onDismissRequest = { showSettlementSheet = false }, containerColor = c.bgCard) {
            var counterparty by remember { mutableStateOf("") }
            var amount by remember { mutableStateOf("") }
            var curr by remember { mutableStateOf(CurrencyCode.AFN) }
            var method by remember { mutableStateOf("HAWALA") }
            var saraf by remember { mutableStateOf("") }
            var code by remember { mutableStateOf("") }
            val amtVal = amount.toDoubleOrNull() ?: 0.0
            Column(
                modifier = Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(s.postSettlement, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(counterparty, { counterparty = it }, s.counterparty)
                MineTextField(amount, { amount = it }, "Amount", keyboardType = KeyboardType.Decimal)
                MineSegmentedTabs(
                    items = listOf(CurrencyCode.AFN to "AFN (؋)", CurrencyCode.USD to "USD ($)"),
                    selected = curr,
                    onSelect = { curr = it },
                )
                MineFilterRow(
                    items = listOf("HAWALA" to "Hawala", "CASH" to "Cash", "BANK_TRANSFER" to "Bank"),
                    selected = method,
                    onSelect = { method = it },
                )
                if (method == "HAWALA") {
                    MineTextField(saraf, { saraf = it }, "Saraf name", placeholder = "Saraf Aria Herat")
                    MineTextField(code, { code = it }, "Hawala code", placeholder = "HW-1042")
                }
                MinePrimaryButton(
                    text = s.save,
                    enabled = counterparty.isNotBlank() && amtVal > 0,
                    onClick = {
                        onPostSettlement("RECEIVABLE_PAYMENT", counterparty, curr, amtVal, method, saraf, code)
                        showSettlementSheet = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun QuoteLine(label: String, value: String) {
    val c = LocalMineColors.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
        Text(value, style = MonoMetaStyle, color = c.textPrimary)
    }
}
