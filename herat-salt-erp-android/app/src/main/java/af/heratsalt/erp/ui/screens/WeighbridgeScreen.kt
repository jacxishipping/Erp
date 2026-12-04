package af.heratsalt.erp.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import af.heratsalt.erp.domain.PricingEngine
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.KpiValueStyle
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import af.heratsalt.erp.util.QrCodeUtil
import af.heratsalt.erp.util.WaybillPdfExporter
import af.heratsalt.erp.viewmodel.ErpUiState
import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import java.util.concurrent.Executors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WeighbridgeScreen(
    state: ErpUiState,
    openWizardTrigger: Int,
    onIssueTicket: (
        TicketDirection, String, String, String, String, String, String?, String?,
        SaltGrade, DestinationType, String, Double, Double, Double,
    ) -> WeighbridgeTicket?,
    onRequestVoid: (String, String) -> Unit,
    onApproveVoid: (String) -> Unit,
    onOpenQrScanner: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current

    var query by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf<String>("ALL") }
    var showWizard by remember { mutableStateOf(false) }
    var selectedTicket by remember { mutableStateOf<WeighbridgeTicket?>(null) }

    LaunchedEffect(openWizardTrigger) {
        if (openWizardTrigger > 0 && state.permissions.canCreateWeighbridge) {
            showWizard = true
        }
    }

    val filtered = remember(state.erp.weighbridgeTickets, query, statusFilter) {
        state.erp.weighbridgeTickets.filter { t ->
            val matchStatus = statusFilter == "ALL" || t.status.name == statusFilter
            val matchQuery = query.isBlank() ||
                t.ticketNumber.contains(query, true) ||
                t.truckPlate.contains(query, true) ||
                t.driverName.contains(query, true) ||
                t.counterpartyName.contains(query, true)
            matchStatus && matchQuery
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(c.bgMain)) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 92.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MineSearchBar(
                        query = query,
                        onQueryChange = { query = it },
                        placeholder = s.search,
                        modifier = Modifier.weight(1f),
                    )
                    FilledTonalIconButton(
                        onClick = onOpenQrScanner,
                        colors = IconButtonDefaults.filledTonalIconButtonColors(
                            containerColor = c.accentSubtle,
                            contentColor = c.accent,
                        ),
                        modifier = Modifier.size(52.dp),
                    ) {
                        Icon(Icons.Rounded.QrCodeScanner, contentDescription = s.scanQr)
                    }
                }
            }

            item {
                MineFilterRow(
                    items = listOf(
                        "ALL" to "${s.all} (${state.erp.weighbridgeTickets.size})",
                        "ACTIVE" to s.active,
                        "VOID_PENDING" to s.pending,
                        "VOIDED" to s.voided,
                    ),
                    selected = statusFilter,
                    onSelect = { statusFilter = it },
                )
            }

            if (filtered.isEmpty()) {
                item {
                    MineEmptyState(
                        title = "No weighbridge tickets",
                        subtitle = "Issue a new Kanta waybill or clear your filter.",
                        actionLabel = if (state.permissions.canCreateWeighbridge) s.newTicket else null,
                        onAction = { showWizard = true },
                    )
                }
            } else {
                items(filtered, key = { it.id }) { ticket ->
                    TicketCard(
                        ticket = ticket,
                        state = state,
                        onClick = { selectedTicket = ticket },
                    )
                }
            }
        }

        if (state.permissions.canCreateWeighbridge) {
            ExtendedFloatingActionButton(
                onClick = { showWizard = true },
                containerColor = c.accent,
                contentColor = c.accentOn,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(16.dp),
                icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
                text = { Text(s.newTicket, style = MaterialTheme.typography.labelLarge) },
            )
        }
    }

    // Guided 3-Step Weighbridge Ticket Wizard Bottom Sheet
    if (showWizard) {
        ModalBottomSheet(
            onDismissRequest = { showWizard = false },
            containerColor = c.bgCard,
            contentColor = c.textPrimary,
        ) {
            GuidedWeighbridgeWizard(
                state = state,
                onDismiss = { showWizard = false },
                onSubmit = { dir, plate, driver, tazkira, party, pay, hawala, zone, grade, dest, detail, gross, tare, price ->
                    val created = onIssueTicket(
                        dir, plate, driver, tazkira, party, pay, hawala, zone, grade, dest, detail, gross, tare, price,
                    )
                    if (created != null) {
                        showWizard = false
                        selectedTicket = created
                    }
                },
            )
        }
    }

    // Ticket Detail, QR Code, Void Approval & PDF/WhatsApp Receipt Sheet
    selectedTicket?.let { ticket ->
        val fresh = state.erp.weighbridgeTickets.firstOrNull { it.id == ticket.id } ?: ticket
        ModalBottomSheet(
            onDismissRequest = { selectedTicket = null },
            containerColor = c.bgCard,
            contentColor = c.textPrimary,
        ) {
            TicketDetailSheet(
                ticket = fresh,
                state = state,
                onSharePdf = { preferWhatsApp ->
                    val pdf = WaybillPdfExporter.generateWaybillPdf(context, fresh, state.erp.appSettings, state.lang)
                    val summary = "Herat Salt Waybill ${fresh.ticketNumber} · ${fresh.truckPlate} · ${Localization.formatMt(fresh.netWeightMt)}"
                    WaybillPdfExporter.shareFile(context, pdf, "application/pdf", summary, preferWhatsApp)
                },
                onRequestVoid = { reason -> onRequestVoid(fresh.id, reason) },
                onApproveVoid = { onApproveVoid(fresh.id) },
            )
        }
    }
}

