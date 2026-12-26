package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.*
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import kotlin.math.PI
import kotlin.math.sin

/**
 * The one button that matters. It has to be held for a moment, so that a pocket never calls for help. While it is held,
 * water rises inside it. Letting go too early lets the water run out again, and the page says to keep holding.
 */
@SuppressLint("ViewConstructor")
class SosButton(c: Context, private val face: Typeface, private val early: () -> Unit, private val act: (Float, Float) -> Unit) : View(c) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sign = c.getDrawable(R.drawable.i_help)!!.mutate().apply { setTint(Color.WHITE) }
    private val round = Path()
    private val wave = Path()
    private var level = 0f
    private var held = false
    private var fired = false
    private var last = 0L
    private var ticks = 0
    private val still = c.still()
    init { isClickable = true; isFocusable = true; contentDescription = c.getString(R.string.sos_action) }

    override fun onMeasure(w: Int, h: Int) { val s = minOf(MeasureSpec.getSize(w), if (MeasureSpec.getMode(h) == MeasureSpec.UNSPECIFIED) px(264).toInt() else MeasureSpec.getSize(h), px(264).toInt()); setMeasuredDimension(s, s) }
    override fun onDraw(g: Canvas) {
        val now = SystemClock.uptimeMillis()
        val dt = if (last == 0L) 0f else (now - last).coerceAtMost(50) / 1000f
        last = now
        level = (level + if (held) dt / HOLD else -dt / 0.35f).coerceIn(0f, 1f)
        val x = width / 2f; val y = height / 2f; val r = width / 2f
        paint.style = Paint.Style.FILL
        // The ring around it grows with the water, so that a finger over the middle hides nothing.
        paint.color = context.getColor(R.color.alarm); paint.alpha = 28 + (30 * level).toInt(); g.drawCircle(x, y, r, paint)
        val inner = r - px(17) + px(9) * level
        paint.alpha = 255; g.drawCircle(x, y, inner, paint)
        if (level > 0f) {
            round.reset(); round.addCircle(x, y, inner, Path.Direction.CW)
            g.save(); g.clipPath(round)
            for (k in 0..1) {
                val top = y + inner - 2 * inner * level * 1.04f - px(5) * k
                val swing = if (still) 0f else px(7) * (1 - level * 0.4f)
                val shift = now / (if (k == 0) 260f else -340f)
                wave.reset(); wave.moveTo(x - inner, y + inner); wave.lineTo(x - inner, top)
                var i = 0f
                while (i <= 1f) { wave.lineTo(x - inner + 2 * inner * i, top + swing * sin(i * 2.2f * PI.toFloat() + shift)); i += 0.04f }
                wave.lineTo(x + inner + 2, top + swing * sin(2.2f * PI.toFloat() + shift)); wave.lineTo(x + inner + 2, y + inner); wave.close()
                paint.color = if (k == 0) 0xFFE8294C.toInt() else 0x55FF7088; g.drawPath(wave, paint)
            }
            g.restore()
        }
        val s = (r * 0.36f).toInt(); val cy = (y - r * 0.24f).toInt()
        sign.setBounds((x - s).toInt(), cy - s, (x + s).toInt(), cy + s); sign.draw(g)
        paint.color = Color.WHITE; paint.typeface = face; paint.textAlign = Paint.Align.CENTER; paint.textSize = r * 0.4f; paint.letterSpacing = 0.02f
        g.drawText("SOS", x, y + r * 0.53f, paint)
        if (held && level * 4 >= ticks + 1 && level < 1f) { ticks++; performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) }
        if (level >= 1f && held && !fired) { fired = true; held = false; done() } else if (held || level > 0f) postInvalidateOnAnimation() else last = 0
    }
    private fun done() {
        performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS)
        val at = IntArray(2); getLocationInWindow(at); act(at[0] + width / 2f, at[1] + height / 2f)
    }
    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { if (fired) return true; held = true; ticks = 0; last = 0; parent.requestDisallowInterceptTouchEvent(true); performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); if (!still) animate().scaleX(0.97f).scaleY(0.97f).setDuration(120).start() }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { if (held) { held = false; if (!fired) early() }; animate().scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(ease).start() }
        }
        invalidate(); return true
    }
    // A screen reader or a keyboard cannot hold it. There a double tap or Enter is deliberate enough.
    override fun performClick(): Boolean { super.performClick(); if (!fired) { fired = true; done() }; return true }
    override fun onInitializeAccessibilityNodeInfo(i: AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(i); i.className = Button::class.java.name }
    override fun performAccessibilityAction(a: Int, b: Bundle?) = if (a == AccessibilityNodeInfo.ACTION_CLICK) performClick() else super.performAccessibilityAction(a, b)
    companion object { const val HOLD = 0.9f }
}
