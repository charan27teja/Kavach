package org.kavach.sos

import java.util.Locale

// An SOS in 20 bytes, one Bluetooth broadcast. The layout is explained in src/sos-packet.ts, which has the same code
// for the desk. Both are checked against data/sos-vectors.txt.
enum class Hazard { FLOOD, EARTHQUAKE, CYCLONE, LANDSLIDE, FIRE, OTHER }
enum class Priority { STANDARD, URGENT, CRITICAL }
enum class Depth { UNKNOWN, ANKLE, KNEE, WAIST, CHEST }
enum class Where { UNKNOWN, ROOF, UPSTAIRS, GROUND, STREET, VEHICLE, TREE }
/** What the desk says: it has the SOS, a crew is on the way, everybody is safe. */
enum class Answer { NONE, RECEIVED, SENT, SAFE }

data class Sos(
    val id: Int, val writtenAt: Long, val lat: Double? = null, val lng: Double? = null, val accuracy: Int? = null,
    val people: Int? = null, val vulnerable: Boolean = false, val hazard: Hazard = Hazard.FLOOD,
    val depth: Depth = Depth.UNKNOWN, val where: Where = Where.UNKNOWN, val safe: Boolean = false, val update: Int = 0, val hops: Int = 0,
) {
    /** How urgent it is follows from the facts, so it needs no room of its own. Not knowing counts as danger. */
    val priority get() = when { vulnerable || depth == Depth.CHEST || depth == Depth.UNKNOWN -> Priority.CRITICAL; depth == Depth.ANKLE -> Priority.STANDARD; else -> Priority.URGENT }
    /** Four signs that the caller and the officer both see. */
    val code get() = String.format(Locale.ROOT, "%08X", id).takeLast(4)
}

object Packet {
    const val COMPANY = 0xFFFF // the number the Bluetooth SIG keeps for tests, which is what a practice is
    const val MARK: Byte = 0x4B
    /** The number of the last update. It says that everybody is safe and nothing comes after it. */
    const val LAST = 63
    private const val SOS = 0x11
    private const val ANSWER = 0x21
    private const val FULL = 0xFFFFFF
    private const val MINUTE = 60_000L

    internal fun crc(b: ByteArray, end: Int, skipHops: Boolean): Int {
        var crc = 0xFFFF
        for (i in 0 until end) {
            crc = crc xor ((if (skipHops && i == 17) b[i].toInt() and 0x0F else b[i].toInt() and 0xFF) shl 8)
            repeat(8) { crc = (if (crc and 0x8000 != 0) (crc shl 1) xor 0x1021 else crc shl 1) and 0xFFFF }
        }
        return crc
    }
    internal fun ByteArray.put(at: Int, value: Int, bytes: Int) { for (i in 0 until bytes) this[at + i] = (value ushr (8 * (bytes - 1 - i))).toByte() }
    internal fun ByteArray.take(at: Int, bytes: Int): Int { var v = 0; for (i in 0 until bytes) v = (v shl 8) or (this[at + i].toInt() and 0xFF); return v }
    private fun part(value: Double, low: Double, span: Double) = minOf(FULL - 1, Math.round((value - low) / span * FULL).toInt())
    private fun power(metres: Int?): Int { if (metres == null) return 0; var n = 1; while (n < 15 && (1 shl n) < metres) n++; return n }

    fun encode(s: Sos): ByteArray {
        val b = ByteArray(20)
        val here = s.lat != null && s.lng != null
        b[0] = MARK; b[1] = SOS.toByte()
        b.put(2, s.id, 4)
        b.put(6, ((s.writtenAt / MINUTE) and 0xFFFF).toInt(), 2)
        b.put(8, if (here) part(s.lat!!, -90.0, 180.0) else FULL, 3)
        b.put(11, if (here) part(s.lng!!, -180.0, 360.0) else FULL, 3)
        b[14] = ((minOf(127, s.people ?: 0) shl 1) or (if (s.vulnerable) 1 else 0)).toByte()
        b[15] = ((s.hazard.ordinal shl 5) or (s.depth.ordinal shl 2) or ((s.update shr 4) and 3)).toByte()
        b[16] = ((s.where.ordinal shl 5) or (if (s.safe) 16 else 0) or (s.update and 15)).toByte()
        b[17] = ((minOf(15, s.hops) shl 4) or (if (here) power(s.accuracy) else 0)).toByte()
        b.put(18, crc(b, 18, true), 2)
        return b
    }

    /** Null for anything that is not a complete Pehara SOS. Other apps may use the same test number. */
    fun decode(b: ByteArray, now: Long): Sos? {
        if (b.size != 20 || b[0] != MARK || b[1].toInt() != SOS || b.take(18, 2) != crc(b, 18, true) || b.take(2, 4) == 0) return null
        val f = b[15].toInt() and 0xFF
        val w = b[16].toInt() and 0xFF
        val hazard = Hazard.entries.getOrNull(f shr 5) ?: return null
        val depth = Depth.entries.getOrNull((f shr 2) and 7) ?: return null
        val where = Where.entries.getOrNull(w shr 5) ?: return null
        val minute = now / MINUTE
        val back = (minute + 60 - b.take(6, 2)) and 0xFFFF
        val la = b.take(8, 3)
        val ln = b.take(11, 3)
        val here = la != FULL || ln != FULL
        val power = b[17].toInt() and 15
        return Sos(
            b.take(2, 4), minOf(now, (minute + 60 - back) * MINUTE), if (here) la.toDouble() / FULL * 180 - 90 else null, if (here) ln.toDouble() / FULL * 360 - 180 else null,
            if (power > 0) 1 shl power else null, ((b[14].toInt() and 0xFF) shr 1).takeIf { it > 0 }, b[14].toInt() and 1 == 1, hazard, depth, where,
            w and 16 != 0, ((f and 3) shl 4) or (w and 15), (b[17].toInt() and 0xFF) shr 4,
        )
    }

