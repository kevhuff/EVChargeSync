package engineering.hide.chargesync;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import android.content.SharedPreferences;
import android.security.keystore.*;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import java.util.concurrent.*;

public class Main extends Activity {
 WebView web;
 SharedPreferences prefs;
 ExecutorService queue=Executors.newSingleThreadExecutor();
 public void onCreate(Bundle state){
  super.onCreate(state);
  prefs=getSharedPreferences("device",MODE_PRIVATE);
  web=new WebView(this); web.setBackgroundColor(0xff141517);
  android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.addView(web);setContentView(root);
  if(android.os.Build.VERSION.SDK_INT>=35) root.setOnApplyWindowInsetsListener((v,i)->{
    android.graphics.Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(a.left,a.top,a.right,a.bottom);return i;});
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
  });
  WebSettings s=web.getSettings(); s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  s.setBlockNetworkLoads(true); s.setJavaScriptEnabled(true);
  web.addJavascriptInterface(new Device(),"Device");
  web.loadUrl("file:///android_asset/index.html");
 }
 public void onBackPressed(){web.evaluateJavascript("back()",v->{if("false".equals(v))finish();});}
 protected void onDestroy(){queue.shutdownNow();web.destroy();super.onDestroy();}
 private static SecretKey key() throws Exception{
  KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);
  if(k.containsAlias("pair"))return (SecretKey)k.getKey("pair",null);
  KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder("pair",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
  return g.generateKey();
 }
 private static String crypt(String data,boolean save) throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  if(save){
   c.init(Cipher.ENCRYPT_MODE,key());
   return Base64.encodeToString(c.getIV(),2)+"."+Base64.encodeToString(c.doFinal(data.getBytes("UTF-8")),2);
  }
  String[] a=data.split("\\.");
  c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(a[0],2)));
  return new String(c.doFinal(Base64.decode(a[1],2)),"UTF-8");
 }
 public void onRequestPermissionsResult(int req,String[] permissions,int[] results){
  super.onRequestPermissionsResult(req,permissions,results);
  if(req==16){Alerts.reset(prefs,results.length>0&&results[0]==0);web.evaluateJavascript("refreshAlerts()",null);}
 }
 public class Device {
  @JavascriptInterface public boolean hasHistoryLink(){return prefs.contains("tessieHistory");}
  @JavascriptInterface public void unlinkHistory(){prefs.edit().remove("tessieHistory").apply();}
  @JavascriptInterface public void syncCharges(String vin,String token){
   final String identity=prefs.getString("pair","");
   final String saved=prefs.getString("tessieHistory","");
   queue.execute(()->{
    String response;
    try{
     if(identity.isEmpty())throw new IOException();
     boolean setup=!vin.isEmpty();
     JSONObject credentials=setup?new JSONObject().put("vin",vin).put("key",token):new JSONObject(crypt(saved,false));
     String vehicle=credentials.getString("vin"),bearer=credentials.getString("key");
     if(!vehicle.matches("[A-HJ-NPR-Z0-9]{17}")||!bearer.matches("[!-~]{8,8192}"))throw new IOException();
     long now=System.currentTimeMillis()/1000;
     URL url=new URL("https://api.tessie.com/"+vehicle+"/charges?from="+(now-90L*86400)+"&to="+now);
     HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
     try{
      conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
      conn.setConnectTimeout(7000);conn.setReadTimeout(15000);
      conn.setRequestProperty("Authorization","Bearer "+bearer);
      int status=conn.getResponseCode();
      if(status!=200)response="{\"error\":\"Tessie HTTP "+status+". Check API access, VIN and token.\"}";
      else{
       ByteArrayOutputStream out=new ByteArrayOutputStream();
       try(InputStream in=conn.getInputStream()){
        byte[] buf=new byte[8192];int n;
        while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>4194304)throw new IOException();}
       }
       org.json.JSONArray rows=new JSONObject(out.toString("UTF-8")).getJSONArray("results"), filtered=new org.json.JSONArray();
       for(int i=0;i<rows.length();i++){
        JSONObject row=rows.getJSONObject(i), charge=new JSONObject();
        for(String k:new String[]{"id","started_at","ended_at","energy_added","starting_battery","ending_battery","is_supercharger"})
         charge.put(k,row.opt(k));
        filtered.put(charge);
       }
       if(!identity.equals(prefs.getString("pair",""))||!saved.equals(prefs.getString("tessieHistory","")))throw new IOException();
       if(setup&&!prefs.edit().putString("tessieHistory",crypt(credentials.toString(),true)).commit())throw new IOException();
       response=new JSONObject().put("rows",filtered).toString();
      }
     }finally{conn.disconnect();}
    }catch(Exception e){response="{\"error\":\"History sync failed. Check connection and Tessie credentials.\"}";}
    String js="historyResponse("+JSONObject.quote(response)+")";
    runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript(js,null);});
   });
  }
  @JavascriptInterface public void tap(){runOnUiThread(()->web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK));}
  @JavascriptInterface public boolean alerts(){return prefs.getBoolean("alerts",false)&&Alerts.allowed(Main.this);}
  @JavascriptInterface public void setAlerts(boolean on){
   if(on&&android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
    runOnUiThread(()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},16));return;
   }
   Alerts.reset(prefs,on);
  }
  @JavascriptInterface public String samples(){return prefs.getString("samples","[]");}
  @JavascriptInterface public boolean background(){return Sampler.enabled(Main.this);}
  @JavascriptInterface public boolean schedule(boolean on){return Sampler.configure(Main.this,on);}
  @JavascriptInterface public String history(){return prefs.getString("ledger","{}");}
  @JavascriptInterface public void storeHistory(String data){prefs.edit().putString("ledger",data).apply();}
  @JavascriptInterface public void protectPairing(boolean enabled){
   runOnUiThread(()->{if(enabled)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);});
  }
  @JavascriptInterface public String read(){return prefs.getString("ui","{}");}
  @JavascriptInterface public void write(String d){prefs.edit().putString("ui",d).apply();}
  @JavascriptInterface public boolean paired(){return prefs.contains("pair");}
  @JavascriptInterface public void request(int id,String action,String data){
   queue.execute(()->{
    String result;
    String identity=prefs.getString("pair","");
    try{
     if(action.equals("forget")){Sampler.configure(Main.this,false);Alerts.reset(prefs,false);}
     result=call(prefs,action,data);
     if(action.equals("status"))Alerts.observe(Main.this,prefs,identity,new JSONObject(result));
    }
    catch(Exception ex){if(action.equals("status"))Alerts.observe(Main.this,prefs,identity,null);result="{\"errorMessage\":\"Cannot reach server. Check network and pairing key.\"}";}
    String js="receive("+id+","+JSONObject.quote(result)+")";
    runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript(js,null);});
   });
  }
 }
 static String call(SharedPreferences prefs,String action,String body)throws Exception{
  if(action.equals("forget")){prefs.edit().remove("tessieHistory").remove("samples").remove("pair").commit();return "{}";}
  boolean pair=action.equals("pair"), update=action.equals("settings");
  JSONObject cfg=new JSONObject(pair?body:crypt(prefs.getString("pair",""),false));
  String origin=cfg.getString("host"), token=cfg.getString("token");
  if((!origin.equals("http://127.0.0.1:8766")&&!origin.matches("https://[A-Za-z0-9.-]+(:[0-9]{1,5})?"))||!token.matches("[A-Za-z0-9_-]{32,128}"))throw new IOException();
  HttpURLConnection h=(HttpURLConnection)new URL(origin+"/v1/"+(update?"settings":"status")).openConnection();
  try{
   h.setConnectTimeout(7000);h.setReadTimeout(9000);h.setInstanceFollowRedirects(false);h.setUseCaches(false);
   h.setRequestProperty("Authorization","Bearer "+token);
   if(update){h.setDoOutput(true);h.setRequestProperty("Content-Type","application/json");try(OutputStream o=h.getOutputStream()){o.write(body.getBytes("UTF-8"));}}
   if(h.getResponseCode()==409)return "{\"errorMessage\":\"Profiles changed elsewhere. Reopen the editor and try again.\"}";
   if(h.getResponseCode()!=200)throw new IOException();
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   try(InputStream in=h.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){out.write(b,0,n);if(out.size()>131072)throw new IOException();}}
   String result=out.toString("UTF-8");
   if(new JSONObject(result).getInt("version")!=1)throw new IOException();
   if(pair&&!prefs.edit().putString("pair",crypt(body,true)).commit())throw new IOException();
   return result;
  }finally{h.disconnect();}
 }
}
