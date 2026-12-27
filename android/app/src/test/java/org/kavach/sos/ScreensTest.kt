package org.kavach.sos

import android.app.Application
import android.bluetooth.BluetoothAdapter
import android.content.Context
import android.net.Uri
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.util.concurrent.TimeUnit

/** Walks through the real screens without a phone: every touch does what it says, and each page is drawn into build/screens. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w360dp-h780dp-xhdpi")
class ScreensTest {
    private val app get() = RuntimeEnvironment.getApplication() as Application
    private val hub get() = Hub.of(app)
    @Before fun set() { Hub.drop(); shadowOf(app).grantPermissions(*(SosService.needed() + listOf(android.Manifest.permission.ACCESS_FINE_LOCATION)).toTypedArray()); @Suppress("DEPRECATION") shadowOf(BluetoothAdapter.getDefaultAdapter()).setEnabled(true); app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().clear().putString("desk", NOWHERE).putBoolean("welcomed", true).putBoolean("about", true).commit(); hub.reach.ask = { false } }
    @After fun drop() = Hub.drop()

    private fun start(): MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get().also { rest(6000) }
    /** Most of these tests are about the SOS. */
    private fun open() = start().also { a -> if (all(a.window.decorView).any { it.isShown && it.contentDescription == a.getString(R.string.open_sos) }) touch(a, R.string.open_sos) }
    private companion object { const val NOWHERE = "http://127.0.0.1:9" }
    private fun rest(ms: Long = 1600) = shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
    /** Wet fingers need big targets, and a screen reader needs a name for each. */
    private fun check(a: MainActivity, page: String) {
        val d = a.resources.displayMetrics.density
        for (v in all(a.window.decorView).filter { it.isClickable && it.isShown && it.width > 0 && it !is android.widget.EditText }) {
            val name = v.contentDescription?.toString() ?: (v as? android.widget.TextView)?.text?.toString() ?: all(v).filterIsInstance<android.widget.TextView>().joinToString(" ") { it.text }
            assertTrue("$page: a control without a name, ${v.javaClass.simpleName}", name.isNotBlank())
            if (v !is android.widget.Switch) assertTrue("$page: '$name' is only ${(v.width / d).toInt()} x ${(v.height / d).toInt()} dp", v.width / d >= 47.5 && v.height / d >= 47.5)
        }
        for (v in all(a.window.decorView).filterIsInstance<android.widget.TextView>().filter { it.isShown && it.layout != null && it !is android.widget.EditText }) {
            assertTrue("$page: '${v.text}' is cut off", v.layout.height <= v.height - v.compoundPaddingTop - v.compoundPaddingBottom + 2 * d)
            for (i in 0 until v.layout.lineCount) assertEquals("$page: '${v.text}' ends in dots", 0, v.layout.getEllipsisCount(i))
        }
    }
    private fun shot(a: MainActivity, name: String) {
        check(a, name); draw(a, name)
    }
    private fun draw(a: MainActivity, name: String) {
        val v = a.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(Canvas(b))
        File("build/screens").mkdirs(); File("build/screens/$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    private fun all(v: View): List<View> = listOf(v) + if (v is ViewGroup) (0 until v.childCount).flatMap { all(v.getChildAt(it)) } else emptyList()
    private fun find(a: MainActivity, words: String) = all(a.window.decorView).filter { it.isClickable && it.isShown && (it.contentDescription?.toString() == words || (it as? android.widget.TextView)?.text?.toString() == words) }.also { assertTrue("Nothing to touch says: $words", it.isNotEmpty()) }.last()
    private fun touch(a: MainActivity, id: Int) = touch(a, a.getString(id))
    private fun touch(a: MainActivity, words: String) { find(a, words).performClick(); rest() }
    private fun says(a: MainActivity, words: String) = all(a.window.decorView).any { it.isShown && (it as? android.widget.TextView)?.text?.toString() == words }
    private fun hear(id: Int, people: Int, lat: Double, where: Where, hops: Int = 0) = hub.relay.hear(Packet.encode(Sos(id, System.currentTimeMillis() - 7 * 60_000, lat, 78.4947, 8, people, true, depth = Depth.WAIST, where = where, hops = hops)), "p$id", -60)
    private fun answer(a: Answer) { hub.relay.hear(Packet.answers(listOf(hub.relay.mine!!.sos.id to a)), "desk", -50); hub.changed(true); rest(3200) }

    private fun walk(tag: String) {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putBoolean("welcomed", false).commit()
        var a = open(); rest(3500); shot(a, "$tag-1-welcome")
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putBoolean("welcomed", true).commit()
        a = open(); shot(a, "$tag-2-home"); touch(a, R.string.my_reports); shot(a, "$tag-2-no-desk"); touch(a, a.getString(R.string.open_sos))
        touch(a, R.string.sos_action); assertNotNull(hub.relay.mine); shot(a, "$tag-3-people")
        val people = a.resources.getQuantityString(R.plurals.people, 6, 6); touch(a, people); assertEquals(6, hub.relay.mine!!.sos.people); shot(a, "$tag-4-where")
        hub.relay.hear(Packet.encode(hub.relay.mine!!.sos.copy(hops = 1)), "n1", -60); hub.relay.hear(Packet.encode(hub.relay.mine!!.sos.copy(hops = 2)), "n2", -60); hub.changed()
        touch(a, R.string.roof); assertEquals(Where.ROOF, hub.relay.mine!!.sos.where); shot(a, "$tag-5-water")
        touch(a, R.string.waist); assertEquals(Depth.WAIST, hub.relay.mine!!.sos.depth); shot(a, "$tag-6-move")
        touch(a, R.string.move_no); assertTrue(hub.relay.mine!!.sos.vulnerable); shot(a, "$tag-7-done")
        answer(Answer.RECEIVED); assertTrue(says(a, a.getString(R.string.desk_has_it))); shot(a, "$tag-8-received")
        answer(Answer.SENT); assertTrue(says(a, a.getString(R.string.crew_coming))); shot(a, "$tag-9-crew")
        assertEquals(Priority.CRITICAL, hub.relay.mine!!.sos.priority)
    }
    @Test fun `day, English`() = walk("en")
    @Test @Config(qualifiers = "w360dp-h780dp-night-xhdpi") fun `night, English`() = walk("night")
    @Test @Config(qualifiers = "te-w360dp-h780dp-xhdpi") fun `day, Telugu`() = walk("te")
    @Test @Config(qualifiers = "hi-w320dp-h640dp-xhdpi") fun `small phone, Hindi`() = walk("hi-small")
    @Test fun `very large letters`() { RuntimeEnvironment.setFontScale(1.3f); walk("large") }

    /** The moments that move, frame by frame: holding the button, the red growing, the desk's answer. */
    @Test @Config(qualifiers = "w360dp-h780dp-mdpi") fun film() {
        val a = open(); val b = all(a.window.decorView).filterIsInstance<SosButton>().single()
        org.robolectric.shadows.ShadowChoreographer.setPaused(true); org.robolectric.shadows.ShadowChoreographer.setFrameDelay(java.time.Duration.ofMillis(16))
        var n = 0; val from = android.os.SystemClock.uptimeMillis(); var log = ""
        fun finger(action: Int) = b.dispatchTouchEvent(android.view.MotionEvent.obtain(0, android.os.SystemClock.uptimeMillis(), action, b.width / 2f, b.height / 2f, 0))
        fun go(ms: Long, keep: Boolean = true) { var left = ms; while (left > 0) { if (b.isAttachedToWindow) b.draw(Canvas(Bitmap.createBitmap(b.width, b.height, Bitmap.Config.ARGB_8888))); shadowOf(Looper.getMainLooper()).idleFor(16, TimeUnit.MILLISECONDS); left -= 16 }; if (keep) { draw(a, "film-%02d".format(++n)); log += " $n@${android.os.SystemClock.uptimeMillis() - from}" } }
        try {
            finger(0); go(400); finger(1); go(180); go(400); assertNull("Letting go too early must not call", hub.relay.mine)
            finger(0); go(450); go(300); go(220, false); assertNotNull("Holding long enough calls", hub.relay.mine); assertTrue("Nothing may show under the red", says(a, a.getString(R.string.hold)) || says(a, a.getString(R.string.keep_holding))); go(64); go(96); go(96); go(200); go(120); go(160); go(500); finger(1)
            val h = hub.relay.mine!!; hub.relay.hear(Packet.answers(listOf(h.sos.id to Answer.RECEIVED)), "desk", -50); hub.changed(true)
            go(96); go(112); go(160); go(700); go(600); go(800)
            hub.relay.hear(Packet.answers(listOf(h.sos.id to Answer.SENT)), "desk", -50); hub.changed(true); go(500); go(500); go(1500)
        } finally { org.robolectric.shadows.ShadowChoreographer.setPaused(false) }
        println("film$log")
    }
    @Test fun `every answer can be changed, and not knowing is an answer`() {
        val a = open(); touch(a, R.string.sos_action); touch(a, R.string.ten_more); assertEquals(10, hub.relay.mine!!.sos.people); touch(a, R.string.more); touch(a, R.string.more); assertEquals(12, hub.relay.mine!!.sos.people); shot(a, "more-1-people"); touch(a, R.string.next)
        touch(a, R.string.unknown); touch(a, R.string.unknown); touch(a, R.string.move_yes); assertTrue(says(a, a.getString(R.string.tips)))
        touch(a, a.getString(R.string.q_people) + " 12"); touch(a, R.string.fewer); assertEquals(11, hub.relay.mine!!.sos.people); touch(a, R.string.next); assertTrue(says(a, a.getString(R.string.tips)))
        touch(a, R.string.change); shot(a, "more-2-what"); touch(a, R.string.earthquake).also { }; assertEquals(Hazard.EARTHQUAKE, hub.relay.mine!!.sos.hazard); shot(a, "more-3-earthquake")
        for (i in 1..80) { hub.amend { it.copy(people = 1 + i % 9) }; rest(1600) }; assertEquals("The last number is kept for: we are safe", Packet.LAST - 1, hub.relay.mine!!.sos.update)
    }
    @Test fun `when only the desk says safe, the phone asks, and a no makes a new call that everybody hears`() {
        val a = open(); touch(a, R.string.sos_action); hub.amend { it.copy(people = 3, where = Where.ROOF, depth = Depth.WAIST) }; val first = hub.relay.mine!!.sos
        assertEquals("The highest signs are free for calling again", 0, first.id ushr 28)
        hub.relay.mine!!.answer = Answer.SAFE; hub.changed(); rest(600)
        assertTrue(says(a, a.getString(R.string.all_safe_q))); assertFalse("Nobody may be sent home by the desk alone", says(a, a.getString(R.string.done))); shot(a, "more-11-all-safe")
        touch(a, R.string.still_here); val next = hub.relay.mine!!.sos
        assertEquals(first.id or (1 shl 28), next.id); assertEquals(Answer.NONE, hub.relay.mine!!.answer); assertEquals("What is known stays known", listOf(3, Where.ROOF, Depth.WAIST, false), listOf(next.people, next.where, next.depth, next.safe))
        assertTrue(says(a, a.getString(R.string.calling))); assertTrue("It is in the air again", hub.relay.round().any { p -> p != null && Packet.decode(p, System.currentTimeMillis())?.id == next.id }); shot(a, "more-12-still-here")
        hub.relay.mine!!.answer = Answer.SAFE; hub.changed(); rest(600); touch(a, R.string.yes_all)
        assertTrue(hub.relay.mine!!.sos.safe); assertTrue("The desk hears that it is true", hub.relay.round().any { p -> p != null && Packet.decode(p, System.currentTimeMillis())?.safe == true })
        touch(a, R.string.done); assertNull(hub.relay.mine)
    }
    @Test fun `we are safe asks once, tells the desk and clears the page`() {
        val a = open(); touch(a, R.string.sos_action); touch(a, R.string.we_are_safe); assertFalse(hub.relay.mine!!.sos.safe)
        val d = org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog(); d.getButton(android.app.AlertDialog.BUTTON_POSITIVE).performClick(); rest(); assertTrue(hub.relay.mine!!.sos.safe); assertEquals(Packet.LAST, hub.relay.mine!!.sos.update); shot(a, "more-4-safe")
        touch(a, R.string.done); assertNull(hub.relay.mine); assertFalse("My own finished call is not somebody nearby", says(a, a.getString(R.string.near_you))); assertTrue(says(a, a.getString(R.string.hold))); assertEquals(1, hub.relay.round().filterNotNull().mapNotNull { Packet.decode(it, System.currentTimeMillis()) }.count { it.safe })
    }
    @Test fun `calls of others are listed`() {
        hear(0x11112222, 4, 17.3812, Where.ROOF); hear(0x33334444, 2, 17.3790, Where.VEHICLE, 2); hub.relay.hear(Packet.answers(listOf(0x33334444 to Answer.RECEIVED)), "desk", -50)
        val m = app.getSystemService(android.location.LocationManager::class.java); shadowOf(m).setLastKnownLocation("gps", android.location.Location("gps").apply { latitude = 17.3797; longitude = 78.4930; accuracy = 6f; time = System.currentTimeMillis() })
        val a = open(); shot(a, "more-5-home-near"); touch(a, a.getString(R.string.near_you) + ": 2"); shot(a, "more-6-near"); assertTrue(says(a, "2222")); @Suppress("DEPRECATION") a.onBackPressed(); rest(); assertTrue(says(a, a.getString(R.string.hold)))
    }
    @Test fun `the page never promises a way that does not lead to the desk`() {
        val c = app.getSystemService(android.net.ConnectivityManager::class.java); val n = org.robolectric.shadows.ShadowNetworkCapabilities.newInstance(); shadowOf(n).addCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED); shadowOf(c).setNetworkCapabilities(c.activeNetwork, n)
        var a = open(); assertFalse(says(a, a.getString(R.string.way3))); assertTrue(says(a, a.getString(R.string.way0))); shot(a, "more-9-no-desk")
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putString("desk", "https://desk.example").commit(); a = open(); assertFalse("An address alone is no way to the desk", says(a, a.getString(R.string.way3)))
        hub.reach.ask = { true }; hub.reach.saw(); rest(); assertTrue(says(a, a.getString(R.string.way3))); shot(a, "more-10-internet")
    }
    @Test fun `Bluetooth off is said and can be fixed`() { @Suppress("DEPRECATION") shadowOf(BluetoothAdapter.getDefaultAdapter()).setEnabled(false); val a = open(); shot(a, "more-7-off"); touch(a, R.string.turn_on); assertEquals(BluetoothAdapter.ACTION_REQUEST_ENABLE, shadowOf(a).nextStartedActivityForResult.intent.action) }
    @Test fun `settings keep only a safe address`() {
        val a = open(); touch(a, R.string.settings); shot(a, "more-8-settings"); val f = all(a.window.decorView).filterIsInstance<android.widget.EditText>().first()
        f.setText("http://evil.example"); touch(a, R.string.save); assertEquals(NOWHERE, hub.reach.address); assertNotNull(f.error)
        f.setText("https://desk.example/"); touch(a, R.string.save); assertEquals("https://desk.example", hub.reach.address)
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putString("desk", " ").commit(); assertEquals("Without a setting it is the server", Reach.SERVER, hub.reach.address)
    }
    @Test fun `a call survives a restart of the app`() {
        var a = open(); touch(a, R.string.sos_action); touch(a, a.resources.getQuantityString(R.plurals.people, 3, 3)); val id = hub.relay.mine!!.sos.id
        Hub.drop(); a = open(); assertEquals(id, hub.relay.mine!!.sos.id); assertEquals(3, hub.relay.mine!!.sos.people); assertTrue(says(a, a.getString(R.string.q_where)))
    }
    private fun web(a: MainActivity) = all(a.window.decorView).filterIsInstance<android.webkit.WebView>().single()
    @Test fun `the residents' page is part of the app, and a call is one touch away and stays in sight`() {
        hub.reach.ask = { true }; hub.reach.saw(); val a = start(); val w = web(a); val s = shadowOf(w)
        assertEquals("$NOWHERE/resident?city=hyderabad&pehara=jal&app=1#home", s.lastLoadedUrl)
        s.webViewClient.onPageCommitVisible(w, s.lastLoadedUrl); rest(); shot(a, "more-13-residents")
        s.webViewClient.doUpdateVisitedHistory(w, s.lastLoadedUrl.replace("#home", "#reports"), false); rest(); assertTrue(find(a, a.getString(R.string.my_reports)).isSelected)
        assertTrue("Another address never opens inside", s.webViewClient.shouldOverrideUrlLoading(w, Uri.parse("https://evil.example/resident").let { u -> object : android.webkit.WebResourceRequest { override fun getUrl() = u; override fun isForMainFrame() = true; override fun isRedirect() = false; override fun hasGesture() = true; override fun getMethod() = "GET"; override fun getRequestHeaders() = emptyMap<String, String>() } }))
        touch(a, R.string.open_sos); assertTrue(says(a, a.getString(R.string.hold))); touch(a, R.string.sos_action); val id = hub.relay.mine!!.sos.id
        for (x in listOf(R.string.unknown, R.string.unknown, R.string.unknown, R.string.move_yes)) touch(a, x)
        touch(a, R.string.speak); assertEquals("location.hash='#speak'", s.lastEvaluatedJavascript); assertTrue("The call stays in sight", says(a, a.getString(R.string.calling))); shot(a, "more-14-calling")
        touch(a, R.string.home); touch(a, R.string.my_reports); touch(a, R.string.calling); assertEquals("The same call goes on", id, hub.relay.mine!!.sos.id); assertTrue(says(a, a.getString(R.string.tips)))
    }
    @Test fun `without the desk the app opens on the SOS, and the page says so`() {
        val a = start(); val w = web(a); val s = shadowOf(w)
        val r = object : android.webkit.WebResourceRequest { override fun getUrl() = Uri.parse(s.lastLoadedUrl); override fun isForMainFrame() = true; override fun isRedirect() = false; override fun hasGesture() = false; override fun getMethod() = "GET"; override fun getRequestHeaders() = emptyMap<String, String>() }
        s.webViewClient.onReceivedHttpError(w, r, android.webkit.WebResourceResponse("text/html", "utf-8", 530, "Dead", null, null)); rest(); assertTrue(says(a, a.getString(R.string.hold)))
        touch(a, R.string.home); rest(21_000); assertTrue(says(a, a.getString(R.string.no_desk))); shot(a, "more-15-no-desk"); touch(a, R.string.try_again); assertFalse(says(a, a.getString(R.string.no_desk))); rest(6000); assertTrue(says(a, a.getString(R.string.weak)))
        assertTrue("A lost page never takes the app down", s.webViewClient.onRenderProcessGone(web(a), object : android.webkit.RenderProcessGoneDetail() { override fun didCrash() = false; override fun rendererPriorityAtExit() = 0 })); rest(); assertTrue(says(a, a.getString(R.string.no_desk)))
    }
    /** The opening, picture by picture, on the way to the residents' page and to the SOS of a dark phone. */
    private fun opened(tag: String, web: Boolean) {
        org.robolectric.shadows.ShadowChoreographer.setPaused(true); org.robolectric.shadows.ShadowChoreographer.setFrameDelay(java.time.Duration.ofMillis(16))
        try {
            val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); fun flying() = all(a.window.decorView).any { it is Opening }
            assertTrue(flying()); if (web) web(a).let { w -> shadowOf(w).run { webViewClient.onPageCommitVisible(w, lastLoadedUrl) } }
            var n = 0; while (flying() && n < 60) { repeat(6) { shadowOf(Looper.getMainLooper()).idleFor(16, TimeUnit.MILLISECONDS) }; draw(a, "open-$tag-%02d".format(++n)) }
            assertFalse("It ends", flying()); assertTrue("It is short: ${n * 96} ms", n * 96 < 3200); println("opening $tag $n")
            assertEquals("The logo is in its place", 1f, a.window.decorView.findViewWithTag<View>("logo").alpha)
        } finally { org.robolectric.shadows.ShadowChoreographer.setPaused(false) }
    }
    @Test @Config(qualifiers = "w360dp-h780dp-night-mdpi") fun `the opening leads to the residents' page`() { hub.reach.ask = { true }; hub.reach.saw(); opened("web", true) }
    @Test @Config(qualifiers = "w360dp-h780dp-night-mdpi") fun `the opening leads to the SOS, and a call for help does not wait for it`() {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putString("desk", "https://desk.example").commit(); opened("sos", false)
        hub.call(Hazard.FLOOD); val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); assertFalse(all(a.window.decorView).any { it is Opening })
    }
    @Test fun `a voice message goes with the SOS until the desk has it`() {
        val a = open(); touch(a, R.string.sos_action); for (x in listOf(R.string.unknown, R.string.unknown, R.string.unknown, R.string.move_yes)) touch(a, x)
        assertTrue(says(a, a.getString(R.string.voice_add))); shot(a, "more-16-voice"); val id = hub.relay.mine!!.sos.id
        hub.voice.keep(id, ByteArray(1234) { it.toByte() }); hub.changed(); rest(); assertTrue(says(a, a.getString(R.string.voice_way)))
        val p = hub.voice.open!!.pieces; assertEquals(listOf(7, 211, 45), listOf(p.size, p[0].size, p[6].size)); assertEquals("4b31" + Packet.hex(ByteArray(4) { i -> (id ushr (24 - 8 * i)).toByte() }) + "000706", Packet.hex(p[6]).take(18))
        hub.voice.arrived(id, 3); assertNotNull("Only this recording counts", hub.voice.open); hub.voice.arrived(id, 0); rest(); assertNull(hub.voice.open); assertTrue(says(a, a.getString(R.string.voice_there))); shot(a, "more-17-voice-there")
        Hub.drop(); assertNull("It is not sent again after a restart", hub.voice.open); hub.close(); assertFalse(hub.voice.any)
    }
    @Test fun `one touch asks for a call, and the button says so for a while`() {
        assertEquals("4b3312345678000000000000000000000000fb3a", Packet.hex(Packet.wish(0x12345678)))
        val a = open(); touch(a, R.string.call_me); assertTrue(hub.wished()); assertTrue(says(a, a.getString(R.string.rings))); shot(a, "more-18-call"); hub.wishedAt -= 24_000; rest(4000); // the app reads the real clock, which a test cannot move
        assertTrue(says(a, a.getString(R.string.call_me)))
        touch(a, R.string.home); assertTrue(says(a, a.getString(R.string.call_me))); shot(a, "more-19-call-home")
    }

    private fun warn(id: Int, hazard: Hazard, level: Level, km: Double, value: Double, test: Boolean = false, update: Int = 0) { hub.relay.hear(Warning.encode(Warning(id, System.currentTimeMillis() + 6 * 3600_000, 17.3753, 78.4983, km, hazard, level, test, value, 0, update)), "desk", -50); hub.changed(true); rest(2500) }
    private fun warnings(tag: String) {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putBoolean("welcomed", true).commit()
        val a = open(); touch(a, R.string.alerts); assertTrue(says(a, a.getString(R.string.calm_title))); shot(a, "$tag-w1-calm")
        hub.stood(17.379, 78.495); warn(1, Hazard.FLOOD, Level.DANGER, 3.5, 6.4); assertTrue(says(a, a.getString(R.string.in_area))); shot(a, "$tag-w2-inside")
        hub.stood(17.45585, 78.66667); warn(1, Hazard.FLOOD, Level.DANGER, 3.5, 6.4, update = 1); warn(2, Hazard.CYCLONE, Level.READY, 46.0, 112.0, true); shot(a, "$tag-w3-two")
        warn(1, Hazard.FLOOD, Level.OVER, 3.5, 6.4, update = 2); warn(2, Hazard.CYCLONE, Level.OVER, 46.0, 112.0, true, 1); assertTrue(says(a, a.getString(R.string.calm_title)))
    }
    @Test fun `warnings, English`() = warnings("en")
    @Test @Config(qualifiers = "w360dp-h780dp-night-xhdpi") fun `warnings, night`() = warnings("night")
    @Test @Config(qualifiers = "te-w360dp-h780dp-xhdpi") fun `warnings, Telugu`() = warnings("te")
    @Test @Config(qualifiers = "hi-w320dp-h640dp-xhdpi") fun `warnings, small phone, Hindi`() = warnings("hi-small")
    @Test fun `a warning is told once by a notification, again when it changes, and survives a restart`() {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putBoolean("welcomed", true).commit()
        val n = shadowOf(app.getSystemService(android.app.NotificationManager::class.java)); val service = Robolectric.buildService(SosService::class.java).create().startCommand(0, 1)
        hub.stood(17.379, 78.495); warn(9, Hazard.FLOOD, Level.DANGER, 3.5, 6.4)
        val told = n.getNotification(10)!!; assertEquals("alarm", told.channelId)
        assertEquals("Flood. Danger. Act now.", told.extras.getString("android.title")); assertTrue(told.extras.getString("android.text")!!.startsWith("You are inside the danger area"))
        app.getSystemService(android.app.NotificationManager::class.java).cancel(10); warn(9, Hazard.FLOOD, Level.DANGER, 3.5, 6.4); assertNull("not twice", n.getNotification(10))
        Hub.drop(); assertEquals(1, hub.relay.warnings.running().size); assertTrue(hub.relay.warnings.running().single().seen)
        service.destroy()
    }
    @Test fun `far from a danger the phone does not ring like an alarm`() {
        val n = shadowOf(app.getSystemService(android.app.NotificationManager::class.java)); val service = Robolectric.buildService(SosService::class.java).create().startCommand(0, 1)
        hub.stood(17.45585, 78.66667); warn(8, Hazard.FLOOD, Level.DANGER, 3.5, 6.4, true); val told = n.getNotification(10)!!
        assertEquals("loud", told.channelId); assertEquals("Test: Flood. Danger. Act now.", told.extras.getString("android.title")); service.destroy()
    }
    @Test fun `the desk's list of warnings is read`() {
        val w = hub.reach.read("""{"now":1,"alerts":[{"id":4294967294,"hazard":"cyclone","level":1,"center":{"lat":17.385,"lng":78.4867},"km":46,"place":"All of Hyderabad","value":null,"test":true,"sentAt":1,"until":2000,"update":3},{"id":5,"hazard":"later","level":1,"center":{"lat":1,"lng":1},"km":1,"place":"x","value":1,"test":false,"until":1,"update":0}]}""").single()
        assertEquals(Warning(-2, 2000, 17.385, 78.4867, 46.0, Hazard.CYCLONE, Level.READY, true, null, 0, 3, "All of Hyderabad"), w)
    }

    private fun about(tag: String) {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putBoolean("welcomed", true).remove("about").commit()
        val a = start(); assertTrue(says(a, a.getString(R.string.about_you))); shot(a, "$tag-a1-empty")
        val fields = all(a.window.decorView).filterIsInstance<android.widget.EditText>(); fields[0].setText("Ravi Kumar"); fields[1].setText("34"); fields[2].setText("+919000000000")
        touch(a, R.string.n_medicine); touch(a, R.string.n_walk); touch(a, R.string.n_walk); shot(a, "$tag-a2-filled"); touch(a, R.string.save)
        assertEquals(Who("Ravi Kumar", 34, setOf(Need.MEDICINE)), hub.about()); assertFalse(says(a, a.getString(R.string.about_you)))
        val b = start(); assertFalse("asked only once", says(b, b.getString(R.string.about_why)))
    }
    @Test fun `about you, English`() = about("en")
    @Test @Config(qualifiers = "te-w360dp-h780dp-xhdpi") fun `about you, Telugu`() = about("te")
    @Test @Config(qualifiers = "hi-w320dp-h640dp-xhdpi") fun `about you, small phone, Hindi`() = about("hi-small")
    @Test fun `about you, very large letters at night`() { RuntimeEnvironment.setFontScale(1.3f); about("large") }
    @Test fun `it can be skipped, and added later in the settings or during a call`() {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().remove("about").commit()
        val a = start(); touch(a, R.string.skip); assertTrue(hub.about().empty); hub.call(Hazard.FLOOD); hub.amend { it.copy(people = 2, where = Where.ROOF, depth = Depth.KNEE) }; hub.asked += "MOVE"; val b = start(); rest(2000)
        touch(b, b.getString(R.string.my_name) + ": " + b.getString(R.string.add_name)); all(b.window.decorView).filterIsInstance<android.widget.EditText>()[0].setText("Asha"); touch(b, R.string.save); rest(3000)
        assertEquals("Asha", hub.about().name); assertNotNull(hub.relay.mine); assertTrue("back at the call", says(b, "Asha")); shot(b, "more-20-call-name")
    }

    @Test fun `without a setting the app uses the server, the cable when only that answers, and returns to the server`() {
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putString("desk", "").commit(); val asked = java.util.Collections.synchronizedList(ArrayList<String>()); var alive = setOf(Reach.CABLE)
        assertNotEquals(Reach.SERVER, Reach.CABLE); assertEquals(Reach.SERVER, hub.reach.address)
        hub.reach.ask = { where -> asked += where; where in alive }
        fun look() { org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(30)); Thread.sleep(3100); hub.reach.look(); Thread.sleep(300); rest(200) }
        look(); assertEquals(listOf(Reach.SERVER, Reach.CABLE), asked.toList()); assertEquals(Reach.CABLE, hub.reach.address); assertTrue(hub.reach.desk())
        alive = setOf(Reach.SERVER, Reach.CABLE); Thread.sleep(7000); look(); assertEquals(Reach.SERVER, hub.reach.address); assertTrue(hub.reach.desk())
        alive = emptySet(); Thread.sleep(7000); look(); assertEquals("ready for the next try", Reach.SERVER, hub.reach.address); assertFalse(hub.reach.desk())
        app.getSharedPreferences("kavach", Context.MODE_PRIVATE).edit().putString("desk", "https://desk.example").commit(); assertEquals("a setting always wins", "https://desk.example", hub.reach.address)
    }
}
