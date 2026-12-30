import rain from './sfx/rain.wav'
import car from './sfx/car.wav'
import bike from './sfx/bike.wav'
import spray from './sfx/spray.wav'
import horn from './sfx/horn.wav'
import honk from './sfx/honk.wav'
import jump from './sfx/jump.wav'
import jump2 from './sfx/jump2.wav'
import land from './sfx/land.wav'
import land2 from './sfx/land2.wav'
import impact from './sfx/impact.wav'
import bell from './sfx/bell.wav'
import brake from './sfx/brake.wav'
import croak from './sfx/croak.wav'
import retort from './sfx/retort.wav'

// The bundled clips are canonical 24 kHz PCM16 WAVs with a 44-byte header.
// A synchronous unpack on the first gesture keeps the first hop audible.
function samples(ctx){
 const clips={rain,car,bike,spray,horn,honk,jump,jump2,land,land2,impact,bell,brake,croak,retort}
 for(const [id,data] of Object.entries(clips)){
  const wav=new DataView(data.buffer,data.byteOffset,data.length)
  const channels=wav.getUint16(22,true)
  const b=ctx.createBuffer(channels,(data.length-44)/(channels*2),wav.getUint32(24,true))
  for(let c=0;c<channels;c++){
   const dst=b.getChannelData(c)
   for(let j=0;j<b.length;j++)dst[j]=wav.getInt16(44+(j*channels+c)*2,true)/32768
  }
  clips[id]=b
 }
 return clips
}
export function roadAudio(){
 let context,mix,failed=false,paused=false,muted=false,city=0
 function resumeDevice(){
  if(paused||!mix||context.state==='running')return
  // A restricted browser can reject resume or throw synchronously.
  // Keep the mix available for a later user gesture.
  try{context.resume?.()?.catch?.(()=>{})}catch{}
 }
 function unlock(existingOnly=false){
  const wasPaused=paused
  paused=false
  if(failed||(existingOnly&&!context))return
  try{
   if(!context){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio){failed=true;return}
    context=new Audio()
    mix=makeMix(context)
    // The first unmute can happen on a result panel with no traffic frames.
    mix.weather(city)
   }
   if(wasPaused)mix.mute(muted,context.state==='suspended')
   resumeDevice()
  }catch(error){
   // A gesture may not qualify until pointerup. Retry only permission
   // failures before allocation, never a partially constructed mix.
   if(!context&&error?.name==='NotAllowedError')return
   failed=true
   mix=null
   try{context?.close?.()?.catch?.(()=>{})}catch{}
  }
 }
 function pause(){
  paused=true
  if(!mix)return
  // Silence the output even on devices that cannot freeze the audio clock.
  // A late suspend may finish after Continue. Recheck the latest intent.
  mix.mute(true,context.state==='suspended')
  try{context.suspend?.()?.then?.(resumeDevice,()=>{})}catch{}
 }
 return {
  unlock,pause,
  mute(value){
   muted=value
   if(!mix)return
   if(muted){mix.stop();mix.clearCues()}
   mix.mute(paused||muted,context.state==='suspended')
  },
  // Don't queue a backlog of effects if the browser blocks playback.
  reset(level){
   city=level
   mix?.clearCues()
   mix?.weather(city)
  },
  frame(lanes,step,depth,playerX,intruder){
   if(context?.state==='running')mix?.frame(lanes,step,depth,playerX,intruder)
  },
  cue(name,pan,variant){if(context?.state==='running')mix?.cue(name,pan,variant)},
  stop(){mix?.stop()}
 }
}

