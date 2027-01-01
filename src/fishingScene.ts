import * as T from 'three'
import { seaHeight, seaState, type Weather } from './sea'
import type { FishCatch, FishZone } from './fishBook'
import {
  createHeroFish,
  createUnderwaterFishShadow,
  type HeroFishHandle,
} from './fishModel'

export type FishFrame = {
  phase: 'ready' | 'cast' | 'wait' | 'bite' | 'reel' | 'landed'
  elapsed: number
  progress: number
  tension: number
  catch: FishCatch | null
}

type SceneOptions = {
  zone: FishZone
  weather: Weather
  dusk: boolean
  reduceFx: boolean
}

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (e0: number, e1: number, x: number) => {
  const u = clamp((x - e0) / (e1 - e0), 0, 1)
  return u * u * (3 - 2 * u)
}

function makeRng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

// Exact match to sea.ts 9-wave Gerstner spectrum & weather profiles
// so CPU seaHeight/seaState aligns seamlessly with the GPU ocean surface.
const RAW_WAVES: readonly [
  wavelength: number,
  angle: number,
  amp: number,
  omega: number,
  phase: number,
  steep: number,
  band: 0 | 1 | 2,
][] = [
  [67.3, 2.74, 0.068, 1.07, 0.37, 0.88, 0],
  [48.7, 2.31, 0.056, 1.24, 2.19, 0.86, 0],
  [38.9, 3.17, 0.047, 1.41, 4.61, 0.84, 0],
  [30.4, 1.48, 0.039, 1.61, 1.23, 0.8, 1],
  [23.7, -2.24, 0.033, 1.83, 3.84, 0.76, 1],
  [19.3, 0.59, 0.026, 2.02, 5.47, 0.72, 1],
  [15.7, 2.89, 0.021, 2.26, 0.91, 0.66, 2],
  [12.9, -0.87, 0.016, 2.51, 2.93, 0.6, 2],
  [10.6, 1.97, 0.012, 2.78, 4.18, 0.54, 2],
]

const WAVE_PROFILES: Record<
  Weather,
  { long: number; med: number; short: number; steep: number; mod: number; normH: number }
> = {
  clear: { long: 1.05, med: 0.72, short: 0.42, steep: 0.34, mod: 0.15, normH: 0.24 },
  fog: { long: 0.8, med: 0.52, short: 0.26, steep: 0.24, mod: 0.14, normH: 0.18 },
  storm: { long: 4.6, med: 4.9, short: 4.5, steep: 0.84, mod: 0.46, normH: 0.95 },
  typhoon: { long: 9.6, med: 10.0, short: 8.8, steep: 1.0, mod: 0.58, normH: 2.0 },
}

function fmt(n: number): string {
  return Number.isInteger(n) ? `${n}.0` : n.toFixed(6)
}

function buildGerstnerGlsl(): string {
  const lines = RAW_WAVES.map(([wavelength, angle, amp, omega, phase, steep, band]) => {
    const k = TAU / wavelength
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    const sVar = band === 0 ? 's0' : band === 1 ? 's1' : 's2'
    return `  gerstner(baseP,vec2(${fmt(dx * k)},${fmt(dz * k)}),vec2(${fmt(dx)},${fmt(dz)}),${fmt(k)},${fmt(amp)}*${sVar},${fmt(omega)},${fmt(phase)},${fmt(steep)},disp,T,B,pinch);`
  })
  return lines.join('\n')
}

const NOISE_GLSL = `
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec2 hash2(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
float n(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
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

// Zone-specific water & atmosphere accents
const ZONE_PALETTE: Record<
  FishZone,
  {
    deepTint: [number, number, number]
    shallowTint: [number, number, number]
    reefFactor: number
    sunriseBoost: number
    mistBoost: number
  }
> = {
  fishing: {
    deepTint: [0.008, 0.165, 0.268],
    shallowTint: [0.016, 0.49, 0.545],
    reefFactor: 0,
    sunriseBoost: 0,
    mistBoost: 0,
  },
  gulls: {
    deepTint: [0.01, 0.195, 0.295],
    shallowTint: [0.025, 0.55, 0.575],
    reefFactor: 0.18,
    sunriseBoost: 0.05,
    mistBoost: 0,
  },
  strait: {
    deepTint: [0.012, 0.142, 0.215],
    shallowTint: [0.032, 0.375, 0.42],
    reefFactor: 0,
    sunriseBoost: 0,
    mistBoost: 0.34,
  },
  volcano: {
    deepTint: [0.008, 0.118, 0.208],
    shallowTint: [0.02, 0.34, 0.435],
    reefFactor: 0,
    sunriseBoost: 0.08,
    mistBoost: 0.08,
  },
  cape: {
    deepTint: [0.01, 0.175, 0.285],
    shallowTint: [0.025, 0.515, 0.565],
    reefFactor: 0.06,
    sunriseBoost: 0.48,
    mistBoost: 0.02,
  },
  reef: {
    deepTint: [0.014, 0.26, 0.36],
    shallowTint: [0.075, 0.72, 0.71],
    reefFactor: 1.0,
    sunriseBoost: 0.06,
    mistBoost: 0,
  },
  palms: {
    deepTint: [0.012, 0.22, 0.32],
    shallowTint: [0.048, 0.62, 0.625],
    reefFactor: 0.38,
    sunriseBoost: 0.1,
    mistBoost: 0,
  },
  light: {
    deepTint: [0.008, 0.155, 0.26],
    shallowTint: [0.018, 0.46, 0.53],
    reefFactor: 0,
    sunriseBoost: 0.04,
    mistBoost: 0.08,
  },
}

// Forward-focused ocean mesh: denser near the fishing zone (-Z), stretching out to horizon
function buildFishingWaterGrid(segs: number): T.BufferGeometry {
  const g = new T.PlaneGeometry(2, 2, segs, segs).rotateX(-Math.PI / 2)
  const pos = g.attributes.position as T.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i) // -1..1
    const uz = pos.getZ(i) // -1..1
    const sx = ux * (38 + Math.pow(Math.abs(ux), 3.2) * 440)
    // Concentrate vertex density in z in [-40, +5] and stretch smoothly out to -560
    const zNorm = (1 - uz) * 0.5 // 0 near ship, 1 far horizon
    const sz = 8 - (zNorm * 42 + Math.pow(zNorm, 3.1) * 520)
    pos.setXYZ(i, sx, 0, sz)
  }
  return g
}

// Procedural weathered teak deck plank texture for the navy ship foreground
function createTeakTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#8b7355'
  ctx.fillRect(0, 0, 256, 256)

  const rng = makeRng(7711)
  const planks = 10
  const pw = 256 / planks
  for (let i = 0; i < planks; i++) {
    const shade = lerp(-14, 14, rng())
    const r = clamp(142 + shade, 90, 175)
    const g = clamp(118 + shade * 0.85, 72, 148)
    const b = clamp(88 + shade * 0.7, 52, 118)
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`
    ctx.fillRect(i * pw, 0, pw - 1.8, 256)

    // Subtle longitudinal wood grain
    for (let k = 0; k < 14; k++) {
      ctx.fillStyle =
        rng() > 0.5 ? 'rgba(255,244,225,0.06)' : 'rgba(42,30,18,0.08)'
      ctx.fillRect(i * pw + rng() * (pw - 2), 0, 1.2, 256)
    }

    // Dark tarred caulking seam
    ctx.fillStyle = '#2d241b'
    ctx.fillRect((i + 1) * pw - 1.8, 0, 1.8, 256)
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(3, 1.5)
  tex.needsUpdate = true
  return tex
}

function buildShipDeck(): { group: T.Group; tex: T.CanvasTexture } {
  const group = new T.Group()
  const tex = createTeakTexture()

  const teakMat = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.74,
    metalness: 0.04,
  })
  const teakRailMat = new T.MeshStandardMaterial({
    color: 0x7b5b3e,
    roughness: 0.36,
    metalness: 0.08,
  })
  const steelMat = new T.MeshStandardMaterial({
    color: 0x4b5c6b,
    roughness: 0.52,
    metalness: 0.38,
  })
  const darkSteelMat = new T.MeshStandardMaterial({
    color: 0x33414e,
    roughness: 0.55,
    metalness: 0.45,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xc2a15a,
    roughness: 0.28,
    metalness: 0.78,
  })
  const wireMat = new T.MeshStandardMaterial({
    color: 0x9aa8b4,
    roughness: 0.32,
    metalness: 0.65,
  })
  const ropeMat = new T.MeshStandardMaterial({
    color: 0xb69c74,
    roughness: 0.88,
    metalness: 0.02,
  })

  // Deck plank apron along lower foreground
  const deck = new T.Mesh(new T.BoxGeometry(9.6, 0.14, 2.4), teakMat)
  deck.position.set(0, 1.56, -1.52)
  group.add(deck)

  // Battleship steel gunwale coaming wall
  const coaming = new T.Mesh(new T.BoxGeometry(9.6, 0.24, 0.16), steelMat)
  coaming.position.set(0, 1.7, -2.62)
  group.add(coaming)

  const outerPlate = new T.Mesh(new T.BoxGeometry(9.6, 0.82, 0.08), darkSteelMat)
  outerPlate.position.set(0, 1.38, -2.7)
  group.add(outerPlate)

  // Polished varnished teak top cap rail framing the bottom ~12% edge cleanly
  const capRail = new T.Mesh(new T.BoxGeometry(9.6, 0.064, 0.12), teakRailMat)
  capRail.position.set(0, 2.13, -2.62)
  group.add(capRail)

  // Subtle steel rail backing bar beneath teak cap
  const underBar = new T.Mesh(new T.BoxGeometry(9.6, 0.026, 0.056), darkSteelMat)
  underBar.position.set(0, 2.09, -2.62)
  group.add(underBar)

  // Vertical steel stanchions spaced cleanly so center stays completely open
  const stanchionXs = [-3.6, -2.25, -1.12, 1.12, 2.25, 3.6]
  const stanchGeo = new T.CylinderGeometry(0.022, 0.026, 0.36, 8)
  const collarGeo = new T.CylinderGeometry(0.038, 0.042, 0.035, 8)
  for (const sx of stanchionXs) {
    const post = new T.Mesh(stanchGeo, steelMat)
    post.position.set(sx, 1.94, -2.62)
    group.add(post)

    const collar = new T.Mesh(collarGeo, darkSteelMat)
    collar.position.set(sx, 1.82, -2.62)
    group.add(collar)
  }

  // Dual stainless wire lifelines clearly visible between stanchions
  const wireGeo = new T.CylinderGeometry(0.0075, 0.0075, 9.6, 6)
  wireGeo.rotateZ(Math.PI / 2)
  for (const wy of [1.89, 2.01]) {
    const wire = new T.Mesh(wireGeo, wireMat)
    wire.position.set(0, wy, -2.62)
    group.add(wire)
  }

  // Brass mooring cleat on the port (left) coaming ledge
  const cleatBase = new T.Mesh(new T.BoxGeometry(0.24, 0.03, 0.07), brassMat)
  cleatBase.position.set(-1.58, 1.83, -2.55)
  group.add(cleatBase)
  const cleatHorn = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.3, 8), brassMat)
  cleatHorn.rotation.z = Math.PI / 2
  cleatHorn.position.set(-1.58, 1.89, -2.55)
  group.add(cleatHorn)
  for (const ox of [-0.06, 0.06]) {
    const post = new T.Mesh(new T.CylinderGeometry(0.015, 0.018, 0.06, 6), brassMat)
    post.position.set(-1.58 + ox, 1.86, -2.55)
    group.add(post)
  }

  // Neatly coiled mooring rope resting on port deck edge
  for (let i = 0; i < 4; i++) {
    const coil = new T.Mesh(
      new T.TorusGeometry(0.11 + i * 0.026, 0.015, 6, 18),
      ropeMat,
    )
    coil.rotation.x = Math.PI / 2
    coil.position.set(-1.82, 1.65 + (i % 2) * 0.012, -2.28)
    group.add(coil)
  }

  return { group, tex }
}

function terrainNoise2(x: number, z: number): number {
  const s1 = Math.sin(x * 1.7 + z * 1.1) * Math.cos(z * 1.9 - x * 0.8)
  const s2 = Math.sin(x * 3.9 - z * 2.7 + 1.4) * Math.cos(x * 2.3 + z * 3.6 - 0.9)
  const s3 = Math.sin(x * 7.3 + z * 6.1 - 2.1) * 0.5
  const s4 = Math.sin(x * 13.1 - z * 11.7 + 0.6) * Math.cos(x * 9.4 + z * 12.8) * 0.28
  return clamp(0.5 + 0.26 * s1 + 0.14 * s2 + 0.07 * s3 + 0.05 * s4, 0, 1)
}

function ridgedNoise2(x: number, z: number): number {
  const r1 = 1 - Math.abs(Math.sin(x * 2.1 + z * 1.5) * Math.cos(z * 2.4 - x * 1.3))
  const r2 = 1 - Math.abs(Math.sin(x * 4.7 - z * 3.8 + 1.2) * Math.cos(x * 3.5 + z * 5.1))
  const r3 = 1 - Math.abs(Math.sin(x * 9.3 + z * 8.4 - 0.7))
  return clamp(0.52 * r1 * r1 + 0.31 * r2 * r2 + 0.17 * r3 * r3, 0, 1)
}

