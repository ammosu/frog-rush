import * as T from 'three'

// Cast iron in the gaps between lanes. Cache four small relief maps so
// retries and return trips don't need to redraw or upload the same plate.
const plates=[]
// Include plates from previous cities, even when detached from the scene.
export function cachedIronMaterials(){
 return plates.filter(Boolean)
}
function casting(city){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const g=canvas.getContext('2d')
 g.translate(256,256)
 let seed=267+city
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const inset='#05070e',iron='#283042'
 const shine=['#ef9780','#f6a2c3','#ffcc7a','#86bcff'][city]
 const metal=g.createLinearGradient(-210,-85,210,85)
 for(const [p,c] of [[0,iron],[.18,'#0e1824'],[.37,shine],[.42,'#647081'],[.63,'#1d2532'],[1,'#080b15']])metal.addColorStop(p,c)
 function ring(r,w,c){
  g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.strokeStyle=c;g.lineWidth=w;g.stroke()
 }
 function slab(x,y,w,h,r,c){
  g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
 }
 function relief(draw){
  for(const [y,c] of [[5,inset],[-2,'#a6acb6'],[0,metal]]){
   g.save();g.translate(0,y);g.fillStyle=c;draw();g.restore()
  }
 }
 g.shadowBlur=15;g.shadowColor='#000'
 if(city===2){
  // Slotted storm drain with a brass lip and four recessed fasteners.
  slab(-236,-160,472,320,17,inset)
  g.shadowBlur=0
  slab(-229,-154,458,308,12,metal)
  slab(-222,-145,444,290,8,iron)
  slab(-212,-135,424,270,6,metal)
  for(let x=-180;x<=180;x+=36)for(const y of [-117,11]){
   slab(x-11,y,22,110,9,'#9b8c72')
   slab(x-11,y,22,106,9,inset)
  }
  for(const x of [-212,212])for(const y of [-135,135])slab(x-6,y-6,12,12,6,inset)
 }else{
  ring(119,238,inset);g.shadowBlur=0
  ring(222,14,metal);ring(104,208,'#141a26')
  ring(201,7,metal);ring(188,3,metal)
  for(let i=0;i<24;i++){
   g.rotate(Math.PI/12)
   if(i%6===0){
    slab(-13,-210,26,28,6,inset)
    slab(-6,-203,12,12,6,'#656977')
   }
   slab(-12,-178,24,12,4,metal)
  }
  ring(156,6,metal)
  if(city===1){
   // Five notched petals and a dotted stamen.
   for(let i=0;i<5;i++){
    g.rotate(Math.PI*.4)
    relief(()=>{
     g.beginPath();g.moveTo(0,-21)
     g.bezierCurveTo(-63,-55,-69,-124,-15,-139)
     g.lineTo(0,-117);g.lineTo(15,-139)
     g.bezierCurveTo(69,-124,63,-55,0,-21);g.fill()
    })
    slab(-4,-99,8,61,4,iron)
    slab(-4,-13,8,8,4,shine)
   }
  }else{
   g.save();g.beginPath();g.arc(0,0,146,0,Math.PI*2);g.clip()
   if(city===0){
    // Taipei tower silhouette above stepped roof tiles.
    for(let i=-4;i<5;i++)for(let j=-4;j<5;j++){
     const x=42*i+21*(j&1),y=38*j
     if(Math.abs(x)<62&&y<94)continue
     slab(x-16,y-11,33,24,4,metal)
    }
    slab(-4,-139,8,57,3,metal)
    for(let y=-100;y<=75;y+=23){
     const w=32+y*.084
     g.fillStyle=metal;g.beginPath();g.moveTo(-w,y);g.lineTo(w,y)
     g.lineTo(w-6,y+18);g.lineTo(6-w,y+18);g.fill()
    }
   }else{
    g.rotate(.55)
    for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)
     slab(i*32-12,j*32-12,24,24,3,metal)
    for(const x of [-84,84])slab(x-13,-55,26,110,10,inset)
   }
   g.restore()
  }
 }
 // Pit marks and fine wet scratches confined to the metal.
 g.globalCompositeOperation='source-atop'
 for(let i=0;i<21000;i++){
  g.fillStyle=i%4?'#01051055':'#dbeeff40'
  g.fillRect(rand()*512-256,rand()*512-256,i%37?rand()*5:rand()*29,rand()*3)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshBasicMaterial({map,transparent:true,opacity:.78,depthWrite:false})
}

const plane=new T.PlaneGeometry(1,1)
const positions=[
 [[0,-2.08,.25],[3,1.9,-.22]],
 [[0,1.91,.38],[3,-2.28,-.39]],
 [[0,-2.02,.36],[2,2.29,-.17],[5,-1.92,.21]],
 [[0,2.05,.24],[3,-1.99,-.18],[6,2.3,.34]]
]
export function placeIron(scene,city,stride){
 const material=plates[city]??=casting(city)
 const group=new T.Group()
 for(const [index,x,z] of positions[city]){
  const cover=new T.Mesh(plane,material)
  cover.userData.lane=index
  cover.position.set(x,.001,z-index*stride)
  cover.rotation.x=-Math.PI/2
  cover.scale.setScalar(city===2?2.17:1.92)
  cover.renderOrder=-3
  group.add(cover)
 }
 scene.add(group)
 return group
}
