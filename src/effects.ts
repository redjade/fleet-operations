import * as T from 'three'
import { FULL_SPEED, type Boat, type World } from './sim'
import type { TurretRig } from './ship'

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

type LaunchState = {
  age: number
  stamp: number
  dir: T.Vector3
  muzzle: T.Vector3
  barrels: number[]
}

export function effects(scene: T.Scene) {
  const cloud = puffs(scene, 1480),
    fire = puffs(scene, 512, true)
  const light = new T.PointLight(0xffa33f, 0, 15, 1.65)
  scene.add(light)
  const launches = new Map<string, LaunchState>()
  const activeKeys = new Set<string>()
  const glare = new T.Vector4(),
    impact = new T.Vector4()
  function salvo(
    w: World,
    player: Boat,
    ships: ({ turrets: TurretRig[] } | null)[],
    dusk: boolean,
  ) {
    light.intensity = 0
    glare.w = impact.w = 0
    activeKeys.clear()
    let bestHeat = 0
    let bestSplashAge = Infinity
    for (const s of w.shots) {
      const key = `${s.from}:${s.x.toFixed(1)}:${s.z.toFixed(1)}:${s.tx.toFixed(1)}:${s.tz.toFixed(1)}`
      activeKeys.add(key)
      let shot = launches.get(key)
      const age = s.age
      const stamp = w.time - age
      if (!shot || age < shot.age || Math.abs(stamp - shot.stamp) > 0.25) {
        const boat = w.boats.find((o) => o.slot === s.from)
        const ship = ships[s.from]
        const heading = boat?.yaw ?? 0
        const front =
          Math.cos(heading) * (s.tx - s.x) + Math.sin(heading) * (s.tz - s.z) >=
          0
        const dir = vec()
        const muzzle = vec()
        let barrels = [-0.513, 0, 0.513]
        if (ship && ship.turrets.length) {
          const rig =
            (front
              ? ship.turrets.find((t) => t.fore)
              : [...ship.turrets].reverse().find((t) => !t.fore)) ??
            ship.turrets[0]
          rig.guns.updateWorldMatrix(true, false)
          dir.set(1, 0, 0).transformDirection(rig.guns.matrixWorld)
          muzzle.set(...rig.muzzle).applyMatrix4(rig.guns.matrixWorld)
          barrels = rig.barrels
          if (boat) {
            muzzle.x += s.x - boat.x
            muzzle.z += s.z - boat.z
          }
        } else {
          dir.set(Math.cos(heading), 0.115, Math.sin(heading)).normalize()
          muzzle.set(s.x, 2.2, s.z)
        }
        shot = { age, stamp, dir, muzzle, barrels }
        launches.set(key, shot)
      }
      shot.age = age
      const { muzzle: m, dir: d, barrels } = shot
      const heat = sat(1 - age / 0.38)
      const distToPlayer = Math.hypot(m.x - player.x, m.z - player.z)
      if (heat > 0 && (s.from === player.slot || distToPlayer < 170)) {
        const priority = s.from === player.slot ? heat + 1 : heat
        if (priority > bestHeat) {
          bestHeat = priority
          light.position.copy(m).addScaledVector(d, 1.15)
          light.intensity = 105 * heat ** 1.4
          glare.set(m.x, m.y, m.z, heat)
        }
      }
      const hLen = Math.hypot(d.x, d.z) || 1
      const rightX = -d.z / hLen,
        rightZ = d.x / hLen
      // Per-barrel muzzle jets using each turret's actual barrel layout.
      for (let idx = 0; idx < barrels.length; idx++) {
        const a = age - idx * 0.034
        if (a < 0) continue
        const zOff = barrels[idx]
        const sx = m.x + rightX * zOff,
          sz = m.z + rightZ * zOff
        const push = 1 - Math.exp(-8 * a)
        const burn = sat(1 - a / 0.295)
        if (burn) {
          for (let i = 0; i < 11; i++) {
            const f = i / 10,
              r = 0.27 + push * (0.67 + f * 0.82)
            const advance = 0.12 + push * (0.4 + f * 5.7)
            const spread = (random(i + idx * 13) - 0.5) * f * push * 2.8
            fire.add(
              sx + d.x * advance + rightX * spread,
              m.y + d.y * advance + spread * 0.47,
              sz + d.z * advance + rightZ * spread,
              r,
              sat(burn * 2.15),
              2,
              7 * i + idx * 30 - a * 2,
            )
          }
          fire.add(
            sx + d.x * 1.3,
            m.y + d.y * 1.3 + 0.14,
            sz + d.z * 1.3,
            5 + push * 2,
            burn * 0.81,
            4,
            0,
          )
        }
        for (let i = 0; i < 12; i++) {
          const k = i + idx * 19 + s.from * 29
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
            sx + d.x * distance + rightX * side - a * 1.95,
            m.y + d.y * distance + height,
            sz + d.z * distance + rightZ * side + 0.55 * a,
            radius,
            alpha * 0.59,
            -(heat ** 2),
            k * 1.49 + 0.36 * a,
          )
        }
      }
      const duration = s.duration || 1.8
      if (age < duration) {
        const u = age / duration
        const arcH = 44 + 8 * duration
        const isFriendly = s.team === player.team
        for (let i = 0; i < 6; i++) {
          const v = Math.max(0, u - i * 0.0036)
          fire.add(
            m.x + (s.tx - m.x) * v,
            m.y * (1 - v) + arcH * v * (1 - v),
            m.z + (s.tz - m.z) * v,
            (isFriendly ? 0.24 : 0.3) - i * 0.025,
            1 - i / 6,
            isFriendly ? (i ? 4 : 3) : 2,
            5,
          )
        }
      } else {
        const a = age - duration
        const isShipHit =
          w.mode === 'duel' && (s.result === 'hit' || s.result === 'glance')
        if (isShipHit) {
          const scale = s.result === 'hit' ? 1.0 : 0.68
          const boom = sat(1 - a / 0.55)
          if (boom > 0) {
            for (let i = 0; i < 14; i++) {
              const angle = i * 2.39,
                rad = random(i + 7) * 2.9 * scale * (0.4 + a * 2.2)
              fire.add(
                s.tx + Math.cos(angle) * rad,
                2.0 + (0.6 + random(i + 3) * 3.4) * scale + a * 3.5,
                s.tz + Math.sin(angle) * rad,
                (1.1 + random(i + 19) * 1.4) * scale * (0.65 + boom * 0.55),
                boom * 0.95,
                2,
                i * 11 + a * 3,
              )
            }
            fire.add(s.tx, 2.6, s.tz, 4.8 * scale, boom * 0.85, 4, 0)
          }
          for (let i = 0; i < 20; i++) {
            const k = i + 211 + s.from * 17
            const angle = i * 2.4
            const radial = (0.8 + random(k) * 3.6) * scale * (0.3 + a * 1.4)
            const y = 2.0 + a * (3.8 + random(k + 5) * 4.5)
            const alpha = sat((a + 0.05) * 4) * sat(1 - a / 1.2)
            cloud.add(
              s.tx + Math.cos(angle) * radial - a * 1.3,
              y,
              s.tz + Math.sin(angle) * radial + a * 0.4,
              (1.0 + a * 2.0) * scale * (0.7 + random(k + 9) * 0.6),
              alpha * 0.72,
              -sat(1 - a / 0.4),
              k + 0.4 * a,
            )
          }
        } else {
          if (a < bestSplashAge) {
            bestSplashAge = a
            impact.set(s.tx, a, s.tz, 1)
          }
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
    }
    for (const key of launches.keys()) {
      if (!activeKeys.has(key)) launches.delete(key)
    }
    // Smooth bow spray for player ship and nearest moving secondary ship.
    const emitBowSpray = (b: Boat, countPerSide: number) => {
      const speed = b.speed / FULL_SPEED
      if (b.hp <= 0 || speed <= 0.06) return
      const sn = Math.sin(b.yaw),
        cs = Math.cos(b.yaw)
      const beamExtra = b.ship === 'bismarck' ? 0.24 : 0
      for (const side of [-1, 1]) {
        for (let i = 0; i < countPerSide; i++) {
          const k = i + 167 * side + b.slot * 53,
            u = fract(w.time * (0.78 + random(k) * 0.55) + random(k + 7))
          const arc = Math.sin(u * Math.PI)
          const launch = 15.53 - random(k + 8) * 4.5
          const x = launch - u * (2.0 + speed * 4.8)
          const z =
            side *
            ((16 - launch) * 0.24 +
              beamExtra +
              0.22 +
              u * (1.6 + speed * (1.2 + random(k + 29) * 2.0)))
          const y = 0.06 + arc * speed * (0.42 + random(k + 27) * 1.15)
          const mist = i < Math.round(countPerSide * 0.26)
          cloud.add(
            b.x + cs * x - sn * z,
            y,
            b.z + sn * x + cs * z,
            mist
              ? 0.28 + u * 0.58 + random(k + 13) * 0.16
              : 0.02 + random(k + 3) * 0.058,
            speed * arc * (mist ? 0.5 : 0.88),
            mist ? 1 : 3,
            k + u,
            mist ? 0.78 : 1.15,
          )
        }
      }
    }
    emitBowSpray(player, 122)
    let second: Boat | null = null
    let bestDist = 220
    for (const o of w.boats) {
      if (o.slot === player.slot || o.hp <= 0) continue
      const d = Math.hypot(o.x - player.x, o.z - player.z)
      if (d < bestDist) {
        bestDist = d
        second = o
      }
    }
    if (second) emitBowSpray(second, 48)
    cloud.flush(dusk)
    fire.flush(dusk)
  }
  return { salvo, glare, impact }
}
