package org.kavach.sos

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import kotlin.math.PI
import kotlin.math.sin

/** Helps a boat find the house in the dark: the torch blinks S O S and the phone whistles with it. */
class Beacon(private val ctx: Context) {
    var on = false; private set
    private val main = Handler(Looper.getMainLooper())
    private val cameras = ctx.getSystemService(CameraManager::class.java)
    private val torch by lazy { runCatching { cameras.cameraIdList.firstOrNull { cameras.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } }.getOrNull() }
    private var track: AudioTrack? = null
    private var at = 0
    // Morse in steps of 0.2 seconds: how long it is on, then how long it is off.
    private val beat = intArrayOf(1, 1, 1, 1, 1, 3, 3, 1, 3, 1, 3, 3, 1, 1, 1, 1, 1, 9)
    private val step = object : Runnable { override fun run() { if (!on) return; val lit = at % 2 == 0; light(lit); sound(lit); main.postDelayed(this, beat[at] * 200L); at = (at + 1) % beat.size } }
    fun toggle() { if (on) stop() else { on = true; at = 0; step.run() } }
    fun stop() { if (!on) return; on = false; main.removeCallbacks(step); light(false); track?.let { runCatching { it.stop(); it.release() } }; track = null }
    private fun light(lit: Boolean) { torch?.let { id -> runCatching { cameras.setTorchMode(id, lit) } } }
    private fun sound(lit: Boolean) {
        val t = track ?: runCatching {
            val rate = 22050; val data = ShortArray(rate) { i -> (sin(2 * PI * 2900 * i / rate) * 30000).toInt().toShort() } // the pitch of a rescue whistle
            AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(data.size * 2).build().apply { write(data, 0, data.size); setLoopPoints(0, data.size, -1) }
        }.getOrNull()?.also { track = it } ?: return
        runCatching { if (lit) t.play() else t.pause() }
    }
}
