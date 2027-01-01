import * as T from 'three'
import { SOUTH_ISLANDS } from './regions'
import { FAR_ISLAND, oceanHeight, SAIL_RANGE } from './ocean'
import { REEF_ISLANDS, reefHeight } from './reef'
import type { Rescue } from './rescue'
import { random, smooth } from './scenery'
import { seaHeight, type Weather } from './sea'
import { HULL_PROFILES } from './ship'
import { DUEL_ISLANDS, HARBOR_ZONE, isLand, type Boat } from './sim'

// Friendly open-sea bottlenose dolphin pod for long free-sail voyages (solo & family).
// Procedural instanced mesh with GPU spine/fluke articulation, thin sea-matched foam
// wake & surface rings, and small ballistic breach/re-entry splashes (<=3 draw calls
// while active, 0 when inactive, zero per-frame allocations, driven by game time).

const MODE = 'duel' as const
const TAU = Math.PI * 2
const POD_MAX = 3
const WAKE_MAX = 72
const SPLASH_MAX = 64

// Open-sea clearance centers (bay origin, harbor, coral reef cluster, far island).
const REEF_CENTER_X = 116
const REEF_CENTER_Z = -110

type V3 = [number, number, number]

export type DolphinFrame = {
  rescue: Rescue
  ship: Boat
  time: number
  dt: number
  weather: Weather
  dusk: boolean
  scoped: boolean
  reduceFx: boolean
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const lerp = T.MathUtils.lerp
const clamp = T.MathUtils.clamp

// Subtle bottlenose color palette: slate-blue dorsal cape, cool silver-grey flank,
// luminous pale pearly-cream underside so silhouettes read crisply against blue sea
// and golden dusk without looking cartoonish.
const COL_DORSAL = new T.Color(0x3b536a)
const COL_CAPE = new T.Color(0x4f6b82)
const COL_FLANK = new T.Color(0x7c95a8)
const COL_BELLY = new T.Color(0xdde6ec)
const COL_THROAT = new T.Color(0xe8eff2)
const COL_ROSTRUM = new T.Color(0x314558)
const COL_EYE = new T.Color(0x16202a)
const COL_FIN_TOP = new T.Color(0x395066)
const COL_FIN_BOT = new T.Color(0x8ea4b5)

function tailWeight(x: number): number {
  const u = smooth((0.1 - x) / 0.6)
  return u * u
}

// Smooth procedural bottlenose dolphin geometry:
// Local +X = rostrum (forward), +Y = dorsal (up), +Z = starboard (right).
// Unit length ~1.04 (-0.52 fluke tips to +0.52 rostrum tip), scaled per instance.
function buildDolphinGeometry(): T.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const flex: number[] = []

  const vA = new T.Vector3()
  const vB = new T.Vector3()
  const vC = new T.Vector3()
  const tmpC = new T.Color()

  const addTri = (
    p0: V3,
    p1: V3,
    p2: V3,
    n0: V3,
    n1: V3,
    n2: V3,
    c0: V3,
    c1: V3,
    c2: V3,
    f0: V3,
    f1: V3,
    f2: V3,
  ) => {
    vA.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
    vB.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
    vC.crossVectors(vA, vB)
    const dot =
      vC.x * (n0[0] + n1[0] + n2[0]) +
      vC.y * (n0[1] + n1[1] + n2[1]) +
      vC.z * (n0[2] + n1[2] + n2[2])
    const pts = dot < 0 ? [p0, p2, p1] : [p0, p1, p2]
    const nms = dot < 0 ? [n0, n2, n1] : [n0, n1, n2]
    const cls = dot < 0 ? [c0, c2, c1] : [c0, c1, c2]
    const fls = dot < 0 ? [f0, f2, f1] : [f0, f1, f2]
    for (let i = 0; i < 3; i++) {
      pos.push(pts[i][0], pts[i][1], pts[i][2])
      nor.push(nms[i][0], nms[i][1], nms[i][2])
      col.push(cls[i][0], cls[i][1], cls[i][2])
      flex.push(fls[i][0], fls[i][1], fls[i][2])
    }
  }

  const addQuad = (
    p0: V3,
    p1: V3,
    p2: V3,
    p3: V3,
    n0: V3,
    n1: V3,
    n2: V3,
    n3: V3,
    c0: V3,
    c1: V3,
    c2: V3,
    c3: V3,
    f0: V3,
    f1: V3,
    f2: V3,
    f3: V3,
  ) => {
    addTri(p0, p1, p2, n0, n1, n2, c0, c1, c2, f0, f1, f2)
    addTri(p0, p2, p3, n0, n2, n3, c0, c2, c3, f0, f2, f3)
  }

  const sampleBodyColor = (x: number, yNorm: number, zAbs: number): V3 => {
    // Organic bottlenose dorsal cape dips gently under the dorsal fin.
    const capeDip = -0.1 * Math.exp(-Math.pow((x + 0.02) / 0.2, 2))
    const v = yNorm - capeDip
    if (v > 0.28) {
      tmpC.copy(COL_CAPE).lerp(COL_DORSAL, smooth((v - 0.28) / 0.55))
    } else if (v > -0.18) {
      tmpC.copy(COL_FLANK).lerp(COL_CAPE, smooth((v + 0.18) / 0.46))
    } else {
      const bellyTarget = x > 0.15 ? COL_THROAT : COL_BELLY
      tmpC.copy(COL_FLANK).lerp(bellyTarget, smooth((-0.18 - v) / 0.52))
    }
    // Darker slate shading along upper rostrum tip (classic bottlenose beak).
    if (x > 0.37 && yNorm > -0.15) {
      const beak = smooth((x - 0.37) / 0.11) * smooth((yNorm + 0.15) / 0.5)
      tmpC.lerp(COL_ROSTRUM, beak * 0.65)
    }
    // Pale throat & lower jaw crease along rostrum underside.
    if (x > 0.36 && yNorm <= -0.15) {
      const jaw = smooth((x - 0.36) / 0.1) * smooth((-0.15 - yNorm) / 0.4)
      tmpC.lerp(COL_THROAT, jaw * 0.55)
    }
    // Subtle natural dark eye patch on each side behind the melon crease.
    if (zAbs > 0.04) {
      const eyeD = Math.hypot((x - 0.295) / 0.024, (yNorm + 0.06) / 0.24)
      if (eyeD < 1) {
        tmpC.lerp(COL_EYE, smooth(1 - eyeD) * 0.72)
      }
    }
    // Tail peduncle stays darker slate-grey all around near flukes.
    if (x < -0.26) {
      const tailTone = smooth((-0.26 - x) / 0.18)
      tmpC.lerp(COL_CAPE, tailTone * 0.65)
    }
    return [tmpC.r, tmpC.g, tmpC.b]
  }

  // Sculpted longitudinal stations from tail root (-0.46) to rostrum tip (+0.52):
  // [x, ryTop, ryBot, rz, yc]
  const stations: readonly [number, number, number, number, number][] = [
    [-0.465, 0.004, 0.004, 0.006, -0.008],
    [-0.44, 0.013, 0.012, 0.015, -0.008],
    [-0.38, 0.026, 0.022, 0.018, -0.007],
    [-0.31, 0.043, 0.035, 0.027, -0.006],
    [-0.23, 0.06, 0.048, 0.042, -0.003],
    [-0.14, 0.079, 0.061, 0.062, 0.001],
    [-0.04, 0.096, 0.075, 0.08, 0.004],
    [0.06, 0.104, 0.082, 0.089, 0.006],
    [0.15, 0.102, 0.08, 0.089, 0.006],
    [0.23, 0.092, 0.07, 0.083, 0.004],
    [0.295, 0.08, 0.058, 0.074, 0.001],
    [0.345, 0.063, 0.045, 0.061, -0.004],
    [0.385, 0.038, 0.033, 0.046, -0.01], // Distinct bottlenose melon crease
    [0.415, 0.025, 0.024, 0.036, -0.014], // Slender rounded rostrum (beak)
    [0.455, 0.021, 0.02, 0.03, -0.015],
    [0.492, 0.015, 0.014, 0.021, -0.013],
    [0.518, 0.005, 0.005, 0.006, -0.01],
  ]

  const RAD = 14
  const RINGS = stations.length
  const ringPts: V3[][] = []
  const ringNms: V3[][] = []
  const ringCols: V3[][] = []
  const ringFlex: V3[][] = []

  for (let i = 0; i < RINGS; i++) {
    const [x, ryTop, ryBot, rz, yc] = stations[i]
    const pts: V3[] = []
    const cls: V3[] = []
    const fls: V3[] = []
    const tw = tailWeight(x)
    const keel = x < -0.18 ? smooth((-0.18 - x) / 0.24) * 0.16 : 0
    for (let j = 0; j < RAD; j++) {
      const a = (j / RAD) * TAU
      const s = Math.sin(a)
      const c = Math.cos(a)
      const ry = s >= 0 ? ryTop : ryBot
      // Gentle ventral flatness on chest, subtle dorsal/ventral keel on peduncle.
      const yShape = s >= 0 ? s * (1 + keel * s * s) : s * (1 - 0.06 * (1 - keel))
      const zShape = c * (1 - keel * 0.18 * Math.abs(s))
      const py = yc + ry * yShape
      const pz = rz * zShape
      pts.push([x, py, pz])
      cls.push(sampleBodyColor(x, s, Math.abs(pz)))
      fls.push([x, tw, 0])
    }
    ringPts.push(pts)
    ringCols.push(cls)
    ringFlex.push(fls)
  }

  // Compute smooth analytical vertex normals across the lofted rings.
  for (let i = 0; i < RINGS; i++) {
    const nms: V3[] = []
    const iPrev = Math.max(0, i - 1)
    const iNext = Math.min(RINGS - 1, i + 1)
    for (let j = 0; j < RAD; j++) {
      const jPrev = (j + RAD - 1) % RAD
      const jNext = (j + 1) % RAD
      const pL = ringPts[iPrev][j]
      const pR = ringPts[iNext][j]
      const pD = ringPts[i][jPrev]
      const pU = ringPts[i][jNext]
      vA.set(pR[0] - pL[0], pR[1] - pL[1], pR[2] - pL[2])
      vB.set(pU[0] - pD[0], pU[1] - pD[1], pU[2] - pD[2])
      vC.crossVectors(vA, vB)
      if (vC.lengthSq() < 1e-10) {
        const a = (j / RAD) * TAU
        vC.set(i === 0 ? -1 : i === RINGS - 1 ? 1 : 0, Math.sin(a), Math.cos(a))
      }
      vC.normalize()
      nms.push([vC.x, vC.y, vC.z])
    }
    ringNms.push(nms)
  }

  for (let i = 0; i < RINGS - 1; i++) {
    for (let j = 0; j < RAD; j++) {
      const jn = (j + 1) % RAD
      addQuad(
        ringPts[i][j],
        ringPts[i + 1][j],
        ringPts[i + 1][jn],
        ringPts[i][jn],
        ringNms[i][j],
        ringNms[i + 1][j],
        ringNms[i + 1][jn],
        ringNms[i][jn],
        ringCols[i][j],
        ringCols[i + 1][j],
        ringCols[i + 1][jn],
        ringCols[i][jn],
        ringFlex[i][j],
        ringFlex[i + 1][j],
        ringFlex[i + 1][jn],
        ringFlex[i][jn],
      )
    }
  }

  // Cap rostrum tip and tail root cleanly.
  const capRing = (ringIdx: number, tipX: number, tipY: number, dirX: number) => {
    const tip: V3 = [tipX, tipY, 0]
    const tn: V3 = [dirX, 0, 0]
    const tc = ringCols[ringIdx][0]
    const tf: V3 = [tipX, tailWeight(tipX), 0]
    for (let j = 0; j < RAD; j++) {
      const jn = (j + 1) % RAD
      addTri(
        tip,
        ringPts[ringIdx][j],
        ringPts[ringIdx][jn],
        tn,
        ringNms[ringIdx][j],
        ringNms[ringIdx][jn],
        tc,
        ringCols[ringIdx][j],
        ringCols[ringIdx][jn],
        tf,
        ringFlex[ringIdx][j],
        ringFlex[ringIdx][jn],
      )
    }
  }
  capRing(0, -0.472, -0.008, -1)
  capRing(RINGS - 1, 0.525, -0.009, 1)

  // Helper to build a smooth 3D sculpted hydrofoil fin (dorsal, pectoral, fluke).
  // `spans` defines sections from root (0) to tip (1):
  // each section gives [leadX, leadY, leadZ, trailX, trailY, trailZ, thick, lag].
  type FoilSection = {
    lead: V3
    trail: V3
    thick: number
    thickDir: V3
    lag: number
    colTop: V3
    colBot: V3
  }
  const addFoil = (secs: FoilSection[]) => {
    const CHORD = 5
    const upPts: V3[][] = []
    const dnPts: V3[][] = []
    const upFlx: V3[][] = []
    const upCol: V3[][] = []
    const dnCol: V3[][] = []

    for (let i = 0; i < secs.length; i++) {
      const s = secs[i]
      const uRow: V3[] = []
      const dRow: V3[] = []
      const fRow: V3[] = []
      const cURow: V3[] = []
      const cDRow: V3[] = []
      for (let j = 0; j < CHORD; j++) {
        const t = j / (CHORD - 1)
        const bx = lerp(s.lead[0], s.trail[0], t)
        const by = lerp(s.lead[1], s.trail[1], t)
        const bz = lerp(s.lead[2], s.trail[2], t)
        // Classic streamlined teardrop hydrofoil profile (thick at 28% chord, sharp trail).
        const prof = Math.sin(Math.pow(t, 0.65) * Math.PI) * (1 - 0.35 * t)
        const h = s.thick * prof
        uRow.push([bx + s.thickDir[0] * h, by + s.thickDir[1] * h, bz + s.thickDir[2] * h])
        dRow.push([bx - s.thickDir[0] * h, by - s.thickDir[1] * h, bz - s.thickDir[2] * h])
        fRow.push([bx, tailWeight(bx), s.lag * t])
        cURow.push(s.colTop)
        cDRow.push(s.colBot)
      }
      upPts.push(uRow)
      dnPts.push(dRow)
      upFlx.push(fRow)
      upCol.push(cURow)
      dnCol.push(cDRow)
    }

    const emitSide = (grid: V3[][], cols: V3[][], sign: number) => {
      for (let i = 0; i < secs.length - 1; i++) {
        const td = secs[i].thickDir
        const nBase: V3 = [td[0] * sign, td[1] * sign, td[2] * sign]
        for (let j = 0; j < CHORD - 1; j++) {
          const p0 = grid[i][j]
          const p1 = grid[i + 1][j]
          const p2 = grid[i + 1][j + 1]
          const p3 = grid[i][j + 1]
          // Compute smooth face normal aligned with side direction.
          vA.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
          vB.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])
          vC.crossVectors(vA, vB)
          if (vC.x * nBase[0] + vC.y * nBase[1] + vC.z * nBase[2] < 0) vC.negate()
          if (vC.lengthSq() < 1e-10) vC.set(nBase[0], nBase[1], nBase[2])
          else vC.normalize()
          const fn: V3 = [vC.x, vC.y, vC.z]
          addQuad(
            p0,
            p1,
            p2,
            p3,
            fn,
            fn,
            fn,
            fn,
            cols[i][j],
            cols[i + 1][j],
            cols[i + 1][j + 1],
            cols[i][j + 1],
            upFlx[i][j],
            upFlx[i + 1][j],
            upFlx[i + 1][j + 1],
            upFlx[i][j + 1],
          )
        }
      }
    }
    emitSide(upPts, upCol, 1)
    emitSide(dnPts, dnCol, -1)
  }

  const cFinTop: V3 = [COL_FIN_TOP.r, COL_FIN_TOP.g, COL_FIN_TOP.b]
  const cFinBot: V3 = [COL_FIN_BOT.r, COL_FIN_BOT.g, COL_FIN_BOT.b]
  const cDorsal: V3 = [COL_DORSAL.r, COL_DORSAL.g, COL_DORSAL.b]

  // 1. Falcate dorsal fin (graceful curved bottlenose fin, NOT a huge triangular shark fin).
  addFoil([
    { lead: [0.055, 0.088, 0], trail: [-0.085, 0.072, 0], thick: 0.017, thickDir: [0, 0, 1], lag: 0, colTop: cDorsal, colBot: cDorsal },
    { lead: [0.01, 0.122, 0], trail: [-0.076, 0.114, 0], thick: 0.012, thickDir: [0, 0, 1], lag: 0, colTop: cDorsal, colBot: cDorsal },
    { lead: [-0.042, 0.158, 0], trail: [-0.09, 0.148, 0], thick: 0.007, thickDir: [0, 0, 1], lag: 0, colTop: cFinTop, colBot: cFinTop },
    { lead: [-0.095, 0.184, 0], trail: [-0.112, 0.175, 0], thick: 0.003, thickDir: [0, 0, 1], lag: 0, colTop: cFinTop, colBot: cFinTop },
    { lead: [-0.116, 0.187, 0], trail: [-0.118, 0.184, 0], thick: 0.0005, thickDir: [0, 0, 1], lag: 0, colTop: cFinTop, colBot: cFinTop },
  ])

  // 2. Swept curved pectoral flippers (left & right).
  for (const s of [-1, 1] as const) {
    const td: V3 = [0, 0.94, 0.34 * s]
    addFoil([
      { lead: [0.195, -0.028, s * 0.062], trail: [0.1, -0.038, s * 0.062], thick: 0.013, thickDir: td, lag: 0, colTop: cFinTop, colBot: cFinBot },
      { lead: [0.145, -0.052, s * 0.105], trail: [0.075, -0.058, s * 0.1], thick: 0.0095, thickDir: td, lag: 0, colTop: cFinTop, colBot: cFinBot },
      { lead: [0.085, -0.078, s * 0.148], trail: [0.042, -0.08, s * 0.138], thick: 0.006, thickDir: td, lag: 0, colTop: cFinTop, colBot: cFinBot },
      { lead: [0.028, -0.098, s * 0.176], trail: [0.012, -0.098, s * 0.168], thick: 0.0025, thickDir: td, lag: 0, colTop: cFinTop, colBot: cFinBot },
      { lead: [0.006, -0.104, s * 0.183], trail: [0.004, -0.104, s * 0.18], thick: 0.0005, thickDir: td, lag: 0, colTop: cFinTop, colBot: cFinBot },
    ])
  }

  // 3. Horizontal crescent tail flukes with median notch (defining cetacean silhouette).
  for (const s of [-1, 1] as const) {
    const td: V3 = [0, 1, 0]
    addFoil([
      { lead: [-0.375, -0.008, s * 0.004], trail: [-0.462, -0.008, s * 0.003], thick: 0.011, thickDir: td, lag: 0.35, colTop: cDorsal, colBot: cFinBot },
      { lead: [-0.405, -0.008, s * 0.048], trail: [-0.478, -0.008, s * 0.042], thick: 0.008, thickDir: td, lag: 0.55, colTop: cDorsal, colBot: cFinBot },
      { lead: [-0.448, -0.008, s * 0.104], trail: [-0.494, -0.008, s * 0.094], thick: 0.005, thickDir: td, lag: 0.78, colTop: cFinTop, colBot: cFinBot },
      { lead: [-0.494, -0.008, s * 0.152], trail: [-0.514, -0.008, s * 0.142], thick: 0.0024, thickDir: td, lag: 0.94, colTop: cFinTop, colBot: cFinBot },
      { lead: [-0.522, -0.008, s * 0.168], trail: [-0.526, -0.008, s * 0.164], thick: 0.0005, thickDir: td, lag: 1.0, colTop: cFinTop, colBot: cFinBot },
    ])
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  geo.setAttribute('flex', new T.Float32BufferAttribute(flex, 3))
  return geo
}

