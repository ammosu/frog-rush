import * as T from 'three'
import {grain} from './wet'

// One batch of worn thermoplastic laid in road coordinates. The gaps in
// the paint follow the local ironwork, even as the camera clears a lane.
export function roadPaint(scene,city,lanes,stride,iron){
 const points=[],local=[],colors=[]
 const chalk=[0xc4d3cc,0xd4cddf,0xe8e4c9,0xc4d4e1][city]
 const yellow=[0xffbe53,0xff883a,0xffbd32,0xffb526][city]
 for(let j=0;j<=lanes.length;j++){
  const z=-stride*j
  const cover=iron.children.find(o=>o.userData.lane===j)
  const skip=cover?.position.x
  function stripe(x,end,offset,width,color,stud=false){
   if(width<.5&&skip!==undefined&&x<skip+1.09&&end>skip-1.09){
    if(stud)return
    if(x<skip-1.16)stripe(x,skip-1.09,offset,width,color)
    if(end>skip+1.16)stripe(skip+1.09,end,offset,width,color)
    return
   }
   const tint=new T.Color(color)
   for(const [a,b] of [[0,0],[0,1],[1,0],[0,1],[1,1],[1,0]]){
    points.push(a?end:x,0,z+offset+(b-.5)*width)
    local.push((a-.5)*(end-x),(b-.5)*width,stud?1:0,j)
    colors.push(tint.r,tint.g,tint.b,(end-x)*.5,width*.5)
   }
  }
  function dashes(period,length,width,color,offset=0,phase=0){
   for(let x=-Math.ceil(32/period)*period+phase;x<32;x+=period)
    stripe(x-length*.5,x+length*.5,offset,width,color)
  }
  function studs(period,phase,offset){
   for(let x=-Math.ceil(32/period)*period+phase;x<32;x+=period)
    if(Math.abs(x)>1)stripe(x-.16,x+.16,offset,.28,0xffbc43,true)
  }
  if(j<lanes.length)for(let k=0;k<4;k++)stripe(-2.6,2.6,-.625-k*1.25,.66,0xeff2ec)
  const edge=j===0||j===lanes.length
  const opposing=!edge&&lanes[j-1].dir!==lanes[j].dir
  if(city===0){
   if(edge){
    stripe(-32,32,.41,.235,0xff3823)
    studs(2.91,1.455,.09)
   }else if(opposing){
    for(const side of [-1,1])stripe(-32,32,side*.17,.148,yellow)
    studs(3.68,1.84,0)
   }else dashes(5.6,3.5,.17,chalk,0,j===1?2.8:0)
  }else if(city===1){
   if(opposing)stripe(-32,32,0,.236,yellow)
   else if(edge){
    stripe(-32,32,.27,.12,chalk)
    dashes(.82,.35,.19,chalk,.06)
   }else dashes(5.1,2.75,.196,chalk,0,j*.78)
  }else if(city===2){
   if(edge)stripe(-32,32,.24,.205,chalk)
   else if(opposing)for(const side of [-1,1])stripe(-32,32,side*.17,.148,yellow)
   else{
    dashes(3.45,1.86,.187,chalk,0,j*.88)
    studs(3.45,j*.88+1.725,0)
   }
  }else{
   if(opposing){
    for(const side of [-1,1])stripe(-32,32,side*.18,.179,yellow)
   }else if(edge)dashes(1.57,1.11,.52,chalk,.27)
   else dashes(6.8,3.68,.183,chalk,0,j%2?3.4:0)
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geometry.setAttribute('stripe',new T.Float32BufferAttribute(local,4))
 const data=new T.InterleavedBuffer(new Float32Array(colors),5)
 geometry.setAttribute('tint',new T.InterleavedBufferAttribute(data,3,0))
 geometry.setAttribute('extent',new T.InterleavedBufferAttribute(data,2,3))
 // Pad both ends so the same shader handles the two outer edges.
 const beams=Array.from({length:lanes.length+2},()=>new T.Vector4(0,1,1,0))
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{grain:{value:grain},beams:{value:beams}},
  vertexShader:`
   attribute vec4 stripe;
   attribute vec3 tint;
   attribute vec2 extent;
   varying vec3 pigment,edge;
   varying vec2 road,halfSize;
   varying vec4 front,back;
   uniform vec4 beams[${beams.length}];
   void main(){
    road=position.xz;
    edge=stripe.xyz;
    halfSize=extent;
    pigment=tint;
    int row=int(stripe.w);
    front=beams[row+1];
    back=beams[row];
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 pigment,edge;
   varying vec2 road,halfSize;
   varying vec4 front,back;
   uniform sampler2D grain;
   float light(vec4 lamp){
    float x=(road.x-lamp.x)*lamp.y;
    // Repeat at the same headway as the traffic copies on wide screens.
    float q=mod(x+lamp.z*.5,lamp.z)-lamp.z*.5;
    return lamp.w*smoothstep(-.45,1.9,q)*(1.-smoothstep(2.,6.9,q));
   }
   void main(){
    vec4 coarse=texture2D(grain,road*vec2(.014,.036));
    vec4 grit=texture2D(grain,road*vec2(.19,.42));
    vec4 film=texture2D(grain,road*vec2(.051,.23));
    vec2 border=halfSize-abs(edge.xy);
    float lip=min(border.x,border.y);
    float chips=coarse.g*.38+grit.b*.39+film.r*.23;
    float paint=smoothstep(.28,.49,chips)*smoothstep(-.015,.023,lip+.083*(grit.r-.5));
    float sheen=light(front)+light(back);
    float bead=smoothstep(.54,.87,grit.r*.66+film.g*.34);
    float wet=.11+.4*grit.g+.32*coarse.r+.17*film.a;
    float range=cameraPosition.z-road.y;
    float fade=1.-smoothstep(14.,46.,range);
    vec3 color=pigment*(.34+.8*wet+sheen*(.81+bead))+
     vec3(.94,.95,1.)*bead*(.24+sheen*.57);
    float opacity=paint*min(.93,wet*(.93+.27*sheen));
    if(edge.z>.5){
     // Flush road stud. Recessed amber cells, a polished far bevel
     // and a dark apron on the side facing the frog.
     vec2 p=edge.xy;
     vec2 d=abs(p)-vec2(.085,.061);
     float rim=length(max(d,0.))+min(max(d.x,d.y),0.);
     float top=1.-smoothstep(.0,.014,rim);
     float metal=exp(-pow(abs((p.y+.072)*103.),2.));
     float cell=1.-smoothstep(.0,.012,max(abs(p.x)-.065,abs(p.y)-.032));
     cell*=.45+.55*smoothstep(.0,.24,abs(fract(p.x*27.+.5)-.5));
     vec3 shell=vec3(.11,.16,.21)*(.56+metal*3.5)*wet;
     color=top*(shell+pigment*cell*(.68+2.8*sheen));
     opacity=(1.-smoothstep(.014,.055,rim))*.94;
     fade*=1.-smoothstep(6.,10.,range);
    }
    gl_FragColor=vec4(color,fade*opacity);
    #include <colorspace_fragment>
   }`
 })
 const mesh=new T.Mesh(geometry,material)
 mesh.renderOrder=-4
 scene.add(mesh)
 return {
  update(step,fade,reduced){
   for(let j=0;j<lanes.length;j++){
    const lane=lanes[j]
    const amount=lane.root.visible&&!reduced?(lane.bike?.34:.68):0
    beams[j+1].set(lane.root.position.x+lane.dir*lane.lamps.x,lane.dir,
     lane.speed*lane.period,amount*(j===step?1-fade:1))
   }
  },
  dispose(){
   mesh.removeFromParent()
   geometry.dispose()
   material.dispose()
  }
 }
}
