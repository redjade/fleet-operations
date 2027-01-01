import * as T from 'three'
import { archipelago, oceanSpan } from './islands'
import { FAR_ISLAND } from './ocean'
import { REEF_ISLANDS } from './reef'
import { HULL_PROFILES } from './ship'
import { createSeaQuality } from './seaQuality'
import { FULL_SPEED, type Boat, type Mode, type Weather } from './sim'

export type { Weather }

const TRAIL_0 = 24
const TRAIL_1 = 16
const TRAIL_STEP = 3.2

// Harbor shelter basin (duel mode only): covers HARBOR_ZONE (68, 64, r=28)
// and the breakwater/pier anchorage toward HARBOR_ANCHOR (88, 83).
const HARBOR_SHELTER_X = 72.0
const HARBOR_SHELTER_Z = 68.0
const HARBOR_SHELTER_INNER = 18.0
const HARBOR_SHELTER_OUTER = 52.0
const HARBOR_SHELTER_MIN = 0.24

type WaveBand = 0 | 1 | 2

type WaveSpec = {
  kx: number
  kz: number
  dx: number
  dz: number
  k: number
  amp: number
  omega: number
  phase: number
  steep: number
  band: WaveBand
}

type WaveProfile = {
  long: number
  med: number
  short: number
  steep: number
  mod: number
  normH: number
}

// 9 multi-directional, irrational-wavelength Gerstner components.
// Primary wind axis matches sim.ts drift (-0.78, 0.34) => ~2.73 rad.
// Non-harmonic wavelengths & spread crossing angles eliminate grid/stripe periodicity.
const RAW_WAVES: readonly [
  wavelength: number,
  angle: number,
  amp: number,
  omega: number,
  phase: number,
  steep: number,
  band: WaveBand,
][] = [
  // Band 0: Primary long swells around typhoon wind axis
  [67.3, 2.74, 0.068, 1.07, 0.37, 0.88, 0],
  [48.7, 2.31, 0.056, 1.24, 2.19, 0.86, 0],
  [38.9, 3.17, 0.047, 1.41, 4.61, 0.84, 0],
  // Band 1: Strong crossing & oblique medium swells
  [30.4, 1.48, 0.039, 1.61, 1.23, 0.80, 1],
  [23.7, -2.24, 0.033, 1.83, 3.84, 0.76, 1],
  [19.3, 0.59, 0.026, 2.02, 5.47, 0.72, 1],
  // Band 2: Short choppy cross-sea waves (grow dramatically in storm & typhoon)
  [15.7, 2.89, 0.021, 2.26, 0.91, 0.66, 2],
  [12.9, -0.87, 0.016, 2.51, 2.93, 0.60, 2],
  [10.6, 1.97, 0.012, 2.78, 4.18, 0.54, 2],
]

const WAVES: readonly WaveSpec[] = RAW_WAVES.map(
  ([wavelength, angle, amp, omega, phase, steep, band]) => {
    const k = (Math.PI * 2) / wavelength
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    return {
      kx: dx * k,
      kz: dz * k,
      dx,
      dz,
      k,
      amp,
      omega,
      phase,
      steep,
      band,
    }
  },
)

const WAVE_PROFILES: Record<Weather, WaveProfile> = {
  clear: {
    long: 1.05,
    med: 0.72,
    short: 0.42,
    steep: 0.34,
    mod: 0.15,
    normH: 0.24,
  },
  fog: {
    long: 0.8,
    med: 0.52,
    short: 0.26,
    steep: 0.24,
    mod: 0.14,
    normH: 0.18,
  },
  storm: {
    long: 4.6,
    med: 4.9,
    short: 4.5,
    steep: 0.84,
    mod: 0.46,
    normH: 0.95,
  },
  typhoon: {
    long: 9.6,
    med: 10.0,
    short: 8.8,
    steep: 1.0,
    mod: 0.58,
    normH: 2.0,
  },
}

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const u = clampVal((x - edge0) / (edge1 - edge0), 0, 1)
  return u * u * (3 - 2 * u)
}

let reefWaterActive = false
export function setReefWater(active: boolean) {
  reefWaterActive = active
}

let oceanViewActive = false
let oceanViewExplicit = false
let oceanViewX = 0
let oceanViewZ = 0
export function setOceanView(active: boolean, x: number, z: number) {
  oceanViewExplicit = true
  oceanViewActive = active
  oceanViewX = x
  oceanViewZ = z
}

function isFreeOceanActive(): boolean {
  return oceanViewExplicit ? oceanViewActive : reefWaterActive
}

function farIslandWaveShelter(x: number, z: number): number {
  if (
    x < FAR_ISLAND.x - 85 ||
    x > FAR_ISLAND.x + 85 ||
    z < FAR_ISLAND.z - 85 ||
    z > FAR_ISLAND.z + 85
  ) {
    return 1
  }
  const dx = x - FAR_ISLAND.x
  const dz = z - FAR_ISLAND.z
  const c = Math.cos(FAR_ISLAND.angle)
  const s = Math.sin(FAR_ISLAND.angle)
  const u = (dx * c + dz * s) / FAR_ISLAND.rx
  const v = (dz * c - dx * s) / FAR_ISLAND.rz
  const r = Math.hypot(u, v)
  const th = Math.atan2(v, u)
  const sr =
    1 +
    0.08 * Math.sin(th * 3 + FAR_ISLAND.angle * 5) +
    0.05 * Math.cos(th * 5 - FAR_ISLAND.angle * 3)
  const d = (r - sr) * Math.min(FAR_ISLAND.rx, FAR_ISLAND.rz)
  return 0.34 + 0.66 * smoothstep(0, 18, d)
}

function reefWaveShelter(x: number, z: number): number {
  if (x < 34 || x > 198 || z < -206 || z > -14) return 1
  let dMin = 999
  for (let i = 0; i < REEF_ISLANDS.length; i++) {
    const isl = REEF_ISLANDS[i]
    const d = Math.hypot(x - isl.x, z - isl.z) - (isl.rx + isl.rz) * 0.5
    if (d < dMin) dMin = d
  }
  const shoreCalm = 0.42 + 0.58 * smoothstep(0, 18, dMin)
  const lagD = Math.hypot((x - 116) / 48, (z + 100) / 56)
  const lagCalm = 0.72 + 0.28 * smoothstep(0.65, 1.35, lagD)
  return shoreCalm * lagCalm
}

/**
 * Smooth breakwater shelter damping factor in [HARBOR_SHELTER_MIN, 1.0].
 * Applied identically on CPU (seaHeight/seaState) and GPU (vertex shader)
 * so vessels moored in the duel harbor ride calm sheltered water.
 */
export function seaShelter(
  x: number,
  z: number,
  mode: Mode = 'training',
): number {
  if (mode !== 'duel') return 1
  const d = Math.hypot(x - HARBOR_SHELTER_X, z - HARBOR_SHELTER_Z)
  const harbor =
    HARBOR_SHELTER_MIN +
    (1 - HARBOR_SHELTER_MIN) *
      smoothstep(HARBOR_SHELTER_INNER, HARBOR_SHELTER_OUTER, d)
  let shelter = reefWaterActive ? harbor * reefWaveShelter(x, z) : harbor
  if (isFreeOceanActive()) shelter *= farIslandWaveShelter(x, z)
  return shelter
}

