let hue=0,sat=0,light=1,original,cacheOpen=false
function readColor(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255)
 const hi=Math.max(r,g,b),delta=hi-Math.min(r,g,b)
 hue=delta?((hi===r?(g-b)/delta:hi===g?2+(b-r)/delta:4+(r-g)/delta)*60+360)%360:0
 sat=hi?delta/hi:0;light=hi
}
function valueHex(){
 return '#'+[5,3,1].map(n=>{
 const k=(n+hue/60)%6
 return Math.round(255*light*(1-sat*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0')
 }).join('')
}
function paintPicker(){
 const hex=valueHex()
 $('spectrum').style.backgroundColor='hsl('+hue+',100%,50%)'
 $('point').style.left=sat*100+'%';$('point').style.top=(1-light)*100+'%'
 $('hue').value=hue
 $('sample').style.background=hex
 $('hexLabel').textContent=hex.toUpperCase()
 draft.color=hex;frame()
}
function custom(){
 original=draft.color
 readColor(original)
 const dialog=$('colorSheet')
 $('recent').replaceChildren()
 for(const color of (pref.recent||[])){
 const el=document.createElement('button')
 el.className='dot';el.style.background=color;el.setAttribute('aria-label',color)
 el.onclick=()=>{readColor(color);paintPicker()}
 $('recent').append(el)
 }
 dialog.showModal();paintPicker()
}
function closeColor(apply){
 if(apply){
 pref.recent=[...new Set([draft.color,...(pref.recent||[])])].slice(0,6)
 persist()
 }else draft.color=original
 $('colorSheet').close();render()
}
function touchColor(e){
 const box=$('spectrum').getBoundingClientRect()
 const clamp=v=>Math.max(0,Math.min(1,v))
 sat=clamp((e.clientX-box.left)/box.width)
 light=1-clamp((e.clientY-box.top)/box.height)
 paintPicker()
}
function cached(){return /^Cached vehicle data/i.test(d?.error||'')}
function cacheNote(){
 if(!cached()||!['home','battery','settings'].includes(page))return ''
 const time=d.vehicle?.timestamp
 const age=time?Math.max(0,Math.floor((Date.now()/1000-time)/60)):0
 return '<footer><button id="info" aria-label="Cached vehicle data" aria-expanded="'+cacheOpen+'" onclick="cacheOpen=!cacheOpen;this.setAttribute(\'aria-expanded\',cacheOpen);document.getElementById(\'cacheDetails\').hidden=!cacheOpen">ⓘ</button><div id="cacheDetails" '+(cacheOpen?'':'hidden')+'><b>Cached vehicle data</b><br>Showing the last report'+(age?' from '+age+' minutes ago':'')+'. The car may be asleep. Readings will update when new data arrives.</div></footer>'
}