// Wet-skin PBR material with per-instance spine arch, vertical fluke propulsion wave,
// and subtle turn curvature applied on the GPU (1 draw call for the whole pod).
function createDolphinMaterial(): T.MeshStandardMaterial {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.07,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute vec3 flex;
attribute vec4 anim;
` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
 float dU = flex.x;
 float dWave = anim.x - (0.35 - dU) * 5.6;
 float dSlopeY = clamp(-2.0 * anim.y * dU + anim.z * flex.y * 3.6 * cos(dWave), -0.78, 0.78);
 float dSlopeZ = clamp(2.0 * anim.w * dU, -0.5, 0.5);
 vec3 objectNormal = normalize(vec3(normal.x - normal.y * dSlopeY - normal.z * dSlopeZ, normal.y, normal.z));
`,
        )
        .replace(
          '#include <begin_vertex>',
          `
 float dArchY = -anim.y * (dU * dU - 0.08);
 float dBeatY = anim.z * flex.y * sin(dWave) + anim.z * flex.z * 0.16 * cos(dWave);
 float dDy = dArchY + dBeatY;
 float dDz = anim.w * (dU * dU - 0.06);
 float dDx = -0.22 * (dDy * dDy + dDz * dDz) * (dU < 0.0 ? -1.0 : 1.0);
 vec3 transformed = vec3(position.x + dDx, position.y + dDy, position.z + dDz);
`,
        )
  }
  mat.customProgramCacheKey = () => 'dolphins-body-v1'
  return mat
}

