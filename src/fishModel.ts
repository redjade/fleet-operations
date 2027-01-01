import * as T from 'three'
import type { FishSpecies } from './fishBook'

type FishShape = FishSpecies['shape']

export type HeroFishHandle = {
  root: T.Group
  spanX: number
  spanY: number
  mouthLocal: T.Vector3
  update: (time: number, intensity?: number) => void
  dispose: () => void
}

export type ShadowFishHandle = {
  root: T.Group
  update: (time: number, thrash: number) => void
  dispose: () => void
}

type SpeciesSeed = {
  dorsalScale: number
  tailFork: number
  bodyFullness: number
  snoutTaper: number
  patternShift: number
  barCount: number
  spotSeed: number
}

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (e0: number, e1: number, x: number) => {
  const u = clamp((x - e0) / (e1 - e0), 0, 1)
  return u * u * (3 - 2 * u)
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 1
}

function makeRng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function speciesSeed(id: string): SpeciesSeed {
  const rng = makeRng(hashString(id))
  return {
    dorsalScale: lerp(0.92, 1.12, rng()),
    tailFork: lerp(0.9, 1.12, rng()),
    bodyFullness: lerp(0.94, 1.07, rng()),
    snoutTaper: lerp(0.92, 1.08, rng()),
    patternShift: rng() * 10,
    barCount: 6 + Math.floor(rng() * 4),
    spotSeed: Math.floor(rng() * 100000) + 17,
  }
}

type BodySample = {
  x: number
  dorsalY: number
  ventralY: number
  halfW: number
  gillStep: number
}

// Anatomical centerline profile from u = 0 (snout tip) to u = 1 (caudal peduncle).
// Local +X = head/snout, -X = tail, +Y = dorsal, +Z = viewer-facing flank.
function sampleBody(u: number, shape: FishShape, s: SpeciesSeed): BodySample {
  const x = lerp(0.5, -0.5, u)
  let dorsalY = 0.12
  let ventralY = -0.1
  let halfW = 0.08

  if (shape === 'slender') {
    const env = Math.pow(Math.sin(Math.pow(u, 0.84) * Math.PI), 0.72)
    const ped = 0.022 * Math.pow(u, 2.2)
    dorsalY = (0.098 * env + ped) * s.bodyFullness
    ventralY = -(0.09 * env + ped) * s.bodyFullness
    halfW = (0.068 * Math.pow(Math.sin(Math.pow(u, 0.88) * Math.PI), 0.78) + 0.011 * u) * s.bodyFullness
  } else if (shape === 'deep') {
    const rise = Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.66)
    const forehead = Math.pow(smoothstep(0, 0.3, u), 0.75) * (1 - smoothstep(0.68, 1.0, u))
    const ped = 0.036 * smoothstep(0.75, 1.0, u)
    dorsalY = (0.215 * rise + 0.038 * forehead + ped) * s.bodyFullness
    ventralY = -(0.185 * Math.pow(Math.sin(Math.pow(u, 0.8) * Math.PI), 0.72) + ped * 0.9) * s.bodyFullness
    halfW = (0.088 * Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.82) + 0.012 * u) * s.bodyFullness
  } else if (shape === 'tuna') {
    const bulge = Math.pow(Math.sin(Math.pow(u, 0.76) * Math.PI), 0.62)
    const tailPinch = 1 - 0.82 * smoothstep(0.62, 0.99, u)
    dorsalY = (0.155 * bulge * (0.35 + 0.65 * tailPinch) + 0.018) * s.bodyFullness
    ventralY = -(0.148 * bulge * (0.35 + 0.65 * tailPinch) + 0.017) * s.bodyFullness
    halfW = (0.118 * bulge * (0.28 + 0.72 * tailPinch) + 0.014) * s.bodyFullness
  } else if (shape === 'bill') {
    const shoulder = Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.68)
    const tailPinch = 1 - 0.78 * smoothstep(0.58, 0.99, u)
    dorsalY = (0.135 * shoulder * (0.3 + 0.7 * tailPinch) + 0.018) * s.bodyFullness
    ventralY = -(0.105 * shoulder * (0.32 + 0.68 * tailPinch) + 0.016) * s.bodyFullness
    halfW = (0.082 * shoulder * (0.3 + 0.7 * tailPinch) + 0.012) * s.bodyFullness
  } else if (shape === 'flat') {
    const oval = Math.pow(Math.sin(Math.pow(u, 0.88) * Math.PI), 0.64)
    const ped = 0.042 * smoothstep(0.82, 1.0, u)
    dorsalY = (0.21 * oval + ped) * s.bodyFullness
    ventralY = -(0.2 * oval + ped) * s.bodyFullness
    halfW = (0.046 * Math.pow(Math.sin(Math.pow(u, 0.9) * Math.PI), 0.72) + 0.008) * s.bodyFullness
  } else {
    // rock: stout, chunky reef/rockfish silhouette
    const bulk = Math.pow(Math.sin(Math.pow(u, 0.74) * Math.PI), 0.58)
    const jaw = 0.032 * smoothstep(0.02, 0.14, u) * (1 - smoothstep(0.24, 0.45, u))
    const ped = 0.052 * smoothstep(0.76, 1.0, u)
    dorsalY = (0.172 * bulk + 0.024 * jaw + ped) * s.bodyFullness
    ventralY = -(0.15 * bulk + 0.035 * jaw + ped * 0.9) * s.bodyFullness
    halfW = (0.112 * bulk + 0.018 * u) * s.bodyFullness
  }

  // Smooth snout taper at u -> 0
  const nose = smoothstep(0, 0.065 * s.snoutTaper, u)
  const tipScale = lerp(0.14, 1.0, Math.pow(nose, 0.65))
  dorsalY *= tipScale
  ventralY *= tipScale
  halfW *= lerp(0.16, 1.0, Math.pow(nose, 0.7))

  // Subtle operculum (gill cover) sculptural groove around u ~ 0.245
  const gillU = shape === 'rock' ? 0.28 : shape === 'flat' ? 0.22 : 0.245
  const gillDist = Math.abs(u - gillU)
  const gillStep = Math.exp(-Math.pow(gillDist / 0.017, 2)) * (u > gillU ? -0.045 : 0.03)

  return { x, dorsalY, ventralY, halfW, gillStep }
}

