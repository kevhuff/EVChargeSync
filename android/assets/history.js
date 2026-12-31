const ledger=JSON.parse(Device.history?.()||'{}')
ledger.rows=ledger.rows||[]
const writeLog=()=>Device.storeHistory?.(JSON.stringify(ledger))
const dollars=x=>x==null?'—':'$'+(Math.round((x+1e-9)*100)/100).toFixed(2)
const costOf=r=>r.rate==null||r.kwh==null?null:r.kwh*r.rate
function consume(log,s){
 const t=Math.floor(s.timestamp*1000)
 if(!Number.isFinite(t)||t<=0||t<=(log.last||0)||t>Date.now()+300000||s.state==='offline')return
 log.last=t
 if(log.rows.some(row=>row.tessie&&t>=row.start-60000&&t<=row.end))return
 const k=Number.isFinite(s.added)&&s.added>=0?s.added:null
 const charging=s.state==='charging'
 let r=log.rows.find(r=>r.open)
 if(r&&(t-r.end>6*3600000||(k!=null&&r.kwh!=null&&k+0.05<r.kwh))){
  r.open=false;r.partial=true;r=null
 }
 if(charging&&!r){
  r={start:t,end:t,open:true,rate:log.rate??null,first:s.battery,kwh:k}
  log.rows.unshift(r)
 }
 if(r){
  if(charging||s.state==='complete'||s.state==='waiting'){
   r.end=t
   if(k!=null)r.kwh=Math.max(k,r.kwh||0)
   if(s.battery!=null)r.last=s.battery
  }
  if(!charging)r.open=false
 }
 log.rows.sort((a,b)=>b.start-a.start)
}
function collect(){
 if(!live)return
 const prev=ledger.last
 const batch=JSON.parse(Device.samples?.()||'[]')
 for(const sample of batch)consume(ledger,sample)
 if(d?.live)consume(ledger,{...d.vehicle,state:d.state})
 if(prev!==ledger.last)writeLog()
}
function demoRows(){
 return [12.6,20.4,8.3,32.1,14.9].map((kwh,i)=>({kwh,rate:ledger.rate??null,end:Date.now()-[0,1,3,6,9][i]*86400000,start:Date.now()-[0,1,3,6,9][i]*86400000-kwh*360000,open:i===0}))
}
function rateText(){return ledger.rate==null?'Set rate':'$'+ledger.rate+'/kWh'}
function rateForm(){
 return `<form class="session" onsubmit="event.preventDefault();setRate(+this.price.value)">
 <label>Electricity rate · USD per kWh<input type="number" required step="0.00001" min="0" max="100" inputmode="decimal" name="price" placeholder="Example 0.15" value="${ledger.rate??''}"></label>
 <small>Use 0.15 for 15¢/kWh. Applies to new sessions and any previously unpriced entries.</small>
 <button class="primary">Save rate</button></form>`
}
function setRate(rate){window.editingRate=false;
 ledger.rate=rate
 for(const r of ledger.rows)if(r.rate==null&&!r.fast)r.rate=rate
 writeLog();render();message('Rate saved on this phone')
}
function tracking(){
 return live?row('sync','Background logging','<i class="switch '+(Device.background?.()?'on':'')+'"></i>','toggleLog()')+'<small>Optional checks about every 15 minutes. Android may delay checks. Short sessions may be missed.</small>':''
}
function toggleLog(){
 if(!Device.schedule?.(!Device.background()))return message('Could not change background logging')
 render()
}
function entry(i){
 const r=ledger.rows[i],local=new Date(r?.start||Date.now())
 const when=new Date(local.getTime()-local.getTimezoneOffset()*60000).toISOString().slice(0,16)
 return `<form onsubmit="event.preventDefault();recordEntry(${i},this)">
 <label>Session date and time<input required type="datetime-local" name="when" value="${when}"></label>
 <label>Energy added · kWh<input type="number" name="energy" required step="0.001" min="0" max="1000" value="${r?.kwh??''}"></label>
 <label>Rate · $/kWh<input type="number" name="price" step="0.00001" min="0" max="100" value="${r?.rate??ledger.rate??''}"></label>
 <button class="primary">Save session</button></form>`
}
function recordEntry(i,form){
 const start=Date.parse(form.when.value)
 if(!Number.isFinite(start)||start>Date.now())return message('Choose a past time')
 const old=ledger.rows[i],r={start,end:start,kwh:+form.energy.value,rate:form.price.value===''?null:+form.price.value,manual:true}
 if(old){r.tessie=old.tessie;ledger.rows[i]=r}else ledger.rows.unshift(r)
 ledger.rows.sort((a,b)=>b.start-a.start);writeLog();render()
}
function removeEntry(i){
 lastRemoved=ledger.rows.splice(i,1)[0];if(lastRemoved.tessie)(ledger.ignored??=[]).push(lastRemoved.tessie);writeLog();render()
}
let lastRemoved=null,rangeDays=30
function undoEntry(){if(lastRemoved.tessie)ledger.ignored=ledger.ignored.filter(id=>id!==lastRemoved.tessie);ledger.rows.push(lastRemoved);ledger.rows.sort((a,b)=>b.start-a.start);lastRemoved=null;writeLog();render()}
function logPage(){
 const all=live?ledger.rows:demoRows()
 const today=new Date(),midnight=new Date(today.getFullYear(),today.getMonth(),today.getDate())
 const first=new Date(midnight);first.setDate(first.getDate()+1-rangeDays)
 const rows=all.filter(r=>!rangeDays||r.start>=first)
 const energy=rows.reduce((sum,r)=>sum+(r.kwh||0),0)
 const costs=rows.map(costOf).filter(x=>x!=null)
 const day=t=>Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/86400000
 const month=t=>t.getFullYear()*12+t.getMonth()
 const months=rangeDays?0:1+Math.max(0,...rows.map(r=>month(today)-month(new Date(r.start))))
 const width=Math.ceil(months/24)||1
 const bins=Array(rangeDays||Math.ceil(months/width)).fill(0)
 for(const r of rows){
  const date=new Date(r.start)
  const delta=rangeDays?day(today)-day(date):Math.floor((month(today)-month(date))/width)
  if(delta>=0&&delta<bins.length)bins[bins.length-1-delta]+=r.kwh||0
 }
 const max=Math.max(1,...bins)
 return head('Charging history')+sourcePanel()+(live?'':'<p>Sample sessions · Demo only</p>')+
 '<div class="panes"><section><div class="tabs">'+[7,30,0].map(n=>`<button onclick="rangeDays=${n};render()" class="${rangeDays===n?'sel':''}">${n?n+' days':'All time'}</button>`).join('')+
 `</div><div class="figures"><div><small>Energy added</small><b>${energy.toFixed(1)} kWh</b></div><div><small>Est. cost</small><b class="mint">${dollars(costs.length?costs.reduce((a,b)=>a+b,0):null)}</b></div></div>
 <small>${rows.length} session${rows.length===1?'':'s'} · ${costs.length} priced</small>
 <h2>${rangeDays?'Last '+rangeDays+' days':width===1?'Monthly totals':'Every '+width+' months'} · kWh</h2><div class="spark">${bins.map(x=>'<i style="height:'+x/max*100+'%"></i>').join('')}</div><div class="spread"><small>${rangeDays?(rangeDays-1)+' days ago':new Date(today.getFullYear(),today.getMonth()-bins.length*width+1,1).toLocaleDateString([],{month:'short',year:'numeric'})}</small><small>Today</small></div>
 <h2>Electricity cost</h2>${rateForm()}
 <small>Estimates use reported energy added at the saved rate. Excludes charging losses and fees. Adjust individual entries for other rates.</small>${tracking()}</section>
 <section><h2>Sessions</h2><small>Saved on this phone. Phone observations can be partial. Missing data can split or merge sessions.</small>
 ${live?'<details class="session"><summary>＋ Add missed session</summary>'+entry(-1)+'</details>':''}
 ${lastRemoved&&live?'<button onclick="undoEntry()" class="link">Undo removal</button>':''}
 ${rows.length?'':'<p>No sessions recorded for this period.</p>'}
 ${rows.map(r=>{
 const i=all.indexOf(r)
 const label=r.manual?'Entered':r.tessie?'Tessie':r.open?'Last seen charging':r.partial?'Partial':'Observed'
 return '<details class="session"><summary><div class="spread"><b>'+new Date(r.start).toLocaleDateString()+'</b><b class="mint">'+dollars(costOf(r))+'</b></div><div class="spread"><small>'+label+'</small><span>'+val(r.kwh,' kWh')+' ›</span></div></summary><p>'+new Date(r.start).toLocaleTimeString()+(r.manual?'':' · '+Math.round((r.end-r.start)/60000)+' min observed')+'</p>'+(r.first==null?'':'<p>'+val(r.first,'%')+' → '+val(r.last,'%')+'</p>')+'<p>'+(r.rate==null?'No rate set':'$'+r.rate+'/kWh')+'</p>'+(live&&!r.open?'<details><summary>Edit as manual session</summary>'+entry(i)+'</details><button class="link" onclick="removeEntry('+i+')">Remove</button>':'')+'</details>'
 }).join('')}</section></div>`
}

