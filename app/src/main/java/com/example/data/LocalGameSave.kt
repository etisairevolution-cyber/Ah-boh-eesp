package com.example.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class GameSaveEntity(
    val slotId: String = "primary",
    val stateJson: String = defaultStateJson(),
    val cashEur: Double = 850.0,
    val bankBalanceEur: Double = 2500.0,
    val jobSpecialty: String = "",
    val zoneName: String = "Metropoli",
    val reputation: Int = 10,
    val updatedAtMillis: Long = System.currentTimeMillis()
) {
    fun toStorageJson(): String {
        return JSONObject().apply {
            put("slotId", slotId)
            put("stateJson", stateJson)
            put("cashEur", cashEur)
            put("bankBalanceEur", bankBalanceEur)
            put("jobSpecialty", jobSpecialty)
            put("zoneName", zoneName)
            put("reputation", reputation)
            put("updatedAtMillis", updatedAtMillis)
        }.toString()
    }

    companion object {
        fun defaultStateJson(): String {
            return JSONObject().apply {
                put("calendarMinutes", 0L)
                put("cashEur", 850.0)
                put("bankBalanceEur", 2500.0)
                put("reputation", 10)
                put("health", 100)
                put("armor", 50)
                put("energy", 100)
                put("wantedLevel", 0)
                put("weatherState", "SERENO")
                put("weatherLock", false)
                put("zoneName", "Metropoli")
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
                put("ownedHomes", JSONArray(listOf("starter_studio_periferia")))
                put("ownedVehicles", JSONArray())
                put("collectedIds", JSONArray())
                put("raceBestTimes", JSONObject())
                put("transactions", JSONArray(listOf("+€2.500 Deposito Iniziale")))
                put("outfitColor", "#1E293B")
                put("story", JSONObject().apply {
                    put("active", true)
                    put("freeRoamPause", false)
                    put("currentChapter", 1)
                    put("currentMissionId", "M1.1")
                    put("currentStepIndex", 0)
                    put("storyChoice", "criminal")
                    put("completedMissions", JSONArray())
                    put("metCharacters", JSONArray())
                    put("endingUnlocked", JSONObject.NULL)
                    put("missionTimer", 0)
                    put("introSeen", false)
                    put("prologueCompleted", false)
                    put("flightLicense", false)
                })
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
                zoneName = obj.optString("zoneName", "Metropoli"),
                reputation = obj.optInt("reputation", 10),
                updatedAtMillis = System.currentTimeMillis()
            )
        }

        fun fromStorageJson(raw: String): GameSaveEntity {
            val obj = JSONObject(raw)
            val stateJson = obj.optString("stateJson", "").ifBlank { defaultStateJson() }
            return GameSaveEntity(
                slotId = obj.optString("slotId", "primary"),
                stateJson = stateJson,
                cashEur = obj.optDouble("cashEur", 850.0),
                bankBalanceEur = obj.optDouble("bankBalanceEur", 2500.0),
                jobSpecialty = obj.optString("jobSpecialty", ""),
                zoneName = obj.optString("zoneName", "Metropoli"),
                reputation = obj.optInt("reputation", 10),
                updatedAtMillis = obj.optLong("updatedAtMillis", System.currentTimeMillis())
            )
        }
    }
}

class LocalSaveRepository(context: Context) {
    private val appContext = context.applicationContext
    private val saveFile = File(appContext.filesDir, "nuova_vita_save.json")
    private val tmpFile = File(appContext.filesDir, "nuova_vita_save.json.tmp")
    private val ioMutex = Mutex()
    private val stateFlow = MutableStateFlow<GameSaveEntity?>(null)

    fun observePrimarySave(): Flow<GameSaveEntity?> = stateFlow.asStateFlow()

    suspend fun loadOrCreatePrimarySave(): GameSaveEntity = ioMutex.withLock {
        val loaded = withContext(Dispatchers.IO) {
            readFileSafely() ?: GameSaveEntity().also { writeFileAtomically(it) }
        }
        stateFlow.value = loaded
        loaded
    }

    suspend fun saveFromJson(jsonString: String): Result<GameSaveEntity> = ioMutex.withLock {
        try {
            val entity = GameSaveEntity.fromBridgeJson(jsonString)
            withContext(Dispatchers.IO) {
                writeFileAtomically(entity)
            }
            stateFlow.value = entity
            Result.success(entity)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun resetPrimarySave(): GameSaveEntity = ioMutex.withLock {
        val fresh = GameSaveEntity()
        withContext(Dispatchers.IO) {
            writeFileAtomically(fresh)
        }
        stateFlow.value = fresh
        fresh
    }

    private fun readFileSafely(): GameSaveEntity? {
        if (!saveFile.exists() || saveFile.length() == 0L) return null
        return try {
            val raw = saveFile.readText(Charsets.UTF_8)
            GameSaveEntity.fromStorageJson(raw)
        } catch (_: Exception) {
            null
        }
    }

    private fun writeFileAtomically(entity: GameSaveEntity) {
        val serialized = entity.toStorageJson()
        tmpFile.writeText(serialized, Charsets.UTF_8)
        if (!tmpFile.renameTo(saveFile)) {
            saveFile.writeText(serialized, Charsets.UTF_8)
            tmpFile.delete()
        }
    }
}