function evalWaveGroup(
  x: number,
  z: number,
  t: number,
  modDepth: number,
): [envLong: number, envChop: number] {
  const wx =
    19.0 * Math.sin(x * 0.0173 - z * 0.0219 + t * 0.19) +
    13.0 * Math.cos(x * 0.0281 + z * 0.0137 - t * 0.14)
  const wz =
    17.0 * Math.cos(x * 0.0211 + z * 0.0163 + t * 0.16) -
    14.0 * Math.sin(x * 0.0149 - z * 0.0263 - t * 0.21)
  const qx = x + wx
  const qz = z + wz
  const g1 = Math.sin(qx * 0.0273 - qz * 0.0131 + t * 0.41 + 0.5)
  const g2 = Math.sin(qx * 0.0167 + qz * 0.0319 + t * 0.33 + 2.1)
  const g3 = Math.cos(qx * 0.0389 - qz * 0.0247 + t * 0.52 + 4.3)
  const g4 = Math.sin(-qx * 0.0229 - qz * 0.0361 + t * 0.27 + 1.4)
  const raw = 0.34 * g1 + 0.28 * g2 + 0.22 * g3 + 0.16 * g4
  const shaped = raw + 0.22 * raw * raw * (raw < 0 ? -1 : raw > 0 ? 1 : 0)
  const envLong = clampVal(
    1.0 + modDepth * shaped,
    1.0 - modDepth * 0.92,
    1.0 + modDepth * 1.02,
  )
  const rawChop = 0.62 * raw + 0.42 * g3 - 0.24 * g4
  const envChop = clampVal(
    1.0 + modDepth * rawChop,
    1.0 - modDepth * 0.95,
    1.0 + modDepth * 1.05,
  )
  return [envLong, envChop]
}

/**
 * Low-frequency domain-warped wave-group envelope (~0.47..1.59 in typhoon, ~0.86..1.15 in clear).
 * Exact CPU match for the vertex shader wave-group envelope.
 */
export function seaWaveGroup(
  x: number,
  z: number,
  t: number,
  weather: Weather,
): number {
  return evalWaveGroup(x, z, t, WAVE_PROFILES[weather].mod)[0]
}

/**
 * Shared CPU/GPU ocean surface height at world position (x, z) and simulation time t.
 * Matches the vertex shader's 9-wave Gerstner spectrum, domain-warped wave-group envelope,
 * and duel-mode harbor breakwater shelter (excludes ship bow-wave, shell impact ring,
 * and near-beach shallow-water damping).
 * Uses 1 fixed-point Gerstner horizontal inversion step so vessels climb pinched crests
 * at the exact world coordinates where the GPU renders them.
 */
export function seaHeight(
  x: number,
  z: number,
  t: number,
  weather: Weather,
  mode: Mode = 'training',
): number {
  const prof = WAVE_PROFILES[weather]
  const shelter = seaShelter(x, z, mode)
  const [envLong, envChop] = evalWaveGroup(x, z, t, prof.mod)
  const s0 = prof.long * envLong * shelter
  const s1 = prof.med * (0.55 * envLong + 0.45 * envChop) * shelter
  const s2 = prof.short * envChop * shelter

  // Step 1: estimate horizontal Gerstner displacement at (x, z) to invert x0 = x - dx.
  let dispX = 0
  let dispZ = 0
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    const scale = w.band === 0 ? s0 : w.band === 1 ? s1 : s2
    const a = w.amp * scale
    const h = a * w.steep * prof.steep
    const c = Math.cos(w.kx * x + w.kz * z - w.omega * t + w.phase)
    dispX += w.dx * h * c
    dispZ += w.dz * h * c
  }

  // Step 2: evaluate vertical elevation at the inverted undeformed coordinate.
  const x0 = x - dispX
  const z0 = z - dispZ
  let y = 0
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    const scale = w.band === 0 ? s0 : w.band === 1 ? s1 : s2
    const a = w.amp * scale
    y += a * Math.sin(w.kx * x0 + w.kz * z0 - w.omega * t + w.phase)
  }
  return y
}

/**
 * Full CPU ocean sample returning elevation, analytic Gerstner surface slope (dy/dx, dy/dz),
 * normalized crest intensity (matching shader vCrest), and wave-group envelope.
 * Useful for ship pitch/roll, bow-slam spray triggers, and crest spindrift.
 */
export function seaState(
  x: number,
  z: number,
  t: number,
  weather: Weather,
  mode: Mode = 'training',
): { y: number; slopeX: number; slopeZ: number; crest: number; group: number } {
  const prof = WAVE_PROFILES[weather]
  const shelter = seaShelter(x, z, mode)
  const [envLong, envChop] = evalWaveGroup(x, z, t, prof.mod)
  const s0 = prof.long * envLong * shelter
  const s1 = prof.med * (0.55 * envLong + 0.45 * envChop) * shelter
  const s2 = prof.short * envChop * shelter

  let dispX = 0
  let dispZ = 0
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    const scale = w.band === 0 ? s0 : w.band === 1 ? s1 : s2
    const h = w.amp * scale * w.steep * prof.steep
    const c = Math.cos(w.kx * x + w.kz * z - w.omega * t + w.phase)
    dispX += w.dx * h * c
    dispZ += w.dz * h * c
  }

  const x0 = x - dispX
  const z0 = z - dispZ
  let y = 0
  let pinch = 0
  let tx = 1,
    ty = 0,
    tz = 0
  let bx = 0,
    by = 0,
    bz = 1
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    const scale = w.band === 0 ? s0 : w.band === 1 ? s1 : s2
    const a = w.amp * scale
    const h = a * w.steep * prof.steep
    const ang = w.kx * x0 + w.kz * z0 - w.omega * t + w.phase
    const sn = Math.sin(ang)
    const cs = Math.cos(ang)
    y += a * sn
    pinch += w.k * h * sn
    tx -= w.dx * w.kx * h * sn
    ty += w.kx * a * cs
    tz -= w.dz * w.kx * h * sn
    bx -= w.dx * w.kz * h * sn
    by += w.kz * a * cs
    bz -= w.dz * w.kz * h * sn
  }

  const nx = by * tz - bz * ty
  const ny = bz * tx - bx * tz
  const nz = bx * ty - by * tx
  const invLen = 1 / Math.max(1e-5, Math.hypot(nx, ny, nz))
  const nny = Math.max(0.32, ny * invLen)
  const slopeX = (-nx * invLen) / nny
  const slopeZ = (-nz * invLen) / nny
  const crest = clampVal((y / prof.normH) * 0.65 + pinch * 1.45, -1.2, 1.8)
  return { y, slopeX, slopeZ, crest, group: envLong }
}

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
    const sternOff = Math.max(4, HULL_PROFILES[b.ship].halfLength - 1.5)
    const sx = b.x - sternOff * Math.cos(b.yaw)
    const sz = b.z - sternOff * Math.sin(b.yaw)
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