// Shared tileable rock strata & vegetated scrub detail texture (prevents smooth plastic cones)
function createTerrainDetailTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 256)
  const d = img.data
  for (let y = 0; y < 256; y++) {
    const vy = (y / 256) * TAU
    for (let x = 0; x < 256; x++) {
      const vx = (x / 256) * TAU
      // Periodic multi-frequency organic rock & foliage mottling
      const n1 = Math.sin(vx * 3 + Math.sin(vy * 2) * 0.8) * Math.cos(vy * 3 - Math.cos(vx * 2) * 0.7)
      const n2 = Math.sin(vx * 7 - vy * 5 + 1.3) * Math.cos(vx * 6 + vy * 8)
      const n3 = Math.sin(vx * 15 + vy * 13) * Math.cos(vx * 11 - vy * 17)
      const strata = Math.sin(vy * 9 + n1 * 1.8) * 0.5 + 0.5
      const shade = clamp(226 + n1 * 16 + n2 * 13 + n3 * 9 + (strata - 0.5) * 12, 174, 255)
      const idx = (y * 256 + x) * 4
      d[idx] = shade | 0
      d[idx + 1] = clamp(shade + 2, 0, 255) | 0
      d[idx + 2] = clamp(shade - 3, 0, 255) | 0
      d[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

// Thin broken surf foam band texture for island shorelines (organic patches, never a solid stripe)
function createCoastFoamTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 64)
  const d = img.data
  for (let y = 0; y < 64; y++) {
    const v = y / 63 // 0 = inner shore, 1 = outer sea
    const band = Math.exp(-Math.pow((v - 0.36) / 0.24, 2))
    const outerWisp = Math.exp(-Math.pow((v - 0.72) / 0.14, 2)) * 0.42
    for (let x = 0; x < 256; x++) {
      const ang = (x / 256) * TAU
      const patch =
        0.5 +
        0.26 * Math.sin(ang * 5 + 0.4) +
        0.16 * Math.cos(ang * 11 - 1.2) +
        0.12 * Math.sin(ang * 19 + v * 6.5) +
        0.09 * Math.cos(ang * 31 - v * 9.0)
      const breakup = smoothstep(0.28, 0.74, patch)
      const a = clamp((band + outerWisp * breakup) * breakup * 0.68, 0, 0.72)
      const idx = (y * 256 + x) * 4
      d[idx] = 236
      d[idx + 1] = 246
      d[idx + 2] = 250
      d[idx + 3] = Math.round(a * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

// Soft hull shadow + broken wake collar for seated trawler water contact
function createWakeCollarTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 128)
  const d = img.data
  for (let y = 0; y < 128; y++) {
    const v = (y / 127) * 2 - 1 // -1..1 beam
    for (let x = 0; x < 256; x++) {
      const u = (x / 255) * 2 - 1 // -1 stern .. +1 bow
      // Boat hull footprint roughly u in [-0.36, 0.44], v in [-0.28, 0.28]
      const hullDist = Math.hypot((u - 0.04) / 0.42, v / 0.24)
      const shadow = smoothstep(1.32, 0.72, hullDist) * 0.54
      const collarRing = Math.exp(-Math.pow((hullDist - 1.08) / 0.16, 2))
      const wakeTrail =
        u < -0.25
          ? smoothstep(-0.25, -0.45, u) *
            smoothstep(-1.0, -0.45, u) *
            Math.exp(-Math.pow((Math.abs(v) - (0.14 + (-0.25 - u) * 0.48)) / 0.16, 2))
          : 0
      const lace =
        0.5 +
        0.28 * Math.sin(u * 26 + v * 17) +
        0.22 * Math.cos(u * 41 - v * 29)
      const foam = clamp((collarRing * 0.36 + wakeTrail * 0.42) * smoothstep(0.24, 0.78, lace), 0, 0.46)
      const idx = (y * 256 + x) * 4
      if (shadow > foam * 1.1) {
        d[idx] = 10
        d[idx + 1] = 28
        d[idx + 2] = 40
        d[idx + 3] = Math.round(shadow * 255)
      } else {
        d[idx] = 224
        d[idx + 1] = 240
        d[idx + 2] = 246
        d[idx + 3] = Math.round(foam * 255)
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createSoftGlowTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0.0, 'rgba(255,232,190,0.85)')
  g.addColorStop(0.25, 'rgba(255,208,150,0.45)')
  g.addColorStop(0.55, 'rgba(255,176,118,0.14)')
  g.addColorStop(0.84, 'rgba(255,158,104,0.03)')
  g.addColorStop(1.0, 'rgba(255,150,98,0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// Polar/radial contour-following island mesh: zero sawtooth shoreline, ragged ridges,
// slope-aware rock/vegetation coloring, shared micro-texture & thin broken coast foam edge.
function buildSculptedIsland(
  rx: number,
  rz: number,
  maxH: number,
  seed: number,
  heightFn: (u: number, v: number, r: number, th: number) => number,
  colorFn: (hNorm: number, u: number, v: number, r: number, nVal: number, slope: number) => T.Color,
  segs = 36,
  detailTex?: T.Texture,
  foamTex?: T.Texture,
  addFoam = true,
): T.Group {
  const islandGroup = new T.Group()
  const radialSegs = Math.max(30, Math.round(segs * 1.25))
  const rGrid = [0, 0.08, 0.18, 0.30, 0.43, 0.56, 0.68, 0.79, 0.88, 0.95, 1.0, 1.04, 1.11, 1.20]
  const ringCount = rGrid.length
  const vertCount = ringCount * (radialSegs + 1)

  const positions = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const cols = new Float32Array(vertCount * 3)
  const indices: number[] = []
  const meta: { hNorm: number; u: number; v: number; r: number; nVal: number }[] = new Array(vertCount)

  const rng = makeRng(seed)
  const ph1 = rng() * TAU
  const ph2 = rng() * TAU
  const ph3 = rng() * TAU
  const ph4 = rng() * TAU

  const warpAt = (th: number) =>
    1 +
    0.13 * Math.sin(th * 3 + ph1) +
    0.075 * Math.cos(th * 5 + ph2) +
    0.042 * Math.sin(th * 7 + ph3) +
    0.022 * Math.cos(th * 11 + ph4)

  const stride = radialSegs + 1
  for (let ir = 0; ir < ringCount; ir++) {
    const r = rGrid[ir]
    for (let ia = 0; ia <= radialSegs; ia++) {
      const aFrac = ia / radialSegs
      const th = aFrac * TAU
      const rWarp = warpAt(th)
      const u = Math.cos(th) * r * rWarp
      const v = Math.sin(th) * r * rWarp
      const x = u * rx
      const z = v * rz
      const nVal = terrainNoise2(u * 2.7 + ph1, v * 2.7 + ph2)
      const rVal = ridgedNoise2(u * 3.2 + ph2, v * 3.2 + ph3)

      let y: number
      if (r >= 1.0) {
        y = -2.4 * smoothstep(1.0, 1.2, r)
      } else {
        const crag = 0.72 + 0.24 * nVal + 0.28 * rVal
        const flankMask = smoothstep(0.03, 0.24, 1 - r)
        const shoreEdge = smoothstep(1.0, 0.91, r)
        const rawH = Math.max(0, heightFn(u, v, r, th)) * maxH
        // Subtle ragged ridge crests & rocky shoulder terraces
        const terraced = rawH * lerp(0.82, crag, flankMask)
        y = Math.max(0.02, terraced * (0.28 + 0.72 * shoreEdge))
      }

      const vi = ir * stride + ia
      positions[vi * 3] = x
      positions[vi * 3 + 1] = y
      positions[vi * 3 + 2] = z
      uvs[vi * 2] = x * 0.055 + ph1 * 0.1
      uvs[vi * 2 + 1] = z * 0.055 + ph2 * 0.1
      meta[vi] = { hNorm: clamp(y / Math.max(0.1, maxH), 0, 1), u, v, r, nVal: nVal * 0.65 + rVal * 0.35 }
    }
  }

  for (let ir = 0; ir < ringCount - 1; ir++) {
    for (let ia = 0; ia < radialSegs; ia++) {
      const a = ir * stride + ia
      const b = (ir + 1) * stride + ia
      const c = (ir + 1) * stride + (ia + 1)
      const d = ir * stride + (ia + 1)
      indices.push(a, b, d, b, c, d)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()

  // Post-normal slope-aware coloring (rocky faces on steep slopes, dark wet tide line at shore)
  const normAttr = geo.attributes.normal as T.BufferAttribute
  for (let i = 0; i < vertCount; i++) {
    const ny = clamp(normAttr.getY(i), 0, 1)
    const slope = clamp(1 - ny, 0, 1)
    const m = meta[i]
    const col = colorFn(m.hNorm, m.u, m.v, m.r, m.nVal, slope)
    cols[i * 3] = col.r
    cols[i * 3 + 1] = col.g
    cols[i * 3 + 2] = col.b
  }
  geo.setAttribute('color', new T.BufferAttribute(cols, 3))

  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    map: detailTex ?? null,
    bumpMap: detailTex ?? null,
    bumpScale: detailTex ? 0.22 : 0,
    roughness: 0.98,
    metalness: 0.0,
  })
  islandGroup.add(new T.Mesh(geo, mat))

  // Thin organic broken coast foam ribbon following the exact warped shoreline contour
  if (addFoam && foamTex) {
    const fPos = new Float32Array((radialSegs + 1) * 2 * 3)
    const fUv = new Float32Array((radialSegs + 1) * 2 * 2)
    const fIdx: number[] = []
    for (let ia = 0; ia <= radialSegs; ia++) {
      const aFrac = ia / radialSegs
      const th = aFrac * TAU
      const rWarp = warpAt(th)
      const jitter = 0.025 * Math.sin(th * 9 + ph3) + 0.015 * Math.cos(th * 15 + ph4)
      const rIn = (0.982 + jitter * 0.4) * rWarp
      const rOut = (1.09 + jitter) * rWarp
      const ca = Math.cos(th)
      const sa = Math.sin(th)
      const i0 = ia * 2
      const i1 = i0 + 1
      fPos[i0 * 3] = ca * rIn * rx
      fPos[i0 * 3 + 1] = 0.54
      fPos[i0 * 3 + 2] = sa * rIn * rz
      fPos[i1 * 3] = ca * rOut * rx
      fPos[i1 * 3 + 1] = 0.44
      fPos[i1 * 3 + 2] = sa * rOut * rz
      fUv[i0 * 2] = aFrac * 3.0 + ph1 * 0.2
      fUv[i0 * 2 + 1] = 0
      fUv[i1 * 2] = aFrac * 3.0 + ph1 * 0.2
      fUv[i1 * 2 + 1] = 1
      if (ia < radialSegs) {
        const b0 = i0 + 2
        const b1 = i1 + 2
        fIdx.push(i0, i1, b0, i1, b1, b0)
      }
    }
    const fGeo = new T.BufferGeometry()
    fGeo.setAttribute('position', new T.BufferAttribute(fPos, 3))
    fGeo.setAttribute('uv', new T.BufferAttribute(fUv, 2))
    fGeo.setIndex(fIdx)
    const fMat = new T.MeshBasicMaterial({
      map: foamTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    const foamMesh = new T.Mesh(fGeo, fMat)
    foamMesh.renderOrder = 1
    islandGroup.add(foamMesh)
  }

  return islandGroup
}

function blendBiomeColor(
  cLow: number,
  cMid: number,
  cHigh: number,
  tMid: number,
  tHigh: number,
  hNorm: number,
  nVal: number,
  slope = 0,
  cRock = 0x575b59,
): T.Color {
  const c = new T.Color(cLow)
  const m = new T.Color(cMid)
  const h = new T.Color(cHigh)
  const rock = new T.Color(cRock)
  const wetShore = new T.Color(0x3a403f)
  const hJit = clamp(hNorm + (nVal - 0.5) * 0.16, 0, 1)
  c.lerp(m, smoothstep(tMid - 0.08, tMid + 0.12, hJit))
  c.lerp(h, smoothstep(tHigh - 0.12, tHigh + 0.18, hJit))
  // Expose weathered cliff rock on steep faces & broken ridge outcrops
  const rockAmt = clamp(smoothstep(0.18, 0.56, slope) * 0.78 + smoothstep(0.70, 0.94, nVal) * 0.28, 0, 0.84)
  c.lerp(rock, rockAmt)
  // Dark damp tide-line band right near sea level
  c.lerp(wetShore, smoothstep(0.075, 0.012, hNorm) * 0.45)
  // Natural topographic shading variation
  c.multiplyScalar(lerp(0.90, 1.15, nVal))
  return c
}

// Lofted flared working trawler hull (deep keel extends below waterline so vessel sits IN the sea)
function buildTrawlerHullGeometry(): T.BufferGeometry {
  // Stations from transom stern (x = -6.2) to flared clipper bow (x = +7.0)
  const stations: readonly [x: number, halfBeam: number, deckY: number, flare: number][] = [
    [-6.2, 1.38, 1.36, 0.92],
    [-4.6, 1.72, 1.30, 0.96],
    [-2.2, 1.92, 1.24, 1.0],
    [0.6, 1.92, 1.24, 1.02],
    [3.1, 1.62, 1.36, 1.14],
    [5.2, 0.98, 1.62, 1.28],
    [6.6, 0.30, 1.84, 1.38],
    [7.2, 0.03, 1.96, 1.4],
  ]
  // Profile from keel bottom (-1.25) -> chine -> waterline -> sheer -> bulwark top (+0.38 above deck)
  const profFracs: readonly [yNorm: number, wMul: number, isBulwark?: boolean][] = [
    [0.0, 0.06],   // deep keel bottom (y = -1.25)
    [0.18, 0.62],  // lower bilge
    [0.42, 0.88],  // waterline chine
    [0.66, 0.96],  // mid freeboard
    [0.88, 1.04],  // flared sheer
    [1.0, 1.06, true], // bulwark cap rail
  ]

  const nS = stations.length
  const nP = profFracs.length
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const cKeel = new T.Color(0x7c2d26)
  const cBoot = new T.Color(0x1f2e3b)
  const cHull = new T.Color(0xdbe0e2)
  const cNavy = new T.Color(0x233f58)
  const cRail = new T.Color(0x6b4e35)
  const tmpC = new T.Color()

  const addSide = (sideSign: 1 | -1) => {
    const baseVert = positions.length / 3
    for (let is = 0; is < nS; is++) {
      const [sx, beam, deckY, flare] = stations[is]
      const keelY = -1.25
      const topY = deckY + 0.38
      for (let ip = 0; ip < nP; ip++) {
        const [yf, wMul] = profFracs[ip]
        const y = lerp(keelY, topY, yf)
        const flareW = lerp(0.86, flare, Math.pow(yf, 1.35))
        const z = sideSign * beam * wMul * flareW
        positions.push(sx, y, z)
        if (y < 0.16) tmpC.copy(cKeel)
        else if (y < 0.34) tmpC.copy(cBoot)
        else if (y < deckY - 0.06) tmpC.copy(cHull)
        else if (ip < nP - 1) tmpC.copy(cNavy)
        else tmpC.copy(cRail)
        colors.push(tmpC.r, tmpC.g, tmpC.b)
      }
    }
    for (let is = 0; is < nS - 1; is++) {
      for (let ip = 0; ip < nP - 1; ip++) {
        const a = baseVert + is * nP + ip
        const b = baseVert + (is + 1) * nP + ip
        const c = baseVert + (is + 1) * nP + (ip + 1)
        const d = baseVert + is * nP + (ip + 1)
        if (sideSign > 0) indices.push(a, b, d, b, c, d)
        else indices.push(a, d, b, b, d, c)
      }
    }
  }
  addSide(1)
  addSide(-1)

  // Close transom stern cleanly
  const sternBase = positions.length / 3
  const [sx0, beam0, deckY0, flare0] = stations[0]
  const topY0 = deckY0 + 0.38
  for (let ip = 0; ip < nP; ip++) {
    const [yf, wMul] = profFracs[ip]
    const y = lerp(-1.25, topY0, yf)
    const z = beam0 * wMul * lerp(0.86, flare0, Math.pow(yf, 1.35))
    const col = y < 0.16 ? cKeel : y < 0.34 ? cBoot : y < deckY0 - 0.06 ? cHull : cNavy
    positions.push(sx0, y, -z, sx0, y, z)
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b)
  }
  for (let ip = 0; ip < nP - 1; ip++) {
    const a = sternBase + ip * 2
    const b = a + 1
    const c = a + 3
    const d = a + 2
    indices.push(a, b, d, b, c, d)
  }

  // Working deck plate recessed slightly inside the bulwark
  const deckBase = positions.length / 3
  const cDeck = new T.Color(0x525d62)
  for (let is = 0; is < nS; is++) {
    const [sx, beam, deckY] = stations[is]
    const z = beam * 0.94
    positions.push(sx, deckY, -z, sx, deckY, z)
    colors.push(cDeck.r, cDeck.g, cDeck.b, cDeck.r, cDeck.g, cDeck.b)
  }
  for (let is = 0; is < nS - 1; is++) {
    const a = deckBase + is * 2
    const b = a + 1
    const c = a + 3
    const d = a + 2
    indices.push(a, b, d, b, c, d)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildPalmTree(height: number, bow: number, seed: number): T.Group {
  const rng = makeRng(seed)
  const g = new T.Group()
  const trunkMat = new T.MeshStandardMaterial({
    color: 0x7e6952,
    roughness: 0.9,
  })
  const frondMat = new T.MeshStandardMaterial({
    color: 0x3b6e3c,
    roughness: 0.72,
    side: T.DoubleSide,
  })

  // Curved segmented trunk
  const segs = 7
  let px = 0
  let py = 0
  for (let i = 0; i < segs; i++) {
    const f0 = i / segs
    const f1 = (i + 1) / segs
    const x1 = bow * (1 - Math.pow(1 - f1, 1.9))
    const y1 = height * f1
    const dx = x1 - px
    const dy = y1 - py
    const len = Math.hypot(dx, dy)
    const r0 = lerp(0.28, 0.14, f0)
    const r1 = lerp(0.28, 0.14, f1)
    const seg = new T.Mesh(new T.CylinderGeometry(r1, r0, len * 1.05, 6), trunkMat)
    seg.position.set((px + x1) * 0.5, (py + y1) * 0.5, 0)
    seg.rotation.z = -Math.atan2(dx, dy)
    g.add(seg)
    px = x1
    py = y1
  }

  // Crown of arching feathered palm fronds
  const crown = new T.Group()
  crown.position.set(px, py, 0)
  crown.name = 'crown'
  const fronds = 9
  const frondGeo = new T.PlaneGeometry(1.15, 4.1, 2, 5)
  const fp = frondGeo.attributes.position as T.BufferAttribute
  for (let i = 0; i < fp.count; i++) {
    const fx = fp.getX(i)
    const fy = fp.getY(i) + 2.05 // 0..4.1 from crown outward
    const u = fy / 4.1
    const taper = Math.sin(Math.pow(u, 0.72) * Math.PI)
    const archY = Math.sin(u * Math.PI * 0.85) * 0.85 - u * u * 1.45
    fp.setXYZ(i, fx * taper, archY, fy)
  }
  frondGeo.computeVertexNormals()

  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * TAU + rng() * 0.35
    const frond = new T.Mesh(frondGeo, frondMat)
    frond.rotation.y = ang
    frond.rotation.x = lerp(-0.12, 0.22, rng())
    crown.add(frond)
  }
  g.add(crown)
  return g
}

type ZoneSceneryHandle = {
  group: T.Group
  update: (t: number, dt: number, weather: Weather, dusk: boolean, reduceFx: boolean) => void
  dispose: () => void
}

// Builds unmistakable, location-specific distant landmarks for all 8 FishZone stops.
function buildZoneScenery(zone: FishZone): ZoneSceneryHandle {
  const group = new T.Group()
  const updaters: ((t: number, dt: number, weather: Weather, dusk: boolean, reduceFx: boolean) => void)[] = []
  const extraTextures: T.Texture[] = []
  const terrainTex = createTerrainDetailTexture()
  const foamTex = createCoastFoamTexture()
  extraTextures.push(terrainTex, foamTex)

  const addDistantHorizonRidge = (x: number, z: number, rx: number, rz: number, h: number, seed: number) => {
    const isl = buildSculptedIsland(
      rx,
      rz,
      h,
      seed,
      (u, v, r) => {
        const pA = Math.exp(-((u + 0.28) * (u + 0.28) * 3.1 + (v + 0.05) * (v + 0.05) * 4.8))
        const pB = 0.74 * Math.exp(-((u - 0.26) * (u - 0.26) * 3.6 + (v - 0.08) * (v - 0.08) * 5.0))
        const spur = 0.42 * Math.exp(-((u + 0.64) * (u + 0.64) * 5.4 + (v + 0.12) * (v + 0.12) * 5.6))
        const shelf = 0.18 * Math.pow(1 - r, 1.15)
        return Math.max(shelf, Math.max(pA, pB * 0.94 + spur)) * smoothstep(1, 0.1, r)
      },
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x7d7b6f, 0x567754, 0x48624c, 0.14, 0.56, hn, nv, slope, 0x767871),
      36,
      terrainTex,
      foamTex,
      true,
    )
    isl.position.set(x, -0.35, z)
    group.add(isl)
  }

  if (zone === 'fishing') {
    // Detailed coastal fishing trawler seated firmly into the swells + trailing net floats
    const boat = new T.Group()
    const hullMat = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      metalness: 0.12,
      side: T.DoubleSide,
    })
    const cabinMat = new T.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.62 })
    const roofMat = new T.MeshStandardMaterial({ color: 0x314556, roughness: 0.58 })
    const steelMat = new T.MeshStandardMaterial({ color: 0x3e4d5a, roughness: 0.52, metalness: 0.42 })
    const winMat = new T.MeshStandardMaterial({
      color: 0x182834,
      emissive: 0xffbf6b,
      emissiveIntensity: 0.3,
      roughness: 0.18,
      metalness: 0.35,
    })
    const mastMat = new T.MeshStandardMaterial({ color: 0x625343, roughness: 0.72, metalness: 0.18 })
    const rigMat = new T.LineBasicMaterial({ color: 0x263440, transparent: true, opacity: 0.72 })
    const buoyMat = new T.MeshStandardMaterial({ color: 0xd96836, roughness: 0.48 })
    const fenderMat = new T.MeshStandardMaterial({ color: 0x232a30, roughness: 0.85 })

    // Sculpted flared hull extending below waterline
    const hullMesh = new T.Mesh(buildTrawlerHullGeometry(), hullMat)
    boat.add(hullMesh)

    // Seated dark contact shadow & subtle broken foam wake collar at waterline
    const wakeTex = createWakeCollarTexture()
    extraTextures.push(wakeTex)
    const wakeMat = new T.MeshBasicMaterial({
      map: wakeTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    const wakePlane = new T.Mesh(new T.PlaneGeometry(25, 11.5).rotateX(-Math.PI / 2), wakeMat)
    wakePlane.position.set(-1.6, 0.28, 0)
    wakePlane.renderOrder = 1
    boat.add(wakePlane)

    // Two-tier wheelhouse & bridge with raked windscreen, mullions, visor, radar & funnel
    const lowerHouse = new T.Mesh(new T.BoxGeometry(4.1, 1.55, 2.55), cabinMat)
    lowerHouse.position.set(-1.7, 2.02, 0)
    boat.add(lowerHouse)

    const bridge = new T.Mesh(new T.BoxGeometry(3.2, 1.25, 2.32), cabinMat)
    bridge.position.set(-1.35, 3.32, 0)
    boat.add(bridge)

    // Recessed wraparound bridge glass + vertical steel mullions
    const winBand = new T.Mesh(new T.BoxGeometry(3.28, 0.56, 2.18), winMat)
    winBand.position.set(-1.32, 3.44, 0)
    boat.add(winBand)
    const winSide = new T.Mesh(new T.BoxGeometry(2.6, 0.56, 2.38), winMat)
    winSide.position.set(-1.38, 3.44, 0)
    boat.add(winSide)
    for (const mx of [-2.2, -1.4, -0.6]) {
      const mullion = new T.Mesh(new T.BoxGeometry(0.1, 0.6, 2.42), cabinMat)
      mullion.position.set(mx, 3.44, 0)
      boat.add(mullion)
    }

    // Overhanging bridge roof eyebrow visor + radar dome
    const bridgeRoof = new T.Mesh(new T.BoxGeometry(3.75, 0.16, 2.56), roofMat)
    bridgeRoof.position.set(-1.25, 4.02, 0)
    boat.add(bridgeRoof)
    const radarPost = new T.Mesh(new T.CylinderGeometry(0.08, 0.11, 0.55, 6), steelMat)
    radarPost.position.set(-1.2, 4.35, 0)
    boat.add(radarPost)
    const radarBar = new T.Mesh(new T.BoxGeometry(0.18, 0.1, 1.15), cabinMat)
    radarBar.position.set(-1.2, 4.65, 0)
    boat.add(radarBar)

    // Exhaust funnel behind bridge with maritime band
    const funnel = new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 1.75, 8), roofMat)
    funnel.position.set(-2.95, 3.55, 0)
    funnel.rotation.z = 0.16
    boat.add(funnel)
    const funnelBand = new T.Mesh(new T.CylinderGeometry(0.31, 0.33, 0.36, 8), buoyMat)
    funnelBand.position.set(-2.92, 3.72, 0)
    funnelBand.rotation.z = 0.16
    boat.add(funnelBand)

    // Lifebuoy ring on wheelhouse flank + rubber hull fenders
    const lifebuoy = new T.Mesh(new T.TorusGeometry(0.26, 0.065, 6, 12), buoyMat)
    lifebuoy.position.set(-1.7, 2.2, 1.32)
    boat.add(lifebuoy)
    for (const fx of [-2.8, -0.5, 1.8]) {
      const fender = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.45, 6), fenderMat)
      fender.position.set(fx, 1.02, 1.94)
      boat.add(fender)
    }

    // Forward winch + stern trawl gantry A-frame & net drum
    const winch = new T.Mesh(new T.BoxGeometry(1.05, 0.62, 1.3), steelMat)
    winch.position.set(2.5, 1.56, 0)
    boat.add(winch)
    for (const sz of [-1.25, 1.25]) {
      const leg = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.6, 6), steelMat)
      leg.position.set(-5.35, 2.55, sz)
      leg.rotation.z = 0.18
      boat.add(leg)
    }
    const gantryTop = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 2.75, 6).rotateX(Math.PI / 2), steelMat)
    gantryTop.position.set(-5.58, 3.78, 0)
    boat.add(gantryTop)

    // Main mast, crosstrees, derrick booms, masthead lamp & taut rigging stays
    const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.15, 6.4, 7), mastMat)
    mast.position.set(1.15, 4.45, 0)
    boat.add(mast)
    const crosstree = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateX(Math.PI / 2), mastMat)
    crosstree.position.set(1.15, 6.1, 0)
    boat.add(crosstree)
    const boomAft = new T.Mesh(new T.CylinderGeometry(0.06, 0.085, 5.1, 6), mastMat)
    boomAft.position.set(3.0, 4.5, 0.45)
    boomAft.rotation.z = -0.88
    boomAft.rotation.y = -0.22
    boat.add(boomAft)
    const boomPort = new T.Mesh(new T.CylinderGeometry(0.055, 0.08, 4.4, 6), mastMat)
    boomPort.position.set(2.3, 4.2, -1.0)
    boomPort.rotation.z = -0.78
    boomPort.rotation.x = -0.35
    boat.add(boomPort)

    const mastLampMat = new T.MeshBasicMaterial({ color: 0xffe49a })
    const mastLamp = new T.Mesh(new T.SphereGeometry(0.14, 8, 6), mastLampMat)
    mastLamp.position.set(1.15, 7.72, 0)
    boat.add(mastLamp)

    const rigPts = new Float32Array([
      // Forestay (masthead -> bow stem)
      1.15, 7.45, 0, 6.85, 1.98, 0,
      // Backstays (masthead -> bridge roof & stern gantry)
      1.15, 7.45, 0, -1.2, 4.1, 0,
      1.15, 7.2, 0, -5.58, 3.78, 1.2,
      1.15, 7.2, 0, -5.58, 3.78, -1.2,
      // Shrouds (crosstrees -> gunwales)
      1.15, 6.1, 1.05, 1.15, 1.62, 1.88,
      1.15, 6.1, -1.05, 1.15, 1.62, -1.88,
      // Derrick topping lifts (masthead -> boom tips)
      1.15, 7.35, 0, 4.85, 6.08, 0.85,
      1.15, 7.35, 0, 3.75, 5.6, -1.75,
    ])
    const rigGeo = new T.BufferGeometry()
    rigGeo.setAttribute('position', new T.BufferAttribute(rigPts, 3))
    boat.add(new T.LineSegments(rigGeo, rigMat))

    const bx = -28
    const bz = -80
    boat.position.set(bx, 0, bz)
    boat.rotation.y = 0.36
    group.add(boat)

    // Trailing orange net floats bobbing behind the trawler
    const buoyGeo = new T.SphereGeometry(0.28, 8, 6)
    const buoys: { mesh: T.Mesh; x: number; z: number }[] = []
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(buoyGeo, buoyMat)
      const fx = bx - 8.5 - i * 3.3
      const fz = bz + 3.2 + Math.sin(i * 0.9) * 2.0
      m.position.set(fx, 0, fz)
      group.add(m)
      buoys.push({ mesh: m, x: fx, z: fz })
    }

    addDistantHorizonRidge(80, -172, 62, 26, 12.5, 101)

    updaters.push((t, _dt, weather, dusk, reduceFx) => {
      const st = seaState(bx, bz, t, weather, 'training')
      // Deep hull seated solidly into the water (waterline boot-top rides sea surface)
      boat.position.y = st.y - 0.28
      boat.rotation.z = clamp(st.slopeX * 0.34, -0.2, 0.2)
      boat.rotation.x = clamp(-st.slopeZ * 0.3, -0.16, 0.16)
      radarBar.rotation.y = t * (reduceFx ? 0.8 : 2.1)
      winMat.emissiveIntensity = dusk ? 1.35 : 0.28
      mastLamp.visible = dusk || weather === 'fog' || weather === 'storm' || weather === 'typhoon'
      wakeMat.opacity = dusk ? 0.56 : 0.76
      for (const b of buoys) {
        b.mesh.position.y = seaHeight(b.x, b.z, t, weather, 'training') + 0.05
      }
    })
  } else if (zone === 'gulls') {
    // Sunlit rocky shoal skerries + wheeling flock of articulated seabirds
    const skerryL = buildSculptedIsland(
      32,
      19,
      10.5,
      202,
      (u, v, r) => {
        const crag1 = Math.exp(-((u + 0.2) * (u + 0.2) * 3.6 + v * v * 4.5))
        const crag2 = 0.72 * Math.exp(-((u - 0.35) * (u - 0.35) * 4.8 + (v + 0.1) * (v + 0.1) * 5.2))
        return Math.max(crag1, crag2) * smoothstep(1, 0.1, r)
      },
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x9a9380, 0x67665e, 0x4d5d48, 0.2, 0.68, hn, nv, slope, 0x686760),
      34,
      terrainTex,
      foamTex,
      true,
    )
    skerryL.position.set(-48, -0.35, -108)
    group.add(skerryL)

    const skerryR = buildSculptedIsland(
      24,
      15,
      8.0,
      203,
      (u, v, r) => {
        const crag1 = Math.exp(-((u - 0.15) * (u - 0.15) * 3.8 + v * v * 4.6))
        const crag2 = 0.64 * Math.exp(-((u + 0.38) * (u + 0.38) * 5.2 + v * v * 5.4))
        return Math.max(crag1, crag2) * smoothstep(1, 0.1, r)
      },
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x958e7c, 0x64645e, 0x515b4a, 0.22, 0.74, hn, nv, slope, 0x666560),
      30,
      terrainTex,
      foamTex,
      true,
    )
    skerryR.position.set(56, -0.35, -122)
    group.add(skerryR)

    // Animated seabird flock wheeling gracefully above the shoal
    const wingMat = new T.MeshStandardMaterial({
      color: 0xf0f4f7,
      roughness: 0.6,
      side: T.DoubleSide,
    })
    const tipMat = new T.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.6 })
    const bodyGeo = new T.ConeGeometry(0.16, 1.05, 5)
    bodyGeo.rotateX(Math.PI / 2)
    const wingGeo = new T.PlaneGeometry(1.45, 0.42)
    wingGeo.rotateX(-Math.PI / 2)

    type Gull = {
      root: T.Group
      wL: T.Group
      wR: T.Group
      cx: number
      cz: number
      radX: number
      radZ: number
      alt: number
      speed: number
      phase: number
      flapFreq: number
    }
    const gulls: Gull[] = []
    const rng = makeRng(209)
    for (let i = 0; i < 12; i++) {
      const root = new T.Group()
      root.add(new T.Mesh(bodyGeo, wingMat))
      const wL = new T.Group()
      const mL = new T.Mesh(wingGeo, wingMat)
      mL.position.x = -0.72
      wL.add(mL)
      const tipL = new T.Mesh(new T.PlaneGeometry(0.32, 0.34).rotateX(-Math.PI / 2), tipMat)
      tipL.position.x = -1.4
      wL.add(tipL)

      const wR = new T.Group()
      const mR = new T.Mesh(wingGeo, wingMat)
      mR.position.x = 0.72
      wR.add(mR)
      const tipR = new T.Mesh(new T.PlaneGeometry(0.32, 0.34).rotateX(-Math.PI / 2), tipMat)
      tipR.position.x = 1.4
      wR.add(tipR)

      root.add(wL, wR)
      const sc = lerp(0.85, 1.35, rng())
      root.scale.setScalar(sc)
      group.add(root)

      gulls.push({
        root,
        wL,
        wR,
        cx: lerp(-36, 38, rng()),
        cz: lerp(-105, -52, rng()),
        radX: lerp(14, 34, rng()),
        radZ: lerp(10, 22, rng()),
        alt: lerp(7, 22, rng()),
        speed: lerp(0.28, 0.52, rng()) * (rng() > 0.5 ? 1 : -1),
        phase: rng() * TAU,
        flapFreq: lerp(4.2, 6.2, rng()),
      })
    }

    updaters.push((t, _dt, _w, _d, reduceFx) => {
      const stepScale = reduceFx ? 0.45 : 1.0
      for (const b of gulls) {
        const a = b.phase + t * b.speed * stepScale
        const x = b.cx + Math.cos(a) * b.radX
        const z = b.cz + Math.sin(a) * b.radZ
        const dx = -Math.sin(a) * b.radX * b.speed
        const dz = Math.cos(a) * b.radZ * b.speed
        b.root.position.set(x, b.alt + Math.sin(t * 1.1 + b.phase) * 1.4, z)
        b.root.rotation.y = Math.atan2(dx, dz)
        b.root.rotation.z = clamp(-b.speed * 0.65, -0.35, 0.35)
        const glide = Math.sin(t * 0.7 + b.phase) > 0.35 ? 0.16 : 0.58
        const flap = Math.sin(t * b.flapFreq + b.phase * 3) * glide * stepScale
        b.wL.rotation.z = -flap
        b.wR.rotation.z = flap
      }
    })
  } else if (zone === 'strait') {
    // Twin steep striated sea cliffs flanking a narrow misty channel + pulsing beacon
    const cliffHeight = (u: number, v: number, r: number) => {
      const steep = Math.min(1, (1 - r) * 4.4)
      const fold = 0.74 + 0.18 * Math.sin(u * 4.2 - v * 2.8) + 0.08 * Math.cos(u * 7 + v * 5)
      return steep * fold
    }
    const cliffColor = (hn: number, _u: number, _v: number, _r: number, nv: number, slope: number) =>
      blendBiomeColor(0x3a434a, 0x51595d, 0x39523f, 0.22, 0.74, hn, nv, slope, 0x454c51)

    const cliffL = buildSculptedIsland(48, 30, 31, 301, cliffHeight, cliffColor, 34, terrainTex, foamTex, true)
    cliffL.position.set(-72, -0.38, -114)
    cliffL.rotation.y = -0.35
    group.add(cliffL)

    const cliffR = buildSculptedIsland(50, 32, 34, 302, cliffHeight, cliffColor, 34, terrainTex, foamTex, true)
    cliffR.position.set(74, -0.38, -122)
    cliffR.rotation.y = 0.32
    group.add(cliffR)

    // Crimson & cream channel navigation beacon on left cliff point
    const beacon = new T.Group()
    beacon.position.set(-37, 1.8, -88)
    const bMatRed = new T.MeshStandardMaterial({ color: 0xb63d35, roughness: 0.55 })
    const bMatCream = new T.MeshStandardMaterial({ color: 0xe9e4d7, roughness: 0.55 })
    for (let i = 0; i < 4; i++) {
      const band = new T.Mesh(
        new T.CylinderGeometry(lerp(1.2, 0.72, (i + 1) / 4), lerp(1.3, 0.82, i / 4), 2.2, 10),
        i % 2 === 0 ? bMatRed : bMatCream,
      )
      band.position.y = 1.1 + i * 2.2
      beacon.add(band)
    }
    const lampMat = new T.MeshBasicMaterial({ color: 0xffc864 })
    const lamp = new T.Mesh(new T.SphereGeometry(0.62, 10, 8), lampMat)
    lamp.position.y = 9.3
    beacon.add(lamp)
    const haloMat = new T.MeshBasicMaterial({
      color: 0xffb94a,
      transparent: true,
      opacity: 0.35,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    const halo = new T.Mesh(new T.SphereGeometry(2.4, 12, 8), haloMat)
    halo.position.y = 9.3
    beacon.add(halo)
    group.add(beacon)

    // Soft drifting strait mist ribbons
    const mistMat = new T.MeshBasicMaterial({
      color: 0xcfe0e8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: T.DoubleSide,
    })
    const mists: { mesh: T.Mesh; baseX: number; speed: number }[] = []
    for (let i = 0; i < 5; i++) {
      const m = new T.Mesh(new T.PlaneGeometry(58 + i * 12, 9 + i * 1.8), mistMat)
      const mx = lerp(-34, 34, i / 4)
      m.position.set(mx, 4.5 + i * 1.5, -96 - i * 14)
      group.add(m)
      mists.push({ mesh: m, baseX: mx, speed: 0.7 + i * 0.18 })
    }

    updaters.push((t, _dt, weather, dusk, reduceFx) => {
      const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.75), 3)
      haloMat.opacity = pulse * (dusk ? 0.62 : 0.36)
      halo.scale.setScalar(0.85 + pulse * 0.45)
      mistMat.color.setHex(dusk ? 0xd9a896 : weather === 'storm' ? 0x7b8b96 : 0xd0e1e9)
      mistMat.opacity = weather === 'fog' ? 0.34 : 0.2
      const sp = reduceFx ? 0.3 : 1
      for (const m of mists) {
        m.mesh.position.x = m.baseX + Math.sin(t * 0.18 * m.speed * sp) * 14
      }
    })
  } else if (zone === 'volcano') {
    // Commanding dark basalt volcanic caldera + flanking islets + rising steam plume
    const volcano = buildSculptedIsland(
      58,
      48,
      42,
      401,
      (u, v, r) => {
        const fold = 1 + 0.1 * Math.sin(u * 8 + v * 6) * Math.cos(v * 7 - u * 5)
        const cone = r < 0.22 ? 0.62 + r * 1.7 : Math.pow((1 - r) / 0.78, 1.52)
        return cone * fold
      },
      (hn, _u, _v, r, nv, slope) => {
        const base = blendBiomeColor(0x2f2d2c, 0x454f3b, 0x463d39, 0.16, 0.56, hn, nv, slope, 0x3e3a38)
        if (r < 0.2) base.lerp(new T.Color(0x4b2e24), smoothstep(0.2, 0.08, r))
        return base
      },
      36,
      terrainTex,
      foamTex,
      true,
    )
    volcano.position.set(-34, -0.38, -146)
    group.add(volcano)

    // Flanking volcanic islets
    const isletR = buildSculptedIsland(
      26,
      20,
      14,
      402,
      (u, v, r) => Math.pow(1 - r, 1.4) * (0.85 + 0.15 * Math.sin(u * 5 + v * 4)),
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x312f2e, 0x49523d, 0x544a42, 0.22, 0.65, hn, nv, slope, 0x413e3c),
      28,
      terrainTex,
      foamTex,
      true,
    )
    isletR.position.set(52, -0.35, -128)
    group.add(isletR)

    // Subtle warm caldera glow above crater
    const emberMat = new T.MeshBasicMaterial({
      color: 0xff6e32,
      transparent: true,
      opacity: 0.22,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    const ember = new T.Mesh(new T.SphereGeometry(9.5, 12, 8), emberMat)
    ember.scale.set(1.2, 0.55, 1.2)
    ember.position.set(-34, 41.5, -142)
    group.add(ember)

    // Rising translucent volcanic steam puffs drifting downwind
    const puffGeo = new T.IcosahedronGeometry(4.2, 1)
    const puffs: { mesh: T.Mesh; mat: T.MeshBasicMaterial; phase: number }[] = []
    for (let i = 0; i < 8; i++) {
      const mat = new T.MeshBasicMaterial({
        color: 0xcfd6db,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
      const mesh = new T.Mesh(puffGeo, mat)
      group.add(mesh)
      puffs.push({ mesh, mat, phase: i / 8 })
    }

    updaters.push((t, _dt, weather, dusk, reduceFx) => {
      emberMat.opacity = (dusk ? 0.42 : 0.14) * (0.85 + 0.15 * Math.sin(t * 2.4))
      const rate = reduceFx ? 0.025 : 0.065
      for (const p of puffs) {
        const age = (p.phase + t * rate) % 1
        p.mesh.position.set(
          -34 - age * 28 + Math.sin(age * 5 + t * 0.4) * 2.2,
          41 + age * 26,
          -142 + age * 10,
        )
        const sc = 0.65 + age * 2.1
        p.mesh.scale.set(sc * 1.35, sc * 0.85, sc)
        p.mat.color.setHex(dusk ? 0xd9a28c : weather === 'storm' ? 0x6f7b85 : 0xd5dce0)
        p.mat.opacity = Math.sin(age * Math.PI) * 0.26
      }
    })
  } else if (zone === 'cape') {
    // Ragged multi-spurred coastal headland (Sunrise Island) with weathered cliff exposures
    const cape = buildSculptedIsland(
      78,
      42,
      21.5,
      501,
      (u, v, r) => {
        const p1 = Math.exp(-((u + 0.18) * (u + 0.18) * 3.4 + (v + 0.06) * (v + 0.06) * 5.0))
        const p2 = 0.72 * Math.exp(-((u - 0.34) * (u - 0.34) * 3.8 + (v - 0.04) * (v - 0.04) * 5.2))
        const headland = 0.42 * Math.exp(-((u + 0.58) * (u + 0.58) * 5.2 + (v - 0.16) * (v - 0.16) * 5.4))
        const eastSpur = 0.34 * Math.exp(-((u - 0.68) * (u - 0.68) * 5.8 + (v + 0.12) * (v + 0.12) * 5.6))
        const saddle = 0.16 * Math.pow(1 - r, 1.2)
        return Math.max(saddle, (p1 + p2 * 0.76 + headland + eastSpur) * smoothstep(1, 0.12, r))
      },
      (hn, _u, v, _r, nv, slope) => {
        const col = blendBiomeColor(0x757266, 0x547350, 0x5e6b56, 0.18, 0.66, hn, nv, slope, 0x787268)
        // Subtle rocky beach cove only on gentle front-facing low shore
        const beachMask = smoothstep(0.11, 0.02, hn) * smoothstep(0.18, 0.52, v) * smoothstep(0.28, 0.08, slope)
        col.lerp(new T.Color(0xc5b796), beachMask * 0.55)
        return col
      },
      40,
      terrainTex,
      foamTex,
      true,
    )
    cape.position.set(44, -0.35, -162)
    group.add(cape)

    // Restrained low horizon warmth (zero oversized blown-out solar blob)
    const glowTex = createSoftGlowTexture()
    extraTextures.push(glowTex)
    const glowMat = new T.MeshBasicMaterial({
      map: glowTex,
      color: 0xffc78a,
      transparent: true,
      opacity: 0.13,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    const glow = new T.Mesh(new T.PlaneGeometry(76, 42), glowMat)
    glow.position.set(-28, 10, -230)
    group.add(glow)

    updaters.push((_t, _dt, weather, dusk) => {
      const clearMul = weather === 'storm' || weather === 'typhoon' ? 0.12 : weather === 'fog' ? 0.35 : 1
      glowMat.color.setHex(dusk ? 0xff9b62 : 0xffdeb2)
      glowMat.opacity = (dusk ? 0.10 : 0.14) * clearMul
    })
  } else if (zone === 'reef') {
    // White-sand coral cay + sculpted craggy Turtle Rock (거북바위) + coastal palms
    const cay = buildSculptedIsland(
      36,
      24,
      5.0,
      601,
      (_u, _v, r) => Math.pow(1 - r, 1.35),
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0xdfd5b9, 0xcdc4a6, 0x4f7647, 0.35, 0.62, hn, nv, slope, 0x7a7568),
      32,
      terrainTex,
      foamTex,
      true,
    )
    cay.position.set(-34, -0.3, -108)
    group.add(cay)

    // Sculpted weathered Turtle Rock (거북바위) shell & head promontory
    const turtleShell = buildSculptedIsland(
      9.6,
      7.4,
      7.8,
      605,
      (u, v, r) => {
        const dome = Math.pow(Math.max(0, 1 - r * r), 0.62)
        const ridge = 1 + 0.08 * Math.sin(u * 6.5) * Math.cos(v * 6.5)
        return dome * ridge
      },
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x6e6a60, 0x7b7569, 0x5c6851, 0.3, 0.78, hn, nv, slope, 0x6b675e),
      24,
      terrainTex,
      undefined,
      false,
    )
    turtleShell.position.set(-34, 1.8, -108)
    group.add(turtleShell)

    const headGeo = new T.DodecahedronGeometry(2.6, 1)
    const hp = headGeo.attributes.position as T.BufferAttribute
    for (let i = 0; i < hp.count; i++) {
      const vx = hp.getX(i), vy = hp.getY(i), vz = hp.getZ(i)
      const jitter = 0.9 + 0.16 * terrainNoise2(vx * 0.7, vz * 0.7)
      hp.setXYZ(i, vx * 1.32 * jitter, vy * 0.78 * jitter, vz * 0.88 * jitter)
    }
    headGeo.computeVertexNormals()
    const head = new T.Mesh(headGeo, new T.MeshStandardMaterial({ color: 0x6f6b61, roughness: 0.92 }))
    head.position.set(-24.2, 3.4, -106.5)
    group.add(head)

    // Secondary low white-sand reef cay to the right
    const cayR = buildSculptedIsland(
      26,
      16,
      3.8,
      602,
      (_u, _v, r) => Math.pow(1 - r, 1.4),
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0xdfd5b9, 0xcec6a8, 0x557d4a, 0.42, 0.7, hn, nv, slope, 0x7a7568),
      26,
      terrainTex,
      foamTex,
      true,
    )
    cayR.position.set(52, -0.3, -126)
    group.add(cayR)

    const palms: T.Object3D[] = []
    for (const [px, py, pz, h, bow, rot, sd] of [
      [-42, 2.0, -104, 7.6, 2.1, 0.4, 611],
      [-28, 1.8, -113, 6.4, 1.5, -1.4, 612],
      [47, 1.6, -124, 7.2, 2.2, 2.3, 613],
      [56, 1.4, -128, 5.9, 1.6, -0.7, 614],
    ] as const) {
      const p = buildPalmTree(h, bow, sd)
      p.position.set(px, py, pz)
      p.rotation.y = rot
      group.add(p)
      palms.push(p)
    }

    updaters.push((t, _dt, weather, _d, reduceFx) => {
      const sway = (weather === 'typhoon' ? 0.16 : weather === 'storm' ? 0.1 : 0.045) * (reduceFx ? 0.35 : 1)
      palms.forEach((p, i) => {
        p.rotation.z = Math.sin(t * 1.4 + i * 1.3) * sway
      })
    })
  } else if (zone === 'palms') {
    // Sweeping golden sandy bay beach & lush palm grove headland
    const beach = buildSculptedIsland(
      68,
      38,
      14.0,
      701,
      (u, v, r) => {
        const ridge = Math.pow(1 - r, 1.12) * (0.38 + 0.62 * smoothstep(-0.25, 0.75, u))
        const cove = 1 - 0.35 * Math.exp(-Math.pow((u + 0.3) * 2.2, 2)) * smoothstep(0, 0.6, v)
        return ridge * cove
      },
      (hn, _u, v, _r, nv, slope) => {
        const col = blendBiomeColor(0xdcc9a0, 0x4b7445, 0x385e39, 0.24, 0.68, hn, nv, slope, 0x6c685c)
        const sandShore = smoothstep(0.28, 0.05, hn) * smoothstep(0.14, 0.48, v) * smoothstep(0.32, 0.1, slope)
        col.lerp(new T.Color(0xdfd0aa), sandShore * 0.72)
        return col
      },
      36,
      terrainTex,
      foamTex,
      true,
    )
    beach.position.set(44, -0.32, -116)
    group.add(beach)

    addDistantHorizonRidge(-74, -162, 54, 24, 12.5, 702)

    // Organic irregular palm clusters along the beach curve
    const palmSpecs: readonly [number, number, number, number, number, number, number][] = [
      [11, 1.5, -100, 7.2, 2.3, -2.5, 711],
      [17, 1.9, -104, 8.9, 1.9, -0.8, 712],
      [21, 1.8, -102, 6.2, 2.5, 0.6, 713],
      [31, 2.6, -108, 9.6, 2.1, -1.6, 714],
      [36, 3.1, -111, 7.8, 1.6, 1.2, 715],
      [40, 2.8, -107, 6.7, 2.4, -0.3, 716],
      [51, 3.4, -113, 9.2, 2.0, 2.1, 717],
      [56, 3.0, -110, 7.1, 2.6, -1.9, 718],
      [64, 2.5, -116, 8.4, 1.8, 0.4, 719],
    ]
    const palms: T.Object3D[] = []
    for (const [px, py, pz, h, bow, rot, sd] of palmSpecs) {
      const p = buildPalmTree(h, bow, sd)
      p.position.set(px, py, pz)
      p.rotation.y = rot
      group.add(p)
      palms.push(p)
    }

    updaters.push((t, _dt, weather, _d, reduceFx) => {
      const sway = (weather === 'typhoon' ? 0.18 : weather === 'storm' ? 0.11 : 0.05) * (reduceFx ? 0.35 : 1)
      palms.forEach((p, i) => {
        p.rotation.z = Math.sin(t * 1.5 + i * 0.9) * sway
      })
    })
  } else {
    // 'light': Rugged headland with classic red-and-white lighthouse & sweeping lantern beam
    const headland = buildSculptedIsland(
      42,
      28,
      14.2,
      801,
      (u, v, r) => Math.pow(1 - r, 0.92) * (0.76 + 0.24 * Math.cos(u * 3.5 + v * 2.5)),
      (hn, _u, _v, _r, nv, slope) =>
        blendBiomeColor(0x63615b, 0x4f5e4b, 0x3f543e, 0.24, 0.65, hn, nv, slope, 0x5d5c57),
      34,
      terrainTex,
      foamTex,
      true,
    )
    headland.position.set(-40, -0.35, -108)
    group.add(headland)

    const lh = new T.Group()
    lh.position.set(-38, 10.5, -104)
    const whiteMat = new T.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.55 })
    const redMat = new T.MeshStandardMaterial({ color: 0xb93c34, roughness: 0.55 })
    const capMat = new T.MeshStandardMaterial({ color: 0x2f3b46, roughness: 0.45 })

    for (let i = 0; i < 5; i++) {
      const rBot = lerp(2.2, 1.32, i / 5)
      const rTop = lerp(2.2, 1.32, (i + 1) / 5)
      const band = new T.Mesh(
        new T.CylinderGeometry(rTop, rBot, 2.5, 14),
        i % 2 === 0 ? whiteMat : redMat,
      )
      band.position.y = 1.25 + i * 2.5
      lh.add(band)
    }

    const gallery = new T.Mesh(new T.CylinderGeometry(1.78, 1.65, 0.55, 14), capMat)
    gallery.position.y = 12.75
    lh.add(gallery)

    const lanternMat = new T.MeshBasicMaterial({ color: 0xfff0be })
    const lantern = new T.Mesh(new T.CylinderGeometry(1.15, 1.15, 1.9, 12), lanternMat)
    lantern.position.y = 13.9
    lh.add(lantern)

    const dome = new T.Mesh(new T.ConeGeometry(1.38, 1.35, 12), capMat)
    dome.position.y = 15.5
    lh.add(dome)

    // Sweeping translucent volumetric lighthouse beam
    const beamPivot = new T.Group()
    beamPivot.position.y = 14.0
    const beamGeo = new T.ConeGeometry(7.2, 58, 14, 1, true)
    beamGeo.translate(0, -29, 0)
    beamGeo.rotateX(Math.PI / 2)
    const beamMat = new T.MeshBasicMaterial({
      color: 0xffe8a6,
      transparent: true,
      opacity: 0.14,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
    })
    const beamA = new T.Mesh(beamGeo, beamMat)
    const beamB = new T.Mesh(beamGeo, beamMat)
    beamB.rotation.y = Math.PI
    beamPivot.add(beamA, beamB)
    lh.add(beamPivot)

    const haloMat = new T.MeshBasicMaterial({
      color: 0xffe394,
      transparent: true,
      opacity: 0.34,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    const halo = new T.Mesh(new T.SphereGeometry(3.4, 12, 8), haloMat)
    halo.position.y = 14.0
    lh.add(halo)

    group.add(lh)
    addDistantHorizonRidge(74, -152, 46, 26, 16, 802)

    updaters.push((t, _dt, weather, dusk, reduceFx) => {
      beamPivot.rotation.y = t * (reduceFx ? 0.22 : 0.48)
      const glow =
        dusk
          ? 0.28
          : weather === 'fog'
            ? 0.22
            : weather === 'storm' || weather === 'typhoon'
              ? 0.24
              : 0.1
      beamMat.opacity = glow
      haloMat.opacity = glow * 1.9
    })
  }

  return {
    group,
    update(t, dt, weather, dusk, reduceFx) {
      for (let i = 0; i < updaters.length; i++) {
        updaters[i](t, dt, weather, dusk, reduceFx)
      }
    },
    dispose() {
      for (const tex of extraTextures) tex.dispose()
    },
  }
}

// Detailed first-person bending fishing rod, ceramic line guides & spinning reel
type RodHandle = {
  group: T.Group
  tipWorld: T.Vector3
  guideWorld: T.Vector3[]
  reelWorld: T.Vector3
  update: (
    basePos: T.Vector3,
    yaw: number,
    pitch: number,
    bendX: number,
    bendY: number,
    reelSpin: number,
  ) => void
  dispose: () => void
}

function createFishingRod(): RodHandle {
  const group = new T.Group()
  const ROD_LEN = 2.85
  const SEGS = 18
  const RADIAL = 8

  // Smooth tapered carbon-graphite blank (rebuilt dynamically along bent spline)
  const vertCount = (SEGS + 1) * (RADIAL + 1)
  const posArr = new Float32Array(vertCount * 3)
  const colArr = new Float32Array(vertCount * 3)
  const indices: number[] = []
  const cBlank = new T.Color(0x1f2b36)
  const cGrip = new T.Color(0x2d2a27)
  const cTrim = new T.Color(0xb8964c)
  const cTip = new T.Color(0xd5533a)
  const tmpC = new T.Color()

  for (let i = 0; i <= SEGS; i++) {
    const s = i / SEGS
    if (s < 0.14) tmpC.copy(cGrip)
    else if (s < 0.18) tmpC.copy(cTrim)
    else if (s > 0.91) tmpC.copy(cTip)
    else tmpC.copy(cBlank).lerp(new T.Color(0x304558), s * 0.45)

    for (let j = 0; j <= RADIAL; j++) {
      const idx = (i * (RADIAL + 1) + j) * 3
      colArr[idx] = tmpC.r
      colArr[idx + 1] = tmpC.g
      colArr[idx + 2] = tmpC.b
    }
  }
  const stride = RADIAL + 1
  for (let i = 0; i < SEGS; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = i * stride + j
      const b = (i + 1) * stride + j
      const c = (i + 1) * stride + (j + 1)
      const d = i * stride + (j + 1)
      indices.push(a, d, b, b, d, c)
    }
  }

  const blankGeo = new T.BufferGeometry()
  const posAttr = new T.BufferAttribute(posArr, 3)
  posAttr.setUsage(T.DynamicDrawUsage)
  blankGeo.setAttribute('position', posAttr)
  blankGeo.setAttribute('color', new T.BufferAttribute(colArr, 3))
  blankGeo.setIndex(indices)

  const blankMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.42,
  })
  const blankMesh = new T.Mesh(blankGeo, blankMat)
  blankMesh.frustumCulled = false
  group.add(blankMesh)

  // 7 ceramic line guides attached dynamically along the bent rod blank
  const guideFracs = [0.27, 0.41, 0.54, 0.66, 0.77, 0.88, 1.0]
  const guideFrameMat = new T.MeshStandardMaterial({
    color: 0x3b4855,
    roughness: 0.32,
    metalness: 0.75,
  })
  const guideRingMat = new T.MeshStandardMaterial({
    color: 0x151c22,
    roughness: 0.18,
    metalness: 0.6,
  })
  const guides: T.Group[] = []
  const guideWorld: T.Vector3[] = []

  for (let i = 0; i < guideFracs.length; i++) {
    const f = guideFracs[i]
    const g = new T.Group()
    const ringR = lerp(0.028, 0.011, f)
    const drop = lerp(0.056, 0.018, f)
    const ring = new T.Mesh(new T.TorusGeometry(ringR, 0.0042, 6, 12), guideRingMat)
    ring.position.y = -drop
    g.add(ring)
    const leg = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0032, drop, 5), guideFrameMat)
    leg.position.set(0, -drop * 0.5, 0.01)
    leg.rotation.x = 0.25
    g.add(leg)
    group.add(g)
    guides.push(g)
    guideWorld.push(new T.Vector3())
  }

  // Spinning reel mounted under the grip
  const reelGroup = new T.Group()
  const reelBodyMat = new T.MeshStandardMaterial({
    color: 0x2a3948,
    roughness: 0.3,
    metalness: 0.72,
  })
  const reelSpoolMat = new T.MeshStandardMaterial({
    color: 0xc2ccd4,
    roughness: 0.24,
    metalness: 0.82,
  })
  const lineSpoolMat = new T.MeshStandardMaterial({
    color: 0x8bbad1,
    roughness: 0.35,
    metalness: 0.25,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xc8a75a,
    roughness: 0.28,
    metalness: 0.78,
  })

  const stem = new T.Mesh(new T.BoxGeometry(0.02, 0.1, 0.045), reelBodyMat)
  stem.position.set(0, -0.055, 0)
  reelGroup.add(stem)

  const body = new T.Mesh(new T.SphereGeometry(0.056, 10, 8), reelBodyMat)
  body.scale.set(0.75, 0.9, 1.2)
  body.position.set(0, -0.115, 0.01)
  reelGroup.add(body)

  const spool = new T.Mesh(new T.CylinderGeometry(0.044, 0.046, 0.075, 14), lineSpoolMat)
  spool.rotation.x = Math.PI / 2
  spool.position.set(0, -0.105, -0.068)
  reelGroup.add(spool)

  const spoolLip = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.012, 14), reelSpoolMat)
  spoolLip.rotation.x = Math.PI / 2
  spoolLip.position.set(0, -0.105, -0.105)
  reelGroup.add(spoolLip)

  const bail = new T.Mesh(new T.TorusGeometry(0.054, 0.0045, 6, 14, Math.PI * 1.15), reelSpoolMat)
  bail.position.set(0, -0.105, -0.065)
  bail.rotation.z = -0.35
  reelGroup.add(bail)

  // Rotating crank arm + brass knob
  const crankPivot = new T.Group()
  crankPivot.position.set(-0.045, -0.115, 0.01)
  const crankArm = new T.Mesh(new T.BoxGeometry(0.012, 0.088, 0.014), reelSpoolMat)
  crankArm.position.set(-0.008, 0.04, 0)
  crankPivot.add(crankArm)
  const crankKnob = new T.Mesh(new T.CylinderGeometry(0.013, 0.011, 0.036, 8), brassMat)
  crankKnob.rotation.z = Math.PI / 2
  crankKnob.position.set(-0.026, 0.082, 0)
  crankPivot.add(crankKnob)
  reelGroup.add(crankPivot)
  group.add(reelGroup)

  const tipWorld = new T.Vector3()
  const reelWorld = new T.Vector3()
  const spinePts = Array.from({ length: SEGS + 1 }, () => new T.Vector3())
  const tVec = new T.Vector3()
  const nVec = new T.Vector3()
  const bVec = new T.Vector3()
  const upRef = new T.Vector3(0, 1, 0)
  const qBase = new T.Quaternion()
  const eBase = new T.Euler(0, 0, 0, 'YXZ')
  const tmpP = new T.Vector3()

  function evalSpine(s: number, bendX: number, bendY: number, out: T.Vector3) {
    // Progressive cantilever bend (handle stiff, upper blank + tip flex gracefully)
    const flex = s < 0.16 ? 0 : Math.pow((s - 0.16) / 0.84, 2.25)
    const dropY = bendY * (0.28 * s * s + 0.72 * flex)
    const pullX = bendX * (0.24 * s * s + 0.76 * flex)
    // Shorten forward reach slightly as the rod bends deeply so arc length stays natural
    const bendMag = Math.hypot(dropY, pullX)
    const zReach = -s * ROD_LEN + Math.min(0.42 * s, bendMag * bendMag * 0.24)
    out.set(pullX, -dropY, zReach)
  }

  function update(
    basePos: T.Vector3,
    yaw: number,
    pitch: number,
    bendX: number,
    bendY: number,
    reelSpin: number,
  ) {
    group.position.copy(basePos)
    eBase.set(pitch, yaw, 0, 'YXZ')
    qBase.setFromEuler(eBase)
    group.quaternion.copy(qBase)

    for (let i = 0; i <= SEGS; i++) {
      evalSpine(i / SEGS, bendX, bendY, spinePts[i])
    }

    for (let i = 0; i <= SEGS; i++) {
      const s = i / SEGS
      const p = spinePts[i]
      if (i === 0) tVec.subVectors(spinePts[1], spinePts[0]).normalize()
      else if (i === SEGS) tVec.subVectors(spinePts[SEGS], spinePts[SEGS - 1]).normalize()
      else tVec.subVectors(spinePts[i + 1], spinePts[i - 1]).normalize()

      bVec.crossVectors(upRef, tVec).normalize()
      if (bVec.lengthSq() < 1e-4) bVec.set(1, 0, 0)
      nVec.crossVectors(tVec, bVec).normalize()

      const r =
        s < 0.14
          ? 0.025
          : s < 0.18
            ? 0.022
            : lerp(0.0175, 0.0046, Math.pow((s - 0.18) / 0.82, 0.75))

      for (let j = 0; j <= RADIAL; j++) {
        const ang = (j / RADIAL) * TAU
        const ca = Math.cos(ang) * r
        const sa = Math.sin(ang) * r
        const idx = (i * stride + j) * 3
        posArr[idx] = p.x + bVec.x * ca + nVec.x * sa
        posArr[idx + 1] = p.y + bVec.y * ca + nVec.y * sa
        posArr[idx + 2] = p.z + bVec.z * ca + nVec.z * sa
      }
    }
    posAttr.needsUpdate = true
    blankGeo.computeVertexNormals()

    // Position guides & reel strictly along live spline
    group.updateMatrixWorld(true)
    const mW = group.matrixWorld

    evalSpine(0.14, bendX, bendY, tmpP)
    reelGroup.position.copy(tmpP)
    crankPivot.rotation.x = reelSpin
    reelWorld.set(tmpP.x, tmpP.y - 0.11, tmpP.z - 0.09).applyMatrix4(mW)

    for (let i = 0; i < guideFracs.length; i++) {
      const f = guideFracs[i]
      const g = guides[i]
      evalSpine(f, bendX, bendY, tmpP)
      g.position.copy(tmpP)
      const fNext = Math.min(1, f + 0.02)
      const fPrev = Math.max(0, f - 0.02)
      evalSpine(fPrev, bendX, bendY, nVec)
      evalSpine(fNext, bendX, bendY, tVec)
      tVec.sub(nVec).normalize()
      g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), tVec)

      const drop = lerp(0.056, 0.018, f)
      guideWorld[i].set(0, -drop, 0).applyQuaternion(g.quaternion).add(tmpP).applyMatrix4(mW)
    }

    tipWorld.copy(guideWorld[guideWorld.length - 1])
  }

  function dispose() {
    blankGeo.dispose()
    blankMat.dispose()
    guideFrameMat.dispose()
    guideRingMat.dispose()
    reelBodyMat.dispose()
    reelSpoolMat.dispose()
    lineSpoolMat.dispose()
    brassMat.dispose()
    group.traverse((o) => {
      if (o instanceof T.Mesh && o.geometry !== blankGeo) o.geometry.dispose()
    })
  }

  return { group, tipWorld, guideWorld, reelWorld, update, dispose }
}

