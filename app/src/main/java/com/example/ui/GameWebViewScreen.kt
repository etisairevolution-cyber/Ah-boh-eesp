package com.example.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color as AndroidColor
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.viewmodel.GameViewModel
import com.example.viewmodel.SaveBadgeState
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.io.ByteArrayInputStream

private const val LOCAL_ORIGIN_HOST = "appassets.androidplatform.net"
private const val GAME_ENTRY_URL = "https://$LOCAL_ORIGIN_HOST/assets/game/index.html"

private class MetropoliJsBridge(
    private val getInitialSaveJson: () -> String,
    private val onSaveState: (String) -> Unit,
    private val onRequestPause: () -> Unit,
    private val onGraphicsClosedCb: () -> Unit
) {
    @JavascriptInterface
    fun getInitialStateJson(): String = getInitialSaveJson()

    @JavascriptInterface
    fun getPlayerDisplayName(): String = "Cittadino"

    @JavascriptInterface
    fun saveGameState(jsonPayload: String) {
        onSaveState(jsonPayload)
    }

    @JavascriptInterface
    fun openPauseMenu() {
        onRequestPause()
    }

    @JavascriptInterface
    fun onGraphicsClosed() {
        onGraphicsClosedCb()
    }
}

private fun serveLocalAsset(context: Context, path: String): WebResourceResponse {
    val cleanPath = path.removePrefix("/assets/").removePrefix("/")
    val mimeType = when {
        cleanPath.endsWith(".html") -> "text/html"
        cleanPath.endsWith(".js") || cleanPath.endsWith(".mjs") -> "text/javascript"
        cleanPath.endsWith(".css") -> "text/css"
        cleanPath.endsWith(".json") -> "application/json"
        cleanPath.endsWith(".svg") -> "image/svg+xml"
        else -> "application/octet-stream"
    }
    return try {
        val stream = context.assets.open(cleanPath)
        WebResourceResponse(
            mimeType,
            "UTF-8",
            200,
            "OK",
            mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "no-cache"
            ),
            stream
        )
    } catch (e: Exception) {
        Log.e("MetropoliWebView", "Missing asset $cleanPath", e)
        WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            mapOf("Access-Control-Allow-Origin" to "*"),
            ByteArrayInputStream("Asset not found: $cleanPath".toByteArray())
        )
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun GameHostScreen(
    viewModel: GameViewModel,
    onExitToTitle: () -> Unit
) {
    val syncBadge by viewModel.syncBadge.collectAsStateWithLifecycle()
    val statusBanner by viewModel.statusBanner.collectAsStateWithLifecycle()

    var showPauseOverlay by remember { mutableStateOf(false) }
    var graphicsModalOpen by remember { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var webReady by remember { mutableStateOf(false) }
    var showSaveBadge by remember { mutableStateOf(false) }

    LaunchedEffect(syncBadge) {
        when (syncBadge) {
            SaveBadgeState.SAVING, SaveBadgeState.ERROR -> {
                showSaveBadge = true
            }
            SaveBadgeState.SAVED -> {
                showSaveBadge = true
                delay(2000L)
                showSaveBadge = false
            }
            SaveBadgeState.IDLE -> {
                showSaveBadge = false
            }
        }
    }

    BackHandler(enabled = true) {
        if (graphicsModalOpen) {
            graphicsModalOpen = false
            webViewRef?.evaluateJavascript(
                "window.__GAME__ && window.__GAME__.graphics && window.__GAME__.graphics.closeModal();",
                null
            )
            return@BackHandler
        }
        showPauseOverlay = !showPauseOverlay
        webViewRef?.evaluateJavascript(
            "window.__METROPOLI_SET_PAUSED__ && window.__METROPOLI_SET_PAUSED__(${showPauseOverlay});",
            null
        )
    }

    LaunchedEffect(showPauseOverlay, graphicsModalOpen, webReady) {
        if (webReady) {
            val shouldPause = showPauseOverlay || graphicsModalOpen
            webViewRef?.evaluateJavascript(
                "window.__METROPOLI_SET_PAUSED__ && window.__METROPOLI_SET_PAUSED__($shouldPause);",
                null
            )
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.evaluateJavascript(
                "window.__METROPOLI_TRIGGER_SAVE__ && window.__METROPOLI_TRIGGER_SAVE__();",
                null
            )
            webViewRef?.destroy()
            webViewRef = null
        }
    }

    val bridge = remember(viewModel) {
        MetropoliJsBridge(
            getInitialSaveJson = { viewModel.activeSaveJson.value },
            onSaveState = { json -> viewModel.saveFromBridgeJson(json) },
            onRequestPause = { showPauseOverlay = true },
            onGraphicsClosedCb = { graphicsModalOpen = false }
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                WebView(ctx).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(AndroidColor.parseColor("#0B0F17"))
                    isFocusable = true
                    isFocusableInTouchMode = true
                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        mediaPlaybackRequiresUserGesture = false
                        useWideViewPort = true
                        loadWithOverviewMode = true
                        cacheMode = WebSettings.LOAD_DEFAULT
                        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    }
                    addJavascriptInterface(bridge, "AndroidBridge")
                    webChromeClient = object : WebChromeClient() {
                        override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                            consoleMessage?.let {
                                Log.d(
                                    "MetropoliJS",
                                    "[${it.messageLevel()}] ${it.sourceId()}:${it.lineNumber()} ${it.message()}"
                                )
                            }
                            return true
                        }
                    }
                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView?,
                            request: WebResourceRequest?
                        ): WebResourceResponse? {
                            val uri = request?.url ?: return null
                            if (uri.host == LOCAL_ORIGIN_HOST && uri.path?.startsWith("/assets/") == true) {
                                return serveLocalAsset(ctx, uri.path ?: "")
                            }
                            return super.shouldInterceptRequest(view, request)
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            webReady = true
                        }
                    }
                    webViewRef = this
                    loadUrl(GAME_ENTRY_URL)
                }
            }
        )

        // Compact local save status + pause button in top-right safe area
        Row(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(top = 12.dp, end = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            AnimatedVisibility(
                visible = showSaveBadge,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.80f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val (icon, tint, label) = when (syncBadge) {
                            SaveBadgeState.SAVING -> Triple(
                                Icons.Filled.Save,
                                MaterialTheme.colorScheme.secondary,
                                stringResource(R.string.local_saving)
                            )
                            SaveBadgeState.SAVED -> Triple(
                                Icons.Filled.CheckCircle,
                                MaterialTheme.colorScheme.tertiary,
                                stringResource(R.string.local_saved)
                            )
                            SaveBadgeState.ERROR -> Triple(
                                Icons.Filled.ErrorOutline,
                                MaterialTheme.colorScheme.error,
                                stringResource(R.string.local_error)
                            )
                            SaveBadgeState.IDLE -> Triple(
                                Icons.Filled.Save,
                                MaterialTheme.colorScheme.onSurfaceVariant,
                                stringResource(R.string.local_ready)
                            )
                        }
                        Icon(
                            imageVector = icon,
                            contentDescription = label,
                            tint = tint,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.84f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.6f))
            ) {
                IconButton(
                    onClick = { showPauseOverlay = true },
                    modifier = Modifier.testTag("pause_menu_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Pause,
                        contentDescription = stringResource(R.string.cd_pause_menu),
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = showPauseOverlay,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize()
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xCC070A10))
                    .windowInsetsPadding(WindowInsets.safeDrawing),
                contentAlignment = Alignment.Center
            ) {
                Card(
                    modifier = Modifier
                        .fillMaxWidth(0.76f)
                        .widthIn(max = 520.dp),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f))
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(22.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    text = stringResource(R.string.app_name),
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.pause_local_mode),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.secondary
                                )
                            }
                            if (statusBanner != null) {
                                Text(
                                    text = statusBanner.orEmpty(),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                        }

                        Text(
                            text = stringResource(R.string.pause_controls_summary),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Button(
                                onClick = { showPauseOverlay = false },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("resume_game_button")
                            ) {
                                Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(stringResource(R.string.action_resume))
                            }

                            OutlinedButton(
                                onClick = {
                                    webViewRef?.evaluateJavascript(
                                        "window.__METROPOLI_TRIGGER_SAVE__ && window.__METROPOLI_TRIGGER_SAVE__();",
                                        null
                                    )
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("save_local_button")
                            ) {
                                Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(stringResource(R.string.action_save_local))
                            }
                        }

                        OutlinedButton(
                            onClick = {
                                graphicsModalOpen = true
                                showPauseOverlay = false
                                webViewRef?.evaluateJavascript(
                                    "window.__METROPOLI_OPEN_GRAPHICS__ && window.__METROPOLI_OPEN_GRAPHICS__();",
                                    null
                                )
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("graphics_settings_button")
                        ) {
                            Icon(Icons.Filled.Tune, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(stringResource(R.string.action_graphics_settings))
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    viewModel.resetLocalSave { freshJson ->
                                        val quoted = JSONObject.quote(freshJson)
                                        webViewRef?.evaluateJavascript(
                                            "window.__METROPOLI_APPLY_STATE__ && window.__METROPOLI_APPLY_STATE__($quoted);",
                                            null
                                        )
                                        showPauseOverlay = false
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("reset_save_button")
                            ) {
                                Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(stringResource(R.string.action_new_game))
                            }

                            OutlinedButton(
                                onClick = {
                                    webViewRef?.evaluateJavascript(
                                        "window.__METROPOLI_TRIGGER_SAVE__ && window.__METROPOLI_TRIGGER_SAVE__();",
                                        null
                                    )
                                    showPauseOverlay = false
                                    onExitToTitle()
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("back_to_title_button")
                            ) {
                                Icon(Icons.Filled.Home, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(stringResource(R.string.action_main_menu))
                            }
                        }
                    }
                }
            }
        }
    }
}
