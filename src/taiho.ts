/**
 * Original 1944 armored-deck aircraft carrier (Taiho-inspired) and folding-wing
 * single-prop naval aircraft models (torpedo bomber & dive bomber).
 * MIT License.
 */

import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface TaihoModel {
  root: T.Group
  lift: T.Group
  roof: T.Group
  side: T.Group
}

export interface WarplaneModel {
  root: T.Group
  fold: (amount: number) => void
  spin: (angle: number) => void
  gear: (down: boolean) => void
}

export type WarplaneKind = 'torpedo' | 'dive'

// ---------------------------------------------------------------------------
// Geometry normalization, vertex coloring & batch merging utilities
// ---------------------------------------------------------------------------

function normalizeGeometry(
  raw: T.BufferGeometry,
  matrix?: T.Matrix4,
  color?: T.Color | number,
  wantVertexColors = false,
): T.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone()
  g.clearGroups()
  g.morphAttributes = {}

  if (matrix) {
    g.applyMatrix4(matrix)
    // Flip triangle winding if transform has negative determinant (mirrored)
    if (matrix.determinant() < 0) {
      const pos = g.getAttribute('position')
      if (pos) {
        const arr = pos.array as Float32Array
        for (let i = 0; i < pos.count; i += 3) {
          const i1 = (i + 1) * 3
          const i2 = (i + 2) * 3
          for (let k = 0; k < 3; k++) {
            const tmp = arr[i1 + k]
            arr[i1 + k] = arr[i2 + k]
            arr[i2 + k] = tmp
          }
        }
        pos.needsUpdate = true
        const uv = g.getAttribute('uv')
        if (uv) {
          const uarr = uv.array as Float32Array
          for (let i = 0; i < uv.count; i += 3) {
            const i1 = (i + 1) * 2
            const i2 = (i + 2) * 2
            for (let k = 0; k < 2; k++) {
              const tmp = uarr[i1 + k]
              uarr[i1 + k] = uarr[i2 + k]
              uarr[i2 + k] = tmp
            }
          }
          uv.needsUpdate = true
        }
        const col = g.getAttribute('color')
        if (col) {
          const carr = col.array as Float32Array
          const stride = col.itemSize
          for (let i = 0; i < col.count; i += 3) {
            const i1 = (i + 1) * stride
            const i2 = (i + 2) * stride
            for (let k = 0; k < stride; k++) {
              const tmp = carr[i1 + k]
              carr[i1 + k] = carr[i2 + k]
              carr[i2 + k] = tmp
            }
          }
          col.needsUpdate = true
        }
        g.computeVertexNormals()
      }
    }
  }

  const pos = g.getAttribute('position')
  const count = pos ? pos.count : 0

  if (!g.getAttribute('normal')) {
    g.computeVertexNormals()
  }
  if (!g.getAttribute('uv')) {
    g.setAttribute(
      'uv',
      new T.Float32BufferAttribute(new Float32Array(count * 2), 2),
    )
  }

  const needColor = wantVertexColors || color !== undefined
  if (needColor) {
    if (color !== undefined || !g.getAttribute('color')) {
      const c =
        color instanceof T.Color ? color : new T.Color(color ?? 0xffffff)
      const colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) {
        colors[i * 3] = c.r
        colors[i * 3 + 1] = c.g
        colors[i * 3 + 2] = c.b
      }
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    }
  }

  // Strip any unexpected attributes so mergeGeometries never mismatches
  const allowed = needColor
    ? new Set(['position', 'normal', 'uv', 'color'])
    : new Set(['position', 'normal', 'uv'])
  for (const attrName of Object.keys(g.attributes)) {
    if (!allowed.has(attrName)) {
      g.deleteAttribute(attrName)
    }
  }

  return g
}

function safeMerge(geoms: T.BufferGeometry[]): T.BufferGeometry {
  if (geoms.length === 0) return new T.BufferGeometry()
  const hasColor = geoms.some((g) => g.getAttribute('color') !== undefined)
  const prepared = geoms.map((g) => {
    if (hasColor && !g.getAttribute('color')) {
      return normalizeGeometry(g, undefined, 0xffffff, true)
    }
    return g
  })
  const merged = mergeGeometries(prepared, false)
  for (const g of prepared) {
    if (!geoms.includes(g)) g.dispose()
  }
  for (const g of geoms) {
    g.dispose()
  }
  if (!merged) return new T.BufferGeometry()
  return merged
}

interface BatchBucket {
  material: T.Material
  geoms: T.BufferGeometry[]
  castShadow: boolean
  receiveShadow: boolean
  vertexColors: boolean
  name?: string
}

class MeshBatcher {
  private buckets = new Map<string, BatchBucket>()

  add(
    key: string,
    material: T.Material,
    raw: T.BufferGeometry,
    matrix?: T.Matrix4,
    options?: {
      color?: T.Color | number
      castShadow?: boolean
      receiveShadow?: boolean
      vertexColors?: boolean
      disposeRaw?: boolean
      name?: string
    },
  ): void {
    let bucket = this.buckets.get(key)
    const usesVC =
      options?.vertexColors ??
      (material as T.MeshStandardMaterial).vertexColors === true
    if (!bucket) {
      bucket = {
        material,
        geoms: [],
        castShadow: options?.castShadow ?? true,
        receiveShadow: options?.receiveShadow ?? true,
        vertexColors: usesVC,
        name: options?.name,
      }
      this.buckets.set(key, bucket)
    }
    bucket.geoms.push(
      normalizeGeometry(raw, matrix, options?.color, bucket.vertexColors),
    )
    if (options?.disposeRaw !== false) {
      raw.dispose()
    }
  }

  flush(target: T.Group): void {
    for (const bucket of this.buckets.values()) {
      if (bucket.geoms.length === 0) continue
      const merged = safeMerge(bucket.geoms)
      const mesh = new T.Mesh(merged, bucket.material)
      mesh.castShadow = bucket.castShadow
      mesh.receiveShadow = bucket.receiveShadow
      if (bucket.name) mesh.name = bucket.name
      target.add(mesh)
    }
    this.buckets.clear()
  }
}

function mat4TRS(
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): T.Matrix4 {
  const m = new T.Matrix4()
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'XYZ'))
  m.compose(new T.Vector3(x, y, z), q, new T.Vector3(sx, sy, sz))
  return m
}

function makeTubeBetween(
  a: T.Vector3,
  b: T.Vector3,
  rBottom: number,
  rTop: number,
  radialSegments = 7,
): { geom: T.BufferGeometry; mat: T.Matrix4 } {
  const dir = new T.Vector3().subVectors(b, a)
  const len = dir.length()
  const mid = new T.Vector3().addVectors(a, b).multiplyScalar(0.5)
  const geom = new T.CylinderGeometry(
    rTop,
    rBottom,
    Math.max(len, 1e-4),
    radialSegments,
  )
  const q = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    len > 1e-5 ? dir.normalize() : new T.Vector3(0, 1, 0),
  )
  const mat = new T.Matrix4().compose(mid, q, new T.Vector3(1, 1, 1))
  return { geom, mat }
}

// ---------------------------------------------------------------------------
// Deterministic pseudo-random helper for crisp procedural weathering
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures & Shared Material Library
// ---------------------------------------------------------------------------

interface SharedAssets {
  flightDeckMat: T.MeshStandardMaterial
  hangarFloorMat: T.MeshStandardMaterial
  hullSteelMat: T.MeshStandardMaterial
  steelVCMat: T.MeshStandardMaterial
  hangarWallMat: T.MeshStandardMaterial
  warmLampMat: T.MeshStandardMaterial
  bridgeGlassMat: T.MeshStandardMaterial
  navLightRedMat: T.MeshStandardMaterial
  navLightGreenMat: T.MeshStandardMaterial
  planeTorpedoMat: T.MeshStandardMaterial
  planeDiveMat: T.MeshStandardMaterial
  planeUnderMat: T.MeshStandardMaterial
  planeMetalVCMat: T.MeshStandardMaterial
  planeCanopyGlassMat: T.MeshStandardMaterial
  planeCanopyFrameMat: T.MeshStandardMaterial
  planeRubberMat: T.MeshStandardMaterial
  payloadMat: T.MeshStandardMaterial
}

let cachedAssets: SharedAssets | null = null

function createCanvas(
  w: number,
  h: number,
): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  return { canvas, ctx }
}

function buildFlightDeckTextures(): {
  map: T.CanvasTexture | null
  roughnessMap: T.CanvasTexture | null
  bumpMap: T.CanvasTexture | null
} {
  const W = 2048
  const H = 512
  const albedo = createCanvas(W, H)
  const rough = createCanvas(W, H)
  const bump = createCanvas(W, H)
  if (!albedo || !rough || !bump) {
    return { map: null, roughnessMap: null, bumpMap: null }
  }

  const rand = mulberry32(19440619)
  const { ctx } = albedo
  const rctx = rough.ctx
  const bctx = bump.ctx

  // Base weathered dark armored steel / latex anti-skid coating
  ctx.fillStyle = '#383e45'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#b4b4b4'
  rctx.fillRect(0, 0, W, H)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, W, H)

  // Armored deck steel plate mosaic
  const cols = 48
  const rows = 16
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const shade = Math.floor((rand() - 0.5) * 16)
      const baseR = 54 + shade
      const baseG = 60 + shade
      const baseB = 67 + shade
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`
      ctx.fillRect(c * pw, r * ph, pw, ph)

      const rv = 165 + Math.floor((rand() - 0.5) * 34)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(c * pw, r * ph, pw, ph)

      const bv = 128 + Math.floor((rand() - 0.5) * 12)
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`
      bctx.fillRect(c * pw, r * ph, pw, ph)
    }
  }

  // Subtle longitudinal steel planking / anti-skid grit grain
  for (let i = 0; i < 650; i++) {
    const x = rand() * W
    const y = rand() * H
    const len = 30 + rand() * 140
    const alpha = 0.03 + rand() * 0.05
    ctx.fillStyle =
      rand() > 0.5 ? `rgba(200,210,220,${alpha})` : `rgba(18,22,26,${alpha})`
    ctx.fillRect(x, y, len, 1 + rand() * 2.5)
  }

  // Plate seam grid & transverse armored expansion joints
  ctx.strokeStyle = 'rgba(20,24,28,0.42)'
  ctx.lineWidth = 1.2
  bctx.strokeStyle = 'rgba(60,60,60,0.65)'
  bctx.lineWidth = 1.5
  for (let c = 0; c <= cols; c++) {
    const x = c * pw
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
    bctx.beginPath()
    bctx.moveTo(x, 0)
    bctx.lineTo(x, H)
    bctx.stroke()
  }
  for (let r = 0; r <= rows; r++) {
    const y = r * ph
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
    bctx.beginPath()
    bctx.moveTo(0, y)
    bctx.lineTo(W, y)
    bctx.stroke()
  }

  // Heavy transverse expansion joints across the armored flight deck
  const worldToU = (wx: number) => ((wx + 16) / 32) * W
  const worldToV = (wz: number) => ((wz + 1.9) / 3.8) * H
  for (const jx of [-13.2, -9.8, -3.2, 0.8, 4.2, 8.8, 12.2]) {
    const px = worldToU(jx)
    ctx.fillStyle = 'rgba(18,22,26,0.72)'
    ctx.fillRect(px - 2.5, 0, 5, H)
    ctx.fillStyle = 'rgba(115,126,138,0.28)'
    ctx.fillRect(px + 2.5, 0, 2, H)
    rctx.fillStyle = '#686868'
    rctx.fillRect(px - 2, 0, 4, H)
    bctx.fillStyle = '#383838'
    bctx.fillRect(px - 2.5, 0, 5, H)
  }

  // Longitudinal tie-down rail tracks
  for (const tz of [-1.52, -1.16, -0.58, 0.58, 1.16, 1.52]) {
    const py = worldToV(tz)
    ctx.fillStyle = 'rgba(26,30,35,0.45)'
    ctx.fillRect(0, py - 1.5, W, 3)
    bctx.fillStyle = '#4e4e4e'
    bctx.fillRect(0, py - 1.5, W, 3)
  }

  // Operational tire skid marks & exhaust/oil wear along landing & launch runway
  for (let i = 0; i < 85; i++) {
    const sx = worldToU(-14.8 + rand() * 8.5)
    const sy = worldToV((rand() - 0.5) * 1.15)
    const len = 35 + rand() * 140
    const h = 2 + rand() * 4.5
    ctx.fillStyle = `rgba(14,16,19,${0.12 + rand() * 0.2})`
    ctx.fillRect(sx, sy, len, h)
    rctx.fillStyle = `rgba(90,90,90,${0.18 + rand() * 0.22})`
    rctx.fillRect(sx, sy, len, h)
  }

  // Subtle oil & soot staining near forward launch spots
  for (let i = 0; i < 24; i++) {
    const cx = worldToU(-3.5 + rand() * 15.5)
    const cy = worldToV((rand() - 0.5) * 1.3)
    const rad = 16 + rand() * 42
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad)
    grad.addColorStop(0, 'rgba(18,17,15,0.28)')
    grad.addColorStop(1, 'rgba(18,17,15,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, Math.PI * 2)
    ctx.fill()
  }

  // Salt spray lightening near bow edge
  const bowGrad = ctx.createLinearGradient(worldToU(11.5), 0, worldToU(16), 0)
  bowGrad.addColorStop(0, 'rgba(155,166,176,0)')
  bowGrad.addColorStop(1, 'rgba(155,166,176,0.16)')
  ctx.fillStyle = bowGrad
  ctx.fillRect(worldToU(11.5), 0, W - worldToU(11.5), H)

  // --- Painted naval deck markings (pure operational lines, no flags/insignia) ---
  const paintWhite = 'rgba(222,226,220,0.82)'
  const paintWarn = 'rgba(218,174,64,0.86)'
  const paintDark = 'rgba(28,30,33,0.92)'

  // Runway edge lines (z = +/-1.50)
  ctx.fillStyle = paintWhite
  for (const ez of [-1.52, 1.52]) {
    const py = worldToV(ez)
    ctx.fillRect(worldToU(-15.5), py - 3.5, worldToU(12.2) - worldToU(-15.5), 7)
  }

  // Tapered bow edge lines converging gently toward bow tip
  ctx.strokeStyle = paintWhite
  ctx.lineWidth = 6.5
  for (const sgn of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(worldToU(12.2), worldToV(sgn * 1.52))
    ctx.lineTo(worldToU(15.4), worldToV(sgn * 0.98))
    ctx.stroke()
  }

  // Dashed centerline along z = 0 (unobstructed runway guide)
  const midY = worldToV(0)
  ctx.fillStyle = paintWhite
  for (let wx = -15.2; wx < 15.2; wx += 1.25) {
    // Keep dashes clean across elevator center and runway
    const dashLen = 0.72
    const x0 = worldToU(wx)
    const x1 = worldToU(Math.min(wx + dashLen, 15.3))
    ctx.fillRect(x0, midY - 4.5, x1 - x0, 9)
  }

  // Aft landing threshold guide bars (x = -15.5 to -14.5)
  ctx.fillStyle = paintWhite
  for (const gz of [-1.1, -0.7, -0.3, 0.3, 0.7, 1.1]) {
    const py = worldToV(gz)
    ctx.fillRect(
      worldToU(-15.45),
      py - 4,
      worldToU(-14.65) - worldToU(-15.45),
      8,
    )
  }

  // Transverse touchdown & spotting guide lines
  ctx.fillStyle = 'rgba(214,218,210,0.48)'
  for (const sx of [-13.6, -11.0, -8.0, -2.5, 2.0, 9.8, 13.6]) {
    const px = worldToU(sx)
    ctx.fillRect(px - 2.5, worldToV(-1.42), 5, worldToV(1.42) - worldToV(-1.42))
  }

  // Hazard border around operational aft elevator (x=-6, L=2.3, W=2.05)
  const drawElevatorBorder = (
    cx: number,
    halfL: number,
    halfW: number,
    drawClosedLid: boolean,
  ) => {
    const x0 = worldToU(cx - halfL)
    const x1 = worldToU(cx + halfL)
    const y0 = worldToV(-halfW)
    const y1 = worldToV(halfW)
    const bw = 9

    if (drawClosedLid) {
      ctx.fillStyle = 'rgba(46,52,58,0.88)'
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.strokeStyle = 'rgba(18,22,26,0.9)'
      ctx.lineWidth = 3
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    }

    // Yellow hazard band outside perimeter
    ctx.save()
    ctx.strokeStyle = paintWarn
    ctx.lineWidth = bw
    ctx.strokeRect(
      x0 - bw * 0.65,
      y0 - bw * 0.65,
      x1 - x0 + bw * 1.3,
      y1 - y0 + bw * 1.3,
    )

    // Diagonal black hazard ticks along top & bottom edges
    ctx.strokeStyle = paintDark
    ctx.lineWidth = 5
    for (let hx = x0 - 8; hx < x1 + 8; hx += 18) {
      ctx.beginPath()
      ctx.moveTo(hx, y0 - bw * 1.15)
      ctx.lineTo(hx + 8, y0 - bw * 0.15)
      ctx.moveTo(hx, y1 + bw * 0.15)
      ctx.lineTo(hx + 8, y1 + bw * 1.15)
      ctx.stroke()
    }
    ctx.restore()
  }

  drawElevatorBorder(-6.0, 1.15, 1.025, false)
  // Flush closed forward Taiho elevator hatch outline at x = +6.6
  drawElevatorBorder(6.6, 1.12, 1.0, true)

  // Subtle grime scratches over painted lines so they feel authentically worn
  for (let i = 0; i < 240; i++) {
    const sx = rand() * W
    const sy = rand() * H
    ctx.fillStyle = `rgba(54,60,67,${0.12 + rand() * 0.25})`
    ctx.fillRect(sx, sy, 3 + rand() * 14, 1.5 + rand() * 3.5)
  }

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8

  const roughnessMap = new T.CanvasTexture(rough.canvas)
  roughnessMap.anisotropy = 4

  const bumpMap = new T.CanvasTexture(bump.canvas)
  bumpMap.anisotropy = 4

  return { map, roughnessMap, bumpMap }
}

