let sharing=false,lastTap=0
function toggleShare(on){
 sharing=on
 $('notice').textContent=''
 go('home')
}
function options(){
 return '<h2>Phone preferences</h2>'+
 row('wave','Haptic feedback','<i class="switch '+(pref.haptic!==false?'on':'')+'"></i>','pref.haptic=pref.haptic===false;persist();render()')+
 row('sun','Screenshot mode','›','toggleShare(true)')+
 '<small>Temporarily hides pairing status, costs and diagnostics on the dashboard. Battery and range remain visible. Leave the dashboard to exit.</small>'+
 (live?row('pulse','Charging alerts','<i class="switch '+(Device.alerts?.()?'on':'')+'"></i>','toggleAlerts()')+
 '<small>Start, completion, stops and connection failures after a status check. Enable background logging below for checks while closed. Alerts can be delayed or missed.</small>':'')
}
function toggleAlerts(){
 Device.setAlerts?.(!Device.alerts?.());render()
}
function refreshAlerts(){
 if(page==='settings')render()
 if(!Device.alerts?.())message('Allow notifications in Android settings for charging alerts.')
}
function tapFeedback(e){
 if(pref.haptic===false||!['edit','profiles','home','studio','car'].includes(page))return
 if(e.type==='click'?!e.target.closest('button'):e.target.type!=='range')return
 if(performance.now()-lastTap<90)return
 lastTap=performance.now();Device.tap?.()
}
document.addEventListener('click',tapFeedback,true)
document.addEventListener('input',tapFeedback,true)
