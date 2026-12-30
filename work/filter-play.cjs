const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:1100,height:650}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{let cb=[],t;window.requestAnimationFrame=f=>cb.push(f);window.tick=n=>{t??=performance.now();while(n--){const a=cb;cb=[];t+=40;a.forEach(f=>f(t))}}})
 await p.goto(process.argv[2]==='live'?'https://ammosu.github.io/frog-rush/?v=1.8.0':pathToFileURL(path.resolve(__dirname,'../outputs/FrogRush.html')).href)
 const tick=n=>p.evaluate(n=>tick(n),n)
 const shot=name=>p.screenshot({path:path.join(__dirname,name+'.jpg'),quality:91})
 const hop=async()=>{await p.mouse.click(480,430);await tick(18)}
 await tick(1)
 await p.locator('#pause').click()
 await p.locator('#chooser button').last().click()
 let last=''
 for(let n=0;n<2;n++){
  await tick(1);await hop()
  await p.evaluate(()=>{for(let i=0;i<90;i++){if(document.querySelector('#warning').hidden)return;tick(1)}throw Error('no gap')})
  await hop()
  assert.equal(await p.locator('#meter .on').count(),2)
  await shot('filtering')
  await p.evaluate(()=>{for(let i=0;i<145;i++){const el=document.querySelector('#warning.danger:not([hidden])');if(el?.innerText.includes('鑽縫'))return;tick(1)}throw Error('no split')})
  assert.equal(await p.locator('#warning').isVisible(),false)
  assert.doesNotMatch(await p.locator('#scope').innerText(),/鑽縫/)
  await shot('filter-entry')
  await hop()
  assert.match(await p.locator('#impactLane').innerText(),/超速機車鑽縫/)
  const quote=await p.locator('#excuse').innerText()
  assert(quote&&quote!==last)
  console.log(quote)
  last=quote
  await shot('filter-dead')
  if(!n)await p.locator('#action').click()
 }
 for(const [width,height] of [[390,844],[667,320]]){
  await p.setViewportSize({width,height})
  await shot('filter-dead-'+width)
  const box=await p.locator('#action').boundingBox()
  assert(box.y+box.height<=height)
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
})()
