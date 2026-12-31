package engineering.hide.chargesync;
import android.app.job.*;
import android.content.*;
import org.json.*;
import java.util.concurrent.*;

public class Sampler extends JobService {
 static final int ID=1401;
 FutureTask<Void> task;
 static boolean enabled(Context c){return c.getSystemService(JobScheduler.class).getPendingJob(ID)!=null;}
 static boolean configure(Context c,boolean on){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(!on){scheduler.cancel(ID);return true;}
  try{
   JobInfo info=new JobInfo.Builder(ID,new ComponentName(c,Sampler.class))
    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(900000L).setPersisted(true).build();
   return scheduler.schedule(info)==JobScheduler.RESULT_SUCCESS;
  }catch(RuntimeException ex){return false;}
 }
 public boolean onStartJob(JobParameters params){
  task=new FutureTask<Void>(()->{
   try{
    SharedPreferences prefs=getSharedPreferences("device",MODE_PRIVATE);
    String identity=prefs.getString("pair","");
    if(identity.isEmpty())return null;
    JSONObject result;
    try{result=new JSONObject(Main.call(prefs,"status",""));}
    catch(Exception e){if(!Thread.currentThread().isInterrupted()&&enabled(this))Alerts.observe(this,prefs,identity,null);return null;}
    if(!Thread.currentThread().isInterrupted()&&enabled(this))Alerts.observe(this,prefs,identity,result);
    JSONObject v=result.getJSONObject("vehicle");
    if(v.optLong("timestamp",0)==0)return null;
    JSONArray buffer=new JSONArray(prefs.getString("samples","[]"));
    if(result.optString("state").equals("offline")||!result.optBoolean("live"))return null;
    if(buffer.length()>0&&buffer.getJSONObject(buffer.length()-1).optLong("timestamp")>=v.optLong("timestamp"))return null;
    JSONObject sample=new JSONObject().put("state",result.getString("state"));
    for(String key:new String[]{"timestamp","added","battery"})sample.put(key,v.opt(key));
    buffer.put(sample);
    while(buffer.length()>3000)buffer.remove(0);
    if(!Thread.currentThread().isInterrupted()&&identity.equals(prefs.getString("pair",""))&&enabled(this))
     prefs.edit().putString("samples",buffer.toString()).commit();
   }catch(Exception ignored){}finally{if(!Thread.currentThread().isInterrupted())jobFinished(params,false);}
   return null;
  });
  new Thread(task).start();
  return true;
 }
 public boolean onStopJob(JobParameters params){if(task!=null)task.cancel(true);return false;}
}
