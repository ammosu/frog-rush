import {routes,randomRoute,kerbSpec,filterSpec,cutCrossing,crossing} from './routes.mjs'
import assert from 'node:assert/strict'
let seed=732
const rand=()=> (seed=seed*16807%2147483647)/2147483647
for(let level=4;level<8;level++){
 let total=0,blocked=0,maxWait=0,worst=0
 for(let run=0;run<8;run++){
  const {lanes}=randomRoute(level,rand)
  for(const [i,l] of lanes.entries()){
   const r=kerbSpec(l,i,lanes.length,level)||filterSpec(lanes,i,level)
   if(!r)continue
   const members=[l,...l.followers||[]]
   let streak=0,last=0,longest=0
   for(let k=0;k<=Math.ceil(l.period*6*100);k++){
    const t=k*.01
    const free=members.every(v=>!isFinite(crossing(v,t).hit))
    const hit=free&&isFinite(cutCrossing(r,t,.68,.12,.78,5).hit)
    if(free)total++
    if(hit)blocked++
    streak=free&&!hit?streak+1:0
    longest=Math.max(longest,streak)
    if(streak>=22)last=k
    if(k-last>maxWait){maxWait=k-last;worst=i+1}
   }
   assert(longest>=[62,54,46,38][level-4])
  }
 }
 assert(maxWait<=500,'too long between openings')
 assert(blocked/total>(level>=6?.4:.25),'too few gaps contested')
 console.log(routes[level].name,blocked/total,'max wait for .22s',maxWait*.01,worst)
}
