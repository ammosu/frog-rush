import * as T from 'three'
import {grain} from './wet'

// Share the live vertex buffers. Sample every fourth row and column
// for the broad forms, keeping the original articulated toes.
function mirrorLayer(root){
 const meshes=[]
 root.traverse(o=>{if(o.isMesh)meshes.push(o)})
 const cache=new Map()
 for(const mesh of meshes){
  const g=mesh.geometry
  if(!g.userData.grid){
   if(mesh.material.userData.reflectToes)mesh.layers.enable(30)
   continue
  }
  if(!cache.has(g)){
   const {nx,ny,flip}=g.userData.grid
   const geo=new T.BufferGeometry(),indices=[]
   for(let y=0;y<ny;y+=4)for(let x=0;x<nx;x+=4){
    const a=y*(nx+1)+x,b=a+Math.min(4,nx-x)
    const c=a+Math.min(4,ny-y)*(nx+1),d=c+b-a
    indices.push(...(flip?[a,c,b,c,d,b]:[a,b,c,c,b,d]))
   }
   geo.setIndex(indices)
   for(const [name,attr] of Object.entries(g.attributes))geo.setAttribute(name,attr)
   geo.boundingSphere=g.boundingSphere
   cache.set(g,geo)
  }
  const proxy=new T.Mesh(cache.get(g),mesh.material)
  proxy.layers.set(30)
  mesh.add(proxy)
 }
}

// A fan from each foot. Project both ends of the shutter interval so
// the streaks follow the low camera, including motion towards the lens.
function footSpray(scene,{age,left,right,strike}){
 const positions=[],velocities=[]
 let seed=617
 const sample=()=> (seed=seed*16807%2147483647)/2147483647
 for(const side of [-1,1])for(let i=0;i<96;i++){
  const a=(sample()-.43)*4.3
  const x=side*Math.cos(a),z=Math.sin(a)
  const speed=.67+sample()*1.96
  positions.push(side*.48+x*.124,sample()*.039,.34+z*.124)
  velocities.push(x*speed,1.05+3.29*sample()**1.7,z*speed)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('launch',new T.Float32BufferAttribute(velocities,3))
 const focal={value:1}
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{age,left,right,focal,strike},
  vertexShader:`
   attribute vec3 launch;
   uniform float age,focal,strike;
   uniform vec3 left,right;
   varying vec2 axis;
   varying vec4 tint;
   varying float aspect;
   void main(){
    // Vary the fan at each crossing without advancing any random state.
    float phase=fract(position.y*411.+strike*.137);
    float t=age-position.y;
    vec3 velocity=launch*vec3(.83+.34*phase,.87+.14*phase,1.19-.38*phase);
    float life=velocity.y/14.;
    if(t<0.||t>life){
     gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
    }
    vec3 p=vec3(position.x,.012,position.z)+velocity*t;
    p.y-=14.*t*t;
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    vec3 speed=mat3(modelViewMatrix)*(velocity-vec3(0.,28.*t,0.));
    vec2 projected=speed.xy+v.xy*speed.z/max(.1,-v.z);
    float size=focal/max(1.,-v.z);
    float width=max(1.7,size*(.009+.007*launch.y/4.34));
    gl_PointSize=min(36.,width+length(projected)*size*.012);
    aspect=gl_PointSize/width;
    axis=projected/max(.0001,length(projected));
    vec3 lamp=mix(left,right,smoothstep(-.94,.94,p.x));
    tint=vec4(mix(vec3(.79,.91,1.),lamp,.47),(.4+.13*launch.y)*
     smoothstep(0.,.016,t)*(1.-smoothstep(.57,1.,t/life)));
   }`,
  fragmentShader:`
   varying vec2 axis;
   varying vec4 tint;
   varying float aspect;
   void main(){
    vec2 p=(gl_PointCoord-.5)*vec2(2.,-2.);
    vec2 q=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x))*aspect);
    float a=(1.-smoothstep(.05,1.,dot(q,q)))*tint.a;
    gl_FragColor=vec4(tint.rgb+.24*smoothstep(.0,.5,q.x),a);
   }`
 })
 const beads=new T.Points(geo,mat)
 beads.renderOrder=3
 beads.frustumCulled=false
 scene.add(beads)
 return (z,pixels,x)=>{
  beads.visible=age.value<.36
  beads.position.set(x,0,z)
  focal.value=pixels
 }
}