@Composable
private fun TicketCard(
    ticket: WeighbridgeTicket,
    state: ErpUiState,
    onClick: () -> Unit,
) {
    val c = LocalMineColors.current
    val tone = when (ticket.status) {
        TicketStatus.ACTIVE -> StatusTone.POSITIVE
        TicketStatus.VOID_PENDING -> StatusTone.WARNING
        TicketStatus.VOIDED -> StatusTone.NEGATIVE
    }
    MineCard(onClick = onClick, contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(ticket.ticketNumber, style = MonoDataStyle, color = c.accent)
                if (ticket.syncState == SyncState.PENDING_SYNC) {
                    MineStatusBadge("Offline", StatusTone.WARNING)
                }
            }
            MineStatusBadge(ticket.status.name.replace('_', ' '), tone)
        }

        Spacer(Modifier.height(8.dp))
        Text(
            ticket.counterpartyName,
            style = MaterialTheme.typography.titleSmall,
            color = c.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            "${ticket.truckPlate} · ${ticket.driverName} · ${Localization.saltGradeLabel(ticket.saltGrade, state.lang)}",
            style = MaterialTheme.typography.bodySmall,
            color = c.textSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )

        Spacer(Modifier.height(10.dp))
        HorizontalDivider(color = c.borderHair)
        Spacer(Modifier.height(10.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("Net weight", style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                Text(
                    "${Localization.formatMt(ticket.netWeightMt)} (${Localization.formatKg(ticket.netWeightKg)})",
                    style = MonoDataStyle,
                    color = c.textPrimary,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(Localization.destinationLabel(ticket.destinationType, state.lang), style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                Text(
                    Localization.formatMoney(ticket.totalValueAfn, state.currency, ticket.lockedUsdToAfn),
                    style = MonoDataStyle,
                    color = c.accent,
                )
            }
        }
    }
}

@Composable
private fun GuidedWeighbridgeWizard(
    state: ErpUiState,
    onDismiss: () -> Unit,
    onSubmit: (
        TicketDirection, String, String, String, String, String, String?, String?,
        SaltGrade, DestinationType, String, Double, Double, Double,
    ) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)

    var step by remember { mutableIntStateOf(1) }
    var direction by remember { mutableStateOf(TicketDirection.OUTBOUND_DISPATCH) }
    var truckPlate by remember { mutableStateOf("") }
    var driverName by remember { mutableStateOf("") }
    var driverTazkira by remember { mutableStateOf("") }
    var counterparty by remember { mutableStateOf(state.erp.customers.firstOrNull()?.companyName ?: "") }
    var paymentMethod by remember { mutableStateOf("CASH") }
    var hawalaRef by remember { mutableStateOf("") }
    var zoneCode by remember { mutableStateOf(state.erp.zones.firstOrNull()?.code ?: "GHR-PIT-01") }
    var saltGrade by remember { mutableStateOf(SaltGrade.REFINED_IODIZED_25KG) }
    var destination by remember { mutableStateOf(DestinationType.HERAT_LOCAL) }
    var destinationDetail by remember { mutableStateOf("") }
    var grossKgText by remember { mutableStateOf("38500") }
    var tareKgText by remember { mutableStateOf("13500") }

    val grossKg = grossKgText.toDoubleOrNull() ?: 0.0
    val tareKg = tareKgText.toDoubleOrNull() ?: 0.0
    val netKg = (grossKg - tareKg).coerceAtLeast(0.0)
    val netMt = netKg / 1000.0

    val quote = PricingEngine.calculateSaltPriceQuote(
        customerName = counterparty,
        saltGrade = saltGrade,
        destination = destination,
        quantityMt = netMt.coerceAtLeast(1.0),
        targetMarginPct = state.erp.appSettings.defaultMarginPct,
        usdToAfn = state.erp.usdToAfn,
        contracts = state.erp.contracts,
        royaltyRateAfnPerMt = state.erp.appSettings.mompRoyaltyRateAfnPerMt,
    )

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 8.dp)
            .navigationBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(s.ticketWizardTitle, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
        val stepTitle = when (step) {
            1 -> s.stepTruckParty
            2 -> s.stepGradePricing
            else -> s.stepWeightsConfirm
        }
        Text(stepTitle, style = MaterialTheme.typography.labelMedium, color = c.accent)
        MineProgressBar(progress = step / 3f)

        Spacer(Modifier.height(4.dp))

        when (step) {
            1 -> {
                MineSegmentedTabs(
                    items = listOf(
                        TicketDirection.OUTBOUND_DISPATCH to "Outbound Sale",
                        TicketDirection.INBOUND_SUPPLY to "Inbound Haul",
                    ),
                    selected = direction,
                    onSelect = { direction = it },
                )
                MineTextField(truckPlate, { truckPlate = it }, s.truckPlate, placeholder = "HRT-48291")
                MineTextField(driverName, { driverName = it }, s.driverName, placeholder = "Mohammad Naser")
                MineTextField(driverTazkira, { driverTazkira = it }, s.driverTazkira, placeholder = "1398-0402-88412")
                MineTextField(counterparty, { counterparty = it }, s.counterparty, placeholder = "Buyer / Wholesaler")
                MineFilterRow(
                    items = listOf("CASH" to "Cash", "HAWALA" to "Hawala", "BANK_TRANSFER" to "Bank"),
                    selected = paymentMethod,
                    onSelect = { paymentMethod = it },
                )
                if (paymentMethod == "HAWALA") {
                    MineTextField(hawalaRef, { hawalaRef = it }, "Saraf & Hawala code", placeholder = "Saraf Aria #HW-9921")
                }
            }
            2 -> {
                Text("Salt grade", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SaltGrade.entries.forEach { g ->
                        val active = g == saltGrade
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) c.accentSubtle else c.bgInput)
                                .border(1.dp, if (active) c.accent else c.borderHair, RoundedCornerShape(10.dp))
                                .clickable { saltGrade = g }
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                Localization.saltGradeLabel(g, state.lang),
                                style = MaterialTheme.typography.bodyMedium,
                                color = if (active) c.accent else c.textPrimary,
                            )
                            Text(
                                "${PricingEngine.gradeCostProfiles.getValue(g).standardListPriceAfn.toInt()} AFN/MT",
                                style = MonoMetaStyle,
                                color = c.textSecondary,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text("Destination corridor", style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                MineFilterRow(
                    items = DestinationType.entries.map { it to Localization.destinationLabel(it, state.lang) },
                    selected = destination,
                    onSelect = { destination = it },
                )
                MineTextField(destinationDetail, { destinationDetail = it }, "Border / depot detail", placeholder = "Islam Qala Gate -> Mashhad")
                MineFilterRow(
                    items = state.erp.zones.map { it.code to it.code },
                    selected = zoneCode,
                    onSelect = { zoneCode = it },
                )
            }
            3 -> {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(
                        value = grossKgText,
                        onValueChange = { grossKgText = it },
                        label = s.grossWeightKg,
                        keyboardType = KeyboardType.Number,
                        modifier = Modifier.weight(1f),
                    )
                    MineTextField(
                        value = tareKgText,
                        onValueChange = { tareKgText = it },
                        label = s.tareWeightKg,
                        keyboardType = KeyboardType.Number,
                        modifier = Modifier.weight(1f),
                    )
                }

                // Live Terminal Calculation Box
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(c.bgTerminal)
                        .border(1.dp, c.borderHair, RoundedCornerShape(12.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(s.netWeight, style = MaterialTheme.typography.labelSmall, color = c.textMuted)
                    Text(
                        "${Localization.formatMt(netMt)}  (${Localization.formatKg(netKg)})",
                        style = KpiValueStyle,
                        color = if (netKg > 0) c.accent else c.negative,
                    )
                    HorizontalDivider(color = c.borderHair, modifier = Modifier.padding(vertical = 6.dp))
                    Text("Pricing: ${quote.pricingSource}", style = MonoMetaStyle, color = c.textSecondary)
                    Text(
                        "Unit: ${Localization.formatMoney(quote.finalUnitPriceAfn, state.currency, state.erp.usdToAfn)} / MT",
                        style = MonoDataStyle,
                        color = c.textPrimary,
                    )
                    Text(
                        "Total: ${Localization.formatMoney(quote.finalUnitPriceAfn * netMt, state.currency, state.erp.usdToAfn)}",
                        style = MonoDataStyle,
                        color = c.positive,
                    )
                }
            }
        }

        Spacer(Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            MineSecondaryButton(
                text = if (step == 1) s.cancel else s.back,
                onClick = { if (step == 1) onDismiss() else step -= 1 },
                modifier = Modifier.weight(1f),
            )
            if (step < 3) {
                MinePrimaryButton(
                    text = s.next,
                    onClick = { step += 1 },
                    enabled = step != 1 || (truckPlate.isNotBlank() && driverName.isNotBlank()),
                    modifier = Modifier.weight(1f),
                )
            } else {
                MinePrimaryButton(
                    text = s.issueTicket,
                    onClick = {
                        onSubmit(
                            direction, truckPlate, driverName, driverTazkira, counterparty,
                            paymentMethod, hawalaRef, zoneCode, saltGrade, destination,
                            destinationDetail, grossKg, tareKg, quote.finalUnitPriceAfn,
                        )
                    },
                    enabled = netKg > 0 && truckPlate.isNotBlank() && driverName.isNotBlank(),
                    icon = Icons.Rounded.Verified,
                    modifier = Modifier.weight(1f),
                )
            }
        }
        Spacer(Modifier.height(14.dp))
    }
}

