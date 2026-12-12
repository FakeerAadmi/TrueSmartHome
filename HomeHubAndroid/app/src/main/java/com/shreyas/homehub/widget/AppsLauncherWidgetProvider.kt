package com.shreyas.homehub.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.shreyas.homehub.MainActivity
import com.shreyas.homehub.R

class AppsLauncherWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) {
      val views = RemoteViews(context.packageName, R.layout.widget_apps_launcher)
      views.setOnClickPendingIntent(R.id.w_wiki, launchIntent(context, "http://wiki.home.pi.local", 10))
      views.setOnClickPendingIntent(R.id.w_read, launchIntent(context, "http://read.home.pi.local", 11))
      views.setOnClickPendingIntent(R.id.w_pdf, launchIntent(context, "http://pdf.home.pi.local", 12))
      views.setOnClickPendingIntent(R.id.w_photos, launchIntent(context, "http://photos.home.pi.local", 13))
      views.setOnClickPendingIntent(R.id.w_music, launchIntent(context, "http://music.home.pi.local", 14))
      appWidgetManager.updateAppWidget(id, views)
    }
  }

  private fun launchIntent(context: Context, url: String, reqCode: Int): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).apply {
      putExtra(MainActivity.EXTRA_LAUNCH_URL, url)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    return PendingIntent.getActivity(
      context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
