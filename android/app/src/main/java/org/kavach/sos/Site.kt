package org.kavach.sos

import android.Manifest
import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.*
import android.widget.FrameLayout
import android.widget.LinearLayout

/**
 * The residents' side of Pehara inside the app: the map, speaking and writing a report, and the own reports. It is the desk's
 * own page, so it is always the same as in a browser. When it does not come, this says so and shows the way to the SOS.
 */
@SuppressLint("ViewConstructor")
class Site(private val a: Activity, private val look: Look, private val address: () -> String, private val moved: (String) -> Unit, private val lost: () -> Unit, private val sos: () -> Unit) : FrameLayout(a) {
    enum class State { NONE, LOADING, SHOWN, FAILED }
    var state = State.NONE; private set
    private var web: WebView? = null
    private var cover: View? = null
    private var from = ""
    private var part = "home"
    private var asked = ""
    private var microphone: PermissionRequest? = null
    private var place: Pair<String, GeolocationPermissions.Callback>? = null
    private val main = Handler(Looper.getMainLooper())
    private val slow = Runnable { if (state == State.LOADING) cover(true) }
    private val late = Runnable { if (state == State.LOADING) fail() }

    /** Opens one part of the page: home, reports or speak. The page stays as it is when it is already there. */
    fun open(to: String) {
        part = to
        if (from != address() || state == State.NONE || state == State.FAILED) load() else if (state == State.SHOWN) web?.evaluateJavascript("location.hash='#$to'", null)
    }
    /** True when there was a step back inside the page. */
    fun back(): Boolean { if (state != State.SHOWN || part == "home") return false; open("home"); return true }
    /** Called now and then: a page that did not come is fetched again as soon as the desk answers. */
    fun again(reachable: Boolean) { if (from != address() && state != State.NONE || state == State.FAILED && reachable) load() }
    fun awake(on: Boolean) { web?.run { if (on) onResume() else onPause() } }
    fun close() { main.removeCallbacksAndMessages(null); drop() }

    private fun drop() { microphone = null; place = null; web?.let { removeView(it); it.stopLoading(); it.destroy() }; web = null }
    private fun load() {
        from = address(); state = State.LOADING; asked = part
        cover(false); main.removeCallbacks(slow); main.removeCallbacks(late); main.postDelayed(slow, 5000); main.postDelayed(late, 20_000)
        (web ?: make().also { web = it; addView(it, 0, LayoutParams(MATCH, MATCH)) }).loadUrl("$from/resident?city=hyderabad&pehara=jal&app=1#$part")
    }
    private fun shown() {
        if (state != State.LOADING) return
        state = State.SHOWN; main.removeCallbacks(slow); main.removeCallbacks(late)
        if (part != asked) web?.evaluateJavascript("location.hash='#$part'", null)
        val old = cover ?: return; cover = null
        if (a.still()) removeView(old) else old.animate().alpha(0f).setDuration(260).withEndAction { removeView(old) }.start()
    }
    private fun fail() { state = State.FAILED; main.removeCallbacks(slow); main.removeCallbacks(late); web?.stopLoading(); cover(true); lost() }

