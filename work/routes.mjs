// Signed speed follows the screen X axis. Each lane has its own headway
// and first centre-line pass (seconds from retry), independent of render FPS.
function lane(type,color,velocity,period,first){
 return {
  type,color,bike:type==='scooter'||type==='courier',
  dir:Math.sign(velocity),speed:Math.abs(velocity),period,
  phase:(1.5-first/period)%1
 }
}

export const routes=[
 {
  name:'台北',street:'林森北路',lights:[0xffbe8a,0xc5efff,0xd6e3f0],
  lanes:[
   lane('scooter',0xbc2520,10,3.60,3.60*.33),
   lane('taxi',0xf7b321,8.56,3.77,3.77*.03),
   lane('car',0xcce3ee,-8.92,3.94,3.94*.19),
   lane('scooter',0x197587,-11.08,4.11,4.11*.77)
  ]
 },
 {
  name:'東京',street:'櫻雨橫丁',lights:[0xff437f,0x639aff,0xffe6df],
  lanes:[
   lane('lantern',0x121d2a,-9.8,3.62,.94),
   lane('car',0xdee8f6,-10.4,3.54,1.39),
   lane('courier',0xbc2520,12.2,3.05,.26),
   lane('car',0x39478d,10.8,3.48,.84),
   lane('lantern',0x102638,11.2,3.44,2.66)
  ]
 },
 {
  name:'曼谷',street:'金塔驟雨',lights:[0xff932c,0x4effad,0xffedad],
  lanes:[
   lane('meter',0x00875d,-11.2,3.29,.64),
   lane('scooter',0xff6914,-13.4,2.79,1.72),
   lane('courier',0x00a585,-14.6,2.72,.32),
   lane('meter',0xef186d,11.8,3.23,1.26),
   lane('scooter',0x3553d0,15.1,2.77,2.18),
   lane('meter',0x00875d,12.1,3.21,2.74)
  ]
 },
 {
  name:'紐約',street:'深夜大道',lights:[0xff614a,0x457fff,0xffeace],
  lanes:[
   lane('cab',0xffb013,12.8,3.02,.72),
   lane('car',0x313947,13.6,2.97,1.67),
   lane('cab',0xffb013,13.3,2.98,2.83),
   lane('courier',0x315670,-16.2,2.51,1.49),
   lane('car',0xdfe3ee,-14.2,2.91,1.2),
   lane('cab',0xffb013,-14.5,2.89,2.58),
   lane('cab',0xffb013,-15.1,2.87,.82)
  ]
 }
]

// Only the two kerb lanes can have a wrong-way rider. Cross in the gap
// between ordinary vehicles, doubling the headway to leave quiet passes.
export function kerbSpec(spec,index,count,level){
 if(index!==0 && index!==count-1)return null
 const period=2*spec.period
 const gap=((.5-spec.phase+1)%1+.5)*spec.period
 const arrival=index===0?gap:gap+Math.round((count*.95-gap)/spec.period)*spec.period
 return {type:'courier',color:0xff6609,bike:true,dir:-spec.dir,speed:12.5+level*.75,
  period,arrival,phase:((.5-arrival/period)%1+1)%1,kerb:index===0?1:-1}
}

// Along is positive after passing the crossing. The yaw follows the tangent
// of the exact centre path, including the turn back to the kerb.
export function cutPath(r,t){
 const turn=Math.round((t-r.arrival)/r.period)
 const along=(t-r.arrival-turn*r.period)*r.speed
 const deep=turn%3!==1
 const start=deep?5.95:5.45,end=deep?.18:.8
 const q=Math.max(0,Math.min(1,(start-Math.abs(along))/(start-end)))
 const delta=deep?2.12:1.24
 const offset=r.kerb*(2.04-delta*q*q*(3-2*q))
 const slope=r.kerb*delta*6*q*(1-q)*Math.sign(along)/(start-end)
 return {along,offset,slope,yaw:Math.atan2(-slope,r.dir)}
}

// Test the actual oriented scooter against the jumping frog. Sample in
// simulation time, then refine first contact regardless of display FPS.
export function cutCrossing(r,t,hop,windup,travel,stride){
 const centre=r.arrival+Math.round((t+hop*.5-r.arrival)/r.period)*r.period-t
 const bound=2.46/r.speed
 const start=Math.max(0,centre-bound),end=Math.min(hop,centre+bound)
 function contact(dt){
  const {along,offset,slope}=cutPath(r,t+dt)
  const dz=stride*(.5-Math.max(0,Math.min(1,(dt/hop-windup)/travel)))-offset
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
