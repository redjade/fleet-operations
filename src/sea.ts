import * as T from 'three'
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
export function sea(scene: T.Scene) {
  const uniforms = {
    t: { value: 0 },
    dusk: { value: 0 },
    ship: { value: new T.Vector4() },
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
 float wake=smoothstep(-60.,-10.,q.x)*(1.-smoothstep(13.,16.,q.x));
 float edge=abs(abs(q.y)-(.9+(14.-q.x)*.16));
 float foam=(1.-smoothstep(.0,2.,edge))*.88+(1.-smoothstep(.1,5.,abs(q.y)))*.55;
 c=mix(c,vec3(.83,.97,1.),clamp(foam*wake*smoothstep(.2,.72,h)*ship.w,0.,1.));
 c=mix(c,mix(vec3(.86,.933,.975),vec3(.86,.55,.43),dusk),smoothstep(80.,700.,range*max(.10,1.-v.y*v.y)));
 gl_FragColor=vec4(c,1.);
 }`,
    }),
  )
  scene.add(water)
  const light = new T.DirectionalLight(0xfff0d4, 2.3)
  light.position.set(50, 85, 48)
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
  return (
    t: number,
    b: { x: number; z: number; yaw: number; speed: number },
    dusk: boolean,
    cam: T.Camera,
  ) => {
    sky.position.copy(cam.position)
    uniforms.t.value = t
    uniforms.ship.value.set(b.x, b.z, b.yaw, b.speed / 12)
    uniforms.dusk.value = dusk ? 1 : 0
    fog.density = cam.position.y > 185 ? 0.00048 : 0.00235
    fog.color.set(dusk ? 0xe0a186 : 0xc6deec)
    light.color.set(dusk ? 0xffb888 : 0xfff0d4)
    fill.intensity = dusk ? 1.1 : 1.76
  }
}
