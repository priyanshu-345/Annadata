package com.annadata.ai;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Annadata AI Android Wrapper (v2 — rock-solid zero-socket HTTPS asset loader).
 * Serves bundled React/Vite dist/ via virtual HTTPS host https://appassets.androidplatform.net/
 * so:
 *  - ZERO NetworkOnMainThreadException / ZERO port binding failures
 *  - ES modules (<script type="module">) work natively with strict CORS
 *  - BrowserRouter SPA navigation works on ALL 20 routes
 *  - Supabase HTTPS + Open-Meteo HTTPS + WebGL 3D + localStorage + GPS + Camera work natively
 */
public class MainActivity extends Activity {

    private static final String VIRTUAL_HOST = "peaceful-cassata-759cce.netlify.app";
    private static final String START_URL = "https://" + VIRTUAL_HOST + "/";
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final int PERMISSIONS_REQ = 1002;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.parseColor("#F5F7F4"));
            root.setFitsSystemWindows(true); // Safe on Android 15 edge-to-edge

            webView = new WebView(this);
            webView.setBackgroundColor(Color.parseColor("#F5F7F4"));
            root.addView(webView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));
            setContentView(root);

            WebSettings s = webView.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setGeolocationEnabled(true);
            s.setAllowFileAccess(true);
            s.setAllowContentAccess(true);
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setCacheMode(WebSettings.LOAD_DEFAULT);
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                s.setSafeBrowsingEnabled(false);
            }

            final AssetManager assets = getAssets();

            webView.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri != null && VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
                        String path = uri.getPath();
                        if (path == null || path.isEmpty() || "/".equals(path)) {
                            path = "/index.html";
                        }
                        String clean = path.startsWith("/") ? path.substring(1) : path;
                        String assetPath = "www/" + clean;
                        InputStream is = openAssetSafe(assets, assetPath);
                        if (is == null && !clean.contains(".")) {
                            // SPA fallback for all React Router routes (/soil, /weather, /view, etc.)
                            assetPath = "www/index.html";
                            is = openAssetSafe(assets, assetPath);
                        }
                        if (is != null) {
                            Map<String, String> headers = new HashMap<>();
                            headers.put("Access-Control-Allow-Origin", "*");
                            headers.put("Cache-Control", "no-cache");
                            return new WebResourceResponse(
                                    guessMime(assetPath),
                                    isTextMime(assetPath) ? "UTF-8" : null,
                                    200,
                                    "OK",
                                    headers,
                                    is
                            );
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri == null) return false;
                    String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
                    String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);

                    if ("tel".equals(scheme) || "mailto".equals(scheme) || "whatsapp".equals(scheme) || "sms".equals(scheme)) {
                        openExternal(uri);
                        return true;
                    }
                    if (VIRTUAL_HOST.equals(host)) {
                        return false;
                    }
                    if ("http".equals(scheme) || "https".equals(scheme)) {
                        openExternal(uri);
                        return true;
                    }
                    return false;
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (request.isForMainFrame()) {
                        showFriendlyError("Unable to load page: " + error.getDescription());
                    }
                }
            });

            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                    callback.invoke(origin, true, false);
                }

                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        try {
                            request.grant(request.getResources());
                        } catch (Exception ignored) {}
                    });
                }

                @Override
                public boolean onShowFileChooser(WebView wv, ValueCallback<Uri[]> cb, FileChooserParams params) {
                    if (filePathCallback != null) {
                        filePathCallback.onReceiveValue(null);
                    }
                    filePathCallback = cb;
                    try {
                        Intent intent = params.createIntent();
                        startActivityForResult(intent, FILE_CHOOSER_REQ);
                    } catch (Exception e) {
                        filePathCallback = null;
                        return false;
                    }
                    return true;
                }
            });

            if (savedInstanceState != null) {
                webView.restoreState(savedInstanceState);
            } else {
                webView.loadUrl(START_URL);
            }

            // Ask runtime permissions gently after WebView initializes
            root.postDelayed(this::requestNeededPermissions, 600);
        } catch (Throwable t) {
            showFriendlyError("App initialization error: " + t.getMessage());
        }
    }

    private void showFriendlyError(String msg) {
        LinearLayout ll = new LinearLayout(this);
        ll.setOrientation(LinearLayout.VERTICAL);
        ll.setPadding(64, 128, 64, 64);
        ll.setBackgroundColor(Color.parseColor("#0A2F1F"));
        TextView title = new TextView(this);
        title.setText("Annadata AI");
        title.setTextSize(26f);
        title.setTextColor(Color.parseColor("#FDE68A"));
        TextView body = new TextView(this);
        body.setText("\n" + msg + "\n\nPlease make sure Android System WebView is updated.");
        body.setTextSize(14f);
        body.setTextColor(Color.WHITE);
        android.widget.Button retry = new android.widget.Button(this);
        retry.setText("Retry Loading App");
        retry.setBackgroundColor(Color.parseColor("#059669"));
        retry.setTextColor(Color.WHITE);
        retry.setOnClickListener(v -> recreate());
        ll.addView(title);
        ll.addView(body);
        ll.addView(retry);
        setContentView(ll);
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {}
    }

    private InputStream openAssetSafe(AssetManager assets, String path) {
        try {
            return assets.open(path);
        } catch (IOException e) {
            return null;
        }
    }

    private boolean isTextMime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        return p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".mjs")
                || p.endsWith(".css") || p.endsWith(".json") || p.endsWith(".svg");
    }

    private String guessMime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    private void requestNeededPermissions() {
        try {
            String[] perms = new String[]{
                    Manifest.permission.CAMERA,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.RECORD_AUDIO
            };
            boolean need = false;
            for (String p : perms) {
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                    need = true;
                    break;
                }
            }
            if (need) {
                requestPermissions(perms, PERMISSIONS_REQ);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int cnt = data.getClipData().getItemCount();
                    results = new Uri[cnt];
                    for (int i = 0; i < cnt; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getDataString() != null) {
                    results = new Uri[]{Uri.parse(data.getDataString())};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