const NOISE = `
float dHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float dNoise(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(dHash(a),dHash(a+vec2(1.,0.)),b.x),mix(dHash(a+vec2(0.,1.)),dHash(a+1.),b.x),b.y);}
`

// Depth pull matching rescueScene.ts so surface wake & rings sit cleanly on the swell.
const PULL = `
vec4 dPull(vec4 mv,float amount){
 vec4 c=projectionMatrix*mv;float d=length(mv.xyz);
 vec4 q=projectionMatrix*vec4(mv.xyz*(1.-min(amount/max(d,.001),.3)),1.);
 c.z=q.z/q.w*c.w;return c;
}`

type WakeSlot = {
  active: boolean
  kind: number // 0 = thin foam wake streak, 1 = expanding breach/entry ring
  x: number
  z: number
  yaw: number
  len: number
  wid: number
  age: number
  life: number
  alpha: number
  seed: number
}

// Single instanced draw call for thin foam wakes and breach/re-entry foam rings.
function createWakePool() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  const place = new T.InstancedBufferAttribute(new Float32Array(WAKE_MAX * 4), 4)
  const shape = new T.InstancedBufferAttribute(new Float32Array(WAKE_MAX * 4), 4)
  const look = new T.InstancedBufferAttribute(new Float32Array(WAKE_MAX * 4), 4)
  place.setUsage(T.DynamicDrawUsage)
  shape.setUsage(T.DynamicDrawUsage)
  look.setUsage(T.DynamicDrawUsage)
  g.setAttribute('place', place)
  g.setAttribute('shape', shape)
  g.setAttribute('look', look)
  g.instanceCount = 0

  const uTime = { value: 0 }
  const uDusk = { value: 0 }
  const uFog = { value: 0 }

  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { uTime, uDusk, uFog },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
