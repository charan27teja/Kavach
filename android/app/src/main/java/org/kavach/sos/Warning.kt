package org.kavach.sos

import java.util.Locale
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** How serious a warning is. OVER takes it back. */
enum class Level { OVER, READY, DANGER }

/** A warning for everybody, sent by an officer. The 20 bytes are explained in src/alert-packet.ts. No Android in here. */
data class Warning(
    val id: Int, val until: Long, val lat: Double, val lng: Double, val km: Double, val hazard: Hazard, val level: Level,
    val test: Boolean = false, val value: Double? = null, val hops: Int = 0, val update: Int = 0, val place: String = "",
) {
    /** Kilometres from the middle of the area. */
    fun away(la: Double, ln: Double): Double {
        val r = Math.PI / 180
        val x = sin((la - lat) * r / 2).pow(2) + cos(lat * r) * cos(la * r) * sin((ln - lng) * r / 2).pow(2)
        return 2 * 6371 * asin(sqrt(x))
    }
    /** Kilometres to the edge: negative inside the area. */
    fun edge(la: Double, ln: Double) = away(la, ln) - km

    companion object {
        private const val KIND = 0x41
        private const val FULL = 0xFFFFFF
        private const val MINUTE = 60_000L
        private val parts = mapOf(Hazard.FLOOD to 10, Hazard.EARTHQUAKE to 1, Hazard.CYCLONE to 1, Hazard.LANDSLIDE to 10)
        private fun reach(km: Double) = if (km <= 10) maxOf(1, Math.round(km * 10).toInt()) else minOf(255, 100 + maxOf(1, Math.round((km - 10) / 2).toInt()))
        private fun round(n: Double) = Math.round(n * 1e5) / 1e5

        fun encode(w: Warning): ByteArray = with(Packet) {
            val b = ByteArray(20)
            b[0] = MARK; b[1] = KIND.toByte()
            b.put(2, w.id, 4); b.put(6, ((w.until / MINUTE) and 0xFFFF).toInt(), 2)
            b.put(8, minOf(FULL - 1, Math.round((w.lat + 90) / 180 * FULL).toInt()), 3); b.put(11, minOf(FULL - 1, Math.round((w.lng + 180) / 360 * FULL).toInt()), 3)
            b[14] = reach(w.km).toByte()
            b[15] = ((w.hazard.ordinal shl 5) or (w.level.ordinal shl 3) or (if (w.test) 4 else 0)).toByte()
            b[16] = Math.round((w.value ?: 0.0) * parts.getValue(w.hazard)).toInt().coerceIn(0, 255).toByte()
            b[17] = ((minOf(15, w.hops) shl 4) or (w.update and 15)).toByte()
            b.put(18, crc(b, 18, true), 2)
            b
        }
        /** Null for anything that is not a complete warning. */
        fun decode(b: ByteArray, now: Long): Warning? = with(Packet) {
            if (b.size != 20 || b[0] != MARK || b[1].toInt() != KIND || b.take(18, 2) != crc(b, 18, true) || b.take(2, 4) == 0) return null
            val f = b[15].toInt() and 0xFF; val reach = b[14].toInt() and 0xFF; val strong = b[16].toInt() and 0xFF
            val hazard = Hazard.entries.getOrNull(f shr 5)?.takeIf { it in parts } ?: return null
            val level = Level.entries.getOrNull((f shr 3) and 3) ?: return null
            if (reach == 0) return null
            val minute = now / MINUTE
            val ahead = ((b.take(6, 2) - minute + 0x8000) and 0xFFFFL) - 0x8000 // the time nearest to now
            Warning(b.take(2, 4), (minute + ahead) * MINUTE, round(b.take(8, 3).toDouble() / FULL * 180 - 90), round(b.take(11, 3).toDouble() / FULL * 360 - 180),
                if (reach <= 100) reach / 10.0 else 10.0 + (reach - 100) * 2, hazard, level, f and 4 != 0, if (strong > 0) strong.toDouble() / parts.getValue(hazard) else null, (b[17].toInt() and 0xFF) shr 4, b[17].toInt() and 15)
        }
        /** "800 m", "3.5 km", "46 km". */
        fun far(km: Double) = when { km < 1 -> "${maxOf(50, Math.round(km * 20).toInt() * 50)} m"; km < 10 -> String.format(Locale.ROOT, "%.1f km", km).replace(".0 ", " "); else -> "${Math.round(km)} km" }
    }
}

/** The warnings this phone knows. They come by internet or from another phone, and go on to the next ones by Bluetooth. */
class Warnings(private val now: () -> Long, private val chance: () -> Float) {
    class Held(var it: Warning, val firstAt: Long) { var newsAt = firstAt; var seen = false; val from = HashMap<String, Long>() }
    val held = LinkedHashMap<Int, Held>()

    /** True when it says something new. */
    fun take(w: Warning, from: String?): Boolean {
        val t = now(); val known = held[w.id]
        if (known != null && from != null) { known.from[from] = t; if (known.from.size > 60) known.from.values.removeAll { t - it > Relay.CROWD_TIME } }
        if (w.until <= t || known == null && w.level == Level.OVER) return false // what is over needs no news on a phone that never heard of it
        if (known == null) { if (held.size >= MOST) held.remove(held.keys.first()); held[w.id] = Held(w, t).also { h -> from?.let { h.from[it] = t } }; return true }
        val old = known.it
        if (w.update > old.update) { known.it = w; known.newsAt = t; known.seen = false; return true }
        // The same one again: a shorter way counts, and the internet also knows the name of the place.
        if (w.update == old.update && (w.hops < old.hops || old.place.isEmpty() && w.place.isNotEmpty())) known.it = old.copy(hops = minOf(old.hops, w.hops), place = w.place.ifEmpty { old.place })
        return false
    }
    fun forget() { val t = now(); held.values.removeAll { it.it.until <= t } }
    /** What still counts, the most serious first. */
    fun running() = held.values.filter { it.it.level > Level.OVER && it.it.until > now() }.sortedWith(compareByDescending<Held> { it.it.level }.thenByDescending { it.newsAt })
    /** What this phone passes on now. News go out all the time, old ones now and then, and not at all when enough others do it. */
    fun round(): List<ByteArray> {
        val t = now(); forget()
        return held.values.filter { it.it.hops <= Relay.FAR && (t - it.newsAt < NEWS || chance() < 0.2f) && (it.from.values.count { at -> at >= t - Relay.CROWD_TIME } < Relay.CROWD || chance() > 0.7f) }
            .sortedWith(compareByDescending<Held> { it.it.level }.thenByDescending { it.newsAt }).take(4).map { Warning.encode(it.it.copy(hops = it.it.hops + 1)) }
    }
    companion object { const val NEWS = 10 * 60_000L; const val MOST = 40 }
}
