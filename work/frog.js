import * as THREE from "three";

const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const C = hex => new THREE.Color(hex);
const {PI, sin, cos, sqrt, exp} = Math;
const tau = PI*2;
const clamp = t => Math.max(0,Math.min(1,t));
const smooth = t => (t=clamp(t), t*t*(3-2*t));
const mix = (a,b,t) => a+(b-a)*t;

// Cross sections from the tip of the snout to the folded pelvis.
// z, half-width, jaw/belly, dorsal height
const sections = [
  [-.79,.001,.353,.357],[-.769,.137,.298,.414],[-.714,.25,.24,.474],
  [-.62,.344,.19,.536],[-.49,.405,.162,.59],[-.35,.416,.143,.614],
  [-.21,.389,.12,.61],[-.06,.401,.105,.625],[.11,.404,.11,.621],
  [.26,.36,.15,.594],[.405,.312,.199,.557],[.51,.239,.227,.493],
  [.59,.145,.258,.431],[.631,.067,.293,.38],[.64,.001,.333,.337]
];
function back(t,angle) {
  const f=clamp(t)*(sections.length-1), i=Math.min(sections.length-2,Math.floor(f)), u=f-i;
  function spline(k) {
    const a=sections[Math.max(0,i-1)][k], b=sections[i][k],
      c=sections[i+1][k], d=sections[Math.min(i+2,sections.length-1)][k];
    return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
  }
  const z=spline(0), x=spline(1)*sin(angle), lo=spline(2), hi=spline(3);
  const h=cos(angle), ax=Math.abs(x);
  const brow=.118*exp(-(((ax-.259)/.125)**2+((z+.447)/.187)**2));
  const ridge=.023*exp(-(((Math.abs(angle)-.89)/.124)**2+((z-.015)/.435)**4));
  const spine=.014*exp(-((x/.075)**2)-((z-.22)/.31)**2);
  // Tuck the soft underside into the inner thighs on either side.
  const flank=.022*exp(-(((ax+.36*z-.311)/.052)**2+((z-.29)/.19)**2));
  return V(x,mix(lo,hi,(1+h)/2)+smooth(h*3)*(brow+ridge+spine)+smooth(-h*2)*flank,z);
}