    fun answers(list: List<Pair<Int, Answer>>): ByteArray {
        val b = ByteArray(20)
        b[0] = MARK; b[1] = ANSWER.toByte()
        list.take(4).forEachIndexed { i, (id, a) -> b[2] = (b[2].toInt() or (a.ordinal shl (6 - 2 * i))).toByte(); b.put(3 + 4 * i, id, 4) }
        b[19] = crc(b, 19, false).toByte()
        return b
    }
    fun readAnswers(b: ByteArray): List<Pair<Int, Answer>>? {
        if (b.size != 20 || b[0] != MARK || b[1].toInt() != ANSWER || b[19] != crc(b, 19, false).toByte()) return null
        return (0..3).map { b.take(3 + 4 * it, 4) to Answer.entries[(b[2].toInt() and 0xFF shr (6 - 2 * it)) and 3] }.filter { it.first != 0 }
    }

    /** A voice message in numbered pieces, see src/sos-packet.ts. The desk fetches them one after the other. */
    const val PIECE = 200
    const val MOST_SOUND = 50_000L
    fun pieces(id: Int, take: Int, sound: ByteArray): List<ByteArray> {
        val total = (sound.size + PIECE - 1) / PIECE
        return (0 until total).map { i ->
            val part = sound.copyOfRange(i * PIECE, minOf(sound.size, (i + 1) * PIECE)); val b = ByteArray(11 + part.size)
            b[0] = MARK; b[1] = 0x31; b.put(2, id, 4); b[6] = take.toByte(); b[7] = total.toByte(); b[8] = i.toByte(); part.copyInto(b, 9); b.put(b.size - 2, crc(b, b.size - 2, false), 2); b
        }
    }
    /** "Please call me". The number only tells one wish from the next. */
    fun wish(id: Int) = ByteArray(20).also { it[0] = MARK; it[1] = 0x33; it.put(2, id, 4); it.put(18, crc(it, 18, false), 2) }
    /** "I have a voice message": the ID of the SOS, which recording and how many pieces. */
    fun offer(id: Int, take: Int, pieces: Int) = ByteArray(8).also { it[0] = MARK; it[1] = 0x32; it.put(2, id, 4); it[6] = take.toByte(); it[7] = pieces.toByte() }
    /** The recordings that the desk says it has: the ID of the SOS and which recording. */
    fun readHeard(b: ByteArray): List<Pair<Int, Int>>? {
        if (b.size != 20 || b[0] != MARK || b[1].toInt() != 0x22 || b.take(18, 2) != crc(b, 18, false)) return null
        return (0..2).map { b.take(2 + 5 * it, 4) to (b[6 + 5 * it].toInt() and 0xFF) }.filter { it.first != 0 }
    }

    fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(Locale.ROOT, it) }
    fun bytes(hex: String) = ByteArray(hex.length / 2) { hex.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    private const val LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
    /** The second word is the old name. Phones with the first version still send it. */
    private val inSms = Regex("\\b(?:PEHARA|KAVACH) SOS ([\\w-]{27})(?![\\w-])")
    /** The text message for a phone with signal but no internet. A person can read it, and the desk reads the code in it. */
    fun sms(s: Sos): String {
        val b = encode(s)
        val code = StringBuilder()
        for (i in b.indices step 3) {
            val left = minOf(3, b.size - i)
            val v = (0..2).fold(0) { v, k -> (v shl 8) or (if (k < left) b[i + k].toInt() and 0xFF else 0) }
            for (k in 0..left) code.append(LETTERS[(v shr (18 - 6 * k)) and 63])
        }
        val facts = listOfNotNull(
            s.people?.let { "$it " + if (it == 1) "person" else "people" }, s.where.takeIf { it != Where.UNKNOWN }?.name?.lowercase(Locale.ROOT),
            s.depth.takeIf { it != Depth.UNKNOWN }?.let { "water " + it.name.lowercase(Locale.ROOT) }, s.lat?.let { String.format(Locale.ROOT, "%.5f,%.5f", it, s.lng) },
        )
        return "PEHARA SOS $code ${facts.joinToString(", ")}".trim()
    }
    fun fromSms(text: String): ByteArray? {
        val code = inSms.find(text)?.groupValues?.get(1) ?: return null
        val out = ByteArray(20)
        var bits = 0
        var held = 0
        var at = 0
        for (c in code) {
            held = (held shl 6) or LETTERS.indexOf(c); bits += 6
            if (bits >= 8 && at < 20) { bits -= 8; out[at++] = (held shr bits).toByte(); held = held and ((1 shl bits) - 1) }
        }
        return out
    }
}
