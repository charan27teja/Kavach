package org.kavach.sos

import kotlin.random.Random

/** Which SOS this phone knows, and what it says next. No Android in here, so the rules can be tested on a computer. */
class Relay(private val now: () -> Long, private val chance: () -> Float = { Random.nextFloat() }) {
    class Held(var sos: Sos, val firstAt: Long) {
        var lastAt = firstAt
        /** When something changed last. News travels fast, old news slowly. */
        var newsAt = firstAt
        var answer = Answer.NONE
        var answerAt = 0L
        /** The update that the desk already got through this phone's internet or SMS. */
        var brought = -1
        var texted = -1
        var signal = 0
        /** A call of this phone that is over. It is still passed on, but it is nobody nearby. */
        var own = false
        val from = HashMap<String, Long>()
        /** Who it is, in the packets of the caller's phone. They are only passed on, never shown to the people around. */
        val parts = java.util.TreeMap<Int, ByteArray>()
        var edition = -1; var turn = 0
        /** The own name and number that the desk already got through the internet. */
        var named = -1; var numbered = false
        fun around(since: Long) = from.values.count { it >= since }
    }
    var mine: Held? = null
    val held = LinkedHashMap<Int, Held>()
    /** Off: this phone only calls for itself. */
    var helps = true
    val warnings = Warnings(now, chance)
    /** The packets about the owner of this phone, for one SOS. */
    var me: (Int) -> List<ByteArray> = { emptyList() }

    enum class News { NOTHING, HEARD, CALL, UPDATE, ANSWER, WARNING }
    fun hear(b: ByteArray, from: String, signal: Int): News {
        val t = now()
        Packet.readAnswers(b)?.let { list ->
            var news = News.NOTHING
            for ((id, a) in list) {
                val h = mine?.takeIf { it.sos.id == id } ?: held[id] ?: continue
                h.answerAt = t
                if (a > h.answer) { h.answer = a; h.newsAt = t; news = News.ANSWER }
            }
            return news
        }
        Warning.decode(b, t)?.let { return if (warnings.take(it, from)) News.WARNING else News.NOTHING }
        Who.part(b)?.let { p ->
            val h = held[p.id]?.takeIf { mine?.sos?.id != p.id } ?: return News.NOTHING
            if (p.edition != h.edition) { if (h.edition >= 0 && ((p.edition - h.edition) and 15) > 8) return News.NOTHING; h.parts.clear(); h.edition = p.edition }
            h.parts[p.index] = b
            return News.HEARD
        }
        val s = Packet.decode(b, t) ?: return News.NOTHING
        val own = mine
        if (own != null && s.id == own.sos.id) { // somebody repeats my call
            if (s.hops == 0) return News.NOTHING
            own.from[from] = t; own.lastAt = t
            return News.HEARD
        }
        if (t - s.writtenAt > OLD) return News.NOTHING
        val known = held[s.id]
        if (known == null) {
            if (held.size >= MOST) held.values.minWith(compareBy({ it.answer == Answer.NONE }, { it.lastAt })).let { held.remove(it.sos.id) }
            held[s.id] = Held(s.copy(hops = s.hops + 1), t).also { it.from[from] = t; it.signal = signal }
            return News.CALL
        }
        known.from[from] = t; known.lastAt = t; known.signal = signal
        if (known.from.size > 60) known.from.values.removeAll { t - it > CROWD_TIME }
        val hops = minOf(known.sos.hops, s.hops + 1)
        if (s.update > known.sos.update) { known.sos = s.copy(hops = hops); known.newsAt = t; return News.UPDATE }
        if (hops < known.sos.hops) known.sos = known.sos.copy(hops = hops)
        return News.HEARD
    }

    /** Whether the desk still has to hear this SOS from here. */
    private fun wanted(h: Held, t: Long) = helps && h.sos.hops <= FAR && t - h.sos.writtenAt < OLD && (h.answer == Answer.NONE || t - h.newsAt < NEWS && h.answerAt < h.newsAt)

    /** What to broadcast in the next round, one after the other. Null is a pause. Empty: nothing to say. */
    fun round(): List<ByteArray?> {
        val t = now()
        val others = ArrayList<ByteArray>()
        val told = held.values.filter { it.answer != Answer.NONE && helps && (t - it.answerAt < TELL && t - it.lastAt < TELL) }.sortedByDescending { it.lastAt }.take(16)
        told.chunked(4).forEach { few -> others += Packet.answers(few.map { it.sos.id to it.answer }) }
        held.values.filter { wanted(it, t) }.sortedWith(compareByDescending<Held> { it.sos.priority }.thenByDescending { it.newsAt }).take(12)
            // When three phones around already repeat it, one more adds only noise. Now and then this phone still does.
            .filter { it.around(t - CROWD_TIME) < CROWD || chance() > 0.7f }.forEach { others += Packet.encode(it.sos); if (it.parts.isNotEmpty()) others += it.parts.values.elementAt(it.turn++ % it.parts.size) }
        val about = mine?.takeIf { !it.sos.safe }?.let { me(it.sos.id) } ?: emptyList()
        others += about
        // A warning is short and rare, so it goes first. An own call for help still gets every second turn.
        val warn = if (helps) warnings.round() else emptyList()
        if (warn.isNotEmpty()) others.addAll(0, warn)
        val own = mine?.takeIf { it.answer != Answer.SAFE || t - it.newsAt < NEWS }?.let { Packet.encode(it.sos) } ?: return (others - about.toSet()).let { others -> if (warn.isNotEmpty() && others.size == warn.size) others + null else others }
        // An answer could be a mistake or a bad joke, so my own call gets slower but never stops until I am safe.
        val calm = mine!!.answer != Answer.NONE && t - mine!!.newsAt > NEWS
        if (calm) return others + listOf(own) + if (others.size == about.size) List(6) { null } else emptyList()
        return if (others.isEmpty()) listOf(own) else others.flatMap { listOf(own, it) }
    }
    /** Phones that repeat my call right now. */
    fun helpers() = mine?.around(now() - 120_000) ?: 0
    fun forget() { val t = now(); held.values.removeAll { t - it.sos.writtenAt > OLD } }

    companion object {
        const val OLD = 24 * 3600_000L
        const val FAR = 10
        const val NEWS = 120_000L
        const val TELL = 300_000L
        const val CROWD = 3
        const val CROWD_TIME = 15_000L
        const val MOST = 200
    }
}
