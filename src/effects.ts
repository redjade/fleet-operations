import * as T from 'three'
import { FULL_SPEED, shellArcHeight, type Boat, type World } from './sim'
import type { TurretRig } from './ship'
import type { Weather } from './sea'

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
  const cloud = puffs(scene, 3000),
    fire = puffs(scene, 950, true)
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
    weather: Weather = 'clear',
    camPos?: T.Vector3,
  ) {
    light.intensity = 0
    glare.w = impact.w = 0
    activeKeys.clear()
    let bestHeat = 0
    let bestSplashAge = Infinity
    for (const s of w.shots) {
      const key = `${s.caliber}:${s.from}:${s.x.toFixed(1)}:${s.z.toFixed(1)}:${s.tx.toFixed(1)}:${s.tz.toFixed(1)}`
      activeKeys.add(key)
      let shot = launches.get(key)
      const age = s.age
      const stamp = w.time - age
      const isSec = s.caliber === 'secondary'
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
        if (isSec) {
          const toX = s.tx - s.x,
            toZ = s.tz - s.z
          const len = Math.hypot(toX, toZ) || 1
          dir.set(toX / len, 0.14, toZ / len).normalize()
          const rightX = -Math.sin(heading),
            rightZ = Math.cos(heading)
          const side = rightX * toX + rightZ * toZ >= 0 ? 1 : -1
          muzzle.set(
            s.x + rightX * side * 1.65,
            2.15,
            s.z + rightZ * side * 1.65,
          )
          barrels = [-0.35, 0.35]
        } else if (ship && ship.turrets.length) {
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
      const heat = sat(1 - age / (isSec ? 0.22 : 0.38))
      const distToPlayer = Math.hypot(m.x - player.x, m.z - player.z)
      if (!isSec && heat > 0 && (s.from === player.slot || distToPlayer < 190)) {
        const priority = s.from === player.slot ? heat + 1 : heat
        if (priority > bestHeat) {
          bestHeat = priority
          light.position.copy(m).addScaledVector(d, 1.15)
          light.intensity = 105 * heat ** 1.4
          glare.set(m.x, m.y, m.z, heat)
        }
      }

      const emitTurretBlast = (om: T.Vector3, od: T.Vector3, sc: number, seedOff: number) => {
        const hLen = Math.hypot(od.x, od.z) || 1
        const rightX = -od.z / hLen,
          rightZ = od.x / hLen
        const jetCount = isSec ? 5 : 11
        const smokeCount = isSec ? 5 : 12
        for (let idx = 0; idx < barrels.length; idx++) {
          const a = age - idx * 0.034
          if (a < 0) continue
          const zOff = barrels[idx]
          const sx = om.x + rightX * zOff,
            sz = om.z + rightZ * zOff
          const push = 1 - Math.exp(-8 * a)
          const burn = sat(1 - a / (isSec ? 0.18 : 0.295))
          if (burn) {
            for (let i = 0; i < jetCount; i++) {
              const f = i / Math.max(1, jetCount - 1),
                r = (0.27 + push * (0.67 + f * 0.82)) * sc
              const advance = (0.12 + push * (0.4 + f * 5.7)) * sc
              const spread = (random(i + idx * 13 + seedOff) - 0.5) * f * push * 2.8 * sc
              fire.add(
                sx + od.x * advance + rightX * spread,
                om.y + od.y * advance + spread * 0.47,
                sz + od.z * advance + rightZ * spread,
                r,
                sat(burn * 2.15),
                2,
                7 * i + idx * 30 + seedOff - a * 2,
              )
            }
            fire.add(
              sx + od.x * 1.3 * sc,
              om.y + od.y * 1.3 * sc + 0.14,
              sz + od.z * 1.3 * sc,
              (5 + push * 2) * sc,
              burn * 0.81,
              4,
              0,
            )
          }
          for (let i = 0; i < smokeCount; i++) {
            const k = i + idx * 19 + s.from * 29 + seedOff
            const f = random(k),
              side = (random(k + 45) - 0.5) * (1.4 + 3 * push + 1.6 * a) * sc
            const distance = ((0.75 + f * 6.3) * push + a * 0.7) * sc
            const height =
              ((0.65 + random(k + 87) * 1.06) * a +
                push * (random(k + 61) * 1.95 - 0.46)) *
              sc
            const radius =
              (0.35 + push * 1.72 + Math.sqrt(a) * 1.53) *
              (0.59 + random(k + 144) * 0.62) *
              sc
            const alpha = sat((a + 0.04) * 6) * sat(1 - a / (isSec ? 1.4 : 2.85)) ** 1.55
            cloud.add(
              sx + od.x * distance + rightX * side - a * 1.95,
              om.y + od.y * distance + height,
              sz + od.z * distance + rightZ * side + 0.55 * a,
              radius,
              alpha * (isSec ? 0.45 : 0.59),
              -(heat ** 2),
              k * 1.49 + 0.36 * a,
            )
          }
        }
      }

      emitTurretBlast(m, d, isSec ? 0.48 : 1.0, 0)
      // Broadside main salvos visually fire from both fore and aft turrets!
      if (!isSec && s.salvo === 'broadside' && age < 2.85) {
        const boat = w.boats.find((o) => o.slot === s.from)
        const ship = ships[s.from]
        if (boat && ship && ship.turrets.length >= 2) {
          const aftRig = ship.turrets[ship.turrets.length - 1]
          aftRig.guns.updateWorldMatrix(true, false)
          const ad = vec().set(1, 0, 0).transformDirection(aftRig.guns.matrixWorld)
          const am = vec().set(...aftRig.muzzle).applyMatrix4(aftRig.guns.matrixWorld)
          am.x += s.x - boat.x
          am.z += s.z - boat.z
          emitTurretBlast(am, ad, 0.9, 137)
        }
      }

      const duration = s.duration || 1.8
      if (age < duration) {
        const u = age / duration
        const arcH = shellArcHeight(s.caliber, duration)
        const isFriendly = s.team === player.team
        const trailN = isSec ? 4 : 6
        for (let i = 0; i < trailN; i++) {
          const v = Math.max(0, u - i * 0.0036)
          fire.add(
            m.x + (s.tx - m.x) * v,
            m.y * (1 - v) + arcH * v * (1 - v),
            m.z + (s.tz - m.z) * v,
            (isSec ? 0.14 : isFriendly ? 0.24 : 0.3) - i * 0.02,
            1 - i / trailN,
            isFriendly ? (i ? 4 : 3) : 2,
            5,
          )
        }
      } else {
        const a = age - duration
        const ix = s.ix ?? s.tx
        const iy = s.iy ?? 0
        const iz = s.iz ?? s.tz
        const isTerrain = w.mode === 'duel' && s.result === 'terrain'
        const isShipHit =
          w.mode === 'duel' && (s.result === 'hit' || s.result === 'glance')
        if (isTerrain) {
          const scale = isSec ? 0.58 : 1.15
          const boom = sat(1 - a / 0.45)
          if (boom > 0) {
            for (let i = 0; i < (isSec ? 6 : 12); i++) {
              const ang = i * 2.39
              const rad = random(i + 15) * 2.8 * scale * (0.35 + a * 1.9)
              fire.add(
                ix + Math.cos(ang) * rad,
                iy + 0.8 + random(i + 9) * 3.0 * scale + a * 3.2,
                iz + Math.sin(ang) * rad,
                (1.0 + random(i + 5) * 1.2) * scale * (0.65 + boom * 0.5),
                boom * 0.9,
                2,
                i * 13 + a * 2,
              )
            }
          }
          for (let i = 0; i < (isSec ? 10 : 22); i++) {
            const k = i + 307 + s.from * 13
            const ang = i * 2.4
            const rad = (0.7 + random(k) * 5.2) * scale * (0.35 + a * 1.7)
            const h = iy + 0.4 + (3.2 + random(k + 3) * 8.5) * scale * a - 2.6 * a * a
            cloud.add(
              ix + Math.cos(ang) * rad - a * 1.2,
              Math.max(iy - 0.5, h),
              iz + Math.sin(ang) * rad + a * 0.5,
              (1.1 + a * 2.2) * scale * (0.7 + random(k + 7) * 0.5),
              sat(1 - a / 1.2) * 0.82,
              -sat(1 - a / 0.25) * 0.5,
              k + 0.3 * a,
            )
          }
        } else if (isShipHit) {
          const scale = (isSec ? 0.52 : 1.0) * (s.result === 'hit' ? 1.0 : 0.68)
          const boom = sat(1 - a / 0.55)
          if (boom > 0) {
            const fc = isSec ? 7 : 14
            for (let i = 0; i < fc; i++) {
              const angle = i * 2.39,
                rad = random(i + 7) * 2.9 * scale * (0.4 + a * 2.2)
              fire.add(
                ix + Math.cos(angle) * rad,
                2.0 + (0.6 + random(i + 3) * 3.4) * scale + a * 3.5,
                iz + Math.sin(angle) * rad,
                (1.1 + random(i + 19) * 1.4) * scale * (0.65 + boom * 0.55),
                boom * 0.95,
                2,
                i * 11 + a * 3,
              )
            }
            fire.add(ix, 2.6, iz, 4.8 * scale, boom * 0.85, 4, 0)
          }
          const sc = isSec ? 10 : 20
          for (let i = 0; i < sc; i++) {
            const k = i + 211 + s.from * 17
            const angle = i * 2.4
            const radial = (0.8 + random(k) * 3.6) * scale * (0.3 + a * 1.4)
            const y = 2.0 + a * (3.8 + random(k + 5) * 4.5)
            const alpha = sat((a + 0.05) * 4) * sat(1 - a / 1.2)
            cloud.add(
              ix + Math.cos(angle) * radial - a * 1.3,
              y,
              iz + Math.sin(angle) * radial + a * 0.4,
              (1.0 + a * 2.0) * scale * (0.7 + random(k + 9) * 0.6),
              alpha * 0.72,
              -sat(1 - a / 0.4),
              k + 0.4 * a,
            )
          }
        } else {
          const spScale = isSec ? 0.5 : 1.0
          if (!isSec && a < bestSplashAge) {
            bestSplashAge = a
            impact.set(ix, a, iz, 1)
          }
          const ringCount = isSec ? 6 : 12
          for (let i = 0; i < ringCount; i++) {
            const angle = i * 2.4
            cloud.add(
              ix + 5 * spScale * a * Math.cos(angle),
              1 + a * 1.65 * spScale,
              iz + 5 * spScale * a * Math.sin(angle),
              (1.4 + 2.4 * a) * spScale,
              0.65 * sat(1 - a / 1.2),
              1,
              i + 0.45 * a,
              0.74,
            )
          }
          const dropCount = isSec ? 30 : 85
          for (let i = 0; i < dropCount; i++) {
            const angle = i * 2.4,
              k = random(i + 12),
              radial = (1.4 + 11 * k) * a * spScale
            const y = ((38 - 20 * k + random(i) * 6) * a - 34 * a * a) * spScale
            if (y < 0) continue
            cloud.add(
              ix + radial * Math.cos(angle),
              y,
              iz + radial * Math.sin(angle),
              (i < 24 * spScale ? 1.36 + a * 1.59 : 0.079 + k * 0.18) * spScale,
              sat(1 - a / 1.2),
              i < 24 * spScale ? 1 : 3,
              i - a,
              i < 24 * spScale ? 1.85 : 2.3,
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
    // Ship-to-ship collision water spray and spark bursts.
    for (const c of w.crashes ?? []) {
      if (c.age < 0 || c.age > 1.1) continue
      const u = c.age / 1.1
      const fade = sat(1 - u)
      for (let i = 0; i < 18; i++) {
        const k = i * 29 + c.a * 11 + c.b * 7
        const ang = random(k) * Math.PI * 2
        const rad = (0.6 + random(k + 3) * 5.8) * (0.25 + u * 1.15)
        const h = (0.8 + random(k + 5) * 4.4) * Math.sin(Math.min(1, u * 1.2) * Math.PI)
        const spark = i < 7 && c.age < 0.48
        if (spark) {
          fire.add(
            c.x + Math.cos(ang) * rad * 0.7,
            1.4 + h * 0.75,
            c.z + Math.sin(ang) * rad * 0.7,
            0.35 + random(k + 8) * 0.5,
            fade * 0.9,
            2,
            k,
          )
        } else {
          cloud.add(
            c.x + Math.cos(ang) * rad,
            0.4 + h,
            c.z + Math.sin(ang) * rad,
            0.65 + u * 1.15,
            fade * 0.72,
            i % 2 === 0 ? 1 : 0,
            k + u,
          )
        }
      }
    }
    // Slanted 3D rain streaks & sea-spray gusts during storms and typhoons.
    if ((weather === 'storm' || weather === 'typhoon') && camPos) {
      const isTy = weather === 'typhoon'
      const rainCount = isTy ? 420 : 240
      for (let i = 0; i < rainCount; i++) {
        const k = i * 17 + 31
        const rx = (random(k) - 0.5) * (isTy ? 86 : 76)
        const rz = (random(k + 5) - 0.5) * (isTy ? 86 : 76)
        const fall = fract(
          w.time * ((isTy ? 2.6 : 1.8) + random(k + 9) * 0.9) + random(k + 2),
        )
        const ry = 28 - fall * 32
        cloud.add(
          camPos.x + rx - fall * (isTy ? 5.8 : 2.2),
          Math.max(0.2, camPos.y - 12 + ry),
          camPos.z + rz + fall * (isTy ? 2.4 : 1.1),
          isTy ? 0.044 : 0.036,
          (isTy ? 0.44 : 0.32) * Math.sin(fall * Math.PI),
          3,
          k,
          isTy ? 18 : 14,
        )
      }
      if (isTy) {
        for (let i = 0; i < 55; i++) {
          const k = i * 23 + 97
          const sx = (random(k) - 0.5) * 90
          const sz = (random(k + 7) - 0.5) * 90
          const drift = fract(w.time * 0.55 + random(k + 3))
          cloud.add(
            camPos.x + sx - drift * 18,
            0.7 + random(k + 11) * 1.4,
            camPos.z + sz + drift * 7,
            1.6 + random(k + 13) * 1.8,
            0.16 * Math.sin(drift * Math.PI),
            1,
            k + drift,
            0.55,
          )
        }
      }
    }
    cloud.flush(dusk)
    fire.flush(dusk)
  }
  return { salvo, glare, impact }
}
