package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.*
import android.os.Build
import android.view.Choreographer
import android.view.MotionEvent
import android.view.View

import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin

/**
 * The opening, the same as on the desk: the flag rises out of the water and unfurls, the name follows, and one wave carries the
 * screen away while the logo goes to its place at the top. A touch skips it. Sizes are in dp, times in seconds.
 */
@SuppressLint("ViewConstructor")
class Opening(c: Context, private val look: Look, private val page: () -> Look, private val goal: () -> View?, private val ready: () -> Boolean, private val part: (Float) -> Unit, private val done: () -> Unit) : View(c), Choreographer.FrameCallback {
    private val density = resources.displayMetrics.density
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val path = Path()
    private val from = RectF(); private val to = RectF(); private val cut = Rect()
    private val verts = FloatArray((N + 1) * 4); private val shade = IntArray((N + 1) * 2)
    private var dark: Bitmap? = null; private var pale: Bitmap? = null; private var own: Bitmap? = null
    private var ground: Shader? = null
    private var last = 0L
    private var t = 0f
    private var left = -1f
    private var hidden: View? = null
    private var over = false
    /** Until the wave has passed the top, the phone's own bars belong to the opening. */
    val covers get() = !over && left < LEAVE * 0.75f

    override fun onAttachedToWindow() { super.onAttachedToWindow(); Choreographer.getInstance().postFrameCallback(this) }
    override fun onDetachedFromWindow() { over = true; Choreographer.getInstance().removeFrameCallback(this); super.onDetachedFromWindow() }
    /** A slow picture slows it down and never skips a part, so that a busy start still shows all of it. */
    override fun doFrame(now: Long) {
        if (over) return
        if (last != 0L && width > 0) { val dt = ((now - last) / 1e9f).coerceIn(0f, 0.034f) * SPEED; t += dt; if (left >= 0) left += dt else if (t >= READY && (ready() || t >= LONGEST)) left = 0f }
        last = now
        if (left >= 0) part((left / LEAVE).coerceAtMost(1f))
        // The page can change under the opening, for example when the desk does not answer. The logo of the old one comes back.
        goal().let { if (it !== hidden) { hidden?.alpha = 1f; hidden = it }; it?.alpha = 0f }
        if (left >= LEAVE) { over = true; hidden?.alpha = 1f; goal()?.alpha = 1f; done(); return }
        invalidate(); Choreographer.getInstance().postFrameCallback(this)
    }
    @SuppressLint("ClickableViewAccessibility") // the pages under it are what a screen reader reads
    override fun onTouchEvent(e: MotionEvent): Boolean { if (e.actionMasked == MotionEvent.ACTION_DOWN) { if (left < 0) { left = 0f; t = maxOf(t, READY) } else left = LEAVE }; return true }

    private fun clamp(v: Float, a: Float = 0f, b: Float = 1f) = v.coerceIn(a, b)
    private fun between(v: Float, a: Float, b: Float) = clamp((v - a) / (b - a))
    private fun mix(a: Float, b: Float, k: Float) = a + (b - a) * k
    private fun out(k: Float) = 1 - (1 - k).pow(4)
    private fun inOut(k: Float) = if (k < 0.5f) 8 * k.pow(4) else 1 - (-2 * k + 2).pow(4) / 2
    /** Comes to rest after going a little too far, the way cloth does when the wind catches it. */
    private fun settle(k: Float) = if (k >= 1) 1f else 1 - exp(-6.4f * k) * cos(8.2f * k)

    private fun sheet(l: Look, wide: Float, white: Boolean) = Bitmap.createBitmap((wide * density).toInt().coerceAtLeast(1), (wide * HIGH / WIDE * density).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888).also { b ->
        l.c.getDrawable(R.drawable.wordmark)!!.mutate().apply { if (white) setTint(Color.WHITE); setBounds(0, 0, b.width, b.height) }.draw(Canvas(b)); b.prepareToDraw() }

