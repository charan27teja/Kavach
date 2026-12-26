package org.kavach.sos

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.os.SystemClock
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

/**
 * Where the SOS is right now: from you, over the phones that pass it on, to the desk. It only shows what this phone knows.
 * No phone has heard it: the dots fade halfway. A phone passes it on: it appears. The desk answers: the line is whole.
 */
class Journey(c: Context) : View(c) {
    data class State(val phones: Int = 0, val direct: Boolean = false, val answer: Answer = Answer.NONE, val safe: Boolean = false)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val you = pic(R.drawable.i_help)
    private val desk = pic(R.drawable.p_desk)
    private val phone = pic(R.drawable.i_mobile)
    private val tick = pic(R.drawable.i_check)
    private val boat: Bitmap by lazy { BitmapFactory.decodeResource(resources, R.drawable.boat) }
    private val still = c.still()
    private val box = RectF()
    private var state = State()
    private var reach = 0.3f
    private var phones = 0f
    private var arrived = 0f
    private var back = 0f
    private var boating = 0f
    private val run = ArrayList<ValueAnimator>()
    /** The middle of the desk's sign, for the change of colour that starts there. */
    val deskX get() = width - px(46)
    val deskY get() = height / 2f

    private fun pic(id: Int) = context.getDrawable(id)!!.mutate()
    private fun go(from: Float, to: Float, ms: Long, wait: Long = 0, set: (Float) -> Unit) {
        if (still || !isAttachedToWindow || from == to) { set(to); invalidate(); return }
        run += ValueAnimator.ofFloat(from, to).apply { duration = ms; startDelay = wait; interpolator = ease; addUpdateListener { set(it.animatedValue as Float); invalidate() }; start() }
    }
    fun show(next: State, instantly: Boolean = false) {
        if (next == state && !instantly) return
        val old = state
        state = next
        run.forEach { it.cancel() }; run.clear()
        val quick = if (instantly) 0L else 1L
        val far = when { next.answer != Answer.NONE -> 1f; next.direct -> 0.86f; next.phones > 0 -> 0.62f; else -> 0.34f }
        go(reach, far, 700 * quick) { reach = it }
        go(phones, if (next.answer == Answer.SENT || next.answer == Answer.SAFE) 0f else minOf(3, next.phones).toFloat(), 500 * quick) { phones = it }
        go(arrived, if (next.answer != Answer.NONE) 1f else 0f, 450 * quick, 450 * quick) { arrived = it }
        if (next.answer != Answer.NONE && old.answer == Answer.NONE && !instantly) go(0f, 1f, 1100, 700) { back = it } else back = if (next.answer != Answer.NONE) 1f else 0f
        go(boating, if (next.answer == Answer.SENT) 1f else 0f, 2200 * quick, 200 * quick) { boating = it }
        invalidate()
    }
    override fun onDetachedFromWindow() { run.forEach { it.cancel() }; run.clear(); super.onDetachedFromWindow() }

