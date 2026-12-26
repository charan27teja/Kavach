package org.kavach.sos

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.SecureRandom

/** Everything the screen, the service and the message receiver share. It lives as long as the app's process and survives in a file. */
class Hub private constructor(val ctx: Context) {
    val prefs: SharedPreferences = ctx.getSharedPreferences("kavach", Context.MODE_PRIVATE)
    val relay = Relay({ System.currentTimeMillis() })
    val air = Air(ctx, relay) { news -> changed(news == Relay.News.CALL || news == Relay.News.UPDATE || news == Relay.News.ANSWER || news == Relay.News.WARNING) }
    val voice: Voice = Voice(ctx, relay) { changed(true) }
    val reach = Reach(ctx, relay, prefs, voice) { changed(true) }
    /** Numbers that sent an SOS to the desk's phone. Only kept in memory. */
    val texters = HashMap<Int, String>()
    /** Who texted with the first version of the app. It understands only an answer with the old name. */
    val oldTexters = HashSet<Int>()
    private val answered = HashMap<Int, Answer>()
    private val file = File(ctx.filesDir, "sos.json")
    private val main = Handler(Looper.getMainLooper())
    val listeners = LinkedHashSet<() -> Unit>()
    /** Questions that were answered with "I don't know", so that they are not asked again. */
    val asked = HashSet<String>()

    init { relay.me = { id -> Who.encode(id, about(), Who.edition(prefs)) }; air.voice = { voice.open }; air.told = { id, take -> voice.arrived(id, take) }; runCatching { load() }; relay.helps = prefs.getBoolean("helps", true) }

    fun changed(news: Boolean = false) {
        if (Looper.myLooper() != Looper.getMainLooper()) { main.post { changed(news) }; return }
        if (news) { save(); air.nudge(); reach.tick() }
        for ((id, to) in texters.toMap()) relay.held[id]?.takeIf { it.answer != Answer.NONE && answered[id] != it.answer }?.let { answered[id] = it.answer; reach.reply(to, SmsIn.answer(id, it.answer, id in oldTexters)) }
        listeners.toList().forEach { it() }
    }

    /** Asks the desk to ring this phone. */
    var wishedAt = 0L; internal set
    fun callMe() { val id = 1 + SecureRandom().nextInt(Int.MAX_VALUE - 1); wishedAt = System.currentTimeMillis(); SosService.start(ctx); air.callMe(id); reach.callMe(id); changed() }
    fun wished() = System.currentTimeMillis() - wishedAt < 20_000

    // ---- About me ----
    fun about() = Who.of(prefs)
    fun about(name: String, age: Int?, phone: String, needs: Set<Need>) {
        prefs.edit().putBoolean("about", true).putString("myName", Who.clean(name) ?: "").putInt("myAge", age ?: 0).putString("myPhone", phone.filter { it.isDigit() || it == '+' }).putInt("myNeeds", needs.fold(0) { b, n -> b or (1 shl n.ordinal) }).putInt("myEdition", Who.edition(prefs) + 1 and 15).apply()
        relay.mine?.numbered = false; changed(true)
    }
    // ---- My own call ----
    fun call(hazard: Hazard) {
        if (relay.mine != null) return
        relay.mine = Relay.Held(Sos(number(), System.currentTimeMillis(), hazard = hazard), System.currentTimeMillis())
        reach.fresh(); SosService.start(ctx); changed(true)
    }
    /** The highest four signs stay free. They count how often this phone had to call again after a rescue. */
    private fun number(): Int { val r = SecureRandom(); var id = 0; while (id == 0) id = r.nextInt() and 0x0FFFFFFF; return id }
    /** The desk thinks that we are safe, but we are not. The new call keeps what is known and shows that it is the same phone again. */
    fun stillHere() {
        val old = relay.mine ?: return
        val again = (old.sos.id ushr 28) + 1; val now = System.currentTimeMillis()
        relay.mine = Relay.Held(old.sos.copy(id = if (again > 15) number() else (old.sos.id and 0x0FFFFFFF) or (again shl 28), writtenAt = now, safe = false, update = 0, hops = 0), now)
        reach.fresh(); SosService.start(ctx); changed(true)
    }
    /** Adds or corrects something. Every change gets its own number: the last version may already be in the air, and an older one must never win. */
    fun amend(automatic: Boolean = false, edit: (Sos) -> Sos) {
        val h = relay.mine ?: return
        val next = edit(h.sos)
        if (next == h.sos || h.sos.update >= Packet.LAST - (if (automatic) 35 else 1)) return
        h.sos = next.copy(update = h.sos.update + 1); h.newsAt = System.currentTimeMillis(); changed(true)
    }
    fun safe() { val h = relay.mine ?: return; h.sos = h.sos.copy(safe = true, update = Packet.LAST); h.newsAt = System.currentTimeMillis(); changed(true) }
    /** Clears my call from the screen. The "we are safe" message goes on through the others. */
    fun close() { voice.forget(); relay.mine?.let { if (it.sos.safe) { it.own = true; relay.held[it.sos.id] = it } }; relay.mine = null; changed(true) }

