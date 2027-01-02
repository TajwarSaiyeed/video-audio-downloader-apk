package expo.modules.ytdlpbridge

import android.text.Html
import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.util.Locale

data class DirectFacebookMedia(
  val canonicalUrl: String,
  val id: String,
  val title: String,
  val uploader: String,
  val durationSec: Int,
  val thumbnail: String,
  val sdUrl: String?,
  val sdBytes: Long,
  val hdUrl: String?,
  val hdBytes: Long
)

object FacebookExtractor {
  const val CHROME_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"

  private val FACEBOOK_DOMAINS = listOf("facebook.com", "fb.watch", "fb.com")
  private val STRIP_QUERY_PARAMS = setOf("rdid", "share_url")
  private val VIEWS_PREFIX_REGEX = Regex(
    "^[^|]*\\b(views?|reactions?)\\b[^|]*\\|\\s*",
    RegexOption.IGNORE_CASE
  )
  private val DURATION_REGEX = Regex("\"playable_duration_in_ms\"\\s*:\\s*(\\d+)")
  private val PREFERRED_THUMB_REGEX = Regex(
    "\"preferred_thumbnail\"\\s*:\\s*\\{\"image\"\\s*:\\s*\\{\"uri\"\\s*:\\s*\"([^\"]+)\""
  )
  private val OG_IMAGE_REGEX = Regex(
    "<meta[^>]+property=[\"']og:image[\"'][^>]+content=[\"']([^\"']+)[\"']",
    RegexOption.IGNORE_CASE
  )
  private val OG_TITLE_REGEX = Regex(
    "<meta[^>]+property=[\"']og:title[\"'][^>]+content=[\"']([^\"']+)[\"']",
    RegexOption.IGNORE_CASE
  )
  private val VIDEO_ID_REGEX = Regex("(?:reel/|videos?/|v=|fb\\.watch/)([A-Za-z0-9_-]{5,})")

  fun isFacebookUrl(url: String): Boolean {
    return try {
      val host = URI(url.trim()).host?.lowercase(Locale.ROOT) ?: return false
      FACEBOOK_DOMAINS.any { domain -> host == domain || host.endsWith(".$domain") }
    } catch (_: Throwable) {
      false
    }
  }

  fun resolveCanonicalUrl(rawUrl: String): String {
    var current = rawUrl.trim()
    repeat(5) {
      var conn: HttpURLConnection? = null
      try {
        conn = (URL(current).openConnection() as HttpURLConnection).apply {
          requestMethod = "GET"
          instanceFollowRedirects = false
          connectTimeout = 10_000
          readTimeout = 10_000
          applyChromeHeaders(this)
        }
        val code = conn.responseCode
        if (code in 300..399) {
          val location = conn.getHeaderField("Location")?.trim()
          if (location.isNullOrEmpty()) return stripTrackingParams(current)
          current = URI(current).resolve(location).toString()
        } else {
          return stripTrackingParams(current)
        }
      } catch (_: Throwable) {
        return stripTrackingParams(current)
      } finally {
        conn?.disconnect()
      }
    }
    return stripTrackingParams(current)
  }

