import assert from "node:assert/strict"
import {routes,passTime,kerbSpec,cutPath,cutCrossing} from "./routes.mjs"
let trials=0
for(const [city,{lanes,name}] of routes.entries()){
 const dirs=lanes.map(x=>x.dir>0?'→':'←').join('')
 assert.equal(dirs,'→'.repeat(Math.floor(lanes.length/2))+'←'.repeat(Math.ceil(lanes.length/2)))
 for(const [i,l] of lanes.entries()){
  const r=kerbSpec(l,i,lanes.length,city)
  if(i!==0&&i!==lanes.length-1){assert.equal(r,null);continue}
  assert.equal(r.dir,-l.dir)
  let clearance=Infinity
  for(let pass=0;pass<6;pass++){
   const T=passTime(r,pass)
   for(let k=-1150;k<1150;k++){
    const t=T+k/1000
    const {along,offset,slope,yaw}=cutPath(r,t)
    const dx=Math.abs(((((t/l.period+l.phase)%1+1)%1)-.5)*l.speed*l.period*l.dir-along*r.dir)
    const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
    if(dx<(l.bike?2:3.6)+2*c+.48*s)clearance=Math.min(clearance,Math.abs(offset)-(l.bike?.5:1.34)-.48*c-2*s)
    assert(Math.abs(Math.tan(yaw)+slope*r.dir)<1e-6)
   }
   for(const [side,dir] of [[0,1],[-1.35,1],[1.35,1],[0,-1],[-1.35,-1],[1.35,-1]])for(let k=-120;k<55;k+=side===0&&dir===1?1:7){
    const t=T+k/100
    let expected=Infinity
    for(let ms=0;ms<=6800;ms++){
     const dt=ms/10000,p=cutPath(r,t+dt)
     const dz=dir*(2.5-5*Math.min(1,Math.max(0,(dt/.68-.12)/.78)))-p.offset
     const x=side-p.along*r.dir
     if(Math.abs(x*Math.cos(p.yaw)-dz*Math.sin(p.yaw))<2.33&&Math.abs(x*Math.sin(p.yaw)+dz*Math.cos(p.yaw))<.76){expected=dt;break}
    }
    const {hit}=cutCrossing(r,t,.68,.12,.78,5,side,dir)
    assert(hit===expected||Math.abs(expected-hit)<.002,[name,i,k,expected,hit].join('/'))
    trials++
   }
  }
  assert(clearance>0,name+" overlap")
  console.log(name,dirs,i+1,'clearance',clearance)
 }
}
console.log(trials,'predictions checked')

