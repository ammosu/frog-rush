import {pavement,walkSpec,walkPose} from './pavement'
import * as T from 'three'
import {traffic} from './traffic'
import {wetRoad,reflectLamps} from './wet'
import {neonFilm} from './neon-film'
import {frogWater} from './frog-water'
import {makeFrog} from './frog'
import {routes,kerbSpec,cutPath,cutCrossing} from './routes.mjs'
import {streetWeather,curbWeather,rain} from './street-weather'
import {roadAudio} from './road-audio'
import {placeIron,cachedIronMaterials} from './ironwork'
import {roadPaint} from './road-paint'
import {slipstream} from './slipstream'
const $=id=>document.getElementById(id),scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.05,110)
const createRenderer=()=>new T.WebGLRenderer({canvas:$('world'),alpha:true,antialias:true})
let renderer=createRenderer()
const c=$('rain').getContext('2d'),frog=makeFrog()
const skinLight=reflectLamps(frog.root)
const ripples=document.createElement('canvas').getContext('2d')
$('world').before(ripples.canvas)
scene.add(frog.root,new T.HemisphereLight(0xf2ffff,0x735348,1.52))
const lights=[[-6,5,-4,4],[4,3,-4,4],[-1,6,3,2]].map(([x,y,z,p])=>{
 const l=new T.DirectionalLight(0xffffff,p);l.position.set(x,y,z);scene.add(l);return l
})
scene.children.forEach(o=>{if(o.isLight)o.layers.enableAll()})
pavement(scene)
const water=frogWater(scene,frog.root,lights)
const film=neonFilm(scene)
// Composite a close pass as a single silhouette. Fading the individual
// meshes would reveal axles, interior panels and the far-side wheels.
const nearTarget=new T.WebGLRenderTarget(1,1)
const nearScene=new T.Scene(),screenCamera=new T.OrthographicCamera(-1,1,1,-1,0,1)
const sweep=new T.ShaderMaterial({
 uniforms:{frame:{value:nearTarget.texture},amount:{value:0},span:{value:0}},
 transparent:true,depthTest:false,depthWrite:false,premultipliedAlpha:true,
 vertexShader:`varying vec2 tex;
 void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 tex;
 uniform sampler2D frame;
 uniform float amount,span;
 void main(){
  vec4 sum=vec4(0.);
  for(int i=0;i<9;i++){
   float t=float(i)/8.;
   sum+=texture2D(frame,tex+vec2((t-.23)*span,0.))*(1.-.8*t);
  }
  vec4 layer=sum/5.4;
  gl_FragColor=layer;
  #include <colorspace_fragment>
  // Additive spray and lamp halos already carry their falloff in RGB.
  gl_FragColor.rgb=mix(layer.rgb,gl_FragColor.rgb,layer.a);
  gl_FragColor*=amount;
 }`
})
nearScene.add(new T.Mesh(new T.PlaneGeometry(2,2),sweep))
function frogShadow(contact){
 const cv=document.createElement('canvas');cv.width=cv.height=256
 const g=cv.getContext('2d')
 function patch(x,z,rx,rz,alpha){
  g.save();g.translate(128+x*100,128+z*100);g.scale(rx*100,rz*100)
  const grad=g.createRadialGradient(0,0,0,0,0,1)
  grad.addColorStop(0,'rgba(0,0,0,'+alpha+')');grad.addColorStop(1,'transparent')
  g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
 }
 if(contact){
  for(const s of [-1,1]){
   patch(.54*s,.32,.36,.61,.94)
   patch(.47*s,.665,.18,.21,.88)
   patch(.46*s,-.57,.29,.34,.81)
  }
 }else patch(0,0,1.14,1.2,.95)
 const shadow=new T.Mesh(new T.PlaneGeometry(2.56,2.56),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(cv),transparent:true,depthWrite:false
 }))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.002;scene.add(shadow)
 return shadow
}
const footprint=frogShadow(false),contact=frogShadow(true)
const hopSeconds=.68, windup=.12, travel=.78, stride=5
let roads=[],extras=[],lanes=[],step=0,time=0,progress=0,jump=false,state='play',level=0,last=performance.now(),W,H,depth=0,muted=false
const sound=roadAudio()
const names=routes.map(r=>r.name)
let climate=0
function resize(){
 W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);cam.aspect=W/H;cam.fov=W<H?67:58;cam.updateProjectionMatrix()
 // CSS already fills the viewport. Resize the backing store only once.
 renderer?.setDrawingBufferSize(W,H,Math.min(1.6,devicePixelRatio))
 const scale=Math.min(1,1280/Math.max(W,H))
 nearTarget.setSize(Math.ceil(W*scale),Math.ceil(H*scale))
 for(const layer of [c,ripples]){layer.canvas.width=W;layer.canvas.height=H}
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
let landedAt=-1,splashZ=0
// Each axle loads the road for a moment as it crosses the frog's line.
// Evaluate from the wheel positions so retries, pause and frame rate
// cannot change the timing. Only height moves, never yaw or the horizon.
function roadPulse(){
 let offset=0
 for(const l of lanes){
  const distance=-l.z-depth
  if(distance<1||distance>4)continue
  const weight=1-T.MathUtils.smoothstep(Math.abs(distance-2.5),0,1.5)
  const x=l.dir*l.root.position.x
  for(const axle of [-l.axle,l.axle]){
   const age=(x+axle)/l.speed
   if(Math.abs(age)>.24)continue
   const width=age<0?.051:.095
   offset+=weight*(l.bike?.011:.019)*Math.min(1.25,l.speed/10)*
    Math.cos(age*31)*Math.exp(-((age/width)**2))
  }
 }
 return offset
}

