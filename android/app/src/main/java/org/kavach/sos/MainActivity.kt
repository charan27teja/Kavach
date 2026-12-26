package org.kavach.sos

import android.Manifest
import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.*
import android.provider.Settings
import android.text.InputType
import android.view.*
import android.view.accessibility.AccessibilityEvent
import android.widget.*
import java.util.Locale
import kotlin.math.hypot

class MainActivity : Activity() {
    /** DESK, MAP and REPORTS are parts of the residents' page, all others are drawn by the app. */
    enum class Page { READY, DESK, MAP, REPORTS, SOS, CALL, NEAR, ALERTS, ABOUT, SETTINGS }
    private lateinit var hub: Hub
    private lateinit var look: Look
    /** The residents' page is always light. The bars around it are too, and have its colour. */
    private lateinit var day: Look
    private lateinit var root: FrameLayout
    private lateinit var stage: FrameLayout
    private lateinit var dock: Dock
    private var site: Site? = null
    /** The app chose the residents' page by itself. If the page does not come, the app shows the SOS instead. */
    private var chosen = false
    private val beacon by lazy { Beacon(applicationContext) }
    private var page = Page.SOS
    private var shown: String? = null
    private var view: View? = null
    private var calling: CallPage? = null
    /** While the red grows over the page, nothing may change under it. */
    private var bursting = false
    private val main = Handler(Looper.getMainLooper())
    private val listen: () -> Unit = { draw() }
    private val clock = object : Runnable { override fun run() { hub.reach.look(); site?.again(web()); if (page.web) callButton(view?.findViewWithTag("callme")); draw(); main.postDelayed(this, 2000) } }

