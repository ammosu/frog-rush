import * as T from 'three'

// The reverse view of the street, seen only in curved paint and glass.
// Repaint the same texture on a city change so even the wheel materials
// share one sampler and WebGL can restore it after context loss.
const strip=document.createElement('canvas')
strip.width=1024
strip.height=256
const shops=document.createElement('canvas')
shops.width=strip.width
shops.height=130
const map=new T.CanvasTexture(strip)
map.wrapS=T.RepeatWrapping
map.colorSpace=T.SRGBColorSpace
let current=-1

export function storefront(city){
 if(city===current)return map
 const g=shops.getContext('2d')
 let seed=289+city*97
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const red='#ff4021',gold='#ffbb5d',milk='#fff4d7',jade='#20f6c5'
 const pink='#ff4399',blue='#46a5ff'
 const rect=(x,y,w,h,c)=>{
  g.fillStyle=c
  g.fillRect(x,y,w,h)
 }
 function glow(c,draw){
  g.save()
  g.shadowColor=g.fillStyle=c
  g.shadowBlur=5
  draw()
  g.restore()
 }
 function lamp(x,y,w,h,c){
  glow(c,()=>g.fillRect(x,y,w,h))
 }
 function lantern(x,y,r,c){
  rect(x-1,y-23,2,23,'#100c13')
  glow(c,()=>{
   g.beginPath()
   g.ellipse(x,y,r,r*1.35,0,0,Math.PI*2)
   g.fill()
  })
  for(let i=-2;i<=2;i++)rect(x-r,y+i*r*.45,2*r,.8,'#3014199c')
  rect(x-r*.4,y-r*.76,r*.36,r*1.45,'#fff6aeae')
 }
 function label(x,y,w,h,c,text){
  rect(x,y,w,h,'#101221')
  glow(c,()=>{
   g.strokeStyle=c
   g.lineWidth=1.6
   g.strokeRect(x,y,w,h)
   g.font='bold '+(h-4)+'px sans-serif'
   g.textBaseline='middle'
   g.textAlign='center'
   g.fillText(text,x+w/2,y+h/2+1,w-5)
  })
 }
 g.save()
 rect(0,0,shops.width,shops.height,'#080f19')
 // Text faces the opposite pavement.
 g.translate(1024,0)
 g.scale(-1,1)
 for(let i=0;i<8;i++){
  const x=i*128,odd=i%2
  const top=city===3?4:21+rand()*24
  rect(x+2,top,123,128-top,'#172331')
  for(let y=top+5;y<63;y+=13){
   for(let j=0;j<8;j++){
    const light=rand()
    rect(x+7+j*14,y,9,8,light<.64?'#080d16':light<.92?'#426075':'#d2b591')
   }
  }
  rect(x+4,68,120,61,'#080e12')
  for(let j=0;j<6;j++){
   rect(x+9+j*19,92,16,32,j%2?'#624036':'#47332b')
   lamp(x+10+j*19,95,13,2,rand()<.5?gold:milk)
   rect(x+8+j*19,106,17,2,'#121821')
   rect(x+10+j*19,110+rand()*11,5,4,'#eb9857')
  }
  if(city===0){
   // Vertical night-market boards, tea stalls and strings of red lamps.
   const c=odd?jade:red
   label(x+6,32,28,28,c,odd?'茶':'夜')
   label(x+6,61,28,28,c,odd?'飲':'市')
   lamp(x+40,70,76,4,odd?'#92faff':gold)
   lamp(x+41,78,56,2,c)
   for(let j=0;j<3;j++)lantern(x+49+j*29,91+j*2,6,red)
   lamp(x+29,121,80,2,c)
  }else if(city===1){
   label(x+9,54,110,26,odd?pink:blue,odd?'やきとり':'ラーメン')
   lamp(x+10,85,108,2,odd?pink:blue)
   for(let j=0;j<5;j++)lantern(x+18+j*23,98,6,odd?gold:'#ff724d')
   for(let j=0;j<11;j++)rect(x+11+j*10,107,3,21,'#130f16')
  }else if(city===2){
   // Scalloped market awnings beneath stepped gold rooflines.
   for(let j=0;j<4;j++)lamp(x+15+9*j,59-j*6,98-18*j,2,gold)
   for(let j=0;j<12;j++)rect(x+4+j*10,66,10,17+j%2*3,j%2?'#135b50':'#13362d')
   lamp(x+5,85,117,3,jade)
   for(let j=0;j<5;j++)lantern(x+17+j*23,93,4,milk)
   lamp(x+8,115,112,3,odd?gold:jade)
  }else{
   label(x+7,63,114,24,odd?blue:red,odd?'DINER':'OPEN')
   for(const y of [57,91,119])lamp(x+6,y,116,2,odd?red:blue)
   for(let j=0;j<4;j++)rect(x+7+j*36,94,4,24,'#101a26')
   for(let j=0;j<7;j++)rect(x+9+j*16,36,2,15,'#090e15')
   rect(x+5,36,117,2,'#080c10')
   rect(x+5,49,117,4,'#080c10')
  }
 }
 g.restore()
 // Keep the source separate so the browser needn't snapshot the entire
 // destination canvas for each rippled scan line.
 const out=strip.getContext('2d')
 out.save()
 out.fillStyle='#080f19'
 out.fillRect(0,0,strip.width,strip.height)
 out.drawImage(shops,0,0)
 for(let y=130;y<246;y++){
  const d=(y-130)/116
  out.globalAlpha=(.69-.59*d)*(.47+rand()*.53)
  const shift=Math.round((rand()-.5)*(4+24*d))
  const src=Math.floor(124-103*d+rand()*4)
  out.drawImage(shops,0,src,1024,1,shift,y,1024,1)
  if(shift)out.drawImage(shops,0,src,1024,1,shift-Math.sign(shift)*1024,y,1024,1)
 }
 out.restore()
 current=city
 map.needsUpdate=true
 return map
}
