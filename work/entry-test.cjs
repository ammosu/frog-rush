const {chromium}=require('playwright'),http=require('node:http'),fs=require('fs'),assert=require('node:assert/strict')
const live=process.argv.includes('live')
process.chdir(__dirname+'/../docs')
;(async()=>{
 let id=fs.readFileSync('latest.js','utf8').split('"')[1]
 const server=http.createServer((req,res)=>{
  const file=req.url.split('?')[0].slice(1)||'index.html'
  if(!['index.html','play.js','latest.js'].includes(file)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',file.endsWith('js')?'application/javascript':'text/html')
  res.setHeader('Cache-Control','public,max-age=600')
  res.end(file==='latest.js'?'boot("'+id+'")':fs.readFileSync(file))
 })
 if(!live)await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const base=live?'https://ammosu.github.io/frog-rush/':'http://127.0.0.1:'+server.address().port+'/'
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.addInitScript(()=>{
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(to,...args){
    if(to===this.context.destination){
     window.meter=this.context.createAnalyser()
     connect.call(this,meter)
    }
    return connect.call(this,to,...args)
   }
   window.audible=()=>{
    if(!window.meter)return false
    const a=new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(a)
    return a.some(v=>Math.abs(v)>.001)
   }
  })
  for(const suffix of ['', '?v=1.9.0','']){
   if(!live&&!suffix)id+='a'
   await p.goto(base+suffix,{timeout:60000})
   assert.equal(p.url(),base)
   assert.equal(await p.locator('html').getAttribute('data-build'),id)
   assert.match(await p.locator('#place').innerText(),/台北/)
   await p.touchscreen.tap(190,480)
   await p.waitForFunction(()=>audible(),null,{timeout:4000})
   await p.locator('#sound').click()
   await p.waitForFunction(()=>!audible(),null,{timeout:4000})
   console.log('clean URL, expected build, touch playback and mute passed')
  }
  assert.deepEqual(errors,[])
 }finally{await b.close();if(!live)server.close()}
})()