let syncing=false,syncNote='',nextTry=0
function sourcePanel(){
 if(!live)return ''
 const linked=Device.hasHistoryLink?.()
 const stamp=ledger.synced?new Date(ledger.synced).toLocaleString():''
 return '<section class="session"><b>'+(linked?'Tessie history':'Phone observations')+'</b><p>'+
 esc(syncing?'Checking the past 90 days…':syncNote||(linked?'Last sync · '+stamp:'Only sessions seen while charging are logged automatically. Background logging is '+(Device.background?.()?'on.':'off.')))+
 '</p>'+(syncing?'':linked?'<button class="mint" onclick="syncHistory()">Sync now</button> · <button onclick="Device.unlinkHistory();syncNote=\'\';render()">Unlink history</button>':'<button class="mint" onclick="go(\'linkHistory\')">Sync past 90 days from Tessie ›</button>')+'</section>'
}
function linkHistory(){
 return head('Tessie history')+`<p>Use the same car as your paired controller. This imports completed sessions and replaces matching phone observations. Manual entries take priority.</p>
 <form onsubmit="event.preventDefault();syncHistory(this.vehicleId.value.trim().toUpperCase(),this.secret.value.trim())">
 <label>Vehicle VIN<input required name="vehicleId" autocomplete="off" pattern="[A-HJ-NPR-Za-hj-npr-z0-9]{17}" maxlength="17"></label>
 <label>Tessie API access token<input required name="secret" type="password" autocomplete="off" minlength="8"></label>
 <small>Use your Tessie API token, separate from the ChargeSync phone key. Credentials are encrypted on this phone. ChargeSync requests charges directly from Tessie when opening history or analytics, up to once an hour plus manual refreshes. API usage may count toward your plan.</small>
 <button class="primary">Link and sync</button></form><p>Unlink to erase the saved credentials. Imported sessions stay on this phone.</p>`
}
function syncHistory(vin='',token=''){
 if(!live||syncing)return
 syncing=true;nextTry=Date.now()+3600000
 if(page==='linkHistory')go('log');else render()
 Device.syncCharges(vin,token)
}
function mergeCharges(log,rows,now=Date.now()){
 let count=0,skipped=0
 for(const c of rows){
  const start=c.started_at*1000,end=c.ended_at*1000,id=String(c.id)
  if(!/^\d+$/.test(id)||!Number.isFinite(start)||!Number.isFinite(end)||start<=0||end<=start||end>now||!Number.isFinite(c.energy_added)||c.energy_added<=0)continue
  if(log.ignored?.includes(id))continue
  const matches=log.rows.filter(r=>r.tessie?r.tessie===id:r.start>=start-60000&&r.start<=end+30000)
  if(matches.some(r=>r.manual)){skipped++;continue}
  const old=matches.find(r=>r.tessie)||matches[0]
  const rate=c.is_supercharger?null:old?.rate??log.rate??null
  log.rows=log.rows.filter(r=>!matches.includes(r))
  log.rows.push({tessie:id,start,end,kwh:c.energy_added,first:c.starting_battery,last:c.ending_battery,rate,fast:!!c.is_supercharger})
  count++
 }
 log.rows.sort((a,b)=>b.start-a.start)
 return {count,skipped}
}
function historyResponse(json){
 syncing=false
 if(!live)return
 const data=JSON.parse(json)
 if(data.error)syncNote=data.error
 else{
  const result=mergeCharges(ledger,data.rows)
  ledger.synced=Date.now();writeLog()
  syncNote=result.count+' completed sessions synced · '+result.skipped+' manual overlaps skipped. Superchargers excluded from home pricing.'
 }
 if(page==='log'||page==='analytics')render()
 message(syncNote)
}
document.addEventListener('input',e=>{if(page==='log'&&e.target.name==='price')window.editingRate=true})
