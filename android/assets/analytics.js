function sessionLine(v){
 if(d.state!=='charging')return ''
 const r=live?ledger.rows.find(x=>x.open):null
 const rate=r?.rate??ledger.rate
 const cost=rate==null?'Set rate ›':dollars(costOf({rate,kwh:v.added}))
 const t=Number.isFinite(v.timestamp)?v.timestamp*1000:Date.now()
 const time=new Date(t+v.remaining*60000)
 let left='<b>—</b>',eta='—'
 if(Number.isFinite(v.remaining)&&v.remaining>=0&&!failure&&!cached()&&(!live||Number.isFinite(v.timestamp))){
 left='<b id="countdown" data-finish="'+time.getTime()+'">'+remainingText(time.getTime())+'</b>'
 eta=v.remaining===0?'Finishing':time.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 if(v.remaining>0&&time.toDateString()!==new Date(t).toDateString())eta+=' +1d'
 }
 return '<button class="sessionLine" onclick="go(\'log\')"><span><small>Est. finish</small><b>'+eta+'</b></span><span><small>Remaining</small>'+left+'</span>'+(sharing?'':'<span><small>Est. session cost</small><b class="mint">'+cost+'</b></span>')+'</button>'
}
let span=7,metric='energy',selected=-1
function analytics(){
 const days=span===84?7:1,year=span===365,count=year?12:span/days
 const today=new Date();today.setHours(0,0,0,0)
 const offset=n=>new Date(today.getFullYear(),today.getMonth(),today.getDate()+n)
 const fmt=date=>date.toLocaleDateString([],{month:'short',day:'numeric'})
 const pool=live?ledger.rows:demoRows()
 const month=i=>new Date(today.getFullYear(),today.getMonth()-11+i,1)
 const bins=Array.from({length:count},(_,i)=>{
  const first=year?month(i):offset(1-span+i*days),end=year?month(i+1):offset(1-span+(i+1)*days)
  const items=pool.filter(r=>r.start>=first&&r.start<end)
  const label=year?first.toLocaleDateString([],{month:'short',year:'numeric'}):fmt(first)+(days>1?' – '+fmt(offset((i+1)*days-span)):'')
  return {items,label,...totals(items)}
 })
 function totals(items){
  const measured=items.filter(r=>Number.isFinite(r.kwh))
  const priced=measured.filter(r=>Number.isFinite(r.rate))
  return {energy:measured.reduce((n,r)=>n+r.kwh,0),cost:priced.reduce((n,r)=>n+costOf(r),0),sessions:items.length,priced:priced.length,measured:measured.length}
 }
 const sum=totals(bins.flatMap(b=>b.items))
 const max=Math.max(.001,...bins.map(b=>b[metric]))
 const format=(b,m)=>m==='cost'?(b.priced?dollars(b.cost):'—'):m==='energy'?(b.measured?val(b.energy,' kWh'):'—'):String(b.sessions)
 const controls=(options,field,value)=>'<div class="tabs">'+options.map(([n,label])=>'<button class="'+(n===value?'sel':'')+'" onclick="'+field+'='+ (typeof n==='string'?"'"+n+"'":n)+';selected=-1;render()">'+label+'</button>').join('')+'</div>'
 const at=selected<0?count-1:selected
 const b=bins[at]
 const bars=bins.map((bin,i)=>'<button aria-label="'+bin.label+' · '+format(bin,metric)+'" class="'+(i===at?'picked':'')+'" onclick="selected='+i+';render()"><i style="height:'+(bin[metric]?Math.max(1,bin[metric]/max*100):0)+'%"></i></button>').join('')
 return head('Analytics')+(live?'':'<p>Sample sessions · Demo only</p>')+
 '<div class="panes"><section>'+controls([[7,'7 days'],[30,'30 days'],[84,'12 weeks'],[365,'Year']],'span',span)+
 '<div class="figures"><div><small>Energy added</small><b>'+format(sum,'energy')+'</b></div><div><small>Est. cost</small><b class="mint">'+format(sum,'cost')+'</b></div><div><small>Sessions</small><b>'+sum.sessions+'</b></div><div><small>Avg. per charge</small><b>'+dollars(sum.priced?sum.cost/sum.priced:null)+'</b></div></div>'+
 '<small>'+sum.priced+' of '+sum.sessions+' sessions priced · '+sum.measured+' with energy data</small>'+
 '<p>Based on recorded sessions by start date. Costs exclude losses and fees.</p>'+insights(bins.flatMap(x=>x.items))+'</section><section>'+
 controls([['energy','Energy'],['cost','Cost'],['sessions','Sessions']],'metric',metric)+
 '<div class="plot">'+bars+'</div><div class="spread"><small>'+fmt(year?month(0):offset(1-span))+'</small><small>Today</small></div>'+
 '<div class="detailLine"><small>'+b.label+'</small><b>'+format(b,'energy')+' · '+format(b,'cost')+'</b>'+b.sessions+' sessions · '+b.priced+' priced</div>'+
 '<small>Tap a column for '+(year?'monthly':days===1?'daily':'weekly')+' totals.</small>'+
 b.items.map(r=>'<details class="session"><summary>'+new Date(r.start).toLocaleString()+' · '+dollars(costOf(r))+'</summary><p>'+val(r.kwh,' kWh')+' · '+(r.manual?'Entered':r.open?'Last seen charging':Math.round((r.end-r.start)/60000)+' min observed')+'</p></details>').join('')+
 row('pulse','Charging history',rateText()+' ›',"go('log')")+'</section></div>'
}
function remainingText(ms){
 const mins=Math.max(0,Math.ceil((ms-Date.now())/60000))
 return mins===0?'Finishing':mins<60?mins+' min':Math.floor(mins/60)+'h '+mins%60+'m'
}
setInterval(()=>{
 const el=$('countdown')
 if(el)el.textContent=remainingText(+el.dataset.finish)
},10000)
function insights(items){
 const finished=items.filter(r=>!r.open&&!r.manual&&!r.partial&&r.end>r.start)
 const minutes=finished.reduce((n,r)=>n+(r.end-r.start)/60000,0)
 const priced=items.filter(r=>costOf(r)!=null)
 const kwh=priced.reduce((n,r)=>n+r.kwh,0)
 const total=priced.reduce((n,r)=>n+costOf(r),0)
 const {wh,mpg,gas}=ledger.compare||{}
 const miles=wh?kwh*1000/wh:0
 const savings=miles&&mpg&&gas?miles/mpg*gas-total:null
 return `<div class="figures"><div><small>Avg. observed time</small><b>${finished.length?Math.round(minutes/finished.length)+' min':'—'}</b></div><div><small>Est. cost / mi</small><b>${miles?'$'+(total/miles).toFixed(3):'—'}</b></div><div><small>Est. gas savings</small><b>${dollars(savings)}</b></div></div>
 <details class="session"><summary>Gas comparison settings</summary>
 <form onsubmit="event.preventDefault();ledger.compare={wh:+this.wh.value,mpg:+this.mpg.value,gas:+this.gas.value};writeLog();render()">
 <label>EV average · Wh/mi<input type="number" min="1" step="any" required value="${wh??''}" name="wh"></label>
 <label>Gas vehicle · MPG<input type="number" min="1" step="any" required value="${mpg??''}" name="mpg"></label>
 <label>Gas · USD/gal<input type="number" min="0.001" step="any" required value="${gas??''}" name="gas"></label>
 <button class="primary">Save comparison</button></form></details>
 <small>Estimates use priced energy and your efficiency to approximate miles. Average time uses observed sessions with at least two readings.</small>`
}
