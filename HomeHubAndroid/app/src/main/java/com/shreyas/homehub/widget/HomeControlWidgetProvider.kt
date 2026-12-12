package com.shreyas.homehub.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.shreyas.homehub.HomeApiClient
import com.shreyas.homehub.MainActivity
import com.shreyas.homehub.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

class HomeControlWidgetProvider : AppWidgetProvider() {

  companion object {
    const val ACTION_REFRESH = "com.shreyas.homehub.ACTION_WIDGET_REFRESH"
    const val ACTION_TOGGLE_AC = "com.shreyas.homehub.ACTION_TOGGLE_AC"
    const val ACTION_CLEAN_HOUSE = "com.shreyas.homehub.ACTION_CLEAN_HOUSE"
    const val ACTION_WAKE_LENOVO = "com.shreyas.homehub.ACTION_WAKE_LENOVO"
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    val pending = goAsync()
    CoroutineScope(Dispatchers.IO).launch {
      try {
        updateAllWidgets(context, appWidgetManager, appWidgetIds)
      } finally {
        pending.finish()
      }
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    val action = intent.action ?: return
    if (action !in setOf(ACTION_REFRESH, ACTION_TOGGLE_AC, ACTION_CLEAN_HOUSE, ACTION_WAKE_LENOVO)) return

    val pending = goAsync()
    CoroutineScope(Dispatchers.IO).launch {
      try {
        when (action) {
          ACTION_TOGGLE_AC -> HomeApiClient.callHaService(
            "climate", "toggle", JSONObject().put("entity_id", "climate.bedroom_air_conditioner")
          )
          ACTION_CLEAN_HOUSE -> HomeApiClient.callHaService(
            "switch", "turn_on", JSONObject().put("entity_id", "switch.clean_entire_house")
          )
          ACTION_WAKE_LENOVO -> HomeApiClient.callHaService(
            "switch", "turn_on", JSONObject().put("entity_id", "switch.lenovo_l340_gaming_pc")
          )
        }
        val mgr = AppWidgetManager.getInstance(context)
        val ids = mgr.getAppWidgetIds(ComponentName(context, HomeControlWidgetProvider::class.java))
        updateAllWidgets(context, mgr, ids)
      } finally {
        pending.finish()
      }
    }
  }

  private fun updateAllWidgets(context: Context, mgr: AppWidgetManager, ids: IntArray) {
    val line = runCatching { HomeApiClient.fetchAlistair() }
      .getOrDefault("Alistair is momentarily unreachable, Shreyas.")
    val ha = runCatching { HomeApiClient.fetchHaSummary() }.getOrNull()

    for (id in ids) {
      val views = RemoteViews(context.packageName, R.layout.widget_home_control)
      views.setTextViewText(R.id.widget_alistair_line, line)
      views.setTextViewText(R.id.widget_btn_ac, if (ha == null) "AC" else "AC · ${ha.acText}")
      views.setTextViewText(R.id.widget_btn_vac, if (ha == null) "Clean" else "Vac · ${ha.vacText}")
      views.setTextViewText(
        R.id.widget_btn_lenovo,
        if (ha == null) "Lenovo" else if (ha.lenovoOn) "Lenovo · On" else "Lenovo · Off"
      )

      val openApp = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_alistair_line, openApp)

      views.setOnClickPendingIntent(R.id.widget_refresh, broadcastIntent(context, ACTION_REFRESH, 1))
      views.setOnClickPendingIntent(R.id.widget_btn_ac, broadcastIntent(context, ACTION_TOGGLE_AC, 2))
      views.setOnClickPendingIntent(R.id.widget_btn_vac, broadcastIntent(context, ACTION_CLEAN_HOUSE, 3))
      views.setOnClickPendingIntent(R.id.widget_btn_lenovo, broadcastIntent(context, ACTION_WAKE_LENOVO, 4))

      mgr.updateAppWidget(id, views)
    }
  }

  private fun broadcastIntent(context: Context, action: String, reqCode: Int): PendingIntent {
    val intent = Intent(context, HomeControlWidgetProvider::class.java).apply { this.action = action }
    return PendingIntent.getBroadcast(
      context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
