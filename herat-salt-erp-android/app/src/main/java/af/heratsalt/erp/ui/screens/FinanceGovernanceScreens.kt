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
fun CustomersContractsScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAddCustomer: (String, String, String, Double, CurrencyCode) -> Unit,
    onAddContract: (String, SaltGrade, Double, Double, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var tab by remember { mutableStateOf("CUSTOMERS") }
    var query by remember { mutableStateOf("") }
    var showSheet by remember { mutableStateOf(false) }

    val totalOutstanding = state.erp.customers.sumOf { it.outstandingAfn }
    val filteredCustomers = state.erp.customers.filter {
        query.isBlank() || it.companyName.contains(query, true) || it.code.contains(query, true)
    }
    val filteredContracts = state.erp.contracts.filter {
        query.isBlank() || it.customerName.contains(query, true) || it.contractCode.contains(query, true)
    }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modCustomers,
            subtitle = "${state.erp.customers.size} buyers · ${state.erp.contracts.size} contracts",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showSheet = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.customersTab to "${state.erp.customers.size}",
                        s.contractsTab to "${state.erp.contracts.size}",
                        s.dueLabel to Localization.formatMoney(totalOutstanding, state.currency, state.erp.usdToAfn),
                    ),
                )
            }
            item {
                MineSegmentedTabs(
                    items = listOf("CUSTOMERS" to s.customersTab, "CONTRACTS" to s.contractsTab),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }
            item {
                MineSearchBar(query, { query = it }, s.search)
            }
            if (tab == "CUSTOMERS") {
                if (filteredCustomers.isEmpty()) {
                    item {
                        MineEmptyState("No matching buyers", "Add a wholesaler or export buyer with the + button.", icon = Icons.Rounded.Groups)
                    }
                } else {
                    items(filteredCustomers, key = { it.id }) { cust ->
                        val creditRatio = (cust.outstandingAfn / cust.creditLimitAfn.coerceAtLeast(1.0)).toFloat()
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(cust.code)
                                MineStatusBadge(cust.customerType.replace('_', ' '), StatusTone.SKY)
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(cust.companyName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Text("${cust.phone} · Preferred ${cust.preferredCurrency.code}", style = MonoMetaStyle, color = c.textMuted)
                            Spacer(Modifier.height(8.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Credit: ${Localization.formatMoney(cust.creditLimitAfn, state.currency, state.erp.usdToAfn)}", style = MonoMetaStyle, color = c.textSecondary)
                                Text("Due: ${Localization.formatMoney(cust.outstandingAfn, state.currency, state.erp.usdToAfn)}", style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = if (cust.outstandingAfn > 0) c.warning else c.positive)
                            }
                            Spacer(Modifier.height(6.dp))
                            MineProgressBar(
                                progress = creditRatio,
                                color = if (creditRatio > 0.8f) c.warning else c.accent,
                            )
                        }
                    }
                }
            } else {
                if (filteredContracts.isEmpty()) {
                    item {
                        MineEmptyState("No tonnage contracts", "Tap + to register tiered pricing agreements.", icon = Icons.Rounded.Handshake)
                    }
                } else {
                    items(filteredContracts, key = { it.id }) { ctr ->
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(ctr.contractCode)
                                MineStatusBadge(ctr.status, StatusTone.POSITIVE)
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(ctr.customerName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Text("${Localization.saltGradeLabel(ctr.saltGrade, state.lang)} · Valid until ${ctr.validUntil}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                            Spacer(Modifier.height(8.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Delivered: ${ctr.deliveredMt.toInt()} / ${ctr.contractedMt.toInt()} MT", style = MonoMetaStyle, color = c.textPrimary)
                                Text("${ctr.tierPriceAfnPerMt.toInt()} AFN/MT", style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.accent)
                            }
                            Spacer(Modifier.height(6.dp))
                            MineProgressBar(progress = (ctr.deliveredMt / ctr.contractedMt.coerceAtLeast(1.0)).toFloat())
                        }
                    }
                }
            }
        }
    }

    if (showSheet) {
        ModalBottomSheet(onDismissRequest = { showSheet = false }, containerColor = c.bgCard) {
            if (tab == "CUSTOMERS") {
                var name by remember { mutableStateOf("") }
                var type by remember { mutableStateOf("WHOLESALER") }
                var phone by remember { mutableStateOf("+93 799 ") }
                var limit by remember { mutableStateOf("2000000") }
                var pref by remember { mutableStateOf(CurrencyCode.AFN) }
                Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Add buyer account", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    MineTextField(name, { name = it }, "Company name")
                    MineFilterRow(
                        items = listOf("WHOLESALER" to "Wholesaler", "EXPORT_BUYER" to "Export", "FOOD_PROCESSOR" to "Processor"),
                        selected = type,
                        onSelect = { type = it },
                    )
                    MineTextField(phone, { phone = it }, "Phone")
                    MineTextField(limit, { limit = it }, "Credit limit (AFN)", keyboardType = KeyboardType.Number)
                    MineSegmentedTabs(
                        items = listOf(CurrencyCode.AFN to "AFN", CurrencyCode.USD to "USD"),
                        selected = pref,
                        onSelect = { pref = it },
                    )
                    MinePrimaryButton(
                        text = s.save,
                        enabled = name.isNotBlank(),
                        onClick = {
                            onAddCustomer(name, type, phone, limit.toDoubleOrNull() ?: 0.0, pref)
                            showSheet = false
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            } else {
                var cust by remember { mutableStateOf(state.erp.customers.firstOrNull()?.companyName ?: "") }
                var grade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
                var mt by remember { mutableStateOf("500") }
                var tierPrice by remember { mutableStateOf("6400") }
                var until by remember { mutableStateOf("2027-12-31") }
                Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Create tonnage contract", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    MineTextField(cust, { cust = it }, "Customer name")
                    MineFilterRow(
                        items = SaltGrade.entries.map { it to Localization.saltGradeLabel(it, state.lang) },
                        selected = grade,
                        onSelect = { grade = it },
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MineTextField(mt, { mt = it }, "Contracted MT", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                        MineTextField(tierPrice, { tierPrice = it }, "Tier AFN/MT", keyboardType = KeyboardType.Number, modifier = Modifier.weight(1f))
                    }
                    MineTextField(until, { until = it }, "Valid until (YYYY-MM-DD)")
                    MinePrimaryButton(
                        text = s.save,
                        enabled = cust.isNotBlank() && (mt.toDoubleOrNull() ?: 0.0) > 0,
                        onClick = {
                            onAddContract(cust, grade, mt.toDoubleOrNull() ?: 0.0, tierPrice.toDoubleOrNull() ?: 0.0, until)
                            showSheet = false
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountingGlScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onPostJournal: (String, String, String, Double) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var tab by remember { mutableStateOf("GL") }
    var showAdd by remember { mutableStateOf(false) }

    val totalDebits = state.erp.glAccounts.sumOf { it.debitAfn }
    val totalCredits = state.erp.glAccounts.sumOf { it.creditAfn }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modAccounting,
            subtitle = "Double-entry General Ledger & Journals",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        "Accounts" to "${state.erp.glAccounts.size}",
                        "Total Dr" to Localization.formatMoney(totalDebits, state.currency, state.erp.usdToAfn),
                        "Total Cr" to Localization.formatMoney(totalCredits, state.currency, state.erp.usdToAfn),
                    ),
                )
            }
            item {
                MineSegmentedTabs(
                    items = listOf("GL" to s.chartOfAccountsTab, "JRN" to s.journalsTab),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }
            if (tab == "GL") {
                if (state.erp.glAccounts.isEmpty()) {
                    item { MineEmptyState("No GL accounts", "Sync chart of accounts from server.", icon = Icons.Rounded.AccountBalance) }
                } else {
                    items(state.erp.glAccounts, key = { it.code }) { acc ->
                        val net = acc.debitAfn - acc.creditAfn
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    MineCodeTag(acc.code)
                                    MineStatusBadge(acc.accountType, StatusTone.NEUTRAL)
                                }
                                Text(Localization.formatMoney(kotlin.math.abs(net), state.currency, state.erp.usdToAfn), style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(acc.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Text(
                                "Dr ${Localization.formatMoney(acc.debitAfn, state.currency, state.erp.usdToAfn)} · Cr ${Localization.formatMoney(acc.creditAfn, state.currency, state.erp.usdToAfn)}",
                                style = MonoMetaStyle,
                                color = c.textMuted,
                            )
                        }
                    }
                }
            } else {
                if (state.erp.journals.isEmpty()) {
                    item { MineEmptyState("No journal entries", "Tap + to post a balanced Dr/Cr journal entry.", icon = Icons.Rounded.MenuBook) }
                } else {
                    items(state.erp.journals, key = { it.entryNumber }) { j ->
                        MineCard(contentPadding = PaddingValues(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(j.entryNumber)
                                Text(j.entryDate, style = MonoMetaStyle, color = c.textMuted)
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(j.memo, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Spacer(Modifier.height(4.dp))
                            Text(
                                "Dr ${j.debitAccountCode} / Cr ${j.creditAccountCode} · ${Localization.formatMoney(j.amountAfn, state.currency, state.erp.usdToAfn)}",
                                style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                                color = c.positive,
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAdd && state.erp.glAccounts.size >= 2) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var memo by remember { mutableStateOf("") }
            var dr by remember { mutableStateOf(state.erp.glAccounts.first().code) }
            var cr by remember { mutableStateOf(state.erp.glAccounts.last().code) }
            var amt by remember { mutableStateOf("") }
            val amtVal = amt.toDoubleOrNull() ?: 0.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Post double-entry journal", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(memo, { memo = it }, "Memo / description")
                MineFilterRow(
                    items = state.erp.glAccounts.map { it.code to "Dr ${it.code}" },
                    selected = dr,
                    onSelect = { dr = it },
                )
                MineFilterRow(
                    items = state.erp.glAccounts.map { it.code to "Cr ${it.code}" },
                    selected = cr,
                    onSelect = { cr = it },
                )
                if (dr == cr) {
                    MineAlertBanner("Debit and credit accounts must be different.", StatusTone.WARNING)
                }
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MinePrimaryButton(
                    text = s.save,
                    enabled = memo.isNotBlank() && dr != cr && amtVal > 0,
                    onClick = {
                        onPostJournal(memo, dr, cr, amtVal)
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
fun MineExpensesScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAddExpense: (String, String, String, Double, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showAdd by remember { mutableStateOf(false) }

    val totalExp = state.erp.mineExpenses.sumOf { it.amountAfn }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modExpenses,
            subtitle = "Field diesel, rations, blasting & camp expenses",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.modExpenses to "${state.erp.mineExpenses.size}",
                        s.totalSpentLabel to Localization.formatMoney(totalExp, state.currency, state.erp.usdToAfn),
                    ),
                )
            }
            if (state.erp.mineExpenses.isEmpty()) {
                item { MineEmptyState("No field expenses", "Tap + to log site diesel, camp catering, or blasting vouchers.", icon = Icons.Rounded.Payments) }
            } else {
                items(state.erp.mineExpenses, key = { it.expenseCode }) { exp ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                MineCodeTag(exp.expenseCode)
                                MineStatusBadge(exp.category, StatusTone.NEUTRAL)
                            }
                            Text(Localization.formatMoney(exp.amountAfn, state.currency, state.erp.usdToAfn), style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.negative)
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(exp.description, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${exp.payee} · Ref ${exp.receiptRef} · ${exp.recordedAt}", style = MonoMetaStyle, color = c.textMuted)
                    }
                }
            }
        }
    }

    if (showAdd) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var cat by remember { mutableStateOf("Diesel & Lubricants") }
            var desc by remember { mutableStateOf("") }
            var payee by remember { mutableStateOf("") }
            var amt by remember { mutableStateOf("") }
            var ref by remember { mutableStateOf("") }
            val amtVal = amt.toDoubleOrNull() ?: 0.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Record mine expense", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineFilterRow(
                    items = listOf("Diesel & Lubricants" to "Diesel", "Site Catering" to "Catering", "Spare Parts" to "Parts", "Blasting" to "Blasting"),
                    selected = cat,
                    onSelect = { cat = it },
                )
                MineTextField(desc, { desc = it }, "Description")
                MineTextField(payee, { payee = it }, "Payee / Vendor")
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MineTextField(ref, { ref = it }, "Receipt ref")
                MinePrimaryButton(
                    text = s.save,
                    enabled = desc.isNotBlank() && amtVal > 0,
                    onClick = {
                        onAddExpense(cat, desc, payee, amtVal, ref)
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
fun SupplierBillsScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onAddBill: (String, String, Double, String) -> Unit,
    onPayBill: (String, String) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showAdd by remember { mutableStateOf(false) }

    val unpaidTotal = state.erp.supplierBills.filter { it.status != "PAID" }.sumOf { it.amountAfn }
    val unpaidCount = state.erp.supplierBills.count { it.status != "PAID" }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modSuppliers,
            subtitle = "Vendor payables & settlement tracking",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.modSuppliers to "${state.erp.supplierBills.size}",
                        s.unpaid to "$unpaidCount",
                        s.payableLabel to Localization.formatMoney(unpaidTotal, state.currency, state.erp.usdToAfn),
                    ),
                )
            }
            if (state.erp.supplierBills.isEmpty()) {
                item { MineEmptyState("No supplier bills", "Tap + to register vendor invoices.", icon = Icons.Rounded.Description) }
            } else {
                items(state.erp.supplierBills, key = { it.billNumber }) { bill ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            MineCodeTag(bill.billNumber)
                            MineStatusBadge(Localization.statusLabel(bill.status, state.lang), if (bill.status == "PAID") StatusTone.POSITIVE else StatusTone.WARNING)
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(bill.supplierName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${bill.category} · Due ${bill.dueDate}", style = MonoMetaStyle, color = c.textMuted)
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(Localization.formatMoney(bill.amountAfn, state.currency, state.erp.usdToAfn), style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
                            if (bill.status != "PAID" && state.permissions.canManageFinance) {
                                MinePrimaryButton(s.payBillAction, onClick = { onPayBill(bill.billNumber, "MOBILE-SETTLED") })
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAdd) {
        ModalBottomSheet(onDismissRequest = { showAdd = false }, containerColor = c.bgCard) {
            var supplier by remember { mutableStateOf("") }
            var cat by remember { mutableStateOf("Fleet Spare Parts") }
            var amt by remember { mutableStateOf("") }
            var due by remember { mutableStateOf("2026-12-30") }
            val amtVal = amt.toDoubleOrNull() ?: 0.0
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Add supplier bill", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(supplier, { supplier = it }, "Supplier name")
                MineTextField(cat, { cat = it }, "Category")
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MineTextField(due, { due = it }, "Due date (YYYY-MM-DD)")
                MinePrimaryButton(
                    text = s.save,
                    enabled = supplier.isNotBlank() && amtVal > 0,
                    onClick = {
                        onAddBill(supplier, cat, amtVal, due)
                        showAdd = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
fun GovernmentObligationsScreen(
    state: ErpUiState,
    onBack: () -> Unit,
    onPayObligation: (String, Double) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val totalBudget = state.erp.governmentObligations.sumOf { it.budgetOrDueAfn }
    val totalSpent = state.erp.governmentObligations.sumOf { it.paidOrSpentAfn }

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modObligations,
            subtitle = "MoMP concession rent & community CSR projects",
            onBack = onBack,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                MineSummaryStrip(
                    items = listOf(
                        s.modObligations to "${state.erp.governmentObligations.size}",
                        s.disbursedLabel to Localization.formatMoney(totalSpent, state.currency, state.erp.usdToAfn),
                        s.committedLabel to Localization.formatMoney(totalBudget, state.currency, state.erp.usdToAfn),
                    ),
                )
            }
            if (state.erp.governmentObligations.isEmpty()) {
                item { MineEmptyState("No MoMP obligations", "Concession rent and CSR commitments will appear here.", icon = Icons.Rounded.Gavel) }
            } else {
                items(state.erp.governmentObligations, key = { it.obligationCode }) { ob ->
                    val pct = (ob.paidOrSpentAfn / ob.budgetOrDueAfn.coerceAtLeast(1.0)).toFloat()
                    val remaining = (ob.budgetOrDueAfn - ob.paidOrSpentAfn).coerceAtLeast(0.0)
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            MineCodeTag(ob.obligationCode)
                            MineStatusBadge(
                                Localization.statusLabel(ob.status, state.lang),
                                if (ob.status == "COMPLETED") StatusTone.POSITIVE else StatusTone.WARNING,
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(ob.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${ob.ministryOrAgency} · Ref ${ob.referenceDoc}", style = MonoMetaStyle, color = c.textMuted)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Spent: ${Localization.formatMoney(ob.paidOrSpentAfn, state.currency, state.erp.usdToAfn)}", style = MonoMetaStyle, color = c.textSecondary)
                            Text("Budget: ${Localization.formatMoney(ob.budgetOrDueAfn, state.currency, state.erp.usdToAfn)}", style = MonoDataStyle, color = c.textPrimary)
                        }
                        Spacer(Modifier.height(6.dp))
                        MineProgressBar(progress = pct, color = if (pct >= 1f) c.positive else c.accent)
                        if (remaining > 0 && state.permissions.canManageFinance) {
                            Spacer(Modifier.height(10.dp))
                            MineSecondaryButton(
                                text = "Record +100,000 AFN milestone",
                                onClick = { onPayObligation(ob.obligationCode, minOf(100000.0, remaining)) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }
        }
    }
}
