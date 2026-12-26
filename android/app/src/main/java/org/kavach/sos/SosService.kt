package org.kavach.sos

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.bluetooth.BluetoothAdapter
import android.content.*
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.*
import android.util.Log

/** Keeps the phone listening and calling while the screen is off. */
class SosService : Service() {
    private val main = Handler(Looper.getMainLooper())
    private lateinit var hub: Hub
    private var located = false
    private var told: Answer? = null
    private val seen = HashSet<Int>()
    private val radio = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.getIntExtra(BluetoothAdapter.EXTRA_STATE, 0)) { BluetoothAdapter.STATE_ON -> hub.air.start(); BluetoothAdapter.STATE_TURNING_OFF, BluetoothAdapter.STATE_OFF -> hub.air.stop() }
            hub.changed()
        }
    }
    private val beat = object : Runnable { override fun run() { hub.reach.tick(); follow(); main.postDelayed(this, 5000) } }
    private val watch: () -> Unit = { follow() }

    override fun attachBaseContext(c: Context) = super.attachBaseContext(c.spoken())
    override fun onBind(i: Intent?) = null
    override fun onCreate() {
        super.onCreate()
        hub = Hub.of(this)
        val n = getSystemService(NotificationManager::class.java)
        n.createNotificationChannel(NotificationChannel(QUIET, getString(R.string.channel_quiet), NotificationManager.IMPORTANCE_LOW))
        n.createNotificationChannel(NotificationChannel(LOUD, getString(R.string.channel_loud), NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
        registerReceiver(radio, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED))
        hub.listeners += watch
        seen += hub.relay.held.keys; told = hub.relay.mine?.answer
    }
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (!ready(this)) { stopSelf(); return START_NOT_STICKY }
        val here = hub.relay.mine != null && granted(Manifest.permission.ACCESS_FINE_LOCATION)
        val type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE or if (here) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        val shown = runCatching { if (Build.VERSION.SDK_INT >= 29) startForeground(1, note(), type) else startForeground(1, note()) }
            .recoverCatching { if (Build.VERSION.SDK_INT >= 29) startForeground(1, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE) else throw it }
        if (shown.isFailure) { Log.w(Air.TAG, "service", shown.exceptionOrNull()); stopSelf(); return START_NOT_STICKY }
        if (hub.air.isOn()) hub.air.start()
        main.removeCallbacks(beat); beat.run()
        return START_STICKY
    }
    override fun onDestroy() { hub.listeners -= watch; main.removeCallbacksAndMessages(null); unregisterReceiver(radio); stopLocating(); hub.air.stop(); super.onDestroy() }

    private fun follow() {
        val mine = hub.relay.mine
        if (mine != null && !mine.sos.safe) locate() else stopLocating()
        hub.air.alert = mine != null || open || hub.relay.held.values.any { it.answer == Answer.NONE && System.currentTimeMillis() - it.lastAt < 600_000 }
        val n = getSystemService(NotificationManager::class.java)
        n.notify(1, note())
        if (mine != null && mine.answer != told) { if (mine.answer != Answer.NONE) n.notify(2, loud(getString(title(mine.answer)), getString(R.string.your_code, mine.sos.code))); told = mine.answer }
        if (mine == null) told = null
        for (h in hub.relay.held.values) if (seen.add(h.sos.id) && !h.own && !h.sos.safe && hub.relay.helps) n.notify(3, loud(getString(R.string.someone_calls), getString(R.string.tap_to_see)))
    }

    // ---- Location ----
    private val gps = object : LocationListener {
        override fun onLocationChanged(l: Location) = place(l)
        @Deprecated("Old phones call it") override fun onStatusChanged(p: String?, s: Int, b: Bundle?) {}
        override fun onProviderEnabled(p: String) {}
        override fun onProviderDisabled(p: String) {}
    }
    @SuppressLint("MissingPermission")
    private fun locate() {
        if (located || !granted(Manifest.permission.ACCESS_FINE_LOCATION)) return
        val m = getSystemService(LocationManager::class.java)
        val ways = m.allProviders.filter { it != LocationManager.PASSIVE_PROVIDER }
        located = true
        ways.mapNotNull { runCatching { m.getLastKnownLocation(it) }.getOrNull() }.filter { System.currentTimeMillis() - it.time < 10 * 60_000 }.minByOrNull { it.accuracy }?.let(::place)
        for (w in ways) runCatching { m.requestLocationUpdates(w, 4000L, 0f, gps, Looper.getMainLooper()) }
    }
    private fun stopLocating() { if (located) { located = false; getSystemService(LocationManager::class.java).removeUpdates(gps) } }
    private fun place(l: Location) {
        val s = hub.relay.mine?.sos ?: return
        val acc = l.accuracy.toInt().coerceAtLeast(2)
        val moved = s.lat?.let { val d = FloatArray(1); Location.distanceBetween(it, s.lng!!, l.latitude, l.longitude, d); d[0] }
        // The first place at once. After that only one that is clearly better, or when they really moved.
        if (moved == null || acc * 2 < (s.accuracy ?: 99_999) || moved > 60 && moved > 2 * acc) hub.amend(true) { it.copy(lat = l.latitude, lng = l.longitude, accuracy = acc) }
    }

    // ---- Notifications ----
    private fun touch() = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).putExtra("news", true), PendingIntent.FLAG_IMMUTABLE)
    private fun note(): Notification {
        val mine = hub.relay.mine
        return Notification.Builder(this, QUIET).setSmallIcon(R.drawable.i_help).setColor(getColor(R.color.brand)).setContentIntent(touch()).setOngoing(true).setOnlyAlertOnce(true)
            .setContentTitle(getString(if (mine == null) R.string.listening else title(mine.answer)))
            .setContentText(if (mine == null) getString(R.string.listening_why) else getString(R.string.your_code, mine.sos.code)).build()
    }
    private fun loud(title: String, text: String) = Notification.Builder(this, LOUD).setSmallIcon(R.drawable.i_help).setColor(getColor(R.color.red)).setContentIntent(touch()).setAutoCancel(true).setContentTitle(title).setContentText(text).build()
    private fun granted(p: String) = checkSelfPermission(p) == PERMISSION_GRANTED

    companion object {
        private const val QUIET = "quiet"
        private const val LOUD = "loud"
        /** Whether the screen is showing. */
        var open = false
        fun title(a: Answer) = when (a) { Answer.NONE -> R.string.calling; Answer.RECEIVED -> R.string.desk_has_it; Answer.SENT -> R.string.crew_coming; Answer.SAFE -> R.string.all_safe }
        fun needed() = if (Build.VERSION.SDK_INT >= 31) listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT) else listOf(Manifest.permission.ACCESS_FINE_LOCATION)
        fun ready(c: Context) = needed().all { c.checkSelfPermission(it) == PERMISSION_GRANTED }
        fun start(c: Context) { if (ready(c)) runCatching { c.startForegroundService(Intent(c, SosService::class.java)) }.onFailure { Log.w(Air.TAG, "start", it) } }
    }
}
/** A phone that restarts keeps listening, and keeps calling when it was calling. */
class Boot : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { if (i.action != Intent.ACTION_BOOT_COMPLETED) return; val hub = Hub.of(c); if (hub.relay.mine != null || hub.relay.helps) SosService.start(c) } }