function buildHangarFloorTextures(): {
  map: T.CanvasTexture | null
  roughnessMap: T.CanvasTexture | null
} {
  const W = 1024
  const H = 256
  const albedo = createCanvas(W, H)
  const rough = createCanvas(W, H)
  if (!albedo || !rough) return { map: null, roughnessMap: null }

  const rand = mulberry32(19440307)
  const { ctx } = albedo
  const rctx = rough.ctx

  // Hangar spans x in [-12.4, +10.8] (len 23.2), z in [-1.78, +1.78] (w 3.56)
  ctx.fillStyle = '#40464e'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#9a9a9a'
  rctx.fillRect(0, 0, W, H)

  const cols = 32
  const rows = 10
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const d = Math.floor((rand() - 0.5) * 14)
      ctx.fillStyle = `rgb(${61 + d},${66 + d},${73 + d})`
      ctx.fillRect(c * pw, r * ph, pw, ph)
      const rv = 148 + Math.floor((rand() - 0.5) * 32)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(c * pw, r * ph, pw, ph)
    }
  }

  ctx.strokeStyle = 'rgba(22,25,30,0.45)'
  ctx.lineWidth = 1
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath()
    ctx.moveTo(c * pw, 0)
    ctx.lineTo(c * pw, H)
    ctx.stroke()
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath()
    ctx.moveTo(0, r * ph)
    ctx.lineTo(W, r * ph)
    ctx.stroke()
  }

  const worldToU = (wx: number) => ((wx + 12.4) / 23.2) * W
  const worldToV = (wz: number) => ((wz + 1.78) / 3.56) * H

  // Warm-lit oil stains & dolly wheel tracks
  for (let i = 0; i < 36; i++) {
    const cx = rand() * W
    const cy = rand() * H
    const rad = 10 + rand() * 24
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad)
    g.addColorStop(0, 'rgba(22,19,15,0.28)')
    g.addColorStop(1, 'rgba(22,19,15,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, Math.PI * 2)
    ctx.fill()
    rctx.fillStyle = 'rgba(70,70,70,0.25)'
    rctx.beginPath()
    rctx.arc(cx, cy, rad * 0.7, 0, Math.PI * 2)
    rctx.fill()
  }

  // Central transit aisle lines (z = +/-0.95) & dashed yellow centerline (z = 0)
  ctx.fillStyle = 'rgba(215,176,70,0.82)'
  for (const lz of [-0.96, 0.96]) {
    ctx.fillRect(0, worldToV(lz) - 2, W, 4)
  }
  for (let wx = -12.0; wx < 10.4; wx += 1.1) {
    ctx.fillRect(
      worldToU(wx),
      worldToV(0) - 2.5,
      worldToU(wx + 0.55) - worldToU(wx),
      5,
    )
  }

  // Forward bay stall separator stripes along port & starboard parking areas
  ctx.fillStyle = 'rgba(215,218,212,0.55)'
  for (const bx of [-1.2, 2.4, 5.8, 9.0]) {
    const px = worldToU(bx)
    ctx.fillRect(px - 1.5, 4, 3, worldToV(-0.98) - 4)
    ctx.fillRect(px - 1.5, worldToV(0.98), 3, H - worldToV(0.98) - 4)
  }

  // Hazard border around elevator pit (x=-6, L=2.32, W=2.07)
  const ex0 = worldToU(-7.16)
  const ex1 = worldToU(-4.84)
  const ey0 = worldToV(-1.035)
  const ey1 = worldToV(1.035)
  ctx.strokeStyle = 'rgba(224,176,56,0.92)'
  ctx.lineWidth = 6
  ctx.strokeRect(ex0 - 4, ey0 - 4, ex1 - ex0 + 8, ey1 - ey0 + 8)

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8

  const roughnessMap = new T.CanvasTexture(rough.canvas)
  roughnessMap.anisotropy = 4

  return { map, roughnessMap }
}

function buildHullPlateTextures(): {
  map: T.CanvasTexture | null
  bumpMap: T.CanvasTexture | null
} {
  const W = 1024
  const H = 256
  const albedo = createCanvas(W, H)
  const bump = createCanvas(W, H)
  if (!albedo || !bump) return { map: null, bumpMap: null }

  const rand = mulberry32(19440101)
  const { ctx } = albedo
  const bctx = bump.ctx

  // Neutral white-grey base so vertex colors tint hull zones accurately
  ctx.fillStyle = '#dcdedf'
  ctx.fillRect(0, 0, W, H)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, W, H)

  // Horizontal strakes and riveted steel sheets
  const cols = 32
  const rows = 8
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const v = 212 + Math.floor((rand() - 0.5) * 20)
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`
      ctx.fillRect(c * pw, r * ph, pw, ph)
      const bv = 128 + Math.floor((rand() - 0.5) * 14)
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`
      bctx.fillRect(c * pw, r * ph, pw, ph)
    }
  }

  ctx.strokeStyle = 'rgba(35,40,48,0.28)'
  ctx.lineWidth = 1.2
  bctx.strokeStyle = 'rgba(55,55,55,0.6)'
  bctx.lineWidth = 1.5
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath()
    ctx.moveTo(0, r * ph)
    ctx.lineTo(W, r * ph)
    ctx.stroke()
    bctx.beginPath()
    bctx.moveTo(0, r * ph)
    bctx.lineTo(W, r * ph)
    bctx.stroke()
  }
  for (let c = 0; c <= cols; c++) {
    for (let r = 0; r < rows; r++) {
      const ox = (r % 2) * (pw * 0.5)
      const px = (c * pw + ox) % W
      ctx.beginPath()
      ctx.moveTo(px, r * ph)
      ctx.lineTo(px, (r + 1) * ph)
      ctx.stroke()
    }
  }

  // Subtle vertical rust & salt drainage streaks
  for (let i = 0; i < 65; i++) {
    const sx = rand() * W
    const sy = rand() * H * 0.6
    const sh = 24 + rand() * 85
    const grad = ctx.createLinearGradient(0, sy, 0, sy + sh)
    const isRust = rand() > 0.45
    grad.addColorStop(
      0,
      isRust ? 'rgba(98,64,42,0.22)' : 'rgba(245,248,250,0.16)',
    )
    grad.addColorStop(1, 'rgba(128,128,128,0)')
    ctx.fillStyle = grad
    ctx.fillRect(sx, sy, 2 + rand() * 4, sh)
  }

  // Subtle dark porthole row along upper gallery band
  ctx.fillStyle = 'rgba(24,28,34,0.65)'
  for (let i = 0; i < 28; i++) {
    const px = 22 + i * 36
    ctx.beginPath()
    ctx.arc(px, H * 0.32, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.wrapT = T.ClampToEdgeWrapping
  map.anisotropy = 8

  const bumpMap = new T.CanvasTexture(bump.canvas)
  bumpMap.wrapS = T.RepeatWrapping
  bumpMap.wrapT = T.ClampToEdgeWrapping
  bumpMap.anisotropy = 4

  return { map, bumpMap }
}

function buildAircraftSkinTexture(kind: WarplaneKind): {
  map: T.CanvasTexture | null
  bumpMap: T.CanvasTexture | null
} {
  const S = 512
  const albedo = createCanvas(S, S)
  const bump = createCanvas(S, S)
  if (!albedo || !bump) return { map: null, bumpMap: null }

  const rand = mulberry32(kind === 'torpedo' ? 194411 : 194422)
  const { ctx } = albedo
  const bctx = bump.ctx

  // Base 1944 IJN dark green (torpedo: Nakajima deep green, dive: cooler slate-green)
  const baseHex = kind === 'torpedo' ? '#2c3d2d' : '#263834'
  ctx.fillStyle = baseHex
  ctx.fillRect(0, 0, S, S)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, S, S)

  // Subtle panel tonal variation (aluminum skin sheets)
  const grid = 8
  const step = S / grid
  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const d = Math.floor((rand() - 0.5) * 14)
      if (kind === 'torpedo') {
        ctx.fillStyle = `rgb(${44 + d},${61 + d},${45 + d})`
      } else {
        ctx.fillStyle = `rgb(${38 + d},${56 + d},${52 + d})`
      }
      ctx.fillRect(gx * step, gy * step, step, step)
    }
  }

  // Crisp riveted panel lines & inspection hatches
  ctx.strokeStyle = 'rgba(14,20,16,0.52)'
  ctx.lineWidth = 1.4
  bctx.strokeStyle = 'rgba(42,42,42,0.75)'
  bctx.lineWidth = 1.6
  for (let i = 0; i <= grid; i++) {
    const p = i * step
    ctx.beginPath()
    ctx.moveTo(p, 0)
    ctx.lineTo(p, S)
    ctx.moveTo(0, p)
    ctx.lineTo(S, p)
    ctx.stroke()

    bctx.beginPath()
    bctx.moveTo(p, 0)
    bctx.lineTo(p, S)
    bctx.moveTo(0, p)
    bctx.lineTo(S, p)
    bctx.stroke()
  }

  // Fine rivet dots along panel seams
  bctx.fillStyle = 'rgba(185,185,185,0.45)'
  ctx.fillStyle = 'rgba(155,165,155,0.14)'
  for (let i = 0; i < grid; i++) {
    const seam = i * step + 4
    for (let t = 6; t < S; t += 10) {
      bctx.fillRect(seam, t, 1.5, 1.5)
      bctx.fillRect(t, seam, 1.5, 1.5)
      ctx.fillRect(seam, t, 1.2, 1.2)
    }
  }

  // Subtle bare-aluminum chipping along panel edges (authentic Pacific carrier wear)
  for (let i = 0; i < 95; i++) {
    const px = Math.floor(rand() * grid) * step + (rand() - 0.5) * 6
    const py = rand() * S
    ctx.fillStyle = `rgba(176,184,186,${0.12 + rand() * 0.22})`
    ctx.fillRect(px, py, 2 + rand() * 5, 1.5 + rand() * 3.5)
  }

  // Oil & exhaust streaks
  for (let i = 0; i < 32; i++) {
    const sx = rand() * S
    const sy = rand() * S
    ctx.fillStyle = `rgba(16,18,16,${0.08 + rand() * 0.14})`
    ctx.fillRect(sx, sy, 12 + rand() * 38, 1.5 + rand() * 3)
  }

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.wrapT = T.RepeatWrapping
  map.anisotropy = 8

  const bumpMap = new T.CanvasTexture(bump.canvas)
  bumpMap.wrapS = T.RepeatWrapping
  bumpMap.wrapT = T.RepeatWrapping
  bumpMap.anisotropy = 4

  return { map, bumpMap }
}

function getAssets(): SharedAssets {
  if (cachedAssets) return cachedAssets

  const deckTex = buildFlightDeckTextures()
  const hangarTex = buildHangarFloorTextures()
  const hullTex = buildHullPlateTextures()
  const torpTex = buildAircraftSkinTexture('torpedo')
  const diveTex = buildAircraftSkinTexture('dive')

  cachedAssets = {
    flightDeckMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: deckTex.map,
      roughnessMap: deckTex.roughnessMap,
      bumpMap: deckTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.84,
      metalness: 0.24,
    }),
    hangarFloorMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: hangarTex.map,
      roughnessMap: hangarTex.roughnessMap,
      roughness: 0.72,
      metalness: 0.32,
    }),
    hullSteelMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: hullTex.map,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.64,
      metalness: 0.42,
    }),
    steelVCMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.48,
    }),
    hangarWallMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.7,
      metalness: 0.34,
    }),
    warmLampMat: new T.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: new T.Color(0xffb85c),
      emissiveIntensity: 2.1,
      roughness: 0.25,
      metalness: 0.1,
    }),
    bridgeGlassMat: new T.MeshStandardMaterial({
      color: 0x1e3442,
      emissive: new T.Color(0x162630),
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.85,
    }),
    navLightRedMat: new T.MeshStandardMaterial({
      color: 0xff453a,
      emissive: new T.Color(0xe62e24),
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    navLightGreenMat: new T.MeshStandardMaterial({
      color: 0x34e070,
      emissive: new T.Color(0x20b854),
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    planeTorpedoMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: torpTex.map,
      bumpMap: torpTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.54,
      metalness: 0.34,
    }),
    planeDiveMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: diveTex.map,
      bumpMap: diveTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.5,
      metalness: 0.38,
    }),
    planeUnderMat: new T.MeshStandardMaterial({
      color: 0x9aa49c,
      roughness: 0.6,
      metalness: 0.28,
    }),
    planeMetalVCMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.58,
    }),
    planeCanopyGlassMat: new T.MeshStandardMaterial({
      color: 0x3c6472,
      roughness: 0.08,
      metalness: 0.42,
      transparent: true,
      opacity: 0.46,
    }),
    planeCanopyFrameMat: new T.MeshStandardMaterial({
      color: 0x222c24,
      roughness: 0.48,
      metalness: 0.46,
    }),
    planeRubberMat: new T.MeshStandardMaterial({
      color: 0x1b1d20,
      roughness: 0.88,
      metalness: 0.08,
    }),
    payloadMat: new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.62,
    }),
  }

  return cachedAssets
}

// ---------------------------------------------------------------------------
// Custom Airfoil Wing Loft Builder (for authentic naval warplane wings & tails)
// ---------------------------------------------------------------------------

interface AirfoilOptions {
  span: number
  dir: 1 | -1 // +1 = starboard (+Z), -1 = port (-Z)
  rootChord: number
  tipChord: number
  rootThick: number
  tipThick: number
  sweepX: number // tip leading-edge X shift relative to root
  dihedralY: number // tip Y shift relative to root
  rootOffsetX?: number // shifts root chord center along X
  roundedTip?: boolean
  stations?: number
}

