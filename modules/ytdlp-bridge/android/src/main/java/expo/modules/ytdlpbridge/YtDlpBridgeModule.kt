package expo.modules.ytdlpbridge

import android.content.Context
import android.content.Intent
import android.util.Log
import com.yausername.youtubedl_android.YoutubeDL
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class YtDlpBridgeModule : Module() {
  private val cancelledTasks = ConcurrentHashMap<String, AtomicBoolean>()
  @Volatile private var initialSharedUrl: String? = null

  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("YtDlpBridge")

    Events("onDownloadProgress", "onSharedUrl")

    OnActivityEntersForeground {
      captureShareIntent(appContext.currentActivity?.intent, emitEvent = false)
    }

    OnNewIntent { intent ->
      captureShareIntent(intent, emitEvent = true)
    }

    AsyncFunction("initialize") Coroutine { ->
      MediaEngineHelper.ensureYtDlpInitialized(context)
      MediaEngineHelper.ensureFfmpegInitialized(context)
      MediaEngineHelper.scheduleSilentAutoUpdateIfDue(context)
      MediaEngineHelper.buildStatusMap(context)
    }

    AsyncFunction("getEngineStatus") Coroutine { ->
      MediaEngineHelper.buildStatusMap(context)
    }

    AsyncFunction("getInitialSharedUrl") {
      val current = initialSharedUrl
      initialSharedUrl = null
      current
    }

    AsyncFunction("consumeQuickDownloads") Coroutine { ->
      withContext(Dispatchers.IO) {
        QuickDownloadStore.consumeAll(context)
      }
    }

    AsyncFunction("normalizeUrl") { rawUrl: String ->
      val parsed = RustMediaCore.normalizeUrl(rawUrl)
      mapOf(
        "valid" to parsed.optBoolean("valid", false),
        "cleanedUrl" to parsed.optString("cleanedUrl", rawUrl.trim()),
        "platform" to parsed.optString("platform", "unknown"),
        "host" to parsed.optString("host", ""),
        "strippedParams" to parsed.optInt("strippedParams", 0)
      )
    }

    AsyncFunction("updateEngine") Coroutine { channel: String ->
      MediaEngineHelper.updateYtDlpManual(context, channel)
    }

    AsyncFunction("fetchInfo") Coroutine { url: String ->
      MediaEngineHelper.inspectUrl(context, url)
    }

    AsyncFunction("startDownload") Coroutine { options: Map<String, Any?> ->
      val taskId = (options["taskId"] as? String).orEmpty().ifBlank {
        System.currentTimeMillis().toString()
      }
      val cancelFlag = AtomicBoolean(false)
      cancelledTasks[taskId] = cancelFlag

      try {
        val url = (options["url"] as? String).orEmpty()
        val outputDirPath = (options["outputDirPath"] as? String).orEmpty()
        val request = DownloadTaskRequest(
          taskId = taskId,
          url = url,
          outputDirPath = outputDirPath,
          titleBase = (options["titleBase"] as? String).orEmpty().ifBlank { "vidsave_media" },
          mode = (options["mode"] as? String).orEmpty().ifBlank { "video" },
          formatSelector = (options["formatSelector"] as? String).orEmpty(),
          sortSpec = (options["sortSpec"] as? String).orEmpty(),
          audioFormat = (options["audioFormat"] as? String).orEmpty().ifBlank { "mp3" },
          audioBitrate = (options["audioBitrate"] as? String).orEmpty().ifBlank { "128K" },
          embedThumbnail = (options["embedThumbnail"] as? Boolean) ?: true
        )

        val completed = MediaEngineHelper.executeDownload(
          context = context,
          options = request,
          cancelFlag = cancelFlag,
          onProgress = { percent, etaSec, speed, totalSize, phase ->
            sendEvent(
              "onDownloadProgress",
              mapOf(
                "taskId" to taskId,
                "progress" to percent,
                "etaSeconds" to etaSec,
                "speed" to speed,
                "totalSize" to totalSize,
                "phase" to phase
              )
            )
          }
        )

        mapOf(
          "filePath" to "file://${completed.filePath}",
          "fileName" to completed.fileName,
          "fileSizeBytes" to completed.fileSizeBytes,
          "extension" to completed.extension
        )
      } finally {
        cancelledTasks.remove(taskId)
      }
    }

    AsyncFunction("cancelDownload") { taskId: String ->
      cancelledTasks[taskId]?.set(true)
      try {
        YoutubeDL.getInstance().destroyProcessById(taskId)
      } catch (e: Throwable) {
        Log.w(TAG, "Failed to cancel task $taskId", e)
        false
      }
    }

    AsyncFunction("saveToGallery") Coroutine { filePath: String, mode: String ->
      withContext(Dispatchers.IO) {
        MediaEngineHelper.saveFileToGallery(context, filePath, mode)
      }
    }
  }

  private fun captureShareIntent(intent: Intent?, emitEvent: Boolean) {
    if (intent == null) return

    val customShared = intent.getStringExtra(EXTRA_SHARED_URL)
    if (!customShared.isNullOrBlank()) {
      intent.removeExtra(EXTRA_SHARED_URL)
      val normalized = RustMediaCore.normalizeUrl(customShared)
      val cleanUrl = if (normalized.optBoolean("valid", false)) {
        normalized.optString("cleanedUrl", "").ifBlank { return }
      } else {
        customShared.trim()
      }
      if (emitEvent) {
        sendEvent("onSharedUrl", mapOf("url" to cleanUrl))
      } else {
        initialSharedUrl = cleanUrl
      }
      return
    }

    if (intent.action != Intent.ACTION_SEND) return
    if (intent.type?.startsWith("text/") != true) return
    val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
    val normalized = RustMediaCore.normalizeUrl(sharedText)
    if (!normalized.optBoolean("valid", false)) return
    val cleanUrl = normalized.optString("cleanedUrl", "").ifBlank { return }
    intent.removeExtra(Intent.EXTRA_TEXT)
    if (emitEvent) {
      sendEvent("onSharedUrl", mapOf("url" to cleanUrl))
    } else {
      initialSharedUrl = cleanUrl
    }
  }

  companion object {
    private const val TAG = "YtDlpBridgeModule"
    const val EXTRA_SHARED_URL = "vidsave_shared_url"
  }
}
