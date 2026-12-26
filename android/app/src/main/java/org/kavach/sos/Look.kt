package org.kavach.sos

import android.animation.TimeInterpolator
import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.view.animation.PathInterpolator
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Locale

const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
/** Fast in, long settle. The one curve of the app. */
val ease: TimeInterpolator = PathInterpolator(0.16f, 1f, 0.3f, 1f)

/** The app in the language that was chosen in it, whatever the phone speaks. It is light like the residents' page, unless the dark screen was chosen. */
fun Context.spoken(): Context {
    val own = getSharedPreferences("kavach", Context.MODE_PRIVATE)
    return createConfigurationContext(Configuration(resources.configuration).apply {
        own.getString("lang", null)?.let { setLocale(Locale.forLanguageTag(it)) }
        uiMode = uiMode and Configuration.UI_MODE_NIGHT_MASK.inv() or if (own.getBoolean("dark", false)) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
    })
}
/** Tells the phone as well, so that the picture at the start and the page have the same colours. */
fun Context.shade() { if (android.os.Build.VERSION.SDK_INT >= 31) getSystemService(android.app.UiModeManager::class.java).setApplicationNightMode(if (getSharedPreferences("kavach", Context.MODE_PRIVATE).getBoolean("dark", false)) android.app.UiModeManager.MODE_NIGHT_YES else android.app.UiModeManager.MODE_NIGHT_NO) }
fun Context.dp(n: Number) = (n.toFloat() * resources.displayMetrics.density).toInt()
fun View.px(n: Number) = n.toFloat() * resources.displayMetrics.density
/** "Remove animations" in the phone's settings. */
fun Context.still() = Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

/** A sheet that lies over the lower edge of what is above it and takes all the room that is left. */
@android.annotation.SuppressLint("ViewConstructor")
class Overlap(c: Context, private val top: View, private val sheet: View, private val over: Int) : ViewGroup(c) {
    init { addView(top); addView(sheet) }
    override fun onMeasure(w: Int, h: Int) {
        val width = MeasureSpec.getSize(w); val height = MeasureSpec.getSize(h); val across = MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY)
        top.measure(across, MeasureSpec.makeMeasureSpec(height, MeasureSpec.AT_MOST))
        sheet.measure(across, MeasureSpec.makeMeasureSpec(maxOf(0, height - top.measuredHeight + over), MeasureSpec.EXACTLY)); setMeasuredDimension(width, height)
    }
    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) { top.layout(0, 0, r - l, top.measuredHeight); val y = top.measuredHeight - over; sheet.layout(0, y, r - l, y + sheet.measuredHeight) }
}

/** Type, shapes and parts that every page shares. */
class Look(val c: Context) {
    private val latin = c.resources.configuration.locales[0].language == "en"
    private val faces = HashMap<Int, Typeface>()
    fun face(weight: Int) = faces.getOrPut(weight) { runCatching { Typeface.Builder(c.assets, "archivo.ttf").setFontVariationSettings("'wght' $weight").build() }.getOrNull() ?: Typeface.create("sans-serif", if (weight > 600) Typeface.BOLD else Typeface.NORMAL) }
    fun color(id: Int) = c.getColor(id)
    fun dp(n: Number) = c.dp(n)

    /** The type scale: 30 title, 24 question, 18 strong, 16 text, 14 small. Hindi and Telugu letters are taller and get more room. */
    fun words(s: CharSequence, size: Number, weight: Int = 500, tint: Int = R.color.ink, centre: Boolean = false) = TextView(c).apply {
        text = s; textSize = size.toFloat(); typeface = face(weight); setTextColor(color(tint)); setLineSpacing(0f, if (latin) 1.12f else 1.05f); includeFontPadding = !latin
        if (latin && size.toFloat() >= 22) letterSpacing = -0.015f
        if (centre) gravity = Gravity.CENTER
    }
    fun words(id: Int, size: Number, weight: Int = 500, tint: Int = R.color.ink, centre: Boolean = false) = words(c.getString(id), size, weight, tint, centre)
    fun icon(id: Int, size: Int, tint: Int?) = ImageView(c).apply { setImageResource(id); tint?.let { setColorFilter(color(it)) }; layoutParams = LinearLayout.LayoutParams(dp(size), dp(size)); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
    fun shape(fill: Int?, radius: Number, line: Int? = null, width: Number = 1.5) = GradientDrawable().apply { setColor(fill?.let(::color) ?: 0); cornerRadius = dp(radius).toFloat(); line?.let { setStroke(dp(width), color(it)) } }
    fun press(v: View, fill: Int?, radius: Number, line: Int? = null, width: Number = 1.5, act: () -> Unit) = v.apply {
        background = RippleDrawable(ColorStateList.valueOf(color(R.color.press)), shape(fill, radius, line, width), shape(R.color.ink, radius))
        isClickable = true; isFocusable = true; setOnClickListener { act() }
        accessibilityDelegate = object : View.AccessibilityDelegate() { override fun onInitializeAccessibilityNodeInfo(h: View, i: AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(h, i); i.className = Button::class.java.name } }
    }
    fun column(gap: Int = 0, build: LinearLayout.() -> Unit) = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; spaced(gap); build() }
    fun row(gap: Int = 0, build: LinearLayout.() -> Unit) = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; isBaselineAligned = false; spaced(gap); build() }
    private fun LinearLayout.spaced(gap: Int) { if (gap > 0) { dividerDrawable = GradientDrawable().apply { setSize(dp(gap), dp(gap)); setColor(0) }; showDividers = LinearLayout.SHOW_DIVIDER_MIDDLE } }
    fun fill(weight: Float = 0f, height: Int = WRAP) = LinearLayout.LayoutParams(if (weight > 0) 0 else MATCH, height, weight)
    fun spring() = View(c) to LinearLayout.LayoutParams(1, 0, 1f)
    fun LinearLayout.push() = spring().let { (v, p) -> addView(v, p) }
    fun scroll(gap: Int, side: Int = 20, build: LinearLayout.() -> Unit) = ScrollView(c).apply { isFillViewport = true; isVerticalScrollBarEnabled = false; overScrollMode = View.OVER_SCROLL_NEVER; isVerticalFadingEdgeEnabled = true; setFadingEdgeLength(dp(28)); addView(column(gap, build).apply { setPadding(dp(side), dp(12), dp(side), dp(20)) }) }

    enum class Kind { MAIN, SOFT, LINE, SAFE, ALARM }
    fun button(text: String, sign: Int?, kind: Kind, height: Int = 58, act: () -> Unit): LinearLayout {
        val tint = when (kind) { Kind.MAIN, Kind.ALARM -> R.color.on; Kind.SOFT -> R.color.brand; Kind.LINE -> R.color.ink; Kind.SAFE -> R.color.teal }
        return row(10) {
            gravity = Gravity.CENTER; minimumHeight = dp(height); setPadding(dp(12), dp(8), dp(12), dp(8))
            press(this, when (kind) { Kind.MAIN -> R.color.action; Kind.ALARM -> R.color.alarm; Kind.SOFT -> R.color.pale; else -> R.color.ground }, 16, when (kind) { Kind.LINE -> R.color.line; Kind.SAFE -> R.color.teal; else -> null }, act = act)
            sign?.let { addView(icon(it, 24, tint)) }; addView(words(text, 17, 700, tint, true), LinearLayout.LayoutParams(WRAP, WRAP)); contentDescription = text
        }
    }
}
