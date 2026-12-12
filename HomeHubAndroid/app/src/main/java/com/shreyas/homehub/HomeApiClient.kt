package com.shreyas.homehub

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class AlistairSlipup(
  val prefix: String,
  val slip: String,
  val correction: String,
)

data class AlistairReply(
  val line: String,
  val slipup: AlistairSlipup? = null,
)

data class SearchHit(
  val title: String,
  val kind: String,
  val url: String? = null,
  val haDomain: String? = null,
  val haService: String? = null,
  val haPayload: JSONObject? = null,
)

data class ServiceDef(
  val id: String,
  val name: String,
  val sub: String,
  val url: String,
  val category: String,
  val up: Boolean = true,
)

data class HaSummary(
  val pvText: String = "Off",
  val pvSub: String = "Inverter switched off",
  val acText: String = "Off",
  val acSub: String = "Switched off",
  val acIsOff: Boolean = true,
  val acTarget: Int = 24,
  val vacText: String = "Off",
  val vacSub: String = "Switched off",
  val lenovoOn: Boolean = false,
  val tvOn: Boolean = false,
  val adguardOff: Boolean = false,
)

object HomeApiClient {
  private val jsonMedia = "application/json; charset=utf-8".toMediaType()
  private val client = OkHttpClient.Builder()
    .connectTimeout(2500, TimeUnit.MILLISECONDS)
    .readTimeout(4500, TimeUnit.MILLISECONDS)
    .build()

  private val candidates = listOf(
    "http://home.pi.local",
    "http://192.168.10.100:3000",
    "http://100.83.26.115:3000",
  )

  @Volatile
  var activeBaseUrl: String = candidates.first()
    private set

  fun resolveBaseUrl(): String {
    for (base in candidates) {
      try {
        val req = Request.Builder().url("$base/api/health").get().build()
        client.newCall(req).execute().use { resp ->
          if (resp.isSuccessful) {
            activeBaseUrl = base
            return base
          }
        }
      } catch (_: Exception) {
      }
    }
    return activeBaseUrl
  }

  fun fetchAlistairReply(): AlistairReply {
    val base = resolveBaseUrl()
    val req = Request.Builder()
      .url("$base/api/alistair")
      .header("X-Alistair-Device", android.os.Build.MODEL ?: "Pixel 8a")
      .get()
      .build()
    client.newCall(req).execute().use { resp ->
      val root = JSONObject(resp.body?.string().orEmpty())
      val line = root.optString("line", "House is upright, Shreyas.")
      val slipObj = root.optJSONObject("slipup")
      val slipup = if (slipObj != null) {
        AlistairSlipup(
          prefix = slipObj.optString("prefix", ""),
          slip = slipObj.optString("slip", ""),
          correction = slipObj.optString("correction", ""),
        )
      } else null
      return AlistairReply(line = line, slipup = slipup)
    }
  }

  fun fetchAlistair(): String = fetchAlistairReply().line

  fun fetchOverview(): Pair<Boolean, List<ServiceDef>> {
    val base = resolveBaseUrl()
    val req = Request.Builder()
      .url("$base/api/overview")
      .header("X-Alistair-Device", android.os.Build.MODEL ?: "Pixel 8a")
      .get()
      .build()
    client.newCall(req).execute().use { resp ->
      val root = JSONObject(resp.body?.string().orEmpty())
      val haConfigured = root.optBoolean("ha_configured", false)
      val servicesObj = root.optJSONObject("services") ?: JSONObject()
      val defsArr = root.optJSONArray("service_defs")
      val list = mutableListOf<ServiceDef>()
      if (defsArr != null) {
        for (i in 0 until defsArr.length()) {
          val o = defsArr.getJSONObject(i)
          val id = o.getString("id")
          val st = servicesObj.optJSONObject(id)
          val up = st?.optBoolean("up", true) ?: true
          list.add(
            ServiceDef(
              id = id,
              name = o.getString("name"),
              sub = o.getString("sub"),
              url = o.getString("url"),
              category = o.optString("category", "infra"),
              up = up,
            )
          )
        }
      }
      return haConfigured to list
    }
  }

