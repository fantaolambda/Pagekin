package org.pagekin.qualification;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import java.io.File;
import java.nio.file.Files;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class RuntimeTest {
  private void awaitWebViewBridge(ActivityScenario<ProbeActivity> scenario)throws Exception{
    long deadline=SystemClock.elapsedRealtime()+30000;
    String last=null;
    while(SystemClock.elapsedRealtime()<deadline){
      java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
      java.util.concurrent.atomic.AtomicReference<String> value=new java.util.concurrent.atomic.AtomicReference<>();
      scenario.onActivity(a->{
        android.view.View child=((android.view.ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0);
        if(!(child instanceof android.webkit.WebView)){latch.countDown();return;}
        ((android.webkit.WebView)child).evaluateJavascript("window.bridgeQualification||null",r->{value.set(r);latch.countDown();});
      });
      assertTrue(latch.await(5,java.util.concurrent.TimeUnit.SECONDS));
      last=value.get();
      if(last!=null&&last.startsWith("{")){
        JSONObject result=new JSONObject(last);assertTrue(result.toString(),result.getBoolean("ok"));assertTrue(result.getBoolean("originalConfig"));assertTrue(result.getBoolean("events"));assertTrue(result.getBoolean("originalProjectCreated"));return;
      }
      SystemClock.sleep(200);
    }
    fail("Original native WebView IPC bridge never completed: "+last);
  }
  private void awaitOriginalRenderer(ActivityScenario<ProbeActivity> scenario)throws Exception{
    scenario.onActivity(a->{try{a.openOriginalRenderer();}catch(Exception e){throw new RuntimeException(e);}});
    long deadline=SystemClock.elapsedRealtime()+45000;String last=null;
    while(SystemClock.elapsedRealtime()<deadline){
      java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
      java.util.concurrent.atomic.AtomicReference<String> value=new java.util.concurrent.atomic.AtomicReference<>();
      scenario.onActivity(a->{
        android.webkit.WebView web=(android.webkit.WebView)((android.view.ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0);
        web.evaluateJavascript("({ready:!!document.querySelector('.stage-root'),book:document.body.innerText.includes('安卓原版书房验收'),text:document.body.innerText.slice(0,500)})",r->{value.set(r);latch.countDown();});
      });
      assertTrue(latch.await(5,java.util.concurrent.TimeUnit.SECONDS));last=value.get();
      if(last!=null&&last.startsWith("{")){JSONObject result=new JSONObject(last);if(result.optBoolean("ready")&&result.optBoolean("book"))return;}
      SystemClock.sleep(250);
    }
    fail("Original React workspace did not render the real book: "+last);
  }
  @Test public void originalSchemaAndWorkerOnEmbeddedAndroidNode()throws Exception{
    File root=new File(InstrumentationRegistry.getInstrumentation().getTargetContext().getFilesDir(),"runtime");
    File report=new File(root,"device-result.json"),error=new File(root,"host-error.txt");
    if(report.exists())assertTrue(report.delete());if(error.exists())assertTrue(error.delete());
    try(ActivityScenario<ProbeActivity> scenario=ActivityScenario.launch(ProbeActivity.class)){
      long deadline=SystemClock.elapsedRealtime()+120000;
      while(!report.exists()&&!error.exists()&&SystemClock.elapsedRealtime()<deadline)SystemClock.sleep(200);
      if(error.exists())fail(new String(Files.readAllBytes(error.toPath()), java.nio.charset.StandardCharsets.UTF_8));
      assertTrue("Embedded Node did not report",report.exists());
      JSONObject result=new JSONObject(new String(Files.readAllBytes(report.toPath()), java.nio.charset.StandardCharsets.UTF_8));
      assertTrue(result.toString(),result.getBoolean("ok"));
      assertEquals("24.22.1",result.getString("node"));
      assertEquals(42,result.getInt("worker"));
      assertTrue(result.getBoolean("sqlite"));
      assertTrue(result.getBoolean("schema"));
      assertTrue(result.getBoolean("controllers"));
      assertTrue(result.getBoolean("projectKnowledge"));
      assertTrue(result.getBoolean("projectController"));
      awaitWebViewBridge(scenario);
      awaitOriginalRenderer(scenario);
      android.util.Log.i("PagekinQualification",result.toString());
    }
  }
}
