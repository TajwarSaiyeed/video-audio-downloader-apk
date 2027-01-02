package expo.modules.ytdlpbridge

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class YtDlpBridgeModule : Module() {
  private val ytdlpMutex = Mutex()
  private val ffmpegMutex = Mutex()
  private val cancelledTasks = ConcurrentHashMap<String, AtomicBoolean>()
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
      ensureYtDlpInitialized()
      ensureFfmpegInitialized()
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
      ensureYtDlpInitialized()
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
          return@Coroutine mapOf(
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
          return@Coroutine mapOf(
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

      ensureYtDlpInitialized()
      withContext(Dispatchers.IO) {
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
              "youtube:player_client=android,ios;formats=missing_pot;skip=hls,translated_subs"
            )
          }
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
      val taskId = (options["taskId"] as? String).orEmpty().ifBlank {
        System.currentTimeMillis().toString()
      }
      val cancelFlag = AtomicBoolean(false)
      cancelledTasks[taskId] = cancelFlag

      try {
        withContext(Dispatchers.IO) {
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
          val cleanStem = safeTitle
            .replace(Regex("[^A-Za-z0-9._-]+"), "_")
            .replace(Regex("_+"), "_")
            .trim('_', '.')
            .take(48)
            .ifBlank { "vidsave_media" }
          val uniqueStem = "${cleanStem}_${taskId.take(6)}"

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
                      sendEvent(
                        "onDownloadProgress",
                        mapOf(
                          "taskId" to taskId,
                          "progress" to percent,
                          "etaSeconds" to etaSec,
                          "speed" to YouTubeExtractor.formatSpeed(speedBps),
                          "totalSize" to YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                          "phase" to "downloading"
                        )
                      )
                    }
                  )
                  return@withContext mapOf(
                    "filePath" to "file://${produced.absolutePath}",
                    "fileName" to produced.name,
                    "fileSizeBytes" to produced.length(),
                    "extension" to "mp4"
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
                        sendEvent(
                          "onDownloadProgress",
                          mapOf(
                            "taskId" to taskId,
                            "progress" to (frac * 80.0),
                            "etaSeconds" to etaSec,
                            "speed" to YouTubeExtractor.formatSpeed(speedBps),
                            "totalSize" to YouTubeExtractor.formatMb(
                              if (combinedTotal > 0L) combinedTotal else downloaded
                            ),
                            "phase" to "downloading"
                          )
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
                        sendEvent(
                          "onDownloadProgress",
                          mapOf(
                            "taskId" to taskId,
                            "progress" to (80.0 + frac * 15.0),
                            "etaSeconds" to etaSec,
                            "speed" to YouTubeExtractor.formatSpeed(speedBps),
                            "totalSize" to YouTubeExtractor.formatMb(
                              if (combinedTotal > 0L) combinedTotal else (vidTemp.length() + downloaded)
                            ),
                            "phase" to "downloading"
                          )
                        )
                      }
                    )

                    if (cancelFlag.get()) {
                      throw CancellationException("Cancelled by user")
                    }

                    sendEvent(
                      "onDownloadProgress",
                      mapOf(
                        "taskId" to taskId,
                        "progress" to 96.0,
                        "etaSeconds" to 0L,
                        "speed" to "",
                        "totalSize" to YouTubeExtractor.formatMb(vidTemp.length() + audTemp.length()),
                        "phase" to "merging"
                      )
                    )

                    YouTubeExtractor.muxVideoAndAudio(vidTemp, audTemp, finalFile)

                    sendEvent(
                      "onDownloadProgress",
                      mapOf(
                        "taskId" to taskId,
                        "progress" to 100.0,
                        "etaSeconds" to 0L,
                        "speed" to "",
                        "totalSize" to YouTubeExtractor.formatMb(finalFile.length()),
                        "phase" to "finalizing"
                      )
                    )

                    return@withContext mapOf(
                      "filePath" to "file://${finalFile.absolutePath}",
                      "fileName" to finalFile.name,
                      "fileSizeBytes" to finalFile.length(),
                      "extension" to "mp4"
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
                        sendEvent(
                          "onDownloadProgress",
                          mapOf(
                            "taskId" to taskId,
                            "progress" to percent,
                            "etaSeconds" to etaSec,
                            "speed" to YouTubeExtractor.formatSpeed(speedBps),
                            "totalSize" to YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                            "phase" to "downloading"
                          )
                        )
                      }
                    )
                    return@withContext mapOf(
                      "filePath" to "file://${produced.absolutePath}",
                      "fileName" to produced.name,
                      "fileSizeBytes" to produced.length(),
                      "extension" to "m4a"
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
                          sendEvent(
                            "onDownloadProgress",
                            mapOf(
                              "taskId" to taskId,
                              "progress" to (frac * 75.0),
                              "etaSeconds" to etaSec,
                              "speed" to YouTubeExtractor.formatSpeed(speedBps),
                              "totalSize" to YouTubeExtractor.formatMb(if (total > 0L) total else downloaded),
                              "phase" to "downloading"
                            )
                          )
                        }
                      )

                      if (cancelFlag.get()) {
                        throw CancellationException("Cancelled by user")
                      }

                      sendEvent(
                        "onDownloadProgress",
                        mapOf(
                          "taskId" to taskId,
                          "progress" to 80.0,
                          "etaSeconds" to 0L,
                          "speed" to "",
                          "totalSize" to YouTubeExtractor.formatMb(tempM4a.length()),
                          "phase" to "converting"
                        )
                      )

                      ensureYtDlpInitialized()
                      ensureFfmpegInitialized()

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
                        sendEvent(
                          "onDownloadProgress",
                          mapOf(
                            "taskId" to taskId,
                            "progress" to 100.0,
                            "etaSeconds" to 0L,
                            "speed" to "",
                            "totalSize" to YouTubeExtractor.formatMb(convertedFile.length()),
                            "phase" to "finalizing"
                          )
                        )
                        return@withContext mapOf(
                          "filePath" to "file://${convertedFile.absolutePath}",
                          "fileName" to convertedFile.name,
                          "fileSizeBytes" to convertedFile.length(),
                          "extension" to audioFormat.lowercase(Locale.ROOT)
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
                  sendEvent(
                    "onDownloadProgress",
                    mapOf(
                      "taskId" to taskId,
                      "progress" to percent,
                      "etaSeconds" to etaSec,
                      "speed" to speed,
                      "totalSize" to totalSize,
                      "phase" to "downloading"
                    )
                  )
                }
              )
              return@withContext mapOf(
                "filePath" to "file://${produced.absolutePath}",
                "fileName" to produced.name,
                "fileSizeBytes" to produced.length(),
                "extension" to "mp4"
              )
            }
          }

          ensureYtDlpInitialized()
          ensureFfmpegInitialized()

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
                "youtube:player_client=android,ios;formats=missing_pot;skip=hls,translated_subs"
              )
            }
            addOption("-o", templatePath)

            if (mode == "audio") {
              addOption("-f", formatSelector.ifBlank { "bestaudio[ext=m4a]/bestaudio/best" })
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
          val resolver = context.contentResolver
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

          try {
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
          val destDir = File(Environment.getExternalStoragePublicDirectory(baseDir), "VidSave")
          if (!destDir.exists()) destDir.mkdirs()
          val destFile = File(destDir, sourceFile.name)
          FileInputStream(sourceFile).use { input ->
            FileOutputStream(destFile).use { out ->
              input.copyTo(out, 64 * 1024)
            }
          }
          MediaScannerConnection.scanFile(
            context,
            arrayOf(destFile.absolutePath),
            arrayOf(mimeType),
            null
          )
          mapOf(
            "uri" to "file://${destFile.absolutePath}",
            "location" to relativePath,
            "fileName" to destFile.name
          )
        }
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

  private suspend fun ensureYtDlpInitialized() {
    if (ytdlpReady) return
    ytdlpMutex.withLock {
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
      }
    }
  }

  private suspend fun ensureFfmpegInitialized() {
    if (ffmpegReady) return
    ffmpegMutex.withLock {
      if (ffmpegReady) return
      withContext(Dispatchers.IO) {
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
    private val HEIGHT_CAP_REGEX = Regex("height<=(\\d+)")
  }
}
