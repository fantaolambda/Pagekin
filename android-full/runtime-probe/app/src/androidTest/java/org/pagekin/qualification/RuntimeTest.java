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
      android.util.Log.i("PagekinQualification",result.toString());
    }
  }
}
