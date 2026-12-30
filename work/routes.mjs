// Signed speed follows the screen X axis. Each lane has its own headway
// and first centre-line pass (seconds from retry), independent of render FPS.
function lane(type,color,velocity,period,first){
 return {
  type,color,bike:type==='scooter'||type==='courier',
  dir:Math.sign(velocity),speed:Math.abs(velocity),period,
  phase:(1.5-first/period)%1
 }
}

// Each line describes a different road from the near to the far kerb.
// S scooter, D delivery, C car, T taxi. Speeds are world units per second.
const stages=[
 ['台北','林森北路','taipei',0,[0xffbe8a,0xc5efff,0xd6e3f0],'STCS',9.0,3.95,[1.188,.11,.75,3.17]],
 ['新北','淡水老街','town',1,[0xffc990,0xc6e2fe,0xffe3cc],'SCSD',9.7,3.68,[1.65,2.55,.46,1.12]],
 ['花蓮','濱海公路','coast',3,[0xc7e4ff,0x91ddf4,0xdce5ff],'DCCS',10.9,3.32,[.68,1.2,2.18,1.78]],
 ['台南','廟埕燈雨','town',0,[0xff763c,0xffbf72,0xffe9da],'SDTCS',11.3,3.08,[1.4,.57,2.18,1.36,.31]],
 ['台中','綠園商圈','town',0,[0xffbe81,0x8ae6ff,0xffedd4],'STCDD',12.4,2.78,[1.06,.5,1.76,2.2,1.22]],
 ['基隆','漁港驟雨','coast',2,[0x77ffd5,0x85b9ff,0xddefff],'DCSTCD',13.1,2.57,[.62,1.78,.48,2.12,.96,1.5]],
 ['嘉義','夜市路口','market',2,[0xff6d3b,0x65f1ff,0xffd5a5],'SDTDSCD',14.3,2.34,[1.62,.29,1.14,1.98,.56,1.46,.86]],
 ['高雄','輕軌大道','coast',3,[0xffbb6f,0x91cfff,0xfff5de],'DCTSDTCD',15.6,2.12,[.35,1.07,1.69,.84,1.41,.53,1.78,.91]]
]
const panels=[
 [2,485,939,941],[2,399,536,1619],[2,375,536,1619],[1082,1436,1616,1619],
 [542,888,1076,1619],[542,870,1076,1619],[2,469,939,941],[1082,1439,1616,1619]
]
const paint=[0xbc2520,0x23877c,0x3a5070,0xe9e6dc,0x978b85,0xc3d8e2,0x324048]
export const routes=stages.map(([name,street,art,weather,lights,line,speed,gap,phases],index)=>({
 name,street,art,weather,lights,panel:panels[index],difficulty:['入門','進階','困難','挑戰'][Math.floor(index/2)],
 lanes:[...line].map((code,j)=>{
  const type={S:'scooter',D:'courier',T:'taxi',C:'car'}[code]
  const color=code==='T'?0xf7b321:code==='D'?0xe85c25:paint[(index*3+j*2)%paint.length]
  const velocity=speed+({S:1,D:1.8,T:-.6,C:0}[code])+.13*(j%3)
  const period=gap+[.06,-.1,.13,-.05,.09,-.12,.02,.11][j]
  const signed=j<Math.floor(line.length/2)?velocity:-velocity
  const edge=j===0||j===line.length-1
  const first=index>=4&&j===0?(1.13-period*.5+period)%period:phases[j]
  const lead=lane(type,color,signed,period,first)
  if(edge||index<2||(index===2&&j!==1))return lead
  // Block the short spaces inside each group. Reserve one genuine opening
  // per group, measured in seconds of safe takeoff time.
  const count=index>=6||(index>=4&&j%2===0)?3:2
  const members=[lead]
  for(let n=1;n<count;n++){
   const prev=members[n-1]
   const next=prev.bike?'car':((j+n)%2?'courier':'scooter')
   const tint=next==='courier'?0xe85c25:paint[(index+j+n+2)%paint.length]
   members.push(lane(next,tint,signed,period,0))
  }
  const radius=m=>(m.bike?2.33:3.84)/velocity+.68*.78*(m.bike?.76:1.58)/5
  let delay=0
  for(let n=1;n<count;n++){
   const a=members[n-1],b=members[n]
   delay+=radius(a)+radius(b)-(.09+.025*((index+j+n)%3))
   b.delay=delay
  }
  const window=[0,0,1.12,.94,.79,.68,.55,.44][index]+.035*(j%3)
  const cycle=delay+radius(lead)+radius(members[count-1])+window
  for(const m of members){
   m.period=cycle
   m.phase=((.5-(first+(m.delay||0))/cycle)%1+1)%1
  }
  lead.followers=members.slice(1)
  return lead
 })
}))

