const panels=[
'M40 423 L43 364 Q154 286 367 279 Q590 123 902 190 Q973 205 1152 266 L1193 270 L1192 288 L1170 286 L1123 321 L1199 327 L1215 392 L1200 458 L1090 472 C1090 286 880 304 883 470 L341 477 C344 282 133 294 141 475 L96 469 L107 422Z M418 291 Q565 170 745 185 Q896 188 1009 233 Q976 279 418 291Z M56 369 Q90 330 161 330 L118 364 Z',
'M49 405 L49 364 Q146 289 362 272 Q517 159 672 147 Q873 119 1042 213 L1160 251 L1185 246 L1173 269 L1103 269 L1153 303 L1185 302 L1201 368 L1191 424 L1097 458 C1100 296 887 275 889 453 L360 461 C343 273 146 292 151 467 L65 460Z M405 278 Q537 169 701 161 Q887 150 1025 219 Q997 262 405 278 Z M69 358 Q112 325 177 326 L139 351Z',
'M45 352 Q145 276 332 252 Q528 137 666 128 Q971 93 1194 238 L1208 248 L1128 298 L1206 304 L1216 376 L1209 426 L1125 453 C1112 264 879 294 876 464 L390 474 C373 271 135 277 134 476 L88 468 L104 402 L52 409Z M355 273 Q513 146 705 136 Q949 124 1090 198 Q1065 245 355 273Z M60 339 L135 311 L178 312 L130 349 L67 352Z',
'M58 404 L60 339 Q145 265 368 239 Q556 85 775 112 Q902 116 1144 213 L1179 219 L1176 246 L1105 246 L1181 278 L1199 354 L1193 419 L1120 447 C1114 259 866 266 867 462 L379 468 C370 265 145 254 137 457 L62 452 Z M398 249 Q535 113 731 123 Q897 129 1037 183 Q1002 229 398 249 Z M65 334 L163 303 L182 303 L157 321 Z',
'M253 205 L299 198 L300 181 L795 13 L1101 45 L1541 121 L1524 264 L1454 268 L1393 177 L1232 181 L1163 289 L1162 336 L583 338 L579 293 L515 188 L357 194 L304 278 L258 274Z M422 155 L797 25 L1101 59 L1110 114 Z'
]
const hubs=[
[[240,444,79],[986,446,78]],[[255,440,76],[995,440,76]],
[[260,457,81],[1002,456,80]],[[262,442,80],[996,443,80]],
[[438,330,70],[1316,331,70]]]
function wheelOptions(){
 return '<h2>Wheel style</h2><div class="rims">'+['Original','Turbine','Sport','Stealth'].map((label,k)=>'<button aria-pressed="'+(wheel===k)+'" onclick="wheel='+k+';persist();render()"><canvas class="rim" width="160" height="160" data-index="'+k+'"></canvas>'+label+'</button>').join('')+'</div>'
}
function loadSheet(n){
 if(!originals[n])originals[n]=new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im);im.src=sheets[n]})
 return originals[n]
}
function rim(ctx,im,source,x,y,r){
 const [a,b,z]=hubs[source][0]
 ctx.save();ctx.beginPath();ctx.ellipse(x,y,r*.975,r*1.025,0,0,Math.PI*2);ctx.clip()
 ctx.drawImage(im,a-z,b+(source%2)*im.height/2-z,z*2,z*2,x-r,y-r,r*2,r*2)
 ctx.restore()
}
function sourceFor(k,i){return [i,i===2?0:2,i===1?3:1,i===4?3:4][k]}
function drawCars(){
 document.querySelectorAll('.rim').forEach(c=>{
  const i=sourceFor(+c.dataset.index,model)
  loadSheet(Math.floor(i/2)).then(im=>rim(c.getContext('2d'),im,i,80,80,77))
 })
 document.querySelectorAll('canvas.vehicle').forEach(canvas=>{
 const i=+canvas.dataset.model,j=+canvas.dataset.paint,n=Math.floor(i/2),chosen=i===model?wheel:0,source=sourceFor(chosen,i)
 Promise.all([loadSheet(n),loadSheet(Math.floor(source/2))]).then(([im,donor])=>{
 if(!canvas.isConnected)return
 const w=canvas.width,h=canvas.height,c=canvas.getContext('2d'),scale=w/(i===4?1390:1254),ox=i===4?-205:0,oy=i===4?126:0
 c.scale(scale,scale);c.translate(ox,oy)
 c.drawImage(im,0,i%2*im.height/2,im.width,im.height/2,0,0,im.width,im.height/2)
 if(j>=0&&j!==(i===4?5:0)){
 const pixels=c.getImageData(0,0,w,h),data=pixels.data
 for(let a=0;a<data.length;a+=4){
 const l=(data[a]*.25+data[a+1]*.55+data[a+2]*.2)/255
 const x=Math.pow(l,i===4?2.2:1)
 const y=Math.pow(x,[1,.32,1.23,.95,.81,.61][j])
 for(let k=0;k<3;k++)data[a+k]=255*(y*tones[j][k]*(1-y)+y*y)
 }
 const layer=document.createElement('canvas');layer.width=w;layer.height=h
 layer.getContext('2d').putImageData(pixels,0,0)
 c.save();c.clip(new Path2D(panels[i]),'evenodd');c.setTransform(1,0,0,1,0,0);c.drawImage(layer,0,0);c.restore()
 }
 if(chosen)for(const [x,y,r] of hubs[i])rim(c,donor,source,x,y,r)
 if(canvas.closest('.garage'))cutout(c,i)
 canvas.dataset.ready='yes'
 })
 })
}
const originals=[],tones=[[.86,.9,1],[1,1,1],[.46,.48,.51],[2.3,.12,.21],[.19,.67,2.45],[1.22,1.28,1.35]]
// Silhouettes in each image's native coordinates. Wheels extend below the sills.
const silhouettes=[
'M39 431L43 365Q153 285 368 278Q657 82 1040 237Q1146 271 1193 269L1195 314L1214 392L1205 465Q1191 493 1068 497L108 500L35 472Z',
'M49 361Q147 289 361 272Q675 47 1042 214L1156 249L1186 246L1175 271L1201 369L1196 430L1164 476L1077 491L136 493L48 461Z',
'M44 347Q145 274 332 252Q700 -6 1162 212L1207 240L1218 411L1208 457L1143 495L1092 505L119 510L43 473Z',
'M58 342Q145 265 368 239Q568 75 826 117Q953 128 1149 215L1180 219L1175 243L1199 354L1193 432L1174 458L1083 486L131 492L53 457Z',
'M253 194L795 13L1101 45L1541 121L1524 268L1547 277L1538 317L1427 347L554 358L309 371L257 333Z'
]
function cutout(c,i){
 const path=new Path2D(silhouettes[i])
 for(const [x,y] of hubs[i]){
 const radius=[93,93,100,100,102][i]
 path.moveTo(x+radius,y);path.arc(x,y,radius,0,2*Math.PI)
 }
 c.save();c.globalCompositeOperation='destination-in';c.fill(path);c.restore()
}
