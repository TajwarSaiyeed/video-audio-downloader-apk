package expo.modules.ytdlpbridge

import android.content.Context
import android.content.Intent
import android.util.Log
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class YtDlpBridgeModule : Module() {
  private val initMutex = Mutex()
  @Volatile private var ytdlpReady = false
  @Volatile private var ffmpegReady = false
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
      ensureInitialized()
      buildStatusMap()
    }

    AsyncFunction("getEngineStatus") Coroutine { ->
      buildStatusMap()
    }

    AsyncFunction("getInitialSharedUrl") {
      val current = initialSharedUrl
      initialSharedUrl = null
      current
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
      ensureInitialized()
      withContext(Dispatchers.IO) {
        val updateChannel = if (channel.equals("nightly", ignoreCase = true)) {
          YoutubeDL.UpdateChannel.NIGHTLY
        } else {
          YoutubeDL.UpdateChannel.STABLE
        }
        val status = YoutubeDL.getInstance().updateYoutubeDL(context, updateChannel)
        val version = resolveYtDlpVersion()
        mapOf(
          "status" to (status?.name ?: "UP_TO_DATE"),
          "version" to version
        )
      }
    }

    AsyncFunction("fetchInfo") Coroutine { url: String ->
      ensureInitialized()
      withContext(Dispatchers.IO) {
        val request = YoutubeDLRequest(url).apply {
          addOption("--dump-single-json")
          addOption("--skip-download")
          addOption("--no-playlist")
          addOption("--no-warnings")
          addOption("--socket-timeout", "20")
        }
        val response = YoutubeDL.getInstance().execute(request)
        val jsonLine = response.out
          .lineSequence()
          .map { it.trim() }
          .lastOrNull { it.startsWith("{") && it.endsWith("}") }
          ?: throw IllegalStateException("yt-dlp did not return media metadata JSON")

        val root = JSONObject(jsonLine)
        val formatsArray = root.optJSONArray("formats") ?: JSONArray()
        val formatsList = ArrayList<Map<String, Any>>(formatsArray.length())

        for (i in 0 until formatsArray.length()) {
          val fmt = formatsArray.optJSONObject(i) ?: continue
          val id = fmt.optString("format_id", "").ifBlank { continue }
          val exactSize = fmt.optLong("filesize", 0L)
          val approxSize = fmt.optLong("filesize_approx", 0L)
          formatsList.add(
            mapOf(
              "formatId" to id,
              "ext" to fmt.optString("ext", "mp4"),
              "height" to fmt.optInt("height", 0),
              "width" to fmt.optInt("width", 0),
              "vcodec" to fmt.optString("vcodec", "none"),
              "acodec" to fmt.optString("acodec", "none"),
              "filesize" to if (exactSize > 0L) exactSize else approxSize,
              "tbr" to fmt.optDouble("tbr", 0.0),
              "formatNote" to fmt.optString("format_note", "")
            )
          )
        }

        val uploader = root.optString("uploader", "")
          .ifBlank { root.optString("channel", "") }
          .ifBlank { root.optString("extractor_key", "Unknown") }

        mapOf(
          "id" to root.optString("id", System.currentTimeMillis().toString()),
          "title" to root.optString("title", "Untitled Media"),
          "uploader" to uploader,
          "duration" to root.optInt("duration", 0),
          "thumbnail" to root.optString("thumbnail", ""),
          "webpageUrl" to root.optString("webpage_url", url),
          "extractor" to root.optString("extractor_key", root.optString("extractor", "generic")),
          "formats" to formatsList
        )
      }
    }

    AsyncFunction("startDownload") Coroutine { options: Map<String, Any?> ->
      ensureInitialized()
      withContext(Dispatchers.IO) {
        val taskId = (options["taskId"] as? String).orEmpty().ifBlank {
          System.currentTimeMillis().toString()
        }
        val url = (options["url"] as? String).orEmpty()
        require(url.isNotBlank()) { "Missing download URL" }

        val outputDirPath = (options["outputDirPath"] as? String).orEmpty()
        require(outputDirPath.isNotBlank()) { "Missing output directory" }

        val titleBase = (options["titleBase"] as? String).orEmpty().ifBlank { "vidsave_media" }
        val mode = (options["mode"] as? String).orEmpty().ifBlank { "video" }
        val formatSelector = (options["formatSelector"] as? String).orEmpty()
        val sortSpec = (options["sortSpec"] as? String).orEmpty()
        val audioFormat = (options["audioFormat"] as? String).orEmpty().ifBlank { "mp3" }
        val audioBitrate = (options["audioBitrate"] as? String).orEmpty().ifBlank { "128K" }
        val embedThumbnail = (options["embedThumbnail"] as? Boolean) ?: true

        val cleanDirPath = outputDirPath.removePrefix("file://")
        val targetDir = File(cleanDirPath)
        if (!targetDir.exists()) targetDir.mkdirs()

        val safeTitle = RustMediaCore.sanitizeFilename(titleBase, 64)
        val uniqueStem = "${safeTitle}_${taskId.take(6)}"
        val templatePath = File(targetDir, "$uniqueStem.%(ext)s").absolutePath

        val request = YoutubeDLRequest(url).apply {
          addOption("--no-playlist")
          addOption("--no-mtime")
          addOption("--newline")
          addOption("--restrict-filenames")
          addOption("--socket-timeout", "25")
          addOption("--retries", "3")
          addOption("--fragment-retries", "3")
          addOption("-o", templatePath)

          if (mode == "audio") {
            addOption("-f", formatSelector.ifBlank { "bestaudio[ext=m4a]/bestaudio/best" })
            addOption("-x")
            addOption("--audio-format", audioFormat)
            addOption("--audio-quality", audioBitrate)
            if (embedThumbnail) {
              addOption("--embed-thumbnail")
              addOption("--add-metadata")
            }
          } else {
            addOption(
              "-f",
              formatSelector.ifBlank {
                "bv*[height<=480][vcodec^=avc1]+ba[ext=m4a]/b[height<=480][ext=mp4]/b[height<=480]/best"
              }
            )
            if (sortSpec.isNotBlank()) {
              addOption("-S", sortSpec)
            }
            addOption("--merge-output-format", "mp4")
            if (embedThumbnail) {
              addOption("--add-metadata")
            }
          }
        }

        var lastEmitAt = 0L
        var lastPercent = -1f

        YoutubeDL.getInstance().execute(request, taskId) { progress, etaInSeconds, line ->
          val now = System.currentTimeMillis()
          val parsed = RustMediaCore.parseProgress(line ?: "")
          val parsedPercent = parsed.optDouble("percent", -1.0).toFloat()
          val effectivePercent = when {
            progress >= 0f -> progress.coerceIn(0f, 100f)
            parsedPercent >= 0f -> parsedPercent.coerceIn(0f, 100f)
            else -> lastPercent.coerceAtLeast(0f)
          }

          val phase = parsed.optString("phase", "downloading")
          val shouldEmit = (now - lastEmitAt) >= 180L ||
            kotlin.math.abs(effectivePercent - lastPercent) >= 1.5f ||
            phase != "downloading"

          if (shouldEmit) {
            lastEmitAt = now
            lastPercent = effectivePercent
            sendEvent(
              "onDownloadProgress",
              mapOf(
                "taskId" to taskId,
                "progress" to effectivePercent.toDouble(),
                "etaSeconds" to etaInSeconds,
                "speed" to parsed.optString("speed", ""),
                "totalSize" to parsed.optString("totalSize", ""),
                "phase" to phase
              )
            )
          }
        }

        val producedFile = targetDir
          .listFiles()
          ?.filter { file ->
            file.isFile &&
              file.name.startsWith(uniqueStem) &&
              !file.name.endsWith(".part") &&
              !file.name.endsWith(".ytdl") &&
              !file.name.endsWith(".webp") &&
              !file.name.endsWith(".jpg") &&
              !file.name.endsWith(".png")
          }
          ?.maxByOrNull { it.lastModified() }
          ?: throw IllegalStateException("Download finished but output media file was not found")

        mapOf(
          "filePath" to "file://${producedFile.absolutePath}",
          "fileName" to producedFile.name,
          "fileSizeBytes" to producedFile.length(),
          "extension" to producedFile.extension.lowercase()
        )
      }
    }

    AsyncFunction("cancelDownload") { taskId: String ->
      try {
        YoutubeDL.getInstance().destroyProcessById(taskId)
      } catch (e: Throwable) {
        Log.w(TAG, "Failed to cancel task $taskId", e)
        false
      }
    }
  }

  private fun captureShareIntent(intent: Intent?, emitEvent: Boolean) {
    if (intent == null) return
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

  private suspend fun ensureInitialized() {
    if (ytdlpReady) return
    initMutex.withLock {
      if (ytdlpReady) return
      withContext(Dispatchers.IO) {
        try {
          YoutubeDL.getInstance().init(context)
          ytdlpReady = true
          Log.i(TAG, "YoutubeDL initialized cleanly (${resolveYtDlpVersion()})")
        } catch (e: Throwable) {
          Log.e(TAG, "YoutubeDL initialization failed", e)
          throw e
        }
        try {
          FFmpeg.getInstance().init(context)
          ffmpegReady = true
          Log.i(TAG, "FFmpeg initialized cleanly")
        } catch (e: Throwable) {
          Log.w(TAG, "FFmpeg initialization skipped or failed", e)
          ffmpegReady = false
        }
      }
    }
  }

  private fun resolveYtDlpVersion(): String {
    return try {
      YoutubeDL.getInstance().version(context)?.trim().orEmpty().ifBlank { "bundled" }
    } catch (_: Throwable) {
      "bundled"
    }
  }

  private fun buildStatusMap(): Map<String, Any> {
    val version = if (ytdlpReady) resolveYtDlpVersion() else "uninitialized"
    return mapOf(
      "ready" to ytdlpReady,
      "ytdlpVersion" to version,
      "ffmpegReady" to ffmpegReady,
      "rustCoreActive" to RustMediaCore.isRustActive,
      "coreLabel" to RustMediaCore.coreLabel
    )
  }

  companion object {
    private const val TAG = "YtDlpBridgeModule"
  }
}