function createAirfoilGeometry(opts: AirfoilOptions): T.BufferGeometry {
  const stations = opts.stations ?? 6
  const profilePts = 12 // closed airfoil loop around chord
  // Cambered NACA-style profile parameterized from trailing edge -> upper -> leading -> lower -> trailing
  const profile: Array<[number, number]> = []
  for (let i = 0; i <= profilePts; i++) {
    const theta = (i / profilePts) * Math.PI * 2
    // x in [-0.5, +0.5], where +0.5 is leading edge (+X) and -0.5 is trailing edge (-X)
    const xc = 0.5 * Math.cos(theta) // starts +0.5 (LE), goes to -0.5 (TE), back to +0.5
    // Classic airfoil thickness distribution around t = (0.5 - xc) in [0, 1]
    const s = Math.max(0, Math.min(1, 0.5 - xc))
    const halfT =
      0.5 *
      (1.48 * Math.sqrt(Math.max(s, 0.0001)) -
        0.63 * s -
        1.75 * s * s +
        1.42 * s * s * s -
        0.51 * s * s * s * s)
    const camber = 0.075 * Math.sin(Math.PI * s)
    const y = (Math.sin(theta) >= 0 ? halfT : -halfT * 0.72) + camber
    profile.push([xc, y])
  }

  const rings: Array<Array<[number, number, number]>> = []
  const uCoords: number[] = []

  for (let si = 0; si <= stations; si++) {
    const f = si / stations
    let chordScale = 1 - f
    let tipRound = 1.0
    if (opts.roundedTip && f > 0.78) {
      const tf = (f - 0.78) / 0.22
      tipRound = Math.sqrt(Math.max(0.02, 1 - tf * tf))
    }
    const chord =
      (opts.rootChord * chordScale + opts.tipChord * f) *
      (opts.roundedTip ? (f > 0.78 ? 0.35 + 0.65 * tipRound : 1) : 1)
    const thick =
      (opts.rootThick * chordScale + opts.tipThick * f) *
      (opts.roundedTip && f > 0.78 ? Math.max(0.22, tipRound) : 1)
    const cx = (opts.rootOffsetX ?? 0) + opts.sweepX * f
    const cy = opts.dihedralY * f
    const cz = opts.dir * opts.span * f

    const ring: Array<[number, number, number]> = []
    for (let pi = 0; pi <= profilePts; pi++) {
      const [px, py] = profile[pi]
      ring.push([cx + px * chord, cy + py * thick, cz])
    }
    rings.push(ring)
    uCoords.push(f)
  }

  const positions: number[] = []
  const uvs: number[] = []

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1])
  }

  for (let si = 0; si < stations; si++) {
    const r0 = rings[si]
    const r1 = rings[si + 1]
    const u0 = uCoords[si]
    const u1 = uCoords[si + 1]

    for (let pi = 0; pi < profilePts; pi++) {
      const v0 = pi / profilePts
      const v1 = (pi + 1) / profilePts
      const a = r0[pi]
      const b = r0[pi + 1]
      const c = r1[pi + 1]
      const d = r1[pi]
      if (opts.dir > 0) {
        pushTri(a, b, c, [u0, v0], [u0, v1], [u1, v1])
        pushTri(a, c, d, [u0, v0], [u1, v1], [u1, v0])
      } else {
        pushTri(a, c, b, [u0, v0], [u1, v1], [u0, v1])
        pushTri(a, d, c, [u0, v0], [u1, v0], [u1, v1])
      }
    }
  }

  // Cap root and tip cleanly with outward normals
  const capRing = (ring: Array<[number, number, number]>, flip: boolean) => {
    let mx = 0
    let my = 0
    let mz = 0
    for (let i = 0; i < profilePts; i++) {
      mx += ring[i][0]
      my += ring[i][1]
      mz += ring[i][2]
    }
    const center: [number, number, number] = [
      mx / profilePts,
      my / profilePts,
      mz / profilePts,
    ]
    for (let i = 0; i < profilePts; i++) {
      const p0 = ring[i]
      const p1 = ring[i + 1]
      if (flip) {
        pushTri(center, p1, p0, [0.5, 0.5], [1, 0], [0, 0])
      } else {
        pushTri(center, p0, p1, [0.5, 0.5], [0, 0], [1, 0])
      }
    }
  }
  capRing(rings[0], opts.dir > 0)
  capRing(rings[stations], opts.dir < 0)

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------
// Warplane Builder: Torpedo Bomber (B6N-inspired) & Dive Bomber (D4Y-inspired)
// ---------------------------------------------------------------------------

function buildFuselageLathe(
  profile: Array<[number, number]>,
): T.BufferGeometry {
  // profile is [xAlongLength, radius] from tail (-X) to nose (+X)
  // LatheGeometry revolves around +Y, so map radius -> x, xAlongLength -> y, then rotateZ(-PI/2)
  const pts = profile.map(([x, r]) => new T.Vector2(Math.max(0.002, r), x))
  const g = new T.LatheGeometry(pts, 18)
  g.rotateZ(-Math.PI / 2)
  g.computeVertexNormals()
  return g
}

function addCanopy(
  batch: MeshBatcher,
  assets: SharedAssets,
  kind: WarplaneKind,
): void {
  const isTorp = kind === 'torpedo'
  // Canopy spans along X above fuselage spine (y around 0.34..0.44)
  const xFront = isTorp ? 0.24 : 0.2
  const xRear = isTorp ? -0.28 : -0.22
  const xMid = (xFront + xRear) * 0.5
  const len = xFront - xRear
  const width = isTorp ? 0.142 : 0.124
  const baseY = isTorp ? 0.335 : 0.315
  const peakH = isTorp ? 0.115 : 0.098

  // Cockpit dark interior tub + crew headrests/seats + instrument coaming
  batch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.BoxGeometry(len * 0.88, 0.045, width * 0.78),
    mat4TRS(xMid, baseY + 0.015, 0),
    { color: 0x1c211e },
  )
  const seats = isTorp ? [0.11, -0.04, -0.17] : [0.08, -0.1]
  for (const sx of seats) {
    batch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.032, 0.072, 0.058),
      mat4TRS(sx, baseY + 0.048, 0, 0, 0, 0.16),
      { color: 0x3f362c },
    )
  }
  // Instrument coaming glare shield
  batch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.BoxGeometry(0.065, 0.045, width * 0.76),
    mat4TRS(xFront - 0.04, baseY + 0.042, 0),
    { color: 0x181b1d },
  )

  // Translucent canopy glazing (sculpted multi-section dome)
  const glassProfile: Array<[number, number]> = [
    [xRear - 0.02, 0.012],
    [xRear + 0.04, width * 0.42],
    [xMid, width * 0.52],
    [xFront - 0.09, width * 0.49],
    [xFront - 0.01, width * 0.34],
    [xFront + 0.03, 0.005],
  ]
  const glassGeom = buildFuselageLathe(glassProfile)
  // Squash lower half and shape into sleek teardrop canopy
  const pos = glassGeom.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ny = y >= 0 ? y * (peakH / (width * 0.52)) : y * 0.12
    pos.setY(i, ny)
    pos.setZ(i, z * 0.96)
  }
  glassGeom.computeVertexNormals()
  batch.add(
    'canopyGlass',
    assets.planeCanopyGlassMat,
    glassGeom,
    mat4TRS(0, baseY + 0.006, 0),
    { castShadow: false, receiveShadow: false },
  )

  // 3D Canopy Framing: transverse arch hoops + longitudinal spine/sill rails
  const hoopXs = isTorp
    ? [xFront - 0.055, xFront - 0.155, -0.02, -0.14, xRear + 0.05]
    : [xFront - 0.05, 0.04, -0.08, xRear + 0.04]

  for (let hi = 0; hi < hoopXs.length; hi++) {
    const hx = hoopXs[hi]
    const t = (hx - xRear) / len
    const archFactor = Math.sin(Math.max(0.08, Math.min(0.92, t)) * Math.PI)
    const rArch = width * (0.36 + 0.15 * archFactor)
    const hoop = new T.TorusGeometry(rArch, 0.0065, 5, 12, Math.PI)
    // Scale vertically to match canopy peak height, then orient across Z and slant front windscreen aft
    hoop.scale(1, (peakH / (width * 0.51)) * (0.76 + 0.26 * archFactor), 1)
    hoop.rotateY(Math.PI / 2)
    batch.add(
      'canopyFrame',
      assets.planeCanopyFrameMat,
      hoop,
      mat4TRS(hx, baseY + 0.008, 0, 0, 0, hi === 0 ? 0.34 : 0),
    )
  }

  // Longitudinal upper spine & side sill mullions
  for (const [fy, fz] of [
    [baseY + peakH * 0.92, 0],
    [baseY + peakH * 0.48, width * 0.45],
    [baseY + peakH * 0.48, -width * 0.45],
    [baseY + 0.012, width * 0.49],
    [baseY + 0.012, -width * 0.49],
  ]) {
    batch.add(
      'canopyFrame',
      assets.planeCanopyFrameMat,
      new T.BoxGeometry(len * 0.82, 0.008, 0.008),
      mat4TRS(xMid - 0.01, fy, fz),
    )
  }

  // Rear dorsal defensive machine gun barrel protruding subtly aft
  const mg = makeTubeBetween(
    new T.Vector3(xRear + 0.06, baseY + 0.065, 0),
    new T.Vector3(xRear - 0.075, baseY + 0.085, 0),
    0.005,
    0.0038,
    6,
  )
  batch.add('planeMetal', assets.planeMetalVCMat, mg.geom, mg.mat, {
    color: 0x202428,
  })
}

function addPayloadMesh(
  root: T.Group,
  assets: SharedAssets,
  kind: WarplaneKind,
): void {
  const geoms: T.BufferGeometry[] = []
  const push = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    geoms.push(normalizeGeometry(g, m, color, true))
    g.dispose()
  }

  if (kind === 'torpedo') {
    // Type 91 Aerial Torpedo slung beneath centerline belly (y = 0.105, bottom = 0.061 > 0)
    const cy = 0.105
    const cx = 0.06
    // Main silver-steel body
    push(
      new T.CylinderGeometry(0.043, 0.043, 0.4, 14),
      mat4TRS(cx, cy, 0, 0, 0, Math.PI / 2),
      0x8e969d,
    )
    // Dark warhead nose cone
    push(
      new T.SphereGeometry(0.043, 14, 10),
      mat4TRS(cx + 0.2, cy, 0, 0, 0, 0, 1.45, 1.0, 1.0),
      0x2b3137,
    )
    // Yellow warhead identification ring (non-political ordnance marking)
    push(
      new T.CylinderGeometry(0.0445, 0.0445, 0.022, 14),
      mat4TRS(cx + 0.175, cy, 0, 0, 0, Math.PI / 2),
      0xd8a832,
    )
    // Tapered tail cone
    push(
      new T.CylinderGeometry(0.043, 0.015, 0.15, 12),
      mat4TRS(cx - 0.275, cy, 0, 0, 0, Math.PI / 2),
      0x5c646b,
    )
    // Stabilizing cruciform fins + wooden/steel tail shroud box
    push(
      new T.BoxGeometry(0.085, 0.092, 0.008),
      mat4TRS(cx - 0.305, cy, 0),
      0x6b563c,
    )
    push(
      new T.BoxGeometry(0.085, 0.008, 0.092),
      mat4TRS(cx - 0.305, cy, 0),
      0x6b563c,
    )
    // Box shroud ring
    push(
      new T.BoxGeometry(0.042, 0.007, 0.096),
      mat4TRS(cx - 0.33, cy + 0.045, 0),
      0x7c6546,
    )
    push(
      new T.BoxGeometry(0.042, 0.007, 0.096),
      mat4TRS(cx - 0.33, cy - 0.045, 0),
      0x7c6546,
    )
    push(
      new T.BoxGeometry(0.042, 0.096, 0.007),
      mat4TRS(cx - 0.33, cy, 0.045),
      0x7c6546,
    )
    push(
      new T.BoxGeometry(0.042, 0.096, 0.007),
      mat4TRS(cx - 0.33, cy, -0.045),
      0x7c6546,
    )
    // Brass twin tail screws
    push(
      new T.BoxGeometry(0.008, 0.056, 0.012),
      mat4TRS(cx - 0.36, cy, 0, 0.4, 0, 0),
      0xc99c42,
    )
    push(
      new T.BoxGeometry(0.008, 0.012, 0.056),
      mat4TRS(cx - 0.36, cy, 0, 0.4, 0, 0),
      0xc99c42,
    )
  } else {
    // 500kg Armor-Piercing Centerline Dive Bomb (y = 0.106, bottom = 0.056 > 0)
    const cy = 0.106
    const cx = 0.05
    const bombProfile: Array<[number, number]> = [
      [-0.17, 0.012],
      [-0.1, 0.036],
      [-0.02, 0.049],
      [0.08, 0.05],
      [0.15, 0.036],
      [0.2, 0.014],
      [0.22, 0.003],
    ]
    push(buildFuselageLathe(bombProfile), mat4TRS(cx, cy, 0), 0x3b423c)
    // Yellow nose band
    push(
      new T.CylinderGeometry(0.042, 0.048, 0.022, 14),
      mat4TRS(cx + 0.125, cy, 0, 0, 0, Math.PI / 2),
      0xd8a832,
    )
    // Nose impact fuse vane
    push(
      new T.CylinderGeometry(0.006, 0.008, 0.026, 8),
      mat4TRS(cx + 0.226, cy, 0, 0, 0, Math.PI / 2),
      0xb89644,
    )
    // Cruciform steel tail fins + box ring
    push(
      new T.BoxGeometry(0.095, 0.096, 0.007),
      mat4TRS(cx - 0.155, cy, 0),
      0x2f3532,
    )
    push(
      new T.BoxGeometry(0.095, 0.007, 0.096),
      mat4TRS(cx - 0.155, cy, 0),
      0x2f3532,
    )
    push(
      new T.BoxGeometry(0.036, 0.006, 0.098),
      mat4TRS(cx - 0.188, cy + 0.047, 0),
      0x454c48,
    )
    push(
      new T.BoxGeometry(0.036, 0.006, 0.098),
      mat4TRS(cx - 0.188, cy - 0.047, 0),
      0x454c48,
    )
    push(
      new T.BoxGeometry(0.036, 0.098, 0.006),
      mat4TRS(cx - 0.188, cy, 0.047),
      0x454c48,
    )
    push(
      new T.BoxGeometry(0.036, 0.098, 0.006),
      mat4TRS(cx - 0.188, cy, -0.047),
      0x454c48,
    )
  }

  const merged = safeMerge(geoms)
  const payloadMesh = new T.Mesh(merged, assets.payloadMat)
  payloadMesh.name = 'payload'
  payloadMesh.castShadow = true
  payloadMesh.receiveShadow = true
  root.add(payloadMesh)
}