attribute vec4 place,shape,look;
varying vec2 uvw;varying vec3 world;varying vec4 meta;varying float range;
${PULL}
void main(){
 uvw=position.xz;
 meta=vec4(shape.z,shape.w,look.x,look.y);
 vec2 q=position.xz*shape.xy;
 float c=cos(place.w),s=sin(place.w);
 world=vec3(place.x+q.x*c-q.y*s,place.y,place.z+q.x*s+q.y*c);
 vec4 mv=viewMatrix*vec4(world,1.);
 range=length(mv.xyz);
 gl_Position=dPull(mv,clamp(range*.014,.35,3.6));
}`,
      fragmentShader: `
uniform float uTime,uDusk,uFog;
varying vec2 uvw;varying vec3 world;varying vec4 meta;varying float range;
${NOISE}
void main(){
 float age=meta.x,kind=meta.y,alpha=meta.z,seed=meta.w;
 vec2 p=world.xz;
 float a=0.;
 if(kind<.5){
  // Thin delicate foam wake ribbon matched to sea whitecaps.
  float along=1.-uvw.x*uvw.x;
  float taper=mix(.55,1.15,.5-.5*uvw.x);
  float across=abs(uvw.y)/max(.2,taper);
  float core=exp(-across*across*5.8);
  float twin=exp(-pow((across-.42)*4.5,2.))*.55;
  float lace=smoothstep(.26,.76,dNoise(p*2.3+vec2(seed,uTime*.18)));
  float fine=smoothstep(.35,.82,dNoise(p*4.8-vec2(uTime*.22,seed)));
  a=(core*(.55+.45*lace)+twin*fine)*smoothstep(0.,.45,along)*smoothstep(1.,.55,across);
  a*=smoothstep(0.,.12,age)*(1.-age)*(1.-age*.35);
 }else{
  // Crisp expanding surface ring + soft center froth on breach / re-entry.
  float rad=length(uvw);
  float r1=mix(.18,.88,pow(age,.72));
  float w1=mix(.13,.07,age);
  float ring=exp(-pow((rad-r1)/w1,2.))*(1.-age);
  float r2=mix(.06,.58,pow(age,.8));
  float ring2=exp(-pow((rad-r2)/.09,2.))*(1.-age)*.55;
  float froth=exp(-rad*rad*7.5)*pow(1.-age,1.8)*.75;
  float tex=.62+.52*dNoise(p*3.1+vec2(seed,uTime*.2));
  a=(ring+ring2+froth)*tex*smoothstep(1.,.82,rad)*smoothstep(0.,.06,age);
 }
 // Match sea.ts whitecap day/dusk palette seamlessly.
 vec3 col=mix(vec3(.88,.97,.995),vec3(.97,.78,.65),uDusk);
 float distFade=mix(1.,.28,smoothstep(110.,260.,range))*mix(1.,.55,uFog);
 a=clamp(a*alpha*distFade,0.,1.);
 if(a<.004)discard;
 gl_FragColor=vec4(col*a,a*.88);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 2

  const slots: WakeSlot[] = Array.from({ length: WAKE_MAX }, () => ({
    active: false,
    kind: 0,
    x: 0,
    z: 0,
    yaw: 0,
    len: 1,
    wid: 1,
    age: 0,
    life: 1,
    alpha: 0,
    seed: 0,
  }))
  let cursor = 0

  function clear() {
    for (let i = 0; i < WAKE_MAX; i++) slots[i].active = false
    g.instanceCount = 0
    mesh.visible = false
  }

  function spawn(
    kind: number,
    x: number,
    z: number,
    yaw: number,
    len: number,
    wid: number,
    life: number,
    alpha: number,
    seed: number,
  ) {
    const s = slots[cursor]
    cursor = (cursor + 1) % WAKE_MAX
    s.active = true
    s.kind = kind
    s.x = x
    s.z = z
    s.yaw = yaw
    s.len = len
    s.wid = wid
    s.age = 0
    s.life = life
    s.alpha = alpha
    s.seed = seed
  }

  function sync(time: number, dt: number, weather: Weather, dusk: boolean, visible: boolean): boolean {
    uTime.value = time
    uDusk.value = dusk ? 1 : 0
    uFog.value = weather === 'fog' ? 1 : 0

    let count = 0
    let alive = false
    for (let i = 0; i < WAKE_MAX; i++) {
      const s = slots[i]
      if (!s.active) continue
      if (dt > 0) {
        s.age += dt
        if (s.age >= s.life) {
          s.active = false
          continue
        }
      }
      alive = true
      if (!visible) continue
      const u = s.age / s.life
      const y = seaHeight(s.x, s.z, time, weather, MODE) + 0.04
      const grow = s.kind < 0.5 ? 1 + u * 0.48 : 1 + u * 0.25
      place.setXYZW(count, s.x, y, s.z, s.yaw)
      shape.setXYZW(count, (s.len * 0.5) * (s.kind < 0.5 ? 1 + u * 0.14 : grow), s.wid * 0.5 * grow, u, s.kind)
      look.setXYZW(count, s.alpha, s.seed, 0, 0)
      count++
    }
    g.instanceCount = count
    mesh.visible = visible && count > 0
    if (count > 0) {
      place.needsUpdate = shape.needsUpdate = look.needsUpdate = true
    }
    return alive
  }

  return { mesh, clear, spawn, sync }
}

type SplashDrop = {
  active: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  age: number
  life: number
  alpha: number
  seed: number
}

