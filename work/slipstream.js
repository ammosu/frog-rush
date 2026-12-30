import * as T from 'three'

// The top tile is a contact shadow, the bottom tile is the local street litter.
function artwork(city){
 const cv=document.createElement('canvas')
 cv.width=128;cv.height=256
 const g=cv.getContext('2d')
 const shade=g.createRadialGradient(64,64,0,64,64,60)
 shade.addColorStop(0,'#020611ef');shade.addColorStop(1,'#02061100')
 g.fillStyle=shade;g.fillRect(0,0,128,128)
 g.translate(0,128)
 function ink(path,color){
  g.fillStyle=color
  g.fill(new Path2D(path))
 }
 if(city===1){
  const pink=g.createLinearGradient(16,64,116,64)
  pink.addColorStop(0,'#ff608b');pink.addColorStop(.65,'#ffccd9');pink.addColorStop(1,'#fff6f9')
  ink('M9 64 Q52 6 97 23 Q117 29 118 54 L98 65 L118 74 Q110 119 62 100 Q29 87 9 64',pink)
  ink('M9 64 Q45 51 93 65 Q48 62 25 72Z','#ad2b544f')
 }else if(city===2){
  const green=g.createLinearGradient(0,30,0,93)
  green.addColorStop(0,'#dbbb35');green.addColorStop(.5,'#a9ba40')
  green.addColorStop(.51,'#476536');green.addColorStop(1,'#859d42')
  ink('M16 65 Q36 12 121 60 Q66 112 16 65',green)
  ink('M4 70 Q52 59 119 60 Q43 64 4 73','#f6d78a')
  for(let i=0;i<6;i++){
   g.save();g.translate(23+10*i,64-i*.4)
   ink('M0 0 Q8 -12 22 -17 L1 0 Q8 10 22 18Z','#fff9b78f')
   g.restore()
  }
 }else{
  // Torn transfer slip with a clipped corner, fare stripe and punch hole.
  ink('M7 32 L108 32 L121 45 V94 L10 96 L7 88 L11 84 L7 79Z','#eadbb8')
  g.fillStyle='#d16a26';g.fillRect(10,36,99,10)
  g.fillStyle='#213548';g.fillRect(12,50,59,6);g.fillRect(14,83,89,8)
  for(let i=0;i<20;i++)g.fillRect(15+3*i,62,i%3?1:2,15)
  ink('M94 48 L119 48 L119 79 L109 71Z','#b6a991')
  g.globalCompositeOperation='destination-out'
  g.beginPath();g.arc(90,62,7,0,2*Math.PI);g.fill()
 }
 const map=new T.CanvasTexture(cv)
 map.colorSpace=T.SRGBColorSpace
 return map
}

