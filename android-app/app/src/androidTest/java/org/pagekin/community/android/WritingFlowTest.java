package org.pagekin.community.android;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.espresso.intent.Intents;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import okhttp3.tls.HandshakeCertificates;
import okhttp3.tls.HeldCertificate;
import org.json.JSONObject;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocketFactory;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;
import static androidx.test.espresso.intent.Intents.intending;
import static androidx.test.espresso.intent.matcher.IntentMatchers.hasAction;

@RunWith(AndroidJUnit4.class)
public class WritingFlowTest {
    private ActivityScenario<MainActivity> scenario;
    private String js(String script) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(a -> {
            WebView web = (WebView) ((ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0);
            web.evaluateJavascript(script, value -> { result.set(value); latch.countDown(); });
        });
        assertTrue("WebView JavaScript callback timed out", latch.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void awaitTrue(String expression) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 20000;
        String last;
        do {
            last = js("Boolean(" + expression + ")");
            if ("true".equals(last)) return;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < deadline);
        fail("WebView assertion timed out: " + expression + "; last=" + last);
    }
    private void set(String id, String value) throws Exception {
        js("(()=>{const el=document.getElementById("+JSONObject.quote(id)+");el.value="+JSONObject.quote(value)+";el.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
    }
    private void click(String id) throws Exception {
        js("document.getElementById("+JSONObject.quote(id)+").click()");
    }
    private void generate(String key) throws Exception {
        js("document.querySelector('[data-generate="+key+"]').click()");
    }
    private void expectValue(String id, String value) throws Exception {
        awaitTrue("document.getElementById("+JSONObject.quote(id)+").value==="+JSONObject.quote(value));
    }
    private void ready() throws Exception {
        awaitTrue("document.readyState==='complete' && typeof PagekinPrompts!=='undefined' && typeof window.PagekinAndroid!=='undefined' && document.getElementById('premise')!==null");
    }
    private MockResponse response(String text) throws Exception {
        JSONObject message = new JSONObject().put("role","assistant").put("content",text);
        return new MockResponse().setHeader("Content-Type","application/json")
            .setBody(new JSONObject().put("choices",new JSONArray().put(new JSONObject().put("message",message))).toString());
    }
    private JSONObject request(MockWebServer server) throws Exception {
        RecordedRequest req = server.takeRequest(15, TimeUnit.SECONDS);
        assertNotNull("Native HTTPS request was not received",req);
        assertEquals("/v1/chat/completions",req.getPath());
        assertEquals("POST",req.getMethod());
        assertEquals("Bearer synthetic-test-key",req.getHeader("Authorization"));
        JSONObject body = new JSONObject(req.getBody().readUtf8());
        assertEquals("fixture-model",body.getString("model"));
        assertFalse(body.getBoolean("stream"));
        assertTrue(body.getJSONArray("messages").length()>0);
        return body;
    }
    private void stage(MockWebServer server,String key,String target,String content,String context) throws Exception {
        server.enqueue(response(content));
        generate(key);
        JSONObject req=request(server);
        assertTrue("Expected author context in original prompt: "+key,req.toString().contains(context));
        awaitTrue("!document.getElementById('result').hidden");
        expectValue("candidate",content);
        click("accept");
        expectValue(target,content);
        awaitTrue("!document.getElementById('workspace').disabled");
    }
    @Test public void installLaunchWriteReviewPersistAndShare() throws Exception {
        HeldCertificate certificate=new HeldCertificate.Builder().commonName("localhost")
            .addSubjectAlternativeName("localhost").addSubjectAlternativeName("127.0.0.1").addSubjectAlternativeName("::1").build();
        HandshakeCertificates serverTls=new HandshakeCertificates.Builder().heldCertificate(certificate).build();
        HandshakeCertificates clientTls=new HandshakeCertificates.Builder().addTrustedCertificate(certificate.certificate()).build();
        SSLSocketFactory previous=HttpsURLConnection.getDefaultSSLSocketFactory();
        // The trust override lives ONLY in the instrumentation test process.
        // Production APK never trusts this synthetic test certificate.
        HttpsURLConnection.setDefaultSSLSocketFactory(clientTls.sslSocketFactory());
        try(MockWebServer server=new MockWebServer()) {
            server.useHttps(serverTls.sslSocketFactory(),false);
            server.start();
            scenario=ActivityScenario.launch(MainActivity.class);
            ready();
            js("localStorage.clear();location.reload()");
            ready();
            awaitTrue("document.getElementById('projects').options.length===1");
            set("base",server.url("/v1").toString());
            set("model","fixture-model");
            set("key","synthetic-test-key");
            server.enqueue(response("OK"));
            click("test");
            request(server);
            awaitTrue("document.getElementById('status').textContent.includes('模型连接成功')");
            server.enqueue(new MockResponse().setResponseCode(401));
            click("test");
            request(server);
            awaitTrue("document.getElementById('status').textContent.includes('HTTP 401') && !document.getElementById('workspace').disabled");
            click("new");
            awaitTrue("document.getElementById('projects').options.length===2");
            set("title","云端验收小说");
            set("genre","科幻");
            set("topic","星港的失踪信号");
            set("guidance","保持人物动机一致");
            stage(server,"premise","premise","星港收到失踪信号","星港的失踪信号");
            stage(server,"character_dynamics","character_dynamics","林舟是调查员","星港收到失踪信号");
            stage(server,"world_building","world_building","星港禁止越界","林舟是调查员");
            stage(server,"synopsis","synopsis","调查员寻找信号来源","星港禁止越界");
            set("chapterTitle","第一章 星港");
            stage(server,"chapter_blueprint_chunk","blueprint","第一章调查信号","调查员寻找信号来源");
            stage(server,"draft","draft","林舟推开了星港的门。","第一章调查信号");
            stage(server,"consistency_check","review","审稿通过","林舟推开了星港的门。");
            // Rejecting a generated revision must not overwrite the saved text.
            server.enqueue(response("不应保存的修改"));
            generate("refine_chapter");
            assertTrue(request(server).toString().contains("林舟推开了星港的门。"));
            awaitTrue("!document.getElementById('result').hidden");
            click("discard");
            expectValue("draft","林舟推开了星港的门。");
            stage(server,"refine_chapter","draft","林舟缓缓推开星港的门。","林舟推开了星港的门。");
            stage(server,"generate_chapter_notes","notes","林舟已进入星港","林舟缓缓推开星港的门。");
            click("addChapter");
            set("chapterTitle","第二章 追踪");
            set("blueprint","继续追踪信号");
            stage(server,"draft","draft","林舟开始追踪信号。","林舟已进入星港");
            scenario.close();
            scenario=ActivityScenario.launch(MainActivity.class);
            ready();
            awaitTrue("document.getElementById('projects').options.length===2");
            js("(()=>{const el=document.getElementById('projects');el.value='1';el.dispatchEvent(new Event('change'));})()");
            expectValue("title","云端验收小说");
            expectValue("draft","林舟缓缓推开星港的门。");
            expectValue("notes","林舟已进入星港");
            expectValue("key","");
            awaitTrue("document.getElementById('chapters').options.length===2");
            js("(()=>{const el=document.getElementById('chapters');el.value='1';el.dispatchEvent(new Event('change'));})()");
            expectValue("draft","林舟开始追踪信号。");
            Intents.init();
            try {
                intending(hasAction(Intent.ACTION_CHOOSER)).respondWith(new Instrumentation.ActivityResult(Activity.RESULT_CANCELED,null));
                click("export");
                long deadline=SystemClock.elapsedRealtime()+5000;
                Intent chooser=null;
                do {
                    for(Intent intent:Intents.getIntents())if(Intent.ACTION_CHOOSER.equals(intent.getAction())){chooser=intent;break;}
                    if(chooser!=null)break;
                    SystemClock.sleep(100);
                }while(SystemClock.elapsedRealtime()<deadline);
                assertNotNull("Export did not invoke Android share sheet",chooser);
                Intent share=chooser.getParcelableExtra(Intent.EXTRA_INTENT);
                assertNotNull(share);
                assertEquals(Intent.ACTION_SEND,share.getAction());
                String text=share.getStringExtra(Intent.EXTRA_TEXT);
                assertNotNull(text);
                assertTrue(text.contains("林舟缓缓推开星港的门。"));
                assertTrue(text.contains("林舟开始追踪信号。"));
            } finally { Intents.release(); }
        } finally {
            if(scenario!=null)scenario.close();
            HttpsURLConnection.setDefaultSSLSocketFactory(previous);
        }
    }
}
