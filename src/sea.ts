import * as T from 'three'
import { archipelago, oceanSpan } from './islands'
import { FULL_SPEED, type Boat } from './sim'

// Keep foam in world space as the stern swings onto the next course.
const SAMPLE_COUNT = 13
function sternTrail() {
  const samples = Array.from({ length: SAMPLE_COUNT }, () => new T.Vector4())
  let last = -1,
    owner = -1
  function update(t: number, b: Boat) {
    const head = samples[0]
    head.set(
      b.x - 15 * Math.cos(b.yaw),
      b.z - 15 * Math.sin(b.yaw),
      b.speed / FULL_SPEED,
      t,
    )
    if (owner !== b.slot || t < last || t - last > 1) {
      for (const point of samples) point.copy(head)
      owner = b.slot
      last = t
    } else if (t - last >= 0.5) {
      for (let i = samples.length - 1; i > 0; i--)
        samples[i].copy(samples[i - 1])
      last = t
    }
  }
  return { samples, update }
}
const noise = `
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float n(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float fbm(vec2 p){
 return .51*n(p)+.27*n(p*2.15)+.14*n(p*4.38)+.08*n(p*9.26);
}
`
// Allocate most water vertices to the working area alongside the hull.
function waveGrid(resolution: number) {
  const g = new T.PlaneGeometry(2, 2, resolution, resolution).rotateX(
    -Math.PI / 2,
  )
  const coords = g.attributes.position
  const stretch = (a: number) => a * (44 + Math.pow(a, 6) * 1050)
  for (let i = 0; i < coords.count; i++) {
    coords.setXYZ(i, stretch(coords.getX(i)), 0, stretch(coords.getZ(i)))
  }
  return g
}