export function createWarplane(kind: WarplaneKind): WarplaneModel {
  const assets = getAssets()
  const root = new T.Group()
  root.name = `warplane_${kind}`

  const isTorp = kind === 'torpedo'
  const skinMat = isTorp ? assets.planeTorpedoMat : assets.planeDiveMat
  const staticBatch = new MeshBatcher()

  // --- 1. Sculpted Fuselage (+X nose to -X tail, total length ~1.45) ---
  const fuseY = isTorp ? 0.275 : 0.262
  if (isTorp) {
    // Muscular radial-engine fuselage (B6N Tenzan-inspired)
    const fuseProfile: Array<[number, number]> = [
      [-0.78, 0.018],
      [-0.66, 0.048],
      [-0.44, 0.082],
      [-0.18, 0.106],
      [0.1, 0.116],
      [0.36, 0.118],
      [0.49, 0.114],
      [0.54, 0.095],
    ]
    const fuseG = buildFuselageLathe(fuseProfile)
    // Gently heighten fuselage cross-section for authentic deep naval belly
    fuseG.scale(1, 1.14, 0.95)
    staticBatch.add('skin', skinMat, fuseG, mat4TRS(0, fuseY, 0))

    // Dark gunmetal radial engine cowling ring & lip
    const cowlRing = new T.CylinderGeometry(0.114, 0.122, 0.16, 18, 1, false)
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      cowlRing,
      mat4TRS(0.46, fuseY, 0, 0, 0, Math.PI / 2),
      { color: 0x22272c },
    )
    // Recessed dark engine face & radial cylinder star inside cowling opening
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.095, 0.095, 0.02, 16),
      mat4TRS(0.532, fuseY, 0, 0, 0, Math.PI / 2),
      { color: 0x121518 },
    )
    for (let c = 0; c < 9; c++) {
      const ang = (c / 9) * Math.PI * 2
      staticBatch.add(
        'planeMetal',
        assets.planeMetalVCMat,
        new T.CylinderGeometry(0.013, 0.014, 0.072, 6),
        mat4TRS(
          0.535,
          fuseY + Math.cos(ang) * 0.052,
          Math.sin(ang) * 0.052,
          ang,
          0,
          0,
        ),
        { color: 0x5c636b },
      )
    }
    // Top carburetor intake scoop & underside oil cooler scoop
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.12, 0.028, 0.044),
      mat4TRS(0.45, fuseY + 0.118, 0),
      { color: 0x242a2e },
    )
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.16, 0.032, 0.068),
      mat4TRS(0.36, fuseY - 0.118, 0),
      { color: 0x3b4440 },
    )
    // Exhaust stubs along cowling flanks
    for (const sgn of [-1, 1]) {
      for (let e = 0; e < 3; e++) {
        staticBatch.add(
          'planeMetal',
          assets.planeMetalVCMat,
          new T.CylinderGeometry(0.008, 0.009, 0.055, 6),
          mat4TRS(
            0.36 - e * 0.022,
            fuseY - 0.045 + e * 0.018,
            sgn * 0.116,
            0,
            sgn * 0.25,
            Math.PI / 2,
          ),
          { color: 0x4b3428 },
        )
      }
    }
    // Sway braces for torpedo
    for (const bx of [0.16, -0.04]) {
      for (const sgn of [-1, 1]) {
        const brace = makeTubeBetween(
          new T.Vector3(bx, fuseY - 0.11, sgn * 0.048),
          new T.Vector3(bx, 0.135, sgn * 0.025),
          0.0045,
          0.0045,
          5,
        )
        staticBatch.add(
          'planeMetal',
          assets.planeMetalVCMat,
          brace.geom,
          brace.mat,
          { color: 0x31383e },
        )
      }
    }
  } else {
    // Sleek inline V-12 fuselage (D4Y Suisei-inspired dive bomber)
    const fuseProfile: Array<[number, number]> = [
      [-0.77, 0.016],
      [-0.64, 0.044],
      [-0.4, 0.072],
      [-0.14, 0.094],
      [0.12, 0.102],
      [0.34, 0.095],
      [0.48, 0.078],
      [0.56, 0.054],
    ]
    const fuseG = buildFuselageLathe(fuseProfile)
    fuseG.scale(1, 1.18, 0.86)
    staticBatch.add('skin', skinMat, fuseG, mat4TRS(0, fuseY, 0))

    // Iconic chin radiator scoop beneath inline nose
    staticBatch.add(
      'skin',
      skinMat,
      new T.BoxGeometry(0.24, 0.056, 0.092),
      mat4TRS(0.41, fuseY - 0.078, 0, 0, 0, 0.08),
    )
    // Dark radiator intake face
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.014, 0.042, 0.076),
      mat4TRS(0.532, fuseY - 0.068, 0),
      { color: 0x16191d },
    )
    // Matte dark anti-glare strip atop nose cowling
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.24, 0.014, 0.062),
      mat4TRS(0.35, fuseY + 0.098, 0, 0, 0, -0.14),
      { color: 0x1b1e21 },
    )
    // Twin rows of 6 inline V-12 exhaust ejector stacks
    for (const sgn of [-1, 1]) {
      for (let e = 0; e < 6; e++) {
        staticBatch.add(
          'planeMetal',
          assets.planeMetalVCMat,
          new T.CylinderGeometry(0.006, 0.007, 0.036, 5),
          mat4TRS(
            0.48 - e * 0.036,
            fuseY + 0.012,
            sgn * 0.078,
            0,
            sgn * 0.38,
            Math.PI / 2,
          ),
          { color: 0x4d3528 },
        )
      }
    }
    // Swinging dive-bomb trapeze crutch
    for (const sgn of [-1, 1]) {
      const arm = makeTubeBetween(
        new T.Vector3(0.14, fuseY - 0.095, sgn * 0.044),
        new T.Vector3(0.05, 0.142, sgn * 0.032),
        0.005,
        0.005,
        5,
      )
      staticBatch.add('planeMetal', assets.planeMetalVCMat, arm.geom, arm.mat, {
        color: 0x353c42,
      })
    }
  }

  // Light grey-green IJN underside belly fairing
  staticBatch.add(
    'under',
    assets.planeUnderMat,
    new T.BoxGeometry(0.62, 0.038, isTorp ? 0.17 : 0.145),
    mat4TRS(0.02, fuseY - 0.094, 0),
  )

  // Subtle non-political manufacturer/tactical white tail-boom identification stripe
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.CylinderGeometry(
      isTorp ? 0.068 : 0.06,
      isTorp ? 0.075 : 0.066,
      0.042,
      16,
    ),
    mat4TRS(-0.43, fuseY, 0, 0, 0, Math.PI / 2),
    { color: isTorp ? 0xd9d2b8 : 0xcbd4d8 },
  )

  // --- 2. Canopy Framing & Interior ---
  addCanopy(staticBatch, assets, kind)

  // --- 3. Inner Fixed Wing Stubs (out to fold hinge |z| = 0.31 / 0.30) ---
  const hingeZ = isTorp ? 0.315 : 0.3
  const wingY = isTorp ? 0.205 : 0.198
  const wingX = isTorp ? 0.09 : 0.08
  const rootChord = isTorp ? 0.39 : 0.36
  const midChord = isTorp ? 0.33 : 0.3
  const tipChord = isTorp ? 0.16 : 0.135
  const rootThick = isTorp ? 0.064 : 0.056
  const midThick = isTorp ? 0.05 : 0.044
  const tipThick = isTorp ? 0.022 : 0.018
  const outerSpan = (isTorp ? 0.93 : 0.91) - hingeZ

  for (const dir of [-1, 1] as const) {
    const innerWing = createAirfoilGeometry({
      span: hingeZ,
      dir,
      rootChord,
      tipChord: midChord,
      rootThick,
      tipThick: midThick,
      sweepX: -0.02,
      dihedralY: 0.012,
      rootOffsetX: wingX,
      roundedTip: false,
      stations: 4,
    })
    staticBatch.add('skin', skinMat, innerWing, mat4TRS(0, wingY, 0))

    // Wing-root fillet fairing
    staticBatch.add(
      'skin',
      skinMat,
      new T.BoxGeometry(rootChord * 0.85, 0.048, 0.06),
      mat4TRS(wingX - 0.02, wingY + 0.016, dir * 0.095),
    )

    // Yellow leading-edge aviation recognition strip (inner wing)
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.02, 0.016, hingeZ * 0.7),
      mat4TRS(
        wingX + rootChord * 0.43,
        wingY + 0.008,
        dir * (hingeZ * 0.56),
        0,
        dir * 0.09,
        0,
      ),
      { color: 0xdca72c },
    )

    // Visible wing-fold hinge rib & knuckle fairing at |z| = hingeZ
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(midChord * 0.78, midThick * 0.65, 0.016),
      mat4TRS(wingX - 0.02, wingY + 0.012, dir * hingeZ),
      { color: 0x3b4448 },
    )

    // Dive-bomber perforated underwing dive-brake flaps
    if (!isTorp) {
      staticBatch.add(
        'planeMetal',
        assets.planeMetalVCMat,
        new T.BoxGeometry(0.075, 0.008, 0.14),
        mat4TRS(wingX - 0.08, wingY - 0.018, dir * 0.21, 0, 0, -0.18),
        { color: 0x7c3b36 },
      )
    }
  }

  // --- 4. Tail Surfaces (Vertical Fin, Rudder, Horizontal Stabilizers, Tailhook) ---
  const tailX = -0.68
  // Horizontal stabilizers (port & starboard)
  for (const dir of [-1, 1] as const) {
    const hStab = createAirfoilGeometry({
      span: isTorp ? 0.3 : 0.28,
      dir,
      rootChord: isTorp ? 0.21 : 0.19,
      tipChord: isTorp ? 0.105 : 0.095,
      rootThick: 0.024,
      tipThick: 0.012,
      sweepX: -0.045,
      dihedralY: 0.006,
      rootOffsetX: tailX,
      roundedTip: true,
      stations: 4,
    })
    staticBatch.add('skin', skinMat, hStab, mat4TRS(0, fuseY + 0.025, 0))
  }

  // Vertical stabilizer + rudder (built as rotated vertical airfoil)
  const vFin = createAirfoilGeometry({
    span: isTorp ? 0.25 : 0.22,
    dir: 1,
    rootChord: isTorp ? 0.26 : 0.24,
    tipChord: isTorp ? 0.12 : 0.1,
    rootThick: 0.026,
    tipThick: 0.012,
    sweepX: isTorp ? -0.025 : -0.055,
    dihedralY: 0,
    rootOffsetX: 0,
    roundedTip: true,
    stations: 4,
  })
  // Rotate +Z span upward to +Y
  staticBatch.add(
    'skin',
    skinMat,
    vFin,
    mat4TRS(tailX - 0.01, fuseY + 0.015, 0, -Math.PI / 2, 0, 0),
  )

  // Dorsal radio mast + fine taut aerial wire to tail fin tip
  const mastTop = new T.Vector3(
    isTorp ? -0.18 : 0.08,
    fuseY + (isTorp ? 0.26 : 0.24),
    0,
  )
  const mastBase = new T.Vector3(isTorp ? -0.21 : 0.05, fuseY + 0.095, 0)
  const mastTube = makeTubeBetween(mastBase, mastTop, 0.007, 0.0035, 6)
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    mastTube.geom,
    mastTube.mat,
    { color: 0x262c30 },
  )

  const finTip = new T.Vector3(
    tailX - 0.04,
    fuseY + (isTorp ? 0.245 : 0.215),
    0,
  )
  const wire = makeTubeBetween(mastTop, finTip, 0.0018, 0.0018, 4)
  staticBatch.add('planeMetal', assets.planeMetalVCMat, wire.geom, wire.mat, {
    color: 0x626a72,
    castShadow: false,
  })

  // Carrier arrestor tailhook tucked neatly under aft fuselage
  const hookArm = makeTubeBetween(
    new T.Vector3(-0.46, fuseY - 0.072, 0),
    new T.Vector3(-0.74, fuseY - 0.108, 0),
    0.005,
    0.004,
    5,
  )
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    hookArm.geom,
    hookArm.mat,
    { color: 0x383f46 },
  )
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.BoxGeometry(0.026, 0.018, 0.01),
    mat4TRS(-0.75, fuseY - 0.114, 0),
    { color: 0x24282c },
  )

  staticBatch.flush(root)

  // --- 5. Folding Outer Wings (Port & Starboard) ---
  const buildOuterWing = (dir: 1 | -1): T.Group => {
    const pivot = new T.Group()
    pivot.position.set(wingX - 0.02, wingY + 0.012, dir * hingeZ)

    const wBatch = new MeshBatcher()
    const outerG = createAirfoilGeometry({
      span: outerSpan,
      dir,
      rootChord: midChord,
      tipChord,
      rootThick: midThick,
      tipThick,
      sweepX: isTorp ? -0.05 : -0.065,
      dihedralY: 0.042,
      rootOffsetX: 0,
      roundedTip: true,
      stations: 6,
    })
    wBatch.add('outerSkin', skinMat, outerG)

    // Subtle light underside panel patch on outer wing
    wBatch.add(
      'outerUnder',
      assets.planeUnderMat,
      new T.BoxGeometry(midChord * 0.56, 0.008, outerSpan * 0.72),
      mat4TRS(-0.02, -0.006, dir * outerSpan * 0.42, dir * 0.065, 0, 0),
    )

    // Aileron trim tab & actuator fairing
    wBatch.add(
      'outerMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.042, 0.012, 0.014),
      mat4TRS(-0.08, -0.015, dir * outerSpan * 0.52),
      { color: 0x3b4448 },
    )

    // Wingtip navigation light (port = red, starboard = green)
    wBatch.add(
      'navLight',
      dir < 0 ? assets.navLightRedMat : assets.navLightGreenMat,
      new T.SphereGeometry(0.011, 8, 6),
      mat4TRS(isTorp ? -0.03 : -0.04, 0.042, dir * (outerSpan - 0.012)),
      { castShadow: false },
    )

    // Port wing pitot tube
    if (dir < 0) {
      const pitot = makeTubeBetween(
        new T.Vector3(0.09, 0.016, -outerSpan * 0.52),
        new T.Vector3(0.21, 0.016, -outerSpan * 0.52),
        0.0032,
        0.0022,
        5,
      )
      wBatch.add('outerMetal', assets.planeMetalVCMat, pitot.geom, pitot.mat, {
        color: 0x8c949c,
      })
    }

    wBatch.flush(pivot)
    root.add(pivot)
    return pivot
  }

  const leftWingPivot = buildOuterWing(-1)
  const rightWingPivot = buildOuterWing(1)

  // --- 6. Propeller Group (spin around +X) ---
  const propGroup = new T.Group()
  const propX = isTorp ? 0.565 : 0.575
  propGroup.position.set(propX, fuseY, 0)

  const propGeoms: T.BufferGeometry[] = []
  const pushProp = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    propGeoms.push(normalizeGeometry(g, m, color, true))
    g.dispose()
  }

  // Spinner cone
  const spinnerLen = isTorp ? 0.115 : 0.135
  const spinnerRad = isTorp ? 0.044 : 0.052
  pushProp(
    new T.ConeGeometry(spinnerRad, spinnerLen, 14),
    mat4TRS(spinnerLen * 0.32, 0, 0, 0, 0, -Math.PI / 2),
    isTorp ? 0x6c7379 : 0x262d32,
  )
  // Prop hub collar
  pushProp(
    new T.CylinderGeometry(spinnerRad * 0.85, spinnerRad * 0.92, 0.025, 12),
    mat4TRS(-0.01, 0, 0, 0, 0, Math.PI / 2),
    0x3a4046,
  )

  // Twisted naval propeller blades (4-blade for torpedo bomber, 3-blade for dive bomber)
  const bladeCount = isTorp ? 4 : 3
  const bladeLen = isTorp ? 0.212 : 0.202
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2
    const bladeRoot = new T.Matrix4()
      .makeRotationX(ang)
      .multiply(mat4TRS(0.002, bladeLen * 0.48, 0, 0, 0.34, 0))
    pushProp(
      new T.BoxGeometry(0.012, bladeLen * 0.82, 0.032),
      bladeRoot,
      0x3b2a22,
    )

    // Yellow safety blade tip
    const tipMat = new T.Matrix4()
      .makeRotationX(ang)
      .multiply(mat4TRS(0.002, bladeLen * 0.92, 0, 0, 0.34, 0))
    pushProp(new T.BoxGeometry(0.01, bladeLen * 0.14, 0.026), tipMat, 0xe0b22e)
  }

  const propMesh = new T.Mesh(safeMerge(propGeoms), assets.planeMetalVCMat)
  propMesh.castShadow = true
  propGroup.add(propMesh)
  root.add(propGroup)

  // --- 7. Retractable Landing Gear (wheels rest strictly at y = 0 when down) ---
  const wheelRadius = 0.064
  const gearPivotY = 0.195
  const gearX = 0.19
  const gearZ = isTorp ? 0.252 : 0.238
  const strutLen = gearPivotY - wheelRadius // 0.131 -> bottom of wheel at y = 0.000

  const buildMainGear = (dir: 1 | -1): { leg: T.Group; door: T.Group } => {
    const leg = new T.Group()
    leg.position.set(gearX, gearPivotY, dir * gearZ)

    const gBatch = new MeshBatcher()
    // Upper strut housing
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.012, 0.011, strutLen * 0.62, 8),
      mat4TRS(0, -strutLen * 0.31, 0),
      { color: 0x3f474e },
    )
    // Chrome oleo piston
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.0085, 0.0085, strutLen * 0.44, 8),
      mat4TRS(0, -strutLen * 0.78, 0),
      { color: 0xbcc4cc },
    )
    // Scissor torque link
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.016, 0.028, 0.007),
      mat4TRS(-0.012, -strutLen * 0.62, 0, 0, 0, 0.3),
      { color: 0x525a62 },
    )
    // Outer fairing plate attached to leg
    gBatch.add(
      'gearDoor',
      assets.planeUnderMat,
      new T.BoxGeometry(0.048, strutLen * 0.76, 0.007),
      mat4TRS(0, -strutLen * 0.42, dir * 0.016),
    )
    // Main tire (centered at local y = -strutLen -> world y = wheelRadius, bottom = 0.000)
    gBatch.add(
      'rubber',
      assets.planeRubberMat,
      new T.CylinderGeometry(wheelRadius, wheelRadius, 0.036, 14),
      mat4TRS(0, -strutLen, -dir * 0.016, Math.PI / 2, 0, 0),
    )
    // Wheel hubcap
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 0.04, 10),
      mat4TRS(0, -strutLen, -dir * 0.016, Math.PI / 2, 0, 0),
      { color: 0x7b838a },
    )
    gBatch.flush(leg)
    root.add(leg)

    // Inner wheel-well door hinged near fuselage root
    const door = new T.Group()
    door.position.set(gearX, 0.168, dir * 0.085)
    const doorMesh = new T.Mesh(
      new T.BoxGeometry(0.125, 0.007, 0.13),
      assets.planeUnderMat,
    )
    doorMesh.position.set(0, 0, dir * 0.065)
    doorMesh.castShadow = true
    door.add(doorMesh)
    root.add(door)

    return { leg, door }
  }

  const leftGear = buildMainGear(-1)
  const rightGear = buildMainGear(1)

  // Retractable tailwheel (connects cleanly to aft belly, bottom at y = 0.000 when down)
  const tailWheelRadius = 0.026
  const tailGearGroup = new T.Group()
  tailGearGroup.position.set(-0.65, 0.225, 0)
  {
    const tBatch = new MeshBatcher()
    const tStrut = 0.225 - tailWheelRadius
    tBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.006, 0.005, tStrut, 6),
      mat4TRS(0, -tStrut * 0.5, 0),
      { color: 0x454d54 },
    )
    tBatch.add(
      'rubber',
      assets.planeRubberMat,
      new T.CylinderGeometry(tailWheelRadius, tailWheelRadius, 0.018, 10),
      mat4TRS(0, -tStrut, 0, Math.PI / 2, 0, 0),
    )
    tBatch.flush(tailGearGroup)
  }
  root.add(tailGearGroup)

  // --- 8. Named Payload Mesh ('payload') ---
  addPayloadMesh(root, assets, kind)

  // --- 9. Wing-Fold, Propeller Spin & Gear Control Closures ---
  // Precomputed compound Sto-Wing fold axes for dive bomber (verified zero deck/tail/fuselage clip)
  const diveAxisR = new T.Vector3(-0.621, -0.451, 0.641).normalize()
  const diveAxisL = new T.Vector3(-0.621, -0.451, -0.641).normalize()

  const fold = (amount: number): void => {
    const t = Math.max(0, Math.min(1, amount))
    if (isTorp) {
      // Classic upward-inward carrier wing fold (116 deg): clears hangar ceiling (0.73 < 0.83) & no tip collision
      const angle = t * 2.02
      rightWingPivot.rotation.set(-angle, 0, 0)
      leftWingPivot.rotation.set(angle, 0, 0)
    } else {
      // Sleek upward-and-aft compound carrier fold alongside fuselage
      const angle = t * 2.05
      rightWingPivot.quaternion.setFromAxisAngle(diveAxisR, angle)
      leftWingPivot.quaternion.setFromAxisAngle(diveAxisL, -angle)
    }
  }

  const spin = (angle: number): void => {
    propGroup.rotation.x = angle
  }

  const gear = (down: boolean): void => {
    if (down) {
      rightGear.leg.rotation.x = 0
      leftGear.leg.rotation.x = 0
      rightGear.door.rotation.x = Math.PI * 0.46
      leftGear.door.rotation.x = -Math.PI * 0.46
      tailGearGroup.rotation.z = 0
      tailGearGroup.position.y = 0.225
      tailGearGroup.visible = true
    } else {
      // Retract inward flat into inner wing belly wells and close doors flush
      rightGear.leg.rotation.x = Math.PI * 0.5
      leftGear.leg.rotation.x = -Math.PI * 0.5
      rightGear.door.rotation.x = 0
      leftGear.door.rotation.x = 0
      tailGearGroup.rotation.z = -Math.PI * 0.48
      tailGearGroup.position.y = 0.24
      tailGearGroup.visible = false
    }
  }

  // Default initial pose: wings extended, gear lowered
  fold(0)
  gear(true)

  return { root, fold, spin, gear }
}

