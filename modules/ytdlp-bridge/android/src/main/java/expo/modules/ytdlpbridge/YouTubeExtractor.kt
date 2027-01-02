package expo.modules.ytdlpbridge

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.nio.ByteBuffer
import java.util.Locale

data class DirectYouTubeFormat(
  val itag: Int,
  val url: String,
  val ext: String,
  val height: Int,
  val width: Int,
  val vcodec: String,
  val acodec: String,
  val filesize: Long,
  val tbr: Double,
  val formatNote: String,
  val isProgressive: Boolean
)

data class DirectYouTubeMedia(
  val id: String,
  val canonicalUrl: String,
  val title: String,
  val uploader: String,
  val durationSec: Int,
  val thumbnail: String,
  val userAgent: String,
  val formats: List<DirectYouTubeFormat>
)

object YouTubeExtractor {
  private const val PLAYER_API_URL = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
  private const val CHUNK_SIZE_BYTES = 2L * 1024L * 1024L
  private const val MAX_CHUNK_RETRIES = 2

  private const val IOS_PRODUCER_CLIENT_VERSION = "0.147.945"
  private const val IOS_PRODUCER_UA =
    "com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"

  private const val ANDROID_CLIENT_VERSION = "20.10.38"
  private const val ANDROID_UA =
    "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"

  private const val IOS_CLIENT_VERSION = "20.10.4"
  private const val IOS_UA =
    "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"

  private val YOUTUBE_DOMAINS = listOf("youtube.com", "youtu.be", "youtube-nocookie.com")
  private val VIDEO_ID_REGEX = Regex("^[A-Za-z0-9_-]{11}$")
  private val CODECS_REGEX = Regex("codecs=\"([^\"]+)\"", RegexOption.IGNORE_CASE)
  private val PATH_ID_REGEX = Regex("^/(?:shorts|embed|live|v|e)/([A-Za-z0-9_-]{11})(?:[/?#]|$)")

  fun isYouTubeUrl(url: String): Boolean {
    return try {
      val host = URI(url.trim()).host?.lowercase(Locale.ROOT) ?: return false
      YOUTUBE_DOMAINS.any { domain -> host == domain || host.endsWith(".$domain") }
    } catch (_: Throwable) {
      false
    }
  }

