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

await tick(22);await p.mouse.click(550,440);await tick(18)
if(!(await p.locator('body').innerText()).includes('撞上'))throw Error('expected collision')
await p.locator('#action').evaluate(e=>e.click())
for(let level=0;level<4;level++){
 let time=0
 for(let j=0;j<4+level;j++){
 const {period,phase}=routes[level].lanes[j]
 let wait=0
 while(Math.abs(((time+wait*.04+.34)/period+phase)%1-.5)*period<.84){
  if(++wait>100)throw Error('No crossing gap')
 }
 if(wait)await tick(wait)
 await p.mouse.click(550,440);await tick(18);time+=(wait+18)*.04
 if((await p.locator('body').innerText()).includes('撞上'))throw Error('unexpected collision: '+level+' '+j)
 if(await p.locator('#meter .on').count()!==j+1)throw Error('missed jump')
 if(j===0)await shot('city'+level)
 }
 console.log(await p.locator('body').innerText())
 if(await p.locator('#panel').isHidden())throw Error('not completed')
 await p.locator('#action').evaluate(e=>e.click())
}
if(errors.length)throw Error(errors.slice(0,3).join('\n'))
}finally{await b.close()}
})()
