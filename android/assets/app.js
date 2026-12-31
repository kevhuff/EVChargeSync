const $=id=>document.getElementById(id), esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const names={charging:'Charging',waiting:'Waiting',complete:'Complete',disconnected:'Disconnected',fault:'Fault',offline:'Data unavailable'}
const models=['Model S','Model 3','Model X','Model Y','Cybertruck'], paints=['Midnight Silver Metallic','Pearl White','Solid Black','Ultra Red','Deep Blue','Quicksilver']
const colors=['#38eb55','#ff352f','#2377ff','#b65cff','#ffbd30','#ffffff']
const paths={wave:'M2 12Q7 0 12 12T22 12',sync:'M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6',power:'M12 2v10M7 5a9 9 0 1 0 10 0',light:'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4',pulse:'M2 13h5l3-10 4 18 3-8h5',battery:'M2 6h18v12H2zM23 10v4M5 10h9v4H5z',sun:'M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2'}
function icon(k,c='currentColor'){return `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`}
const demo=()=>({state:'charging',mode:'auto',manual:'charging',paused:false,devices:['Sample garage light'],vehicle:{battery:72,usable:71,limit:80,miles:227,volts:240,amps:32,kw:7.7,added:12.6,rate:23,remaining:58,heater:false},profiles:Object.fromEntries(Object.keys(names).map((k,i)=>[k,{color:colors[[0,2,5,3,1,4][i]],brightness:85,low:15,speed:10,hold:0,effect:['breathe','pulse','solid','off','pulse','off'][i]}]))})
let pref=JSON.parse(Device.read()),live=Device.paired(),d=live?null:pref.demo||demo(),model=pref.model||0,wheel=pref.wheel||0,paint=pref.paint||0,page='home',draft,state,revision,dirty=false,busy=false,failure='',tick=0,callbacks={},toast,started
const persist=()=>Device.write(JSON.stringify({model,paint,wheel,decor,slots:pref.slots,haptic:pref.haptic,recent:pref.recent,demo:live?pref.demo:d}))
function message(s){if(sharing)return;$('notice').textContent=s;clearTimeout(toast);toast=setTimeout(()=>$('notice').textContent='',4300)}
function receive(id,str){callbacks[id](JSON.parse(str));delete callbacks[id]}
async function send(action,body={}){
 if(busy)return
 busy=true
 try{
 const result=await new Promise(resolve=>{callbacks[++tick]=resolve;Device.request(tick,action,JSON.stringify(body))})
 if(result.errorMessage)throw Error(result.errorMessage)
 if(action==='forget'){syncNote='';ledger.last=0;for(const r of ledger.rows)r.open=false;writeLog();live=false;d=pref.demo||demo()}
 else{if(!result.profiles||!names[result.state])throw Error('Unexpected server response');d=result;live=true}
 failure=''
 collect()
 if(action==='status'){if(['home','battery'].includes(page)||(['log','analytics'].includes(page)&&!document.querySelector('details[open],input:focus')&&!window.editingRate))render()}
 else{go('home');message(action==='settings'?'Controller settings saved':live?'Connected':'Disconnected. Demo mode active.')}
 }catch(e){failure=e.message;message(failure);if(page==='home')render()}
 finally{busy=false}
}
function save(extra={}){
 if(busy)return message('Refreshing. Please retry in a moment.')
 const payload={revision:page==='edit'?revision:d.revision,profiles:d.profiles,mode:d.mode,manual:d.manual,paused:d.paused,...extra}
 if(live)return send('settings',payload)
 Object.assign(d,payload);persist();go('home');message('Saved in demo mode')
}
function back(){if(sharing){toggleShare(false);return true}if($('colorSheet').open){closeColor(false);return true}if(page==='home')return false;go('home');return true}
function go(p){window.editingRate=false;if(p!=='home')sharing=false;cacheOpen=false;page=p;window.scrollTo(0,0)
 if(live&&['analytics','log'].includes(p)){
  collect()
  if(Device.hasHistoryLink?.()&&Date.now()>=nextTry&&Date.now()-(ledger.synced||0)>3600000&&!syncing)return syncHistory()
 }
 render()}
