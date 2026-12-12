package com.shreyas.homehub

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private data class AppMeta(val id: String, val name: String, val desc: String, val icon: ImageVector)

private val PRIMARY_APPS = listOf(
  AppMeta("wiki", "Wikipedia", "Offline encyclopedia & guides", Icons.Outlined.Public),
  AppMeta("read", "Reading", "Books, PDFs & manuals", Icons.Outlined.MenuBook),
  AppMeta("pdf", "PDF Tools", "Merge, split & compress", Icons.Outlined.PictureAsPdf),
  AppMeta("photos", "Photos", "Family photo library", Icons.Outlined.PhotoLibrary),
  AppMeta("music", "Music", "Personal music server", Icons.Outlined.MusicNote),
  AppMeta("draw", "Whiteboard", "Quick sketches & notes", Icons.Outlined.Draw),
  AppMeta("tools", "Utilities", "Converters & everyday tools", Icons.Outlined.Build),
  AppMeta("chef", "CyberChef", "Text & file decoding", Icons.Outlined.Code),
)

private val FOOTER_IDS = setOf("ha", "docs", "dns", "status", "metrics", "docker")

class MainActivity : ComponentActivity() {
  companion object {
    const val EXTRA_LAUNCH_URL = "launch_url"
  }

  private val pendingUrlState = mutableStateOf<String?>(null)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    pendingUrlState.value = intent?.getStringExtra(EXTRA_LAUNCH_URL)
    setContent {
      HomeHubApp(
        externalUrl = pendingUrlState.value,
        onConsumeExternalUrl = { pendingUrlState.value = null },
      )
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    val url = intent.getStringExtra(EXTRA_LAUNCH_URL)
    if (!url.isNullOrBlank()) pendingUrlState.value = url
  }
}

