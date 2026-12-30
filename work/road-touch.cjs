const {chromium}=require('playwright')
const {pathToFileURL}=require('url'),path=require('path')
const assert=require('node:assert/strict')
;(async()=>{
 const {routes}=await import("./routes.mjs")
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,offline:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network access')})
  await p.addInitScript(()=>{
   let t,queue=[]
   window.requestAnimationFrame=fn=>queue.push(fn)
   window.advance=n=>{
    t??=performance.now()
    for(let i=0;i<n;i++){
     const a=queue;queue=[];t+=1000/60
     for(const f of a)f(t)
    }
   }
  })
  await p.goto(pathToFileURL(path.resolve(__dirname,'../outputs/FrogRush.html')).href)
  const tick=n=>p.evaluate(n=>advance(n),n)
  async function tap(button){
   const rect=await p.locator(button).boundingBox()
   assert(rect,button)
   await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
  }
  const frame=async suffix=>p.screenshot({path:path.join(__dirname,'touch-'+suffix+'.jpg'),scale:'css',quality:92})
  const jumps=()=>p.locator('#meter .on').count()
  await p.evaluate(()=>{for(let i=0;i<220;i++){advance(1);if(document.querySelector('#warning.danger:not([hidden])'))return}throw Error('missing sidewalk hazard')})
  await frame('sidewalk')
  await p.touchscreen.tap(195,500)
  await tick(44)
  assert.equal(await p.locator('h2').innerText(),'撞上了！')
  await tap('#action')
  for(let level=0;level<routes.length;level++){
   if(await p.locator('#jumpHints').evaluate(e=>e.hidden)!==(level>=4))throw Error('wrong hint mode')
   await tick(1)
   for(let lane=0;lane<=routes[level].lanes.length;lane++){
    // Read internal timing even when the entire hint container is hidden.
    for(let wait=0;await p.locator('#warning').evaluate(e=>!e.hidden);wait++){
     assert(wait<115,'no safe signal '+level+'/'+lane)
     await tick(5)
    }
    if(lane===0&&level===routes.length-1)await frame('kh')
    await p.touchscreen.tap(195,500)
    await tick(15)
    if(!lane){
     await tap('#pause')
     assert.equal(await p.locator('h2').innerText(),'暫停・選關')
     if(level===0)await frame("chooser")
     await tick(48)
     assert.equal(await jumps(),0)
     await tap('#action')
     if(level===0)await frame('midair')
    }
    await p.touchscreen.tap(195,500)
    await tick(28)
    assert.equal(await jumps(),lane+1)
   }
   assert.equal(await p.locator('h2').innerText(),level===routes.length-1?'全程通關':'安全抵達')
   if(level===routes.length-1)await frame('complete')
   await tap('#action')
  }
  await tick(1)
  assert.equal(await jumps(),0)
  assert.match(await p.locator('#place').innerText(),/台北/)
  assert.deepEqual(errors.slice(0,3),[])
  console.log('Touch 390x844 @2x, offline 60 Hz steps: collision, retry, 51 jumps, 8 midair pauses, repeated taps, all cities, return passed')
 }finally{await b.close()}
})()
