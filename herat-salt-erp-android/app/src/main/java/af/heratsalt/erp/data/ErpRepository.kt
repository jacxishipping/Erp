package af.heratsalt.erp.data

import android.content.Context
import af.heratsalt.erp.data.local.ErpDatabase
import af.heratsalt.erp.data.local.ErpSnapshotEntity
import af.heratsalt.erp.data.local.PendingSyncEntity
import af.heratsalt.erp.data.remote.*
import af.heratsalt.erp.data.security.SecureVault
import af.heratsalt.erp.domain.SeedData
import af.heratsalt.erp.model.*
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

data class SyncOutcome(
    val syncedCount: Int,
    val pulledFreshState: Boolean,
    val errorMessage: String? = null,
)

class ErpRepository(context: Context) {
    private val appContext = context.applicationContext
    private val db = ErpDatabase.getInstance(appContext)
    private val dao = db.erpDao()
    val vault = SecureVault(appContext)
    private val gson = Gson()

    internal fun buildApiService(): ErpApiService {
        val client = OkHttpClient.Builder()
            .connectTimeout(8, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val token = vault.getJwtToken()
                val reqBuilder = chain.request().newBuilder()
                    .header("Accept", "application/json")
                if (!token.isNullOrBlank()) {
                    reqBuilder.header("Authorization", "Bearer $token")
                }
                chain.proceed(reqBuilder.build())
            }
            .build()

        val baseUrl = vault.getServerUrl().let { if (it.endsWith("/")) it else "$it/" }
        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()
            .create(ErpApiService::class.java)
    }

    suspend fun loadState(): ErpServerState = withContext(Dispatchers.IO) {
        val snap = dao.getSnapshot()
        if (snap != null) {
            runCatching { gson.fromJson(snap.stateJson, ErpServerState::class.java) }
                .getOrElse { SeedData.initialState() }
        } else {
            val seed = SeedData.initialState()
            saveState(seed)
            seed
        }
    }

    suspend fun saveState(state: ErpServerState) = withContext(Dispatchers.IO) {
        dao.saveSnapshot(
            ErpSnapshotEntity(
                id = 1,
                stateJson = gson.toJson(state),
                updatedAtMillis = System.currentTimeMillis(),
            )
        )
    }

    suspend fun pendingCount(): Int = withContext(Dispatchers.IO) {
        dao.getPendingCount()
    }

    suspend fun enqueuePending(clientSyncId: String, recordType: String, payload: Any) =
        withContext(Dispatchers.IO) {
            dao.enqueuePending(
                PendingSyncEntity(
                    clientSyncId = clientSyncId,
                    recordType = recordType,
                    payloadJson = gson.toJson(payload),
                    createdAtMillis = System.currentTimeMillis(),
                )
            )
        }

    suspend fun loginRemote(email: String, password: String): Result<OperatorSession> =
        withContext(Dispatchers.IO) {
            runCatching {
                val response = buildApiService().login(LoginRequest(email.trim().lowercase(), password))
                if (!response.isSuccessful || response.body() == null) {
                    val code = response.code()
                    throw IllegalStateException(
                        when (code) {
                            401 -> "Invalid email or password"
                            503 -> "Server auth unavailable"
                            else -> "Server returned HTTP $code"
                        }
                    )
                }
                val body = response.body()!!
                vault.saveJwtToken(body.token)
                val session = OperatorSession(
                    id = body.user.id,
                    email = email.trim().lowercase(),
                    fullName = body.user.fullName,
                    role = body.user.role,
                    preferredLang = LangCode.fromCode(body.user.preferredLang),
                    isOfflineSession = false,
                )
                vault.saveSession(session)
                session
            }
        }

