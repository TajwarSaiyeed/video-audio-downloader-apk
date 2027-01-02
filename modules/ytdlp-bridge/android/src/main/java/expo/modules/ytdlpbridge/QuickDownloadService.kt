package expo.modules.ytdlpbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import com.yausername.youtubedl_android.YoutubeDL
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class QuickDownloadService : Service() {
  private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val activeCount = AtomicInteger(0)
  private val cancelFlags = ConcurrentHashMap<String, AtomicBoolean>()
  private val notifIdCounter = AtomicInteger(4200)
  private var foregroundNotifId: Int = FOREGROUND_BASE_ID

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannels()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      if (activeCount.get() == 0) stopSelf()
      return START_NOT_STICKY
    }

    if (intent.action == ACTION_CANCEL_TASK) {
      val taskId = intent.getStringExtra(EXTRA_TASK_ID).orEmpty()
      if (taskId.isNotBlank()) {
        cancelFlags[taskId]?.set(true)
        serviceScope.launch {
          try {
            YoutubeDL.getInstance().destroyProcessById(taskId)
          } catch (e: Throwable) {
            Log.w(TAG, "Failed to destroy quick download process $taskId", e)
          }
        }
      }
      return START_NOT_STICKY
    }

    val url = intent.getStringExtra(EXTRA_URL).orEmpty().trim()
    if (url.isBlank()) {
      if (activeCount.get() == 0) stopSelf()
      return START_NOT_STICKY
    }

    val taskId = "qs_${System.currentTimeMillis().toString(36)}_${(1000..9999).random()}"
    val title = intent.getStringExtra(EXTRA_TITLE).orEmpty().ifBlank { "VidSave Media" }
    val uploader = intent.getStringExtra(EXTRA_UPLOADER).orEmpty().ifBlank { "Unknown source" }
    val platform = intent.getStringExtra(EXTRA_PLATFORM).orEmpty().ifBlank { "other" }
    val thumbnail = intent.getStringExtra(EXTRA_THUMBNAIL).orEmpty()
    val duration = intent.getIntExtra(EXTRA_DURATION, 0)
    val presetId = intent.getStringExtra(EXTRA_PRESET_ID).orEmpty().ifBlank { "video_480" }
    val mode = intent.getStringExtra(EXTRA_MODE).orEmpty().ifBlank { "video" }
    val qualityLabel = intent.getStringExtra(EXTRA_QUALITY_LABEL).orEmpty().ifBlank { "480p" }
    val formatSelector = intent.getStringExtra(EXTRA_FORMAT_SELECTOR).orEmpty()
    val sortSpec = intent.getStringExtra(EXTRA_SORT_SPEC).orEmpty()
    val audioFormat = intent.getStringExtra(EXTRA_AUDIO_FORMAT).orEmpty().ifBlank { "mp3" }
    val audioBitrate = intent.getStringExtra(EXTRA_AUDIO_BITRATE).orEmpty().ifBlank { "128K" }

    val notifId = notifIdCounter.incrementAndGet()
    val cancelFlag = AtomicBoolean(false)
    cancelFlags[taskId] = cancelFlag

    val initialNotif = buildProgressNotification(
      taskId = taskId,
      title = title,
      statusText = "Preparing $qualityLabel...",
      percent = 0,
      indeterminate = true
    )

    val wasIdle = activeCount.getAndIncrement() == 0
    if (wasIdle) {
      foregroundNotifId = notifId
      startForegroundSafe(notifId, initialNotif)
    } else {
      notifySafe(notifId, initialNotif)
    }

    val createdAt = System.currentTimeMillis()
    serviceScope.launch {
      try {
        val outputDir = File(applicationContext.filesDir, "vidsave-offline")
        if (!outputDir.exists()) outputDir.mkdirs()

        val request = DownloadTaskRequest(
          taskId = taskId,
          url = url,
          outputDirPath = outputDir.absolutePath,
          titleBase = title,
          mode = mode,
          formatSelector = formatSelector,
          sortSpec = sortSpec,
          audioFormat = audioFormat,
          audioBitrate = audioBitrate,
          embedThumbnail = true
        )

        var lastUpdateAt = 0L
        var lastPhase = ""
        val completed = MediaEngineHelper.executeDownload(
          context = applicationContext,
          options = request,
          cancelFlag = cancelFlag,
          onProgress = { percent, etaSec, speed, totalSize, phase ->
            val now = System.currentTimeMillis()
            val shouldNotify = (now - lastUpdateAt) >= 500L || phase != lastPhase || percent >= 99.0
            if (!shouldNotify) return@executeDownload
            lastUpdateAt = now
            lastPhase = phase

            val rounded = percent.toInt().coerceIn(0, 100)
            val statusText = when (phase) {
              "merging" -> "Merging video & audio..."
              "converting" -> "Converting audio..."
              "finalizing" -> "Finalizing file..."
              else -> buildString {
                append("$rounded%")
                if (speed.isNotBlank()) append(" · $speed")
                if (totalSize.isNotBlank()) append(" · $totalSize")
                if (etaSec > 0L) append(" · ${formatShortEta(etaSec)}")
              }
            }

            val progressNotif = buildProgressNotification(
              taskId = taskId,
              title = title,
              statusText = statusText,
              percent = rounded,
              indeterminate = phase == "merging" || phase == "converting" || phase == "finalizing" || rounded == 0
            )
            notifySafe(notifId, progressNotif)
          }
        )

        if (cancelFlag.get()) {
          File(completed.filePath).delete()
          throw CancellationException("Cancelled by user")
        }

        // Save copy to Gallery (Movies/VidSave or Music/VidSave) without failing download on error
        val savedLocation = try {
          val exportResult = MediaEngineHelper.saveFileToGallery(
            applicationContext,
            "file://${completed.filePath}",
            mode
          )
          (exportResult["location"] as? String).orEmpty()
        } catch (e: Throwable) {
          Log.w(TAG, "Quick download gallery export skipped/failed", e)
          ""
        }

        val completedAt = System.currentTimeMillis()
        val recordJson = JSONObject().apply {
          put("id", taskId)
          put("url", url)
          put("title", title)
          put("uploader", uploader)
          put("platform", platform)
          put("thumbnail", thumbnail)
          put("duration", duration)
          put("mode", mode)
          put("presetId", presetId)
          put("qualityLabel", qualityLabel)
          put("extension", completed.extension)
          put("filePath", "file://${completed.filePath}")
          put("fileName", completed.fileName)
          put("fileSizeBytes", completed.fileSizeBytes)
          put("createdAt", createdAt)
          put("completedAt", completedAt)
        }
        QuickDownloadStore.appendCompleted(applicationContext, recordJson)

        val doneSubtitle = when {
          savedLocation.isNotBlank() -> "Saved to $savedLocation"
          mode.equals("audio", ignoreCase = true) -> "Saved to Music/VidSave"
          else -> "Saved to Movies/VidSave"
        }
        notifySafe(
          notifId + 10000,
          buildDoneNotification(title = title, text = doneSubtitle, isError = false)
        )
      } catch (_: CancellationException) {
        notifySafe(
          notifId + 10000,
          buildDoneNotification(title = title, text = "Download cancelled", isError = false)
        )
      } catch (e: Throwable) {
        Log.e(TAG, "Quick download failed for $url", e)
        val friendly = extractFriendlyError(e)
        notifySafe(
          notifId + 10000,
          buildDoneNotification(title = title, text = friendly, isError = true)
        )
      } finally {
        cancelFlags.remove(taskId)
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (notifId != foregroundNotifId) {
          manager.cancel(notifId)
        }
        val remaining = activeCount.decrementAndGet()
        if (remaining <= 0) {
          try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
              stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
              @Suppress("DEPRECATION")
              stopForeground(true)
            }
          } catch (_: Throwable) {
          }
          stopSelf()
        }
      }
    }

    return START_NOT_STICKY
  }

  override fun onDestroy() {
    super.onDestroy()
    serviceScope.cancel()
  }

  private fun startForegroundSafe(notifId: Int, notification: Notification) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(
          notifId,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        )
      } else {
        startForeground(notifId, notification)
      }
    } catch (e: Throwable) {
      Log.w(TAG, "startForeground failed, posting normal notification", e)
      notifySafe(notifId, notification)
    }
  }

  private fun notifySafe(notifId: Int, notification: Notification) {
    try {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.notify(notifId, notification)
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to post notification $notifId", e)
    }
  }

  private fun ensureChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    val progressChannel = NotificationChannel(
      CHANNEL_PROGRESS,
      "Background downloads",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Shows live download progress from Share to VidSave"
      setShowBadge(false)
    }
    manager.createNotificationChannel(progressChannel)

    val doneChannel = NotificationChannel(
      CHANNEL_DONE,
      "Download completed",
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = "Alerts when a quick download finishes or fails"
    }
    manager.createNotificationChannel(doneChannel)
  }

  private fun buildProgressNotification(
    taskId: String,
    title: String,
    statusText: String,
    percent: Int,
    indeterminate: Boolean
  ): Notification {
    val cancelIntent = Intent(this, QuickDownloadService::class.java).apply {
      action = ACTION_CANCEL_TASK
      putExtra(EXTRA_TASK_ID, taskId)
    }
    val cancelFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val cancelPending = PendingIntent.getService(
      this,
      taskId.hashCode(),
      cancelIntent,
      cancelFlags
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_PROGRESS)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }

    builder
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle(title)
      .setContentText(statusText)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setProgress(100, percent, indeterminate)

    val launchIntent = buildLaunchIntent()
    if (launchIntent != null) {
      builder.setContentIntent(launchIntent)
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val cancelAction = Notification.Action.Builder(
        null as android.graphics.drawable.Icon?,
        "Cancel",
        cancelPending
      ).build()
      builder.addAction(cancelAction)
    }

    return builder.build()
  }

  private fun buildDoneNotification(
    title: String,
    text: String,
    isError: Boolean
  ): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_DONE)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }

    builder
      .setSmallIcon(
        if (isError) android.R.drawable.stat_notify_error else android.R.drawable.stat_sys_download_done
      )
      .setContentTitle(title)
      .setContentText(text)
      .setAutoCancel(true)

    val launchIntent = buildLaunchIntent()
    if (launchIntent != null) {
      builder.setContentIntent(launchIntent)
    }

    return builder.build()
  }

  private fun buildLaunchIntent(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getActivity(this, 1001, launch, piFlags)
  }

  private fun formatShortEta(seconds: Long): String {
    return if (seconds < 60L) {
      "${seconds}s left"
    } else {
      val mins = seconds / 60L
      val rem = seconds % 60L
      "${mins}m ${rem.toString().padStart(2, '0')}s left"
    }
  }

  private fun extractFriendlyError(err: Throwable): String {
    return MediaEngineHelper.toUserFriendlyError(
      err,
      "Download failed. Open VidSave to retry."
    )
  }

  companion object {
    private const val TAG = "QuickDownloadService"
    private const val CHANNEL_PROGRESS = "vidsave_quick_downloads"
    private const val CHANNEL_DONE = "vidsave_quick_done"
    private const val FOREGROUND_BASE_ID = 4200

    const val ACTION_CANCEL_TASK = "expo.modules.ytdlpbridge.ACTION_CANCEL_QUICK_DOWNLOAD"
    const val EXTRA_TASK_ID = "taskId"
    const val EXTRA_URL = "url"
    const val EXTRA_TITLE = "title"
    const val EXTRA_UPLOADER = "uploader"
    const val EXTRA_PLATFORM = "platform"
    const val EXTRA_THUMBNAIL = "thumbnail"
    const val EXTRA_DURATION = "duration"
    const val EXTRA_PRESET_ID = "presetId"
    const val EXTRA_MODE = "mode"
    const val EXTRA_QUALITY_LABEL = "qualityLabel"
    const val EXTRA_FORMAT_SELECTOR = "formatSelector"
    const val EXTRA_SORT_SPEC = "sortSpec"
    const val EXTRA_AUDIO_FORMAT = "audioFormat"
    const val EXTRA_AUDIO_BITRATE = "audioBitrate"
  }
}
