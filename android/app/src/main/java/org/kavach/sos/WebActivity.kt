package org.kavach.sos

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.net.Uri
import android.os.Bundle
import android.webkit.*
import android.widget.FrameLayout

/** With internet: the normal Kavach page with the map, the full report and the voice agent. Only the desk's own address gets the microphone. */
class WebActivity : Activity() {
    private lateinit var web: WebView
    private var waiting: PermissionRequest? = null
    private lateinit var home: Uri
    private fun ours(u: Uri?) = u != null && u.scheme == home.scheme && u.host == home.host && u.port == home.port

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        home = Uri.parse(Hub.of(this).reach.address + "/resident?city=hyderabad&kavach=jal")
        web = WebView(this).apply {
            settings.javaScriptEnabled = true; settings.domStorageEnabled = true; settings.setGeolocationEnabled(true); settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false; settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { if (ours(r.url)) return false; runCatching { startActivity(Intent(Intent.ACTION_VIEW, r.url)) }; return true }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(r: PermissionRequest) {
                    if (!ours(r.origin) || r.resources.any { it != PermissionRequest.RESOURCE_AUDIO_CAPTURE }) return r.deny()
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PERMISSION_GRANTED) r.grant(r.resources) else { waiting = r; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 1) }
                }
                override fun onGeolocationPermissionsShowPrompt(origin: String, c: GeolocationPermissions.Callback) = c.invoke(origin, ours(Uri.parse(origin)) && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PERMISSION_GRANTED, false)
            }
        }
        setContentView(FrameLayout(this).apply { fitsSystemWindows = true; addView(web) })
        web.loadUrl(home.toString())
    }
    override fun onRequestPermissionsResult(code: Int, names: Array<out String>, results: IntArray) { waiting?.let { if (results.firstOrNull() == PERMISSION_GRANTED) it.grant(it.resources) else it.deny() }; waiting = null }
    @Deprecated("Fine for one page") override fun onBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
    override fun onDestroy() { web.destroy(); super.onDestroy() }
}