    /** What lies over the page until it is there: the logo, and after a while the way to the SOS. */
    private fun cover(help: Boolean) {
        cover?.let(::removeView)
        cover = look.scroll(14) { with(look) {
            setBackgroundColor(color(R.color.sea)); push()
            val sign = icon(R.drawable.logo, 104, null).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL }
            addView(sign)
            if (state == State.LOADING && !a.still()) ObjectAnimator.ofPropertyValuesHolder(sign, PropertyValuesHolder.ofFloat(View.ALPHA, 0.45f, 1f), PropertyValuesHolder.ofFloat(View.TRANSLATION_Y, px(5), px(-5))).apply {
                duration = 900; repeatCount = ValueAnimator.INFINITE; repeatMode = ValueAnimator.REVERSE; interpolator = android.view.animation.AccelerateDecelerateInterpolator()
                sign.addOnAttachStateChangeListener(object : OnAttachStateChangeListener { override fun onViewAttachedToWindow(v: View) = start(); override fun onViewDetachedFromWindow(v: View) = cancel() })
            }
            if (help) {
                addView(words(if (state == State.FAILED) R.string.no_desk else R.string.weak, 24, 850, R.color.ink, true).apply { accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_POLITE })
                addView(words(R.string.no_desk_why, 17, 500, R.color.grey, true))
                addView(button(a.getString(R.string.open_sos), R.drawable.i_help, Look.Kind.ALARM, act = sos))
                if (state == State.FAILED) addView(button(a.getString(R.string.try_again), null, Look.Kind.LINE) { load() })
            }
            push()
        } }.also { addView(it, LayoutParams(MATCH, MATCH)) }
    }

    private fun ours(u: Uri?) = Uri.parse(from).let { u != null && u.scheme == it.scheme && u.host == it.host && u.port == it.port }
    private fun has(p: String) = a.checkSelfPermission(p) == PERMISSION_GRANTED
    @SuppressLint("SetJavaScriptEnabled")
    private fun make() = WebView(a).apply {
        setBackgroundColor(Color.TRANSPARENT); overScrollMode = OVER_SCROLL_NEVER
        settings.run { javaScriptEnabled = true; domStorageEnabled = true; setGeolocationEnabled(true); mediaPlaybackRequiresUserGesture = false; allowFileAccess = false; allowContentAccess = false }
        if (a.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { if (ours(r.url)) return false; runCatching { a.startActivity(Intent(if (r.url.scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW, r.url)) }; return true }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame && state == State.LOADING) fail() }
            override fun onReceivedHttpError(v: WebView, r: WebResourceRequest, e: WebResourceResponse) { if (r.isForMainFrame && state == State.LOADING) fail() }
            override fun onPageCommitVisible(v: WebView, url: String) { if (ours(Uri.parse(url))) shown() }
            override fun doUpdateVisitedHistory(v: WebView, url: String, again: Boolean) { val u = Uri.parse(url); if (state == State.SHOWN && ours(u)) u.fragment?.let { if (it != part) { part = it; moved(it) } } }
            /** The map can use up a small phone's memory. Then only the page is lost, never the SOS that runs beside it. */
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { drop(); if (state != State.NONE) fail(); return true }
        }
        webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) {
                if (!ours(r.origin) || r.resources.any { it != PermissionRequest.RESOURCE_AUDIO_CAPTURE }) return r.deny()
                if (has(Manifest.permission.RECORD_AUDIO)) r.grant(r.resources) else { microphone = r; a.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), ASK_MICROPHONE) }
            }
            override fun onPermissionRequestCanceled(r: PermissionRequest) { if (microphone === r) microphone = null }
            override fun onGeolocationPermissionsShowPrompt(origin: String, c: GeolocationPermissions.Callback) {
                if (!ours(Uri.parse(origin))) c.invoke(origin, false, false)
                else if (has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION)) c.invoke(origin, true, false)
                else { place = origin to c; a.requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), ASK_PLACE) }
            }
            override fun onGeolocationPermissionsHidePrompt() { place = null }
            override fun onJsConfirm(v: WebView, url: String, text: String, r: JsResult): Boolean {
                if (a.isFinishing) return false
                AlertDialog.Builder(look.c).setMessage(text).setPositiveButton(android.R.string.ok) { _, _ -> r.confirm() }.setNegativeButton(android.R.string.cancel) { _, _ -> r.cancel() }.setOnCancelListener { r.cancel() }.show(); return true
            }
            override fun getDefaultVideoPoster(): Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
        }
    }
    /** The answer to a question of the phone. True when it was one of this page's. */
    fun answered(code: Int): Boolean {
        if (code == ASK_MICROPHONE) microphone?.let { if (has(Manifest.permission.RECORD_AUDIO)) it.grant(it.resources) else it.deny() }.also { microphone = null }
        if (code == ASK_PLACE) place?.let { (origin, c) -> c.invoke(origin, has(Manifest.permission.ACCESS_COARSE_LOCATION), false) }.also { place = null }
        return code == ASK_MICROPHONE || code == ASK_PLACE
    }
    companion object { const val ASK_MICROPHONE = 11; const val ASK_PLACE = 12 }
}