@Composable
private fun HomeHubApp(externalUrl: String?, onConsumeExternalUrl: () -> Unit) {
  val context = LocalContext.current
  val prefs = remember { context.getSharedPreferences("homehub_prefs", 0) }
  var isDark by remember { mutableStateOf(prefs.getBoolean("dark_mode", true)) }

  val bg = if (isDark) Color(0xFF0E0E10) else Color(0xFFF5F5F7)
  val glass = if (isDark) Color(0xD61C1C1F) else Color(0xDBFFFFFF)
  val glassHover = if (isDark) Color(0xFF28282C) else Color(0xFFEBEBEF)
  val hairline = if (isDark) Color(0x16FFFFFF) else Color(0x12000000)
  val textPrimary = if (isDark) Color(0xFFF5F5F7) else Color(0xFF1D1D1F)
  val textMuted = if (isDark) Color(0xFF98989F) else Color(0xFF6E6E73)
  val accent = if (isDark) Color(0xFFF5F5F7) else Color(0xFF1D1D1F)
  val accentInk = if (isDark) Color(0xFF0E0E10) else Color(0xFFFFFFFF)

  var alistairLine by remember { mutableStateOf("Right then, Shreyas.") }
  var services by remember { mutableStateOf<List<ServiceDef>>(emptyList()) }
  var haConfigured by remember { mutableStateOf(false) }
  var haSummary by remember { mutableStateOf<HaSummary?>(null) }
  var query by remember { mutableStateOf("") }
  var showHaDialog by remember { mutableStateOf(false) }
  var activeWebUrl by remember { mutableStateOf<String?>(null) }
  var clockText by remember { mutableStateOf("") }

  val scope = rememberCoroutineScope()

  LaunchedEffect(externalUrl) {
    if (!externalUrl.isNullOrBlank()) {
      activeWebUrl = externalUrl
      onConsumeExternalUrl()
    }
  }

  fun refreshData(includeAlistair: Boolean = false) {
    scope.launch(Dispatchers.IO) {
      if (includeAlistair) {
        runCatching { HomeApiClient.fetchAlistair() }.onSuccess { alistairLine = it }
      }
      runCatching { HomeApiClient.fetchOverview() }.onSuccess { (haCfg, defs) ->
        haConfigured = haCfg
        services = defs
        if (haCfg) {
          runCatching { HomeApiClient.fetchHaSummary() }.onSuccess { haSummary = it }
        }
      }
    }
  }

  LaunchedEffect(Unit) {
    withContext(Dispatchers.IO) { HomeApiClient.trackEvent("visit") }
    refreshData(includeAlistair = true)
    while (true) {
      val fmt = SimpleDateFormat("EEEE, d MMMM · h:mm a", Locale("en", "IN"))
      clockText = fmt.format(Date())
      delay(15_000)
      refreshData(includeAlistair = false)
    }
  }

  if (activeWebUrl != null) {
    InAppWebScreen(
      url = activeWebUrl!!,
      bg = bg,
      glass = glass,
      hairline = hairline,
      textPrimary = textPrimary,
      onClose = { activeWebUrl = null },
    )
    return
  }

  Surface(modifier = Modifier.fillMaxSize(), color = bg) {
    LazyColumn(
      modifier = Modifier
        .fillMaxSize()
        .statusBarsPadding()
        .navigationBarsPadding(),
      contentPadding = PaddingValues(horizontal = 20.dp, vertical = 22.dp),
      verticalArrangement = Arrangement.spacedBy(26.dp),
    ) {
      // Header: Alistair greeting + controls + date under search bar
      item {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
          Text(
            text = alistairLine,
            color = textPrimary,
            fontFamily = FontFamily.Serif,
            fontSize = 26.sp,
            lineHeight = 31.sp,
            modifier = Modifier
              .fillMaxWidth()
              .clickable { refreshData(includeAlistair = true) },
          )

          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Box(
              modifier = Modifier
                .weight(1f)
                .clip(CircleShape)
                .background(glass)
                .border(1.dp, hairline, CircleShape)
                .padding(horizontal = 14.dp, vertical = 10.dp),
            ) {
              Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Outlined.Search, contentDescription = null, tint = textMuted, modifier = Modifier.size(18.dp))
                Box(modifier = Modifier.weight(1f)) {
                  if (query.isEmpty()) {
                    Text("Search apps or Wikipedia", color = textMuted, fontSize = 14.sp)
                  }
                  BasicTextField(
                    value = query,
                    onValueChange = { query = it },
                    singleLine = true,
                    textStyle = TextStyle(color = textPrimary, fontSize = 14.sp),
                    cursorBrush = SolidColor(textPrimary),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = {
                      val q = query.trim()
                      if (q.isNotEmpty()) {
                        scope.launch(Dispatchers.IO) { HomeApiClient.trackEvent("search", q) }
                        val encoded = URLEncoder.encode(q, "UTF-8")
                        activeWebUrl = "http://wiki.home.pi.local/search?pattern=$encoded"
                      }
                    }),
                    modifier = Modifier.fillMaxWidth(),
                  )
                }
              }
            }

            IconButton(
              onClick = { showHaDialog = true },
              modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(glass)
                .border(1.dp, hairline, CircleShape),
            ) {
              Icon(Icons.Outlined.Home, contentDescription = "Home Assistant", tint = textPrimary, modifier = Modifier.size(18.dp))
            }

            IconButton(
              onClick = {
                isDark = !isDark
                prefs.edit().putBoolean("dark_mode", isDark).apply()
              },
              modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(glass)
                .border(1.dp, hairline, CircleShape),
            ) {
              Icon(Icons.Outlined.LightMode, contentDescription = "Appearance", tint = textPrimary, modifier = Modifier.size(18.dp))
            }
          }

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text("Alistair", color = textPrimary.copy(alpha = 0.72f), fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(clockText, color = textMuted, fontSize = 13.sp)
          }
        }
      }

      // Home section
      item {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("Home", color = textMuted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
          Surface(
            color = glass,
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, hairline),
          ) {
            val ha = haSummary
            if (!haConfigured || ha == null) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
              ) {
                Text(
                  "Connect Home Assistant for climate, solar, and vacuum.",
                  color = textMuted,
                  fontSize = 13.sp,
                  modifier = Modifier.weight(1f).padding(end = 12.dp),
                )
                TextButton(
                  onClick = { showHaDialog = true },
                  shape = CircleShape,
                  border = BorderStroke(1.dp, hairline),
                ) {
                  Text("Connect", color = textPrimary, fontSize = 13.sp)
                }
              }
            } else {
              Column(modifier = Modifier.fillMaxWidth()) {
                HaBlock(
                  label = "Solar",
                  value = ha.pvText,
                  detail = ha.pvSub,
                ) {
                  SoftPill(
                    text = if (ha.lenovoOn) "Lenovo · On" else "Lenovo · Off",
                    active = ha.lenovoOn,
                    accent = accent,
                    accentInk = accentInk,
                    textPrimary = textPrimary,
                    hairline = hairline,
                  ) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("switch", "turn_on", JSONObject().put("entity_id", "switch.lenovo_l340_gaming_pc"))
                      delay(600)
                      refreshData()
                    }
                  }
                  SoftPill(
                    text = if (ha.tvOn) "TV · On" else "TV · Off",
                    active = ha.tvOn,
                    accent = accent,
                    accentInk = accentInk,
                    textPrimary = textPrimary,
                    hairline = hairline,
                  ) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("media_player", "toggle", JSONObject().put("entity_id", "media_player.tv"))
                      delay(600)
                      refreshData()
                    }
                  }
                }
                HorizontalDivider(color = hairline)
                HaBlock(
                  label = "Bedroom AC",
                  value = ha.acText,
                  detail = ha.acSub,
                ) {
                  SoftPill("−1°", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService(
                        "climate", "set_temperature",
                        JSONObject().put("entity_id", "climate.bedroom_air_conditioner").put("temperature", ha.acTarget - 1)
                      )
                      delay(600)
                      refreshData()
                    }
                  }
                  SoftPill("+1°", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService(
                        "climate", "set_temperature",
                        JSONObject().put("entity_id", "climate.bedroom_air_conditioner").put("temperature", ha.acTarget + 1)
                      )
                      delay(600)
                      refreshData()
                    }
                  }
                  SoftPill(
                    text = if (!ha.acIsOff) "Turn Off" else "Turn On",
                    active = !ha.acIsOff,
                    accent = accent,
                    accentInk = accentInk,
                    textPrimary = textPrimary,
                    hairline = hairline,
                  ) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("climate", "toggle", JSONObject().put("entity_id", "climate.bedroom_air_conditioner"))
                      delay(600)
                      refreshData()
                    }
                  }
                }
                HorizontalDivider(color = hairline)
                HaBlock(
                  label = "Vacuum",
                  value = ha.vacText,
                  detail = ha.vacSub,
                ) {
                  SoftPill("House", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("switch", "turn_on", JSONObject().put("entity_id", "switch.clean_entire_house"))
                    }
                  }
                  SoftPill("Living", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("switch", "turn_on", JSONObject().put("entity_id", "switch.clean_living_room"))
                    }
                  }
                  SoftPill("Bedroom", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("switch", "turn_on", JSONObject().put("entity_id", "switch.clean_bedroom"))
                    }
                  }
                  SoftPill("Dock", false, accent, accentInk, textPrimary, hairline) {
                    scope.launch(Dispatchers.IO) {
                      HomeApiClient.callHaService("script", "turn_on", JSONObject().put("entity_id", "script.return_to_dock"))
                    }
                  }
                }
              }
            }
          }
        }
      }

      // Library & Tools
      item {
        val q = query.trim().lowercase()
        val filtered = PRIMARY_APPS.filter {
          q.isEmpty() || it.name.lowercase().contains(q) || it.desc.lowercase().contains(q)
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("Library & Tools", color = textMuted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
          Surface(
            color = glass,
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, hairline),
          ) {
            Column(modifier = Modifier.padding(8.dp)) {
              filtered.chunked(2).forEach { rowItems ->
                Row(modifier = Modifier.fillMaxWidth()) {
                  rowItems.forEach { app ->
                    val def = services.find { it.id == app.id }
                    val url = def?.url ?: "http://${app.id}.home.pi.local"
                    Row(
                      modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(14.dp))
                        .clickable {
                          scope.launch(Dispatchers.IO) { HomeApiClient.trackEvent("click", app.id) }
                          activeWebUrl = url
                        }
                        .padding(12.dp),
                      verticalAlignment = Alignment.Top,
                      horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                      Box(
                        modifier = Modifier
                          .size(34.dp)
                          .clip(RoundedCornerShape(10.dp))
                          .background(glassHover)
                          .border(1.dp, hairline, RoundedCornerShape(10.dp)),
                        contentAlignment = Alignment.Center,
                      ) {
                        Icon(app.icon, contentDescription = null, tint = textPrimary, modifier = Modifier.size(17.dp))
                      }
                      Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(app.name, color = textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(app.desc, color = textMuted, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                      }
                    }
                  }
                  if (rowItems.size == 1) Spacer(modifier = Modifier.weight(1f))
                }
              }
            }
          }
        }
      }

      // Quiet system footer
      item {
        val sysApps = services.filter { it.id in FOOTER_IDS }
        if (sysApps.isNotEmpty()) {
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            HorizontalDivider(color = hairline)
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(18.dp),
              verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
              sysApps.forEach { svc ->
                Text(
                  text = svc.name,
                  color = textMuted,
                  fontSize = 13.sp,
                  fontWeight = FontWeight.Medium,
                  modifier = Modifier.clickable {
                    scope.launch(Dispatchers.IO) { HomeApiClient.trackEvent("click", svc.id) }
                    activeWebUrl = svc.url
                  },
                )
              }
            }
          }
        }
      }
    }
  }

  if (showHaDialog) {
    HaConnectDialog(
      glass = glass,
      hairline = hairline,
      textPrimary = textPrimary,
      textMuted = textMuted,
      accent = accent,
      accentInk = accentInk,
      onDismiss = { showHaDialog = false },
      onConnected = {
        showHaDialog = false
        refreshData()
      },
    )
  }
}

