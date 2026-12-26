package org.kavach.practice;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import java.io.ByteArrayInputStream;

// Two launchers, separate processes and WebView storage. The existing resident
// outbox and crew pairing protocol remain the sole sources of mobile state.
abstract class PracticeActivity extends Activity {
    private static boolean profileSelected;
    private static final int MICROPHONE = 10, LOCATION = 11;
    private WebView browser;
    private MobileScope scope;
    private PermissionRequest recording;
    private GeolocationPermissions.Callback position;
    private String locationOrigin;

    abstract boolean crew();

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        try {
            scope = new MobileScope(getString(R.string.practice_origin));
        } catch (IllegalArgumentException invalid) {
            TextView note = new TextView(this);
            note.setPadding(48,96,48,48);
            note.setText("Practice unavailable. Configure the HTTPS phone address for this build.");
            setContentView(note);
            return;
        }
        if (!profileSelected) {
            WebView.setDataDirectorySuffix(crew() ? "crew" : "resident");
            profileSelected = true;
        }
        browser = new WebView(this);
        browser.setFitsSystemWindows(true);
        WebSettings settings = browser.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setGeolocationEnabled(!crew());
        final MobileScope policy = scope;
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return filter(policy,request);
            }
        });
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.isForMainFrame() || !policy.page(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return filter(policy,request);
            }
        });
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                if (!canAsk(request.getOrigin().toString()) || resources.length != 1 ||
                        !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])) {
                    request.deny();
                    return;
                }
                recording = request;
                ask(MICROPHONE,"Record this practice voice note?");
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (recording == request) recording = null;
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!canAsk(origin)) { callback.invoke(origin,false,false); return; }
                position = callback;
                locationOrigin = origin;
                ask(LOCATION,"Use your location for this practice report?");
            }
            @Override public void onGeolocationPermissionsHidePrompt() { position = null; }
        });
        setContentView(browser);
        browser.loadUrl(scope.start());
    }

    private static WebResourceResponse filter(MobileScope scope, WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (request.isForMainFrame() ? scope.page(url) : scope.sameOrigin(url)) return null;
        return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
    }

    private boolean canAsk(String origin) {
        return !crew() && !isFinishing() && !isDestroyed() && scope.sameOrigin(origin) &&
            scope.page(browser.getUrl()) && recording == null && position == null;
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void ask(int code, String question) {
        String[] permissions = code == MICROPHONE ? new String[]{Manifest.permission.RECORD_AUDIO}
            : new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION};
        new AlertDialog.Builder(this).setMessage(question)
            .setNegativeButton("Cancel",(dialog,which)->finishRequest(code,false))
            .setOnCancelListener(dialog->finishRequest(code,false))
            .setPositiveButton("Allow once",(dialog,which)->{
                if (granted(permissions[0])) finishRequest(code,true);
                else requestPermissions(permissions,code);
            }).show();
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if (code == MICROPHONE || code == LOCATION)
            finishRequest(code,results.length > 0 && granted(code == MICROPHONE ?
                Manifest.permission.RECORD_AUDIO : Manifest.permission.ACCESS_COARSE_LOCATION));
    }

    private void finishRequest(int code, boolean allowed) {
        boolean grant = allowed && !crew() && !isFinishing() && scope.page(browser.getUrl());
        if (code == MICROPHONE && recording != null) {
            PermissionRequest request = recording;
            recording = null;
            if (grant) request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else request.deny();
        } else if (code == LOCATION && position != null) {
            GeolocationPermissions.Callback callback = position;
            position = null;
            callback.invoke(locationOrigin,grant,false);
        }
    }

    @Override protected void onDestroy() {
        if (browser != null) {
            finishRequest(MICROPHONE,false);
            finishRequest(LOCATION,false);
            browser.destroy();
        }
        super.onDestroy();
    }
}