function grid(nx,ny,point,flip=false) {
  const pos=[],uv=[],indices=[],colors=[];
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny, p=point(u,v);
    pos.push(p.x,p.y,p.z);
    uv.push(u,v);
    if(p.tint) colors.push(p.tint.r,p.tint.g,p.tint.b);
    const a=j*(nx+1)+i,b=a+nx+1;
    if(i<nx && j<ny) indices.push(...(flip?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if(colors.length) g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.userData.grid={nx,ny,flip};
  g.computeVertexNormals();
  return g;
}

// Deterministic pigment and microrelief, generated without canvas or image files.
function skinMaps(random) {
  const n=512, pixels=new Uint8Array(n*n*4), relief=new Uint8Array(n*n);
  const lime=C(0x83be30), jade=C(0x08653f), shadow=C(0x0a281d),
    ivory=C(0xf4f1be), yellow=C(0xe6f574), color=C(0);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const a=(i/n-.5)*tau, t=j/n, index=j*n+i;
    const w=sin(11*a+24*t)+.5*sin(19*a-47*t)+.32*cos(39*a+51*t);
    const grain=random()-.5, b=Math.abs(a)+.023*w;
    const side=b-.07*sin(7*t)-.34*exp(-((t/.25)**2))-.42*smooth((t-.77)*5);
    color.copy(lime).lerp(jade,clamp(.15+.35*b+.13*w+.11*sin(6*a-17*t)+grain*.08));
    color.lerp(yellow,smooth((side-.91)*19)*smooth((1.06-side)*48)*smooth((t-.19)*10));
    color.lerp(shadow,smooth((side-1.046)*40)*smooth((1.61-side)*17));
    color.lerp(ivory,smooth((side-1.52)*13));
    color.lerp(jade,smooth((t-.94)*17)*.8);
    const fold=smooth((b-.84)*1.7)*smooth((t-.45)*4);
    const belly=smooth((Math.abs(a)-1.65)*1.9);
    const mottling=cos(16*a+2*sin(39*t))*cos(67*t+3*cos(7*a));
    color.multiplyScalar((1+grain*.16)*(1-.53*fold+belly*(.19+.074*mottling+.19*grain))).convertLinearToSRGB();
    pixels.set([255*clamp(color.r),255*clamp(color.g),255*clamp(color.b),255],index*4);
    relief[index]=125+grain*59+19*w+belly*mottling*22;
  }
  for(let k=0;k<590;k++){
    const x=Math.floor(n*(.5+(random()-.5)*.47)), y=Math.floor(n*(.19+random()*.69));
    const r=.52+random()**4*5, bright=random()<.33;
    for(let j=-9;j<=9;j++) for(let i=-7;i<=7;i++){
      const d=Math.hypot(i,j*.72)/r;
      if(d>1.15) continue;
      const idx=(y+j)*n+x+i;
      const shade=bright?[236,248,135]:d>.84?[150,193,55]:[17,85,39];
      for(let c=0;c<3;c++) pixels[idx*4+c]=mix(pixels[idx*4+c],shade[c],clamp((1.15-d)*4)*.79);
      relief[idx]=Math.min(255,relief[idx]+55*clamp(1-d*d));
    }
  }
  function texture(data,format,space){
    const map=new THREE.DataTexture(data,n,n,format);
    map.colorSpace=space;
    map.wrapS=THREE.RepeatWrapping;
    map.generateMipmaps=true;
    map.magFilter=THREE.LinearFilter;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.needsUpdate=true;
    return map;
  }
  return {map:texture(pixels,THREE.RGBAFormat,THREE.SRGBColorSpace),
    bumpMap:texture(relief,THREE.RedFormat,THREE.NoColorSpace),bumpScale:.004};
}

// Bake small fixed parts into a single colored mesh per moving piece.
function batch(){
  const pos=[],col=[],norm=[],idx=[];
  function add(g,tint=0xffffff){
    const off=pos.length/3,c=C(tint);
    const {position,normal,color}=g.attributes;
    for(let i=0;i<position.count;i++){
      pos.push(position.getX(i),position.getY(i),position.getZ(i));
      norm.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      col.push(c.r*(color?color.getX(i):1),c.g*(color?color.getY(i):1),c.b*(color?color.getZ(i):1));
    }
    for(const i of g.index.array) idx.push(i+off);
    g.dispose();
  }
  function oval(p,x,y,z,tint,rot=0,res=12){
    add(new THREE.SphereGeometry(1,res,Math.max(6,res/2)).scale(x,y,z).rotateY(rot).translate(p.x,p.y,p.z),tint);
  }
  function tube(path,r,tint,steps=12){
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),steps,r,7,false),tint);
  }
  function finish(){
    const g=new THREE.BufferGeometry();
    for(const [k,a] of [['position',pos],['normal',norm],['color',col]])
      g.setAttribute(k,new THREE.Float32BufferAttribute(a,3));
    g.setIndex(idx);
    return g;
  }
  return {add,oval,tube,finish};
}

