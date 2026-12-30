import {routes,kerbSpec,cutCrossing,crossing} from './routes.mjs'
import assert from 'node:assert/strict'
for(const [level,route] of routes.entries()){
 let extra=0,total=0,maxGap=0
 for(const [i,l] of route.lanes.entries()){
  const r=kerbSpec(l,i,route.lanes.length,level)
  if(!r&&!l.followers)continue
  let hits=0,safe=0,chain=0,available=0,leaderOnly=0
  const duration=r?r.period*6:l.period*6
  for(let j=0;j<duration*100;j++){
   const t=j/100
   const normal=isFinite(crossing(l,t).hit)
   const added=r?isFinite(cutCrossing(r,t,.68,.12,.78,5).hit):l.followers.some(f=>isFinite(crossing(f,t).hit))
   if(!normal)leaderOnly++
   if(!normal&&added)hits++
   if(normal||added)chain=0
   else {chain++;available++;safe=Math.max(safe,chain)}
  }
  assert(hits>0&&safe>=36,route.name+' lane '+i)
  if(r){extra+=hits;total+=leaderOnly}
  if(!r){
   maxGap=Math.max(maxGap,safe)
   const vehicles=[l,...l.followers]
   for(let j=1;j<vehicles.length;j++){
    const a=vehicles[j-1],b=vehicles[j]
    const separation=(b.delay-(a.delay||0))*l.speed
    assert(separation>(a.bike?2.1:3.6)+(b.bike?2.1:3.6))
    assert(separation<((a.bike?2.33:3.84)+(b.bike?2.33:3.84))+l.speed*.68*.78*((a.bike?.76:1.58)+(b.bike?.76:1.58))/5)
   }
  }
 }
 console.log(route.name,'wrong-way riders block',Math.round(extra/total*100)+'% of otherwise safe starts on kerb lanes, longest pack gap',maxGap/100)
}
