package com.skyboss.game;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** SkyBoss – gra działa w WebView z plików zapisanych w aplikacji (offline). */
public class MainActivity extends Activity {
    private static final int FILE_CHOOSER = 1001;
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Updater updater;
    private volatile boolean booted = false;
    private boolean fromDownload = false;
    private final android.os.Handler ui = new android.os.Handler(android.os.Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0d1b2a"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.addJavascriptInterface(new Bridge(), "SkyBossApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                String t = (types != null && types.length > 0 && types[0].contains("image")) ? "image/*" : "*/*";
                i.setType(t);
                try { startActivityForResult(Intent.createChooser(i, "Wybierz plik"), FILE_CHOOSER); }
                catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
        });
        setContentView(web);
        immersive();
        updater = new Updater(this);
        if (state != null && web.restoreState(state) != null) { booted = true; }
        else startGame();
        // sprawdź aktualizacje w tle (gdy brak internetu – gra działa z ostatniej wersji)
        ui.postDelayed(this::checkUpdates, 4000);
    }

    private void startGame() {
        booted = false;
        String url = updater.startUrl();
        fromDownload = !url.startsWith("file:///android_asset/");
        web.loadUrl(url);
        if (fromDownload) {
            // jeśli pobrana wersja się nie uruchomi – wróć do wersji wbudowanej w aplikację
            ui.postDelayed(() -> {
                if (!booted && web != null) { updater.markBad(); fromDownload = false; web.loadUrl("file:///android_asset/www/index.html"); }
            }, 15000);
        }
    }

    private void checkUpdates() {
        updater.check(new Updater.Listener() {
            @Override public void onReady(String version) {
                ui.post(() -> { if (web != null) web.evaluateJavascript("window.App&&App.updateReady(" + org.json.JSONObject.quote(version) + ")", null); });
            }
            @Override public void onApk(String version, String url) {
                ui.post(() -> { if (web != null) web.evaluateJavascript("window.App&&App.apkAvailable(" + org.json.JSONObject.quote(version) + "," + org.json.JSONObject.quote(url) + ")", null); });
            }
        });
    }

    private void immersive() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == FILE_CHOOSER && fileCallback != null) {
            Uri[] r = null;
            if (res == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{ data.getData() };
            fileCallback.onReceiveValue(r);
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){try{return window.App&&App.back()?'1':'0'}catch(e){return '0'}})()", v -> {
            if (v == null || !v.contains("1")) finish();
        });
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.App&&App.onPause()", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.App&&App.onResume()", null);
        immersive();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Most JavaScript <-> Android (window.SkyBossApp). */
    private class Bridge {
        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("SkyBoss", text));
            });
        }

        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, "SkyBoss – kod zapisu");
                i.putExtra(Intent.EXTRA_TEXT, text);
                try { startActivity(Intent.createChooser(i, "Udostępnij kod zapisu")); } catch (Exception e) { }
            });
        }

        /** Zapisuje plik tekstowy w folderze Pobrane. Zwraca opis miejsca albo pusty tekst przy błędzie. */
        @JavascriptInterface
        public String saveFile(String name, String text) {
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    v.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/SkyBoss");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return "";
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) { os.write(data); }
                    return "Pobrane/SkyBoss/" + name;
                } else {
                    File dir = getExternalFilesDir(null);
                    File f = new File(dir, name);
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
                    return f.getAbsolutePath();
                }
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        /** Kopia zapisów poza WebView (na wypadek zmiany miejsca plików gry po aktualizacji). */
        @JavascriptInterface
        public void store(String key, String value) {
            if (!key.matches("[A-Za-z0-9_\\-]{1,64}")) return;
            File dir = new File(getFilesDir(), "saves"); dir.mkdirs();
            File tmp = new File(dir, key + ".tmp");
            try (FileOutputStream os = new FileOutputStream(tmp)) { os.write(value.getBytes(StandardCharsets.UTF_8)); }
            catch (Exception e) { return; }
            tmp.renameTo(new File(dir, key));
        }

        @JavascriptInterface
        public String load(String key) {
            if (!key.matches("[A-Za-z0-9_\\-]{1,64}")) return "";
            File f = new File(new File(getFilesDir(), "saves"), key);
            if (!f.isFile()) return "";
            try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                byte[] b = new byte[(int) f.length()]; int off = 0, n;
                while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
                return new String(b, 0, off, StandardCharsets.UTF_8);
            } catch (Exception e) { return ""; }
        }

        /** Gra wystartowała poprawnie. */
        @JavascriptInterface
        public void booted() { booted = true; }

        /** Uruchom grę ponownie (np. po pobraniu aktualizacji). */
        @JavascriptInterface
        public void reload() { runOnUiThread(MainActivity.this::startGame); }

        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { } });
        }

        @JavascriptInterface
        public void checkUpdates() { runOnUiThread(MainActivity.this::checkUpdates); }

        /** Informacje o wersji: {"apk":6,"build":60,"bundled":60,"version":"0.6.1","status":"..."} */
        @JavascriptInterface
        public String info() {
            try {
                org.json.JSONObject o = new org.json.JSONObject();
                o.put("apk", updater.apkCode());
                o.put("build", updater.currentBuild());
                o.put("bundled", updater.bundledBuild());
                o.put("version", updater.currentVersion());
                o.put("downloaded", fromDownload);
                o.put("status", updater.status);
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(MainActivity.this::finish);
        }
    }
}
