package com.skyboss.game;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Samoaktualizacja gry: pliki gry (HTML/JS/CSS) pobierane z GitHub Pages.
 * Zawsze jest kopia zapasowa: ostatnia pobrana wersja w pamięci aplikacji,
 * a jeśli jej nie ma (lub jest uszkodzona) – wersja wbudowana w APK.
 */
public class Updater {
    public static final String BASE = "https://b787enjoyer.github.io/skyboss/";
    private static final String ASSET_URL = "file:///android_asset/www/index.html";
    private final Context ctx;
    private final SharedPreferences prefs;
    public String status = "";

    public interface Listener { void onReady(String version); void onApk(String version, String url); }

    public Updater(Context c) {
        ctx = c;
        prefs = c.getSharedPreferences("updater", Context.MODE_PRIVATE);
    }

    /** Numer wersji gry wbudowanej w APK (assets/www/build.txt). */
    public int bundledBuild() {
        try (InputStream in = ctx.getAssets().open("www/build.txt")) {
            return Integer.parseInt(readAll(in).trim());
        } catch (Exception e) { return 0; }
    }

    public int apkCode() {
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return pi.versionCode;
        } catch (Exception e) { return 0; }
    }

    private File dirFor(int build) { return new File(ctx.getFilesDir(), "www_" + build); }

    /** Pobrana wersja, jeśli jest nowsza od wbudowanej i kompletna. */
    public int downloadedBuild() {
        int b = prefs.getInt("build", 0);
        if (b > bundledBuild() && new File(dirFor(b), "index.html").isFile() && !prefs.getBoolean("bad_" + b, false)) return b;
        return 0;
    }

    public int currentBuild() { int d = downloadedBuild(); return d > 0 ? d : bundledBuild(); }

    public String currentVersion() { return downloadedBuild() > 0 ? prefs.getString("version", "?") : ""; }

    /** Adres startowy gry. */
    public String startUrl() {
        int b = downloadedBuild();
        if (b > 0) return "file://" + new File(dirFor(b), "index.html").getAbsolutePath();
        return ASSET_URL;
    }

    /** Gdy pobrana wersja nie uruchamia się poprawnie – wróć do wbudowanej. */
    public void markBad() {
        int b = prefs.getInt("build", 0);
        if (b > 0) prefs.edit().putBoolean("bad_" + b, true).apply();
    }

    /** Sprawdza i pobiera aktualizację w tle. */
    public void check(Listener l) {
        new Thread(() -> {
            try {
                JSONObject v = new JSONObject(get(BASE + "version.json?t=" + System.currentTimeMillis()));
                int build = v.optInt("build", 0);
                String ver = v.optString("version", "");
                int minApk = v.optInt("minApk", 0);
                int apk = v.optInt("apkCode", 0);
                if (apk > apkCode() && l != null) l.onApk(v.optString("apkVersion", ver), BASE + v.optString("apk", "SkyBoss.apk"));
                if (build <= currentBuild()) { status = "aktualna"; cleanup(currentBuild()); return; }
                if (minApk > apkCode()) { status = "wymaga nowej aplikacji"; return; }
                status = "pobieranie";
                File zip = new File(ctx.getCacheDir(), "update.zip");
                download(BASE + v.optString("zip", "update/www.zip") + "?b=" + build, zip);
                String sha = v.optString("sha256", "");
                if (!sha.isEmpty() && !sha.equalsIgnoreCase(sha256(zip))) { status = "zła suma kontrolna"; zip.delete(); return; }
                File tmp = new File(ctx.getFilesDir(), "www_tmp");
                deleteRec(tmp);
                unzip(zip, tmp);
                zip.delete();
                if (!new File(tmp, "index.html").isFile()) { status = "niekompletna paczka"; deleteRec(tmp); return; }
                File dst = dirFor(build);
                deleteRec(dst);
                if (!tmp.renameTo(dst)) { status = "błąd zapisu"; deleteRec(tmp); return; }
                prefs.edit().putInt("build", build).putString("version", ver).remove("bad_" + build).apply();
                status = "gotowa " + ver;
                if (l != null) l.onReady(ver);
            } catch (Exception e) {
                status = "offline";
            }
        }).start();
    }

    /** Usuwa stare pobrane wersje (zostawia aktualną). */
    private void cleanup(int keep) {
        File[] fs = ctx.getFilesDir().listFiles();
        if (fs == null) return;
        for (File f : fs) {
            String n = f.getName();
            if (n.startsWith("www_") && !n.equals("www_" + keep)) deleteRec(f);
        }
    }

    // ---------- pomocnicze ----------
    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        return c;
    }

    private static String get(String url) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream()) { return readAll(in); } finally { c.disconnect(); }
    }

    private static void download(String url, File to) throws Exception {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(to)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally { c.disconnect(); }
    }

    private static String readAll(InputStream in) throws Exception {
        StringBuilder sb = new StringBuilder();
        BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        char[] buf = new char[8192]; int n;
        while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
        return sb.toString();
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void unzip(File zip, File dir) throws Exception {
        String root = dir.getCanonicalPath() + File.separator;
        dir.mkdirs();
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(zip))) {
            ZipEntry e;
            byte[] buf = new byte[65536];
            while ((e = z.getNextEntry()) != null) {
                File out = new File(dir, e.getName());
                if (!out.getCanonicalPath().startsWith(root)) throw new Exception("zła ścieżka w paczce");
                if (e.isDirectory()) { out.mkdirs(); continue; }
                out.getParentFile().mkdirs();
                try (OutputStream os = new FileOutputStream(out)) {
                    int n;
                    while ((n = z.read(buf)) > 0) os.write(buf, 0, n);
                }
            }
        }
    }

    private static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] c = f.listFiles();
        if (c != null) for (File x : c) deleteRec(x);
        f.delete();
    }
}
