import * as T from 'three'

// A flush crossing ramp at z=0. The yellow studded strip marks the edge.
// Keep the texture in world space so the joints move under the frog.
export function pavement(scene){
 const canvas=document.createElement('canvas')
 canvas.width=1536;canvas.height=1024
 const g=canvas.getContext('2d')
 let seed=1483
 function rand(){return (seed=seed*16807%2147483647)/2147483647}
 g.fillStyle='#242528';g.fillRect(0,0,1536,1024)
 function tile(x,y,w,h,base){
  g.fillStyle='#17191a';g.fillRect(x,y,w,h)
  g.fillStyle=base;g.fillRect(x+1,y+1,w-3,h-3)
  g.fillStyle='#ffffff38';g.fillRect(x+2,y+2,w-5,1.6)
  g.fillStyle='#0003';g.fillRect(x+1,y+h-4,w-3,2)
 }
 for(let row=0;row<13;row++)for(let j=-1;j<13;j++){
  const x=j*128+(row%2)*64,y=row*80
  const v=65+Math.floor(rand()*24)
  tile(x,y,128,80,'rgb('+v+','+(v+4)+','+(v+7)+')')
 }
 for(let j=0;j<16;j++){
  tile(j*96,0,96,54,'#919692')
  tile(j*96,54,96,96,'#c6993f')
  for(let x=0;x<5;x++)for(let y=0;y<5;y++){
   const u=j*96+10+19*x,v=64+y*19
   const grad=g.createRadialGradient(u-2,v-2,0,u,v,6.4)
   grad.addColorStop(0,'#ffe7a1');grad.addColorStop(.62,'#c79326');grad.addColorStop(1,'#66471b')
   g.fillStyle=grad;g.beginPath();g.arc(u,v,6.4,0,Math.PI*2);g.fill()
  }
 }
 const pixels=g.getImageData(0,0,1536,1024)
 for(let i=0;i<pixels.data.length;i+=4){
  const grit=(rand()+rand()-1)*40+(rand()<.022?rand()*72-40:0)
  for(let j=0;j<3;j++)pixels.data[i+j]+=grit
 }
 g.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(canvas)
 map.wrapS=T.RepeatWrapping;map.repeat.x=6;map.anisotropy=8;map.colorSpace=T.SRGBColorSpace
 const ground=new T.Mesh(new T.PlaneGeometry(72,8),new T.MeshStandardMaterial({map,roughness:.74,metalness:.025,color:0xb9bec2}))
 ground.rotation.x=-Math.PI/2;ground.position.set(0,-.004,4.58);scene.add(ground)
 // Low reflective bollards frame the safe approach without blocking the rider.
 for(const x of [-3.36,3.36]){
  const group=new T.Group()
  for(const [y,r,h,color] of [[.05,.29,.1,0x343b42],[.61,.15,1.14,0x485358],[.95,.157,.12,0xffb528],[1.15,.158,.07,0xd4dfdc]]){
   const m=new T.Mesh(new T.CylinderGeometry(r,r,h,24),new T.MeshStandardMaterial({color,metalness:.48,roughness:.3}))
   m.position.y=y;group.add(m)
  }
  const cap=new T.Mesh(new T.SphereGeometry(.15,20,12),new T.MeshStandardMaterial({color:0x626d76,metalness:.52,roughness:.26}))
  cap.position.y=1.18;group.add(cap)
  group.position.set(x,0,.92);scene.add(group)
 }
}

export function walkSpec(level,dir){
 const period=[9.8,9.2,8.6,8,7.4,6.8,6.2,5.6][level],first=[1.23,2.84,1.64,3.12,.94,1.88,1.22,.75][level]
 return {sidewalk:true,bike:true,type:'scooter',color:0x0b9793,dir,speed:8.2+level*.54,period,phase:.5-first/period}
}

// Both wheels are on the pavement by the time the rider reaches the
// frog's path. The straight central segment uses the regular swept test.
export function walkPose(l,x){
 const u=x*l.dir,q=T.MathUtils.clamp((u+10)/6.4,0,1)
 const slope=2.85*6*q*(1-q)/6.4
 l.z=-.35+2.85*q*q*(3-2*q)
 l.root.rotation.y=Math.atan2(-slope,l.dir)
}