  fun extractVideoId(rawUrl: String): String? {
    return try {
      val uri = URI(rawUrl.trim())
      val host = uri.host?.lowercase(Locale.ROOT) ?: return null
      val path = uri.rawPath.orEmpty()

      if (host == "youtu.be" || host.endsWith(".youtu.be")) {
        val candidate = path.removePrefix("/").substringBefore("/").substringBefore("?")
        return candidate.takeIf { VIDEO_ID_REGEX.matches(it) }
      }

      if (host == "youtube.com" || host.endsWith(".youtube.com") || host == "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")) {
        val query = uri.rawQuery.orEmpty()
        if (query.isNotEmpty()) {
          for (pair in query.split("&")) {
            val key = pair.substringBefore("=")
            if (key == "v") {
              val value = pair.substringAfter("=", "").substringBefore("#")
              if (VIDEO_ID_REGEX.matches(value)) return value
            }
          }
        }
        val pathMatch = PATH_ID_REGEX.find(path)?.groupValues?.getOrNull(1)
        if (pathMatch != null && VIDEO_ID_REGEX.matches(pathMatch)) {
          return pathMatch
        }
      }
      null
    } catch (_: Throwable) {
      null
    }
  }

  fun extractDirectMedia(rawUrl: String): DirectYouTubeMedia? {
    val videoId = extractVideoId(rawUrl) ?: return null

    val iosProducerPayload = JSONObject().apply {
      put("videoId", videoId)
      put(
        "context",
        JSONObject().put(
          "client",
          JSONObject().apply {
            put("clientName", "IOS_PRODUCER")
            put("clientVersion", IOS_PRODUCER_CLIENT_VERSION)
            put("deviceMake", "Apple")
            put("deviceModel", "iPhone16,2")
            put("osName", "iPhone")
            put("osVersion", "18.3.2.22D82")
            put("hl", "en")
            put("gl", "US")
            put("userAgent", IOS_PRODUCER_UA)
          }
        )
      )
    }

    val iosProducerResult = fetchPlayerResponse(videoId, iosProducerPayload, IOS_PRODUCER_UA)
    if (iosProducerResult != null) return iosProducerResult

    val androidPayload = JSONObject().apply {
      put("videoId", videoId)
      put(
        "context",
        JSONObject().put(
          "client",
          JSONObject().apply {
            put("clientName", "ANDROID")
            put("clientVersion", ANDROID_CLIENT_VERSION)
            put("osName", "Android")
            put("osVersion", "14")
            put("androidSdkVersion", 34)
            put("hl", "en")
            put("gl", "US")
            put("userAgent", ANDROID_UA)
          }
        )
      )
    }

    val androidResult = fetchPlayerResponse(videoId, androidPayload, ANDROID_UA)
    if (androidResult != null) return androidResult

    val iosPayload = JSONObject().apply {
      put("videoId", videoId)
      put(
        "context",
        JSONObject().put(
          "client",
          JSONObject().apply {
            put("clientName", "IOS")
            put("clientVersion", IOS_CLIENT_VERSION)
            put("deviceMake", "Apple")
            put("deviceModel", "iPhone16,2")
            put("osName", "iPhone")
            put("osVersion", "18.3.2.22D82")
            put("hl", "en")
            put("gl", "US")
            put("userAgent", IOS_UA)
          }
        )
      )
    }

    return fetchPlayerResponse(videoId, iosPayload, IOS_UA)
  }

  private fun fetchPlayerResponse(
    videoId: String,
    payload: JSONObject,
    userAgent: String
  ): DirectYouTubeMedia? {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(PLAYER_API_URL).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        doOutput = true
        connectTimeout = 10_000
        readTimeout = 15_000
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("User-Agent", userAgent)
      }

      conn.outputStream.use { out ->
        out.write(payload.toString().toByteArray(Charsets.UTF_8))
        out.flush()
      }

      if (conn.responseCode !in 200..299) return null
      val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
      val root = JSONObject(body)

      val status = root.optJSONObject("playabilityStatus")?.optString("status", "").orEmpty()
      if (status != "OK") return null

      val streamingData = root.optJSONObject("streamingData") ?: return null
      val formats = ArrayList<DirectYouTubeFormat>()
      parseFormatArray(streamingData.optJSONArray("formats"), isProgressive = true, out = formats)
      parseFormatArray(streamingData.optJSONArray("adaptiveFormats"), isProgressive = false, out = formats)
      if (formats.isEmpty()) return null

      val details = root.optJSONObject("videoDetails")
      val title = details?.optString("title", "").orEmpty().ifBlank { "YouTube Video" }
      val uploader = details?.optString("author", "").orEmpty().ifBlank { "YouTube" }
      val durationSec = details?.optString("lengthSeconds", "0")?.toIntOrNull()?.coerceAtLeast(0) ?: 0
      val thumbnail = pickLargestThumbnail(details?.optJSONObject("thumbnail")?.optJSONArray("thumbnails"))
        .ifBlank { "https://i.ytimg.com/vi/$videoId/hqdefault.jpg" }

      DirectYouTubeMedia(
        id = videoId,
        canonicalUrl = "https://www.youtube.com/watch?v=$videoId",
        title = title,
        uploader = uploader,
        durationSec = durationSec,
        thumbnail = thumbnail,
        userAgent = userAgent,
        formats = formats
      )
    } catch (_: Throwable) {
      null
    } finally {
      conn?.disconnect()
    }
  }

  private fun parseFormatArray(
    array: JSONArray?,
    isProgressive: Boolean,
    out: MutableList<DirectYouTubeFormat>
  ) {
    if (array == null) return
    for (i in 0 until array.length()) {
      val item = array.optJSONObject(i) ?: continue
      val url = item.optString("url", "").trim()
      if (url.isBlank()) continue

      val itag = item.optInt("itag", 0)
      val mimeType = item.optString("mimeType", "")
      val mimeBase = mimeType.substringBefore(";").trim().lowercase(Locale.ROOT)
      val codecsRaw = CODECS_REGEX.find(mimeType)?.groupValues?.getOrNull(1).orEmpty()
      val codecParts = codecsRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }

      val ext = when {
        mimeBase == "video/mp4" -> "mp4"
        mimeBase == "video/webm" -> "webm"
        mimeBase == "video/3gpp" -> "3gp"
        mimeBase == "audio/mp4" -> "m4a"
        mimeBase == "audio/webm" -> "webm"
        mimeBase.startsWith("audio/") -> mimeBase.substringAfter("/")
        mimeBase.startsWith("video/") -> mimeBase.substringAfter("/")
        else -> "mp4"
      }

      val isAudioMime = mimeBase.startsWith("audio/")
      val vcodec: String
      val acodec: String
      if (isProgressive) {
        vcodec = codecParts.getOrNull(0) ?: if (isAudioMime) "none" else "avc1"
        acodec = codecParts.getOrNull(1) ?: if (isAudioMime) codecParts.getOrNull(0) ?: "mp4a" else "mp4a"
      } else if (isAudioMime) {
        vcodec = "none"
        acodec = codecParts.getOrNull(0) ?: "none"
      } else {
        vcodec = codecParts.getOrNull(0) ?: "none"
        acodec = "none"
      }

      val filesize = item.optString("contentLength", "").toLongOrNull() ?: 0L
      val bitrate = item.optDouble("bitrate", 0.0)
      val tbr = if (bitrate > 0.0) bitrate / 1000.0 else 0.0
      val height = item.optInt("height", 0)
      val width = item.optInt("width", 0)
      val formatNote = item.optString("qualityLabel", "").ifBlank {
        item.optString("audioQuality", "")
      }

      out.add(
        DirectYouTubeFormat(
          itag = itag,
          url = url,
          ext = ext,
          height = height,
          width = width,
          vcodec = vcodec,
          acodec = acodec,
          filesize = filesize,
          tbr = tbr,
          formatNote = formatNote,
          isProgressive = isProgressive
        )
      )
    }
  }

  private fun pickLargestThumbnail(thumbnails: JSONArray?): String {
    if (thumbnails == null) return ""
    var bestUrl = ""
    var bestArea = -1L
    for (i in 0 until thumbnails.length()) {
      val obj = thumbnails.optJSONObject(i) ?: continue
      val url = obj.optString("url", "").trim()
      if (url.isBlank()) continue
      val area = obj.optLong("width", 0L) * obj.optLong("height", 0L)
      if (area >= bestArea) {
        bestArea = area
        bestUrl = url
      }
    }
    return bestUrl
  }

  fun downloadStreamToFile(
    streamUrl: String,
    userAgent: String,
    contentLength: Long,
    targetFile: File,
    isCancelled: () -> Boolean,
    onProgress: (downloaded: Long, total: Long, speedBps: Double) -> Unit
  ): File {
    val partFile = File(targetFile.parentFile, "${targetFile.name}.part")
    if (partFile.exists()) partFile.delete()

    val startedAt = System.currentTimeMillis()
    var lastEmitAt = 0L
    var windowStartAt = startedAt
    var windowBytes = 0L
    var rollingBps = 0.0
    var downloaded = 0L

    fun reportProgress(force: Boolean) {
      val now = System.currentTimeMillis()
      val windowElapsed = now - windowStartAt
      if (windowElapsed >= 400L) {
        val sampleBps = (windowBytes * 1000.0) / windowElapsed
        rollingBps = if (rollingBps <= 0.0) sampleBps else (rollingBps * 0.65 + sampleBps * 0.35)
        windowStartAt = now
        windowBytes = 0L
      }
      if (!force && now - lastEmitAt < 180L) return
      lastEmitAt = now
      val effectiveBps = if (rollingBps > 0.0) {
        rollingBps
      } else {
        val totalElapsed = (now - startedAt).coerceAtLeast(1L)
        (downloaded * 1000.0) / totalElapsed
      }
      onProgress(downloaded, contentLength, effectiveBps)
    }

    try {
      if (contentLength > 0L) {
        RandomAccessFile(partFile, "rw").use { raf ->
          var start = 0L
          val buffer = ByteArray(32 * 1024)
          val separator = if (streamUrl.contains("?")) "&" else "?"

          while (start < contentLength) {
            if (isCancelled()) {
              throw CancellationException("Cancelled by user")
            }
            val end = (start + CHUNK_SIZE_BYTES - 1L).coerceAtMost(contentLength - 1L)
            val chunkUrl = "$streamUrl${separator}range=$start-$end"

            var chunkSucceeded = false
            var lastError: Throwable? = null

            for (attempt in 0..MAX_CHUNK_RETRIES) {
              if (isCancelled()) {
                throw CancellationException("Cancelled by user")
              }
              var conn: HttpURLConnection? = null
              var chunkWritten = 0L
              try {
                raf.seek(start)
                conn = (URL(chunkUrl).openConnection() as HttpURLConnection).apply {
                  requestMethod = "GET"
                  instanceFollowRedirects = true
                  connectTimeout = 15_000
                  readTimeout = 30_000
                  setRequestProperty("User-Agent", userAgent)
                }
                val code = conn.responseCode
                if (code !in 200..299) {
                  throw IllegalStateException("YouTube chunk returned HTTP $code")
                }
                conn.inputStream.use { input ->
                  while (true) {
                    if (isCancelled()) {
                      throw CancellationException("Cancelled by user")
                    }
                    val read = input.read(buffer)
                    if (read == -1) break
                    raf.write(buffer, 0, read)
                    chunkWritten += read
                    downloaded += read
                    windowBytes += read
                    reportProgress(force = false)
                  }
                }
                val expectedBytes = (end - start + 1L)
                if (chunkWritten < expectedBytes) {
                  throw IllegalStateException("Incomplete chunk: got $chunkWritten of $expectedBytes bytes")
                }
                chunkSucceeded = true
                break
              } catch (e: CancellationException) {
                throw e
              } catch (e: Throwable) {
                downloaded = (downloaded - chunkWritten).coerceAtLeast(0L)
                raf.setLength(start)
                lastError = e
                if (attempt < MAX_CHUNK_RETRIES) {
                  try {
                    Thread.sleep(350L)
                  } catch (_: InterruptedException) {
                  }
                }
              } finally {
                conn?.disconnect()
              }
            }

            if (!chunkSucceeded) {
              throw lastError ?: IllegalStateException("Failed to download YouTube chunk $start-$end")
            }

            start = end + 1L
          }
        }
      } else {
        var conn: HttpURLConnection? = null
        try {
          conn = (URL(streamUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            instanceFollowRedirects = true
            connectTimeout = 15_000
            readTimeout = 30_000
            setRequestProperty("User-Agent", userAgent)
          }
          val code = conn.responseCode
          if (code !in 200..299) {
            throw IllegalStateException("YouTube stream returned HTTP $code")
          }
          val buffer = ByteArray(32 * 1024)
          conn.inputStream.use { input ->
            FileOutputStream(partFile).use { output ->
              while (true) {
                if (isCancelled()) {
                  throw CancellationException("Cancelled by user")
                }
                val read = input.read(buffer)
                if (read == -1) break
                output.write(buffer, 0, read)
                downloaded += read
                windowBytes += read
                reportProgress(force = false)
              }
              output.flush()
            }
          }
        } finally {
          conn?.disconnect()
        }
      }

      if (isCancelled()) {
        throw CancellationException("Cancelled by user")
      }

      if (targetFile.exists()) targetFile.delete()
      if (!partFile.renameTo(targetFile)) {
        partFile.copyTo(targetFile, overwrite = true)
        partFile.delete()
      }

      reportProgress(force = true)
      return targetFile
    } catch (e: Throwable) {
      if (partFile.exists()) partFile.delete()
      throw e
    }
  }

  fun muxVideoAndAudio(videoFile: File, audioFile: File, outputFile: File) {
    if (outputFile.exists()) outputFile.delete()

    val videoExtractor = MediaExtractor()
    val audioExtractor = MediaExtractor()
    var muxer: MediaMuxer? = null
    var muxerStarted = false

    try {
      videoExtractor.setDataSource(videoFile.absolutePath)
      val videoTrackIndex = findTrackIndex(videoExtractor, "video/")
      require(videoTrackIndex >= 0) { "No video track found in ${videoFile.name}" }
      videoExtractor.selectTrack(videoTrackIndex)
      val videoFormat = videoExtractor.getTrackFormat(videoTrackIndex)

      audioExtractor.setDataSource(audioFile.absolutePath)
      val audioTrackIndex = findTrackIndex(audioExtractor, "audio/")
      require(audioTrackIndex >= 0) { "No audio track found in ${audioFile.name}" }
      audioExtractor.selectTrack(audioTrackIndex)
      val audioFormat = audioExtractor.getTrackFormat(audioTrackIndex)

      muxer = MediaMuxer(outputFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      val outVideoTrack = muxer.addTrack(videoFormat)
      val outAudioTrack = muxer.addTrack(audioFormat)
      muxer.start()
      muxerStarted = true

      val videoMax = if (videoFormat.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        videoFormat.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)
      } else {
        0
      }
      val audioMax = if (audioFormat.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        audioFormat.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)
      } else {
        0
      }
      val bufferSize = maxOf(videoMax, audioMax, 1024 * 1024)
      val buffer = ByteBuffer.allocate(bufferSize)
      val bufferInfo = MediaCodec.BufferInfo()

      copyTrackSamples(videoExtractor, muxer, outVideoTrack, buffer, bufferInfo)
      copyTrackSamples(audioExtractor, muxer, outAudioTrack, buffer, bufferInfo)
    } catch (e: Throwable) {
      if (outputFile.exists()) outputFile.delete()
      throw e
    } finally {
      try {
        videoExtractor.release()
      } catch (_: Throwable) {
      }
      try {
        audioExtractor.release()
      } catch (_: Throwable) {
      }
      if (muxer != null) {
        if (muxerStarted) {
          try {
            muxer.stop()
          } catch (_: Throwable) {
          }
        }
        try {
          muxer.release()
        } catch (_: Throwable) {
        }
      }
    }
  }

  private fun findTrackIndex(extractor: MediaExtractor, mimePrefix: String): Int {
    for (i in 0 until extractor.trackCount) {
      val format = extractor.getTrackFormat(i)
      val mime = format.getString(MediaFormat.KEY_MIME).orEmpty()
      if (mime.startsWith(mimePrefix)) return i
    }
    return -1
  }

  private fun copyTrackSamples(
    extractor: MediaExtractor,
    muxer: MediaMuxer,
    outTrackIndex: Int,
    buffer: ByteBuffer,
    bufferInfo: MediaCodec.BufferInfo
  ) {
    while (true) {
      buffer.clear()
      val sampleSize = extractor.readSampleData(buffer, 0)
      if (sampleSize < 0) break

      val sampleTime = extractor.sampleTime
      if (sampleTime < 0L) {
        extractor.advance()
        continue
      }

      val extractorFlags = extractor.sampleFlags
      var codecFlags = 0
      if ((extractorFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) {
        codecFlags = codecFlags or MediaCodec.BUFFER_FLAG_KEY_FRAME
      }
      if ((extractorFlags and MediaExtractor.SAMPLE_FLAG_PARTIAL_FRAME) != 0) {
        codecFlags = codecFlags or MediaCodec.BUFFER_FLAG_PARTIAL_FRAME
      }

      bufferInfo.offset = 0
      bufferInfo.size = sampleSize
      bufferInfo.presentationTimeUs = sampleTime
      bufferInfo.flags = codecFlags

      muxer.writeSampleData(outTrackIndex, buffer, bufferInfo)
      extractor.advance()
    }
  }

  fun formatMb(bytes: Long): String {
    val mb = bytes / (1024.0 * 1024.0)
    return String.format(Locale.US, "%.1f MiB", mb)
  }

  fun formatSpeed(bps: Double): String {
    val mbps = bps / (1024.0 * 1024.0)
    return if (mbps >= 1.0) {
      String.format(Locale.US, "%.1f MiB/s", mbps)
    } else {
      val kbps = bps / 1024.0
      String.format(Locale.US, "%.0f KiB/s", kbps)
    }
  }
}
