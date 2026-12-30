const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{
const {routes}=await import('./routes.mjs')
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1100,height:650},offline:true})
const errors=[]
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network request')})
await p.addInitScript(()=>{let callbacks=[],t;window.requestAnimationFrame=f=>callbacks.push(f);window.tick=(n)=>{if(!t)t=performance.now();for(let j=0;j<n;j++){let a=callbacks;callbacks=[];t+=40;for(let f of a)f(t)}}})
await p.goto(pathToFileURL(path.resolve(__dirname,'../outputs/FrogRush.html')).href)
const tick=n=>p.evaluate(n=>tick(n),n),shot=async name=>{await p.screenshot({path:path.join(__dirname,name+'.jpg'),quality:85})}

await tick(22);await shot('walk-preview')
if(!(await p.locator('#warning').innerText()).includes('機車'))throw Error('no sidewalk warning')
await p.mouse.click(550,440);await tick(18)
if(!(await p.locator('#impactLane').innerText()).includes('人行道'))throw Error('sidewalk impact missing')
if(!(await p.locator('body').innerText()).includes('撞上'))throw Error('expected collision')
await p.locator('#action').evaluate(e=>e.click())
for(let level=0;level<routes.length;level++){
 await tick(1);await p.mouse.click(550,440);await tick(18)
 if(!(await p.locator('#scope').innerText()).includes('第 1 車道'))throw Error('missed kerb')

 for(let j=0;j<routes[level].lanes.length;j++){
 for(let w=0;await p.locator('#warning').isVisible();w++){if(w>80)throw Error('no gap');await tick(1)}
 await p.mouse.click(550,440);await tick(18)
 if((await p.locator('body').innerText()).includes('撞上'))throw Error('unexpected collision: '+level+' '+j)
 if(await p.locator('#meter .on').count()!==j+2)throw Error('missed jump')
 if(j===0)await shot('city'+level)
 }
 console.log(await p.locator('body').innerText())
 if(await p.locator('#panel').isHidden())throw Error('not completed')
 await p.locator('#action').evaluate(e=>e.click())
}
await tick(2)
await p.locator('#pause').click()
await shot('picker')
await p.locator('#chooser button').last().click()
await tick(2)
if(!(await p.locator('#place').innerText()).includes('高雄'))throw Error('picker failed')
if(errors.length)throw Error(errors.slice(0,3).join('\n'))
}finally{await b.close()}
})()
