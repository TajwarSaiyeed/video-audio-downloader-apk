package expo.modules.ytdlpbridge

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object QuickDownloadStore {
  private const val TAG = "QuickDownloadStore"
  private const val FILE_NAME = "vidsave-quick-pending.json"
  private val lock = Any()

  private fun storeFile(context: Context): File {
    return File(context.applicationContext.filesDir, FILE_NAME)
  }

  private fun tempFile(context: Context): File {
    return File(context.applicationContext.filesDir, "$FILE_NAME.tmp")
  }

  fun appendCompleted(context: Context, record: JSONObject) {
    synchronized(lock) {
      val appContext = context.applicationContext
      val file = storeFile(appContext)
      val arr = readArrayLocked(file)
      arr.put(record)
      writeArrayAtomicLocked(appContext, file, arr)
    }
  }

  fun consumeAll(context: Context): List<Map<String, Any>> {
    synchronized(lock) {
      val appContext = context.applicationContext
      val file = storeFile(appContext)
      if (!file.exists()) return emptyList()

      val arr = readArrayLocked(file)
      try {
        file.delete()
      } catch (e: Throwable) {
        Log.w(TAG, "Failed to delete pending quick download file", e)
      }

      if (arr.length() == 0) return emptyList()

      val results = ArrayList<Map<String, Any>>(arr.length())
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val id = obj.optString("id", "").ifBlank { continue }
        val filePath = obj.optString("filePath", "").ifBlank { continue }
        results.add(
          mapOf(
            "id" to id,
            "url" to obj.optString("url", ""),
            "title" to obj.optString("title", "Untitled Media"),
            "uploader" to obj.optString("uploader", "Unknown source"),
            "platform" to obj.optString("platform", "other"),
            "thumbnail" to obj.optString("thumbnail", ""),
            "duration" to obj.optInt("duration", 0),
            "mode" to obj.optString("mode", "video"),
            "presetId" to obj.optString("presetId", "video_480"),
            "qualityLabel" to obj.optString("qualityLabel", "480p"),
            "extension" to obj.optString("extension", "mp4"),
            "filePath" to filePath,
            "fileName" to obj.optString("fileName", ""),
            "fileSizeBytes" to obj.optLong("fileSizeBytes", 0L),
            "createdAt" to obj.optLong("createdAt", System.currentTimeMillis()),
            "completedAt" to obj.optLong("completedAt", System.currentTimeMillis())
          )
        )
      }
      return results
    }
  }

  private fun readArrayLocked(file: File): JSONArray {
    if (!file.exists() || file.length() <= 0L) return JSONArray()
    return try {
      val text = file.readText(Charsets.UTF_8).trim()
      if (text.isEmpty()) JSONArray() else JSONArray(text)
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to parse pending quick downloads JSON, resetting", e)
      JSONArray()
    }
  }

  private fun writeArrayAtomicLocked(context: Context, file: File, arr: JSONArray) {
    val tmp = tempFile(context)
    try {
      tmp.writeText(arr.toString(), Charsets.UTF_8)
      if (!tmp.renameTo(file)) {
        tmp.copyTo(file, overwrite = true)
        tmp.delete()
      }
    } catch (e: Throwable) {
      Log.e(TAG, "Failed to write pending quick downloads atomically", e)
      try {
        if (tmp.exists()) tmp.delete()
      } catch (_: Throwable) {
      }
    }
  }
}
