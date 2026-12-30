import {routes,randomRoute,kerbSpec,filterSpec,cutPath} from './routes.mjs'
import assert from 'node:assert/strict'
let seed=49001
const rand=()=> (seed=seed*16807%2147483647)/2147483647
const members=l=>[l,...l.followers||[]]
const r=m=>(m.bike?2.33:3.84)/m.speed+.68*.78*(m.bike?.76:1.58)/5
const gap=l=>l.period-r(l)-r(members(l).at(-1))-(members(l).at(-1).delay||0)
const wrap=x=>x-Math.floor(x)
for(const [level,base] of routes.entries()){
 let min=Infinity
 const starts=new Set()
 for(let n=0;n<1000;n++){
  const {lanes}=randomRoute(level,rand)
  starts.add(lanes[0].phase)
  assert.equal(lanes.length,base.lanes.length)
  for(const [i,l] of lanes.entries()){
   const ref=base.lanes[i],cars=members(l)
   assert.deepEqual(cars.map(m=>m.bike),members(ref).map(m=>m.bike))
   assert.equal(l.dir,ref.dir)
   assert(Math.abs(l.speed/ref.speed-1)<=.030001)
   assert(Math.abs(gap(l)-gap(ref))<1e-10)
   for(const [j,m] of cars.entries()){
    if(!j)continue
    const prev=cars[j-1],delta=m.delay-(prev.delay||0)
    assert(delta<r(prev)+r(m))
    assert(delta*m.speed>(prev.bike?2.05:3.59)+(m.bike?2.05:3.59))
   }
   const hazard=kerbSpec(l,i,lanes.length,level)||filterSpec(lanes,i,level)
   if(!hazard)continue
   const d=hazard.split?1:0
   const near=d?[l,lanes[i+1]]:[l]
   for(let turn=0;turn<(hazard.cycle||1);turn++)for(let k=-45;k<=45;k++){
    const t=hazard.arrival+turn*hazard.period+k*.02
    const p=cutPath(hazard,t),c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw))
    for(const [row,road] of near.entries())for(const v of members(road)){
     const x=(wrap(t/v.period+v.phase)-.5)*v.speed*v.period*v.dir
     const dx=Math.abs(x-p.along*hazard.dir)-(v.bike?2.05:3.59)-2.05*c-.51*s
     const dz=Math.abs(p.offset+row*5)-(v.bike?.52:1.36)-.51*c-2.05*s
     min=Math.min(min,Math.max(dx,dz))
    }
   }
  }
 }
 console.log(base.name,starts.size,'distinct starts; base windows unchanged; min clearance',min.toFixed(3))
 assert.equal(starts.size,1000)
 assert(min>0)
}
