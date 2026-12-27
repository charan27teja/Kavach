package org.kavach.sos

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class WarningTest {
    private var t = 1_798_329_600_000L
    private fun relay() = Relay({ t }, { 0f })
    private fun flood(update: Int = 0, level: Level = Level.DANGER, hops: Int = 0) = Warning(77, t + 6 * 3600_000, 17.3753, 78.4983, 3.5, Hazard.FLOOD, level, value = 6.4, update = update, hops = hops)
    private fun Relay.said() = round().filterNotNull().mapNotNull { Warning.decode(it, t) }

    @Test fun `the app and the desk write the same bytes`() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "data/alert-vectors.txt") }.first { it.exists() }
        val lines = file.readLines().filter { it.isNotBlank() && !it.startsWith("#") }
        assertEquals(4, lines.size)
        for (line in lines) { val p = line.split("|")
            val w = Warning(p[2].toLong().toInt(), p[3].toLong(), p[4].toDouble(), p[5].toDouble(), p[6].toDouble(), Hazard.valueOf(p[7].uppercase()), Level.entries[p[8].toInt()], p[9] == "1", p[10].toDoubleOrNull(), p[11].toInt(), p[12].toInt())
            assertEquals(w, Warning.decode(Packet.bytes(p[0]), p[1].toLong())); assertEquals(p[0], Packet.hex(Warning.encode(w)))
            assertNull(Packet.decode(Packet.bytes(p[0]), p[1].toLong())); assertNull(Packet.readAnswers(Packet.bytes(p[0]))) }
        val broken = Warning.encode(flood()).also { it[14] = 9 }
        assertNull(Warning.decode(broken, t))
    }
    @Test fun `a warning goes from phone to phone and is told once`() {
        val a = relay(); val b = relay(); val c = relay()
        assertEquals(Relay.News.WARNING, a.hear(Warning.encode(flood()), "desk", -50))
        assertEquals(Relay.News.NOTHING, a.hear(Warning.encode(flood()), "desk", -50))
        for (x in a.round().filterNotNull()) assertEquals(Relay.News.WARNING, b.hear(x, "a", -60))
        for (x in b.round().filterNotNull()) c.hear(x, "b", -60)
        assertEquals(listOf(1, 2), listOf(b, c).map { it.warnings.running().single().it.hops })
        assertEquals(listOf(3), c.said().map { it.hops })
        assertEquals(-3.5, c.warnings.running().single().it.edge(17.3753, 78.4983), 0.01)
        assertEquals(16.5, flood().edge(17.45585, 78.66667), 0.6)
    }
    @Test fun `a newer one wins, an old one never comes back, and over ends it everywhere`() {
        val r = relay(); r.hear(Warning.encode(flood(update = 1)), "x", 0)
        assertEquals(Relay.News.NOTHING, r.hear(Warning.encode(flood(update = 0, level = Level.READY)), "y", 0))
        assertEquals(Level.DANGER, r.warnings.running().single().it.level)
        r.warnings.held.getValue(77).seen = true
        assertEquals(Relay.News.WARNING, r.hear(Warning.encode(flood(update = 2, level = Level.OVER)), "x", 0))
        assertTrue(r.warnings.running().isEmpty()); assertFalse("the end is told too", r.warnings.held.getValue(77).seen)
        assertEquals(Level.OVER, r.said().single().level)
        assertEquals("a phone that never heard of it stays quiet", Relay.News.NOTHING, relay().hear(Warning.encode(flood(update = 2, level = Level.OVER)), "x", 0))
        t += 7 * 3600_000; assertTrue(r.round().isEmpty()); assertTrue(r.warnings.held.isEmpty())
    }
    @Test fun `an own call for help still gets every second turn`() {
        val r = relay(); r.mine = Relay.Held(Sos(5, t), t); r.hear(Warning.encode(flood()), "x", 0)
        val round = r.round().filterNotNull()
        assertEquals(round.size / 2, round.count { Packet.decode(it, t)?.id == 5 }); assertTrue(round.size >= 2)
    }
    @Test fun `it stops after ten phones, and a phone that does not help says nothing`() {
        val r = relay(); r.hear(Warning.encode(flood(hops = 11)), "x", 0); assertTrue(r.round().isEmpty())
        val q = relay(); q.helps = false; q.hear(Warning.encode(flood()), "x", 0); assertTrue(q.round().isEmpty()); assertEquals(1, q.warnings.running().size)
    }
    @Test fun `the name of the place from the internet stays when Bluetooth repeats it`() {
        val r = relay(); r.warnings.take(flood().copy(place = "Moosa Nagar"), null); r.hear(Warning.encode(flood(hops = 2)), "x", 0)
        assertEquals("Moosa Nagar", r.warnings.running().single().it.place)
    }
}