// High-contrast maritime wooden-lacquer bobber float (crisp legibility on phones & dusk water)
function createBobber(isCompact: boolean): {
  group: T.Group
  haloRing: T.Mesh
  eyeLocalY: number
  dispose: () => void
} {
  const group = new T.Group()
  const redMat = new T.MeshStandardMaterial({
    color: 0xe3422b,
    emissive: 0x5a140c,
    emissiveIntensity: 0.24,
    roughness: 0.22,
    metalness: 0.08,
  })
  const creamMat = new T.MeshStandardMaterial({
    color: 0xf6f3e8,
    emissive: 0x36342c,
    emissiveIntensity: 0.16,
    roughness: 0.26,
    metalness: 0.05,
  })
  const navyMat = new T.MeshStandardMaterial({
    color: 0x162738,
    roughness: 0.34,
    metalness: 0.16,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xcbb069,
    roughness: 0.28,
    metalness: 0.8,
  })

  // High-visibility sight antenna with bright ivory tip cap
  const antenna = new T.Mesh(new T.CylinderGeometry(0.036, 0.044, 0.28, 10), redMat)
  antenna.position.y = 0.24
  group.add(antenna)

  const tipCap = new T.Mesh(new T.CylinderGeometry(0.034, 0.037, 0.065, 10), creamMat)
  tipCap.position.y = 0.37
  group.add(tipCap)

  // Crisp navy-bordered ivory sight collar band
  const bandTop = new T.Mesh(new T.CylinderGeometry(0.072, 0.082, 0.026, 12), navyMat)
  bandTop.position.y = 0.145
  group.add(bandTop)

  const band = new T.Mesh(new T.CylinderGeometry(0.082, 0.104, 0.095, 12), creamMat)
  band.position.y = 0.09
  group.add(band)

  const bandBot = new T.Mesh(new T.CylinderGeometry(0.105, 0.116, 0.024, 12), navyMat)
  bandBot.position.y = 0.035
  group.add(bandBot)

  // Vermilion upper dome
  const topDome = new T.Mesh(new T.SphereGeometry(0.125, 14, 10, 0, TAU, 0, Math.PI * 0.56), redMat)
  topDome.scale.set(1, 1.15, 1)
  topDome.position.y = 0.005
  group.add(topDome)

  // Weighted navy lower teardrop bulb
  const botBulb = new T.Mesh(new T.SphereGeometry(0.122, 14, 10, 0, TAU, Math.PI * 0.48, Math.PI * 0.52), navyMat)
  botBulb.scale.set(1, 1.38, 1)
  botBulb.position.y = 0.005
  group.add(botBulb)

  // Brass top eye where line attaches accurately
  const eyeLocalY = 0.42
  const eye = new T.Mesh(new T.TorusGeometry(0.024, 0.0065, 6, 10), brassMat)
  eye.position.y = eyeLocalY
  group.add(eye)

  // Delicate subtle waterline collar ring (helps locate bobber cleanly on phone screens)
  const haloMat = new T.MeshBasicMaterial({
    color: 0xe6f4fa,
    transparent: true,
    opacity: 0.34,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const haloRing = new T.Mesh(new T.RingGeometry(0.145, 0.23, 20).rotateX(-Math.PI / 2), haloMat)
  haloRing.position.y = 0.015
  haloRing.renderOrder = 2
  group.add(haloRing)

  group.scale.setScalar(isCompact ? 1.78 : 1.52)

  function dispose() {
    group.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
    redMat.dispose()
    creamMat.dispose()
    navyMat.dispose()
    brassMat.dispose()
    haloMat.dispose()
  }

  return { group, haloRing, eyeLocalY, dispose }
}

// Camera-facing thin fishing line ribbon (consistent crisp visibility across DPRs)
function createFishingLine(segments = 28) {
  const verts = (segments + 1) * 2
  const posArr = new Float32Array(verts * 3)
  const indices: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    indices.push(a, b, c, b, d, c)
  }
  const geo = new T.BufferGeometry()
  const posAttr = new T.BufferAttribute(posArr, 3)
  posAttr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', posAttr)
  geo.setIndex(indices)

  const mat = new T.MeshBasicMaterial({
    color: 0xeaf4fa,
    transparent: true,
    opacity: 0.78,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 4

  const dir = new T.Vector3()
  const toCam = new T.Vector3()
  const side = new T.Vector3()
  const pts: T.Vector3[] = Array.from({ length: segments + 1 }, () => new T.Vector3())

  function updatePoints(count: number, camPos: T.Vector3, opacity: number) {
    mat.opacity = opacity
    const n = Math.min(count, segments + 1)
    for (let i = 0; i <= segments; i++) {
      const p = pts[Math.min(i, n - 1)]
      const pPrev = pts[Math.max(0, Math.min(i - 1, n - 2))]
      const pNext = pts[Math.min(n - 1, Math.max(1, i + 1))]
      dir.subVectors(pNext, pPrev)
      if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0)
      else dir.normalize()
      toCam.subVectors(camPos, p)
      const dist = toCam.length()
      if (dist > 1e-4) toCam.divideScalar(dist)
      else toCam.set(0, 0, 1)
      side.crossVectors(dir, toCam)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      else side.normalize()

      const halfW = clamp(dist * 0.00145, 0.0032, 0.022)
      const idx = i * 6
      posArr[idx] = p.x - side.x * halfW
      posArr[idx + 1] = p.y - side.y * halfW
      posArr[idx + 2] = p.z - side.z * halfW
      posArr[idx + 3] = p.x + side.x * halfW
      posArr[idx + 4] = p.y + side.y * halfW
      posArr[idx + 5] = p.z + side.z * halfW
    }
    posAttr.needsUpdate = true
  }

  function dispose() {
    geo.dispose()
    mat.dispose()
  }

  return { mesh, pts, segments, updatePoints, dispose }
}

// Lightweight pooled splash droplet particles (zero per-frame allocations)
function createSplashPool(maxCount: number) {
  const geo = new T.IcosahedronGeometry(0.08, 0)
  const mat = new T.MeshStandardMaterial({
    color: 0xeaf6fb,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
  })
  const mesh = new T.InstancedMesh(geo, mat, maxCount)
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  type Drop = {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    age: number
    life: number
    size: number
  }
  const drops: Drop[] = Array.from({ length: maxCount }, () => ({
    x: 0,
    y: -99,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 1,
    life: 1,
    size: 0,
  }))
  let cursor = 0
  const rng = makeRng(9091)
  const dummy = new T.Object3D()

  function emit(x: number, y: number, z: number, count: number, spread: number, lift: number) {
    for (let i = 0; i < count; i++) {
      const d = drops[cursor]
      cursor = (cursor + 1) % maxCount
      const ang = rng() * TAU
      const spd = spread * lerp(0.35, 1.0, rng())
      d.x = x + Math.cos(ang) * 0.12
      d.y = y + 0.05
      d.z = z + Math.sin(ang) * 0.12
      d.vx = Math.cos(ang) * spd
      d.vy = lift * lerp(0.55, 1.15, rng())
      d.vz = Math.sin(ang) * spd
      d.age = 0
      d.life = lerp(0.38, 0.72, rng())
      d.size = lerp(0.55, 1.45, rng())
    }
  }

  function update(dt: number, dusk: boolean) {
    mat.color.setHex(dusk ? 0xf6c7ac : 0xecf7fc)
    for (let i = 0; i < maxCount; i++) {
      const d = drops[i]
      if (d.age >= d.life) {
        dummy.position.set(0, -100, 0)
        dummy.scale.setScalar(0.0001)
      } else {
        d.age += dt
        d.vy -= 11.5 * dt
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.z += d.vz * dt
        const f = clamp(1 - d.age / d.life, 0, 1)
        dummy.position.set(d.x, d.y, d.z)
        dummy.scale.setScalar(d.size * f)
      }
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  function dispose() {
    geo.dispose()
    mat.dispose()
  }

  return { mesh, emit, update, dispose }
}

// Subtle wind-driven rain streaks for storm / typhoon (disabled when reduceFx)
function createRainCurtain(count: number) {
  const posArr = new Float32Array(count * 6)
  const rng = makeRng(4411)
  const seeds = Array.from({ length: count }, () => ({
    x: lerp(-12, 12, rng()),
    y: lerp(0, 10, rng()),
    z: lerp(-18, -2.5, rng()),
    spd: lerp(15, 22, rng()),
    len: lerp(0.38, 0.68, rng()),
  }))
  const geo = new T.BufferGeometry()
  const attr = new T.BufferAttribute(posArr, 3)
  attr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', attr)
  const mat = new T.LineBasicMaterial({
    color: 0xc2d4e2,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  })
  const lines = new T.LineSegments(geo, mat)
  lines.frustumCulled = false
  lines.visible = false

  function update(dt: number, active: boolean, typhoon: boolean) {
    lines.visible = active
    if (!active) return
    const windX = typhoon ? -5.8 : -3.2
    mat.opacity = typhoon ? 0.42 : 0.28
    for (let i = 0; i < count; i++) {
      const s = seeds[i]
      s.y -= s.spd * dt
      s.x += windX * dt
      if (s.y < -0.5) {
        s.y += 10.5
        s.x = lerp(-12, 14, ((i * 73) % 100) / 100)
      }
      const idx = i * 6
      posArr[idx] = s.x
      posArr[idx + 1] = s.y
      posArr[idx + 2] = s.z
      posArr[idx + 3] = s.x - windX * 0.032 * s.len
      posArr[idx + 4] = s.y + s.len
      posArr[idx + 5] = s.z
    }
    attr.needsUpdate = true
  }

  function dispose() {
    geo.dispose()
    mat.dispose()
  }

  return { lines, update, dispose }
}

export function createFishingScene(
  canvas: HTMLCanvasElement,
  options: SceneOptions,
): { draw: (frame: FishFrame, dt: number) => void; dispose: () => void } {
  const { zone, weather, dusk, reduceFx } = options
  const isCompact =
    typeof window !== 'undefined' &&
    (Math.min(window.innerWidth || 1024, window.innerHeight || 768) < 760 ||
      (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0))

  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !isCompact && !reduceFx,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.outputColorSpace = T.SRGBColorSpace

  const maxDpr = reduceFx ? 1.25 : isCompact ? 1.5 : 2
  const getDpr = () =>
    Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, maxDpr)
  renderer.setPixelRatio(getDpr())

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, 16 / 9, 0.15, 760)
  camera.position.set(0, 3.18, 0)

  const isFog = weather === 'fog' ? 1 : 0
  const isTyphoon = weather === 'typhoon' ? 1 : 0
  const isStorm = weather === 'storm' || isTyphoon ? 1 : 0
  const zonePal = ZONE_PALETTE[zone]
  const prof = WAVE_PROFILES[weather]

  // Sun direction ahead-right over the ocean for natural sea glints
  const sunDir =
    zone === 'cape'
      ? new T.Vector3(-0.18, dusk ? 0.13 : 0.19, -0.96).normalize()
      : new T.Vector3(0.42, dusk ? 0.15 : 0.27, -0.87).normalize()

  const ringSlots = [
    new T.Vector4(0, -18, 9, 0),
    new T.Vector4(0, -18, 9, 0),
    new T.Vector4(0, -18, 9, 0),
    new T.Vector4(0, -18, 9, 0),
  ]
  let ringCursor = 0
  function triggerRing(x: number, z: number, strength = 1) {
    ringSlots[ringCursor].set(x, z, 0.001, strength)
    ringCursor = (ringCursor + 1) % ringSlots.length
  }

  const churnVec = new T.Vector4(0, -18, 0, 1.4)

  const oceanUniforms = {
    t: { value: 0 },
    dusk: { value: dusk ? 1 : 0 },
    cloudCover: { value: isStorm ? 1.0 : isFog ? 0.68 : zonePal.mistBoost * 0.6 },
    storm: { value: isStorm },
    typhoon: { value: isTyphoon },
    flash: { value: 0 },
    fogAmt: { value: Math.max(isFog, zonePal.mistBoost) },
    sunDir: { value: sunDir },
    waveBands: {
      value: new T.Vector4(prof.long, prof.med, prof.short, prof.steep),
    },
    waveMeta: { value: new T.Vector2(prof.mod, prof.normH) },
    deepTint: { value: new T.Vector3(...zonePal.deepTint) },
    shallowTint: { value: new T.Vector3(...zonePal.shallowTint) },
    reefFactor: { value: zonePal.reefFactor },
    sunriseBoost: { value: zonePal.sunriseBoost },
    rings: { value: ringSlots },
    churn: { value: churnVec },
  }

  // Sky dome matching sea.ts atmosphere & moving cloud layers
  const skyGeo = new T.SphereGeometry(620, 32, 18)
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: oceanUniforms,
    vertexShader: `varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      NOISE_GLSL +
      `
varying vec3 pos;
uniform float t,dusk,cloudCover,storm,typhoon,flash,fogAmt,sunriseBoost;
uniform vec3 sunDir;
void main(){
  vec3 d=normalize(pos);
  vec3 c=mix(vec3(.91,.96,.985),vec3(.13,.51,.81),pow(max(d.y,0.),.49));
  float sun=max(dot(d,sunDir),0.);
  vec2 p=d.xz/(max(.001,d.y)+.075)*1.65;
  float clouds=smoothstep(.426-cloudCover*.24,.715,fbm(p+vec2(.006*t*(1.+storm*2.+typhoon*4.5),0.))+.085*fbm(p*7.3))*smoothstep(.01,.16,d.y);
  vec3 cloudCol=mix(vec3(1.,.995,.97),vec3(.34,.40,.47),storm);
  cloudCol=mix(cloudCol,vec3(.19,.24,.30),typhoon);
  c=mix(c,cloudCol,clamp(clouds*.9+cloudCover*.35,0.,.95));
  c=mix(c,mix(vec3(1.,.62,.38),vec3(.22,.21,.46),pow(max(0.,d.y),.55))+.18*clouds,dusk*(1.-storm*.65));
  c=mix(c,c+vec3(.32,.18,.07)*pow(1.-clamp(d.y*2.4,0.,1.),2.2),sunriseBoost*(1.-storm*.85));
  c=mix(c,vec3(.79,.84,.87),fogAmt*.62);
  c=mix(c,mix(vec3(.26,.32,.39),vec3(.16,.21,.28),max(0.,d.y)),storm*.72);
  c=mix(c,mix(vec3(.15,.21,.27),vec3(.07,.11,.16),max(0.,d.y)),typhoon*.65);
  c+=vec3(.68,.78,.95)*flash*(.42+.55*clouds);
  float sunMask=1.-storm*.92-fogAmt*.58;
  float haloPow=mix(26.,36.,dusk);
  float haloAmt=(mix(.14,.095,dusk)+sunriseBoost*.07)*pow(sun,haloPow);
  float discAmt=mix(.70,.48,dusk)*pow(sun,1800.);
  vec3 sunCol=mix(vec3(1.,.90,.72),vec3(1.,.68,.42),dusk);
  gl_FragColor=vec4(c+sunCol*sunMask*(haloAmt+discAmt),1.);
}`,
  })
  const sky = new T.Mesh(skyGeo, skyMat)
  sky.renderOrder = -10
  scene.add(sky)

  // Ocean surface matching sea.ts Gerstner displacement, ripples, glints, whitecaps & fishing ripples
  const gridSegs = isCompact || reduceFx ? 64 : 96
  const waterGeo = buildFishingWaterGrid(gridSegs)
  const waterMat = new T.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: `
varying vec3 pos;
varying vec2 slope;
varying float vCrest;
varying float vGroup;
uniform float t;
uniform vec4 waveBands;
uniform vec2 waveMeta;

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

void main(){
  vec2 baseP=position.xz;
  float dist=length(baseP);
  float longAtten=1.0-0.68*smoothstep(110.0,420.0,dist);
  float medAtten=1.0-0.84*smoothstep(65.0,220.0,dist);
  float shortAtten=1.0-smoothstep(38.0,130.0,dist);
  vec2 env=waveGroup(baseP,waveMeta.x);
  float s0=waveBands.x*env.x*longAtten;
  float s1=waveBands.y*(0.55*env.x+0.45*env.y)*medAtten;
  float s2=waveBands.z*env.y*shortAtten;
  vec3 disp=vec3(0.0);
  vec3 T=vec3(1.0,0.0,0.0);
  vec3 B=vec3(0.0,0.0,1.0);
  float pinch=0.0;
${buildGerstnerGlsl()}
  pos=vec3(baseP.x+disp.x,disp.y,baseP.y+disp.z);
  vec3 gNorm=normalize(cross(B,T));
  slope=-gNorm.xz/max(0.32,gNorm.y);
  vCrest=clamp(disp.y/max(0.15,waveMeta.y)*0.65+pinch*1.45,-1.2,1.8);
  vGroup=env.x;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`,
    fragmentShader:
      NOISE_GLSL +
      `
varying vec3 pos;
varying vec2 slope;
varying float vCrest;
varying float vGroup;
uniform float t,dusk,cloudCover,storm,typhoon,flash,fogAmt,reefFactor,sunriseBoost;
uniform vec3 sunDir,deepTint,shallowTint;
uniform vec4 rings[4];
uniform vec4 churn;

vec2 rippleWarp(vec2 p){
  mat2 rA=mat2(.914,-.406,.406,.914);
  mat2 rB=mat2(.326,.945,-.945,.326);
  return vec2(n(rA*p*.16+vec2(.14,-.09)*t)-.5,n(rB*p*.19+vec2(-.11,.15)*t)-.5);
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
  if(farWater<.38){
    mat2 r4=mat2(.799,.602,-.602,.799);
    o4=mix(n(r4*p*4.85+vec2(-.82,-.64)*t),.5,smoothstep(.15,.38,farWater));
  }
  return w1*o1+w2*o2+w3*o3+w4*o4;
}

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
  return (dv/max(.008,dist))*cos(delta*42.)*env;
}

void main(){
  vec2 p=pos.xz;
  vec3 eye=cameraPosition-pos;
  float range=length(eye);
  vec3 v=eye/max(.001,range);
  float farWater=smoothstep(34.,260.,range);
  float rough=clamp(storm*.55+typhoon*.45,0.,1.);

  vec2 wOff=rippleWarp(p)*(1.15+1.25*rough);
  vec2 pw=p+wOff;
  float eps=mix(.07,.17,farWater);
  float h=waveCore(pw,rough,farWater);
  vec2 fine=vec2(h-waveCore(pw+vec2(eps,0.),rough,farWater),h-waveCore(pw+vec2(0.,eps),rough,farWater))*(.08/eps);
  float fineAmp=mix(1.55,.22,farWater)*(1.+storm*.34+typhoon*.30);
  vec2 gradient=fine*fineAmp-slope*(1.-.42*farWater);

  // Organic noise-broken bobber/splash ripples (subtle, never neon concentric donuts)
  float ringFoam=0.;
  float ringNoise=fbm(p*1.65+vec2(t*.32,-t*.24));
  float ringWarp=(ringNoise-.5)*.62;
  float ringBreak=smoothstep(.26,.78,fbm(p*2.15-vec2(t*.38,t*.28)));
  for(int i=0;i<4;i++){
    vec4 rg=rings[i];
    if(rg.w>.01&&rg.z<2.0){
      vec2 dv=p-rg.xy;
      float rawD=length(dv);
      float d=rawD+ringWarp*.48;
      float rad=rg.z*3.1+.16;
      float delta=d-rad;
      float ageFade=1.-smoothstep(.0,1.95,rg.z);
      float fade=ageFade*ageFade*rg.w;
      float env=exp(-delta*delta*2.4)*fade;
      float wave=sin(delta*8.5)*env;
      gradient+=(dv/max(.06,rawD))*wave*.40;
      ringFoam+=max(0.,cos(delta*7.4))*env*ringBreak*.16*(1.-smoothstep(.0,1.35,rg.z));
    }
  }

  // Storm rain ripples close to deck
  if(storm>.5&&range<42.){
    float rf=(1.-smoothstep(14.,42.,range))*storm;
    gradient+=rainLayer(p*.85,1.45+typhoon*.55,3.1)*rf*.32;
  }

  vec3 norm=normalize(vec3(gradient.x,1.,gradient.y));
  float f=pow(clamp(1.-dot(norm,v),0.,1.),3.1);
  float sun=max(dot(reflect(-v,norm),sunDir),0.);

  mat2 rPatch=mat2(.77,-.64,.64,.77);
  float macroShade=n(rPatch*p*.042+wOff*.12);
  float shade=clamp(.40*macroShade+.32*mix(h,.5,farWater)+.15+clamp(pos.y*.24,-.22,.32),0.,1.);
  vec3 c=mix(deepTint,shallowTint,shade);

  // Coral reef shoal caustics & turquoise mottling for reef / palms zones
  if(reefFactor>.05){
    vec2 rp=p+norm.xz*.35;
    float shoal=smoothstep(.35,.72,fbm(rPatch*rp*.065+vec2(2.1,-3.4)));
    float caust=pow(max(0.,sin(rp.x*.58+rp.y*.44+t*1.6)*cos(rp.x*.40-rp.y*.63-t*1.3)),2.);
    vec3 sandGlow=vec3(.26,.78,.74)+vec3(.12,.14,.09)*caust*(1.-farWater)*(1.-storm*.8);
    c=mix(c,sandGlow,reefFactor*shoal*.46*(1.-farWater*.55));
  }

  // Storm abyssal troughs + backlit translucent jade-teal wave crests
  float troughMask=smoothstep(.15,-.80,vCrest);
  float crestMask=smoothstep(.16,.95,vCrest);
  vec3 abyssal=mix(vec3(.010,.058,.098),vec3(.004,.022,.045),typhoon);
  c=mix(c,abyssal,troughMask*(storm*.58+typhoon*.30));

  float viewBack=pow(clamp(dot(v,-sunDir),0.,1.),2.2);
  float sss=crestMask*(.45+.55*(1.-farWater))*(.42+.58*viewBack+.30*max(0.,norm.y));
  vec3 sssCol=mix(vec3(.03,.46,.44),vec3(.18,.36,.32),dusk*(1.-storm*.65));
  c+=sssCol*sss*(.14+storm*.36+typhoon*.34);
  c+=vec3(.12,.34,.38)*flash*crestMask*.55;

  // Sky reflection & Fresnel
  vec3 reflDir=reflect(-v,norm);
  vec3 reflectedSky=mix(vec3(.29,.61,.79),vec3(.75,.866,.93),1.-smoothstep(.0,.48,reflDir.y));
  reflectedSky=mix(reflectedSky,mix(vec3(.24,.30,.36),vec3(.44,.52,.59),1.-smoothstep(.0,.55,reflDir.y)),storm*.82);
  reflectedSky=mix(reflectedSky,mix(vec3(.14,.19,.25),vec3(.30,.37,.44),1.-smoothstep(.0,.55,reflDir.y)),typhoon*.72);
  c=mix(c,reflectedSky,f*(.74-.18*farWater+storm*.08))+.036*h;
  c=mix(c,c*vec3(.66,.55,.78)+vec3(.53,.24,.11)*f,dusk*(1.-storm*.55));
  c=mix(c,c*vec3(.56,.64,.71),storm*.68);
  c=mix(c,c*vec3(.56,.68,.70),typhoon*.50);
  c+=vec3(.36,.48,.66)*flash*(.32+f*.68);
  float glintScale=mix(1.0,.60,dusk);
  c+=mix(vec3(1.,.97,.86),vec3(1.,.70,.42),max(dusk,sunriseBoost*.65))*(1.-storm*.88-fogAmt*.55)*glintScale*(.62*pow(sun,420.)+.095*pow(sun,88.))*(1.-.45*farWater);

  // Fighting fish subsurface aerated turquoise boil + white foam
  float foam=ringFoam;
  if(churn.z>.01){
    float cd=length(p-churn.xy)/max(.4,churn.w);
    float boil=exp(-cd*cd*1.65)*churn.z;
    float lace=smoothstep(.3,.72,fbm(p*1.45+vec2(t*.9,-t*.7)));
    c=mix(c,vec3(.16,.68,.72),clamp(boil*.78,0.,.82));
    foam=max(foam,boil*(.45+.85*lace));
  }

  // Storm/typhoon breaking crest whitecaps
  if(storm>.5){
    float foamLace=fbm(rPatch*p*.34-vec2(-.91,.40)*t*.52);
    float breakSig=vCrest*(.76+.26*typhoon)+(foamLace-.48)*.76+(vGroup-1.)*.26;
    float capThresh=mix(.56,.36,typhoon);
    float capFoam=smoothstep(capThresh,capThresh+.34,breakSig)*(.35+.65*foamLace);
    foam=max(foam,capFoam*(.75+.22*typhoon)*(1.-farWater*.45));
  }

  vec3 whitecap=mix(vec3(.88,.96,.99),vec3(.84,.74,.71),dusk);
  whitecap=mix(whitecap,vec3(.78,.84,.89),storm*.55);
  c=mix(c,whitecap,clamp(foam,0.,.95));

  // Seamless horizon haze matching sky dome
  vec3 hazeCol=mix(vec3(.86,.933,.975),vec3(.86,.55,.43),dusk);
  hazeCol=mix(hazeCol,hazeCol+vec3(.12,.07,.02),sunriseBoost*(1.-storm*.8));
  hazeCol=mix(hazeCol,vec3(.78,.83,.86),fogAmt*.7);
  hazeCol=mix(hazeCol,vec3(.30,.36,.42),storm*.82);
  hazeCol=mix(hazeCol,vec3(.18,.24,.30),typhoon*.65);
  hazeCol+=vec3(.42,.50,.62)*flash*.45;
  float hazeNear=mix(88.,34.,fogAmt);
  float hazeFar=mix(460.,190.,max(fogAmt,max(storm*.52,typhoon*.68)));
  float hazeAmt=smoothstep(hazeNear,hazeFar,range*max(.14,1.-v.y*v.y));
  c=mix(c,hazeCol,hazeAmt);
  gl_FragColor=vec4(c,1.);
}`,
  })
  const water = new T.Mesh(waterGeo, waterMat)
  water.frustumCulled = false
  scene.add(water)

  // Lighting (matches sea.ts nautical sunlight + dedicated hero fish fill/rim for landed reveal)
  const sunLight = new T.DirectionalLight(
    isTyphoon
      ? 0x7d92a8
      : isStorm
        ? 0x9fb2c4
        : dusk
          ? 0xffb888
          : 0xfff0d4,
    (dusk ? 2.85 : 2.65) * (isTyphoon ? 0.36 : isStorm ? 0.5 : isFog ? 0.72 : 1),
  )
  sunLight.position.copy(sunDir).multiplyScalar(60)
  scene.add(sunLight)

  const hemiLight = new T.HemisphereLight(
    isStorm ? 0x8ea2b5 : dusk ? 0xffded6 : 0xdaf0ff,
    isStorm ? 0x3b4856 : dusk ? 0x6f6382 : 0x5d8d9f,
    isTyphoon ? 1.25 : isStorm ? 1.48 : isFog ? 1.78 : dusk ? 1.42 : 1.9,
  )
  scene.add(hemiLight)

  const rimLight = new T.DirectionalLight(dusk ? 0xffc694 : 0xd8f0ff, dusk ? 0.85 : 0.72)
  rimLight.position.set(-18, 12, 16)
  scene.add(rimLight)

  // Subtle close-range showcase key light boosted smoothly during 'landed'
  const heroLight = new T.DirectionalLight(dusk ? 0xffe4c6 : 0xfff8ec, 0)
  heroLight.position.set(2.8, 5.2, 4.4)
  scene.add(heroLight)

  const fogColor = isTyphoon
    ? 0x374654
    : isStorm
      ? 0x52616f
      : isFog
        ? dusk
          ? 0xc2a9a2
          : 0xcad6dc
        : dusk
          ? 0xe0a186
          : 0xc6deec
  const fogDensity = isFog
    ? 0.0056
    : isTyphoon
      ? 0.0048
      : isStorm
        ? 0.0039
        : (dusk ? 0.0028 : 0.0024) + zonePal.mistBoost * 0.0045
  scene.fog = new T.FogExp2(fogColor, fogDensity)

  // Build scene actors
  const scenery = buildZoneScenery(zone)
  scene.add(scenery.group)

  const deck = buildShipDeck()
  scene.add(deck.group)

  const rod = createFishingRod()
  scene.add(rod.group)

  const bobber = createBobber(isCompact)
  scene.add(bobber.group)

  const line = createFishingLine(28)
  scene.add(line.mesh)

  const shadowFish = createUnderwaterFishShadow()
  shadowFish.root.visible = false
  scene.add(shadowFish.root)

  const splashes = createSplashPool(reduceFx ? 18 : 48)
  scene.add(splashes.mesh)

  const rain = createRainCurtain(reduceFx ? 0 : 120)
  if (!reduceFx) scene.add(rain.lines)

  // Lazily created hero fish for 'landed' showcase (never built/shown before landed)
  let heroFish: HeroFishHandle | null = null
  let heroSpeciesId: string | null = null

  // Simulation & animation state
  let simTime = 0
  let lastPhase: FishFrame['phase'] | null = null
  let castSplashed = false
  let landedSplashed = false
  let nextBitePulse = 0
  let nextReelSplash = 0
  let reelAngle = 0
  let smoothBendX = 0
  let smoothBendY = 0
  let smoothPitch = 0
  let smoothYaw = 0
  let heroBlend = 0
  let lastW = 0
  let lastH = 0
  let contextLost = false
  let disposed = false

  const onContextLost = (ev: Event) => {
    ev.preventDefault()
    contextLost = true
  }
  const onContextRestored = () => {
    contextLost = false
  }
  canvas.addEventListener('webglcontextlost', onContextLost, false)
  canvas.addEventListener('webglcontextrestored', onContextRestored, false)

  // Reusable scratch vectors (zero per-frame heap allocations)
  const rayDir = new T.Vector3()
  const bobberTarget = new T.Vector3(-0.6, 0, -20)
  const bobberPos = new T.Vector3()
  const bobberEyePos = new T.Vector3()
  const castReleasePos = new T.Vector3()
  const rodBasePos = new T.Vector3()
  const heroCenterPos = new T.Vector3()
  const heroMouthWorld = new T.Vector3()
  const lookTarget = new T.Vector3()
  const camFwd = new T.Vector3()
  const camBack = new T.Vector3()
  const camRight = new T.Vector3()
  const camUp = new T.Vector3()
  const heroBasis = new T.Matrix4()

  // Computes the clear vertical band [top, bot] in normalized screen fractions (0=top, 1=bottom)
  // between .fish-top and .fish-result-card so the landed fish is 100% unoccluded across viewports.
  function getLandedSafeBand(aspect: number, viewH: number): { top: number; bot: number } {
    const isPortrait = aspect < 0.85
    const isShortLandscape = !isPortrait && viewH <= 460
    let safeTop = isPortrait ? 0.135 : isShortLandscape ? 0.155 : 0.115
    let safeBot = isPortrait ? 0.56 : isShortLandscape ? 0.585 : 0.625

    if (typeof window !== 'undefined') {
      const dialog = canvas.closest('.fish-dialog')
      if (dialog) {
        const cRect = canvas.getBoundingClientRect()
        if (cRect.height > 40) {
          const topEl = dialog.querySelector('.fish-top')
          if (topEl) {
            const tRect = topEl.getBoundingClientRect()
            if (tRect.height > 0) {
              const topEnd = clamp((tRect.bottom - cRect.top) / cRect.height, 0.05, 0.28)
              safeTop = Math.max(safeTop, topEnd + 0.025)
            }
          }
          const cardEl = dialog.querySelector('.fish-result-card')
          if (cardEl) {
            const rRect = cardEl.getBoundingClientRect()
            if (rRect.height > 0) {
              const cardTop = clamp((rRect.top - cRect.top) / cRect.height, 0.38, 0.88)
              safeBot = Math.min(safeBot, cardTop - 0.035)
            }
          }
        }
      }
    }

    if (safeBot - safeTop < 0.22) {
      safeTop = Math.max(0.08, safeBot - 0.22)
    }
    return { top: safeTop, bot: safeBot }
  }

  function resizeIfNeeded() {
    const w = Math.max(1, Math.round(canvas.clientWidth || canvas.width || 320))
    const h = Math.max(1, Math.round(canvas.clientHeight || canvas.height || 568))
    if (w !== lastW || h !== lastH) {
      lastW = w
      lastH = h
      renderer.setPixelRatio(getDpr())
      renderer.setSize(w, h, false)
      const aspect = w / h
      // Widen vertical FOV slightly on narrow portrait phones so deck, rod & landmarks frame cleanly
      camera.fov = clamp(44 + Math.max(0, 1.0 - aspect) * 20, 44, 56)
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
  }

  // Projects NDC (nx, ny) onto the mean ocean plane y = 0 so the bobber sits at ~48%x48% across all viewports
  function computeWaterTarget(nx: number, ny: number, out: T.Vector3) {
    rayDir.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize()
    const maxDist = camera.aspect < 0.85 ? 18.5 : 23.5
    const tPlane =
      rayDir.y < -0.025 ? clamp(-camera.position.y / rayDir.y, 12.0, maxDist) : 18.5
    out.copy(camera.position).addScaledVector(rayDir, tPlane)
    out.y = 0
  }

  function ensureHeroFish(caught: FishCatch) {
    if (heroSpeciesId === caught.species.id && heroFish) return
    if (heroFish) {
      scene.remove(heroFish.root)
      heroFish.dispose()
      heroFish = null
    }
    heroFish = createHeroFish(caught.species)
    heroSpeciesId = caught.species.id
    scene.add(heroFish.root)
  }

  function draw(frame: FishFrame, rawDt: number) {
    if (disposed || contextLost) return
    resizeIfNeeded()

    const dt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.1) : 1 / 60
    simTime += dt

    const phase = frame.phase
    const elapsed = Math.max(0, Number.isFinite(frame.elapsed) ? frame.elapsed : 0)
    const progress = clamp(Number.isFinite(frame.progress) ? frame.progress : 0, 0, 1)
    const tension = clamp(Number.isFinite(frame.tension) ? frame.tension : 0, 0, 1)

    // Phase entry triggers
    if (phase !== lastPhase) {
      if (phase === 'cast') {
        castSplashed = false
      } else if (phase === 'bite') {
        nextBitePulse = 0
      } else if (phase === 'reel') {
        nextReelSplash = 0
      } else if (phase === 'landed') {
        landedSplashed = false
        // Dampen lingering reel rings immediately so no bright concentric rings sit behind landed fish
        for (let i = 0; i < ringSlots.length; i++) {
          ringSlots[i].w *= 0.25
          ringSlots[i].z = Math.max(ringSlots[i].z, 0.95)
        }
      }
      lastPhase = phase
    }

    // Advance expanding water ripple rings
    for (let i = 0; i < ringSlots.length; i++) {
      if (ringSlots[i].w > 0.01) {
        ringSlots[i].z += dt
        if (ringSlots[i].z > 2.0) ringSlots[i].w = 0
      }
    }

    // Typhoon distant lightning flash (muted if reduceFx)
    let flashVal = 0
    if (isTyphoon && !reduceFx) {
      const cyc = Math.floor(simTime / 8.5)
      const ph = simTime - cyc * 8.5
      const trig = 1.5 + (Math.sin(cyc * 91.7) * 0.5 + 0.5) * 4.5
      const d = ph - trig
      if (d >= 0 && d < 0.28) {
        flashVal =
          d < 0.08 ? 1.0 : d < 0.14 ? 0.18 : 0.72 * (1 - (d - 0.14) / 0.14)
      }
    }
    oceanUniforms.t.value = simTime
    oceanUniforms.flash.value = flashVal
    sunLight.intensity =
      (dusk ? 2.85 : 2.65) *
        (isTyphoon ? 0.36 : isStorm ? 0.5 : isFog ? 0.72 : 1) +
      flashVal * 2.8

    // Gentle ship heave & roll sampled from shared seaState
    const shipSea = seaState(0, -1.5, simTime, weather, 'training')
    const swayScale = reduceFx ? 0.18 : 0.42
    const heave = clamp(shipSea.y * 0.22 * swayScale, -0.14, 0.14)
    const roll = clamp(shipSea.slopeX * 0.14 * swayScale, -0.028, 0.028)
    const pitchShip = clamp(-shipSea.slopeZ * 0.1 * swayScale, -0.022, 0.022)

    // Subtle tension micro-shake during intense fight
    const fightShake =
      phase === 'reel' && !reduceFx && tension > 0.58
        ? (tension - 0.58) * 0.032
        : 0
    const shakeX = fightShake * Math.sin(simTime * 41)
    const shakeY = fightShake * Math.cos(simTime * 37)

    camera.position.set(shakeX, 3.18 + heave + shakeY, 0)
    lookTarget.set(0, 0.55 + heave * 0.3 + pitchShip * 5.0, -22)
    camera.lookAt(lookTarget)
    camera.rotation.z += roll
    camera.updateMatrixWorld(true)

    sky.position.copy(camera.position)

    // Deck moves subtly with vessel heave & roll
    deck.group.position.set(0, heave * 0.75, 0)
    deck.group.rotation.z = roll * 1.15
    deck.group.rotation.x = pitchShip * 0.9

    // Exact screen-space water target so waiting bobber sits at ~48%x48%
    computeWaterTarget(-0.04, 0.04, bobberTarget)

    // Responsive rod anchor so handle + spinning reel read cleanly at lower-right on 320x568 & 667x375
    const aspect = camera.aspect
    const rodX = aspect < 0.75 ? 0.56 : aspect < 1.1 ? 0.76 : 1.02
    const rodY = aspect < 0.75 ? 2.24 : 2.34
    rodBasePos.set(rodX, rodY + heave * 0.85, -1.62)

    // Compute rod pose, bend, reel spin, bobber & underwater fish by phase
    let targetYaw = aspect < 0.75 ? 0.18 : 0.25
    let targetPitch = 0.22
    let targetBendX = 0
    let targetBendY = 0.08
    let lineSag = 0.42
    let showBobber = true
    let showLine = true
    let showShadow = false
    let churnIntensity = 0
    const churnPos = bobberTarget

    if (phase === 'ready') {
      targetPitch = 0.28 + Math.sin(simTime * 1.6) * 0.018
      targetYaw = (aspect < 0.75 ? 0.16 : 0.24) + Math.cos(simTime * 1.1) * 0.012
      targetBendY = 0.12 + Math.sin(simTime * 1.6) * 0.015
      lineSag = 0.04
    } else if (phase === 'cast') {
      // 1.25s authentic 3-stage cast: wind-up -> forward whip -> recovery & splash
      const u = clamp(elapsed / 1.25, 0, 1)
      if (u < 0.28) {
        const k = smoothstep(0, 0.28, u)
        targetPitch = lerp(0.28, 0.78, k)
        targetYaw = lerp(0.24, -0.06, k)
        targetBendY = lerp(0.12, -0.26, k) // backward tip lag on backswing
      } else if (u < 0.52) {
        const k = smoothstep(0.28, 0.52, u)
        targetPitch = lerp(0.78, 0.06, k)
        targetYaw = lerp(-0.06, 0.28, k)
        targetBendY = lerp(-0.26, 0.34, Math.sin(k * Math.PI))
      } else {
        const k = smoothstep(0.52, 1.0, u)
        const osc = Math.sin((u - 0.52) * 18) * Math.exp(-(u - 0.52) * 6.5) * 0.14
        targetPitch = lerp(0.06, 0.2, k) + osc * 0.3
        targetYaw = lerp(0.28, aspect < 0.75 ? 0.18 : 0.25, k)
        targetBendY = 0.1 + osc
      }
      lineSag = 0.28
    } else if (phase === 'wait') {
      targetPitch = 0.2 + Math.sin(simTime * 1.4) * 0.012
      targetBendY = 0.12 + Math.sin(simTime * 2.1) * 0.02
      lineSag = 0.46
    } else if (phase === 'bite') {
      // Sudden sharp downward tip tugs
      const tug = Math.pow(Math.max(0, Math.sin(elapsed * 9.5)), 2)
      const jitter = Math.sin(elapsed * 29) * 0.08
      targetPitch = 0.16 - tug * 0.1
      targetBendY = 0.28 + tug * 0.48 + jitter
      targetBendX = Math.sin(elapsed * 7.2) * 0.18
      lineSag = lerp(0.24, 0.03, tug)
      showShadow = true
    } else if (phase === 'reel') {
      // Fighting arc driven by tension (0..1) + lateral fish darting
      const fightSway =
        Math.sin(elapsed * (2.2 + tension * 1.8)) *
        (0.55 + tension * 0.65) *
        (1 - progress * 0.45)
      const headShake =
        Math.sin(elapsed * (16 + tension * 16)) * (0.04 + tension * 0.11)
      targetPitch = lerp(0.24, 0.42, tension) - headShake * 0.18
      targetYaw = (aspect < 0.75 ? 0.16 : 0.22) - fightSway * 0.14
      targetBendY = 0.34 + tension * 0.92 + headShake
      targetBendX = fightSway * 0.52
      lineSag = lerp(0.08, 0.012, tension)
      reelAngle += dt * (7.5 + (1 - tension * 0.45) * 9.5)
      showShadow = true
    } else if (phase === 'landed') {
      // Politely angle rod aside to the right so landed hero fish owns center stage
      targetPitch = 0.34
      targetYaw = -0.32
      targetBendY = 0.16
      targetBendX = -0.14
      lineSag = 0.18
      showBobber = false
      showLine = Boolean(frame.catch)
    }

    const rodSmooth = clamp(dt * (phase === 'cast' ? 18 : 11), 0, 1)
    smoothPitch = lerp(smoothPitch, targetPitch, rodSmooth)
    smoothYaw = lerp(smoothYaw, targetYaw, rodSmooth)
    smoothBendX = lerp(smoothBendX, targetBendX, rodSmooth)
    smoothBendY = lerp(smoothBendY, targetBendY, rodSmooth)

    rod.update(
      rodBasePos,
      smoothYaw,
      smoothPitch,
      smoothBendX,
      smoothBendY,
      reelAngle,
    )

    // Update bobber & underwater fighting shadow position
    if (phase === 'ready') {
      // Dangles calmly below the rod tip over the rail
      const swing = Math.sin(simTime * 1.9) * 0.045
      bobberPos.set(
        rod.tipWorld.x + swing,
        rod.tipWorld.y - 0.56,
        rod.tipWorld.z + Math.cos(simTime * 1.5) * 0.03,
      )
      bobber.group.rotation.set(swing * 1.6, simTime * 0.3, -swing * 1.2)
    } else if (phase === 'cast') {
      const u = clamp(elapsed / 1.25, 0, 1)
      const releaseU = 0.34
      const splashU = 0.87
      if (u <= releaseU) {
        bobberPos.set(rod.tipWorld.x, rod.tipWorld.y - 0.48, rod.tipWorld.z)
        castReleasePos.copy(bobberPos)
        bobber.group.rotation.set(0.35, 0, 0)
      } else if (u < splashU) {
        const f = (u - releaseU) / (splashU - releaseU)
        const waterY = seaHeight(
          bobberTarget.x,
          bobberTarget.z,
          simTime,
          weather,
          'training',
        )
        const arcPeak = 4.8
        bobberPos.set(
          lerp(castReleasePos.x, bobberTarget.x, f),
          lerp(castReleasePos.y, waterY, f) + 4 * arcPeak * f * (1 - f),
          lerp(castReleasePos.z, bobberTarget.z, f),
        )
        bobber.group.rotation.set(lerp(-0.9, 0.7, f), 0, 0)
      } else {
        const st = seaState(
          bobberTarget.x,
          bobberTarget.z,
          simTime,
          weather,
          'training',
        )
        if (!castSplashed) {
          castSplashed = true
          triggerRing(bobberTarget.x, bobberTarget.z, 1.15)
          splashes.emit(bobberTarget.x, st.y, bobberTarget.z, reduceFx ? 7 : 18, 2.2, 3.8)
        }
        const settle = (u - splashU) / (1 - splashU)
        const dip = -Math.sin(settle * Math.PI) * 0.32 * (1 - settle * 0.5)
        bobberPos.set(bobberTarget.x, st.y + dip, bobberTarget.z)
        bobber.group.rotation.set(st.slopeZ * 0.4, 0, -st.slopeX * 0.4)
      }
    } else if (phase === 'wait') {
      const driftX = bobberTarget.x + Math.sin(simTime * 0.65) * 0.14
      const driftZ = bobberTarget.z + Math.cos(simTime * 0.52) * 0.1
      const st = seaState(driftX, driftZ, simTime, weather, 'training')
      bobberPos.set(driftX, st.y + 0.02, driftZ)
      bobber.group.rotation.set(
        st.slopeZ * 0.48 + Math.sin(simTime * 2.2) * 0.06,
        simTime * 0.25,
        -st.slopeX * 0.48 + Math.cos(simTime * 1.9) * 0.06,
      )
    } else if (phase === 'bite') {
      const tug = Math.pow(Math.max(0, Math.sin(elapsed * 9.5)), 2)
      const dartX = bobberTarget.x + Math.sin(elapsed * 6.8) * 0.45
      const dartZ = bobberTarget.z + Math.cos(elapsed * 5.2) * 0.32
      const st = seaState(dartX, dartZ, simTime, weather, 'training')
      bobberPos.set(dartX, st.y - 0.06 - tug * 0.34, dartZ)
      bobber.group.rotation.set(0.35 * tug, elapsed * 1.4, Math.sin(elapsed * 12) * 0.28)

      if (elapsed >= nextBitePulse) {
        nextBitePulse = elapsed + 0.42
        triggerRing(dartX, dartZ, 1.0)
        splashes.emit(dartX, st.y, dartZ, reduceFx ? 5 : 10, 1.6, 2.5)
      }

      // Anonymous submerged fish silhouette darting beneath bobber
      shadowFish.root.visible = true
      const fx = dartX + Math.cos(elapsed * 5.6) * 0.7
      const fz = dartZ - 0.35 + Math.sin(elapsed * 5.6) * 0.5
      shadowFish.root.position.set(fx, st.y - 0.72, fz)
      shadowFish.root.rotation.y = Math.atan2(
        Math.cos(elapsed * 5.6) * 0.5,
        -Math.sin(elapsed * 5.6) * 0.7,
      )
      shadowFish.root.scale.setScalar(1.35)
      shadowFish.update(simTime, 0.75)
      churnIntensity = 0.48
      churnVec.set(dartX, dartZ, churnIntensity, 1.1)
    } else if (phase === 'reel') {
      // Pull from cast target toward the ship rail as progress 0 -> 1
      const nearZ = -5.6
      const nearX = 0.25
      const baseX = lerp(bobberTarget.x, nearX, Math.pow(progress, 0.92))
      const baseZ = lerp(bobberTarget.z, nearZ, Math.pow(progress, 0.92))
      const ampX = lerp(2.8, 0.75, progress) * (0.55 + tension * 0.75)
      const swayX = Math.sin(elapsed * (2.2 + tension * 1.8)) * ampX
      const surgeZ = Math.cos(elapsed * 3.1) * 0.55 * tension
      const bx = baseX + swayX
      const bz = baseZ + surgeZ
      const st = seaState(bx, bz, simTime, weather, 'training')
      const dip = -0.14 - tension * 0.26
      bobberPos.set(bx, st.y + dip, bz)
      bobber.group.rotation.set(0.42 + tension * 0.35, 0, -swayX * 0.16)

      // Underwater hooked fish silhouette fighting ahead of the bobber/leader
      shadowFish.root.visible = true
      const leadX = bx + Math.cos(elapsed * (2.2 + tension * 1.8)) * 0.85
      const leadZ = bz - 0.55
      const depthY = lerp(-0.36, -0.14, progress) - tension * 0.12
      shadowFish.root.position.set(leadX, st.y + depthY, leadZ)
      const swimHeading = Math.atan2(
        0.55,
        Math.cos(elapsed * (2.2 + tension * 1.8)) * (1.2 + tension),
      )
      shadowFish.root.rotation.set(
        tension * 0.24,
        swimHeading,
        Math.sin(elapsed * 8.5) * (0.18 + tension * 0.22),
      )
      // Keep anonymous size scaling subtle until landed
      shadowFish.root.scale.setScalar(lerp(1.45, 1.85, progress))
      shadowFish.update(simTime, 0.55 + tension * 0.65)

      churnIntensity = 0.55 + tension * 0.65
      churnVec.set(bx, bz, churnIntensity, lerp(1.5, 1.1, progress))

      if (elapsed >= nextReelSplash) {
        nextReelSplash = elapsed + lerp(0.36, 0.16, tension)
        triggerRing(bx, bz, 0.75 + tension * 0.55)
        splashes.emit(
          bx,
          st.y,
          bz,
          reduceFx ? 4 : Math.round(7 + tension * 10),
          1.7 + tension * 1.4,
          2.2 + tension * 2.2,
        )
      }
    }

    if (!showShadow) {
      shadowFish.root.visible = false
      if (phase !== 'bite' && phase !== 'reel') {
        churnVec.set(churnPos.x, churnPos.z, 0, 1.2)
      }
    }

    bobber.group.visible = showBobber
    if (showBobber) {
      bobber.group.position.copy(bobberPos)
      bobber.haloRing.visible = phase === 'wait' || phase === 'bite'
      if (bobber.haloRing.visible) {
        const pulse = 0.92 + 0.14 * Math.sin(simTime * (phase === 'bite' ? 9 : 2.6))
        bobber.haloRing.scale.setScalar(pulse)
      }
      bobber.group.updateMatrixWorld(true)
      bobberEyePos.set(0, bobber.eyeLocalY, 0).applyMatrix4(bobber.group.matrixWorld)
    }

    // Landed Hero Fish Showcase: 100% above .fish-result-card & below .fish-top from frame 0 onward
    const isLanded = phase === 'landed' && frame.catch !== null
    heroBlend = lerp(heroBlend, isLanded ? 1 : 0, clamp(dt * 7, 0, 1))
    heroLight.intensity = heroBlend * (dusk ? 2.45 : 2.15)

    if (isLanded && frame.catch) {
      ensureHeroFish(frame.catch)
      if (heroFish) {
        heroFish.root.visible = true

        if (!landedSplashed) {
          landedSplashed = true
          const spZ = -6.2
          const spY = seaHeight(0, spZ, simTime, weather, 'training')
          triggerRing(0, spZ, 0.24)
          splashes.emit(0, spY, spZ, reduceFx ? 5 : 12, 1.8, 3.2)
        }

        // Exact screen-aligned camera basis (accounts for vessel roll & pitch)
        camera.matrixWorld.extractBasis(camRight, camUp, camBack)
        camFwd.copy(camBack).negate()
        heroBasis.makeBasis(camRight, camUp, camBack)
        heroFish.root.quaternion.setFromRotationMatrix(heroBasis)

        const dist = 4.45
        const vFovRad = T.MathUtils.degToRad(camera.fov)
        const halfH = dist * Math.tan(vFovRad * 0.5)
        const visH = halfH * 2
        const visW = visH * camera.aspect

        const band = getLandedSafeBand(camera.aspect, lastH)
        const availHFrac = band.bot - band.top
        const centerYFrac = (band.top + band.bot) * 0.5
        const centerNdcY = 1 - 2 * centerYFrac

        // Mathematical sizing: always within middle 60% width & 100% inside safe vertical band
        const cm = clamp(frame.catch.cm || 45, 12, 320)
        const sizeFrac = lerp(
          0.42,
          0.55,
          clamp((Math.log(cm) - Math.log(15)) / (Math.log(260) - Math.log(15)), 0, 1),
        )
        const scaleByW = (visW * sizeFrac) / heroFish.spanX
        const maxHFrac = Math.min(availHFrac * 0.76, camera.aspect > 1.35 ? 0.34 : 0.3)
        const scaleByH = (visH * maxHFrac) / heroFish.spanY
        const baseScale = Math.min(scaleByW, scaleByH)

        // Fast non-occluding entrance pop (0.22s): fish stays 100% above .fish-result-card even at elapsed = 0
        const popU = smoothstep(0, 0.22, elapsed)
        const finalScale = baseScale * lerp(0.84, 1.0, popU)
        const actualHalfHFrac = (heroFish.spanY * finalScale * 0.5) / visH
        const safeRoomBelow = Math.max(0, band.bot - centerYFrac - actualHalfHFrac - 0.02)
        const entranceDrop = -(1 - popU) * Math.min(availHFrac * 0.07, safeRoomBelow) * visH
        const hoverAmp = Math.min(0.032, safeRoomBelow * visH * 0.65)
        const hoverY = Math.sin(simTime * 1.7) * hoverAmp * popU

        heroCenterPos
          .copy(camera.position)
          .addScaledVector(camFwd, dist)
          .addScaledVector(camUp, centerNdcY * halfH + entranceDrop + hoverY)

        heroFish.root.position.copy(heroCenterPos)
        heroFish.root.scale.setScalar(finalScale)

        heroFish.update(simTime, (reduceFx ? 0.45 : 1.0) * lerp(1.35, 1.0, popU))
        heroFish.root.updateMatrixWorld(true)
        heroMouthWorld.copy(heroFish.mouthLocal).applyMatrix4(heroFish.root.matrixWorld)
      }
    } else if (heroFish) {
      heroFish.root.visible = false
    }

    // Update accurate fishing line ribbon (reel -> guides -> tip -> bobber or landed fish mouth)
    line.mesh.visible = showLine
    if (showLine) {
      const targetPt = isLanded ? heroMouthWorld : bobberEyePos
      const guides = rod.guideWorld
      // First 8 points thread cleanly from reel spool through the 7 ceramic guides to tip
      line.pts[0].copy(rod.reelWorld)
      for (let i = 0; i < guides.length; i++) {
        line.pts[i + 1].copy(guides[i])
      }
      const startIdx = guides.length + 1
      const spanSegs = line.segments - startIdx + 1
      const startPt = rod.tipWorld
      const vib =
        phase === 'reel' && tension > 0.55
          ? Math.sin(simTime * 55) * 0.015 * (tension - 0.55)
          : 0
      const windBow =
        phase === 'wait'
          ? Math.sin(simTime * 0.9) * 0.08 * (isStorm ? 2.4 : 1)
          : 0

      for (let i = 0; i < spanSegs; i++) {
        const f = (i + 1) / spanSegs
        const p = line.pts[startIdx + i]
        p.lerpVectors(startPt, targetPt, f)
        const arc = 4 * f * (1 - f)
        p.y -= lineSag * arc
        p.x += (windBow + vib) * arc
      }
      line.updatePoints(
        line.segments + 1,
        camera.position,
        isLanded ? 0.52 : phase === 'reel' ? 0.88 : 0.74,
      )
    }

    // Update scenery, droplets & weather rain
    scenery.update(simTime, dt, weather, dusk, reduceFx)
    splashes.update(dt, dusk)
    rain.update(dt, !reduceFx && isStorm > 0.5, isTyphoon > 0.5)

    renderer.render(scene, camera)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)

    if (heroFish) {
      heroFish.dispose()
      heroFish = null
    }
    shadowFish.dispose()
    rod.dispose()
    bobber.dispose()
    line.dispose()
    splashes.dispose()
    rain.dispose()
    scenery.dispose()
    deck.tex.dispose()

    scene.traverse((obj) => {
      if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
        obj.geometry?.dispose()
        const mat = obj.material
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose())
        } else if (mat) {
          mat.dispose()
        }
      }
    })
    scene.clear()
    renderer.dispose()
  }

  return { draw, dispose }
}
