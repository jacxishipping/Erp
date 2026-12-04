package af.heratsalt.erp.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import af.heratsalt.erp.data.ErpRepository
import af.heratsalt.erp.data.QuarryRepository
import af.heratsalt.erp.data.sync.SyncWorker
import af.heratsalt.erp.domain.Rbac
import af.heratsalt.erp.domain.RolePermissions
import af.heratsalt.erp.model.*
import af.heratsalt.erp.util.QrCodeUtil
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

data class ErpUiState(
    val isLoading: Boolean = true,
    val session: OperatorSession? = null,
    val isLockedByPin: Boolean = false,
    val hasPinConfigured: Boolean = false,
    val biometricEnabled: Boolean = false,
    val serverUrl: String = "",
    val lang: LangCode = LangCode.EN,
    val darkTheme: Boolean = true,
    val currency: CurrencyCode = CurrencyCode.AFN,
    val simulateOffline: Boolean = false,
    val isSyncing: Boolean = false,
    val pendingSyncCount: Int = 0,
    val authBusy: Boolean = false,
    val authError: String? = null,
    val snackbarMessage: String? = null,
    val erp: ErpServerState = ErpServerState(),
) {
    val permissions: RolePermissions
        get() = Rbac.permissions(session?.role ?: UserRole.WEIGHBRIDGE_CLERK)
}

class ErpViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = ErpRepository(application)
    private val quarryRepository = QuarryRepository(repository)
    private val _uiState = MutableStateFlow(ErpUiState())
    val uiState: StateFlow<ErpUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            val savedState = repository.loadState()
            val pending = repository.pendingCount()
            val savedSession = repository.vault.getSession()
            val hasPin = repository.vault.hasPinConfigured()
            val bioEnabled = repository.vault.isBiometricEnabled()

            _uiState.value = ErpUiState(
                isLoading = false,
                session = savedSession,
                isLockedByPin = savedSession != null && (hasPin || bioEnabled),
                hasPinConfigured = hasPin,
                biometricEnabled = bioEnabled,
                serverUrl = repository.vault.getServerUrl(),
                lang = repository.vault.getLanguage(),
                darkTheme = repository.vault.isDarkTheme(),
                currency = repository.vault.getCurrency(),
                pendingSyncCount = pending,
                erp = savedState,
            )
            SyncWorker.schedulePeriodicSync(getApplication())
        }
    }

    fun consumeSnackbar() {
        _uiState.update { it.copy(snackbarMessage = null) }
    }

    fun showMessage(msg: String) {
        _uiState.update { it.copy(snackbarMessage = msg) }
    }

    // ─── Auth, PIN & Biometric ────────────────────────────────────────

    fun loginWithServer(serverUrl: String, email: String, password: String) {
        if (!repository.vault.saveServerUrl(serverUrl)) {
            _uiState.update { it.copy(authError = "Use HTTPS or a local mine LAN address (e.g. http://192.168.x.x:3000)") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(authBusy = true, authError = null, serverUrl = repository.vault.getServerUrl()) }
            val result = repository.loginRemote(email, password)
            result.fold(
                onSuccess = { session ->
                    repository.vault.saveLanguage(session.preferredLang)
                    _uiState.update {
                        it.copy(
                            authBusy = false,
                            session = session,
                            isLockedByPin = false,
                            lang = session.preferredLang,
                            snackbarMessage = "Signed in as ${session.fullName}",
                        )
                    }
                    syncNow()
                },
                onFailure = { err ->
                    _uiState.update { it.copy(authBusy = false, authError = err.message ?: "Login failed") }
                },
            )
        }
    }

    fun loginOfflineOperator(operator: OperatorSession) {
        val offlineSession = operator.copy(isOfflineSession = true)
        repository.vault.saveSession(offlineSession)
        repository.vault.saveJwtToken(null)
        _uiState.update {
            it.copy(
                session = offlineSession,
                isLockedByPin = false,
                authError = null,
                snackbarMessage = "Offline session active: ${operator.fullName}",
            )
        }
    }

    fun verifyPinAndUnlock(pin: String): Boolean {
        val ok = repository.vault.verifyPin(pin)
        if (ok) {
            _uiState.update { it.copy(isLockedByPin = false) }
        }
        return ok
    }

    fun unlockViaBiometric() {
        _uiState.update { it.copy(isLockedByPin = false) }
    }

    fun lockNow() {
        val state = _uiState.value
        if (state.hasPinConfigured || state.biometricEnabled) {
            _uiState.update { it.copy(isLockedByPin = true) }
        }
    }

    fun saveQuickPin(pin: String) {
        if (pin.length != 4 || !pin.all { it.isDigit() }) {
            showMessage("PIN must be exactly 4 digits")
            return
        }
        repository.vault.savePin(pin)
        _uiState.update { it.copy(hasPinConfigured = true, snackbarMessage = "4-digit quick PIN enabled") }
    }

    fun clearQuickPin() {
        repository.vault.clearPin()
        _uiState.update { it.copy(hasPinConfigured = false, snackbarMessage = "Quick PIN removed") }
    }

    fun setBiometricEnabled(enabled: Boolean) {
        repository.vault.setBiometricEnabled(enabled)
        _uiState.update { it.copy(biometricEnabled = enabled) }
    }

    fun signOut() {
        repository.vault.clearAuthSession()
        _uiState.update { it.copy(session = null, isLockedByPin = false, snackbarMessage = "Signed out") }
    }

    // ─── Preferences & Sync ───────────────────────────────────────────

    fun setLanguage(lang: LangCode) {
        repository.vault.saveLanguage(lang)
        _uiState.update { it.copy(lang = lang) }
    }

    fun setDarkTheme(dark: Boolean) {
        repository.vault.saveDarkTheme(dark)
        _uiState.update { it.copy(darkTheme = dark) }
    }

    fun setCurrency(currency: CurrencyCode) {
        repository.vault.saveCurrency(currency)
        _uiState.update { it.copy(currency = currency) }
    }

    fun setSimulateOffline(offline: Boolean) {
        _uiState.update {
            it.copy(
                simulateOffline = offline,
                snackbarMessage = if (offline) "Offline site mode enabled" else "Online sync mode restored",
            )
        }
        if (!offline) syncNow()
    }

    fun updateServerUrl(url: String) {
        if (repository.vault.saveServerUrl(url)) {
            _uiState.update { it.copy(serverUrl = repository.vault.getServerUrl(), snackbarMessage = "Server URL saved") }
        } else {
            showMessage("Invalid URL — use HTTPS or local mine LAN HTTP")
        }
    }

    fun updateFxRate(rate: Double) {
        if (rate <= 0) return
        mutateState(
            auditTable = "exchange_rates",
            auditRef = "USD-AFN",
            auditAction = "UPDATE",
            auditSummary = "Locked daily FX rate at 1 USD = $rate AFN",
        ) { erp ->
            erp.copy(usdToAfn = rate)
        }
        showMessage("Daily FX rate updated to $rate AFN")
    }

    fun updateAppSettings(settings: AppSettings) {
        mutateState(
            auditTable = "app_settings",
            auditRef = settings.scaleDeviceId,
            auditAction = "UPDATE",
            auditSummary = "Updated company profile & MoMP license (${settings.mompLicenseNo})",
        ) { erp ->
            erp.copy(appSettings = settings)
        }
        showMessage("Mine settings saved")
    }

    fun syncNow() {
        val current = _uiState.value
        if (current.isSyncing) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSyncing = true) }
            val outcome = repository.syncWithServer(current.simulateOffline)
            val updatedErp = repository.loadState()
            val pending = repository.pendingCount()
            val msg = when {
                outcome.errorMessage != null -> outcome.errorMessage
                outcome.syncedCount > 0 -> "Synced ${outcome.syncedCount} offline record(s) with server"
                else -> "ERP state is up to date"
            }
            _uiState.update {
                it.copy(
                    isSyncing = false,
                    erp = updatedErp,
                    pendingSyncCount = pending,
                    snackbarMessage = msg,
                )
            }
        }
    }

    // ─── Module 1: Weighbridge (Kanta) ────────────────────────────────

    fun issueWeighbridgeTicket(
        direction: TicketDirection,
        truckPlate: String,
        driverName: String,
        driverTazkira: String,
        counterpartyName: String,
        paymentMethod: String,
        hawalaRef: String?,
        zoneCode: String?,
        saltGrade: SaltGrade,
        destinationType: DestinationType,
        destinationDetail: String,
        grossWeightKg: Double,
        tareWeightKg: Double,
        unitPriceAfnPerMt: Double,
    ): WeighbridgeTicket? {
        val netKg = grossWeightKg - tareWeightKg
        if (truckPlate.isBlank() || driverName.isBlank() || netKg <= 0) {
            showMessage("Enter valid plate, driver, and gross > tare weights")
            return null
        }

        val nowIso = Instant.now().toString()
        val syncId = UUID.randomUUID().toString()
        val seq = 1845 + _uiState.value.erp.weighbridgeTickets.size
        val ticketNo = "KNT-${LocalDate.now().year}-${seq.toString().padStart(6, '0')}"
        val hash = QrCodeUtil.computeWaybillHash(ticketNo, truckPlate, netKg, nowIso)
        val state = _uiState.value
        val operator = state.session?.fullName ?: "Field Clerk"

        val ticket = WeighbridgeTicket(
            id = "tkt-${UUID.randomUUID().toString().take(8)}",
            clientSyncId = syncId,
            ticketNumber = ticketNo,
            direction = direction,
            status = TicketStatus.ACTIVE,
            truckPlate = truckPlate.trim().uppercase(),
            driverName = driverName.trim(),
            driverTazkira = driverTazkira.trim(),
            counterpartyName = counterpartyName.trim().ifBlank { "Walk-in Buyer" },
            paymentMethod = paymentMethod,
            hawalaRef = hawalaRef?.trim()?.takeIf { it.isNotEmpty() },
            zoneCode = zoneCode,
            saltGrade = saltGrade,
            destinationType = destinationType,
            destinationDetail = destinationDetail.trim(),
            grossWeightKg = grossWeightKg,
            tareWeightKg = tareWeightKg,
            netWeightKg = netKg,
            unitPriceAfnPerMt = unitPriceAfnPerMt,
            lockedUsdToAfn = state.erp.usdToAfn,
            scaleDeviceId = state.erp.appSettings.scaleDeviceId,
            qrPayloadHash = hash,
            weighOutAt = nowIso,
            operatorName = operator,
            offlineCreatedAt = nowIso,
            syncState = if (state.simulateOffline || state.session?.isOfflineSession == true) {
                SyncState.PENDING_SYNC
            } else {
                SyncState.PENDING_SYNC
            },
        )

        mutateState(
            auditTable = "weighbridge_tickets",
            auditRef = ticketNo,
            auditAction = "CREATE",
            auditSummary = "Issued ${direction.name} ticket ${ticket.truckPlate} (${String.format("%.2f", ticket.netWeightMt)} MT)",
            pendingSyncId = syncId,
            pendingType = "TICKET",
            pendingPayload = ticket,
        ) { erp ->
            val newInvoice = if (direction == TicketDirection.OUTBOUND_DISPATCH) {
                InvoiceRecord(
                    id = "inv-${UUID.randomUUID().toString().take(8)}",
                    invoiceNumber = "INV-${LocalDate.now().year}-${(915 + erp.invoices.size).toString().padStart(4, '0')}",
                    ticketNumber = ticketNo,
                    customerName = ticket.counterpartyName,
                    quantityMt = ticket.netWeightMt,
                    totalAfn = ticket.totalValueAfn,
                    paidAfn = if (paymentMethod == "CASH") ticket.totalValueAfn else 0.0,
                    lockedUsdToAfn = erp.usdToAfn,
                    status = if (paymentMethod == "CASH") "PAID" else "ISSUED",
                    issuedAt = nowIso,
                )
            } else null

            erp.copy(
                weighbridgeTickets = listOf(ticket) + erp.weighbridgeTickets,
                invoices = if (newInvoice != null) listOf(newInvoice) + erp.invoices else erp.invoices,
            )
        }
        showMessage("Ticket $ticketNo issued (saved offline & queued)")
        return ticket
    }

    fun requestVoidTicket(ticketId: String, reason: String) {
        if (reason.trim().length < 4) {
            showMessage("Please provide a clear void reason")
            return
        }
        val target = _uiState.value.erp.weighbridgeTickets.firstOrNull { it.id == ticketId } ?: return
        mutateState(
            auditTable = "weighbridge_tickets",
            auditRef = target.ticketNumber,
            auditAction = "VOID_REQUEST",
            auditSummary = "Void requested: ${reason.trim()}",
        ) { erp ->
            erp.copy(
                weighbridgeTickets = erp.weighbridgeTickets.map {
                    if (it.id == ticketId) it.copy(status = TicketStatus.VOID_PENDING, voidReason = reason.trim()) else it
                }
            )
        }
        showMessage("Void requested for ${target.ticketNumber}")
    }

    fun approveVoidTicket(ticketId: String) {
        if (!_uiState.value.permissions.canApproveVoidTicket) {
            showMessage("Only Mine Owner or Site Ops Manager can approve voids")
            return
        }
        val target = _uiState.value.erp.weighbridgeTickets.firstOrNull { it.id == ticketId } ?: return
        val approver = _uiState.value.session?.fullName ?: "Owner"
        mutateState(
            auditTable = "weighbridge_tickets",
            auditRef = target.ticketNumber,
            auditAction = "VOID_APPROVE",
            auditSummary = "Void approved by $approver",
        ) { erp ->
            erp.copy(
                weighbridgeTickets = erp.weighbridgeTickets.map {
                    if (it.id == ticketId) it.copy(status = TicketStatus.VOIDED, voidApprovedBy = approver) else it
                }
            )
        }
        showMessage("Ticket ${target.ticketNumber} voided")
    }

    fun findTicketByQr(rawQr: String): WeighbridgeTicket? {
        val cleaned = rawQr.trim()
        return _uiState.value.erp.weighbridgeTickets.firstOrNull { t ->
            cleaned.contains(t.ticketNumber, ignoreCase = true) ||
                cleaned.contains(t.qrPayloadHash, ignoreCase = true)
        }
    }

    // ─── Module 2: Extraction & Fleet ─────────────────────────────────

    fun logExtraction(
        zone: MineZone,
        shiftCode: String,
        method: ExtractionMethod,
        rawTonnageMt: Double,
        crewLeadName: String,
        equipmentCode: String,
        fuelUsedL: Double,
        engineHoursDelta: Double,
        moisturePct: Double,
        notes: String,
    ) {
        if (rawTonnageMt <= 0) {
            showMessage("Tonnage must be greater than zero")
            return
        }
        val syncId = UUID.randomUUID().toString()
        val nowIso = Instant.now().toString()
        val log = ExtractionLog(
            id = "ext-${UUID.randomUUID().toString().take(8)}",
            clientSyncId = syncId,
            zoneId = zone.id,
            zoneCode = zone.code,
            shiftCode = shiftCode,
            logDate = LocalDate.now().toString(),
            method = method,
            rawTonnageMt = rawTonnageMt,
            crewLeadName = crewLeadName.ifBlank { _uiState.value.session?.fullName ?: "Shift Lead" },
            equipmentCode = equipmentCode,
            fuelUsedL = fuelUsedL,
            engineHoursDelta = engineHoursDelta,
            moisturePct = moisturePct,
            notes = notes.takeIf { it.isNotBlank() },
            offlineCreatedAt = nowIso,
            syncState = SyncState.PENDING_SYNC,
        )
        mutateState(
            auditTable = "extraction_logs",
            auditRef = zone.code,
            auditAction = "CREATE",
            auditSummary = "Logged ${String.format("%.1f", rawTonnageMt)} MT from ${zone.code} ($equipmentCode)",
            pendingSyncId = syncId,
            pendingType = "EXTRACTION",
            pendingPayload = log,
        ) { erp ->
            erp.copy(
                extractionLogs = listOf(log) + erp.extractionLogs,
                zones = erp.zones.map {
                    if (it.id == zone.id) it.copy(todayExtractedMt = it.todayExtractedMt + rawTonnageMt) else it
                },
                fleetAssets = erp.fleetAssets.map {
                    if (it.assetCode == equipmentCode) {
                        val nextHrs = it.engineHours + engineHoursDelta
                        val nextStatus = if (nextHrs >= it.nextServiceHours - 25.0) "SERVICE_DUE" else it.status
                        it.copy(engineHours = nextHrs, status = nextStatus)
                    } else it
                },
            )
        }
        showMessage("Extraction log recorded (${String.format("%.1f", rawTonnageMt)} MT)")
    }

    fun updateFleetAsset(assetId: String, newStatus: String, addedHours: Double, note: String) {
        val target = _uiState.value.erp.fleetAssets.firstOrNull { it.id == assetId } ?: return
        mutateState(
            auditTable = "fleet_assets",
            auditRef = target.assetCode,
            auditAction = "UPDATE",
            auditSummary = "Updated ${target.assetCode} -> $newStatus",
        ) { erp ->
            erp.copy(
                fleetAssets = erp.fleetAssets.map {
                    if (it.id == assetId) {
                        it.copy(
                            status = newStatus,
                            engineHours = it.engineHours + addedHours,
                            lastNote = note.ifBlank { it.lastNote },
                            lastServiceDate = if (newStatus == "OPERATIONAL" && it.status != "OPERATIONAL") {
                                LocalDate.now().toString()
                            } else it.lastServiceDate,
                        )
                    } else it
                }
            )
        }
        showMessage("${target.assetCode} updated")
    }

    fun updateQuarryZone(
        zone: MineZone,
        onResult: (Result<MineZone>) -> Unit = {},
    ) {
        val current = _uiState.value
        if (current.session?.role != UserRole.MINE_OWNER) {
            val err = IllegalAccessException("Only the Mine Owner can edit quarry zones.")
            showMessage(err.message ?: "Permission denied")
            onResult(Result.failure(err))
            return
        }
        viewModelScope.launch {
            val result = quarryRepository.updateQuarry(
                zone = zone,
                simulateOffline = current.simulateOffline,
            )
            result.fold(
                onSuccess = { savedZone ->
                    val latest = repository.loadState()
                    val audit = AuditLogEntry(
                        id = "aud-${UUID.randomUUID().toString().take(8)}",
                        tableName = "mine_zones",
                        recordRef = savedZone.code,
                        action = "UPDATE",
                        summary = "Updated quarry zone ${savedZone.code} (${savedZone.nameEn}, target ${savedZone.dailyTargetMt.toInt()} MT/d, ${if (savedZone.isActive) "Active" else "Inactive"})",
                        actorName = current.session?.fullName ?: "Mine Owner",
                        actorRole = current.session?.role,
                        createdAt = Instant.now().toString(),
                    )
                    val withAudit = latest.copy(auditLogs = (listOf(audit) + latest.auditLogs).take(150))
                    repository.saveState(withAudit)
                    val pending = repository.pendingCount()
                    _uiState.update {
                        it.copy(
                            erp = withAudit,
                            pendingSyncCount = pending,
                            snackbarMessage = "Quarry zone ${savedZone.code} updated",
                        )
                    }
                    onResult(Result.success(savedZone))
                },
                onFailure = { err ->
                    onResult(Result.failure(err))
                },
            )
        }
    }

    fun deleteQuarryZone(
        zone: MineZone,
        onResult: (Result<String>) -> Unit = {},
    ) {
        val current = _uiState.value
        if (current.session?.role != UserRole.MINE_OWNER) {
            val err = IllegalAccessException("Only the Mine Owner can delete quarry zones.")
            showMessage(err.message ?: "Permission denied")
            onResult(Result.failure(err))
            return
        }
        viewModelScope.launch {
            val result = quarryRepository.DeleteQuarry(
                zoneCode = zone.code,
                simulateOffline = current.simulateOffline,
            )
            result.fold(
                onSuccess = { deletedCode ->
                    val latest = repository.loadState()
                    val audit = AuditLogEntry(
                        id = "aud-${UUID.randomUUID().toString().take(8)}",
                        tableName = "mine_zones",
                        recordRef = deletedCode,
                        action = "DELETE",
                        summary = "Deleted quarry zone $deletedCode (${zone.nameEn})",
                        actorName = current.session?.fullName ?: "Mine Owner",
                        actorRole = current.session?.role,
                        createdAt = Instant.now().toString(),
                    )
                    val withAudit = latest.copy(auditLogs = (listOf(audit) + latest.auditLogs).take(150))
                    repository.saveState(withAudit)
                    val pending = repository.pendingCount()
                    _uiState.update {
                        it.copy(
                            erp = withAudit,
                            pendingSyncCount = pending,
                            snackbarMessage = "Quarry zone $deletedCode deleted",
                        )
                    }
                    onResult(Result.success(deletedCode))
                },
                onFailure = { err ->
                    onResult(Result.failure(err))
                },
            )
        }
    }

    // ─── Module 3: Processing & Warehouses ────────────────────────────

    fun recordProcessingBatch(
        intakeMt: Double,
        outputMt: Double,
        saltGrade: SaltGrade,
        iodinePpm: Double,
        moisturePct: Double,
        warehouse: Warehouse,
    ) {
        if (intakeMt <= 0 || outputMt <= 0 || outputMt > intakeMt) {
            showMessage("Check intake and output tonnage values")
            return
        }
        val batchCode = "BATCH-${LocalDate.now().year}-${414 + _uiState.value.erp.processingBatches.size}"
        val batch = ProcessingBatch(
            id = "prc-${UUID.randomUUID().toString().take(8)}",
            batchCode = batchCode,
            intakeTonnageMt = intakeMt,
            outputTonnageMt = outputMt,
            shrinkageMt = intakeMt - outputMt,
            saltGrade = saltGrade,
            iodinePpm = iodinePpm,
            moistureAfterPct = moisturePct,
            warehouseId = warehouse.id,
            warehouseCode = warehouse.code,
            supervisorName = _uiState.value.session?.fullName ?: "Supervisor",
            processedAt = Instant.now().toString(),
        )
        mutateState(
            auditTable = "processing_batches",
            auditRef = batchCode,
            auditAction = "CREATE",
            auditSummary = "Processed $outputMt MT ($saltGrade) into ${warehouse.code}",
        ) { erp ->
            val existingIdx = erp.warehouseStock.indexOfFirst {
                it.warehouseCode == warehouse.code && it.saltGrade == saltGrade
            }
            val nextStock = if (existingIdx >= 0) {
                erp.warehouseStock.mapIndexed { idx, item ->
                    if (idx == existingIdx) item.copy(quantityMt = item.quantityMt + outputMt) else item
                }
            } else {
                erp.warehouseStock + WarehouseStockItem(warehouse.id, warehouse.code, saltGrade, outputMt)
            }
            erp.copy(
                processingBatches = listOf(batch) + erp.processingBatches,
                warehouseStock = nextStock,
            )
        }
        showMessage("Processing batch $batchCode saved")
    }

    fun recordInventoryTransfer(
        fromWhCode: String,
        toWhCode: String,
        saltGrade: SaltGrade,
        quantityMt: Double,
        reason: String,
    ) {
        if (quantityMt <= 0 || fromWhCode == toWhCode) {
            showMessage("Select distinct source and destination warehouses with positive MT")
            return
        }
        val trfCode = "TRF-${LocalDate.now().year}-${89 + _uiState.value.erp.inventoryTransfers.size}"
        val transfer = InventoryTransfer(
            id = "trf-${UUID.randomUUID().toString().take(8)}",
            transferCode = trfCode,
            type = "TRANSFER",
            fromWarehouseCode = fromWhCode,
            toWarehouseCode = toWhCode,
            saltGrade = saltGrade,
            quantityMt = quantityMt,
            reason = reason.ifBlank { "Inter-warehouse dispatch" },
            recordedBy = _uiState.value.session?.fullName ?: "Officer",
            createdAt = Instant.now().toString(),
        )
        mutateState(
            auditTable = "inventory_transfers",
            auditRef = trfCode,
            auditAction = "CREATE",
            auditSummary = "Transferred $quantityMt MT $saltGrade ($fromWhCode -> $toWhCode)",
        ) { erp ->
            val updated = erp.warehouseStock.toMutableList()
            val fromIdx = updated.indexOfFirst { it.warehouseCode == fromWhCode && it.saltGrade == saltGrade }
            if (fromIdx >= 0) {
                val cur = updated[fromIdx]
                updated[fromIdx] = cur.copy(quantityMt = maxOf(0.0, cur.quantityMt - quantityMt))
            }
            val toIdx = updated.indexOfFirst { it.warehouseCode == toWhCode && it.saltGrade == saltGrade }
            if (toIdx >= 0) {
                val cur = updated[toIdx]
                updated[toIdx] = cur.copy(quantityMt = cur.quantityMt + quantityMt)
            } else {
                val destId = erp.warehouses.firstOrNull { it.code == toWhCode }?.id ?: "wh-custom"
                updated.add(WarehouseStockItem(destId, toWhCode, saltGrade, quantityMt))
            }
            erp.copy(
                inventoryTransfers = listOf(transfer) + erp.inventoryTransfers,
                warehouseStock = updated,
            )
        }
        showMessage("Stock transfer $trfCode recorded")
    }

    // ─── Module 4: Finance, Sales, Customers, Contracts & Royalties ───

    fun createQuickSaleInvoice(
        customerName: String,
        quantityMt: Double,
        totalAfn: Double,
        saltGrade: SaltGrade,
    ) {
        if (customerName.isBlank() || quantityMt <= 0 || totalAfn <= 0) {
            showMessage("Enter customer name and valid tonnage")
            return
        }
        val invNo = "INV-${LocalDate.now().year}-${915 + _uiState.value.erp.invoices.size}"
        val invoice = InvoiceRecord(
            id = "inv-${UUID.randomUUID().toString().take(8)}",
            invoiceNumber = invNo,
            ticketNumber = "DIRECT-SALE",
            customerName = customerName.trim(),
            quantityMt = quantityMt,
            totalAfn = totalAfn,
            paidAfn = 0.0,
            lockedUsdToAfn = _uiState.value.erp.usdToAfn,
            status = "ISSUED",
            issuedAt = Instant.now().toString(),
        )
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "invoices",
            auditRef = invNo,
            auditAction = "CREATE",
            auditSummary = "Created sale invoice $invNo for $customerName ($quantityMt MT $saltGrade)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "sale",
                "customerName" to customerName.trim(),
                "quantityMt" to quantityMt,
                "totalAfn" to totalAfn,
                "saltGrade" to saltGrade.name,
            ),
        ) { erp ->
            erp.copy(invoices = listOf(invoice) + erp.invoices)
        }
        showMessage("Invoice $invNo created")
    }

    fun settleInvoice(invoiceId: String, amountAfn: Double, method: String, hawalaRef: String?) {
        if (amountAfn <= 0) return
        val target = _uiState.value.erp.invoices.firstOrNull { it.id == invoiceId } ?: return
        val fx = _uiState.value.erp.usdToAfn
        val entry = FinancialEntry(
            id = "fin-${UUID.randomUUID().toString().take(8)}",
            entryType = "RECEIVABLE_PAYMENT",
            counterparty = target.customerName,
            currency = CurrencyCode.AFN,
            amount = amountAfn,
            lockedUsdToAfn = fx,
            amountAfnEquiv = amountAfn,
            method = method,
            hawalaCode = hawalaRef?.takeIf { it.isNotBlank() },
            recordedBy = _uiState.value.session?.fullName ?: "Finance Officer",
            recordedAt = Instant.now().toString(),
        )
        mutateState(
            auditTable = "invoices",
            auditRef = target.invoiceNumber,
            auditAction = "PAYMENT",
            auditSummary = "Received $amountAfn AFN ($method) against ${target.invoiceNumber}",
        ) { erp ->
            erp.copy(
                invoices = erp.invoices.map { inv ->
                    if (inv.id == invoiceId) {
                        val newPaid = (inv.paidAfn + amountAfn).coerceAtMost(inv.totalAfn)
                        val newStatus = if (newPaid >= inv.totalAfn - 1.0) "PAID" else "PARTIAL"
                        inv.copy(paidAfn = newPaid, status = newStatus)
                    } else inv
                },
                financialLedger = listOf(entry) + erp.financialLedger,
            )
        }
        showMessage("Payment recorded for ${target.invoiceNumber}")
    }

    fun postFinancialSettlement(
        entryType: String,
        counterparty: String,
        currency: CurrencyCode,
        amount: Double,
        method: String,
        sarafName: String?,
        hawalaCode: String?,
    ) {
        if (counterparty.isBlank() || amount <= 0) {
            showMessage("Enter counterparty and amount")
            return
        }
        val fx = _uiState.value.erp.usdToAfn
        val afnEquiv = if (currency == CurrencyCode.USD) amount * fx else amount
        val entry = FinancialEntry(
            id = "fin-${UUID.randomUUID().toString().take(8)}",
            entryType = entryType,
            counterparty = counterparty.trim(),
            currency = currency,
            amount = amount,
            lockedUsdToAfn = fx,
            amountAfnEquiv = afnEquiv,
            method = method,
            hawalaSarafName = sarafName?.takeIf { it.isNotBlank() },
            hawalaCode = hawalaCode?.takeIf { it.isNotBlank() },
            recordedBy = _uiState.value.session?.fullName ?: "Finance Officer",
            recordedAt = Instant.now().toString(),
        )
        mutateState(
            auditTable = "financial_ledger",
            auditRef = entry.id,
            auditAction = "CREATE",
            auditSummary = "Posted $entryType ($method): $amount ${currency.code} — $counterparty",
        ) { erp ->
            erp.copy(financialLedger = listOf(entry) + erp.financialLedger)
        }
        showMessage("Settlement posted to ledger")
    }

    fun advanceRoyaltyStatus(royaltyId: String) {
        val target = _uiState.value.erp.mompRoyalties.firstOrNull { it.id == royaltyId } ?: return
        val next = when (target.status) {
            "PENDING" -> "FILED"
            "FILED" -> "PAID"
            else -> "PAID"
        }
        mutateState(
            auditTable = "momp_royalties",
            auditRef = target.periodLabel,
            auditAction = "STATUS",
            auditSummary = "Marked MoMP royalty ${target.periodLabel} as $next",
        ) { erp ->
            erp.copy(
                mompRoyalties = erp.mompRoyalties.map {
                    if (it.id == royaltyId) it.copy(status = next) else it
                }
            )
        }
        showMessage("MoMP Royalty marked $next")
    }

    fun addCustomer(companyName: String, customerType: String, phone: String, creditLimitAfn: Double, preferred: CurrencyCode) {
        if (companyName.isBlank()) return
        val code = "CUS-${(1 + _uiState.value.erp.customers.size).toString().padStart(3, '0')}"
        val account = CustomerAccount(
            id = "cust-${UUID.randomUUID().toString().take(8)}",
            code = code,
            companyName = companyName.trim(),
            customerType = customerType,
            phone = phone.trim(),
            creditLimitAfn = creditLimitAfn,
            outstandingAfn = 0.0,
            preferredCurrency = preferred,
        )
        mutateState("customers", code, "CREATE", "Added buyer $companyName") { erp ->
            erp.copy(customers = listOf(account) + erp.customers)
        }
        showMessage("Customer $code added")
    }

    fun addContract(customerName: String, saltGrade: SaltGrade, contractedMt: Double, tierPriceAfn: Double, validUntil: String) {
        if (customerName.isBlank() || contractedMt <= 0) return
        val code = "CTR-${LocalDate.now().year}-${(5 + _uiState.value.erp.contracts.size).toString().padStart(2, '0')}"
        val contract = TonnageContract(
            id = "ctr-${UUID.randomUUID().toString().take(8)}",
            contractCode = code,
            customerName = customerName.trim(),
            saltGrade = saltGrade,
            contractedMt = contractedMt,
            deliveredMt = 0.0,
            tierPriceAfnPerMt = tierPriceAfn,
            currency = CurrencyCode.AFN,
            validUntil = validUntil.ifBlank { "2027-12-31" },
            status = "ACTIVE",
        )
        mutateState("contracts", code, "CREATE", "Signed contract $code for $customerName ($contractedMt MT)") { erp ->
            erp.copy(contracts = listOf(contract) + erp.contracts)
        }
        showMessage("Contract $code created")
    }

    // ─── Remaining Operations, Governance & HR/HSE Modules ────────────

    fun addQcTest(batchCode: String, saltGrade: SaltGrade, purity: Double, moisture: Double, iodine: Double, insoluble: Double) {
        val code = "QC-${LocalDate.now().year}-${503 + _uiState.value.erp.qcLabTests.size}"
        val passed = purity >= 97.5 && moisture <= 3.0 && insoluble <= 0.5
        val test = QcLabTest(
            testCode = code,
            batchCode = batchCode.ifBlank { "BATCH-GEN" },
            saltGrade = saltGrade.name,
            naClPurityPct = purity,
            moisturePct = moisture,
            iodinePpm = iodine,
            insolublePct = insoluble,
            status = if (passed) "PASSED" else "HOLD",
            testedBy = _uiState.value.session?.fullName ?: "Lab Officer",
            testedAt = Instant.now().toString(),
        )
        mutateState("qc_lab_tests", code, "CREATE", "QC test $code (${test.status}) — NaCl $purity%") { erp ->
            erp.copy(qcLabTests = listOf(test) + erp.qcLabTests)
        }
        showMessage("QC Lab Test $code: ${test.status}")
    }

    fun addConsumableOrAdjust(skuCode: String, deltaQty: Double) {
        mutateState("consumables", skuCode, "ADJUST", "Adjusted $skuCode by $deltaQty") { erp ->
            erp.copy(
                consumables = erp.consumables.map {
                    if (it.skuCode == skuCode) it.copy(stockQty = maxOf(0.0, it.stockQty + deltaQty)) else it
                }
            )
        }
        showMessage("Store stock updated for $skuCode")
    }

    fun addConsumableItem(itemName: String, category: String, unit: String, qty: Double, reorder: Double, unitCost: Double) {
        if (itemName.isBlank()) return
        val sku = "SKU-${(100 + _uiState.value.erp.consumables.size)}"
        val item = ConsumableItem(sku, itemName.trim(), category, unit.ifBlank { "pcs" }, qty, reorder, unitCost)
        mutateState("consumables", sku, "CREATE", "Added consumable $itemName") { erp ->
            erp.copy(consumables = listOf(item) + erp.consumables)
        }
        showMessage("Item $sku added to stores")
    }

    fun addExportShipment(customsDecl: String, borderPost: String, buyer: String, plate: String, tonnageMt: Double, freightAfn: Double) {
        if (buyer.isBlank() || tonnageMt <= 0) return
        val code = "EXP-${LocalDate.now().year}-${73 + _uiState.value.erp.exportShipments.size}"
        val shipment = ExportShipment(
            shipmentCode = code,
            customsDeclNo = customsDecl.ifBlank { "AFG-CUS-$code" },
            borderPost = borderPost,
            buyerName = buyer.trim(),
            truckPlate = plate.trim().uppercase(),
            tonnageMt = tonnageMt,
            freightAfn = freightAfn,
            status = "AT_MINE",
            updatedAt = Instant.now().toString(),
        )
        mutateState("export_shipments", code, "CREATE", "Created export shipment $code ($borderPost)") { erp ->
            erp.copy(exportShipments = listOf(shipment) + erp.exportShipments)
        }
        showMessage("Export shipment $code logged")
    }

    fun advanceExportStatus(shipmentCode: String) {
        val nextMap = mapOf(
            "AT_MINE" to "IN_TRANSIT",
            "IN_TRANSIT" to "BORDER_CLEARED",
            "BORDER_CLEARED" to "DELIVERED",
            "DELIVERED" to "DELIVERED",
        )
        mutateState("export_shipments", shipmentCode, "ADVANCE", "Advanced shipment $shipmentCode status") { erp ->
            erp.copy(
                exportShipments = erp.exportShipments.map {
                    if (it.shipmentCode == shipmentCode) {
                        it.copy(status = nextMap[it.status] ?: "DELIVERED", updatedAt = Instant.now().toString())
                    } else it
                }
            )
        }
        showMessage("Shipment $shipmentCode updated")
    }

    fun postJournalEntry(memo: String, debitCode: String, creditCode: String, amountAfn: Double) {
        if (memo.isBlank() || amountAfn <= 0 || debitCode == creditCode) {
            showMessage("Select distinct debit & credit accounts with valid amount")
            return
        }
        val num = "JRN-${LocalDate.now().year}-${303 + _uiState.value.erp.journals.size}"
        val rec = JournalRecord(num, LocalDate.now().toString(), memo.trim(), debitCode, creditCode, amountAfn)
        mutateState("journals", num, "CREATE", "Posted journal $num ($debitCode / $creditCode: $amountAfn AFN)") { erp ->
            erp.copy(
                journals = listOf(rec) + erp.journals,
                glAccounts = erp.glAccounts.map { acc ->
                    when (acc.code) {
                        debitCode -> acc.copy(debitAfn = acc.debitAfn + amountAfn)
                        creditCode -> acc.copy(creditAfn = acc.creditAfn + amountAfn)
                        else -> acc
                    }
                },
            )
        }
        showMessage("Journal entry $num posted")
    }

    fun addMineExpense(category: String, description: String, payee: String, amountAfn: Double, receiptRef: String) {
        if (description.isBlank() || amountAfn <= 0) return
        val code = "EXP-M-${206 + _uiState.value.erp.mineExpenses.size}"
        val exp = MineExpense(code, category, description.trim(), payee.trim(), amountAfn, "1010", receiptRef.ifBlank { "RCP-$code" }, LocalDate.now().toString())
        mutateState("mine_expenses", code, "CREATE", "Recorded mine expense $code ($amountAfn AFN)") { erp ->
            erp.copy(mineExpenses = listOf(exp) + erp.mineExpenses)
        }
        showMessage("Expense $code recorded")
    }

    fun addSupplierBill(supplier: String, category: String, amountAfn: Double, dueDate: String) {
        if (supplier.isBlank() || amountAfn <= 0) return
        val num = "BILL-${LocalDate.now().year}-${120 + _uiState.value.erp.supplierBills.size}"
        val bill = SupplierBill(num, supplier.trim(), category, amountAfn, dueDate.ifBlank { LocalDate.now().plusDays(15).toString() }, "UNPAID", "")
        mutateState("supplier_bills", num, "CREATE", "Logged supplier bill $num ($supplier)") { erp ->
            erp.copy(supplierBills = listOf(bill) + erp.supplierBills)
        }
        showMessage("Supplier bill $num added")
    }

    fun paySupplierBill(billNumber: String, paymentRef: String) {
        mutateState("supplier_bills", billNumber, "PAY", "Paid supplier bill $billNumber ($paymentRef)") { erp ->
            erp.copy(
                supplierBills = erp.supplierBills.map {
                    if (it.billNumber == billNumber) it.copy(status = "PAID", paymentRef = paymentRef.ifBlank { "CASH-PAID" }) else it
                }
            )
        }
        showMessage("Bill $billNumber marked PAID")
    }

    fun payGovernmentObligation(code: String, amountAfn: Double) {
        if (amountAfn <= 0) return
        mutateState("government_obligations", code, "PAY", "Recorded $amountAfn AFN progress on $code") { erp ->
            erp.copy(
                governmentObligations = erp.governmentObligations.map { ob ->
                    if (ob.obligationCode == code) {
                        val paid = (ob.paidOrSpentAfn + amountAfn).coerceAtMost(ob.budgetOrDueAfn)
                        val status = if (paid >= ob.budgetOrDueAfn - 1.0) "COMPLETED" else "IN_PROGRESS"
                        ob.copy(paidOrSpentAfn = paid, status = status)
                    } else ob
                }
            )
        }
        showMessage("Government obligation $code updated")
    }

    fun logAttendance(employeeCode: String, fullName: String, shiftCode: String, status: String) {
        val syncId = UUID.randomUUID().toString()
        val rec = AttendanceRecord(
            id = "att-${UUID.randomUUID().toString().take(8)}",
            clientSyncId = syncId,
            employeeCode = employeeCode,
            fullName = fullName,
            shiftCode = shiftCode,
            method = "BIOMETRIC_FINGERPRINT",
            checkInAt = Instant.now().toString(),
            status = status,
            syncState = SyncState.PENDING_SYNC,
        )
        mutateState(
            auditTable = "attendance",
            auditRef = employeeCode,
            auditAction = "CHECK_IN",
            auditSummary = "Attendance logged for $fullName ($status)",
            pendingSyncId = syncId,
            pendingType = "ATTENDANCE",
            pendingPayload = rec,
        ) { erp ->
            erp.copy(attendanceRecords = listOf(rec) + erp.attendanceRecords)
        }
        showMessage("Attendance recorded for $fullName")
    }

    fun logHseIncident(zoneCode: String, type: String, severity: String, description: String, ppeCompliant: Boolean) {
        if (description.isBlank()) return
        val syncId = UUID.randomUUID().toString()
        val incident = HseIncident(
            id = "hse-${UUID.randomUUID().toString().take(8)}",
            clientSyncId = syncId,
            zoneCode = zoneCode,
            incidentType = type,
            severity = severity,
            description = description.trim(),
            ppeCompliant = ppeCompliant,
            reportedBy = _uiState.value.session?.fullName ?: "HSE Officer",
            reportedAt = Instant.now().toString(),
            syncState = SyncState.PENDING_SYNC,
        )
        mutateState(
            auditTable = "hse_incidents",
            auditRef = zoneCode,
            auditAction = "CREATE",
            auditSummary = "Logged $severity $type in $zoneCode",
            pendingSyncId = syncId,
            pendingType = "HSE",
            pendingPayload = incident,
        ) { erp ->
            erp.copy(hseIncidents = listOf(incident) + erp.hseIncidents)
        }
        showMessage("HSE report logged")
    }

    fun payEmployeeSalary(employeeId: String) {
        val emp = _uiState.value.erp.payrollRecords.firstOrNull { it.id == employeeId } ?: return
        mutateState("payroll", emp.employeeCode, "PAY", "Paid net salary ${emp.netPayableAfn} AFN to ${emp.fullName}") { erp ->
            erp.copy(
                payrollRecords = erp.payrollRecords.map {
                    if (it.id == employeeId) it.copy(salaryStatus = "PAID") else it
                }
            )
        }
        showMessage("Salary marked PAID for ${emp.fullName}")
    }

    // ─── Internal Atomic State Mutator + Room Persistence ─────────────

    private fun mutateState(
        auditTable: String,
        auditRef: String,
        auditAction: String,
        auditSummary: String,
        pendingSyncId: String? = null,
        pendingType: String? = null,
        pendingPayload: Any? = null,
        transform: (ErpServerState) -> ErpServerState,
    ) {
        val actor = _uiState.value.session
        val audit = AuditLogEntry(
            id = "aud-${UUID.randomUUID().toString().take(8)}",
            tableName = auditTable,
            recordRef = auditRef,
            action = auditAction,
            summary = auditSummary,
            actorName = actor?.fullName ?: "Operator",
            actorRole = actor?.role,
            createdAt = Instant.now().toString(),
        )
        val updated = transform(_uiState.value.erp).let { next ->
            next.copy(auditLogs = (listOf(audit) + next.auditLogs).take(150))
        }
        _uiState.update { it.copy(erp = updated) }

        viewModelScope.launch {
            repository.saveState(updated)
            if (pendingSyncId != null && pendingType != null && pendingPayload != null) {
                repository.enqueuePending(pendingSyncId, pendingType, pendingPayload)
                val count = repository.pendingCount()
                _uiState.update { it.copy(pendingSyncCount = count) }
                if (!_uiState.value.simulateOffline && _uiState.value.session?.isOfflineSession == false) {
                    SyncWorker.triggerImmediateSync(getApplication())
                }
            }
        }
    }
}
