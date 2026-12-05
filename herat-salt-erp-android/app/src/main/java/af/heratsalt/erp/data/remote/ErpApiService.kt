package af.heratsalt.erp.data.remote

import af.heratsalt.erp.model.*
import com.google.gson.annotations.SerializedName
import retrofit2.Response
import retrofit2.http.*

data class LoginRequest(
    val email: String,
    val password: String,
)

data class LoginUserDto(
    val id: String,
    val fullName: String,
    val role: UserRole,
    val preferredLang: String? = "en",
)

data class LoginResponse(
    val token: String,
    val user: LoginUserDto,
)

data class VoidTicketRequest(
    val action: String, // "REQUEST" | "APPROVE"
    val reason: String? = null,
)

data class VoidTicketSyncPayload(
    val ticketId: String,
    val action: String,
    val reason: String? = null,
)

data class SyncBatchRequest(
    val tickets: List<WeighbridgeTicket> = emptyList(),
    val extractions: List<ExtractionLog> = emptyList(),
    val attendance: List<AttendanceRecord> = emptyList(),
    val hse: List<HseIncident> = emptyList(),
)

data class SyncBatchResponse(
    val syncedTicketSyncIds: List<String> = emptyList(),
    val syncedExtractionSyncIds: List<String> = emptyList(),
    val syncedAttendanceSyncIds: List<String> = emptyList(),
    val syncedHseSyncIds: List<String> = emptyList(),
    val skipped: List<String> = emptyList(),
)

data class FxUpdateRequest(
    val usdToAfn: Double,
)

data class GenericOkResponse(
    val ok: Boolean = true,
    val message: String? = null,
    @SerializedName("error") val error: String? = null,
)

data class SaveZoneSettingsRequest(
    val section: String = "zone",
    val code: String,
    val region: String,
    val nameEn: String,
    val nameFa: String,
    val namePs: String,
    val zoneType: String,
    val gpsCoords: String,
    val estimatedReservesMt: Double,
    val dailyTargetMt: Double,
    val isActive: Boolean = true,
)

data class SaveZoneSettingsResponse(
    val zone: MineZone? = null,
    @SerializedName("error") val error: String? = null,
)

data class DeleteZoneSettingsRequest(
    val section: String = "delete_zone",
    val code: String,
)

data class DeleteZoneSettingsResponse(
    val deleted: Boolean = false,
    val code: String? = null,
    @SerializedName("error") val error: String? = null,
)

data class AdminRecordMutationRequest(
    val action: String, // "update" | "delete"
    val entity: String,
    val key: String,
    val data: Map<String, @JvmSuppressWildcards Any?>? = null,
)

interface ErpApiService {
    @POST("api/v1/auth/login")
    suspend fun login(@Body request: LoginRequest): Response<LoginResponse>

    @GET("api/v1/erp/state")
    suspend fun fetchState(): Response<ErpServerState>

    @PATCH("api/v1/erp/state")
    suspend fun updateFxRate(@Body request: FxUpdateRequest): Response<Map<String, Double>>

    @POST("api/v1/sync/batch")
    suspend fun syncBatch(@Body request: SyncBatchRequest): Response<SyncBatchResponse>

    @POST("api/v1/weighbridge/tickets/{id}/void")
    suspend fun voidTicket(
        @Path("id") ticketId: String,
        @Body request: VoidTicketRequest,
    ): Response<GenericOkResponse>

    @POST("api/v1/fleet")
    suspend fun updateFleetAsset(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @POST("api/v1/processing")
    suspend fun createProcessingBatch(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @POST("api/v1/inventory/transfer")
    suspend fun createInventoryTransfer(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @POST("api/v1/finance")
    suspend fun postFinanceEntry(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @PATCH("api/v1/finance")
    suspend fun updateRoyaltyStatus(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @PATCH("api/v1/contracts")
    suspend fun recordInvoicePayment(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @POST("api/v1/operations")
    suspend fun runOperation(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<GenericOkResponse>

    @POST("api/v1/settings")
    suspend fun saveCompanySettings(@Body payload: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, @JvmSuppressWildcards Any?>>

    @POST("api/v1/settings")
    suspend fun saveZoneSettings(@Body request: SaveZoneSettingsRequest): Response<SaveZoneSettingsResponse>

    @POST("api/v1/settings")
    suspend fun deleteZoneSettings(@Body request: DeleteZoneSettingsRequest): Response<DeleteZoneSettingsResponse>

    @POST("api/v1/admin/records")
    suspend fun mutateAdminRecord(@Body request: AdminRecordMutationRequest): Response<Map<String, @JvmSuppressWildcards Any?>>
}
