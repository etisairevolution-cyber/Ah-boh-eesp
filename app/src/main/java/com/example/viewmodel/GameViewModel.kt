package com.example.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.GameSaveEntity
import com.example.data.LocalSaveRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

enum class SaveBadgeState {
    IDLE,
    SAVING,
    SAVED,
    ERROR
}

class GameViewModel(
    private val repository: LocalSaveRepository
) : ViewModel() {

    val savedSlot: StateFlow<GameSaveEntity?> = repository.observePrimarySave()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000L),
            initialValue = null
        )

    private val _activeSaveJson = MutableStateFlow(GameSaveEntity.defaultStateJson())
    val activeSaveJson: StateFlow<String> = _activeSaveJson.asStateFlow()

    private val _syncBadge = MutableStateFlow(SaveBadgeState.IDLE)
    val syncBadge: StateFlow<SaveBadgeState> = _syncBadge.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    init {
        viewModelScope.launch {
            val loaded = repository.loadOrCreatePrimarySave()
            _activeSaveJson.value = loaded.stateJson
            _syncBadge.value = SaveBadgeState.SAVED
        }
    }

    fun saveFromBridgeJson(jsonString: String, onComplete: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            _syncBadge.value = SaveBadgeState.SAVING
            val result = repository.saveFromJson(jsonString)
            result.onSuccess { entity ->
                _activeSaveJson.value = entity.stateJson
                _syncBadge.value = SaveBadgeState.SAVED
                _statusBanner.value = null
                onComplete(true)
            }.onFailure {
                _syncBadge.value = SaveBadgeState.ERROR
                _statusBanner.value = "Errore salvataggio locale"
                onComplete(false)
            }
        }
    }

    fun resetLocalSave(onResetReady: (String) -> Unit) {
        viewModelScope.launch {
            _syncBadge.value = SaveBadgeState.SAVING
            val fresh = repository.resetPrimarySave()
            _activeSaveJson.value = fresh.stateJson
            _syncBadge.value = SaveBadgeState.SAVED
            _statusBanner.value = "Nuova partita avviata al 01/01/2023 - 13:24"
            onResetReady(fresh.stateJson)
        }
    }
}