// Rotated multi-octave value noise & fBM: irrational rotation between octaves
// eliminates axis-aligned grid artifacts in clouds, wakes, and storm foam.
const noise = `
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
vec2 hash2(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.xx+q.yz)*q.zy);
}
float n(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
}
float fbm(vec2 p){
 mat2 r=mat2(1.618,-1.213,1.213,1.618);
 float s=.51*n(p);
 p=r*p+vec2(17.3,31.7);s+=.27*n(p);
 p=r*p+vec2(-23.1,11.9);s+=.14*n(p);
 p=r*p+vec2(9.7,-19.4);s+=.08*n(p);
 return s;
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
vec2 ${name}(vec2 p,float scale){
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
    float core=(1.-smoothstep(.45*scale,(2.45+age*4.8)*scale,d))*fade;
    float armR=(1.65+age*14.5)*scale;
    float arm=(1.-smoothstep(.15*scale,(1.25+age*2.3)*scale,abs(d-armR)))*fade*(.88-.36*age);
    turq=max(turq,max(core*.92,arm*.62));
    foam=max(foam,max(core*.95,arm*.82));
  }
  return vec2(foam,turq);
}`
}

function fmt(n: number): string {
  return Number.isInteger(n) ? `${n}.0` : n.toFixed(6)
}

function buildGerstnerCalls(): string {
  const callFor = (w: WaveSpec, scaleVar: string, indent: string) =>
    `${indent}gerstner(baseP,vec2(${fmt(w.kx)},${fmt(w.kz)}),vec2(${fmt(w.dx)},${fmt(w.dz)}),${fmt(w.k)},${fmt(w.amp)}*${scaleVar},${fmt(w.omega)},${fmt(w.phase)},${fmt(w.steep)},disp,T,B,pinch);`
  const b0 = WAVES.filter((w) => w.band === 0)
    .map((w) => callFor(w, 's0', '  '))
    .join('\n')
  const b1 = WAVES.filter((w) => w.band === 1)
    .map((w) => callFor(w, 's1', '    '))
    .join('\n')
  const b2 = WAVES.filter((w) => w.band === 2)
    .map((w) => callFor(w, 's2', '    '))
    .join('\n')
  return `${b0}\n  if(s1>0.001){\n${b1}\n  }\n  if(s2>0.001){\n${b2}\n  }`
}

function buildReefShelterGlsl(): string {
  const dists = REEF_ISLANDS.map(
    (isl) =>
      `dMin=min(dMin,length(baseP-vec2(${fmt(isl.x)},${fmt(isl.z)}))-${fmt((isl.rx + isl.rz) * 0.5)});`,
  ).join('\n     ')
  return `float dMin=999.0;
     ${dists}
     float shoreCalm=0.42+0.58*smoothstep(0.0,18.0,dMin);
     float lagD=length((baseP-vec2(116.0,-100.0))/vec2(48.0,56.0));
     float lagCalm=0.72+0.28*smoothstep(0.65,1.35,lagD);
     shelter*=shoreCalm*lagCalm;`
}

function buildReefDistGlsl(): string {
  const calls = REEF_ISLANDS.map((isl) => {
    const cs = Math.cos(isl.angle)
    const sn = Math.sin(isl.angle)
    const minR = Math.min(isl.rx, isl.rz)
    return `d=min(d,reefIslDist(p,vec2(${fmt(isl.x)},${fmt(isl.z)}),vec2(${fmt(isl.rx)},${fmt(isl.rz)}),${fmt(cs)},${fmt(sn)},${fmt(isl.angle)},${fmt(minR)}));`
  }).join('\n   ')
  return `
float reefIslDist(vec2 p,vec2 ctr,vec2 rad,float cs,float sn,float ang,float minR){
  vec2 d=p-ctr;
  vec2 uv=vec2(d.x*cs+d.y*sn,d.y*cs-d.x*sn)/rad;
  float r=length(uv);
  float th=atan(uv.y,uv.x+1e-5);
  float sr=1.0+0.08*sin(th*3.0+ang*5.0)+0.05*cos(th*5.0-ang*3.0);
  return (r-sr)*minR;
}
float reefShoreDist(vec2 p){
  float d=999.0;
  ${calls}
  return d;
}`
}

function buildFarIslandDistGlsl(): string {
  const cs = Math.cos(FAR_ISLAND.angle)
  const sn = Math.sin(FAR_ISLAND.angle)
  const minR = Math.min(FAR_ISLAND.rx, FAR_ISLAND.rz)
  return `
float farIslandShoreDist(vec2 p){
  vec2 d=p-vec2(${fmt(FAR_ISLAND.x)},${fmt(FAR_ISLAND.z)});
  vec2 uv=vec2(d.x*${fmt(cs)}+d.y*${fmt(sn)},d.y*${fmt(cs)}-d.x*${fmt(sn)})/vec2(${fmt(FAR_ISLAND.rx)},${fmt(FAR_ISLAND.rz)});
  float r=length(uv);
  float th=atan(uv.y,uv.x+1e-5);
  float sr=1.0+0.08*sin(th*3.0+${fmt(FAR_ISLAND.angle * 5)})+0.05*cos(th*5.0-${fmt(FAR_ISLAND.angle * 3)});
  return (r-sr)*${fmt(minR)};
}`
}