function buildBodyGeometry(shape: FishShape, s: SpeciesSeed): T.BufferGeometry {
  const segsU = 34
  const segsV = 24
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let iu = 0; iu <= segsU; iu++) {
    const rawU = iu / segsU
    // Slight non-linear clustering near head & peduncle for crisp silhouette detail
    const u =
      rawU < 0.25
        ? rawU * 0.92
        : rawU > 0.85
          ? 0.85 + (rawU - 0.85) * 1.0
          : lerp(0.23, 0.85, (rawU - 0.25) / 0.6)
    const st = sampleBody(clamp(u, 0, 1), shape, s)
    const midY = (st.dorsalY + st.ventralY) * 0.5
    const halfH = Math.max(0.004, (st.dorsalY - st.ventralY) * 0.5)

    for (let iv = 0; iv <= segsV; iv++) {
      const vFrac = iv / segsV
      const theta = vFrac * TAU
      const ct = Math.cos(theta) // +1 dorsal, -1 ventral
      const stSin = Math.sin(theta) // +1 viewer flank (+Z), -1 far flank (-Z)

      // Superellipse flank fullness (sharper dorsal ridge, fuller mid-flank)
      const expY = ct >= 0 ? 0.92 : 0.98
      const expZ = shape === 'flat' ? 0.82 : 0.9
      const sy = Math.sign(ct) * Math.pow(Math.abs(ct), expY)
      let sz = Math.sign(stSin) * Math.pow(Math.abs(stSin), expZ)

      // Flatfish: slightly arched pigmented upper (+Z) side, flatter pale (-Z) underside
      if (shape === 'flat' && sz < 0) {
        sz *= 0.48
      }

      // Gill cover sculpt on mid-flank
      const flankMask = Math.pow(Math.abs(stSin), 0.7) * (1 - 0.55 * ct * ct)
      const gillMod = 1 + st.gillStep * flankMask

      // Subtle mouth crease near snout ventral edge
      const mouthMask =
        smoothstep(0.0, 0.02, u) *
        (1 - smoothstep(0.055, 0.11, u)) *
        smoothstep(-0.08, -0.55, ct)
      const mouthIndent = 1 - 0.16 * mouthMask

      // Lateral caudal keel for tuna/bill
      const keel =
        (shape === 'tuna' || shape === 'bill')
          ? smoothstep(0.76, 0.96, u) * Math.pow(Math.abs(stSin), 5) * 0.012
          : 0

      const py = midY + sy * halfH * mouthIndent
      const pz = sz * st.halfW * gillMod + Math.sign(stSin) * keel

      positions.push(st.x, py, pz)
      // Symmetric flank UV: u along length, v=1 at dorsal, v=0 at ventral
      uvs.push(clamp(u, 0, 1), 0.5 + 0.5 * ct)
    }
  }

  const row = segsV + 1
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * row + iv
      const b = (iu + 1) * row + iv
      const c = (iu + 1) * row + (iv + 1)
      const d = iu * row + (iv + 1)
      indices.push(a, b, d, b, c, d)
    }
  }

  // Cap snout & tail peduncle cleanly
  const snoutCenterIdx = positions.length / 3
  const st0 = sampleBody(0, shape, s)
  positions.push(st0.x + 0.012, (st0.dorsalY + st0.ventralY) * 0.5, 0)
  uvs.push(0, 0.5)
  for (let iv = 0; iv < segsV; iv++) {
    indices.push(snoutCenterIdx, iv + 1, iv)
  }

  const tailCenterIdx = positions.length / 3
  const st1 = sampleBody(1, shape, s)
  positions.push(st1.x - 0.01, (st1.dorsalY + st1.ventralY) * 0.5, 0)
  uvs.push(1, 0.5)
  const tailBase = segsU * row
  for (let iv = 0; iv < segsV; iv++) {
    indices.push(tailCenterIdx, tailBase + iv, tailBase + iv + 1)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Elongated marlin/swordfish spear rostrum attached smoothly at the snout.
function buildBillGeometry(s: SpeciesSeed): T.BufferGeometry {
  const segsU = 12
  const segsV = 10
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const st0 = sampleBody(0.03, 'bill', s)
  const baseY = st0.dorsalY * 0.25
  const billLen = 0.36 * s.snoutTaper

  for (let iu = 0; iu <= segsU; iu++) {
    const f = iu / segsU
    const x = lerp(0.46, 0.5 + billLen, f)
    const rY = lerp(0.024, 0.0028, Math.pow(f, 0.72))
    const rZ = lerp(0.02, 0.0024, Math.pow(f, 0.72))
    const yOff = baseY + Math.sin(f * Math.PI * 0.5) * 0.008
    for (let iv = 0; iv <= segsV; iv++) {
      const th = (iv / segsV) * TAU
      positions.push(x, yOff + Math.cos(th) * rY, Math.sin(th) * rZ)
      uvs.push(0.02 * (1 - f), 0.55 + 0.35 * Math.cos(th))
    }
  }
  const row = segsV + 1
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * row + iv
      const b = (iu + 1) * row + iv
      const c = (iu + 1) * row + (iv + 1)
      const d = iu * row + (iv + 1)
      indices.push(a, d, b, b, d, c)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

type FinStrip = {
  baseX: number[]
  baseY: number[]
  tipX: number[]
  tipY: number[]
  zOffset?: number
  zTipOffset?: number
}

// Creates a double-layered thin organic fin ribbon along base->tip curve pairs.
function buildFinMeshGeometry(strips: FinStrip[]): T.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  let vOffset = 0
  for (const strip of strips) {
    const n = strip.baseX.length
    const rows = 4
    const z0 = strip.zOffset ?? 0
    const z1 = strip.zTipOffset ?? z0

    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1)
      for (let r = 0; r <= rows; r++) {
        const v = r / rows
        const x = lerp(strip.baseX[i], strip.tipX[i], v)
        const y = lerp(strip.baseY[i], strip.tipY[i], v)
        // Subtle membrane camber for realistic 3D light catch
        const camber = Math.sin(v * Math.PI) * 0.0045 * Math.sin(u * Math.PI)
        const z = lerp(z0, z1, v) + camber
        positions.push(x, y, z)
        uvs.push(u, v)
      }
    }

    const stride = rows + 1
    for (let i = 0; i < n - 1; i++) {
      for (let r = 0; r < rows; r++) {
        const a = vOffset + i * stride + r
        const b = vOffset + (i + 1) * stride + r
        const c = vOffset + (i + 1) * stride + (r + 1)
        const d = vOffset + i * stride + (r + 1)
        indices.push(a, b, d, b, c, d)
      }
    }
    vOffset += n * stride
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildMedianFinsGeometry(
  shape: FishShape,
  s: SpeciesSeed,
): T.BufferGeometry {
  const strips: FinStrip[] = []

  const makeEdgeFin = (
    uStart: number,
    uEnd: number,
    steps: number,
    side: 'dorsal' | 'ventral',
    heightFn: (f: number) => number,
    sweepFn: (f: number) => number,
  ) => {
    const baseX: number[] = []
    const baseY: number[] = []
    const tipX: number[] = []
    const tipY: number[] = []
    const sign = side === 'dorsal' ? 1 : -1
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      const u = lerp(uStart, uEnd, f)
      const st = sampleBody(u, shape, s)
      const by = side === 'dorsal' ? st.dorsalY * 0.94 : st.ventralY * 0.94
      const h = Math.max(0.004, heightFn(f) * s.dorsalScale)
      baseX.push(st.x)
      baseY.push(by)
      tipX.push(st.x - sweepFn(f))
      tipY.push(by + sign * h)
    }
    strips.push({ baseX, baseY, tipX, tipY })
  }

  // Dorsal & anal fins by anatomical archetype
  if (shape === 'slender') {
    // Twin dorsal fins
    makeEdgeFin(
      0.34,
      0.56,
      10,
      'dorsal',
      (f) => 0.1 * Math.pow(Math.sin(f * Math.PI), 0.65) * (1 - 0.35 * f),
      (f) => 0.055 * Math.sin(f * Math.PI) + 0.03 * f,
    )
    makeEdgeFin(
      0.64,
      0.83,
      9,
      'dorsal',
      (f) => 0.078 * Math.pow(Math.sin(f * Math.PI), 0.7) * (1 - 0.28 * f),
      (f) => 0.045 * Math.sin(f * Math.PI) + 0.025 * f,
    )
    // Anal fin
    makeEdgeFin(
      0.62,
      0.84,
      9,
      'ventral',
      (f) => 0.075 * Math.pow(Math.sin(f * Math.PI), 0.7) * (1 - 0.3 * f),
      (f) => 0.042 * Math.sin(f * Math.PI) + 0.02 * f,
    )
    // Pelvic fin
    makeEdgeFin(
      0.31,
      0.44,
      6,
      'ventral',
      (f) => 0.068 * Math.pow(Math.sin(f * Math.PI), 0.75),
      (f) => 0.05 * Math.sin(f * Math.PI) + 0.025,
    )
  } else if (shape === 'deep') {
    // Long proud continuous spiny-to-soft dorsal
    makeEdgeFin(
      0.24,
      0.86,
      18,
      'dorsal',
      (f) => {
        const front = 0.115 * Math.pow(Math.sin(Math.min(1, f * 1.4) * Math.PI), 0.6)
        const rear = 0.088 * Math.pow(Math.sin(Math.max(0, (f - 0.25) / 0.75) * Math.PI), 0.7)
        return Math.max(front, rear) * (0.94 + 0.06 * Math.sin(f * 26))
      },
      (f) => 0.045 + 0.05 * f,
    )
    makeEdgeFin(
      0.55,
      0.86,
      12,
      'ventral',
      (f) => 0.1 * Math.pow(Math.sin(f * Math.PI), 0.65) * (1 - 0.22 * f),
      (f) => 0.045 + 0.045 * f,
    )
    makeEdgeFin(
      0.29,
      0.43,
      7,
      'ventral',
      (f) => 0.095 * Math.pow(Math.sin(f * Math.PI), 0.72),
      (f) => 0.065 * (0.4 + 0.6 * f),
    )
  } else if (shape === 'tuna') {
    // First triangular spiny dorsal + falcate second dorsal
    makeEdgeFin(
      0.27,
      0.5,
      10,
      'dorsal',
      (f) => 0.115 * Math.pow(1 - f, 0.75) * smoothstep(0, 0.15, f),
      (f) => 0.04 + 0.055 * f,
    )
    makeEdgeFin(
      0.54,
      0.69,
      9,
      'dorsal',
      (f) => 0.132 * Math.pow(Math.sin(f * Math.PI), 0.52) * (1 - 0.45 * f),
      (f) => 0.075 * Math.pow(f, 0.65) + 0.03,
    )
    // Falcate anal fin
    makeEdgeFin(
      0.57,
      0.71,
      9,
      'ventral',
      (f) => 0.122 * Math.pow(Math.sin(f * Math.PI), 0.55) * (1 - 0.42 * f),
      (f) => 0.07 * Math.pow(f, 0.65) + 0.028,
    )
    // Characteristic tuna dorsal & ventral finlets
    for (let k = 0; k < 6; k++) {
      const fu0 = lerp(0.715, 0.92, k / 6)
      const fu1 = fu0 + 0.025
      const sz = lerp(0.03, 0.017, k / 5)
      makeEdgeFin(fu0, fu1, 3, 'dorsal', (f) => sz * Math.sin(f * Math.PI), () => 0.018)
      makeEdgeFin(fu0, fu1, 3, 'ventral', (f) => sz * 0.92 * Math.sin(f * Math.PI), () => 0.018)
    }
    makeEdgeFin(
      0.28,
      0.4,
      5,
      'ventral',
      (f) => 0.068 * Math.sin(f * Math.PI),
      (f) => 0.05 + 0.03 * f,
    )
  } else if (shape === 'bill') {
    // Dramatic tall sail-like sickle dorsal crest
    makeEdgeFin(
      0.19,
      0.78,
      20,
      'dorsal',
      (f) => {
        const peak = Math.exp(-Math.pow((f - 0.22) / 0.26, 2))
        const sail = 0.23 * peak + 0.08 * Math.pow(Math.sin(f * Math.PI), 0.7)
        return sail * smoothstep(0, 0.07, f) * (1 - 0.55 * smoothstep(0.65, 1, f))
      },
      (f) => 0.05 + 0.085 * f,
    )
    makeEdgeFin(
      0.8,
      0.92,
      6,
      'dorsal',
      (f) => 0.052 * Math.sin(f * Math.PI),
      (f) => 0.035 + 0.02 * f,
    )
    makeEdgeFin(
      0.56,
      0.74,
      9,
      'ventral',
      (f) => 0.112 * Math.pow(Math.sin(f * Math.PI), 0.58) * (1 - 0.4 * f),
      (f) => 0.06 + 0.045 * f,
    )
    // Slender pelvic streamers
    makeEdgeFin(
      0.26,
      0.34,
      6,
      'ventral',
      (f) => 0.135 * Math.pow(Math.sin(f * Math.PI), 0.65),
      (f) => 0.11 + 0.06 * f,
    )
  } else if (shape === 'flat') {
    // Continuous flowing flatfish dorsal & ventral fin fringes
    makeEdgeFin(
      0.11,
      0.95,
      22,
      'dorsal',
      (f) => 0.072 * Math.pow(Math.sin(f * Math.PI), 0.52),
      (f) => 0.025 + 0.03 * f,
    )
    makeEdgeFin(
      0.18,
      0.95,
      20,
      'ventral',
      (f) => 0.068 * Math.pow(Math.sin(f * Math.PI), 0.52),
      (f) => 0.025 + 0.03 * f,
    )
  } else {
    // rock: bold scalloped spiny dorsal + rounded rear soft dorsal & anal
    makeEdgeFin(
      0.24,
      0.87,
      22,
      'dorsal',
      (f) => {
        const spines = f < 0.62 ? 0.115 * (0.85 + 0.15 * Math.abs(Math.sin(f * 31))) : 0.12
        const notch = 1 - 0.24 * Math.exp(-Math.pow((f - 0.6) / 0.07, 2))
        return spines * notch * Math.pow(Math.sin(f * Math.PI), 0.45)
      },
      (f) => 0.035 + 0.055 * f,
    )
    makeEdgeFin(
      0.58,
      0.86,
      11,
      'ventral',
      (f) => 0.105 * Math.pow(Math.sin(f * Math.PI), 0.55),
      (f) => 0.04 + 0.04 * f,
    )
    makeEdgeFin(
      0.29,
      0.44,
      7,
      'ventral',
      (f) => 0.095 * Math.pow(Math.sin(f * Math.PI), 0.65),
      (f) => 0.055 + 0.035 * f,
    )
  }

  // Caudal (tail) fin attached at u = 0.96..1.0
  const ped = sampleBody(0.985, shape, s)
  const pedY = (ped.dorsalY + ped.ventralY) * 0.5
  const pedH = Math.max(0.024, (ped.dorsalY - ped.ventralY) * 0.5)
  const tailSteps = 16
  const baseX: number[] = []
  const baseY: number[] = []
  const tipX: number[] = []
  const tipY: number[] = []

  const isCrescent = shape === 'tuna' || shape === 'bill'
  const isRounded = shape === 'flat' || shape === 'rock'
  const tailLen = isCrescent ? 0.24 : shape === 'deep' ? 0.22 : isRounded ? 0.18 : 0.2
  const tailSpread = isCrescent
    ? 0.235 * s.tailFork
    : shape === 'deep'
      ? 0.21 * s.tailFork
      : shape === 'flat'
        ? 0.145
        : shape === 'rock'
          ? 0.155
          : 0.165 * s.tailFork

  for (let i = 0; i <= tailSteps; i++) {
    const f = i / tailSteps // 0 = bottom lobe, 0.5 = fork center, 1 = top lobe
    const sy = f * 2 - 1 // -1 .. +1
    const absY = Math.abs(sy)

    baseX.push(ped.x + 0.015 * (1 - absY * absY))
    baseY.push(pedY + sy * pedH * 0.92)

    let reach: number
    let ySpread: number
    if (isCrescent) {
      // Sweeping sickle lunate tail
      reach = tailLen * (0.28 + 0.72 * Math.pow(absY, 1.35))
      ySpread = sy * tailSpread * (0.65 + 0.35 * Math.pow(absY, 0.6))
    } else if (isRounded) {
      // Broad fan/broom tail
      reach = tailLen * (0.76 + 0.24 * Math.cos(sy * Math.PI * 0.5))
      ySpread = sy * tailSpread * Math.pow(absY, 0.2)
    } else {
      // Classic forked V-tail
      reach = tailLen * (0.42 + 0.58 * Math.pow(absY, 1.15))
      ySpread = sy * tailSpread
    }

    tipX.push(ped.x - reach)
    tipY.push(pedY + ySpread)
  }
  strips.push({ baseX, baseY, tipX, tipY })

  return buildFinMeshGeometry(strips)
}

