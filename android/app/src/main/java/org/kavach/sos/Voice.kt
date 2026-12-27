package org.kavach.sos

import android.annotation.SuppressLint
import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import java.io.File

/**
 * The voice message of my own SOS: up to ten seconds, about 12 KB. It leaves through the internet in one piece, or by Bluetooth in
 * small numbered pieces that are repeated until the desk says that it has them all. Nobody has to connect to anybody.
 */
class Voice(private val ctx: Context, private val relay: Relay, private val changed: () -> Unit) {
    class Clip(val id: Int, val take: Int, val sound: ByteArray) { val pieces: List<ByteArray> by lazy { Packet.pieces(id, take, sound) } }
    private val prefs = ctx.getSharedPreferences("kavach", Context.MODE_PRIVATE)
    private val file = File(ctx.filesDir, "voice.ogg")
    private val main = Handler(Looper.getMainLooper())
    private var clip: Clip? = null
    private var recorder: MediaRecorder? = null
    private var began = 0L
    /** Whether the desk has the recording. */
    var there = false; private set
    val recording get() = recorder != null
    val seconds get() = if (recording) ((SystemClock.elapsedRealtime() - began) / 1000).toInt() else 0
    /** What still has to reach the desk. */
    val open get() = clip?.takeIf { !there && it.id == relay.mine?.sos?.id }
    val any get() = clip?.id != null && clip?.id == relay.mine?.sos?.id

    init { val id = prefs.getInt("voiceId", 0); if (id != 0) runCatching { clip = Clip(id, prefs.getInt("voiceTake", 0), file.readBytes()); there = prefs.getBoolean("voiceThere", false) } }

    @SuppressLint("NewApi") // able() is asked first
    fun start(): Boolean {
        if (recording || relay.mine == null || !able()) return false
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(ctx) else @Suppress("DEPRECATION") MediaRecorder()
        return runCatching {
            r.setAudioSource(MediaRecorder.AudioSource.MIC); r.setOutputFormat(MediaRecorder.OutputFormat.OGG); r.setAudioEncoder(MediaRecorder.AudioEncoder.OPUS)
            r.setAudioChannels(1); r.setAudioSamplingRate(16_000); r.setAudioEncodingBitRate(8000); r.setMaxDuration(LONGEST * 1000)
            r.setOnInfoListener { _, what, _ -> if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) main.post { stop() } }
            r.setOutputFile(file.path + ".new"); r.prepare(); r.start(); recorder = r; began = SystemClock.elapsedRealtime(); changed()
        }.onFailure { Log.w(Air.TAG, "voice", it); runCatching { r.release() } }.isSuccess
    }
    /** Ends the recording and sends it, unless it is too short to hold a word. */
    fun stop() {
        val r = recorder ?: return; recorder = null
        val good = SystemClock.elapsedRealtime() - began > 800 && runCatching { r.stop() }.isSuccess
        runCatching { r.release() }
        val fresh = File(file.path + ".new")
        relay.mine?.takeIf { good && fresh.length() in 100..Packet.MOST_SOUND }?.let { keep(it.sos.id, fresh.readBytes()); fresh.renameTo(file) } ?: fresh.delete()
        changed()
    }
    internal fun keep(id: Int, sound: ByteArray) {
        clip = Clip(id, if (clip?.id == id) (clip!!.take + 1) and 0xFF else 0, sound); there = false; save()
    }
    fun arrived(id: Int, take: Int) { if (clip?.id == id && clip?.take == take && !there) { there = true; save(); changed() } }
    fun forget() { stop(); clip = null; there = false; file.delete(); save() }
    private fun save() = prefs.edit().putInt("voiceId", clip?.id ?: 0).putInt("voiceTake", clip?.take ?: 0).putBoolean("voiceThere", there).apply()

    companion object {
        const val LONGEST = 10
        fun able() = Build.VERSION.SDK_INT >= 29
    }
}

/** The button for it on the page of a running call. It changes by itself, so that the page around it stays still while somebody speaks. */
@SuppressLint("ViewConstructor")
class VoiceButton(c: Context, private val look: Look, private val voice: Voice, private val ask: () -> Boolean) : FrameLayout(c) {
    private var shown = ""
    private val clock = object : Runnable { override fun run() { draw(); if (isAttachedToWindow) postDelayed(this, 200) } }
    init { draw() }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); clock.run() }
    override fun onDetachedFromWindow() { removeCallbacks(clock); super.onDetachedFromWindow() }
    fun draw() {
        val text = when { voice.recording -> context.getString(R.string.voice_stop, "0:%02d".format(voice.seconds)); !voice.any -> context.getString(R.string.voice_add); voice.there -> context.getString(R.string.voice_there); else -> context.getString(R.string.voice_way) }
        if (text == shown) return
        val same = voice.recording && childCount == 1 && getChildAt(0).tag == "recording"; shown = text
        if (same) { (getChildAt(0) as LinearLayout).let { row -> for (i in 0 until row.childCount) (row.getChildAt(i) as? TextView)?.text = text; row.contentDescription = text }; return }
        removeAllViews()
        addView(look.button(text, if (voice.there) R.drawable.i_check else R.drawable.i_microphone, if (voice.recording) Look.Kind.ALARM else Look.Kind.SOFT, 64) { if (voice.recording) voice.stop() else if (ask()) voice.start(); draw() }.apply { if (voice.recording) tag = "recording" }, LayoutParams(MATCH, WRAP))
    }
}
