package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
    var showSheet by remember { mutableStateOf(false) }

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
                MineSegmentedTabs(
                    items = listOf("CUSTOMERS" to "Customers", "CONTRACTS" to "Contracts"),
                    selected = tab,
                    onSelect = { tab = it },
                )
            }
            if (tab == "CUSTOMERS") {
                items(state.erp.customers, key = { it.id }) { cust ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(cust.code, style = MonoDataStyle, color = c.accent)
                            MineStatusBadge(cust.customerType.replace('_', ' '), StatusTone.SKY)
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(cust.companyName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${cust.phone} · Preferred ${cust.preferredCurrency.code}", style = MonoMetaStyle, color = c.textMuted)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Credit limit: ${Localization.formatMoney(cust.creditLimitAfn, state.currency, state.erp.usdToAfn)}", style = MonoMetaStyle, color = c.textSecondary)
                            Text("Due: ${Localization.formatMoney(cust.outstandingAfn, state.currency, state.erp.usdToAfn)}", style = MonoDataStyle, color = if (cust.outstandingAfn > 0) c.warning else c.positive)
                        }
                    }
                }
            } else {
                items(state.erp.contracts, key = { it.id }) { ctr ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(ctr.contractCode, style = MonoDataStyle, color = c.accent)
                            MineStatusBadge(ctr.status, StatusTone.POSITIVE)
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(ctr.customerName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("${Localization.saltGradeLabel(ctr.saltGrade, state.lang)} · Valid until ${ctr.validUntil}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Delivered: ${ctr.deliveredMt.toInt()} / ${ctr.contractedMt.toInt()} MT", style = MonoMetaStyle, color = c.textPrimary)
                            Text("${ctr.tierPriceAfnPerMt.toInt()} AFN/MT", style = MonoDataStyle, color = c.accent)
                        }
                        Spacer(Modifier.height(6.dp))
                        MineProgressBar(progress = (ctr.deliveredMt / ctr.contractedMt.coerceAtLeast(1.0)).toFloat())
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
                    MineFilterRow(listOf("WHOLESALER" to "Wholesaler", "EXPORT_BUYER" to "Export", "FOOD_PROCESSOR" to "Processor"), type) { type = it }
                    MineTextField(phone, { phone = it }, "Phone")
                    MineTextField(limit, { limit = it }, "Credit limit (AFN)", keyboardType = KeyboardType.Number)
                    MineSegmentedTabs(listOf(CurrencyCode.AFN to "AFN", CurrencyCode.USD to "USD"), pref) { pref = it }
                    MinePrimaryButton(
                        text = s.save,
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
                    MineFilterRow(SaltGrade.entries.map { it to Localization.saltGradeLabel(it, state.lang) }, grade) { grade = it }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MineTextField(mt, { mt = it }, "Contracted MT", keyboardType = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                        MineTextField(tierPrice, { tierPrice = it }, "Tier AFN/MT", keyboardType = KeyboardType.Number, modifier = Modifier.weight(1f))
                    }
                    MineTextField(until, { until = it }, "Valid until (YYYY-MM-DD)")
                    MinePrimaryButton(
                        text = s.save,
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
                MineSegmentedTabs(listOf("GL" to "Chart of Accounts", "JRN" to "Journals"), tab) { tab = it }
            }
            if (tab == "GL") {
                items(state.erp.glAccounts, key = { it.code }) { acc ->
                    val net = acc.debitAfn - acc.creditAfn
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${acc.code} · ${acc.accountType}", style = MonoDataStyle, color = c.accent)
                            Text(Localization.formatMoney(kotlin.math.abs(net), state.currency, state.erp.usdToAfn), style = MonoDataStyle, color = c.textPrimary)
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(acc.name, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text("Dr ${acc.debitAfn.toLong()} · Cr ${acc.creditAfn.toLong()} AFN", style = MonoMetaStyle, color = c.textMuted)
                    }
                }
            } else {
                items(state.erp.journals, key = { it.entryNumber }) { j ->
                    MineCard(contentPadding = PaddingValues(14.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(j.entryNumber, style = MonoDataStyle, color = c.accent)
                            Text(j.entryDate, style = MonoMetaStyle, color = c.textMuted)
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(j.memo, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                        Text(
                            "Dr ${j.debitAccountCode} / Cr ${j.creditAccountCode} · ${Localization.formatMoney(j.amountAfn, state.currency, state.erp.usdToAfn)}",
                            style = MonoDataStyle,
                            color = c.positive,
                        )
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
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Post double-entry journal", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(memo, { memo = it }, "Memo / description")
                MineFilterRow(state.erp.glAccounts.map { it.code to "Dr ${it.code}" }, dr) { dr = it }
                MineFilterRow(state.erp.glAccounts.map { it.code to "Cr ${it.code}" }, cr) { cr = it }
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MinePrimaryButton(
                    text = s.save,
                    onClick = {
                        onPostJournal(memo, dr, cr, amt.toDoubleOrNull() ?: 0.0)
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

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modExpenses,
            subtitle = "Field diesel, rations, blasting & camp expenses",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(state.erp.mineExpenses, key = { it.expenseCode }) { exp ->
                MineCard(contentPadding = PaddingValues(14.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("${exp.expenseCode} · ${exp.category}", style = MonoDataStyle, color = c.accent)
                        Text(Localization.formatMoney(exp.amountAfn, state.currency, state.erp.usdToAfn), style = MonoDataStyle, color = c.negative)
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(exp.description, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Text("${exp.payee} · Ref ${exp.receiptRef} · ${exp.recordedAt}", style = MonoMetaStyle, color = c.textMuted)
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
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Record mine expense", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineFilterRow(listOf("Diesel & Lubricants" to "Diesel", "Site Catering" to "Catering", "Spare Parts" to "Parts", "Blasting" to "Blasting"), cat) { cat = it }
                MineTextField(desc, { desc = it }, "Description")
                MineTextField(payee, { payee = it }, "Payee / Vendor")
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MineTextField(ref, { ref = it }, "Receipt ref")
                MinePrimaryButton(
                    text = s.save,
                    onClick = {
                        onAddExpense(cat, desc, payee, amt.toDoubleOrNull() ?: 0.0, ref)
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

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modSuppliers,
            subtitle = "Vendor payables & settlement tracking",
            onBack = onBack,
            actionIcon = Icons.Rounded.Add,
            onAction = if (state.permissions.canManageFinance) ({ showAdd = true }) else null,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(state.erp.supplierBills, key = { it.billNumber }) { bill ->
                MineCard(contentPadding = PaddingValues(14.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(bill.billNumber, style = MonoDataStyle, color = c.accent)
                        MineStatusBadge(bill.status, if (bill.status == "PAID") StatusTone.POSITIVE else StatusTone.WARNING)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(bill.supplierName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Text("${bill.category} · Due ${bill.dueDate}", style = MonoMetaStyle, color = c.textMuted)
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(Localization.formatMoney(bill.amountAfn, state.currency, state.erp.usdToAfn), style = MonoDataStyle, color = c.textPrimary)
                        if (bill.status != "PAID" && state.permissions.canManageFinance) {
                            MinePrimaryButton("Pay bill", onClick = { onPayBill(bill.billNumber, "MOBILE-SETTLED") })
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
            Column(Modifier.fillMaxWidth().padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Add supplier bill", style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineTextField(supplier, { supplier = it }, "Supplier name")
                MineTextField(cat, { cat = it }, "Category")
                MineTextField(amt, { amt = it }, "Amount (AFN)", keyboardType = KeyboardType.Number)
                MineTextField(due, { due = it }, "Due date (YYYY-MM-DD)")
                MinePrimaryButton(
                    text = s.save,
                    onClick = {
                        onAddBill(supplier, cat, amt.toDoubleOrNull() ?: 0.0, due)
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

    Column(Modifier.fillMaxSize().background(c.bgMain)) {
        ModuleDetailHeader(
            title = s.modObligations,
            subtitle = "MoMP concession rent & community CSR projects",
            onBack = onBack,
        )
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(state.erp.governmentObligations, key = { it.obligationCode }) { ob ->
                val pct = (ob.paidOrSpentAfn / ob.budgetOrDueAfn.coerceAtLeast(1.0)).toFloat()
                val remaining = (ob.budgetOrDueAfn - ob.paidOrSpentAfn).coerceAtLeast(0.0)
                MineCard(contentPadding = PaddingValues(14.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(ob.obligationCode, style = MonoDataStyle, color = c.accent)
                        MineStatusBadge(
                            ob.status.replace('_', ' '),
                            if (ob.status == "COMPLETED") StatusTone.POSITIVE else StatusTone.WARNING,
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(ob.title, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                    Text("${ob.ministryOrAgency} · Ref ${ob.referenceDoc}", style = MonoMetaStyle, color = c.textMuted)
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Spent: ${Localization.formatMoney(ob.paidOrSpentAfn, state.currency, state.erp.usdToAfn)}", style = MonoMetaStyle, color = c.textSecondary)
                        Text("Budget: ${Localization.formatMoney(ob.budgetOrDueAfn, state.currency, state.erp.usdToAfn)}", style = MonoDataStyle, color = c.textPrimary)
                    }
                    Spacer(Modifier.height(6.dp))
                    MineProgressBar(progress = pct)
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
