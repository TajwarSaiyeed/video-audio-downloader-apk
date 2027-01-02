package expo.modules.ytdlpbridge

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowInsets
import android.view.animation.AccelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlin.math.roundToInt

class QuickShareActivity : Activity() {
  private data class QuickPreset(
    val id: String,
    val mode: String,
    val label: String,
    val shortLabel: String,
    val subtitle: String,
    val maxHeight: Int?,
    val formatSelector: String,
    val sortSpec: String,
    val audioFormat: String,
    val audioBitrate: String,
    val recommended: Boolean,
    val approxBytesPerMin: Double
  )

  private data class LoadedMedia(
    val url: String,
    val platform: String,
    val title: String,
    val uploader: String,
    val durationSec: Int,
    val thumbnail: String,
    val formats: List<Map<String, Any>>
  )

  private data class Palette(
    val isDark: Boolean,
    val sheet: Int,
    val surfaceMuted: Int,
    val border: Int,
    val ink: Int,
    val secondary: Int,
    val accent: Int,
    val accentSoft: Int,
    val handle: Int,
    val danger: Int,
    val dangerSoft: Int
  )

  private val activityScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
  private var inspectJob: Job? = null
  private var thumbJob: Job? = null

  private lateinit var palette: Palette
  private lateinit var backdropView: FrameLayout
  private lateinit var sheetContainer: LinearLayout
  private lateinit var bodyContainer: LinearLayout
  private lateinit var platformBadgeView: TextView

  private var cleanedUrl: String = ""
  private var detectedPlatform: String = "other"
  private var loadedMedia: LoadedMedia? = null
  private var selectedMode: String = "video"
  private var selectedPresetId: String = "video_480"
  private var isDismissing: Boolean = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val isDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
      Configuration.UI_MODE_NIGHT_YES
    palette = if (isDark) {
      Palette(
        isDark = true,
        sheet = Color.parseColor("#121816"),
        surfaceMuted = Color.parseColor("#1A231F"),
        border = Color.parseColor("#25332D"),
        ink = Color.parseColor("#F2F7F4"),
        secondary = Color.parseColor("#94A69D"),
        accent = Color.parseColor("#22C55E"),
        accentSoft = Color.parseColor("#153324"),
        handle = Color.parseColor("#35453E"),
        danger = Color.parseColor("#F87171"),
        dangerSoft = Color.parseColor("#311B1B")
      )
    } else {
      Palette(
        isDark = false,
        sheet = Color.parseColor("#FFFFFF"),
        surfaceMuted = Color.parseColor("#F3F6F4"),
        border = Color.parseColor("#E2EAE5"),
        ink = Color.parseColor("#0D1512"),
        secondary = Color.parseColor("#52635B"),
        accent = Color.parseColor("#008E48"),
        accentSoft = Color.parseColor("#E9F6EF"),
        handle = Color.parseColor("#CDD7D2"),
        danger = Color.parseColor("#DC2626"),
        dangerSoft = Color.parseColor("#FEECEC")
      )
    }

