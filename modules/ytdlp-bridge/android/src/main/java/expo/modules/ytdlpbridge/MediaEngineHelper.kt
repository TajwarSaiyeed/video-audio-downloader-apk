package expo.modules.ytdlpbridge

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

data class DownloadTaskRequest(
  val taskId: String,
  val url: String,
  val outputDirPath: String,
  val titleBase: String = "vidsave_media",
  val mode: String = "video",
  val formatSelector: String = "",
  val sortSpec: String = "",
  val audioFormat: String = "mp3",
  val audioBitrate: String = "128K",
  val embedThumbnail: Boolean = true
)

data class CompletedNativeDownload(
  val filePath: String,
  val fileName: String,
  val fileSizeBytes: Long,
  val extension: String
)

object MediaEngineHelper {
  private const val TAG = "MediaEngineHelper"
  private const val PREFS_NAME = "vidsave_engine_prefs"
  private const val KEY_LAST_UPDATE_AT = "last_auto_update_at"
  private const val AUTO_UPDATE_INTERVAL_MS = 24L * 60L * 60L * 1000L
  private val HEIGHT_CAP_REGEX = Regex("height<=(\\d+)")

  private val ytdlpMutex = Mutex()
  private val ffmpegMutex = Mutex()
  private val updateMutex = Mutex()
  private val bgScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  @Volatile private var sessionUpdateAttempted: Boolean = false
  @Volatile private var sessionUpdatedToNewVersion: Boolean = false

  @Volatile var isYtDlpReady: Boolean = false
    private set

  @Volatile var isFfmpegReady: Boolean = false
    private set

  suspend fun ensureYtDlpInitialized(context: Context) {
    if (isYtDlpReady) return
    val appContext = context.applicationContext
    ytdlpMutex.withLock {
      if (isYtDlpReady) return
      withContext(Dispatchers.IO) {
        try {
          YoutubeDL.getInstance().init(appContext)
          isYtDlpReady = true
          Log.i(TAG, "YoutubeDL initialized cleanly (${resolveYtDlpVersion(appContext)})")
        } catch (e: Throwable) {
          Log.e(TAG, "YoutubeDL initialization failed", e)
          throw e
        }
      }
    }
  }

  suspend fun ensureFfmpegInitialized(context: Context) {
    if (isFfmpegReady) return
    val appContext = context.applicationContext
    ffmpegMutex.withLock {
      if (isFfmpegReady) return
      withContext(Dispatchers.IO) {
        try {
          FFmpeg.getInstance().init(appContext)
          isFfmpegReady = true
          Log.i(TAG, "FFmpeg initialized cleanly")
        } catch (e: Throwable) {
          Log.w(TAG, "FFmpeg initialization skipped or failed", e)
          isFfmpegReady = false
        }
      }
    }
  }

  fun resolveYtDlpVersion(context: Context): String {
    return try {
      YoutubeDL.getInstance().version(context.applicationContext)
        ?.trim()
        .orEmpty()
        .ifBlank { "bundled" }
    } catch (_: Throwable) {
      "bundled"
    }
  }

  private fun getLastAutoUpdateAt(context: Context): Long {
    return context.applicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getLong(KEY_LAST_UPDATE_AT, 0L)
  }