  fun extractDirectMedia(rawUrl: String): DirectFacebookMedia? {
    val canonicalUrl = resolveCanonicalUrl(rawUrl)
    val html = fetchHtml(canonicalUrl) ?: return null

    val sdUrl = extractJsonString(html, "browser_native_sd_url")
      ?: extractJsonString(html, "playable_url")
    val hdUrl = extractJsonString(html, "browser_native_hd_url")
      ?: extractJsonString(html, "playable_url_quality_hd")

    if (sdUrl == null && hdUrl == null) return null

    val durationMs = DURATION_REGEX.find(html)?.groupValues?.getOrNull(1)?.toLongOrNull() ?: 0L
    val durationSec = (durationMs / 1000L).toInt().coerceAtLeast(0)

    val thumbnail = PREFERRED_THUMB_REGEX.find(html)?.groupValues?.getOrNull(1)
      ?.let { unescapeJsonUrl(it) }
      ?: OG_IMAGE_REGEX.find(html)?.groupValues?.getOrNull(1)
        ?.replace("&amp;", "&")
      ?: ""

    val rawTitle = OG_TITLE_REGEX.find(html)?.groupValues?.getOrNull(1).orEmpty()
    val decodedTitle = if (rawTitle.isNotBlank()) {
      Html.fromHtml(rawTitle, Html.FROM_HTML_MODE_LEGACY).toString().trim()
        .replace(VIEWS_PREFIX_REGEX, "")
        .trim()
    } else {
      ""
    }
    val title = decodedTitle.ifBlank { "Facebook Video" }

    val id = VIDEO_ID_REGEX.find(canonicalUrl)?.groupValues?.getOrNull(1)
      ?: System.currentTimeMillis().toString()

    val sdBytes = sdUrl?.let { fetchContentLength(it) } ?: 0L
    val hdBytes = hdUrl?.let { fetchContentLength(it) } ?: 0L

    return DirectFacebookMedia(
      canonicalUrl = canonicalUrl,
      id = id,
      title = title,
      uploader = "Facebook",
      durationSec = durationSec,
      thumbnail = thumbnail,
      sdUrl = sdUrl,
      sdBytes = sdBytes,
      hdUrl = hdUrl,
      hdBytes = hdBytes
    )
  }

  fun downloadDirectMp4(
    streamUrl: String,
    targetFile: File,
    isCancelled: () -> Boolean,
    onProgress: (percent: Double, speed: String, etaSec: Long, totalSize: String) -> Unit
  ): File {
    val partFile = File(targetFile.parentFile, "${targetFile.name}.part")
    if (partFile.exists()) partFile.delete()

    val conn = (URL(streamUrl).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      instanceFollowRedirects = true
      connectTimeout = 15_000
      readTimeout = 30_000
      setRequestProperty("User-Agent", CHROME_UA)
    }

    try {
      val code = conn.responseCode
      if (code !in 200..299) {
        throw IllegalStateException("Facebook stream returned HTTP $code")
      }

      val totalBytes = conn.contentLengthLong.coerceAtLeast(0L)
      val totalSizeLabel = if (totalBytes > 0L) formatMb(totalBytes) else ""
      var downloaded = 0L
      val startedAt = System.currentTimeMillis()
      var lastEmitAt = 0L
      var windowStartAt = startedAt
      var windowBytes = 0L
      var rollingBps = 0.0

      conn.inputStream.use { input ->
        FileOutputStream(partFile).use { output ->
          val buffer = ByteArray(32 * 1024)
          while (true) {
            if (isCancelled()) {
              partFile.delete()
              throw CancellationException("Cancelled by user")
            }
            val read = input.read(buffer)
            if (read == -1) break
            output.write(buffer, 0, read)
            downloaded += read
            windowBytes += read

            val now = System.currentTimeMillis()
            val windowElapsed = now - windowStartAt
            if (windowElapsed >= 400L) {
              val sampleBps = (windowBytes * 1000.0) / windowElapsed
              rollingBps = if (rollingBps <= 0.0) sampleBps else (rollingBps * 0.65 + sampleBps * 0.35)
              windowStartAt = now
              windowBytes = 0L
            }

            if (now - lastEmitAt >= 180L) {
              lastEmitAt = now
              val percent = if (totalBytes > 0L) {
                ((downloaded * 100.0) / totalBytes).coerceIn(0.0, 100.0)
              } else {
                0.0
              }
              val effectiveBps = if (rollingBps > 0.0) {
                rollingBps
              } else {
                val totalElapsed = (now - startedAt).coerceAtLeast(1L)
                (downloaded * 1000.0) / totalElapsed
              }
              val etaSec = if (totalBytes > 0L && effectiveBps > 0.0) {
                ((totalBytes - downloaded).coerceAtLeast(0L) / effectiveBps).toLong()
              } else {
                0L
              }
              val sizeLabel = totalSizeLabel.ifBlank { formatMb(downloaded) }
              onProgress(percent, formatSpeed(effectiveBps), etaSec, sizeLabel)
            }
          }
          output.flush()
        }
      }

      if (isCancelled()) {
        partFile.delete()
        throw CancellationException("Cancelled by user")
      }

      if (targetFile.exists()) targetFile.delete()
      if (!partFile.renameTo(targetFile)) {
        partFile.copyTo(targetFile, overwrite = true)
        partFile.delete()
      }

      onProgress(100.0, "", 0L, formatMb(targetFile.length()))
      return targetFile
    } catch (e: Throwable) {
      if (partFile.exists()) partFile.delete()
      throw e
    } finally {
      conn.disconnect()
    }
  }