function buildPectoralFinGeometry(
  shape: FishShape,
  sideSign: 1 | -1,
): T.BufferGeometry {
  const len =
    shape === 'tuna'
      ? 0.23
      : shape === 'bill'
        ? 0.22
        : shape === 'deep'
          ? 0.17
          : shape === 'rock'
            ? 0.16
            : shape === 'flat'
              ? 0.12
              : 0.15
  const width =
    shape === 'rock' ? 0.095 : shape === 'deep' ? 0.078 : shape === 'tuna' ? 0.062 : 0.068
  const segsU = 8
  const segsV = 4
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU // 0 = root, 1 = fin tip
    const span =
      shape === 'rock'
        ? width * Math.pow(Math.sin(Math.pow(u, 0.65) * Math.PI), 0.55)
        : width * Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.75) * (1 - 0.35 * u)
    const xPos = -u * len
    const yMid = -u * len * (shape === 'tuna' ? 0.28 : 0.22)
    const zFlare = sideSign * (0.015 + u * 0.068 + Math.sin(u * Math.PI) * 0.014)

    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV
      const yOff = (v - 0.5) * span
      positions.push(xPos - Math.abs(v - 0.5) * 0.025 * u, yMid + yOff, zFlare)
      uvs.push(v, u)
    }
  }

  const stride = segsV + 1
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * stride + iv
      const b = (iu + 1) * stride + iv
      const c = (iu + 1) * stride + (iv + 1)
      const d = iu * stride + (iv + 1)
      indices.push(a, b, d, b, c, d)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function parseColor(css: string, fallback: number): T.Color {
  const c = new T.Color()
  try {
    c.set(css)
  } catch {
    c.setHex(fallback)
  }
  return c
}

