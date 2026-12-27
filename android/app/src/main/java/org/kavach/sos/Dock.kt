package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout

/** The bar at the bottom: home and the map, the SOS in the middle, warnings and the own reports. The SOS is one touch away from everywhere. */
@SuppressLint("ViewConstructor")
class Dock(c: Context, private val go: (Tab) -> Unit) : LinearLayout(c) {
    enum class Tab { HOME, MAP, SOS, ALERTS, REPORTS }
    private var drawn = ""
    private var chip = R.color.pale
    init { orientation = VERTICAL }

    /** `call` is what the desk last said to the own SOS, or null when there is none. */
    fun show(look: Look, ground: Int, web: Boolean, now: Tab?, call: Answer?, safe: Boolean, warn: Level = Level.OVER) {
        val key = "$ground $now $call $safe $warn"
        if (key == drawn) return
        drawn = key; removeAllViews(); setBackgroundColor(ground); chip = if (web) R.color.ground else R.color.pale
        with(look) {
            if (call != null) addView(row(10) {
                val tint = if (call != Answer.NONE || safe) R.color.calm else R.color.alarm
                minimumHeight = dp(50); setPadding(dp(18), dp(6), dp(12), dp(6)); press(this, tint, 0) { go(Tab.SOS) }
                addView(icon(R.drawable.i_help, 22, R.color.on)); addView(words(if (safe) R.string.safe_sent else SosService.title(call), 16, 700, R.color.on), fill(1f)); addView(icon(R.drawable.i_next, 20, R.color.on))
                contentDescription = context.getString(if (safe) R.string.safe_sent else SosService.title(call))
            }) else addView(View(context).apply { setBackgroundColor(color(R.color.line)) }, LayoutParams(MATCH, maxOf(1, dp(1))))
            addView(row(0) {
                setPadding(dp(4), 0, dp(4), 0)
                addView(tab(R.drawable.i_house, R.string.home, now == Tab.HOME) { go(Tab.HOME) }, fill(1f))
                addView(tab(R.drawable.i_map, R.string.map, now == Tab.MAP) { go(Tab.MAP) }, fill(1f))
                addView(FrameLayout(context).apply {
                    val on = now == Tab.SOS
                    addView(words("SOS", 17, 850, R.color.on, true).apply { press(this, R.color.alarm, 29) { go(Tab.SOS) }; contentDescription = context.getString(R.string.open_sos); isSelected = on }, FrameLayout.LayoutParams(dp(58), dp(58), Gravity.CENTER))
                    if (on) background = shape(null, 35, R.color.alarm, 2)
                }, LayoutParams(dp(70), dp(70)).apply { topMargin = dp(5); bottomMargin = dp(5) })
                addView(tab(R.drawable.i_alert, R.string.alerts, now == Tab.ALERTS, warn) { go(Tab.ALERTS) }, fill(1f))
                addView(tab(R.drawable.i_reports, R.string.my_reports, now == Tab.REPORTS) { go(Tab.REPORTS) }, fill(1f))
            })
        }
    }
    private fun Look.tab(sign: Int, name: Int, on: Boolean, mark: Level = Level.OVER, act: () -> Unit) = column(3) {
        gravity = Gravity.CENTER; minimumHeight = dp(64); press(this, null, 16, act = act)
        addView(FrameLayout(context).apply { if (on) background = shape(chip, 15); addView(icon(sign, 24, if (on) R.color.brand else R.color.grey), FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER))
            if (mark != Level.OVER) addView(View(context).apply { background = shape(if (mark == Level.DANGER) R.color.alarm else R.color.amber, 6, R.color.ground, 2) }, FrameLayout.LayoutParams(dp(13), dp(13), Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { leftMargin = dp(12) }) }, LayoutParams(dp(50), dp(30)))
        // Five names have to fit side by side, so very large letters grow only a little here. The screen reader says the full name.
        addView(words(if (name == R.string.my_reports) R.string.reports else name, 12.5, 700, if (on) R.color.ink else R.color.grey, true).apply { maxLines = 1; setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 12.5f * minOf(1.1f, resources.configuration.fontScale)) }); contentDescription = context.getString(name) + if (mark != Level.OVER) ". " + context.getString(if (mark == Level.DANGER) R.string.lv_danger else R.string.lv_ready) else ""; isSelected = on
    }
}
