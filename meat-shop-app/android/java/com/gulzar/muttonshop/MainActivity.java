package com.gulzar.muttonshop;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/**
 * Gulzar Mutton Shop — offline-first APK host.
 *
 * The whole app is bundled inside the APK assets and served through a virtual
 * https origin (app.gulzar.local) with shouldInterceptRequest. That keeps
 * localStorage, the page CSP ('self') and relative asset paths working exactly
 * as they do in a browser.
 *
 * WebView has no Web Speech API, so speech-to-text is provided natively here:
 * the JS side calls GulzarApp.startVoice("ur-PK") and receives results through
 * window.__gulzarVoice.onResult / onPartial / onError / onVolume / onEnd.
 */
public class MainActivity extends Activity {

    private static final String APP_HOST = "app.gulzar.local";
    private static final String APP_BASE = "https://" + APP_HOST + "/";
    private static final int REQ_MIC = 4401;
    private static final String DEFAULT_LANG = "ur-PK";

    private WebView webView;

    private SpeechRecognizer recognizer;
    private boolean listening = false;
    private String pendingLang = DEFAULT_LANG;
    private String lastLang = DEFAULT_LANG;
    private int retryCount = 0;
    private long lastVolumeEmit = 0L;
    private int lastVolume = -100;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setStatusBarColor(Color.parseColor("#1F1918"));
        getWindow().setNavigationBarColor(Color.parseColor("#1F1918"));

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(Color.parseColor("#120E0D"));
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && APP_HOST.equals(url.getHost())) {
                    return assetFor(url.getPath());
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return openExternally(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // Route the receipt "print" button to Android's print framework.
                view.evaluateJavascript(
                        "(function(){window.print=function(){try{GulzarApp.printPage();}catch(e){}};})();",
                        null);
            }
        });

        // The app never asks the page for camera/mic streams; speech is native.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }
        });

        webView.addJavascriptInterface(new NativeBridge(), "GulzarApp");
        setContentView(webView);

        if (savedInstanceState == null) {
            webView.loadUrl(APP_BASE + "index.html");
        } else {
            webView.restoreState(savedInstanceState);
        }
    }

    private WebResourceResponse assetFor(String path) {
        String clean = (path == null || path.isEmpty() || "/".equals(path)) ? "index.html" : path.substring(1);
        if (clean.contains("..")) {
            clean = "index.html";
        }
        try {
            InputStream stream = getAssets().open(clean);
            return new WebResourceResponse(mimeOf(clean), "UTF-8", 200, "OK", cacheHeaders(), stream);
        } catch (IOException missing) {
            byte[] body = "Not found".getBytes();
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", cacheHeaders(),
                    new ByteArrayInputStream(body));
        }
    }

    private Map<String, String> cacheHeaders() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "max-age=3600");
        return headers;
    }

    private static String mimeOf(String name) {
        String lower = name.toLowerCase();
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    /** Opens WhatsApp / browser / dialer links outside the WebView. */
    private boolean openExternally(Uri url) {
        if (url == null) return false;
        String scheme = url.getScheme() == null ? "" : url.getScheme().toLowerCase();
        if (APP_HOST.equals(url.getHost()) && ("https".equals(scheme) || "http".equals(scheme))) {
            return false;
        }
        if ("https".equals(scheme) || "http".equals(scheme) || "whatsapp".equals(scheme)
                || "tel".equals(scheme) || "sms".equals(scheme) || "mailto".equals(scheme)) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, url);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (ActivityNotFoundException ignored) {
                Toast.makeText(this, "کوئی ایپ دستیاب نہیں", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        return false;
    }

    // =====================================================================
    // NATIVE SPEECH-TO-TEXT
    // =====================================================================

    private void emit(String fn, String... args) {
        if (webView == null) return;
        StringBuilder js = new StringBuilder("window.__gulzarVoice&&window.__gulzarVoice.");
        js.append(fn).append('(');
        for (int i = 0; i < args.length; i++) {
            if (i > 0) js.append(',');
            js.append(JSONObject.quote(args[i] == null ? "" : args[i]));
        }
        js.append(");");
        webView.evaluateJavascript(js.toString(), null);
    }

    private boolean hasMicPermission() {
        return Build.VERSION.SDK_INT < 23
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void beginRecognition(String langTag) {
        lastLang = (langTag == null || langTag.trim().isEmpty()) ? DEFAULT_LANG : langTag.trim();
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            emit("onError", "unavailable");
            return;
        }
        if (listening) {
            stopRecognition(false);
        }
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new VoiceListener());
        }

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1600L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1600L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 700L);

        try {
            recognizer.startListening(intent);
            listening = true;
            lastVolume = -100;
            emit("onStart");
        } catch (Exception e) {
            listening = false;
            emit("onError", "start-failed");
        }
    }

    private void stopRecognition(boolean notify) {
        if (recognizer != null && listening) {
            try {
                recognizer.stopListening();
            } catch (Exception ignored) {
            }
        }
        listening = false;
        if (notify) emit("onEnd");
    }

    private class VoiceListener implements RecognitionListener {
        @Override
        public void onReadyForSpeech(Bundle params) {
            emit("onReady");
        }

        @Override
        public void onBeginningOfSpeech() {
            emit("onSpeechStart");
        }

        @Override
        public void onRmsChanged(float rmsdB) {
            long now = System.currentTimeMillis();
            int level = (int) rmsdB;
            if (now - lastVolumeEmit < 90L && Math.abs(level - lastVolume) < 2) return;
            lastVolumeEmit = now;
            lastVolume = level;
            emit("onVolume", String.valueOf(level));
        }

        @Override
        public void onBufferReceived(byte[] buffer) {
        }

        @Override
        public void onEndOfSpeech() {
            listening = false;
            emit("onSpeechEnd");
        }

        @Override
        public void onError(int error) {
            listening = false;
            String code;
            switch (error) {
                case SpeechRecognizer.ERROR_AUDIO:
                    code = "audio";
                    break;
                case SpeechRecognizer.ERROR_CLIENT:
                    code = "client";
                    break;
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    code = "permission";
                    break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                    code = "network";
                    break;
                case SpeechRecognizer.ERROR_NO_MATCH:
                    code = "nomatch";
                    break;
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                    code = "busy";
                    break;
                case SpeechRecognizer.ERROR_SERVER:
                    code = "server";
                    break;
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                    code = "silence";
                    break;
                default:
                    // 12/13 = language not supported / unavailable (API 31+)
                    code = (error == 12 || error == 13) ? "language" : "unknown";
                    break;
            }
            // The engine reports busy/client right after creation on some phones;
            // recreate it and retry once before surfacing an error to the page.
            if (("busy".equals(code) || "client".equals(code)) && retryCount < 1) {
                retryCount++;
                if (recognizer != null) {
                    try {
                        recognizer.destroy();
                    } catch (Exception ignored) {
                    }
                    recognizer = null;
                }
                final String retryLang = lastLang;
                if (webView != null) {
                    webView.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            beginRecognition(retryLang);
                        }
                    }, 450L);
                }
                return;
            }
            retryCount = 0;
            emit("onError", code);
        }

        @Override
        public void onResults(Bundle results) {
            listening = false;
            ArrayList<String> matches =
                    results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (matches == null || matches.isEmpty()) {
                emit("onError", "nomatch");
                return;
            }
            emit("onResult", matches.get(0), "1");
            emit("onEnd");
        }

        @Override
        public void onPartialResults(Bundle partialResults) {
            ArrayList<String> matches = partialResults == null ? null
                    : partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (matches != null && !matches.isEmpty()) {
                emit("onPartial", matches.get(0));
            }
        }

        @Override
        public void onEvent(int eventType, Bundle params) {
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_MIC) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            beginRecognition(pendingLang);
        } else {
            emit("onError", "permission");
        }
    }

    public class NativeBridge {
        @JavascriptInterface
        public void printPage() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                    if (manager != null && webView != null) {
                        manager.print("Gulzar Receipt",
                                webView.createPrintDocumentAdapter("Gulzar Receipt"),
                                new PrintAttributes.Builder().build());
                    }
                }
            });
        }

        @JavascriptInterface
        public void toast(String message) {
            final String text = message == null ? "" : message;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(MainActivity.this, text, Toast.LENGTH_SHORT).show();
                }
            });
        }

        /** "1" when on-device/native recognition exists, "0" otherwise. */
        @JavascriptInterface
        public String hasNativeSpeech() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this) ? "1" : "0";
        }

        @JavascriptInterface
        public void startVoice(final String langTag) {
            final String lang = (langTag == null || langTag.trim().isEmpty()) ? DEFAULT_LANG : langTag.trim();
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                        emit("onError", "unavailable");
                        return;
                    }
                    if (!hasMicPermission()) {
                        pendingLang = lang;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                        return;
                    }
                    beginRecognition(lang);
                }
            });
        }

        @JavascriptInterface
        public void stopVoice() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    stopRecognition(true);
                }
            });
        }

        /** Opens this app's system settings so a denied mic permission can be fixed. */
        @JavascriptInterface
        public void openMicSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", getPackageName(), null));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    @Override
    protected void onPause() {
        stopRecognition(false);
        super.onPause();
    }

    private void goBackOrExit() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // An open popup consumes the back press, exactly like its back arrow.
        webView.evaluateJavascript(
                "(function(){try{return window.__gulzarHandleBack?window.__gulzarHandleBack():'0';}catch(e){return '0';}})();",
                new android.webkit.ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (value != null && value.contains("1")) return;
                        goBackOrExit();
                    }
                });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (recognizer != null) {
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