function cssRgb(c: T.Color, alpha = 1): string {
  const r = Math.round(clamp(c.r, 0, 1) * 255)
  const g = Math.round(clamp(c.g, 0, 1) * 255)
  const b = Math.round(clamp(c.b, 0, 1) * 255)
  return alpha >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha.toFixed(3)})`
}

// Generates naturalistic 512x256 color, scale-bump, and roughness maps for a species.
function createSpeciesTextures(species: FishSpecies, s: SpeciesSeed) {
  const W = 512
  const H = 256

  const colCanvas = document.createElement('canvas')
  colCanvas.width = W
  colCanvas.height = H
  const ctx = colCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = W
  bumpCanvas.height = H
  const bCtx = bumpCanvas.getContext('2d')!

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = W
  roughCanvas.height = H
  const rCtx = roughCanvas.getContext('2d')!

  const backCol = parseColor(species.back, 0x264863)
  const sideCol = parseColor(species.side, 0x9eb8c8)
  const darkBack = backCol.clone().multiplyScalar(0.68)
  const bellyCol = sideCol.clone().lerp(new T.Color(0xf3f5f6), 0.72)
  const sheenCol = backCol.clone().lerp(new T.Color(0x8be2e8), 0.45)

  // Note: Canvas y = 0 corresponds to UV v = 1 (dorsal ridge) in Three.js CanvasTexture (flipY = true)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H)
  if (species.shape === 'flat') {
    baseGrad.addColorStop(0.0, cssRgb(darkBack))
    baseGrad.addColorStop(0.32, cssRgb(backCol))
    baseGrad.addColorStop(0.7, cssRgb(sideCol))
    baseGrad.addColorStop(1.0, cssRgb(bellyCol))
  } else {
    baseGrad.addColorStop(0.0, cssRgb(darkBack))
    baseGrad.addColorStop(0.22, cssRgb(backCol))
    baseGrad.addColorStop(0.45, cssRgb(sideCol))
    baseGrad.addColorStop(0.72, cssRgb(sideCol.clone().lerp(bellyCol, 0.55)))
    baseGrad.addColorStop(1.0, cssRgb(bellyCol))
  }
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, W, H)

  // Subtle dorsal-to-flank iridescent band
  const iridGrad = ctx.createLinearGradient(0, H * 0.14, 0, H * 0.54)
  iridGrad.addColorStop(0, cssRgb(sheenCol, 0))
  iridGrad.addColorStop(0.5, cssRgb(sheenCol, 0.22))
  iridGrad.addColorStop(1, cssRgb(sheenCol, 0))
  ctx.fillStyle = iridGrad
  ctx.fillRect(0, H * 0.14, W, H * 0.4)

  // Species-specific markings
  const rng = makeRng(s.spotSeed)
  if (species.mark === 'spots') {
    const spotCol = darkBack.clone().multiplyScalar(0.72)
    const count = species.shape === 'flat' ? 120 : 88
    for (let i = 0; i < count; i++) {
      const fx = lerp(0.14, 0.94, rng())
      const fy =
        species.shape === 'flat'
          ? lerp(0.06, 0.88, rng())
          : lerp(0.04, 0.56, Math.pow(rng(), 0.78))
      const rx = lerp(3.2, 8.5, rng()) * (1 - 0.35 * fx)
      const ry = rx * lerp(0.72, 1.15, rng())
      const alpha = lerp(0.26, 0.62, rng()) * (1 - smoothstep(0.48, 0.72, fy) * (species.shape === 'flat' ? 0.2 : 0.85))
      ctx.fillStyle = cssRgb(spotCol, alpha)
      ctx.beginPath()
      ctx.ellipse(fx * W, fy * H, rx, ry, rng() * Math.PI, 0, TAU)
      ctx.fill()
      if (rng() > 0.68) {
        ctx.strokeStyle = cssRgb(bellyCol, alpha * 0.35)
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
  } else if (species.mark === 'bars') {
    const barCol = darkBack.clone().multiplyScalar(0.66)
    const count = s.barCount
    for (let i = 0; i < count; i++) {
      const cx = W * lerp(0.25, 0.9, (i + 0.5) / count)
      const bw = lerp(11, 20, rng())
      const bh = H * lerp(0.58, 0.78, rng())
      const g = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0)
      g.addColorStop(0, cssRgb(barCol, 0))
      g.addColorStop(0.45, cssRgb(barCol, 0.52))
      g.addColorStop(0.55, cssRgb(barCol, 0.52))
      g.addColorStop(1, cssRgb(barCol, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(cx - bw * 0.85, 0)
      ctx.quadraticCurveTo(cx - bw * 0.35, bh * 0.55, cx - bw * 0.15, bh)
      ctx.lineTo(cx + bw * 0.45, bh)
      ctx.quadraticCurveTo(cx + bw * 0.55, bh * 0.55, cx + bw * 0.85, 0)
      ctx.closePath()
      ctx.fill()
    }
  } else if (species.mark === 'stripe') {
    const stripeCol = backCol.clone().lerp(new T.Color(0xd8b85a), 0.36)
    const sg = ctx.createLinearGradient(0, H * 0.32, 0, H * 0.54)
    sg.addColorStop(0, cssRgb(stripeCol, 0))
    sg.addColorStop(0.45, cssRgb(stripeCol, 0.62))
    sg.addColorStop(0.58, cssRgb(darkBack, 0.5))
    sg.addColorStop(1, cssRgb(stripeCol, 0))
    ctx.fillStyle = sg
    ctx.fillRect(W * 0.18, H * 0.32, W * 0.82, H * 0.22)
    // Crisp secondary dorsal metallic line
    ctx.strokeStyle = cssRgb(sheenCol, 0.45)
    ctx.lineWidth = 3.2
    ctx.beginPath()
    ctx.moveTo(W * 0.22, H * 0.28)
    ctx.quadraticCurveTo(W * 0.55, H * 0.24, W * 0.98, H * 0.41)
    ctx.stroke()
  } else {
    // plain: subtle dappled countershading shimmer along upper flank
    for (let i = 0; i < 28; i++) {
      const fx = lerp(0.2, 0.94, rng())
      const fy = lerp(0.05, 0.4, rng())
      const r = lerp(12, 32, rng())
      const g = ctx.createRadialGradient(fx * W, fy * H, 1, fx * W, fy * H, r)
      g.addColorStop(0, cssRgb(sheenCol, 0.14))
      g.addColorStop(1, cssRgb(sheenCol, 0))
      ctx.fillStyle = g
      ctx.fillRect(fx * W - r, fy * H - r, r * 2, r * 2)
    }
  }

  // Base bump & roughness canvases
  bCtx.fillStyle = 'rgb(128,128,128)'
  bCtx.fillRect(0, 0, W, H)
  rCtx.fillStyle = 'rgb(52,52,52)' // glossy wet fish skin ~0.20 roughness
  rCtx.fillRect(0, 0, W, H)

  // Imbricated overlapping fish scales behind the gill cover
  const gillX = W * (species.shape === 'rock' ? 0.28 : species.shape === 'flat' ? 0.22 : 0.245)
  const scaleStepX = species.shape === 'tuna' || species.shape === 'bill' ? 8.5 : 10.5
  const scaleStepY = species.shape === 'tuna' || species.shape === 'bill' ? 9.5 : 11.5

  for (let row = 0; row * scaleStepY < H + scaleStepY; row++) {
    const cy = row * scaleStepY
    const vFrac = cy / H
    const stagger = (row % 2) * (scaleStepX * 0.5)
    for (let cx = gillX + stagger; cx < W + scaleStepX; cx += scaleStepX) {
      const uFrac = cx / W
      const r = scaleStepY * (0.62 - 0.18 * uFrac)
      // Scale sheen + faint dark crescent edge on color map
      ctx.strokeStyle =
        vFrac < 0.55
          ? `rgba(255,255,255,${(0.14 * (1 - vFrac * 0.6)).toFixed(3)})`
          : 'rgba(235,248,255,0.16)'
      ctx.lineWidth = 1.05
      ctx.beginPath()
      ctx.arc(cx, cy, r, -Math.PI * 0.45, Math.PI * 0.45)
      ctx.stroke()

      ctx.strokeStyle = `rgba(12,24,36,${(0.17 * (1 - vFrac * 0.45)).toFixed(3)})`
      ctx.lineWidth = 0.85
      ctx.beginPath()
      ctx.arc(cx + 1.1, cy, r, -Math.PI * 0.42, Math.PI * 0.42)
      ctx.stroke()

      // Scale height on bump map
      bCtx.strokeStyle = 'rgb(214,214,214)'
      bCtx.lineWidth = 1.6
      bCtx.beginPath()
      bCtx.arc(cx, cy, r, -Math.PI * 0.46, Math.PI * 0.46)
      bCtx.stroke()
      bCtx.strokeStyle = 'rgb(74,74,74)'
      bCtx.lineWidth = 1.1
      bCtx.beginPath()
      bCtx.arc(cx + 1.4, cy, r, -Math.PI * 0.44, Math.PI * 0.44)
      bCtx.stroke()

      // Subtle roughness variation per scale edge for realistic specular breakup
      rCtx.strokeStyle = 'rgb(30,30,30)'
      rCtx.lineWidth = 1.3
      rCtx.beginPath()
      rCtx.arc(cx, cy, r, -Math.PI * 0.42, Math.PI * 0.42)
      rCtx.stroke()
    }
  }

  // Arched lateral line
  ctx.strokeStyle = cssRgb(bellyCol, 0.36)
  ctx.lineWidth = 1.7
  ctx.beginPath()
  ctx.moveTo(gillX, H * 0.38)
  ctx.bezierCurveTo(W * 0.44, H * 0.31, W * 0.68, H * 0.44, W * 0.99, H * 0.49)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(10,20,30,0.28)'
  ctx.lineWidth = 1.0
  ctx.beginPath()
  ctx.moveTo(gillX, H * 0.38 + 1.4)
  ctx.bezierCurveTo(W * 0.44, H * 0.31 + 1.4, W * 0.68, H * 0.44 + 1.4, W * 0.99, H * 0.49 + 1.4)
  ctx.stroke()

  // Crisp operculum (gill cover) curved recess & metallic cheek sheen
  const cheekGrad = ctx.createLinearGradient(0, 0, gillX, 0)
  cheekGrad.addColorStop(0, cssRgb(sideCol, 0))
  cheekGrad.addColorStop(0.65, cssRgb(bellyCol, 0.14))
  cheekGrad.addColorStop(1, cssRgb(darkBack, 0.18))
  ctx.fillStyle = cheekGrad
  ctx.fillRect(W * 0.08, H * 0.24, gillX - W * 0.08, H * 0.56)

  ctx.strokeStyle = 'rgba(10,20,28,0.68)'
  ctx.lineWidth = 3.2
  ctx.beginPath()
  ctx.moveTo(gillX - 6, H * 0.22)
  ctx.quadraticCurveTo(gillX + 12, H * 0.52, gillX - 16, H * 0.84)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(225,242,250,0.34)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(gillX - 9, H * 0.22)
  ctx.quadraticCurveTo(gillX + 9, H * 0.52, gillX - 19, H * 0.84)
  ctx.stroke()

  bCtx.strokeStyle = 'rgb(30,30,30)'
  bCtx.lineWidth = 4.2
  bCtx.beginPath()
  bCtx.moveTo(gillX - 6, H * 0.22)
  bCtx.quadraticCurveTo(gillX + 12, H * 0.52, gillX - 16, H * 0.84)
  bCtx.stroke()

  // Subtle mouth cleft near snout
  ctx.strokeStyle = 'rgba(14,22,30,0.62)'
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.moveTo(4, H * 0.53)
  ctx.quadraticCurveTo(W * 0.05, H * 0.57, W * 0.095, H * 0.62)
  ctx.stroke()

  const map = new T.CanvasTexture(colCanvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.needsUpdate = true

  const bumpMap = new T.CanvasTexture(bumpCanvas)
  bumpMap.needsUpdate = true

  const roughnessMap = new T.CanvasTexture(roughCanvas)
  roughnessMap.needsUpdate = true

  return { map, bumpMap, roughnessMap }
}

// Translucent striated fin-ray texture tinted per species.
function createFinTexture(species: FishSpecies) {
  const W = 256
  const H = 128
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const backCol = parseColor(species.back, 0x264863)
  const sideCol = parseColor(species.side, 0x9eb8c8)
  const baseCol = backCol.clone().lerp(sideCol, 0.35)
  const edgeCol = sideCol.clone().lerp(new T.Color(0xdbe8ee), 0.32)

  // UV v = 0 is base of fin (canvas bottom y = H), v = 1 is outer tip (canvas top y = 0)
  const grad = ctx.createLinearGradient(0, H, 0, 0)
  grad.addColorStop(0.0, cssRgb(baseCol, 0.94))
  grad.addColorStop(0.55, cssRgb(baseCol.clone().lerp(edgeCol, 0.45), 0.76))
  grad.addColorStop(0.88, cssRgb(edgeCol, 0.58))
  grad.addColorStop(1.0, cssRgb(edgeCol, 0.25))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Delicate radial fin rays
  const rays = 36
  for (let i = 0; i < rays; i++) {
    const x = ((i + 0.5) / rays) * W
    ctx.strokeStyle = cssRgb(backCol.clone().multiplyScalar(0.65), 0.38)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(x, H)
    ctx.lineTo(x + Math.sin(i * 0.4) * 3, 2)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(245,252,255,0.22)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(x + 1.5, H)
    ctx.lineTo(x + 1.5 + Math.sin(i * 0.4) * 3, 4)
    ctx.stroke()
  }

  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function buildEyeGroup(scale: number): T.Group {
  const g = new T.Group()
  // Dark orbital ring
  const socket = new T.Mesh(
    new T.SphereGeometry(scale * 1.05, 12, 10),
    new T.MeshStandardMaterial({
      color: 0x16222c,
      roughness: 0.45,
      metalness: 0.1,
    }),
  )
  socket.scale.set(1, 1, 0.55)
  g.add(socket)

  // Subtle metallic olive-gold/silver iris (restrained naturalistic tone)
  const iris = new T.Mesh(
    new T.SphereGeometry(scale * 0.86, 12, 10),
    new T.MeshStandardMaterial({
      color: 0xbba874,
      roughness: 0.24,
      metalness: 0.45,
    }),
  )
  iris.scale.set(1, 1, 0.56)
  iris.position.z = scale * 0.22
  g.add(iris)

  // Glossy dark pupil with crisp specular catchlight
  const pupil = new T.Mesh(
    new T.SphereGeometry(scale * 0.58, 12, 10),
    new T.MeshPhysicalMaterial({
      color: 0x060a0e,
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  )
  pupil.scale.set(1, 1, 0.62)
  pupil.position.z = scale * 0.46
  g.add(pupil)

  return g
}

export function createHeroFish(species: FishSpecies): HeroFishHandle {
  const s = speciesSeed(species.id)
  const root = new T.Group()
  const modelGroup = new T.Group()
  root.add(modelGroup)

  const tex = createSpeciesTextures(species, s)
  const finTex = createFinTexture(species)

  const bodyMat = new T.MeshPhysicalMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.014,
    roughnessMap: tex.roughnessMap,
    roughness: 0.24,
    metalness: 0.24,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    iridescence: 0.62,
    iridescenceIOR: 1.38,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 440,
  })

  const finMat = new T.MeshPhysicalMaterial({
    map: finTex,
    transparent: true,
    alphaTest: 0.05,
    side: T.DoubleSide,
    roughness: 0.26,
    metalness: 0.12,
    clearcoat: 0.5,
    depthWrite: false,
  })

  const bodyGeo = buildBodyGeometry(species.shape, s)
  const bodyMesh = new T.Mesh(bodyGeo, bodyMat)
  modelGroup.add(bodyMesh)

  let billMesh: T.Mesh | null = null
  if (species.shape === 'bill') {
    const billGeo = buildBillGeometry(s)
    billMesh = new T.Mesh(billGeo, bodyMat)
    modelGroup.add(billMesh)
  }

  const medianFinsGeo = buildMedianFinsGeometry(species.shape, s)
  const medianFinsMesh = new T.Mesh(medianFinsGeo, finMat)
  medianFinsMesh.renderOrder = 2
  modelGroup.add(medianFinsMesh)

  // Pectoral fins mounted behind operculum on left (+Z) & right (-Z) flanks
  const pecU = species.shape === 'rock' ? 0.3 : species.shape === 'flat' ? 0.26 : 0.27
  const pecSt = sampleBody(pecU, species.shape, s)
  const pecY = lerp(pecSt.ventralY, pecSt.dorsalY, 0.34)
  const pecPivotL = new T.Group()
  pecPivotL.position.set(pecSt.x, pecY, pecSt.halfW * 0.86)
  const pecMeshL = new T.Mesh(buildPectoralFinGeometry(species.shape, 1), finMat)
  pecMeshL.renderOrder = 2
  pecPivotL.add(pecMeshL)
  modelGroup.add(pecPivotL)

  const pecPivotR = new T.Group()
  pecPivotR.position.set(
    pecSt.x,
    pecY,
    -pecSt.halfW * (species.shape === 'flat' ? 0.42 : 0.86),
  )
  const pecMeshR = new T.Mesh(buildPectoralFinGeometry(species.shape, -1), finMat)
  pecMeshR.renderOrder = 2
  pecPivotR.add(pecMeshR)
  modelGroup.add(pecPivotR)

  // Eyes
  const eyeU = species.shape === 'rock' ? 0.13 : species.shape === 'flat' ? 0.12 : 0.115
  const eyeSt = sampleBody(eyeU, species.shape, s)
  const eyeR =
    species.shape === 'deep' || species.shape === 'rock'
      ? 0.031
      : species.shape === 'flat'
        ? 0.025
        : 0.026
  const eyeBaseY = lerp(eyeSt.ventralY, eyeSt.dorsalY, 0.63)

  if (species.shape === 'flat') {
    // Naturalistic flatfish: both raised eyes on the pigmented +Z broadside
    const eyeTop = buildEyeGroup(eyeR)
    eyeTop.position.set(eyeSt.x + 0.015, eyeBaseY + 0.028, eyeSt.halfW * 0.82)
    eyeTop.rotation.y = 0.18
    modelGroup.add(eyeTop)

    const eyeLow = buildEyeGroup(eyeR * 0.94)
    eyeLow.position.set(eyeSt.x - 0.015, eyeBaseY - 0.03, eyeSt.halfW * 0.86)
    eyeLow.rotation.y = 0.12
    modelGroup.add(eyeLow)
  } else {
    const eyeL = buildEyeGroup(eyeR)
    eyeL.position.set(eyeSt.x, eyeBaseY, eyeSt.halfW * 0.84)
    eyeL.rotation.y = 0.24
    modelGroup.add(eyeL)

    const eyeRgt = buildEyeGroup(eyeR)
    eyeRgt.position.set(eyeSt.x, eyeBaseY, -eyeSt.halfW * 0.84)
    eyeRgt.rotation.y = Math.PI - 0.24
    modelGroup.add(eyeRgt)
  }

  // Compute exact geometric bounds so the hero fish centers cleanly at 50%x42%
  modelGroup.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(modelGroup)
  const center = new T.Vector3()
  const size = new T.Vector3()
  box.getCenter(center)
  box.getSize(size)
  modelGroup.position.set(-center.x, -center.y, -center.z)

  const mouthLocal = new T.Vector3(
    (species.shape === 'bill' ? 0.56 : 0.49) - center.x,
    -0.01 - center.y,
    0,
  )

  // Snapshot base positions for smooth zero-allocation sinusoidal swim articulation
  const deformable: { geo: T.BufferGeometry; base: Float32Array }[] = [
    {
      geo: bodyGeo,
      base: new Float32Array(
        (bodyGeo.attributes.position as T.BufferAttribute).array as Float32Array,
      ),
    },
    {
      geo: medianFinsGeo,
      base: new Float32Array(
        (medianFinsGeo.attributes.position as T.BufferAttribute).array as Float32Array,
      ),
    },
  ]

  function update(time: number, intensity = 1) {
    const amp = 0.095 * intensity
    const freq = 3.4
    for (let d = 0; d < deformable.length; d++) {
      const { geo, base } = deformable[d]
      const attr = geo.attributes.position as T.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i]
        const by = base[i + 1]
        const bz = base[i + 2]
        // uNorm = 0 at snout (+0.5), 1 at peduncle (-0.5), >1 on tail fin
        const uNorm = clamp((0.46 - bx) / 1.12, 0, 1.35)
        const flex = Math.pow(Math.max(0, uNorm - 0.1), 1.68)
        const wave = Math.sin(time * freq - uNorm * 4.1) * amp * flex
        arr[i] = bx
        arr[i + 1] = by
        arr[i + 2] = bz + wave
      }
      attr.needsUpdate = true
    }

    // Gentle pectoral feathering & natural broadside breathing tilt
    pecPivotL.rotation.y = 0.18 + Math.sin(time * 4.3) * 0.24 * intensity
    pecPivotL.rotation.z = -0.1 + Math.cos(time * 3.1) * 0.1 * intensity
    pecPivotR.rotation.y = -0.18 - Math.sin(time * 4.3 + 0.8) * 0.24 * intensity
    pecPivotR.rotation.z = -0.1 + Math.cos(time * 3.1 + 0.8) * 0.1 * intensity

    modelGroup.rotation.y = Math.sin(time * 1.45) * 0.085 * intensity
    modelGroup.rotation.z = Math.sin(time * 1.05 + 0.9) * 0.032 * intensity
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose())
        } else {
          obj.material.dispose()
        }
      }
    })
    tex.map.dispose()
    tex.bumpMap.dispose()
    tex.roughnessMap.dispose()
    finTex.dispose()
  }

  return {
    root,
    spanX: Math.max(0.5, size.x),
    spanY: Math.max(0.2, size.y),
    mouthLocal,
    update,
    dispose,
  }
}

// Anonymous submerged silhouette fish shown beneath the waves during 'bite' & 'reel'
// so the caught species/colors/name are NEVER revealed until 'landed'.
export function createUnderwaterFishShadow(): ShadowFishHandle {
  const root = new T.Group()
  const dummySeed: SpeciesSeed = {
    dorsalScale: 1,
    tailFork: 1,
    bodyFullness: 1,
    snoutTaper: 1,
    patternShift: 0,
    barCount: 6,
    spotSeed: 1,
  }
  const bodyGeo = buildBodyGeometry('slender', dummySeed)
  const finGeo = buildMedianFinsGeometry('slender', dummySeed)
  const mat = new T.MeshStandardMaterial({
    color: 0x0d4558,
    emissive: 0x0b3949,
    emissiveIntensity: 0.68,
    roughness: 0.28,
    metalness: 0.35,
    transparent: true,
    opacity: 0.82,
    side: T.DoubleSide,
  })
  const bodyMesh = new T.Mesh(bodyGeo, mat)
  const finMesh = new T.Mesh(finGeo, mat)
  root.add(bodyMesh, finMesh)

  const baseBody = new Float32Array(
    (bodyGeo.attributes.position as T.BufferAttribute).array as Float32Array,
  )
  const baseFin = new Float32Array(
    (finGeo.attributes.position as T.BufferAttribute).array as Float32Array,
  )

  function deform(geo: T.BufferGeometry, base: Float32Array, time: number, thrash: number) {
    const attr = geo.attributes.position as T.BufferAttribute
    const arr = attr.array as Float32Array
    const amp = 0.09 + 0.16 * thrash
    const freq = 6.5 + 8.5 * thrash
    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i]
      const uNorm = clamp((0.46 - bx) / 1.12, 0, 1.35)
      const flex = Math.pow(Math.max(0, uNorm - 0.1), 1.6)
      arr[i] = bx
      arr[i + 1] = base[i + 1]
      arr[i + 2] = base[i + 2] + Math.sin(time * freq - uNorm * 4.8) * amp * flex
    }
    attr.needsUpdate = true
  }

  function update(time: number, thrash: number) {
    deform(bodyGeo, baseBody, time, thrash)
    deform(finGeo, baseFin, time, thrash)
  }

  function dispose() {
    bodyGeo.dispose()
    finGeo.dispose()
    mat.dispose()
  }

  return { root, update, dispose }
}