// A run is sampled once. Shift each stream independently, preserving
// the length of its opening measured in takeoff seconds, not metres.
const wrap=x=>x-Math.floor(x)
const radius=v=>(v.bike?2.33:3.84)/v.speed+.68*.78*(v.bike?.76:1.58)/5
export function randomRoute(level,rand=Math.random){
 const original=routes[level]
 const lanes=original.lanes.map(lead=>{
  const base=[lead,...lead.followers||[]]
  const members=base.map(({followers,...v})=>({...v}))
  const speed=lead.speed*(.97+.06*rand())
  const phase=rand()
  const variation=(rand()-.5)*.05
  let delay=0
  for(const [n,m] of members.entries()){
   m.speed=speed
   m.type=m.bike?(rand()<.45?'courier':'scooter'):(rand()<.35?'taxi':'car')
   m.color=m.type==='taxi'?0xf7b321:m.type==='courier'?0xe85c25:paint[Math.floor(rand()*paint.length)]
   if(n){
    const delta=k=>radius(members[k])-radius(base[k])
    // Equal and opposite shifts inside a three-vehicle pack.
    const shift=members.length===3?(n===1?1:-1)*variation:0
    delay+=base[n].delay-(base[n-1].delay||0)+delta(n-1)+delta(n)+shift
    m.delay=delay
   }
  }
  const window=lead.period-(base.at(-1).delay||0)-radius(lead)-radius(base.at(-1))
  const period=delay+radius(members[0])+radius(members.at(-1))+window
  for(const m of members){
   m.period=period
   m.phase=wrap(phase-(m.delay||0)/period)
  }
  const v=members[0]
  if(members.length>1)v.followers=members.slice(1)
  v.alternate=Math.floor(rand()*2)
  v.turnOffset=Math.floor(rand()*6)
  return v
 })
 return {...original,lanes}
}

// Only the two kerb lanes can have a wrong-way rider. Cross in the gap
// between ordinary vehicles. Hard stages occupy every gap.
export function kerbSpec(spec,index,count,level){
 if(index!==0 && index!==count-1)return null
 const period=(level>=4?1:2)*spec.period
 const gap=((.5-spec.phase+1)%1+.5+(level<4?spec.alternate||0:0))*spec.period
 const arrival=index===0?gap:gap+Math.round((count*.95-gap)/spec.period)*spec.period
 return {type:'courier',color:0xff6609,bike:true,dir:-spec.dir,speed:12.5+level*.7,
  period,arrival,uturn:level>=4&&(index!==0||level>=6),turnOffset:spec.turnOffset||0,jitter:level>=4?.13:level>=2?.08:0,phase:((.5-arrival/period)%1+1)%1,kerb:index===0?1:-1}
}