  private fun setLastAutoUpdateAt(context: Context, timestampMs: Long) {
    context.applicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_LAST_UPDATE_AT, timestampMs)
      .apply()
  }

  fun scheduleSilentAutoUpdateIfDue(context: Context, onUpdated: ((String) -> Unit)? = null) {
    val appContext = context.applicationContext
    val lastAt = getLastAutoUpdateAt(appContext)
    val now = System.currentTimeMillis()
    if (lastAt > 0L && (now - lastAt) < AUTO_UPDATE_INTERVAL_MS) {
      return
    }

    bgScope.launch {
      try {
        ensureYtDlpInitialized(appContext)
        updateMutex.withLock {
          val recheckLastAt = getLastAutoUpdateAt(appContext)
          if (recheckLastAt > 0L && (System.currentTimeMillis() - recheckLastAt) < AUTO_UPDATE_INTERVAL_MS) {
            return@withLock
          }
          sessionUpdateAttempted = true
          val status = YoutubeDL.getInstance().updateYoutubeDL(
            appContext,
            YoutubeDL.UpdateChannel.STABLE
          )
          if (status == YoutubeDL.UpdateStatus.DONE) {
            sessionUpdatedToNewVersion = true
          }
          if (status == YoutubeDL.UpdateStatus.DONE || status == YoutubeDL.UpdateStatus.ALREADY_UP_TO_DATE) {
            setLastAutoUpdateAt(appContext, System.currentTimeMillis())
            val version = resolveYtDlpVersion(appContext)
            Log.i(TAG, "Silent yt-dlp auto-update: $status ($version)")
            onUpdated?.invoke(version)
          }
        }
      } catch (e: Throwable) {
        Log.w(TAG, "Silent yt-dlp auto-update skipped", e)
      }
    }
  }

  suspend fun trySelfHealUpdate(context: Context): Boolean {
    val appContext = context.applicationContext
    return updateMutex.withLock {
      if (sessionUpdateAttempted) {
        if (sessionUpdatedToNewVersion) {
          sessionUpdatedToNewVersion = false
          return@withLock true
        }
        return@withLock false
      }
      sessionUpdateAttempted = true
      withContext(Dispatchers.IO) {
        try {
          val status = YoutubeDL.getInstance().updateYoutubeDL(
            appContext,
            YoutubeDL.UpdateChannel.STABLE
          )
          when (status) {
            YoutubeDL.UpdateStatus.DONE -> {
              setLastAutoUpdateAt(appContext, System.currentTimeMillis())
              Log.i(TAG, "Self-heal yt-dlp update applied (${resolveYtDlpVersion(appContext)})")
              true
            }
            YoutubeDL.UpdateStatus.ALREADY_UP_TO_DATE -> {
              setLastAutoUpdateAt(appContext, System.currentTimeMillis())
              false
            }
            else -> false
          }
        } catch (e: Throwable) {
          Log.w(TAG, "Self-heal yt-dlp update failed", e)
          false
        }
      }
    }
  }

  suspend fun updateYtDlpManual(context: Context, channel: String): Map<String, Any> {
    val appContext = context.applicationContext
    ensureYtDlpInitialized(appContext)
    return updateMutex.withLock {
      withContext(Dispatchers.IO) {
        val updateChannel = if (channel.equals("nightly", ignoreCase = true)) {
          YoutubeDL.UpdateChannel.NIGHTLY
        } else {
          YoutubeDL.UpdateChannel.STABLE
        }
        val status = YoutubeDL.getInstance().updateYoutubeDL(appContext, updateChannel)
        sessionUpdateAttempted = true
        if (status == YoutubeDL.UpdateStatus.DONE || status == YoutubeDL.UpdateStatus.ALREADY_UP_TO_DATE) {
          setLastAutoUpdateAt(appContext, System.currentTimeMillis())
        }
        val version = resolveYtDlpVersion(appContext)
        mapOf(
          "status" to (status?.name ?: "UP_TO_DATE"),
          "version" to version
        )
      }
    }
  }

  fun toUserFriendlyError(err: Throwable, fallback: String): String {
    val raw = err.message?.trim().orEmpty().lowercase(Locale.ROOT)
    if (raw.isBlank()) return fallback
    return when {
      raw.contains("sign in") ||
        raw.contains("not a bot") ||
        raw.contains("cookies") ||
        raw.contains("login") ||
        raw.contains("private") ||
        raw.contains("authentication") ||
        raw.contains("account") ->
        "This video is private or requires signing in on its app."

      raw.contains("geo") ||
        raw.contains("not available in your country") ||
        raw.contains("unavailable") ||
        raw.contains("removed") ||
        raw.contains("deleted") ||
        raw.contains("does not exist") ||
        raw.contains("404") ->
        "This video is unavailable or restricted in your region."

      raw.contains("timed out") ||
        raw.contains("timeout") ||
        raw.contains("unable to resolve host") ||
        raw.contains("network") ||
        raw.contains("connection") ||
        raw.contains("eof") ||
        raw.contains("reset by peer") ||
        raw.contains("ssl") ->
        "Connection timed out. Check your internet and try again."

      raw.contains("unsupported url") ||
        raw.contains("no video formats") ||
        raw.contains("did not return media metadata") ||
        raw.contains("no suitable") ->
        "Could not find a downloadable video on this link."

      raw.contains("403") ||
        raw.contains("forbidden") ||
        raw.contains("429") ||
        raw.contains("too many requests") ->
        "This site temporarily blocked the request. Wait a moment and retry."

      raw.contains("no space") || raw.contains("enospc") ->
        "Not enough storage space on your device."

      else -> fallback
    }
  }

  fun buildStatusMap(context: Context): Map<String, Any> {
    val version = if (isYtDlpReady) resolveYtDlpVersion(context) else "uninitialized"
    return mapOf(
      "ready" to isYtDlpReady,
      "ytdlpVersion" to version,
      "ffmpegReady" to isFfmpegReady,
      "rustCoreActive" to RustMediaCore.isRustActive,
      "coreLabel" to RustMediaCore.coreLabel
    )
  }

  fun sanitizeUniqueStem(titleBase: String, taskId: String): String {
    val safeTitle = RustMediaCore.sanitizeFilename(titleBase, 64)
    val cleanStem = safeTitle
      .replace(Regex("[^A-Za-z0-9._-]+"), "_")
      .replace(Regex("_+"), "_")
      .trim('_', '.')
      .take(48)
      .ifBlank { "vidsave_media" }
    return "${cleanStem}_${taskId.take(6)}"
  }

  fun saveFileToGallery(context: Context, filePath: String, mode: String): Map<String, Any> {
    val appContext = context.applicationContext
    val rawPath = filePath.removePrefix("file://")
    val sourceFile = File(rawPath).let { candidate ->
      if (candidate.exists()) candidate else File(Uri.decode(rawPath))
    }
    require(sourceFile.exists() && sourceFile.length() > 0L) {
      "Offline media file does not exist on device storage"
    }

    val ext = sourceFile.extension.lowercase(Locale.ROOT)
    val isAudio = mode.equals("audio", ignoreCase = true) ||
      ext in setOf("mp3", "m4a", "aac", "ogg", "opus", "wav", "flac")
    val mimeType = when (ext) {
      "mp4", "m4v" -> "video/mp4"
      "mkv" -> "video/x-matroska"
      "webm" -> if (isAudio) "audio/webm" else "video/webm"
      "mp3" -> "audio/mpeg"
      "m4a", "aac" -> "audio/mp4"
      "ogg" -> "audio/ogg"
      "opus" -> "audio/opus"
      "wav" -> "audio/wav"
      else -> if (isAudio) "audio/*" else "video/mp4"
    }

    val baseDir = if (isAudio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES
    val relativePath = "$baseDir/VidSave"

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val resolver = appContext.contentResolver
      val collection = if (isAudio) {
        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
      } else {
        MediaStore.Video.Media.EXTERNAL_CONTENT_URI
      }
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, sourceFile.name)
        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
        put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
        if (isAudio) {
          put(MediaStore.Audio.Media.IS_MUSIC, 1)
        }
      }

      val insertedUri = resolver.insert(collection, values)
        ?: throw IllegalStateException("Could not create MediaStore entry")

      return try {
        resolver.openOutputStream(insertedUri)?.use { out ->
          FileInputStream(sourceFile).use { input ->
            input.copyTo(out, 64 * 1024)
          }
        } ?: throw IllegalStateException("Could not open MediaStore output stream")

        val doneValues = ContentValues().apply {
          put(MediaStore.MediaColumns.IS_PENDING, 0)
        }
        resolver.update(insertedUri, doneValues, null, null)

        mapOf(
          "uri" to insertedUri.toString(),
          "location" to relativePath,
          "fileName" to sourceFile.name
        )
      } catch (e: Throwable) {
        try {
          resolver.delete(insertedUri, null, null)
        } catch (_: Throwable) {
        }
        throw e
      }
    } else {
      @Suppress("DEPRECATION")
      val destDir = File(Environment.getExternalStoragePublicDirectory(baseDir), "VidSave")
      if (!destDir.exists()) destDir.mkdirs()
      val destFile = File(destDir, sourceFile.name)
      FileInputStream(sourceFile).use { input ->
        FileOutputStream(destFile).use { out ->
          input.copyTo(out, 64 * 1024)
        }
      }
      MediaScannerConnection.scanFile(
        appContext,
        arrayOf(destFile.absolutePath),
        arrayOf(mimeType),
        null
      )
      return mapOf(
        "uri" to "file://${destFile.absolutePath}",
        "location" to relativePath,
        "fileName" to destFile.name
      )
    }
  }

  suspend fun inspectUrl(context: Context, url: String): Map<String, Any> {
    val appContext = context.applicationContext
    val isFacebook = FacebookExtractor.isFacebookUrl(url)
    if (isFacebook) {
      val direct = withContext(Dispatchers.IO) {
        try {
          FacebookExtractor.extractDirectMedia(url)
        } catch (e: Throwable) {
          Log.w(TAG, "Direct Facebook extract failed, falling back to yt-dlp", e)
          null
        }
      }
      if (direct != null) {
        val formatsList = ArrayList<Map<String, Any>>(2)
        if (direct.sdUrl != null) {
          formatsList.add(
            mapOf(
              "formatId" to "fb_sd",
              "ext" to "mp4",
              "height" to 480,
              "width" to 0,
              "vcodec" to "avc1",
              "acodec" to "mp4a",
              "filesize" to direct.sdBytes,
              "tbr" to 0.0,
              "formatNote" to "SD"
            )
          )
        }
        if (direct.hdUrl != null) {
          formatsList.add(
            mapOf(
              "formatId" to "fb_hd",
              "ext" to "mp4",
              "height" to 720,
              "width" to 0,
              "vcodec" to "avc1",
              "acodec" to "mp4a",
              "filesize" to direct.hdBytes,
              "tbr" to 0.0,
              "formatNote" to "HD"
            )
          )
        }
        return mapOf(
          "id" to direct.id,
          "title" to direct.title,
          "uploader" to direct.uploader,
          "duration" to direct.durationSec,
          "thumbnail" to direct.thumbnail,
          "webpageUrl" to direct.canonicalUrl,
          "extractor" to "facebook",
          "formats" to formatsList
        )
      }
    }

    val isYouTube = YouTubeExtractor.isYouTubeUrl(url)
    if (isYouTube) {
      val direct = withContext(Dispatchers.IO) {
        try {
          YouTubeExtractor.extractDirectMedia(url)
        } catch (e: Throwable) {
          Log.w(TAG, "Direct YouTube extract failed, falling back to yt-dlp", e)
          null
        }
      }
      if (direct != null) {
        val formatsList = direct.formats.map { fmt ->
          mapOf(
            "formatId" to fmt.itag.toString(),
            "ext" to fmt.ext,
            "height" to fmt.height,
            "width" to fmt.width,
            "vcodec" to fmt.vcodec,
            "acodec" to fmt.acodec,
            "filesize" to fmt.filesize,
            "tbr" to fmt.tbr,
            "formatNote" to fmt.formatNote
          )
        }
        return mapOf(
          "id" to direct.id,
          "title" to direct.title,
          "uploader" to direct.uploader,
          "duration" to direct.durationSec,
          "thumbnail" to direct.thumbnail,
          "webpageUrl" to direct.canonicalUrl,
          "extractor" to "youtube",
          "formats" to formatsList
        )
      }
    }

    ensureYtDlpInitialized(appContext)
    return withContext(Dispatchers.IO) {
      val targetUrl = if (isFacebook) {
        FacebookExtractor.resolveCanonicalUrl(url)
      } else {
        url
      }
      val request = YoutubeDLRequest(targetUrl).apply {
        addOption("--dump-single-json")
        addOption("--skip-download")
        addOption("--no-playlist")
        addOption("--no-warnings")
        addOption("--no-write-subs")
        addOption("--no-check-formats")
        addOption("--ignore-config")
        addOption("--no-cache-dir")
        addOption("--socket-timeout", "15")
        if (isFacebook) {
          addOption("--user-agent", FacebookExtractor.CHROME_UA)
          addOption("--add-header", "Accept-Language:en-US,en;q=0.9")
          addOption("--add-header", "Sec-Fetch-Mode:navigate")
        } else if (YouTubeExtractor.isYouTubeUrl(targetUrl)) {
          addOption(
            "--extractor-args",
            "youtube:player_client=ios_producer,android,ios;formats=missing_pot;skip=hls,translated_subs"
          )
        }
      }
      val response = try {
        YoutubeDL.getInstance().execute(request)
      } catch (e: CancellationException) {
        throw e
      } catch (e: Throwable) {
        if (trySelfHealUpdate(appContext)) {
          YoutubeDL.getInstance().execute(request)
        } else {
          throw e
        }
      }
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

  suspend fun executeDownload(
    context: Context,
    options: DownloadTaskRequest,
    cancelFlag: AtomicBoolean,
    onProgress: (percent: Double, etaSec: Long, speed: String, totalSize: String, phase: String) -> Unit
  ): CompletedNativeDownload = withContext(Dispatchers.IO) {
    val appContext = context.applicationContext
    val url = options.url
    require(url.isNotBlank()) { "Missing download URL" }
    require(options.outputDirPath.isNotBlank()) { "Missing output directory" }

    val taskId = options.taskId.ifBlank { System.currentTimeMillis().toString() }
    val titleBase = options.titleBase.ifBlank { "vidsave_media" }
    val mode = options.mode.ifBlank { "video" }
    val formatSelector = options.formatSelector
    val sortSpec = options.sortSpec
    val audioFormat = options.audioFormat.ifBlank { "mp3" }
    val audioBitrate = options.audioBitrate.ifBlank { "128K" }
    val embedThumbnail = options.embedThumbnail

    val cleanDirPath = options.outputDirPath.removePrefix("file://")
    val targetDir = File(cleanDirPath)
    if (!targetDir.exists()) targetDir.mkdirs()

    val uniqueStem = sanitizeUniqueStem(titleBase, taskId)

    val isYouTube = YouTubeExtractor.isYouTubeUrl(url)
    if (isYouTube) {
      val directYouTube = try {
        YouTubeExtractor.extractDirectMedia(url)
      } catch (e: Throwable) {
        Log.w(TAG, "Direct YouTube download extract failed, falling back to yt-dlp", e)
        null
      }

      if (directYouTube != null) {
        val maxHeight = HEIGHT_CAP_REGEX.find(formatSelector)
          ?.groupValues
          ?.getOrNull(1)
          ?.toIntOrNull()
          ?: 480

        fun pickBestAudio(): DirectYouTubeFormat? {
          val m4aCandidates = directYouTube.formats.filter {
            !it.isProgressive && it.ext == "m4a" && it.acodec.startsWith("mp4a")
          }
          return m4aCandidates.firstOrNull { it.itag == 140 }
            ?: m4aCandidates.maxByOrNull { it.tbr }
        }

        if (mode == "video") {
          val bestAdaptive = directYouTube.formats
            .filter {
              !it.isProgressive &&
                it.ext == "mp4" &&
                it.vcodec.startsWith("avc") &&
                it.height in 1..maxHeight
            }
            .maxWithOrNull(compareBy<DirectYouTubeFormat> { it.height }.thenBy { it.tbr })
            ?: directYouTube.formats
              .filter {
                !it.isProgressive &&
                  it.ext == "mp4" &&
                  it.vcodec.startsWith("avc") &&
                  it.height > 0
              }
              .minWithOrNull(compareBy<DirectYouTubeFormat> { it.height }.thenByDescending { it.tbr })

          val bestProgressive = directYouTube.formats
            .filter { it.isProgressive && it.ext == "mp4" && it.height in 1..maxHeight }
            .maxWithOrNull(compareBy<DirectYouTubeFormat> { it.height }.thenBy { it.tbr })
            ?: directYouTube.formats
              .filter { it.isProgressive && it.ext == "mp4" }
              .minWithOrNull(compareBy<DirectYouTubeFormat> { it.height }.thenByDescending { it.tbr })

          val bestAudio = pickBestAudio()

          val useProgressive = bestProgressive != null &&
            (
              bestAdaptive == null ||
                bestAudio == null ||
                (bestProgressive.filesize > 0L && bestProgressive.height > bestAdaptive.height)
              )

          if (useProgressive && bestProgressive != null) {
            val targetFile = File(targetDir, "$uniqueStem.mp4")
            val produced = YouTubeExtractor.downloadStreamToFile(
              streamUrl = bestProgressive.url,
              userAgent = directYouTube.userAgent,
              contentLength = bestProgressive.filesize,
              targetFile = targetFile,
              isCancelled = { cancelFlag.get() },
              onProgress = { downloaded, total, speedBps ->
                val percent = if (total > 0L) {
                  ((downloaded * 100.0) / total).coerceIn(0.0, 100.0)
                } else {
                  0.0
                }
                val etaSec = if (total > 0L && speedBps > 0.0) {
                  ((total - downloaded).coerceAtLeast(0L) / speedBps).toLong()
                } else {
                  0L
                }
                onProgress(
                  percent,
                  etaSec,
                  YouTubeExtractor.formatSpeed(speedBps),
                  YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                  "downloading"
                )
              }
            )
            return@withContext CompletedNativeDownload(
              filePath = produced.absolutePath,
              fileName = produced.name,
              fileSizeBytes = produced.length(),
              extension = "mp4"
            )
          } else if (bestAdaptive != null && bestAudio != null) {
            val vidTemp = File(targetDir, "$uniqueStem.vid.mp4")
            val audTemp = File(targetDir, "$uniqueStem.aud.m4a")
            val finalFile = File(targetDir, "$uniqueStem.mp4")
            try {
              val combinedTotal = (bestAdaptive.filesize + bestAudio.filesize).coerceAtLeast(0L)
              YouTubeExtractor.downloadStreamToFile(
                streamUrl = bestAdaptive.url,
                userAgent = directYouTube.userAgent,
                contentLength = bestAdaptive.filesize,
                targetFile = vidTemp,
                isCancelled = { cancelFlag.get() },
                onProgress = { downloaded, total, speedBps ->
                  val frac = if (total > 0L) (downloaded.toDouble() / total).coerceIn(0.0, 1.0) else 0.0
                  val etaSec = if (total > 0L && speedBps > 0.0) {
                    ((total - downloaded).coerceAtLeast(0L) / speedBps).toLong()
                  } else {
                    0L
                  }
                  onProgress(
                    frac * 80.0,
                    etaSec,
                    YouTubeExtractor.formatSpeed(speedBps),
                    YouTubeExtractor.formatMb(if (combinedTotal > 0L) combinedTotal else downloaded),
                    "downloading"
                  )
                }
              )

              YouTubeExtractor.downloadStreamToFile(
                streamUrl = bestAudio.url,
                userAgent = directYouTube.userAgent,
                contentLength = bestAudio.filesize,
                targetFile = audTemp,
                isCancelled = { cancelFlag.get() },
                onProgress = { downloaded, total, speedBps ->
                  val frac = if (total > 0L) (downloaded.toDouble() / total).coerceIn(0.0, 1.0) else 0.0
                  val etaSec = if (total > 0L && speedBps > 0.0) {
                    ((total - downloaded).coerceAtLeast(0L) / speedBps).toLong()
                  } else {
                    0L
                  }
                  onProgress(
                    80.0 + frac * 15.0,
                    etaSec,
                    YouTubeExtractor.formatSpeed(speedBps),
                    YouTubeExtractor.formatMb(
                      if (combinedTotal > 0L) combinedTotal else (vidTemp.length() + downloaded)
                    ),
                    "downloading"
                  )
                }
              )

              if (cancelFlag.get()) {
                throw CancellationException("Cancelled by user")
              }

              onProgress(
                96.0,
                0L,
                "",
                YouTubeExtractor.formatMb(vidTemp.length() + audTemp.length()),
                "merging"
              )

              YouTubeExtractor.muxVideoAndAudio(vidTemp, audTemp, finalFile)

              onProgress(
                100.0,
                0L,
                "",
                YouTubeExtractor.formatMb(finalFile.length()),
                "finalizing"
              )

              return@withContext CompletedNativeDownload(
                filePath = finalFile.absolutePath,
                fileName = finalFile.name,
                fileSizeBytes = finalFile.length(),
                extension = "mp4"
              )
            } finally {
              if (vidTemp.exists()) vidTemp.delete()
              if (audTemp.exists()) audTemp.delete()
            }
          }
        } else {
          val bestAudio = pickBestAudio()
          if (bestAudio != null) {
            if (audioFormat.equals("m4a", ignoreCase = true)) {
              val targetFile = File(targetDir, "$uniqueStem.m4a")
              val produced = YouTubeExtractor.downloadStreamToFile(
                streamUrl = bestAudio.url,
                userAgent = directYouTube.userAgent,
                contentLength = bestAudio.filesize,
                targetFile = targetFile,
                isCancelled = { cancelFlag.get() },
                onProgress = { downloaded, total, speedBps ->
                  val percent = if (total > 0L) {
                    ((downloaded * 100.0) / total).coerceIn(0.0, 100.0)
                  } else {
                    0.0
                  }
                  val etaSec = if (total > 0L && speedBps > 0.0) {
                    ((total - downloaded).coerceAtLeast(0L) / speedBps).toLong()
                  } else {
                    0L
                  }
                  onProgress(
                    percent,
                    etaSec,
                    YouTubeExtractor.formatSpeed(speedBps),
                    YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                    "downloading"
                  )
                }
              )
              return@withContext CompletedNativeDownload(
                filePath = produced.absolutePath,
                fileName = produced.name,
                fileSizeBytes = produced.length(),
                extension = "m4a"
              )
            } else {
              val tempM4a = File(targetDir, "$uniqueStem.src.m4a")
              try {
                YouTubeExtractor.downloadStreamToFile(
                  streamUrl = bestAudio.url,
                  userAgent = directYouTube.userAgent,
                  contentLength = bestAudio.filesize,
                  targetFile = tempM4a,
                  isCancelled = { cancelFlag.get() },
                  onProgress = { downloaded, total, speedBps ->
                    val frac = if (total > 0L) (downloaded.toDouble() / total).coerceIn(0.0, 1.0) else 0.0
                    val etaSec = if (total > 0L && speedBps > 0.0) {
                      ((total - downloaded).coerceAtLeast(0L) / speedBps).toLong()
                    } else {
                      0L
                    }
                    onProgress(
                      frac * 75.0,
                      etaSec,
                      YouTubeExtractor.formatSpeed(speedBps),
                      YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                      "downloading"
                    )
                  }
                )

                if (cancelFlag.get()) {
                  throw CancellationException("Cancelled by user")
                }

                onProgress(
                  80.0,
                  0L,
                  "",
                  YouTubeExtractor.formatMb(tempM4a.length()),
                  "converting"
                )

                ensureYtDlpInitialized(appContext)
                ensureFfmpegInitialized(appContext)

                val convertRequest = YoutubeDLRequest("file://${tempM4a.absolutePath}").apply {
                  addOption("--enable-file-urls")
                  addOption("--no-playlist")
                  addOption("--no-mtime")
                  addOption("-x")
                  addOption("--audio-format", audioFormat)
                  addOption("--audio-quality", audioBitrate)
                  addOption("-o", File(targetDir, "$uniqueStem.%(ext)s").absolutePath)
                }
                YoutubeDL.getInstance().execute(convertRequest, taskId)

                val convertedFile = File(targetDir, "$uniqueStem.$audioFormat")
                  .takeIf { it.exists() && it.length() > 0L }
                if (convertedFile != null) {
                  onProgress(
                    100.0,
                    0L,
                    "",
                    YouTubeExtractor.formatMb(convertedFile.length()),
                    "finalizing"
                  )
                  return@withContext CompletedNativeDownload(
                    filePath = convertedFile.absolutePath,
                    fileName = convertedFile.name,
                    fileSizeBytes = convertedFile.length(),
                    extension = audioFormat.lowercase(Locale.ROOT)
                  )
                }
              } catch (e: CancellationException) {
                throw e
              } catch (e: Throwable) {
                Log.w(TAG, "Local audio conversion failed, falling back to yt-dlp", e)
              } finally {
                if (tempM4a.exists()) tempM4a.delete()
              }
            }
          }
        }
      }
    }

    val isFacebook = FacebookExtractor.isFacebookUrl(url)
    val directFacebook = if (isFacebook) {
      try {
        FacebookExtractor.extractDirectMedia(url)
      } catch (e: Throwable) {
        Log.w(TAG, "Direct Facebook download extract failed, falling back to yt-dlp", e)
        null
      }
    } else {
      null
    }

    if (directFacebook != null && mode == "video") {
      val preferSd = formatSelector.contains("360") || formatSelector.contains("480")
      val streamUrl = if (preferSd) {
        directFacebook.sdUrl ?: directFacebook.hdUrl
      } else {
        directFacebook.hdUrl ?: directFacebook.sdUrl
      }
      if (streamUrl != null) {
        val targetFile = File(targetDir, "$uniqueStem.mp4")
        val produced = FacebookExtractor.downloadDirectMp4(
          streamUrl = streamUrl,
          targetFile = targetFile,
          isCancelled = { cancelFlag.get() },
          onProgress = { percent, speed, etaSec, totalSize ->
            onProgress(percent, etaSec, speed, totalSize, "downloading")
          }
        )
        return@withContext CompletedNativeDownload(
          filePath = produced.absolutePath,
          fileName = produced.name,
          fileSizeBytes = produced.length(),
          extension = "mp4"
        )
      }
    }

    ensureYtDlpInitialized(appContext)
    ensureFfmpegInitialized(appContext)

    val effectiveUrl = when {
      directFacebook != null && mode == "audio" -> directFacebook.sdUrl ?: directFacebook.hdUrl ?: url
      isFacebook -> FacebookExtractor.resolveCanonicalUrl(url)
      else -> url
    }
    val templatePath = File(targetDir, "$uniqueStem.%(ext)s").absolutePath

    val request = YoutubeDLRequest(effectiveUrl).apply {
      addOption("--no-playlist")
      addOption("--no-mtime")
      addOption("--newline")
      addOption("--restrict-filenames")
      addOption("--socket-timeout", "25")
      addOption("--retries", "3")
      addOption("--fragment-retries", "3")
      if (isFacebook && directFacebook == null) {
        addOption("--user-agent", FacebookExtractor.CHROME_UA)
        addOption("--add-header", "Accept-Language:en-US,en;q=0.9")
        addOption("--add-header", "Sec-Fetch-Mode:navigate")
      } else if (isYouTube) {
        addOption(
          "--extractor-args",
          "youtube:player_client=ios_producer,android,ios;formats=missing_pot;skip=hls,translated_subs"
        )
      }
      addOption("-o", templatePath)

      if (mode == "audio") {
        addOption("-f", formatSelector.ifBlank { "bestaudio[ext=m4a]/bestaudio/ba/b" })
        addOption("-x")
        addOption("--audio-format", audioFormat)
        addOption("--audio-quality", audioBitrate)
        if (embedThumbnail && directFacebook == null) {
          addOption("--embed-thumbnail")
          addOption("--add-metadata")
        }
      } else {
        addOption(
          "-f",
          formatSelector.ifBlank {
            "bv*[height<=480][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=480]+ba/b[height<=480]/bv*+ba/b/ba"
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

    val runYtDlpDownload = {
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
          onProgress(
            effectivePercent.toDouble(),
            etaInSeconds,
            parsed.optString("speed", ""),
            parsed.optString("totalSize", ""),
            phase
          )
        }
      }
    }

    try {
      runYtDlpDownload()
    } catch (e: CancellationException) {
      throw e
    } catch (e: Throwable) {
      if (!cancelFlag.get() && trySelfHealUpdate(appContext)) {
        runYtDlpDownload()
      } else {
        throw e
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

    CompletedNativeDownload(
      filePath = producedFile.absolutePath,
      fileName = producedFile.name,
      fileSizeBytes = producedFile.length(),
      extension = producedFile.extension.lowercase(Locale.ROOT)
    )
  }
}
