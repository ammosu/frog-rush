import * as T from 'three'
import {storefront} from './storefront'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const {PI,sin,cos,abs,max,min,sqrt}=Math
const sides=[-1,1], vec=(...p)=>new T.Vector3(...p)
const steel=0xb1bfcb,iron=0x485564,black=0x10141d,trim=0x202633,glass=0x0b1b26
const tire=0x14161b,red=0xff2410,white=0xfff9de,amber=0xffad37

// A second, darker layer sits behind the tinted side glass. Its projected
// position shifts relative to the pillars when the car moves past the eye.
function interior(){
 const cv=document.createElement('canvas');cv.width=640;cv.height=144
 const g=cv.getContext('2d')
 const tint=g.createLinearGradient(0,0,0,144)
 tint.addColorStop(0,'#020709');tint.addColorStop(.23,'#223743')
 tint.addColorStop(.49,'#668791');tint.addColorStop(.72,'#52616b')
 tint.addColorStop(1,'#101517')
 g.fillStyle=tint;g.fillRect(0,0,640,144)
 g.filter='blur(1.2px)'
 g.fillStyle='#0a0e14'
 function silhouette(x,y,w,h,a=0){
  g.beginPath();g.ellipse(x,y,w,h,a,0,2*PI);g.fill()
 }
 for(const x of [14,298,596])g.fillRect(x,0,21,144)
 for(const [x,y] of [[137,69],[346,56]]){
  g.save();g.translate(x,y);g.rotate(-.2)
  g.fillStyle='#151e27'
  g.fill(new Path2D('M-19 32 L-19 9 Q-19 0 -10 0 H5 Q12 0 12 9 V25 Q12 32 5 32 Z'))
  g.fillRect(-9,32,4,6)
  g.fill(new Path2D('M-28 100 V42 Q-28 36 -20 36 H4 Q16 36 20 55 L27 100 Z'))
  g.restore()
 }
 // Profile, jacket and bent arm against the light from the far window.
 g.filter='blur(.7px)'
 const rim=g.createLinearGradient(389,59,416,54)
 rim.addColorStop(0,'#0a1019');rim.addColorStop(.72,'#362b2c');rim.addColorStop(1,'#f8ac70')
 g.fillStyle=rim
 g.fill(new Path2D('M369 96 Q382 83 373 72 C358 43 386 32 403 45 Q410 50 409 59 L415 67 L410 68 L409 72 L407 73 Q410 83 399 81 L397 94 Z'))
 g.fillStyle='#090e17'
 g.fill(new Path2D('M373 73 Q360 54 374 44 Q389 33 407 45 L412 43 Q410 54 397 55 L394 66 Q386 59 387 72 L377 78 Z'))
 g.fill(new Path2D('M348 144 Q348 105 366 91 L363 82 L399 87 L404 96 Q414 101 420 144 Z'))
 silhouette(418,110,43,12,.27)
 silhouette(468,108,28,8,-.47)
 silhouette(486,96,10,7,-.47)
 silhouette(493,119,5,32,-.35)
 silhouette(566,140,65,33)
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace
 return t
}
// Small, repeatable lenses on the glass. Store slopes, coverage and a
// lower rim in a mipmapped tile so distant windows don't sparkle in motion.
function rainGlass(){
 const n=512, pixels=new Uint8Array(n*n*4)
 let seed=6831
 const random=()=> (seed=seed*16807%2147483647)/2147483647
 for(let i=0;i<930;i++){
  const x=random()*n,y=random()*n,r=1.1+4.4*random()**4
  const stretch=1+random()**4*1.4
  for(let j=Math.floor(y-r*stretch);j<=y+r*stretch;j++){
   const v=(j-y)/(r*stretch),cx=x+v*r*(stretch-1)*.62
   for(let k=Math.floor(cx-r);k<=cx+r;k++){
    const u=(k-cx)/r,d=u*u+v*v
    if(d>=1)continue
    const p=4*((j&511)*n+(k&511))
    pixels[p]=128+u*126
    pixels[p+1]=128+v*126
    pixels[p+2]=255
    pixels[p+3]=255*max(0,-v)*d
   }
  }
 }
 const tile=new T.DataTexture(pixels,n,n)
 tile.wrapS=tile.wrapT=T.RepeatWrapping
 tile.generateMipmaps=true
 tile.minFilter=T.LinearMipmapLinearFilter
 tile.magFilter=T.LinearFilter
 tile.needsUpdate=true
 return tile
}
const cabin=interior(),beads=rainGlass()
function finish(kind,exposure,reflections,bike){
 if(kind==='lit')return new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const [roughness,metalness,strength]={
  paint:[.3,.51,.35],chrome:[.24,.72,.53],spin:[.31,.69,.43],glass:[.21,.52,.48],window:[.22,.55,.47],
  rubber:[.58,.06,.025],tyre:[.47,.08,.061],fabric:[.49,.07,.055],plastic:[.38,.24,.1]
 }[kind]
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:T.DoubleSide})
 if(kind==='window')mat.defines.SIDE_WINDOW=1
 if(kind==='window'||kind==='glass')mat.defines.WET_GLASS=1
 if(kind==='paint')mat.defines.CLEAR_PAINT=1
 if(kind==='tyre')mat.defines.TYRE=1
 if(kind==='tyre'&&bike)mat.defines.SCOOTER_TYRE=1
 if(kind==='fabric')mat.defines.RAINWEAR=1
 if(kind==='spin'){
  mat.transparent=true
  mat.depthWrite=false
  mat.side=T.FrontSide
  mat.defines.SPIN=1
 }
 mat.onBeforeCompile=s=>{
  if(kind==='spin'){
   s.vertexShader='attribute vec3 sweep; varying vec3 band;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    band=sweep;
   `)
   s.fragmentShader='varying vec3 band;\n'+s.fragmentShader
  }
  s.uniforms.shutter={value:exposure}
  s.uniforms.arcadeMap={value:reflections}
  s.uniforms.beadMap={value:beads}
  s.uniforms.cabinMap={value:cabin}
  s.uniforms.sheenGain={value:strength}
  s.vertexShader='varying vec3 panel; varying float parallax;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    panel=position;
    parallax=modelMatrix[0].x*normalize((modelMatrix*vec4(position,1.)).xyz-cameraPosition).x;
  `)
  s.fragmentShader='varying vec3 panel; varying float parallax; uniform sampler2D cabinMap, beadMap; uniform sampler2D arcadeMap; uniform float sheenGain, shutter;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 viewRay=normalize(vViewPosition);
    vec3 reflected=reflect(-viewRay,normal);
    vec2 st=vec2(atan(reflected.x,reflected.z)*0.159155+.5, .49+reflected.y*.48);
    #ifdef SIDE_WINDOW
      float side=smoothstep(.84,1.05,abs(panel.z));
      vec2 inside=vec2((panel.x+2.5+.44*parallax)/4.46,(panel.y-1.475)/.96);
      vec3 cabin=texture2D(cabinMap,inside).rgb;
      // Diffuse shop light through the opposite window. Keep the sharp
      // near-side reflection strongest at grazing angles.
      vec3 street=textureLod(arcadeMap,vec2(.5-viewRay.x*.31,.55+inside.y*.22),4.).rgb;
      cabin*=vec3(.39,.38,.37)+street*1.9;
      float through=side*smoothstep(.18,.91,dot(normal,viewRay));
      outgoingLight=mix(outgoingLight,outgoingLight*.2+cabin,through);
      st.y-=.118*side;
    #endif
    #ifdef CLEAR_PAINT
      // Ground occlusion and a cooler, darker return below the beltline.
      float footing=smoothstep(.23,1.59,panel.y);
      outgoingLight*=mix(vec3(.26,.32,.4),vec3(1.),footing);
    #endif
    vec3 skyline=texture2D(arcadeMap,st).rgb;
    #ifdef SIDE_WINDOW
      skyline*=1.-.63*through;
    #endif
    float edge=pow(1.-max(0.,dot(normal,viewRay)),3.);
    outgoingLight+=skyline*sheenGain*(.73+edge*1.4);
    #ifdef CLEAR_PAINT
      // Bend the side projection around the nose and tail. Shear the
      // beads toward the rear and fade them before they become subpixel.
      float wrap=sign(panel.x)*smoothstep(2.82,3.52,abs(panel.x));
      vec2 coatUV=vec2(panel.x+wrap*(1.32-abs(panel.z))-.24*panel.y,panel.y)*.83;
      float nearPaint=1.-smoothstep(.006,.013,length(fwidth(coatUV)));
      vec4 dew=texture2D(beadMap,coatUV);
      vec2 tilt=2.*dew.rg-dew.bb;
      vec3 shine=textureLod(arcadeMap,st+tilt*vec2(.11,.22),2.).rgb;
      float light=max(0.,1.-2.7*length(tilt-vec2(.39*parallax,.45)));
      outgoingLight+=nearPaint*dew.b*(shine*.28-outgoingLight*.31+
        vec3(.79,.91,1.)*(.14*dew.a+.35*light));
    #endif
    #ifdef RAINWEAR
      // Project along the rider's flank. Wrap over the shoulder and knee
      // so droplets stay attached to the cloth as the bike goes by.
      vec2 clothUV=vec2(panel.x+.38*abs(panel.z),panel.y-.59*abs(panel.z))*.77;
      float closeUp=1.-smoothstep(.009,.023,length(fwidth(clothUV)));
      vec4 drop=texture2D(beadMap,clothUV);
      vec2 tilt=2.*drop.rg-drop.bb;
      vec3 glint=textureLod(arcadeMap,st+tilt*vec2(.09,.24),2.).rgb;
      float wetness=drop.b*closeUp;
      outgoingLight=outgoingLight*(1.-.42*wetness)+
        wetness*(glint*.31+vec3(.53,.73,.81)*drop.a*.29);
      // Retroreflective tape catches head-on light through the drizzle.
      if(vColor.g>.46 && vColor.b>.28)
        outgoingLight+=vec3(.54,.65,.55)*pow(max(dot(normal,viewRay),0.),4.);
    #endif
    #ifdef WET_GLASS
      #ifdef SIDE_WINDOW
        // Wrap onto the windscreen without stretching beads over the roof.
        vec2 pane=vec2(panel.x,panel.y+max(0.,1.-abs(panel.z)));
      #else
        vec2 pane=vec2(.46*atan(panel.z,panel.x+.12),panel.y);
      #endif
      vec2 uvRain=mat2(.62,.107,-.107,.62)*pane;
      vec4 drop=texture2D(beadMap,uvRain);
      float coverage=drop.b*(1.-smoothstep(.006,.018,length(fwidth(uvRain))));
      vec2 slope=2.*drop.rg-drop.bb;
      vec3 lens=textureLod(arcadeMap,st+slope*vec2(.073,.18),2.).rgb;
      float gleam=max(0.,1.-3.6*length(slope-vec2(-.22+.48*parallax,.49)));
      outgoingLight=mix(outgoingLight,outgoingLight*.38+lens*.49+
        vec3(.75,.91,1.)*(gleam*.56+drop.a*.16),coverage);
    #endif
    #ifdef TYRE
      // Wheel-local coordinates keep the shoulder cuts rolling with the tyre.
      float radius=length(panel.xy);
      float width=abs(panel.z);
      #ifdef SCOOTER_TYRE
        // Long swept channels wrap from the crown onto the rounded shoulder.
        const float pitch=18./6.2831853;
        float phase=atan(panel.y,panel.x)*pitch+width*width*21.+(.72-radius)*.86;
        // Filter the shop lights through the wet tread. Keep the bead matte
        // and let the recessed channels interrupt the reflected light.
        float film=smoothstep(.54,.665,radius);
        vec3 wet=textureLod(arcadeMap,st,3.3).rgb;
        outgoingLight+=wet*film*(.22+.46*edge);
      #else
        const float pitch=7.639437;
        float phase=atan(panel.y,panel.x)*pitch+width*4.3+radius*3.;
      #endif
      float aa=clamp(fwidth(phase),.012,.48);
      float groove=abs(fract(phase)-.5);
      float shoulder=smoothstep(.59,.626,radius)*smoothstep(.013,.088,width);
      #ifdef SCOOTER_TYRE
      // Broaden the channels along the direction of rotation, conserving
      // their mean coverage as faster scooters sweep past the camera.
      float blur=max(.092,.52*shutter*pitch);
      float cut=(1.-smoothstep(0.,blur,groove))*.092/blur;
      float lip=(1.-smoothstep(0.,blur,abs(groove-.094)))*.048/blur;
      #else
      float cut=1.-smoothstep(.046-aa*.5,.046+aa*.5,groove);
      float lip=1.-smoothstep(.024,.024+aa,abs(groove-.094));
      #endif
      // A tread pitch can pass the camera within one exposure. Retain
      // the mean groove shade instead of flashing between black and white.
      float detail=(1.-smoothstep(.18,.48,aa))/(1.+pow(shutter*pitch,3.));
      outgoingLight+=shoulder*mix(-.066*outgoingLight,
        vec3(.009,.011,.013)*lip-.72*cut*outgoingLight,detail);
    #endif
    #ifdef SPIN
      // Fraction of shutter time covered by the moving metal at this point.
      float d=abs(band.x), halfWidth=band.y, travel=band.z;
      diffuseColor.a=clamp((halfWidth+travel-d)/(2.*travel),0.,min(1.,halfWidth/travel));
      // Black marks are openings in the rotor and catch no highlights.
      if(vColor.r==0.)outgoingLight=vec3(.004,.006,.009);
    #endif
    #include <opaque_fragment>`)
 }
 return mat
}