function face(random){
  const skin=batch(),glass=batch(),shine=batch();
  for(const s of [-1,1]){
    const yaw=s*2.18, center=V(s*.303,.556,-.494);
    const eyePoint=(x,y,z)=>V(x,y,z).applyAxisAngle(V(0,1,0),yaw).add(center);
    // Carry the lateral stripe around the eye and over the rear of the brow.
    skin.add(grid(48,28,(u,v)=>{
      const a=tau*u,h=sin((v-.5)*PI),w=sqrt(1-h*h);
      const x=w*cos(a),z=w*sin(a);
      const mottling=.045*cos(15*a+8*h)+.036*sin(27*a-15*h);
      const p=V(s*.268+.167*x,.549+.159*h,-.454+.186*z);
      const band=h-.29*s*x+.1*z+mottling;
      p.tint=C(0x14391e).lerp(C(0x337024),smooth((band+.18)*6))
        .lerp(C(0x79a52b),smooth((band-.19)*2.2));
      p.tint.lerp(C(0xcbd956),smooth((.089-Math.abs(band-.17))*16)*.65);
      return p;
    },true));
    skin.oval(eyePoint(0,0,.017),.156,.143,.092,0x12351d,yaw,28);
    glass.oval(eyePoint(0,0,.042),.143,.13,.104,0x091712,yaw,32);
    // Domed iris with a horizontal pupil and radial gold striations.
    glass.add(grid(112,28,(u,v)=>{
      const a=u*tau, r=.001+.999*v;
      const p=eyePoint(.124*r*cos(a),.11*r*sin(a),.068+.085*sqrt(1-.87*r*r));
      const fleck=.49+.24*sin(84*a+2*r)+.16*sin(39*a-5*r)+.1*sin(137*a);
      p.tint=C(0xa4500c).lerp(C(0xffe872),fleck).multiplyScalar(.91+.21*cos(a*3));
      p.tint.lerp(C(0x080e0a),smooth((.99-Math.hypot(r*cos(a)/.77,r*sin(a)/.31))*18));
      p.tint.lerp(C(0x361d05),smooth((r-.87)*9));
      return p;
    },true));
    shine.oval(eyePoint(-.034,.046,.146),.019,.014,.009,0xffffff,yaw);
    shine.oval(eyePoint(.004,.058,.145),.007,.006,.005,0xbdfbff,yaw);
    const lid=[];
    for(let i=0;i<=16;i++){
      const a=PI*i/16;
      lid.push(eyePoint(.149*cos(a),.132*sin(a),.053));
    }
    skin.tube(lid,.019,0x74ae2b,24);
    skin.oval(V(s*.396,.412,-.263),.024,.069,.075,0x345523);
    skin.oval(V(s*.409,.412,-.263),.015,.053,.058,0x698335);
    const lip=[];
    for(let i=0;i<=36;i++){
      const t=i/36*.39;
      const p=back(t,s*(1.62+.22*sin(PI*t/.39)));
      p.x+=s*.002;
      lip.push(p);
    }
    skin.tube(lip,.006,0x273e16,36);
    skin.tube(lip.map(p=>p.clone().add(V(0,-.014,0))),.009,0xffeda3,36);
    const nose=back(.132,s*.755);
    skin.oval(nose,.026,.011,.022,0xb0d54b);
    skin.oval(nose.add(V(0,.006,-.005)),.017,.009,.014,0x172a12);
  }
  for(let i=0;i<135;i++){
    const t=.32+.57*random(),a=(random()-.5)*2.2;
    const p=back(t,a),r=.004+.011*random()**2;
    skin.oval(p,r,r*.6,r*1.35,i%4?0x538e22:0x9ece49,0,8);
  }
  for(let i=0;i<26;i++){
    const p=back(.29+random()*.59,(random()-.5)*1.85);
    const r=.008+.02*random()**3;
    glass.oval(p,r,r*.72,r*1.14,0x57a82e);
    shine.oval(p.add(V(-.28*r,.61*r,.28*r)),r*.2,r*.1,r*.18,0xc3f6da,0,8);
  }
  return [skin.finish(),glass.finish(),shine.finish()];
}

// A bent spindle with separate proximal muscle and distal tendon.
function muscle(radius,bow,bulge,seed,span=.65){
  const dark=C(0x08603b),light=C(0x89c334),spot=C(0x103524);
  const sides=44;
  const g=grid(sides,44,(u,v)=>{
    const a=u*tau, b=(v-.5)*PI, y=.5+span*sin(b);
    const ridge=cos(3*a-1.3*v+seed);
    const r=radius*cos(b)**.86*(.99+bulge*cos(PI*v)+.065*cos(2*a+.7)+.04*ridge);
    const p=V(r*cos(a)+bow*cos(b)**2,y,r*sin(a)*.94);
    const noise=.23*sin(9*a+35*v)+.17*cos(17*a-44*v)+.1*sin(11*a+96*v);
    const bar=cos(24*v+2.4*sin(a+seed)+noise+sin(5*a+7*v));
    p.tint=dark.clone().lerp(light,clamp(.48+.28*cos(a)+.15*ridge+.14*noise));
    p.tint.lerp(spot,smooth((bar+noise-.54)*1.8)*.69);
    p.tint.lerp(C(0xd4df61),smooth((noise-.37)*9)*.66);
    p.tint.multiplyScalar(.64+.36*sin(v*PI));
    return p;
  },true);
  return joinMeridians(g,sides);
}

// Keep separate UVs at the texture seam, but share the lighting normal.
function joinMeridians(g,sides){
  const n=g.attributes.normal;
  for(let i=0;i<n.count;i+=sides+1){
    const m=V().fromBufferAttribute(n,i).add(V().fromBufferAttribute(n,i+sides)).normalize();
    n.setXYZ(i,m.x,m.y,m.z);
    n.setXYZ(i+sides,m.x,m.y,m.z);
  }
  return g;
}