// Along is positive after passing the crossing. The yaw follows the tangent
// of the exact centre path, including the turn back to the kerb.
// The rider follows the divider between two parallel streams and merges
// into the space behind the last vehicle in a group.
export function filterSpec(lanes,i,level){
 const lead=lanes[i],next=lanes[i+1]
 if(i===0||!next||lead.dir!==next.dir)return null
 const mid=Math.floor(lanes.length/2)
 if(level<4&&i!==mid&&i!==1)return null
 if(level>=4){
  // Catch the tail of the pack. Always leave a clear cycle after a burst.
  const tail=lead.followers.at(-1)
  const first=wrap(.5-lead.phase)*lead.period
  const gap=lead.period-tail.delay-radius(lead)-radius(tail)
  const cycle=level>=6?3:2
  const arrival=first+tail.delay+radius(tail)+.122+gap*(.29+.02*((lead.turnOffset||0)%3))
  const speed=Math.min(lead.speed*1.61,Math.max(lead.speed,next.speed)*(1.43+.065*(level-4)))
  return {split:true,fast:true,type:'scooter',bike:true,color:0x1674ff,dir:lead.dir,
   speed,period:lead.period,arrival,cycle,skip:(lead.turnOffset||0)%cycle,
   phase:wrap(.5-arrival/lead.period)}
 }
 const tail=lead.followers?.at(-1)||lead
 const first=((.5-lead.phase+1)%1)*lead.period
 const spacing=(tail.bike?6.3:8.25)/lead.speed
 const arrival=first+(tail.delay||0)+spacing+(lead.alternate??(level<2?1:0))*lead.period
 const period=lead.period*2
 return {split:true,type:'scooter',bike:true,color:0x1674ff,dir:lead.dir,
  speed:lead.speed*Math.max(1,routes[level].lanes[i+1].speed/routes[level].lanes[i].speed)*1.27,period,arrival,phase:((.5-arrival/period)%1+1)%1}
}
function secondRider(r,turn){
 return r.fast&&r.cycle===3&&(turn-r.skip+1)%3===0
}
export function passTime(r,turn){
 // The second rider in a burst follows the tail more closely.
 const early=secondRider(r,turn)?.09:0
 return r.arrival+r.period*turn-early+(r.jitter||0)*[0,1,-.85,.38,-1,.7][(((turn+(r.turnOffset||0))%6)+6)%6]
}
// Pause across the stripes, then accelerate back along the kerb.
function hairpin(r,dt){
 const radius=1.3, arc=.43, pause=.085
 const u=Math.max(0,Math.abs(dt)-pause)
 const angle=Math.sign(dt)*Math.min(1,u/arc)*Math.PI/2
 const v=radius*Math.PI/(2*arc)
 const run=Math.max(0,u-arc)
 const ramp=.32, a=Math.min(run,ramp)
 const speed=v+(r.speed-v)*a/ramp
 const distance=v*a+.5*(speed-v)*a+r.speed*(run-a)
 const along=radius*(Math.cos(angle)-1)-distance
 const offset=-r.kerb*radius*Math.sin(angle)
 const yaw=Math.atan2(r.kerb*Math.cos(angle),-r.dir*Math.sin(angle))
 return {uturn:true,along,offset,yaw,slope:-Math.tan(yaw)*r.dir,
  velocity:u===0?0:speed,travel:radius*angle+Math.sign(dt)*distance}
}
function skipped(r,turn){
 return r.fast&&((turn%r.cycle)+r.cycle)%r.cycle===r.skip
}
export function cutPath(r,t){
 const turn=Math.round((t-r.arrival)/r.period)
 // Allow the slower turning rider more screen time on both approaches.
 if(r.uturn){
  const candidate=(turn+r.turnOffset)%2===0?turn:turn+Math.sign(t-r.arrival-turn*r.period)
  const elapsed=t-passTime(r,candidate)
  if((candidate+r.turnOffset)%2===0&&Math.abs(elapsed)<r.period*.5+.30)return hairpin(r,elapsed)
 }
 const dt=t-passTime(r,turn)
 const along=dt*r.speed
 if(skipped(r,turn))return {absent:true,along:1e3,offset:0,yaw:0,bank:0}
 if(r.split){
  // The frog rests on the divider. Merge before reaching it, then
  // return to the seam only once both wheels have cleared the crossing.
  const q=Math.max(0,Math.min(1,(10-Math.abs(along))/7.4))
  const depth=secondRider(r,turn)?.82:1.33
  const offset=-2.48+depth*q*q*(3-2*q)
  const slope=-Math.sign(along)*depth*6*q*(1-q)/7.4
  const bank=.105*Math.sin(2*Math.PI*q)
  return {along,offset,slope,bank,yaw:Math.atan2(-slope,r.dir)}
 }
 const deep=(((turn+(r.turnOffset||0))%3)+3)%3!==1
 const start=deep?5.95:5.45,end=deep?.18:.8
 const q=Math.max(0,Math.min(1,(start-Math.abs(along))/(start-end)))
 const delta=deep?2.12:1.24
 const offset=r.kerb*(2.04-delta*q*q*(3-2*q))
 const slope=r.kerb*delta*6*q*(1-q)*Math.sign(along)/(start-end)
 return {along,offset,slope,yaw:Math.atan2(-slope,r.dir)}
}

