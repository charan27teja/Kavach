package org.kavach.sos

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class RelayTest {
    private var t = 29_711_040L * 60_000
    private fun relay() = Relay({ t }, { 0f })
    private val call = Sos(0x1234567, 29_711_040L * 60_000, 17.3797, 78.4947, 16, 6, true, depth = Depth.WAIST, where = Where.ROOF)
    private fun Relay.sos() = round().filterNotNull().mapNotNull { Packet.decode(it, t) }
    private fun Relay.answers() = round().filterNotNull().mapNotNull { Packet.readAnswers(it) }.flatten()

    @Test fun `the app and the desk write the same bytes`() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "data/sos-vectors.txt") }.first { it.exists() }
        val lines = file.readLines().filter { it.isNotBlank() && !it.startsWith("#") }
        assertTrue(lines.size >= 6)
        for (line in lines) {
            val p = line.split("|")
            fun n(i: Int) = p[i].takeIf { it != "-" }
            val s = Sos(p[1].toLong().toInt(), p[2].toLong() * 60_000, n(3)?.toDouble(), n(4)?.toDouble(), n(5)?.toInt(), n(6)?.toInt(), p[7] == "1", Hazard.valueOf(p[8].uppercase()),
                Depth.valueOf(p[10].uppercase()), Where.valueOf(p[11].uppercase()), p[12] == "1", p[13].toInt(), p[14].toInt())
            assertEquals(p[9].uppercase(), s.priority.name)
            assertEquals(p[0], Packet.hex(Packet.encode(s)))
            val back = Packet.decode(Packet.bytes(p[0]), s.writtenAt)!!
            assertEquals(s.copy(lat = null, lng = null, accuracy = null), back.copy(lat = null, lng = null, accuracy = null))
            assertArrayEquals(Packet.bytes(p[0]), Packet.fromSms("Fwd: " + Packet.sms(s)))
            assertTrue(Packet.sms(s).length <= 160)
        }
    }
    @Test fun `a chain of phones carries the call out and the answer back`() {
        val a = relay(); val b = relay(); val c = relay()
        a.mine = Relay.Held(call, t)
        fun air(from: Relay, to: Relay, name: String) = from.round().filterNotNull().forEach { to.hear(it, name, -70) }
        air(a, b, "a"); air(b, c, "b")
        assertEquals(listOf(2), c.sos().map { it.hops })
        air(b, a, "b"); assertEquals(1, a.helpers())
        c.hear(Packet.answers(listOf(call.id to Answer.RECEIVED)), "desk", -60)
        air(c, b, "c"); air(b, a, "b")
        assertEquals(Answer.RECEIVED, a.mine!!.answer)
    }
    @Test fun `once the desk has it, others stop repeating the call and pass on the answer`() {
        val b = relay(); b.hear(Packet.encode(call), "a", -70)
        assertEquals(1, b.sos().size)
        t += 1000; b.hear(Packet.answers(listOf(call.id to Answer.RECEIVED)), "desk", -60)
        assertEquals(0, b.sos().size); assertEquals(listOf(call.id to Answer.RECEIVED), b.answers())
        t += 1000; b.hear(Packet.encode(call.copy(people = 7, update = 1)), "a", -70) // something new: the desk must hear that too
        assertEquals(7, b.sos().single().people)
        t += Relay.TELL + 1; assertTrue(b.round().isEmpty())
    }
    @Test fun `my own call never stops before I am safe`() {
        val a = relay(); a.mine = Relay.Held(call, t)
        assertEquals(1, a.round().size)
        a.hear(Packet.answers(listOf(call.id to Answer.SENT)), "x", -60); t += Relay.NEWS + 1000
        assertEquals(1, a.sos().size); assertTrue(a.round().contains(null))
        a.hear(Packet.answers(listOf(call.id to Answer.RECEIVED)), "x", -60); assertEquals(Answer.SENT, a.mine!!.answer)
        a.hear(Packet.answers(listOf(call.id to Answer.SAFE)), "x", -60); t += Relay.NEWS + 1000
        assertTrue(a.round().isEmpty())
    }
    @Test fun `in a crowd most phones stay quiet`() {
        val b = relay()
        for (name in listOf("a", "c", "d")) b.hear(Packet.encode(call.copy(hops = 1)), name, -70)
        assertTrue(b.round().isEmpty())
        t += Relay.CROWD_TIME + 1; assertEquals(1, b.sos().size)
    }
    @Test fun `old, far travelled and broken calls are not passed on`() {
        val b = relay()
        assertEquals(Relay.News.NOTHING, b.hear(Packet.encode(call.copy(writtenAt = t - Relay.OLD - 60_000)), "a", -70))
        b.hear(Packet.encode(call.copy(hops = 10)), "a", -70); assertTrue(b.round().isEmpty())
        assertEquals(Relay.News.NOTHING, b.hear(ByteArray(20), "a", -70)); assertEquals(Relay.News.NOTHING, b.hear(ByteArray(3), "a", -70))
        b.hear(Packet.encode(call.copy(hops = 2)), "a", -70); assertEquals(3, b.sos().single().hops)
    }
    @Test fun `a phone that does not want to help carries nothing for others`() {
        val b = relay(); b.helps = false; b.hear(Packet.encode(call), "a", -70)
        assertTrue(b.round().isEmpty())
    }
    @Test fun `a full phone forgets answered calls first`() {
        val b = relay()
        b.hear(Packet.encode(call), "a", -70); b.hear(Packet.answers(listOf(call.id to Answer.RECEIVED)), "d", -60)
        for (i in 1..Relay.MOST) { t += 1; b.hear(Packet.encode(call.copy(id = i)), "a", -70) }
        assertEquals(Relay.MOST, b.held.size); assertFalse(b.held.containsKey(call.id)); assertTrue(b.held.containsKey(1))
    }
}