// The soft disc has a flattened contact face, a groove around its rim
// and a rounded cap. Keep its mesh correspondence as the toes fold.
// Height above pad centre, radial profile, pigment.
const padRings=[
  [-.016,0,0xffd37a],[-.016,.43,0xf4b35d],[-.015,.69,0xffca69],
  [-.012,.77,0x9e541c],[-.011,.9,0xd78026],[-.006,1,0xffb43a],
  [.001,1,0xdf841d],[.011,.82,0xe8a524],[.016,.46,0xf5cf52],[.017,0,0xffdd69]
];
function toeDisc(center,angle,size){
  const rings=padRings;
  return joinMeridians(grid(16,rings.length-1,(u,v)=>{
    const [y,r,tint]=rings[Math.round(v*(rings.length-1))];
    const a=u*tau, z=sin(a)*r;
    const p=V(.029*size*r*cos(a)*(1-.15*z),y,.036*z);
    p.applyAxisAngle(V(0,1,0),angle).add(center);
    p.tint=C(tint).lerp(C(0x928733),smooth(z)*.64);
    return p;
  },true),16);
}

function foot(hind,folded=false){
  const b=batch(), fingers=[], translucency=[];
  function part(g,thin){
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)translucency.push(thin(uv.getX(i),uv.getY(i)));
    b.add(g);
  }
  const spread=hind?[-.14,-.059,.026,.122,.203]:[-.144,-.048,.064,.169];
  const lengths=hind?[.18,.263,.314,.291,.202]:[.145,.212,.23,.154];
  // Narrow at the ankle and widen into the web. The soles face the
  // camera in flight, so give them their own pigment and tendon relief.
  const olive=C(0x365e26),palm=C(0xa8b849),sole=C(0xd5b357);
  part(grid(40,24,(u,v)=>{
    const a=u*tau,fan=smooth(v*1.35),edge=sqrt(smooth(v*4)*smooth((1-v)*3.4));
    const x=(.038+.046*fan)*edge*cos(a);
    const rib=cos(12*cos(a)+.8*v)*fan;
    const p=V(x+.014*fan,(.039-.021*fan+.005*rib)*edge*sin(a)+.005,-.168*v+.035);
    p.tint=olive.clone().lerp(palm,fan*.68).lerp(sole,smooth(-sin(a))*(.19+.45*fan));
    p.tint.multiplyScalar(.68+.22*fan+.22*rib);
    return p;
  },true),(_,v)=>.08*v);
  spread.forEach((offset,i)=>{
    // Draw the rays together around the long third toe. Keep the pads
    // round and let the intervening web pleat toward the sole.
    const x=folded?.026+(offset-.026)*.63:offset;
    const curl=folded?.012*(i-2)**2:0;
    const z=-lengths[i], path=[
      V(.21*x,0,-.036), V(.52*x,.013-curl*.17,z*.49),
      V(.84*x,-.003-curl*.52,z*.78), V(x,-.016-curl,z)
    ];
    const ray=new THREE.CatmullRomCurve3(path);
    fingers.push(ray);
    const angle=-Math.atan2(x,-z);
    // Raised knuckles taper into the neck of each disc. A paler ridge
    // follows the underside of each digit through the amber web.
    part(joinMeridians(grid(10,16,(u,t)=>{
      const a=tau*u, joint=exp(-(((t-.36)/.105)**2))+.8*exp(-(((t-.68)/.081)**2));
      const radius=.016-.006*t+.004*joint+.004*smooth((t-.82)*7);
      const p=V(radius*cos(a),radius*sin(a),0).applyAxisAngle(V(0,1,0),angle).add(ray.getPoint(t));
      p.tint=olive.clone().lerp(palm,.47+.25*joint)
        .lerp(C(0xf8cf63),smooth(-sin(a))*.62).lerp(C(0xd58d25),smooth((t-.66)*3));
      return p;
    },true),10),(_,t)=>.09+.16*t);
    part(toeDisc(path[3],angle,(i===0||i===spread.length-1) ? .88 : 1),(_,v)=>.12+.29*sin(v*PI));
  });
  for(let i=1;i<fingers.length;i++){
    // Scalloped web, with a shorter span between the front digits.
    part(grid(10,8,(u,v)=>{
      const arch=sin(PI*u);
      const t=v*((hind ? .76 : .52)-.21*arch);
      const p=fingers[i-1].getPoint(t).lerp(fingers[i].getPoint(t),u);
      p.y-=(folded?.028:.012)*arch*v+.0035*sin(3*PI*u)*v*v;
      p.tint=C(0x435323).lerp(C(0xe19632),v*(.28+.6*arch))
        .lerp(C(0xffce61),smooth((v-.86)*8)*.48);
      return p;
    }),(u,v)=>v*(.2+.8*sin(PI*u)));
  }
  const g=b.finish();
  g.setAttribute('thinness',new THREE.Float32BufferAttribute(translucency,1));
  if(hind&&!folded){
    const closed=foot(true,true);
    for(const key of ['position','normal'])g.morphAttributes[key]=[closed.attributes[key]];
  }
  return g;
}

