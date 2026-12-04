package af.heratsalt.erp.data

import af.heratsalt.erp.data.remote.DeleteZoneSettingsRequest
import af.heratsalt.erp.data.remote.ErpApiService
import af.heratsalt.erp.data.remote.GenericOkResponse
import af.heratsalt.erp.data.remote.SaveZoneSettingsRequest
import af.heratsalt.erp.model.ErpServerState
import af.heratsalt.erp.model.MineZone
import com.google.gson.Gson
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale
import java.util.UUID

/**
 * Local persistence contract for quarry zone mutations, enabling pure JVM unit testing
 * without requiring an Android Room runtime.
 */
interface QuarryLocalStore {
    suspend fun loadState(): ErpServerState
    suspend fun saveState(state: ErpServerState)
    suspend fun enqueuePending(clientSyncId: String, recordType: String, payload: Any)
    fun hasServerAuthToken(): Boolean
}

/**
 * Remote API contract for quarry zone updates and deletions.
 */
interface QuarryRemoteGateway {
    suspend fun saveZone(request: SaveZoneSettingsRequest): Result<MineZone?>
    suspend fun deleteZone(request: DeleteZoneSettingsRequest): Result<String>
}

private class ErpRepositoryQuarryLocalStore(
    private val erpRepository: ErpRepository,
) : QuarryLocalStore {
    override suspend fun loadState(): ErpServerState = erpRepository.loadState()
    override suspend fun saveState(state: ErpServerState) = erpRepository.saveState(state)
    override suspend fun enqueuePending(clientSyncId: String, recordType: String, payload: Any) =
        erpRepository.enqueuePending(clientSyncId, recordType, payload)

    override fun hasServerAuthToken(): Boolean = !erpRepository.vault.getJwtToken().isNullOrBlank()
}

private class RetrofitQuarryRemoteGateway(
    private val apiProvider: () -> ErpApiService,
    private val gson: Gson = Gson(),
) : QuarryRemoteGateway {
    override suspend fun saveZone(request: SaveZoneSettingsRequest): Result<MineZone?> = runCatching {
        val response = apiProvider().saveZoneSettings(request)
        if (!response.isSuccessful) {
            throw IllegalStateException(
                QuarryRepository.extractServerError(
                    rawBody = response.errorBody()?.string(),
                    httpCode = response.code(),
                    fallback = "Unable to update quarry zone (HTTP ${response.code()})",
                    gson = gson,
                )
            )
        }
        val body = response.body()
        if (!body?.error.isNullOrBlank()) {
            throw IllegalStateException(body?.error)
        }
        body?.zone
    }

    override suspend fun deleteZone(request: DeleteZoneSettingsRequest): Result<String> = runCatching {
        val response = apiProvider().deleteZoneSettings(request)
        if (!response.isSuccessful) {
            throw IllegalStateException(
                QuarryRepository.extractServerError(
                    rawBody = response.errorBody()?.string(),
                    httpCode = response.code(),
                    fallback = "Unable to delete quarry zone (HTTP ${response.code()})",
                    gson = gson,
                )
            )
        }
        val body = response.body()
        if (!body?.error.isNullOrBlank()) {
            throw IllegalStateException(body?.error)
        }
        body?.code ?: request.code
    }
}

/**
 * Repository managing active quarry zone edits and deletions across the backend settings API
 * and offline-first Room persistence.
 */