    override fun attachBaseContext(c: Context) = super.attachBaseContext(c.spoken())
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        hub = Hub.of(this); look = Look(this)
        day = Look(ContextThemeWrapper(this, R.style.Pehara).apply { applyOverrideConfiguration(android.content.res.Configuration().apply { uiMode = android.content.res.Configuration.UI_MODE_NIGHT_NO }) })
        stage = FrameLayout(this); dock = Dock(this) { t -> go(when (t) { Dock.Tab.HOME -> Page.DESK; Dock.Tab.MAP -> Page.MAP; Dock.Tab.ALERTS -> Page.ALERTS; Dock.Tab.REPORTS -> Page.REPORTS; else -> Page.SOS }, if (t.ordinal < (tab()?.ordinal ?: 2)) -1 else 1) }
        root = FrameLayout(this).apply { fitsSystemWindows = true; addView(look.column { addView(stage, LinearLayout.LayoutParams(MATCH, 0, 1f)); addView(dock, look.fill()) }, FrameLayout.LayoutParams(MATCH, MATCH)) }
        setContentView(root); root.viewTreeObserver.addOnGlobalLayoutListener { keyboard() }
        page = when { hub.relay.mine != null -> Page.CALL; !hub.prefs.getBoolean("welcomed", false) -> Page.READY; intent.getBooleanExtra("warning", false) -> Page.ALERTS; !hub.prefs.getBoolean("about", false) -> Page.ABOUT; else -> first() }
        // Not in the way when somebody calls for help or follows a message.
        if (saved == null && hub.relay.mine == null && !still() && !intent.getBooleanExtra("news", false)) opening = Opening(this, day, { if (page.web) day else look }, { stage.findViewWithTag("logo") }, { !page.web || site?.state.let { it == Site.State.SHOWN || it == Site.State.FAILED } }, ::uncover) { opening?.let(root::removeView); opening = null; bars() }.also { root.addView(it, FrameLayout.LayoutParams(MATCH, MATCH)) }
        draw()
    }
    /** A touch on the message about a warning leads to it, unless an own call for help runs. */
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); if (i.getBooleanExtra("warning", false) && hub.relay.mine == null && page != Page.READY) go(Page.ALERTS) }
    private var opening: Opening? = null
    /** The phone's own bars go along with the wave. */
    private fun uncover(k: Float) { if (k > 0.43f) @Suppress("DEPRECATION") { window.navigationBarColor = ground(); if (k > 0.75f) bars() } }
    override fun onStart() { super.onStart(); SosService.open = true; hub.listeners += listen; SosService.start(this); compass(true); finding(page == Page.ALERTS); site?.awake(true); clock.run() }
    override fun onStop() { super.onStop(); hub.voice.stop(); SosService.open = false; hub.listeners -= listen; main.removeCallbacks(clock); compass(false); finding(false); site?.awake(false); hub.changed() }
    override fun onDestroy() { beacon.stop(); site?.close(); super.onDestroy() }
    @Deprecated("One window with a few pages") override fun onBackPressed() { if (page == Page.ABOUT) leaveAbout() else if (page == Page.NEAR || page == Page.SETTINGS) go(before, -1) else if (page.web && site?.back() == true) return else if (page == Page.REPORTS || page == Page.MAP) go(Page.DESK, -1) else moveTaskToBack(true) }

    // ---- Pages ----
    private val Page.web get() = this == Page.DESK || this == Page.MAP || this == Page.REPORTS
    /** Where the settings and the list of calls lead back to. */
    private var before = Page.SOS
    private fun first() = if (hub.reach.reachable()) Page.DESK.also { chosen = true } else Page.SOS
    private fun tab() = when (page) { Page.DESK -> Dock.Tab.HOME; Page.MAP -> Dock.Tab.MAP; Page.ALERTS -> Dock.Tab.ALERTS; Page.REPORTS -> Dock.Tab.REPORTS; Page.SOS, Page.CALL -> Dock.Tab.SOS; else -> null }
    private fun go(p: Page, way: Int = 1) { if ((p == Page.NEAR || p == Page.SETTINGS) && page != Page.NEAR && page != Page.SETTINGS) before = page; page = p; chosen = false; shown = null; finding(p == Page.ALERTS); draw(way) }
    private fun site() = site ?: Site(this, day, { hub.reach.address }, { part ->
        val p = when (part) { "reports" -> Page.REPORTS; "map" -> Page.MAP; else -> Page.DESK }
        if (page.web && p != page) { page = p; shown = p.name; dock() }
    }, { if (chosen) go(Page.SOS) }, { go(Page.SOS) }).also { site = it }
    /** While somebody types, the keyboard needs the room. */
    private var typing = false
    private fun keyboard() { val now = Build.VERSION.SDK_INT >= 30 && root.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true; if (now != typing) { typing = now; root.post { dock() } } }
    private fun dock() { dock.visibility = if (page == Page.CALL || page == Page.READY || page == Page.ABOUT || typing) View.GONE else View.VISIBLE; val h = hub.relay.mine; dock.show(if (page.web) day else look, ground(), page.web, tab(), h?.answer, h?.sos?.safe == true, hub.relay.warnings.running().firstOrNull()?.it?.level ?: Level.OVER) }
    /** A page is built again only when it would say something else. The call page lives on and changes in place. */
    private fun draw(way: Int = 0) {
        if (bursting) return
        if (hub.relay.mine != null && page == Page.SOS) page = Page.CALL
        if (hub.relay.mine == null && page == Page.CALL) { page = Page.SOS; shown = null }
        dock()
        if (page == Page.CALL && calling != null && shown == "call") { calling!!.update(); return }
        val key = when (page) {
            Page.CALL -> "call"
            Page.SOS -> listOf(page, ways(), hub.reach.signal(), hub.air.isOn(), ready(), near().size, talk() != null, hub.wished()).toString()
            Page.ALERTS -> listOf(page, hub.relay.warnings.running().map { it.it.copy(hops = minOf(1, it.it.hops)) }, spot()?.let { "%.3f %.3f".format(Locale.ROOT, it.first, it.second) }, web()).toString()
            Page.NEAR -> listOf(page, near().map { listOf(it.sos.copy(hops = 0), it.answer) }, System.currentTimeMillis() / 30_000).toString()
            else -> page.name
        }
        if (key == shown) return
        val again = shown?.startsWith("[" + page.name) == true
        shown = key; calling = null
        if (page != Page.CALL) beacon.stop()
        val at = (view as? ScrollView)?.scrollY ?: 0
        val next = when (page) { Page.READY -> welcome(); Page.SOS -> home(); Page.CALL -> CallPage().also { calling = it }.view; Page.NEAR -> nearby(); Page.ALERTS -> alerts(); Page.ABOUT -> about(); Page.SETTINGS -> settings(); else -> desk() }
        place(next, if (again) 0 else way)
        bars()
        if (again) (next as? ScrollView)?.let { it.post { it.scrollTo(0, at) } }
        calling?.update(true)
    }
    /** Forward comes from the right, back from the left. Without animations it is a plain change. */
    private fun place(next: View, way: Int) {
        val old = view; view = next
        if (old === next) return
        // The residents' page is kept, so it may still be on its way out.
        next.animate().cancel(); (next.parent as? ViewGroup)?.removeView(next); next.alpha = 1f; next.translationX = 0f
        stage.addView(next, FrameLayout.LayoutParams(MATCH, MATCH))
        if (old == null || way == 0 || still()) { old?.let(stage::removeView); return }
        val far = dp(36).toFloat() * way
        next.alpha = 0f; next.translationX = far; next.animate().alpha(1f).translationX(0f).setDuration(300).setInterpolator(ease).start()
        old.animate().alpha(0f).translationX(-far / 2).setDuration(140).withEndAction { stage.removeView(old) }.start()
    }
    private fun ground() = if (page.web) getColor(R.color.sea) else getColor(R.color.ground)
    private fun bars() = bars(if (page == Page.CALL) getColor(if (calling?.calm == true) R.color.calm else R.color.alarm) else ground(), page != Page.CALL)
    private fun bars(tint: Int, plain: Boolean) {
        if (opening?.covers == true) { @Suppress("DEPRECATION") window.run { statusBarColor = Opening.START; navigationBarColor = Opening.SEA; decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR }; root.setBackgroundColor(ground()); return }
        root.setBackgroundColor(ground()); @Suppress("DEPRECATION") window.run { statusBarColor = tint; navigationBarColor = ground() }
        val night = !page.web && resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK == android.content.res.Configuration.UI_MODE_NIGHT_YES
        @Suppress("DEPRECATION") window.decorView.systemUiVisibility = if (night) 0 else (if (plain) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR else 0) or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    }

    // ---- What this phone can do right now ----
    private fun ready() = SosService.ready(this)
    private fun radio() = ready() && hub.air.isOn()
    private fun near() = hub.relay.held.values.filter { !it.own && System.currentTimeMillis() - it.lastAt < 6 * 3600_000 }
    /** 3 internet, 2 text message, 1 only Bluetooth because there is nothing else, 0 only Bluetooth because the app does not know the desk. A way counts only when it really leads to the desk. */
    private fun ways() = if (web()) 3 else if (hub.reach.signal() && hub.reach.number.isNotEmpty()) 2 else if (hub.reach.internet() || hub.reach.signal()) 0 else 1
    private fun web() = hub.reach.desk()
    /** Speaking a report: on the residents' page with internet, otherwise to the voice agent through a normal call, which needs only a signal. */
    private fun talk(): (() -> Unit)? { val n = hub.prefs.getString("agent", "")!!; return if (web()) ({ go(Page.DESK, -1); site().open("speak") }) else if (n.isNotBlank() && hub.reach.signal()) ({ phone(n) }) else null }
    private fun phone(n: String) { runCatching { startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$n"))) } }
    private fun wanted() = (SosService.needed() + listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.SEND_SMS, Manifest.permission.RECEIVE_SMS) + if (Build.VERSION.SDK_INT >= 33) listOf(Manifest.permission.POST_NOTIFICATIONS) else emptyList()).distinct()
    private fun ask() { val open = wanted().filter { checkSelfPermission(it) != PERMISSION_GRANTED }; if (open.isEmpty()) after() else requestPermissions(open.toTypedArray(), 1) }
    override fun onRequestPermissionsResult(code: Int, names: Array<out String>, results: IntArray) { if (code == 13) calling?.allowed() else if (site?.answered(code) != true) after() }
    private fun after() { SosService.start(this); turnOn(); if (page == Page.READY) { if (hub.prefs.getBoolean("about", false)) { go(first()); chosen = page == Page.DESK } else go(Page.ABOUT) } else { if (page != Page.CALL && !page.web) shown = null; draw() } }
    /** Works in airplane mode too. After a second "never ask again" only the phone's own settings can help. */
    private fun fixRadio() { if (ready()) turnOn() else if (hub.prefs.getBoolean("asked", false) && SosService.needed().any { checkSelfPermission(it) != PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(it) }) runCatching { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } else { hub.prefs.edit().putBoolean("asked", true).apply(); ask() } }
    @SuppressLint("MissingPermission")
    private fun turnOn() { if (ready() && !hub.air.isOn()) runCatching { @Suppress("DEPRECATION") startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), 2) } }

    // ---- Shared parts ----
    private fun head(title: String?, back: Boolean = false, gear: Boolean = false, tint: Int = R.color.ink) = (if (page.web) day else look).run { row(10) {
        minimumHeight = dp(52)
        if (back) addView(press(icon(R.drawable.i_prev, 48, tint).apply { setPadding(dp(11), dp(11), dp(11), dp(11)); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES }, null, 24) { @Suppress("DEPRECATION") onBackPressed() }.apply { contentDescription = getString(R.string.back) })
        if (title == null) { addView(ImageView(context).apply { setImageDrawable(this@run.c.getDrawable(R.drawable.wordmark)); tag = "logo"; contentDescription = "Pehara"; layoutParams = LinearLayout.LayoutParams(dp(122), dp(34)) }); addView(View(context), LinearLayout.LayoutParams(0, 1, 1f)) }
        else addView(words(title, 22, 850, tint).apply { if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }, fill(1f))
        if (page.web) addView(press(words("112", 17, 850, R.color.red, true).apply { minHeight = dp(48); minWidth = dp(64) }, R.color.ground, 24) { phone("112") }.apply { contentDescription = getString(R.string.call_112) })
        if (gear) addView(press(icon(R.drawable.i_gear, 48, R.color.grey).apply { setPadding(dp(11), dp(11), dp(11), dp(11)); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES }, null, 24) { go(Page.SETTINGS) }.apply { contentDescription = getString(R.string.settings) })
    } }
    /** The residents' page under the app's own line with 112 and the settings. */
    private fun desk(): View {
        val s = site()
        // From one of its two parts to the other it stays where it is.
        val v = (s.parent as? View) ?: day.column { setBackgroundColor(getColor(R.color.sea)); addView(head(null, gear = true).apply { setPadding(dp(20), dp(12), dp(20), dp(6)) }); addView(FrameLayout(context).apply { tag = "callme"; setPadding(dp(20), dp(4), dp(20), dp(8)) }, day.fill()); addView(s, LinearLayout.LayoutParams(MATCH, 0, 1f)) }
        s.open(when (page) { Page.REPORTS -> "reports"; Page.MAP -> "map"; else -> "home" }); callButton(v.findViewWithTag("callme")); return v
    }
    /** One touch, and Pehara rings this phone. Nobody dials or types a number. */
    private fun callMe(l: Look, height: Int = 54): View { val on = hub.wished()
        return l.button(getString(if (on) R.string.rings else R.string.call_me), R.drawable.i_call, if (on) Look.Kind.SOFT else Look.Kind.MAIN, height) { if (!hub.wished()) { if (!radio()) fixRadio(); hub.callMe(); draw() } } }
    private var called: Boolean? = null
    private fun callButton(at: FrameLayout?) { at ?: return; at.visibility = if (page == Page.DESK) View.VISIBLE else View.GONE; if (called == hub.wished() && at.childCount > 0) return; called = hub.wished(); at.removeAllViews(); at.addView(callMe(day)) }
    private fun note() = look.words(R.string.practice, 14, 500, R.color.grey, true)
    private fun nearRow() = look.row(12) {
        val n = near().size
        setPadding(dp(16), dp(12), dp(12), dp(12)); minimumHeight = dp(64); look.press(this, R.color.ground, 16, R.color.red) { go(Page.NEAR) }
        addView(look.icon(R.drawable.i_help, 28, R.color.red)); addView(look.words(R.string.near_you, 17, 700), look.fill(1f)); addView(look.words(n.toString(), 22, 850, R.color.red))
        contentDescription = getString(R.string.near_you) + ": " + n
    }

    // ---- First start ----
    private fun welcome() = look.scroll(16) { with(look) {
        addView(head(null)); addView(languages())
        addView(FrameLayout(context).apply {
            background = shape(R.color.alarm, 24); val j = Journey(context); addView(j, FrameLayout.LayoutParams(MATCH, dp(148)))
            // Shows the idea once: out over other phones, to the desk, and back.
            j.show(Journey.State(), true); for ((wait, state) in listOf(1400L to Journey.State(1), 2100L to Journey.State(2), 2800L to Journey.State(3))) postDelayed({ j.show(state) }, wait)
        })
        addView(column(8) { addView(words(R.string.ready_title, 30, 850)); addView(words(R.string.ready_why, 17, 500, R.color.grey)) })
        addView(column(14) { for ((sign, name, why) in listOf(Triple(R.drawable.i_signal, R.string.bluetooth, R.string.why_bluetooth), Triple(R.drawable.i_pin, R.string.place, R.string.why_place), Triple(R.drawable.i_sms, R.string.text, R.string.why_sms)))
            addView(row(14) { addView(icon(sign, 28, R.color.brand)); addView(column(2) { addView(words(name, 17, 700)); addView(words(why, 15, 500, R.color.grey)) }, fill(1f)) }) })
        push()
        addView(button(getString(R.string.get_ready), null, Look.Kind.MAIN) { hub.prefs.edit().putBoolean("welcomed", true).apply(); ask() })
        addView(note())
    } }

    // ---- Before a call ----
    /** The button is as big as the screen allows, so that the ways to the desk stay in sight below it. */
    private fun big() = resources.configuration.screenHeightDp.let { if (it < 700) 196 else if (it < 860) 236 else 264 }
    private fun home() = look.scroll(16) { with(look) {
        addView(head(null, gear = true))
        push()
        val hint = words(R.string.hold, 19, 700, R.color.ink, true)
        addView(SosButton(context, face(850), {
            hint.setText(R.string.keep_holding); hint.setTextColor(color(R.color.red)); hint.announceForAccessibility(hint.text)
            if (!still()) ValueAnimator.ofFloat(0f, 1f).apply { duration = 420; addUpdateListener { val t = it.animatedValue as Float; hint.translationX = dp(9) * (1 - t) * kotlin.math.sin(t * 18) }; start() }
        }) { x, y -> burst(x, y) }, LinearLayout.LayoutParams(dp(big()), dp(big())).apply { gravity = Gravity.CENTER_HORIZONTAL })
        addView(hint)
        push()
        val w = ways()
        addView(column(14) {
            setPadding(dp(12), dp(16), dp(12), dp(16)); background = shape(R.color.mist, 20)
            addView(row(4) { for ((sign, name, on) in listOf(Triple(R.drawable.i_mobile, R.string.internet, w == 3), Triple(R.drawable.i_sms, R.string.text, reachable()), Triple(R.drawable.i_signal, R.string.bluetooth, radio()))) addView(route(sign, name, on), fill(1f)) })
            addView(column(4) { if (radio()) { addView(words(when (w) { 3 -> R.string.way3; 2 -> R.string.way2; 1 -> R.string.way1; else -> R.string.way0 }, 17, 700, R.color.ink, true)); addView(words(when (w) { 3 -> R.string.way3_how; 2 -> R.string.way2_how; else -> R.string.way1_how }, 15, 500, R.color.grey, true)) }
                else { addView(words(R.string.need_bluetooth, 15, 500, R.color.grey, true).apply { setPadding(0, 0, 0, dp(8)) }); addView(button(getString(R.string.turn_on), R.drawable.i_signal, Look.Kind.MAIN, 52) { fixRadio() }) } })
        })
        if (near().isNotEmpty()) addView(nearRow())
        addView(row(12) {
            talk()?.let { act -> addView(button(getString(if (web()) R.string.speak else R.string.talk), R.drawable.i_microphone, Look.Kind.SOFT, act = act), fill(1f)) }
            if (talk() == null) addView(callMe(look, 58), fill(1f))
            addView(button(getString(R.string.call_112), R.drawable.i_call, Look.Kind.LINE) { phone("112") }, fill(1f))
        })
        addView(note())
    } }
    private fun reachable() = hub.reach.signal() && hub.reach.number.isNotEmpty()
    /** One way to the desk with a tick or a cross, so that colour is not the only sign. */
    private fun route(sign: Int, name: Int, on: Boolean) = with(look) { column(6) {
        gravity = Gravity.CENTER
        addView(FrameLayout(context).apply {
            addView(icon(sign, 30, if (on) R.color.ink else R.color.grey).apply { if (!on) alpha = 0.55f }, FrameLayout.LayoutParams(dp(30), dp(30), Gravity.CENTER))
            addView(icon(if (on) R.drawable.i_check else R.drawable.i_close, 18, R.color.on).apply { background = shape(if (on) R.color.calm else R.color.grey, 9); setPadding(dp(4), dp(4), dp(4), dp(4)) }, FrameLayout.LayoutParams(dp(18), dp(18), Gravity.BOTTOM or Gravity.END))
        }, LinearLayout.LayoutParams(dp(48), dp(40)))
        addView(words(name, 14, 700, if (on) R.color.ink else R.color.grey, true))
        contentDescription = getString(name) + ": " + getString(if (on) R.string.st_ready else if (name == R.string.internet && hub.reach.internet()) R.string.st_no_desk else if (name == R.string.text && hub.reach.signal()) R.string.st_no_number else R.string.st_none); isFocusable = true
    } }

    /** The red of the button grows over the whole screen and becomes the call page. */
    private fun burst(x: Float, y: Float) {
        bursting = !still(); hub.asked.clear(); hub.call(Hazard.FLOOD)
        val open = { go(Page.CALL, 0); calling?.enter(); if (!ready()) ask() else turnOn() }
        if (still()) { open(); return }
        val at = IntArray(2); root.getLocationInWindow(at)
        val v = object : View(this) {
            var r = dp(big() / 2 - 17).toFloat(); val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = getColor(R.color.alarm) }
            override fun onDraw(g: Canvas) { g.drawCircle(x - at[0], y - at[1], r, p) }
        }
        root.addView(v, FrameLayout.LayoutParams(MATCH, MATCH))
        ValueAnimator.ofFloat(v.r, hypot(root.width.toFloat(), root.height.toFloat())).apply {
            duration = 420; interpolator = android.view.animation.PathInterpolator(0.5f, 0f, 0.2f, 1f)
            addUpdateListener { v.r = it.animatedValue as Float; v.invalidate() }
            addListener(object : AnimatorListenerAdapter() { override fun onAnimationEnd(a: Animator) { bursting = false; if (isDestroyed) return; open(); root.removeView(v) } })
            start()
        }
    }

    // ---- During a call ----
    enum class Step { PEOPLE, WHERE, WATER, MOVE, DONE }
    private inner class CallPage {
        private val sheet = FrameLayout(this@MainActivity)
        private val journey = Journey(this@MainActivity)
        private val field = Field(this@MainActivity)
        /** On a short screen the red part is smaller, so that a whole question fits below it. */
        private val short = resources.configuration.screenHeightDp < 700
        private val title = look.words("", if (short) 22 else 26, 850, R.color.on)
        private val sub = look.words("", if (short) 14.5 else 16, 500, R.color.on)
        private val strip = look.row(6) {}
        private val body = FrameLayout(this@MainActivity)
        private val foot = look.row(12) {}
        private var step = Step.PEOPLE
        private var built: String? = null
        private var many = false
        /** The number on the page while somebody is still tapping. It is sent when they stop. */
        private var count: Int? = null
        private val send = Runnable { count?.let { n -> count = null; hub.amend { it.copy(people = n) }; update() } }
        private fun settle() { main.removeCallbacks(send); send.run() }
        private var what = false
        private var moving = 0
        val calm get() = field.calm
        val view: View = run {
                field.apply { addView(look.column {
                    setPadding(dp(20), dp(if (short) 4 else 12), dp(20), dp(if (short) 36 else 44))
                    addView(look.row(8) { minimumHeight = dp(40); addView(ImageView(context).apply { setImageResource(R.drawable.logo_white); layoutParams = LinearLayout.LayoutParams(dp(30), dp(27)) }); addView(look.words("Pehara", 19, 850, R.color.on), look.fill(1f)); addView(look.words(getString(R.string.code, hub.relay.mine?.sos?.code ?: ""), 17, 700, R.color.on)) })
                    addView(journey, LinearLayout.LayoutParams(MATCH, dp(if (short) 74 else 114)))
                    addView(title.apply { minLines = 1; accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_ASSERTIVE; if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true })
                    addView(sub.apply { setPadding(0, dp(6), 0, 0); accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE })
                }) }
                sheet.apply {
                    background = GradientDrawable().apply { setColor(getColor(R.color.ground)); val r = dp(26).toFloat(); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }
                    addView(look.column { addView(strip.apply { setPadding(dp(16), dp(14), dp(16), 0) }); addView(body, look.fill(0f, 0).apply { weight = 1f }); addView(foot.apply { setPadding(dp(16), dp(8), dp(16), dp(12)) }) }, FrameLayout.LayoutParams(MATCH, MATCH))
                }
                Overlap(this@MainActivity, field, sheet, dp(26))
        }
        init { step = open() }
        private fun wet() = hub.relay.mine?.sos?.hazard.let { it == Hazard.FLOOD || it == Hazard.CYCLONE }
        private fun steps() = listOfNotNull(Step.PEOPLE, Step.WHERE, Step.WATER.takeIf { wet() }, Step.MOVE)
        private fun answered(s: Step): Boolean { val x = hub.relay.mine?.sos ?: return true; return hub.asked.contains(s.name) || when (s) { Step.PEOPLE -> x.people != null; Step.WHERE -> x.where != Where.UNKNOWN; Step.WATER -> x.depth != Depth.UNKNOWN; Step.MOVE -> x.vulnerable; Step.DONE -> false } }
        private fun open() = steps().firstOrNull { !answered(it) } ?: Step.DONE
        /** The white sheet comes up over the red. */
        fun enter() { if (still()) return; view.setBackgroundColor(getColor(R.color.alarm)); main.postDelayed({ view.background = null }, 600); sheet.translationY = dp(520).toFloat(); sheet.animate().translationY(0f).setDuration(520).setInterpolator(ease).start(); title.alpha = 0f; sub.alpha = 0f; title.animate().alpha(1f).setStartDelay(120).setDuration(260).start(); sub.animate().alpha(1f).setStartDelay(200).setDuration(260).start() }

        /** Answered: the water or the tick is seen for a moment, then the next question comes. */
        private fun next(from: Step, wait: Long = 260) {
            hub.asked += from.name; val turn = ++moving
            main.postDelayed({ if (turn == moving && !isDestroyed) { step = open(); many = false; update() } }, if (still()) 0 else wait)
            update()
        }
        fun update(first: Boolean = false) {
            val h = hub.relay.mine ?: return
            val s = h.sos; val r = hub.reach; val helpers = hub.relay.helpers()
            journey.show(Journey.State(helpers, h.answer == Answer.NONE && (web() || r.sms == Reach.Sms.SENT), h.answer, s.safe), first)
            val good = h.answer != Answer.NONE || s.safe
            field.turn(good, journey.left + journey.deskX, journey.top + journey.deskY, first) { bars(getColor(if (good) R.color.calm else R.color.alarm), false) }
            val doubt = h.answer == Answer.SAFE && !s.safe // only the desk says so
            say(title, getString(if (doubt) R.string.all_safe_q else if (s.safe && h.answer != Answer.SAFE) R.string.safe_sent else SosService.title(h.answer)))
            say(sub, when {
                doubt -> getString(R.string.all_safe_why); s.safe -> getString(R.string.safe_why); h.answer == Answer.SENT -> getString(R.string.sub_sent); h.answer != Answer.NONE -> getString(R.string.sub_received)
                helpers > 0 -> resources.getQuantityString(R.plurals.heard_by, helpers, helpers); r.sms == Reach.Sms.SENT -> getString(R.string.sub_sms); web() -> getString(R.string.sub_internet)
                !radio() -> getString(R.string.sub_off); else -> getString(R.string.sub_nobody) })
            if (s.safe || h.answer == Answer.SAFE) step = Step.DONE
            val key = listOf(step, many, count, what, s.safe, h.answer == Answer.SAFE, s.hazard, if (step == Step.DONE) listOf(near().size, beacon.on, radio(), helpers, r.sms, h.brought >= 0, h.answer, ways()) else listOf(s.people, s.where, s.depth, s.vulnerable, hub.asked.contains(step.name))).toString()
            if (key == built) return
            val fresh = built?.substringBefore(",") != key.substringBefore(","); built = key
            fillStrip(s); fillFoot(s, h)
            val old = body.getChildAt(0); val at = (old as? ScrollView)?.scrollY ?: 0
            if (!fresh && step == Step.WATER && old?.tag is WaterFigure) { (old.tag as WaterFigure).set(s.depth); waterRows(old, s.depth); return }
            val new = question(s, h)
            body.addView(new, FrameLayout.LayoutParams(MATCH, MATCH))
            if (old == null || !fresh || still()) { old?.let(body::removeView); if (!fresh) new.post { new.scrollTo(0, at) } }
            else { new.alpha = 0f; new.translationX = dp(44).toFloat(); new.animate().alpha(1f).translationX(0f).setDuration(320).setInterpolator(ease).start(); old.animate().alpha(0f).translationX(-dp(28).toFloat()).setDuration(150).withEndAction { body.removeView(old) }.start() }
            if (fresh && !first) new.sendAccessibilityEvent(AccessibilityEvent.TYPE_VIEW_FOCUSED)
        }
        private fun say(v: TextView, t: String) { if (v.text.toString() == t) return; if (v.text.isEmpty() || still()) { v.text = t; return }; v.animate().alpha(0f).setStartDelay(0).setDuration(110).withEndAction { v.text = t; v.animate().alpha(1f).setDuration(220).start() }.start() }

        /** What the desk knows so far. Every answer can be touched and changed. */
        private fun fillStrip(s: Sos) {
            strip.removeAllViews(); strip.visibility = if (s.safe || hub.relay.mine?.answer == Answer.SAFE) View.GONE else View.VISIBLE
            for (x in steps()) {
                val done = answered(x); val now = x == step
                val value = when (x) { Step.PEOPLE -> s.people?.toString(); Step.WHERE -> name(s.where); Step.WATER -> name(s.depth); else -> if (s.vulnerable) getString(R.string.move_no_short) else if (done) getString(R.string.move_yes_short) else null } ?: if (done) "?" else null
                strip.addView(look.column(4) {
                    gravity = Gravity.CENTER; minimumHeight = dp(58); setPadding(dp(2), dp(7), dp(2), dp(7))
                    look.press(this, if (now) R.color.pale else if (done) R.color.mist else R.color.ground, 14, if (now) R.color.brand else if (done) null else R.color.line) { settle(); moving++; step = x; many = x == Step.PEOPLE && (s.people ?: 0) > 9; update() }
                    addView(look.icon(when (x) { Step.PEOPLE -> R.drawable.i_people; Step.WHERE -> R.drawable.i_pin; Step.WATER -> R.drawable.i_water; else -> R.drawable.i_care }, 22, if (now) R.color.brand else if (done) R.color.ink else R.color.grey))
                    if (value != null) addView(look.words(value, if (x == Step.PEOPLE) 15 else 12.5, if (x == Step.PEOPLE) 850 else 700, R.color.ink, true).apply { maxLines = 1; if (x != Step.PEOPLE) setAutoSizeTextTypeUniformWithConfiguration(8, 13, 1, android.util.TypedValue.COMPLEX_UNIT_SP) }, LinearLayout.LayoutParams(MATCH, dp(20)))
                    contentDescription = getString(when (x) { Step.PEOPLE -> R.string.q_people; Step.WHERE -> R.string.q_where; Step.WATER -> R.string.q_water; else -> R.string.q_move }) + " " + (value ?: ""); isSelected = now
                }, look.fill(1f, MATCH))
            }
        }
        private fun fillFoot(s: Sos, h: Relay.Held) { foot.removeAllViews()
            if (h.answer == Answer.SAFE && !s.safe) {
                foot.addView(look.button(getString(R.string.yes_all), R.drawable.i_check, Look.Kind.SAFE, 60) { beacon.stop(); hub.safe(); update() }, look.fill(1.1f))
                foot.addView(look.button(getString(R.string.still_here), R.drawable.i_help, Look.Kind.MAIN, 60) { hub.stillHere(); built = null; step = Step.DONE; update() }, look.fill(1f))
            } else if (s.safe) foot.addView(look.button(getString(R.string.done), null, Look.Kind.MAIN) { beacon.stop(); hub.close(); go(Page.SOS, -1) }, look.fill(1f))
            else { foot.addView(look.button(getString(R.string.we_are_safe), R.drawable.i_check, Look.Kind.SAFE, 54) { sure() }, look.fill(1.35f)); foot.addView(look.button("112", R.drawable.i_call, Look.Kind.LINE, 54) { phone("112") }.apply { contentDescription = getString(R.string.call_112) }, look.fill(1f)) } }
        private fun sure() { AlertDialog.Builder(this@MainActivity).setTitle(R.string.sure_safe).setPositiveButton(R.string.yes) { _, _ -> beacon.stop(); hub.safe(); update() }.setNegativeButton(R.string.no, null).show() }

        private fun question(s: Sos, h: Relay.Held): View = look.scroll(14, 16) { with(look) {
            fun ask(id: Int) = addView(words(id, 23, 850).apply { if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true })
            fun skip(x: Step) = addView(press(words(R.string.unknown, 16, 700, R.color.brand, true).apply { minHeight = dp(48) }, null, 14) { next(x, 0) })
            when (step) {
                Step.PEOPLE -> { ask(R.string.q_people)
                    if (many) { val n = count ?: maxOf(1, s.people ?: 10)
                        addView(row(12) { setPadding(0, dp(8), 0, dp(8))
                            for ((sign, name, d) in listOf(Triple("−", R.string.fewer, -1), Triple("", 0, 0), Triple("+", R.string.more, 1))) if (d == 0) addView(words(n.toString(), 64, 850, R.color.ink, true), fill(1f)) else addView(press(words(sign, 36, 700, R.color.brand, true), R.color.pale, 20) { count = (n + d).coerceIn(1, 127); main.removeCallbacks(send); main.postDelayed(send, 900); update() }.apply { contentDescription = getString(name) }, LinearLayout.LayoutParams(dp(84), dp(84))) })
                        push(); addView(button(getString(R.string.next), null, Look.Kind.MAIN) { count = n; settle(); next(Step.PEOPLE, 0) })
                    } else {
                        addView(column(8) { for (line in (1..9).chunked(3)) addView(row(8) { for (n in line) addView(press(words(n.toString(), 28, 850, if (s.people == n) R.color.on else R.color.ink, true), if (s.people == n) R.color.action else R.color.mist, 16) { hub.amend { it.copy(people = n) }; next(Step.PEOPLE) }.apply { contentDescription = resources.getQuantityString(R.plurals.people, n, n) }, fill(1f, dp(if (short) 52 else 60))) }) })
                        addView(row(8) { addView(press(words(R.string.ten_more, 17, 700, R.color.ink, true), R.color.mist, 16) { many = true; hub.amend { it.copy(people = 10) }; update() }, fill(1f, dp(56))); addView(press(words(R.string.unknown, 16, 700, R.color.brand, true), null, 16) { next(Step.PEOPLE, 0) }, fill(1f, dp(56))) })
                    } }
                Step.WHERE -> { ask(R.string.q_where)
                    addView(column(8) { for (line in listOf(Triple(R.drawable.p_where_roof, R.string.roof, Where.ROOF), Triple(R.drawable.p_where_upstairs, R.string.upstairs, Where.UPSTAIRS), Triple(R.drawable.p_where_ground, R.string.groundfloor, Where.GROUND), Triple(R.drawable.p_where_street, R.string.street, Where.STREET), Triple(R.drawable.p_where_vehicle, R.string.vehicle, Where.VEHICLE), Triple(R.drawable.p_where_tree, R.string.tree, Where.TREE)).chunked(3))
                        addView(row(8) { for ((sign, name, w) in line) addView(tile(sign, name, s.where == w, if (short) 52 else 60) { hub.amend { it.copy(where = w) }; next(Step.WHERE) }.apply { minimumHeight = dp(106) }, fill(1f, MATCH)) }) })
                    skip(Step.WHERE) }
                Step.WATER -> { ask(R.string.q_water)
                    val f = WaterFigure(context) { d -> hub.amend { it.copy(depth = d) }; next(Step.WATER, 800) }.apply { set(s.depth, true) }
                    addView(row(0) {
                        addView(f, fill(1f, dp(if (short) 216 else 248)))
                        addView(column(6) { tag = "rows"; for ((name, d) in listOf((if (resources.configuration.fontScale > 1.15f) R.string.chest_short else R.string.chest) to Depth.CHEST, R.string.waist to Depth.WAIST, R.string.knee to Depth.KNEE, R.string.ankle to Depth.ANKLE)) addView(words(name, 17, 700).apply { tag = d; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(16), 0, dp(8), 0) }, LinearLayout.LayoutParams(MATCH, 0, 1f)) }, fill(1.05f, dp(if (short) 216 else 248)))
                    })
                    skip(Step.WATER)
                    post { (parent as? View)?.let { it.tag = f; waterRows(it, hub.relay.mine?.sos?.depth ?: Depth.UNKNOWN) } } }
                Step.MOVE -> { ask(R.string.q_move)
                    addView(row(10) { addView(tile(R.drawable.p_move_ok, R.string.move_yes, hub.asked.contains(Step.MOVE.name) && !s.vulnerable, 88) { hub.amend { it.copy(vulnerable = false) }; next(Step.MOVE) }.apply { minimumHeight = dp(if (short) 140 else 178) }, fill(1f, MATCH)); addView(tile(R.drawable.p_move_help, R.string.move_no, s.vulnerable, 88) { hub.amend { it.copy(vulnerable = true) }; next(Step.MOVE) }.apply { minimumHeight = dp(if (short) 140 else 178) }, fill(1f, MATCH)) }) }
                Step.DONE -> if (s.safe || h.answer == Answer.SAFE) { push(); addView(icon(R.drawable.p_move_ok, 148, null).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL }); push() } else done(s, h)
            }
        } }
        private fun tile(sign: Int, name: Int, on: Boolean, size: Int, act: () -> Unit) = with(look) { column(6) {
            gravity = Gravity.CENTER; setPadding(dp(6), dp(10), dp(6), dp(8)); press(this, if (on) R.color.pale else R.color.mist, 18, if (on) R.color.brand else null, 2.5, act)
            addView(icon(sign, size, null)); addView(words(name, 14.5, 700, R.color.ink, true)); contentDescription = getString(name); isSelected = on } }
        private fun waterRows(page: View, d: Depth) { val rows = page.findViewWithTag<LinearLayout>("rows") ?: return
            for (i in 0 until rows.childCount) (rows.getChildAt(i) as TextView).let { v -> val x = v.tag as Depth; val on = x == d; look.press(v, if (on) R.color.action else R.color.mist, 14) { hub.amend { it.copy(depth = x) }; next(Step.WATER, 800) }; v.setTextColor(getColor(if (on) R.color.on else R.color.ink)); v.isSelected = on } }

        /** Everything is said. Now it is about staying safe and being found. */
        private val speak by lazy { VoiceButton(this@MainActivity, look, hub.voice) { (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PERMISSION_GRANTED).also { if (!it) requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 13) } } }
        fun allowed() { if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PERMISSION_GRANTED) hub.voice.start() }
        private fun LinearLayout.done(s: Sos, h: Relay.Held) { with(look) {
            addView(button(getString(if (beacon.on) R.string.beacon_off else R.string.beacon_on), null, if (beacon.on) Look.Kind.MAIN else Look.Kind.SOFT, 64) { beacon.toggle(); update() }.apply { if (!beacon.on) addView(icon(R.drawable.p_torch_sound, 34, null), 0) })
            if (Voice.able()) { (speak.parent as? ViewGroup)?.removeView(speak); addView(speak) }
            if (wet()) { addView(words(R.string.tips, 21, 850).apply { setPadding(0, dp(6), 0, 0) })
                addView(column(12) { for ((sign, text) in listOf(R.drawable.p_high to R.string.tip_high, R.drawable.p_power to R.string.tip_power, R.drawable.p_no_walk to R.string.tip_walk, R.drawable.p_dry to R.string.tip_phone)) addView(row(14) { addView(icon(sign, 50, null)); addView(words(text, 17, 500), fill(1f)) }) }) }
            if (near().isNotEmpty()) addView(nearRow())
            addView(row(14) { minimumHeight = dp(60); setPadding(dp(16), dp(10), dp(12), dp(10)); val me = hub.about(); press(this, R.color.mist, 16) { aboutFrom = Page.CALL; go(Page.ABOUT) }
                addView(icon(R.drawable.i_people, 26, R.color.brand)); addView(column(1) { addView(words(R.string.my_name, 14, 500, R.color.grey)); addView(words(me.short.ifEmpty { getString(R.string.add_name) }, 18, 700, if (me.short.isEmpty()) R.color.brand else R.color.ink)) }, fill(1f)); addView(icon(R.drawable.i_next, 20, R.color.grey))
                contentDescription = getString(R.string.my_name) + ": " + me.short.ifEmpty { getString(R.string.add_name) } })
            addView(words(R.string.travels, 21, 850).apply { setPadding(0, dp(10), 0, 0) })
            val r = hub.reach; val helpers = hub.relay.helpers()
            addView(column(2) {
                line(R.drawable.i_signal, R.string.bluetooth, if (!radio()) getString(R.string.turn_on) else if (helpers > 0) resources.getQuantityString(R.plurals.heard_by, helpers, helpers) else getString(if (h.answer != Answer.NONE) R.string.st_arrived else R.string.st_nobody), radio(), if (radio()) null else ({ fixRadio() }))
                line(R.drawable.i_sms, R.string.text, getString(when { r.sms == Reach.Sms.SENT || h.texted >= 0 -> R.string.st_sent; r.sms == Reach.Sms.SENDING -> R.string.st_sending; r.sms == Reach.Sms.FAILED -> R.string.st_failed; !r.signal() -> R.string.st_none; r.number.isEmpty() -> R.string.st_no_number; r.sms == Reach.Sms.NOT_ALLOWED -> R.string.st_tap_send; else -> R.string.st_ready }), r.signal() && r.number.isNotEmpty(),
                    if (r.sms == Reach.Sms.NOT_ALLOWED && r.signal()) ({ runCatching { startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + r.number)).putExtra("sms_body", Packet.sms(hub.relay.mine?.sos ?: s))) } }) else null)
                line(R.drawable.i_mobile, R.string.internet, getString(when { h.brought >= 0 -> R.string.st_arrived; !hub.reach.internet() && !web() -> R.string.st_none; !web() -> R.string.st_no_desk; else -> R.string.st_sending }), h.brought >= 0 || web(), null)
            })
            addView(row(12) { minimumHeight = dp(56); addView(column(2) { addView(words(R.string.what, 15, 500, R.color.grey)); addView(words(hazard(s.hazard), 18, 700)) }, fill(1f)); addView(press(words(R.string.change, 16, 700, R.color.brand, true).apply { minHeight = dp(48); setPadding(dp(14), 0, dp(14), 0) }, R.color.pale, 14) { what = !what; update() }) })
            if (what) addView(row(8) { for ((sign, z) in listOf(R.drawable.i_flood to Hazard.FLOOD, R.drawable.i_crack to Hazard.EARTHQUAKE, R.drawable.i_wind to Hazard.CYCLONE, R.drawable.i_slope to Hazard.LANDSLIDE)) addView(column(6) { gravity = Gravity.CENTER; setPadding(dp(2), dp(10), dp(2), dp(8)); val on = s.hazard == z
                press(this, if (on) R.color.pale else R.color.mist, 16, if (on) R.color.brand else null, 2.5) { what = false; hub.amend { it.copy(hazard = z, depth = if (z == Hazard.FLOOD || z == Hazard.CYCLONE) it.depth else Depth.UNKNOWN) }; step = open(); update() }; addView(icon(sign, 32, R.color.ink)); addView(words(hazard(z), 13, 700, R.color.ink, true).apply { maxLines = 1; setAutoSizeTextTypeUniformWithConfiguration(8, 13, 1, android.util.TypedValue.COMPLEX_UNIT_SP) }, LinearLayout.LayoutParams(MATCH, dp(20))); contentDescription = getString(hazard(z)); isSelected = on }, fill(1f, dp(88))) })
            talk()?.let { addView(button(getString(if (web()) R.string.speak else R.string.talk), R.drawable.i_microphone, Look.Kind.SOFT, act = it)) }
            addView(note())
        } }
        private fun LinearLayout.line(sign: Int, name: Int, state: String, on: Boolean, act: (() -> Unit)?) = with(look) { addView(row(14) {
            minimumHeight = dp(48); act?.let { a -> press(this, null, 12, act = a) }
            addView(icon(sign, 26, if (on) R.color.teal else R.color.grey)); addView(words(name, 16, 700), LinearLayout.LayoutParams(dp(96), WRAP)); addView(words(state, 15, if (act != null) 700 else 500, if (act != null) R.color.brand else if (on) R.color.ink else R.color.grey).apply { gravity = Gravity.END }, fill(1f)) }) }
    }
    private fun hazard(z: Hazard) = when (z) { Hazard.EARTHQUAKE -> R.string.earthquake; Hazard.CYCLONE -> R.string.cyclone; Hazard.LANDSLIDE -> R.string.landslide; else -> R.string.flood }
    private fun name(w: Where) = when (w) { Where.ROOF -> R.string.roof; Where.UPSTAIRS -> R.string.upstairs; Where.GROUND -> R.string.groundfloor; Where.STREET -> R.string.street; Where.VEHICLE -> R.string.vehicle; Where.TREE -> R.string.tree; Where.UNKNOWN -> null }?.let { getString(it) }
    private fun name(d: Depth) = when (d) { Depth.ANKLE -> R.string.ankle; Depth.KNEE -> R.string.knee; Depth.WAIST -> R.string.waist; Depth.CHEST -> R.string.chest_short; Depth.UNKNOWN -> null }?.let { getString(it) }

    // ---- Calls that this phone heard ----
    private var turned = 0f
    private val arrows = ArrayList<Pair<View, Float>>()
    private val needle = object : SensorEventListener {
        override fun onSensorChanged(e: SensorEvent) {
            if (page != Page.NEAR) return
            val m = FloatArray(9); val o = FloatArray(3); SensorManager.getRotationMatrixFromVector(m, e.values); SensorManager.getOrientation(m, o)
            val to = Math.toDegrees(o[0].toDouble()).toFloat(); var d = (to - turned) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; turned += d * 0.25f
            for ((v, way) in arrows) v.rotation = way - turned - 45f
        }
        override fun onAccuracyChanged(s: Sensor?, a: Int) {}
    }
    private fun compass(on: Boolean) { val m = getSystemService(SensorManager::class.java); m.unregisterListener(needle); if (on) m.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)?.let { m.registerListener(needle, it, SensorManager.SENSOR_DELAY_UI) } }
    @SuppressLint("MissingPermission")
    private fun here(): Location? { if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PERMISSION_GRANTED) return null; val m = getSystemService(LocationManager::class.java); return m.allProviders.mapNotNull { runCatching { m.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time } }
    private fun nearby() = look.scroll(14) { with(look) {
        arrows.clear(); addView(head(getString(R.string.near_you), back = true))
        val all = near().sortedWith(compareBy({ it.sos.safe }, { it.answer != Answer.NONE }, { -it.sos.priority.ordinal }, { it.sos.writtenAt }))
        addView(words(if (all.isEmpty()) R.string.near_none else R.string.passing_on, 16, 500, R.color.grey))
        val me = here()
        for (h in all) { val s = h.sos; val open = h.answer == Answer.NONE && !s.safe; val tint = if (open) R.color.red else R.color.teal
            addView(row(14) {
                setPadding(dp(14), dp(14), dp(14), dp(14)); background = shape(R.color.mist, 18); isFocusable = true; val latin = resources.configuration.locales[0].language == "en"
                val d = FloatArray(2); val placed = me != null && s.lat != null; if (placed) Location.distanceBetween(me!!.latitude, me.longitude, s.lat!!, s.lng!!, d)
                val sign = icon(if (placed) R.drawable.i_follow else R.drawable.i_help, 34, R.color.on); if (placed) { arrows += sign to d[1]; sign.rotation = d[1] - turned - 45f }
                addView(FrameLayout(context).apply { background = shape(if (open) R.color.alarm else R.color.calm, 29); addView(sign, FrameLayout.LayoutParams(dp(30), dp(30), Gravity.CENTER)) }, LinearLayout.LayoutParams(dp(58), dp(58)))
                addView(column(4) {
                    val far = if (!placed) getString(R.string.no_place) else if (d[0] < 1000) "${maxOf(10, (d[0] / 10).toInt() * 10)} m" else String.format(Locale.ROOT, "%.1f km", d[0] / 1000)
                    addView(words(far, if (placed) 24 else 18, 850)); addView(words(listOfNotNull(s.people?.let { resources.getQuantityString(R.plurals.people, it, it) } ?: getString(R.string.people_unknown), name(s.where)?.replaceFirstChar { c -> if (latin) c.lowercaseChar() else c }).joinToString(", "), 16, 700))
                    addView(words(getString(if (s.safe) R.string.is_safe else if (open) R.string.desk_unaware else if (h.answer == Answer.RECEIVED) R.string.desk_knows else SosService.title(h.answer)), 15, 700, tint))
                }, fill(1f))
                addView(column(6) { gravity = Gravity.END; addView(words(s.code, 15, 700)); addView(words(android.text.format.DateUtils.getRelativeTimeSpanString(s.writtenAt, System.currentTimeMillis(), 60_000, android.text.format.DateUtils.FORMAT_ABBREV_RELATIVE), 14, 500, R.color.grey)) })
            }) }
        push(); addView(note())
    } }

    // ---- Warnings for everybody ----
    /** Where this phone is, from the last fix. It is only used here, to say whether the reader stands in the area. */
    private fun spot(): Pair<Double, Double>? { here()?.takeIf { System.currentTimeMillis() - it.time < 3600_000 }?.let { hub.stood(it.latitude, it.longitude) }; return hub.place() }
    private val fix = object : android.location.LocationListener {
        override fun onLocationChanged(l: Location) { hub.stood(l.latitude, l.longitude); if (page == Page.ALERTS) draw() }
        @Deprecated("Old phones call it") override fun onStatusChanged(p: String?, s: Int, b: Bundle?) {}
        override fun onProviderEnabled(p: String) {}
        override fun onProviderDisabled(p: String) {}
    }
    /** The place is looked for only while the warnings are on the screen. */
    @SuppressLint("MissingPermission")
    private fun finding(on: Boolean) { val m = getSystemService(LocationManager::class.java); m.removeUpdates(fix)
        if (on && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PERMISSION_GRANTED) for (w in m.allProviders) if (w != LocationManager.PASSIVE_PROVIDER) runCatching { m.requestLocationUpdates(w, 5000L, 20f, fix, Looper.getMainLooper()) } }
    private fun sign(z: Hazard) = when (z) { Hazard.EARTHQUAKE -> R.drawable.i_crack; Hazard.CYCLONE -> R.drawable.i_wind; Hazard.LANDSLIDE -> R.drawable.i_slope; else -> R.drawable.i_flood }
    private fun steps(w: Warning) = if (w.level == Level.READY) listOf(R.string.r1, R.string.r2, R.string.r3) else when (w.hazard) {
        Hazard.EARTHQUAKE -> listOf(R.string.e1, R.string.e2, R.string.e3); Hazard.CYCLONE -> listOf(R.string.c1, R.string.c2, R.string.c3); Hazard.LANDSLIDE -> listOf(R.string.l1, R.string.l2, R.string.l3); else -> listOf(R.string.f1, R.string.f2, R.string.f3) }
    private fun strong(w: Warning) = w.value?.let { v -> val n = if (v % 1.0 == 0.0) v.toInt().toString() else v.toString(); getString(when (w.hazard) { Hazard.EARTHQUAKE -> R.string.v_quake; Hazard.CYCLONE -> R.string.v_wind; Hazard.LANDSLIDE -> R.string.v_slope; else -> R.string.v_flood }, n) }
    private fun alerts() = look.scroll(14) { with(look) {
        addView(head(getString(R.string.alerts), gear = true))
        val all = hub.relay.warnings.running(); val at = spot()
        if (all.isEmpty()) {
            push()
            addView(FrameLayout(context).apply { background = shape(R.color.pale, 60); addView(icon(R.drawable.i_check, 56, R.color.teal), FrameLayout.LayoutParams(dp(56), dp(56), Gravity.CENTER)) }, LinearLayout.LayoutParams(dp(120), dp(120)).apply { gravity = Gravity.CENTER_HORIZONTAL })
            addView(words(R.string.calm_title, 26, 850, R.color.ink, true)); addView(words(R.string.calm_why, 16.5, 500, R.color.grey, true)); push()
        }
        // Those that are about this place come first.
        for ((n, h) in all.sortedBy { if (at == null || it.it.edge(at.first, at.second) <= 0) 0 else 1 }.withIndex()) { val w = h.it; val edge = at?.let { w.edge(it.first, it.second) }; val red = w.level == Level.DANGER; val tint = if (red) R.color.alarm else R.color.amber
            addView(column(0) {
                background = shape(R.color.mist, 24); clipToOutline = true
                addView(column(4) {
                    background = GradientDrawable().apply { setColor(color(tint)); val r = dp(24).toFloat(); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }; setPadding(dp(18), dp(15), dp(18), dp(16))
                    addView(row(12) { addView(icon(sign(w.hazard), 34, R.color.on)); addView(words(SosService.name(w.hazard), 27, 850, R.color.on).apply { if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }, fill(1f))
                        if (w.test) addView(words(R.string.test_mark, 14, 700, tint).apply { background = shape(R.color.on, 10); setPadding(dp(10), dp(3), dp(10), dp(3)) }) })
                    addView(words(if (red) R.string.lv_danger else R.string.lv_ready, 19, 700, R.color.on))
                })
                addView(column(10) {
                    setPadding(dp(18), dp(14), dp(18), dp(18))
                    addView(words(if (edge == null) getString(R.string.no_area) else if (edge <= 0) getString(R.string.in_area) else getString(R.string.out_area, Warning.far(edge)), 20, 850, if (edge != null && edge > 0) R.color.teal else if (red) R.color.red else R.color.ink).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE })
                    addView(words(listOfNotNull(SosService.where(this@MainActivity, w), strong(w), getString(R.string.until, android.text.format.DateFormat.getTimeFormat(this@MainActivity).format(java.util.Date(w.until)))).joinToString(" · "), 15.5, 500, R.color.grey))
                    if (n == 0) addView(Zone(look, w, at, color(if (red) R.color.red else R.color.amber), color(R.color.mist)), LinearLayout.LayoutParams(MATCH, dp(190)))
                    addView(words(R.string.do_now, 17, 850).apply { setPadding(0, dp(2), 0, 0) })
                    for ((i, s) in steps(w).withIndex()) addView(row(12) { gravity = Gravity.TOP; addView(words("${i + 1}", 15, 850, R.color.brand, true).apply { background = shape(R.color.pale, 14); gravity = Gravity.CENTER }, LinearLayout.LayoutParams(dp(28), dp(28))); addView(words(s, 17, 500).apply { setPadding(0, dp(2), 0, 0) }, fill(1f)) })
                    if (w.hops > 0 && w.place.isEmpty()) addView(words(R.string.by_phones, 14, 500, R.color.grey))
                })
            }, fill())
        }
        if (all.isNotEmpty() && all.any { it.it.level == Level.DANGER }) addView(button(getString(R.string.need_help), R.drawable.i_help, Look.Kind.ALARM) { go(Page.SOS, -1) })
        if (web()) addView(button(getString(if (all.isEmpty()) R.string.map else R.string.see_map), R.drawable.i_map, Look.Kind.SOFT) { go(Page.MAP, -1) })
        addView(note())
    } }

    // ---- About the owner of this phone ----
    /** Where the page leads back to. Null on the first start: then the app opens as usual. */
    private var aboutFrom: Page? = null
    private fun leaveAbout() { hub.prefs.edit().putBoolean("about", true).apply(); val to = aboutFrom; aboutFrom = null; if (to == null) { go(first()); chosen = page == Page.DESK } else { val back = before; go(to, -1); before = back } }
    private fun about() = look.scroll(16) { with(look) {
        val me = hub.about(); val first = aboutFrom == null
        addView(head(getString(R.string.about_you), back = !first)); addView(words(R.string.about_why, 16.5, 500, R.color.grey))
        fun field(name: Int, text: String, type: Int, most: Int, hint: String) = EditText(context).apply { id = View.generateViewId(); setText(text); textSize = 19f; typeface = face(600); setTextColor(color(R.color.ink)); setHintTextColor(color(R.color.grey)); this.hint = hint; inputType = type; filters = arrayOf(android.text.InputFilter.LengthFilter(most)); isSingleLine = true
            background = shape(R.color.mist, 14, R.color.line); setPadding(dp(16), dp(14), dp(16), dp(14)); minHeight = dp(56); contentDescription = getString(name) }
        fun LinearLayout.named(name: Int, f: EditText, room: LinearLayout.LayoutParams) = addView(column(7) { addView(words(name, 15.5, 700).apply { labelFor = f.id }); addView(f, fill()) }, room)
        val name = field(R.string.my_name, me.name ?: "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PERSON_NAME or InputType.TYPE_TEXT_FLAG_CAP_WORDS, 30, "")
        val age = field(R.string.my_age, me.age?.toString() ?: "", InputType.TYPE_CLASS_NUMBER, 3, "")
        val phone = field(R.string.my_phone, hub.prefs.getString("myPhone", "")!!, InputType.TYPE_CLASS_PHONE, 16, "+91")
        named(R.string.my_name, name, fill()); addView(row(12) { gravity = Gravity.BOTTOM; named(R.string.my_age, age, fill(0.42f)); named(R.string.my_phone, phone, fill(1f)) })
        addView(words(R.string.my_needs, 17, 850).apply { setPadding(0, dp(6), 0, 0) })
        val needs = me.needs.toMutableSet()
        addView(column(8) { for ((n, text) in listOf(Need.WALK to R.string.n_walk, Need.MEDICINE to R.string.n_medicine, Need.PREGNANT to R.string.n_pregnant, Need.CHILD to R.string.n_child, Need.SENSES to R.string.n_senses)) addView(row(12) {
            minimumHeight = dp(52); setPadding(dp(16), dp(8), dp(14), dp(8)); val tick = icon(R.drawable.i_check, 22, R.color.on); val name1 = words(text, 16.5, 700); contentDescription = getString(text)
            fun paint() { val on = n in needs; press(this, if (on) R.color.action else R.color.mist, 14) { if (!needs.remove(n)) needs += n; paint() }; name1.setTextColor(color(if (on) R.color.on else R.color.ink)); tick.visibility = if (on) View.VISIBLE else View.INVISIBLE; isSelected = on }
            addView(name1, fill(1f)); addView(tick); paint() }, fill()) })
        addView(words(R.string.about_open, 14.5, 500, R.color.grey)); push()
        addView(button(getString(R.string.save), null, Look.Kind.MAIN) { hub.about(name.text.toString(), age.text.toString().toIntOrNull()?.takeIf { it in 1..120 }, phone.text.toString(), needs); getSystemService(android.view.inputmethod.InputMethodManager::class.java).hideSoftInputFromWindow(name.windowToken, 0); leaveAbout() })
        if (first) addView(press(words(R.string.skip, 16, 700, R.color.brand, true).apply { minHeight = dp(48) }, null, 14) { leaveAbout() }, fill())
    } }

    // ---- Settings ----
    private fun languages() = look.row(8) { val now = hub.prefs.getString("lang", null) ?: resources.configuration.locales[0].language
        for ((tag, name) in listOf("en" to "English", "hi" to "हिन्दी", "te" to "తెలుగు")) { val on = tag == now; addView(look.press(look.words(name, 17, 700, if (on) R.color.on else R.color.ink, true), if (on) R.color.action else R.color.mist, 14) { hub.prefs.edit().putString("lang", tag).commit(); recreate() }.apply { isSelected = on }, look.fill(1f, dp(52))) } }
    private fun settings() = look.scroll(18) { with(look) {
        addView(head(getString(R.string.settings), back = true))
        fun title(id: Int) = addView(words(id, 19, 850).apply { setPadding(0, dp(8), 0, 0) })
        fun switch(key: String, name: Int, why: Int?, usual: Boolean, set: (Boolean) -> Unit) = addView(row(12) { minimumHeight = dp(60)
            val w = Switch(context).apply { isChecked = hub.prefs.getBoolean(key, usual); contentDescription = getString(name); setOnCheckedChangeListener { _, on -> hub.prefs.edit().putBoolean(key, on).apply(); set(on) } }
            addView(column(2) { addView(words(name, 17, 700)); why?.let { addView(words(it, 15, 500, R.color.grey)) } }, fill(1f)); addView(w); setOnClickListener { w.toggle() } })
        addView(row(14) { minimumHeight = dp(64); setPadding(dp(16), dp(10), dp(12), dp(10)); val me = hub.about(); press(this, R.color.mist, 16) { aboutFrom = Page.SETTINGS; go(Page.ABOUT) }
            addView(icon(R.drawable.i_people, 26, R.color.brand)); addView(column(1) { addView(words(R.string.about_you, 17, 700)); addView(words(me.short.ifEmpty { getString(R.string.add_name) }, 15, 500, R.color.grey)) }, fill(1f)); addView(icon(R.drawable.i_next, 20, R.color.grey))
            contentDescription = getString(R.string.about_you) + ": " + me.short.ifEmpty { getString(R.string.add_name) } })
        title(R.string.language); addView(languages())
        switch("helps", R.string.help_others, R.string.help_others_why, true) { hub.relay.helps = it; hub.changed(true) }
        if (!getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)) addView(press(row(12) { minimumHeight = dp(64); setPadding(dp(14), dp(10), dp(14), dp(10)); addView(column(2) { addView(words(R.string.keep_awake, 17, 700, R.color.brand)); addView(words(R.string.keep_awake_why, 15, 500, R.color.grey)) }, fill(1f)) }, R.color.ground, 16, R.color.line) { @SuppressLint("BatteryLife") val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")); runCatching { startActivity(i) } })
        title(R.string.for_desk)
        val fields = listOf("desk" to R.string.desk_address, "number" to R.string.desk_number, "agent" to R.string.agent_number).map { (key, name) ->
            val f = EditText(context).apply { setText(hub.prefs.getString(key, "")); textSize = 17f; typeface = face(500); setTextColor(color(R.color.ink)); setHintTextColor(color(R.color.grey)); hint = if (key == "desk") "https://" else "+91"; inputType = if (key == "desk") InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_CLASS_TEXT else InputType.TYPE_CLASS_PHONE; background = shape(R.color.mist, 14, R.color.line); setPadding(dp(14), dp(14), dp(14), dp(14)); setSingleLine(); id = View.generateViewId() }
            addView(column(8) { addView(words(name, 16, 700).apply { labelFor = f.id }); addView(f, fill()) }); key to f }
        switch("deskPhone", R.string.is_desk_phone, null, false) {}
        addView(button(getString(R.string.save), null, Look.Kind.MAIN) {
            val desk = fields[0].second; val a = desk.text.toString().trim()
            if (a.isNotEmpty() && !a.startsWith("https://") && !a.startsWith("http://127.0.0.1") && !a.startsWith("http://localhost")) { desk.error = getString(R.string.bad_address); desk.requestFocus(); return@button }
            hub.prefs.edit().apply { fields.forEach { (k, f) -> putString(k, f.text.toString().trim()) } }.apply(); hub.changed(true); go(before, -1)
        })
    } }
}