// A second eye below the asphalt sees the frog's underside. Only render
// the angular region around the feet, independent of display resolution.
export function frogWater(scene,root,lights){
 const eye=new T.PerspectiveCamera(36,1.5,.1,12)
 eye.layers.set(30)
 mirrorLayer(root)
 const target=new T.WebGLRenderTarget(240,160)
 const uniforms={
  mirror:{value:target.texture},grain:{value:grain},project:{value:new T.Matrix4()},
  lift:{value:0},age:{value:1},strikeX:{value:0},strike:{value:0},
  left:{value:lights[0].color},right:{value:lights[1].color}
 }
 const mat=new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,
  vertexShader:`
   uniform mat4 project;
   varying vec4 reflected;
   varying vec2 road;
   void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    road=p.xz;
    reflected=project*p;
    gl_Position=projectionMatrix*viewMatrix*p;
   }`,
  fragmentShader:`
   varying vec4 reflected;
   varying vec2 road;
   uniform sampler2D mirror,grain;
   uniform float lift,age,strike,strikeX;
   uniform vec3 left,right;
   void main(){
    vec2 uv=.5+.5*reflected.xy/reflected.w;
    vec4 grit=texture2D(grain,road*vec2(.29,.92));
    vec4 film=texture2D(grain,road*vec2(.068,.31));
    float pool=smoothstep(.29,.73,film.a*.74+grit.a*.26);
    float rough=1.-.65*pool;
    vec2 noise=grit.rg-.5+.72*(film.bg-.5);
    vec2 warp=noise*vec2(.024,.083)*rough*(1.+lift);
    // Two expanding waves pinned to the landing site, even on a fast
    // second jump. Break the crests over the same grit as the tyres.
    float wave=(1.-smoothstep(.0,.42,age))*smoothstep(0.,.025,age);
    float trough=0.,shine=0.;
    vec3 stripe=vec3(0.);
    if(wave>0.){
     for(int i=0;i<2;i++){
      vec2 delta=road-vec2(strikeX+(i==0?-.48:.48),strike+.34);
      float d=length(delta);
      vec2 normal=delta/max(.001,d);
      float gap=d-(.11+1.86*age)+.028*noise.y;
      float crest=wave*(1.-smoothstep(0.,.077,abs(gap)));
      float dip=wave*(1.-smoothstep(0.,.06,abs(gap+.092)));
      warp+=normal*vec2(.016,.05)*(crest-dip);
      trough+=dip;
      float rim=crest*(.38+.38*noise.x+.28*(1.-smoothstep(.0,.016,abs(gap))));
      shine+=rim;
      stripe+=rim*(mix(left,right,.5+.5*normal.x)+.21);
     }
    }
    uv+=warp;
    vec2 blur=vec2(.003,.014)*rough;
    vec4 image=.5*texture2D(mirror,uv)+.25*(texture2D(mirror,uv-blur)+texture2D(mirror,uv+blur));
    float margin=max(abs(uv.x-.5),abs(uv.y-.5));
    float wet=clamp(.47+.39*pool+(grit.b-.5)*1.1+(film.r-.5)*.74,.04,1.);
    float strength=wet*(1.-smoothstep(.42,.5,margin))*(.75-.39*lift);
    float alpha=min(.89,image.a*strength+shine*wet+.24*trough);
    if(alpha<.009)discard;
    vec3 color=(image.rgb*strength*vec3(.82,.96,.93)+stripe*wet)/alpha;
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
   }`
 })
 const spray=footSpray(scene,uniforms)
 const patch=new T.Mesh(new T.PlaneGeometry(3.4,4.8).rotateX(-Math.PI/2),mat)
 patch.renderOrder=1
 scene.add(patch)
 return (renderer,cam,age,strike,light,x=0)=>{
  patch.position.set(root.position.x,.003,root.position.z+.85)
  eye.position.copy(cam.position)
  eye.position.x=root.position.x
  eye.position.y*=-1
  eye.rotation.x=Math.atan2(cam.position.y+.49+root.position.y,cam.position.z-root.position.z)
  eye.updateMatrixWorld()
  uniforms.project.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
  uniforms.lift.value=root.position.y
  uniforms.age.value=Math.min(age,1)
  uniforms.strike.value=strike
  uniforms.strikeX.value=x
  spray(strike,renderer.domElement.height*.5*cam.projectionMatrix.elements[5],x)
  light(eye)
  renderer.setRenderTarget(target)
  renderer.render(scene,eye)
  renderer.setRenderTarget(null)
 }
}
