import * as T from 'three'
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
export function sea(scene: T.Scene, renderer: T.WebGLRenderer) {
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
   float clouds=smoothstep(.46,.78,fbm(p+vec2(.006*t,0.)))*smoothstep(0.,.13,d.y);
   c=mix(c,vec3(1.,.995,.97),clouds*.9);
   c=mix(c,mix(vec3(1.,.62,.38),vec3(.22,.21,.46),pow(max(0.,d.y),.55))+.18*clouds,dusk);
   gl_FragColor=vec4(c+vec3(1.,.87,.67)*(.32*pow(sun,14.)+.85*pow(sun,980.)),1.);
  }`,
    }),
  )
  scene.add(sky)
  const water = new T.Mesh(
    new T.PlaneGeometry(1800, 1800, 260, 260).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
 varying vec3 pos;uniform float t;
 void main(){
 pos=position;
 pos.y+=.14*sin(pos.x*.31+pos.z*.24+t)+.12*sin(pos.z*.48-.8*t);
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader:
        noise +
        `
 varying vec3 pos;uniform float t,dusk;uniform vec4 ship;
 uniform vec4 trail[${SAMPLE_COUNT}];
 uniform sampler2D reflection;uniform mat4 mirrorMatrix;
 float propWash(vec2 p){
   float strength=0.;
   for(int i=1;i<${SAMPLE_COUNT};i++){
     vec4 a=trail[i-1], b=trail[i];
     vec2 path=b.xy-a.xy;
     float u=clamp(dot(p-a.xy,path)/max(dot(path,path),.0001),0.,1.);
     vec4 samplePoint=mix(a,b,u);
     float age=clamp((t-samplePoint.w)/5.4,0.,1.);
     float d=length(p-samplePoint.xy);
     float weight=1.-smoothstep(.45,2.45+age*5.,d);
     strength=max(strength,weight*samplePoint.z*(1.-smoothstep(.05,1.,age)));
   }
   return strength;
 }
 float wave(vec2 p){
 return .52*n(p*vec2(.41,1.55)+vec2(.13,.5)*t)+.29*n(p*vec2(1.,3.2)-.5*t)+.19*n(p*vec2(3.4,5.2)+.94*t);
 }
 void main(){
 vec2 p=pos.xz;vec3 eye=cameraPosition-pos;
 float range=length(eye);vec3 v=eye/range;
 float h=wave(p);
 vec3 norm=normalize(vec3((h-wave(p+vec2(.08,0.)))*1.8+.082*cos(p.x*.62+t),1.,(h-wave(p+vec2(0.,.08)))*1.7+.08*sin(p.y*.85-t)));
 float f=pow(clamp(1.-dot(norm,v),0.,1.),3.);
 float sun=max(dot(reflect(-v,norm),normalize(vec3(.82,.265,-.56))),0.);
 vec3 c=mix(vec3(.012,.205,.33),vec3(.028,.53,.59),.56*n(p*.043)+.38*h+.08);
 c=mix(c,vec3(.42,.75,.91),f*.89)+.05*h;
 c=mix(c,c*vec3(.64,.53,.76)+vec3(.53,.24,.11)*f,dusk);
 c+=vec3(1.,.95,.81)*(1.1*pow(sun,105.)+.24*pow(sun,18.));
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
 float wake=smoothstep(-27.,-12.,q.x)*(1.-smoothstep(13.,16.,q.x));
 float edge=abs(abs(q.y)-(.9+(14.-q.x)*.16));
 float foam=(1.-smoothstep(.0,2.,edge))*.88*wake*ship.w;
 if(dot(q,q)<4900.)foam=max(foam,propWash(p)*.94);
 foam*=.78+.52*n(p*vec2(.83,2.85)+vec2(.65*t,0.));
 c=mix(c,vec3(.83,.97,1.),clamp(foam*smoothstep(.2,.72,h),0.,1.));
 c=mix(c,mix(vec3(.86,.933,.975),vec3(.86,.55,.43),dusk),smoothstep(80.,700.,range*max(.10,1.-v.y*v.y)));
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
  let seed = 81
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const land = new T.Group()
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4,
      r = 400 + rand() * 160
    for (let j = 0; j < 5; j++) {
      const x = Math.cos(a) * r + rand() * 98,
        z = Math.sin(a) * r + rand() * 56
      const b = rand() * 45 + 24,
        h = 9 + rand() * 54
      const m = new T.Mesh(
        new T.DodecahedronGeometry(1, 1),
        new T.MeshStandardMaterial({
          color: j % 2 ? 0x396957 : 0x4c665d,
          flatShading: true,
        }),
      )
      m.position.set(x, -h * 0.37, z)
      m.scale.set(b, h, b)
      land.add(m)
      const beach = new T.Mesh(
        m.geometry,
        new T.MeshStandardMaterial({ color: 0xd7c799 }),
      )
      beach.position.set(x, -4, z)
      beach.scale.set(b * 1.18, 6, b * 1.18)
      land.add(beach)
    }
  }
  scene.add(land)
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
    uniforms.dusk.value = dusk ? 1 : 0
    fog.density = cam.position.y > 185 ? 0.00048 : 0.00235
    fog.color.set(dusk ? 0xe0a186 : 0xc6deec)
    light.color.set(dusk ? 0xffb888 : 0xfff0d4)
    fill.intensity = dusk ? 1.38 : 2.04
    fill.color.set(dusk ? 0xffded6 : 0xd6eaff)
    fill.groundColor.set(dusk ? 0x716584 : 0x6f9cae)
  }
}