// ---------------------------------------------------------------------------
// IJN Taiho (1944) Armored-Deck Aircraft Carrier Builder
// ---------------------------------------------------------------------------

// Smooth naval hull beam functions (length 32, x in [-16, +16])
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function hullWaterlineHalfBeam(x: number): number {
  if (x >= 0) {
    const u = Math.min(1, x / 16)
    // Sleek fast-carrier bow entry
    return 1.72 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.35)), 0.68)
  }
  const u = Math.min(1, -x / 16)
  // Tapered cruiser stern run
  return 1.72 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.55)), 0.64)
}

function hullHangarHalfBeam(x: number): number {
  // Full hangar width +/-1.84 across x in [-12.4, +10.8], sweeping into hurricane bow & cruiser stern
  if (x >= -12.4 && x <= 10.8) return 1.84
  if (x > 10.8) {
    const t = smoothstep(10.8, 16.0, x)
    return 1.84 * (1 - t) + 0.04 * t
  }
  const t = smoothstep(-12.4, -16.0, x)
  return 1.84 * (1 - t) + 0.42 * t
}

function hullDeckEdgeHalfBeam(x: number): number {
  if (x <= 12.4) return 1.9
  const t = smoothstep(12.4, 15.8, x)
  return 1.9 * (1 - t) + 1.24 * t
}

/**
 * Builds a lofted curved steel warship hull between yStart and yEnd across xStations,
 * with vertex colors for underwater antifouling, dark waterline boot-top, and dark naval steel.
 */
function buildLoftedHullSection(
  xStations: number[],
  yLevels: number[],
  sides: Array<1 | -1>,
  beamFn: (x: number, y: number) => number,
  colorFn: (x: number, y: number) => T.Color,
  includeBottomKeel: boolean,
  closeEnds: { aft?: boolean; fore?: boolean } = {},
): T.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    c0: T.Color,
    c1: T.Color,
    c2: T.Color,
  ) => {
    positions.push(
      p0[0],
      p0[1],
      p0[2],
      p1[0],
      p1[1],
      p1[2],
      p2[0],
      p2[1],
      p2[2],
    )
    uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1])
    colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b)
  }

  for (const sgn of sides) {
    for (let xi = 0; xi < xStations.length - 1; xi++) {
      const x0 = xStations[xi]
      const x1 = xStations[xi + 1]
      const u0 = (x0 + 16) / 10
      const u1 = (x1 + 16) / 10

      for (let yi = 0; yi < yLevels.length - 1; yi++) {
        const y0 = yLevels[yi]
        const y1 = yLevels[yi + 1]
        const v0 = (y0 + 0.85) / 3.15
        const v1 = (y1 + 0.85) / 3.15

        const z00 = sgn * beamFn(x0, y0)
        const z10 = sgn * beamFn(x1, y0)
        const z01 = sgn * beamFn(x0, y1)
        const z11 = sgn * beamFn(x1, y1)

        const c00 = colorFn(x0, y0)
        const c10 = colorFn(x1, y0)
        const c01 = colorFn(x0, y1)
        const c11 = colorFn(x1, y1)

        if (sgn > 0) {
          pushTri(
            [x0, y0, z00],
            [x1, y0, z10],
            [x1, y1, z11],
            [u0, v0],
            [u1, v0],
            [u1, v1],
            c00,
            c10,
            c11,
          )
          pushTri(
            [x0, y0, z00],
            [x1, y1, z11],
            [x0, y1, z01],
            [u0, v0],
            [u1, v1],
            [u0, v1],
            c00,
            c11,
            c01,
          )
        } else {
          pushTri(
            [x0, y0, z00],
            [x1, y1, z11],
            [x1, y0, z10],
            [u0, v0],
            [u1, v1],
            [u1, v0],
            c00,
            c11,
            c10,
          )
          pushTri(
            [x0, y0, z00],
            [x0, y1, z01],
            [x1, y1, z11],
            [u0, v0],
            [u0, v1],
            [u1, v1],
            c00,
            c01,
            c11,
          )
        }
      }
    }
  }

  // Flat keel bottom closing port to starboard (outward -Y normal)
  if (includeBottomKeel && sides.length === 2) {
    const yK = yLevels[0]
    const cK = colorFn(0, yK)
    for (let xi = 0; xi < xStations.length - 1; xi++) {
      const x0 = xStations[xi]
      const x1 = xStations[xi + 1]
      const b0 = beamFn(x0, yK)
      const b1 = beamFn(x1, yK)
      pushTri(
        [x0, yK, -b0],
        [x1, yK, b1],
        [x0, yK, b0],
        [0, 0],
        [1, 1],
        [1, 0],
        cK,
        cK,
        cK,
      )
      pushTri(
        [x0, yK, -b0],
        [x1, yK, -b1],
        [x1, yK, b1],
        [0, 0],
        [0, 1],
        [1, 1],
        cK,
        cK,
        cK,
      )
    }
  }

  // Optional transom caps at aft (-X normal) or fore (+X normal) station
  if (sides.length === 2 && closeEnds.aft) {
    const xA = xStations[0]
    for (let yi = 0; yi < yLevels.length - 1; yi++) {
      const y0 = yLevels[yi]
      const y1 = yLevels[yi + 1]
      const b0 = beamFn(xA, y0)
      const b1 = beamFn(xA, y1)
      const c0 = colorFn(xA, y0)
      const c1 = colorFn(xA, y1)
      pushTri(
        [xA, y0, -b0],
        [xA, y1, b1],
        [xA, y1, -b1],
        [0, 0],
        [1, 1],
        [0, 1],
        c0,
        c1,
        c1,
      )
      pushTri(
        [xA, y0, -b0],
        [xA, y0, b0],
        [xA, y1, b1],
        [0, 0],
        [1, 0],
        [1, 1],
        c0,
        c0,
        c1,
      )
    }
  }
  if (sides.length === 2 && closeEnds.fore) {
    const xF = xStations[xStations.length - 1]
    for (let yi = 0; yi < yLevels.length - 1; yi++) {
      const y0 = yLevels[yi]
      const y1 = yLevels[yi + 1]
      const b0 = beamFn(xF, y0)
      const b1 = beamFn(xF, y1)
      const c0 = colorFn(xF, y0)
      const c1 = colorFn(xF, y1)
      pushTri(
        [xF, y0, -b0],
        [xF, y1, -b1],
        [xF, y1, b1],
        [0, 0],
        [0, 1],
        [1, 1],
        c0,
        c1,
        c1,
      )
      pushTri(
        [xF, y0, -b0],
        [xF, y1, b1],
        [xF, y0, b0],
        [0, 0],
        [1, 1],
        [1, 0],
        c0,
        c1,
        c0,
      )
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

function hullBeamAt(x: number, y: number): number {
  const wl = hullWaterlineHalfBeam(x)
  const hg = hullHangarHalfBeam(x)
  if (y <= 0) {
    // Smooth bilge curve from keel (y = -0.85) up to waterline (y = 0)
    const f = Math.max(0, Math.min(1, (y + 0.85) / 0.85))
    const bilge = 0.28 + 0.72 * Math.pow(f, 0.42)
    // Subtle bulbous bow fullness below waterline near bow
    const bulb =
      x > 14.2 && x < 15.8 && y < -0.15
        ? 0.14 * Math.sin(((x - 14.2) / 1.6) * Math.PI)
        : 0
    return Math.max(0.02, wl * bilge + bulb)
  }
  if (y <= 1.25) {
    const t = smoothstep(0, 1.25, y)
    return wl * (1 - t) + hg * t
  }
  // Upper enclosed hull (hurricane bow & aft stern taper up to flight deck y = 2.22)
  const deckB = hullDeckEdgeHalfBeam(x)
  const t = smoothstep(1.25, 2.22, y)
  if (x >= -12.4 && x <= 10.8) {
    return 1.84
  }
  return hg * (1 - t) + (deckB - 0.04) * t
}

function hullColorAt(x: number, y: number): T.Color {
  // Deep antifouling red-oxide underwater, dark boot-top at waterline, dark Kure steel grey above
  if (y < -0.06) return new T.Color(0x5a2522)
  if (y <= 0.14) return new T.Color(0x1e2329)
  const shade = 0.94 + 0.06 * Math.sin(x * 0.25)
  return new T.Color(0x46505a).multiplyScalar(shade)
}

/**
 * Builds a world-UV-mapped horizontal slab (for seamless flight deck & hangar floor panels).
 */
function buildUVSlab(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  yTop: number,
  thickness: number,
  uMin: number,
  uSpan: number,
  vMin: number,
  vSpan: number,
  zTaperRight?: { z0End: number; z1End: number },
): T.BufferGeometry {
  const yBot = yTop - thickness
  const z0R = zTaperRight ? zTaperRight.z0End : z0
  const z1R = zTaperRight ? zTaperRight.z1End : z1

  const positions: number[] = []
  const uvs: number[] = []

  const uvOf = (x: number, z: number): [number, number] => [
    (x - uMin) / uSpan,
    1 - (z - vMin) / vSpan,
  ]

  const quad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
    ud: [number, number],
  ) => {
    positions.push(
      a[0],
      a[1],
      a[2],
      b[0],
      b[1],
      b[2],
      c[0],
      c[1],
      c[2],
      a[0],
      a[1],
      a[2],
      c[0],
      c[1],
      c[2],
      d[0],
      d[1],
      d[2],
    )
    uvs.push(
      ua[0],
      ua[1],
      ub[0],
      ub[1],
      uc[0],
      uc[1],
      ua[0],
      ua[1],
      uc[0],
      uc[1],
      ud[0],
      ud[1],
    )
  }

  // Top face (+Y)
  quad(
    [x0, yTop, z1],
    [x1, yTop, z1R],
    [x1, yTop, z0R],
    [x0, yTop, z0],
    uvOf(x0, z1),
    uvOf(x1, z1R),
    uvOf(x1, z0R),
    uvOf(x0, z0),
  )
  // Bottom face (-Y)
  quad(
    [x0, yBot, z0],
    [x1, yBot, z0R],
    [x1, yBot, z1R],
    [x0, yBot, z1],
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  )
  // Starboard side (+Z)
  quad(
    [x0, yBot, z1],
    [x1, yBot, z1R],
    [x1, yTop, z1R],
    [x0, yTop, z1],
    [0, 0],
    [1, 0],
    [1, 0.05],
    [0, 0.05],
  )
  // Port side (-Z)
  quad(
    [x1, yBot, z0R],
    [x0, yBot, z0],
    [x0, yTop, z0],
    [x1, yTop, z0R],
    [0, 0],
    [1, 0],
    [1, 0.05],
    [0, 0.05],
  )
  // Fore side (+X)
  quad(
    [x1, yBot, z1R],
    [x1, yBot, z0R],
    [x1, yTop, z0R],
    [x1, yTop, z1R],
    [0, 0],
    [1, 0],
    [1, 0.05],
    [0, 0.05],
  )
  // Aft side (-X)
  quad(
    [x0, yBot, z0],
    [x0, yBot, z1],
    [x0, yTop, z1],
    [x0, yTop, z0],
    [0, 0],
    [1, 0],
    [1, 0.05],
    [0, 0.05],
  )

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------
// Naval Armament Helpers (Twin 10cm/65 Type 98 Turrets & Triple 25mm AA Tubs)
// ---------------------------------------------------------------------------

function addTwin10cmTurret(
  batch: MeshBatcher,
  assets: SharedAssets,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const baseMat = mat4TRS(x, y, z, 0, yaw, 0)
  const addLocal = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    const world = baseMat.clone().multiply(m)
    batch.add('steelVC', assets.steelVCMat, g, world, { color })
  }

  // Circular sponson deck + splinter shield ring
  addLocal(
    new T.CylinderGeometry(0.32, 0.28, 0.1, 12),
    mat4TRS(0, -0.05, 0),
    0x3b444d,
  )
  addLocal(
    new T.CylinderGeometry(0.24, 0.25, 0.14, 12),
    mat4TRS(0, 0.05, 0),
    0x454f58,
  )
  // Enclosed Type 98 curved turret house
  addLocal(
    new T.BoxGeometry(0.36, 0.22, 0.28),
    mat4TRS(-0.02, 0.21, 0),
    0x4d5762,
  )
  addLocal(
    new T.CylinderGeometry(0.14, 0.14, 0.34, 10),
    mat4TRS(-0.02, 0.3, 0, 0, 0, Math.PI / 2),
    0x48525c,
  )
  // Twin long 10cm/65 elevated AA barrels
  for (const bz of [-0.058, 0.058]) {
    addLocal(
      new T.CylinderGeometry(0.011, 0.017, 0.44, 8),
      mat4TRS(0.3, 0.31, bz, 0, 0, -Math.PI * 0.38),
      0x2a3037,
    )
  }
}

function addTriple25mmMount(
  batch: MeshBatcher,
  assets: SharedAssets,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const baseMat = mat4TRS(x, y, z, 0, yaw, 0)
  const addLocal = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    batch.add('steelVC', assets.steelVCMat, g, baseMat.clone().multiply(m), {
      color,
    })
  }

  // Gun tub sponson & armored splinter shield ring
  addLocal(
    new T.CylinderGeometry(0.23, 0.18, 0.08, 10),
    mat4TRS(0, -0.04, 0),
    0x3a434c,
  )
  addLocal(
    new T.CylinderGeometry(0.23, 0.23, 0.11, 10, 1, true),
    mat4TRS(0, 0.055, 0),
    0x4a535d,
  )
  // Gun pedestal & cradle
  addLocal(
    new T.CylinderGeometry(0.045, 0.065, 0.13, 8),
    mat4TRS(0, 0.065, 0),
    0x313840,
  )
  addLocal(new T.BoxGeometry(0.12, 0.075, 0.14), mat4TRS(0, 0.145, 0), 0x3d454e)
  // Triple 25mm barrels angled skyward
  for (const bz of [-0.036, 0, 0.036]) {
    addLocal(
      new T.CylinderGeometry(0.0065, 0.0085, 0.22, 6),
      mat4TRS(0.11, 0.205, bz, 0, 0, -Math.PI * 0.34),
      0x22272d,
    )
  }
}

