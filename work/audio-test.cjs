const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
const js=require('esbuild').buildSync({stdin:{contents:fs.readFileSync(path.join(__dirname,'road-audio.js'),'utf8')+'\nwindow.mixTest=makeMix',resolveDir:__dirname},loader:{'.wav':'binary'},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage()
  await p.addScriptTag({content:js})
  const result=await p.evaluate(async()=>{
   const rate=24000,duration=15,ctx=new OfflineAudioContext(2,rate*duration,rate)
   const mix=mixTest(ctx)
   const actor=(bike,speed,dir,z)=>({bike,speed,dir,z,period:4,axle:bike?1:2,root:{visible:true,position:{x:0},rotation:{y:dir>0?0:Math.PI}}})
   const lanes=[actor(false,12,1,-2.5),actor(true,13,-1,-7.5)]
   const rider=lanes[0].rogue=actor(true,24,-1,-3.6)
   rider.fast=true
   mix.weather(0)
   const events={15:['jump'],31:['land'],50:['honk',-.6,'traffic'],80:['jump'],96:['land'],115:['horn',.6,'traffic'],140:['brake'],162:['dead'],210:['win',0,'shop'],275:['win',0,'street']}
   const waits=[]
   for(let i=1;i<370;i++){
    waits.push(ctx.suspend(i/25).then(()=>{
     const time=i/25
     if(i<162){
      lanes[0].root.position.x=12*(time-2.4)
      lanes[1].root.position.x=-13*(time-1)
      rider.root.position.x=-24*(time-4.1)
      mix.frame(lanes,0,0,0)
     }else if(i===162)mix.stop()
     if(events[i])mix.cue(...events[i])
     if(i===195)mix.clearCues()
     if(i===350)mix.mute(true,false)
     ctx.resume()
    }))
   }
   const audio=await ctx.startRendering()
   await Promise.all(waits)
   let peak=0,quiet=0
   const samples=new Int16Array(audio.length*2),rms=[]
   for(let c=0;c<2;c++){
    let power=0
    for(const [i,v] of audio.getChannelData(c).entries()){
     samples[2*i+c]=v*32767
     peak=Math.max(peak,Math.abs(v))
     if(i>14.5*rate)quiet=Math.max(quiet,Math.abs(v))
     power+=v*v
    }
    rms.push(Math.sqrt(power/audio.length))
   }
   let encoded=''
   const bytes=new Uint8Array(samples.buffer)
   for(let j=0;j<bytes.length;j+=24000)encoded+=btoa(String.fromCharCode(...bytes.subarray(j,j+24000)))
   return {peak,quiet,rms,encoded}
  })
  const {encoded,...stats}=result
  console.log(stats)
  if(process.argv.includes('--listen'))fs.writeFileSync(path.join(__dirname,'audition.pcm'),Buffer.from(encoded,'base64'))
  assert(stats.peak<.99&&stats.quiet<1e-5&&stats.rms.every(v=>v>.01&&v<.13))
 }finally{await b.close()}
})()
