import * as T from 'three'
import { FULL_SPEED, type Boat, type World } from './sim'

// Billboards expand in view space, with depth testing against the ship and water.
// All motion is sampled at simulation time so the camera still works on pause.
function puffs(scene: T.Scene, capacity: number, hot = false) {
  const geo = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(2, 2)
  geo.setIndex(quad.index)
  geo.setAttribute('position', quad.attributes.position)
  const pose = new T.InstancedBufferAttribute(
    new Float32Array(4 * capacity),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const state = new T.InstancedBufferAttribute(
    new Float32Array(4 * capacity),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('pose', pose)
  geo.setAttribute('state', state)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { dusk: { value: 0 } },
    vertexShader: `
   attribute vec4 pose,state;
   varying vec2 p;
   varying vec4 params;
   void main(){
     vec4 v=viewMatrix*vec4(pose.xyz,1.);
     v.xy+=position.xy*pose.w*vec2(1.,state.w);
     p=position.xy;params=state;
     gl_Position=projectionMatrix*v;
   }`,
    fragmentShader: `
   uniform float dusk;
   varying vec2 p;varying vec4 params;
   float hash(vec2 a){vec3 q=fract(a.xyx*vec3(.103,.119,.093));q+=dot(q,q.yxz+31.18);return fract((q.x+q.z)*q.y);}
   float valueNoise(vec2 a){
     vec2 q=floor(a),b=fract(a);b=b*b*(3.-2.*b);
     return mix(mix(hash(q),hash(q+vec2(1.,0.)),b.x),mix(hash(q+vec2(0.,1.)),hash(q+1.),b.x),b.y);
   }
   void main(){
    float d2=dot(p,p);
    if(d2>1.)discard;
    float alpha=params.x;
    float type=params.y;
    if(type>3.5){
      gl_FragColor=vec4(vec3(1.,.49,.12),alpha*pow(1.-sqrt(d2),2.7));return;
    }
    if(type>2.5){
      gl_FragColor=vec4(mix(vec3(.92,.98,1.),vec3(1.,.84,.69),dusk),alpha*(1.-smoothstep(.08,1.,d2)));return;
    }
    vec2 q=p*2.4+params.z;
    float v=.5*valueNoise(q)+.28*valueNoise(q*2.12)+.15*valueNoise(q*4.45)+.07*valueNoise(q*10.);
    float density=clamp(1.-sqrt(d2)+(v-.5)*1.18,0.,1.)*(1.-smoothstep(.68,1.,d2));
    vec3 c;
    if(type>1.5){
      float temp=clamp(density*1.04+v*.61-.146,0.,1.);
      c=mix(vec3(.72,.16,.025),vec3(1.,.56,.045),smoothstep(.05,.55,temp));
      c=mix(c,vec3(1.,.99,.78),smoothstep(.38,.99,temp));
      alpha*=smoothstep(.01,.37,density);
    }else if(type>.5){
      c=mix(vec3(.61,.8,.85),vec3(1.),v+.21*p.y)*mix(vec3(1.),vec3(1.,.82,.78),dusk);
      alpha*=smoothstep(.0,.66,density);
    }else{
      float shine=clamp(v*.76+.24*p.y+.12,0.,1.);
      c=mix(vec3(.12,.135,.15),vec3(.93,.94,.93),shine);
      c*=mix(vec3(1.),vec3(.95,.75,.66),dusk);
      c+=vec3(.65,.23,.045)*max(.0,-type);
      alpha*=smoothstep(.02,.69,density);
    }
    gl_FragColor=vec4(c,alpha);
   }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = hot ? 5 : 4
  scene.add(mesh)
  let count = 0
  return {
    add(
      x: number,
      y: number,
      z: number,
      r: number,
      opacity: number,
      kind: number,
      seed: number,
      aspect = 1,
    ) {
      if (opacity <= 0.001 || r <= 0 || count >= capacity) return
      pose.setXYZW(count, x, y, z, r)
      state.setXYZW(count, opacity, kind, seed, aspect)
      count++
    },
    flush(dusk: boolean) {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count) {
        for (const attr of [pose, state]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, count * 4)
          attr.needsUpdate = true
        }
      }
      mat.uniforms.dusk.value = Number(dusk)
      count = 0
    },
  }
}
const fract = (x: number) => x - Math.floor(x)
const random = (i: number) => fract(Math.sin(i * 873.23 + 1.113) * 3289.31)
const sat = (a: number) => Math.min(1, Math.max(0, a))
const vec = () => new T.Vector3()

export function effects(scene: T.Scene) {
  const cloud = puffs(scene, 1280),
    fire = puffs(scene, 410, true)
  const light = new T.PointLight(0xffa33f, 0, 15, 1.65)
  scene.add(light)
  const launches = Array.from({ length: 8 }, () => ({
    age: Infinity,
    stamp: -10,
    dir: vec(),
    muzzle: vec(),
  }))
  const glare = new T.Vector4(),
    impact = new T.Vector4()
  function salvo(
    w: World,
    player: Boat,
    ships: { turrets: T.Object3D[] }[],
    dusk: boolean,
  ) {
    light.intensity = 0
    glare.w = impact.w = 0
    for (const s of w.shots) {
      const shot = launches[s.from]
      const age = s.age
      const stamp = w.time - age
      if (age < shot.age || Math.abs(stamp - shot.stamp) > 0.25) {
        const boat = w.boats.find((o) => o.slot === s.from)
        const heading = boat?.yaw ?? 0
        const front =
          Math.cos(heading) * (s.tx - s.x) + Math.sin(heading) * (s.tz - s.z) >=
          0
        const gun = ships[s.from].turrets[front ? 0 : 2]
        gun.updateWorldMatrix(true, false)
        shot.dir.set(1, 0, 0).transformDirection(gun.matrixWorld)
        shot.muzzle.set(3.706, 0.995, 0).applyMatrix4(gun.matrixWorld)
        if (boat) {
          shot.muzzle.x += s.x - boat.x
          shot.muzzle.z += s.z - boat.z
        }
        shot.stamp = stamp
      }
      shot.age = age
      const { muzzle: m, dir: d } = shot
      const heat = sat(1 - age / 0.38)
      if (s.from === player.slot) {
        light.position.copy(m).addScaledVector(d, 1.15)
        light.intensity = 105 * heat ** 1.4
        glare.set(m.x, m.y, m.z, heat)
        if (age >= 1.8) impact.set(s.tx, age - 1.8, s.tz, 1)
      }
      // Three barrel jets. The gas expands quickly, then lifts and drifts downwind.
      for (let j = -1; j <= 1; j++) {
        const a = age - (j + 1) * 0.034
        if (a < 0) continue
        const sx = m.x - d.z * j * 0.514,
          sz = m.z + d.x * j * 0.514
        const push = 1 - Math.exp(-8 * a)
        const burn = sat(1 - a / 0.295)
        if (burn) {
          for (let i = 0; i < 11; i++) {
            const f = i / 10,
              r = 0.27 + push * (0.67 + f * 0.82)
            const advance = 0.12 + push * (0.4 + f * 5.7)
            const width = (random(i + j * 13) - 0.5) * f * push * 2.8
            fire.add(
              sx + d.x * advance - d.z * width,
              m.y + 0.115 * advance + width * 0.47,
              sz + d.z * advance + d.x * width,
              r,
              sat(burn * 2.15),
              2,
              7 * i + j * 30 - a * 2,
            )
          }
          fire.add(
            sx + d.x * 1.3,
            m.y + 0.28,
            sz + d.z * 1.3,
            5 + push * 2,
            burn * 0.81,
            4,
            0,
          )
        }
        for (let i = 0; i < 12; i++) {
          const k = i + (j + 1) * 19 + s.from * 29
          const f = random(k),
            side = (random(k + 45) - 0.5) * (1.4 + 3 * push + 1.6 * a)
          const distance = (0.75 + f * 6.3) * push + a * 0.7
          const height =
            (0.65 + random(k + 87) * 1.06) * a +
            push * (random(k + 61) * 1.95 - 0.46)
          const radius =
            (0.35 + push * 1.72 + Math.sqrt(a) * 1.53) *
            (0.59 + random(k + 144) * 0.62)
          const alpha = sat((a + 0.04) * 6) * sat(1 - a / 2.85) ** 1.55
          cloud.add(
            sx + d.x * distance - d.z * side - a * 1.95,
            m.y + height,
            sz + d.z * distance + d.x * side + 0.55 * a,
            radius,
            alpha * 0.59,
            -(heat ** 2),
            k * 1.49 + 0.36 * a,
          )
        }
      }
      if (age < 1.8) {
        const u = age / 1.8
        for (let i = 0; i < 6; i++) {
          const v = Math.max(0, u - i * 0.0036)
          fire.add(
            m.x + (s.tx - m.x) * v,
            m.y * (1 - v) + 54 * v * (1 - v),
            m.z + (s.tz - m.z) * v,
            0.24 - i * 0.025,
            1 - i / 6,
            i ? 4 : 3,
            5,
          )
        }
      } else {
        const a = age - 1.8
        for (let i = 0; i < 12; i++) {
          const angle = i * 2.4
          cloud.add(
            s.tx + 5 * a * Math.cos(angle),
            1 + a * 1.65,
            s.tz + 5 * a * Math.sin(angle),
            1.4 + 2.4 * a,
            0.65 * sat(1 - a / 1.2),
            1,
            i + 0.45 * a,
            0.74,
          )
        }
        // Spreading column of mist and droplets with different ballistic arcs.
        for (let i = 0; i < 85; i++) {
          const angle = i * 2.4,
            k = random(i + 12),
            radial = (1.4 + 11 * k) * a
          const y = (38 - 20 * k + random(i) * 6) * a - 34 * a * a
          if (y < 0) continue
          cloud.add(
            s.tx + radial * Math.cos(angle),
            y,
            s.tz + radial * Math.sin(angle),
            i < 24 ? 1.36 + a * 1.59 : 0.079 + k * 0.18,
            sat(1 - a / 1.2),
            i < 24 ? 1 : 3,
            i - a,
            i < 24 ? 1.85 : 2.3,
          )
        }
      }
    }
    // Spray peels away from either bow shoulder and falls back into the sea.
    const speed = player.speed / FULL_SPEED
    if (speed > 0.06) {
      const sn = Math.sin(player.yaw),
        cs = Math.cos(player.yaw)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 122; i++) {
          const k = i + 167 * side,
            u = fract(w.time * (0.86 + random(k) * 0.6) + random(k + 7))
          const launch = 15.53 - random(k + 8) * 4.7
          const x = launch - u * (2.1 + speed * 5.3)
          const z =
            side *
            ((16 - launch) * 0.24 +
              0.2 +
              u * (1.7 + speed * (1.15 + random(k + 29) * 2.15)))
          const y = 0.08 + u * (1 - u) * speed * (1.4 + random(k + 27) * 4.8)
          const mist = i < 28
          cloud.add(
            player.x + cs * x - sn * z,
            y,
            player.z + sn * x + cs * z,
            mist ? 0.32 + u * 0.61 : 0.019 + random(k + 3) * 0.063,
            speed * (1 - u * u) * (mist ? 0.54 : 0.96),
            mist ? 1 : 3,
            k + u,
            mist ? 0.74 : 1.2,
          )
        }
      }
    }
    cloud.flush(dusk)
    fire.flush(dusk)
  }
  return { salvo, glare, impact }
}
