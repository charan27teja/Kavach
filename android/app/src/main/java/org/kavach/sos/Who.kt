package org.kavach.sos

import android.content.SharedPreferences
import java.text.Normalizer

/** What a rescuer should know about somebody. */
enum class Need { WALK, MEDICINE, PREGNANT, CHILD, SENSES }

/** Who calls for help, as far as they wrote it down. It is kept on this phone and leaves it only with an own SOS. */
data class Who(val name: String? = null, val age: Int? = null, val needs: Set<Need> = emptySet()) {
    val empty get() = name == null && age == null && needs.isEmpty()
    /** "Ravi Kumar, 34" */
    val short get() = listOfNotNull(name, age?.toString()).joinToString(", ")

    /** One packet of up to four. The layout is explained in src/sos-who.ts. */
    class Part(val id: Int, val edition: Int, val index: Int, val total: Int)
    companion object {
        private const val KIND = 0x12
        private const val ROOM = 11
        private const val MOST = 4
        /** Letters of any script. No digits, links or signs that could pretend to be something else. */
        fun clean(text: String): String? {
            val name = Normalizer.normalize(text, Normalizer.Form.NFC).replace(Regex("[^\\p{L}\\p{M}\\p{Zs}.'’-]"), "").replace(Regex("\\s+"), " ").trim()
            if (name.none { it.isLetter() }) return null
            return name.codePoints().limit(30).toArray().let { String(it, 0, it.size) }.trim()
        }
        fun of(p: SharedPreferences) = Who(clean(p.getString("myName", "")!!), p.getInt("myAge", 0).takeIf { it in 1..120 }, Need.entries.filter { p.getInt("myNeeds", 0) and (1 shl it.ordinal) != 0 }.toSet())
        fun edition(p: SharedPreferences) = p.getInt("myEdition", 0) and 15

        fun encode(id: Int, who: Who, edition: Int): List<ByteArray> = with(Packet) {
            if (who.empty) return emptyList()
            var fit = ""; var at = 0; val name = who.name ?: ""
            while (at < name.length) { val c = String(Character.toChars(name.codePointAt(at))); if ((fit + c).toByteArray().size > ROOM * MOST - 2) break; fit += c; at += c.length } // whole letters only
            val text = byteArrayOf(who.needs.fold(0) { b, n -> b or (1 shl n.ordinal) }.toByte(), (who.age ?: 0).toByte()) + fit.trim().toByteArray()
            val total = (text.size + ROOM - 1) / ROOM
            (0 until total).map { n -> ByteArray(20).also { b ->
                b[0] = MARK; b[1] = KIND.toByte(); b.put(2, id, 4); b[6] = ((edition and 15 shl 4) or (n shl 2) or (total - 1)).toByte()
                text.copyOfRange(n * ROOM, minOf(text.size, (n + 1) * ROOM)).copyInto(b, 7); b.put(18, crc(b, 18, false), 2) } }
        }
        fun part(b: ByteArray): Part? = with(Packet) {
            if (b.size != 20 || b[0] != MARK || b[1].toInt() != KIND || b.take(18, 2) != crc(b, 18, false) || b.take(2, 4) == 0) return null
            val f = b[6].toInt() and 0xFF; val index = (f shr 2) and 3; val total = (f and 3) + 1
            if (index < total) Part(b.take(2, 4), f shr 4, index, total) else null
        }
        /** The end of the text message. Only plain letters: others would make it three messages long. */
        fun sms(text: String, who: Who): String { val n = who.name?.takeIf { x -> x.all { it.code in 32..126 } } ?: return text; val all = text + ", name " + n + (who.age?.let { " ($it)" } ?: ""); return if (all.length <= 160) all else text }
    }
}