    suspend fun syncWithServer(simulateOffline: Boolean): SyncOutcome = withContext(Dispatchers.IO) {
        if (simulateOffline) {
            return@withContext SyncOutcome(0, false, "Offline site mode active")
        }
        val token = vault.getJwtToken()
        if (token.isNullOrBlank()) {
            return@withContext SyncOutcome(0, false, "Offline field session (local only)")
        }

        val api = runCatching { buildApiService() }.getOrElse {
            return@withContext SyncOutcome(0, false, "Invalid server URL")
        }

        var syncedTotal = 0
        try {
            val pending = dao.getPendingItems()
            if (pending.isNotEmpty()) {
                val tickets = mutableListOf<WeighbridgeTicket>()
                val extractions = mutableListOf<ExtractionLog>()
                val attendance = mutableListOf<AttendanceRecord>()
                val hse = mutableListOf<HseIncident>()
                val ops = mutableListOf<PendingSyncEntity>()
                val zoneUpserts = mutableListOf<PendingSyncEntity>()
                val zoneDeletes = mutableListOf<PendingSyncEntity>()
                val adminMutations = mutableListOf<PendingSyncEntity>()
                val fxUpdates = mutableListOf<PendingSyncEntity>()
                val companySettings = mutableListOf<PendingSyncEntity>()
                val voidTickets = mutableListOf<PendingSyncEntity>()
                val fleetUpdates = mutableListOf<PendingSyncEntity>()
                val processingBatches = mutableListOf<PendingSyncEntity>()
                val inventoryTransfers = mutableListOf<PendingSyncEntity>()
                val financeEntries = mutableListOf<PendingSyncEntity>()
                val royaltyUpdates = mutableListOf<PendingSyncEntity>()
                val invoicePayments = mutableListOf<PendingSyncEntity>()

                for (item in pending) {
                    when (item.recordType) {
                        "TICKET" -> runCatching {
                            tickets.add(gson.fromJson(item.payloadJson, WeighbridgeTicket::class.java))
                        }
                        "EXTRACTION" -> runCatching {
                            extractions.add(gson.fromJson(item.payloadJson, ExtractionLog::class.java))
                        }
                        "ATTENDANCE" -> runCatching {
                            attendance.add(gson.fromJson(item.payloadJson, AttendanceRecord::class.java))
                        }
                        "HSE" -> runCatching {
                            hse.add(gson.fromJson(item.payloadJson, HseIncident::class.java))
                        }
                        "OPERATION" -> ops.add(item)
                        "ZONE_UPSERT" -> zoneUpserts.add(item)
                        "ZONE_DELETE" -> zoneDeletes.add(item)
                        "ADMIN_RECORD_MUTATION" -> adminMutations.add(item)
                        "FX_UPDATE" -> fxUpdates.add(item)
                        "COMPANY_SETTINGS" -> companySettings.add(item)
                        "VOID_TICKET" -> voidTickets.add(item)
                        "FLEET_UPDATE" -> fleetUpdates.add(item)
                        "PROCESSING_BATCH" -> processingBatches.add(item)
                        "INVENTORY_TRANSFER" -> inventoryTransfers.add(item)
                        "FINANCE_ENTRY" -> financeEntries.add(item)
                        "ROYALTY_STATUS" -> royaltyUpdates.add(item)
                        "INVOICE_PAYMENT" -> invoicePayments.add(item)
                    }
                }

                if (tickets.isNotEmpty() || extractions.isNotEmpty() || attendance.isNotEmpty() || hse.isNotEmpty()) {
                    val resp = api.syncBatch(SyncBatchRequest(tickets, extractions, attendance, hse))
                    if (resp.isSuccessful && resp.body() != null) {
                        val b = resp.body()!!
                        val doneIds = b.syncedTicketSyncIds + b.syncedExtractionSyncIds +
                            b.syncedAttendanceSyncIds + b.syncedHseSyncIds
                        if (doneIds.isNotEmpty()) {
                            dao.markSynced(doneIds)
                            syncedTotal += doneIds.size
                        }
                    }
                }

                for (item in fxUpdates) {
                    val req = runCatching {
                        gson.fromJson(item.payloadJson, FxUpdateRequest::class.java)
                    }.getOrNull() ?: continue
                    val resp = api.updateFxRate(req)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in companySettings) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    val resp = api.saveCompanySettings(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in voidTickets) {
                    val req = runCatching {
                        gson.fromJson(item.payloadJson, VoidTicketSyncPayload::class.java)
                    }.getOrNull() ?: continue
                    val resp = api.voidTicket(req.ticketId, VoidTicketRequest(req.action, req.reason))
                    if (resp.isSuccessful || resp.code() == 404) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in fleetUpdates) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    val resp = api.updateFleetAsset(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in processingBatches) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    val resp = api.createProcessingBatch(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in inventoryTransfers) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    val resp = api.createInventoryTransfer(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in financeEntries) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    (map["entry"] as? MutableMap<String, Any?>)?.put("clientSyncId", item.clientSyncId)
                    val resp = api.postFinanceEntry(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in royaltyUpdates) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    map["operationId"] = item.clientSyncId
                    val resp = api.updateRoyaltyStatus(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in invoicePayments) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(item.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    map["operationId"] = item.clientSyncId
                    val resp = api.recordInvoicePayment(map)
                    if (resp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (op in ops) {
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(op.payloadJson, Map::class.java) as? Map<String, Any?> ?: continue
                    map["operationId"] = op.clientSyncId
                    val opResp = api.runOperation(map)
                    if (opResp.isSuccessful) {
                        dao.deletePending(op.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in zoneUpserts) {
                    val req = runCatching {
                        gson.fromJson(item.payloadJson, SaveZoneSettingsRequest::class.java)
                    }.getOrNull() ?: continue
                    val zResp = api.saveZoneSettings(req)
                    if (zResp.isSuccessful) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in zoneDeletes) {
                    val req = runCatching {
                        gson.fromJson(item.payloadJson, DeleteZoneSettingsRequest::class.java)
                    }.getOrNull() ?: continue
                    val dResp = api.deleteZoneSettings(req)
                    if (dResp.isSuccessful || dResp.code() == 404) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }

                for (item in adminMutations) {
                    val req = runCatching {
                        gson.fromJson(item.payloadJson, AdminRecordMutationRequest::class.java)
                    }.getOrNull() ?: continue
                    val mResp = api.mutateAdminRecord(req)
                    if (mResp.isSuccessful || (req.action == "delete" && mResp.code() == 404)) {
                        dao.deletePending(item.clientSyncId)
                        syncedTotal += 1
                    }
                }
            }

            // Refresh latest server state snapshot
            val stateResp = api.fetchState()
            if (stateResp.isSuccessful && stateResp.body() != null) {
                val remoteState = stateResp.body()!!
                saveState(remoteState)
                return@withContext SyncOutcome(syncedTotal, true, null)
            }
            SyncOutcome(syncedTotal, false, "Server sync returned HTTP ${stateResp.code()}")
        } catch (ex: Exception) {
            SyncOutcome(syncedTotal, false, ex.message ?: "Server unreachable")
        }
    }
}
