// Draw behind the traffic in the same coordinates as the zooming street.
// Cache the small textured sprites. Animation uses game time so pause and
// resize never change a puff, a petal or a rain streak.
function sprite(size,draw){
 const cv=document.createElement('canvas')
 cv.width=cv.height=size
 const g=cv.getContext('2d')
 g.scale(size,size)
 draw(g)
 return cv
}
const haze=sprite(96,g=>{
 let seed=57
 function noise(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=0;i<65;i++){
  const a=noise()*6.283,r=.32*noise(),x=.5+r*Math.cos(a),y=.5+r*Math.sin(a)
  const grad=g.createRadialGradient(x,y,0,x,y,.07+noise()*.11)
  grad.addColorStop(0,'rgba(252,239,226,.22)')
  grad.addColorStop(1,'rgba(210,215,227,0)')
  g.fillStyle=grad;g.fillRect(0,0,1,1)
 }
})
function bloom(rgb){
 return sprite(96,g=>{
  const grad=g.createRadialGradient(.5,.5,0,.5,.5,.5)
  for(const [r,a] of [[0,.78],[.19,.4],[.55,.11],[1,0]])
   grad.addColorStop(r,'rgba('+rgb+','+a+')')
  g.fillStyle=grad;g.fillRect(0,0,1,1)
 })
}
const red=bloom('255,64,16'),amber=bloom('255,157,55'),jade=bloom('27,239,175')
const blue=bloom('34,114,255'),pink=bloom('255,40,139')
const cyan=bloom('32,212,254')
const fixtures=[
 [[.16,.18,.17,cyan],[.6,.25,.12,amber],[.826,.142,.06,red]],
 [[.196,.31,.205,red],[.347,.151,.29,pink],[.647,.175,.13,amber],[.876,.204,.27,blue]],
 [[.22,.237,.21,amber],[.357,.292,.135,amber],[.649,.236,.28,jade],[.757,.278,.147,amber]],
 [[.277,.205,.1,jade],[.523,.209,.144,blue],[.691,.216,.25,blue],[.842,.23,.178,red]]
]
function plume(g,t,x,y,h,drift,alpha){
 for(let i=0;i<22;i++){
  const q=(t*.34+i*.618)%1
  const dx=q*(drift+.094*Math.sin(7*q+t*1.62+i*.67))+.013*Math.cos(i*3)
  const w=h*(.19+q*.8)
  g.globalAlpha=alpha*(1-q)*Math.min(1,q*12)
  g.drawImage(haze,x+dx*h-w*.5,y-q*h-w*.42,w,w*.84)
 }
}
const petal=sprite(32,g=>{
 const tint=g.createLinearGradient(.25,0,.8,1)
 tint.addColorStop(0,'#ff76ac');tint.addColorStop(.72,'#ffe8f1');tint.addColorStop(1,'#ff99bb')
 g.fillStyle=tint;g.beginPath();g.moveTo(.08,.1)
 g.bezierCurveTo(.84,.01,1,.35,.9,.76)
 g.lineTo(.7,.72);g.lineTo(.72,.93)
 g.bezierCurveTo(.19,1,.15,.6,.08,.1);g.fill()
})
function sakura(g,t,w,h){
 for(let i=0;i<65;i++){
  const phase=i*13.89+t*(1.35+i%4*.31)
  const q=(i*.618+t*(.105+i%5*.013))%1
  const x=(((i*.745+t*.046)%1)-.5)*w+h*.047*Math.sin(phase*.6)
  const y=h*(.54*q-.06+.021*Math.cos(phase))
  const s=h*(.008+i%6*.0025)
  g.globalAlpha=.86*Math.min(1,12*(1-q))
  g.save();g.translate(x,y);g.rotate(phase)
  g.drawImage(petal,-s*.5,-s*.5,s,s*(.2+.8*Math.abs(Math.sin(phase*1.52))))
  g.restore()
 }
}
function downpour(g,t,w,h){
 g.globalAlpha=1
 g.strokeStyle='rgba(235,255,246,.38)';g.lineWidth=.88;g.beginPath()
 // Broken streams running off the two market awnings.
 for(const x of [.108,.322,.39,.552,.589,.72,.813,.91]){
  for(let j=0;j<19;j++){
   const q=(t*(1.48+j%4*.14)+x*53+j*.617)%1
   const u=w*(x-.5)+h*(.003*Math.sin(j*7+x*11)+q*q*.015)
   const v=h*(.252+.178*q*q)
   g.moveTo(u,v);g.lineTo(u+h*.001*q,v+h*(.003+.01*q))
   if(q>.81){
    const r=h*(q-.81)*.076
    g.moveTo(u-r,.436*h);g.quadraticCurveTo(u,.432*h,u+r,.436*h)
   }
  }
 }
 g.stroke()
}