@Composable
private fun TicketDetailSheet(
    ticket: WeighbridgeTicket,
    state: ErpUiState,
    onSharePdf: (Boolean) -> Unit,
    onRequestVoid: (String) -> Unit,
    onApproveVoid: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var showVoidInput by remember { mutableStateOf(false) }
    var voidReason by remember { mutableStateOf("") }

    val qrBitmap = remember(ticket.id, ticket.qrPayloadHash) {
        val payload = QrCodeUtil.buildQrPayload(
            ticket.ticketNumber,
            ticket.truckPlate,
            ticket.netWeightKg,
            ticket.qrPayloadHash,
        )
        QrCodeUtil.generateQrBitmap(payload, 360)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 8.dp)
            .navigationBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(ticket.ticketNumber, style = KpiValueStyle, color = c.accent)
                Text("${ticket.truckPlate} · ${ticket.driverName}", style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
            MineStatusBadge(
                ticket.status.name.replace('_', ' '),
                when (ticket.status) {
                    TicketStatus.ACTIVE -> StatusTone.POSITIVE
                    TicketStatus.VOID_PENDING -> StatusTone.WARNING
                    TicketStatus.VOIDED -> StatusTone.NEGATIVE
                },
            )
        }

        // Scannable Waybill QR Card
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(Color.White)
                .padding(16.dp),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Image(
                    bitmap = qrBitmap.asImageBitmap(),
                    contentDescription = "Waybill QR",
                    modifier = Modifier.size(180.dp),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    "SHA-256: ${ticket.qrPayloadHash}",
                    style = MonoMetaStyle,
                    color = Color(0xFF1C1914),
                )
            }
        }

        // Summary Specs
        MineCard(contentPadding = PaddingValues(14.dp)) {
            DetailSpecRow("Buyer", ticket.counterpartyName)
            DetailSpecRow("Salt grade", Localization.saltGradeLabel(ticket.saltGrade, state.lang))
            DetailSpecRow("Destination", "${Localization.destinationLabel(ticket.destinationType, state.lang)} (${ticket.destinationDetail})")
            DetailSpecRow("Gross / Tare", "${Localization.formatKg(ticket.grossWeightKg)} / ${Localization.formatKg(ticket.tareWeightKg)}")
            DetailSpecRow("Net weight", "${Localization.formatMt(ticket.netWeightMt)} (${Localization.formatKg(ticket.netWeightKg)})")
            DetailSpecRow("Total value", Localization.formatMoney(ticket.totalValueAfn, state.currency, ticket.lockedUsdToAfn))
            DetailSpecRow("Payment", "${ticket.paymentMethod ?: "CASH"} ${ticket.hawalaRef ?: ""}".trim())
            DetailSpecRow("Operator", ticket.operatorName)
            if (!ticket.voidReason.isNullOrBlank()) {
                DetailSpecRow("Void reason", ticket.voidReason)
            }
        }

        // PDF & WhatsApp Share Row
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            MinePrimaryButton(
                text = s.shareWhatsApp,
                onClick = { onSharePdf(true) },
                icon = Icons.Rounded.Share,
                modifier = Modifier.weight(1f),
            )
            MineSecondaryButton(
                text = s.sharePdf,
                onClick = { onSharePdf(false) },
                icon = Icons.Rounded.PictureAsPdf,
                modifier = Modifier.weight(1f),
            )
        }

        // Anti-fraud Void Workflow
        if (ticket.status == TicketStatus.ACTIVE && state.permissions.canRequestVoidTicket) {
            if (!showVoidInput) {
                MineDangerButton(
                    text = s.requestVoid,
                    onClick = { showVoidInput = true },
                    icon = Icons.Rounded.Block,
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                MineTextField(voidReason, { voidReason = it }, s.voidReason, placeholder = "Explain scale error or buyer cancel")
                MineDangerButton(
                    text = "${s.confirm} ${s.requestVoid}",
                    onClick = {
                        onRequestVoid(voidReason)
                        showVoidInput = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        if (ticket.status == TicketStatus.VOID_PENDING && state.permissions.canApproveVoidTicket) {
            MineDangerButton(
                text = s.approveVoid,
                onClick = onApproveVoid,
                icon = Icons.Rounded.Gavel,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        Spacer(Modifier.height(14.dp))
    }
}

@Composable
private fun DetailSpecRow(label: String, value: String) {
    val c = LocalMineColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = c.textMuted)
        Spacer(Modifier.width(12.dp))
        Text(value, style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
    }
}

/**
 * Full-screen CameraX + ZXing QR Scanner for instant waybill authenticity verification at mine gates.
 */
@Composable
fun QrWaybillScannerScreen(
    state: ErpUiState,
    onLookupQr: (String) -> WeighbridgeTicket?,
    onClose: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    var hasCamPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        hasCamPermission = it
    }

    var manualInput by remember { mutableStateOf("") }
    var lastScannedRaw by remember { mutableStateOf<String?>(null) }
    var matchedTicket by remember { mutableStateOf<WeighbridgeTicket?>(null) }

    LaunchedEffect(Unit) {
        if (!hasCamPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        ModuleDetailHeader(
            title = s.scanQr,
            subtitle = "Verify waybill authenticity at security gate",
            onBack = onClose,
        )

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(Color.Black),
            contentAlignment = Alignment.Center,
        ) {
            if (hasCamPermission) {
                val analysisExecutor = remember { Executors.newSingleThreadExecutor() }
                DisposableEffect(Unit) {
                    onDispose { analysisExecutor.shutdown() }
                }
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx)
                        val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                        cameraProviderFuture.addListener({
                            val provider = cameraProviderFuture.get()
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            val reader = MultiFormatReader()
                            val analyzer = ImageAnalysis.Builder()
                                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                                .build()
                                .also { analysis ->
                                    analysis.setAnalyzer(analysisExecutor) { proxy ->
                                        try {
                                            val plane = proxy.planes.firstOrNull()
                                            if (plane != null) {
                                                val buffer = plane.buffer
                                                val bytes = ByteArray(buffer.remaining())
                                                buffer.get(bytes)
                                                val source = PlanarYUVLuminanceSource(
                                                    bytes, proxy.width, proxy.height,
                                                    0, 0, proxy.width, proxy.height, false,
                                                )
                                                val result = reader.decodeWithState(BinaryBitmap(HybridBinarizer(source)))
                                                val scannedText = result.text
                                                if (!scannedText.isNullOrBlank()) {
                                                    ContextCompat.getMainExecutor(ctx).execute {
                                                        lastScannedRaw = scannedText
                                                        matchedTicket = onLookupQr(scannedText)
                                                    }
                                                }
                                            }
                                        } catch (_: Exception) {
                                            // No QR found in this frame
                                        } finally {
                                            proxy.close()
                                        }
                                    }
                                }
                            runCatching {
                                provider.unbindAll()
                                provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analyzer)
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize(),
                )
                // Viewfinder framing box
                Box(
                    modifier = Modifier
                        .size(230.dp)
                        .border(2.dp, c.accent, RoundedCornerShape(18.dp)),
                )
            } else {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(24.dp)) {
                    Text("Camera permission needed to scan QR codes", color = Color.White)
                    Spacer(Modifier.height(12.dp))
                    MinePrimaryButton("Grant camera access", onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) })
                }
            }
        }

        // Verification result + manual lookup fallback
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(c.bgCard)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (lastScannedRaw != null) {
                val found = matchedTicket
                if (found != null) {
                    MineStatusBadge(
                        "${s.qrVerified}: ${found.ticketNumber} (${found.status.name})",
                        if (found.status == TicketStatus.ACTIVE) StatusTone.POSITIVE else StatusTone.WARNING,
                    )
                    Text(
                        "${found.truckPlate} · ${found.driverName} · ${Localization.formatMt(found.netWeightMt)} · ${found.counterpartyName}",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textPrimary,
                    )
                } else {
                    MineStatusBadge(s.qrNotFound, StatusTone.NEGATIVE)
                    Text(lastScannedRaw ?: "", style = MonoMetaStyle, color = c.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                MineTextField(
                    value = manualInput,
                    onValueChange = { manualInput = it },
                    label = "Manual ticket / hash check",
                    placeholder = "KNT-2026-001842",
                    modifier = Modifier.weight(1f),
                )
                MinePrimaryButton(
                    text = "Verify",
                    onClick = {
                        lastScannedRaw = manualInput
                        matchedTicket = onLookupQr(manualInput)
                    },
                )
            }
        }
    }
}
