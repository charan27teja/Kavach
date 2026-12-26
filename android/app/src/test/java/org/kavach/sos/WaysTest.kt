package org.kavach.sos

import android.Manifest
import android.app.Application
import android.app.Notification
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.le.*
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Looper
import android.telephony.SmsManager
import android.telephony.TelephonyManager
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowBluetoothLeScanner
import org.robolectric.shadows.ShadowNetworkCapabilities
import org.robolectric.shadows.ShadowSmsManager
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** The three ways to the desk, with the phone's radios replaced by Robolectric's. */
@RunWith(RobolectricTestRunner::class)
class WaysTest {
    private val app get() = RuntimeEnvironment.getApplication() as Application
    private val hub get() = Hub.of(app)
    private val prefs get() = app.getSharedPreferences("kavach", Context.MODE_PRIVATE)
    private fun rest(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
    @Suppress("DEPRECATION") private val radio get() = BluetoothAdapter.getDefaultAdapter()
    private fun signal(on: Boolean) { val t = shadowOf(app.getSystemService(TelephonyManager::class.java)); t.setSimState(TelephonyManager.SIM_STATE_READY); t.setNetworkOperator(if (on) "40478" else "") }
    private fun internet(on: Boolean) { val c = app.getSystemService(ConnectivityManager::class.java); val n = ShadowNetworkCapabilities.newInstance(); if (on) shadowOf(n).addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED); shadowOf(c).setNetworkCapabilities(c.activeNetwork, n) }
    private fun sms(): List<ShadowSmsManager.TextSmsParams> { val s = Shadow.extract<ShadowSmsManager>(app.getSystemService(SmsManager::class.java)); return listOfNotNull(s.lastSentTextMessageParams) }

