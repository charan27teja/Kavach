package org.kavach.sos

import android.annotation.SuppressLint
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import java.util.UUID

/** The phone's Bluetooth: broadcasts what the relay wants to say and hears the others. No pairing and no connection. */
@SuppressLint("MissingPermission")
class Air(private val ctx: Context, private val relay: Relay, private val heard: (Relay.News) -> Unit) {
    /** The voice message that has to go out, and what to do when the desk has one. */
    var voice: () -> Voice.Clip? = { null }
    var told: (Int, Int) -> Unit = { _, _ -> }
    private val main = Handler(Looper.getMainLooper())
    private val adapter get() = ctx.getSystemService(BluetoothManager::class.java)?.adapter
    var sending = false; private set
    var listening = false; private set
    var trouble: String? = null; private set
    private var running = false

    // ---- Hearing ----
    private var scanAt = 0L
    private var fast = false
    /** Fast while somebody needs help or the app is open. Otherwise the battery counts. */
    var alert = false
        set(v) { if (field != v) { field = v; main.removeCallbacks(rescan); main.postDelayed(rescan, 300) } }
    private val ear = object : ScanCallback() {
        override fun onScanResult(type: Int, r: ScanResult) {
            val b = r.scanRecord?.getManufacturerSpecificData(Packet.COMPANY) ?: return
            Packet.readHeard(b)?.let { list -> for ((id, take) in list) told(id, take); return }
            val news = relay.hear(b, r.device.address, r.rssi)
            if (news != Relay.News.NOTHING) heard(news)
        }
        override fun onScanFailed(code: Int) { listening = false; trouble = "scan $code"; Log.w(TAG, "scan failed $code"); main.postDelayed(rescan, 10_000) }
    }
    private val rescan = object : Runnable {
        override fun run() {
            main.removeCallbacks(this)
            if (!running) return
            // Android blocks an app that starts more than five scans in half a minute, and slows down one that runs too long.
            val wait = scanAt + 7000 - SystemClock.elapsedRealtime()
            if (wait > 0 && listening && fast != alert) { main.postDelayed(this, wait); return }
            listen()
            main.postDelayed(this, 8 * 60_000L)
        }
    }
    private fun listen() {
        val s = adapter?.takeIf { it.isEnabled }?.bluetoothLeScanner ?: run { listening = false; return }
        runCatching { s.stopScan(ear) }
        val filter = ScanFilter.Builder().setManufacturerData(Packet.COMPANY, byteArrayOf(Packet.MARK), byteArrayOf(-1)).build()
        val how = ScanSettings.Builder().setScanMode(if (alert) ScanSettings.SCAN_MODE_LOW_LATENCY else ScanSettings.SCAN_MODE_BALANCED)
            .setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES).setMatchMode(ScanSettings.MATCH_MODE_AGGRESSIVE).setNumOfMatches(ScanSettings.MATCH_NUM_MAX_ADVERTISEMENT).setReportDelay(0).build()
        runCatching { s.startScan(listOf(filter), how, ear) }.onSuccess { listening = true; fast = alert; trouble = null; scanAt = SystemClock.elapsedRealtime() }
            .onFailure { listening = false; trouble = it.message; Log.w(TAG, "scan", it) }
    }

    // ---- Speaking ----
    private var set: AdvertisingSet? = null
    private var starting = false
    private var silent = false
    private var now: ByteArray? = null
    private var round: List<ByteArray?> = emptyList()
    private var turn = 0
    /** "Please call me", for a quarter of a minute beside everything else. */
    private var wish: ByteArray? = null
    private var wishUntil = 0L
    fun callMe(id: Int) { wish = Packet.wish(id); wishUntil = SystemClock.elapsedRealtime() + 15_000; nudge() }
    private val mouth = object : AdvertisingSetCallback() {
        override fun onAdvertisingSetStarted(s: AdvertisingSet?, power: Int, status: Int) {
            starting = false
            if (status == ADVERTISE_SUCCESS && s != null) { set = s; silent = false; sending = true; trouble = null } else { set = null; now = null; sending = false; trouble = "send $status"; Log.w(TAG, "advertising failed $status") }
        }
        override fun onAdvertisingEnabled(s: AdvertisingSet?, on: Boolean, status: Int) { sending = on && status == ADVERTISE_SUCCESS }
        override fun onAdvertisingSetStopped(s: AdvertisingSet?) { sending = false }
    }
    private fun data(b: ByteArray) = AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false).addManufacturerData(Packet.COMPANY, b).build()
    private val step = object : Runnable {
        override fun run() {
            main.removeCallbacks(this)
            if (!running) return
            if (turn >= round.size) { round = relay.round(); turn = 0 }
            val next = round.getOrNull(turn++); val w = wish?.takeIf { SystemClock.elapsedRealtime() < wishUntil }
            runCatching { if (w != null && (round.isEmpty() || turn % 2 == 0)) say(w) else if (round.isEmpty()) hush() else say(next) }.onFailure { Log.w(TAG, "advertising", it); hush() }
            main.postDelayed(this, if (round.isEmpty() && w == null) 1500 else SLOT)
        }
    }
    private fun say(b: ByteArray?) {
        if (starting) return
        val s = set
        if (b == null) { if (s != null && !silent) { s.enableAdvertising(false, 0, 0); silent = true }; return }
        if (s == null) {
            val a = adapter?.takeIf { it.isEnabled }?.bluetoothLeAdvertiser ?: run { trouble = "off"; return }
            starting = true; now = b
            a.startAdvertisingSet(AdvertisingSetParameters.Builder().setLegacyMode(true).setConnectable(false).setScannable(false)
                .setInterval(INTERVAL).setTxPowerLevel(AdvertisingSetParameters.TX_POWER_MAX).build(), data(b), null, null, null, mouth)
            return
        }
        if (now?.contentEquals(b) != true) { s.setAdvertisingData(data(b)); now = b }
        if (silent) { s.enableAdvertising(true, 0, 0); silent = false }
    }
    private fun hush() {
        if (set == null && !starting) return
        runCatching { adapter?.bluetoothLeAdvertiser?.stopAdvertisingSet(mouth) }
        set = null; now = null; starting = false; silent = false; sending = false
    }

    // ---- The voice message ----
    // Far too long for broadcasts. The phone only says in one that it has a message. Then the desk connects for a few seconds and
    // gets it in pieces. The SOS itself never waits for this.
    private var offer: AdvertisingSet? = null
    private var server: BluetoothGattServer? = null
    private var said: Voice.Clip? = null
    private var guest: BluetoothDevice? = null
    private var room = 23
    private var next = 0
    private val sound = BluetoothGattCharacteristic(SOUND, BluetoothGattCharacteristic.PROPERTY_NOTIFY, 0).apply { addDescriptor(BluetoothGattDescriptor(SWITCH, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE)) }
    private val offering: AdvertisingSetCallback = object : AdvertisingSetCallback() { override fun onAdvertisingSetStarted(s: AdvertisingSet?, power: Int, status: Int) { offer = s.takeIf { status == ADVERTISE_SUCCESS }; if (offer == null) Log.w(TAG, "voice offer failed $status") } }
    private val door: BluetoothGattServerCallback = object : BluetoothGattServerCallback() {
        override fun onServiceAdded(status: Int, s: BluetoothGattService?) { main.post { advertise() } }
        override fun onConnectionStateChange(d: BluetoothDevice, status: Int, state: Int) { if (state != BluetoothProfile.STATE_CONNECTED) main.post { if (guest == d) guest = null } }
        override fun onMtuChanged(d: BluetoothDevice, mtu: Int) { main.post { room = mtu } }
        override fun onDescriptorWriteRequest(d: BluetoothDevice, id: Int, x: BluetoothGattDescriptor, prepared: Boolean, answer: Boolean, at: Int, value: ByteArray) {
            if (answer) server?.sendResponse(d, id, BluetoothGatt.GATT_SUCCESS, 0, null)
            main.post { if (value.firstOrNull() == 1.toByte()) { guest = d; next = 0; push() } else if (guest == d) guest = null }
        }
        override fun onNotificationSent(d: BluetoothDevice, status: Int) { main.post { if (guest == d) { next++; push() } } }
    }
    private fun push() {
        val d = guest ?: return; val b = said?.pieces?.getOrNull(next) ?: return
        if (room < b.size + 3) { Log.w(TAG, "voice: only $room bytes"); main.postDelayed({ if (guest == d && room >= b.size + 3) push() }, 400); return }
        val ok = runCatching { if (Build.VERSION.SDK_INT >= 33) server?.notifyCharacteristicChanged(d, sound, false, b) == BluetoothStatusCodes.SUCCESS else @Suppress("DEPRECATION") { sound.value = b; server?.notifyCharacteristicChanged(d, sound, false) == true } }.getOrDefault(false)
        if (!ok) main.postDelayed({ if (guest == d) push() }, 60)
    }
    private fun advertise() {
        val c = said ?: return; val a = adapter?.takeIf { it.isEnabled }?.bluetoothLeAdvertiser ?: return
        runCatching { a.startAdvertisingSet(AdvertisingSetParameters.Builder().setLegacyMode(true).setConnectable(true).setScannable(true).setInterval(AdvertisingSetParameters.INTERVAL_MIN)
            .setTxPowerLevel(AdvertisingSetParameters.TX_POWER_MAX).build(), data(Packet.offer(c.id, c.take, c.pieces.size)), null, null, null, offering) }.onFailure { Log.w(TAG, "voice", it) }
    }
    /** Offers a new message, and stops as soon as the desk has it. */
    private val tell: Runnable = object : Runnable {
        override fun run() {
            main.removeCallbacks(this)
            if (!running) return
            val c = voice()
            if (c !== said) { quiet(); said = c
                if (c != null) runCatching { server = ctx.getSystemService(BluetoothManager::class.java).openGattServer(ctx, door)?.also { it.addService(BluetoothGattService(HOUSE, BluetoothGattService.SERVICE_TYPE_PRIMARY).apply { addCharacteristic(sound) }) } }.onFailure { Log.w(TAG, "voice", it) } }
            main.postDelayed(this, 1000)
        }
    }
    private fun quiet() {
        runCatching { adapter?.bluetoothLeAdvertiser?.stopAdvertisingSet(offering) }; runCatching { guest?.let { server?.cancelConnection(it) }; server?.close() }
        offer = null; server = null; said = null; guest = null; room = 23; next = 0
    }

    /** Say something new at once instead of at the end of the round. */
    fun nudge() { round = emptyList(); turn = 0; if (running) { step.run(); tell.run() } }
    fun start() { if (running) return; running = true; rescan.run(); step.run(); tell.run() }
    fun stop() {
        running = false; main.removeCallbacks(rescan); main.removeCallbacks(step); main.removeCallbacks(tell); hush(); quiet()
        runCatching { adapter?.bluetoothLeScanner?.stopScan(ear) }
        listening = false
    }
    fun isOn() = adapter?.isEnabled == true
    fun canSend() = adapter?.let { !it.isEnabled || it.bluetoothLeAdvertiser != null } == true

    companion object {
        const val TAG = "Pehara"
        const val SLOT = 600L
        // The desk looks for these two numbers, see src/sos-radio.cs.
        val HOUSE: UUID = UUID.fromString("50454841-5241-4c49-5645-000000000001")
        val SOUND: UUID = UUID.fromString("50454841-5241-4c49-5645-000000000002")
        private val SWITCH = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
        const val INTERVAL = 200 // times 0.625 ms: eight times a second
    }
}
