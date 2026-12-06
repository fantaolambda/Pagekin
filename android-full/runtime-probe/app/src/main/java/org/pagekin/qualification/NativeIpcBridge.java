package org.pagekin.qualification;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.net.Uri;
import androidx.webkit.WebViewAssetLoader;
import org.json.JSONObject;
import org.json.JSONArray;
import java.net.URL;
import java.net.HttpURLConnection;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

final class NativeIpcBridge implements AutoCloseable {
    private final String PAGE;
    private final String assetPrefix;
    private final WebView web;
    private final URL endpoint;
    private final String token;
    private final AtomicBoolean closed=new AtomicBoolean();
    private final ExecutorService queue=Executors.newFixedThreadPool(4);
    private final ExecutorService eventQueue=Executors.newSingleThreadExecutor();
    private final AtomicBoolean polling=new AtomicBoolean();
    NativeIpcBridge(WebView web, JSONObject descriptor, boolean originalRenderer)throws Exception{
        assetPrefix=originalRenderer?"/assets/renderer/":"/assets/bridge/";
        PAGE="https://appassets.androidplatform.net"+assetPrefix+"index.html";
        this.web=web;endpoint=new URL(descriptor.getString("url"));token=descriptor.getString("token");
        if(!"http".equals(endpoint.getProtocol())||!"127.0.0.1".equals(endpoint.getHost())||!"/invoke".equals(endpoint.getPath())
            ||endpoint.getPort()<1||endpoint.getUserInfo()!=null||endpoint.getQuery()!=null||endpoint.getRef()!=null||!token.matches("[a-f0-9]{64}"))
            throw new SecurityException("Invalid native runtime descriptor");
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(web.getContext())).build();
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !PAGE.equals(request.getUrl().toString());}
            @Override public boolean shouldOverrideUrlLoading(WebView view,String url){return !PAGE.equals(url);}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();
                if("https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())&&uri.getPort()==-1&&uri.getPath()!=null&&uri.getPath().startsWith(assetPrefix)){
                    WebResourceResponse response=loader.shouldInterceptRequest(uri);if(response!=null)return response;
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",java.util.Collections.emptyMap(),new java.io.ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(this,"PagekinNative");
        web.loadUrl(PAGE);
    }
    @JavascriptInterface public void invoke(String id,String channel,String args){
        if(closed.get()||!id.matches("[a-zA-Z0-9-]{1,80}")||!channel.matches("[a-zA-Z0-9:-]{1,100}")||args.length()>1000000){reply(id,false,"INVALID_IPC_REQUEST");return;}
        queue.execute(()->{
            HttpURLConnection conn=null;
            try{
                byte[] body=new JSONObject().put("channel",channel).put("args",new JSONArray(args)).toString().getBytes(StandardCharsets.UTF_8);
                conn=(HttpURLConnection)endpoint.openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(10000);conn.setReadTimeout(180000);
                conn.setRequestMethod("POST");conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("X-Pagekin-Token",token);conn.setDoOutput(true);
                conn.setFixedLengthStreamingMode(body.length);try(java.io.OutputStream out=conn.getOutputStream()){out.write(body);}
                int status=conn.getResponseCode();InputStream input=status<400?conn.getInputStream():conn.getErrorStream();
                if(input==null)throw new java.io.IOException("IPC empty response");
                String result;
                try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(out.size()+n>8*1024*1024)throw new java.io.IOException("IPC response too large");out.write(buffer,0,n);}result=new String(out.toByteArray(),StandardCharsets.UTF_8);
                }
                JSONObject json=new JSONObject(result);
                if(json.optBoolean("ok",false)){
                    Object value=json.opt("value");reply(id,true,value==null||value==JSONObject.NULL?"null":(value instanceof String?JSONObject.quote((String)value):value.toString()));
                }else reply(id,false,json.optString("error","IPC_HANDLER_FAILED"));
            }catch(Exception e){reply(id,false,"IPC_TRANSPORT_FAILED");}finally{if(conn!=null)conn.disconnect();}
        });
    }
    @JavascriptInterface public void startEvents(){
        if(closed.get()||!polling.compareAndSet(false,true))return;
        eventQueue.execute(()->{
            long cursor=0;
            while(!closed.get()){
                HttpURLConnection conn=null;
                try{
                    URL url=new URL("http","127.0.0.1",endpoint.getPort(),"/events");
                    conn=(HttpURLConnection)url.openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(10000);conn.setReadTimeout(10000);
                    conn.setRequestMethod("POST");conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("X-Pagekin-Token",token);conn.setDoOutput(true);
                    byte[] body=new JSONObject().put("after",cursor).toString().getBytes(StandardCharsets.UTF_8);
                    conn.setFixedLengthStreamingMode(body.length);try(java.io.OutputStream out=conn.getOutputStream()){out.write(body);}
                    int status=conn.getResponseCode();InputStream input=status<400?conn.getInputStream():conn.getErrorStream();
                    if(input==null)throw new java.io.IOException("empty event response");
                    String result;
                    try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){
                        byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(out.size()+n>8*1024*1024)throw new java.io.IOException("event response too large");out.write(buffer,0,n);}result=new String(out.toByteArray(),StandardCharsets.UTF_8);
                    }
                    JSONObject response=new JSONObject(result);
                    if(!response.optBoolean("ok",false)){eventFailure(response.optString("error","IPC_EVENT_TRANSPORT_FAILED"));return;}
                    JSONObject data=response.getJSONObject("value");JSONArray events=data.getJSONArray("events");long next=data.getLong("cursor");
                    if(next<cursor||next!=cursor+events.length())throw new java.io.IOException("invalid event sequence");
                    if(events.length()>0){String batch=events.toString();web.post(()->{
                        if(!closed.get()&&PAGE.equals(web.getUrl()))web.evaluateJavascript("window.__pagekinNativeEventBatch("+JSONObject.quote(batch)+")",null);
                    });}
                    cursor=next;
                    Thread.sleep(200);
                }catch(InterruptedException e){return;}
                catch(Exception e){if(!closed.get())eventFailure("IPC_EVENT_TRANSPORT_FAILED");return;}
                finally{if(conn!=null)conn.disconnect();}
            }
        });
    }
    private void eventFailure(String code){web.post(()->{if(!closed.get()&&PAGE.equals(web.getUrl()))web.evaluateJavascript("window.__pagekinNativeEventFailure("+JSONObject.quote(code)+")",null);});}
    private void reply(String id,boolean ok,String value){
        web.post(()->{
            if(!closed.get()&&PAGE.equals(web.getUrl()))web.evaluateJavascript("window.__pagekinNativeReply("+JSONObject.quote(id)+","+ok+","+JSONObject.quote(value)+")",null);
        });
    }
    @Override public void close(){if(closed.compareAndSet(false,true)){queue.shutdownNow();eventQueue.shutdownNow();web.removeJavascriptInterface("PagekinNative");}}
}