// Share the illuminated portion of the street with the road and spray.
export function streetWidth(level,W,H){
 return level?Math.max(W,H*1.7):W/H<=1.5?H*1672/941:W
}
const reflected=new Map([[red,'#ff5143'],[amber,'#ffbf69'],[jade,'#43f9c4'],
 [blue,'#69acff'],[pink,'#ff77b1'],[cyan,'#3ee6ff']])
export function signPalette(level){
 return fixtures[level].map(([u,,size,light])=>[u,size,reflected.get(light)])
}
// Broad glow on the background. The sharp highlights move with the road.
function signLights(g,t,w,h,level){
 for(const [u,v,size,light] of fixtures[level]){
  const x=w*(u-.5)
  const pulse=.27+.044*Math.sin(t*3+u*19)+.019*Math.sin(t*11)
  const span=h*size
  g.globalAlpha=pulse*.73
  g.drawImage(light,x-span*.54,h*.427,span*1.08,h*(.79-v*.54))
 }
}
export const rain=[
 // density, fall rate, horizontal wind, intensity, length
 [.45,1,-.055,'#d9f6ff50',1],
 [.34,.91,-.13,'#e9dbff59',.88],
 [.74,1.23,.095,'#defff552',1.29],
 [.49,1.08,-.285,'#deebff55',1.08]
]
// Each cell of asphalt owns a repeating sequence of impacts. Reproject
// the same events on every frame, even while the camera is moving.
function surfaceRain(g,cam,t,W,H,density,rate,wind,glints){
 const focal=H*.5*cam.projectionMatrix.elements[5]
 const eye=cam.position,cos=Math.cos(cam.rotation.x),sin=Math.sin(cam.rotation.x)
 const spread=W*.5/focal
 g.save()
 g.globalCompositeOperation='lighter'
 g.strokeStyle='#bce4ff'
 const count=Math.ceil(7*density)
 for(let z=Math.floor(eye.z-16);z<eye.z-1;z++){
  const extent=Math.ceil((eye.z-z)*spread+.6)
  for(let x=-extent;x<extent;x++)for(let i=0;i<count;i++){
   // Independent, reproducible seeds for adjacent cells and cycles.
   let seed=Math.imul(x+119,73856093)^Math.imul(z+85,19349663)^Math.imul(i+1,83492791)
   seed=Math.imul(seed^(seed>>>16),0x45d9f3b)
   const cycle=1.06+((seed>>>8)&255)/512
   const clock=t*rate/cycle+(seed>>>0)/4294967296
   const age=((clock+.5)%1-.5)*cycle
   if(age>.44||age<-.34)continue
   seed=Math.imul(seed+Math.imul(Math.floor(clock+.5),0x9e3779b9),0x27d4eb2d)
   const dx=x+(seed&1023)/1024,d=eye.z-z-((seed>>>10)&1023)/1024
   const depth=d*cos-eye.y*sin
   if(depth<1)continue
   const scale=focal/depth
   const u=W*.5+dx*scale,v=H*.5+(eye.y*cos+d*sin)*scale
   if(u<-.15*W||u>W*1.15||v>H*1.07)continue
   const power=.5+(seed>>>20)/8192
   const intensity=power*Math.min(1,(16-d)/6)*Math.min(1,scale/100)
   if(intensity<=0)continue
   g.lineWidth=Math.min(1.45,.5+.004*scale)
   g.beginPath()
   if(age<0){
    const height=-age*11
    const a=focal/(depth+height*sin)
    const b=focal/(depth+(height+.135)*sin)
    const y=eye.y*cos+d*sin
    g.strokeStyle='#bce4ff'
    g.globalAlpha=.24*intensity
    g.moveTo(W*.5+(dx-wind*height)*a,H*.5+(y-height*cos)*a)
    g.lineTo(W*.5+(dx-wind*(height+.135))*b,H*.5+(y-(height+.135)*cos)*b)
   }else{
    // Project the horizontal ring onto the road tangent plane. Away from
    // the centre the forward axis also has a horizontal component.
    const r=scale*(.012+power*.151*age*(3.2-3*age))
    const shear=dx*cos/depth,foreshorten=eye.y/depth
    const a=1+shear*shear,b=shear*foreshorten,d2=foreshorten*foreshorten
    const major=Math.sqrt(.5*(a+d2+Math.sqrt((a-d2)**2+4*b*b)))
    const angle=.5*Math.atan2(2*b,a-d2)
    g.strokeStyle=glints
    g.globalAlpha=.66*intensity*(1-age/.44)**1.65
    g.ellipse(u,v,r*major,r*foreshorten/major,angle,0,Math.PI*2)
    if(age<.146){
     // A short crown breaks into two outward-moving beads. Use the
     // projected vertical axis so drops don't lean in wide views.
     const h=scale*age*(.146-age)*13*power
     const shift=-h*dx*sin/depth
     const spread=scale*age*.69*power
     const trail=Math.max(0,age-.018)
     const base=scale*trail*(.146-trail)*13*power
     for(const side of [-1,1]){
      const gain=side<0?.63:1
      g.moveTo(u+side*trail*scale*.69*power,v-base*gain)
      g.lineTo(u+side*spread+shift*gain,v-h*gain)
     }
    }
   }
   g.stroke()
  }
 }
 g.restore()
}
// Only draw over the near strip of road. As the wheels pass each
// casting, follow their local slipstream, including across a cycle wrap.
export function curbWeather(g,city,t,W,H,cam,iron,lanes,reduced){
 const eye=cam.position,cos=Math.cos(cam.rotation.x),sin=Math.sin(cam.rotation.x)
 const focal=H*.5*cam.projectionMatrix.elements[5]
 for(const cover of iron.children){
  const {x,z}=cover.position,d=eye.z-z
  if(d<1.8||d>8)continue
  const lane=lanes[cover.userData.lane]
  const age=((t/lane.period+lane.phase+.5-x*lane.dir/(lane.speed*lane.period))%1)*lane.period
  const gust=reduced?0:lane.dir*Math.sin(Math.PI*Math.min(1,age/.81))**2
  const opacity=Math.min(1,(8-d)/2,(d-1.8)/1.3)
  const depth=d*cos-eye.y*sin,scale=focal/depth
  const u=W*.5+x*scale,v=H*.5+(eye.y*cos+d*sin)*scale
  g.save()
  if(city===3){
   // Side vent. Keep the vapour close to its source and below the HUD.
   plume(g,t,u+.29*scale,v,scale*.91,-.21+gust*.48,.22*opacity)
  }
  // Tangent plane at the cover centre, including off-axis shear.
  g.transform(scale,0,x*cos*scale/depth,eye.y*scale/depth,u,v)
  if(city===1){
   for(let i=0;i<18;i++){
    const phase=i*23.73,angle=phase+.029*Math.sin(phase+t)+gust*.32
    const radius=.52+.54*(i*.618%1)
    const size=.068+i%6*.014
    g.save()
    g.translate(Math.cos(angle)*radius+gust*.18,Math.sin(angle)*radius)
    g.rotate(phase*2+gust*1.4)
    g.globalAlpha=opacity*(.53+.09*(i%5))
    g.drawImage(petal,-size*.5,-size*.5,size,size)
    g.restore()
   }
  }else{
   g.globalCompositeOperation='lighter'
   g.strokeStyle=city===2?'#ffdf9e':'#bdedff'
   g.lineWidth=.012
   for(let i=0;i<26;i++){
    const q=(i*.618+t*(.44+i%5*.06))%1
    g.globalAlpha=opacity*Math.sin(q*Math.PI)*(.15+i%5*.063)
    g.beginPath()
    if(city===2){
     // Thin threads of runoff gather and disappear into the two slot rows.
     const side=i%2?1:-1
     const px=((i%13)-6)*.153+.045*Math.sin(q*6+i)*(1-q)
     const py=side*(.97-.55*q)
     g.moveTo(px,py)
     g.quadraticCurveTo(px+.021,py-.053*side,px-.004,py-.098*side)
    }else{
     const a=i*2.4+q*.21+gust*.14
     g.arc(0,0,.81+i%4*.029+.012*Math.sin(i+t*4),a,a+.048+i%3*.044)
    }
    g.stroke()
   }
  }
  g.restore()
 }
}
// Independent start positions and fall rates keep neighbouring drops
// from lining up in diagonal rows. Reuse the same field after a resize.
const shower=[]
let rainSeed=32131
function rainUnit(){
 rainSeed=rainSeed*16807%2147483647
 return rainSeed/2147483647
}
export function streetWeather(g,front,level,time,W,H,zoom,cam){
 const [density,rate,wind,tint,length]=rain[level]
 front.strokeStyle=tint;front.beginPath()
 for(let j=0;j<W*density*.79;j++){
  const drop=shower[j]??(shower[j]={x:rainUnit(),y:rainUnit(),speed:.9+1.27*rainUnit(),drift:(rainUnit()-.5)*.048})
  const speed=rate*drop.speed,slope=wind+drop.drift
  const len=Math.min(24,Math.max(6,H*.011*length*drop.speed))
  const distance=time*speed*H
  const y=(drop.y*(H+len)+distance)%(H+len)-len
  const u=drop.x+slope*distance/(W+16)
  const x=(u-Math.floor(u))*(W+16)-8
  front.moveTo(x,y);front.lineTo(x+slope*len,y+len)
 }
 front.stroke()
 const w=streetWidth(level,W,H)
 g.save();g.translate(W/2,H/2);g.scale(zoom,zoom);g.translate(0,-H/2)
 g.globalCompositeOperation='lighter'
 for(const [u,v,size,light] of fixtures[level]){
  const x=(u-.5)*w,s=size*H
  g.globalAlpha=.27+.044*Math.sin(time*3+u*19)+.019*Math.sin(time*11)
  g.drawImage(light,x-s*.5,H*v-s*.5,s,s)
 }
 signLights(g,time,w,H,level)
 g.globalCompositeOperation='source-over'
 if(level===0){
  plume(g,time,-.269*w,.372*H,.183*H,-.31,.19)
  plume(g,time+.8,.401*w,.39*H,.205*H,.24,.21)
  plume(g,time,.06*w,.466*H,.137*H,-.18,.15)
 }else if(level===1){
  sakura(g,time,w,H)
 }else if(level===2){
  downpour(g,time,w,H)
  plume(g,time,.139*w,.37*H,.141*H,.35,.19)
 }else{
  plume(g,time,-.241*w,.304*H,.29*H,-.71,.24)
  plume(g,time*.89,-.084*w,.436*H,.261*H,-.47,.27)
 }
 g.restore()
 // Match the tint of a splash to the same zoomed signs as the street.
 // Interpolate in screen space while the impact stays fixed on the road.
 const span=w*zoom
 const glints=g.createLinearGradient((W-span)*.5,0,(W+span)*.5,0)
 for(const [u,,,light] of fixtures[level])glints.addColorStop(u,reflected.get(light))
 surfaceRain(g,cam,time,W,H,density,rate,wind,glints)
}