// Cross-sections along x. Each section runs up the near flank, across the
// crown and down the far flank. End caps have independent normals.
function surface(rows,cap=false){
 const n=rows[0].length,idx=[],positions=rows.flat(2)
 for(let j=1;j<rows.length;j++)for(let i=1;i<n;i++){
  let a=(j-1)*n+i-1,b=a+n
  idx.push(a,b,b+1,a,b+1,a+1)
 }
 if(cap)for(const end of [0,rows.length-1]){
  const offset=positions.length/3
  positions.push(...rows[end].flat())
  for(let k=2;k<n;k++)idx.push(offset,offset+k-(end?0:1),offset+k-(end?1:0))
 }
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setIndex(idx);geo.computeVertexNormals()
 return geo
}

export function traffic({bike,color,type,speed},city){
 const root=new T.Group(),wheels=[],mats={},batches=new Map()
 const R=bike?.72:.63,axle=bike?1.36:2.26
 const exposure=speed/R/90 // angular travel in 1/90 s, independent of refresh rate
 // Bake static detail together per finish. Only wheel assemblies rotate.
 function add(g,c,k='plastic',parent=root){
  const geom=g.index?g.toNonIndexed():g
  geom.deleteAttribute('uv')
  const rgb=new T.Color(c),cols=new Float32Array(geom.attributes.position.count*3)
  for(let i=0;i<cols.length;i+=3)rgb.toArray(cols,i)
  geom.setAttribute('color',new T.BufferAttribute(cols,3))
  if(!batches.has(parent))batches.set(parent,{})
  const groups=batches.get(parent)
  ;(groups[k]??=[]).push(geom)
 }
 function box(x,y,z,w,h,d,c,r=.015,a=0,k='plastic',parent=root){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
  add(g.rotateZ(a).translate(x,y,z),c,k,parent)
 }
 function oval(x,y,z,w,h,d,c,k='plastic',a=0){
  add(new T.SphereGeometry(1,24,14).scale(w,h,d).rotateZ(a).translate(x,y,z),c,k)
 }
 function rod(a,b,r,c,k='plastic',r2=r){
  const v=vec(...a),u=vec(...b),mid=v.clone().lerp(u,.5)
  const q=new T.Quaternion().setFromUnitVectors(vec(0,1,0),u.clone().sub(v).normalize())
  add(new T.CylinderGeometry(r2,r,v.distanceTo(u),12).applyQuaternion(q).translate(...mid),c,k)
 }
 function line(points,r,c,k='plastic'){
  const curve=new T.CatmullRomCurve3(points.map(p=>vec(...p)))
  add(new T.TubeGeometry(curve,points.length*3,r,6,false),c,k)
 }
 function disc(x,y,z,r,d,c,k='chrome',parent=root){
  add(new T.CylinderGeometry(r,r,d,36).rotateX(PI/2).translate(x,y,z),c,k,parent)
 }
 function ring(r,t,z,c,k,p){
  add(new T.TorusGeometry(r,t,6,48).translate(0,0,z),c,k,p)
 }
 function shell(data,c,k='paint',exponent=.68){
  const signed=t=>Math.sign(t)*abs(t)**exponent
  add(surface(data.map(([x,y,h,w])=>Array.from({length:25},(_,i)=>{
   const a=i*PI/12
   return [x,y+h*signed(sin(a)),w*signed(cos(a))]
  })),true),c,k)
 }

 function wheel(x,z){
  const p=new T.Group();p.position.set(x,R,z);root.add(p);wheels.push(p)
  // Expand each cross-section along its tangent. Store signed distance,
  // original half-width and half travel for a continuous blur in one draw.
  function swept(rows,profile,s,a,c){
   const bands=[]
   const shape=surface(rows.map(([y,offset,width,mid,h])=>{
    const travel=y*exposure*.5
    return profile.map(([i,k])=>{
     const dx=i*(width+travel)
     bands.push(dx,width,travel)
     return [offset-s*dx,y,mid+s*k*h]
    })
   }))
   shape.setAttribute('sweep',new T.Float32BufferAttribute(bands,3))
   add(shape.rotateZ(a),c,'spin',p)
  }
  const w=bike?.154:.197,r=bike?.448:.422
  // Lathed tyre: bead, sidewall, shoulders and recessed drainage grooves.
  // Scooter tyres roll onto their shoulders when banking. Retain the same
  // bead, fork clearance and rolling radius as the upright assembly.
  const half=bike?[[r,w*.83],[r+.038,w*.98],[r+.08,w],[R-.145,w*.98],
   [R-.11,w*.93],[R-.078,w*.84],[R-.049,w*.72],[R-.026,w*.56],
   [R-.018,w*.47],[R-.035,w*.42],[R-.032,w*.35],[R-.008,w*.32],[R,w*.044],[R-.015,0]]
   :[[r,w*.83],[r+.038,w*.98],[r+.08,w],[R-.07,w*.95],[R-.025,w*.8],[R-.006,w*.63],
   [R-.003,w*.45],[R-.026,w*.42],[R-.026,w*.35],[R-.002,w*.32],[R,w*.044],[R-.015,0]]
  const path=half.map(([a,b])=>[a,-b]).concat(half.slice(0,-1).reverse())
  add(new T.LatheGeometry(path.map(v=>new T.Vector2(...v)),64).rotateX(PI/2),tire,'tyre',p)
  add(new T.CylinderGeometry(r,r,1.55*w,48,1,true).rotateX(PI/2),iron,'chrome',p)
  if(!bike)disc(0,0,0,r*.77,.048,iron,'chrome',p)
  disc(0,0,0,.108,w*1.96,trim,'plastic',p)
  for(const s of bike?sides:[Math.sign(z)]){
   const out=s*w
   ring(r,.022,.82*out,steel,'chrome',p)
   ring(r+.057,.005,.994*out,trim,'tyre',p)
   ring(r+.101,.004,.984*out,black,'tyre',p)
   if(!bike||s===1){
    // The scooter disc sits outboard of the spokes, between rim and fork.
    const face=bike?.166:.025
    if(bike){
     add(new T.RingGeometry(.187,.307,48).translate(0,0,face),0x96a1a7,'chrome',p)
     disc(0,0,.139,.12,.056,iron,'chrome',p)
     for(let i=0;i<6;i++){
      const a=i*PI/3
      add(new T.BoxGeometry(.047,.116,.02).rotateZ(.32).translate(0,.151,.157).rotateZ(a),iron,'chrome',p)
      disc(-.197*sin(a),.197*cos(a),.169,.012,.008,trim,'plastic',p)
     }
     ring(.303,.006,face,steel,'chrome',p)
     box(x-.253,R+.085,.176,.123,.218,.098,0xa03925,.034,-.33,'paint')
     box(x-.264,R+.085,.225,.051,.126,.015,iron,.007,-.33,'chrome')
    }
    ring(r*.615,.004,s*face,steel,'chrome',p)
    for(let j=0;j<36;j++){
     const y=r*(j%2?.581:.527)
     swept([-1,-.7,0,.7,1].map(u=>[y+.012*u,0,.012*sqrt(1-u*u),s*(face+.001),0]),
      [[-1,0],[1,0]],s,j*PI/18,0x000000)
    }
   }
   const count=bike?6:5
   for(let j=0;j<count;j++){
    const a=j*2*PI/count
    // A scooter has one casting through the centre of the rim.
    if(!bike||s===1)for(const t of bike?[1]:sides){
     swept([[.18,0,.046],[.4,.016,.036],[.73,.061,.026],[1,.077,.039]]
      .map(([u,d,w])=>[u*r,t*d,w,bike?0:out*(.51+.25*u),bike?.049:.022]),
      [[-1,-1],[-1,.63],[-.68,1],[.65,1],[1,.53],[1,-1],[-1,-1]],s,a,bike?steel:0x9ba6ae)
    }
    if(!bike)disc(.068*sin(a),.068*cos(a),out,.016,.018,steel,'chrome',p)
   }
   disc(0,0,out,.047,.022,steel,'chrome',p)
   if(!bike)box(x-.235,R+.08,z+s*.06,.112,.212,.085,0x9f311c,.022,-.28,'paint')
  }
 }
 for(const s of sides)for(const z of bike?[0]:[-1.148,1.148])wheel(s*axle,z)

 // Side-on roof signs. Reverse the stroke coordinates on the far flank
 // so lettering stays readable for both directions of travel.
 function roofSign(w,h,ink,light){
  const x=-.37,y=2.48+h/2
  box(x,2.46,0,w+.083,.089,.54,trim,.035)
  box(x,y,0,w,h,.415,black,.037)
  for(const s of sides){
   box(x,y,s*.209,w-.055,h-.048,.015,light,.006,0,'lit')
   const stroke=(a,b,u,v)=>{
    const dx=s*w*(u-a),dy=h*(b-v)
    box(x+s*w*((a+u)/2-.5),y+h*(.5-(b+v)/2),s*.221,
     Math.hypot(dx,dy)+.012,h*.106,.014,ink,0,Math.atan2(dy,dx),'lit')
   }
   stroke(.109,.255,.321,.255);stroke(.215,.255,.215,.748)
   stroke(.333,.748,.423,.255);stroke(.423,.255,.513,.748);stroke(.364,.596,.482,.596)
   stroke(.565,.255,.75,.748);stroke(.75,.255,.565,.748);stroke(.844,.255,.844,.748)
  }
 }
 function cabDoors(s){
  if(type==='taxi'){
   // Taipei night service. A tree frog seal and the stepped tower in
   // the rear-door skyline share the tea stall's deep green enamel.
   const green=0x083833,cream=0xffefbc
   box(0,1.176,s*1.36,2.984,.047,.008,green,0,-.032)
   box(0,1.131,s*1.36,2.984,.014,.008,cream,0,-.032)
   const x=.493,y=1.02
   disc(x,y,s*1.362,.242,.021,green)
   disc(x,y,s*1.375,.21,.01,cream)
   oval(x,y-.019,s*1.385,.161,.099,.009,green)
   for(const d of sides){
    disc(x+d*.088,y+.054,s*1.39,.061,.009,green)
    disc(x+d*.088,y+.054,s*1.397,.037,.008,cream)
    disc(x+d*.088,y+.054,s*1.403,.021,.008,black)
   }
   line([[-.091,-.033],[0,-.061],[.091,-.033]].map(([u,v])=>[x+u,y+v,s*1.398]),.009,cream)
   for(const [i,h] of [.087,.167,.103,.195,.1,.146,.076].entries())
    box(-1.249+i*.103,.803+h/2,s*1.349,.09,h,.009,green,0)
   for(let j=0;j<4;j++)box(-.94,.948+j*.048,s*1.36,.117-j*.009,.038,.008,green,0)
   box(-.94,1.108,s*1.36,.018,.069,.008,green,0)
   box(-.94,.77,s*1.349,.782,.026,.009,green,0)
  }else if(type==='cab'){
   // A checker belt behind the front wheel and a round city medallion.
   for(let i=0;i<12;i++){
    const x=-1.29+i*.077
    box(x,1.174-.032*x+(i%2)*.077,s*1.36,.077,.077,.008,black,0,-.032)
   }
   disc(.53,.978,s*1.354,.287,.021,black,'plastic')
   // A tiny moon over a stepped skyline.
   disc(.673,1.087,s*1.37,.05,.009,0xffedb6,'lit')
   for(const [i,h] of [.122,.231,.318,.176,.108].entries())
    box(.37+i*.08,.85+h/2,s*1.367,.066,h,.009,color,0,0,'lit')
   box(.53,1.184,s*1.367,.015,.066,.009,color,0,0,'lit')
   for(let i=0;i<3;i++)box(-.963,.91-i*.046,s*1.346,.51-i*.09,.026,.008,black,0)
  }else if(type==='lantern'){
   for(const [y,h,c] of [[1.125,.082,0x00ae94],[1.045,.027,0xf7e2ad]]){
    box(0,y,s*1.357,2.985,h,.008,c,0,-.032,'paint')
   }
   disc(.563,1.11,s*1.371,.195,.019,0xf7dfb6)
   disc(.563,1.11,s*1.385,.153,.012,0x022638,'paint')
   for(let i=0;i<5;i++){
    const a=i*2*PI/5
    oval(.563+.074*cos(a),1.11+.074*sin(a),s*1.398,.056,.028,.008,0xffc6c8,'lit',a)
   }
  }else if(type==='meter'){
   box(0,1.244,s*1.361,2.98,.054,.008,0xffe7ae,0,-.032,'paint')
   for(let i=0;i<2;i++){
    const x=i?.52:-.88
    // Five tapered lotus petals above a pair of gold water lines.
    for(let j=-2;j<=2;j++){
     const a=j*.53
     const point=(r,w)=>[x+r*sin(a)+w*cos(a),.868+r*cos(a)-w*sin(a),s*1.355]
     const h=.217-abs(j)*.018
     add(surface([[.017,.001],[h*.55,.036],[h,.001]].map(([r,w])=>
      [point(r,-w),point(r,w)])),j%2?0xffba39:0xffe7ae,'paint')
    }
    box(x,.849,s*1.35,.544,.021,.009,0xffda76,0)
    box(x,.802,s*1.348,.346,.015,.009,0xffda76,0)
   }
  }
 }
 // Fictional fleet numbers. Bake strokes into the body batch instead
 // of loading a font texture or adding a draw call to each car.
 function plate(s){
  const face=s>0?3.586:-3.573
  const [paper,ink]=[
   [0xe1e5dc,type==='taxi'?0x8e1624:0x111a24],
   type==='lantern'?[0x075342,0xf1f5da]:[0xe4e9df,0x164338],
   [0xffbd29,0x251919],[0xffbb37,0x112444]
  ][city]
  box(face,.943,0,.05,.217,.654,trim,.015)
  box(face+s*.024,.943,0,.011,.193,.628,paper,0)
  const mark=(x,y,w,h)=>box(face+s*.031,.943+y,-s*x,.005,h,w,ink,0)
  for(const d of sides)mark(d*.281,.049,.018,.019)
  if(city===3)mark(0,.082,.625,.021)
  mark(0,0,.047,.016)
  const digits=String(1000*(city+1)+Math.round(speed*10))
  const segments=[63,6,91,79,102,109,125,7,127,111]
  for(let i=0;i<4;i++){
   const x=[-.197,-.093,.093,.197][i]
   const mask=segments[digits[i]]
   for(const [j,u,v] of [[0,0,2],[1,1,1],[2,1,-1],[3,0,-2],[4,-1,-1],[5,-1,1],[6,0,0]]){
    if(mask&(1<<j))mark(x+.03*u,.029*v,u?.017:.073,u?.062:.016)
   }
  }
 }
 function car(){
  const roof=type==='meter'&&color===0x00875d?0xffbb08:color
  const belt=x=>1.582-.032*x
  const width=x=>1.334-.017*(x/2)**2-.185*max(0,(abs(x)-2.88)/.65)**2
  const base=x=>.379+.13*max(0,abs(x)-2.83)
  // Additional samples at the spring points keep the sill out of the tyres.
  const samples=[-1.1,-.5,.3,1]
  // Stations run from the wheel return to the centre grille. Roll the
  // lower edge in along the local normal, including around the corners.
  const corners=[
   [2.99,1.294,.13],[3.14,1.263,.27],[3.25,1.224,.41],
   [3.344,1.17,.65],[3.416,1.093,.95],[3.467,.99,1.22],
   [3.499,.872,1.38],[3.52,.735,1.48],[3.53,.596,1.56]
  ]
  const ends=new Map(corners.map(([x,w,a])=>[x,[w,a]]))
  for(const s of sides){
   const x=s*axle
   for(const [u] of corners)samples.push(s*u)
   samples.push(x-s*.73)
   for(let j=0;j<=28;j++)samples.push(x+.712*cos(j*PI/28))
   for(const flank of sides){
    // The liner stops at the sill. Close the vertical returns as well as
    // the arch so the lit road can't show through beside the tyre.
    const liner=[[x+.698,base(x+.698)],...Array.from({length:29},(_,i)=>{
     const a=PI*i/28
     return [x+.698*cos(a),R+.698*sin(a)]
    }),[x-.698,base(x-.698)]]
    add(surface(liner.map(([u,y])=>[.925,1.342].map(z=>[u,y,flank*z]))),0x090a0e,'rubber')
    add(surface(liner.slice(1,-1).map(([u,y])=>[[u,base(u),flank*.925],[u,y,flank*.925]])),0x07080a,'rubber')
   }
  }
  const rows=samples.sort((a,b)=>a-b).map(x=>{
   const gap=abs(abs(x)-axle)
   const cut=gap<.713?R+sqrt(max(0,.712**2-gap**2)):base(x)
   const w=width(x),f=max(0,(abs(x)-2.66)/.87)
   const top=belt(x)-.205*f*f,flare=.037*max(0,1-gap)
   const end=ends.get(abs(x))
   if(end){
    const [z,a]=end,nx=Math.sign(x)*sin(a),nz=cos(a)
    const b=base(x),t=top+(x<0?.041:-.034)*f*f
    const roll=min(1,(abs(x)-2.99)/.31)
    const flank=[
     [b,-.112],[b+.022,-.041],[b+.089,-.014],[.65,.012],
     [.766,.024],[.91,.018],[.971,.015-.017*roll],[.989,.014-.022*roll],
     [1.005,.013-.015*roll],[t-.078,.004],[t-.024,-.014],[t+.012,-.057]
    ].map(([y,d])=>[x+d*nx,y,z+d*nz])
    return [...flank,[x-.065*nx,t+.062,0],...flank.slice().reverse().map(([u,y,v])=>[u,y,-v])]
   }
   const relief=1-min(1,Math.max(0,abs(x)-1.08)*2.4)
   const side=[[cut,w-.095],[cut+.013,w+flare-.02],[cut+.028,w+flare],
    [cut+(top-cut)*.22,w+flare+.008-.039*relief],
    [cut+(top-cut)*.44,w+flare+.008-.012*relief],
    [cut+(top-cut)*.73,w+flare+.008+.012*relief],
    [top-.10,w],[top-.07,w-.011],
    [top-.04,w-.017],[top-.012,w-.058],[top+.016,w-.15],[top+.041,w*.68]]
   return [...side,[top+.075,0],...side.slice().reverse().map(([y,z])=>[y,-z])].map(([y,z])=>[x,y,z])
  })
  add(surface(rows),color,'paint')
  // Join corresponding heights across the face. A single triangle fan
  // would cut through the rolled lip below the grille and the boot lid.
  for(const row of [rows[0],rows.at(-1)]){
   add(surface(row.slice(0,13).map((p,i)=>[p,row[24-i]])),color,'paint')
  }
  box(0,.49,0,6.61,.205,1.92,black,.09)
  for(const end of sides){
   // Wrap the valance continuously under both corners. Painted return,
   // inset dark lip and a fine wet highlight share one perimeter.
   const edge=[...corners,...corners.slice().reverse().map(([x,z,a])=>[x,-z,PI-a])]
   const skirt=(section,c,k)=>add(surface(edge.map(([x,z,a])=>
    section.map(([dy,d])=>[end*(x+d*sin(a)),base(x)+dy,z+d*cos(a)])
   )),c,k)
   skirt([[.124,-.046],[.073,-.005],[.036,.006],[.018,.003],[.006,-.016]],color,'paint')
   skirt([[.026,-.041],[.009,.001],[-.012,.009],[-.042,-.009],[-.057,-.101],[-.033,-.23]],black,'plastic')
   skirt([[.021,.005],[.03,.008],[.036,.006]],iron,'chrome')
  }
  // A swept windscreen, shaped greenhouse and painted cant rails.
  const profile=[[-2.46,.01],[-2.26,.117],[-2.05,.245],[-1.63,.52],[-1.37,.637],[-1.05,.702],[-.68,.724],[-.28,.733],[.13,.717],[.42,.668],[.63,.598],[1.04,.407],[1.52,.177],[1.84,.011]]
  function windowRow([x,h]){
   const b=belt(x),w=1.218-.309*h
   const section=[[b-.085,1.223],[b+.014,1.218],[b+h*.54,1.23-h*.15],[b+h,w],[b+h+.043,w-.05],[b+h+.075,w-.19],[b+h+.095,w*.54]]
   return [...section,[b+h+.104,0],...section.slice().reverse().map(([y,z])=>[y,-z])].map(([y,z])=>[x,y,z])
  }
  add(surface(profile.map(windowRow),true),glass,'window')
  add(surface(profile.slice(3,11).map(p=>windowRow(p).slice(3,-3).map(([x,y,z])=>[x,y+.014,z]))),roof,'paint')
  if(type==='lantern'){
   box(-.32,2.465,0,.36,.09,.35,black,.034)
   oval(-.32,2.584,0,.18,.161,.176,0xe4fff5,'lit')
   for(const s of sides)disc(-.32,2.595,s*.172,.055,.017,0xee2834,'lit')
  }else if(type==='cab'){
   roofSign(1.24,.418,0xffca44,0x171c22)
  }else if(type==='meter'){
   roofSign(.816,.247,0x132f28,0xf1ffe7)
  }else if(type==='taxi'){
   roofSign(.75,.235,0x201b15,0xffe4a0)
  }
  for(const s of sides){
   cabDoors(s)
   const path=(pts,r,c,k)=>line(pts.map(([x,y,z])=>[x,y,z*s]),r,c,k)
   for(let a of sides){
    const x=a*axle
    let arch=[[x-.717,.407,width(x-.717)]]
    for(let j=0;j<=22;j++){
     const u=PI-j*PI/22,t=x+.713*cos(u)
     arch.push([t,R+.713*sin(u)+.012,width(t)+.038-.036*abs(cos(u))])
    }
    arch.push([x+.717,.407,width(x+.717)])
    path(arch,.026,trim)
   }
   path(profile.map(([x,h])=>[x,belt(x)+h,1.223-.309*h]),.046,roof,'paint')
   path(profile.slice(3,-1).map(([x,h])=>[x,belt(x)+h-.035,1.234-.309*h]),.013,steel,'chrome')
   path([[-2.42,1.679,1.218],[-.45,1.607,1.235],[1.85,1.534,1.218]],.024,steel,'chrome')
   for(const [x,h,dx,w] of [[-.35,.728,.054,.139],[1.44,.243,-.154,.064]]){
    let b=belt(x)
    add(surface([0,.5,1].map(t=>[-1,1].map(d=>[x+t*dx+d*w*.5,b+t*h, s*(1.248-.31*t*h)]))),black,'plastic')
   }
   // Fit the C pillar to the convex glazing all the way to the rail.
   // A flat patch intersects the glass near the middle of the quarter light.
   const seal=[]
   const pillar=[...profile.slice(0,3),[-1.87,.363],[-1.75,.441],profile[3],[-1.566,.549],[-1.51,.574]]
   add(surface(pillar.map(([x,h])=>{
    const low=max(.009,(x+1.87)*1.55)
    return Array.from({length:7},(_,i)=>{
     const dy=low+(h-low)*i/6
     const z=1.252-.29*dy-.022*max(0,dy/h-.54)
     if(i===0&&x>=-1.87)seal.push([x,belt(x)+dy,z+.003])
     return [x,belt(x)+dy,s*z]
    })
   })),roof,'paint')
   path(seal,.022,black,'rubber')
   // Door cuts, sill, handles and mirror housings.
   for(const [x,dx] of [[-1.87,.49],[-.35,-.052],[1.371,.019]]){
    path([[x,belt(x)-.009,1.282],[x+dx*.48,1.426,1.356],[x+dx,.98,1.357],[x+dx,.486,1.352]],.009,0x343132)
   }
   path([[-1.49,.442,1.34],[-.38,.425,1.357],[1.501,.446,1.34]],.037,trim)
   path([[-1.49,.547,1.34],[-.37,.527,1.346],[1.496,.547,1.34]],.012,steel,'chrome')
   for(let x of [-1.363,-.082]){
    oval(x,belt(x)-.19,s*1.349,.164,.053,.016,trim)
    box(x,belt(x)-.174,s*1.374,.319,.047,.042,steel,.02,-.023,'chrome')
   }
   rod([1.28,1.594,s*1.21],[1.15,1.653,s*1.464],.04,black)
   oval(1.156,1.709,1.49*s,.188,.095,.148,black)
   oval(1.161,1.742,1.49*s,.19,.081,.152,color,'paint')
   box(1.216,1.725,1.635*s,.105,.016,.009,amber,0,0,'lit')
   // Sweep the lens and both light guides along the same tapered corner.
   // The inboard return buries the housing in the curved bodywork.
   for(const end of sides){
    const front=end>0
    const lens=[
     [2.79,1.345,1.36,.018,0],[2.91,1.346,1.328,.058,.02],
     [3.14,1.33,1.267,.093,.19],[3.33,1.275,1.221,.109,.51],
     [3.46,1.194,1.192,.115,.88],[3.532,1.065,1.177,.113,1.31],
     [3.566,.892,1.173,.108,1.5],[3.578,.658,1.183,.098,1.57],
     [3.574,.604,1.193,.073,1.57]
    ]
    const band=(profile,c,k,skip=0)=>add(surface(lens.slice(skip).map(([x,z,y,h,a])=>
     profile.map(([u,d])=>[end*(x+d*sin(a)),y+(front?0:.128)+u*h,s*(z+d*cos(a))])
    ),true),c,k)
    band([[-1,-.153],[-1,-.022],[-.82,0],[.79,0],[1,-.021],[1,-.153],[-1,-.153]],front?glass:0x500914,'paint')
    band([[.31,.002],[.67,.003],[.69,-.009],[.31,-.009],[.31,.002]],front?white:red,'lit',1)
    band([[-.61,.002],[front?.04:-.27,.003],[-.22,-.01],[-.61,-.01],[-.61,.002]],front?0xe1f6ff:red,'lit',front?2:1)
   }
   // Recessed air curtains and rear reflectors follow the bumper skin.
   const cornerBand=(end,section,c,k)=>add(surface(corners.slice(1,-1).map(([x,z,a],i)=>
    section.map(([u,d])=>{
     const half=(end>0?.137:.056)*[.11,.47,.84,.98,1,.94,.64][i]
     return [end*(x+d*sin(a)),(end>0?.749:.658)+.068*(7-i)**2/49+half*u,s*(z+d*cos(a))]
    })
   ),true),c,k)
   for(const end of sides){
    cornerBand(end,[[-1,-.052],[-1,.025],[-.81,.036],[.81,.036],[1,.026],[1,-.052]],black,'plastic')
    if(end>0){
     for(const h of [-.61,-.27,.58])cornerBand(end,[[h,.033],[h+.055,.041],[h+.108,.035]],iron,'chrome')
    }
    const r=end>0?.11:.29
    cornerBand(end,[[-r,.038],[r,.04],[r,.029],[-r,.029]],end>0?white:red,'lit')
   }
   path([[-3.55,1.193,.61],[-3.534,.845,.652],[-3.547,.798,.531],[-3.55,.794,0]],.01,trim)
   rod([-3.29,.431,s*.798],[-3.514,.431,s*.798],.071,steel,'chrome')
   rod([-3.5,.431,s*.798],[-3.524,.431,s*.798],.054,black)
  }
  // Bow the grille slats to follow the nose, below the plate mount.
  const grille=(section,c,k)=>add(surface(section.map(([y,w,x])=>
   [-1,-.94,-.73,-.4,0,.4,.73,.94,1].map(u=>[x-.022*u*u,y,u*w])
  )),c,k)
  grille([[.559,.574,3.503],[.585,.623,3.565],[.637,.652,3.57],
   [.807,.69,3.579],[.98,.658,3.573],[1.123,.64,3.561],[1.21,.627,3.548],
   [1.228,.59,3.499]],black,'plastic')
  box(-3.494,.956,0,.124,.286,.858,trim,.044)
  box(-3.542,1.126,0,.098,.046,1.11,iron,.019,0,'chrome')
  box(-3.568,1.099,0,.036,.012,.451,white,0,0,'lit')
  box(-3.51,1.294,0,.063,.132,1.27,black,.028)
  box(-3.544,1.316,0,.014,.018,1.232,0xc52112,0,0,'lit')
  for(let j=0;j<7;j++){
   const y=.627+j*.086,w=.647-.01*abs(j-2),x=3.588-.0016*(j-2)**2
   grille([[y-.012,w,x-.024],[y,w,x],[y+.011,w,x-.002],[y+.017,w,x-.024]],iron,'chrome')
  }
  for(const s of sides)plate(s)
 }

 function scooter(){
  // Step-through chassis, engine case, main fairing and stepped seat.
  shell([[-1.93,1.506,.079,.175],[-1.75,1.422,.193,.343],[-1.24,1.288,.266,.432],[-.72,1.206,.382,.462],[-.33,1.116,.428,.39],[-.065,.862,.267,.28],[.076,.612,.085,.264]],trim,'plastic')
  shell([[-1.982,1.574,.077,.185],[-1.89,1.54,.146,.299],[-1.53,1.408,.24,.438],[-1.136,1.33,.303,.48],[-.68,1.23,.345,.469],[-.34,1.12,.367,.408],[-.179,.94,.189,.324],[-.152,.82,.037,.289]],color)
  shell([[-1.917,1.693,.039,.201],[-1.727,1.733,.106,.392],[-1.151,1.709,.142,.427],[-.768,1.64,.128,.436],[-.384,1.615,.119,.381],[-.18,1.61,.082,.324],[-.116,1.59,.036,.264]],black,'rubber')
  shell([[-.736,.59,.126,.36],[-.264,.568,.115,.433],[.469,.579,.092,.43],[.745,.664,.123,.357],[.908,.881,.139,.231]],trim,'plastic')
  shell([[.487,.607,.055,.337],[.664,.769,.145,.394],[.878,1.098,.234,.323],[1.031,1.304,.163,.273],[1.156,1.462,.05,.209]],color)
  // Upright, canted leg shield.
  function shield(rows,c,k){
   add(surface(rows.map(([y,x,a,b])=>Array.from({length:25},(_,i)=>{
    let t=i*PI/12;return [x+a*sin(t)-b*.25*cos(t)**2,y,b*cos(t)]
   })),true),c,k)
  }
  shield([[.757,.777,.137,.415],[1.123,.994,.167,.435],[1.564,1.098,.234,.477],[1.866,1.094,.231,.489],[2.095,.994,.168,.361],[2.23,.914,.112,.261]],color,'paint')
  shield([[1.085,.854,.072,.403],[1.52,.924,.108,.451],[1.831,.932,.109,.463],[2.068,.891,.068,.357],[2.253,.839,.062,.24]],black,'plastic')
  shield([[1.527,1.32,.025,.05],[1.849,1.316,.035,.231],[2.086,1.16,.039,.193]],trim,'plastic')
  rod([.923,2.063,0],[.831,2.413,0],.098,iron,'chrome')
  shell([[.598,2.394,.074,.293],[.788,2.409,.166,.495],[1.023,2.416,.225,.442],[1.195,2.396,.173,.361],[1.246,2.41,.12,.275]],color)
  oval(1.195,2.408,0,.118,.16,.344,steel,'chrome')
  oval(1.233,2.416,0,.112,.128,.314,white,'lit')
  oval(.766,2.548,0,.184,.079,.25,black)
  box(-1.928,1.551,0,.164,.177,.618,0x520709,.071,.19,'paint')
  box(-1.989,1.557,0,.089,.098,.579,red,.042,.19,'lit')
  box(-1.938,1.275,0,.092,.542,.45,black,.03,-.404)
  box(-1.996,1.291,0,.04,.235,.403,0xaeb1aa,.013,-.404)
  // Fenders follow the tyre arc, with a rolled edge across the crown.
  for(const s of sides){
   const rows=[]
   for(let i=0;i<=18;i++){
    const a=.693+i*(s>0?.081:.106)
    rows.push([[-.216,.774],[-.199,.813],[-.15,.842],[0,.858],[.15,.842],[.199,.813],[.216,.774]].map(([z,r])=>[s*(axle+r*cos(a)),R+r*sin(a),z]))
   }
   add(surface(rows),s===1?color:black,s===1?'paint':'plastic')
  }
  for(const s of sides){
   let z=s*.225
   rod([axle,R,z],[1.141,1.564,z],.049,steel,'chrome')
   rod([axle+.015,R-.065,z],[1.249,1.16,z],.077,iron,'chrome')
   rod([1.253,1.157,z],[1.214,1.291,z],.062,black)
   disc(axle,R,s*.26,.061,.098,steel)
   rod([-axle,R,z],[-.61,.776,z],.102,iron,'chrome')
   rod([-1.419,.748,z],[-1.134,1.395,z],.059,steel,'chrome')
   for(let j=0;j<7;j++)rod([-1.38+j*.026,.84+j*.059,z],[-1.365+j*.026,.866+j*.059,z],.077,black)
   oval(-1.037,.777,s*.287,.517,.195,.097,trim,'plastic',.111)
   disc(-1.342,.749,s*.381,.123,.023,iron)
   line([[-1.962,1.645,s*.285],[-1.827,1.72,s*.416],[-1.36,1.655,s*.448]],.032,steel,'chrome')
   line([[-1.763,1.391,s*.386],[-1.293,1.264,s*.49],[-.81,1.172,s*.48],[-.434,1.104,s*.443]],.025,trim)
   line([[-1.636,1.487,s*.443],[-1.364,1.4,s*.471],[-1.184,1.389,s*.485]],.012,steel,'chrome')
   line([[1.045,1.96,s*.465],[1.117,1.862,s*.48],[1.132,1.713,s*.467]],.032,amber,'lit')
   box(-1.813,1.542,s*.334,.215,.057,.038,red,.018,.018,'lit')
   rod([.775,2.364,s*.279],[.705,2.365,s*.651],.044,black)
   disc(.701,2.365,s*.676,.049,.047,iron)
   line([[.902,2.372,s*.414],[.877,2.345,s*.517],[.852,2.325,s*.606],[.802,2.316,s*.702]],.014,steel,'chrome')
   oval(.802,2.316,s*.702,.024,.024,.024,steel,'chrome')
   line([[.844,2.472,s*.431],[.883,2.657,s*.578],[.824,2.851,s*.692]],.019,steel,'chrome')
   oval(.804,2.868,s*.703,.069,.097,.178,black,'plastic',.21)
   oval(.764,2.871,s*.704,.049,.077,.153,steel,'chrome',.21)
  }
  rod([-1.856,.79,.421],[-.788,.542,.421],.127,black,'plastic',.085)
  box(-1.34,.691,.528,.86,.153,.073,iron,.034,-.229,'chrome')
  rod([-1.852,.791,.421],[-1.912,.803,.421],.074,steel,'chrome')
  // Fixed caliper hanger and hose, clear of the rotating disc.
  rod([1.129,.856,.219],[1.329,.814,.243],.033,iron,'chrome')
  rod([1.085,.751,.223],[1.348,.742,.243],.027,trim)
  line([[1.087,.892,.21],[1.086,1.005,.247],[1.216,1.187,.26],[1.162,1.451,.248]],.014,black)
  for(const y of [.751,.856])disc(1.086+(y-.75)*.35,y,.254,.017,.016,steel)
  if(type==='courier'){
   // Insulated rear case, luggage rack, rubber lid bead and reflectors.
   box(-1.565,1.889,0,.994,.092,.872,trim,.036)
   box(-1.565,2.313,0,.949,.788,.901,color,.066,0,'paint')
   box(-1.565,2.623,0,.982,.063,.927,black,.026)
   box(-1.565,2.718,0,.986,.145,.935,color,.056,0,'paint')
   for(const s of sides){
    box(-1.56,2.098,s*.452,.793,.049,.018,0xffe6a8,.008,0,'lit')
    box(-1.56,2.592,s*.47,.107,.162,.027,trim,.011)
    // Route-specific reflective patches. Baked into the case's lit batch.
    const x=-1.56,y=2.343,z=s*.461
    if(city===1){
     disc(x,y,z,.159,.012,0xfff1cd,'lit')
     for(let i=0;i<5;i++){
      const a=i*2*PI/5+.31
      oval(x+.071*cos(a),y+.071*sin(a),s*.473,.056,.032,.008,0xbd2041,'lit',a)
     }
     for(const side of sides)for(let i=0;i<3;i++)
      box(x+side*(.231+i*.021),y+.058-i*.058,z,.102,.018,.01,white,0,0,'lit')
    }else if(city===2){
     for(let i=-2;i<=2;i++)
      oval(x+i*.079,y-.022*i*i,z,.033,.146,.009,0xffd572,'lit',-i*.54)
     box(x,y-.144,z,.45,.022,.013,white,.004,0,'lit')
    }else{
     for(const [i,h] of [.117,.174,.221,.143,.278,.103,.212,.153,.093].entries()){
      box(x+(i-4)*.067,y-.122+h/2,z,.052,h,.01,0xffca44,0,0,'lit')
     }
     box(x,y+.177,z,.012,.09,.012,white,0,0,'lit')
     disc(x-.236,y+.099,z,.057,.012,white,'lit')
    }
   }
  }
  rider()
 }
 function rider(){
  const shellColor=city===3?0xf3b631:color===0xbc2520?0xe4e1cb:color
  const raincoat=city===2?(type==='courier'?0x00786a:0xd65718):
   color===0xbc2520?0x17404c:0x314059,cloth=0x172334
  // Elliptical rings run from hips to collar. Small shifts mark jacket folds.
  function coat(rows,c,k='fabric'){
   const loops=rows.map(([y,x,w,d])=>Array.from({length:25},(_,i)=>{
    const a=i*PI/12
    const wrinkle=.014*sin(5*a+y*9)
    return [x+(w+wrinkle)*sin(a),y+.067*sin(a)+.022*cos(a*3+y*4),(d+wrinkle)*cos(a)]
   }))
   add(surface(loops,true),c,k)
   return loops
  }
  const jacket=coat([[1.82,-.621,.342,.394],[1.945,-.602,.42,.46],[2.04,-.578,.433,.451],
    [2.116,-.571,.387,.426],[2.153,-.56,.412,.44],[2.34,-.516,.358,.408],
    [2.417,-.51,.385,.43],[2.473,-.482,.361,.419],[2.796,-.375,.375,.464],
    [2.974,-.309,.348,.487],[3.105,-.273,.276,.424],[3.181,-.226,.216,.215]],raincoat)
  // Follow the jacket's actual folds, including the back at grazing angles.
  const stripe=t=>jacket[7].map((p,i)=>{
   const [x,y,z]=p.map((v,k)=>v+t*(jacket[8][i][k]-v))
   return [x+.007*sin(i*PI/12),y,z+.007*cos(i*PI/12)]
  })
  for(const [a,b] of [[.36,.41],[.56,.74]])
   add(surface([stripe(a),stripe(b)]),0xbac4a1,'fabric')
  line(jacket.slice(2,-1).map(row=>row[6]),.017,trim,'fabric')
  coat([[2.001,-.584,.443,.461],[2.052,-.577,.443,.461]],black)
  oval(-.538,3.036,0,.247,.185,.409,raincoat,'fabric',.086)
  coat([[3.036,-.26,.233,.246],[3.136,-.235,.264,.264],[3.182,-.217,.241,.243],
    [3.218,-.206,.262,.249],[3.256,-.19,.227,.228],[3.414,-.157,.211,.222]],trim)
  oval(-.584,1.88,0,.392,.234,.436,cloth,'fabric')
  for(let s of sides){
   // Bent thigh, knee, shin and boot planted on the floorboard.
   // Sweep one trouser leg around the kneecap. The outer panels stretch
   // across the bend while the short inner edge bunches behind the knee.
   const leg=[
    [-.824,1.938,.295,.126,.29],[-.735,1.913,.31,.218,.29],[-.55,1.879,.35,.25,.28],
    [-.373,1.848,.394,.217,.19],[-.314,1.834,.398,.234,.34],[-.226,1.811,.402,.211,.36],
    [.048,1.741,.423,.192,.27],[.135,1.729,.433,.204,.18],[.181,1.723,.436,.182,.37],
    [.235,1.701,.437,.197,.54],[.284,1.657,.437,.198,.87],[.309,1.611,.437,.194,1.22],
    [.313,1.558,.437,.186,1.58],[.291,1.502,.436,.175,1.88],[.267,1.459,.433,.191,2.08],
    [.248,1.414,.431,.166,1.92],[.195,1.311,.426,.177,1.9],[.113,1.135,.419,.142,2.04],
    [.096,1.101,.418,.161,1.95],[.073,1.058,.414,.146,1.83],[.047,.982,.413,.157,1.89]
   ]
   add(surface(leg.map(([x,y,z,r,a],j)=>Array.from({length:17},(_,i)=>{
    const u=i*PI/8,h=r*(1+.036*sin(3*u+j*.8)+.018*cos(5*u-j*.41))
    return [x+h*cos(u)*sin(a),y+h*cos(u)*cos(a),s*(z+h*sin(u))]
   })),true),cloth,'fabric')
   line([[-.688,2.385,s*.378],[-.574,2.303,s*.429],[-.409,2.184,s*.438]],.018,black)
   line([[-.673,2.38,s*.393],[-.568,2.303,s*.442],[-.415,2.199,s*.448]],.007,iron,'chrome')
   box(-.65,2.333,s*.418,.027,.073,.02,steel,.006,-.34,'chrome')
   line(leg.slice(2,-1).map(([x,y,z,r])=>[x,y,s*(z+r)]),.008,trim,'fabric')
   // Boot upper, heel counter and toe spring follow the floorboard.
   const boot=[[-.142,.888,.076,.087],[-.117,.897,.143,.133],[-.048,.914,.165,.14],
    [.115,.912,.163,.143],[.19,.852,.103,.145],[.266,.817,.071,.149],
    [.392,.809,.063,.145],[.454,.809,.049,.112],[.473,.808,.024,.062],[.478,.807,.011,.02]]
   function leather(rows,c){
    add(surface(rows.map(([x,y,h,w])=>Array.from({length:17},(_,i)=>{
     const u=i*PI/8
     return [x,y+h*Math.sign(cos(u))*abs(cos(u))**.64,s*(.402+w*sin(u))]
    })),true),c,'rubber')
   }
   leather(boot,black)
   leather(boot.map(([x,,,w])=>[x,.72+max(0,x-.32)*.29,.04,w+.009]),trim)
   line([[-.116,.873,s*.53],[-.046,.864,s*.546],[.121,.786,s*.547],[.26,.793,s*.555],[.384,.855,s*.515]],.01,iron,'rubber')
   for(let i=0;i<3;i++)line([[.14+i*.046,.891-i*.031,s*.537],[.165+i*.046,.949-i*.03,s*.465],[.165+i*.046,.955-i*.03,s*.38]],.011,trim,'rubber')
   // Sweep the sleeve around the bent elbow as a continuous shell.
   // Short, tilted rings bunch the fabric on either side of the joint.
   const sleeve=[
    [-.432,3.131,.38,.049,.51],[-.396,3.087,.399,.144,.62],[-.327,2.995,.416,.202,.77],
    [-.263,2.885,.449,.206,.95],[-.221,2.824,.465,.193,1.03],[-.18,2.759,.483,.185,1.03],
    [-.153,2.716,.495,.203,1.13],[-.118,2.676,.504,.169,1.05],[-.094,2.625,.518,.189,.96],
    [-.063,2.563,.538,.166,.92],[-.024,2.511,.55,.174,.69],[.024,2.477,.552,.17,.41],
    [.087,2.458,.554,.165,.13],[.144,2.453,.555,.143,.08],[.197,2.449,.557,.164,-.06],
    [.256,2.441,.557,.142,.04],[.352,2.433,.557,.137,.18],[.389,2.429,.557,.154,.21],
    [.438,2.423,.557,.132,.091],[.485,2.421,.557,.146,.046],[.531,2.415,.557,.118,.073]
   ]
   const rings=sleeve.map(([x,y,z,r,a],j)=>Array.from({length:21},(_,i)=>{
    const u=i*PI/10,h=r*(1+.053*sin(3*u+j*.83)+.024*cos(6*u-j))
    return [x+h*cos(u)*sin(a),y+h*cos(u)*cos(a),s*(z+h*sin(u))]
   }))
   add(surface(rings,true),raincoat,'fabric')
   add(surface(rings.slice(3,5).map((row,j)=>row.map(p=>
    p.map((v,k)=>v+(v-sleeve[j+3][k]*(k===2?s:1))*.035)))),0xbac4a1,'fabric')
   line(rings.slice(6,-1).map(row=>row[6]),.008,trim,'fabric')
   rod([.491,2.418,s*.555],[.613,2.406,s*.555],.139,black,'fabric',.093)
   oval(.681,2.407,s*.555,.143,.097,.112,black,'rubber',-.17)
   for(let j=0;j<4;j++)oval(.786-j*.009,2.381,s*(.487+j*.048),.061,.087-j*.005,.03,trim,'rubber',.34)
  }
  // Continuous shell from the sloping jaw to the crown. Each section
  // specifies back, brow and ear width. The gasket follows the same loft.
  const helmet=[
   [3.322,-.393,.31,.281],[3.365,-.462,.365,.323],[3.405,-.512,.389,.359],
   [3.526,-.568,.37,.394],[3.566,-.58,.361,.401],[3.662,-.586,.352,.409],
   [3.79,-.564,.311,.398],[3.852,-.541,.276,.377],[3.903,-.511,.245,.351],
   [4.003,-.428,.142,.268],[4.066,-.305,.012,.159],[4.091,-.159,-.112,.024]
  ]
  function helmetPoint([y,rear,front,w],a,gap=0){
   const u=cos(a),v=sin(a)
   return [(rear+front)*.5+((front-rear)*.5+gap)*u,y-(.035+.066*max(0,3.88-y))*u,
    (w+gap)*v*(1-.064*u)]
  }
  function section(row,limit=PI,gap=0){
   return Array.from({length:33},(_,i)=>helmetPoint(row,(i/16-1)*limit,gap))
  }
  add(surface([...helmet.map(row=>section(row)),section([4.092,-.136,-.136,0])]),shellColor,'paint')
  add(surface(helmet.slice(0,2).map(row=>section(row,PI,.005)),true),black,'rubber')
  const visor=helmet.slice(4,8)
  add(surface(visor.map((row,i)=>section(row,[1.403,1.676,1.57,1.303][i],.022))),black,'plastic')
  add(surface(visor.map(([y,...dims],i)=>section([y+[.021,0,0,-.02][i],...dims],
   [1.366,1.62,1.512,1.275][i],.034))),0x102631,'glass')
  for(const y of [3.386,3.418])line([-.51,0,.51].map(a=>helmetPoint([y,-.512,.389,.359],a,.004)),.011,black)
  for(let s of sides){
   disc(-.146,3.671,s*.425,.077,.048,trim,'plastic')
   disc(-.146,3.671,s*.454,.046,.013,iron)
   disc(-.146,3.671,s*.462,.021,.009,black)
   line([2.94,2.63,2.32,1.95,1.52,.99].map(a=>helmetPoint(helmet[3],s*a,.004)),.013,trim)
   line([2.84,2.45,2.03,1.67,1.45].map(a=>helmetPoint(helmet[6],s*a,.005)),.018,trim)
   line([.95,1.23,1.55,1.82].map(a=>helmetPoint(helmet[9],s*a,.003)),.018,trim)
  }
 }
 if(bike)scooter()
 else car()
 for(const [parent,groups] of batches)for(const [k,geos] of Object.entries(groups)){
  const mesh=new T.Mesh(mergeGeometries(geos),mats[k]??=finish(k,exposure,storefront(city),bike))
  parent.add(mesh)
 }
 return {root,wheels,R,axle}
}

