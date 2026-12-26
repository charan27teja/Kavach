package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.view.View
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** A small picture that needs no map and no internet: the area of a warning and where this phone is. North is up. */
@SuppressLint("ViewConstructor")
class Zone(private val look: Look, private val w: Warning, private val at: Pair<Double, Double>?, private val ink: Int, private val ground: Int) : View(look.c) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val word = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = look.face(800); textSize = px(15); textAlign = Paint.Align.CENTER }
    init { importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO }
    override fun onDraw(g: Canvas) {
        val hgt = height.toFloat(); val wid = width.toFloat(); val pad = px(26)
        // East and north of the middle, in kilometres.
        val e = at?.let { (it.second - w.lng) * 111.32 * cos(w.lat * PI / 180) } ?: 0.0; val n = at?.let { (it.first - w.lat) * 110.57 } ?: 0.0
        // Far away the person stands at the edge of the picture instead of making the area a dot.
        val far = max(1.0, kotlin.math.hypot(e, n) / (w.km * 3.2)); val x = e / far; val y = n / far
        val left = min(-w.km, x); val right = max(w.km, x); val low = min(-w.km, y); val high = max(w.km, y)
        val k = min((wid - 2 * pad) / (right - left), (hgt - 2 * pad) / (high - low)).toFloat()
        val cx = wid / 2 - ((left + right) / 2).toFloat() * k; val cy = hgt / 2 + ((low + high) / 2).toFloat() * k; val r = w.km.toFloat() * k
        p.style = Paint.Style.FILL; p.color = ink; p.alpha = 46; g.drawCircle(cx, cy, r, p); p.alpha = 34; g.drawCircle(cx, cy, r * 0.62f, p)
        p.style = Paint.Style.STROKE; p.strokeWidth = px(3); p.alpha = 255; g.drawCircle(cx, cy, r, p)
        p.strokeWidth = px(1); p.alpha = 90; for (i in 0 until 4) { val a = i * PI / 2; g.drawLine(cx + (cos(a) * r).toFloat(), cy + (sin(a) * r).toFloat(), cx + (cos(a) * (r + px(7))).toFloat(), cy + (sin(a) * (r + px(7))).toFloat(), p) }
        if (at == null) return
        val mx = cx + x.toFloat() * k; val my = cy - y.toFloat() * k
        if (w.edge(at.first, at.second) > 0) { val d = kotlin.math.hypot(mx - cx, my - cy); p.color = look.color(R.color.ink); p.alpha = 150; p.strokeWidth = px(2); p.pathEffect = android.graphics.DashPathEffect(floatArrayOf(px(6), px(5)), 0f); g.drawLine(mx, my, cx + (mx - cx) * r / d, cy + (my - cy) * r / d, p); p.pathEffect = null }
        p.style = Paint.Style.FILL; p.color = ground; p.alpha = 255; g.drawCircle(mx, my, px(12), p); p.color = 0xFF1467D6.toInt(); g.drawCircle(mx, my, px(8.5), p)
        val text = context.getString(R.string.you); val ty = if (my + px(32) > hgt) my - px(17) else my + px(28)
        word.style = Paint.Style.STROKE; word.strokeWidth = px(5); word.color = ground; g.drawText(text, mx, ty, word); word.style = Paint.Style.FILL; word.color = look.color(R.color.ink); g.drawText(text, mx, ty, word)
    }
}