// ---------------------------------------------------------------------------
// Starboard Funnel Island Builder (Taiho's iconic integrated canted funnel)
// ---------------------------------------------------------------------------

function buildIsland(roofBatch: MeshBatcher, assets: SharedAssets): void {
  // Mounted on starboard sponson z in [+1.64, +2.38], x in [+1.7, +6.7] (well clear of runway!)
  const add = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    roofBatch.add('islandSteel', assets.steelVCMat, g, m, { color })
  }

  // 1. Overhanging starboard island sponson & diagonal steel support gussets
  add(new T.BoxGeometry(5.2, 0.24, 0.72), mat4TRS(4.2, 2.18, 2.08), 0x3f4852)
  for (let gx = 1.9; gx <= 6.5; gx += 0.92) {
    const strut = makeTubeBetween(
      new T.Vector3(gx, 1.72, 1.84),
      new T.Vector3(gx, 2.14, 2.38),
      0.035,
      0.035,
      6,
    )
    add(strut.geom, strut.mat, 0x363e47)
  }

  // 2. Lower armored deckhouse (operations, flight control & funnel trunk base)
  add(new T.BoxGeometry(4.6, 0.62, 0.64), mat4TRS(4.25, 2.61, 1.98), 0x4b5560)
  // Rounded forward streamline nose on deckhouse
  add(
    new T.CylinderGeometry(0.31, 0.32, 0.62, 12),
    mat4TRS(6.55, 2.61, 1.98),
    0x4b5560,
  )
  // Flight-deck-side lookout walkway & coaming
  add(new T.BoxGeometry(4.4, 0.06, 0.14), mat4TRS(4.25, 2.94, 1.62), 0x3e4750)
  // Armored watertight doors & louvers along port side of island
  for (const dx of [2.6, 4.1, 5.6]) {
    add(new T.BoxGeometry(0.16, 0.34, 0.03), mat4TRS(dx, 2.52, 1.655), 0x323942)
  }

  // 3. Multi-tier Forward Bridge Tower (x = +4.6 to +6.55, y = 2.92 to 4.30)
  // Level 2: Navigation & Chart Deck
  add(new T.BoxGeometry(1.75, 0.56, 0.6), mat4TRS(5.52, 3.2, 1.98), 0x4f5964)
  add(
    new T.CylinderGeometry(0.29, 0.3, 0.56, 12),
    mat4TRS(6.38, 3.2, 1.98),
    0x4f5964,
  )
  // Open signal / wing bridge balconies (clear of z = 1.50!)
  add(new T.BoxGeometry(1.45, 0.14, 0.84), mat4TRS(5.6, 3.48, 1.98), 0x46505a)

  // Level 3: Enclosed Armored Navigation Bridge with recessed wrap-around glazing
  add(new T.BoxGeometry(1.38, 0.44, 0.54), mat4TRS(5.58, 3.74, 1.98), 0x525c67)
  // Bridge dark glass windows (forward & port/starboard)
  roofBatch.add(
    'bridgeGlass',
    assets.bridgeGlassMat,
    new T.BoxGeometry(0.12, 0.17, 0.48),
    mat4TRS(6.24, 3.78, 1.98),
  )
  roofBatch.add(
    'bridgeGlass',
    assets.bridgeGlassMat,
    new T.BoxGeometry(1.18, 0.17, 0.56),
    mat4TRS(5.6, 3.78, 1.98),
  )
  // Bridge roof visor / wind deflector overhang
  add(new T.BoxGeometry(1.52, 0.08, 0.66), mat4TRS(5.6, 3.98, 1.98), 0x414a54)

  // Level 4: Compass Bridge / Air-Control Open Deck & Forward Rangefinder Director
  add(new T.BoxGeometry(1.18, 0.24, 0.56), mat4TRS(5.54, 4.14, 1.98), 0x49535e)
  // Type 94 AA fire-control director dome + optical rangefinder arms
  add(
    new T.CylinderGeometry(0.18, 0.21, 0.26, 12),
    mat4TRS(5.78, 4.38, 1.98),
    0x525d68,
  )
  add(
    new T.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mat4TRS(5.78, 4.51, 1.98),
    0x525d68,
  )
  add(
    new T.CylinderGeometry(0.032, 0.032, 0.62, 8),
    mat4TRS(5.78, 4.44, 1.98, Math.PI / 2, 0, 0),
    0x3b434c,
  )

  // 4. Iconic Taiho Outward-Canting Integrated Armored Funnel (angled ~24 deg to +Z!)
  const funnelPivot = mat4TRS(3.25, 2.8, 2.02, 0.4, 0, -0.05)
  const addFunnel = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, funnelPivot.clone().multiply(m), color)
  }
  // Sculpted streamlined oval funnel casing
  addFunnel(
    new T.CylinderGeometry(0.46, 0.54, 1.85, 16),
    mat4TRS(0, 0.9, 0, 0, 0, 0, 1.55, 1, 0.76),
    0x4b5560,
  )
  // Structural steel strengthening collar bands around funnel
  for (const fy of [0.55, 1.15, 1.62]) {
    addFunnel(
      new T.CylinderGeometry(0.49, 0.5, 0.07, 16),
      mat4TRS(0, fy, 0, 0, 0, 0, 1.58, 1, 0.8),
      0x3b434c,
    )
  }
  // Soot-blackened funnel cap & internal exhaust baffles
  addFunnel(
    new T.CylinderGeometry(0.47, 0.48, 0.26, 16),
    mat4TRS(0, 1.86, 0, 0, 0, 0, 1.56, 1, 0.78),
    0x1b1e22,
  )
  addFunnel(
    new T.CylinderGeometry(0.4, 0.4, 0.06, 14),
    mat4TRS(0, 1.98, 0, 0, 0, 0, 1.48, 1, 0.7),
    0x101215,
  )
  // External steam waste pipes along aft funnel face
  for (const pz of [-0.14, 0.14]) {
    addFunnel(
      new T.CylinderGeometry(0.028, 0.032, 1.65, 8),
      mat4TRS(-0.74, 0.86, pz),
      0x353d46,
    )
  }

  // 5. Aft Fire-Control Platform & Searchlight behind funnel
  add(new T.BoxGeometry(0.88, 0.34, 0.54), mat4TRS(2.15, 3.08, 1.98), 0x4a545f)
  add(
    new T.CylinderGeometry(0.14, 0.16, 0.2, 10),
    mat4TRS(2.08, 3.35, 1.98),
    0x525c66,
  )
  // Naval searchlight drum
  add(
    new T.CylinderGeometry(0.085, 0.085, 0.14, 10),
    mat4TRS(2.42, 3.38, 1.86, 0, 0, Math.PI / 2),
    0x343c44,
  )

  // 6. Tapered Tripod Lattice Mast, Signal Yardarms & Type 21 Air-Search Radar Mattress
  const mastTop = new T.Vector3(4.58, 5.48, 2.02)
  const legBases = [
    new T.Vector3(4.85, 3.92, 1.98),
    new T.Vector3(4.36, 3.45, 1.8),
    new T.Vector3(4.36, 3.45, 2.24),
  ]
  for (const lb of legBases) {
    const leg = makeTubeBetween(lb, mastTop, 0.032, 0.014, 7)
    add(leg.geom, leg.mat, 0x454e58)
  }
  // Upper mast pole & crow's nest platform
  add(
    new T.CylinderGeometry(0.012, 0.018, 0.92, 7),
    mat4TRS(4.58, 5.88, 2.02),
    0x4b5560,
  )
  add(
    new T.CylinderGeometry(0.14, 0.12, 0.1, 10),
    mat4TRS(4.58, 4.86, 2.02),
    0x3d4650,
  )
  // Signal yardarms (transverse & gaff)
  add(
    new T.CylinderGeometry(0.01, 0.012, 1.25, 6),
    mat4TRS(4.58, 5.32, 2.02, Math.PI / 2, 0, 0),
    0x454e58,
  )
  add(
    new T.CylinderGeometry(0.008, 0.01, 0.78, 6),
    mat4TRS(4.58, 5.82, 2.02, Math.PI / 2, 0, 0),
    0x454e58,
  )
  const gaff = makeTubeBetween(
    new T.Vector3(4.58, 5.1, 2.02),
    new T.Vector3(4.02, 5.64, 2.02),
    0.01,
    0.007,
    6,
  )
  add(gaff.geom, gaff.mat, 0x454e58)

  // Authentic Type 21 "Mattress" Air-Search Radar Array atop bridge/mast
  const radCenter = new T.Vector3(5.12, 4.62, 1.98)
  add(
    new T.CylinderGeometry(0.035, 0.045, 0.36, 8),
    mat4TRS(radCenter.x, radCenter.y - 0.22, radCenter.z),
    0x3b434c,
  )
  // Radar outer frame (turned slightly forward-starboard)
  const radMat = mat4TRS(radCenter.x, radCenter.y, radCenter.z, 0, -0.35, 0)
  const addRad = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, radMat.clone().multiply(m), color)
  }
  addRad(new T.BoxGeometry(0.025, 0.022, 0.62), mat4TRS(0, 0.16, 0), 0x5c6670)
  addRad(new T.BoxGeometry(0.025, 0.022, 0.62), mat4TRS(0, -0.16, 0), 0x5c6670)
  for (const rz of [-0.3, -0.15, 0, 0.15, 0.3]) {
    addRad(new T.BoxGeometry(0.018, 0.34, 0.018), mat4TRS(0, 0, rz), 0x6c7782)
  }
  for (const ry of [-0.08, 0, 0.08]) {
    addRad(new T.BoxGeometry(0.014, 0.014, 0.6), mat4TRS(0, ry, 0), 0x6c7782)
  }
}

// ---------------------------------------------------------------------------
// Hangar Service Gear Builder (tucked cleanly outside reserved runway/staging)
// ---------------------------------------------------------------------------

function addHangarServiceGear(
  rootBatch: MeshBatcher,
  assets: SharedAssets,
): void {
  const floorY = 1.25
  const add = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    rootBatch.add('steelVC', assets.steelVCMat, g, m, { color })
  }

  // 1. Flight-deck handling tractor tucked in forward port corner (x=+9.8, z=-1.36)
  const tractorMat = mat4TRS(9.85, floorY, -1.36, 0, 0.22, 0)
  const addTrac = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, tractorMat.clone().multiply(m), color)
  }
  addTrac(new T.BoxGeometry(0.56, 0.18, 0.28), mat4TRS(0, 0.15, 0), 0xc79532)
  addTrac(new T.BoxGeometry(0.28, 0.14, 0.22), mat4TRS(0.12, 0.26, 0), 0xb58529)
  addTrac(new T.BoxGeometry(0.16, 0.11, 0.2), mat4TRS(-0.16, 0.28, 0), 0x3c342b)
  for (const [wx, wz] of [
    [-0.18, -0.15],
    [-0.18, 0.15],
    [0.18, -0.15],
    [0.18, 0.15],
  ]) {
    addTrac(
      new T.CylinderGeometry(0.072, 0.072, 0.05, 10),
      mat4TRS(wx, 0.072, wz, Math.PI / 2, 0, 0),
      0x1a1d20,
    )
  }

  // 2. Ordnance Torpedo Dolly tucked along port wall (x=-3.2, z=-1.52 — outside |z|<1.3)
  const addTorpDolly = (dx: number, dz: number) => {
    add(
      new T.BoxGeometry(0.72, 0.04, 0.22),
      mat4TRS(dx, floorY + 0.08, dz),
      0x454e56,
    )
    for (const wx of [-0.26, 0.26]) {
      for (const wz of [-0.11, 0.11]) {
        add(
          new T.CylinderGeometry(0.042, 0.042, 0.03, 8),
          mat4TRS(dx + wx, floorY + 0.042, dz + wz, Math.PI / 2, 0, 0),
          0x1c1f22,
        )
      }
    }
    // Spare torpedo resting on cradles
    add(
      new T.CylinderGeometry(0.044, 0.044, 0.52, 12),
      mat4TRS(dx + 0.03, floorY + 0.155, dz, 0, 0, Math.PI / 2),
      0x869098,
    )
    add(
      new T.SphereGeometry(0.044, 10, 8),
      mat4TRS(dx + 0.29, floorY + 0.155, dz),
      0x2c3238,
    )
    add(
      new T.BoxGeometry(0.07, 0.09, 0.09),
      mat4TRS(dx - 0.25, floorY + 0.155, dz),
      0x705a3e,
    )
  }
  addTorpDolly(-3.2, -1.52)

  // 3. Bomb Ordnance Cart tucked along aft-port wall (x=-9.6, z=-1.52 — well clear of x=-11/-8, z=0!)
  const bx = -9.6
  const bz = -1.52
  add(
    new T.BoxGeometry(0.62, 0.04, 0.26),
    mat4TRS(bx, floorY + 0.08, bz),
    0x4a525a,
  )
  for (const wx of [-0.22, 0.22]) {
    for (const wz of [-0.12, 0.12]) {
      add(
        new T.CylinderGeometry(0.04, 0.04, 0.03, 8),
        mat4TRS(bx + wx, floorY + 0.04, bz + wz, Math.PI / 2, 0, 0),
        0x1b1e22,
      )
    }
  }
  for (const oz of [-0.06, 0.06]) {
    add(
      new T.CylinderGeometry(0.044, 0.036, 0.36, 10),
      mat4TRS(bx, floorY + 0.145, bz + oz, 0, 0, Math.PI / 2),
      0x3b443e,
    )
    add(
      new T.ConeGeometry(0.044, 0.09, 10),
      mat4TRS(bx + 0.22, floorY + 0.145, bz + oz, 0, 0, -Math.PI / 2),
      0xd4a432,
    )
  }

  // 4. Tool Cabinets, Oil Drum Pallets & Fire Extinguishers tightly against port wall (z = -1.66)
  for (const tx of [-11.4, -6.2, -1.5, 2.2, 5.6, 8.6]) {
    // Steel tool cabinet
    add(
      new T.BoxGeometry(0.36, 0.28, 0.14),
      mat4TRS(tx, floorY + 0.14, -1.68),
      0x4d565f,
    )
    // Red fire extinguisher cylinder beside cabinet
    add(
      new T.CylinderGeometry(0.028, 0.028, 0.18, 8),
      mat4TRS(tx + 0.24, floorY + 0.09, -1.68),
      0xa82e28,
    )
  }

  // Oil/aviation-fuel drum clusters in forward-starboard & aft-port corners
  const drumClusters: Array<[number, number]> = [
    [9.9, 1.48],
    [-11.8, 1.48],
    [-11.8, -1.48],
  ]
  for (const [cx, cz] of drumClusters) {
    for (let di = 0; di < 3; di++) {
      const ox = (di - 1) * 0.15
      const oz = (di % 2) * 0.12 - 0.06
      add(
        new T.CylinderGeometry(0.062, 0.062, 0.22, 10),
        mat4TRS(cx + ox, floorY + 0.11, cz + oz),
        di === 1 ? 0x6f432b : 0x3d4b44,
      )
    }
  }

  // Spare engine/propeller maintenance rack against forward bulkhead (x=+10.45, z=+1.28)
  add(
    new T.BoxGeometry(0.24, 0.3, 0.36),
    mat4TRS(10.45, floorY + 0.15, 1.28),
    0x454d56,
  )
  add(
    new T.CylinderGeometry(0.09, 0.09, 0.14, 10),
    mat4TRS(10.45, floorY + 0.32, 1.28, 0, 0, Math.PI / 2),
    0x2c3238,
  )
}