export function sea(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  fx: { glare: T.Vector4; impact: T.Vector4 },
) {
  const resolution =
    innerWidth >= 1100 ? 208 : innerWidth >= 820 ? 144 : 112
  const gridSnap = 88.0 / resolution
  const terrain = archipelago(scene, innerWidth >= 800)
  const trail0 = sternTrail(TRAIL_0)
  const trail1 = sternTrail(TRAIL_1)
  const reflW = innerWidth >= 1100 ? 512 : innerWidth >= 820 ? 384 : 256
  const reflH = innerWidth >= 1100 ? 320 : innerWidth >= 820 ? 240 : 160
  const reflected = new T.WebGLRenderTarget(reflW, reflH)
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(1)
  const reflectionMatrix = new T.Matrix4()
  const look = new T.Vector3()
  const silhouette = new T.MeshBasicMaterial({
    color: 0x576b79,
    side: T.DoubleSide,
  })
  const blank = new T.Color()
  const quality = createSeaQuality()
  const reflCamPos = new T.Vector3()
  const reflCamDir = new T.Vector3()
  const curCamDir = new T.Vector3()
  let hasReflection = false
  let reflSkipped = 0
  let reflProj0 = 0
  let reflProj5 = 0
  let reflProj8 = 0
  let reflProj9 = 0
  let reflBoatX = 0
  let reflBoatZ = 0
  let reflBoatYaw = 0
  let reflOtherSlot = -1
  let reflOtherX = 0
  let reflOtherZ = 0
  let reflMode: Mode | null = null

  function shouldReflect(
    camera: T.Camera,
    boat: Boat,
    otherBoat: Boat | null,
    mode: Mode,
    interval: 1 | 2 | 3,
  ): boolean {
    if (interval <= 1 || !hasReflection || reflMode !== mode) return true
    if (reflSkipped + 1 >= interval) return true
    camera.getWorldDirection(curCamDir)
    const pe = camera.projectionMatrix.elements
    const yawDiff = Math.abs(
      Math.atan2(
        Math.sin(boat.yaw - reflBoatYaw),
        Math.cos(boat.yaw - reflBoatYaw),
      ),
    )
    if (
      camera.position.distanceToSquared(reflCamPos) > 0.0225 ||
      curCamDir.dot(reflCamDir) < 0.99995 ||
      Math.abs(pe[0] - reflProj0) > 1e-4 ||
      Math.abs(pe[5] - reflProj5) > 1e-4 ||
      Math.abs(pe[8] - reflProj8) > 1e-4 ||
      Math.abs(pe[9] - reflProj9) > 1e-4 ||
      Math.hypot(boat.x - reflBoatX, boat.z - reflBoatZ) > 0.25 ||
      yawDiff > 0.03
    ) {
      return true
    }
    if (otherBoat && otherBoat.hp > 0) {
      const dx = otherBoat.x - camera.position.x
      const dz = otherBoat.z - camera.position.z
      if (
        dx * dx + dz * dz < 19600 &&
        (otherBoat.slot !== reflOtherSlot ||
          Math.hypot(otherBoat.x - reflOtherX, otherBoat.z - reflOtherZ) > 0.35)
      ) {
        return true
      }
    } else if (reflOtherSlot !== -1) {
      return true
    }
    return false
  }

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

  const hasVertexShore = renderer.capabilities.maxVertexTextures > 0
  const clearProf = WAVE_PROFILES.clear
  const uniforms = {
    t: { value: 0 },
    dusk: { value: 0 },
    waveScale: { value: 1 },
    waveBands: {
      value: new T.Vector4(
        clearProf.long,
        clearProf.med,
        clearProf.short,
        clearProf.steep,
      ),
    },
    waveMeta: { value: new T.Vector3(clearProf.mod, clearProf.normH, 0) },
    cloudCover: { value: 0 },
    storm: { value: 0 },
    typhoon: { value: 0 },
    flash: { value: 0 },
    fogAmt: { value: 0 },
    reefActive: { value: 0 },
    freeOcean: { value: 0 },
    oceanCenter: { value: new T.Vector2() },
    gridSnap: { value: gridSnap },
    ship0: { value: new T.Vector4() },
    ship1: { value: new T.Vector4() },
    shipBeam: { value: new T.Vector2(1.8, 0) },
    shipHalfL: { value: new T.Vector2(16, 16) },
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
  sky.renderOrder = -10
  scene.add(sky)

  const farIslandDistGlsl = buildFarIslandDistGlsl()
  const water = new T.Mesh(
    waveGrid(resolution),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `${hasVertexShore ? '#define HAS_VERTEX_SHORE 1\n' : ''}
 varying vec3 pos;
 varying vec2 slope;
 varying float vCrest;
 varying float vGroup;
 uniform float t,gridSnap,reefActive,freeOcean;
 uniform vec2 oceanCenter;
 uniform vec4 waveBands;
 uniform vec3 waveMeta;
 uniform vec4 ship0,ship1,impact;
 uniform vec2 shipBeam,shipHalfL;
 #ifdef HAS_VERTEX_SHORE
 uniform sampler2D shore;
 #endif
 ${farIslandDistGlsl}

 vec2 waveGroup(vec2 p,float modDepth){
   float wx=19.0*sin(p.x*0.0173-p.y*0.0219+t*0.19)+13.0*cos(p.x*0.0281+p.y*0.0137-t*0.14);
   float wz=17.0*cos(p.x*0.0211+p.y*0.0163+t*0.16)-14.0*sin(p.x*0.0149-p.y*0.0263-t*0.21);
   vec2 q=p+vec2(wx,wz);
   float g1=sin(q.x*0.0273-q.y*0.0131+t*0.41+0.5);
   float g2=sin(q.x*0.0167+q.y*0.0319+t*0.33+2.1);
   float g3=cos(q.x*0.0389-q.y*0.0247+t*0.52+4.3);
   float g4=sin(-q.x*0.0229-q.y*0.0361+t*0.27+1.4);
   float raw=0.34*g1+0.28*g2+0.22*g3+0.16*g4;
   float shaped=raw+0.22*raw*raw*sign(raw);
   float envLong=clamp(1.0+modDepth*shaped,1.0-modDepth*0.92,1.0+modDepth*1.02);
   float rawChop=0.62*raw+0.42*g3-0.24*g4;
   float envChop=clamp(1.0+modDepth*rawChop,1.0-modDepth*0.95,1.0+modDepth*1.05);
   return vec2(envLong,envChop);
 }

 void gerstner(
   vec2 p,vec2 kv,vec2 dir,float k,float a,float omega,float phase,float steepW,
   inout vec3 disp,inout vec3 T,inout vec3 B,inout float pinch
 ){
   float h=a*steepW*waveBands.w;
   float ang=dot(kv,p)-omega*t+phase;
   float sn=sin(ang);
   float cs=cos(ang);
   disp.xz+=dir*h*cs;
   disp.y+=a*sn;
   pinch+=k*h*sn;
   T+=vec3(-dir.x*kv.x*h*sn, kv.x*a*cs, -dir.y*kv.x*h*sn);
   B+=vec3(-dir.x*kv.y*h*sn, kv.y*a*cs, -dir.y*kv.y*h*sn);
 }

 void bowWave(vec4 sh,float beam,float halfL){
   if(beam<.01||sh.w<.01)return;
   mat2 rot=mat2(cos(sh.z),-sin(sh.z),sin(sh.z),cos(sh.z));
   vec2 q=rot*(pos.xz-sh.xy);
   if(dot(q,q)>1600.)return;
   float sc=clamp(halfL/16.,0.42,1.);
   float run=(halfL-.2*sc)-q.x;
   float sideBeam=abs(q.y);
   float crest=sideBeam-(beam*.42+run*.28);
   float phase=crest*(2.5/max(.55,sc))+.35*sin(pos.x*.65+pos.z*.65+t*2.1);
   float strength=sh.w*smoothstep(-1.*sc,1.*sc,run)*(1.-smoothstep(3.*sc,16.*sc,run));
   float fold=exp(-crest*crest*(.38/max(.45,sc*sc)));
   pos.y+=strength*.30*(.55+.45*sc)*fold*cos(phase);
   slope+=vec2(.28,sign(q.y))*rot*(-.75*(.6+.4*sc)*sin(phase)*fold*strength);
 }

 void main(){
   vec2 localP=position.xz;
   if(freeOcean>0.5){
     float edgeR=max(abs(localP.x),abs(localP.y));
     localP*=1.0+0.18*smoothstep(460.0,1094.0,edgeR);
   }
   vec2 meshCenter=floor(oceanCenter/gridSnap)*gridSnap;
   vec2 baseP=localP+meshCenter;
   float dist=length(localP);
   // Smooth distance attenuation per wavelength band so stretched far quads never alias or fold.
   float longAtten=1.0-0.72*smoothstep(140.0,480.0,dist);
   if(freeOcean>0.5)longAtten*=1.0-smoothstep(480.0,920.0,dist);
   float medAtten=1.0-0.86*smoothstep(72.0,260.0,dist);
   float shortAtten=1.0-smoothstep(40.0,155.0,dist);

   // Duel-mode harbor breakwater shelter (matches CPU seaShelter exactly).
   float shelter=1.0;
   if(waveMeta.z>0.5){
     float harborDist=length(baseP-vec2(${fmt(HARBOR_SHELTER_X)},${fmt(HARBOR_SHELTER_Z)}));
     shelter=${fmt(HARBOR_SHELTER_MIN)}+${fmt(1 - HARBOR_SHELTER_MIN)}*smoothstep(${fmt(HARBOR_SHELTER_INNER)},${fmt(HARBOR_SHELTER_OUTER)},harborDist);
     if(reefActive>0.5&&baseP.x>34.0&&baseP.x<198.0&&baseP.y>-206.0&&baseP.y<-14.0){
       ${buildReefShelterGlsl()}
     }
     if(freeOcean>0.5&&baseP.x>${fmt(FAR_ISLAND.x - 85)}&&baseP.x<${fmt(FAR_ISLAND.x + 85)}&&baseP.y>${fmt(FAR_ISLAND.z - 85)}&&baseP.y<${fmt(FAR_ISLAND.z + 85)}){
       float farD=farIslandShoreDist(baseP);
       shelter*=0.34+0.66*smoothstep(0.0,18.0,farD);
     }
   }
   #ifdef HAS_VERTEX_SHORE
   float vDepth=24.0;
   if(freeOcean<0.5||(abs(baseP.x)<220.0&&abs(baseP.y)<220.0)){
     vDepth=24.0-texture2D(shore,vec2(0.5+0.5/1024.0)+baseP/${oceanSpan}.0).r*31.875;
   }
   shelter*=0.26+0.74*smoothstep(0.5,14.0,vDepth);
   #endif

   vec2 env=waveGroup(baseP,waveMeta.x);
   float s0=waveBands.x*env.x*shelter*longAtten;
   float s1=waveBands.y*(0.55*env.x+0.45*env.y)*shelter*medAtten;
   float s2=waveBands.z*env.y*shelter*shortAtten;

   vec3 disp=vec3(0.0);
   vec3 T=vec3(1.0,0.0,0.0);
   vec3 B=vec3(0.0,0.0,1.0);
   float pinch=0.0;
${buildGerstnerCalls()}

   pos=vec3(baseP.x+disp.x,disp.y,baseP.y+disp.z);
   vec3 gNorm=normalize(cross(B,T));
   slope=-gNorm.xz/max(0.32,gNorm.y);
   vCrest=clamp(disp.y/max(0.15,waveMeta.y)*0.65+pinch*1.45,-1.2,1.8);
   vGroup=env.x;

   bowWave(ship0,shipBeam.x,shipHalfL.x);
   bowWave(ship1,shipBeam.y,shipHalfL.y);
   float band=length(pos.xz-impact.xz)-impact.y*14.;
   pos.y+=impact.w*(1.-smoothstep(.45,1.2,impact.y))*exp(-band*band*.5)*.64;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
      fragmentShader:
        noise +
        `
 varying vec3 pos;
 varying vec2 slope;
 varying float vCrest;
 varying float vGroup;
 uniform float t,dusk,cloudCover,storm,typhoon,flash,fogAmt,reefActive,freeOcean;
 uniform vec4 ship0,ship1;
 uniform vec2 shipBeam,shipHalfL;
 uniform vec4 trail0[${TRAIL_0}];
 uniform vec4 trail1[${TRAIL_1}];
 uniform sampler2D reflection,shore;
 uniform mat4 mirrorMatrix;
 uniform vec4 glare,impact;

 float depthAt(vec2 p){
   if(freeOcean>.5&&(abs(p.x)>220.||abs(p.y)>220.))return 24.;
   return 24.-texture2D(shore,vec2(.5+.5/1024.)+p/${oceanSpan}.).r*31.875;
 }
 ${buildReefDistGlsl()}
 ${farIslandDistGlsl}
 ${trailFunc('propWash0', TRAIL_0, 'trail0')}
 ${trailFunc('propWash1', TRAIL_1, 'trail1')}

 // Irrationally rotated, domain-warped multi-scale surface ripples (zero axis-aligned grid patterns).
 vec2 rippleWarp(vec2 p){
   mat2 rA=mat2(.914,-.406,.406,.914);
   mat2 rB=mat2(.326,.945,-.945,.326);
   return vec2(
     n(rA*p*.16+vec2(.14,-.09)*t)-.5,
     n(rB*p*.19+vec2(-.11,.15)*t)-.5
   );
 }
 float waveCore(vec2 p,float rough,float farWater){
   mat2 r1=mat2(.921,-.390,.390,.921);
   mat2 r2=mat2(.342,.940,-.940,.342);
   mat2 r3=mat2(-.682,.731,-.731,-.682);
   float o1=n(r1*p*vec2(.44,.58)+vec2(.22,-.15)*t);
   float o2=n(r2*p*vec2(.98,1.24)+vec2(-.34,.27)*t);
   float o3=n(r3*p*vec2(2.15,2.62)+vec2(.58,.41)*t);
   float w1=mix(.44,.34,rough);
   float w2=mix(.30,.31,rough);
   float w3=mix(.18,.22,rough);
   float w4=mix(.08,.13,rough);
   float o4=.5;
   if(farWater<.35){
     mat2 r4=mat2(.799,.602,-.602,.799);
     o4=mix(n(r4*p*4.85+vec2(-.82,-.64)*t),.5,smoothstep(.15,.35,farWater));
   }
   return w1*o1+w2*o2+w3*o3+w4*o4;
 }

 // Close-range procedural raindrop impact rings (two rotated cell grids, faded smoothly beyond ~56 units).
 vec2 rainLayer(vec2 p,float rate,float seed){
   vec2 cell=floor(p);
   vec2 f=fract(p);
   vec2 rnd=hash2(cell+seed);
   vec2 center=.22+.56*rnd;
   float age=fract(t*rate+hash(cell+seed+19.7));
   vec2 dv=f-center;
   float dist=length(dv);
   float rad=age*.44;
   float delta=dist-rad;
   float env=exp(-delta*delta*160.)*(1.-age)*smoothstep(.0,.07,age)*smoothstep(.46,.22,dist);
   float ring=cos(delta*42.)*env;
   return (dv/max(.008,dist))*ring;
 }
 vec2 rainRipples(vec2 p){
   mat2 r1=mat2(.866,-.5,.5,.866);
   mat2 r2=mat2(-.423,.906,-.906,-.423);
   vec2 g1=rainLayer(r1*p*.78,1.35+typhoon*.55,3.1);
   vec2 g2=rainLayer(r2*p*1.12+vec2(13.7,7.3),1.75+typhoon*.65,27.4);
   return g1*r1+g2*r2;
 }

 void shipWater(vec2 p,vec4 sh,float beam,float halfL,float h,float bubbles,float turb,inout float ao,inout float foam,inout float turq){
   if(beam<.01)return;
   vec2 q=mat2(cos(sh.z),-sin(sh.z),sin(sh.z),cos(sh.z))*(p-sh.xy);
   if(dot(q,q)>1800.)return;
   float sc=clamp(halfL/16.,0.42,1.);
   float u=q.x/sc;
   float taper=(.06*max(-u-7.,0.)+.12*max(-u-12.,0.)+.07*max(u-6.,0.)+.12*max(u-9.,0.)+.06*max(u-11.,0.))*(beam/1.83);
   float hullWidth=max(.05,beam-taper);
   float gap=max(abs(q.y)-hullWidth,abs(q.x)-(halfL-.1*sc));
   float dHull=max(.0,gap+.13*(.6+.4*sc)*(h-.5));
   ao=max(ao,.50*exp(-dHull*(1.55/max(.5,sc))));
   float action=sh.w*(.52+.48*smoothstep(6.*sc,15.*sc,q.x));
   float lap=exp(-dHull*(3.2-action*1.6)/max(.55,sc))*smoothstep(.30,.72,h+.12*sin(p.x*.85+p.y*.65+t));
   lap*=.58+.52*n(mat2(.81,-.58,.58,.81)*p*1.65+vec2(.18,-.12)*t);
   foam=max(foam,lap*(.52+.36*sh.w));
   float bowMask=smoothstep(-6.*sc,11.*sc,q.x)*(1.-smoothstep(15.2*sc,16.5*sc,q.x));
   float run=max(0.,(halfL-.2*sc)-q.x);
   float edge=abs(q.y)-(beam*.42+run*.28);
   float broken=abs(edge+min(2.6*sc,run*.14)*turb+.42*sc*(bubbles-.55));
   float bow=(1.-smoothstep(.04*sc,(.55+min(.95,(run/sc)*.05))*sc,broken))*bowMask*sh.w;
   float shoulder=(1.-smoothstep(.15*sc,1.45*sc,abs(abs(q.y)-(beam*.4+run*.19))))*bowMask*sh.w;
   float drag=exp(-dHull*(1.25/max(.55,sc)))*smoothstep(-18.*sc,-12.*sc,q.x)*sh.w;
   float localFoam=max(.62*drag,bow+.32*shoulder);
   turq=max(turq,.58*localFoam);
   foam=max(foam,localFoam*.72);
 }

 void main(){
   vec2 p=pos.xz;vec3 eye=cameraPosition-pos;
   float range=length(eye);vec3 v=eye/max(.001,range);
   float farWater=smoothstep(41.,310.,range);
   float rough=clamp(storm*.55+typhoon*.45,0.,1.);

   vec2 wOff=rippleWarp(p)*(1.15+1.25*rough);
   vec2 pw=p+wOff;
   float eps=mix(.08,.18,farWater);
   float h=waveCore(pw,rough,farWater);
   vec2 fine=vec2(h-waveCore(pw+vec2(eps,0.),rough,farWater),h-waveCore(pw+vec2(0.,eps),rough,farWater))*(.08/eps);
   float fineAmp=mix(1.58,.22,farWater)*(1.+storm*.34+typhoon*.30);
   vec2 gradient=fine*fineAmp-slope*(1.-.45*farWater);

   // Subtle close-range raindrop impact ripples during storm & typhoon.
   float rainSparkle=0.;
   if(storm>.5&&range<58.){
     float rainFade=(1.-smoothstep(20.,56.,range))*storm;
     vec2 rn=rainRipples(p);
     gradient+=rn*rainFade*(.34+.26*typhoon);
     rainSparkle=clamp(length(rn)*rainFade,0.,1.);
   }

   vec3 norm=normalize(vec3(gradient.x,1.,gradient.y));
   vec3 sunDir=normalize(vec3(.82,.265,-.56));
   float f=pow(clamp(1.-dot(norm,v),0.,1.),3.1);
   float sun=max(dot(reflect(-v,norm),sunDir),0.);
   // Foam and turquoise shallows vanish before the shore itself.
   float vis=1.-.44*fogAmt-.30*storm-.16*typhoon;
   float shoreVisibility=freeOcean>.5 ? 1.-smoothstep(120.*vis,208.*vis,range) : 1.;
   float depth=shoreVisibility>0.?depthAt(p):24.;
   float surfMask=shoreVisibility;
   if(freeOcean>.5&&p.x>${fmt(FAR_ISLAND.x - 85)}&&p.x<${fmt(FAR_ISLAND.x + 85)}&&p.y>${fmt(FAR_ISLAND.z - 85)}&&p.y<${fmt(FAR_ISLAND.z + 85)}){
     float farD=farIslandShoreDist(p);
     depth=min(depth,max(0.,farD*.72));
     surfMask*=smoothstep(-1.2,.15,farD);
   }
   float shelf=(1.-smoothstep(1.,21.,depth))*shoreVisibility;

   mat2 rPatch=mat2(.77,-.64,.64,.77);
   float macroShade=n(rPatch*p*.037+wOff*.12);
   if(freeOcean>.5)macroShade=mix(macroShade,.5,farWater*.55);
   float shade=clamp(.40*macroShade+.30*mix(h,.5,farWater)+.15+clamp(pos.y*.22,-.25,.35),0.,1.);
   vec3 c=mix(vec3(.007,.163,.263),vec3(.012,.495,.547),shade);
   c=mix(c,vec3(.09,.66,.61)+.09*shade,shelf*.85);

   // Tropical coral reef lagoon, mottled shoals & shallow pass (free sailing only).
   float reefFoam=0.;
   if(reefActive>.5&&shoreVisibility>0.&&p.x>34.&&p.x<198.&&p.y>-206.&&p.y<-14.){
     float rShore=reefShoreDist(p);
     vec2 lw=vec2(fbm(rPatch*p*.036+vec2(4.2,-7.1)),fbm(rPatch*p*.039+vec2(-6.3,2.9)))-.5;
     vec2 lp=p+lw*11.5;
     float lagR=length((lp-vec2(116.,-105.))/vec2(47.,57.));
     float lagEnv=1.-smoothstep(.45,1.10,lagR);
     float barR=length((lp-vec2(116.,-68.))/vec2(35.,18.5));
     float barMask=1.-smoothstep(.35,1.06,barR);
     float cayShelf=1.-smoothstep(0.,21.,rShore);
     float reefMask=clamp(max(cayShelf,max(lagEnv*.88,barMask*.94)),0.,1.);
     float rDepth=min(max(0.,rShore*.72),mix(24.,2.9,barMask*barMask));
     rDepth=min(rDepth,mix(24.,5.8,lagEnv));
     // Refracted underwater coral shoals & sandy bottom hints.
     vec2 rp=p+norm.xz*clamp(rDepth*.16,.15,1.5);
     mat2 rC1=mat2(.54,-.84,.84,.54);
     mat2 rC2=mat2(-.76,.65,-.65,-.76);
     float cMacro=fbm(rPatch*rp*.052+vec2(3.1,-4.7));
     float cHeads=fbm(rC1*rp*.19+cMacro*1.45);
     float cFine=n(rC2*rp*.64);
     float shoalBand=smoothstep(.35,2.6,rDepth)*(1.-smoothstep(4.6,11.5,rDepth));
     float coralPatch=smoothstep(.40,.73,cHeads*.72+cFine*.28)*shoalBand*reefMask;
     float deepCoral=smoothstep(.52,.80,cMacro*.6+cHeads*.4)*smoothstep(2.4,7.2,rDepth)*(1.-smoothstep(7.2,14.5,rDepth))*reefMask;
     float shallowGlow=1.-smoothstep(.2,6.4,rDepth);
     float midLagoon=1.-smoothstep(3.2,15.0,rDepth);
     vec3 sandWater=vec3(.33,.82,.77)+.09*shade;
     vec3 aquaLagoon=vec3(.04,.64,.67)+.07*shade;
     vec3 reefCol=mix(aquaLagoon,sandWater,shallowGlow*.78);
     float caust=pow(max(0.,sin(rp.x*.55+rp.y*.42+t*1.6)*cos(rp.x*.38-rp.y*.61-t*1.3)),2.);
     reefCol+=vec3(.11,.15,.10)*caust*shallowGlow*(1.-farWater)*(1.-storm*.85-fogAmt*.6);
     vec3 warmCoral=mix(vec3(.36,.44,.25),vec3(.49,.41,.24),cFine);
     vec3 darkReef=vec3(.03,.24,.29);
     reefCol=mix(reefCol,warmCoral,coralPatch*(.56-.18*farWater));
     reefCol=mix(reefCol,darkReef,deepCoral*.48);
     float blendAmt=clamp(max(shallowGlow*.94,midLagoon*.78)*reefMask,0.,.95);
     c=mix(c,reefCol,blendAmt*shoreVisibility);
     depth=min(depth,max(0.,rShore*.76));
     if(rShore<7.5){
       float swash=rShore+(.55+.35*storm)*sin(t*1.55+p.x*.14-p.y*.13)+h*1.1;
       float edgeLine=1.-smoothstep(.15,1.65,abs(swash-1.05));
       float lace=smoothstep(.34,.72,fbm(rC1*p*.45-vec2(.12,-.08)*t));
       reefFoam=(edgeLine*(.65+.55*lace)+(1.-smoothstep(.15,3.6,rShore))*lace*.42)*(.55+.45*h);
     }
   }

   // Storm & typhoon water body: deep abyssal troughs vs translucent jade-teal backlit crests.
   float troughMask=smoothstep(.15,-.80,vCrest);
   float crestMask=smoothstep(.16,.95,vCrest);
   vec3 abyssal=mix(vec3(.010,.058,.098),vec3(.004,.022,.045),typhoon);
   c=mix(c,abyssal,troughMask*(storm*.58+typhoon*.30));

   float viewBack=pow(clamp(dot(v,-sunDir),0.,1.),2.2);
   float sss=crestMask*(.45+.55*(1.-farWater))*(.42+.58*viewBack+.30*max(0.,norm.y));
   vec3 sssCol=mix(vec3(.03,.46,.44),vec3(.04,.35,.32),typhoon);
   sssCol=mix(sssCol,vec3(.18,.36,.32),dusk*(1.-storm*.65));
   c+=sssCol*sss*(.14+storm*.36+typhoon*.34);
   c+=vec3(.12,.34,.38)*flash*crestMask*.55;

   vec3 reflDir=reflect(-v,norm);
   vec3 reflectedSky=mix(vec3(.29,.61,.79),vec3(.75,.866,.93),1.-smoothstep(.0,.48,reflDir.y));
   reflectedSky=mix(reflectedSky,mix(vec3(.24,.30,.36),vec3(.44,.52,.59),1.-smoothstep(.0,.55,reflDir.y)),storm*.82);
   reflectedSky=mix(reflectedSky,mix(vec3(.14,.19,.25),vec3(.30,.37,.44),1.-smoothstep(.0,.55,reflDir.y)),typhoon*.72);
   c=mix(c,reflectedSky,f*(.75-.19*farWater+storm*.08))+.038*h;
   c=mix(c,vec3(.105,.4,.49),farWater*.25*(1.-storm*.75));
   c=mix(c,c*vec3(.64,.53,.76)+vec3(.53,.24,.11)*f,dusk*(1.-storm*.55));
   c=mix(c,c*vec3(.56,.64,.71),storm*.68);
   c=mix(c,c*vec3(.56,.68,.70),typhoon*.50);
   c+=vec3(.36,.48,.66)*flash*(.32+f*.68);
   c+=vec3(.16,.21,.26)*rainSparkle*(.22+.35*f+.55*flash);
   c+=mix(vec3(1.,.98,.87),vec3(1.,.69,.38),dusk)*(1.-storm*.88-fogAmt*.6)*(.91*pow(sun,260.)+.22*pow(sun,57.))*(1.-.46*farWater);

   vec4 proj=mirrorMatrix*vec4(pos.x,0.,pos.z,1.);
   vec2 uv=proj.xy/proj.w*.5+.5;
   vec2 ripple=norm.xz*vec2(.037,.087)+vec2(0.,.037*(h-.5));
   vec4 hull=texture2D(reflection,clamp(uv+ripple,vec2(.001),vec2(.999)));
   float closeUp=1.-smoothstep(50.,140.,range);
   float reflCalm=1.-storm*.30-typhoon*.22;
   c=mix(c,vec3(.033,.114,.159)+hull.rgb*.42,hull.a*(.38+f*.35)*closeUp*(.74+.35*h)*reflCalm);

   vec2 worldDrift=p*.42+vec2(.18,-.11)*t;
   float bubbles=fbm(worldDrift+h*.95);
   float turb=fbm(worldDrift*.42+1.8*bubbles)-.5;
   float sc0=clamp(shipHalfL.x/16.,0.42,1.);
   float sc1=clamp(shipHalfL.y/16.,0.42,1.);
   vec2 w0=propWash0(p+1.5*sc0*(vec2(h,bubbles)-.5),sc0);
   vec2 w1=shipBeam.y>.01?propWash1(p+1.5*sc1*(vec2(h,bubbles)-.5),sc1):vec2(0.);
   float ao=0.;
   float foam=max(w0.x,w1.x);
   float turq=max(w0.y,w1.y);
   shipWater(p,ship0,shipBeam.x,shipHalfL.x,h,bubbles,turb,ao,foam,turq);
   shipWater(p,ship1,shipBeam.y,shipHalfL.y,h,bubbles,turb,ao,foam,turq);
   c*=1.-ao;
   c=mix(c,vec3(.19,.71,.74),.55*turq);
   float churn=clamp(.52*bubbles+.30*h+.20*n(mat2(.73,-.68,.68,.73)*p*2.8-vec2(.24,.14)*t)+turb*.25,0.,1.);
   foam*=.12+1.12*smoothstep(.36,.68,churn);

   // Storm & typhoon open-ocean whitecap lace + domain-warped downwind spindrift ribbons.
   if(storm>.5){
     vec2 windDir=vec2(-.9167,.3996);
     vec2 windPerp=vec2(-.3996,-.9167);
     mat2 rF1=mat2(.84,-.54,.54,.84);
     mat2 rF2=mat2(-.37,.93,-.93,-.37);
     mat2 rF3=mat2(.59,.81,-.81,.59);
     vec2 fWarp=vec2(
       fbm(rF1*p*.062+windDir*t*.14),
       fbm(rF2*p*.069-windDir*t*.11)
     )-.5;
     float foamLace=fbm(rF2*p*.34+fWarp*2.6-windDir*t*.52);
     float foamFine=n(rF3*p*1.48+fWarp*3.2-windDir*t*.96);
     float laceCut=smoothstep(.26,.68,foamLace*.66+foamFine*.44);

     // Breaking crest whitecaps anchored to actual 3D Gerstner peaks & wave-group surges.
     float breakSig=vCrest*(.76+.26*typhoon)+(foamLace-.48)*.76+(foamFine-.5)*.34+(vGroup-1.)*.26;
     float capThresh=mix(.56,.36,typhoon);
     float capFoam=smoothstep(capThresh,capThresh+.34,breakSig)*(.32+.68*laceCut);
     float slopeSpill=smoothstep(.12,.68,vCrest+(foamLace-.5)*.58)*smoothstep(.46,.80,foamLace)*(.20+.26*typhoon);
     float stormFoam=max(capFoam*(.72+.24*typhoon),slopeSpill);

     // Irregular, curved downwind foam ribbons in typhoon (heavily domain-warped & gust-masked).
     if(typhoon>.5){
       vec2 wp=vec2(dot(p,windDir),dot(p,windPerp));
       vec2 rWarp=vec2(
         fbm(rF1*p*.046+vec2(.11,-.07)*t),
         fbm(rF3*p*.053+vec2(-.08,.13)*t)
       )-.5;
       vec2 sp=wp*vec2(.072,.31)+rWarp*vec2(1.45,2.85)-vec2(t*.52,0.);
       float ribTex=fbm(sp)*.68+n(sp*2.35+rWarp*1.9)*.32;
       float gustPatch=smoothstep(.35,.74,fbm(rF2*p*.031-windDir*t*.26));
       float ribMask=.28+.72*smoothstep(-.22,.62,vCrest);
       float ribbon=smoothstep(.61,.84,ribTex)*gustPatch*ribMask*smoothstep(.55,1.25,vGroup);
       stormFoam=max(stormFoam,ribbon*.68*laceCut);
     }
     foam=max(foam,stormFoam*(1.-farWater*.48));
   }

   if(depth<7.){
     float surf=depth+(.53+.32*storm)*sin(t*1.4+p.y*.16)+h;
     float white=1.-smoothstep(.15,1.75,abs(surf-1.1));
     float breaker=pow(.5+.5*cos(4.25*surf+t*2.1),5.)*(1.-smoothstep(1.,6.,depth));
     foam=max(foam,max((white+breaker)*(.4+h),reefFoam)*surfMask);
   }
   float ring=length(p-impact.xz)-impact.y*14.;
   foam+=impact.w*(1.-smoothstep(.45,1.2,impact.y))*(1.-smoothstep(.1,1.9,abs(ring+h-.5)));
   vec3 whitecap=mix(vec3(.88,.97,.995),vec3(.97,.76,.62),dusk);
   whitecap=mix(whitecap,mix(vec3(.68,.75,.80),vec3(.86,.91,.95),smoothstep(-.15,.75,vCrest)),storm*.62);
   whitecap+=vec3(.24,.30,.38)*flash;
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
   float hazeAmt=smoothstep(hazeNear,hazeFar,range*max(.10,1.-v.y*v.y));
   if(freeOcean>.5){
     vec2 dXZ=p-cameraPosition.xz;
     float hDist=length(dXZ);
     vec2 dirXZ=dXZ/max(.001,hDist);
     vec3 skyH=vec3(.91,.96,.985);
     vec3 clCol=mix(vec3(1.,.995,.97),vec3(.34,.40,.47),storm);
     clCol=mix(clCol,vec3(.19,.24,.30),typhoon);
     skyH=mix(skyH,clCol,clamp(cloudCover*.35,0.,.95));
     skyH=mix(skyH,vec3(1.,.62,.38),dusk*(1.-storm*.65));
     skyH=mix(skyH,vec3(.79,.84,.87),fogAmt*.62);
     skyH=mix(skyH,vec3(.26,.32,.39),storm*.72);
     skyH=mix(skyH,vec3(.15,.21,.27),typhoon*.65);
     skyH+=vec3(.68,.78,.95)*flash*.42;
     float hSun=max(dot(vec3(dirXZ.x,0.,dirXZ.y),sunDir),0.);
     float hSunMask=1.-storm*.92-fogAmt*.65;
     skyH+=vec3(1.,.87,.67)*hSunMask*(.32*pow(hSun,14.)+.85*pow(hSun,980.));
     hazeAmt=max(hazeAmt,smoothstep(760.,1180.,hDist));
     hazeCol=mix(hazeCol,skyH,smoothstep(.15,.85,hazeAmt));
   }
   c=mix(c,hazeCol,hazeAmt);
   gl_FragColor=vec4(c,1.);
 }`,
    }),
  )
  water.frustumCulled = false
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
    !b || b.hp <= 0 ? 0 : HULL_PROFILES[b.ship].waterlineHalfBeam
  const halfLOf = (b: Boat | null) =>
    !b || b.hp <= 0 ? 16 : HULL_PROFILES[b.ship].halfLength

  return (
    t: number,
    b: Boat,
    other: Boat | null,
    mode: Mode,
    dusk: boolean,
    weather: Weather,
    cam: T.Camera,
    inspect = false,
  ) => {
    const curRatio = renderer.getPixelRatio()
    const q = quality.update({
      now: performance.now(),
      simTime: t,
      inspect,
      currentRatio: curRatio,
    })
    if (Math.abs(q.pixelRatio - curRatio) > 1e-4) {
      renderer.setPixelRatio(q.pixelRatio)
    }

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
        flashVal =
          d < 0.08 ? 1.0 : d < 0.14 ? 0.18 : 0.72 * (1 - (d - 0.14) / 0.14)
      }
    }
    const freeOcean = isFreeOceanActive()
    const refX = oceanViewExplicit ? oceanViewX : b.x
    const refZ = oceanViewExplicit ? oceanViewZ : b.z
    uniforms.shore.value =
      mode === 'duel'
        ? freeOcean
          ? terrain.shoreFree
          : terrain.shoreDuel
        : terrain.shoreTraining

    const prof = WAVE_PROFILES[weather]
    uniforms.waveScale.value = isTyphoon
      ? 2.75
      : isStorm
        ? 1.85
        : isFog
          ? 0.78
          : 1.0
    uniforms.waveBands.value.set(prof.long, prof.med, prof.short, prof.steep)
    uniforms.waveMeta.value.set(prof.mod, prof.normH, mode === 'duel' ? 1 : 0)

    uniforms.cloudCover.value = isStorm ? 1.0 : isFog ? 0.65 : 0.0
    uniforms.storm.value = terrain.weatherStorm.value = isStorm
    uniforms.typhoon.value = terrain.weatherTyphoon.value = isTyphoon
    uniforms.flash.value = terrain.flash.value = flashVal
    uniforms.fogAmt.value = terrain.weatherFog.value = isFog
    uniforms.dusk.value = terrain.fog.value = dusk ? 1 : 0
    uniforms.reefActive.value = reefWaterActive ? 1 : 0
    uniforms.freeOcean.value = freeOcean ? 1 : 0
    if (freeOcean) {
      const cdx = cam.position.x - refX
      const cdz = cam.position.z - refZ
      const blend = smoothstep(70, 220, Math.hypot(cdx, cdz))
      uniforms.oceanCenter.value.set(refX + cdx * blend, refZ + cdz * blend)
    } else {
      uniforms.oceanCenter.value.set(b.x, b.z)
    }
    terrain.update(mode, freeOcean, cam, refX, refZ)

    if (cam.position.y < 140) {
      if (shouldReflect(cam, b, other, mode, q.reflectionInterval)) {
        reflect(cam)
        reflCamPos.copy(cam.position)
        cam.getWorldDirection(reflCamDir)
        const pe = cam.projectionMatrix.elements
        reflProj0 = pe[0]
        reflProj5 = pe[5]
        reflProj8 = pe[8]
        reflProj9 = pe[9]
        reflBoatX = b.x
        reflBoatZ = b.z
        reflBoatYaw = b.yaw
        if (other && other.hp > 0) {
          reflOtherSlot = other.slot
          reflOtherX = other.x
          reflOtherZ = other.z
        } else {
          reflOtherSlot = -1
        }
        reflMode = mode
        hasReflection = true
        reflSkipped = 0
      } else {
        reflSkipped += 1
      }
    } else {
      hasReflection = false
    }
    sky.position.copy(cam.position)
    light.target.position.set(b.x, 1, b.z)
    light.position.set(b.x + 32, dusk ? 14 : 31, b.z - 22)
    light.intensity =
      (dusk ? 3.3 : 3.02) *
        (isTyphoon ? 0.28 : isStorm ? 0.42 : isFog ? 0.66 : 1) +
      flashVal * 3.6
    rim.intensity =
      (dusk ? 0.25 : 0.54) * (isStorm ? 0.55 : 1) + flashVal * 1.4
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
    uniforms.shipHalfL.value.set(halfLOf(b), halfLOf(other))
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