    /** The flag as cloth: it rides on a running wave, still at the pole and widest at the free end. */
    private fun flag(g: Canvas, b: Bitmap, x: Float, y: Float, s: Float, wind: Float, open: Float) {
        val cell = b.width / WIDE
        for (n in 0..N) {
            val f = n / N.toFloat(); val reach = clamp(f * 1.15f - 0.06f).pow(1.25f); val slope = cos(f * 6.6f - t * 5.4f) * reach * clamp(wind / 16)
            val dy = (sin(f * 6.6f - t * 5.4f) + 0.35f * sin(f * 11.5f - t * 8.3f)) * reach * wind * s / (300f / WIDE); val vx = x + f * MARK * s * open
            verts[n * 2] = vx; verts[n * 2 + 1] = y + dy; verts[(N + 1 + n) * 2] = vx; verts[(N + 1 + n) * 2 + 1] = y + HIGH * s + dy
            val v = (255 * (1 - 0.3f * clamp(-slope))).toInt(); shade[n] = Color.rgb(v, v, v); shade[N + 1 + n] = shade[n]
        }
        // The mesh always takes a whole picture, so the flag has its own.
        val own = flags.getOrPut(b) { Bitmap.createBitmap(b, 0, 0, (MARK * cell).toInt().coerceIn(1, b.width), b.height) }
        g.drawBitmapMesh(own, N, 1, verts, 0, if (Build.VERSION.SDK_INT >= 29) shade else null, 0, paint)
    }
    private val flags = HashMap<Bitmap, Bitmap>()
    private fun name(g: Canvas, b: Bitmap, x: Float, y: Float, s: Float) {
        val cell = b.width / WIDE
        g.save(); g.clipRect(x + 409 * s, y, x + 1380 * s, y + 305 * s)
        for (n in 0 until LETTERS.size - 1) {
            val k = out(between(t, 0.95f + n * 0.07f, 1.6f + n * 0.07f)); if (k <= 0) continue
            cut.set((LETTERS[n] * cell).toInt(), 0, (LETTERS[n + 1] * cell).toInt().coerceAtMost(b.width), b.height)
            to.set(x + LETTERS[n] * s, y, x + LETTERS[n + 1] * s, y + HIGH * s); to.offset(0f, (1 - k) * 236 * s); g.drawBitmap(b, cut, to, paint)
        }
        g.restore()
    }

    /** The water line, with a swell where the flag has just come through. */
    private fun line(x: Float, t: Float, n: Int, w: Float, stir: Float, cx: Float): Float {
        val long = maxOf(w, 620f)
        return TALL[n] * (sin(x / long * A[n] + t * B[n] + n) + 0.45f * sin(x / long * C[n] - t * D[n])) - (if (stir > 0.002f) stir * SWELL[n] * exp(-((x - cx) / 105).pow(2)) * cos((x - cx) / 30) else 0f)
    }
    private fun edge(w: Float, y: Float, n: Int, t: Float, stir: Float, cx: Float, back: Boolean = false, start: Boolean = false) {
        val step = maxOf(6f, w / 72); var x = if (back) w + step else -step; var first = start
        while (if (back) x >= -step else x <= w + step) { val v = y + line(x, t, n, w, stir, cx); if (first) { path.moveTo(x, v); first = false } else path.lineTo(x, v); x += if (back) -step else step }
    }
    private fun water(g: Canvas, w: Float, h: Float, top: Float, bottom: Float, stir: Float, cx: Float) {
        for (n in 0..2) {
            path.rewind(); edge(w, top + n * 16, n, t, stir, cx, start = true)
            if (bottom < h) edge(w, bottom + (2 - n) * 16, n, t * 1.3f + 2, 0f, cx, back = true) else { path.lineTo(w + 20, h + 20); path.lineTo(-20f, h + 20) }
            path.close()
            paint.shader = if (n == 2) LinearGradient(0f, top, w * 0.35f, top + h * 0.5f, intArrayOf(0xFF00877E.toInt(), 0xFF005F68.toInt(), SEA), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP) else null
            paint.color = if (n == 0) 0x8C8FD9CF.toInt() else if (n == 1) 0xB817A79E.toInt() else Color.BLACK
            g.drawPath(path, paint)
        }
        paint.shader = null; paint.color = Color.BLACK
    }
    private fun drops(g: Canvas, cx: Float, y: Float) {
        val k = t - 0.24f; if (k < 0 || k > 1.1f) return
        paint.color = 0xFF17A79E.toInt()
        for (n in 0 until 11) {
            val side = if (n % 2 == 1) 1 else -1; val vx = side * (36f + (n * 37) % 92); val vy = -(200f + (n * 71) % 160)
            val x = cx + side * 17 + vx * k; val at = y + vy * k + 560 * k * k; val r = (2f + (n * 13) % 4) * (1 - k * 0.5f)
            if (at < y + 10) g.drawOval(x - r * 0.86f, at - r * 1.1f, x + r * 0.86f, at + r * 1.1f, paint)
        }
        paint.color = Color.BLACK
    }

