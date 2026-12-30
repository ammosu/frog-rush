const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1100,height:650}})
p.on('pageerror',e=>console.error(e));p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
await p.addInitScript(()=>{let callbacks=[],t;window.requestAnimationFrame=f=>callbacks.push(f);window.tick=(n)=>{if(!t)t=performance.now();for(let j=0;j<n;j++){let a=callbacks;callbacks=[];t+=40;for(let f of a)f(t)}}})
await p.goto(pathToFileURL(path.resolve(__dirname,'../outputs/FrogRush.html')).href)
const tick=n=>p.evaluate(n=>tick(n),n),shot=async name=>{await p.screenshot({path:path.join(__dirname,name+'.jpg'),quality:85})}

await tick(1);await p.locator('#pause').click();await p.locator('#chooser button').nth(5).click();await tick(1);await p.mouse.click(500,400);await tick(18)
await p.evaluate(()=>{for(let i=0;i<140;i++){const e=document.querySelector('#warning.danger:not([hidden])');if(e&&e.innerText.includes('切出'))return;tick(1)}throw Error('missing turn')});await shot("reverse")
console.log(await p.locator('body').innerText())
await p.mouse.click(500,400);await tick(20)
console.log(await p.locator('body').innerText())
if(!(await p.locator('#impactLane').innerText()).includes('逆向'))throw Error('reverse collision missing')
}finally{await b.close()}
})()
