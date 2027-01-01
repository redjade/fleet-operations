import { islandEval, type IslandDef } from './sim'
import { SOUTH_ISLANDS, regionHeight } from './regions'

// Long-range routes are limited to free and family voyages.
export const OCEAN_EDGE = 824
export const OCEAN_LIMIT = 846
export const FAR_ISLAND: IslandDef = {
  x: 690, z: -640, rx: 46, rz: 38, h: 24, angle: 0.62,
}
export function oceanHeight(x: number, z: number) {
  if (z > 310 && z < 670) {
    for (const island of SOUTH_ISLANDS) {
      if (Math.abs(x - island.x) > 90 || Math.abs(z - island.z) > 90) continue
      const h = regionHeight(island, x, z)
      if (h > 0) return h
    }
    return 0
  }
  return Math.abs(x - FAR_ISLAND.x) < 60 && Math.abs(z - FAR_ISLAND.z) < 60
    ? Math.max(0, sampleFarIsland(x, z).y)
    : 0
}

// Ship-relative range keeps visibility stable while orbiting or zooming.
export const SAIL_RANGE = { clear: 305, storm: 244, typhoon: 188, fog: 146 }

const lerp = (a: number, b: number, t: number) => (1 - t) * a + t * b
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const COS_A = Math.cos(FAR_ISLAND.angle)
const SIN_A = Math.sin(FAR_ISLAND.angle)

const smooth01 = (x: number) => {
  const c = x < 0 ? 0 : x > 1 ? 1 : x
  return c * c * (3 - 2 * c)
}
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function hash2(ix: number, iz: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123
  return h - Math.floor(h)
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z)
  const fx = smooth01(x - ix),
    fz = smooth01(z - iz)
  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz
}

function ridgedNoise(x: number, z: number): number {
  let a = x,
    b = z
  let sum = 0,
    w = 0.56
  for (let i = 0; i < 4; i++) {
    sum += w * (1 - Math.abs(2 * noise2(a, b) - 1))
    const na = a * 1.62 + b * 1.26
    b = b * 1.62 - a * 1.26
    a = na
    w *= 0.46
  }
  return sum
}

type SurfaceSample = {
  y: number
  cove: number
  ao: number
}

// Deterministic volcanic height field aligned to FAR_ISLAND's exact contour.
// Tuned for FAR_ISLAND.h = 24: asymmetric twin volcanic ridges, gentle concave
// valleys, weathered rocky headlands, and a broad SW sandy cove facing (648,-590).
export function sampleFarIsland(wx: number, wz: number): SurfaceSample {
  const ev = islandEval(FAR_ISLAND, wx, wz)
  const nd = ev.normDist
  const u = (ev.dx * COS_A + ev.dz * SIN_A) / FAR_ISLAND.rx
  const v = (ev.dz * COS_A - ev.dx * SIN_A) / FAR_ISLAND.rz
  const theta = Math.atan2(v, u)

  // Main inviting SW sandy cove directly facing the default approach at (648,-590)
  // (theta ~ 1.64 is center SW), plus a smaller sheltered back cove on the far side.
  const coveSW = Math.exp(-Math.pow(wrapPi(theta - 1.66) / 0.56, 2))
  const coveBack = Math.exp(-Math.pow(wrapPi(theta + 1.05) / 0.36, 2))
  const cove = Math.min(1, coveSW + coveBack * 0.82)

  if (nd >= 1) {
    const drop = Math.min(1, (nd - 1) / 0.34)
    const depth = lerp(6.4, 3.6, cove)
    return { y: -depth * Math.pow(drop, 1.32), cove, ao: 0.92 }
  }

  const H = FAR_ISLAND.h
  const inland = 1 - nd
  const flank = smooth01(nd / 0.18) * smooth01(inland / 0.15)

  // Asymmetric sculpted volcanic ridges: taller left-center main peak, lower right
  // ridge across a lush curving saddle, plus a back shoulder and flanking headlands.
  const du1 = u + 0.22
  const dv1 = v + 0.14
  const r1a = du1 * 0.91 + dv1 * 0.41
  const r1b = -du1 * 0.41 + dv1 * 0.91
  const d1 = Math.hypot(r1a * 1.28, r1b * 1.88)
  const peak1 = Math.exp(-d1 * d1 * 2.55)

  const du2 = u - 0.38
  const dv2 = v + 0.06
  const r2a = du2 * 0.87 - dv2 * 0.5
  const r2b = du2 * 0.5 + dv2 * 0.87
  const d2 = Math.hypot(r2a * 1.32, r2b * 2.05)
  const peak2 = 0.67 * Math.exp(-d2 * d2 * 2.65)

  const d3 = Math.hypot((u - 0.06) * 1.45, (v + 0.44) * 1.65)
  const peak3 = 0.48 * Math.exp(-d3 * d3 * 2.4)

  const dHL = Math.hypot((u + 0.62) * 1.65, (v - 0.24) * 1.85)
  const dHR = Math.hypot((u - 0.6) * 1.55, (v - 0.22) * 1.8)
  const headlands =
    0.3 * Math.exp(-dHL * dHL * 2.2) + 0.34 * Math.exp(-dHR * dHR * 2.1)

  const s12 = Math.max(peak1, peak2) + 0.14 * Math.min(peak1, peak2)
  const massif =
    Math.max(s12, peak3) + 0.12 * Math.min(s12, peak3) + headlands * 0.85

  // Domain-warped uneven volcanic ridges & eroded hillside ribs (no cake ledges).
  const warpX = wx * 0.03 + 0.9 * (noise2(wx * 0.018, wz * 0.018) - 0.5)
  const warpZ =
    wz * 0.03 + 0.9 * (noise2(wx * 0.018 + 7.3, wz * 0.018 - 4.1) - 0.5)
  const rNoise = ridgedNoise(warpX, warpZ)
  const fineR = ridgedNoise(wx * 0.072 - 3.1, wz * 0.072 + 5.4)
  const ridgeMod = 0.8 + 0.3 * rNoise

  // Gentle concave slopes into the sea, firmer on rocky headlands.
  const shorePow = lerp(0.78, 1.38, cove)
  const coastProfile = Math.pow(inland, shorePow)

  let y =
    H * (0.2 * coastProfile + 0.83 * massif * smooth01(inland / 0.34) * ridgeMod) +
    (fineR - 0.5) * 1.85 * flank

  // Natural curving coastal valley descending from the central saddle to the SW cove.
  const valleyPath = Math.exp(
    -Math.pow((u - 0.05 + 0.08 * Math.sin(v * 3.1)) / 0.32, 2),
  )
  const valleyMask =
    valleyPath * smooth01((v + 0.16) / 0.48) * smooth01(inland / 0.12)
  y *= 1 - 0.34 * valleyMask

  // Broad, gently sloping sandy beach & coastal berm inside sheltered coves.
  const beachBand =
    cove * smooth01((nd - 0.48) / 0.34) * smooth01(inland / 0.05)
  if (beachBand > 0.005) {
    const beachY =
      Math.pow(inland, 1.16) * 5.6 + (rNoise - 0.5) * 0.22 * inland
    y = lerp(y, Math.max(0.03 * inland, beachY), beachBand * 0.88)
  }

  y = Math.max(0.02 * inland, Math.min(H * 1.06, y))
  const ao = clamp(
    0.78 + 0.22 * rNoise - 0.08 * valleyMask * (1 - cove),
    0.72,
    1.0,
  )
  return { y, cove, ao }
}
