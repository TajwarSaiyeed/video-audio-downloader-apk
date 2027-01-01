package expo.modules.ytdlpbridge

import android.net.Uri
import android.util.Log
import org.json.JSONObject

/**
 * Dual-mode media core bridge.
 *
 * When `libvidsave_core.so` is compiled via `pnpm run build:rust` into `android/src/main/jniLibs/`,
 * all URL normalization, yt-dlp stdout progress parsing, and filename sanitization execute in
 * native Rust via JNI. If the `.so` has not been built yet, identical Kotlin fallbacks run
 * seamlessly so `pnpm run build:apk` always succeeds out of the box.
 */
object RustMediaCore {
  private const val TAG = "RustMediaCore"

  val isRustActive: Boolean

  init {
    var loaded = false
    try {
      System.loadLibrary("vidsave_core")
      loaded = true
      Log.i(TAG, "Loaded native Rust core: ${nativeVersion()}")
    } catch (_: UnsatisfiedLinkError) {
      Log.i(TAG, "libvidsave_core.so not bundled; using Kotlin fallback core")
    }
    isRustActive = loaded
  }

  val coreLabel: String
    get() = if (isRustActive) "Rust JNI (${safeVersion()})" else "Kotlin Core"

  private fun safeVersion(): String = try {
    nativeVersion()
  } catch (_: Throwable) {
    "0.1.0"
  }

  @JvmStatic private external fun nativeVersion(): String
  @JvmStatic private external fun nativeNormalizeUrl(rawUrl: String): String
  @JvmStatic private external fun nativeParseProgress(line: String): String
  @JvmStatic private external fun nativeSanitizeFilename(title: String, maxLen: Int): String
  @JvmStatic private external fun nativePickOfflineFormat(formatsJson: String, preset: String): String

  private val trackingParams = setOf(
    "si", "igsh", "igshid", "fbclid", "gclid", "mc_cid", "mc_eid",
    "feature", "pp", "ref_src", "ref_url", "s", "is_from_webapp",
    "sender_device", "web_id"
  )

  fun normalizeUrl(raw: String): JSONObject {
    if (isRustActive) {
      return try {
        JSONObject(nativeNormalizeUrl(raw))
      } catch (_: Throwable) {
        fallbackNormalizeUrl(raw)
      }
    }
    return fallbackNormalizeUrl(raw)
  }

  fun parseProgress(line: String): JSONObject {
    if (isRustActive) {
      return try {
        JSONObject(nativeParseProgress(line))
      } catch (_: Throwable) {
        fallbackParseProgress(line)
      }
    }
    return fallbackParseProgress(line)
  }

  fun sanitizeFilename(title: String, maxLen: Int = 72): String {
    if (isRustActive) {
      return try {
        nativeSanitizeFilename(title, maxLen)
      } catch (_: Throwable) {
        fallbackSanitizeFilename(title, maxLen)
      }
    }
    return fallbackSanitizeFilename(title, maxLen)
  }

  private fun fallbackNormalizeUrl(raw: String): JSONObject {
    val candidate = raw
      .split(Regex("\\s+"))
      .map { it.trim('"', '\'', '(', ')', '[', ']', '<', '>', ',', ';', '.') }
      .firstOrNull { it.startsWith("https://") || it.startsWith("http://") }

    if (candidate == null) {
      return JSONObject().apply {
        put("valid", false)
        put("cleanedUrl", raw.trim())
        put("platform", "unknown")
        put("host", "")
        put("strippedParams", 0)
      }
    }

    val uri = Uri.parse(candidate)
    val host = (uri.host ?: "").lowercase()
    val builder = uri.buildUpon().clearQuery()
    var stripped = 0

    for (name in uri.queryParameterNames) {
      val lower = name.lowercase()
      if (lower.startsWith("utm_") || lower in trackingParams) {
        stripped += 1
      } else {
        for (value in uri.getQueryParameters(name)) {
          builder.appendQueryParameter(name, value)
        }
      }
    }

    val platform = when {
      host == "youtu.be" || host.endsWith("youtube.com") -> "youtube"
      host.endsWith("instagram.com") || host == "instagr.am" -> "instagram"
      host.endsWith("tiktok.com") -> "tiktok"
      host.endsWith("facebook.com") || host == "fb.watch" -> "facebook"
      host == "x.com" || host.endsWith("twitter.com") -> "x"
      host.endsWith("vimeo.com") -> "vimeo"
      host.endsWith("reddit.com") || host == "redd.it" -> "reddit"
      host.endsWith("soundcloud.com") -> "soundcloud"
      host.endsWith("pinterest.com") || host == "pin.it" -> "pinterest"
      else -> "other"
    }

    return JSONObject().apply {
      put("valid", true)
      put("cleanedUrl", builder.build().toString())
      put("platform", platform)
      put("host", host)
      put("strippedParams", stripped)
    }
  }

  private fun fallbackParseProgress(line: String): JSONObject {
    val trimmed = line.trim()
    val obj = JSONObject()

    when {
      trimmed.startsWith("[ExtractAudio]") || trimmed.startsWith("[ffmpeg]") -> {
        obj.put("phase", "converting")
        obj.put("percent", 96.0)
        obj.put("totalSize", "")
        obj.put("speed", "")
        obj.put("eta", "")
        return obj
      }
      trimmed.startsWith("[Merger]") || trimmed.startsWith("[Fixup") -> {
        obj.put("phase", "merging")
        obj.put("percent", 95.0)
        obj.put("totalSize", "")
        obj.put("speed", "")
        obj.put("eta", "")
        return obj
      }
      trimmed.startsWith("[EmbedThumbnail]") || trimmed.startsWith("[Metadata]") -> {
        obj.put("phase", "finalizing")
        obj.put("percent", 98.0)
        obj.put("totalSize", "")
        obj.put("speed", "")
        obj.put("eta", "")
        return obj
      }
    }

    var percent = -1.0
    var totalSize = ""
    var speed = ""
    var eta = ""

    if (trimmed.contains("[download]")) {
      val tokens = trimmed.split(Regex("\\s+"))
      for (i in tokens.indices) {
        val tok = tokens[i]
        if (tok.endsWith("%") && percent < 0.0) {
          percent = tok.removeSuffix("%").toDoubleOrNull()?.coerceIn(0.0, 100.0) ?: -1.0
        } else if (tok == "of" && i + 1 < tokens.size) {
          val next = tokens[i + 1]
          totalSize = if (next == "~" && i + 2 < tokens.size) tokens[i + 2] else next.removePrefix("~")
        } else if (tok == "at" && i + 1 < tokens.size && tokens[i + 1] != "Unknown") {
          speed = tokens[i + 1]
        } else if (tok == "ETA" && i + 1 < tokens.size && tokens[i + 1] != "Unknown") {
          eta = tokens[i + 1]
        }
      }
    }

    val phase = when {
      percent >= 100.0 -> "merging"
      percent >= 0.0 -> "downloading"
      else -> "preparing"
    }

    obj.put("phase", phase)
    obj.put("percent", percent)
    obj.put("totalSize", totalSize)
    obj.put("speed", speed)
    obj.put("eta", eta)
    return obj
  }

  private fun fallbackSanitizeFilename(title: String, maxLen: Int): String {
    val cleaned = title
      .replace(Regex("[<>:\"/\\\\|?*\\x00-\\x1F]"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
      .trim('.')
      .take(maxLen.coerceIn(12, 120))
      .trim()
    return cleaned.ifEmpty { "vidsave_media" }
  }
}
