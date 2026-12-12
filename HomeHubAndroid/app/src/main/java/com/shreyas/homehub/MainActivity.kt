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
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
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
import androidx.compose.material.icons.automirrored.outlined.MenuBook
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
import androidx.compose.ui.text.font.Font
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

private val InstrumentSerif = FontFamily(
  Font(R.font.instrument_serif, FontWeight.Normal),
)

private val JakartaSans = FontFamily(
  Font(R.font.jakarta_regular, FontWeight.Normal),
  Font(R.font.jakarta_medium, FontWeight.Medium),
  Font(R.font.jakarta_semibold, FontWeight.SemiBold),
)

private data class AppMeta(val id: String, val name: String, val desc: String, val icon: ImageVector)

private val PRIMARY_APPS = listOf(
  AppMeta("wiki", "Wikipedia", "Offline encyclopedia", Icons.Outlined.Public),
  AppMeta("read", "Reading", "Books & manuals", Icons.AutoMirrored.Outlined.MenuBook),
  AppMeta("pdf", "PDF Tools", "Merge & compress", Icons.Outlined.PictureAsPdf),
  AppMeta("photos", "Photos", "Family library", Icons.Outlined.PhotoLibrary),
  AppMeta("music", "Music", "Personal audio", Icons.Outlined.MusicNote),
  AppMeta("draw", "Whiteboard", "Quick sketches", Icons.Outlined.Draw),
  AppMeta("tools", "Utilities", "Everyday tools", Icons.Outlined.Build),
  AppMeta("chef", "CyberChef", "File decoding", Icons.Outlined.Code),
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

  val bg = if (isDark) Color(0xFF0A0A0C) else Color(0xFFF5F5F7)
  val glass = if (isDark) Color(0xE0161619) else Color(0xE6FFFFFF)
  val glassSubtle = if (isDark) Color(0xFF202024) else Color(0xFFEBEBEF)
  val hairline = if (isDark) Color(0x16FFFFFF) else Color(0x12000000)
  val textPrimary = if (isDark) Color(0xFFF5F5F7) else Color(0xFF1D1D1F)
  val textMuted = if (isDark) Color(0xFF8E8E93) else Color(0xFF6E6E73)
  val accent = if (isDark) Color(0xFFF5F5F7) else Color(0xFF1D1D1F)
  val accentInk = if (isDark) Color(0xFF0A0A0C) else Color(0xFFFFFFFF)

  var alistairReply by remember { mutableStateOf<AlistairReply?>(null) }
  var alistairDisplay by remember { mutableStateOf("") }
  var alistairThinking by remember { mutableStateOf(true) }
  var services by remember { mutableStateOf<List<ServiceDef>>(emptyList()) }
  var haConfigured by remember { mutableStateOf(false) }
  var haSummary by remember { mutableStateOf<HaSummary?>(null) }
  var query by remember { mutableStateOf("") }
  var searchHits by remember { mutableStateOf<List<SearchHit>>(emptyList()) }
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

  LaunchedEffect(alistairReply) {
    val reply = alistairReply ?: return@LaunchedEffect
    alistairThinking = false
    val slip = reply.slipup
    if (slip != null && slip.prefix.isNotEmpty() && slip.slip.isNotEmpty()) {
      val draft = slip.prefix + slip.slip
      for (i in 1..draft.length) {
        alistairDisplay = draft.substring(0, i)
        val ch = draft[i - 1]
        delay(when (ch) { ',', '—' -> 95L; '.', '?' -> 150L; else -> 19L })
      }
      delay(420L)
      for (i in (draft.length - 1) downTo slip.prefix.length) {
        alistairDisplay = draft.substring(0, i)
        delay(16L)
      }
      delay(160L)
      val finalLine = slip.prefix + slip.correction
      for (i in (slip.prefix.length + 1)..finalLine.length) {
        alistairDisplay = finalLine.substring(0, i)
        val ch = finalLine[i - 1]
        delay(when (ch) { ',', '—' -> 95L; '.', '?' -> 150L; else -> 20L })
      }
    } else {
      val line = reply.line
      for (i in 1..line.length) {
        alistairDisplay = line.substring(0, i)
        val ch = line[i - 1]
        delay(when (ch) { ',', '—' -> 95L; '.', '?' -> 150L; else -> 19L })
      }
    }
  }

  fun refreshData(includeAlistair: Boolean = false) {
    if (includeAlistair) {
      alistairThinking = true
    }
    scope.launch(Dispatchers.IO) {
      if (includeAlistair) {
        val start = System.currentTimeMillis()
        val fetched = runCatching { HomeApiClient.fetchAlistairReply() }.getOrNull()
        val elapsed = System.currentTimeMillis() - start
        if (elapsed < 450L) delay(450L - elapsed)
        if (fetched != null) {
          alistairReply = fetched
        } else {
          alistairThinking = false
          if (alistairDisplay.isEmpty()) alistairDisplay = "House is upright, Shreyas."
        }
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

  LaunchedEffect(query) {
    val q = query.trim()
    if (q.isEmpty()) {
      searchHits = emptyList()
    } else {
      delay(90)
      searchHits = withContext(Dispatchers.IO) {
        runCatching { HomeApiClient.fetchUniversalSearch(q) }.getOrDefault(emptyList())
      }
    }
  }

  LaunchedEffect(Unit) {
    withContext(Dispatchers.IO) { HomeApiClient.trackEvent("visit") }
    refreshData(includeAlistair = true)
    while (true) {
      val fmt = SimpleDateFormat("EEEE, d MMMM · h:mm a", Locale.forLanguageTag("en-IN"))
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
      contentPadding = PaddingValues(horizontal = 22.dp, vertical = 20.dp),
      verticalArrangement = Arrangement.spacedBy(28.dp),
    ) {
      // Spacious Editorial Hero Header for Alistair
      item {
        Column(modifier = Modifier.fillMaxWidth()) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = "Alistair",
              color = textMuted,
              fontFamily = JakartaSans,
              fontSize = 13.sp,
              fontWeight = FontWeight.Medium,
              letterSpacing = 0.2.sp,
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
              IconButton(
                onClick = { showHaDialog = true },
                modifier = Modifier
                  .size(36.dp)
                  .clip(CircleShape)
                  .background(glass)
                  .border(1.dp, hairline, CircleShape),
              ) {
                Icon(Icons.Outlined.Home, contentDescription = "Home Assistant", tint = textPrimary, modifier = Modifier.size(16.dp))
              }

              IconButton(
                onClick = {
                  isDark = !isDark
                  prefs.edit().putBoolean("dark_mode", isDark).apply()
                },
                modifier = Modifier
                  .size(36.dp)
                  .clip(CircleShape)
                  .background(glass)
                  .border(1.dp, hairline, CircleShape),
              ) {
                Icon(Icons.Outlined.LightMode, contentDescription = "Appearance", tint = textPrimary, modifier = Modifier.size(16.dp))
              }
            }
          }

          Spacer(modifier = Modifier.height(22.dp))

          // Generous Hero Space for Alistair's Remark (3-dot wave -> live typing & slip-up backspace)
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .defaultMinSize(minHeight = 96.dp)
              .animateContentSize(animationSpec = spring(stiffness = Spring.StiffnessLow))
              .clickable { refreshData(includeAlistair = true) },
            contentAlignment = Alignment.CenterStart,
          ) {
            AnimatedContent(
              targetState = alistairThinking,
              transitionSpec = {
                fadeIn(tween(280, easing = FastOutSlowInEasing)) togetherWith
                  fadeOut(tween(200, easing = FastOutSlowInEasing))
              },
              label = "alistair_thinking",
            ) { thinking ->
              if (thinking) {
                TypingDotsWave(color = textMuted)
              } else {
                Text(
                  text = alistairDisplay,
                  color = textPrimary,
                  fontFamily = InstrumentSerif,
                  fontSize = 31.sp,
                  lineHeight = 37.sp,
                  letterSpacing = (-0.3).sp,
                )
              }
            }
          }

          Spacer(modifier = Modifier.height(22.dp))

          // Spotlight Search Pill
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .clip(CircleShape)
              .background(glass)
              .border(1.dp, hairline, CircleShape)
              .padding(horizontal = 16.dp, vertical = 12.dp),
          ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
              Icon(Icons.Outlined.Search, contentDescription = null, tint = textMuted, modifier = Modifier.size(17.dp))
              Box(modifier = Modifier.weight(1f)) {
                if (query.isEmpty()) {
                  Text("Search apps or Wikipedia", color = textMuted, fontFamily = JakartaSans, fontSize = 14.sp)
                }
                BasicTextField(
                  value = query,
                  onValueChange = { query = it },
                  singleLine = true,
                  textStyle = TextStyle(color = textPrimary, fontFamily = JakartaSans, fontSize = 14.sp),
                  cursorBrush = SolidColor(textPrimary),
                  keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                  keyboardActions = KeyboardActions(onSearch = {
                    val q = query.trim()
                    if (q.isNotEmpty()) {
                      scope.launch(Dispatchers.IO) { HomeApiClient.trackEvent("search", q) }
                      val encoded = URLEncoder.encode(q, "UTF-8")
                      val wikiBase = if (HomeApiClient.activeBaseUrl.contains("100.83.26.115")) "http://100.83.26.115:8085" else "http://wiki.home.pi.local"
                      activeWebUrl = "$wikiBase/search?pattern=$encoded"
                    }
                  }),
                  modifier = Modifier.fillMaxWidth(),
                )
              }
            }
          }

          Spacer(modifier = Modifier.height(8.dp))

          // Date & Time right-aligned directly under search bar
          Text(
            text = clockText,
            color = textMuted,
            fontFamily = JakartaSans,
            fontSize = 12.sp,
            modifier = Modifier.align(Alignment.End).padding(end = 6.dp),
          )
        }
      }

      if (searchHits.isNotEmpty()) {
        item {
          Surface(
            color = glass,
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, hairline),
          ) {
            Column(modifier = Modifier.padding(8.dp)) {
              searchHits.forEach { hit ->
                Row(
                  modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable {
                      if (hit.url != null) {
                        activeWebUrl = hit.url
                      } else if (hit.haDomain != null && hit.haService != null) {
                        scope.launch(Dispatchers.IO) {
                          HomeApiClient.callHaService(hit.haDomain, hit.haService, hit.haPayload ?: JSONObject())
                          delay(600)
                          refreshData()
                        }
                      }
                    }
                    .padding(horizontal = 12.dp, vertical = 11.dp),
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.CenterVertically,
                ) {
                  Text(
                    text = hit.title,
                    color = textPrimary,
                    fontFamily = JakartaSans,
                    fontSize = 14.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(end = 10.dp),
                  )
                  Text(hit.kind, color = textMuted, fontFamily = JakartaSans, fontSize = 11.sp)
                }
              }
            }
          }
        }
      }

      // Home Section (2-column Solar + AC over Vacuum)
      item {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            text = "Home",
            color = textMuted,
            fontFamily = JakartaSans,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 4.dp),
          )
          Surface(
            color = glass,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, hairline),
          ) {
            val ha = haSummary
            if (!haConfigured || ha == null) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(horizontal = 20.dp, vertical = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
              ) {
                Text(
                  "Connect Home Assistant for climate, solar, and vacuum.",
                  color = textMuted,
                  fontFamily = JakartaSans,
                  fontSize = 13.sp,
                  modifier = Modifier.weight(1f).padding(end = 12.dp),
                )
                TextButton(
                  onClick = { showHaDialog = true },
                  shape = CircleShape,
                  border = BorderStroke(1.dp, hairline),
                ) {
                  Text("Connect", color = textPrimary, fontFamily = JakartaSans, fontSize = 13.sp)
                }
              }
            } else {
              Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                  modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                ) {
                  // Solar
                  Column(
                    modifier = Modifier
                      .weight(1f)
                      .padding(horizontal = 18.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                  ) {
                    Text("Solar", color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text(ha.pvText, color = textPrimary, fontFamily = InstrumentSerif, fontSize = 32.sp, lineHeight = 34.sp)
                    Text(ha.pvSub, color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp, lineHeight = 16.sp)
                    Spacer(modifier = Modifier.height(2.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                      SoftPill(
                        text = if (ha.lenovoOn) "PC · On" else "PC · Off",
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
                  }

                  Box(modifier = Modifier.width(1.dp).fillMaxHeight().background(hairline))

                  // Bedroom AC
                  Column(
                    modifier = Modifier
                      .weight(1f)
                      .padding(horizontal = 18.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                  ) {
                    Text("Bedroom AC", color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text(ha.acText, color = textPrimary, fontFamily = InstrumentSerif, fontSize = 32.sp, lineHeight = 34.sp)
                    Text(ha.acSub, color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp, lineHeight = 16.sp)
                    Spacer(modifier = Modifier.height(2.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                        text = if (!ha.acIsOff) "Off" else "On",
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
                  }
                }

                HorizontalDivider(color = hairline)

                // Vacuum row
                Column(
                  modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 16.dp),
                  verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                  Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                  ) {
                    Text("Vacuum · ${ha.vacSub}", color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text(ha.vacText, color = textPrimary, fontFamily = InstrumentSerif, fontSize = 24.sp)
                  }
                  Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
      }

      // Library & Tools
      item {
        val q = query.trim().lowercase()
        val allowedIds = if (services.isEmpty()) null else services.map { it.id }.toSet()
        val filtered = PRIMARY_APPS.filter {
          (allowedIds == null || it.id in allowedIds) &&
            (q.isEmpty() || it.name.lowercase().contains(q) || it.desc.lowercase().contains(q))
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            text = "Library & Tools",
            color = textMuted,
            fontFamily = JakartaSans,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 4.dp),
          )
          Surface(
            color = glass,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, hairline),
          ) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
              filtered.chunked(2).forEach { rowItems ->
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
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
                        .padding(horizontal = 12.dp, vertical = 14.dp),
                      verticalAlignment = Alignment.CenterVertically,
                      horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                      Box(
                        modifier = Modifier
                          .size(38.dp)
                          .clip(RoundedCornerShape(11.dp))
                          .background(glassSubtle)
                          .border(1.dp, hairline, RoundedCornerShape(11.dp)),
                        contentAlignment = Alignment.Center,
                      ) {
                        Icon(app.icon, contentDescription = null, tint = textPrimary, modifier = Modifier.size(18.dp))
                      }
                      Text(
                        text = app.name,
                        color = textPrimary,
                        fontFamily = JakartaSans,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                      )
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
          Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            HorizontalDivider(color = hairline)
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(20.dp),
              verticalArrangement = Arrangement.spacedBy(10.dp),
              modifier = Modifier.padding(bottom = 12.dp),
            ) {
              sysApps.forEach { svc ->
                Text(
                  text = svc.name,
                  color = textMuted,
                  fontFamily = JakartaSans,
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
private fun TypingDotsWave(color: Color) {
  val transition = rememberInfiniteTransition(label = "dots_wave")
  val phase by transition.animateFloat(
    initialValue = 0f,
    targetValue = 1f,
    animationSpec = infiniteRepeatable(
      animation = tween(durationMillis = 1200, easing = LinearEasing),
      repeatMode = RepeatMode.Restart,
    ),
    label = "wave_phase",
  )
  Row(
    horizontalArrangement = Arrangement.spacedBy(7.dp),
    verticalAlignment = Alignment.CenterVertically,
    modifier = Modifier.padding(vertical = 12.dp),
  ) {
    repeat(3) { index ->
      // Sequential wave: dot 0 -> dot 1 -> dot 2 -> brief rest -> repeat
      val start = index * 0.16f
      val end = start + 0.36f
      val local = if (phase in start..end) (phase - start) / 0.36f else 0f
      val wave = kotlin.math.sin(local * Math.PI).toFloat()
      Box(
        modifier = Modifier
          .offset(y = (-7f * wave).dp)
          .size(7.dp)
          .clip(CircleShape)
          .background(color.copy(alpha = 0.38f + 0.62f * wave)),
      )
    }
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
  val bgColor by animateColorAsState(
    targetValue = if (active) accent else Color.Transparent,
    animationSpec = tween(260, easing = FastOutSlowInEasing),
    label = "pill_bg",
  )
  val fgColor by animateColorAsState(
    targetValue = if (active) accentInk else textPrimary,
    animationSpec = tween(260, easing = FastOutSlowInEasing),
    label = "pill_fg",
  )
  Box(
    modifier = Modifier
      .clip(CircleShape)
      .background(bgColor)
      .border(1.dp, if (active) Color.Transparent else hairline, CircleShape)
      .clickable(onClick = onClick)
      .padding(horizontal = 11.dp, vertical = 6.dp),
  ) {
    Text(text, color = fgColor, fontFamily = JakartaSans, fontSize = 11.sp, fontWeight = FontWeight.Medium)
  }
}

@Composable
private fun HaConnectDialog(
  glass: Color,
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
    title = { Text("Home Assistant", fontFamily = InstrumentSerif, fontSize = 24.sp, color = textPrimary) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          "Enter a Long-Lived Access Token from Home Assistant Profile → Security.",
          color = textMuted,
          fontFamily = JakartaSans,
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
          Text(status, color = textMuted, fontFamily = JakartaSans, fontSize = 12.sp)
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
      ) { Text("Connect", fontFamily = JakartaSans) }
    },
    dismissButton = {
      TextButton(onClick = onDismiss) { Text("Cancel", color = textPrimary, fontFamily = JakartaSans) }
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
      Text(
        text = pageTitle,
        color = textPrimary,
        fontFamily = JakartaSans,
        fontSize = 14.sp,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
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