    private fun put(h: Relay.Held) = JSONObject().put("p", Packet.hex(Packet.encode(h.sos))).put("lat", h.sos.lat).put("lng", h.sos.lng).put("w", h.sos.writtenAt).put("f", h.firstAt).put("l", h.lastAt).put("n", h.newsAt).put("a", h.answer.ordinal).put("t", h.answerAt).put("b", h.brought).put("x", h.texted).put("o", h.own)
    private fun get(o: JSONObject): Relay.Held? {
        val s = Packet.decode(Packet.bytes(o.getString("p")), System.currentTimeMillis()) ?: return null
        return Relay.Held(s.copy(writtenAt = o.getLong("w"), lat = o.optDouble("lat").takeUnless { it.isNaN() }, lng = o.optDouble("lng").takeUnless { it.isNaN() }), o.getLong("f")).apply {
            lastAt = o.getLong("l"); newsAt = o.getLong("n"); answer = Answer.entries[o.getInt("a")]; answerAt = o.getLong("t"); brought = o.getInt("b"); texted = o.getInt("x"); own = o.optBoolean("o")
        }
    }
    private fun save() = runCatching {
        relay.forget()
        val all = JSONObject().put("held", JSONArray(relay.held.values.map(::put))).put("warnings", JSONArray(relay.warnings.held.values.map { JSONObject().put("p", Packet.hex(Warning.encode(it.it))).put("u", it.it.until).put("n", it.it.place).put("f", it.firstAt).put("a", it.newsAt).put("s", it.seen) })); relay.mine?.let { all.put("mine", put(it)) }
        // Written beside the old file and then put in its place, so that an empty battery never leaves half a file.
        val fresh = File(file.path + ".new")
        java.io.FileOutputStream(fresh).use { it.write(all.toString().toByteArray()); it.fd.sync() }
        if (!fresh.renameTo(file)) { file.delete(); fresh.renameTo(file) }
    }
    private fun load() {
        val saved = listOf(file, File(file.path + ".new")).firstOrNull { it.exists() } ?: return
        val o = JSONObject(saved.readText())
        o.optJSONObject("mine")?.let { relay.mine = get(it) }
        val list = o.getJSONArray("held")
        for (i in 0 until list.length()) get(list.getJSONObject(i))?.let { relay.held[it.sos.id] = it }
        relay.forget()
        val known = o.optJSONArray("warnings") ?: return
        for (i in 0 until known.length()) known.getJSONObject(i).let { x -> Warning.decode(Packet.bytes(x.getString("p")), System.currentTimeMillis())?.let { w -> relay.warnings.held[w.id] = Warnings.Held(w.copy(until = x.getLong("u"), place = x.optString("n")), x.getLong("f")).apply { newsAt = x.getLong("a"); seen = x.getBoolean("s") } } }
        relay.warnings.forget()
    }
    // ---- Warnings for everybody ----
    /** The place this phone was last seen at by the app. It never leaves the phone; it only tells whether a warning is about here. */
    fun stood(lat: Double, lng: Double) { prefs.edit().putString("stood", "$lat $lng ${System.currentTimeMillis()}").apply() }
    /** Null when the phone was never located, or too long ago to say anything about now. */
    fun place(): Pair<Double, Double>? { val p = prefs.getString("stood", null)?.split(" ") ?: return null; return if (System.currentTimeMillis() - p[2].toLong() < 24 * 3600_000L) p[0].toDouble() to p[1].toDouble() else null }
    companion object {
        @Volatile private var one: Hub? = null
        /** For tests: the next one starts from the file, like after a restart. */
        internal fun drop() { one = null }
        fun of(ctx: Context): Hub = one ?: synchronized(this) { one ?: Hub(ctx.applicationContext).also { one = it } }
    }
}
