import * as T from 'three'
import {rain,signPalette,streetWidth} from './street-weather'
import {grain} from './wet'

// Horizontal radiance of the shop fronts, in the same crop as the street.
// Build once per city. The tyre spray samples this strip at its projected
// position too, so droplets pass through the same colours as the puddles.
function bakeSigns(map,level){
 const {data,width}=map.image
 data.fill(0)
 for(const [u,size,hex] of signPalette(level)){
  const rgb=new T.Color(hex).toArray()
  for(let i=0;i<width;i++){
   const x=((i+.5)/width-u)*1.75/size
   const energy=.71*Math.exp(-31*x*x)+.29*Math.exp(-3.8*x*x)
   for(let k=0;k<3;k++){
    const j=i*4+k
    data[j]=Math.min(255,data[j]+Math.round(255*energy*rgb[k]))
   }
   data[i*4+3]=255
  }
 }
 map.needsUpdate=true
}

export function neonFilm(scene){
 const strip=new T.DataTexture(new Uint8Array(1024*4),1024,1)
 strip.magFilter=strip.minFilter=T.LinearFilter
 const signs={neon:{value:strip},crop:{value:1}}
 const clock={value:0},weather={value:new T.Vector2()}
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{...signs,clock,weather,grain:{value:grain}},
  vertexShader:`
   varying vec2 road,screen;
   void main(){
    vec4 world=modelMatrix*vec4(position,1.);
    road=world.xz;
    gl_Position=projectionMatrix*viewMatrix*world;
    screen=gl_Position.xw;
   }`,
  fragmentShader:`
   varying vec2 road,screen;
   uniform sampler2D grain,neon;
   uniform float clock,crop;
   uniform vec2 weather;
   void main(){
    // Match the rough patches and clear pools in the vehicle reflections.
    vec4 n=texture2D(grain,road*vec2(.29,.92));
    vec4 m=texture2D(grain,road*vec2(.068,.31));
    float pool=smoothstep(.29,.73,m.a*.74+n.a*.26);
    // Rotate the slope of each small facet without sliding its footprint
    // along the ground. Larger ripples travel with the local crosswind.
    vec4 facets=texture2D(grain,road*vec2(.019,.143));
    vec2 wind=vec2(weather.y*.006,.0017)*clock;
    vec2 swell=texture2D(grain,road*vec2(.007,.038)-wind).rg-.5;
    float phase=clock*4.6+swell.x*3.;
    float wave=dot(facets.rg-.5,vec2(cos(phase),sin(phase)));
    float slope=wave*(.41+.46*weather.x)+.64*swell.y+.48*(m.g-.5);
    float u=.5+.5*crop*screen.x/screen.y;
    vec3 source=texture2D(neon,vec2(u+slope*(.06-.04*pool),.5)).rgb;
    float d=cameraPosition.z-road.y;
    float fade=smoothstep(2.2,3.7,d)*(1.-smoothstep(8.,17.,d));
    float peak=max(source.r,max(source.g,source.b));
    float grit=.48*n.b+.52*m.r;
    float ridge=1.-smoothstep(.0,.18,abs(slope-.14));
    float flash=ridge*smoothstep(.32,.78,grit)*(.18+.82*pool);
    float amount=fade*peak*(flash*.56+.072*pool);
    gl_FragColor=vec4(source/max(.02,peak)+.16*flash,amount);
    #include <colorspace_fragment>
   }`
 })
 const plane=new T.Mesh(new T.PlaneGeometry(1,17).rotateX(-Math.PI/2),material)
 plane.renderOrder=-5
 scene.add(plane)
 let current=-1
 return {signs,update(level,W,H,zoom,cam,time,reduced){
  if(current!==level){
   bakeSigns(strip,level)
   current=level
  }
  const [density,rate,wind]=rain[level]
  signs.crop.value=W/(streetWidth(level,W,H)*zoom)
  weather.value.set(density,wind)
  clock.value=reduced?0:time*rate
  plane.scale.x=36/cam.projectionMatrix.elements[0]
  plane.position.z=cam.position.z-8.5
 }}
}
