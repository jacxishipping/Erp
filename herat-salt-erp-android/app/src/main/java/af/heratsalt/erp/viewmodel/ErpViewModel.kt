package af.heratsalt.erp.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import af.heratsalt.erp.data.ErpRepository
import af.heratsalt.erp.data.QuarryRepository
import af.heratsalt.erp.data.remote.AdminRecordMutationRequest
import af.heratsalt.erp.data.remote.FxUpdateRequest
import af.heratsalt.erp.data.remote.VoidTicketSyncPayload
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "exchange_rates",
            auditRef = "USD-AFN",
            auditAction = "UPDATE",
            auditSummary = "Locked daily FX rate at 1 USD = $rate AFN",
            pendingSyncId = syncId,
            pendingType = "FX_UPDATE",
            pendingPayload = FxUpdateRequest(usdToAfn = rate),
        ) { erp ->
            erp.copy(usdToAfn = rate)
        }
        showMessage("Daily FX rate updated to $rate AFN")
    }

    fun updateAppSettings(settings: AppSettings) {
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "app_settings",
            auditRef = settings.scaleDeviceId,
            auditAction = "UPDATE",
            auditSummary = "Updated company profile & MoMP license (${settings.mompLicenseNo})",
            pendingSyncId = syncId,
            pendingType = "COMPANY_SETTINGS",
            pendingPayload = mapOf(
                "section" to "company",
                "companyNameEn" to settings.companyNameEn,
                "companyNameFa" to settings.companyNameFa,
                "companyNamePs" to settings.companyNamePs,
                "mompLicenseNo" to settings.mompLicenseNo,
                "taxIdNo" to settings.taxIdNo,
                "royaltyRateAfnPerMt" to settings.royaltyRateAfnPerMt,
                "scaleDeviceId" to settings.scaleDeviceId,
                "headquartersAddress" to settings.headquartersAddress,
                "phoneContact" to settings.phoneContact,
                "exportBorders" to settings.exportBorders,
                "primaryBankName" to settings.primaryBankName,
                "bankAccountAfn" to settings.bankAccountAfn,
                "bankAccountUsd" to settings.bankAccountUsd,
                "invoiceFooterNote" to settings.invoiceFooterNote,
            ),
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
        val hash = QrCodeUtil.createPendingWaybillHash(syncId)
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "weighbridge_tickets",
            auditRef = target.ticketNumber,
            auditAction = "VOID_REQUEST",
            auditSummary = "Void requested: ${reason.trim()}",
            pendingSyncId = syncId,
            pendingType = "VOID_TICKET",
            pendingPayload = VoidTicketSyncPayload(
                ticketId = target.ticketNumber,
                action = "REQUEST",
                reason = reason.trim(),
            ),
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "weighbridge_tickets",
            auditRef = target.ticketNumber,
            auditAction = "VOID_APPROVE",
            auditSummary = "Void approved by $approver",
            pendingSyncId = syncId,
            pendingType = "VOID_TICKET",
            pendingPayload = VoidTicketSyncPayload(
                ticketId = target.ticketNumber,
                action = "APPROVE",
                reason = target.voidReason,
            ),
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
        val payload = QrCodeUtil.parseWaybillPayload(cleaned)
        if (payload != null) {
            return _uiState.value.erp.weighbridgeTickets.firstOrNull { payload.matches(it) }
        }
        return _uiState.value.erp.weighbridgeTickets.firstOrNull { ticket ->
            cleaned.equals(ticket.ticketNumber, ignoreCase = true) ||
                (QrCodeUtil.isServerSeal(cleaned) && cleaned.equals(ticket.qrPayloadHash, ignoreCase = true))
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
        val syncId = UUID.randomUUID().toString()
        val actionType = when {
            newStatus == "OPERATIONAL" && target.status != "OPERATIONAL" -> "COMPLETE_SERVICE"
            newStatus == "MAINTENANCE" && target.status != "MAINTENANCE" -> "LOG_BREAKDOWN"
            else -> "UPDATE"
        }
        mutateState(
            auditTable = "fleet_assets",
            auditRef = target.assetCode,
            auditAction = "UPDATE",
            auditSummary = "Updated ${target.assetCode} -> $newStatus",
            pendingSyncId = syncId,
            pendingType = "FLEET_UPDATE",
            pendingPayload = mapOf(
                "assetId" to target.assetCode,
                "action" to actionType,
                "status" to newStatus,
                "addedHours" to addedHours,
                "note" to note,
            ),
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "processing_batches",
            auditRef = batchCode,
            auditAction = "CREATE",
            auditSummary = "Processed $outputMt MT ($saltGrade) into ${warehouse.code}",
            pendingSyncId = syncId,
            pendingType = "PROCESSING_BATCH",
            pendingPayload = mapOf(
                "batch" to mapOf(
                    "intakeTonnageMt" to intakeMt,
                    "outputTonnageMt" to outputMt,
                    "saltGrade" to saltGrade.name,
                    "iodinePpm" to iodinePpm,
                    "moistureAfterPct" to moisturePct,
                    "warehouseId" to warehouse.id,
                    "warehouseCode" to warehouse.code,
                )
            ),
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
        val cleanReason = reason.ifBlank { "Inter-warehouse dispatch" }
        val transfer = InventoryTransfer(
            id = "trf-${UUID.randomUUID().toString().take(8)}",
            transferCode = trfCode,
            type = "TRANSFER",
            fromWarehouseCode = fromWhCode,
            toWarehouseCode = toWhCode,
            saltGrade = saltGrade,
            quantityMt = quantityMt,
            reason = cleanReason,
            recordedBy = _uiState.value.session?.fullName ?: "Officer",
            createdAt = Instant.now().toString(),
        )
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "inventory_transfers",
            auditRef = trfCode,
            auditAction = "CREATE",
            auditSummary = "Transferred $quantityMt MT $saltGrade ($fromWhCode -> $toWhCode)",
            pendingSyncId = syncId,
            pendingType = "INVENTORY_TRANSFER",
            pendingPayload = mapOf(
                "transfer" to mapOf(
                    "type" to "TRANSFER",
                    "fromWarehouseCode" to fromWhCode,
                    "toWarehouseCode" to toWhCode,
                    "saltGrade" to saltGrade.name,
                    "quantityMt" to quantityMt,
                    "reason" to cleanReason,
                )
            ),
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
        val unitPriceAfn = if (quantityMt > 0) totalAfn / quantityMt else totalAfn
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
                "unitPriceAfn" to unitPriceAfn,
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "invoices",
            auditRef = target.invoiceNumber,
            auditAction = "PAYMENT",
            auditSummary = "Received $amountAfn AFN ($method) against ${target.invoiceNumber}",
            pendingSyncId = syncId,
            pendingType = "INVOICE_PAYMENT",
            pendingPayload = mapOf(
                "invoiceId" to target.invoiceNumber,
                "paymentAfn" to amountAfn,
                "method" to method,
                "reference" to hawalaRef,
            ),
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "financial_ledger",
            auditRef = entry.id,
            auditAction = "CREATE",
            auditSummary = "Posted $entryType ($method): $amount ${currency.code} — $counterparty",
            pendingSyncId = syncId,
            pendingType = "FINANCE_ENTRY",
            pendingPayload = mapOf(
                "entry" to mapOf(
                    "entryType" to entryType,
                    "counterparty" to counterparty.trim(),
                    "currency" to currency.code,
                    "amount" to amount,
                    "lockedUsdToAfn" to fx,
                    "method" to method,
                    "hawalaSarafName" to sarafName?.takeIf { it.isNotBlank() },
                    "hawalaCode" to hawalaCode?.takeIf { it.isNotBlank() },
                )
            ),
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "momp_royalties",
            auditRef = target.periodLabel,
            auditAction = "STATUS",
            auditSummary = "Marked MoMP royalty ${target.periodLabel} as $next",
            pendingSyncId = syncId,
            pendingType = "ROYALTY_STATUS",
            pendingPayload = mapOf(
                "royaltyId" to target.periodLabel,
                "status" to next,
            ),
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "customers",
            auditRef = code,
            auditAction = "CREATE",
            auditSummary = "Added buyer $companyName",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "customer",
                "companyName" to companyName.trim(),
                "customerType" to customerType,
                "phone" to phone.trim(),
                "creditLimitAfn" to creditLimitAfn,
                "preferredCurrency" to preferred.code,
            ),
        ) { erp ->
            erp.copy(customers = listOf(account) + erp.customers)
        }
        showMessage("Customer $code added")
    }

    fun addContract(customerName: String, saltGrade: SaltGrade, contractedMt: Double, tierPriceAfn: Double, validUntil: String) {
        if (customerName.isBlank() || contractedMt <= 0) return
        val code = "CTR-${LocalDate.now().year}-${(5 + _uiState.value.erp.contracts.size).toString().padStart(2, '0')}"
        val cleanValidUntil = validUntil.ifBlank { "2027-12-31" }
        val contract = TonnageContract(
            id = "ctr-${UUID.randomUUID().toString().take(8)}",
            contractCode = code,
            customerName = customerName.trim(),
            saltGrade = saltGrade,
            contractedMt = contractedMt,
            deliveredMt = 0.0,
            tierPriceAfnPerMt = tierPriceAfn,
            currency = CurrencyCode.AFN,
            validUntil = cleanValidUntil,
            status = "ACTIVE",
        )
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "contracts",
            auditRef = code,
            auditAction = "CREATE",
            auditSummary = "Signed contract $code for $customerName ($contractedMt MT)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "contract",
                "customerName" to customerName.trim(),
                "saltGrade" to saltGrade.name,
                "contractedMt" to contractedMt,
                "tierPriceAfnPerMt" to tierPriceAfn,
                "validUntil" to cleanValidUntil,
            ),
        ) { erp ->
            erp.copy(contracts = listOf(contract) + erp.contracts)
        }
        showMessage("Contract $code created")
    }

    // ─── Remaining Operations, Governance & HR/HSE Modules ────────────

    fun addQcTest(batchCode: String, saltGrade: SaltGrade, purity: Double, moisture: Double, iodine: Double, insoluble: Double) {
        val code = "QC-${LocalDate.now().year}-${503 + _uiState.value.erp.qcLabTests.size}"
        val isIodized = saltGrade.name.startsWith("REFINED_IODIZED")
        val status = if (isIodized) {
            if (purity >= 97.0 && moisture <= 3.0 && iodine in 30.0..60.0 && insoluble <= 0.5) {
                "PASS_FOOD_GRADE"
            } else {
                "FAIL_REPROCESS"
            }
        } else {
            if (purity >= 92.0 && moisture <= 3.0 && insoluble <= 0.5) {
                "PASS_INDUSTRIAL"
            } else {
                "FAIL_REPROCESS"
            }
        }
        val cleanBatchCode = batchCode.ifBlank { "BATCH-GEN" }
        val test = QcLabTest(
            testCode = code,
            batchCode = cleanBatchCode,
            saltGrade = saltGrade.name,
            naClPurityPct = purity,
            moisturePct = moisture,
            iodinePpm = iodine,
            insolublePct = insoluble,
            status = status,
            testedBy = _uiState.value.session?.fullName ?: "Lab Officer",
            testedAt = Instant.now().toString(),
        )
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "qc_lab_tests",
            auditRef = code,
            auditAction = "CREATE",
            auditSummary = "QC test $code (${test.status}) — NaCl $purity%",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "qc",
                "batchCode" to cleanBatchCode,
                "saltGrade" to saltGrade.name,
                "naClPurityPct" to purity,
                "moisturePct" to moisture,
                "iodinePpm" to iodine,
                "insolublePct" to insoluble,
            ),
        ) { erp ->
            erp.copy(qcLabTests = listOf(test) + erp.qcLabTests)
        }
        showMessage("QC Lab Test $code: ${test.status}")
    }

    fun addConsumableOrAdjust(skuCode: String, deltaQty: Double) {
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "consumables",
            auditRef = skuCode,
            auditAction = "ADJUST",
            auditSummary = "Adjusted $skuCode by $deltaQty",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "consumable-adjust",
                "skuCode" to skuCode,
                "deltaQty" to deltaQty,
                "direction" to if (deltaQty >= 0) "restock" else "issue",
            ),
        ) { erp ->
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
        val cleanUnit = unit.ifBlank { "pcs" }
        val item = ConsumableItem(sku, itemName.trim(), category, cleanUnit, qty, reorder, unitCost)
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "consumables",
            auditRef = sku,
            auditAction = "CREATE",
            auditSummary = "Added consumable $itemName",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "consumable",
                "itemName" to itemName.trim(),
                "category" to category,
                "unit" to cleanUnit,
                "stockQty" to qty,
                "reorderLevel" to reorder,
                "unitCostAfn" to unitCost,
            ),
        ) { erp ->
            erp.copy(consumables = listOf(item) + erp.consumables)
        }
        showMessage("Item $sku added to stores")
    }

    fun addExportShipment(customsDecl: String, borderPost: String, buyer: String, plate: String, tonnageMt: Double, freightAfn: Double) {
        if (buyer.isBlank() || tonnageMt <= 0) return
        val code = "EXP-${LocalDate.now().year}-${73 + _uiState.value.erp.exportShipments.size}"
        val cleanDecl = customsDecl.ifBlank { "AFG-CUS-$code" }
        val cleanPlate = plate.trim().uppercase()
        val shipment = ExportShipment(
            shipmentCode = code,
            customsDeclNo = cleanDecl,
            borderPost = borderPost,
            buyerName = buyer.trim(),
            truckPlate = cleanPlate,
            tonnageMt = tonnageMt,
            freightAfn = freightAfn,
            status = "AT_MINE",
            updatedAt = Instant.now().toString(),
        )
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "export_shipments",
            auditRef = code,
            auditAction = "CREATE",
            auditSummary = "Created export shipment $code ($borderPost)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "export",
                "customsDeclNo" to cleanDecl,
                "borderPost" to borderPost,
                "buyerName" to buyer.trim(),
                "truckPlate" to cleanPlate,
                "tonnageMt" to tonnageMt,
                "freightAfn" to freightAfn,
            ),
        ) { erp ->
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "export_shipments",
            auditRef = shipmentCode,
            auditAction = "ADVANCE",
            auditSummary = "Advanced shipment $shipmentCode status",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "export-advance",
                "shipmentCode" to shipmentCode,
            ),
        ) { erp ->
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "journals",
            auditRef = num,
            auditAction = "CREATE",
            auditSummary = "Posted journal $num ($debitCode / $creditCode: $amountAfn AFN)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "journal",
                "memo" to memo.trim(),
                "debitAccountCode" to debitCode,
                "creditAccountCode" to creditCode,
                "amountAfn" to amountAfn,
            ),
        ) { erp ->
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
        val cleanReceipt = receiptRef.ifBlank { "RCP-$code" }
        val exp = MineExpense(code, category, description.trim(), payee.trim(), amountAfn, "1010", cleanReceipt, LocalDate.now().toString())
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "mine_expenses",
            auditRef = code,
            auditAction = "CREATE",
            auditSummary = "Recorded mine expense $code ($amountAfn AFN)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "expense",
                "category" to category,
                "description" to description.trim(),
                "payee" to payee.trim(),
                "amountAfn" to amountAfn,
                "paymentAccountCode" to "1010",
                "receiptRef" to cleanReceipt,
            ),
        ) { erp ->
            erp.copy(mineExpenses = listOf(exp) + erp.mineExpenses)
        }
        showMessage("Expense $code recorded")
    }

    fun addSupplierBill(supplier: String, category: String, amountAfn: Double, dueDate: String) {
        if (supplier.isBlank() || amountAfn <= 0) return
        val num = "BILL-${LocalDate.now().year}-${120 + _uiState.value.erp.supplierBills.size}"
        val cleanDueDate = dueDate.ifBlank { LocalDate.now().plusDays(15).toString() }
        val bill = SupplierBill(num, supplier.trim(), category, amountAfn, cleanDueDate, "UNPAID", "")
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "supplier_bills",
            auditRef = num,
            auditAction = "CREATE",
            auditSummary = "Logged supplier bill $num ($supplier)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "bill",
                "supplierName" to supplier.trim(),
                "category" to category,
                "amountAfn" to amountAfn,
                "dueDate" to cleanDueDate,
            ),
        ) { erp ->
            erp.copy(supplierBills = listOf(bill) + erp.supplierBills)
        }
        showMessage("Supplier bill $num added")
    }

    fun paySupplierBill(billNumber: String, paymentRef: String) {
        val cleanRef = paymentRef.ifBlank { "CASH-PAID" }
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "supplier_bills",
            auditRef = billNumber,
            auditAction = "PAY",
            auditSummary = "Paid supplier bill $billNumber ($cleanRef)",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "pay-bill",
                "billNumber" to billNumber,
                "paymentRef" to cleanRef,
                "paymentAccountCode" to "1000",
            ),
        ) { erp ->
            erp.copy(
                supplierBills = erp.supplierBills.map {
                    if (it.billNumber == billNumber) it.copy(status = "PAID", paymentRef = cleanRef) else it
                }
            )
        }
        showMessage("Bill $billNumber marked PAID")
    }

    fun payGovernmentObligation(code: String, amountAfn: Double) {
        if (amountAfn <= 0) return
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "government_obligations",
            auditRef = code,
            auditAction = "PAY",
            auditSummary = "Recorded $amountAfn AFN progress on $code",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "gov-pay",
                "obligationCode" to code,
                "amountAfn" to amountAfn,
            ),
        ) { erp ->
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
        val syncId = UUID.randomUUID().toString()
        mutateState(
            auditTable = "payroll",
            auditRef = emp.employeeCode,
            auditAction = "PAY",
            auditSummary = "Paid net salary ${emp.netPayableAfn} AFN to ${emp.fullName}",
            pendingSyncId = syncId,
            pendingType = "OPERATION",
            pendingPayload = mapOf(
                "action" to "pay-salary",
                "employeeCode" to emp.employeeCode,
            ),
        ) { erp ->
            erp.copy(
                payrollRecords = erp.payrollRecords.map {
                    if (it.id == employeeId) it.copy(salaryStatus = "PAID", netPayableAfn = 0.0) else it
                }
            )
        }
        showMessage("Salary marked PAID for ${emp.fullName}")
    }

    // ─── Module 5: Full 27-Collection Admin Master Data Manager ───────

    fun adminUpdateRecord(entity: String, key: String, data: Map<String, String>) {
        if (_uiState.value.session?.role != UserRole.MINE_OWNER) {
            showMessage("Only the Mine Owner (Admin) can edit records")
            return
        }
        val syncId = UUID.randomUUID().toString()
        val payload = AdminRecordMutationRequest(
            action = "update",
            entity = entity,
            key = key,
            data = data,
        )
        mutateState(
            auditTable = entity,
            auditRef = key,
            auditAction = "ADMIN_UPDATE",
            auditSummary = "Admin updated $entity record ($key)",
            pendingSyncId = syncId,
            pendingType = "ADMIN_RECORD_MUTATION",
            pendingPayload = payload,
        ) { erp ->
            when (entity) {
                "zones" -> erp.copy(
                    zones = erp.zones.map { z ->
                        if (z.code == key || z.id == key) {
                            z.copy(
                                nameEn = data["nameEn"] ?: z.nameEn,
                                nameFa = data["nameFa"] ?: z.nameFa,
                                namePs = data["namePs"] ?: z.namePs,
                                region = data["region"] ?: z.region,
                                zoneType = data["zoneType"] ?: z.zoneType,
                                gpsCoords = data["gpsCoords"] ?: z.gpsCoords,
                                dailyTargetMt = data["dailyTargetMt"]?.toDoubleOrNull() ?: z.dailyTargetMt,
                                todayExtractedMt = data["todayExtractedMt"]?.toDoubleOrNull() ?: z.todayExtractedMt,
                                estimatedReservesMt = data["estimatedReservesMt"]?.toDoubleOrNull() ?: z.estimatedReservesMt,
                                isActive = data["isActive"]?.toBooleanStrictOrNull() ?: z.isActive,
                            )
                        } else z
                    }
                )
                "fleetAssets" -> erp.copy(
                    fleetAssets = erp.fleetAssets.map { f ->
                        if (f.id == key || f.assetCode == key) {
                            f.copy(
                                name = data["name"] ?: f.name,
                                category = data["category"] ?: f.category,
                                status = data["status"] ?: f.status,
                                engineHours = data["engineHours"]?.toDoubleOrNull() ?: f.engineHours,
                                nextServiceHours = data["nextServiceHours"]?.toDoubleOrNull() ?: f.nextServiceHours,
                                downtimeHoursMonth = data["downtimeHoursMonth"]?.toDoubleOrNull() ?: f.downtimeHoursMonth,
                                lastServiceDate = data["lastServiceDate"] ?: f.lastServiceDate,
                                lastNote = data["lastNote"] ?: f.lastNote,
                            )
                        } else f
                    }
                )
                "extractionLogs" -> erp.copy(
                    extractionLogs = erp.extractionLogs.map { l ->
                        if (l.id == key || l.clientSyncId == key) {
                            l.copy(
                                zoneCode = data["zoneCode"] ?: l.zoneCode,
                                shiftCode = data["shiftCode"] ?: l.shiftCode,
                                logDate = data["logDate"] ?: l.logDate,
                                rawTonnageMt = data["rawTonnageMt"]?.toDoubleOrNull() ?: l.rawTonnageMt,
                                crewLeadName = data["crewLeadName"] ?: l.crewLeadName,
                                equipmentCode = data["equipmentCode"] ?: l.equipmentCode,
                                fuelUsedL = data["fuelUsedL"]?.toDoubleOrNull() ?: l.fuelUsedL,
                                engineHoursDelta = data["engineHoursDelta"]?.toDoubleOrNull() ?: l.engineHoursDelta,
                                moisturePct = data["moisturePct"]?.toDoubleOrNull() ?: l.moisturePct,
                                notes = data["notes"] ?: l.notes,
                            )
                        } else l
                    }
                )
                "weighbridgeTickets" -> erp.copy(
                    weighbridgeTickets = erp.weighbridgeTickets.map { t ->
                        if (t.id == key || t.ticketNumber == key) {
                            val gross = data["grossWeightKg"]?.toDoubleOrNull() ?: t.grossWeightKg
                            val tare = data["tareWeightKg"]?.toDoubleOrNull() ?: t.tareWeightKg
                            val net = (gross - tare).coerceAtLeast(1.0)
                            val st = data["status"]?.let { s -> TicketStatus.entries.firstOrNull { it.name == s } } ?: t.status
                            t.copy(
                                truckPlate = data["truckPlate"] ?: t.truckPlate,
                                driverName = data["driverName"] ?: t.driverName,
                                driverTazkira = data["driverTazkira"] ?: t.driverTazkira,
                                counterpartyName = data["counterpartyName"] ?: t.counterpartyName,
                                grossWeightKg = gross,
                                tareWeightKg = tare,
                                netWeightKg = net,
                                unitPriceAfnPerMt = data["unitPriceAfnPerMt"]?.toDoubleOrNull() ?: t.unitPriceAfnPerMt,
                                status = st,
                            )
                        } else t
                    }
                )
                "warehouses" -> erp.copy(
                    warehouses = erp.warehouses.map { w ->
                        if (w.code == key || w.id == key) {
                            w.copy(
                                nameEn = data["nameEn"] ?: w.nameEn,
                                nameFa = data["nameFa"] ?: w.nameFa,
                                namePs = data["namePs"] ?: w.namePs,
                                locationType = data["locationType"] ?: w.locationType,
                                capacityMt = data["capacityMt"]?.toDoubleOrNull() ?: w.capacityMt,
                            )
                        } else w
                    }
                )
                "warehouseStock" -> erp.copy(
                    warehouseStock = erp.warehouseStock.map { s ->
                        if ("${s.warehouseCode}::${s.saltGrade.name}" == key) {
                            s.copy(quantityMt = data["quantityMt"]?.toDoubleOrNull() ?: s.quantityMt)
                        } else s
                    }
                )
                "processingBatches" -> erp.copy(
                    processingBatches = erp.processingBatches.map { b ->
                        if (b.id == key || b.batchCode == key) {
                            val intake = data["intakeTonnageMt"]?.toDoubleOrNull() ?: b.intakeTonnageMt
                            val output = data["outputTonnageMt"]?.toDoubleOrNull() ?: b.outputTonnageMt
                            b.copy(
                                warehouseCode = data["warehouseCode"] ?: b.warehouseCode,
                                intakeTonnageMt = intake,
                                outputTonnageMt = output,
                                shrinkageMt = (intake - output).coerceAtLeast(0.0),
                                iodinePpm = data["iodinePpm"]?.toDoubleOrNull() ?: b.iodinePpm,
                                moistureAfterPct = data["moistureAfterPct"]?.toDoubleOrNull() ?: b.moistureAfterPct,
                                supervisorName = data["supervisorName"] ?: b.supervisorName,
                            )
                        } else b
                    }
                )
                "inventoryTransfers" -> erp.copy(
                    inventoryTransfers = erp.inventoryTransfers.map { t ->
                        if (t.id == key || t.transferCode == key) {
                            t.copy(
                                fromWarehouseCode = data["fromWarehouseCode"] ?: t.fromWarehouseCode,
                                toWarehouseCode = data["toWarehouseCode"] ?: t.toWarehouseCode,
                                quantityMt = data["quantityMt"]?.toDoubleOrNull() ?: t.quantityMt,
                                reason = data["reason"] ?: t.reason,
                            )
                        } else t
                    }
                )
                "customers" -> erp.copy(
                    customers = erp.customers.map { c ->
                        if (c.code == key || c.id == key) {
                            c.copy(
                                companyName = data["companyName"] ?: c.companyName,
                                customerType = data["customerType"] ?: c.customerType,
                                phone = data["phone"] ?: c.phone,
                                creditLimitAfn = data["creditLimitAfn"]?.toDoubleOrNull() ?: c.creditLimitAfn,
                                outstandingAfn = data["outstandingAfn"]?.toDoubleOrNull() ?: c.outstandingAfn,
                            )
                        } else c
                    }
                )
                "contracts" -> erp.copy(
                    contracts = erp.contracts.map { c ->
                        if (c.contractCode == key || c.id == key) {
                            c.copy(
                                customerName = data["customerName"] ?: c.customerName,
                                contractedMt = data["contractedMt"]?.toDoubleOrNull() ?: c.contractedMt,
                                deliveredMt = data["deliveredMt"]?.toDoubleOrNull() ?: c.deliveredMt,
                                tierPriceAfnPerMt = data["tierPriceAfnPerMt"]?.toDoubleOrNull() ?: c.tierPriceAfnPerMt,
                                validUntil = data["validUntil"] ?: c.validUntil,
                                status = data["status"] ?: c.status,
                            )
                        } else c
                    }
                )
                "invoices" -> erp.copy(
                    invoices = erp.invoices.map { i ->
                        if (i.invoiceNumber == key || i.id == key) {
                            i.copy(
                                customerName = data["customerName"] ?: i.customerName,
                                ticketNumber = data["ticketNumber"] ?: i.ticketNumber,
                                quantityMt = data["quantityMt"]?.toDoubleOrNull() ?: i.quantityMt,
                                totalAfn = data["totalAfn"]?.toDoubleOrNull() ?: i.totalAfn,
                                paidAfn = data["paidAfn"]?.toDoubleOrNull() ?: i.paidAfn,
                                status = data["status"] ?: i.status,
                            )
                        } else i
                    }
                )
                "financialLedger" -> erp.copy(
                    financialLedger = erp.financialLedger.map { f ->
                        if (f.id == key || f.clientSyncId == key) {
                            val amt = data["amount"]?.toDoubleOrNull() ?: f.amount
                            val equiv = if (f.currency == CurrencyCode.USD) amt * f.lockedUsdToAfn else amt
                            f.copy(
                                entryType = data["entryType"] ?: f.entryType,
                                counterparty = data["counterparty"] ?: f.counterparty,
                                amount = amt,
                                amountAfnEquiv = equiv,
                                method = data["method"] ?: f.method,
                                hawalaSarafName = data["hawalaSarafName"] ?: f.hawalaSarafName,
                                hawalaCode = data["hawalaCode"] ?: f.hawalaCode,
                            )
                        } else f
                    }
                )
                "mompRoyalties" -> erp.copy(
                    mompRoyalties = erp.mompRoyalties.map { r ->
                        if (r.id == key || r.periodLabel == key) {
                            r.copy(
                                extractedMt = data["extractedMt"]?.toDoubleOrNull() ?: r.extractedMt,
                                exportedMt = data["exportedMt"]?.toDoubleOrNull() ?: r.exportedMt,
                                royaltyRateAfnPerMt = data["royaltyRateAfnPerMt"]?.toDoubleOrNull() ?: r.royaltyRateAfnPerMt,
                                totalRoyaltyAfn = data["totalRoyaltyAfn"]?.toDoubleOrNull() ?: r.totalRoyaltyAfn,
                                customsBorderRef = data["customsBorderRef"] ?: r.customsBorderRef,
                                status = data["status"] ?: r.status,
                            )
                        } else r
                    }
                )
                "mineExpenses" -> erp.copy(
                    mineExpenses = erp.mineExpenses.map { e ->
                        if (e.expenseCode == key) {
                            e.copy(
                                category = data["category"] ?: e.category,
                                description = data["description"] ?: e.description,
                                payee = data["payee"] ?: e.payee,
                                amountAfn = data["amountAfn"]?.toDoubleOrNull() ?: e.amountAfn,
                                paymentAccountCode = data["paymentAccountCode"] ?: e.paymentAccountCode,
                                receiptRef = data["receiptRef"] ?: e.receiptRef,
                            )
                        } else e
                    }
                )
                "glAccounts" -> erp.copy(
                    glAccounts = erp.glAccounts.map { a ->
                        if (a.code == key) {
                            a.copy(
                                name = data["name"] ?: a.name,
                                accountType = data["accountType"] ?: a.accountType,
                            )
                        } else a
                    }
                )
                "journals" -> erp.copy(
                    journals = erp.journals.map { j ->
                        if (j.entryNumber == key) {
                            j.copy(
                                memo = data["memo"] ?: j.memo,
                                debitAccountCode = data["debitAccountCode"] ?: j.debitAccountCode,
                                creditAccountCode = data["creditAccountCode"] ?: j.creditAccountCode,
                                amountAfn = data["amountAfn"]?.toDoubleOrNull() ?: j.amountAfn,
                            )
                        } else j
                    }
                )
                "supplierBills" -> erp.copy(
                    supplierBills = erp.supplierBills.map { b ->
                        if (b.billNumber == key) {
                            b.copy(
                                supplierName = data["supplierName"] ?: b.supplierName,
                                category = data["category"] ?: b.category,
                                amountAfn = data["amountAfn"]?.toDoubleOrNull() ?: b.amountAfn,
                                dueDate = data["dueDate"] ?: b.dueDate,
                                status = data["status"] ?: b.status,
                                paymentRef = data["paymentRef"] ?: b.paymentRef,
                            )
                        } else b
                    }
                )
                "qcLabTests" -> erp.copy(
                    qcLabTests = erp.qcLabTests.map { q ->
                        if (q.testCode == key) {
                            q.copy(
                                batchCode = data["batchCode"] ?: q.batchCode,
                                saltGrade = data["saltGrade"] ?: q.saltGrade,
                                naClPurityPct = data["naClPurityPct"]?.toDoubleOrNull() ?: q.naClPurityPct,
                                moisturePct = data["moisturePct"]?.toDoubleOrNull() ?: q.moisturePct,
                                iodinePpm = data["iodinePpm"]?.toDoubleOrNull() ?: q.iodinePpm,
                                insolublePct = data["insolublePct"]?.toDoubleOrNull() ?: q.insolublePct,
                                status = data["status"] ?: q.status,
                            )
                        } else q
                    }
                )
                "exportShipments" -> erp.copy(
                    exportShipments = erp.exportShipments.map { s ->
                        if (s.shipmentCode == key) {
                            s.copy(
                                customsDeclNo = data["customsDeclNo"] ?: s.customsDeclNo,
                                borderPost = data["borderPost"] ?: s.borderPost,
                                buyerName = data["buyerName"] ?: s.buyerName,
                                truckPlate = data["truckPlate"] ?: s.truckPlate,
                                tonnageMt = data["tonnageMt"]?.toDoubleOrNull() ?: s.tonnageMt,
                                freightAfn = data["freightAfn"]?.toDoubleOrNull() ?: s.freightAfn,
                                status = data["status"] ?: s.status,
                            )
                        } else s
                    }
                )
                "consumables" -> erp.copy(
                    consumables = erp.consumables.map { c ->
                        if (c.skuCode == key) {
                            c.copy(
                                itemName = data["itemName"] ?: c.itemName,
                                category = data["category"] ?: c.category,
                                unit = data["unit"] ?: c.unit,
                                stockQty = data["stockQty"]?.toDoubleOrNull() ?: c.stockQty,
                                reorderLevel = data["reorderLevel"]?.toDoubleOrNull() ?: c.reorderLevel,
                                unitCostAfn = data["unitCostAfn"]?.toDoubleOrNull() ?: c.unitCostAfn,
                            )
                        } else c
                    }
                )
                "governmentObligations" -> erp.copy(
                    governmentObligations = erp.governmentObligations.map { o ->
                        if (o.obligationCode == key) {
                            o.copy(
                                title = data["title"] ?: o.title,
                                obligationType = data["obligationType"] ?: o.obligationType,
                                category = data["category"] ?: o.category,
                                ministryOrAgency = data["ministryOrAgency"] ?: o.ministryOrAgency,
                                budgetOrDueAfn = data["budgetOrDueAfn"]?.toDoubleOrNull() ?: o.budgetOrDueAfn,
                                paidOrSpentAfn = data["paidOrSpentAfn"]?.toDoubleOrNull() ?: o.paidOrSpentAfn,
                                dueDate = data["dueDate"] ?: o.dueDate,
                                status = data["status"] ?: o.status,
                                referenceDoc = data["referenceDoc"] ?: o.referenceDoc,
                            )
                        } else o
                    }
                )
                "payrollRecords" -> erp.copy(
                    payrollRecords = erp.payrollRecords.map { p ->
                        if (p.employeeCode == key || p.id == key) {
                            val days = data["daysWorked"]?.toIntOrNull() ?: p.daysWorked
                            val wage = data["dailyWageAfn"]?.toDoubleOrNull() ?: p.dailyWageAfn
                            val bonus = data["tonBonusAfn"]?.toDoubleOrNull() ?: p.tonBonusAfn
                            val adv = data["advancesDeductionAfn"]?.toDoubleOrNull() ?: p.advancesDeductionAfn
                            val status = data["salaryStatus"] ?: p.salaryStatus
                            val net = if (status == "PAID") 0.0 else (days * wage + bonus + p.overtimeAfn - adv).coerceAtLeast(0.0)
                            p.copy(
                                fullName = data["fullName"] ?: p.fullName,
                                tazkiraNo = data["tazkiraNo"] ?: p.tazkiraNo,
                                roleTitle = data["roleTitle"] ?: p.roleTitle,
                                daysWorked = days,
                                dailyWageAfn = wage,
                                tonBonusAfn = bonus,
                                advancesDeductionAfn = adv,
                                salaryStatus = status,
                                netPayableAfn = net,
                            )
                        } else p
                    }
                )
                "attendanceRecords" -> erp.copy(
                    attendanceRecords = erp.attendanceRecords.map { a ->
                        if (a.id == key || a.clientSyncId == key) {
                            a.copy(
                                employeeCode = data["employeeCode"] ?: a.employeeCode,
                                fullName = data["fullName"] ?: a.fullName,
                                shiftCode = data["shiftCode"] ?: a.shiftCode,
                                status = data["status"] ?: a.status,
                            )
                        } else a
                    }
                )
                "ppeIssuances" -> erp.copy(
                    ppeIssuances = erp.ppeIssuances.map { p ->
                        if (p.id == key) {
                            p.copy(
                                employeeCode = data["employeeCode"] ?: p.employeeCode,
                                fullName = data["fullName"] ?: p.fullName,
                                items = data["items"] ?: p.items,
                                issuedDate = data["issuedDate"] ?: p.issuedDate,
                                inspector = data["inspector"] ?: p.inspector,
                            )
                        } else p
                    }
                )
                "hseIncidents" -> erp.copy(
                    hseIncidents = erp.hseIncidents.map { h ->
                        if (h.id == key || h.clientSyncId == key) {
                            h.copy(
                                zoneCode = data["zoneCode"] ?: h.zoneCode,
                                incidentType = data["incidentType"] ?: h.incidentType,
                                severity = data["severity"] ?: h.severity,
                                description = data["description"] ?: h.description,
                                ppeCompliant = data["ppeCompliant"]?.toBooleanStrictOrNull() ?: h.ppeCompliant,
                                reportedBy = data["reportedBy"] ?: h.reportedBy,
                            )
                        } else h
                    }
                )
                "operators" -> erp.copy(
                    operators = erp.operators.map { op ->
                        if (op.email.equals(key, ignoreCase = true)) {
                            val roleEnum = data["role"]?.let { r -> UserRole.entries.firstOrNull { it.name == r } } ?: op.role
                            op.copy(
                                fullName = data["fullName"] ?: op.fullName,
                                phone = data["phone"] ?: op.phone,
                                role = roleEnum,
                                isActive = data["isActive"]?.toBooleanStrictOrNull() ?: op.isActive,
                            )
                        } else op
                    }
                )
                "auditLogs" -> erp.copy(
                    auditLogs = erp.auditLogs.map { a ->
                        if (a.id == key) {
                            a.copy(
                                tableName = data["tableName"] ?: a.tableName,
                                recordRef = data["recordRef"] ?: a.recordRef,
                                action = data["action"] ?: a.action,
                                summary = data["summary"] ?: a.summary,
                                actorName = data["actorName"] ?: a.actorName,
                            )
                        } else a
                    }
                )
                else -> erp
            }
        }
        showMessage("Updated $key")
    }

    fun adminDeleteRecord(entity: String, key: String) {
        if (_uiState.value.session?.role != UserRole.MINE_OWNER) {
            showMessage("Only the Mine Owner (Admin) can delete records")
            return
        }
        val syncId = UUID.randomUUID().toString()
        val payload = AdminRecordMutationRequest(
            action = "delete",
            entity = entity,
            key = key,
        )
        mutateState(
            auditTable = entity,
            auditRef = key,
            auditAction = "ADMIN_DELETE",
            auditSummary = "Admin deleted $entity record ($key)",
            pendingSyncId = syncId,
            pendingType = "ADMIN_RECORD_MUTATION",
            pendingPayload = payload,
        ) { erp ->
            when (entity) {
                "zones" -> erp.copy(zones = erp.zones.filterNot { it.code == key || it.id == key })
                "fleetAssets" -> erp.copy(fleetAssets = erp.fleetAssets.filterNot { it.id == key || it.assetCode == key })
                "extractionLogs" -> erp.copy(extractionLogs = erp.extractionLogs.filterNot { it.id == key || it.clientSyncId == key })
                "weighbridgeTickets" -> erp.copy(weighbridgeTickets = erp.weighbridgeTickets.filterNot { it.id == key || it.ticketNumber == key })
                "warehouses" -> erp.copy(warehouses = erp.warehouses.filterNot { it.code == key || it.id == key })
                "warehouseStock" -> erp.copy(warehouseStock = erp.warehouseStock.filterNot { "${it.warehouseCode}::${it.saltGrade.name}" == key })
                "processingBatches" -> erp.copy(processingBatches = erp.processingBatches.filterNot { it.id == key || it.batchCode == key })
                "inventoryTransfers" -> erp.copy(inventoryTransfers = erp.inventoryTransfers.filterNot { it.id == key || it.transferCode == key })
                "customers" -> erp.copy(customers = erp.customers.filterNot { it.code == key || it.id == key })
                "contracts" -> erp.copy(contracts = erp.contracts.filterNot { it.contractCode == key || it.id == key })
                "invoices" -> erp.copy(invoices = erp.invoices.filterNot { it.invoiceNumber == key || it.id == key })
                "financialLedger" -> erp.copy(financialLedger = erp.financialLedger.filterNot { it.id == key || it.clientSyncId == key })
                "mompRoyalties" -> erp.copy(mompRoyalties = erp.mompRoyalties.filterNot { it.id == key || it.periodLabel == key })
                "mineExpenses" -> erp.copy(mineExpenses = erp.mineExpenses.filterNot { it.expenseCode == key })
                "glAccounts" -> erp.copy(glAccounts = erp.glAccounts.filterNot { it.code == key })
                "journals" -> erp.copy(journals = erp.journals.filterNot { it.entryNumber == key })
                "supplierBills" -> erp.copy(supplierBills = erp.supplierBills.filterNot { it.billNumber == key })
                "qcLabTests" -> erp.copy(qcLabTests = erp.qcLabTests.filterNot { it.testCode == key })
                "exportShipments" -> erp.copy(exportShipments = erp.exportShipments.filterNot { it.shipmentCode == key })
                "consumables" -> erp.copy(consumables = erp.consumables.filterNot { it.skuCode == key })
                "governmentObligations" -> erp.copy(governmentObligations = erp.governmentObligations.filterNot { it.obligationCode == key })
                "payrollRecords" -> erp.copy(payrollRecords = erp.payrollRecords.filterNot { it.employeeCode == key || it.id == key })
                "attendanceRecords" -> erp.copy(attendanceRecords = erp.attendanceRecords.filterNot { it.id == key || it.clientSyncId == key })
                "ppeIssuances" -> erp.copy(ppeIssuances = erp.ppeIssuances.filterNot { it.id == key })
                "hseIncidents" -> erp.copy(hseIncidents = erp.hseIncidents.filterNot { it.id == key || it.clientSyncId == key })
                "operators" -> erp.copy(operators = erp.operators.filterNot { it.email.equals(key, ignoreCase = true) })
                "auditLogs" -> erp.copy(auditLogs = erp.auditLogs.filterNot { it.id == key })
                else -> erp
            }
        }
        showMessage("Deleted $key")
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
