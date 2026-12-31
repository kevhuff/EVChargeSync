let phaseKey='',phaseStart=0
const decor={ceiling:0,sign:0,wall:1,floor:0,light:0,trim:0,...prefSafe()}
function prefSafe(){return JSON.parse(Device.read()).decor||{}}
function studio(){
 const groups=[['wall','Wall',['Fluted','Graphite','Midnight','Walnut']],['ceiling','Ceiling lights',['Studio','Warm','Off']],['sign','Wall sign',['Standard','Compact','Hidden']],['floor','Floor',['Satin','Tile','Carbon']],['light','Ambient light',['Match sign','Ice','Amber','Off']],['trim','Wall Connector',['Pearl','Graphite']]]
 return head('Garage')+'<div class="panes"><section>'+garage(true)+'<p>Plugged-in preview · '+names[active()]+' profile</p></section><section>'+groups.map(([key,label,choices])=>'<h2>'+label+'</h2><div class="tabs">'+choices.map((v,i)=>'<button class="'+(i===decor[key]?'sel':'')+'" onclick="decorate(\''+key+'\','+i+')">'+v+'</button>').join('')+'</div>').join('')+presets()+'<p>Appearance only. The floor shows battery level. The white marker shows your charge limit.</p><button class="primary" onclick="back()">Done</button></section></div>'
}
function decorate(key,i){decor[key]=i;persist();render()}
function garage(preview=false){
 if(!preview&&!['waiting','charging','complete'].includes(d.state))return thumb(model,true)
 const [x,y]=[[742,337],[733,323],[747,318],[735,306],[719,341]][model]
 const path='M890 331 C890 413 882 460 844 460 C790 460 816 '+(y+23)+' '+(x+38)+' '+(y+13)
 const v=d.vehicle,p=d.profiles[active()],pct=Math.min(100,Math.max(0,v.battery||0))
 const tint=[d.paused||p.effect==='off'||!p.brightness?'#20232b':p.color,'#8ebeff','#ffac65','transparent'][decor.light]
 const graph=decor.trim
 return `<div class="garage w${decor.wall} f${decor.floor}" style="--tint:${tint}">
 <div class="wash"></div><div class="strip c${decor.ceiling}"></div><div class="deck"></div>${thumb(model,true)}
 <svg viewBox="0 0 1000 540" aria-hidden="true"><defs>
 <linearGradient id="silver" x2=".28" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#b7bec5"/></linearGradient>
 <linearGradient id="face" x1="0" y1="0" x2=".95" y2=".45"><stop stop-color="${graph?'#4c545e':'#d9dce1'}"/><stop offset=".38" stop-color="${graph?'#313840':'#fff'}"/><stop offset="1" stop-color="${graph?'#14181d':'#bdc4cc'}"/></linearGradient>
 <linearGradient id="grip" x2="0" y2="1"><stop stop-color="#11151b"/><stop offset=".16" stop-color="#6b7279"/><stop offset=".36" stop-color="#30343b"/><stop offset=".78" stop-color="#090a0c"/><stop offset="1" stop-color="#191d21"/></linearGradient>
 <path id="wire" d="${path}"/>
 <path id="emblem" d="M-79 0 Q0 -28 79 0 L76 8 Q0 -17 -76 8 Z M-74 13 Q-39 1 -13 2 L0 15 L13 2 Q39 1 74 13 Q71 24 57 30 Q47 19 22 21 L0 144 L-22 21 Q-47 19 -57 30 Q-71 24 -74 13Z"/>
 <path id="shell" d="M849 178 Q851 161 889 161 Q927 161 929 178 L923 300 Q921 321 889 324 Q857 321 855 300Z"/>
 </defs>
 <g transform="translate(400 53) scale(${[.82,.57,0][decor.sign]})">
 <use href="#emblem" fill="#030405" transform="translate(1 6)"/>
 <g id="halo" style="color:${p.color}"><ellipse cy="53" rx="144" ry="105" fill="currentColor" opacity=".22" style="filter:blur(44px)"/><use href="#emblem" stroke="currentColor" fill="currentColor" stroke-width="19" style="filter:blur(19px)"/><use href="#emblem" stroke="currentColor" stroke-width="7" fill="currentColor" style="filter:blur(5px)"/></g>
 <use href="#emblem" fill="url(#silver)"/></g>
 <rect x="883" y="327" width="14" height="24" rx="6" fill="#090b0c"/>
 <image href="connector.png" x="829" y="153" width="122" height="183" style="filter:drop-shadow(6px 9px 6px #000b) ${graph?'brightness(.4)':''}"/>
 <g fill="none" stroke-linecap="round">
 <use href="#wire" stroke="#0008" stroke-width="13" transform="translate(3 4)" style="filter:blur(3px)"/>
 <use href="#wire" stroke="#060709" stroke-width="10"/>
 <use href="#wire" stroke="#2a3035" stroke-width="5.5" transform="translate(-.9 -.7)"/>
 <use href="#wire" stroke="#636a72" stroke-width="1.2" transform="translate(-2 -2)"/>
 ${d.state==='charging'&&!d.paused&&p.effect!=='off'&&p.brightness?'<use href="#wire" stroke="'+p.color+'" stroke-width="2.6" class="flow" style="stroke-dasharray:16 67"/>':''}
 </g>
 <g transform="translate(${x} ${y}) rotate(16)">
 <ellipse rx="7.5" ry="11" fill="#030508"/>
 <path d="M1 -8 A5 8 0 0 0 1 8" fill="none" stroke="${d.state==='charging'?p.color:'#99a4ab'}" stroke-width="2"/>
 <rect x="2" y="-6" width="10" height="12" rx="2" fill="#14171b"/>
 <path d="M8 -8 Q26 -10 35 -6 L44 -3 L42 7 L29 6 L8 8Z" fill="url(#grip)" stroke="#060709" stroke-width="1.5"/>
 <path d="M10 -5 Q26 -7 33 -4" fill="none" stroke="#aab1b5" stroke-width=".9"/>
 </g>
 </svg>
 ${v.battery==null?'':'<div class="rail"><div style="width:'+pct+'%"></div>'+(v.limit==null?'':'<i style="left:'+Number(v.limit)+'%"></i>')+'</div>'}<div class="numbers"><strong>${val(v.battery,'%')} charged</strong><span>${val(v.miles,' mi')}</span><b>Charge limit ${val(v.limit,'%')}</b></div></div>`
}
function syncSign(){
 const halo=document.getElementById('halo')
 if(!halo||!d)return
 const p=d.profiles[active()],key=JSON.stringify([active(),p,d.paused])
 if(key!==phaseKey){phaseKey=key;phaseStart=performance.now()}
 let b=p.brightness
 if(d.paused||p.effect==='off')b=0
 else if(p.speed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const s=Math.max(p.speed,1),h=p.hold||0,t=((performance.now()-phaseStart)/1000)%(2*s+h)
  if(p.effect==='pulse'&&t>=s+h)b=0
  if(p.effect==='breathe')b=p.low+(b-p.low)*(1+Math.cos(Math.PI*Math.max(0,t-h)/s))/2
 }
 const flow=document.querySelector('.flow')
 if(flow)flow.style.opacity=b/100
 halo.style.color=p.color;halo.style.opacity=b/100
}
setInterval(syncSign,50)
function presets(){
 return '<h2>My garages</h2>'+[0,1,2].map(i=>{
 const saved=pref.slots?.[i]
 return '<div class="spread"><button '+(saved?'':'disabled')+' onclick="loadGarage('+i+')">'+(i+1)+' · '+(saved?['Fluted','Graphite','Midnight','Walnut'][saved.wall]+' / '+['Studio','Warm','Unlit'][saved.ceiling]:'Empty')+'</button><button class="mint" onclick="saveGarage('+i+')">'+(saved?'Replace':'Save here')+'</button></div>'
 }).join('')+'<small>Tap a saved garage to apply its finishes and lights.</small>'
}
function saveGarage(i){
 pref.slots??=[]
 pref.slots[i]={...decor}
 persist();render();message('Garage '+(i+1)+' saved')
}
function loadGarage(i){
 Object.assign(decor,pref.slots[i]);persist();render();window.scrollTo(0,0)
}