class QuarryRepository internal constructor(
    private val localStore: QuarryLocalStore,
    private val remoteGateway: QuarryRemoteGateway,
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
) {
    constructor(erpRepository: ErpRepository) : this(
        localStore = ErpRepositoryQuarryLocalStore(erpRepository),
        remoteGateway = RetrofitQuarryRemoteGateway(apiProvider = erpRepository::buildApiService),
        ioDispatcher = Dispatchers.IO,
    )

    /**
     * Safely deletes an active quarry zone by code.
     *
     * Blocks deletion when extraction logs reference the zone (instructing the owner to deactivate
     * it instead), calls the backend `/api/v1/settings` endpoint when connected with a valid JWT,
     * and persists the removal locally (or queues it for background sync in offline mode).
     */
    @Suppress("FunctionName")
    suspend fun DeleteQuarry(
        zoneCode: String,
        simulateOffline: Boolean = false,
        force: Boolean = false,
    ): Result<String> = withContext(ioDispatcher) {
        val normalizedCode = zoneCode.trim().uppercase(Locale.US)
        if (normalizedCode.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Zone code is required."))
        }

        val currentState = localStore.loadState()
        val existing = currentState.zones.firstOrNull {
            it.code.equals(normalizedCode, ignoreCase = true)
        } ?: return@withContext Result.failure(
            IllegalStateException("That quarry zone is not in the ledger.")
        )

        val hasLogs = currentState.extractionLogs.any {
            it.zoneCode.equals(existing.code, ignoreCase = true) || it.zoneId == existing.id
        }
        if (hasLogs && !force) {
            return@withContext Result.failure(
                IllegalStateException(
                    "Cannot delete this zone because extraction logs exist for it. Edit the zone and turn off Active instead."
                )
            )
        }

        val request = DeleteZoneSettingsRequest(code = existing.code)
        val shouldSyncOnline = !simulateOffline && localStore.hasServerAuthToken()

        if (shouldSyncOnline) {
            val remoteResult = remoteGateway.deleteZone(request)
            if (remoteResult.isFailure) {
                return@withContext Result.failure(
                    remoteResult.exceptionOrNull()
                        ?: IllegalStateException("Failed to delete quarry zone on server.")
                )
            }
        }

        val updatedState = currentState.copy(
            zones = currentState.zones.filterNot {
                it.code.equals(existing.code, ignoreCase = true)
            },
            extractionLogs = if (force) {
                currentState.extractionLogs.filterNot {
                    it.zoneCode.equals(existing.code, ignoreCase = true) || it.zoneId == existing.id
                }
            } else {
                currentState.extractionLogs
            },
        )
        localStore.saveState(updatedState)

        if (!shouldSyncOnline) {
            localStore.enqueuePending(
                clientSyncId = "zone-del-${UUID.randomUUID()}",
                recordType = "ZONE_DELETE",
                payload = request,
            )
        }

        Result.success(existing.code)
    }

    /**
     * Updates an existing quarry zone's details (name, region, type, GPS, targets, reserves, active status)
     * via the backend `/api/v1/settings` API and persists the updated zone locally.
     */
    suspend fun updateQuarry(
        zone: MineZone,
        simulateOffline: Boolean = false,
    ): Result<MineZone> = withContext(ioDispatcher) {
        val validated = validateZone(zone).getOrElse { return@withContext Result.failure(it) }
        val request = SaveZoneSettingsRequest(
            code = validated.code,
            region = validated.region,
            nameEn = validated.nameEn,
            nameFa = validated.nameFa,
            namePs = validated.namePs,
            zoneType = validated.zoneType,
            gpsCoords = validated.gpsCoords,
            estimatedReservesMt = validated.estimatedReservesMt,
            dailyTargetMt = validated.dailyTargetMt,
            isActive = validated.isActive,
        )

        val shouldSyncOnline = !simulateOffline && localStore.hasServerAuthToken()
        val persistedZone: MineZone = if (shouldSyncOnline) {
            val remoteResult = remoteGateway.saveZone(request)
            if (remoteResult.isFailure) {
                return@withContext Result.failure(
                    remoteResult.exceptionOrNull()
                        ?: IllegalStateException("Failed to update quarry zone on server.")
                )
            }
            remoteResult.getOrNull()?.let { serverZone ->
                serverZone.copy(
                    todayExtractedMt = if (serverZone.todayExtractedMt > 0.0) serverZone.todayExtractedMt else validated.todayExtractedMt,
                )
            } ?: validated
        } else {
            validated
        }

        val currentState = localStore.loadState()
        val exists = currentState.zones.any {
            it.id == persistedZone.id || it.code.equals(persistedZone.code, ignoreCase = true)
        }
        val nextZones = if (exists) {
            currentState.zones.map { existing ->
                if (existing.id == persistedZone.id || existing.code.equals(persistedZone.code, ignoreCase = true)) {
                    persistedZone.copy(todayExtractedMt = existing.todayExtractedMt)
                } else {
                    existing
                }
            }
        } else {
            currentState.zones + persistedZone
        }

        localStore.saveState(currentState.copy(zones = nextZones))

        if (!shouldSyncOnline) {
            localStore.enqueuePending(
                clientSyncId = "zone-upd-${UUID.randomUUID()}",
                recordType = "ZONE_UPSERT",
                payload = request,
            )
        }

        Result.success(persistedZone)
    }

    companion object {
        private val CODE_REGEX = Regex("^[A-Z0-9_-]{2,24}$")
        val ALLOWED_REGIONS = setOf("Ghoryan", "Kuhsan")
        val ALLOWED_TYPES = setOf("PIT", "TUNNEL", "BRINE_PAN")

        fun validateZone(zone: MineZone): Result<MineZone> {
            val code = zone.code.trim().uppercase(Locale.US)
            if (!CODE_REGEX.matches(code)) {
                return Result.failure(
                    IllegalArgumentException("Zone code must be 2–24 characters (letters, numbers, hyphen, or underscore).")
                )
            }
            val region = zone.region.trim()
            if (region !in ALLOWED_REGIONS) {
                return Result.failure(IllegalArgumentException("Region must be Ghoryan or Kuhsan."))
            }
            val zoneType = zone.zoneType.trim().uppercase(Locale.US)
            if (zoneType !in ALLOWED_TYPES) {
                return Result.failure(IllegalArgumentException("Zone type must be PIT, TUNNEL, or BRINE_PAN."))
            }
            val nameEn = zone.nameEn.trim()
            if (nameEn.isEmpty()) {
                return Result.failure(IllegalArgumentException("English zone name is required."))
            }
            val nameFa = zone.nameFa.trim().ifEmpty { nameEn }
            val namePs = zone.namePs.trim().ifEmpty { nameEn }
            val gpsCoords = zone.gpsCoords.trim()
            if (!zone.dailyTargetMt.isFinite() || zone.dailyTargetMt < 0.0) {
                return Result.failure(IllegalArgumentException("Daily target must be zero or greater."))
            }
            if (!zone.estimatedReservesMt.isFinite() || zone.estimatedReservesMt < 0.0) {
                return Result.failure(IllegalArgumentException("Estimated reserves must be zero or greater."))
            }
            return Result.success(
                zone.copy(
                    code = code,
                    region = region,
                    nameEn = nameEn,
                    nameFa = nameFa,
                    namePs = namePs,
                    zoneType = zoneType,
                    gpsCoords = gpsCoords,
                )
            )
        }

        fun extractServerError(
            rawBody: String?,
            httpCode: Int,
            fallback: String,
            gson: Gson = Gson(),
        ): String {
            val parsed = runCatching {
                if (!rawBody.isNullOrBlank()) {
                    gson.fromJson(rawBody, GenericOkResponse::class.java)?.error
                } else null
            }.getOrNull()
            if (!parsed.isNullOrBlank()) return parsed
            return when (httpCode) {
                401 -> "Session expired — please sign in again."
                403 -> "Only the Mine Owner can edit or delete quarry zones."
                else -> fallback
            }
        }
    }
}