// Single instanced draw call for small ballistic breach & re-entry water spray.
function createSplashPool() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  const spot = new T.InstancedBufferAttribute(new Float32Array(SPLASH_MAX * 4), 4)
  const meta = new T.InstancedBufferAttribute(new Float32Array(SPLASH_MAX * 4), 4)
  spot.setUsage(T.DynamicDrawUsage)
  meta.setUsage(T.DynamicDrawUsage)
  g.setAttribute('spot', spot)
  g.setAttribute('meta', meta)
  g.instanceCount = 0

  const uDusk = { value: 0 }
  const uFog = { value: 0 }

  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { uDusk, uFog },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader: `
attribute vec4 spot,meta;
varying vec2 uvw;varying vec4 info;varying float range;
void main(){
 uvw=position.xy;info=meta;
 vec4 mv=viewMatrix*vec4(spot.xyz,1.);
 range=length(mv.xyz);
 vec2 sz=vec2(spot.w,spot.w*meta.w);
 gl_Position=projectionMatrix*vec4(mv.xyz+vec3(position.xy*sz,0.),1.);
}`,
      fragmentShader: `
uniform float uDusk,uFog;
varying vec2 uvw;varying vec4 info;varying float range;
${NOISE}
void main(){
 float r2=dot(uvw,uvw);
 if(r2>1.)discard;
 float alpha=info.x,seed=info.y,age=info.z;
 float soft=(1.-r2)*(1.-r2);
 float mist=.58+.62*dNoise(uvw*3.4+vec2(seed,age*2.2));
 float a=soft*mist*smoothstep(0.,.1,age)*(1.-age)*alpha;
 vec3 col=mix(vec3(.92,.985,1.),vec3(.98,.81,.68),uDusk);
 float distFade=mix(1.,.3,smoothstep(100.,240.,range))*mix(1.,.55,uFog);
 a=clamp(a*distFade,0.,1.);
 if(a<.004)discard;
 gl_FragColor=vec4(col*a,a*.82);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  const drops: SplashDrop[] = Array.from({ length: SPLASH_MAX }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0.4,
    age: 0,
    life: 0.6,
    alpha: 0,
    seed: 0,
  }))
  let cursor = 0

  function clear() {
    for (let i = 0; i < SPLASH_MAX; i++) drops[i].active = false
    g.instanceCount = 0
    mesh.visible = false
  }

  function burst(
    x: number,
    y: number,
    z: number,
    fwdX: number,
    fwdZ: number,
    speed: number,
    scale: number,
    entry: boolean,
    reduceFx: boolean,
    rng: () => number,
  ) {
    const count = reduceFx ? 3 : entry ? 7 : 5
    for (let i = 0; i < count; i++) {
      const d = drops[cursor]
      cursor = (cursor + 1) % SPLASH_MAX
      const ang = (i / count) * TAU + (rng() - 0.5) * 0.7
      const spread = (entry ? 1.35 : 1.0) * scale * (0.45 + rng() * 0.75)
      d.active = true
      d.x = x + Math.cos(ang) * 0.25 * scale
      d.y = y + 0.08
      d.z = z + Math.sin(ang) * 0.25 * scale
      d.vx = fwdX * speed * (entry ? 0.22 : 0.42) + Math.cos(ang) * spread
      d.vz = fwdZ * speed * (entry ? 0.22 : 0.42) + Math.sin(ang) * spread
      d.vy = (entry ? 2.55 : 2.1) * scale * (0.65 + rng() * 0.55)
      d.size = (entry ? 0.36 : 0.3) * scale * (0.75 + rng() * 0.5)
      d.age = 0
      d.life = (entry ? 0.62 : 0.52) + rng() * 0.2
      d.alpha = (entry ? 0.72 : 0.62) * (0.8 + rng() * 0.25)
      d.seed = rng() * 29
    }
  }

  function sync(dt: number, weather: Weather, dusk: boolean, visible: boolean): boolean {
    uDusk.value = dusk ? 1 : 0
    uFog.value = weather === 'fog' ? 1 : 0

    let count = 0
    let alive = false
    const grav = 9.4
    for (let i = 0; i < SPLASH_MAX; i++) {
      const d = drops[i]
      if (!d.active) continue
      if (dt > 0) {
        d.age += dt
        if (d.age >= d.life) {
          d.active = false
          continue
        }
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.z += d.vz * dt
        d.vy -= grav * dt
        d.vx *= 1 - Math.min(0.4, dt * 1.4)
        d.vz *= 1 - Math.min(0.4, dt * 1.4)
      }
      alive = true
      if (!visible) continue
      const u = d.age / d.life
      const sz = d.size * (0.72 + u * 0.95)
      const stretch = lerp(1.38, 0.92, u)
      spot.setXYZW(count, d.x, d.y, d.z, sz)
      meta.setXYZW(count, d.alpha, d.seed, u, stretch)
      count++
    }
    g.instanceCount = count
    mesh.visible = visible && count > 0
    if (count > 0) {
      spot.needsUpdate = meta.needsUpdate = true
    }
    return alive
  }

  return { mesh, clear, burst, sync }
}

type DolphinMember = {
  slot: number
  enabled: boolean
  presence: number // 0 = deep underwater, 1 = actively porpoising at surface
  x: number
  z: number
  yaw: number
  speed: number
  pitch: number
  roll: number
  turnBend: number
  cyclePhase: number // 0..1 repeating swim/porpoise cycle
  cycleCount: number
  cycleRate: number
  tailPhase: number
  prevRelY: number
  wakeTimer: number
  sizeMult: number
  swaySeed: number
  departDir: number
  placed: boolean
}

function landNear(x: number, z: number, margin: number): boolean {
  if (isLand(MODE, x, z, margin)) return true
  if (reefHeight(x, z) > 0.05) return true
  if (oceanHeight(x, z) > 0.05) return true
  // Explicit margin around reef cays & far island for clean deep-water clearance.
  for (let i = 0; i < REEF_ISLANDS.length; i++) {
    const isl = REEF_ISLANDS[i]
    if (Math.hypot(x - isl.x, z - isl.z) < Math.max(isl.rx, isl.rz) + margin + 6) return true
  }
  const farD = Math.hypot(x - FAR_ISLAND.x, z - FAR_ISLAND.z)
  if (farD < Math.max(FAR_ISLAND.rx, FAR_ISLAND.rz) + margin + 12) return true
  return false
}

// Smooth [0..1] open-sea eligibility factor:
// 0 inside the bay, harbor, coral reef lagoon, or near 해돋이섬 / any named spot;
// 1 throughout the wide empty-sea stretch (both directions bay <-> 해돋이섬 & open ocean).
function openSeaFactor(ship: Boat, nearby: string | null): number {
  if (nearby) return 0
  const x = ship.x
  const z = ship.z
  // Out of the bay / inner archipelago.
  const bay = smooth((Math.hypot(x, z) - 208) / 46)
  if (bay <= 0.001) return 0
  // Clear of harbor breakwater approach.
  const harbor = smooth((Math.hypot(x - HARBOR_ZONE.x, z - HARBOR_ZONE.z) - 172) / 40)
  if (harbor <= 0.001) return 0
  // Clear of Turtle Rock & coral reef shoals.
  const reef = smooth((Math.hypot(x - REEF_CENTER_X, z - REEF_CENTER_Z) - 96) / 38)
  if (reef <= 0.001) return 0
  // Naturally dip away well before arriving at 해돋이섬 (and rise again once leaving it).
  const far = smooth((Math.hypot(x - FAR_ISLAND.x, z - FAR_ISLAND.z) - 102) / 54)
  if (far <= 0.001) return 0
  // Clear of both duel islands explicitly.
  let isle = 1
  for (let i = 0; i < DUEL_ISLANDS.length; i++) {
    const isl = DUEL_ISLANDS[i]
    const d = Math.hypot(x - isl.x, z - isl.z)
    isle *= smooth((d - 108) / 36)
  }
  // Look slightly ahead of the bow so the pod dips before the ship approaches any shore.
  const aheadX = x + Math.cos(ship.yaw) * 34
  const aheadZ = z + Math.sin(ship.yaw) * 34
  const aheadClear = landNear(aheadX, aheadZ, 16) ? 0 : 1
  if (z > 250) {
    for (const isl of SOUTH_ISLANDS) {
      const room = Math.hypot(x - isl.x, z - isl.z) - Math.max(isl.rx, isl.rz)
      isle *= smooth((room - 42) / 44)
    }
  }
  return bay * harbor * reef * far * isle * aheadClear
}

// Ship-local bow-riding slot (fwd ahead of ship center, lat +starboard / -port).
// Chosen to stay well clear of every hull while remaining inside BOTH wide landscape
// and narrow portrait phone chase-camera viewports.
function writeSlotOffset(
  slot: number,
  sideFlip: number,
  halfL: number,
  halfB: number,
  time: number,
  seed: number,
  out: T.Vector2,
) {
  const beamPad = Math.max(2.35, halfB + 1.9)
  // Gentle organic surge and lateral weave so the pod feels alive, not glued to rails.
  const surge = Math.sin(time * 0.42 + seed) * 1.35
  const weave = Math.sin(time * 0.31 + seed * 1.7) * 0.65

  // Note: free-sail chase camera leans slightly to starboard-aft (quarter < 0),
  // so port side has extra horizontal room in narrow portrait while starboard stays snug.
  const tightStarboard = (lat: number) => (lat > 0 ? Math.min(lat, beamPad + 2.35) : lat)

  if (slot === 0) {
    // Lead dolphin: ahead and just off the bow wave.
    const lat = sideFlip >= 0 ? -(beamPad + 0.85) : beamPad + 0.8
    out.set(halfL + 5.8 + surge, tightStarboard(lat + weave * 0.7))
  } else if (slot === 1) {
    // Companion dolphin: alongside the bow wave, staggered slightly aft & outboard.
    const lat = sideFlip >= 0 ? -(beamPad + 2.15) : -(beamPad + 1.15)
    out.set(halfL * 0.37 + surge * 0.9, tightStarboard(lat + weave))
  } else {
    // Third dolphin: opposite bow quarter, framing the bow gracefully.
    const lat = sideFlip >= 0 ? beamPad + 1.1 : -(beamPad + 2.4)
    out.set(halfL + 2.9 - surge * 0.8, tightStarboard(lat - weave * 0.8))
  }
}

// Scene-local observations stay out of the voyage and network snapshots.
const greetings = new WeakMap<Rescue, number>()
export function dolphinGreeting(r: Rescue) {
  const at = greetings.get(r)
  return at !== undefined && r.world.time >= at && r.world.time - at < 6
}

export function createDolphins(scene: T.Scene) {
  type Assets = {
    root: T.Group
    podMesh: T.InstancedMesh
    animAttr: T.InstancedBufferAttribute
    wake: ReturnType<typeof createWakePool>
    splash: ReturnType<typeof createSplashPool>
  }

  let assets: Assets | null = null
  let attached = false
  let lastTime = -1
  let visitState: 'away' | 'active' = 'away'
  let greeted = false
  let visitTimer = 3.2
  let visitCount = 0
  let podSize = 3
  let sideFlip = 1
  let underwaySmooth = 0
  let fxAlive = false
  let rng = random(4219)

  // Pre-allocated scratch math objects (zero per-frame allocations).
  const tmpSlot = new T.Vector2()
  const tmpPos = new T.Vector3()
  const tmpScale = new T.Vector3()
  const tmpEuler = new T.Euler(0, 0, 0, 'YZX')
  const tmpQuat = new T.Quaternion()
  const tmpMat = new T.Matrix4()

  const members: DolphinMember[] = [0, 1, 2].map((slot) => ({
    slot,
    enabled: true,
    presence: 0,
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    pitch: 0,
    roll: 0,
    turnBend: 0,
    cyclePhase: slot * 0.34,
    cycleCount: slot,
    cycleRate: 0.28 + slot * 0.015,
    tailPhase: slot * 2.1,
    prevRelY: -5,
    wakeTimer: 0,
    sizeMult: slot === 0 ? 1.04 : slot === 1 ? 0.96 : 0.87,
    swaySeed: 1.3 + slot * 2.47,
    departDir: slot === 2 ? 1 : -1,
    placed: false,
  }))

  function ensureAssets(): Assets {
    if (assets) return assets
    const geo = buildDolphinGeometry()
    const animAttr = new T.InstancedBufferAttribute(new Float32Array(POD_MAX * 4), 4)
    animAttr.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('anim', animAttr)

    const mat = createDolphinMaterial()
    const podMesh = new T.InstancedMesh(geo, mat, POD_MAX)
    podMesh.frustumCulled = false
    podMesh.castShadow = false
    podMesh.receiveShadow = false
    podMesh.count = 0
    podMesh.visible = false

    const wake = createWakePool()
    const splash = createSplashPool()

    const root = new T.Group()
    root.add(podMesh, wake.mesh, splash.mesh)
    assets = { root, podMesh, animAttr, wake, splash }
    return assets
  }

  function reset() {
    lastTime = -1
    visitState = 'away'
    visitTimer = 2.8
    visitCount = 0
    podSize = 3
    sideFlip = 1
    underwaySmooth = 0
    fxAlive = false
    rng = random(4219)
    for (let i = 0; i < POD_MAX; i++) {
      const m = members[i]
      m.presence = 0
      m.placed = false
      m.prevRelY = -5
      m.wakeTimer = 0
      m.pitch = 0
      m.roll = 0
      m.turnBend = 0
      m.cyclePhase = i * 0.34
      m.cycleCount = i
    }
    if (assets) {
      assets.podMesh.count = 0
      assets.podMesh.visible = false
      assets.wake.clear()
      assets.splash.clear()
    }
  }

  function hide() {
    if (assets) {
      assets.root.visible = false
      assets.podMesh.count = 0
      assets.podMesh.visible = false
      assets.wake.clear()
      assets.splash.clear()
      if (attached) {
        assets.root.removeFromParent()
        attached = false
      }
    }
    for (let i = 0; i < POD_MAX; i++) {
      members[i].presence = 0
      members[i].placed = false
      members[i].prevRelY = -5
    }
    visitState = 'away'
    visitTimer = 2.8
    fxAlive = false
    lastTime = -1
  }

  function beginVisit(ship: Boat, time: number) {
    visitState = 'active'
    visitCount++
    greeted = false
    // Generous companionship through most of the empty-sea stretch (24-35s active).
    visitTimer = 24 + rng() * 11
    // Friendly pod of 2 or 3 dolphins (first visit 3, then organic 2-3 variety).
    podSize = visitCount === 1 ? 3 : rng() < 0.62 ? 3 : 2
    sideFlip = visitCount % 3 === 0 ? -1 : 1

    const profile = HULL_PROFILES[ship.ship]
    const fx = Math.cos(ship.yaw)
    const fz = Math.sin(ship.yaw)
    const rx = -fz
    const rz = fx

    for (let i = 0; i < POD_MAX; i++) {
      const m = members[i]
      m.enabled = i < podSize
      m.presence = 0
      m.cyclePhase = (0.14 + i * 0.31 + rng() * 0.08) % 1
      m.cycleCount = i
      m.cycleRate = 0.27 + (i === 2 ? 0.03 : i * 0.015) + rng() * 0.02
      m.tailPhase = rng() * TAU
      m.prevRelY = -5.4
      m.wakeTimer = 0
      m.departDir = i === 2 ? 1 : -1

      // Start smoothly submerged slightly outward & behind their bow slot so they glide up cleanly.
      writeSlotOffset(i, sideFlip, profile.halfLength, profile.maxHalfBeam, time, m.swaySeed, tmpSlot)
      const startFwd = tmpSlot.x - 4.5
      const startLat = tmpSlot.y + Math.sign(tmpSlot.y || -1) * 3.2
      m.x = ship.x + fx * startFwd + rx * startLat
      m.z = ship.z + fz * startFwd + rz * startLat
      m.yaw = ship.yaw
      m.speed = Math.max(3.5, ship.speed)
      m.pitch = 0.25
      m.roll = 0
      m.turnBend = 0
      m.placed = true
    }
  }

  function update(frame: DolphinFrame) {
    const { rescue, ship, time, weather, dusk, scoped, reduceFx } = frame
    const free = rescue.free
    if (!free) {
      hide()
      return
    }

    // The chart can stay open for minutes while the ship keeps moving.
    if (lastTime >= 0 && (time < lastTime - 0.01 || time - lastTime > 0.5)) {
      greetings.delete(rescue)
      reset()
    }
    const dt = lastTime < 0 ? 0 : clamp(frame.dt, 0, 0.1)
    lastTime = time

    // Strictly free sail, calm/fog only (no storm or typhoon), far out at sea.
    const weatherOk = weather === 'clear' || weather === 'fog'
    const seaOpen = weatherOk ? openSeaFactor(ship, free.nearby) : 0

    // Smoothly track whether the ship is underway (slowed/stopped ships let pod dip away).
    if (dt > 0) {
      const moving = smooth((ship.speed - 0.35) / 0.9)
      underwaySmooth += (moving - underwaySmooth) * (1 - Math.exp(-dt * 0.9))
    } else if (underwaySmooth === 0 && ship.speed > 0.6) {
      underwaySmooth = 1
    }

    const canVisit = weatherOk && seaOpen > 0.45 && underwaySmooth > 0.35

    // Check if any dolphin or fx is currently alive before deciding whether to allocate/draw.
    let anyActive = false
    for (let i = 0; i < POD_MAX; i++) {
      if (members[i].presence > 0.002) {
        anyActive = true
        break
      }
    }

    // Periodic visit scheduler (strictly on game-time dt; freezes cleanly on pause).
    if (dt > 0) {
      if (visitState === 'away') {
        if (canVisit) {
          visitTimer -= dt
          if (visitTimer <= 0) {
            beginVisit(ship, time)
            anyActive = true
          }
        } else {
          // Keep next greeting prompt once back in open sea (e.g. leaving bay or 해돋이섬).
          visitTimer = Math.min(visitTimer, 2.6 + rng() * 1.4)
        }
      } else {
        visitTimer -= dt
        // End visit naturally when timer expires, weather worsens, ship stops, or approaching arrival.
        if (visitTimer <= 0 || !weatherOk || seaOpen < 0.25 || underwaySmooth < 0.18) {
          visitState = 'away'
          // Short quiet breather (9-14s) so dolphins accompany most of the empty-sea stretch.
          visitTimer = 9 + rng() * 5
        }
      }
    }

    // When completely inactive and away (and no residual wake/spray fading out), 0 draw calls.
    if (!anyActive && visitState === 'away' && !fxAlive) {
      if (assets && assets.root.visible) {
        assets.root.visible = false
        assets.podMesh.count = 0
        assets.podMesh.visible = false
        assets.wake.clear()
        assets.splash.clear()
      }
      return
    }

    const a = ensureAssets()
    if (!attached) {
      scene.add(a.root)
      attached = true
    }

    // Never obstruct the captain's zoomed telescope view; remain fully visible in 감상 (hide UI).
    const renderVisible = !scoped
    a.root.visible = renderVisible

    const profile = HULL_PROFILES[ship.ship]
    const halfL = profile.halfLength
    const halfB = profile.maxHalfBeam
    // Recognizable on phone in both landscape & narrow portrait while proportional to ship & camera.
    const shipScale = lerp(0.84, 1.09, smooth((halfL - 7) / 9))
    const baseLen = 3.95 * shipScale

    const fx = Math.cos(ship.yaw)
    const fz = Math.sin(ship.yaw)
    const rx = -fz
    const rz = fx
    const speedFactor = smooth((ship.speed - 0.8) / 7.2)
    const boats = rescue.world.boats
    const craft = rescue.craft
    const range = SAIL_RANGE[weather]

    let drawnCount = 0

    for (let i = 0; i < POD_MAX; i++) {
      const m = members[i]
      if (!m.placed) continue

      const wantUp = visitState === 'active' && m.enabled && weatherOk && seaOpen > 0.25 && underwaySmooth > 0.18
      // Stagger emergence and diving across pod members so they glide up/down organically.
      const rateUp = 0.24 + i * 0.03
      const rateDown = 0.22 + (2 - i) * 0.03

      if (dt > 0) {
        const targetPresence = wantUp ? Math.min(1, seaOpen * 1.25) : 0
        if (m.presence < targetPresence) {
          m.presence = Math.min(targetPresence, m.presence + dt * rateUp)
        } else if (m.presence > targetPresence) {
          m.presence = Math.max(targetPresence, m.presence - dt * rateDown)
        }
      }

      if (m.presence <= 0.002 && !wantUp) {
        m.presence = 0
        continue
      }

      // Compute desired world-space target alongside bow & ahead.
      writeSlotOffset(i, sideFlip, halfL, halfB, time, m.swaySeed, tmpSlot)
      // When diving away (departing or approaching land), veer gently outward from the bow.
      const departOut = (1 - smooth(m.presence)) * (visitState === 'away' ? 5.5 : 2.5)
      const desiredFwd = tmpSlot.x - (1 - smooth(m.presence)) * 2.2
      const desiredLat = tmpSlot.y + Math.sign(tmpSlot.y || m.departDir) * departOut

      let tx = ship.x + fx * desiredFwd + rx * desiredLat
      let tz = ship.z + fz * desiredFwd + rz * desiredLat

      // Integrate smooth world-space swimming toward moving target slot (accounts for course & speed).
      if (dt > 0) {
        const dx = tx - m.x
        const dz = tz - m.z
        const dist = Math.hypot(dx, dz)

        // If ship jumped / teleported far away (e.g. resync), reset gently underwater.
        if (dist > 65) {
          m.x = tx
          m.z = tz
          m.yaw = ship.yaw
          m.presence = 0
          m.prevRelY = -5.4
          continue
        }

        // Blend target heading between ship course and catching up to the bow slot.
        const toTargetYaw = dist > 0.25 ? Math.atan2(dz, dx) : ship.yaw
        const pullWeight = smooth((dist - 0.6) / 6.5) * 0.72
        const desiredYaw = ship.yaw + wrap(toTargetYaw - ship.yaw) * pullWeight
        const yawErr = wrap(desiredYaw - m.yaw)
        const maxTurn = (1.65 + speedFactor * 0.9) * dt
        const dYaw = clamp(yawErr * Math.min(1, dt * 3.2), -maxTurn, maxTurn)
        m.yaw = wrap(m.yaw + dYaw)

        const turnRate = dt > 1e-4 ? dYaw / dt : 0
        const targetBend = clamp(turnRate * 0.14, -0.18, 0.18)
        m.turnBend += (targetBend - m.turnBend) * (1 - Math.exp(-dt * 6))

        // Match ship speed along its course, surging smoothly if slightly behind.
        const fwdErr = dx * fx + dz * fz
        const targetSpeed = clamp(ship.speed + clamp(fwdErr * 0.55, -2.0, 3.6), 0.6, 13.5)
        m.speed += (targetSpeed - m.speed) * (1 - Math.exp(-dt * 3.2))

        m.x += Math.cos(m.yaw) * m.speed * dt
        m.z += Math.sin(m.yaw) * m.speed * dt
      }

      // Strict hull & land avoidance: NEVER cross any ship hull (solo or family) or land!
      let hazardDive = 0
      for (let bi = 0; bi < boats.length; bi++) {
        const boat = boats[bi]
        const bp = HULL_PROFILES[boat.ship]
        const bc = Math.cos(boat.yaw)
        const bs = Math.sin(boat.yaw)
        const relX = m.x - boat.x
        const relZ = m.z - boat.z
        const lx = relX * bc + relZ * bs
        const lz = -relX * bs + relZ * bc
        // Generous capsule clearance around hull length & beam.
        const safeL = bp.halfLength + 2.6
        const safeB = bp.maxHalfBeam + 2.2
        if (Math.abs(lx) < safeL + 2.4 && Math.abs(lz) < safeB + 2.4) {
          const nx = lx / safeL
          const nz = lz / safeB
          const ell = Math.hypot(nx, nz)
          if (ell < 1.35) {
            // Smoothly dive & deflect laterally away from the ship hull.
            hazardDive = Math.max(hazardDive, smooth((1.35 - ell) / 0.45))
            if (ell < 1.08 && dt > 0) {
              const pushSide = lz >= 0 ? 1 : -1
              const push = (1.08 - ell) * safeB * Math.min(1, dt * 6.5)
              m.x += -bs * pushSide * push
              m.z += bc * pushSide * push
            }
          }
        }
      }
      // Also stay clear of the fishing craft.
      const craftDist = Math.hypot(m.x - craft.x, m.z - craft.z)
      if (craftDist < 9.5) {
        hazardDive = Math.max(hazardDive, smooth((9.5 - craftDist) / 4))
      }
      // Stay clear of any land or reef shore (current spot & short lookahead).
      const lookX = m.x + Math.cos(m.yaw) * 10
      const lookZ = m.z + Math.sin(m.yaw) * 10
      if (landNear(m.x, m.z, 9) || landNear(lookX, lookZ, 8)) {
        hazardDive = 1
      }
      // Fade cleanly near weather visibility range (e.g. thick fog).
      const shipDist = Math.hypot(m.x - ship.x, m.z - ship.z)
      const visMask = smooth((range - shipDist) / 28)

      // Advance graceful porpoising swim cycle & vertical fluke strokes.
      const cadence = m.cycleRate * (0.82 + 0.34 * speedFactor)
      if (dt > 0) {
        const nextPhase = m.cyclePhase + dt * cadence
        if (nextPhase >= 1) {
          m.cycleCount++
          m.cyclePhase = nextPhase % 1
        } else {
          m.cyclePhase = nextPhase
        }
        // Vertical tail fluke beats faster during underwater thrust & launch, glides at apex.
        const airborne = m.cyclePhase > 0.38 && m.cyclePhase < 0.62
        const strokeFreq = (airborne ? 5.2 : 10.5) * (0.82 + 0.38 * speedFactor)
        m.tailPhase = (m.tailPhase + dt * strokeFreq) % (TAU * 64)
      }

      // C1-continuous realistic porpoising trajectory (zero discontinuity at p=0 wrap):
      // p = 0.00: bottom of underwater glide (level, pitch = 0; cycleCount flips cleanly here)
      // p = 0.31..0.69: parabolic breach arc (alternating graceful leaps & sleek dorsal rolls)
      // p = 0.69..1.00..0.31: continuous submerged propulsion glide
      const p = m.cyclePhase
      // Roughly 2 out of 3 cycles are full clear-water porpoise leaps; 1 in 3 is a sleek surface roll.
      const fullLeap = (m.cycleCount + i) % 3 !== 2
      const leapH = fullLeap
        ? (1.42 + 0.56 * speedFactor) * shipScale * (0.94 + (i === 0 ? 0.1 : 0))
        : (0.42 + 0.18 * speedFactor) * shipScale
      const launchPitch = Math.atan(
        ((4 * leapH) / Math.max(2.6, (m.speed * 0.38) / cadence)) * 1.15,
      )

      let arcRelY = 0
      let arcPitch = 0
      let spineArch = 0
      let tailAmp = 0.085
      let playfulRoll = 0

      if (p >= 0.31 && p < 0.69) {
        // Parabolic breach / porpoising arc cleanly above the waves.
        const u = (p - 0.31) / 0.38
        arcRelY = 4 * u * (1 - u) * leapH - 0.14
        // Exact derivative slope for lifelike nose-up launch -> level apex -> nose-down entry.
        const slope = (4 * (1 - 2 * u) * leapH) / Math.max(2.6, (m.speed * 0.38) / cadence)
        arcPitch = Math.atan(slope * 1.15)
        // Graceful convex dolphin arch peaking smoothly over the crest of the jump.
        const apex = Math.sin(u * Math.PI)
        spineArch = apex * (fullLeap ? 0.24 : 0.15)
        // Relax tail beat slightly at apex for streamlined airborne grace.
        tailAmp = lerp(0.085, 0.036, apex)
        // Subtle playful bank so sunlight catches the pale pearly belly.
        playfulRoll = apex * (fullLeap ? 0.19 : 0.1) * (i === 2 ? -1 : 1)
      } else {
        // Continuous underwater glide from entry (0.69) through wrap (0.0) to exit (0.31).
        const uSub = p >= 0.69 ? (p - 0.69) / 0.62 : (p + 0.31) / 0.62
        const dip = Math.sin(uSub * Math.PI)
        arcRelY = -0.14 - dip * 0.86
        arcPitch = -Math.cos(uSub * Math.PI) * launchPitch
        spineArch = -0.12 * dip
        tailAmp = 0.092 + 0.03 * smooth((uSub - 0.55) / 0.45)
        playfulRoll = dip * 0.05 * (i === 2 ? -1 : 1)
      }

      // Smooth underwater emergence / dive-away envelope (zero popping!).
      const env = smooth(m.presence) * (1 - hazardDive) * visMask
      const diveDepth = (1 - env) * 5.2
      const relY = arcRelY - diveDepth

      // Tilt nose upward while rising from depth and smoothly downward while dipping away.
      const envPitch =
        env < 0.98
          ? wantUp && hazardDive < 0.2
            ? 0.28 * (1 - env)
            : -0.36 * (1 - env)
          : 0
      const targetPitch = clamp(arcPitch * env + envPitch, -0.62, 0.6)
      const targetRoll = clamp(playfulRoll * env - m.turnBend * 1.25, -0.42, 0.42)

      if (dt > 0) {
        const smoothK = 1 - Math.exp(-dt * 9)
        m.pitch += (targetPitch - m.pitch) * smoothK
        m.roll += (targetRoll - m.roll) * smoothK
      }

      const seaY = seaHeight(m.x, m.z, time, weather, MODE)
      const worldY = seaY + relY

      // Trigger small crisp splash & foam ring at exact surface breach & re-entry crossings.
      if (dt > 0 && env > 0.45 && renderVisible) {
        const dfx = Math.cos(m.yaw)
        const dfz = Math.sin(m.yaw)
        const crossedOut = m.prevRelY <= 0.04 && relY > 0.04
        const crossedIn = m.prevRelY >= 0.04 && relY < 0.04
        if (crossedOut) {
          if (!greeted && wantUp && weatherOk) {
            greetings.set(rescue, time)
            greeted = true
          }
          const sx = m.x + dfx * 0.4 * shipScale
          const sz = m.z + dfz * 0.4 * shipScale
          a.wake.spawn(1, sx, sz, m.yaw, 2.5 * shipScale, 2.5 * shipScale, 1.35, 0.58, rng() * 20)
          a.splash.burst(sx, seaY, sz, dfx, dfz, m.speed, shipScale * 0.92, false, reduceFx, rng)
        } else if (crossedIn) {
          const sx = m.x + dfx * 0.65 * shipScale
          const sz = m.z + dfz * 0.65 * shipScale
          a.wake.spawn(1, sx, sz, m.yaw, 2.9 * shipScale, 2.9 * shipScale, 1.55, 0.66, rng() * 20)
          a.splash.burst(sx, seaY, sz, dfx, dfz, m.speed, shipScale, true, reduceFx, rng)
        }

        // Thin lacy foam wake trailing when swimming near/through the surface.
        m.wakeTimer -= dt
        if (relY > -0.5 && relY < 0.32 && m.wakeTimer <= 0) {
          m.wakeTimer = reduceFx ? 0.24 : 0.14
          const wx = m.x - dfx * 0.85 * shipScale
          const wz = m.z - dfz * 0.85 * shipScale
          a.wake.spawn(
            0,
            wx,
            wz,
            m.yaw,
            (2.8 + speedFactor * 1.4) * shipScale,
            (0.95 + speedFactor * 0.25) * shipScale,
            2.1,
            0.46 * env,
            rng() * 30,
          )
        }
      }
      if (dt > 0) {
        m.prevRelY = relY
      }

      // Cull dolphins deeply submerged below the opaque ocean surface.
      if (relY < -3.9 || !renderVisible) continue

      const len = baseLen * m.sizeMult
      tmpPos.set(m.x, worldY, m.z)
      tmpEuler.set(m.roll, -m.yaw, m.pitch, 'YZX')
      tmpQuat.setFromEuler(tmpEuler)
      tmpScale.set(len, len, len)
      tmpMat.compose(tmpPos, tmpQuat, tmpScale)

      a.podMesh.setMatrixAt(drawnCount, tmpMat)
      a.animAttr.setXYZW(drawnCount, m.tailPhase, spineArch, tailAmp, m.turnBend)
      drawnCount++
    }

    a.podMesh.count = drawnCount
    a.podMesh.visible = renderVisible && drawnCount > 0
    if (drawnCount > 0) {
      a.podMesh.instanceMatrix.needsUpdate = true
      a.animAttr.needsUpdate = true
    }

    const wakeAlive = a.wake.sync(time, dt, weather, dusk, renderVisible)
    const splashAlive = a.splash.sync(dt, weather, dusk, renderVisible)
    fxAlive = wakeAlive || splashAlive
  }

  return { update, hide, reset }
}
