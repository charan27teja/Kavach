package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout

/** The bar at the bottom: the residents' page, the SOS in the middle and the own reports. The SOS is one touch away from everywhere. */
@SuppressLint("ViewConstructor")
class Dock(c: Context, private val go: (Tab) -> Unit) : LinearLayout(c) {
    enum class Tab { HOME, SOS, REPORTS }
    private var drawn = ""
    private var chip = R.color.pale
    init { orientation = VERTICAL }

    /** `call` is what the desk last said to the own SOS, or null when there is none. */
    fun show(look: Look, ground: Int, web: Boolean, now: Tab?, call: Answer?, safe: Boolean) {
        val key = "$ground $now $call $safe"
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
                setPadding(dp(8), 0, dp(8), 0)
                addView(tab(R.drawable.i_house, R.string.home, now == Tab.HOME) { go(Tab.HOME) }, fill(1f))
                addView(FrameLayout(context).apply {
                    val on = now == Tab.SOS
                    addView(words("SOS", 17, 850, R.color.on, true).apply { press(this, R.color.alarm, 29) { go(Tab.SOS) }; contentDescription = context.getString(R.string.open_sos); isSelected = on }, FrameLayout.LayoutParams(dp(58), dp(58), Gravity.CENTER))
                    if (on) background = shape(null, 35, R.color.alarm, 2)
                }, LayoutParams(dp(70), dp(70)).apply { topMargin = dp(5); bottomMargin = dp(5) })
                addView(tab(R.drawable.i_reports, R.string.my_reports, now == Tab.REPORTS) { go(Tab.REPORTS) }, fill(1f))
            })
        }
    }
    private fun Look.tab(sign: Int, name: Int, on: Boolean, act: () -> Unit) = column(3) {
        gravity = Gravity.CENTER; minimumHeight = dp(64); press(this, null, 16, act = act)
        addView(FrameLayout(context).apply { if (on) background = shape(chip, 15); addView(icon(sign, 24, if (on) R.color.brand else R.color.grey), FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER)) }, LayoutParams(dp(56), dp(30)))
        addView(words(name, 13.5, 700, if (on) R.color.ink else R.color.grey, true)); contentDescription = context.getString(name); isSelected = on
    }
}