// Thin webs pass some light from the opposite side. Keep depth writing
// and use the same view-space lights for the player and the puddle.
function webLight(shader){
  shader.vertexShader='attribute float thinness; varying float through;\n'+
    shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nthrough=thinness;');
  shader.fragmentShader='varying float through;\n'+shader.fragmentShader.replace(
    '#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      vec3 behind=vec3(0.);
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
        behind+=directionalLights[i].color*max(0.,-dot(normal,directionalLights[i].direction));
      }
      #pragma unroll_loop_end
      reflectedLight.directDiffuse+=behind*through*diffuseColor.rgb*vec3(.15,.094,.043);
    #endif
    `);
}

// Joint tracks use time-normalised cubic interpolation. Rest and the end
// of recovery share the same values and have zero velocity.
const mainPhase=[0,.06,.12,.24,.52,.73,.9,.95,1];
const tracks={
  // body lift, pitch, shift along z
  torso:[[0,0,0],[-.05,-.07,.017],[.083,.31,-.054],[.064,.34,-.045],
    [.034,.045,0],[.056,-.19,0],[.021,-.095,0],[-.062,-.068,.024],[0,0,0]],
  wrist:[[.451,.032,-.497],[.451,.032,-.497],[.455,.05,-.474],[.425,.078,-.527],
    [.454,.044,-.697],[.47,-.105,-.741],[.451,.032,-.497],[.451,.032,-.497],[.451,.032,-.497]],
  // Hand pitch and toe fan
  digits:[[0,0,1],[0,0,1],[0,-.06,1],[0,-.56,.79],[0,-.29,1.09],
    [0,-.32,1.17],[0,0,1.08],[0,0,1.05],[0,0,1]]
};
// Drive the heel and roll the long tarsal bones through the toe-off arc.
// Separate keys let the toes trail the heel, then fold under the belly.
const release=[0,.12,.165,.214,.325,.51,.65,.74,.835,.9,.93,1];
const heelPath=[
  [.47,.105,.68],[.47,.105,.68],[.514,.365,.802],[.534,.39,1.044],
  [.404,.105,1.377],[.466,.141,1.402],[.54,.19,1.078],[.53,.17,.812],
  [.486,.146,.694],[.475,.184,.688],[.47,.105,.68],[.47,.105,.68]
];
// Tarsal pitch, foot pitch and lateral offset
const rollPath=[
  [.215,0,.07],[.215,0,.07],[.99,-.7,.045],[1.67,-1.42,.018],
  [2.77,-2.98,.01],[2.58,-2.75,.045],[1.97,-2.15,.057],[1.1,-.94,.06],
  [.42,-.205,.067],[.306,-.099,.069],[.215,0,.07],[.215,0,.07]
];
function sample(values,i,t,out,phase=mainPhase){
  const u=t*t*(3-2*t), dt=phase[i+1]-phase[i];
  for(let k=0;k<3;k++){
    const a=values[i][k], b=values[i+1][k];
    const slope=j=>{
      if(!j||j===phase.length-1) return 0;
      const left=(values[j][k]-values[j-1][k])/(phase[j]-phase[j-1]);
      const right=(values[j+1][k]-values[j][k])/(phase[j+1]-phase[j]);
      return left*right>0?2*left*right/(left+right):0;
    };
    out.setComponent(k,mix(a,b,u)+dt*t*(1-t)*((1-t)*slope(i)-t*slope(i+1)));
  }
}

// Two-link inverse kinematics. Project the outward bend direction into
// the knee plane so the thigh and shin keep their lengths even in a tuck.
const femur=.49, tibia=.63, tarsal=.345, humerus=.28, forearmLength=.37;
function bendJoint(start,end,joint,upper,lower,axis,pole){
  axis.subVectors(end,start);
  const d=Math.min(axis.length(),upper+lower-.001);
  axis.normalize();
  end.copy(start).addScaledVector(axis,d);
  const along=(d*d+upper*upper-lower*lower)/(2*d);
  const across=sqrt(Math.max(0,upper*upper-along*along));
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  joint.copy(start).addScaledVector(axis,along).addScaledVector(pole,across);
}
function hindPose(hip,heel,knee,ankle,roll,axis,pole){
  bendJoint(hip,heel,knee,femur,tibia,axis,pole.set(1,-.39,-.24));
  const span=sqrt(tarsal*tarsal-roll.z*roll.z);
  ankle.set(roll.z,-span*sin(roll.x),-span*cos(roll.x)).add(heel);
}

// Sweep a single skin from hip to instep. Rings stay at the same anatomical
// stations as the leg uncoils, so pigment travels with the muscle.
function hindSkin(){
  const sides=36, rings=112, end=femur+tibia+tarsal;
  const emerald=C(0x125a32),leaf=C(0x87c232),ink=C(0x102c1e),gold=C(0xd0dd68);
  const profile=[],cross=[];
  for(let j=0;j<=rings;j++){
    const s=mix(-.115,end+.025,j/rings);
    const thigh=exp(-(((s-.178)/.218)**2));
    const calf=exp(-(((s-.739)/.185)**2));
    const knee=exp(-(((s-femur)/.082)**2));
    const tendon=smooth((s-1.04)/.23);
    const radius=(.087+.11*thigh+.051*calf-.04*tendon-.009*smooth((s-1.34)/.085))
      *sqrt(smooth((s+.115)/.166)*smooth((end+.025-s)/.066));
    profile.push({s,radius,flex:.17*thigh+.1*calf+.105*knee,thigh,calf,knee});
  }
  const geometry=grid(sides,rings,(u,v)=>{
    const a=u*tau,{s,thigh,calf,knee}=profile[Math.round(v*rings)];
    const ridge=cos(3*a-2*s)+.52*cos(5*a+5*s);
    const noise=.23*sin(9*a+37*s)+.17*cos(17*a-44*s)+.1*sin(11*a+96*s);
    const bar=cos(23*s+2.4*sin(a)+noise+sin(5*a+7*s));
    // Shallow longitudinal furrows break up the wet highlight over each muscle.
    const furrow=cos(2*a+1.1*s)**12*thigh+cos(2*a-1.4*s)**12*calf;
    const r=1+.062*ridge+.016*noise-.078*furrow;
    const p=V(r*cos(a),0,r*sin(a)*.94);
    cross.push(p.x,p.z);
    p.tint=emerald.clone().lerp(leaf,clamp(.38+.28*cos(a)+.12*ridge+.28*noise));
    p.tint.lerp(ink,smooth((bar+noise-.36)*2.4)*.83);
    p.tint.lerp(gold,smooth((noise-.32)*9)*.78);
    p.tint.multiplyScalar((.31+.69*smooth((s+.05)/.29))*(.89+.08*ridge)
      *(1-.32*furrow-.16*knee));
    return p;
  },true);
  const {position,normal}=geometry.attributes;
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  geometry.boundingSphere=new THREE.Sphere(V(0,.2,.8),1.4);
  const thigh=V(),calf=V(),instep=V(),center=V(),x=V(),z=V(),seam=V();
  const q=new THREE.Quaternion(),base=q.clone(),upper=q.clone(),lower=q.clone();
  const up=V(0,1,0);
  function bend(hip,knee,heel,ankle){
    thigh.subVectors(knee,hip).normalize();
    calf.subVectors(heel,knee).normalize();
    instep.subVectors(ankle,heel).normalize();
    const stretch=smooth((hip.distanceTo(heel)-.52)/.6);
    base.setFromUnitVectors(up,calf);
    upper.setFromUnitVectors(calf,thigh).multiply(base);
    lower.setFromUnitVectors(calf,instep).multiply(base);
    let n=0;
    for(const {s,radius,flex} of profile){
      // Round the hinge with a quadratic centre line. Transport each
      // ring from the calf so a vertical foot never flips its texture.
      const proximal=s<femur+.5*tibia;
      const joint=proximal?knee:heel, width=proximal?.104:.065;
      const a=proximal?thigh:calf, b=proximal?calf:instep;
      const d=s-(proximal?femur:femur+tibia);
      const t=clamp((d+width)/(2*width));
      center.copy(joint).addScaledVector(a,Math.min(0,d+width)-width*(1-t)**2)
        .addScaledVector(b,Math.max(0,d-width)+width*t*t);
      q.slerpQuaternions(proximal?upper:base,proximal?base:lower,t);
      const r=radius*(1-flex*stretch);
      x.set(r,0,0).applyQuaternion(q);
      z.set(0,0,r).applyQuaternion(q);
      for(let i=0;i<=sides;i++,n++){
        const u=cross[n*2],v=cross[n*2+1];
        position.setXYZ(n,center.x+x.x*u+z.x*v,center.y+x.y*u+z.y*v,center.z+x.z*u+z.z*v);
      }
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    for(let i=0;i<normal.count;i+=sides+1){
      seam.fromBufferAttribute(normal,i).add(x.fromBufferAttribute(normal,i+sides)).normalize();
      normal.setXYZ(i,seam.x,seam.y,seam.z);
      normal.setXYZ(i+sides,seam.x,seam.y,seam.z);
    }
  }
  return {geometry,bend};
}

// Sample the space just outside the skin. Matching the occluders to the
// moving bones keeps the crease dark in a crouch and opens it in flight.
function foldShadows(materials,root,hip,knee,heel,belly){
  const uniforms={
    frogOffset:{value:root.position},frogHip:{value:hip},frogKnee:{value:knee},
    frogHeel:{value:heel},frogBelly:{value:belly}
  };
  for(const m of materials)m.onBeforeCompile=shader=>{
    if(m.userData.reflectToes)webLight(shader);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=`
      uniform vec3 frogOffset,frogHip,frogKnee,frogHeel,frogBelly;
      varying float skinExposure;
      float cover(vec3 p,vec3 a,vec3 b,float radius){
        vec3 axis=b-a;
        vec3 delta=p-a-axis*clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
        return 1.-smoothstep(radius-.052,radius+.122,length(delta));
      }
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 surface=(modelMatrix*vec4(transformed,1.)).xyz;
      vec3 probe=surface-frogOffset+.094*inverseTransformDirection(transformedNormal,viewMatrix);
      probe.x=abs(probe.x);
      float thigh=cover(probe,mix(frogHip,frogKnee,.2),mix(frogHip,frogKnee,.76),.179);
      float shin=cover(probe,mix(frogKnee,frogHeel,.14),mix(frogKnee,frogHeel,.79),.124);
      vec3 pelvis=vec3(0.,frogHip.y,frogHip.z);
      float trunk=cover(probe*vec3(.81,1.,1.),frogBelly,pelvis,.239);
      skinExposure=(1.-.68*max(trunk,max(thigh,shin)))*mix(.56,1.,smoothstep(0.,.19,surface.y));
    `);
    shader.fragmentShader='varying float skinExposure;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','outgoingLight*=skinExposure;\n#include <opaque_fragment>');
  };
}

export function makeFrog(){
  const root=new THREE.Group(), body=new THREE.Group();
  root.name='Frog Rush';
  body.name='Torso';
  root.add(body);
  let state=314159;
  const random=()=> (state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
  const wet={roughness:.39,clearcoat:.38,clearcoatRoughness:.19};
  const skin=new THREE.MeshPhysicalMaterial({...wet,vertexColors:true});
  const gloss=new THREE.MeshPhysicalMaterial({...wet,roughness:.15,clearcoat:.95,vertexColors:true});
  const glow=new THREE.MeshBasicMaterial({vertexColors:true});
  const membrane=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.36,side:THREE.DoubleSide});
  membrane.userData.reflectToes=true;
  const coat=new THREE.MeshPhysicalMaterial({...wet,...skinMaps(random)});
  const limb=new THREE.MeshPhysicalMaterial({...wet,roughness:.44,clearcoat:.27,
    clearcoatRoughness:.25,vertexColors:true,bumpMap:coat.bumpMap,bumpScale:.005});
  function mesh(parent,name,g,m=skin){
    const obj=new THREE.Mesh(g,m);
    obj.name=name;
    obj.castShadow=m!==glow;
    obj.receiveShadow=m!==glow;
    parent.add(obj);
    return obj;
  }
  mesh(body,'Mantle',joinMeridians(grid(88,96,(u,t)=>back(t,(u-.5)*tau),true),88),coat);
  const [details,eyes,glints]=face(random);
  mesh(body,'Brow and skin',details);
  mesh(body,'Eyes and rain',eyes,gloss);
  mesh(body,'Catchlights',glints,glow);
  const hind=hindSkin();
  const parts=[
    ['Upper arm',muscle(.084,.012,.16,3),limb],
    ['Forearm',muscle(.062,.012,.21,1,.58),limb],['Hind foot',foot(true),membrane],
    ['Hand',foot(false),membrane],['Hind leg',hind.geometry,limb]
  ];
  const legs=[-1,1].map(side=>parts.map(([name,g,m])=>mesh(root,(side<0?'L ':'R ')+name,g,m)));
  legs[0][4].scale.x=-1;
  const up=V(0,1,0);
  const dir=V(), hip=V(), shoulder=V(), elbow=V();
  const joints=Object.fromEntries(Object.keys(tracks).map(key=>[key,V()]));
  const knee=V(),heel=V(),ankle=V(),roll=V(),axis=V(),pole=V();
  const belly=V();
  foldShadows([coat,skin,limb,membrane,gloss],root,hip,knee,heel,belly);
  function link(obj,a,b,width){
    dir.subVectors(b,a);
    const length=dir.length();
    obj.position.copy(a);
    const side=a.x<0?-1:1;
    dir.x*=side;
    obj.quaternion.setFromUnitVectors(up,dir.normalize());
    obj.quaternion.y*=side;
    obj.quaternion.z*=side;
    obj.scale.set(side*width,length,width);
  }
  function pose(progress=0,time=0,travelled=0,stride=5){
    const p=clamp(progress);
    let i=0;
    while(i<mainPhase.length-2 && p>mainPhase[i+1]) i++;
    const t=(p-mainPhase[i])/(mainPhase[i+1]-mainPhase[i]);
    for(const key in tracks) sample(tracks[key],i,t,joints[key]);
    const {torso,wrist,digits}=joints;
    // Reach for the landing point, then absorb the last part of the
    // arc through the elbows while the palms stay fixed in world space.
    if(p>.73 && p<.9){
      const brace=smooth((p-.73)/.147)**4;
      wrist.z=mix(wrist.z,tracks.wrist[6][2]+travelled-stride,brace);
      wrist.y=mix(wrist.y,.032-root.position.y,brace);
      wrist.x=mix(wrist.x,.451,brace);
      digits.y*=1-brace;
    }
    let k=0;
    while(k<release.length-2 && p>release[k+1]) k++;
    const r=(p-release[k])/(release[k+1]-release[k]);
    sample(heelPath,k,r,heel,release);
    sample(rollPath,k,r,roll,release);
    if(p>.12 && p<.215){
      // Hold the long central toe on the asphalt as the heel rises.
      const toe=.314, pad=.016, span=sqrt(tarsal*tarsal-roll.z*roll.z);
      const contactZ=heelPath[0][2]-sqrt(tarsal*tarsal-rollPath[0][2]**2)*cos(rollPath[0][0])-toe;
      const lift=smooth((p-.156)/.059);
      const reach=toe*cos(roll.y)+pad*sin(roll.y);
      // As the foot rolls, support shifts from the flat disc to its rim.
      const down=-sin(roll.y),flat=cos(roll.y);
      let support=0;
      for(const [y,r] of padRings) support=Math.max(support,.036*r*down-y*flat);
      const height=toe*down+pad*flat+support;
      heel.x=mix(.54-roll.z,heel.x,lift);
      heel.z=mix(contactZ+travelled+reach+span*cos(roll.x),heel.z,lift);
      // Accelerate away from the road, matching the free heel track
      // near .214 without a second dip just after toe-off.
      const off=clamp((p-.156)/.058);
      const clearance=.001+.0835*off*off;
      heel.y=mix(height+clearance+span*sin(roll.x)-root.position.y,heel.y,smooth((p-.197)/.017));
    }
    const breath=(sin(time*4.3)+.21*sin(time*8.6))*.009*(1-smooth(p*10)+smooth((p-.9)*10));
    body.scale.set(1+breath*.52,1+breath*1.9,1);
    body.rotation.x=torso.y;
    body.position.set(0,torso.x+breath+.35*(1-cos(torso.y)),torso.z-.35*sin(torso.y));
    body.updateMatrix();
    hip.set(.212,.337,.355).applyMatrix4(body.matrix);
    belly.set(0,.37,-.38).applyMatrix4(body.matrix);
    hindPose(hip,heel,knee,ankle,roll,axis,pole);
    hind.bend(hip,knee,heel,ankle);
    shoulder.set(.307,.321,-.306).applyMatrix4(body.matrix);
    bendJoint(shoulder,wrist,elbow,humerus,forearmLength,axis,pole.set(.75,-.34,1));
    const reach=smooth((shoulder.distanceTo(wrist)-.34)/.31);
    const handFan=mix(digits.z,1,smooth((p-.73)/.147));
    const fold=smooth((p-.16)/.17)*(1-smooth((p-.51)/.24));
    for(let j=0;j<2;j++){
      const s=j===0?-1:1;
      const [arm,forearm,foot,hand]=legs[j];
      for(const point of [shoulder,ankle,elbow,wrist]) point.x=s*Math.abs(point.x);
      link(arm,shoulder,elbow,1.045-.13*reach);
      link(forearm,elbow,wrist,1.02-.07*reach);
      foot.position.copy(ankle);
      hand.position.copy(wrist);
      foot.rotation.x=roll.y;
      hand.rotation.x=digits.y;
      hand.scale.x=s*handFan;
      foot.scale.x=s;
      foot.morphTargetInfluences[0]=fold;
    }
  }
  pose(0,0);
  return {root,pose};
}
