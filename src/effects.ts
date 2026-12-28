import * as T from 'three'
import {
  airstrikePosition,
  CAP_DURATION,
  CAP_RADIUS,
  ESCORT_RADAR_RADIUS,
  FULL_SPEED,
  RADAR_DURATION,
  RECON_RADIUS,
  SHIP_STATS,
  shellArcHeight,
  SUPPORT_DECK_RADIUS,
  supportAuraSource,
  type AirStrike,
  type Boat,
  type World,
} from './sim'
import { HULL_PROFILES, type TurretRig } from './ship'
import { seaHeight, seaState, type Weather } from './sea'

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
    uniforms: { dusk: { value: 0 }, rainTilt: { value: 0 } },
    vertexShader: `
   uniform float rainTilt;
   attribute vec4 pose,state;
   varying vec2 p;
   varying vec4 params;
   void main(){
     vec4 v=viewMatrix*vec4(pose.xyz,1.);
     vec2 q=position.xy*pose.w*vec2(1.,state.w);
     if(state.y>2.5&&state.w>5.){
       q.x+=q.y*rainTilt;
     }
     v.xy+=q;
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
      c*=1.-1.7*max(0.,type);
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
    flush(dusk: boolean, rainTilt = 0) {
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
      mat.uniforms.rainTilt.value = rainTilt
      count = 0
    },
  }
}
const fract = (x: number) => x - Math.floor(x)
const random = (i: number) => fract(Math.sin(i * 873.23 + 1.113) * 3289.31)
const sat = (a: number) => Math.min(1, Math.max(0, a))
const vec = () => new T.Vector3()

type TurretOrigin = {
  index: number
  dir: T.Vector3
  right: T.Vector3
  muzzle: T.Vector3
  barrels: number[]
}

type LaunchState = {
  age: number
  stamp: number
  origins: TurretOrigin[]
  shellOrigin: T.Vector3
}

// Flak and strike effects outlive their simulation events, so each one is
// remembered with the sim time it began at and replayed purely from w.time.
type FlakPuff = {
  born: number
  x: number
  y: number
  z: number
  from: number
  hit: boolean
  seed: number
}
type StrikeFx = {
  born: number
  x: number
  z: number
  // Last flying altitude; a wing shot down falls from here.
  y: number
  // Unit direction across the attack run, to space out the two drops.
  acrossX: number
  acrossZ: number
  planes: number
  kind: AirStrike['kind']
  result: AirStrike['result']
}
const FLAK_LIFE = 1.7
const FLAK_MAX = 40
const FLAK_TRACER = 0.15
const STRIKE_FX_LIFE = 2.4
const STRIKE_FALL = 0.55
// Positive cloud kinds up to 0.5 darken the smoke.
const DARK_SMOKE = 0.38

const WIND_X = -0.917
const WIND_Z = 0.4

function smokeWindSpeed(weather: Weather): number {
  if (weather === 'typhoon') return 7.4
  if (weather === 'storm') return 4.2
  if (weather === 'fog') return 0.9
  return 1.85
}

export function effects(scene: T.Scene) {
  const cloud = puffs(scene, 4200),
    fire = puffs(scene, 1100, true)
  const light = new T.PointLight(0xffa33f, 0, 15, 1.65)
  scene.add(light)
  const launches = new Map<string, LaunchState>()
  const activeKeys = new Set<string>()
  const flak = new Map<string, FlakPuff>()
  const strikeAlt = new Map<number, number>()
  const strikeFx = new Map<number, StrikeFx>()
  const glare = new T.Vector4(),
    impact = new T.Vector4()
  let lastWorldTime = -1
  let lastWorldMode = ''

  function clearEvents() {
    launches.clear()
    flak.clear()
    strikeAlt.clear()
    strikeFx.clear()
  }

  function reset() {
    clearEvents()
    activeKeys.clear()
    lastWorldTime = -1
    lastWorldMode = ''
    light.intensity = 0
    glare.set(0, 0, 0, 0)
    impact.set(0, 0, 0, 0)
  }

  function salvo(
    w: World,
    player: Boat,
    ships: ({ turrets: TurretRig[] } | null)[],
    dusk: boolean,
    weather: Weather = 'clear',
    camPos?: T.Vector3,
    reduceFx = false,
    hideAir = false,
  ) {
    if (w.time < lastWorldTime - 0.01 || (lastWorldMode && w.mode !== lastWorldMode)) {
      clearEvents()
    }
    lastWorldTime = w.time
    lastWorldMode = w.mode

    light.intensity = 0
    glare.w = impact.w = 0
    activeKeys.clear()
    let bestHeat = 0
    let bestSplashAge = Infinity
    const windSpeed = smokeWindSpeed(weather)
    const windVx = WIND_X * windSpeed
    const windVz = WIND_Z * windSpeed
    const glareScale = reduceFx ? 0.28 : 1.0
    const flashScale = reduceFx ? 0.45 : 1.0

    const hullBlast = (
      ix: number,
      iz: number,
      a: number,
      scale: number,
      isSec: boolean,
      seed: number,
    ) => {
      const boom = sat(1 - a / 0.55)
      const hitSeaY = seaHeight(ix, iz, w.time, weather, w.mode) * (reduceFx ? 0.25 : 0.7)
      if (boom > 0) {
        const fc = isSec ? 7 : 14
        for (let i = 0; i < fc; i++) {
          const angle = i * 2.39,
            rad = random(i + 7) * 2.9 * scale * (0.4 + a * 2.2)
          fire.add(
            ix + Math.cos(angle) * rad,
            hitSeaY + 2.0 + (0.6 + random(i + 3) * 3.4) * scale + a * 3.5,
            iz + Math.sin(angle) * rad,
            (1.1 + random(i + 19) * 1.4) * scale * (0.65 + boom * 0.55),
            boom * 0.95 * flashScale,
            2,
            i * 11 + a * 3,
          )
        }
        fire.add(ix, hitSeaY + 2.6, iz, 4.8 * scale, boom * 0.85 * glareScale, 4, 0)
      }
      const sc = isSec ? 10 : 20
      for (let i = 0; i < sc; i++) {
        const k = i + 211 + seed
        const angle = i * 2.4
        const radial = (0.8 + random(k) * 3.6) * scale * (0.3 + a * 1.4)
        const y = hitSeaY + 2.0 + a * (3.8 + random(k + 5) * 4.5)
        const alpha = sat((a + 0.05) * 4) * sat(1 - a / 1.2)
        cloud.add(
          ix + Math.cos(angle) * radial + windVx * a * 0.7,
          y,
          iz + Math.sin(angle) * radial + windVz * a * 0.7,
          (1.0 + a * 2.0) * scale * (0.7 + random(k + 9) * 0.6),
          alpha * 0.72,
          -sat(1 - a / 0.4) * flashScale,
          k + 0.4 * a,
        )
      }
    }
    const splash = (
      ix: number,
      iz: number,
      a: number,
      spScale: number,
      isSec: boolean,
    ) => {
      const splashSeaY = seaHeight(ix, iz, w.time, weather, w.mode)
      if (!isSec && a < bestSplashAge) {
        bestSplashAge = a
        impact.set(ix, a, iz, 1)
      }
      const ringCount = isSec ? 6 : 12
      for (let i = 0; i < ringCount; i++) {
        const angle = i * 2.4
        cloud.add(
          ix + 5 * spScale * a * Math.cos(angle),
          splashSeaY + 1 + a * 1.65 * spScale,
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
          splashSeaY + y,
          iz + radial * Math.sin(angle),
          (i < 24 * spScale ? 1.36 + a * 1.59 : 0.079 + k * 0.18) * spScale,
          sat(1 - a / 1.2),
          i < 24 * spScale ? 1 : 3,
          i - a,
          i < 24 * spScale ? 1.85 : 2.3,
        )
      }
    }

    for (const s of w.shots) {
      const firedList = Array.isArray(s.turrets) ? s.turrets : []
      const key = `${s.caliber}:${s.from}:${firedList.join(',')}:${s.x.toFixed(1)}:${s.z.toFixed(1)}:${s.tx.toFixed(1)}:${s.tz.toFixed(1)}`
      activeKeys.add(key)
      let shot = launches.get(key)
      const age = s.age
      const stamp = w.time - age
      const isSec = s.caliber === 'secondary'
      if (!shot || age < shot.age || Math.abs(stamp - shot.stamp) > 0.25) {
        const boat = w.boats.find((o) => o.slot === s.from)
        const ship = ships[s.from]
        const heading = boat?.yaw ?? 0
        const origins: TurretOrigin[] = []

        if (isSec) {
          const toX = s.tx - s.x,
            toZ = s.tz - s.z
          const len = Math.hypot(toX, toZ) || 1
          const dir = vec().set(toX / len, 0.14, toZ / len).normalize()
          const right = vec().set(-dir.z, 0, dir.x).normalize()
          const sideX = -Math.sin(heading),
            sideZ = Math.cos(heading)
          const side = sideX * toX + sideZ * toZ >= 0 ? 1 : -1
          const sideOff = boat
            ? Math.max(0.75, HULL_PROFILES[boat.ship].waterlineHalfBeam * 0.92)
            : 1.65
          const secY =
            boat && HULL_PROFILES[boat.ship].halfLength < 12 ? 1.68 : 2.15
          const muzzle = vec().set(
            s.x + sideX * side * sideOff,
            secY + seaHeight(s.x, s.z, w.time, weather, w.mode) * 0.4,
            s.z + sideZ * side * sideOff,
          )
          origins.push({
            index: 0,
            dir,
            right,
            muzzle,
            barrels: [-0.35, 0.35],
          })
        } else if (ship && ship.turrets.length && firedList.length > 0) {
          for (const idx of firedList) {
            const rig = ship.turrets[idx]
            if (!rig) continue
            rig.guns.updateWorldMatrix(true, false)
            const dir = vec()
              .set(1, 0, 0)
              .transformDirection(rig.guns.matrixWorld)
              .normalize()
            const right = vec()
              .set(0, 0, 1)
              .transformDirection(rig.guns.matrixWorld)
              .normalize()
            const muzzle = vec()
              .set(...rig.muzzle)
              .applyMatrix4(rig.guns.matrixWorld)
            if (boat) {
              muzzle.x += s.x - boat.x
              muzzle.z += s.z - boat.z
            }
            origins.push({
              index: idx,
              dir,
              right,
              muzzle,
              barrels: rig.barrels,
            })
          }
        }

        const shellOrigin = origins.length
          ? origins[0].muzzle.clone()
          : vec().set(s.x, 2.2, s.z)
        shot = { age, stamp, origins, shellOrigin }
        launches.set(key, shot)
      }
      shot.age = age
      const heat = sat(1 - age / (isSec ? 0.22 : 0.38))

      if (!isSec && heat > 0 && shot.origins.length > 0) {
        const primary = shot.origins[0]
        const distToPlayer = Math.hypot(
          primary.muzzle.x - player.x,
          primary.muzzle.z - player.z,
        )
        if (s.from === player.slot || distToPlayer < 190) {
          const priority = s.from === player.slot ? heat + 1 : heat
          if (priority > bestHeat) {
            bestHeat = priority
            light.position
              .copy(primary.muzzle)
              .addScaledVector(primary.dir, 1.15)
            light.intensity = 105 * heat ** 1.4 * glareScale
            glare.set(
              primary.muzzle.x,
              primary.muzzle.y,
              primary.muzzle.z,
              heat * glareScale,
            )
          }
        }
      }

      const emitTurretBlast = (
        origin: TurretOrigin,
        sc: number,
        seedOff: number,
      ) => {
        const { muzzle: om, dir: od, right: oright, barrels } = origin
        const jetCount = isSec ? 5 : 11
        const smokeCount = isSec ? 5 : 12
        for (let idx = 0; idx < barrels.length; idx++) {
          const a = age - idx * 0.025
          if (a < 0) continue
          const zOff = barrels[idx]
          const sx = om.x + oright.x * zOff,
            sy = om.y + oright.y * zOff,
            sz = om.z + oright.z * zOff
          const push = 1 - Math.exp(-8 * a)
          const burn = sat(1 - a / (isSec ? 0.18 : 0.295))
          if (burn) {
            for (let i = 0; i < jetCount; i++) {
              const f = i / Math.max(1, jetCount - 1),
                r = (0.27 + push * (0.67 + f * 0.82)) * sc
              const advance = (0.12 + push * (0.4 + f * 5.7)) * sc
              const spread =
                (random(i + idx * 13 + seedOff) - 0.5) * f * push * 2.8 * sc
              fire.add(
                sx + od.x * advance + oright.x * spread,
                sy + od.y * advance + oright.y * spread + spread * 0.42,
                sz + od.z * advance + oright.z * spread,
                r,
                sat(burn * 2.15) * flashScale,
                2,
                7 * i + idx * 30 + seedOff - a * 2,
              )
            }
            fire.add(
              sx + od.x * 1.3 * sc,
              sy + od.y * 1.3 * sc + 0.14,
              sz + od.z * 1.3 * sc,
              (5 + push * 2) * sc,
              burn * 0.81 * glareScale,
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
            const alpha =
              sat((a + 0.04) * 6) *
              sat(1 - a / (isSec ? 1.4 : 2.85)) ** 1.55
            cloud.add(
              sx + od.x * distance + oright.x * side + windVx * a,
              sy + od.y * distance + oright.y * side + height,
              sz + od.z * distance + oright.z * side + windVz * a,
              radius,
              alpha * (isSec ? 0.45 : 0.59),
              -(heat ** 2) * flashScale,
              k * 1.49 + 0.36 * a,
            )
          }
        }
      }

      const shooterBoat = w.boats.find((o) => o.slot === s.from)
      const blastScale = isSec
        ? 0.48
        : shooterBoat?.ship === 'asashio'
          ? 0.64
          : shooterBoat?.ship === 'tiger'
            ? 0.78
            : 1.0
      for (const origin of shot.origins) {
        emitTurretBlast(origin, blastScale, origin.index * 73)
      }

      const m = shot.shellOrigin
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
                boom * 0.9 * flashScale,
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
              ix + Math.cos(ang) * rad + windVx * a * 0.65,
              Math.max(iy - 0.5, h),
              iz + Math.sin(ang) * rad + windVz * a * 0.65,
              (1.1 + a * 2.2) * scale * (0.7 + random(k + 7) * 0.5),
              sat(1 - a / 1.2) * 0.82,
              -sat(1 - a / 0.25) * 0.5 * flashScale,
              k + 0.3 * a,
            )
          }
        } else if (isShipHit) {
          hullBlast(
            ix,
            iz,
            a,
            (isSec ? 0.52 : 1.0) * (s.result === 'hit' ? 1.0 : 0.68),
            isSec,
            s.from * 17,
          )
        } else {
          const spScale = isSec ? 0.5 : 1.0
          splash(ix, iz, a, spScale, isSec)
        }
      }
    }
    for (const key of launches.keys()) {
      if (!activeKeys.has(key)) launches.delete(key)
    }

    // Anti-aircraft fire: tracers climb from the ship, then a dark puff opens.
    for (const e of w.aaBursts ?? []) {
      const key = `${e.from}:${e.x.toFixed(2)}:${e.y.toFixed(2)}:${e.z.toFixed(2)}`
      if (flak.has(key)) continue
      if (flak.size >= FLAK_MAX) flak.delete(flak.keys().next().value!)
      flak.set(key, {
        born: w.time - e.age,
        x: e.x,
        y: e.y,
        z: e.z,
        from: e.from,
        hit: e.hit,
        seed: fract(e.x * 0.317 + e.z * 0.713) * 400,
      })
    }
    for (const [key, f] of flak) {
      const age = w.time - f.born
      if (age > FLAK_LIFE) {
        flak.delete(key)
        continue
      }
      if (hideAir) continue
      const gun = w.boats.find((o) => o.slot === f.from)
      if (gun && age < FLAK_TRACER + 0.1) {
        const streaks = reduceFx ? 1 : 3
        const cs = Math.cos(gun.yaw),
          sn = Math.sin(gun.yaw)
        const spacing = HULL_PROFILES[gun.ship].halfLength * 0.32
        for (let j = 0; j < streaks; j++) {
          const off = (j - (streaks - 1) / 2) * spacing
          const gx = gun.x + cs * off,
            gz = gun.z + sn * off
          const head = (age - j * 0.03) / FLAK_TRACER
          // Overlapping sparks, spaced in world units, read as one streak.
          const gap = 0.3 / Math.max(1, Math.hypot(f.x - gx, f.y - 2.7, f.z - gz))
          for (let i = 0; i < 16; i++) {
            const v = head - i * gap
            if (v < 0 || v > 1) continue
            fire.add(
              gx + (f.x - gx) * v,
              2.7 + (f.y - 2.7) * v,
              gz + (f.z - gz) * v,
              0.3 - i * 0.012,
              (1 - i / 17) * (reduceFx ? 0.6 : 1),
              i ? 2 : 3,
              5,
            )
          }
        }
      }
      const a = age - FLAK_TRACER
      if (a < 0) continue
      const size = f.hit ? 1 : 0.78
      const pop = sat(1 - a / 0.13)
      if (pop > 0) {
        fire.add(f.x, f.y, f.z, (0.7 + a * 5) * size, pop * flashScale, 2, f.seed)
        fire.add(f.x, f.y, f.z, 2.6 * size, pop * 0.6 * glareScale, 4, 0)
      }
      const open = 1 - Math.exp(-9 * a)
      const fade = sat(a * 22) * sat(1 - a / (FLAK_LIFE - FLAK_TRACER)) ** 1.3
      for (let i = 0; i < 6; i++) {
        const k = i * 7 + f.seed
        const ang = i * 2.4 + f.seed
        const rad = (0.25 + random(k) * 0.95) * open * size
        cloud.add(
          f.x + Math.cos(ang) * rad + windVx * a * 0.5,
          f.y + (random(k + 3) - 0.5) * 1.5 * open * size + a * 0.25,
          f.z + Math.sin(ang) * rad + windVz * a * 0.5,
          (0.45 + open * (0.75 + random(k + 5) * 0.4) + a * 0.35) * size,
          fade * 0.78,
          DARK_SMOKE,
          k + a * 0.3,
        )
      }
    }

    // Air strikes: plumes where the drops land, or where a wing came down.
    for (const a of w.airstrikes ?? []) {
      if (!a.resolved) {
        strikeAlt.set(a.id, airstrikePosition(a).y)
        continue
      }
      if (strikeFx.has(a.id) || a.result === 'flying') continue
      const dx = a.tx - a.x,
        dz = a.tz - a.z
      const len = Math.hypot(dx, dz) || 1
      strikeFx.set(a.id, {
        born: w.time - Math.max(0, a.age - a.duration),
        x: a.tx,
        z: a.tz,
        y: strikeAlt.get(a.id) ?? airstrikePosition(a).y,
        acrossX: -dz / len,
        acrossZ: dx / len,
        planes: a.planesLeft,
        kind: a.kind,
        result: a.result,
      })
      strikeAlt.delete(a.id)
    }
    for (const [id, f] of strikeFx) {
      const age = w.time - f.born
      if (age > STRIKE_FX_LIFE) {
        strikeFx.delete(id)
        continue
      }
      if (hideAir) continue
      const wet = (x: number, z: number, a: number, scale: number) => {
        if (a >= 0 && a < 1.2) splash(x, z, a, scale, false)
      }
      if (f.result === 'shotdown') {
        const seaY = seaHeight(f.x, f.z, w.time, weather, w.mode)
        const pop = sat(1 - age / 0.32)
        if (pop > 0) {
          for (let i = 0; i < 6; i++) {
            const ang = i * 2.4
            const rad = random(i + id) * 1.5 * (0.4 + age * 3)
            fire.add(
              f.x + Math.cos(ang) * rad,
              f.y + (random(i + id + 4) - 0.5) * 1.6,
              f.z + Math.sin(ang) * rad,
              0.8 + random(i + 9) * 0.7,
              pop * 0.9 * flashScale,
              2,
              i * 11 + age * 3,
            )
          }
          fire.add(f.x, f.y, f.z, 4, pop * 0.7 * glareScale, 4, 0)
        }
        // A smoke trail follows the wing down to the water.
        for (let i = 0; i < 28; i++) {
          const v = i / 27
          const a = age - v * STRIKE_FALL
          if (a < 0) continue
          const k = i * 5 + id
          cloud.add(
            f.x + (random(k) - 0.5) * 1.1 + windVx * a * 0.5,
            f.y + (seaY + 0.6 - f.y) * v * (0.45 + 0.55 * v) + a * 0.6,
            f.z + (random(k + 2) - 0.5) * 1.1 + windVz * a * 0.5,
            0.8 + a * 1.25,
            sat(a * 12) * sat(1 - a / 1.7) * 0.7,
            DARK_SMOKE * 0.8,
            k + a * 0.3,
          )
        }
        wet(f.x, f.z, age - STRIKE_FALL, 0.72)
        continue
      }
      const drops = Math.max(1, Math.min(2, f.planes))
      const hit = f.result === 'hit'
      for (let i = 0; i < drops; i++) {
        const off = drops > 1 ? (i - 0.5) * (f.kind === 'dive' ? 4.4 : 6) : 0
        const x = f.x + f.acrossX * off,
          z = f.z + f.acrossZ * off
        const a = age - i * 0.14
        // Torpedo hits throw up the taller column of water.
        wet(x, z, a, f.kind === 'torpedo' ? (hit ? 1.3 : 1.05) : hit ? 0.95 : 1.15)
        if (hit && a >= 0 && a < 1.2)
          hullBlast(x, z, a, f.kind === 'dive' ? 1.15 : 0.9, false, id * 17 + i)
      }
    }

    // Smooth bow spray + heavy rough-sea bow-slam white-water bursts anchored to real wave surface.
    const isRough = weather === 'storm' || weather === 'typhoon'
    const isTy = weather === 'typhoon'
    const emitBowSpray = (b: Boat, countPerSide: number) => {
      if (b.hp <= 0) return
      const speed = b.speed / FULL_SPEED
      const sn = Math.sin(b.yaw),
        cs = Math.cos(b.yaw)
      const prof = HULL_PROFILES[b.ship]
      const halfL = prof.halfLength
      const beam = prof.waterlineHalfBeam
      const scL = halfL / 16
      const scB = beam / 1.8
      const scP = 0.52 + 0.48 * scL
      const bowOff = halfL - 1.5 * scL
      const bowX = b.x + cs * bowOff
      const bowZ = b.z + sn * bowOff
      const bowSea = seaState(bowX, bowZ, w.time, weather, w.mode)
      const baseSeaY = bowSea.y * (reduceFx ? 0.25 : 0.85)

      if (speed > 0.06) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < countPerSide; i++) {
            const k = i + 167 * side + b.slot * 53,
              u = fract(w.time * (0.78 + random(k) * 0.55) + random(k + 7))
            const arc = Math.sin(u * Math.PI)
            const launch = halfL - 0.47 * scL - random(k + 8) * (4.5 * scL)
            const x = launch - u * (2.0 + speed * 4.8) * scL
            const hullZ =
              Math.min(beam * 0.9, (halfL - launch) * 0.24 * (scB / scL)) +
              0.22 * scB
            const z =
              side *
              (hullZ +
                u *
                  (1.6 + speed * (1.2 + random(k + 29) * 2.0)) *
                  (0.45 + 0.55 * scB))
            const y =
              baseSeaY +
              0.09 * scP +
              arc * speed * (0.42 + random(k + 27) * 1.15) * scP
            const mist = i < Math.round(countPerSide * 0.26)
            cloud.add(
              b.x + cs * x - sn * z,
              y,
              b.z + sn * x + cs * z,
              (mist
                ? 0.28 + u * 0.58 + random(k + 13) * 0.16
                : 0.02 + random(k + 3) * 0.058) * scP,
              speed * arc * (mist ? 0.5 : 0.88),
              mist ? 1 : 3,
              k + u,
              mist ? 0.78 : 1.15,
            )
          }
        }
      }

      // Heavy bow-slam green-water & white-foam spray when plunging into steep storm/typhoon crests.
      if (isRough && (bowSea.crest > 0.34 || bowSea.y > (isTy ? 0.85 : 0.45))) {
        const slamRaw = Math.max(
          (bowSea.crest - 0.30) * 1.1,
          (bowSea.y - (isTy ? 0.65 : 0.35)) * 0.55,
        )
        const slam =
          sat(slamRaw) *
          (0.42 + 0.58 * speed) *
          (isTy ? 1.0 : 0.62) *
          (reduceFx ? 0.45 : 1.0)
        if (slam > 0.08) {
          const burstCount = Math.round((isTy ? 36 : 18) * (countPerSide > 80 ? 1 : 0.55))
          for (let i = 0; i < burstCount; i++) {
            const side = i % 2 === 0 ? 1 : -1
            const k = i * 31 + b.slot * 71 + 409
            const u = fract(w.time * (0.95 + random(k) * 0.65) + random(k + 4))
            const arc = Math.sin(u * Math.PI)
            const x =
              halfL -
              0.8 * scL -
              random(k + 7) * (5.2 * scL) -
              u * (2.6 + speed * 4.5) * scL
            const z =
              side *
              ((0.55 + random(k + 11) * 1.1) * scB +
                u * (3.2 + random(k + 13) * 3.6) * (0.5 + 0.5 * scB))
            const lift =
              arc *
              (2.2 + random(k + 17) * (isTy ? 4.6 : 2.6)) *
              (0.55 + 0.45 * slam) *
              (0.62 + 0.38 * scL)
            const mist = i < burstCount * 0.65
            cloud.add(
              b.x + cs * x - sn * z + WIND_X * u * (isTy ? 4.5 : 2.0),
              baseSeaY + 0.3 * scP + lift,
              b.z + sn * x + cs * z + WIND_Z * u * (isTy ? 4.5 : 2.0),
              (mist
                ? (0.65 + u * 1.35 + random(k + 19) * 0.45) * (0.75 + 0.4 * slam)
                : 0.08 + random(k + 23) * 0.14) * scP,
              slam * arc * (mist ? 0.64 : 0.85),
              mist ? 1 : 3,
              k + u * 1.4,
              mist ? 0.82 : 1.45,
            )
          }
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
      const crashSeaY = seaHeight(c.x, c.z, w.time, weather, w.mode) * (reduceFx ? 0.25 : 0.7)
      for (let i = 0; i < 18; i++) {
        const k = i * 29 + c.a * 11 + c.b * 7
        const ang = random(k) * Math.PI * 2
        const rad = (0.6 + random(k + 3) * 5.8) * (0.25 + u * 1.15)
        const h = (0.8 + random(k + 5) * 4.4) * Math.sin(Math.min(1, u * 1.2) * Math.PI)
        const spark = i < 7 && c.age < 0.48
        if (spark) {
          fire.add(
            c.x + Math.cos(ang) * rad * 0.7,
            crashSeaY + 1.4 + h * 0.75,
            c.z + Math.sin(ang) * rad * 0.7,
            0.35 + random(k + 8) * 0.5,
            fade * 0.9 * flashScale,
            2,
            k,
          )
        } else {
          cloud.add(
            c.x + Math.cos(ang) * rad,
            crashSeaY + 0.4 + h,
            c.z + Math.sin(ang) * rad,
            0.65 + u * 1.15,
            fade * 0.72,
            i % 2 === 0 ? 1 : 0,
            k + u,
          )
        }
      }
    }

    // Multi-layered slanted 3D rain sheets & wave-crest spindrift during storms and typhoons.
    if (isRough && camPos) {
      const fxScale = reduceFx ? 0.55 : 1.0
      // Layer 1: Near dense slanted rain streaks aligned with wind (-0.917, +0.400).
      const nearRain = Math.round((isTy ? 480 : 260) * fxScale)
      const nearSlant = isTy ? 11.2 : 4.2
      for (let i = 0; i < nearRain; i++) {
        const k = i * 17 + 31
        const rx = (random(k) - 0.5) * (isTy ? 92 : 78)
        const rz = (random(k + 5) - 0.5) * (isTy ? 92 : 78)
        if (rx * rx + rz * rz < 36) continue
        const fall = fract(
          w.time * ((isTy ? 2.85 : 1.9) + random(k + 9) * 0.95) + random(k + 2),
        )
        const ry = 30 - fall * 34
        cloud.add(
          camPos.x + rx + WIND_X * fall * nearSlant,
          Math.max(0.2, camPos.y - 12 + ry),
          camPos.z + rz + WIND_Z * fall * nearSlant,
          isTy ? 0.042 : 0.034,
          (isTy ? 0.42 : 0.30) * Math.sin(fall * Math.PI),
          3,
          k,
          isTy ? 18 : 14,
        )
      }

      // Layer 2: Wide atmospheric rain squall sheets for storm depth.
      const farRain = Math.round((isTy ? 150 : 75) * fxScale)
      const farSlant = isTy ? 18.0 : 7.5
      for (let i = 0; i < farRain; i++) {
        const k = i * 29 + 521
        const rx = (random(k) - 0.5) * 145
        const rz = (random(k + 7) - 0.5) * 145
        if (rx * rx + rz * rz < 196) continue
        const fall = fract(
          w.time * ((isTy ? 1.55 : 1.05) + random(k + 11) * 0.45) + random(k + 3),
        )
        const ry = 36 - fall * 40
        cloud.add(
          camPos.x + rx + WIND_X * fall * farSlant,
          Math.max(0.4, camPos.y - 10 + ry),
          camPos.z + rz + WIND_Z * fall * farSlant,
          isTy ? 0.068 : 0.052,
          (isTy ? 0.16 : 0.11) * Math.sin(fall * Math.PI),
          3,
          k,
          isTy ? 22 : 16,
        )
      }

      // Wind-torn crest spray / spindrift sampled directly from seaState around ships/camera.
      const anchorX = Math.floor(player.x / 10) * 10
      const anchorZ = Math.floor(player.z / 10) * 10
      const samples = Math.round((isTy ? 110 : 48) * fxScale)
      const crestThresh = isTy ? 0.44 : 0.54
      for (let i = 0; i < samples; i++) {
        const k = i * 23 + 97
        const sx = anchorX + (random(k) - 0.5) * 140
        const sz = anchorZ + (random(k + 7) - 0.5) * 140
        const st = seaState(sx, sz, w.time, weather, w.mode)
        if (st.crest <= crestThresh) continue
        const intensity = sat((st.crest - crestThresh) / 0.65)
        const drift = fract(w.time * (isTy ? 0.72 : 0.48) + random(k + 3))
        const travel = drift * (isTy ? 14.5 : 7.0)
        cloud.add(
          sx + WIND_X * travel,
          st.y + 0.35 + drift * (isTy ? 1.65 : 0.85) + random(k + 11) * 0.45,
          sz + WIND_Z * travel,
          (isTy ? 1.55 : 1.05) + random(k + 13) * (isTy ? 1.75 : 0.95) + drift * 0.9,
          (isTy ? 0.30 : 0.16) * intensity * Math.sin(drift * Math.PI),
          1,
          k + drift * 1.2,
          0.48,
        )
      }
    }
    const rainTilt = isTy ? 0.36 : isRough ? 0.18 : 0
    cloud.flush(dusk, rainTilt)
    fire.flush(dusk, 0)
  }
  return { salvo, reset, glare, impact }
}

const RADAR_SEGS = 120
const RADAR_LIFT = 0.55
const PULSE_PERIOD = 2
const PULSE_WIDTH = 4.5
const SWEEP_PERIOD = 2.5
const SWEEP_ARC = 1.15
const SWEEP_SEGS = 14
const SWEEP_RADII = [0.09, 0.27, 0.45, 0.63, 0.81, 1]

// Grid mesh whose vertices are laid on the sea every frame, with per-vertex alpha.
function radarSheet(scene: T.Scene, cols: number, rows: number) {
  const geo = new T.BufferGeometry()
  const count = (cols + 1) * rows
  const pos = new T.BufferAttribute(
    new Float32Array(count * 3),
    3,
  ).setUsage(T.DynamicDrawUsage)
  const col = new T.BufferAttribute(
    new Float32Array(count * 4).fill(1),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const index: number[] = []
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j,
        b = a + rows
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  geo.setAttribute('position', pos)
  geo.setAttribute('color', col)
  geo.setIndex(index)
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  mesh.visible = false
  scene.add(mesh)
  return { mesh, mat, pos, col }
}

// Washington's SG radar: a steady 7.5 km escort ring, an expanding pulse and a
// rotating sweep. Everything is a pure function of Boat.radar and sim time, so
// it freezes on pause and needs no reset.
export function createRadarFx(scene: T.Scene) {
  const make = () => ({
    aura: radarSheet(scene, RADAR_SEGS, 4),
    pulse: radarSheet(scene, RADAR_SEGS, 2),
    sweep: radarSheet(scene, SWEEP_SEGS, SWEEP_RADII.length),
  })
  const rigs: ReturnType<typeof make>[] = []

  function update(
    w: World,
    team: 0 | 1,
    weather: Weather,
    hidden: boolean,
    reduceFx: boolean,
  ) {
    let used = 0
    if (!hidden) {
      for (const b of w.boats) {
        if (b.hp <= 0 || !(b.radar > 0)) continue
        const rig = (rigs[used++] ??= make())
        const age = Math.max(0, RADAR_DURATION - b.radar)
        const fade = sat(age / 0.3) * sat(b.radar / 0.6)
        const color = b.team === team ? 0x4ff5d2 : 0xff9a7a
        const lay = (
          sheet: ReturnType<typeof radarSheet>,
          i: number,
          ang: number,
          r: number,
          alpha: number,
        ) => {
          const x = b.x + Math.cos(ang) * r,
            z = b.z + Math.sin(ang) * r
          sheet.pos.setXYZ(
            i,
            x,
            seaHeight(x, z, w.time, weather, w.mode) + RADAR_LIFT,
            z,
          )
          sheet.col.setW(i, alpha)
        }
        const show = (sheet: ReturnType<typeof radarSheet>, alpha: number) => {
          sheet.mesh.visible = true
          sheet.mat.color.set(color)
          sheet.mat.opacity = alpha * fade
          sheet.pos.needsUpdate = sheet.col.needsUpdate = true
        }

        const R = ESCORT_RADAR_RADIUS
        for (let i = 0; i <= RADAR_SEGS; i++) {
          const ang = (i / RADAR_SEGS) * Math.PI * 2
          lay(rig.aura, i * 4, ang, R - 7, 0)
          lay(rig.aura, i * 4 + 1, ang, R - 0.75, 0.24)
          lay(rig.aura, i * 4 + 2, ang, R - 0.7, 1)
          lay(rig.aura, i * 4 + 3, ang, R, 1)
        }
        show(rig.aura, reduceFx ? 0.5 : 0.72)

        rig.pulse.mesh.visible = rig.sweep.mesh.visible = false
        if (reduceFx) continue

        const from = HULL_PROFILES[b.ship].halfLength + 1.5
        const u = fract(age / PULSE_PERIOD)
        const r = from + (R - from) * u
        for (let i = 0; i <= RADAR_SEGS; i++) {
          const ang = (i / RADAR_SEGS) * Math.PI * 2
          lay(rig.pulse, i * 2, ang, Math.max(from - 1, r - PULSE_WIDTH), 0)
          lay(rig.pulse, i * 2 + 1, ang, r, 1)
        }
        show(rig.pulse, 0.85 * (1 - u) ** 0.7)

        const lead = (age / SWEEP_PERIOD) * Math.PI * 2 + b.yaw
        for (let i = 0; i <= SWEEP_SEGS; i++) {
          const k = i / SWEEP_SEGS
          SWEEP_RADII.forEach((f, j) =>
            lay(
              rig.sweep,
              i * SWEEP_RADII.length + j,
              lead - SWEEP_ARC * (1 - k),
              R * f,
              k * k * (1 - 0.55 * f),
            ),
          )
        }
        show(rig.sweep, 0.42)
      }
    }
    for (let i = used; i < rigs.length; i++) {
      const { aura, pulse, sweep } = rigs[i]
      aura.mesh.visible = pulse.mesh.visible = sweep.mesh.visible = false
    }
  }
  return { update }
}

const RING_SEGS = 192
const RING_LIFT = 0.52
const ringColor = (hex: number) => new T.Color(hex)
const RING_CYAN = ringColor(0x5fe9ff),
  RING_GOLD = ringColor(0xffd977),
  RING_EMERALD = ringColor(0x4be3a0),
  RING_ICE = ringColor(0xb9dcff),
  RING_CORAL = ringColor(0xff9a80),
  RING_AMBER = ringColor(0xffb27a)

// Sea-hugging ability rings: Mizuho's recon coverage, Shinano's support deck
// and the fighter patrol. All of them are pure functions of the world and sim
// time, so they freeze on pause and need no reset.
export function createTacticalFx(scene: T.Scene) {
  const sheets: ReturnType<typeof radarSheet>[] = []
  const tint = new T.Color()

  function update(
    w: World,
    player: Boat,
    weather: Weather,
    hidden: boolean,
    reduceFx: boolean,
  ) {
    let used = 0
    const ring = (
      cx: number,
      cz: number,
      radius: number,
      width: number,
      glow: number,
      opacity: number,
      // Returns the local alpha and leaves the local color in `tint`.
      paint: (ang: number, i: number, x: number, z: number) => number,
    ) => {
      if (opacity <= 0.004) return
      const sheet = (sheets[used++] ??= radarSheet(scene, RING_SEGS, 4))
      let y = 0
      for (let i = 0; i <= RING_SEGS; i++) {
        // The last column repeats the first one, so patterns close cleanly.
        const k = i % RING_SEGS
        const ang = (k / RING_SEGS) * Math.PI * 2
        const c = Math.cos(ang),
          s = Math.sin(ang)
        const ex = cx + c * radius,
          ez = cz + s * radius
        const alpha = paint(ang, k, ex, ez)
        if (alpha > 0.001 || i === 0)
          y = seaHeight(ex, ez, w.time, weather, w.mode) + RING_LIFT
        const lay = (j: number, r: number, al: number) => {
          sheet.pos.setXYZ(i * 4 + j, cx + c * r, y, cz + s * r)
          sheet.col.setXYZW(i * 4 + j, tint.r, tint.g, tint.b, al)
        }
        lay(0, radius - glow, 0)
        lay(1, radius - width - 0.05, alpha * 0.22)
        lay(2, radius - width, alpha)
        lay(3, radius, alpha)
      }
      sheet.mesh.visible = true
      sheet.mat.opacity = opacity
      sheet.pos.needsUpdate = sheet.col.needsUpdate = true
    }

    if (!hidden && !w.waiting) {
      // Three planes cover one shared area, so draw only its outer outline.
      const planes = w.reconPlanes ?? []
      planes.forEach((p, pi) => {
        const own = p.team === player.team
        const fade = sat(p.age / 0.7) * sat((p.duration - p.age) / 0.9)
        ring(
          p.x,
          p.z,
          RECON_RADIUS,
          own ? 1.1 : 0.9,
          6,
          (own ? 0.42 : 0.26) * fade,
          (_ang, i, x, z) => {
            tint.copy(own ? (i % 12 < 6 ? RING_CYAN : RING_GOLD) : RING_CORAL)
            for (let qi = 0; qi < planes.length; qi++) {
              const q = planes[qi]
              if (qi === pi || q.team !== p.team) continue
              const edge = RECON_RADIUS + (qi < pi ? 0.05 : -0.05)
              if (Math.hypot(x - q.x, z - q.z) < edge) return 0
            }
            return i % 6 < 4 ? 1 : 0.12
          },
        )
      })

      const support = supportAuraSource(w, player)
      for (const b of w.boats) {
        if (b.hp <= 0) continue
        const own = b.team === player.team
        if (SHIP_STATS[b.ship].hasSupportAura) {
          const drift = reduceFx ? 0 : w.time * 0.35
          ring(
            b.x,
            b.z,
            SUPPORT_DECK_RADIUS,
            0.85,
            7,
            own ? (support === b ? 0.58 : 0.44) : 0.24,
            (ang) => {
              if (own)
                tint
                  .copy(RING_EMERALD)
                  .lerp(RING_GOLD, 0.5 + 0.5 * Math.sin(ang * 4 + drift))
              else tint.copy(RING_AMBER)
              return 1
            },
          )
        }
        if (b.cap > 0) {
          const fade = sat((CAP_DURATION - b.cap) / 0.4) * sat(b.cap / 0.8)
          const turn = w.time * 0.55
          ring(
            b.x,
            b.z,
            CAP_RADIUS,
            0.8,
            5,
            (own ? 0.7 : 0.42) * fade,
            (ang) => {
              tint.copy(own ? RING_ICE : RING_CORAL)
              if (reduceFx) return 0.55
              // Two comet arcs sweep around with the patrol.
              const u = fract((ang - turn) / Math.PI)
              return 0.2 + 0.8 * u ** 3
            },
          )
        }
      }
    }
    for (let i = used; i < sheets.length; i++) sheets[i].mesh.visible = false
  }
  return { update }
}