@Composable
private fun HaBlock(
  label: String,
  value: String,
  detail: String,
  actions: @Composable RowScope.() -> Unit,
) {
  Column(
    modifier = Modifier
      .fillMaxWidth()
      .padding(horizontal = 18.dp, vertical = 16.dp),
    verticalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    Text(label, color = Color(0xFF98989F), fontSize = 12.sp, fontWeight = FontWeight.Medium)
    Text(value, fontFamily = FontFamily.Serif, fontSize = 30.sp, lineHeight = 32.sp)
    Text(detail, color = Color(0xFF98989F), fontSize = 13.sp)
    Row(
      modifier = Modifier.padding(top = 4.dp),
      horizontalArrangement = Arrangement.spacedBy(6.dp),
      content = actions,
    )
  }
}

@Composable
private fun SoftPill(
  text: String,
  active: Boolean,
  accent: Color,
  accentInk: Color,
  textPrimary: Color,
  hairline: Color,
  onClick: () -> Unit,
) {
  Box(
    modifier = Modifier
      .clip(CircleShape)
      .background(if (active) accent else Color.Transparent)
      .border(1.dp, if (active) Color.Transparent else hairline, CircleShape)
      .clickable(onClick = onClick)
      .padding(horizontal = 13.dp, vertical = 7.dp),
  ) {
    Text(text, color = if (active) accentInk else textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
  }
}

@Composable
private fun HaConnectDialog(
  glass: Color,
  hairline: Color,
  textPrimary: Color,
  textMuted: Color,
  accent: Color,
  accentInk: Color,
  onDismiss: () -> Unit,
  onConnected: () -> Unit,
) {
  var url by remember { mutableStateOf("http://192.168.10.100:8123") }
  var token by remember { mutableStateOf("") }
  var status by remember { mutableStateOf("") }
  val scope = rememberCoroutineScope()

  AlertDialog(
    onDismissRequest = onDismiss,
    containerColor = glass,
    title = { Text("Home Assistant", fontFamily = FontFamily.Serif, color = textPrimary) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          "Enter a Long-Lived Access Token from Home Assistant Profile → Security.",
          color = textMuted,
          fontSize = 13.sp,
        )
        OutlinedTextField(
          value = url,
          onValueChange = { url = it },
          label = { Text("Address") },
          singleLine = true,
        )
        OutlinedTextField(
          value = token,
          onValueChange = { token = it },
          label = { Text("Access Token") },
          singleLine = true,
          visualTransformation = PasswordVisualTransformation(),
        )
        if (status.isNotEmpty()) {
          Text(status, color = textMuted, fontSize = 12.sp)
        }
      }
    },
    confirmButton = {
      Button(
        onClick = {
          status = "Connecting…"
          scope.launch(Dispatchers.IO) {
            val (ok, err) = HomeApiClient.saveHaConfig(url, token)
            withContext(Dispatchers.Main) {
              if (ok) onConnected() else status = err.ifEmpty { "Could not connect" }
            }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = accentInk),
      ) { Text("Connect") }
    },
    dismissButton = {
      TextButton(onClick = onDismiss) { Text("Cancel", color = textPrimary) }
    },
  )
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun InAppWebScreen(
  url: String,
  bg: Color,
  glass: Color,
  hairline: Color,
  textPrimary: Color,
  onClose: () -> Unit,
) {
  var webViewRef by remember { mutableStateOf<WebView?>(null) }
  var pageTitle by remember { mutableStateOf(url.removePrefix("http://")) }

  BackHandler {
    val wv = webViewRef
    if (wv != null && wv.canGoBack()) wv.goBack() else onClose()
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(bg)
      .statusBarsPadding()
      .navigationBarsPadding(),
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .background(glass)
        .border(1.dp, hairline)
        .padding(horizontal = 12.dp, vertical = 10.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      IconButton(onClick = onClose, modifier = Modifier.size(34.dp)) {
        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Home", tint = textPrimary)
      }
      Text(pageTitle, color = textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }

    AndroidView(
      modifier = Modifier.fillMaxSize(),
      factory = { ctx ->
        WebView(ctx).apply {
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.loadWithOverviewMode = true
          settings.useWideViewPort = true
          webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView?, title: String?) {
              if (!title.isNullOrBlank()) pageTitle = title
            }
          }
          webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = false
          }
          loadUrl(url)
          webViewRef = this
        }
      },
    )
  }
}
