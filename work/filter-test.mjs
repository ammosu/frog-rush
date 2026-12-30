import assert from 'node:assert/strict'
import {routes,filterSpec,cutPath,cutCrossing,crossing} from './routes.mjs'
for (const [level,{lanes,name}] of routes.entries()) for (const [i,l] of lanes.entries()){
 const f=filterSpec(lanes,i,level)
 if(!f)continue
 let min=99,safe=0,long=0,blocked=0
 for(let k=0;k<Math.round(f.period*400);k++){
  const t=k*.005
  const p=cutPath(f,t)
  const vehicles=[l,...l.followers||[]]
  if(vehicles.every(v=>!isFinite(crossing(v,t).hit))){
   if(isFinite(cutCrossing(f,t,.68,.12,.78,5).hit)){blocked++;safe=0}
   else{safe++;long=Math.max(long,safe)}
  }else safe=0
  for(const [index,road] of [l,lanes[i+1]].entries())for(const a of [road,...road.followers||[]]){
   const x=(((t/a.period+a.phase)%1)-.5)*a.period*a.speed
   const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw))
   const dx=Math.abs(x-p.along)-(a.bike?2.05:3.59)-2.05*c-.51*s
   const dz=Math.abs(p.offset+index*5)-(a.bike?.52:1.36)-.51*c-2.05*s
   min=Math.min(min,Math.max(dx,dz))
  }
 }
 assert(min>0&&long*.005>.41&&blocked>0,name+' lane '+i)
 console.log(name,i+1,'clearance',min.toFixed(3),'longest',long*.005,'blocked',blocked*.005)
}
