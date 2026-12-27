import * as T from 'three'
import { archipelago, oceanSpan } from './islands'
import { FULL_SPEED, type Boat, type Mode, type Weather } from './sim'

export type { Weather }

const TRAIL_0 = 24
const TRAIL_1 = 16
const TRAIL_STEP = 3.2

// Keep foam anchored in world space using distance-based stern samples.
function sternTrail(count: number) {
  const samples = Array.from({ length: count }, () => new T.Vector4())
  let last = -1,
    owner = -1,
    ownerShip = ''
  function update(t: number, b: Boat | null) {
    if (!b || b.hp <= 0) {
      if (owner !== -1) {
        for (const p of samples) p.z = 0
        owner = -1
        ownerShip = ''
      }
      return
    }
    const sx = b.x - 14.5 * Math.cos(b.yaw)
    const sz = b.z - 14.5 * Math.sin(b.yaw)
    const sr = b.speed / FULL_SPEED
    if (
      owner !== b.slot ||
      ownerShip !== b.ship ||
      t < last ||
      t - last > 1.5
    ) {
      for (const p of samples) p.set(sx, sz, sr, t)
      owner = b.slot
      ownerShip = b.ship
      last = t
      return
    }
    samples[0].set(sx, sz, sr, t)
    if (t === last) return
    const prev = samples[1]
    if (Math.hypot(sx - prev.x, sz - prev.z) >= TRAIL_STEP) {
      for (let i = samples.length - 1; i > 0; i--)
        samples[i].copy(samples[i - 1])
    }
    last = t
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

function trailFunc(name: string, count: number, arrName: string) {
  return `
vec2 ${name}(vec2 p){
  float foam=0.;
  float turq=0.;
  for(int i=1;i<${count};i++){
    vec4 a=${arrName}[i-1], b=${arrName}[i];
    if(a.z+b.z<.03)continue;
    vec2 path=b.xy-a.xy;
    float u=clamp(dot(p-a.xy,path)/max(dot(path,path),.0001),0.,1.);
    vec4 sp=mix(a,b,u);
    float age=clamp((t-sp.w)/9.0,0.,1.);
    float d=length(p-sp.xy);
    float fade=sp.z*(1.-smoothstep(.08,1.,age));
    float core=(1.-smoothstep(.45,2.45+age*4.8,d))*fade;
    float armR=1.65+age*14.5;
    float arm=(1.-smoothstep(.15,1.25+age*2.3,abs(d-armR)))*fade*(.88-.36*age);
    turq=max(turq,max(core*.92,arm*.62));
    foam=max(foam,max(core*.95,arm*.82));
  }
  return vec2(foam,turq);
}`
}

export function sea(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  fx: { glare: T.Vector4; impact: T.Vector4 },
) {
  const resolution = innerWidth > 800 ? 256 : 176
  const gridSnap = 88.0 / resolution
  const terrain = archipelago(scene, innerWidth >= 800)
  const trail0 = sternTrail(TRAIL_0)
  const trail1 = sternTrail(TRAIL_1)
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
    waveScale: { value: 1 },
    cloudCover: { value: 0 },
    storm: { value: 0 },
    typhoon: { value: 0 },
    flash: { value: 0 },
    fogAmt: { value: 0 },
    gridSnap: { value: gridSnap },
    ship0: { value: new T.Vector4() },
    ship1: { value: new T.Vector4() },
    shipBeam: { value: new T.Vector2(1.83, 0) },
    trail0: { value: trail0.samples },
    trail1: { value: trail1.samples },
    shore: { value: terrain.shoreTraining },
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
  varying vec3 pos;uniform float t,dusk,cloudCover,storm,typhoon,flash,fogAmt;
  void main(){
   vec3 d=normalize(pos);
   vec3 c=mix(vec3(.91,.96,.985),vec3(.13,.51,.81),pow(max(d.y,0.),.49));
   float sun=max(dot(d,normalize(vec3(.82,.265,-.56))),0.);
   vec2 p=d.xz/(max(.001,d.y)+.075)*1.65;
   float clouds=smoothstep(.426-cloudCover*.24,.715,fbm(p+vec2(.006*t*(1.+storm*2.+typhoon*4.5),0.))+.085*fbm(p*7.3))*smoothstep(.01,.16,d.y);
   vec3 cloudCol=mix(vec3(1.,.995,.97),vec3(.34,.40,.47),storm);
   cloudCol=mix(cloudCol,vec3(.19,.24,.30),typhoon);
   c=mix(c,cloudCol,clamp(clouds*.9+cloudCover*.35,0.,.95));
   c=mix(c,mix(vec3(1.,.62,.38),vec3(.22,.21,.46),pow(max(0.,d.y),.55))+.18*clouds,dusk*(1.-storm*.65));
   c=mix(c,vec3(.79,.84,.87),fogAmt*.62);
   c=mix(c,mix(vec3(.26,.32,.39),vec3(.16,.21,.28),max(0.,d.y)),storm*.72);
   c=mix(c,mix(vec3(.15,.21,.27),vec3(.07,.11,.16),max(0.,d.y)),typhoon*.65);
   c+=vec3(.68,.78,.95)*flash*(.42+.55*clouds);
   float sunMask=1.-storm*.92-fogAmt*.65;
   gl_FragColor=vec4(c+vec3(1.,.87,.67)*sunMask*(.32*pow(sun,14.)+.85*pow(sun,980.)),1.);
  }`,
    }),
  )
  scene.add(sky)
  const water = new T.Mesh(
    waveGrid(resolution),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
 varying vec3 pos;varying vec2 slope;
 uniform float t,gridSnap,waveScale;
 uniform vec4 ship0,ship1,impact;
 uniform vec2 shipBeam;
 void swell(vec2 k,float amplitude,float frequency,float weight){
   float a=amplitude*weight*waveScale;
   float angle=dot(k,pos.xz)+frequency*t;
   pos.y+=a*sin(angle);
   slope+=a*k*cos(angle);
 }
 void bowWave(vec4 sh,float beam){
   if(beam<.01||sh.w<.01)return;
   mat2 rot=mat2(cos(sh.z),-sin(sh.z),sin(sh.z),cos(sh.z));
   vec2 q=rot*(pos.xz-sh.xy);
   if(dot(q,q)>1600.)return;
   float run=15.8-q.x;
   float sideBeam=abs(q.y);
   float crest=sideBeam-(beam*.42+run*.28);
   float phase=crest*2.5+.35*sin(pos.x*.65+pos.z*.65+t*2.1);
   float strength=sh.w*smoothstep(-1.,1.,run)*(1.-smoothstep(3.,16.,run));
   float fold=exp(-crest*crest*.38);
   pos.y+=strength*.30*fold*cos(phase);
   slope+=vec2(.28,sign(q.y))*rot*(-.75*sin(phase)*fold*strength);
 }
 void main(){
   pos=position;
   vec2 meshCenter=floor(ship0.xy/gridSnap)*gridSnap;
   pos.xz+=meshCenter;
   slope=vec2(0.);
   float farAtten=1.-.65*smoothstep(55.,260.,length(position.xz));
   swell(vec2(.31,.24),.157,1.16,1.);
   swell(vec2(-.11,.51),.105,-1.38,farAtten);
   swell(vec2(.84,-.43),.054,1.93,farAtten);
   swell(vec2(.14,.065),.12,-.78,1.);
   bowWave(ship0,shipBeam.x);
   bowWave(ship1,shipBeam.y);
   float band=length(pos.xz-impact.xz)-impact.y*14.;
   pos.y+=impact.w*(1.-smoothstep(.45,1.2,impact.y))*exp(-band*band*.5)*.64;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
      fragmentShader:
        noise +
        `
 varying vec3 pos;varying vec2 slope;uniform float t,dusk,storm,typhoon,flash,fogAmt;
 uniform vec4 ship0,ship1;
 uniform vec2 shipBeam;
 uniform vec4 trail0[${TRAIL_0}];
 uniform vec4 trail1[${TRAIL_1}];
 uniform sampler2D reflection,shore;uniform mat4 mirrorMatrix;
 uniform vec4 glare,impact;
 float depthAt(vec2 p){
   return 24.-texture2D(shore,vec2(.5+.5/1024.)+p/${oceanSpan}.).r*31.875;
 }
 ${trailFunc('propWash0', TRAIL_0, 'trail0')}
 ${trailFunc('propWash1', TRAIL_1, 'trail1')}
 float wave(vec2 p){
   vec2 b=mat2(.89,-.45,.45,.89)*p;
   return .45*n(p*vec2(.54,1.32)+vec2(.13,.5)*t)+.34*n(b*vec2(.93,2.9)-.56*t)+.21*n(p*vec2(3.4,5.2)+.94*t);
 }
 void shipWater(vec2 p,vec4 sh,float beam,float h,float bubbles,float turb,inout float ao,inout float foam,inout float turq){
   if(beam<.01)return;
   vec2 q=mat2(cos(sh.z),-sin(sh.z),sin(sh.z),cos(sh.z))*(p-sh.xy);
   if(dot(q,q)>1800.)return;
   float hullWidth=beam-.06*max(-q.x-7.,0.)-.12*max(-q.x-12.,0.)-.07*max(q.x-6.,0.)-.12*max(q.x-9.,0.)-.06*max(q.x-11.,0.);
   float gap=max(abs(q.y)-hullWidth,abs(q.x)-15.9);
   float dHull=max(.0,gap+.13*(h-.5));
   ao=max(ao,.50*exp(-dHull*1.55));
   float action=sh.w*(.52+.48*smoothstep(6.,15.,q.x));
   float lap=exp(-dHull*(3.2-action*1.6))*smoothstep(.30,.72,h+.12*sin(p.x*.85+p.y*.65+t));
   lap*=.58+.52*n(p*1.65+vec2(.18,-.12)*t);
   foam=max(foam,lap*(.52+.36*sh.w));
   float bowMask=smoothstep(-6.,11.,q.x)*(1.-smoothstep(15.2,16.5,q.x));
   float run=max(0.,15.8-q.x);
   float edge=abs(q.y)-(beam*.42+run*.28);
   float broken=abs(edge+min(2.6,run*.14)*turb+.42*(bubbles-.55));
   float bow=(1.-smoothstep(.04,.55+min(.95,run*.05),broken))*bowMask*sh.w;
   float shoulder=(1.-smoothstep(.15,1.45,abs(abs(q.y)-(beam*.4+run*.19))))*bowMask*sh.w;
   float drag=exp(-dHull*1.25)*smoothstep(-18.,-12.,q.x)*sh.w;
   float localFoam=max(.62*drag,bow+.32*shoulder);
   turq=max(turq,.58*localFoam);
   foam=max(foam,localFoam*.72);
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
   reflectedSky=mix(reflectedSky,vec3(.31,.38,.44),storm*.78);
   reflectedSky=mix(reflectedSky,vec3(.20,.26,.32),typhoon*.65);
   c=mix(c,reflectedSky,f*(.75-.19*farWater))+.042*h;
   c=mix(c,vec3(.105,.4,.49),farWater*.25);
   c=mix(c,c*vec3(.64,.53,.76)+vec3(.53,.24,.11)*f,dusk*(1.-storm*.55));
   c=mix(c,c*vec3(.56,.62,.69),storm*.72);
   c=mix(c,c*vec3(.58,.68,.69),typhoon*.55);
   c+=vec3(.35,.46,.62)*flash*(.35+f*.65);
   c+=mix(vec3(1.,.98,.87),vec3(1.,.69,.38),dusk)*(1.-storm*.88-fogAmt*.6)*(.91*pow(sun,260.)+.22*pow(sun,57.))*(1.-.46*farWater);
   vec4 proj=mirrorMatrix*vec4(pos.x,0.,pos.z,1.);
   vec2 uv=proj.xy/proj.w*.5+.5;
   vec2 ripple=norm.xz*vec2(.037,.087)+vec2(0.,.037*(h-.5));
   vec4 hull=texture2D(reflection,clamp(uv+ripple,vec2(.001),vec2(.999)));
   float closeUp=1.-smoothstep(50.,140.,range);
   c=mix(c,vec3(.033,.114,.159)+hull.rgb*.42,hull.a*(.38+f*.35)*closeUp*(.74+.35*h));

   vec2 worldDrift=p*.42+vec2(.18,-.11)*t;
   float bubbles=fbm(worldDrift+h*.95);
   float turb=fbm(worldDrift*.42+1.8*bubbles)-.5;
   vec2 w0=propWash0(p+1.5*(vec2(h,bubbles)-.5));
   vec2 w1=shipBeam.y>.01?propWash1(p+1.5*(vec2(h,bubbles)-.5)):vec2(0.);
   float ao=0.;
   float foam=max(w0.x,w1.x);
   float turq=max(w0.y,w1.y);
   shipWater(p,ship0,shipBeam.x,h,bubbles,turb,ao,foam,turq);
   shipWater(p,ship1,shipBeam.y,h,bubbles,turb,ao,foam,turq);
   c*=1.-ao;
   c=mix(c,vec3(.19,.71,.74),.55*turq);
   float churn=clamp(.52*bubbles+.30*h+.20*n(p*2.8-vec2(.24,.14)*t)+turb*.25,0.,1.);
   foam*=.12+1.12*smoothstep(.36,.68,churn);

   // Open-ocean whitecaps rise during storms and wind-driven streaks in typhoons.
   foam=max(foam,storm*smoothstep(.66,.90,h+.24*n(p*.55+t*.6))*.62*(1.-farWater*.65));
   if(typhoon>.5){
     float streak=n(vec2(p.x*.18+t*1.9,p.y*.95-t*.55));
     float crest=smoothstep(.58,.86,h+.25*n(p*.45+t*.95));
     foam=max(foam,max(crest*.78,smoothstep(.76,.92,streak)*.62)*(1.-farWater*.45));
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
   whitecap=mix(whitecap,vec3(.78,.84,.88),storm*.55);
   c=mix(c,whitecap,clamp(foam,0.,.98));
   vec3 ignition=glare.xyz-pos;
   c+=vec3(1.,.45,.095)*glare.w*min(1.1,13./(dot(ignition,ignition)+2.))*(.55+h);
   vec3 hazeCol=mix(vec3(.86,.933,.975),vec3(.86,.55,.43),dusk);
   hazeCol=mix(hazeCol,vec3(.78,.83,.86),fogAmt*.7);
   hazeCol=mix(hazeCol,vec3(.30,.36,.42),storm*.82);
   hazeCol=mix(hazeCol,vec3(.18,.24,.30),typhoon*.65);
   hazeCol+=vec3(.42,.50,.62)*flash*.45;
   float hazeNear=mix(95.,36.,fogAmt);
   float hazeFar=mix(795.,245.,max(fogAmt,max(storm*.55,typhoon*.72)));
   c=mix(c,hazeCol,smoothstep(hazeNear,hazeFar,range*max(.10,1.-v.y*v.y)));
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
  const fog = new T.FogExp2(0xc6deec, 0.0021)
  scene.fog = fog
  const beamOf = (b: Boat | null) =>
    !b || b.hp <= 0 ? 0 : b.ship === 'bismarck' ? 2.12 : 1.83
  return (
    t: number,
    b: Boat,
    other: Boat | null,
    mode: Mode,
    dusk: boolean,
    weather: Weather,
    cam: T.Camera,
  ) => {
    const isFog = weather === 'fog' ? 1 : 0
    const isTyphoon = weather === 'typhoon' ? 1 : 0
    const isStorm = weather === 'storm' || isTyphoon ? 1 : 0
    let flashVal = 0
    if (isTyphoon) {
      const cyc = Math.floor(t / 8.5)
      const phase = t - cyc * 8.5
      const trig = 1.5 + (Math.sin(cyc * 91.7) * 0.5 + 0.5) * 4.5
      const d = phase - trig
      if (d >= 0 && d < 0.28) {
        flashVal = d < 0.08 ? 1.0 : d < 0.14 ? 0.18 : 0.72 * (1 - (d - 0.14) / 0.14)
      }
    }
    terrain.setMode(mode)
    uniforms.shore.value =
      mode === 'duel' ? terrain.shoreDuel : terrain.shoreTraining
    uniforms.waveScale.value = isTyphoon
      ? 2.75
      : isStorm
        ? 1.85
        : isFog
          ? 0.78
          : 1.0
    uniforms.cloudCover.value = isStorm ? 1.0 : isFog ? 0.65 : 0.0
    uniforms.storm.value = terrain.weatherStorm.value = isStorm
    uniforms.typhoon.value = terrain.weatherTyphoon.value = isTyphoon
    uniforms.flash.value = terrain.flash.value = flashVal
    uniforms.fogAmt.value = terrain.weatherFog.value = isFog

    if (cam.position.y < 140) reflect(cam)
    sky.position.copy(cam.position)
    light.target.position.set(b.x, 1, b.z)
    light.position.set(b.x + 32, dusk ? 14 : 31, b.z - 22)
    light.intensity =
      (dusk ? 3.3 : 3.02) *
        (isTyphoon ? 0.28 : isStorm ? 0.42 : isFog ? 0.66 : 1) +
      flashVal * 3.6
    rim.intensity = (dusk ? 0.25 : 0.54) * (isStorm ? 0.55 : 1) + flashVal * 1.4
    uniforms.t.value = t
    trail0.update(t, b)
    trail1.update(t, other)
    uniforms.ship0.value.set(
      b.x,
      b.z,
      b.yaw,
      b.hp > 0 ? b.speed / FULL_SPEED : 0,
    )
    if (other && other.hp > 0) {
      uniforms.ship1.value.set(
        other.x,
        other.z,
        other.yaw,
        other.speed / FULL_SPEED,
      )
    } else {
      uniforms.ship1.value.set(0, 0, 0, 0)
    }
    uniforms.shipBeam.value.set(beamOf(b), beamOf(other))
    uniforms.dusk.value = terrain.fog.value = dusk ? 1 : 0
    fog.density =
      cam.position.y > 185
        ? 0.00048
        : isFog
          ? 0.0052
          : isTyphoon
            ? 0.0044
            : isStorm
              ? 0.0038
              : 0.0021
    if (isTyphoon) fog.color.set(flashVal > 0.3 ? 0x6b7f96 : 0x374654)
    else if (isStorm) fog.color.set(0x52616f)
    else if (isFog) fog.color.set(dusk ? 0xc2a9a2 : 0xcad6dc)
    else fog.color.set(dusk ? 0xe0a186 : 0xc6deec)
    light.color.set(
      flashVal > 0.25
        ? 0xddeaff
        : isTyphoon
          ? 0x7d92a8
          : isStorm
            ? 0x9fb2c4
            : dusk
              ? 0xffb888
              : 0xfff0d4,
    )
    fill.intensity =
      (isTyphoon ? 1.25 : isStorm ? 1.55 : isFog ? 1.85 : dusk ? 1.38 : 2.04) +
      flashVal * 1.6
    fill.color.set(isStorm ? 0x8ea2b5 : dusk ? 0xffded6 : 0xd6eaff)
    fill.groundColor.set(isStorm ? 0x3b4856 : dusk ? 0x716584 : 0x6f9cae)
    return flashVal
  }
}
