package org.pagekin.community.android;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.view.View;
import org.json.JSONObject;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView web;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private static final String PAGE = "file:///android_asset/index.html";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
        });
        web.addJavascriptInterface(new Bridge(), "PagekinAndroid");
        setContentView(web);
        web.loadUrl(PAGE);
    }
    private void reply(String id, boolean ok, String value) {
        runOnUiThread(() -> {
            if (web != null && PAGE.equals(web.getUrl())) {
                web.evaluateJavascript("window.pagekinResult(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(value) + ")", null);
            }
        });
    }
    private static String readLimited(InputStream input) throws Exception {
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int n;
            while ((n = in.read(buffer)) != -1) {
                if (out.size() + n > 4 * 1024 * 1024) throw new Exception("response_too_large");
                out.write(buffer, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
    private final class Bridge {
        @JavascriptInterface public void generate(String id, String base, String key, String body) {
            if (!id.matches("[a-zA-Z0-9-]{1,80}") || body.length() > 1000000 || key.length() > 8192) {
                reply(id, false, "请求过大或格式错误"); return;
            }
            executor.execute(() -> {
                HttpsURLConnection conn = null;
                try {
                    URL url = new URL(base.replaceAll("/+$", "") + "/chat/completions");
                    if (!"https".equals(url.getProtocol()) || url.getHost().isEmpty() || url.getUserInfo() != null || url.getQuery() != null || url.getRef() != null) {
                        reply(id, false, "请输入 HTTPS API Base URL（含服务所需的 /v1 等路径）"); return;
                    }
                    conn = (HttpsURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(180000);
                    conn.setRequestMethod("POST");
                    conn.setRequestProperty("Content-Type", "application/json");
                    if (!key.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + key);
                    conn.setDoOutput(true);
                    byte[] data = body.getBytes(StandardCharsets.UTF_8);
                    conn.setFixedLengthStreamingMode(data.length);
                    try (java.io.OutputStream os = conn.getOutputStream()) { os.write(data); }
                    int status = conn.getResponseCode();
                    if (status < 200 || status >= 300) { reply(id, false, "API 返回 HTTP " + status + "；请检查地址、密钥、模型和额度。"); return; }
                    JSONObject json = new JSONObject(readLimited(conn.getInputStream()));
                    String content = json.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content", "");
                    if (content.trim().isEmpty() || "null".equals(content)) { reply(id, false, "模型没有返回正文"); return; }
                    reply(id, true, content);
                } catch (Exception e) { reply(id, false, "模型请求失败：" + e.getClass().getSimpleName()); }
                finally { if (conn != null) conn.disconnect(); }
            });
        }
        @JavascriptInterface public void share(String text) {
            if (text.length() > 250000) { reply("share", false, "内容太长，请分章导出"); return; }
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(intent, "导出小说"));
            });
        }
    }
    @Override protected void onDestroy() {
        executor.shutdownNow();
        if (web != null) { web.removeJavascriptInterface("PagekinAndroid"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
