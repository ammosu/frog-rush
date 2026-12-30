// All sounds are generated locally. Keep audio optional on restricted devices.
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
  frame(lanes,step,depth,playerX){
   if(context?.state==='running')mix?.frame(lanes,step,depth,playerX)
  },
  cue(name){if(context?.state==='running')mix?.cue(name)},
  stop(){mix?.stop()}
 }
}

function makeMix(ctx){
 const master=ctx.createGain()
 master.connect(ctx.destination)
 const rate=ctx.sampleRate
 const noise=()=>Math.random()*2-1
 function buffer(seconds,channels,fill){
  const b=ctx.createBuffer(channels,Math.round(seconds*rate),rate)
  for(let i=0;i<channels;i++)fill(b.getChannelData(i))
  return b
 }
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

 // Two independent rain fields with short resonant drops on top of
 // diffuse, low-passed street noise. Wrap each tail across the loop.
 const rain=loop(buffer(7,2,a=>{
  let low=0,hiss=0
  for(let i=0;i<a.length;i++){
   const n=noise()
   low+=.065*(n-low);hiss+=.43*(n-hiss)
   a[i]=low*.077+hiss*.018
  }
  for(let k=0;k<430;k++){
   const start=Math.floor(Math.random()*a.length)
   const freq=850+Math.random()*3900,amp=.016+.057*Math.random()**3
   for(let j=0;j<rate*.032;j++){
    const t=j/rate
    a[(start+j)%a.length]+=amp*Math.exp(-t*175)*(.52*noise()+Math.sin(6.283*freq*t*(1+5*t)))
   }
  }
 }),master)
 const water=buffer(2,1,a=>{
  let body=0,high=0
  for(let i=0;i<a.length;i++){
   const n=noise()
   body+=.09*(n-body);high+=.55*(n-high)
   a[i]=.95*body+.41*(high-body)
  }
 })
 // A repeating exhaust pulse with harmonics and small RPM variations.
 const motor=buffer(1,1,a=>{
  let rumble=0
  for(let i=0;i<a.length;i++){
   const t=i/rate*2*Math.PI,p=80*t+.45*Math.sin(5*t)+.21*Math.sin(13*t)
   rumble+=.038*(noise()-rumble)
   a[i]=.42*Math.sin(p)+.27*Math.sin(2*p+.4)+.13*Math.sin(3*p)+
    .082*Math.sin(5*p)+.041*Math.sin(8*p)+.48*rumble
  }
  const seam=a[a.length-1]-a[0]
  for(let i=0;i<96;i++)a[i]+=seam*(1-i/96)
 })
 const voices=[0,1,2,3].map(i=>{
  const pan=ctx.createStereoPanner?.()
  if(pan)pan.connect(master)
  return {pan:pan?.pan,engine:loop(motor,pan||master,i*.27),spray:loop(water,pan||master,i*.46),active:false}
 })
 function quiet(v){
  if(!v.active)return
  v.active=false
  ease(v.engine.gain,0,.04);ease(v.spray.gain,0,.04)
 }
 function weather(level){
  if(rain.level!==level){
   rain.level=level
   ease(rain.gain,[.64,.53,.96,.73][level],.15)
  }
 }
 function frame(lanes,step,depth,playerX){
  // Follow the rendered coordinates, including low-FPS frames and retries.
  // Recycle by lane index so the next lane keeps its voice during a hop.
  for(let i=step;i<step+4;i++){
   const extra=i===step+3
   const v=voices[extra?3:i%3],l=extra?lanes[step]?.rogue:(lanes[i]?.nearest||lanes[i])
   if(!l?.root.visible){quiet(v);continue}
   const x=l.root.position.x-playerX,along=x*l.dir,z=Math.abs(l.z+depth)
   const range=Math.min(1,(l.period*l.speed*.5-Math.abs(x))/4)
   if(range<=0){quiet(v);continue}
   const near=range*range/(1+(z/4.5)**2)
   const radial=(l.turning&&l.velocity===0?0:l.turning?x*Math.cos(l.root.rotation.y):along)/Math.hypot(3,along)
   const rpm=(l.bike ? 1.47 : .76)*(.78+.022*(l.velocity??l.speed))
   const peak=d=>1/(1+d*d)
   const front=peak((along+l.axle)/.88),rear=peak((along-l.axle)/1.14)
   if(v.pan)ease(v.pan,.9*x/Math.hypot(3+z*.4,x))
   ease(v.engine.pitch,rpm*(1-.14*radial))
   ease(v.engine.gain,near*(l.bike ? .27 : .21)*peak(along/4.1))
   ease(v.spray.pitch,(l.bike ? 1.28 : .91)-.12*radial)
   ease(v.spray.gain,near*(l.velocity===0?0:1)*(l.bike ? .16 : .32)*(.74*front+rear+.17*peak(along/5)),.014)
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
 function burst(s,delay,duration,volume){
  if(!cues){
   cues=ctx.createGain()
   cues.connect(master)
  }
  const g=ctx.createGain(),t=ctx.currentTime+delay
  g.gain.setValueAtTime(0,t)
  g.gain.linearRampToValueAtTime(volume,t+.006)
  g.gain.exponentialRampToValueAtTime(.0001,t+duration)
  s.connect(g);g.connect(cues)
  s.start(t);s.stop(t+duration)
 }
 function thump(start,end,duration,volume,delay=0){
  const s=ctx.createOscillator()
  s.frequency.setValueAtTime(start,ctx.currentTime+delay)
  s.frequency.exponentialRampToValueAtTime(end,ctx.currentTime+delay+duration)
  burst(s,delay,duration,volume)
 }
 function splash(delay,pitch,duration,volume){
  const s=source(water)
  s.playbackRate.value=pitch
  burst(s,delay,duration,volume)
 }
 function cue(name){
  if(name==='horn'){
   for(const hz of [390,492]){
    const osc=ctx.createOscillator()
    osc.type='triangle';osc.frequency.value=hz
    burst(osc,0,.22,.085)
    thump(hz*.99,hz,.19,.047,.15)
   }
  }else if(name==='jump'){
   thump(106,275,.17,.09)
   splash(0,1.38,.14,.14)
  }else if(name==='land'){
   thump(156,47,.24,.2)
   splash(0,.65,.25,.38)
   splash(.063,1.62,.22,.14)
   thump(630,1010,.085,.037,.098)
  }else if(name==='dead'){
   thump(129,32,.5,.31)
   splash(0,.32,.57,.49)
  }else if(name==='win'){
   for(const [i,hz] of [523,659,784].entries())thump(hz,hz,.43,.068,.085+i*.115)
  }
 }
 function mute(value,suspended){
  if(suspended)master.gain.setValueAtTime(value?0:1,ctx.currentTime)
  else ease(master.gain,value?0:1,.006)
 }
 return {weather,frame,cue,clearCues,stop(){voices.forEach(quiet)},mute}
}