// Next overlap of this vehicle with the frog's path, including its rear.
export function crossing(l,time,hopSeconds=.68,windup=.12,travel=.78,stride=5,x=0){
 const middle=hopSeconds*(windup+travel*.5)
 const reach=hopSeconds*travel*(l.bike?.76:1.58)/stride
 const halfPass=(l.bike?2.33:3.84)/l.speed
 const center=middle+(.5-wrap((time+middle-x*l.dir/l.speed)/l.period+l.phase))*l.period
 const enter=Math.max(middle-reach,center-halfPass)
 const leave=Math.min(middle+reach,center+halfPass)
 const untilRisk=center-halfPass-(middle+reach)
 return {hit:enter<leave?enter:Infinity,untilRisk:untilRisk<=0?untilRisk+l.period:untilRisk}
}
// Test the actual oriented scooter against the jumping frog. Sample in
// simulation time, then refine first contact regardless of display FPS.
export function cutCrossing(r,t,hop,windup,travel,stride,x=0,direction=1){
 const turn=Math.round((t+hop*.5-r.arrival)/r.period)
 const centre=passTime(r,turn)-t
 if(skipped(r,turn))return {hit:Infinity,untilRisk:Infinity}
 const turning=r.uturn&&(turn+r.turnOffset)%2===0
 const bound=turning?.84:(2.46+Math.abs(x))/r.speed
 const start=Math.max(0,centre-bound),end=Math.min(hop,centre+bound)
 function contact(dt){
  const path=cutPath(r,t+dt)
  const {offset,slope,yaw,uturn}=path
  const along=path.along-x*r.dir
  const dz=direction*stride*(.5-Math.max(0,Math.min(1,(dt/hop-windup)/travel)))-offset
  if(uturn){
   const x=-along*r.dir,c=Math.cos(yaw),s=Math.sin(yaw)
   return Math.abs(x*c-dz*s)<=2.33&&Math.abs(x*s+dz*c)<=.76
  }
  const scale=Math.hypot(1,slope)
  return Math.abs(-along+dz*slope)<=2.33*scale && Math.abs(dz+along*slope)<=.76*scale
 }
 const samples=Math.ceil((end-start)*4000)||1
 for(let k=0;k<=samples&&start<=end;k++){
  let hi=start+(end-start)*k/samples
  if(!contact(hi))continue
  let lo=Math.max(start,hi-(end-start)/samples)
  for(let n=0;n<10;n++){
   const mid=(hi+lo)/2
   if(contact(mid))hi=mid
   else lo=mid
  }
  return {hit:hi,untilRisk:0}
 }
 // Conservative preview before a potential overlap. Only contact can kill.
 const lead=centre-bound-hop*(windup+travel*.72)
 return {hit:Infinity,untilRisk:centre>hop*.5?Math.max(.001,lead):Infinity}
}