    override fun onDraw(g: Canvas) {
        val w = width / density; val h = height / density; if (w <= 0) return
        val wide = minOf(420f, w * 0.78f); val s0 = wide / WIDE; val x0 = (w - wide) / 2; val y0 = h * 0.42f - HIGH * s0 / 2; val level = h * 0.8f; val cx = x0 + 170 * s0
        if (dark == null) { dark = sheet(look, wide, false); pale = sheet(look, wide, true); ground = LinearGradient(0f, 0f, 0f, h, START, 0xFFDCEBE9.toInt(), Shader.TileMode.CLAMP) }
        g.save(); g.scale(density, density)
        val leaving = left >= 0; val go = if (leaving) between(left, 0f, LEAVE) else 0f
        val top = mix(level, -h * 0.34f, inOut(between(go, 0f, 0.8f))); val bottom = if (leaving) mix(h + 60, -h * 0.12f, inOut(between(go, 0.16f, 1f))) else h + 60
        // The page behind the opening. The wave leaves it open below.
        path.rewind(); path.moveTo(-20f, -20f); path.lineTo(w + 20, -20f); edge(w, minOf(top + 60, bottom), 2, t, 0f, cx, back = true); path.close()
        paint.shader = ground; g.drawPath(path, paint); paint.shader = null

        val rise = out(between(t, 0.12f, 0.95f)); val sail = settle(between(t, 0.42f, 1.75f)); val stir = exp(-3.1f * maxOf(0f, t - 0.2f)) * between(t, 0.12f, 0.26f)
        val aim = goal()?.takeIf { it.width > 0 }; val at = IntArray(2); val here = IntArray(2)
        if (aim != null) { aim.getLocationInWindow(at); getLocationInWindow(here) }
        val move = if (aim != null) inOut(between(go, 0.06f, 0.86f)) else 0f
        val s = mix(s0, if (aim != null) aim.width / density / WIDE else s0, move)
        val x = mix(x0, (at[0] - here[0]) / density, move); val y = mix(mix(level + 24, y0, rise), (at[1] - here[1]) / density, move)
        val wind = mix(30f, 9f, between(t, 0.5f, 2.1f)) * (1 - move) * between(t, 0.2f, 0.6f); val open = mix(0.1f, 1f, clamp(sail, 0f, 1.16f))
        fun logo(b: Bitmap) { flag(g, b, x, y, s, wind, open); name(g, b, x, y, s) }
        if (!leaving) { logo(dark!!); water(g, w, h, level, h + 60, stir, cx); drops(g, cx, level); g.restore(); return }
        if (own == null) own = sheet(page(), wide, false)
        water(g, w, h, top, bottom, 0f, cx)
        // Above the wave the logo has its colours, on the wave it is white, and behind it the colours of the page.
        g.save(); path.rewind(); path.moveTo(-20f, -40f); path.lineTo(w + 20, -40f); edge(w, top + 32, 2, t, 0f, cx, back = true); path.close(); g.clipPath(path); logo(dark!!); g.restore()
        g.save(); path.rewind(); edge(w, top + 32, 2, t, 0f, cx, start = true); edge(w, bottom, 2, t * 1.3f + 2, 0f, cx, back = true); path.close(); g.clipPath(path); logo(pale!!); g.restore()
        g.save(); path.rewind(); edge(w, bottom, 2, t * 1.3f + 2, 0f, cx, start = true); path.lineTo(w + 20, h + 60); path.lineTo(-20f, h + 60); path.close(); g.clipPath(path); logo(own!!); g.restore()
        g.restore()
    }
    companion object {
        private const val WIDE = 1358f; private const val HIGH = 378f; private const val MARK = 418f; private const val N = 40
        private const val SPEED = 1.3f; private const val READY = 1.95f; private const val LONGEST = 3.4f; private const val LEAVE = 1.25f
        /** Where each letter begins in the drawing, and the end. */
        private val LETTERS = floatArrayOf(424f, 592f, 755f, 915f, 1075f, 1184f, 1358f)
        private val TALL = floatArrayOf(7f, 9f, 11f); private val SWELL = floatArrayOf(27f, 21f, 14f)
        private val A = floatArrayOf(9f, 7.4f, 6.1f); private val B = floatArrayOf(1.1f, -0.9f, 0.75f); private val C = floatArrayOf(21f, 17f, 14f); private val D = floatArrayOf(1.7f, 1.4f, -1.2f)
        val START = 0xFFF3FAF8.toInt(); val SEA = 0xFF064961.toInt()
    }
}
