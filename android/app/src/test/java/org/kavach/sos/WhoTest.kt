package org.kavach.sos

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class WhoTest {
    private val t = 1_798_329_600_000L
    private fun relay() = Relay({ t }, { 0f })
    private val ravi = Who("Ravi Kumar", 34, setOf(Need.WALK))
    private fun Relay.parts() = round().filterNotNull().filter { Who.part(it) != null }

    @Test fun `the app and the desk write the same bytes`() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "data/who-vectors.txt") }.first { it.exists() }
        val lines = file.readLines().filter { it.isNotBlank() && !it.startsWith("#") }; assertEquals(5, lines.size)
        for (line in lines) { val p = line.split("|")
            val who = Who(p[2].ifEmpty { null }, p[3].toIntOrNull(), p[4].split(",").filter { it.isNotEmpty() }.map { Need.valueOf(it.uppercase()) }.toSet())
            val b = Who.encode(p[0].toLong().toInt(), who, p[1].toInt()); assertEquals(p[5], b.joinToString(" ") { Packet.hex(it) })
            b.forEachIndexed { i, x -> assertEquals(i, Who.part(x)!!.index); assertNull(Packet.decode(x, t)); assertNull(Warning.decode(x, t)) } }
        assertTrue(Who.encode(5, Who(), 0).isEmpty())
    }
    @Test fun `a name is only a name`() { assertEquals("bRavib Kumar", Who.clean("  <b>Ravi</b>  Kumar 98480 ")); assertNull(Who.clean("12345 !!")); assertEquals("लक्ष्मी देवी", Who.clean("लक्ष्मी देवी")) }
    @Test fun `my SOS keeps every second turn, and my name goes with it until I am safe`() {
        val r = relay(); r.me = { Who.encode(it, ravi, 1) }; assertTrue("nothing without a call", r.round().isEmpty())
        r.mine = Relay.Held(Sos(5, t), t); val round = r.round().filterNotNull()
        assertEquals(round.size / 2, round.count { Packet.decode(it, t)?.id == 5 }); assertEquals(Who.encode(5, ravi, 1).size, r.parts().size)
        r.mine!!.sos = r.mine!!.sos.copy(safe = true); assertTrue(r.parts().isEmpty())
    }
    @Test fun `other phones pass the name on with the SOS, all parts in turn`() {
        val r = relay(); val parts = Who.encode(5, ravi, 1); assertEquals(2, parts.size)
        assertEquals("not before the SOS", Relay.News.NOTHING, r.hear(parts[0], "x", 0)); r.hear(Packet.encode(Sos(5, t)), "x", 0)
        parts.forEach { r.hear(it, "x", 0) }; val said = (1..4).flatMap { r.parts() }.map(Packet::hex)
        assertEquals(parts.map(Packet::hex).toSet(), said.toSet())
        for (x in Who.encode(5, Who("Ravi Teja"), 2)) r.hear(x, "x", 0); for (x in parts) r.hear(x, "y", 0) // an old name never comes back
        assertEquals(Who.encode(5, Who("Ravi Teja"), 2).map(Packet::hex).toSet(), (1..3).flatMap { r.parts() }.map(Packet::hex).toSet())
    }
    @Test fun `the text message carries plain names only and stays one message`() {
        val s = Packet.sms(Sos(5, t, 17.3797, 78.4947, 8, 4, false, depth = Depth.WAIST, where = Where.UPSTAIRS)); val all = Who.sms(s, ravi)
        assertTrue(all.endsWith(", name Ravi Kumar (34)")); assertTrue(all.length <= 160); assertArrayEquals(Packet.fromSms(s), Packet.fromSms(all)); assertEquals(s, Who.sms(s, Who("लक्ष्मी")))
    }
}
