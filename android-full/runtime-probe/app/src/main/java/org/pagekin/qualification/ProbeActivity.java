package org.pagekin.qualification;
import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;
import java.io.*;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.atomic.AtomicBoolean;

public class ProbeActivity extends Activity {
    private static final AtomicBoolean started=new AtomicBoolean();
    private NativeIpcBridge bridge;
    private org.json.JSONObject hostDescriptor;
    private android.webkit.WebView activeWebView;
    private native int runNode(String root,String cache,String home);
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        TextView text=new TextView(this);text.setText("Running original Pagekin SQLite qualification on Android");setContentView(text);
        if(!started.compareAndSet(false,true))return;
        new Thread(()->{
            File root=new File(getFilesDir(),"runtime");
            File report=new File(root,"device-result.json");
            try{
                if(report.exists()&&!report.delete())throw new IOException("old report");
                copyTree("runtime",root);
                File descriptor=new File(root,"host.json");
                if(descriptor.exists()&&!descriptor.delete())throw new IOException("old host descriptor");
                waitForHost(descriptor);
                System.loadLibrary("node");System.loadLibrary("pagekin_runtime");
                int code=runNode(root.getCanonicalPath(),getCacheDir().getCanonicalPath(),getNoBackupFilesDir().getCanonicalPath());
                if(!report.exists())throw new IOException("Node returned without a report, code="+code);
            }catch(Throwable e){
                try{root.mkdirs();File tmp=new File(root,"host-error.txt");Files.write(tmp.toPath(),e.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));}catch(Exception ignored){}
                runOnUiThread(()->text.setText(e.toString()));
            }
        },"pagekin-node").start();
    }
    private void waitForHost(File descriptor){
        new Thread(()->{
            long deadline=android.os.SystemClock.elapsedRealtime()+120000;
            while(!descriptor.exists()&&android.os.SystemClock.elapsedRealtime()<deadline)android.os.SystemClock.sleep(100);
            if(!descriptor.exists())return;
            try{
                org.json.JSONObject config=new org.json.JSONObject(new String(Files.readAllBytes(descriptor.toPath()),java.nio.charset.StandardCharsets.UTF_8));
                runOnUiThread(()->{
                    try{hostDescriptor=config;showWebView(false);}
                    catch(Exception e){try{Files.write(new File(descriptor.getParentFile(),"host-error.txt").toPath(),e.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));}catch(Exception ignored){}}
                });
            }catch(Exception ignored){}
        },"pagekin-host-ready").start();
    }
    private void showWebView(boolean originalRenderer)throws Exception{
        if(bridge!=null)bridge.close();
        android.webkit.WebView old=activeWebView;
        activeWebView=new android.webkit.WebView(this);
        setContentView(activeWebView);
        if(old!=null)old.destroy();
        bridge=new NativeIpcBridge(activeWebView,hostDescriptor,originalRenderer);
    }
    void openOriginalRenderer()throws Exception{if(hostDescriptor==null)throw new IllegalStateException("host not ready");showWebView(true);}
    @Override protected void onDestroy(){if(bridge!=null)bridge.close();if(activeWebView!=null)activeWebView.destroy();super.onDestroy();}
    private void copyTree(String asset,File target)throws IOException{
        String[] children=getAssets().list(asset);
        if(children!=null&&children.length>0){
            if(!target.isDirectory()&&!target.mkdirs())throw new IOException(target.toString());
            for(String child:children)copyTree(asset+"/"+child,new File(target,child));
        }else{
            try(InputStream in=getAssets().open(asset)){Files.copy(in,target.toPath(),StandardCopyOption.REPLACE_EXISTING);}
        }
    }
}