// Sample the wake from game time. At the end of a headway each piece has
// settled at its neighbour's position, size and angle. No particle history
// needs to survive a retry, pause, resize or frame-rate change.
export function slipstream(scene,city,lanes){
 if(!city)return
 const {sin,cos,PI}=Math
 const {smoothstep,lerp}=T.MathUtils
 let seed=113+city
 const unit=()=>(seed=seed*16807%2147483647)/2147483647
 const pieces=[]
 for(const lane of lanes){
  const tracks=city===1?5:city===2?2:1
  for(let i=0;i<tracks;i++){
   const gap=[0,1.32,2.2,3.38][city]*(lane.bike?.82:1)
   const offset=unit()*gap
   let prev
   for(let k=-Math.ceil(8/gap);k<=Math.ceil(8/gap);k++){
    const slot={
     x:offset+gap*(k+unit()*.26),z:lane.z+1.59+unit()*.53,
     turn:unit()*2*PI,size:[0,.139,.332,.348][city]*(.83+.34*unit())
    }
    if(prev)pieces.push({lane,a:prev,b:slot,delay:unit()*.065,
     lift:(.69+.57*unit())*(lane.bike?.71:1)*[0,.44,.28,.39][city]})
    prev=slot
   }
  }
 }
 const geo=new T.BufferGeometry()
 // Three folded strips per piece: contact shadow, wet reflection and face.
 const count=pieces.length*18
 const pos=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 const rgb=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
 const uv=[],index=[]
 for(let j=0;j<count;j+=6){
  const v=j%18?0:.5
  uv.push(0,v,0,v+.5,.5,v,.5,v+.5,1,v,1,v+.5)
  for(let k=j;k<=j+2;k+=2)index.push(k,k+2,k+1,k+1,k+2,k+3)
 }
 geo.setIndex(index)
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setAttribute('position',pos);geo.setAttribute('color',rgb)
 const mat=new T.MeshBasicMaterial({map:artwork(city),vertexColors:true,
  side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true})
 const mesh=new T.Mesh(geo,mat)
 mesh.frustumCulled=false;mesh.renderOrder=-1
 scene.add(mesh)
 let cursor
 function card(x,y,z,size,angle,pitch,bend,light,alpha){
  const h=size*.5,u=cos(angle)*h,v=sin(angle)*h,c=cos(pitch),w=sin(pitch)*h
  pos.setXYZ(cursor,x-u*c+v,y-w,z-v*c-u)
  pos.setXYZ(cursor+1,x-u*c-v,y-w,z-v*c+u)
  pos.setXYZ(cursor+2,x+v,y+bend,z-u)
  pos.setXYZ(cursor+3,x-v,y+bend,z+u)
  pos.setXYZ(cursor+4,x+u*c+v,y+w,z+v*c-u)
  pos.setXYZ(cursor+5,x+u*c-v,y+w,z+v*c+u)
  for(let j=0;j<6;j++){
   const tint=j<4?light:light*(1+9*bend)
   rgb.setXYZW(cursor++,tint,tint,tint,alpha)
  }
 }
 return {
  update(t,cam,reduced){
   cursor=0
   for(const {lane,a,b,delay,lift} of pieces){
    if(cam.position.z-lane.z<3.2||cam.position.z-lane.z>13.5)continue
    // Centre the reset in the empty interval before the next rear axle.
    const rear=t+(lane.phase-.5)*lane.period-lane.axle/lane.speed
    const age=rear-lane.period*Math.floor(rear/lane.period+.36)-a.x/lane.speed
    const q=reduced?0:smoothstep(age,delay,delay+(lane.bike?.61:.78))
    const wave=sin(PI*q)
    const x=lane.dir*lerp(a.x,b.x,q)
    const z=lerp(a.z,b.z,q)+.19*wave
    const range=cam.position.z-z
    const opacity=smoothstep(range,1.7,3.6)*(1-smoothstep(range,6,11))*
     (1-smoothstep(Math.abs(x),5,7))
    if(opacity<=0)continue
    const size=lerp(a.size,b.size,q)
    const turn=lerp(a.turn,b.turn,q)+lane.dir*2*PI*q
    const pitch=wave*(.73+sin(8*q+a.turn)*.68)
    const bend=size*(.033+.18*wave*sin(11*q+a.turn))
    const y=.014+lift*wave+.5*size*sin(pitch)
    const ahead=(x-lane.root.position.x)*lane.dir-lane.lamps.x
    const glint=reduced?0:Math.exp(-((ahead-1.5)**2)/6)
    const light=.54+.39*wave+glint
    card(x,.009,z,size*(1.38+y),turn,0,0,1,opacity*.73/(1+5*y))
    card(x,-y,z,size,turn,-pitch,-bend,light*.71,opacity*(.22-.14*wave))
    card(x,y,z,size,turn,pitch,bend,light,opacity*(.82+.14*wave))
   }
   geo.setDrawRange(0,cursor*2)
   pos.needsUpdate=rgb.needsUpdate=true
  },
  dispose(){
   mesh.removeFromParent()
   mat.map.dispose();mat.dispose();geo.dispose()
  }
 }
}