    private fun line(t: Float) = deskY + px(5) * sin(t * 5 * PI.toFloat() + (if (still) 0f else SystemClock.uptimeMillis() / 900f)) * (1 - abs(2 * t - 1) * 0.5f)
    private fun draw(g: Canvas, d: android.graphics.drawable.Drawable, x: Float, y: Float, half: Float, tint: Int?, alpha: Int = 255) { tint?.let { d.setTint(it) }; d.alpha = alpha; d.setBounds((x - half).toInt(), (y - half).toInt(), (x + half).toInt(), (y + half).toInt()); d.draw(g) }
    override fun onDraw(g: Canvas) {
        val from = px(46); val to = deskX; val r = px(30); val a = from + r + px(8); val b = to - r - px(8)
        fun at(t: Float) = a + (b - a) * t
        val field = context.getColor(if (state.answer == Answer.NONE && !state.safe) R.color.alarm else R.color.calm)
        fun stroke(end: Float, alpha: Int) { path.reset(); var t = 0f; path.moveTo(a, line(0f)); while (t < end) { t = minOf(end, t + 0.03f); path.lineTo(at(t), line(t)) }
            paint.style = Paint.Style.STROKE; paint.strokeCap = Paint.Cap.ROUND; paint.strokeWidth = px(3); paint.color = Color.WHITE; paint.alpha = alpha; g.drawPath(path, paint) }
        stroke(1f, 70); if (reach > 0.9f) stroke((reach - 0.9f) * 10, 255)
        paint.style = Paint.Style.FILL; paint.color = Color.WHITE
        val now = SystemClock.uptimeMillis()
        val room = if (state.direct && phones < 0.01f) -px(20) else px(17) + (minOf(3, maxOf(1, state.phones)) - 1) / 2f * px(27)
        if (state.answer == Answer.NONE) for (i in 0..3) { // the call going out
            val t = if (still) (i + 1) / 4f * reach else ((now % 2400) / 2400f + i / 4f) % 1f * reach
            // The dots fade out before a phone and come back behind it.
            val gap = ((abs(at(t) - at(0.5f)) - room) / px(10)).coerceIn(0f, 1f)
            paint.alpha = (255 * gap * (1 - (t / reach) * (t / reach))).toInt().coerceIn(0, 255); g.drawCircle(at(t), line(t), px(4.5), paint)
        }
        if (back > 0f && back < 1f) { paint.alpha = 255; g.drawCircle(at(1 - back), line(1 - back), px(6), paint) }
        // Phones on the way. An empty outline says that one is still missing.
        if (phones > 0.01f) for (i in 0 until 3) { val p = (phones - i).coerceIn(0f, 1f); if (p <= 0) continue
            val n = state.phones.coerceIn(1, 3); val x = at(0.5f) + (i - (n - 1) / 2f) * px(27); val y = line(0.5f) + (if (i % 2 == 1) -px(9) else px(4))
            paint.color = field; paint.alpha = 255; g.drawCircle(x, y, px(17) * p, paint); draw(g, phone, x, y, px(15) * p, Color.WHITE) }
        else if (state.answer == Answer.NONE && !state.direct) { paint.color = field; paint.alpha = 255; g.drawCircle(at(0.5f), line(0.5f), px(17), paint); draw(g, phone, at(0.5f), line(0.5f), px(15), Color.WHITE, 120) }
        // You
        paint.color = Color.WHITE; paint.alpha = 255; g.drawCircle(from, deskY, r, paint); draw(g, you, from, deskY, px(19), field)
        // The desk
        paint.style = Paint.Style.STROKE; paint.strokeWidth = px(2.5); paint.color = Color.WHITE; paint.alpha = 150; g.drawCircle(to, deskY, r - px(1.2), paint)
        paint.style = Paint.Style.FILL; paint.alpha = (255 * arrived).toInt(); g.drawCircle(to, deskY, r, paint)
        draw(g, desk, to, deskY, px(20), if (arrived > 0.5f) field else Color.WHITE, if (arrived > 0.5f) 255 else 190)
        fun badge(x: Float, s: Float) { if (s <= 0) return; paint.color = field; paint.alpha = 255; g.drawCircle(x + px(21), deskY + px(21), px(13) * s, paint); paint.color = Color.WHITE; g.drawCircle(x + px(21), deskY + px(21), px(10.5) * s, paint); draw(g, tick, x + px(21), deskY + px(21), px(7) * s, field) }
        badge(to, arrived); if (back >= 1f) badge(from, 1f)
        if (boating > 0f) { val t = 1 - 0.52f * boating; val x = at(t); val y = line(t) - px(9); val h = px(36)
            g.save(); g.rotate(if (still) 0f else 2.5f * sin(now / 700f), x, y); box.set(x - h, y - h, x + h, y + h); g.drawBitmap(boat, null, box, paint.apply { alpha = (255 * minOf(1f, boating * 4)).toInt() }); g.restore() }
        if (!still && isShown && state.answer != Answer.SAFE) postInvalidateDelayed(if (run.any { it.isRunning }) 16 else 33)
    }
}