    @Before fun set() { Hub.drop(); prefs.edit().clear().commit(); app.filesDir.listFiles()?.forEach { it.delete() }; shadowOf(app).grantPermissions(*(SosService.needed() + listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.SEND_SMS)).toTypedArray()); shadowOf(radio).setEnabled(true); signal(false); internet(false) }
    @After fun drop() { hub.air.stop(); Hub.drop() }

    @Test fun `the service listens for Pehara packets only and stays in front`() {
        val s = Robolectric.buildService(SosService::class.java, Intent()).create().startCommand(0, 1).get(); rest(500)
        val note: Notification = shadowOf(s).lastForegroundNotification; assertNotNull(note)
        val scans = Shadow.extract<ShadowBluetoothLeScanner>(radio.bluetoothLeScanner).activeScans; assertEquals(1, scans.size)
        val f = scans.first().scanFilters().single(); assertEquals(0xFFFF, f.manufacturerId); assertArrayEquals(byteArrayOf(0x4B), f.manufacturerData)
        assertTrue(hub.air.listening)
        hub.call(Hazard.FLOOD); rest(8000); assertEquals("A call makes it listen harder", ScanSettings.SCAN_MODE_LOW_LATENCY, Shadow.extract<ShadowBluetoothLeScanner>(radio.bluetoothLeScanner).activeScans.first().scanSettings()!!.scanMode)
        shadowOf(radio).setEnabled(false); app.sendBroadcast(Intent(BluetoothAdapter.ACTION_STATE_CHANGED).putExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.STATE_OFF)); rest(500); assertFalse(hub.air.listening)
    }
    @Test fun `a packet from the air becomes a call that is passed on, and the answer reaches the screen`() {
        Robolectric.buildService(SosService::class.java, Intent()).create().startCommand(0, 1); rest(500)
        val s = Sos(0x0BADCAFE, System.currentTimeMillis(), 17.38, 78.49, 8, 3, depth = Depth.CHEST, where = Where.TREE)
        val callback = Shadow.extract<ShadowBluetoothLeScanner>(radio.bluetoothLeScanner).scanCallbacks.first()
        fun air(b: ByteArray, from: String) { val raw = byteArrayOf((b.size + 3).toByte(), 0xFF.toByte(), 0xFF.toByte(), 0xFF.toByte()) + b
            val record = ScanRecord::class.java.getDeclaredMethod("parseFromBytes", ByteArray::class.java).apply { isAccessible = true }.invoke(null, raw) as ScanRecord
            val d: BluetoothDevice = radio.getRemoteDevice(from); callback.onScanResult(ScanSettings.CALLBACK_TYPE_ALL_MATCHES, @Suppress("DEPRECATION") ScanResult(d, record, -71, 0)); rest(300) }
        air(Packet.encode(s), "AA:BB:CC:DD:EE:01"); assertEquals(s.id, hub.relay.held.values.single().sos.id); assertEquals(1, hub.relay.held.values.single().sos.hops)
        air(byteArrayOf(0x4B, 1, 2), "AA:BB:CC:DD:EE:02"); assertEquals(1, hub.relay.held.size)
        air(Packet.answers(listOf(s.id to Answer.SENT)), "AA:BB:CC:DD:EE:03"); assertEquals(Answer.SENT, hub.relay.held.values.single().answer)
    }
    @Test fun `without internet but with a signal one text message goes out`() {
        prefs.edit().putString("number", "+91 90000 00000").commit(); signal(true)
        hub.call(Hazard.FLOOD); hub.reach.tick(); rest(200)
        val m = sms().single(); assertEquals("+919000000000", m.destinationAddress); assertEquals(hub.relay.mine!!.sos.id, Packet.decode(Packet.fromSms(m.text)!!, System.currentTimeMillis())!!.id); assertTrue(m.text.length <= 160)
        m.sentIntent.send(android.app.Activity.RESULT_OK); rest(200); assertEquals(Reach.Sms.SENT, hub.reach.sms)
        val first = m.text; hub.reach.tick(); assertEquals("Nothing new, no second message", first, sms().single().text)
    }
    @Test fun `no signal, no text message, and Bluetooth has started anyway`() {
        prefs.edit().putString("number", "+919000000000").commit(); hub.call(Hazard.FLOOD); hub.reach.tick(); rest(200)
        assertTrue(sms().isEmpty()); assertEquals(1, hub.relay.round().filterNotNull().size)
    }
    @Test fun `the desk's phone turns a text message into a call on the air and answers it`() {
        prefs.edit().putBoolean("deskPhone", true).commit(); val s = Sos(0x00C0FFEE, System.currentTimeMillis(), 17.38, 78.49, 8, 5, where = Where.ROOF)
        hub.relay.hear(Packet.fromSms("PEHARA SOS nonsense") ?: ByteArray(0), "x", 0); assertTrue(hub.relay.held.isEmpty())
        hub.relay.hear(Packet.fromSms(Packet.sms(s))!!, "sms", 0); hub.texters[s.id] = "+911234567890"; hub.changed(true)
        hub.relay.hear(Packet.answers(listOf(s.id to Answer.RECEIVED)), "desk", -40); hub.changed(true); rest(200)
        val m = sms().single(); assertEquals("+911234567890", m.destinationAddress); assertEquals("00C0FFEE" to "1", SmsIn.ANSWER.find(m.text)!!.destructured.toList().let { it[0] to it[1] })
    }
    /** Talks to a desk that is really running, when there is one: PEHARA_TEST_DESK=http://127.0.0.1:3257 */
    @Test fun `with internet the running desk gets it once and answers`() {
        val desk = System.getenv("PEHARA_TEST_DESK") ?: ""; assumeTrue(desk.isNotEmpty())
        prefs.edit().putString("desk", desk).commit(); internet(true); hub.call(Hazard.FLOOD); hub.amend { it.copy(people = 4, where = Where.UPSTAIRS, lat = 17.3712, lng = 78.4804, accuracy = 12) }
        for (i in 1..40) { hub.reach.tick(); Thread.sleep(100); rest(200); if (hub.relay.mine!!.answer != Answer.NONE) break }
        assertEquals(Answer.RECEIVED, hub.relay.mine!!.answer); assertTrue(hub.reach.deskReachable()); println("desk has ${hub.relay.mine!!.sos.code}")
        assertEquals(404, (URL("$desk/admin").openConnection() as HttpURLConnection).responseCode)
    }
}