function head(s){return `<header><div><button aria-label="Back" onclick="back()">‹</button> ${s}</div>${badge()}</header>`}
function badge(){if(sharing)return '<button class="tag" onclick="toggleShare(false)">Done</button>';return `<span class="tag">${live?(failure?'OFFLINE':d?'PAIRED':'CONNECTING'):'DEMO'}</span>`}
function row(i,label,value,click){return `<button class="row" onclick="${click}">${icon(i)}${label}<span class="end">${value}</span></button>`}
function val(v,s=''){return typeof v==='number'?Math.round(v*10)/10+s:'—'}
function active(){return d.mode==='auto'?d.state:d.manual}
function thumb(i,hero=false){
 const width=hero?1254:360
 return '<canvas class="vehicle '+(hero?'hero':'mini')+'" width="'+width+'" height="'+width/2+'" data-model="'+i+'" data-paint="'+(i===model?paint:-1)+'"></canvas>'
}
function home(){
 let h=`<header><div>${icon('wave','#99f1d4')} ChargeSync</div><div class="flex">${badge()}<button aria-label="Settings" onclick="go('settings')"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white"><circle cx="12" cy="12" r="8" stroke-width="3"/><circle cx="12" cy="12" r="3" stroke-width="1.6"/><circle cx="12" cy="12" r="10" stroke-width="3" stroke-dasharray="3 4.854"/></svg></button></div></header>${warning()}`
 if(!d)return h+`<p>Waiting for your controller…</p><button class="secondary" onclick="send('status')">Retry</button>`
 const v=d.vehicle,p=d.profiles[active()]
 return h+`<div class="panes"><section><button onclick="go('car')" style="text-align:left"><h1>${models[model]} ⌄</h1><span class="muted">${model===0?'Performance':paints[paint]}</span></button>
 <br><button class="flex" onclick="go('battery')">${icon('battery','#66ec82')} ${val(v.battery,'%')} <span class="mint">· ${names[d.state]}</span> ›</button>
 <button aria-label="Vehicle appearance" onclick="go('car')" style="display:block;width:100%">${garage()}</button>
 <div class="stats"><span>${val(v.amps,' A')}</span><span>${val(v.volts,' V')}</span><span>${val(v.kw,' kW')}</span></div>
 ${sessionLine(v)}
 </section><section>${row('sync','Auto sync',`<i class="switch ${d.mode==='auto'?'on':''}"></i>`,d.mode==='auto'?"save({mode:'manual',manual:d.state})":"save({mode:'auto',paused:false})")}
 ${row('light','Garage lights',(d.paused?'Paused · Resume ':p.effect==='off'?'Profile off ':'')+icon('power',d.paused?'#888':'#99f1d4'),'save({paused:!d.paused})')}
 ${row('pulse',names[active()]+' effect',icon('wave',p.color)+' '+p.effect+' ›',"edit(active())")}
 ${row('sun','Brightness',p.brightness+'% ›','edit(active())')}
 ${row('battery','Battery details',val(v.miles,' mi')+' ›',"go('battery')")}
 ${row('pulse','Analytics','›',"go('analytics')")}
 ${row('pulse','Charging history',(sharing?'':rateText())+' ›',"go('log')")}
 ${row('light','Customize garage','›',"go('studio')")}
 ${row('wave','Lighting configuration','›',"go('profiles')")}
 ${live?'':'<button class="primary" onclick="go(\'settings\')">Connect your controller</button>'}</section></div>`
}
function battery(){
 let v=d.vehicle
 return head('Battery')+warning()+`<h1>${val(v.battery,'%')}</h1><progress max="100" value="${Number(v.battery)||0}"></progress>
 <div class="spread"><span>${names[d.state]}</span><span>Limit ${val(v.limit,'%')}</span></div><h2>Battery & range</h2>`+
 [['Rated range',val(v.miles,' mi')],['Usable charge',val(v.usable,'%')],['Battery heater',v.heater==null?'—':v.heater?'On':'Off'],['Time to target',val(v.remaining,' min')],['Energy added',val(v.added,' kWh')],['Charging rate',val(v.rate,' mi/h')],['Charger power',val(v.kw,' kW')],['Current',val(v.amps,' A')],['Voltage',val(v.volts,' V')]].map(([l,t])=>`<div class="row">${l}<span class="end">${t}</span></div>`).join('')+`<p>${live?'Last vehicle report · '+(v.timestamp?new Date(v.timestamp*1000).toLocaleString():'Time unavailable'):'Sample data'}<br>— means no reading was reported.</p>`
}
function appearance(){
 return head('Vehicle appearance')+'<div class="picker"><div class="preview">'+thumb(model,true)+'</div>'+paintOptions()+'</div>'+wheelOptions()+'<h2>Select model</h2>'+models.map((m,i)=>`<button class="row" onclick="model=${i};persist();render()">${thumb(i)}${m}<span class="end mint">${i===model?'✓':'○'}</span></button>`).join('')+'<p>Paint is an approximation. The connected VIN stays the same.</p><button class="primary" onclick="back()">Done</button>'
}
function paintOptions(){return `<div class="colors">${['#55585e','#eeeeee','#090909','#b72630','#184486','#a6adb5'].map((c,i)=>`<button aria-label="${paints[i]}" class="dot ${i===paint?'chosen':''}" style="background:linear-gradient(140deg,#ffffff91,transparent 50%),${c}" onclick="paint=${i};persist();render()"></button>`).join('')}</div>${paints[paint]}`
}
function edit(k){state=k;draft={...d.profiles[k]};draft.period=+(draft.speed*2+draft.hold).toFixed(2);revision=d.revision;started=performance.now();go('edit')}
function slider(key,title,min,max,unit){
 return `<label class="spread">${title}<span id="${key}Val">${draft[key]}${unit}</span></label><input aria-label="${title}" type="range" step="${unit===' s'?0.1:1}" min="${min}" max="${max}" value="${draft[key]}" oninput="adjust('${key}',+this.value,'${unit}')" id="${key}">`
}
function adjust(k,v,u){
 draft[k]=v;$(k+'Val').textContent=v+u
 if(k==='brightness'){draft.low=Math.min(draft.low,v);if($('low')){$('low').max=v;$('low').value=draft.low;$('lowVal').textContent=draft.low+'%'}}
 if(k==='period'||k==='hold'){
  const max=Math.max(0,+(draft.period-0.1).toFixed(1))
  draft.hold=Math.min(draft.hold,max)
  draft.speed=+((draft.period-draft.hold)/2).toFixed(3)
  $('hold').max=max;$('hold').value=draft.hold;$('holdVal').textContent=draft.hold+' s'
  $('timing').textContent=timing()
  started=performance.now()
 }
}
function timing(){
 if(!draft.period)return '0 s · steady light'
 if(draft.period<0.5)return 'Fast cycle · static waveform preview only'
 return 'One full cycle every '+draft.period+' s'
}
function nudge(delta){
 const input=$('period')
 input.value=Math.max(0,Math.min(20,+input.value+delta)).toFixed(1)
 input.dispatchEvent(new Event('input'))
}
function editor(){
 let p=draft,moving=['pulse','breathe'].includes(p.effect)
 return head(names[state]+' effect')+`<div class="panes"><section><div class="art sign" id="sign"></div><div class="tabs">${['solid','breathe','pulse','off'].map(k=>`<button class="${k===p.effect?'sel':''}" onclick="draft.effect='${k}';render()">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div>
 ${p.effect==='off'?'':`<div class="colors">${colors.map(c=>`<button aria-label="${c}" class="dot ${c===p.color?'chosen':''}" style="background:${c}" onclick="draft.color='${c}';render()"></button>`).join('')}<button aria-label="Custom color" class="dot" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)" onclick="custom()"></button></div>
 <canvas id="wave" width="720" height="120"></canvas></section><section>
 ${moving?slider('period',p.effect==='pulse'?'Pulse cycle':'Breathing cycle',0,20,' s')+`<div class="spread"><button class="step" onclick="nudge(-0.1)">−0.1</button><small id="timing">${timing()}</small><button class="step" onclick="nudge(0.1)">+0.1</button></div>`:''}
 ${p.effect==='breathe'?slider('low','Minimum brightness',0,p.brightness,'%'):''}
 ${slider('brightness',moving?'Maximum brightness':'Brightness',0,100,'%')}
 ${moving?slider('hold','Hold at peak',0,Math.max(0,+(p.period-0.1).toFixed(1)),' s'):''}`}
 ${p.effect==='off'?'</section><section>':''}
 <small>Phone preview · Cloud lights need at least 1 s per phase. Shorter phases stretch to 1 s. Fades are stepped and network delays can slow them.</small>
 <button class="primary" onclick="commit(false)">Save profile</button><button class="secondary" onclick="commit(true)">Save & run manually</button><small>Manual mode stays on until you enable Auto sync or the controller restarts.</small></section></div>`
}
function commit(run){
 if(live&&!d.fineTiming&&(draft.speed<8||!Number.isInteger(draft.speed)||!Number.isInteger(draft.hold)))return message('Update the controller to 1.1 to save fine timing.')
 const {period,...profile}=draft
 save({profiles:{...d.profiles,[state]:profile},...(run?{manual:state,mode:'manual',paused:false}:{})})}
function frame(){
 if(page!=='edit')return
 const p=draft,cycle=p.speed*2+p.hold,elapsed=cycle<0.5?0:(performance.now()-started)/1000
 function level(t){if(!cycle||!p.speed)return p.effect==='off'?0:p.brightness;t%=cycle;return p.effect==='off'?0:p.effect==='solid'?p.brightness:p.effect==='pulse'?(t<p.speed+p.hold?p.brightness:0):p.low+(p.brightness-p.low)*(1+Math.cos(Math.PI*Math.max(0,t-p.hold)/p.speed))/2}
 const [r,g,b]=p.color.slice(1).match(/../g).map(h=>parseInt(h,16)/255)
 const hue=Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b)*180/Math.PI
 $('sign').style.filter='hue-rotate('+(hue-120)+'deg) saturate('+(Math.max(r,g,b)-Math.min(r,g,b))+') brightness('+(0.28+level(elapsed)*.009)+')'
 const c=$('wave')?.getContext('2d');if(!c)return
 c.clearRect(0,0,720,120);c.lineWidth=4;c.strokeStyle=p.color;c.shadowColor=p.color;c.shadowBlur=12;c.beginPath()
 for(let x=0;x<=720;x+=2)c.lineTo(x,110-level(elapsed+cycle*x/360))
 c.stroke()
}
setInterval(frame,33)
function settings(){
 return head('Settings')+warning()+`<h2>${live?'Your controller':'Connect your controller'}</h2>
 ${live?`<p>Paired · Tessie</p><button class="secondary" onclick="send('forget')">Disconnect this phone</button><small>Automation continues on the server.</small>`:`<p>Enter your controller HTTPS address and private phone key. Never enter your Tesla password.</p>
 <form onsubmit="event.preventDefault();send('pair',{host:this.hostUrl.value.trim().replace(/\\/+$/,''),token:this.key.value.trim()})">
 <input name="hostUrl" type="url" placeholder="https://your-server" required autocomplete="off" aria-label="Server address">
 <input name="key" type="password" required autocomplete="off" placeholder="Phone key" aria-label="Phone key">
 <button class="primary">Pair controller</button></form>`}
 ${options()}<h2>Electricity cost</h2>${rateForm()}${tracking()}<h2>Connected lights</h2>${(d?.devices||[]).map(n=>`<div class="row">${icon('light')} ${esc(n)}</div>`).join('')}
 <p>Cync and Home Assistant lights are configured on your private server. Selected lights share one profile.</p>
 ${live?'':`<h2>Simulate vehicle state</h2><select aria-label="Demo state" onchange="d.state=this.value;persist();go('home')">${Object.entries(names).map(([k,v])=>`<option value="${k}" ${d.state===k?'selected':''}>${v}</option>`).join('')}</select>`}
 <small>H.I.D.E. · ChargeSync 1.6.1</small>`
}
function profiles(){return head('Lighting configuration')+'<div class="grid">'+Object.keys(names).map(k=>row('wave',names[k],`${icon('pulse',d.profiles[k].color)} ${d.profiles[k].effect} ›`,`edit('${k}')`)).join('')+'</div><p>Tap a state to edit its lighting. Auto sync follows the vehicle report.</p>'}
function render(){Device.protectPairing?.((page==="settings"&&!live)||page==="linkHistory");if(!cached())cacheOpen=false;$('app').innerHTML=({linkHistory,settings,home,battery,profiles,studio,analytics,log:logPage,edit:editor,car:appearance})[page]()+(sharing?'':cacheNote());drawCars();syncSign();frame()}
render()
if(live)send('status')
setInterval(()=>{if(live&&!document.hidden&&!busy)send('status')},15000)
function warning(){if(sharing)return '';return [failure,cached()?null:d?.error,d?.light_error,d?.ha_error].filter(Boolean).map(e=>`<div class="warn">${esc(e)}</div>`).join('')}
