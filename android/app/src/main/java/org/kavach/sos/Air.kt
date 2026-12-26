package org.kavach.sos

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.*
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log

/** The phone's Bluetooth: broadcasts what the relay wants to say and hears the others. No pairing and no connection. */
@SuppressLint("MissingPermission")
class Air(private val ctx: Context, private val relay: Relay, private val heard: (Relay.News) -> Unit) {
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
            val next = round.getOrNull(turn++)
            runCatching { if (round.isEmpty()) hush() else say(next) }.onFailure { Log.w(TAG, "advertising", it); hush() }
            main.postDelayed(this, if (round.isEmpty()) 1500 else SLOT)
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

    /** Say something new at once instead of at the end of the round. */
    fun nudge() { round = emptyList(); turn = 0; if (running) step.run() }
    fun start() { if (running) return; running = true; rescan.run(); step.run() }
    fun stop() {
        running = false; main.removeCallbacks(rescan); main.removeCallbacks(step); hush()
        runCatching { adapter?.bluetoothLeScanner?.stopScan(ear) }
        listening = false
    }
    fun isOn() = adapter?.isEnabled == true
    fun canSend() = adapter?.let { !it.isEnabled || it.bluetoothLeAdvertiser != null } == true

    companion object {
        const val TAG = "Pehara"
        const val SLOT = 600L
        const val INTERVAL = 200 // times 0.625 ms: eight times a second
    }
}
