import {pavement,walkSpec,walkPose} from './pavement'
import * as T from 'three'
import {traffic} from './traffic'
import {wetRoad,reflectLamps} from './wet'
import {neonFilm} from './neon-film'
import {frogWater} from './frog-water'
import {makeFrog} from './frog'
import {routes,randomRoute,crossing,filterSpec,kerbSpec,cutPath,cutCrossing} from './routes.mjs'
import {streetWidth,streetWeather,curbWeather,rain} from './street-weather'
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
let roads=[],extras=[],followers=[],lanes=[],step=0,time=0,progress=0,jump=false,state='play',level=0,last=performance.now(),W,H,depth=0,muted=false
const sideStride=1.35
let playerX=0,dx=0,dz=1,splashX=0,gesture=null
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
  const x=l.dir*(l.root.position.x-playerX)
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

let streetZoom=1
function alignStreet(){
 const street=$('street')
 // Project the far kerb from a stable resting camera, ignoring head bob.
 const distance=(W<H?8.6:7.4)+stride*roads.length-depth+.28
 const seam=50+50*Math.tan(Math.atan2(W<H?8.6:6.6,distance)+cam.rotation.x)*cam.projectionMatrix.elements[5]
 const style=street.style
 const [top,y,bot,total]=routes[level].panel
 const width=total===941?1672:971
 const curb=H*seam/100
 // Translate an undistorted photograph with the projected curb. Allow
 // modest optical zoom, reserving enough height for the last landing.
 const approach=Math.min(1,Math.max(0,(depth+stride)/(stride*(roads.length+1))))
 const scale=Math.max((W+2)/width*1.18,H*.83/(y-top))*(.85+.15*approach)
 const view=Math.max(scale,(curb+1)/(y-top))
 const apron=Math.max(view,(H+2-curb)/(bot-y))
 // Blend to a second, uniformly cropped asphalt view only when the
 // foreground extends beyond the source panel. No adjacent atlas rows.
 const stop=Math.min(H+2,curb+(bot-y)*view-2)
 style.setProperty('--base-width',width*apron+'px')
 style.setProperty('--base-top',curb-y*apron+'px')
 style.setProperty('--view-width',width*view+'px')
 style.setProperty('--view-top',curb-y*view+'px')
 style.setProperty('--blend',Math.max(curb,stop-H*.12)+'px')
 style.setProperty('--end',stop+'px')
 streetZoom=width*view/streetWidth(climate,W,H)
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
const guided=()=>level<4
function overview(){
 const l=lanes[step],box=$('scope')
 const rear=$('rear')
 rear.hidden=!l||!step||jump
 box.hidden=!l
 if(!l)return
 const narrow=W<725&&H>480
 const w=Math.floor(Math.min(narrow?W*.93:W*.49,H*1.14,870))
 const h=Math.ceil(w*.155),x=Math.floor((W-w)/2),y=narrow?Math.max(106,H*.135):Math.round(H*.028)
 const rogue=l.rogue,alert=rogue&&rogue.along>-17&&rogue.along<3.2
 box.classList.toggle('hazard',guided()&&(!!alert||(l.sidewalk&&Math.abs(l.root.position.x)<12)))
 const incoming=threat&&intruder.root.visible&&!threat.escaped
 const direction=l.dir>0?'左側來車 →':'← 右側來車'
 const label=!guided()?(l.sidewalk?'人行道':'第 '+step+' 車道　'+direction):!incoming&&alert&&rogue.split?'第 '+step+' 車道　'+(rogue.dir>0?'左方機車鑽縫 →':'← 右方機車鑽縫'):incoming?(threat.dir>0?'左方機車逼近 →':'← 右方機車逼近'):l.sidewalk?('人行道　'+(Math.abs(l.root.position.x)<12?(l.dir>0?'左側機車駛入 →':'← 右側機車駛入'):'留意機車')):'第 '+step+' 車道　'+(alert?(rogue.dir>0?'左方逆向機車切出 →':'← 右方逆向機車切出'):direction)
 if(box.firstChild.textContent!==label)box.firstChild.textContent=label
 Object.assign(box.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
 const extent=incoming?Math.max(26,l.speed*1.35):l.sidewalk?22:Math.max(l.rogue?18:16,l.speed*1.28)
 scopeCam.left=-extent;scopeCam.right=extent;scopeCam.top=extent*h/w;scopeCam.bottom=-scopeCam.top
 const middle=incoming?l.z+1.25:l.sidewalk?1.05:rogue?.split?l.z-1.1:l.z;scopeCam.position.set(frog.root.position.x,13,middle+13);scopeCam.lookAt(frog.root.position.x,1.25,middle);scopeCam.layers.set(step+1);scopeCam.layers.enable(22);if(incoming)scopeCam.layers.enable(23);miniPaint.visible=true;miniPaint.position.z=l.sidewalk?2.5:l.z;miniPaint.scale.x=l.sidewalk?.52:1;scopeCam.updateProjectionMatrix()
 renderer.setViewport(x,H-y-h,w,h);renderer.setScissor(x,H-y-h,w,h);renderer.setScissorTest(true)
 renderer.setClearColor(0x17252d,1);renderer.render(scene,scopeCam)
 if(!rear.hidden){
  const back=lanes[step-1],rw=Math.floor(Math.min(W*.38,H*.55,320)),rh=Math.round(rw*.205)
  const bx=Math.round(W*.025),by=Math.round(H*.038)
  Object.assign(rear.style,{width:rw+'px',height:rh+'px',left:bx+'px',bottom:by+'px'})
  const row=[...(back.group||[back]),...(back.rogue?[back.rogue]:[])]
  const previous=row.map(v=>v.root.visible)
  for(const v of row)v.root.visible=!v.absent
  const z=back.sidewalk?2.5:back.z
  const extent=Math.max(14,back.speed)
  scopeCam.left=-extent;scopeCam.right=extent;scopeCam.top=extent*rh/rw;scopeCam.bottom=-scopeCam.top
  scopeCam.position.set(playerX,13,z+13);scopeCam.lookAt(playerX,1.25,z)
  scopeCam.layers.set(step);scopeCam.layers.enable(22)
  miniPaint.position.z=z;miniPaint.scale.x=1;scopeCam.updateProjectionMatrix()
  renderer.setViewport(bx,by,rw,rh);renderer.setScissor(bx,by,rw,rh)
  renderer.setClearColor(0x14212c,1);renderer.render(scene,scopeCam)
  row.forEach((v,i)=>v.root.visible=previous[i])
 }
 renderer.setClearColor(0,0);renderer.setScissorTest(false);renderer.setViewport(0,0,W,H)
}
function draw(){
 drawMain()
 overview()
 flashRush()
 chatter()
}
function drawMain(){
 resetPending=false
 const focal=renderer.domElement.height*.5*cam.projectionMatrix.elements[5]
 for(const l of lanes)drawLane(l,focal)
 for(const l of followers)drawLane(l,focal)
 if(intruder.root.visible)intruder.updateWet(cam,time,focal)
 for(const l of extras)if(l.root.visible)l.updateWet(cam,time,focal)
 weather();warn()
 const lane=lanes[step]
 // Switch at the lane centre, while both lamp contributions are zero.
 // The next pass can then build up continuously before touchdown.
 const passing=lane?.rogue&&Math.abs(lane.rogue.along)<5?lane.rogue:lane&&-depth<=lane.z?lanes[step+1]:lane
 water(renderer,cam,time-landedAt,splashZ,eye=>skinLight(passing?.nearest||passing,eye,reducedMotion.matches),splashX)
 skinLight(passing?.nearest||passing,cam,reducedMotion.matches)
 const fade=jump&&dz>0&&lane?T.MathUtils.smoothstep(progress,lane.rogue?.84:lane.group?.length>1?.77:lane.bike?.647:.758,.929):0
 paint.update(step-1,fade,reducedMotion.matches)
 wake?.update(time,cam,reducedMotion.matches)
 if(!fade||!lane.root.visible||(Math.abs((lane.nearest||lane).root.position.x)>8&&(!lane.rogue||Math.abs(lane.rogue.root.position.x)>8))){
  renderer.render(scene,cam);return
 }
 cam.layers.set(step+1);renderer.setRenderTarget(nearTarget);renderer.render(scene,cam)
 renderer.setRenderTarget(null);cam.layers.set(0)
 const hidden=[]
 for(const member of lane.group||[lane]){
  for(const obj of [member.root,...member.copies])if(obj.visible){hidden.push(obj);obj.visible=false}
 }
 if(lane.rogue){hidden.push(lane.rogue.root);lane.rogue.root.visible=false}
 renderer.render(scene,cam)
 for(const obj of hidden)obj.visible=true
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
let iron,paint,wake,intruder,threat=null,due=Infinity
function waitAgain(){
 // The player can stop and look, but never camp indefinitely.
 due=time+(step===0?7:4.9)-level*.32+Math.random()*1.65
}
function scheduleRush(){
 const l=lanes[step]
 // Find a full, contiguous escape interval in the actual approaching
 // traffic. Never dispatch on the assumption that a gap will exist.
 const needed=[.88,.83,.77,.7,.62,.54,.46,.38][level]
 let start=null
 for(let n=0;n<460;n++){
  const at=time+1.05+n*.02
  if(isFinite(predict(l,at).hit)){start=null;continue}
  if(start===null)start=at
  if(at-start<needed+.04)continue
  const dir=step===1?-l.dir:Math.random()<.5?1:-1
  threat={step,anchor:playerX,launch:start-.98,go:start+.02,deadline:at-.02,dir,ring:false,escaped:false}
  intruder.dir=dir;intruder.z=-depth+(step===1?-.06:.15)
  intruder.root.rotation.y=dir>0?0:Math.PI
  due=Infinity;return
 }
 due=time+.45
}
function flashRush(){
 const el=$('rush'),r=threat
 const active=!!(r&&!r.escaped&&time>=r.launch&&state==='play'&&!jump)
 el.hidden=!active
 $('scope').classList.toggle('rushing',guided()&&active)
 if(!active)return
 const go=time>=r.go
 el.classList.toggle('go',go)
 const msg=go?'現在跳！避開機車':((r.dir>0?'左':'右')+'邊衝過來了！準備跳')
 if(el.textContent!==msg)el.textContent=msg
}
function moveRush(){
 if(!jump&&!threat&&time>=due&&step<lanes.length)scheduleRush()
 const r=threat
 intruder.root.visible=false
 if(!r)return
 if(time>=r.launch&&!r.ring){
  r.ring=true
  if(!muted&&!r.escaped)sound.cue('horn',-.78*r.dir)
 }
 // The front tyre is at the frog when the deadline expires.
 const brake=r.brakeAt===undefined?0:(r.brakeDuration-r.gap)*Math.min(1,(time-r.brakeAt)/r.brakeDuration)
 const along=(time-r.deadline-brake)*intruder.speed-2.33
 if(along>23||step!==r.step){threat=null;return}
 intruder.root.position.set(r.anchor+along*r.dir,0,intruder.z)
 intruder.root.visible=time>=r.launch-.38&&(!r.escaped||progress<.88)
 for(const w of intruder.wheels)w.rotation.z=-intruder.speed*time/intruder.R
}
function loadCity(){
 wake?.dispose()
 paint?.dispose()
 iron?.removeFromParent()
 climate=routes[level].weather
 iron=placeIron(scene,0,stride)
 // Copies share their root's resources. Sprite geometry and the texture
 // maps are shared across cities, while several wheels use one material.
 const materials=new Set()
 for(const l of [...lanes,...extras,...followers,...(intruder?[intruder]:[])]){
  scene.remove(l.root,...l.copies)
  l.root.traverse(m=>{
   if(!m.isSprite)m.geometry?.dispose()
   if(m.material)materials.add(m.material)
  })
 }
 for(const material of materials)material.dispose()
 lanes=[];extras=[];followers=[]
 let street=$('street');street.className='away '+routes[level].art
 const route=randomRoute(level)
 lights.forEach((light,i)=>light.color.set(route.lights[i]))
 for(const [j,spec] of route.lanes.entries()){
  const v=traffic(spec,0)
  Object.assign(v,spec,{z:-stride*(j+.5),copies:[]})
  v.root.rotation.y=v.dir>0?0:Math.PI;scene.add(v.root);lanes.push(v)
  wetRoad(v,spec.color,rain[climate],film.signs)
  v.root.traverse(m=>m.layers.enable(j+2))
  v.group=[v]
  for(const f of spec.followers||[]){
   const tail=Object.assign(traffic(f,0),f,{z:v.z,copies:[],following:true})
   tail.root.rotation.y=v.root.rotation.y
   scene.add(tail.root);wetRoad(tail,f.color,rain[climate],film.signs)
   tail.root.traverse(m=>m.layers.enable(j+2))
   followers.push(tail);v.group.push(tail)
  }
  const hazard=kerbSpec(spec,j,route.lanes.length,level)||filterSpec(route.lanes,j,level)
  if(hazard){
   const r=traffic(hazard,0)
   // Bank the rider and chassis around the tyre contacts, keeping spray
   // and wet-road lighting horizontal in the parent's coordinate frame.
   if(hazard.split){
    r.chassis=r.root
    r.root=new T.Group()
    r.root.add(r.chassis)
   }
   Object.assign(r,hazard,{z:v.z,baseZ:v.z,index:j+1,copies:[]})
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
 const danger={type:'scooter',color:0xe31753,bike:true,dir:1,speed:10.5+level*.42,period:12}
 intruder=Object.assign(traffic(danger,0),danger,{z:0,copies:[]})
 scene.add(intruder.root);intruder.root.traverse(m=>m.layers.enable(23));wetRoad(intruder,danger.color,rain[climate],film.signs)
}
function reset(){
 $('jumpHints').hidden=!guided()
 loadCity()
 talk=null;reply=null;nextLine=.2;shout.hidden=true
 sound.reset(climate)
 playerX=dx=splashX=0;dz=1;gesture=null
 depth=time=step=progress=0;landedAt=-1;jump=false;state='play'
 impact=Infinity;impactVehicle=null;threat=null;waitAgain();flashRush()
 hidePanel()
 // A resize or pause can arrive before the next animation frame.
 updateScene()
 resetPending=true
 meter();warn()
}
// One speech bubble at a time. Anchor it to a visible driver's head,
 // never to the warning strip, and use the simulation clock for pauses.
const shout=$('shout'),speakerPoint=new T.Vector3()
const lines={
 uturn:['這邊也能迴轉喔？','喂！斑馬線上不要停啦！','轉之前看一下啦！'],
 filter:['你當這裡一線天喔？','欸！這也能鑽？','後照鏡要被你削掉啦！','留點距離啦！'],
 walk:['人行道啦！','喂！騎錯邊了吧？','那邊有人耶！'],
 cut:['欸！看路啦！','逆向還敢切！','你駕照用換的喔？','這樣也要鑽？'],
 tail:['要不要乾脆坐我車？','貼這麼近幹嘛！','是咧叭啥？','趕投胎喔？','到底在急什麼！'],
 reply:['叭啥？你便當要冷喔？','借過一下啦！','啊你是不會讓喔？','前面也有車啊！','叭什麼叭！']
}
let talk=null,nextLine=0,lineId=0,reply=null
function screenHead(v){
 if(!v?.root.visible)return false
 speakerPoint.set(v.root.position.x,v.bike?4.03:2.7,v.z).project(cam)
 return Math.abs(speakerPoint.x)<.97&&speakerPoint.y<.63&&speakerPoint.y>-.29
}
function chatter(){
 shout.hidden=true
 if(state!=='play'||!$('rush').hidden)return
 if(talk&&(time-talk.start>1.06||!talk.v.root.visible||Math.abs(talk.v.root.position.x-talk.origin)>talk.v.speed*1.15))talk=null
 if(time>=nextLine&&!talk){
  const say=(v,kind,other)=>{
   if(!screenHead(v))return false
   const list=lines[kind]
   shout.textContent=list[(lineId+level)%list.length];lineId++
   talk={v,start:time,origin:v.root.position.x}
   nextLine=time+3.1
   reply=other?{v:other,at:time+.86}:null
   if(!muted&&kind!=='reply')sound.cue(v.bike?'horn':'honk',(v.root.position.x-playerX)/9,'traffic')
   return true
  }
  if(reply){
   const second=reply;reply=null
   if(time-second.at<.36)say(second.v,'reply')
  }
  if(!talk&&time>=nextLine){
   const near=lanes[step]
   if(!step&&Math.abs(near.root.position.x)<6&&Math.abs(roads[0].root.position.x-near.root.position.x)<5)say(roads[0],'walk')
   for(const l of lanes.slice(Math.max(1,step),step+4)){
    if(talk)break
    const x=l.root.position.x
    if(l.rogue?.turning&&Math.abs(l.rogue.along)<4)say(l,'uturn')
    else if(l.rogue?.split&&Math.abs(l.rogue.along)<10)say(l.group.at(-1),'filter')
    else if(l.rogue&&!l.rogue.split&&Math.abs(l.rogue.root.position.x-x)<6&&Math.abs(l.rogue.along)<13)say(l,'cut')
    if(!talk&&l.group.length>1&&x*l.dir<.9&&x*l.dir>-6.5)say(l,'tail',l.group[1])
   }
  }
 }
 if(reply&&time>=reply.at){talk=null;nextLine=time;return}
 if(!talk||!screenHead(talk.v))return
 const u=(speakerPoint.x+1)*W*.5,v=(1-speakerPoint.y)*H*.5
 shout.hidden=false
 const w=shout.offsetWidth,h=shout.offsetHeight
 const x=T.MathUtils.clamp(u-w*.5,15,W-w-10),y=Math.min(v-h-12,H*.59-h)
 if(y<$('scope').getBoundingClientRect().bottom+28){shout.hidden=true;return}
 shout.style.setProperty('--tail',T.MathUtils.clamp(u-x-6,10,w-24)+'px')
 shout.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
 shout.style.opacity=Math.min(1,(1.06-time+talk.start)*6)
}
let impactVehicle,impact=Infinity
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
const excuses={
 uturn:['導航叫我迴轉，又沒說在哪裡！','我看對面有車位，先卡一下啦！','導航叫我在這邊迴轉啊！','我只是在等對面車過去啦！','我都已經轉一半了耶！','前面不能轉，我才從這裡轉啊！'],
 fast:['再不快一點，鹽酥雞就不酥了啦！','我後面那杯珍奶都沒灑，哪有快？','我哪有超速？我只是加速超車！','我以為你會等我過啊！','剛剛那台擋住，我沒看到你啦！','趕打卡啦，差一分鐘耶！'],
 split:['那個縫比我家巷子還寬耶！','我看那個縫明明就過得去啊！','我後照鏡都收了，怎麼還會碰到？','我只是要鑽到前面等紅燈啦！','前面兩台車剛剛明明有讓我啊！','我跟著前面那台鑽的，他就過了啊！'],
 walk:['我去超商領個包裹，車又沒熄火！','我有收腳啊，這樣不算牽車喔？','我家就在前面，借過一下而已啦！','我只是要停車，沒在騎啦！','我牽車用油門輔助一下而已。','我想說這邊沒人在走啊！','我就騎這一小段而已耶！'],
 wrong:['早餐店就在對面，蛋餅會冷掉啦！','我逆向一下就到了，繞一圈很遠耶！','我有看對面，誰知道你會從這邊來！','大家都這樣騎啊！','我剛剛才發現走錯邊啦！','我就差這幾公尺，幹嘛再繞一圈？'],
 rush:['垃圾車都轉彎了，我還沒倒啦！','我有按喇叭，你怎麼還不閃？','我以為你早就跳走了啊！','我趕著打卡，真的沒看到啦！','我以為你會讓我先過耶！'],
 tail:['我跟他一起的，不能一起過喔？','前面那台過了，我當然跟著過啊！','是前面那台突然煞車啦！','我哪有跟很近？還有半個車身耶！','前面那台擋住了，我哪看得到你！'],
 bike:['雨衣蓋住方向燈，怪我喔？','我有打方向燈啊！','你那麼小隻，我怎麼看得到啦！','我才剛催一下油門而已耶！','我有煞車啊，是地板太滑！'],
 car:['我雙黃燈都開了，你沒看到喔？','我在看哪家牛肉麵不用排隊啦！','我有看啊，剛好被 A 柱擋住！','你怎麼突然跳出來啦？','我開這麼慢，怎麼可能撞到？','我以為你要等下一台啊！','雨刷才剛刷過去，你就跳出來了！']
}
const lastLine={}
function showExcuse(v){
 const kind=v===intruder?'rush':v.turning?'uturn':v.fast?'fast':v.split?'split':v.kerb?'wrong':v.sidewalk?'walk':v.following?'tail':v.bike?'bike':'car'
 const pool=excuses[kind].filter(text=>text!==lastLine[kind])
 const quote=pool[Math.floor(Math.random()*pool.length)]
 lastLine[kind]=quote
 $('excuse').textContent='「'+quote+'」'
 $('driver').textContent=v.bike?'騎士辯解':'駕駛辯解'
}
function panel(mode){
 // Pausing stops the frame loop from painting the new starting pose.
 // Context restoration already redraws it once WebGL is available.
 if(mode==='pause'&&resetPending&&!graphicsLost)draw()
 shout.hidden=true
 gesture=null;state=mode;flashRush();let won=step===lanes.length
 $('detail').textContent=names[level]+'　'+(mode==='dead'?'已過 ':'')+step+' / '+lanes.length+' 跳'
 $('chooser').hidden=mode!=='pause'
 for(const [i,b] of [...$('chooser').children].entries())b.setAttribute('aria-current',String(i===level))
 $('tip').hidden=mode!=='dead'
 if(mode==='dead'){
  // updateScene has placed the vehicle at first contact. Its centre
  // crosses x=0 before the trailing half clears the frog's path.
  const lane=impactVehicle||lanes[step],side=lane.dir>0?'左':'右'
  const cause=lane.following?'跟車太近':(lane.root.position.x-playerX)*lane.dir>0?'車尾未過':'車頭逼近'
  $('impactLane').textContent=(lane.sidewalk?'人行道・':'第 '+(jump&&dz<0?step-1:step)+' 車道・')+(lane.turning?'機車迴轉・':lane.fast?'超速機車鑽縫・':lane.split?'機車鑽縫・':lane.kerb?'逆向機車切出・':lane.following?'後車追上・':'')+side+'側來車'
  $('advice').textContent=guided()?cause+'，等警示消失再跳':cause
  showExcuse(lane)
  if(jump&&dz<0)$('advice').textContent='後跳時遇到來車，先看左下角的後方車流'
  if(lane.split)$('advice').textContent=guided()&&dz>0?'藍色機車從車縫切出，等車尾過線再跳':'藍色機車從車縫切出'
  if(lane.fast)$('advice').textContent='藍色機車加速超車，搶進車隊後方的空檔'
  if(lane.turning)$('advice').textContent='橘色機車迴轉，擋住了斑馬線'
  if(lane===intruder){
   $('impactLane').textContent=(step?'路口':'人行道')+'・'+side+'側機車衝入'
   $('advice').textContent=guided()?'停留太久了！看到「現在跳」就要跳開':'停留太久，被衝來的紅色機車撞上'
  }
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
 if(state==='pause'){state='play';hidePanel();flashRush();last=performance.now()}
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
function predict(l,at=time,direction=1){
 let best={hit:Infinity,untilRisk:Infinity,vehicle:l}
 function check(vehicle,result){
  if(result.hit<best.hit||(!isFinite(best.hit)&&result.untilRisk<best.untilRisk))best={...result,vehicle}
 }
 for(const v of l.group||[l])check(v,crossing(v,at,hopSeconds,windup,travel,stride,playerX))
 if(l.rogue)check(l.rogue,cutCrossing(l.rogue,at,hopSeconds,windup,travel,stride,playerX,direction))
 return best
}

function hop(horizontal=0,forward=1){
 if(state!=='play'||jump||step+forward<0||Math.abs(playerX+horizontal*sideStride)>sideStride)return
 gesture=null
 dx=horizontal*sideStride;dz=forward
 const result=dz?predict(lanes[step+(dz<0?-1:0)],time,dz):{hit:Infinity}
 impact=result.hit;impactVehicle=result.vehicle
 if(!muted)sound.unlock()
 // Sidestepping along the divider cannot outrun a rider on that divider.
 if(threat&&!dz){
  const r=threat
  const gap=r.deadline-time
  const shift=dx*r.dir/intruder.speed
  const start=hopSeconds*windup,end=start+hopSeconds*travel
  if(gap<=start)impact=gap
  else if(gap+shift<=end)impact=start+(gap-start)/(1-shift/(end-start))
  else if(gap+shift<=hopSeconds)impact=gap+shift
  impactVehicle=intruder
 }
 if(threat&&dz){
  if(time<threat.launch-.38)threat=null
  else{
   // If the rider is almost touching the frog, braking buys a tapped
   // jump its short wind-up. A late tap after contact cannot revive it.
   threat.escaped=true
   const gap=threat.deadline-time
   if(gap<.17){
    threat.brakeAt=time;threat.brakeDuration=.17;threat.gap=gap
   }
  }
 }
 jump=true;progress=0;meter();warn();flashRush()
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
  if(state==='play'&&!jump){
   if(!muted)sound.unlock()
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY}
   e.target.setPointerCapture?.(e.pointerId)
  }
 }
}
function swipe(e,released){
 if(!gesture||gesture.id!==e.pointerId)return
 const x=e.clientX-gesture.x,y=e.clientY-gesture.y
 const threshold=Math.max(18,Math.min(34,Math.min(W,H)*.05))
 const drag=Math.max(Math.abs(x),Math.abs(y))>=threshold
 if(!drag&&!released)return
 gesture=null
 if(!drag)hop()
 else if(Math.abs(x)>Math.abs(y))hop(Math.sign(x),0)
 else hop(0,-Math.sign(y))
}
onpointermove=e=>swipe(e,false)
// A panel can appear under a held finger. Touchend keeps the original
// target, but the browser's subsequent click can hit the new button.
addEventListener('touchend',e=>{
 if(e.cancelable&&!e.target.closest('button'))e.preventDefault()
},{passive:false})
// Touch and pen may grant activation on release, even after landing or impact.
onpointercancel=e=>{if(gesture?.id===e.pointerId)gesture=null;if(e.pointerId===audioPointer)audioPointer=null}
onpointerup=e=>{
 swipe(e,true)
 if(e.pointerId!==audioPointer)return
 audioPointer=null
 if(state!=='pause'&&!muted&&!document.hidden)sound.unlock()
}
onkeydown=e=>{
 keyboardInput=true
 const directions={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
 if(state==='play'&&directions[e.code]){
  e.preventDefault()
  if(!e.repeat)hop(...directions[e.code])
  return
 }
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
 const zoom=streetZoom
 film.update(climate,W,H,zoom,cam,time,reducedMotion.matches)
 streetWeather(ripples,c,climate,time,W,H,zoom,cam)
 curbWeather(c,0,time,W,H,cam,iron,roads,reducedMotion.matches)
}
function warn(){
 const l=lanes[step],el=$('warning')
 if(!l||jump){el.hidden=true;return}
 const {hit,untilRisk,vehicle}=predict(l)
 const danger=Number.isFinite(hit)
 const margin=l.sidewalk||level<2?.4:level<4?.26:level<6?.19:.12
 const hide=!danger&&!(untilRisk>0&&untilRisk<=margin)
 if(el.hidden!==hide)el.hidden=hide
 if(el.hidden)return
 const label=vehicle.turning?'迴轉切出！':vehicle.split?'機車鑽縫！':vehicle.following?'後方還有車':vehicle.sidewalk?(danger?'機車！先等等':'機車駛入'):vehicle.kerb?(danger?'切出！先等等':'逆向機車'):danger?'先等等':'有來車'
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
 const idleHit=!jump&&threat&&!threat.escaped&&time+dt>=threat.deadline
 if(idleHit){dt=threat.deadline-time;impactVehicle=intruder}
 const hit=jump&&previous*hopSeconds+dt>=impact
 if(hit)dt=impact-previous*hopSeconds
 time+=dt
 if(jump){
  progress=hit?impact/hopSeconds:progress+dt/hopSeconds
  // A sum of frame fractions can fall just short of 1 at exactly 680 ms.
  // Finish on that frame so the next tap isn't lost to rounding.
  if(progress>=1-1e-9)progress=1
 }
 if(jump&&previous<windup&&progress>=windup&&!muted)sound.cue('jump',playerX*.22)
 const landing=jump&&previous<windup+travel&&progress>=windup+travel
 if(landing)landedAt=time-(progress-windup-travel)*hopSeconds
 updateScene()
 if(!muted)sound.frame(lanes,step,depth,frog.root.position.x,intruder)
 if(hit||idleHit){
 if(!muted)sound.cue('dead',-impactVehicle.dir*.26)
 panel('dead')
 }
 if(landing&&state==='play'){
 splashX=frog.root.position.x;splashZ=-depth;if(!muted)sound.cue('land',splashX*.22)
 }
 if(progress===1&&state==='play'){
 step+=dz;playerX+=dx
 if(dz){threat=null;intruder.root.visible=false;waitAgain()}
 else if(threat){
  threat.deadline+=dx*threat.dir/intruder.speed
  threat.anchor=playerX
 }
 jump=false;progress=0;meter()
 if(step===lanes.length){if(!muted)sound.cue('win',0,[0,1,4,6].includes(level)?'shop':'street');panel('win')}
 }
 draw()
}
function updateScene(){
 const q=T.MathUtils.clamp((progress-windup)/travel,0,1),height=4*q*(1-q)*.91
 const x=playerX+dx*q
 depth=stride*(step-1+dz*q)
 frog.root.position.set(x,height,-depth)
 const turn=T.MathUtils.smoothstep(progress,0,.18)*(1-T.MathUtils.smoothstep(progress,.8,1))
 frog.root.rotation.y=(dx?-Math.sign(dx)*Math.PI/2:dz<0?Math.PI:0)*turn
 const distance=dx?sideStride:stride
 frog.pose(progress,time,distance*q,distance)
 footprint.position.x=contact.position.x=x
 footprint.position.z=-depth;footprint.material.opacity=1-height*.68
 contact.position.z=-depth;contact.material.opacity=1-T.MathUtils.smoothstep(height,0,.21)
 contact.visible=contact.material.opacity>0

 for(const [idx,road] of lanes.entries()){
  road.nearest=road
  for(const l of road.group||[road]){
  const cycle=(time/l.period+l.phase)%1,x=(cycle-.5)*l.period*l.speed*l.dir
  if(l.sidewalk)walkPose(l,x)
  l.root.position.set(x,0,l.z);l.root.visible=idx>step||(idx===step&&(dz<=0||progress<.929))||(jump&&dz<0&&idx===step-1)
  for(const wheel of l.wheels)wheel.rotation.z=-l.speed*time/l.R
  if(Math.abs(x-playerX)<Math.abs(road.nearest.root.position.x-playerX))road.nearest=l
  }
 }
 for(const r of extras){
  const path=cutPath(r,time)
  if(path.uturn&&path.velocity===0&&r.velocity>0&&r.index===step&&!muted&&state==='play'){
   sound.cue('brake',-r.dir*.28)
  }
  r.absent=!!path.absent;r.turning=!!path.uturn;r.velocity=path.velocity??r.speed
  r.along=path.along;r.z=r.baseZ+path.offset
  r.root.rotation.y=path.yaw
  if(r.chassis)r.chassis.rotation.x=r.dir*path.bank
  r.root.position.set(r.dir*path.along,0,r.z);r.root.visible=!path.absent&&lanes[r.index].root.visible
  for(const wheel of r.wheels)wheel.rotation.z=-(path.travel??r.speed*time)/r.R
 }
 moveRush()
 cameraPose()
}
requestAnimationFrame(frame)