/** The upper part of the call page. When the desk answers, teal spreads from the desk's sign over the red. */
class Field(c: Context) : android.widget.FrameLayout(c) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private var spread = 0f
    private var x = 0f
    private var y = 0f
    var calm = false; private set
    init { setWillNotDraw(false) }
    fun turn(to: Boolean, fromX: Float, fromY: Float, instantly: Boolean, done: () -> Unit) {
        if (calm == to) return
        calm = to; x = fromX; y = fromY
        if (instantly || context.still() || !to) { spread = if (to) 1f else 0f; invalidate(); done(); return }
        ValueAnimator.ofFloat(0f, 1f).apply { duration = 750; interpolator = ease; addUpdateListener { spread = it.animatedValue as Float; invalidate(); if (spread > 0.5f) done() }; start() }
    }
    override fun onDraw(g: Canvas) {
        if (spread < 1f) g.drawColor(context.getColor(R.color.alarm))
        if (spread <= 0f) return
        paint.color = context.getColor(R.color.calm)
        if (spread >= 1f) g.drawColor(paint.color) else g.drawCircle(x, y, spread * kotlin.math.hypot(width.toFloat(), height.toFloat()), paint)
    }
}

/** A person and the water. The height is set by touching the figure or one of the four words beside it. */
class WaterFigure(c: Context, private val pick: (Depth) -> Unit) : View(c) {
    private val figure = c.getDrawable(R.drawable.figure)!!.mutate()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val still = c.still()
    private var level = 0f
    private var run: ValueAnimator? = null
    init { importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO }
    private val rows = listOf(Depth.CHEST, Depth.WAIST, Depth.KNEE, Depth.ANKLE)
    private fun unit() = height / 33f
    /** How high the water stands, in the figure's own 32 steps from the ground. */
    private fun tall(d: Depth) = when (d) { Depth.CHEST -> 21f; Depth.WAIST -> 15.6f; Depth.KNEE -> 8.2f; Depth.ANKLE -> 2.8f; Depth.UNKNOWN -> 0f }
    fun set(d: Depth, instantly: Boolean = false) {
        run?.cancel()
        if (instantly || still) { level = tall(d); invalidate(); return }
        run = ValueAnimator.ofFloat(level, tall(d)).apply { duration = 600; interpolator = ease; addUpdateListener { level = it.animatedValue as Float; invalidate() }; start() }
    }
    override fun onDraw(g: Canvas) {
        val u = unit(); val ground = height - u * 0.6f; val w = width.toFloat(); val x = w * 0.42f
        figure.setBounds((x - 16 * u).toInt(), (ground - 31.2f * u).toInt(), (x + 16 * u).toInt(), (ground + 0.8f * u).toInt()); figure.setTint(context.getColor(R.color.figure)); figure.draw(g)
        // A line from every word to its height on the body.
        paint.style = Paint.Style.STROKE; paint.strokeWidth = px(2); paint.color = context.getColor(R.color.line); paint.strokeCap = Paint.Cap.ROUND
        rows.forEachIndexed { i, d -> val y = ground - tall(d) * u; g.drawLine(x + 5f * u, y, w * 0.82f, y, paint); g.drawLine(w * 0.82f, y, w, height * (i + 0.5f) / 4, paint); paint.style = Paint.Style.FILL; g.drawCircle(x + 5f * u, y, px(4), paint); paint.style = Paint.Style.STROKE }
        if (level > 0.05f) {
            val top = ground - level * u; val t = if (still) 0f else SystemClock.uptimeMillis() / 420f
            for (k in 0..1) { path.reset(); path.moveTo(0f, ground); path.lineTo(0f, top); var i = 0f; val end = w * 0.8f
                while (i <= 1f) { path.lineTo(end * i, top + px(3.5) * sin(i * 9 + (if (k == 0) t else 2 - t * 0.8f))); i += 0.03f }
                path.lineTo(end, ground); path.close(); paint.style = Paint.Style.FILL; paint.color = context.getColor(R.color.water); paint.alpha = if (k == 0) 165 else 80; g.drawPath(path, paint) }
            if (!still && isShown) postInvalidateDelayed(33)
        }
    }
    @android.annotation.SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: android.view.MotionEvent): Boolean {
        val up = (height - unit() * 0.6f - e.y) / unit()
        val near = rows.minBy { abs(tall(it) - up) }
        when (e.actionMasked) { android.view.MotionEvent.ACTION_DOWN, android.view.MotionEvent.ACTION_MOVE -> { parent.requestDisallowInterceptTouchEvent(true); set(near) }; android.view.MotionEvent.ACTION_UP -> pick(near) }
        return true
    }
}