  private fun applyChromeHeaders(conn: HttpURLConnection) {
    conn.setRequestProperty("User-Agent", CHROME_UA)
    conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
    conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9")
    conn.setRequestProperty("Sec-Fetch-Dest", "document")
    conn.setRequestProperty("Sec-Fetch-Mode", "navigate")
    conn.setRequestProperty("Sec-Fetch-Site", "none")
    conn.setRequestProperty("Sec-Fetch-User", "?1")
  }

  private fun fetchHtml(url: String): String? {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(url).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        instanceFollowRedirects = true
        connectTimeout = 10_000
        readTimeout = 15_000
        applyChromeHeaders(this)
      }
      if (conn.responseCode !in 200..299) return null
      conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
    } catch (_: Throwable) {
      null
    } finally {
      conn?.disconnect()
    }
  }

  private fun fetchContentLength(url: String): Long {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(url).openConnection() as HttpURLConnection).apply {
        requestMethod = "HEAD"
        instanceFollowRedirects = true
        connectTimeout = 3_500
        readTimeout = 3_500
        setRequestProperty("User-Agent", CHROME_UA)
      }
      conn.contentLengthLong.coerceAtLeast(0L)
    } catch (_: Throwable) {
      0L
    } finally {
      conn?.disconnect()
    }
  }

  private fun extractJsonString(html: String, key: String): String? {
    val regex = Regex("\"$key\"\\s*:\\s*\"([^\"]+)\"")
    val raw = regex.find(html)?.groupValues?.getOrNull(1) ?: return null
    val unescaped = unescapeJsonUrl(raw)
    return if (unescaped.startsWith("http://") || unescaped.startsWith("https://")) unescaped else null
  }

  private fun unescapeJsonUrl(raw: String): String {
    val jsonDecoded = try {
      JSONObject("{\"v\":\"$raw\"}").getString("v")
    } catch (_: Throwable) {
      raw
    }
    return jsonDecoded.replace("\\/", "/").replace("&amp;", "&")
  }

  private fun stripTrackingParams(urlStr: String): String {
    return try {
      val uri = URI(urlStr)
      val rawQuery = uri.rawQuery ?: return urlStr
      val kept = rawQuery.split("&").filter { pair ->
        val key = pair.substringBefore("=").lowercase(Locale.ROOT)
        key.isNotEmpty() && key !in STRIP_QUERY_PARAMS
      }
      val base = buildString {
        if (!uri.scheme.isNullOrEmpty()) append(uri.scheme).append("://")
        if (!uri.rawAuthority.isNullOrEmpty()) append(uri.rawAuthority)
        if (!uri.rawPath.isNullOrEmpty()) append(uri.rawPath)
        if (kept.isNotEmpty()) append("?").append(kept.joinToString("&"))
      }
      base.ifEmpty { urlStr }
    } catch (_: Throwable) {
      urlStr
    }
  }

  private fun formatMb(bytes: Long): String {
    val mb = bytes / (1024.0 * 1024.0)
    return String.format(Locale.US, "%.1f MiB", mb)
  }

  private fun formatSpeed(bps: Double): String {
    val mbps = bps / (1024.0 * 1024.0)
    return if (mbps >= 1.0) {
      String.format(Locale.US, "%.1f MiB/s", mbps)
    } else {
      val kbps = bps / 1024.0
      String.format(Locale.US, "%.0f KiB/s", kbps)
    }
  }
}
