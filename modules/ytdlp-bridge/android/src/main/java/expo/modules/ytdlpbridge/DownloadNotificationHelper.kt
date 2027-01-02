package expo.modules.ytdlpbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.util.Log

object DownloadNotificationHelper {
  private const val TAG = "DownloadNotifHelper"

  const val CHANNEL_PROGRESS = "vidsave_quick_downloads"
  const val CHANNEL_DONE = "vidsave_quick_done"
  const val CHANNEL_UPDATES = "vidsave_app_updates"

  private const val UPDATE_NOTIF_ID = 98001

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val progressChannel = NotificationChannel(
      CHANNEL_PROGRESS,
      "Downloads in progress",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Shows live download progress for VidSave"
      setShowBadge(false)
    }
    manager.createNotificationChannel(progressChannel)

    val doneChannel = NotificationChannel(
      CHANNEL_DONE,
      "Download completed",
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = "Alerts when a download finishes or fails"
    }
    manager.createNotificationChannel(doneChannel)

    val updatesChannel = NotificationChannel(
      CHANNEL_UPDATES,
      "App updates",
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = "Alerts when a new VidSave APK release is available"
    }
    manager.createNotificationChannel(updatesChannel)
  }

  fun showDownloadProgress(
    context: Context,
    notifId: Int,
    title: String,
    statusText: String,
    percent: Int,
    indeterminate: Boolean,
    cancelPending: PendingIntent? = null
  ) {
    try {
      ensureChannels(context)
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL_PROGRESS)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context)
      }

      builder
        .setSmallIcon(android.R.drawable.stat_sys_download)
        .setContentTitle(title)
        .setContentText(statusText)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setProgress(100, percent.coerceIn(0, 100), indeterminate)

      val launchIntent = buildLaunchIntent(context, notifId)
      if (launchIntent != null) {
        builder.setContentIntent(launchIntent)
      }

      if (cancelPending != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val cancelAction = Notification.Action.Builder(
          null as Icon?,
          "Cancel",
          cancelPending
        ).build()
        builder.addAction(cancelAction)
      }

      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      manager.notify(notifId, builder.build())
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to post progress notification $notifId", e)
    }
  }

  fun showDownloadComplete(
    context: Context,
    notifId: Int,
    title: String,
    subtitle: String,
    isError: Boolean
  ) {
    try {
      ensureChannels(context)
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL_DONE)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context)
      }

      builder
        .setSmallIcon(
          if (isError) android.R.drawable.stat_notify_error else android.R.drawable.stat_sys_download_done
        )
        .setContentTitle(title)
        .setContentText(subtitle)
        .setAutoCancel(true)

      val launchIntent = buildLaunchIntent(context, notifId)
      if (launchIntent != null) {
        builder.setContentIntent(launchIntent)
      }

      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      manager.notify(notifId, builder.build())
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to post completion notification $notifId", e)
    }
  }

  fun showUpdateAvailable(
    context: Context,
    versionLabel: String,
    downloadUrl: String
  ) {
    try {
      val trimmedUrl = downloadUrl.trim()
      if (trimmedUrl.isBlank()) return

      ensureChannels(context)
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, CHANNEL_UPDATES)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context)
      }

      val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmedUrl)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_UPDATE_CURRENT
      }
      val pendingIntent = PendingIntent.getActivity(context, UPDATE_NOTIF_ID, openIntent, piFlags)

      builder
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("VidSave update available")
        .setContentText("New version $versionLabel is ready. Tap to download APK.")
        .setAutoCancel(true)
        .setContentIntent(pendingIntent)

      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      manager.notify(UPDATE_NOTIF_ID, builder.build())
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to post update notification", e)
    }
  }

  fun cancel(context: Context, notifId: Int) {
    try {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      manager.cancel(notifId)
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to cancel notification $notifId", e)
    }
  }

  private fun buildLaunchIntent(context: Context, requestCode: Int): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getActivity(context, requestCode, launch, piFlags)
  }
}