// ---------------------------------------------------------------------------
// Main Carrier Factory: createTaiho()
// ---------------------------------------------------------------------------

export function createTaiho(): TaihoModel {
  const assets = getAssets()

  const root = new T.Group()
  root.name = 'taiho_root'

  const lift = new T.Group()
  lift.name = 'taiho_lift'
  lift.position.set(-6, 2.3, 0)

  const roof = new T.Group()
  roof.name = 'taiho_roof'

  const side = new T.Group()
  side.name = 'taiho_side'

  root.add(lift)
  root.add(roof)
  root.add(side)

  const rootBatch = new MeshBatcher()
  const liftBatch = new MeshBatcher()
  const roofBatch = new MeshBatcher()
  const sideBatch = new MeshBatcher()

  // =========================================================================
  // 1. LOWER WAKE-READY HULL (y = -0.85 to 1.25, full 32 length, in root)
  // =========================================================================
  const fullXStations = [
    -16.0, -15.4, -14.6, -13.6, -12.4, -10.8, -8.8, -6.4, -3.6, 0.0, 3.6, 6.8,
    9.2, 10.8, 12.2, 13.4, 14.4, 15.1, 15.65, 16.0,
  ]
  const lowerYLevels = [-0.85, -0.62, -0.32, -0.06, 0.14, 0.52, 0.92, 1.25]
  const lowerHullG = buildLoftedHullSection(
    fullXStations,
    lowerYLevels,
    [-1, 1],
    hullBeamAt,
    hullColorAt,
    true,
    { aft: true, fore: true },
  )
  rootBatch.add('hull', assets.hullSteelMat, lowerHullG)

  // Bilge keels along port & starboard underwater bilge
  for (const sgn of [-1, 1]) {
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(11.5, 0.04, 0.22),
      mat4TRS(-0.4, -0.52, sgn * 1.46, sgn * 0.65, 0, 0),
      { color: 0x4f211e },
    )
  }

  // Stern propulsion: quadruple brass screws, shafts & twin semi-balanced rudders
  for (const [sx, sz] of [
    [-13.8, -0.56],
    [-13.8, 0.56],
    [-14.6, -0.26],
    [-14.6, 0.26],
  ]) {
    const shaft = makeTubeBetween(
      new T.Vector3(sx + 1.5, -0.58, sz * 0.85),
      new T.Vector3(sx, -0.66, sz),
      0.032,
      0.028,
      6,
    )
    rootBatch.add('steelVC', assets.steelVCMat, shaft.geom, shaft.mat, {
      color: 0x3b4249,
    })
    // 4-blade brass propeller
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.CylinderGeometry(0.042, 0.035, 0.09, 8),
      mat4TRS(sx, -0.66, sz, 0, 0, Math.PI / 2),
      { color: 0xb68d3a },
    )
    for (let b = 0; b < 4; b++) {
      rootBatch.add(
        'steelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.025, 0.24, 0.07),
        mat4TRS(sx - 0.02, -0.66, sz, (b / 4) * Math.PI * 2, 0.35, 0),
        { color: 0xc89e44 },
      )
    }
  }
  // Twin rudders
  for (const rz of [-0.28, 0.28]) {
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.46, 0.42, 0.06),
      mat4TRS(-15.15, -0.58, rz),
      { color: 0x4b201d },
    )
  }

  // =========================================================================
  // 2. ENCLOSED HURRICANE BOW & AFT STERN UPPER HULL (y = 1.25..2.22, root)
  // =========================================================================
  const upperYLevels = [1.25, 1.58, 1.92, 2.22]
  const bowXStations = [10.8, 11.8, 12.8, 13.8, 14.6, 15.15, 15.55, 15.8]
  const bowUpperG = buildLoftedHullSection(
    bowXStations,
    upperYLevels,
    [-1, 1],
    hullBeamAt,
    hullColorAt,
    false,
    { fore: true },
  )
  rootBatch.add('hull', assets.hullSteelMat, bowUpperG)

  // Heavy naval bower anchors & hawsepipes recessed into bow cheeks
  for (const sgn of [-1, 1]) {
    const ax = 13.6
    const az = sgn * (hullBeamAt(ax, 1.65) + 0.04)
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.TorusGeometry(0.075, 0.024, 6, 10),
      mat4TRS(ax, 1.68, az, 0, sgn * 0.25, 0),
      { color: 0x252b32 },
    )
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.11, 0.26, 0.07),
      mat4TRS(ax - 0.02, 1.54, az + sgn * 0.02, 0, sgn * 0.25, 0.12),
      { color: 0x2a3038 },
    )
  }

  // Aft stern upper enclosure (x = -16.0 to -12.4) & angled flight deck stern support pillars
  const sternXStations = [-16.0, -15.2, -14.2, -13.2, -12.4]
  const sternUpperG = buildLoftedHullSection(
    sternXStations,
    [1.25, 1.56, 1.86],
    [-1, 1],
    hullBeamAt,
    hullColorAt,
    false,
    { aft: true },
  )
  rootBatch.add('hull', assets.hullSteelMat, sternUpperG)
  // Stern mooring deck roof & diagonal steel pillars supporting aft flight deck overhang
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(3.4, 0.08, 2.3),
    mat4TRS(-14.1, 1.84, 0),
    { color: 0x3b444d },
  )
  for (const [px, pz] of [
    [-15.2, -0.78],
    [-15.2, 0.78],
    [-13.8, -1.25],
    [-13.8, 1.25],
    [-14.6, 0.0],
  ]) {
    const pillar = makeTubeBetween(
      new T.Vector3(px + 0.25, 1.84, pz * 0.85),
      new T.Vector3(px, 2.2, pz),
      0.065,
      0.055,
      8,
    )
    rootBatch.add('steelVC', assets.steelVCMat, pillar.geom, pillar.mat, {
      color: 0x3a434c,
    })
  }

  // =========================================================================
  // 3. HANGAR WALLS: PORT (root) & STARBOARD (side) — x in [-12.4, +10.8]
  // =========================================================================
  const hangarXStations = [-12.4, -9.6, -6.0, -2.0, 2.0, 6.0, 10.8]
  // Exterior port armored hangar wall (in root)
  const portWallExt = buildLoftedHullSection(
    hangarXStations,
    upperYLevels,
    [-1],
    hullBeamAt,
    hullColorAt,
    false,
  )
  rootBatch.add('hull', assets.hullSteelMat, portWallExt)

  // Inner port hangar wall surface (inner face z = -1.77, cleanly recessed from outer skin -1.84)
  rootBatch.add(
    'hangarWall',
    assets.hangarWallMat,
    new T.BoxGeometry(23.2, 0.94, 0.04),
    mat4TRS(-0.8, 1.73, -1.79),
    { color: 0x626b73 },
  )

  // Exterior starboard armored hangar wall (in side — hides cleanly!)
  const stbdWallExt = buildLoftedHullSection(
    hangarXStations,
    upperYLevels,
    [1],
    hullBeamAt,
    hullColorAt,
    false,
  )
  sideBatch.add('hull', assets.hullSteelMat, stbdWallExt)

  // Inner starboard hangar wall surface (in side, cleanly recessed from outer skin +1.84)
  sideBatch.add(
    'hangarWall',
    assets.hangarWallMat,
    new T.BoxGeometry(23.2, 0.94, 0.04),
    mat4TRS(-0.8, 1.73, 1.79),
    { color: 0x626b73 },
  )

  // Forward (+10.8) & Aft (-12.4) Hangar Bulkheads (in root)
  for (const bx of [-12.4, 10.8]) {
    rootBatch.add(
      'hangarWall',
      assets.hangarWallMat,
      new T.BoxGeometry(0.12, 0.96, 3.6),
      mat4TRS(bx, 1.73, 0),
      { color: 0x576068 },
    )
    // Armored bulkhead blast doors, ventilation grilles & vertical stiffeners
    for (const bz of [-1.25, -0.52, 0.52, 1.25]) {
      rootBatch.add(
        'steelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.18, 0.94, 0.06),
        mat4TRS(bx, 1.73, bz),
        { color: 0x454e57 },
      )
    }
    // Central recessed fire-curtain / access blast door
    const dirIn = bx > 0 ? -1 : 1
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.06, 0.56, 0.68),
      mat4TRS(bx + dirIn * 0.08, 1.54, 0),
      { color: 0x3b434b },
    )
    // Upper ventilation louver boxes
    for (const vz of [-0.95, 0.95]) {
      rootBatch.add(
        'steelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.08, 0.16, 0.42),
        mat4TRS(bx + dirIn * 0.08, 2.02, vz),
        { color: 0x384048 },
      )
    }
  }

  // Structural Hangar Web-Frame Columns & Knee Braces
  // Placed specifically so parked folded planes at x=+0.5, +4.2, +7.4 sit cleanly between columns!
  const columnXs = [-12.0, -9.8, -7.45, -4.55, -1.8, 2.4, 5.8, 9.0, 10.6]
  for (const cx of columnXs) {
    // Port side columns (in root)
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.12, 0.95, 0.1),
      mat4TRS(cx, 1.725, -1.73),
      { color: 0x48525b },
    )
    // Knee brace curving up toward ceiling
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.1, 0.24, 0.18),
      mat4TRS(cx, 2.06, -1.64, 0.55, 0, 0),
      { color: 0x414a53 },
    )

    // Starboard side columns (in side, so cutaway opens cleanly!)
    sideBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.12, 0.95, 0.1),
      mat4TRS(cx, 1.725, 1.73),
      { color: 0x48525b },
    )
    sideBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.1, 0.24, 0.18),
      mat4TRS(cx, 2.06, 1.64, -0.55, 0, 0),
      { color: 0x414a53 },
    )
  }

  // Port hangar wall conduits, fire-main red pipe & warm industrial wall-sconce lights (stay visible in cutaway!)
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.CylinderGeometry(0.022, 0.022, 22.8, 8),
    mat4TRS(-0.8, 1.94, -1.74, 0, 0, Math.PI / 2),
    { color: 0x9c322c },
  )
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.CylinderGeometry(0.018, 0.018, 22.8, 8),
    mat4TRS(-0.8, 2.02, -1.74, 0, 0, Math.PI / 2),
    { color: 0x7a838c },
  )

  // Warm industrial caged hangar lamps mounted along port wall & bulkheads
  const lampXs = [-10.8, -8.5, -5.8, -3.1, 0.4, 4.1, 7.4, 9.8]
  for (const lx of lampXs) {
    // Metal lamp shade hood
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.ConeGeometry(0.095, 0.06, 8),
      mat4TRS(lx, 2.09, -1.6),
      { color: 0x2d343b },
    )
    // Glowing warm bulb
    rootBatch.add(
      'warmLamp',
      assets.warmLampMat,
      new T.SphereGeometry(0.052, 8, 6),
      mat4TRS(lx, 2.045, -1.6),
      { castShadow: false, receiveShadow: false },
    )
  }

  // Warm hangar PointLights (remain active in cutaway & interior views!)
  for (const plx of [-10.2, -3.8, 2.4, 8.2]) {
    const light = new T.PointLight(0xffbd70, 2.2, 8.5, 1.7)
    light.position.set(plx, 2.04, -0.35)
    root.add(light)
  }

  // =========================================================================
  // 4. HANGAR FLOOR (y = 1.25) WITH RECESSED ELEVATOR PIT (in root)
  // =========================================================================
  // Hangar floor spans x in [-12.4, +10.8], z in [-1.78, +1.78] with cutout at x=[-7.16,-4.84], z=[-1.035,+1.035]
  const hUMin = -12.4
  const hUSpan = 23.2
  const hVMin = -1.78
  const hVSpan = 3.56
  const hFloorPanels: T.BufferGeometry[] = [
    buildUVSlab(
      -12.4,
      -7.16,
      -1.78,
      1.78,
      1.25,
      0.08,
      hUMin,
      hUSpan,
      hVMin,
      hVSpan,
    ),
    buildUVSlab(
      -4.84,
      10.8,
      -1.78,
      1.78,
      1.25,
      0.08,
      hUMin,
      hUSpan,
      hVMin,
      hVSpan,
    ),
    buildUVSlab(
      -7.16,
      -4.84,
      -1.78,
      -1.035,
      1.25,
      0.08,
      hUMin,
      hUSpan,
      hVMin,
      hVSpan,
    ),
    buildUVSlab(
      -7.16,
      -4.84,
      1.035,
      1.78,
      1.25,
      0.08,
      hUMin,
      hUSpan,
      hVMin,
      hVSpan,
    ),
  ]
  for (const fp of hFloorPanels) {
    rootBatch.add('hangarFloor', assets.hangarFloorMat, fp, undefined, {
      castShadow: false,
      receiveShadow: true,
    })
  }

  // Recessed elevator pit sump (y = 1.02 to 1.25) with hydraulic lift rams
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(2.38, 0.06, 2.12),
    mat4TRS(-6.0, 1.01, 0),
    { color: 0x262c32 },
  )
  // Pit walls
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(0.06, 0.24, 2.12),
    mat4TRS(-7.19, 1.13, 0),
    { color: 0x2e353d },
  )
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(0.06, 0.24, 2.12),
    mat4TRS(-4.81, 1.13, 0),
    { color: 0x2e353d },
  )
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(2.38, 0.24, 0.06),
    mat4TRS(-6.0, 1.13, -1.06),
    { color: 0x2e353d },
  )
  rootBatch.add(
    'steelVC',
    assets.steelVCMat,
    new T.BoxGeometry(2.38, 0.24, 0.06),
    mat4TRS(-6.0, 1.13, 1.06),
    { color: 0x2e353d },
  )
  // Dual hydraulic cylinder bases inside pit
  for (const hx of [-6.55, -5.45]) {
    rootBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.CylinderGeometry(0.11, 0.14, 0.08, 10),
      mat4TRS(hx, 1.06, 0),
      { color: 0x5c646d },
    )
  }

  // Hangar service gear (tractor, torpedo dolly, bomb cart, tool cabinets, drums)
  addHangarServiceGear(rootBatch, assets)

  // =========================================================================
  // 5. INDEPENDENT ELEVATOR PLATFORM (lift, centered at (-6, 2.30, 0))
  //    Exact size: length 2.3 (X), width 2.05 (Z), top surface at local y = 0
  // =========================================================================
  // World-continuous UV slab matching the flight deck texture at x in [-7.15, -4.85], z in [-1.025, +1.025]
  const liftDeckG = buildUVSlab(
    -7.15,
    -4.85,
    -1.025,
    1.025,
    0.0,
    0.08,
    -16.0,
    32.0,
    -1.9,
    3.8,
  )
  // Shift from world X=-6 to lift-local X=0!
  liftDeckG.translate(6.0, 0, 0)
  liftBatch.add('liftDeck', assets.flightDeckMat, liftDeckG, undefined, {
    castShadow: true,
    receiveShadow: true,
  })

  // Heavy steel perimeter beam & underside girder truss grid on lift (y = -0.14 to -0.04)
  for (const lx of [-1.11, -0.55, 0, 0.55, 1.11]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.07, 0.09, 2.03),
      mat4TRS(lx, -0.095, 0),
      { color: 0x343c45 },
    )
  }
  for (const lz of [-0.99, -0.48, 0, 0.48, 0.99]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(2.28, 0.09, 0.07),
      mat4TRS(0, -0.095, lz),
      { color: 0x3b444d },
    )
  }
  // Yellow safety rim accent along platform edges
  for (const lz of [-1.022, 1.022]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(2.29, 0.035, 0.015),
      mat4TRS(0, -0.02, lz),
      { color: 0xc99c30 },
    )
  }
  for (const lx of [-1.147, 1.147]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.015, 0.035, 2.04),
      mat4TRS(lx, -0.02, 0),
      { color: 0xc99c30 },
    )
  }

  // =========================================================================
  // 6. FLIGHT DECK + ISLAND + CEILING GIRDERS (roof, top surface y = 2.30)
  // =========================================================================
  // Clean 5-piece flight deck around rectangular elevator cutout x=[-7.16,-4.84], z=[-1.035,+1.035]
  const dUMin = -16.0
  const dUSpan = 32.0
  const dVMin = -1.9
  const dVSpan = 3.8
  const deckPanels: T.BufferGeometry[] = [
    // Aft deck
    buildUVSlab(
      -15.85,
      -7.16,
      -1.9,
      1.9,
      2.3,
      0.1,
      dUMin,
      dUSpan,
      dVMin,
      dVSpan,
    ),
    // Mid-forward full-width deck
    buildUVSlab(-4.84, 12.4, -1.9, 1.9, 2.3, 0.1, dUMin, dUSpan, dVMin, dVSpan),
    // Tapered hurricane bow deck tip (still 2.52 wide at bow tip -> ample clearance!)
    buildUVSlab(12.4, 15.8, -1.9, 1.9, 2.3, 0.1, dUMin, dUSpan, dVMin, dVSpan, {
      z0End: -1.26,
      z1End: 1.26,
    }),
    // Port flank of elevator well
    buildUVSlab(
      -7.16,
      -4.84,
      -1.9,
      -1.035,
      2.3,
      0.1,
      dUMin,
      dUSpan,
      dVMin,
      dVSpan,
    ),
    // Starboard flank of elevator well
    buildUVSlab(
      -7.16,
      -4.84,
      1.035,
      1.9,
      2.3,
      0.1,
      dUMin,
      dUSpan,
      dVMin,
      dVSpan,
    ),
  ]
  for (const dp of deckPanels) {
    roofBatch.add('flightDeck', assets.flightDeckMat, dp, undefined, {
      castShadow: true,
      receiveShadow: true,
    })
  }

  // Elevator well recessed rim collar (inside roof)
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(0.04, 0.11, 2.11),
    mat4TRS(-7.18, 2.24, 0),
    { color: 0x262c33 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(0.04, 0.11, 2.11),
    mat4TRS(-4.82, 2.24, 0),
    { color: 0x262c33 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(2.36, 0.11, 0.04),
    mat4TRS(-6.0, 2.24, -1.055),
    { color: 0x262c33 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(2.36, 0.11, 0.04),
    mat4TRS(-6.0, 2.24, 1.055),
    { color: 0x262c33 },
  )

  // Arrestor cables across aft landing zone (low profile y = 2.307, never obstructing runway!)
  const arrestorXs = [-14.7, -13.7, -12.7, -9.9, -9.1, -7.8]
  for (const ax of arrestorXs) {
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.CylinderGeometry(0.008, 0.008, 3.44, 6),
      mat4TRS(ax, 2.307, 0, Math.PI / 2, 0, 0),
      { color: 0x1e2226, castShadow: false },
    )
    // Deck-edge tensioning sheaves & stanchions
    for (const sgn of [-1, 1]) {
      roofBatch.add(
        'roofSteel',
        assets.steelVCMat,
        new T.BoxGeometry(0.11, 0.045, 0.1),
        mat4TRS(ax, 2.315, sgn * 1.82),
        { color: 0x3b444d },
      )
    }
  }

  // Deck-edge catwalks, safety netting frames, life-raft canisters & LSO optical landing lights
  // Port catwalk (full length along straight deck)
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(27.8, 0.06, 0.24),
    mat4TRS(-1.7, 2.14, -2.02),
    { color: 0x374049 },
  )
  // Starboard catwalk segments (fore and aft of island!)
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(17.1, 0.06, 0.24),
    mat4TRS(-7.05, 2.14, 2.02),
    { color: 0x374049 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(5.4, 0.06, 0.24),
    mat4TRS(9.5, 2.14, 2.02),
    { color: 0x374049 },
  )

  // Deck-edge safety-net outrigger frames & low guard rails along both sides
  for (let nx = -15.2; nx <= 12.0; nx += 1.6) {
    // Port outrigger bracket
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.03, 0.03, 0.24),
      mat4TRS(nx, 2.16, -2.05, 0.22, 0, 0),
      { color: 0x454f58 },
    )
    // Starboard outrigger (skip island footprint x in [1.5, 6.8])
    if (nx < 1.4 || nx > 6.9) {
      roofBatch.add(
        'roofSteel',
        assets.steelVCMat,
        new T.BoxGeometry(0.03, 0.03, 0.24),
        mat4TRS(nx, 2.16, 2.05, -0.22, 0, 0),
        { color: 0x454f58 },
      )
    }
  }
  // Safety-net longitudinal rail bars
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(27.4, 0.024, 0.024),
    mat4TRS(-1.6, 2.19, -2.16),
    { color: 0x4a5560 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(16.8, 0.024, 0.024),
    mat4TRS(-7.0, 2.19, 2.16),
    { color: 0x4a5560 },
  )
  roofBatch.add(
    'roofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(5.2, 0.024, 0.024),
    mat4TRS(9.6, 2.19, 2.16),
    { color: 0x4a5560 },
  )

  // 4 Iconic IJN Collapsible Deck-Edge Radio Masts (tilted outward in flight-ops attitude!)
  const radioMasts: Array<[number, 1 | -1]> = [
    [10.2, -1],
    [-11.8, -1],
    [10.4, 1],
    [-11.8, 1],
  ]
  for (const [mx, sgn] of radioMasts) {
    const base = new T.Vector3(mx, 2.18, sgn * 1.96)
    const tip = new T.Vector3(mx, 2.48, sgn * 3.18)
    const pole = makeTubeBetween(base, tip, 0.026, 0.012, 6)
    roofBatch.add('roofSteel', assets.steelVCMat, pole.geom, pole.mat, {
      color: 0x46505a,
    })
    // Cross-arm dipole bar near mast tip
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.CylinderGeometry(0.008, 0.008, 0.42, 5),
      mat4TRS(mx, 2.44, sgn * 3.04, 0, 0, Math.PI / 2),
      { color: 0x525d68 },
    )
  }

  // Japanese Port-Side Optical Landing Light Aid Boxes (aft port deck edge)
  for (const [lx, isRed] of [
    [-13.0, true],
    [-11.2, false],
  ] as const) {
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.24, 0.14, 0.16),
      mat4TRS(lx, 2.26, -2.04),
      { color: 0x2f363e },
    )
    roofBatch.add(
      isRed ? 'navRed' : 'navGreen',
      isRed ? assets.navLightRedMat : assets.navLightGreenMat,
      new T.BoxGeometry(0.04, 0.08, 0.08),
      mat4TRS(lx - 0.12, 2.26, -2.04),
      { castShadow: false },
    )
  }

  // Hangar Ceiling Architectural Details under Flight Deck (inside roof so hiding roof reveals hangar!)
  // Transverse heavy armored box-girders (skip directly over elevator well [-7.2, -4.8])
  for (const gx of [
    -11.8, -9.8, -7.45, -4.55, -1.8, 0.4, 2.4, 4.2, 5.8, 7.4, 9.0, 10.5,
  ]) {
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.14, 0.11, 3.54),
      mat4TRS(gx, 2.145, 0),
      { color: 0x3b434c },
    )
  }
  // Longitudinal ceiling crane rails & ventilation trunks flanking the elevator shaft (|z| = 1.24)
  for (const sgn of [-1, 1]) {
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(22.8, 0.075, 0.11),
      mat4TRS(-0.8, 2.13, sgn * 1.24),
      { color: 0x454e58 },
    )
    // Silver-grey ceiling air duct
    roofBatch.add(
      'roofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(22.6, 0.06, 0.14),
      mat4TRS(-0.8, 2.165, sgn * 1.5),
      { color: 0x626c75 },
    )
  }
  // Ceiling-mounted warm hangar strip lights (in roof, positioned clear of elevator well)
  for (const cx of [-10.8, -8.6, -3.2, -0.6, 1.5, 3.4, 5.0, 6.6, 8.2, 9.8]) {
    roofBatch.add(
      'roofLamp',
      assets.warmLampMat,
      new T.BoxGeometry(0.28, 0.025, 0.08),
      mat4TRS(cx, 2.115, 0),
      { castShadow: false, receiveShadow: false },
    )
  }

  // Build the iconic Taiho starboard funnel island inside roof!
  buildIsland(roofBatch, assets)

  // =========================================================================
  // 7. AA MOUNTS, SPONSONS & SHIP'S BOATS (Port & Ends in root, Stbd Hangar in side)
  // =========================================================================
  // Twin 10cm/65 Type 98 AA Turrets (3 Port + 3 Starboard)
  addTwin10cmTurret(rootBatch, assets, 9.2, 1.92, -2.16, Math.PI * 0.52)
  addTwin10cmTurret(rootBatch, assets, 0.4, 1.92, -2.18, Math.PI * 0.5)
  addTwin10cmTurret(rootBatch, assets, -9.6, 1.92, -2.16, Math.PI * 0.48)

  // Forward starboard bow turret stays on solid bow hull (root)
  addTwin10cmTurret(rootBatch, assets, 11.4, 1.92, 2.04, -Math.PI * 0.45)
  // Mid & aft starboard turrets attach to starboard hangar wall (side)
  addTwin10cmTurret(sideBatch, assets, -0.4, 1.92, 2.18, -Math.PI * 0.5)
  addTwin10cmTurret(sideBatch, assets, -9.6, 1.92, 2.16, -Math.PI * 0.52)

  // Triple 25mm Type 96 AA Gun Tubs
  // Bow & Stern tubs (root)
  addTriple25mmMount(rootBatch, assets, 13.5, 1.88, -1.48, Math.PI * 0.25)
  addTriple25mmMount(rootBatch, assets, 13.5, 1.88, 1.48, -Math.PI * 0.25)
  addTriple25mmMount(rootBatch, assets, -14.2, 1.88, -1.52, Math.PI * 0.78)
  addTriple25mmMount(rootBatch, assets, -14.2, 1.88, 1.52, -Math.PI * 0.78)
  // Port midships tubs (root)
  addTriple25mmMount(rootBatch, assets, 4.8, 1.92, -2.14, Math.PI * 0.5)
  addTriple25mmMount(rootBatch, assets, -4.4, 1.92, -2.14, Math.PI * 0.5)
  addTriple25mmMount(rootBatch, assets, -12.0, 1.92, -2.1, Math.PI * 0.55)
  // Starboard midships tubs (side)
  addTriple25mmMount(sideBatch, assets, 8.0, 1.92, 2.14, -Math.PI * 0.5)
  addTriple25mmMount(sideBatch, assets, -3.6, 1.92, 2.14, -Math.PI * 0.5)
  addTriple25mmMount(sideBatch, assets, -11.6, 1.92, 2.1, -Math.PI * 0.55)

  // Exterior hull gallery walkways & stowed ship's motor launches along port (root) & starboard (side)
  const addBoatAndSponson = (batch: MeshBatcher, bx: number, sgn: 1 | -1) => {
    const bz = sgn * 1.98
    // Recessed boat cradle platform
    batch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(1.45, 0.06, 0.3),
      mat4TRS(bx, 1.42, bz),
      { color: 0x3b444d },
    )
    // Naval motor launch hull & cabin
    batch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(1.15, 0.16, 0.24),
      mat4TRS(bx, 1.53, bz),
      { color: 0x5c6670 },
    )
    batch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.45, 0.11, 0.18),
      mat4TRS(bx + 0.06, 1.65, bz),
      { color: 0xd6d2c4 },
    )
  }
  addBoatAndSponson(rootBatch, -7.0, -1)
  addBoatAndSponson(rootBatch, 2.6, -1)
  addBoatAndSponson(sideBatch, -6.8, 1)

  // Starboard exterior vertical hull stiffeners & vent louvre boxes (in side)
  for (const vx of [-8.2, -2.0, 4.4, 9.6]) {
    sideBatch.add(
      'steelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.45, 0.24, 0.08),
      mat4TRS(vx, 1.68, 1.87),
      { color: 0x39424b },
    )
  }

  // =========================================================================
  // 8. PARKED FOLDED PLANES IN HANGAR (root, floor y = 1.25)
  //    Strictly clear of centerline (z=0), x=-11, x=-8, elevator (x=-6), and walls!
  // =========================================================================
  const parkedSpecs: Array<{
    kind: WarplaneKind
    x: number
    z: number
    rotY: number
  }> = [
    { kind: 'torpedo', x: 0.5, z: -1.36, rotY: 0 },
    { kind: 'dive', x: 4.1, z: -1.35, rotY: 0 },
    { kind: 'torpedo', x: 7.4, z: -1.36, rotY: 0 },
    { kind: 'dive', x: 4.1, z: 1.35, rotY: 0 },
    { kind: 'torpedo', x: 7.4, z: 1.36, rotY: 0 },
  ]

  for (const spec of parkedSpecs) {
    const plane = createWarplane(spec.kind)
    plane.fold(1)
    plane.gear(true)
    plane.root.position.set(spec.x, 1.25, spec.z)
    plane.root.rotation.y = spec.rotY
    root.add(plane.root)

    // Yellow wooden wheel chocks tucked neatly in front of parked tires
    for (const cz of [-0.25, 0.25]) {
      rootBatch.add(
        'steelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.045, 0.032, 0.06),
        mat4TRS(spec.x + 0.27, 1.266, spec.z + cz),
        { color: 0xd4a42c },
      )
    }
  }

  // Flush all batched static geometries into their respective hierarchy groups
  rootBatch.flush(root)
  liftBatch.flush(lift)
  roofBatch.flush(roof)
  sideBatch.flush(side)

  return { root, lift, roof, side }
}
