package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.data.LocalSaveRepository
import com.example.data.MetropoliDatabase
import com.example.ui.GameHostScreen
import com.example.ui.TitleScreen
import com.example.ui.theme.MyApplicationTheme
import com.example.viewmodel.GameViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        configureImmersiveLandscape()
        setContent {
            MyApplicationTheme {
                MetropoliAppRoot()
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            configureImmersiveLandscape()
        }
    }

    private fun configureImmersiveLandscape() {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }
}

@Composable
fun MetropoliAppRoot() {
    val appContext = LocalContext.current.applicationContext
    val repository = remember {
        LocalSaveRepository(MetropoliDatabase.getInstance(appContext).gameSaveDao())
    }
    val gameViewModel: GameViewModel = viewModel(
        factory = viewModelFactory {
            initializer {
                GameViewModel(repository = repository)
            }
        }
    )

    val savedSlot by gameViewModel.savedSlot.collectAsStateWithLifecycle()
    var inGame by remember { mutableStateOf(false) }

    if (!inGame) {
        TitleScreen(
            savedSlot = savedSlot,
            onPlayContinue = { inGame = true },
            onStartNewGame = {
                gameViewModel.resetLocalSave {
                    inGame = true
                }
            }
        )
    } else {
        GameHostScreen(
            viewModel = gameViewModel,
            onExitToTitle = { inGame = false }
        )
    }
}