  fun fetchHaSummary(): HaSummary? {
    val base = resolveBaseUrl()
    val req = Request.Builder().url("$base/api/ha/summary").get().build()
    client.newCall(req).execute().use { resp ->
      if (!resp.isSuccessful) return null
      val root = JSONObject(resp.body?.string().orEmpty())
      val entities = root.optJSONObject("entities") ?: return null

      fun stateOf(id: String, fallback: String = "unavailable"): String {
        return entities.optJSONObject(id)?.optString("state", fallback) ?: fallback
      }

      fun attrOf(id: String, key: String, fallback: String = ""): String {
        val attrs = entities.optJSONObject(id)?.optJSONObject("attributes") ?: return fallback
        return if (attrs.has(key)) attrs.optString(key, fallback) else fallback
      }

      val pvRaw = stateOf("sensor.inverter_pv_power", "unavailable")
      val pvOff = pvRaw == "unavailable" || pvRaw == "unknown"
      val todayKwh = stateOf("sensor.inverter_today_production", "0")
      val savings = stateOf("sensor.monthly_solar_savings", "—")

      val acState = stateOf("climate.bedroom_air_conditioner", "off")
      val acIsOff = acState == "off" || acState == "unavailable" || acState == "unknown"
      val acTarget = attrOf("climate.bedroom_air_conditioner", "temperature", "24").toDoubleOrNull()?.toInt() ?: 24
      val acCur = stateOf(
        "sensor.bedroom_air_conditioner_temperature",
        attrOf("climate.bedroom_air_conditioner", "current_temperature", "—")
      )

      val vacState = stateOf("vacuum.l10_prime", "docked")
      val vacOff = vacState == "unavailable" || vacState == "unknown"
      val vacBat = stateOf("sensor.l10_prime_battery_level", "—")

      val lenovoOn = stateOf("switch.lenovo_l340_gaming_pc", "off") == "on"
      val tvState = stateOf("media_player.tv", "off")
      val tvOn = tvState != "off" && tvState != "unavailable" && tvState != "unknown"
      val adguardOff = stateOf("binary_sensor.adguard_protection", "on") == "off"

      return HaSummary(
        pvText = if (pvOff) "Off" else "$pvRaw W",
        pvSub = if (pvOff) "Inverter switched off" else "$todayKwh kWh today · ₹$savings saved",
        acText = if (acIsOff) "Off" else "${acTarget}°",
        acSub = if (acIsOff) "Room $acCur° · Switched off" else "Room $acCur° · $acState",
        acIsOff = acIsOff,
        acTarget = acTarget,
        vacText = if (vacOff) "Off" else "$vacBat%",
        vacSub = if (vacOff) "Switched off" else vacState,
        lenovoOn = lenovoOn,
        tvOn = tvOn,
        adguardOff = adguardOff,
      )
    }
  }

  fun callHaService(domain: String, service: String, payload: JSONObject): Boolean {
    val base = resolveBaseUrl()
    val req = Request.Builder()
      .url("$base/api/ha/services/$domain/$service")
      .post(payload.toString().toRequestBody(jsonMedia))
      .build()
    client.newCall(req).execute().use { return it.isSuccessful }
  }

  fun saveHaConfig(url: String, token: String): Pair<Boolean, String> {
    val base = resolveBaseUrl()
    val payload = JSONObject().put("url", url).put("token", token)
    val req = Request.Builder()
      .url("$base/api/ha/config")
      .post(payload.toString().toRequestBody(jsonMedia))
      .build()
    client.newCall(req).execute().use { resp ->
      val body = JSONObject(resp.body?.string().orEmpty())
      return (resp.isSuccessful && body.optBoolean("ok", false)) to body.optString("error", "")
    }
  }

  fun fetchUniversalSearch(query: String): List<SearchHit> {
    if (query.isBlank()) return emptyList()
    val base = resolveBaseUrl()
    val enc = java.net.URLEncoder.encode(query, "UTF-8")
    val req = Request.Builder()
      .url("$base/api/search?q=$enc")
      .header("X-Alistair-Device", android.os.Build.MODEL ?: "Pixel 8a")
      .get()
      .build()
    client.newCall(req).execute().use { resp ->
      if (!resp.isSuccessful) return emptyList()
      val root = JSONObject(resp.body?.string().orEmpty())
      val out = mutableListOf<SearchHit>()

      val apps = root.optJSONArray("apps")
      if (apps != null) {
        for (i in 0 until apps.length()) {
          val o = apps.getJSONObject(i)
          out.add(SearchHit(title = o.getString("name"), kind = "App", url = o.getString("url")))
        }
      }

      val home = root.optJSONArray("home")
      if (home != null) {
        for (i in 0 until home.length()) {
          val o = home.getJSONObject(i)
          out.add(
            SearchHit(
              title = o.getString("name"),
              kind = "Home",
              haDomain = o.getString("domain"),
              haService = o.getString("service"),
              haPayload = o.optJSONObject("payload") ?: JSONObject(),
            )
          )
        }
      }

      val zims = root.optJSONArray("zims")
      if (zims != null) {
        for (i in 0 until minOf(zims.length(), 4)) {
          val o = zims.getJSONObject(i)
          out.add(SearchHit(title = o.getString("name"), kind = "Offline Pack", url = o.getString("url")))
        }
      }

      val web = root.optJSONArray("web")
      if (web != null) {
        for (i in 0 until web.length()) {
          val o = web.getJSONObject(i)
          out.add(SearchHit(title = o.getString("name"), kind = "Search", url = o.getString("url")))
        }
      }
      return out
    }
  }

  fun trackEvent(type: String, target: String? = null) {
    try {
      val base = activeBaseUrl
      val payload = JSONObject().put("type", type)
      if (target != null) payload.put("target", target)
      val req = Request.Builder()
        .url("$base/api/alistair/event")
        .post(payload.toString().toRequestBody(jsonMedia))
        .build()
      client.newCall(req).execute().close()
    } catch (_: Exception) {
    }
  }
}
