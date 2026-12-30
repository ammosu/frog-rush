const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
   let q=[],t
   window.requestAnimationFrame=f=>q.push(f)
   window.advance=n=>{t??=performance.now();while(n--){const a=q;q=[];t+=40;a.forEach(f=>f(t))}}
  })
  const url=process.argv[2]==='live'?'https://ammosu.github.io/frog-rush/?v=1.9.0':pathToFileURL(path.resolve(__dirname,'../outputs/FrogRush.html')).href
  await p.goto(url)
  const tick=n=>p.evaluate(n=>advance(n),n)
  const shot=name=>p.screenshot({path:path.join(__dirname,name+'.jpg'),quality:90})
  const steps=async n=>assert.equal(await p.locator('#meter .on').count(),n)
  const session=await p.context().newCDPSession(p)
  async function swipe(dx,dy){
   const event=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
   await event('touchStart',193,540)
   await event('touchMove',193+dx,540+dy)
   await event('touchEnd')
  }
  await tick(1);await shot('four-start')
  await swipe(0,80);await tick(1);assert(await p.locator('#prompt').isVisible())
  await swipe(-85,0);await tick(8);await shot('four-hop')
  assert(await p.locator('#prompt').isHidden())
  await tick(10);await steps(0);await shot('four-left')
  await p.keyboard.press('ArrowLeft');await tick(1);assert(await p.locator('#prompt').isVisible())
  await swipe(85,0);await tick(18);await steps(0)
  await p.keyboard.press('ArrowRight');await tick(18);await steps(0)
  await p.keyboard.press('ArrowLeft');await tick(18);await steps(0)
  await tick(22)
  await swipe(0,-90);await tick(18);await steps(1)
  assert(await p.locator('#rear').isVisible())
  await p.keyboard.press('ArrowRight');await tick(18);await steps(1);await shot('four-rear')
  await swipe(0,95);await tick(18);await steps(0)
  assert(await p.locator('#rear').isHidden())
  await p.keyboard.press('ArrowUp');await tick(18);await steps(1)
  await p.keyboard.press('ArrowDown');await tick(18);await steps(0)
  await p.touchscreen.tap(190,560);await tick(18);await steps(1)
  await p.setViewportSize({width:1100,height:650});await tick(1);await shot('four-wide')
  // Set only this retry's random values near the midpoint to bring the
  // sidewalk rider to the crossing at about 2.14 s, as we jump back.
  await p.locator('#pause').click()
  await p.evaluate(()=>{
   const rand=Math.random
   Math.random=()=>.49+.02*rand()
   try{document.querySelector('#chooser button').click()}finally{Math.random=rand}
  })
  await tick(1);await p.keyboard.press('ArrowUp');await tick(44);await steps(1)
  await shot('four-back-traffic')
  await p.keyboard.press('ArrowDown');await tick(18)
  assert.match(await p.locator('h2').innerText(),/撞上/)
  assert.match(await p.locator('#impactLane').innerText(),/人行道/)
  assert.deepEqual(errors,[])
  console.log('Touch swipes, arrows, side boundaries, backtracking, rear view, tap passed')
 }finally{await b.close()}
})()
