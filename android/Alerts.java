package engineering.hide.chargesync;
import android.app.*;
import android.content.*;
import org.json.JSONObject;

final class Alerts {
 static final String CHANNEL="charging";
 static boolean allowed(Context c){
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  NotificationChannel ch=nm.getNotificationChannel(CHANNEL);
  return nm.areNotificationsEnabled()&&(ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
 }
 static synchronized void reset(SharedPreferences p,boolean on){
  p.edit().putBoolean("alerts",on).remove("alertState").remove("alertTime").remove("unreachable").apply();
 }
 static synchronized void observe(Context c,SharedPreferences p,String identity,JSONObject data){
  if(identity.isEmpty()||!identity.equals(p.getString("pair",""))||!p.getBoolean("alerts",false))return;
  String before=p.getString("alertState",""), title=null;
  if(data==null||"offline".equals(data.optString("state"))){
   if(p.getBoolean("unreachable",false))return;
   p.edit().putBoolean("unreachable",true).apply();
   title=data==null?"Controller connection lost":"Vehicle data unavailable";
  }else{
   JSONObject v=data.optJSONObject("vehicle");
   if(!data.optBoolean("live")||v==null)return;
   long t=v.optLong("timestamp");
   if(t<=p.getLong("alertTime",0)||Math.abs(System.currentTimeMillis()/1000-t)>300)return;
   String state=data.optString("state");
   p.edit().putString("alertState",state).putLong("alertTime",t).remove("unreachable").apply();
   if(before.isEmpty()||before.equals(state))return;
   if(state.equals("charging"))title="Charging started";
   else if(state.equals("complete"))title="Charging complete";
   else if(state.equals("fault"))title="Charging fault";
   else if(before.equals("charging"))title="Charging stopped before completion was reported";
  }
  if(title==null)return;
  try{
   if(!allowed(c))return;
   NotificationManager nm=c.getSystemService(NotificationManager.class);
   nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Charging updates",NotificationManager.IMPORTANCE_DEFAULT));
   PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
   nm.notify(160,new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_charging)
     .setContentTitle(title).setContentText("Open ChargeSync to check status").setAutoCancel(true).setContentIntent(open).build());
  }catch(RuntimeException ignored){}
 }
}