function alignStreet(){
 const street=$('street')
 // Project the far kerb from a stable resting camera, ignoring head bob.
 const distance=(W<H?8.6:7.4)+stride*roads.length-depth+.28
 const seam=50+50*Math.tan(Math.atan2(W<H?8.6:6.6,distance)+cam.rotation.x)*cam.projectionMatrix.elements[5]
 const style=street.style
 style.transform='scaleX('+(1+Math.max(0,depth)*.012)+')'
 const [top,y,bot,total]=routes[level].panel
 const sky=seam/(y-top),unit=(100-seam)/(bot-y)
 style.setProperty('--road',100-seam+'%')
 style.setProperty('--sky-h',total*sky+'vh');style.setProperty('--sky-y',-top*sky+'vh')
 style.setProperty('--size',total*unit+'vh');style.setProperty('--offset',(seam-y*unit)+'vh')
}
function cameraPose(){
 const portrait=W<H,height=frog.root.position.y
 // A short damped dip at ground contact. Keep the horizon fixed.
 const age=time-landedAt
 const landing=age>.35?0:.105*Math.sin(age*26)*Math.exp(-age*14)
 const dip=reducedMotion.matches?0:landing+roadPulse()
 cam.position.set(0,(portrait?8.6:6.6)+height*.15-dip,(portrait?8.6:7.4)-depth+.25*height)
 cam.rotation.x=portrait?-.43:-.396;cam.updateMatrixWorld();alignStreet()
}
// In the far lanes the viewport can be wider than one headway. Keep the
// outgoing vehicle in view as its successor becomes the closest to x=0.
// Copies have independent transforms but share geometry and GPU resources.
function drawLane(l,focal){
 let used=0
 if(l.root.visible){
  l.updateWet(cam,time,focal)
  if(l.sidewalk)return
  const spacing=l.period*l.speed
  const halfWidth=20+(cam.position.z-l.z+2)/cam.projectionMatrix.elements[0]+10.5
  const x=l.root.position.x
  for(const side of [-1,1]){
   for(let k=1;k<=3;k++){
    const offset=x+side*k*spacing
    if(Math.abs(offset)>halfWidth)break
    let other=l.copies[used++]
    if(!other){
     other=l.root.clone()
     l.copies.push(other);scene.add(other)
    }
    other.visible=true
    other.position.set(offset,0,l.z)
    // Wheel groups and the spray emitter are the only dynamic children.
    for(const [i,child] of other.children.entries()){
     if(child.isGroup)child.quaternion.copy(l.root.children[i].quaternion)
     if(child.isPoints)child.visible=l.root.children[i].visible
    }
   }
  }
 }
 for(let i=used;i<l.copies.length;i++)l.copies[i].visible=false
}
let resetPending=false
// Orthographic live view of the selected lane. Layer 22 holds its crossing.
const miniPaint=new T.Group()
for(let i=0;i<5;i++){
 const bar=new T.Mesh(new T.PlaneGeometry(3.2,.54),new T.MeshBasicMaterial({color:0x50616a}))
 bar.layers.set(22);bar.rotation.x=-Math.PI/2;bar.position.set(0,-.01,1.05*i-2.1);miniPaint.add(bar)
}
scene.add(miniPaint)
const scopeCam=new T.OrthographicCamera(-17,17,3,-3,.1,70)
function overview(){
 const l=lanes[step],box=$('scope')
 box.hidden=!l
 if(!l)return
 const narrow=W<725&&H>480
 const w=Math.floor(Math.min(narrow?W*.93:W*.49,H*1.14,870))
 const h=Math.ceil(w*.155),x=Math.floor((W-w)/2),y=narrow?Math.max(106,H*.135):Math.round(H*.028)
 const rogue=l.rogue,alert=rogue&&rogue.along>-17&&rogue.along<3.2
 box.classList.toggle('hazard',!!alert||(l.sidewalk&&Math.abs(l.root.position.x)<12))
 const label=l.sidewalk?('人行道　'+(Math.abs(l.root.position.x)<12?(l.dir>0?'左側機車駛入 →':'← 右側機車駛入'):'留意機車')):'第 '+step+' 車道　'+(alert?(rogue.dir>0?'左方逆向機車切出 →':'← 右方逆向機車切出'):(l.dir>0?'左側來車 →':'← 右側來車'))
 if(box.firstChild.textContent!==label)box.firstChild.textContent=label
 Object.assign(box.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
 const extent=l.sidewalk?22:Math.max(l.rogue?18:16,l.speed*1.28)
 scopeCam.left=-extent;scopeCam.right=extent;scopeCam.top=extent*h/w;scopeCam.bottom=-scopeCam.top
 const middle=l.sidewalk?1.05:l.z;scopeCam.position.set(0,13,middle+13);scopeCam.lookAt(0,1.25,middle);scopeCam.layers.set(step+1);scopeCam.layers.enable(22);miniPaint.visible=true;miniPaint.position.z=l.sidewalk?2.5:l.z;miniPaint.scale.x=l.sidewalk?.52:1;scopeCam.updateProjectionMatrix()
 renderer.setViewport(x,H-y-h,w,h);renderer.setScissor(x,H-y-h,w,h);renderer.setScissorTest(true)
 renderer.setClearColor(0x17252d,1);renderer.render(scene,scopeCam)
 renderer.setClearColor(0,0);renderer.setScissorTest(false);renderer.setViewport(0,0,W,H)
}
function draw(){
 drawMain()
 overview()
}
function drawMain(){
 resetPending=false
 const focal=renderer.domElement.height*.5*cam.projectionMatrix.elements[5]
 for(const l of lanes)drawLane(l,focal)
 for(const l of extras)if(l.root.visible)l.updateWet(cam,time,focal)
 weather();warn()
 const lane=lanes[step]
 // Switch at the lane centre, while both lamp contributions are zero.
 // The next pass can then build up continuously before touchdown.
 const passing=lane?.rogue&&Math.abs(lane.rogue.along)<5?lane.rogue:lane&&-depth<=lane.z?lanes[step+1]:lane
 water(renderer,cam,time-landedAt,splashZ,eye=>skinLight(passing,eye,reducedMotion.matches))
 skinLight(passing,cam,reducedMotion.matches)
 const fade=jump&&lane?T.MathUtils.smoothstep(progress,lane.rogue?.84:lane.bike?.647:.758,.929):0
 paint.update(step-1,fade,reducedMotion.matches)
 wake?.update(time,cam,reducedMotion.matches)
 if(!fade||!lane.root.visible||(Math.abs(lane.root.position.x)>8&&(!lane.rogue||Math.abs(lane.rogue.root.position.x)>8))){
  renderer.render(scene,cam);return
 }
 cam.layers.set(step+1);renderer.setRenderTarget(nearTarget);renderer.render(scene,cam)
 renderer.setRenderTarget(null);cam.layers.set(0)
 lane.root.visible=false;if(lane.rogue)lane.rogue.root.visible=false;renderer.render(scene,cam);lane.root.visible=true;if(lane.rogue)lane.rogue.root.visible=true
 sweep.uniforms.amount.value=1-fade
 sweep.uniforms.span.value=lane.dir*fade*lane.speed*.006/cam.aspect
 renderer.autoClear=false;renderer.render(nearScene,screenCamera);renderer.autoClear=true
}
let graphicsLost=false
resize()
onresize=()=>{resize();cameraPose();if(!graphicsLost)draw()}
function meter(){
 $('meter').innerHTML=lanes.map((_,j)=>'<i class="'+(j<step?'on':'')+'"></i>').join('')
 $('place').textContent=(level+1)+'/'+routes.length+' '+names[level]+'・'+routes[level].street+' '+routes[level].difficulty
 $('prompt').hidden=step>0||jump
}
let iron,paint,wake
function loadCity(){
 wake?.dispose()
 paint?.dispose()
 iron?.removeFromParent()
 climate=routes[level].weather
 iron=placeIron(scene,0,stride)
 // Copies share their root's resources. Sprite geometry and the texture
 // maps are shared across cities, while several wheels use one material.
 const materials=new Set()
 for(const l of [...lanes,...extras]){
  scene.remove(l.root,...l.copies)
  l.root.traverse(m=>{
   if(!m.isSprite)m.geometry?.dispose()
   if(m.material)materials.add(m.material)
  })
 }
 for(const material of materials)material.dispose()
 lanes=[];extras=[]
 let street=$('street');street.className='away '+routes[level].art
 const route=routes[level]
 lights.forEach((light,i)=>light.color.set(route.lights[i]))
 for(const [j,spec] of route.lanes.entries()){
  const v=traffic(spec,0)
  Object.assign(v,spec,{z:-stride*(j+.5),copies:[]})
  v.root.rotation.y=v.dir>0?0:Math.PI;scene.add(v.root);lanes.push(v)
  wetRoad(v,spec.color,rain[climate],film.signs)
  v.root.traverse(m=>m.layers.enable(j+2))
  const reverse=kerbSpec(spec,j,route.lanes.length,level)
  if(reverse){
   const r=traffic(reverse,0)
   Object.assign(r,reverse,{z:v.z,baseZ:v.z,index:j+1,copies:[]})
   r.root.rotation.y=r.dir>0?0:Math.PI
   scene.add(r.root);wetRoad(r,r.color,rain[climate],film.signs)
   r.root.traverse(m=>m.layers.enable(j+2));extras.push(r);v.rogue=r
  }
 }
 paint=roadPaint(scene,0,lanes,stride,iron)
 wake=slipstream(scene,climate,lanes)
 roads=lanes
 const spec=walkSpec(level,roads[0].dir)
 const sidewalk=Object.assign(traffic(spec,0),spec,{z:2.5,copies:[]})
 scene.add(sidewalk.root)
 wetRoad(sidewalk,spec.color,rain[climate],film.signs)
 sidewalk.root.traverse(m=>m.layers.enable(1))
 lanes=[sidewalk,...roads]
}
function reset(){
 if(state!=='dead')loadCity()
 sound.reset(climate)
 depth=time=step=progress=0;landedAt=-1;jump=false;state='play'
 hidePanel()
 // A resize or pause can arrive before the next animation frame.
 updateScene()
 resetPending=true
 meter();warn()
}
let keyboardInput=false
reset()
function hidePanel(){
 $('panel').hidden=true
 $('pause').disabled=false
}
for(const [i,r] of routes.entries()){
 const b=document.createElement('button')
 b.innerHTML='<span>'+String(i+1).padStart(2,'0')+'　'+r.name+'</span><small>'+r.difficulty+' · '+(r.lanes.length+1)+'跳</small>'
 b.onclick=()=>{
  if(graphicsLost||state!=='pause')return
  sound.unlock(muted);level=i;reset();last=performance.now()
 }
 $('chooser').append(b)
}
function panel(mode){
 // Pausing stops the frame loop from painting the new starting pose.
 // Context restoration already redraws it once WebGL is available.
 if(mode==='pause'&&resetPending&&!graphicsLost)draw()
 state=mode;let won=step===lanes.length
 $('detail').textContent=names[level]+'　'+(mode==='dead'?'已過 ':'')+step+' / '+lanes.length+' 跳'
 $('chooser').hidden=mode!=='pause'
 for(const [i,b] of [...$('chooser').children].entries())b.setAttribute('aria-current',String(i===level))
 $('tip').hidden=mode!=='dead'
 if(mode==='dead'){
  // updateScene has placed the vehicle at first contact. Its centre
  // crosses x=0 before the trailing half clears the frog's path.
  const lane=impactVehicle||lanes[step],side=lane.dir>0?'左':'右'
  const cause=lane.root.position.x*lane.dir>0?'車尾未過':'車頭逼近'
  $('impactLane').textContent=(lane.sidewalk?'人行道・':'第 '+step+' 車道・')+(lane.kerb?'逆向機車切出・':'')+side+'側來車'
  $('advice').textContent=cause+'，等警示消失再跳'
 }
 document.querySelector('h2').textContent=mode==='pause'?'暫停・選關':won?(level===routes.length-1?'全程通關':'安全抵達'):'撞上了！'
 $('action').textContent=mode==='pause'?'繼續':won?(level===routes.length-1?'回到台北':'前往'+names[level+1]):'再試一次'
 $('panel').hidden=false
 $('pause').disabled=true
 if(keyboardInput)$('action').focus({preventScroll:true})
 if(mode==='pause')sound.pause()
 else sound.stop()
}
function resume(){
 if(graphicsLost)return
 sound.unlock(muted)
 if(state==='pause'){state='play';hidePanel();last=performance.now()}
 else if(state!=='play'){if(step===lanes.length)level=(level+1)%routes.length;reset()}
}
// Release the old renderer before restoration. Otherwise dispose listeners
// on reused meshes and textures keep the previous WebGL caches alive.
// Preserve the CPU scene and interrupted pose for the next renderer.
$('world').addEventListener('webglcontextlost',event=>{
 event.preventDefault()
 graphicsLost=true
 if(state==='play')panel('pause')
 const action=$('action')
 action.disabled=true
 action.dataset.label=action.textContent
 action.textContent='畫面恢復中…'
 const materials=new Set([sweep,...cachedIronMaterials()])
 scene.traverse(o=>{
  // Morph textures on the webbed feet listen to geometry disposal.
  if(o.geometry?.morphAttributes.position)o.geometry.dispose()
  if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m))
  else if(o.material)materials.add(o.material)
 })
 for(const material of materials)material.dispose()
 renderer.dispose()
 renderer=null
})
$('world').addEventListener('webglcontextrestored',()=>{
 if(!graphicsLost)return
 renderer=createRenderer()
 resize();cameraPose();draw()
 graphicsLost=false
 const action=$('action')
 action.textContent=action.dataset.label
 delete action.dataset.label
 action.disabled=false
 if(keyboardInput)action.focus({preventScroll:true})
})
// Intersect the frog's lane occupancy with the closest vehicle pass.
// Both intervals are relative to takeoff, including a departing tail.
function crossing(l){
 const middle=hopSeconds*(windup+travel*.5)
 const reach=hopSeconds*travel*(l.bike?.76:1.58)/stride
 const halfPass=(l.bike?2.33:3.84)/l.speed
 const center=middle+(.5-((time+middle)/l.period+l.phase)%1)*l.period
 const enter=Math.max(middle-reach,center-halfPass)
 const leave=Math.min(middle+reach,center+halfPass)
 return {hit:enter<leave?enter:Infinity,untilRisk:center-halfPass-(middle+reach)}
}
function predict(l){
 const a=crossing(l)
 if(l.rogue){
  const b=cutCrossing(l.rogue,time,hopSeconds,windup,travel,stride)
  if(b.hit<a.hit||(!isFinite(a.hit)&&b.untilRisk>0&&(a.untilRisk<=0||b.untilRisk<a.untilRisk)))return {...b,vehicle:l.rogue}
 }
 return {...a,vehicle:l}
}
let impactVehicle,impact=Infinity
function hop(){
 if(state!=='play'||jump)return
 const result=predict(lanes[step]);impact=result.hit;impactVehicle=result.vehicle
 if(!muted)sound.unlock()
 jump=true;progress=0;meter();warn()
}
$('action').onclick=resume
$('pause').onclick=()=>{if(state==='play')panel('pause')}
function speaker(){$('waves').setAttribute('d',muted?'M15 9L22 16M15 16L22 9':'M15 8Q19 12 15 16M18 5Q25 12 18 19')}
speaker();$('sound').onclick=e=>{
 // Pointer users can jump with Space immediately after muting.
 if(e.detail)$('sound').blur()
 muted=!muted
 if(!muted&&state!=='pause'&&!document.hidden)sound.unlock()
 sound.mute(muted)
 $('sound').setAttribute('aria-pressed',String(muted))
 speaker()
}
let audioPointer=null
onpointerdown=e=>{
 keyboardInput=false
 if(e.isPrimary&&!e.target.closest('button')&&e.button===0){
  if(state==='play'&&!muted&&(e.pointerType==='touch'||e.pointerType==='pen'))audioPointer=e.pointerId
  hop()
 }
}
// A panel can appear under a held finger. Touchend keeps the original
// target, but the browser's subsequent click can hit the new button.
addEventListener('touchend',e=>{
 if(e.cancelable&&!e.target.closest('button'))e.preventDefault()
},{passive:false})
// Touch and pen may grant activation on release, even after landing or impact.
onpointercancel=e=>{if(e.pointerId===audioPointer)audioPointer=null}
onpointerup=e=>{
 if(e.pointerId!==audioPointer)return
 audioPointer=null
 if(state!=='pause'&&!muted&&!document.hidden)sound.unlock()
}
onkeydown=e=>{
 keyboardInput=true
 if(e.repeat){
  if(e.code==='Space'||e.key==='Enter')e.preventDefault()
  return
 }
 if(e.code==='Escape')state==='play'?panel('pause'):resume()
 // Let focused controls handle Space through their native click event.
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){
  e.preventDefault()
  state==='play'?hop():resume()
 }
}
document.onvisibilitychange=()=>{
 if(document.hidden){
  if(state==='play')panel('pause')
  else sound.pause()
 }else if(state!=='pause'&&!muted)sound.unlock()
}
function weather(){
 c.clearRect(0,0,W,H)
 ripples.clearRect(0,0,W,H)
 const zoom=1+depth*.009
 film.update(climate,W,H,zoom,cam,time,reducedMotion.matches)
 streetWeather(ripples,c,climate,time,W,H,zoom,cam)
 curbWeather(c,0,time,W,H,cam,iron,roads,reducedMotion.matches)
}
function warn(){
 const l=lanes[step],el=$('warning')
 if(!l||jump){el.hidden=true;return}
 const {hit,untilRisk,vehicle}=predict(l)
 const danger=Number.isFinite(hit)
 const hide=!danger&&!(untilRisk>0&&untilRisk<=.4)
 if(el.hidden!==hide)el.hidden=hide
 if(el.hidden)return
 const label=vehicle.sidewalk?(danger?'機車！先等等':'機車駛入'):vehicle.kerb?(danger?'切出！先等等':'逆向機車'):danger?'先等等':'有來車'
 if(el.textContent!==label)el.textContent=label
 el.classList.toggle('right',vehicle.dir<0)
 el.classList.toggle('danger',danger)
}
function frame(now){
 requestAnimationFrame(frame)
 // At startup or on resume the scheduled frame can predate performance.now().
 let dt=T.MathUtils.clamp((now-last)/1000,0,.045);last=now;if(state!=='play')return
 const previous=progress
 // Freeze the frog and traffic at first contact, even on a long frame.
 const hit=jump&&previous*hopSeconds+dt>=impact
 if(hit)dt=impact-previous*hopSeconds
 time+=dt
 if(jump){
  progress=hit?impact/hopSeconds:progress+dt/hopSeconds
  // A sum of frame fractions can fall just short of 1 at exactly 680 ms.
  // Finish on that frame so the next tap isn't lost to rounding.
  if(progress>=1-1e-9)progress=1
 }
 if(jump&&previous<windup&&progress>=windup&&!muted)sound.cue('jump')
 const landing=jump&&previous<windup+travel&&progress>=windup+travel
 if(landing)landedAt=time-(progress-windup-travel)*hopSeconds
 updateScene()
 if(!muted)sound.frame(lanes,step,depth)
 if(hit){
 if(!muted)sound.cue('dead')
 panel('dead')
 }
 if(landing&&state==='play'){
 splashZ=-depth;if(!muted)sound.cue('land')
 }
 if(progress===1&&state==='play'){
 step++;jump=false;progress=0;meter()
 if(step===lanes.length){if(!muted)sound.cue('win');panel('win')}
 }
 draw()
}
function updateScene(){
 const q=T.MathUtils.clamp((progress-windup)/travel,0,1),height=4*q*(1-q)*.91
 depth=stride*(step-1+q);frog.root.position.set(0,height,-depth);frog.pose(progress,time,stride*q,stride)
 footprint.position.z=-depth;footprint.material.opacity=1-height*.68
 contact.position.z=-depth;contact.material.opacity=1-T.MathUtils.smoothstep(height,0,.21)
 contact.visible=contact.material.opacity>0

 for(const [idx,l] of lanes.entries()){
  const cycle=(time/l.period+l.phase)%1,x=(cycle-.5)*l.period*l.speed*l.dir
  if(l.sidewalk)walkPose(l,x)
  l.root.position.set(x,0,l.z);l.root.visible=idx>step||(idx===step&&progress<.929)
  for(const wheel of l.wheels)wheel.rotation.z=-l.speed*time/l.R
 }
 for(const r of extras){
  const path=cutPath(r,time)
  r.along=path.along;r.z=r.baseZ+path.offset
  r.root.rotation.y=path.yaw
  r.root.position.set(r.dir*path.along,0,r.z);r.root.visible=lanes[r.index].root.visible
  for(const wheel of r.wheels)wheel.rotation.z=-r.speed*time/r.R
 }
 cameraPose()
}
requestAnimationFrame(frame)