    buildShell()
    handleIncomingIntent(intent)
    animateSheetIn()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleIncomingIntent(intent)
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    dismissSheet()
  }

  override fun onDestroy() {
    inspectJob?.cancel()
    thumbJob?.cancel()
    activityScope.cancel()
    super.onDestroy()
  }

  private fun buildShell() {
    backdropView = FrameLayout(this).apply {
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
      setBackgroundColor(Color.TRANSPARENT)
      setOnClickListener { dismissSheet() }
    }

    val sheetBg = GradientDrawable().apply {
      setColor(palette.sheet)
      val r = dp(18).toFloat()
      cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
    }

    sheetContainer = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = sheetBg
      isClickable = true
      isFocusable = true
      setPadding(dp(20), dp(10), dp(20), dp(20))
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
        elevation = dp(12).toFloat()
      }
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.BOTTOM
      )
    }

    // Handle system navigation bar insets safely
    sheetContainer.setOnApplyWindowInsetsListener { view, insets ->
      val bottomInset = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).bottom
      } else {
        @Suppress("DEPRECATION")
        insets.systemWindowInsetBottom
      }
      view.setPadding(dp(20), dp(10), dp(20), dp(20) + bottomInset)
      insets
    }

    // Drag handle
    val handle = View(this).apply {
      background = roundedRect(palette.handle, dp(2))
      layoutParams = LinearLayout.LayoutParams(dp(36), dp(4)).apply {
        gravity = Gravity.CENTER_HORIZONTAL
        bottomMargin = dp(14)
      }
    }
    sheetContainer.addView(handle)

    // Header row: VidSave + platform badge + Open app + Close
    val headerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(16)
      }
    }

    val brandTitle = TextView(this).apply {
      text = "VidSave"
      setTextColor(palette.ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    }
    headerRow.addView(brandTitle)

    platformBadgeView = TextView(this).apply {
      text = ""
      setTextColor(palette.accent)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      background = roundedRect(palette.accentSoft, dp(6))
      setPadding(dp(8), dp(3), dp(8), dp(3))
      visibility = View.GONE
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        marginStart = dp(8)
      }
    }
    headerRow.addView(platformBadgeView)

    val spacer = View(this).apply {
      layoutParams = LinearLayout.LayoutParams(0, 1, 1f)
    }
    headerRow.addView(spacer)

    val openAppBtn = TextView(this).apply {
      text = "Open app"
      setTextColor(palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
      setPadding(dp(10), dp(6), dp(10), dp(6))
      setOnClickListener { openFullApp() }
    }
    headerRow.addView(openAppBtn)

    val closeBtn = TextView(this).apply {
      text = "\u2715"
      setTextColor(palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      gravity = Gravity.CENTER
      background = roundedRect(palette.surfaceMuted, dp(16))
      layoutParams = LinearLayout.LayoutParams(dp(32), dp(32)).apply {
        marginStart = dp(4)
      }
      setOnClickListener { dismissSheet() }
    }
    headerRow.addView(closeBtn)

    sheetContainer.addView(headerRow)

    bodyContainer = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }
    sheetContainer.addView(bodyContainer)

    backdropView.addView(sheetContainer)
    setContentView(backdropView)
  }

  private fun animateSheetIn() {
    sheetContainer.post {
      val startY = sheetContainer.height.toFloat().coerceAtLeast(dp(320).toFloat())
      sheetContainer.translationY = startY
      sheetContainer.animate()
        .translationY(0f)
        .setDuration(240L)
        .setInterpolator(DecelerateInterpolator())
        .start()
    }
  }

  private fun dismissSheet() {
    if (isDismissing) return
    isDismissing = true
    val targetY = sheetContainer.height.toFloat().coerceAtLeast(dp(320).toFloat())
    sheetContainer.animate()
      .translationY(targetY)
      .setDuration(190L)
      .setInterpolator(AccelerateInterpolator())
      .withEndAction {
        finish()
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
      }
      .start()
  }

  private fun handleIncomingIntent(intent: Intent?) {
    val rawShared = intent?.getStringExtra(Intent.EXTRA_TEXT)
      ?: intent?.getStringExtra(YtDlpBridgeModule.EXTRA_SHARED_URL)
      ?: ""

    if (rawShared.isBlank()) {
      Toast.makeText(this, "No link found to download", Toast.LENGTH_SHORT).show()
      finish()
      return
    }

    val normalized = RustMediaCore.normalizeUrl(rawShared)
    val isValid = normalized.optBoolean("valid", false)
    val url = normalized.optString("cleanedUrl", rawShared.trim()).trim()
    if (!isValid || url.isBlank()) {
      renderErrorState("Could not find a supported media link in the shared text.", allowFallback = false)
      return
    }

    cleanedUrl = url
    detectedPlatform = normalized.optString("platform", "other")
    platformBadgeView.text = platformLabel(detectedPlatform)
    platformBadgeView.visibility = View.VISIBLE

    startInspect(url)
  }

  private fun startInspect(url: String) {
    inspectJob?.cancel()
    thumbJob?.cancel()
    loadedMedia = null
    renderLoadingState(url)

    inspectJob = activityScope.launch {
      try {
        val rawInfo = withContext(Dispatchers.IO) {
          MediaEngineHelper.inspectUrl(applicationContext, url)
        }

        val title = (rawInfo["title"] as? String).orEmpty().ifBlank { "Untitled Media" }
        val uploader = (rawInfo["uploader"] as? String).orEmpty().ifBlank { platformLabel(detectedPlatform) }
        val durationSec = ((rawInfo["duration"] as? Number)?.toInt() ?: 0).coerceAtLeast(0)
        val thumbnail = (rawInfo["thumbnail"] as? String).orEmpty()
        val webpageUrl = (rawInfo["webpageUrl"] as? String).orEmpty().ifBlank { url }
        @Suppress("UNCHECKED_CAST")
        val formats = (rawInfo["formats"] as? List<Map<String, Any>>) ?: emptyList()

        loadedMedia = LoadedMedia(
          url = webpageUrl,
          platform = detectedPlatform,
          title = title,
          uploader = uploader,
          durationSec = durationSec,
          thumbnail = thumbnail,
          formats = formats
        )

        selectedMode = "video"
        selectedPresetId = "video_480"
        renderLoadedState()
      } catch (e: Throwable) {
        val msg = extractFriendlyError(e)
        renderErrorState(msg, allowFallback = true)
      }
    }
  }

  private fun renderLoadingState(url: String) {
    bodyContainer.removeAllViews()

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      background = roundedRect(palette.surfaceMuted, dp(14))
      setPadding(dp(20), dp(28), dp(20), dp(28))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(8)
      }
    }

    val spinner = ProgressBar(this).apply {
      isIndeterminate = true
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
        indeterminateTintList = android.content.res.ColorStateList.valueOf(palette.accent)
      }
      layoutParams = LinearLayout.LayoutParams(dp(32), dp(32)).apply {
        bottomMargin = dp(12)
      }
    }
    card.addView(spinner)

    val label = TextView(this).apply {
      text = "Inspecting formats..."
      setTextColor(palette.ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      gravity = Gravity.CENTER
    }
    card.addView(label)

    val urlPreview = TextView(this).apply {
      text = url
      setTextColor(palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.MIDDLE
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(6)
      }
    }
    card.addView(urlPreview)

    bodyContainer.addView(card)
  }

  private fun renderLoadedState() {
    val media = loadedMedia ?: return
    bodyContainer.removeAllViews()

    // Media header card
    val mediaRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      background = roundedRect(palette.surfaceMuted, dp(12))
      setPadding(dp(10), dp(10), dp(12), dp(10))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(16)
      }
    }

    val thumbView = ImageView(this).apply {
      scaleType = ImageView.ScaleType.CENTER_CROP
      background = roundedRect(palette.border, dp(8))
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
        outlineProvider = object : ViewOutlineProvider() {
          override fun getOutline(view: View, outline: Outline) {
            outline.setRoundRect(0, 0, view.width, view.height, dp(8).toFloat())
          }
        }
        clipToOutline = true
      }
      layoutParams = LinearLayout.LayoutParams(dp(96), dp(56))
    }
    mediaRow.addView(thumbView)
    if (media.thumbnail.isNotBlank()) {
      loadThumbnailAsync(media.thumbnail, thumbView)
    }

    val metaCol = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        0,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        1f
      ).apply {
        marginStart = dp(12)
      }
    }

    val titleView = TextView(this).apply {
      text = media.title
      setTextColor(palette.ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      maxLines = 2
      ellipsize = TextUtils.TruncateAt.END
      setLineSpacing(dp(2).toFloat(), 1f)
    }
    metaCol.addView(titleView)

    val subtitleText = buildString {
      append(media.uploader)
      if (media.durationSec > 0) {
        append(" \u00B7 ")
        append(formatDuration(media.durationSec))
      }
    }
    val subtitleView = TextView(this).apply {
      text = subtitleText
      setTextColor(palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(4)
      }
    }
    metaCol.addView(subtitleView)
    mediaRow.addView(metaCol)
    bodyContainer.addView(mediaRow)

    // Segmented mode toggle: Video MP4 | Audio only
    val toggleWrap = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      background = roundedRect(palette.surfaceMuted, dp(10))
      setPadding(dp(4), dp(4), dp(4), dp(4))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(14)
      }
    }

    toggleWrap.addView(buildModeTab("Video MP4", "video"))
    toggleWrap.addView(buildModeTab("Audio only", "audio"))
    bodyContainer.addView(toggleWrap)

    // Preset list (capped height inside ScrollView for small screens)
    val presets = PRESETS.filter { it.mode == selectedMode }
    val scrollView = ScrollView(this).apply {
      isVerticalScrollBarEnabled = false
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(16)
      }
    }
    val listCol = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    presets.forEachIndexed { index, preset ->
      val row = buildPresetRow(media, preset)
      if (index > 0) {
        (row.layoutParams as LinearLayout.LayoutParams).topMargin = dp(8)
      }
      listCol.addView(row)
    }
    scrollView.addView(listCol)
    bodyContainer.addView(scrollView)

    // Primary Download offline button
    val downloadBtn = TextView(this).apply {
      text = "Download offline"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      gravity = Gravity.CENTER
      background = roundedRect(palette.accent, dp(12))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        dp(48)
      )
      setOnClickListener {
        val chosen = PRESETS.firstOrNull { it.id == selectedPresetId } ?: PRESETS[1]
        enqueueBackgroundDownload(media, chosen)
      }
    }
    bodyContainer.addView(downloadBtn)
  }

  private fun buildModeTab(label: String, mode: String): TextView {
    val active = selectedMode == mode
    return TextView(this).apply {
      text = label
      gravity = Gravity.CENTER
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.create("sans-serif-medium", if (active) Typeface.BOLD else Typeface.NORMAL)
      setTextColor(if (active) palette.ink else palette.secondary)
      background = if (active) roundedRectWithStroke(palette.sheet, palette.border, dp(8), dp(1)) else null
      setPadding(dp(8), dp(9), dp(8), dp(9))
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
      setOnClickListener {
        if (selectedMode != mode) {
          selectedMode = mode
          selectedPresetId = if (mode == "video") "video_480" else "audio_mp3_128"
          renderLoadedState()
        }
      }
    }
  }

  private fun buildPresetRow(media: LoadedMedia, preset: QuickPreset): View {
    val selected = selectedPresetId == preset.id
    val estimatedSize = estimateSizeLabel(media, preset)

    val row = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      background = roundedRectWithStroke(
        fill = if (selected) palette.accentSoft else palette.sheet,
        stroke = if (selected) palette.accent else palette.border,
        radiusPx = dp(12),
        strokePx = dp(1)
      )
      setPadding(dp(12), dp(11), dp(14), dp(11))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
      setOnClickListener {
        if (selectedPresetId != preset.id) {
          selectedPresetId = preset.id
          renderLoadedState()
        }
      }
    }

    // Radio dot indicator
    val radioOuter = FrameLayout(this).apply {
      background = roundedRectWithStroke(
        fill = Color.TRANSPARENT,
        stroke = if (selected) palette.accent else palette.secondary,
        radiusPx = dp(10),
        strokePx = dp(2)
      )
      layoutParams = LinearLayout.LayoutParams(dp(18), dp(18))
    }
    if (selected) {
      val innerDot = View(this).apply {
        background = roundedRect(palette.accent, dp(6))
        layoutParams = FrameLayout.LayoutParams(dp(8), dp(8), Gravity.CENTER)
      }
      radioOuter.addView(innerDot)
    }
    row.addView(radioOuter)

    // Title + subtitle column
    val textCol = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        0,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        1f
      ).apply {
        marginStart = dp(12)
        marginEnd = dp(8)
      }
    }

    val titleLine = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    val titleText = TextView(this).apply {
      text = preset.label
      setTextColor(palette.ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    }
    titleLine.addView(titleText)

    if (preset.recommended) {
      val pill = TextView(this).apply {
        text = "Offline pick"
        setTextColor(palette.accent)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f)
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        background = roundedRect(if (selected) palette.sheet else palette.accentSoft, dp(5))
        setPadding(dp(6), dp(2), dp(6), dp(2))
        layoutParams = LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.WRAP_CONTENT,
          ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
          marginStart = dp(8)
        }
      }
      titleLine.addView(pill)
    }
    textCol.addView(titleLine)

    val subtitleText = TextView(this).apply {
      text = preset.subtitle
      setTextColor(palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(2)
      }
    }
    textCol.addView(subtitleText)
    row.addView(textCol)

    // Right-aligned estimated size
    val sizeText = TextView(this).apply {
      text = estimatedSize
      setTextColor(if (selected) palette.accent else palette.secondary)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
        fontFeatureSettings = "tnum"
      }
    }
    row.addView(sizeText)

    return row
  }

  private fun renderErrorState(message: String, allowFallback: Boolean) {
    bodyContainer.removeAllViews()

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = roundedRect(palette.dangerSoft, dp(12))
      setPadding(dp(16), dp(14), dp(16), dp(14))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(16)
      }
    }

    val title = TextView(this).apply {
      text = "Could not inspect media"
      setTextColor(palette.danger)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
    }
    card.addView(title)

    val body = TextView(this).apply {
      text = message
      setTextColor(palette.ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(4)
      }
    }
    card.addView(body)
    bodyContainer.addView(card)

    val btnRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    if (allowFallback && cleanedUrl.isNotBlank()) {
      val retryBtn = TextView(this).apply {
        text = "Retry"
        setTextColor(palette.ink)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        gravity = Gravity.CENTER
        background = roundedRectWithStroke(palette.surfaceMuted, palette.border, dp(12), dp(1))
        layoutParams = LinearLayout.LayoutParams(0, dp(46), 1f).apply {
          marginEnd = dp(8)
        }
        setOnClickListener { startInspect(cleanedUrl) }
      }
      btnRow.addView(retryBtn)

      val fallbackBtn = TextView(this).apply {
        text = "Download 480p anyway"
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        gravity = Gravity.CENTER
        background = roundedRect(palette.accent, dp(12))
        layoutParams = LinearLayout.LayoutParams(0, dp(46), 1.6f)
        setOnClickListener {
          val fallbackMedia = LoadedMedia(
            url = cleanedUrl,
            platform = detectedPlatform,
            title = "${platformLabel(detectedPlatform)} Media",
            uploader = platformLabel(detectedPlatform),
            durationSec = 0,
            thumbnail = "",
            formats = emptyList()
          )
          val preset480 = PRESETS.first { it.id == "video_480" }
          enqueueBackgroundDownload(fallbackMedia, preset480)
        }
      }
      btnRow.addView(fallbackBtn)
    } else {
      val closeBtn = TextView(this).apply {
        text = "Close"
        setTextColor(palette.ink)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        gravity = Gravity.CENTER
        background = roundedRectWithStroke(palette.surfaceMuted, palette.border, dp(12), dp(1))
        layoutParams = LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          dp(46)
        )
        setOnClickListener { dismissSheet() }
      }
      btnRow.addView(closeBtn)
    }

    bodyContainer.addView(btnRow)
  }

  private fun enqueueBackgroundDownload(media: LoadedMedia, preset: QuickPreset) {
    val serviceIntent = Intent(this, QuickDownloadService::class.java).apply {
      putExtra(QuickDownloadService.EXTRA_URL, media.url)
      putExtra(QuickDownloadService.EXTRA_TITLE, media.title)
      putExtra(QuickDownloadService.EXTRA_UPLOADER, media.uploader)
      putExtra(QuickDownloadService.EXTRA_PLATFORM, media.platform)
      putExtra(QuickDownloadService.EXTRA_THUMBNAIL, media.thumbnail)
      putExtra(QuickDownloadService.EXTRA_DURATION, media.durationSec)
      putExtra(QuickDownloadService.EXTRA_PRESET_ID, preset.id)
      putExtra(QuickDownloadService.EXTRA_MODE, preset.mode)
      putExtra(QuickDownloadService.EXTRA_QUALITY_LABEL, preset.shortLabel)
      putExtra(QuickDownloadService.EXTRA_FORMAT_SELECTOR, preset.formatSelector)
      putExtra(QuickDownloadService.EXTRA_SORT_SPEC, preset.sortSpec)
      putExtra(QuickDownloadService.EXTRA_AUDIO_FORMAT, preset.audioFormat)
      putExtra(QuickDownloadService.EXTRA_AUDIO_BITRATE, preset.audioBitrate)
    }

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        startForegroundService(serviceIntent)
      } else {
        startService(serviceIntent)
      }
      Toast.makeText(
        this,
        "Downloading in background \u00B7 Auto-saves to Gallery",
        Toast.LENGTH_SHORT
      ).show()
      dismissSheet()
    } catch (e: Throwable) {
      renderErrorState(extractFriendlyError(e), allowFallback = false)
    }
  }

  private fun openFullApp() {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      if (cleanedUrl.isNotBlank()) {
        launch.putExtra(YtDlpBridgeModule.EXTRA_SHARED_URL, cleanedUrl)
      }
      startActivity(launch)
    }
    dismissSheet()
  }

  private fun loadThumbnailAsync(urlStr: String, target: ImageView) {
    thumbJob?.cancel()
    thumbJob = activityScope.launch {
      val bitmap: Bitmap? = withContext(Dispatchers.IO) {
        var conn: HttpURLConnection? = null
        try {
          conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 6000
            readTimeout = 8000
            instanceFollowRedirects = true
          }
          conn.inputStream.use { stream ->
            BitmapFactory.decodeStream(stream)
          }
        } catch (_: Throwable) {
          null
        } finally {
          conn?.disconnect()
        }
      }
      if (bitmap != null) {
        target.setImageBitmap(bitmap)
      }
    }
  }

  private fun estimateSizeLabel(media: LoadedMedia, preset: QuickPreset): String {
    val durationMinutes = (media.durationSec.takeIf { it > 0 } ?: 60) / 60.0
    val safeMinutes = durationMinutes.coerceAtLeast(0.25)

    val audioSizes = media.formats
      .filter {
        (it["vcodec"] as? String) == "none" &&
          (it["acodec"] as? String) != "none" &&
          ((it["filesize"] as? Number)?.toLong() ?: 0L) > 0L
      }
      .map { (it["filesize"] as Number).toLong() }

    val baseAudioBytes = audioSizes.minOrNull() ?: (safeMinutes * 980_000.0).roundToInt().toLong()

    val estimatedBytes: Long = if (preset.mode == "audio") {
      val raw = if (audioSizes.isNotEmpty() && preset.id != "audio_mp3_320") {
        baseAudioBytes
      } else {
        (safeMinutes * preset.approxBytesPerMin).roundToInt().toLong()
      }
      raw.coerceAtLeast(180_000L)
    } else {
      val maxH = preset.maxHeight ?: 480
      val bestMatch = media.formats
        .filter {
          val h = (it["height"] as? Number)?.toInt() ?: 0
          val vc = (it["vcodec"] as? String).orEmpty()
          h in 1..maxH && vc != "none"
        }
        .maxByOrNull { fmt ->
          val h = (fmt["height"] as? Number)?.toInt() ?: 0
          val vc = (fmt["vcodec"] as? String).orEmpty()
          h * 10 + if (vc.startsWith("avc")) 5 else 0
        }

      if (bestMatch != null) {
        val fs = (bestMatch["filesize"] as? Number)?.toLong() ?: 0L
        val tbr = (bestMatch["tbr"] as? Number)?.toDouble() ?: 0.0
        val ac = (bestMatch["acodec"] as? String).orEmpty()
        when {
          fs > 0L -> fs + if (ac == "none") baseAudioBytes else 0L
          tbr > 0.0 && media.durationSec > 0 -> (((tbr * 1000.0) / 8.0) * media.durationSec).roundToInt().toLong()
          else -> (safeMinutes * preset.approxBytesPerMin).roundToInt().toLong()
        }
      } else {
        (safeMinutes * preset.approxBytesPerMin).roundToInt().toLong()
      }
    }

    return "~${formatBytes(estimatedBytes)}"
  }

  private fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val units = arrayOf("B", "KB", "MB", "GB")
    var idx = 0
    var value = bytes.toDouble()
    while (value >= 1024.0 && idx < units.lastIndex) {
      value /= 1024.0
      idx++
    }
    return if (idx >= 2) {
      String.format(Locale.US, "%.1f %s", value, units[idx])
    } else {
      String.format(Locale.US, "%.0f %s", value, units[idx])
    }
  }

  private fun formatDuration(totalSeconds: Int): String {
    val hours = totalSeconds / 3600
    val mins = (totalSeconds % 3600) / 60
    val secs = totalSeconds % 60
    return if (hours > 0) {
      String.format(Locale.US, "%d:%02d:%02d", hours, mins, secs)
    } else {
      String.format(Locale.US, "%d:%02d", mins, secs)
    }
  }

  private fun platformLabel(platform: String): String {
    return when (platform) {
      "youtube" -> "YouTube"
      "instagram" -> "Instagram"
      "tiktok" -> "TikTok"
      "facebook" -> "Facebook"
      "x" -> "X"
      "vimeo" -> "Vimeo"
      "reddit" -> "Reddit"
      "soundcloud" -> "SoundCloud"
      "pinterest" -> "Pinterest"
      else -> "Web"
    }
  }

  private fun extractFriendlyError(err: Throwable): String {
    return MediaEngineHelper.toUserFriendlyError(
      err,
      "Could not fetch media info. Retry or download 480p directly."
    )
  }

  private fun roundedRect(color: Int, radiusPx: Int): GradientDrawable {
    return GradientDrawable().apply {
      setColor(color)
      cornerRadius = radiusPx.toFloat()
    }
  }

  private fun roundedRectWithStroke(fill: Int, stroke: Int, radiusPx: Int, strokePx: Int): GradientDrawable {
    return GradientDrawable().apply {
      setColor(fill)
      cornerRadius = radiusPx.toFloat()
      setStroke(strokePx, stroke)
    }
  }

  private fun dp(value: Int): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics
    ).roundToInt()
  }

  companion object {
    private val PRESETS = listOf(
      QuickPreset(
        id = "video_360",
        mode = "video",
        label = "360p Saver",
        shortLabel = "360p",
        subtitle = "Smallest offline MP4",
        maxHeight = 360,
        formatSelector = "bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=360][ext=mp4]+ba[ext=m4a]/bv*[height<=360]+ba/b[height<=360]/bv*+ba/b/ba",
        sortSpec = "res:360,vcodec:h264,acodec:aac,ext:mp4:m4a",
        audioFormat = "m4a",
        audioBitrate = "128K",
        recommended = false,
        approxBytesPerMin = 4_200_000.0
      ),
      QuickPreset(
        id = "video_480",
        mode = "video",
        label = "480p Compact",
        shortLabel = "480p",
        subtitle = "Best size & clarity for phone",
        maxHeight = 480,
        formatSelector = "bv*[height<=480][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=480][ext=mp4]+ba[ext=m4a]/bv*[height<=480]+ba/b[height<=480]/bv*+ba/b/ba",
        sortSpec = "res:480,vcodec:h264,acodec:aac,ext:mp4:m4a",
        audioFormat = "m4a",
        audioBitrate = "128K",
        recommended = true,
        approxBytesPerMin = 7_500_000.0
      ),
      QuickPreset(
        id = "video_720",
        mode = "video",
        label = "720p HD",
        shortLabel = "720p",
        subtitle = "Crisp HD H.264 MP4",
        maxHeight = 720,
        formatSelector = "bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720]/bv*+ba/b/ba",
        sortSpec = "res:720,vcodec:h264,acodec:aac,ext:mp4:m4a",
        audioFormat = "m4a",
        audioBitrate = "128K",
        recommended = false,
        approxBytesPerMin = 14_500_000.0
      ),
      QuickPreset(
        id = "video_1080",
        mode = "video",
        label = "1080p Full HD",
        shortLabel = "1080p",
        subtitle = "Maximum clarity MP4",
        maxHeight = 1080,
        formatSelector = "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b/ba",
        sortSpec = "res:1080,vcodec:h264,acodec:aac,ext:mp4:m4a",
        audioFormat = "m4a",
        audioBitrate = "192K",
        recommended = false,
        approxBytesPerMin = 26_000_000.0
      ),
      QuickPreset(
        id = "audio_mp3_128",
        mode = "audio",
        label = "MP3 128k",
        shortLabel = "MP3 128k",
        subtitle = "Universal offline audio",
        maxHeight = null,
        formatSelector = "bestaudio[ext=m4a]/bestaudio/ba/b",
        sortSpec = "abr,acodec:aac,ext:m4a",
        audioFormat = "mp3",
        audioBitrate = "128K",
        recommended = true,
        approxBytesPerMin = 980_000.0
      ),
      QuickPreset(
        id = "audio_m4a_128",
        mode = "audio",
        label = "M4A 128k",
        shortLabel = "M4A 128k",
        subtitle = "Fastest extract · native AAC",
        maxHeight = null,
        formatSelector = "bestaudio[ext=m4a]/bestaudio/ba/b",
        sortSpec = "abr,acodec:aac,ext:m4a",
        audioFormat = "m4a",
        audioBitrate = "128K",
        recommended = false,
        approxBytesPerMin = 960_000.0
      ),
      QuickPreset(
        id = "audio_mp3_320",
        mode = "audio",
        label = "MP3 320k",
        shortLabel = "MP3 320k",
        subtitle = "High-bitrate offline audio",
        maxHeight = null,
        formatSelector = "bestaudio/ba/b",
        sortSpec = "abr",
        audioFormat = "mp3",
        audioBitrate = "320K",
        recommended = false,
        approxBytesPerMin = 2_400_000.0
      )
    )
  }
}
