package org.kavach.sos

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.*
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.telephony.SmsManager
import android.telephony.TelephonyManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.concurrent.Executors

/** The two normal ways to the desk: internet, and a text message when there is signal but no internet. */
class Reach(private val ctx: Context, private val relay: Relay, private val prefs: SharedPreferences, private val voice: Voice, private val changed: () -> Unit) {
    enum class Sms { NONE, NO_NUMBER, NOT_ALLOWED, SENDING, SENT, FAILED }
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newSingleThreadExecutor()
    private val session = ByteArray(24).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    var sms = Sms.NONE; private set
    /** When the desk answered through the internet last. */
    var deskAt = 0L; private set
    private var busy = false
    private var askedAt = 0L

    /** Without a setting it is Pehara's server, and the computer on the USB cable when only that one answers. */
    val address get() = set().ifEmpty { usual }
    private fun set() = prefs.getString("desk", "")!!.trim().trimEnd('/')
    @Volatile private var usual = SERVER
    /** The address that answered, and when. An address alone promises nothing: the cable may be out, or the link dead. */
    private var seen = "" to 0L
    fun desk() = seen.first == address && System.currentTimeMillis() - seen.second < 30_000
    fun reachable() = internet() || local || set().isEmpty()
    internal fun saw(where: String = address) { val news = !desk(); seen = where to System.currentTimeMillis(); if (news) changed() }
    private val look = Executors.newSingleThreadExecutor()
    private var looking = false
    /** Tests answer here instead of the network. */
    internal var ask: (String) -> Boolean = { where -> (URL("$where/resident.webmanifest").openConnection() as HttpURLConnection).run { connectTimeout = 5000; readTimeout = 5000; instanceFollowRedirects = false; try { responseCode == 200 } finally { disconnect() } } }
    private var lookedAt = 0L
    /** Asks for a small file of the desk. Runs only while the app is on the screen. */
    fun look() {
        val now = System.currentTimeMillis(); val where = address
        if (looking || !reachable() || now - lookedAt < (if (desk()) 10_000 else 3000)) return
        looking = true; lookedAt = now
        look.execute {
            var found = where; var ok = false
            // The server is asked first every time, so the app returns to it as soon as it can.
            for (w in if (set().isEmpty()) listOf(SERVER, CABLE) else listOf(where)) if (runCatching { ask(w) }.getOrDefault(false)) { found = w; ok = true; break }
            main.post { looking = false; if (set().isEmpty()) usual = if (ok) found else SERVER; if (ok) saw(found) else if (desk()) { seen = "" to 0L; changed() } }
        }
    }
    val number get() = prefs.getString("number", "")!!.filter { it.isDigit() || it == '+' }
    fun internet(): Boolean {
        val c = ctx.getSystemService(ConnectivityManager::class.java) ?: return false
        return c.getNetworkCapabilities(c.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    }
    fun signal(): Boolean {
        if (Settings.Global.getInt(ctx.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1) return false
        val t = ctx.getSystemService(TelephonyManager::class.java) ?: return false
        return t.simState == TelephonyManager.SIM_STATE_READY && t.networkOperator.isNotEmpty()
    }
    private val local get() = address.startsWith("http://127.0.0.1") || address.startsWith("http://localhost")
    fun deskReachable() = System.currentTimeMillis() - deskAt < 90_000

    /** Brings my own SOS and the ones I carry to the desk. Runs often, and asks again only when something is open. */
    fun tick() {
        text(); speak(); warnings()
        if (busy || !reachable()) return
        val all = listOfNotNull(relay.mine) + if (relay.helps) relay.held.values else emptyList()
        val fresh = all.filter { it.brought < it.sos.update }
        // Also after the desk said "safe": whether that is true is the one thing it still has to hear.
        val open = all.filter { if (it === relay.mine) it.answer != Answer.SAFE || it.brought < it.sos.update else it.answer == Answer.NONE }
        val now = System.currentTimeMillis()
        val name = relay.mine?.takeIf { !it.sos.safe && it.named != Who.edition(prefs) && !Who.of(prefs).empty }
        if (fresh.isEmpty() && name == null && (open.isEmpty() || now - askedAt < 20_000) || now - askedAt < 3000) return
        val send = (fresh + open).distinct().take(40).map { it to it.sos }
        val edition = Who.edition(prefs); val about = send.flatMap { (h, s) -> if (h === relay.mine) relay.me(s.id) else h.parts.values }.take(50 - send.size)
        busy = true; askedAt = now; val where = address
        work.execute {
            val got = runCatching { post(send.map { Packet.hex(Packet.encode(it.second)) } + about.map(Packet::hex)) }
            main.post {
                busy = false
                got.onSuccess { list ->
                    deskAt = System.currentTimeMillis(); seen = where to deskAt
                    send.forEachIndexed { i, (h, s) ->
                        val a = list.getOrNull(i) ?: Answer.NONE
                        if (a != Answer.NONE) { h.brought = maxOf(h.brought, s.update); h.answerAt = deskAt; if (a > h.answer) { h.answer = a; h.newsAt = deskAt } }
                    }
                    relay.mine?.let { if (it.answer != Answer.NONE && send.any { (h, _) -> h === it }) { it.named = edition; number(it) } }
                    changed()
                }.onFailure { Log.w(Air.TAG, "desk: ${it.message}") }
            }
        }
    }
    /** The number to call back on. Bluetooth can be heard by anybody, so it goes only this way. */
    private fun number(h: Relay.Held) {
        val n = prefs.getString("myPhone", "")!!; if (h.numbered || n.count { it.isDigit() } !in 8..15) return
        h.numbered = true; val where = address; val id = h.sos.id
        look.execute { val ok = runCatching { (URL("$where/api/v1/resident/sos/phone").openConnection() as HttpURLConnection).run { requestMethod = "POST"; connectTimeout = 5000; readTimeout = 5000; doOutput = true; setRequestProperty("content-type", "application/json"); setRequestProperty("x-session-id", session)
            try { outputStream.use { it.write(JSONObject().put("id", "%08x".format(id)).put("number", n).toString().toByteArray()) }; responseCode == 200 } finally { disconnect() } } }.getOrDefault(false)
            if (!ok) main.postDelayed({ h.numbered = false }, 15_000) }
    }
    /** The same wish as by Bluetooth. The desk rings once. */
    fun callMe(id: Int) { if (!reachable()) return; val where = address
        look.execute { runCatching { (URL("$where/api/v1/resident/call").openConnection() as HttpURLConnection).run { requestMethod = "POST"; connectTimeout = 4000; readTimeout = 4000; doOutput = true; setRequestProperty("content-type", "application/json"); setRequestProperty("x-session-id", session)
            try { outputStream.use { it.write("{\"wish\":${id.toLong() and 0xFFFFFFFFL}}".toByteArray()) }; responseCode } finally { disconnect() } } } } }
    private var warnedAt = 0L
    /** Asks the desk for warnings. Quick while the app is open, slower in a pocket. */
    private fun warnings() {
        val now = System.currentTimeMillis()
        if (!reachable() || now - warnedAt < (if (SosService.open) 4000 else 12_000)) return
        warnedAt = now; val where = address
        look.execute {
            val got = runCatching { (URL("$where/api/v1/alerts").openConnection() as HttpURLConnection).run { connectTimeout = 5000; readTimeout = 5000; instanceFollowRedirects = false; setRequestProperty("x-session-id", session)
                try { if (responseCode != 200) error("answered $responseCode"); read(inputStream.bufferedReader().readText()) } finally { disconnect() } } }.getOrNull() ?: return@execute
            main.post { var news = false; for (w in got) if (relay.warnings.take(w, null)) news = true; if (news) changed() }
        }
    }
    internal fun read(text: String): List<Warning> {
        val list = JSONObject(text).getJSONArray("alerts")
        return (0 until list.length()).mapNotNull { i -> val o = list.getJSONObject(i); val c = o.getJSONObject("center")
            Warning(o.getLong("id").toInt(), o.getLong("until"), c.getDouble("lat"), c.getDouble("lng"), o.getDouble("km"), Hazard.entries.firstOrNull { it.name.equals(o.getString("hazard"), true) } ?: return@mapNotNull null,
                Level.entries.getOrNull(o.getInt("level")) ?: return@mapNotNull null, o.optBoolean("test"), if (o.isNull("value")) null else o.getDouble("value"), 0, o.getInt("update"), o.optString("place")) }
    }
    private var speaking = false
    private var spokeAt = 0L
    /** The recording in one piece, as soon as the desk has the SOS it belongs to. */
    private fun speak() {
        val c = voice.open ?: return; val now = System.currentTimeMillis()
        if (speaking || !reachable() || relay.mine?.answer == Answer.NONE || now - spokeAt < 4000) return
        speaking = true; spokeAt = now; val where = address
        look.execute {
            val ok = runCatching { (URL("$where/api/v1/resident/sos/voice?id=%08x&take=%d".format(c.id, c.take)).openConnection() as HttpURLConnection).run {
                requestMethod = "POST"; connectTimeout = 6000; readTimeout = 10_000; doOutput = true; instanceFollowRedirects = false; setRequestProperty("content-type", "audio/ogg"); setRequestProperty("x-session-id", session)
                try { outputStream.use { it.write(c.sound) }; responseCode == 200 } finally { disconnect() } } }.getOrDefault(false)
            main.post { speaking = false; if (ok) voice.arrived(c.id, c.take) }
        }
    }
    private fun post(packets: List<String>): List<Answer> {
        val c = URL("$address/api/v1/resident/sos").openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.connectTimeout = 6000; c.readTimeout = 6000; c.doOutput = true; c.instanceFollowRedirects = false
            c.setRequestProperty("content-type", "application/json"); c.setRequestProperty("x-session-id", session)
            c.outputStream.use { it.write(JSONObject().put("packets", JSONArray(packets)).toString().toByteArray()) }
            if (c.responseCode != 200) error("answered ${c.responseCode}")
            val list = JSONObject(c.inputStream.bufferedReader().readText()).getJSONArray("answers")
            return (0 until list.length()).map { i -> Answer.entries.firstOrNull { it.name.equals(list.getJSONObject(i).getString("answer"), true) } ?: Answer.NONE }
        } finally { c.disconnect() }
    }

    // ---- Text message ----
    private var textAt = 0L
    private var texts = 0
    private var register = false
    fun fresh() { sms = Sms.NONE; textAt = 0; texts = 0 }
    /** One message a little after the last change, never more than four for one SOS. */
    @SuppressLint("UnspecifiedRegisterReceiverFlag")
    private fun text() {
        val h = relay.mine ?: return
        val now = System.currentTimeMillis()
        if (h.texted >= h.sos.update || h.answer != Answer.NONE && h.texted >= 0 || deskReachable() || (desk() || internet() && !local) && now - h.firstAt < 12_000 || !signal()) return
        if (number.isEmpty()) { sms = Sms.NO_NUMBER; return }
        if (ctx.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) { sms = Sms.NOT_ALLOWED; return }
        // The first message leaves at once, with whatever is known. A change waits until nobody has typed for 20 seconds.
        if (texts >= 4 || now - textAt < (if (sms == Sms.FAILED) 30_000 else 20_000) || texts > 0 && now - h.newsAt < 20_000) return
        val update = h.sos.update
        textAt = now; texts++; sms = Sms.SENDING
        if (!register) {
            register = true
            val done = object : BroadcastReceiver() {
                override fun onReceive(c: Context, i: Intent) {
                    val ok = resultCode == Activity.RESULT_OK
                    sms = if (ok) Sms.SENT else Sms.FAILED
                    if (ok) relay.mine?.let { it.texted = maxOf(it.texted, i.getIntExtra("update", 0)) } else texts--
                    Log.i(Air.TAG, "sms result $resultCode"); changed()
                }
            }
            if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(done, IntentFilter(SENT), Context.RECEIVER_NOT_EXPORTED) else ctx.registerReceiver(done, IntentFilter(SENT))
        }
        val back = PendingIntent.getBroadcast(ctx, update, Intent(SENT).setPackage(ctx.packageName).putExtra("update", update), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        runCatching { manager().sendTextMessage(number, null, Who.sms(Packet.sms(h.sos), Who.of(prefs)), back, null) }.onFailure { sms = Sms.FAILED; Log.w(Air.TAG, "sms", it) }
    }
    private fun manager(): SmsManager = if (Build.VERSION.SDK_INT >= 31) ctx.getSystemService(SmsManager::class.java) else @Suppress("DEPRECATION") SmsManager.getDefault()
    fun reply(to: String, text: String) {
        if (ctx.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) runCatching { manager().sendTextMessage(to, null, text, null, null) }
    }
    companion object { private const val SENT = "org.kavach.sos.SMS_SENT"; /** Tests set another one, so that they never call for help at a real desk on the same computer. */
        val CABLE: String = System.getProperty("pehara.cable") ?: "http://127.0.0.1:3217"
        val SERVER: String = System.getProperty("pehara.server") ?: "https://pehara.up.railway.app" }
}

/**
 * The desk's own phone receives the text messages. It puts each SOS on the air like any other phone, so the computer beside
 * it hears it by Bluetooth. The same class reads the desk's short answer on the caller's phone.
 */
class SmsIn : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action != android.provider.Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = android.provider.Telephony.Sms.Intents.getMessagesFromIntent(i) ?: return
        val from = parts.firstOrNull()?.originatingAddress ?: return
        val text = parts.joinToString("") { it.messageBody ?: "" }
        if (!text.contains("PEHARA ") && !text.contains("KAVACH ")) return // the second is the old name
        val hub = Hub.of(ctx)
        ANSWER.find(text)?.let { m ->
            val id = m.groupValues[1].toLong(16).toInt()
            hub.relay.mine?.takeIf { it.sos.id == id }?.let { h -> val a = Answer.entries[m.groupValues[2].toInt()]; if (a > h.answer) { h.answer = a; h.newsAt = System.currentTimeMillis() }; hub.changed() }
            return
        }
        if (!hub.prefs.getBoolean("deskPhone", false)) return
        val b = Packet.fromSms(text) ?: return
        if (hub.relay.hear(b, "sms", 0) != Relay.News.NOTHING) { Packet.decode(b, System.currentTimeMillis())?.let { hub.texters[it.id] = from; if (text.contains("KAVACH SOS")) hub.oldTexters += it.id else hub.oldTexters -= it.id }; SosService.start(ctx); hub.changed(true) }
    }
    companion object {
        val ANSWER = Regex("\\b(?:PEHARA|KAVACH) OK ([0-9A-F]{8}) ([1-3])") // the second is the old name
        fun answer(id: Int, a: Answer, old: Boolean = false) = (if (old) "KAVACH" else "PEHARA") + " OK %08X %d. ".format(id, a.ordinal) + when (a) { Answer.SENT -> "A crew is on the way."; Answer.SAFE -> "The desk has noted that you are safe."; else -> "The desk has your SOS." }
    }
}
