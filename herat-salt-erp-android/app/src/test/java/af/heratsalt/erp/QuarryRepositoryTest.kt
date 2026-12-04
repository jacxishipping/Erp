package af.heratsalt.erp

import af.heratsalt.erp.data.QuarryLocalStore
import af.heratsalt.erp.data.QuarryRemoteGateway
import af.heratsalt.erp.data.QuarryRepository
import af.heratsalt.erp.data.remote.DeleteZoneSettingsRequest
import af.heratsalt.erp.data.remote.SaveZoneSettingsRequest
import af.heratsalt.erp.model.ErpServerState
import af.heratsalt.erp.model.ExtractionLog
import af.heratsalt.erp.model.ExtractionMethod
import af.heratsalt.erp.model.MineZone
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QuarryRepositoryTest {

    private class FakeLocalStore(
        initialState: ErpServerState,
        private val hasToken: Boolean = true,
    ) : QuarryLocalStore {
        var state: ErpServerState = initialState
        val pending: MutableList<Triple<String, String, Any>> = mutableListOf()

        override suspend fun loadState(): ErpServerState = state

        override suspend fun saveState(state: ErpServerState) {
            this.state = state
        }

        override suspend fun enqueuePending(clientSyncId: String, recordType: String, payload: Any) {
            pending.add(Triple(clientSyncId, recordType, payload))
        }

        override fun hasServerAuthToken(): Boolean = hasToken
    }

    private class FakeRemoteGateway(
        private val onSave: (SaveZoneSettingsRequest) -> Result<MineZone?> = { Result.success(null) },
        private val onDelete: (DeleteZoneSettingsRequest) -> Result<String> = { Result.success(it.code) },
    ) : QuarryRemoteGateway {
        val savedRequests = mutableListOf<SaveZoneSettingsRequest>()
        val deletedRequests = mutableListOf<DeleteZoneSettingsRequest>()

        override suspend fun saveZone(request: SaveZoneSettingsRequest): Result<MineZone?> {
            savedRequests.add(request)
            return onSave(request)
        }

        override suspend fun deleteZone(request: DeleteZoneSettingsRequest): Result<String> {
            deletedRequests.add(request)
            return onDelete(request)
        }
    }

    private fun sampleZone(
        id: String = "zone-ghr-pit-01",
        code: String = "GHR-PIT-01",
        isActive: Boolean = true,
    ) = MineZone(
        id = id,
        code = code,
        region = "Ghoryan",
        nameEn = "Ghoryan Main Pit",
        nameFa = "کان اصلی غوریان",
        namePs = "د غوریان اصلي کان",
        zoneType = "PIT",
        gpsCoords = "34.3421° N, 61.4912° E",
        estimatedReservesMt = 450000.0,
        dailyTargetMt = 220.0,
        todayExtractedMt = 85.0,
        isActive = isActive,
    )

    @Test
    fun deleteQuarryRemovesActiveZoneOnlineAndPersistsLocally() = runBlocking {
        val zone = sampleZone()
        val store = FakeLocalStore(ErpServerState(zones = listOf(zone)), hasToken = true)
        val remote = FakeRemoteGateway()
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val result = repo.DeleteQuarry("ghr-pit-01")

        assertTrue(result.isSuccess)
        assertEquals("GHR-PIT-01", result.getOrNull())
        assertEquals(1, remote.deletedRequests.size)
        assertEquals("delete_zone", remote.deletedRequests.first().section)
        assertEquals("GHR-PIT-01", remote.deletedRequests.first().code)
        assertTrue(store.state.zones.isEmpty())
        assertTrue(store.pending.isEmpty())
    }

    @Test
    fun deleteQuarryBlocksRemovalWhenExtractionLogsExist() = runBlocking {
        val zone = sampleZone()
        val log = ExtractionLog(
            id = "ext-1",
            clientSyncId = "sync-1",
            zoneId = zone.id,
            zoneCode = zone.code,
            shiftCode = "SHIFT_A_DAY",
            logDate = "2026-12-04",
            method = ExtractionMethod.ROCK_BLASTING_CUTTING,
            rawTonnageMt = 50.0,
            crewLeadName = "Ahmad",
            equipmentCode = "EXC-01",
            fuelUsedL = 120.0,
            engineHoursDelta = 5.0,
            moisturePct = 2.0,
            offlineCreatedAt = "2026-12-04T08:00:00Z",
        )
        val store = FakeLocalStore(
            ErpServerState(zones = listOf(zone), extractionLogs = listOf(log)),
            hasToken = true,
        )
        val remote = FakeRemoteGateway()
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val result = repo.DeleteQuarry(zone.code)

        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message.orEmpty().contains("extraction logs", ignoreCase = true))
        assertTrue(remote.deletedRequests.isEmpty())
        assertEquals(1, store.state.zones.size)
    }

    @Test
    fun deleteQuarryPropagatesServerErrorWithoutMutatingLocalState() = runBlocking {
        val zone = sampleZone()
        val store = FakeLocalStore(ErpServerState(zones = listOf(zone)), hasToken = true)
        val remote = FakeRemoteGateway(
            onDelete = { Result.failure(IllegalStateException("RBAC: Only the mine owner can change settings.")) },
        )
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val result = repo.DeleteQuarry(zone.code)

        assertTrue(result.isFailure)
        assertEquals("RBAC: Only the mine owner can change settings.", result.exceptionOrNull()?.message)
        assertEquals(1, store.state.zones.size)
    }

    @Test
    fun deleteQuarryQueuesSyncOperationWhenOffline() = runBlocking {
        val zone = sampleZone()
        val store = FakeLocalStore(ErpServerState(zones = listOf(zone)), hasToken = true)
        val remote = FakeRemoteGateway()
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val result = repo.DeleteQuarry(zone.code, simulateOffline = true)

        assertTrue(result.isSuccess)
        assertTrue(remote.deletedRequests.isEmpty())
        assertTrue(store.state.zones.isEmpty())
        assertEquals(1, store.pending.size)
        assertEquals("ZONE_DELETE", store.pending.first().second)
    }

    @Test
    fun updateQuarryValidatesAndUpdatesZoneViaBackendApi() = runBlocking {
        val original = sampleZone()
        val store = FakeLocalStore(ErpServerState(zones = listOf(original)), hasToken = true)
        val remote = FakeRemoteGateway(
            onSave = { req ->
                Result.success(
                    original.copy(
                        region = req.region,
                        nameEn = req.nameEn,
                        nameFa = req.nameFa,
                        namePs = req.namePs,
                        zoneType = req.zoneType,
                        dailyTargetMt = req.dailyTargetMt,
                        estimatedReservesMt = req.estimatedReservesMt,
                        isActive = req.isActive,
                        todayExtractedMt = 0.0,
                    )
                )
            },
        )
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val edited = original.copy(
            region = "Kuhsan",
            zoneType = "TUNNEL",
            nameEn = "Kuhsan Deep Tunnel",
            nameFa = "",
            namePs = "",
            dailyTargetMt = 310.0,
            isActive = false,
        )
        val result = repo.updateQuarry(edited)

        assertTrue(result.isSuccess)
        val saved = result.getOrThrow()
        assertEquals("Kuhsan", saved.region)
        assertEquals("TUNNEL", saved.zoneType)
        assertEquals("Kuhsan Deep Tunnel", saved.nameEn)
        assertEquals("Kuhsan Deep Tunnel", saved.nameFa)
        assertEquals("Kuhsan Deep Tunnel", saved.namePs)
        assertFalse(saved.isActive)
        assertEquals(85.0, store.state.zones.first().todayExtractedMt, 0.001)
        assertEquals(310.0, store.state.zones.first().dailyTargetMt, 0.001)
        assertEquals(1, remote.savedRequests.size)
        assertEquals("zone", remote.savedRequests.first().section)
    }

    @Test
    fun updateQuarryRejectsInvalidNameOrNegativeTarget() = runBlocking {
        val original = sampleZone()
        val store = FakeLocalStore(ErpServerState(zones = listOf(original)), hasToken = true)
        val remote = FakeRemoteGateway()
        val repo = QuarryRepository(store, remote, Dispatchers.Unconfined)

        val blankName = repo.updateQuarry(original.copy(nameEn = "   "))
        assertTrue(blankName.isFailure)

        val negativeTarget = repo.updateQuarry(original.copy(dailyTargetMt = -10.0))
        assertTrue(negativeTarget.isFailure)

        assertTrue(remote.savedRequests.isEmpty())
    }
}
