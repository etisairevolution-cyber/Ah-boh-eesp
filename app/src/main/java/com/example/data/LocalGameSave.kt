package com.example.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow
import org.json.JSONArray
import org.json.JSONObject

@Entity(tableName = "game_saves")
data class GameSaveEntity(
    @PrimaryKey val slotId: String = "primary",
    val stateJson: String = defaultStateJson(),
    val cashEur: Double = 850.0,
    val bankBalanceEur: Double = 2500.0,
    val jobSpecialty: String = "",
    val zoneName: String = "Metropoli Centro",
    val reputation: Int = 10,
    val updatedAtMillis: Long = System.currentTimeMillis()
) {
    companion object {
        fun defaultStateJson(): String {
            return JSONObject().apply {
                put("calendarMinutes", 0L)
                put("cashEur", 850.0)
                put("bankBalanceEur", 2500.0)
                put("reputation", 10)
                put("health", 100)
                put("armor", 50)
                put("wantedLevel", 0)
                put("weatherState", "SERENO")
                put("zoneName", "Metropoli Centro")
                put("posX", 0.0)
                put("posY", 0.0)
                put("posZ", 14.0)
                put("interiorId", "")
                put("elevatorFloor", 0)
                put("jobId", "")
                put("jobSpecialty", "")
                put("jobDaysLeft", 0)
                put("jobWarnings", 0)
                put("onLeaveDays", 0)
                put("patientsTreated", 0)
                put("teacherCertified", false)
                put("medicalCertified", false)
                put("studentCredits", 0)
                put("devGamesReleased", 0)
                put("devSalaryBonus", 0.0)
                put("ownedWeapons", JSONArray(listOf("pistol")))
                put("ammo", JSONObject().apply {
                    put("pistol", 48)
                    put("shotgun", 0)
                    put("smg", 0)
                })
                put("transactions", JSONArray(listOf("+€2.500 Deposito Iniziale")))
                put("outfitColor", "#1E293B")
            }.toString()
        }

        fun fromBridgeJson(jsonString: String): GameSaveEntity {
            val obj = JSONObject(jsonString)
            return GameSaveEntity(
                slotId = "primary",
                stateJson = jsonString,
                cashEur = obj.optDouble("cashEur", 850.0),
                bankBalanceEur = obj.optDouble("bankBalanceEur", 2500.0),
                jobSpecialty = obj.optString("jobSpecialty", ""),
                zoneName = obj.optString("zoneName", "Metropoli Centro"),
                reputation = obj.optInt("reputation", 10),
                updatedAtMillis = System.currentTimeMillis()
            )
        }
    }
}

@Dao
interface GameSaveDao {
    @Query("SELECT * FROM game_saves WHERE slotId = :slotId LIMIT 1")
    fun observeSave(slotId: String = "primary"): Flow<GameSaveEntity?>

    @Query("SELECT * FROM game_saves WHERE slotId = :slotId LIMIT 1")
    suspend fun getSaveOnce(slotId: String = "primary"): GameSaveEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSave(save: GameSaveEntity)

    @Query("DELETE FROM game_saves WHERE slotId = :slotId")
    suspend fun deleteSave(slotId: String = "primary")
}

@Database(entities = [GameSaveEntity::class], version = 1, exportSchema = false)
abstract class MetropoliDatabase : RoomDatabase() {
    abstract fun gameSaveDao(): GameSaveDao

    companion object {
        @Volatile
        private var instance: MetropoliDatabase? = null

        fun getInstance(context: Context): MetropoliDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    MetropoliDatabase::class.java,
                    "nuova_vita_metropoli.db"
                ).build().also { instance = it }
            }
        }
    }
}

class LocalSaveRepository(private val dao: GameSaveDao) {
    fun observePrimarySave(): Flow<GameSaveEntity?> = dao.observeSave("primary")

    suspend fun loadOrCreatePrimarySave(): GameSaveEntity {
        val existing = dao.getSaveOnce("primary")
        if (existing != null) return existing
        val fresh = GameSaveEntity()
        dao.upsertSave(fresh)
        return fresh
    }

    suspend fun saveFromJson(jsonString: String): Result<GameSaveEntity> {
        return try {
            val entity = GameSaveEntity.fromBridgeJson(jsonString)
            dao.upsertSave(entity)
            Result.success(entity)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun resetPrimarySave(): GameSaveEntity {
        val fresh = GameSaveEntity()
        dao.upsertSave(fresh)
        return fresh
    }
}