function makeMix(ctx){
 const master=ctx.createGain()
 const limiter=ctx.createDynamicsCompressor()
 limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=10
 limiter.attack.value=.002;limiter.release.value=.105
 master.connect(limiter);limiter.connect(ctx.destination)
 const bank=samples(ctx)
 function source(b){
  const s=ctx.createBufferSource()
  s.buffer=b
  return s
 }
 function loop(b,out,offset=0){
  const s=source(b),gain=ctx.createGain()
  gain.gain.value=0
  s.loop=true
  s.connect(gain);gain.connect(out);s.start(0,offset)
  return {gain:gain.gain,pitch:s.playbackRate}
 }
 function ease(param,value,seconds=.022){
  param.setTargetAtTime(value,ctx.currentTime,seconds)
 }

 const rain=loop(bank.rain,master)
 const voices=Array.from({length:5},(_,i)=>{
  const pan=ctx.createStereoPanner?.()
  if(pan)pan.connect(master)
  const play=clip=>loop(clip,pan||master,i*.31)
  return {pan:pan?.pan,car:play(bank.car),bike:play(bank.bike),spray:play(bank.spray),active:false}
 })
 function quiet(v){
  if(!v.active)return
  v.active=false
  for(const layer of [v.car,v.bike,v.spray])ease(layer.gain,0,.035)
 }
 function weather(level){
  ease(rain.gain,[.125,.093,.195,.15][level],.16)
 }
 function frame(lanes,step,depth,playerX,intruder){
  // Three neighbouring lanes, a filtering or turning rider and the
  // separate scooter that can reach a stationary player.
  for(let i=step;i<step+5;i++){
   const slot=i-step
   const v=voices[slot>=3?slot:i%3]
   const l=slot===4?intruder:slot===3?lanes[step]?.rogue:(lanes[i]?.nearest||lanes[i])
   if(!l?.root.visible){quiet(v);continue}
   const x=l.root.position.x-playerX,z=Math.abs(l.z+depth)
   const speed=l.velocity??l.speed
   const pan=.92*x/Math.hypot(3+z*.4,x)
   const radial=speed?x*Math.cos(l.root.rotation.y)/Math.hypot(3,x):0
   const near=1/(1+(z/4.5)**2)
   const peak=d=>1/(1+d*d)
   const engine=l.bike?v.bike:v.car
   if(v.pan)ease(v.pan,pan)
   ease(engine.pitch,(.69+.022*speed)*(1-.14*radial),.055)
   ease(engine.gain,near*(l.fast?.56:l.bike?.37:.32)*peak(x/4.4))
   ease((l.bike?v.car:v.bike).gain,0)
   const tyres=peak((x+l.axle)/1.2)+peak((x-l.axle)/1.2)
   ease(v.spray.pitch,.84+.012*speed-.12*radial)
   ease(v.spray.gain,near*Math.min(1,speed/10)*(l.bike?.15:.33)*tyres,.014)
   v.active=true
  }
 }
 // Fade the entire previous set, including notes scheduled in the future.
 // The next jump gets a fresh bus without disturbing rain or traffic.
 let cues
 function clearCues(){
  if(!cues)return
  if(ctx.state==='suspended')cues.gain.value=0
  else ease(cues.gain,0,.003)
  cues=null
 }
 function play(id,volume,pan=0,pitch=1,delay=0){
  if(!cues){cues=ctx.createGain();cues.connect(master)}
  const s=source(bank[id]),g=ctx.createGain()
  s.playbackRate.value=pitch
  g.gain.value=volume
  s.connect(g)
  if(pan&&ctx.createStereoPanner){
   const position=ctx.createStereoPanner()
   position.pan.value=Math.max(-.9,Math.min(.9,pan))
   g.connect(position);position.connect(cues)
  }else g.connect(cues)
  s.start(ctx.currentTime+delay)
 }
 let hops=0,horns=0
 function cue(name,pan=0,variant){
  if(name==='horn'||name==='honk'){
   play(name,name==='horn'?.26:.35,pan)
   // Occasionally the frog answers an impatient driver's honk.
   if(variant==='traffic'&&++horns%4===0)play('retort',.38,0,1,.54)
  }else if(name==='jump'){
   play(++hops%2?'jump':'jump2',.39,pan)
  }else if(name==='land'){
   play(hops%2?'land':'land2',.52,pan,hops%3===0?.92:1)
  }else if(name==='brake'){
   play('brake',.085,pan,.83)
  }else if(name==='dead'){
   clearCues()
   play('impact',.52,pan,.9)
   play('land',.55,pan,.65,.045)
   play('brake',.125,pan,.72)
  }else if(name==='win'){
   if(variant==='shop'){
    play('bell',.17,0,1.2,.08)
    play('retort',.45,0,1,1.12)
   }else{
    play('croak',.44,0,1,.08)
    play('retort',.36,0,1,.99)
   }
  }
 }
 function mute(value,suspended){
  if(suspended)master.gain.setValueAtTime(value?0:1,ctx.currentTime)
  else ease(master.gain,value?0:1,.006)
 }
 return {weather,frame,cue,clearCues,stop(){voices.forEach(quiet)},mute}
}
