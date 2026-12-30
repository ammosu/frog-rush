import * as T from 'three'

// Fine noise in road coordinates breaks the reflection into rippled strips.
// Both directions of traffic sample the same fixed patch of asphalt.
function roadGrain(){
 const bytes=new Uint8Array(256*256*4)
 let seed=137
 for(let i=0;i<bytes.length;i++){
  seed=seed*16807%2147483647;bytes[i]=seed%256
 }
 const t=new T.DataTexture(bytes,256,256)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}
export const grain=roadGrain()
function lens(){
 const cv=document.createElement('canvas');cv.width=cv.height=128
 const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [t,a] of [[0,1],[.09,.78],[.24,.37],[.49,.123],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')')
 c.fillStyle=g;c.fillRect(0,0,128,128)
 return new T.CanvasTexture(cv)
}
const glow=lens()
function halo(root,x,y,z,w,h,color,opacity){
 const m=new T.Sprite(new T.SpriteMaterial({map:glow,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 m.position.set(x,y,z);m.scale.set(w,h,1);m.renderOrder=4;root.add(m)
}

// Only the nearest lane can light the frog. Keep the moving highlights
// local to wet skin rather than adding another light to every vehicle.
export function reflectLamps(root){
 const source={value:new T.Vector3()},radiance={value:new T.Vector3()}
 const materials=new Set()
 root.traverse(o=>{if(o.material?.isMeshStandardMaterial)materials.add(o.material)})
 function addLamp(s){
  s.uniforms.passSource=source
  s.uniforms.passRadiance=radiance
  s.fragmentShader='uniform vec3 passSource,passRadiance;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 ray=passSource+vViewPosition;
   vec3 incoming=ray*inversesqrt(max(.0001,dot(ray,ray)));
   vec3 viewDir=normalize(vViewPosition);
   float lit=max(dot(normal,incoming),0.);
   float glint=max(0.,dot(reflect(-incoming,normal),viewDir));
   float grazing=1.-max(0.,dot(normal,viewDir));
   outgoingLight+=passRadiance*lit*(diffuseColor.rgb*.62+
    vec3(.06+.83*grazing*grazing+2.4*pow(glint,32.)));
   #include <opaque_fragment>
  `)
 }
 for(const mat of materials){
  const shadeSkin=mat.onBeforeCompile
  // Apply the same fold shadows to lamp reflections as to street lighting.
  mat.onBeforeCompile=s=>{addLamp(s);shadeSkin(s)}
 }
 return (v,cam,reduced)=>{
  radiance.value.setScalar(0)
  if(!v?.root.visible)return
  const {x,y,z,w}=v.lamps
  const local=-v.dir*v.root.position.x
  const head=local>(x+z)*.5
  const ahead=head?local-x:z-local
  const gap=root.position.z-v.z
  const gain=T.MathUtils.smoothstep(ahead,-1.45,.54)*
   (1-T.MathUtils.smoothstep(ahead,.56,head?6.8:4.3))*
   T.MathUtils.smoothstep(gap,.05,1.85)*(1-T.MathUtils.smoothstep(gap,2.5,4.95))
  if(!gain)return
  source.value.set(v.root.position.x+v.dir*(head?x:z),head?y:w,v.z+v.lampEdge)
   .applyMatrix4(cam.matrixWorldInverse)
  if(head)radiance.value.set(1,.86,.64)
  else radiance.value.set(1,.048,.009)
  radiance.value.multiplyScalar(gain*(reduced?.32:1))
 }
}

// A vertical slice through the near headlamp. The cone moves with the
// vehicle but the drops cross it in street coordinates, in either lane
// direction. Sample a different part of the grain tile in every lane.
function lampRain({bike,dir},[density,rate,wind,,length],front,h){
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:dir>0?T.FrontSide:T.BackSide,
  uniforms:{grain:{value:grain},clock:{value:0},wind:{value:wind},
   fall:{value:rate*11},amount:{value:density},streak:{value:length},
   height:{value:h},pitch:{value:bike?.295:.145}},
  vertexShader:`
   varying vec3 street;
   varying float along,visibility;
   void main(){
    street=(modelMatrix*vec4(position,1.)).xyz;
    float range=cameraPosition.z-street.z;
    visibility=smoothstep(1.25,3.6,range)*(1.-smoothstep(8.,18.,range));
    along=uv.x*7.;
    gl_Position=visibility>0.?projectionMatrix*viewMatrix*vec4(street,1.):vec4(2.,2.,2.,1.);
   }`,
  fragmentShader:`
   uniform sampler2D grain;
   uniform float clock,wind,fall,amount,streak,height,pitch;
   varying vec3 street;
   varying float along,visibility;
   void main(){
    float y=street.y-height+along*pitch;
    float width=.16+along*(y>0.?.154:.26);
    float cone=exp(-y*y/(width*width))*(1.-smoothstep(2.2,7.,along))*
     smoothstep(0.,.15,along)*smoothstep(0.,.42,street.y)*visibility;
    // Constant x + wind*y follows one drop. The projected footprint
    // broadens on small screens, preserving energy in subpixel streaks.
    vec2 cell=vec2(street.x+wind*street.y,street.y+clock*fall)*vec2(9.,2.);
    float pixel=clamp(fwidth(cell.x),.056,.52);
    vec4 seed=texelFetch(grain,(ivec2(floor(cell))+ivec2(int(street.z*13.),0))&255,0);
    vec2 delta=fract(cell)-mix(vec2(.24,.25),vec2(.76,.75),seed.xy);
    float line=(1.-smoothstep(0.,.046+.6*pixel,abs(delta.x)))*
     (1.-smoothstep(.025,.175*streak,abs(delta.y)))*min(1.,.12/pixel);
    float drops=line*step(seed.z,amount*1.32)*(.48+.52*seed.w);
    float veil=texture2D(grain,street.xy*vec2(.013,.023)+vec2(.012,.018)*clock).g;
    float alpha=cone*((.135+.115*veil)*(.79+amount)/(1.+along*.72)+drops*.94);
    gl_FragColor=vec4(1.,.94,.81,min(.89,alpha));
   }`
 })
 const beam=new T.Mesh(new T.PlaneGeometry(7,h+1.45),mat)
 beam.position.set(front+3.5,(h+1.45)*.5,dir*(bike?.19:1.13))
 beam.renderOrder=2
 return beam
}

export function wetRoad(v,color,rain,signs){
 const {root,bike,dir,axle}=v
 const tyreEdge=bike?.125:1.296
 const z=dir*(bike?.26:1.396)
 const front=bike?1.331:3.38,rear=bike?-2.029:-3.29,h=bike?2.414:1.248,r=bike?1.549:1.345
 v.lamps=new T.Vector4(front,h,rear,r)
 v.lampEdge=Math.abs(z)
 const beam=lampRain(v,rain,front,h)
 root.add(beam)
 for(const [x,y,c] of [[front,h,0xffebbc],[rear,r,0xff1905]]){
  halo(root,x,y,z,1.62,1.24,c,.72)
  halo(root,x,y,z,2.4,.137,c,.49)
 }
 if(!bike)halo(root,3.66,1.193,-dir*.927,1.33,.98,0xfff9e6,.51)

 // Intersect the viewing ray below the road with a virtual vehicle side.
 // This preserves perspective on approach and on the way past each lane.
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{...signs,paint:{value:new T.Color(color)},grain:{value:grain},
   axle:{value:axle},edge:{value:Math.abs(z)},radius:{value:v.R},
   speed:{value:v.speed},tyreEdge:{value:tyreEdge},
   lamps:{value:v.lamps}},
  vertexShader:`
   varying vec3 p,eye;
   varying vec2 asphalt,screen;
   void main(){
    // All vehicles are rigid and level. Compute the camera in the
    // individual car's frame even when neighbours share this material.
    vec3 delta=cameraPosition-modelMatrix[3].xyz;
    eye=vec3(dot(delta,modelMatrix[0].xyz),cameraPosition.y,dot(delta,modelMatrix[2].xyz));
    p=position;
    vec4 world=modelMatrix*vec4(position,1.);
    asphalt=world.xz;
    gl_Position=projectionMatrix*viewMatrix*world;
    screen=gl_Position.xw;
   }`,
  fragmentShader:`
   varying vec3 p,eye;
   varying vec2 asphalt,screen;
   uniform sampler2D neon;
   uniform float crop;
   uniform vec3 paint;
   uniform vec4 lamps;
   uniform sampler2D grain;
   uniform float edge,axle,radius,speed,tyreEdge;
   float gauss(vec2 q){return exp(-dot(q,q));}
   // Age of the displaced film at this patch of asphalt. The rear wheel
   // cuts through the front wheel's wake instead of resetting its phase.
   vec2 wake(float behind,float lateral,float rough){
    float age=max(0.,behind/speed);
    float strength=smoothstep(.02,.39,behind)*(1.-smoothstep(.09,.65,age));
    float crest=lateral-age*(2.27-1.41*age)+rough*(.062+.22*age);
    float width=.055+.109*age;
    float ridge=1.-smoothstep(.0,width,abs(crest));
    float echo=1.-smoothstep(.0,width*.73,abs(crest+.075+.13*age));
    float track=1.-smoothstep(.06,.23,abs(lateral+.1));
    return strength*vec2(ridge+echo*.49,track);
   }
   void main(){
    float side=sign(eye.z);
    float d=p.z*side-edge;
    float dist=max(.12,abs(eye.z)-p.z*side);
    float halfLength=axle+.59*edge+.58;
    float contact=gauss(vec2((abs(p.x)-axle)/.52,(abs(p.z)-edge+.14)/.45));
    float shadow=(1.-smoothstep(halfLength-.76,halfLength+.42,abs(p.x)))*
     (1.-smoothstep(edge*.7,edge+.49,abs(p.z)));
    float shade=min(.94,contact*.86+shadow*.73);
    vec4 n=texture2D(grain,asphalt*vec2(.29,.92));
    vec4 m=texture2D(grain,asphalt*vec2(.068,.31));
    float lateral=p.z*side-tyreEdge;
    // The fine asphalt samples average to grey at grazing angles. A
    // coarser water map keeps the two ripples broken even at phone size.
    vec2 film=texture2D(grain,asphalt*vec2(.027,.054)).rg;
    float rough=n.g-.5+(m.b-.5)*.71+(film.r-.5)*1.62;
    vec2 frontWake=wake(axle-p.x,lateral,rough);
    vec2 rearWake=wake(-axle-p.x,lateral,rough);
    float water=(1.-smoothstep(.38,1.95,abs(asphalt.x)));
    float churn=(.56+.44*water)*mix(.69,1.,step(1.,edge))*
      (1.-smoothstep(6.3,7.7,-p.x))*(1.-smoothstep(9.,19.,abs(eye.z)));
    float foam=churn*(frontWake.x+rearWake.x)*smoothstep(.19,.69,film.g);
    // A small bow wave curls from the front of each car contact patch
    // into the lateral wake. Keep the inner rubber footprint dark.
    if(edge>1. && lateral>-.1 && lateral<.73){
     float bow=abs(p.x)-axle-sign(p.x)*(.21-lateral*(.24+1.32*lateral));
     float lip=1.-smoothstep(.01,.102+.12*lateral,abs(bow+.12*rough));
     lip*=smoothstep(-.1,.04,lateral)*(1.-smoothstep(.18,.73,lateral));
     foam+=churn*lip*mix(.61,1.,step(0.,p.x))*smoothstep(.17,.74,film.r);
    }
    shade=min(.95,shade+.32*churn*max(frontWake.y,rearWake.y));
    // Smooth puddles keep narrow lamp cores, coarse patches scatter
    // them across the road. Both stay fixed as traffic moves.
    float pool=smoothstep(.29,.73,m.a*.74+n.a*.26);
    float scatter=((n.r-.5)*.86+(m.g-.5)*.68)*(1.-.59*pool+.82*foam);
    vec2 q=vec2(p.x+(p.x-eye.x)*d/dist,eye.y*d/dist);
    // The lower rim has a shorter optical path than the headlamps.
    // Keep a broken arc on smooth water and let it dissolve in rough patches.
    vec2 wheel=q+vec2(scatter,(n.g-.5)*.67+(m.b-.5)*.39)*(.23+max(0.,q.y)*.88);
    float radial=length(vec2(abs(wheel.x)-axle,wheel.y-radius));
    q+=vec2(scatter,(n.g-.5)*.69+(m.b-.5)*.45)*(.32+clamp(q.y,0.,2.));
    float fade=smoothstep(-.23,.23,d)*(1.-smoothstep(1.3,2.73,q.y))*(1.-smoothstep(4.3,6.9,d));
    float body=(1.-smoothstep(halfLength-.46,halfLength,abs(q.x)))*
     smoothstep(.08,.63,q.y)*(1.-smoothstep(1.44,2.24,q.y));
    float nearLane=1.-smoothstep(6.,16.,abs(eye.z));
    float clarity=(1.-smoothstep(.18,1.16,q.y))*(.24+.76*nearLane);
    float tyre=mix(1.-smoothstep(.48,.91,length(vec2(abs(q.x)-axle,q.y-radius))),
     1.-smoothstep(radius-.093,radius+.12,radial),clarity);
    float wet=clamp(.44+pool*.29+(n.b-.5)*1.04+(m.r-.5)*.66,.03,1.);
    float white=gauss((q-lamps.xy)/vec2(.31,.66))+.32*gauss((q-lamps.xy)/vec2(.67,1.17));
    float red=gauss((q-lamps.zw)/vec2(.34,.6))+.45*gauss((q-lamps.zw)/vec2(.73,1.33));
    // Paired pools under the car lamps merge as their beams diverge.
    float ahead=p.x-lamps.x;
    float track=abs(p.z)-max(0.,edge-.33);
    float spread=.43+.22*max(0.,ahead);
    float beam=gauss(vec2((ahead-2.36)/2.53,track/spread))*
     smoothstep(.0,1.23,ahead)*(1.-smoothstep(5.,6.5,ahead));
    float stop=gauss(vec2((p.x-lamps.z+.36)/1.14,p.z/(edge+.63)));
    vec3 head=vec3(1.,.86,.63),tail=vec3(1.,.035,.008);
    white+=pool*gauss((q-lamps.xy)/vec2(.135,1.16));
    red+=pool*gauss((q-lamps.zw)/vec2(.17,1.04));
    float occlusion=(1.-.98*smoothstep(.17,.78,contact))*(1.-.67*tyre*fade);
    vec3 light=wet*((white*head+red*tail)*1.45*fade+beam*head*(.25+.48*pool)+stop*tail*.43)*occlusion;
    // Grazing spill from the lamps onto the spray and nearby rough film.
    // The specular image itself can fall below the bottom of the frame.
    float rearGlow=gauss(vec2((p.x-lamps.z+.18)/.93,(lateral-.34)/1.14));
    float frontGlow=gauss(vec2((p.x-lamps.x-.29)/.78,(lateral-.33)/1.05));
    vec3 spill=rearGlow*tail+frontGlow*head;
    float flecks=smoothstep(.32,.81,n.b*.49+m.r*.34+film.r*.17);
    light+=spill*wet*(.046+.254*flecks)*smoothstep(-.17,.27,lateral)*occlusion;
    // Only sample the sign strip for raised wake crests. Use explicit
    // LOD since adjacent fragments may be outside the crest entirely.
    if(foam>.001){
     float u=.5+.5*crop*screen.x/max(.1,screen.y);
     vec3 signLight=textureLod(neon,vec2(u,.5),0.).rgb;
     vec3 rim=mix(vec3(.28,.55,.71),vec3(.12)+signLight,.54*max(signLight.r,max(signLight.g,signLight.b)));
     light+=foam*(rim+spill*1.35)*(.061+1.21*flecks*flecks);
    }
    float metal=(1.-smoothstep(.014,.082,abs(radial-.43)))*(.1+.77*pool)*clarity;
    vec3 tint=(paint*body*.36*(1.-tyre)+metal*vec3(.095,.136,.15))*fade*wet;
    float strength=max(max(light.r,light.b),body*fade*wet*.36);
    float alpha=clamp(shade+strength+tyre*fade*(.36+.17*clarity),0.,1.);
    if(alpha<.012)discard;
    gl_FragColor=vec4((tint+light)/max(.24,alpha),alpha);
    #include <colorspace_fragment>
   }`
 })
 const plane=new T.Mesh(new T.PlaneGeometry(20,16).rotateX(-Math.PI/2),mat)
 plane.position.y=.006;plane.renderOrder=-2;root.add(plane)
 const spray=makeSpray(v,tyreEdge,signs)
 root.add(spray)
 v.updateWet=(cam,time,pixels)=>{
  beam.material.uniforms.clock.value=time
  spray.material.uniforms.time.value=time
  spray.material.uniforms.pixels.value=pixels
  if(v.uturn)spray.material.uniforms.speed.value=Math.max(1,v.velocity??v.speed)
  spray.visible=v.velocity!==0&&Math.abs(v.z-cam.position.z)<21
 }
}

// Each point represents an independent droplet or a soft patch of mist.
// Emission is tied to elapsed time, so a long frame cannot leave a gap.
function makeSpray({bike,axle,speed,dir,lamps,R},tyreEdge,signs){
 const samples=[]
 const perAxle=bike?384:896
 for(const a of [-1,1])for(let i=0;i<perAxle;i++)
  samples.push(a*axle,Math.random(),Math.random(),Math.random(),Math.random(),i%6?0:1)
 // The exposed rear tread carries a thin sheet up behind the scooter.
 // Reuse shuffled samples so the extra droplets don't reseed other lanes.
 if(bike)for(let i=0;i<384;i++){
  const k=i*6
  samples.push(-axle,samples[k+4],samples[k+3],samples[k+1],samples[k+2],2)
 }
 // The wide car tread squeezes water sideways at its leading edge.
 // Reorder existing seeds from both axles, keeping one draw per vehicle.
 if(!bike)for(let i=0;i<2*perAxle;i+=3){
  const k=i*6
  samples.push(samples[k],samples[k+4],samples[k+3],samples[k+1],samples[k+2],3)
 }
 const geo=new T.BufferGeometry(),buf=new T.InterleavedBuffer(new Float32Array(samples),6)
 geo.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0))
 geo.setAttribute('seed',new T.InterleavedBufferAttribute(buf,3,3))
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{...signs,time:{value:0},pixels:{value:720},speed:{value:speed},dir:{value:dir},grain:{value:grain},
   edge:{value:tyreEdge},power:{value:bike?.69:1},lamps:{value:lamps},radius:{value:R}},
  vertexShader:`
   attribute vec3 seed;
   uniform sampler2D neon;
   uniform float crop;
   varying vec3 reflected;
   varying vec4 mist;
   varying vec2 axis;
   varying vec3 patchUV;
   uniform float time,dir,speed,pixels,edge,power,radius;
   uniform vec4 lamps;
   void main(){
    // Reconstruct the tyre's road coordinate at emission, not its current
    // position. Both axles hit the same pool and airborne drops keep their
    // launch velocity after the wheel leaves it. Local +X is always forward.
    bool tread=seed.z==2.,bow=seed.z==3.;
    // Allow the fastest jet to complete its flight and short rebound.
    float cycle=(bow?.41:tread?.54:.68)+.14*seed.x;
    float age=fract(time/cycle+position.y)*cycle;
    float angle=tread?.24+.46*position.z:0.;
    // Rolling without slip, the pickup point precedes release by R*angle.
    float lead=bow?radius*(.23+.16*seed.y):0.;
    float origin=dir*modelMatrix[3].x+position.x-speed*age-radius*angle+lead;
    float pool=1.-smoothstep(.38,1.95,abs(origin));
    float rear=step(position.x,0.);
    float energy=power*mix(.91,1.,rear)*clamp(.82+.022*speed,1.,1.12);
    float lift=energy*(3.3+5.35*position.z)*mix(.61,1.,pool);
    float fog=seed.z==1.?1.:0.;
    float life=mix(lift/17.,.51+.06*seed.y,fog);
    float height=0.,offset=.117;
    float drift=speed*(.43+.51*seed.x);
    float push=(.5+1.46*seed.y)*power;
    if(bow){
     // The front tyre clears a path, leaving less water for the rear.
     // Faster sideways jets also travel further forward along the road.
     float pressure=clamp(speed*.106,.78,1.16)*mix(.74,1.,pool)*(1.-.18*rear);
     offset=-lead;
     drift=speed*(.81-.82*seed.x);
     push=pressure*(2.4+1.65*seed.x+.81*seed.y);
     lift=pressure*(2.35+2.66*position.z);
     life=lift/17.;
    }else if(tread){
     // Tangential release above ground. Solve the flight to the asphalt
     // with the same gravity (34 scene units/s²) as the contact spray.
     float launch=min(speed,11.)*sin(angle)*(.77+.22*seed.y);
     offset=radius*sin(angle);
     drift=speed*cos(angle);
     push=.28+1.23*seed.x;
     height=radius*(1.-cos(angle));
     life=(launch+sqrt(launch*launch+68.*height))/34.;
    }
    float rebound=.19*life*(1.-fog);
    if(age>=life+rebound){
     gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
    }
    float t=min(age/life,1.);
    float rise=mix(lift*life*.25,(.19+.66*position.z)*energy*(.47+.53*pool),fog);
    if(tread)rise=34.*life*life/8.;
    float vy=(4.*rise*(1.-2.*t)-height)/life;
    float y=.019+height*(1.-t)+rise*4.*t*(1.-t);
    // After impact, the droplet loses most of its horizontal momentum.
    // Preserve the original strike point as the car continues moving.
    float since=max(0.,age-life);
    if(age>=life){
     float gravity=8.*rise/(life*life);
     y+=.5*gravity*since*(rebound-since);
     vy=gravity*(.5*rebound-since);
    }
    // Leave a narrow dark footprint between the contact patch and the fan.
    float travel=age-.76*since;
    vec3 p=vec3(position.x-offset-drift*travel-speed*.76*since,y,dir*(edge+push*travel));
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    float scale=pixels/max(1.,-v.z);
    float size=mix((.043+.067*seed.y)*(.84+.32*pool),.19+.53*t,fog);
    if(bow)size=(.046+.058*seed.y)*(1.-.4*t);
    if(tread)size=.053+.076*seed.x;
    gl_PointSize=clamp(size*scale,1.1,84.);
    // Orient streaks by projected world velocity, including depth motion.
    float drag=age>=life?.24:1.;
    vec3 velocity=mat3(modelViewMatrix)*vec3((speed-drift)*drag,vy,dir*push*drag);
    vec2 streak=velocity.xy+v.xy*velocity.z/max(.1,-v.z);
    axis=length(streak)>.001?normalize(streak):vec2(1.,0.);
    patchUV=vec3(seed.xy,bow?1.:0.);
    float fade=mix(1.-smoothstep(.48,1.19,age/life),1.-smoothstep(.32,1.,t),fog);
    if(tread)fade*=.38+1.12*pool;
    if(bow)fade*=(.36+.46*pool)*(1.-.18*rear)*(1.-smoothstep(8.,15.,-v.z));
    // Only the part of the fan passing beneath the lens catches its
    // colour. Fast droplets leave the red pool before they land.
    vec2 gap=(p.xy-mix(lamps.xy,lamps.zw,rear))*vec2(.62,.72);
    float glow=exp(-dot(gap,gap)-.53*push*travel);
    float u=.5+.5*crop*gl_Position.x/max(.1,gl_Position.w);
    reflected=texture2D(neon,vec2(u,.5)).rgb*(1.-glow)*(1.-smoothstep(8.,17.,-v.z));
    mist=vec4(glow,fog,rear,fade*(.45+.55*pool)*(.56+.44*position.z)*smoothstep(0.,.071,t));
   }`,
  fragmentShader:`
   varying vec4 mist;
   varying vec3 reflected;
   varying vec2 axis;
   varying vec3 patchUV;
   uniform sampler2D grain;
   void main(){
    vec2 q=(gl_PointCoord-.5)*vec2(2.,-2.);
    vec2 uv=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x)));
    // Break up the sheet into thin streamers and flecks. The noise
    // travels with each point so the texture doesn't crawl at rest.
    vec2 noise=texture2D(grain,patchUV.xy+uv*mix(.021,.091,mist.y)).rg;
    uv.y*=mix(4.3-2.45*patchUV.z,1.,mist.y);
    float a=1.-smoothstep(.01,1.,dot(uv,uv));
    a*=mix(.93,.193,mist.y)*mist.w;
    a*=smoothstep(.14,.79,noise.x)*1.5;
    vec3 lamp=mix(vec3(1.,.96,.76),vec3(1.,.33,.16),mist.z);
    vec3 tint=mix(vec3(.63,.79,.92),lamp,min(1.,mist.x*(.95+.61*mist.y)));
    float peak=max(reflected.r,max(reflected.g,reflected.b));
    tint+=mix(.63,.41,mist.y)*(reflected-.53*peak);
    a*=.93+.56*mist.x;
    tint+=(noise.y-.42)*.61+.19*(1.-mist.y)*smoothstep(.0,.62,uv.y);
    // The low, sideways jet reflects dark asphalt below a bright upper lip.
    tint*=1.-patchUV.z*(.47-.68*smoothstep(-.21,.37,q.y));
    gl_FragColor=vec4(tint,a);
   }`
 })
 let spray=new T.Points(geo,mat)
 spray.frustumCulled=false;spray.renderOrder=3
 return spray
}