export function sea(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  fx: { glare: T.Vector4; impact: T.Vector4 },
) {
  const terrain = archipelago(scene, innerWidth >= 800)
  const trail = sternTrail()
  // A low resolution reflected silhouette. The reflected pass draws only ships.
  const reflected = new T.WebGLRenderTarget(512, 320)
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(1)
  const reflectionMatrix = new T.Matrix4()
  const look = new T.Vector3()
  const silhouette = new T.MeshBasicMaterial({
    color: 0x576b79,
    side: T.DoubleSide,
  })
  const blank = new T.Color()
  function reflect(camera: T.Camera) {
    mirror.position.copy(camera.position)
    mirror.position.y *= -1
    camera.getWorldDirection(look)
    look.y *= -1
    mirror.up.set(0, -1, 0)
    mirror.lookAt(look.add(mirror.position))
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.updateMatrixWorld()
    reflectionMatrix.multiplyMatrices(
      mirror.projectionMatrix,
      mirror.matrixWorldInverse,
    )
    const clearAlpha = renderer.getClearAlpha()
    renderer.getClearColor(blank)
    renderer.setRenderTarget(reflected)
    renderer.setClearColor(0, 0)
    scene.overrideMaterial = silhouette
    renderer.shadowMap.autoUpdate = false
    renderer.render(scene, mirror)
    renderer.shadowMap.autoUpdate = true
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
    renderer.setClearColor(blank, clearAlpha)
  }
  const uniforms = {
    t: { value: 0 },
    dusk: { value: 0 },
    ship: { value: new T.Vector4() },
    trail: { value: trail.samples },
    shore: { value: terrain.shore },
    glare: { value: fx.glare },
    impact: { value: fx.impact },
    reflection: { value: reflected.texture },
    mirrorMatrix: { value: reflectionMatrix },
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(1250, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
  varying vec3 pos;uniform float t,dusk;
  void main(){
   vec3 d=normalize(pos);
   vec3 c=mix(vec3(.91,.96,.985),vec3(.13,.51,.81),pow(max(d.y,0.),.49));
   float sun=max(dot(d,normalize(vec3(.82,.265,-.56))),0.);
   vec2 p=d.xz/(max(.001,d.y)+.075)*1.65;
   float clouds=smoothstep(.426,.715,fbm(p+vec2(.006*t,0.))+.085*fbm(p*7.3))*smoothstep(.01,.16,d.y);
   c=mix(c,vec3(1.,.995,.97),clouds*.9);
   c=mix(c,mix(vec3(1.,.62,.38),vec3(.22,.21,.46),pow(max(0.,d.y),.55))+.18*clouds,dusk);
   gl_FragColor=vec4(c+vec3(1.,.87,.67)*(.32*pow(sun,14.)+.85*pow(sun,980.)),1.);
  }`,
    }),
  )
  scene.add(sky)
  const water = new T.Mesh(
    waveGrid(innerWidth > 800 ? 256 : 176),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
 varying vec3 pos;varying vec2 slope;
 uniform float t;
 uniform vec4 ship,impact;
 void swell(vec2 k,float amplitude,float frequency){
   float angle=dot(k,pos.xz)+frequency*t;
   pos.y+=amplitude*sin(angle);
   slope+=amplitude*k*cos(angle);
 }
 void main(){
 pos=position;
 pos.xz+=ship.xy;
 slope=vec2(0.);
 swell(vec2(.31,.24),.157,1.16);
 swell(vec2(-.11,.51),.105,-1.38);
 swell(vec2(.84,-.43),.054,1.93);
 swell(vec2(.14,.065),.12,-.78);
 mat2 rot=mat2(cos(ship.z),-sin(ship.z),sin(ship.z),cos(ship.z));
 vec2 q=rot*(pos.xz-ship.xy);
 // Lift and trough on either shoulder where the bow divides the water.
 float run=15.65-q.x;
 float beam=abs(q.y);
 float crest=beam-run*.315;
 float phase=crest*2.74+.31*sin(q.x*2.+t*3.2)+.38*cos(q.x*1.4+t*3.8);
 float strength=ship.w*smoothstep(-.7,1.,run)*(1.-smoothstep(2.,29.,run));
 float fold=exp(-crest*crest*.33);
 pos.y+=strength*.31*fold*cos(phase);
 slope+=vec2(.315,sign(q.y))*rot*(-.81*sin(phase)*fold*strength);
 float band=length(pos.xz-impact.xz)-impact.y*14.;
 pos.y+=impact.w*(1.-smoothstep(.45,1.2,impact.y))*exp(-band*band*.5)*.64;

 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader:
        noise +
        `
 varying vec3 pos;varying vec2 slope;uniform float t,dusk;uniform vec4 ship;
 uniform vec4 trail[${SAMPLE_COUNT}];
 uniform sampler2D reflection,shore;uniform mat4 mirrorMatrix;
 uniform vec4 glare,impact;
 float depthAt(vec2 p){
   return 24.-texture2D(shore,vec2(.5+.5/1024.)+p/${oceanSpan}.).r*31.875;
 }
 float propWash(vec2 p){
   float strength=0.;
   for(int i=1;i<${SAMPLE_COUNT};i++){
     vec4 a=trail[i-1], b=trail[i];
     vec2 path=b.xy-a.xy;
     float u=clamp(dot(p-a.xy,path)/max(dot(path,path),.0001),0.,1.);
     vec4 samplePoint=mix(a,b,u);
     float age=clamp((t-samplePoint.w)/5.4,0.,1.);
     float d=length(p-samplePoint.xy);
     float weight=1.-smoothstep(.55,2.45+age*6.,d);
     float edge=abs(d-1.28-6.3*age);
     weight=max(.87*weight,.78*(1.-smoothstep(.1,1.4+age*2.,edge)));
     strength=max(strength,weight*samplePoint.z*(1.-smoothstep(.05,1.,age)));
   }
   return strength;
 }
 float wave(vec2 p){
 vec2 b=mat2(.89,-.45,.45,.89)*p;
 return .45*n(p*vec2(.54,1.32)+vec2(.13,.5)*t)+.34*n(b*vec2(.93,2.9)-.56*t)+.21*n(p*vec2(3.4,5.2)+.94*t);
 }
 void main(){
 vec2 p=pos.xz;vec3 eye=cameraPosition-pos;
 float range=length(eye);vec3 v=eye/range;
 float h=wave(p);
 vec2 fine=vec2(h-wave(p+vec2(.08,0.)),h-wave(p+vec2(0.,.08)));
 float farWater=smoothstep(41.,310.,range);
 vec2 gradient=fine*mix(1.58,.19,farWater)-slope*(1.-.57*farWater);
 vec3 norm=normalize(vec3(gradient.x,1.,gradient.y));
 float f=pow(clamp(1.-dot(norm,v),0.,1.),3.);
 float sun=max(dot(reflect(-v,norm),normalize(vec3(.82,.265,-.56))),0.);
 float depth=depthAt(p);
 float shelf=1.-smoothstep(1.,21.,depth);
 float shade=clamp(.42*n(p*.039)+.32*mix(h,.5,farWater)+.14+pos.y*.34,0.,1.);
 vec3 c=mix(vec3(.007,.163,.263),vec3(.012,.495,.547),shade);
 c=mix(c,vec3(.09,.66,.61)+.09*shade,shelf*.85);
 vec3 reflectedSky=mix(vec3(.29,.61,.79),vec3(.75,.866,.93),1.-smoothstep(.0,.48,reflect(-v,norm).y));
 c=mix(c,reflectedSky,f*(.75-.19*farWater))+.042*h;
 c=mix(c,vec3(.105,.4,.49),farWater*.25);
 c=mix(c,c*vec3(.64,.53,.76)+vec3(.53,.24,.11)*f,dusk);
 c+=mix(vec3(1.,.98,.87),vec3(1.,.69,.38),dusk)*(.91*pow(sun,260.)+.22*pow(sun,57.))*(1.-.46*farWater);
 vec2 q=p-ship.xy;q=mat2(cos(ship.z),-sin(ship.z),sin(ship.z),cos(ship.z))*q;
 vec4 proj=mirrorMatrix*vec4(pos.x,0.,pos.z,1.);
 vec2 uv=proj.xy/proj.w*.5+.5;
 vec2 ripple=norm.xz*vec2(.037,.087)+vec2(0.,.037*(h-.5));
 vec4 hull=texture2D(reflection,clamp(uv+ripple,vec2(.001),vec2(.999)));
 float closeUp=1.-smoothstep(50.,140.,range);
 c=mix(c,vec3(.033,.114,.159)+hull.rgb*.42,hull.a*(.38+f*.35)*closeUp*(.74+.35*h));
 float hullWidth=1.83-.06*max(-q.x-7.,0.)-.12*max(-q.x-12.,0.)-.07*max(q.x-6.,0.)-.12*max(q.x-9.,0.)-.06*max(q.x-11.,0.);
 float gap=max(abs(q.y)-hullWidth,abs(q.x)-15.9);
 float distanceToHull=max(.0,gap+.13*(h-.5));
 c*=1.-.53*exp(-distanceToHull*1.65);
 float action=ship.w*(.52+.48*smoothstep(6.,15.,q.x));
 float wash=exp(-distanceToHull*(3.3-action*1.8))*smoothstep(.32,.7,h+.13*sin(q.x*2.4+t));
 wash*=.66+.54*n(vec2(q.x*3.1+t*(.58+action*9.),q.y*4.4));
 c=mix(c,vec3(.8,.95,.92),wash*(.58+.33*ship.w));
 float wake=smoothstep(-37.,3.,q.x)*(1.-smoothstep(15.,16.4,q.x));
 float run=max(0.,15.65-q.x);
 float edge=abs(q.y)-(.315*run);
 float foam=0.;
 if(dot(q,q)<4900.){
   vec2 flow=vec2(q.x+t*(.8+ship.w*5.),abs(q.y)*2.);
   float bubbles=fbm(flow*vec2(.73,1.35)+h*1.4);
   float turbulence=fbm(flow*vec2(.24,.46)+2.*bubbles)-.5;
   float broken=abs(edge+min(3.2,run*.167)*turbulence+.47*(bubbles-.55));
   float bow=(1.-smoothstep(.025,.59+min(.84,run*.041),broken))*wake;
   float kelvin=abs(abs(q.y)-.212*(14.-q.x)-.24*sin(flow.x*.81));
   float shoulder=1.-smoothstep(.15,1.3,kelvin);
   float wake2=propWash(p+1.8*(vec2(h,bubbles)-.5));
   float churn=clamp(.53*bubbles+.32*h+.21*n(p*7.8+t*.9)+turbulence*.27,0.,1.);
   float drag=exp(-distanceToHull*1.22)*smoothstep(-18.,-14.,q.x);
   foam=max(wake2,ship.w*max(.67*drag,(bow+.37*shoulder*wake)));
   c=mix(c,vec3(.21,.738,.77),.58*foam);
   foam*=.07+1.16*smoothstep(.39,.68,churn);
   foam+=.27*ship.w*bow*(1.-smoothstep(4.,18.,run));
 }
 if(depth<7.){
   float surf=depth+.53*sin(t*1.4+p.y*.16)+h;
   float white=1.-smoothstep(.15,1.75,abs(surf-1.1));
   float breaker=pow(.5+.5*cos(4.25*surf+t*2.1),5.)*(1.-smoothstep(1.,6.,depth));
   foam=max(foam,(white+breaker)*(.4+h));
 }
 float ring=length(p-impact.xz)-impact.y*14.;
 foam+=impact.w*(1.-smoothstep(.45,1.2,impact.y))*(1.-smoothstep(.1,1.9,abs(ring+h-.5)));
 vec3 whitecap=mix(vec3(.88,.97,.995),vec3(.97,.76,.62),dusk);
 c=mix(c,whitecap,clamp(foam,0.,.98));
 vec3 ignition=glare.xyz-pos;
 c+=vec3(1.,.45,.095)*glare.w*min(1.1,13./(dot(ignition,ignition)+2.))*(.55+h);
 c=mix(c,mix(vec3(.86,.933,.975),vec3(.86,.55,.43),dusk),smoothstep(95.,795.,range*max(.10,1.-v.y*v.y)));
 gl_FragColor=vec4(c,1.);
 }`,
    }),
  )
  scene.add(water)
  const light = new T.DirectionalLight(0xfff0d4, 2.3)
  light.castShadow = true
  const shadowSize =
    renderer.capabilities.maxTextureSize >= 4096 && innerWidth >= 800
      ? 2048
      : 1024
  light.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(light.shadow.camera, {
    left: -18,
    right: 18,
    top: 18,
    bottom: -18,
    near: 1,
    far: 98,
  })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.bias = -0.00014
  light.shadow.normalBias = 0.021
  light.shadow.radius = 2
  scene.add(light.target)
  const rim = new T.DirectionalLight(0xffedcf, 0.69)
  rim.position.set(-42, 18, 29)
  scene.add(rim)
  const fill = new T.HemisphereLight(0xe4f4ff, 0x819aaa, 1.76)
  scene.add(fill, light)
  const fog = new T.FogExp2(0xc6deec, 0.00235)
  scene.fog = fog
  return (t: number, b: Boat, dusk: boolean, cam: T.Camera) => {
    if (cam.position.y < 140) reflect(cam)
    sky.position.copy(cam.position)
    light.target.position.set(b.x, 1, b.z)
    light.position.set(b.x + 32, dusk ? 14 : 31, b.z - 22)
    light.intensity = dusk ? 3.3 : 3.02
    rim.intensity = dusk ? 0.25 : 0.54
    uniforms.t.value = t
    trail.update(t, b)
    uniforms.ship.value.set(b.x, b.z, b.yaw, b.speed / FULL_SPEED)
    uniforms.dusk.value = terrain.fog.value = dusk ? 1 : 0
    fog.density = cam.position.y > 185 ? 0.00048 : 0.00235
    fog.color.set(dusk ? 0xe0a186 : 0xc6deec)
    light.color.set(dusk ? 0xffb888 : 0xfff0d4)
    fill.intensity = dusk ? 1.38 : 2.04
    fill.color.set(dusk ? 0xffded6 : 0xd6eaff)
    fill.groundColor.set(dusk ? 0x716584 : 0x6f9cae)
  }
}
