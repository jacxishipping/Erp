package af.heratsalt.erp.data.local

import android.content.Context
import androidx.room.*

@Entity(tableName = "erp_snapshot")
data class ErpSnapshotEntity(
    @PrimaryKey val id: Int = 1,
    val stateJson: String,
    val updatedAtMillis: Long,
)

@Entity(tableName = "pending_sync_queue")
data class PendingSyncEntity(
    @PrimaryKey val clientSyncId: String,
    val recordType: String, // TICKET | EXTRACTION | ATTENDANCE | HSE | OPERATION | VOID_TICKET
    val payloadJson: String,
    val createdAtMillis: Long,
)

@Dao
interface ErpDao {
    @Query("SELECT * FROM erp_snapshot WHERE id = 1 LIMIT 1")
    suspend fun getSnapshot(): ErpSnapshotEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveSnapshot(entity: ErpSnapshotEntity)

    @Query("SELECT * FROM pending_sync_queue ORDER BY createdAtMillis ASC")
    suspend fun getPendingItems(): List<PendingSyncEntity>

    @Query("SELECT COUNT(*) FROM pending_sync_queue")
    suspend fun getPendingCount(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun enqueuePending(item: PendingSyncEntity)

    @Query("DELETE FROM pending_sync_queue WHERE clientSyncId IN (:ids)")
    suspend fun markSynced(ids: List<String>)

    @Query("DELETE FROM pending_sync_queue WHERE clientSyncId = :id")
    suspend fun deletePending(id: String)
}

@Database(
    entities = [ErpSnapshotEntity::class, PendingSyncEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class ErpDatabase : RoomDatabase() {
    abstract fun erpDao(): ErpDao

    companion object {
        @Volatile
        private var instance: ErpDatabase? = null

        fun getInstance(context: Context): ErpDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    ErpDatabase::class.java,
                    "herat_salt_erp.db",
                ).build().also { instance = it }
            }
        }
    }
}
