/**
 * Original 1944 armored-deck aircraft carriers (Taiho- & Shinano-inspired), USS Wasp and folding-wing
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

export type CarrierId = 'taiho' | 'wasp' | 'shinano'
export type CarrierModel = TaihoModel
export type WarplaneFaction = 'ijn' | 'usn'

export interface CarrierDeckConfig {
  id: CarrierId
  elevatorMode: 'centerline' | 'deck-edge'
  deckY: number
  hangarY: number
  liftX: number
  liftZ: number
  hangarWaitX: number
  hangarWaitZ: number
  takeoffStartX: number
  bowLiftoffX: number
  landTouchX: number
  park0X: number
  park0Z: number
  park1X: number
  park1Z: number
  halfL: number
  halfB: number
  beamWater: number
}

export interface CarrierSpec {
  id: CarrierId
  team: 'A' | 'B'
  name: string
  code: string
  era: string
  lengthM: number
  beamM: number
  flightDeckM: string
  deckType: string
  elevatorType: string
  summary: string
  compareNote: string
  historicalNote: string
  sources: { label: string; url: string }[]
}

export const CARRIER_DECKS: Record<CarrierId, CarrierDeckConfig> = {
  taiho: {
    id: 'taiho',
    elevatorMode: 'centerline',
    deckY: 2.3,
    hangarY: 1.25,
    liftX: -6.0,
    liftZ: 0,
    hangarWaitX: -2.75,
    hangarWaitZ: 0,
    takeoffStartX: -3.15,
    bowLiftoffX: 15.65,
    landTouchX: -12.6,
    park0X: 8.1,
    park0Z: -0.34,
    park1X: 2.15,
    park1Z: 0,
    halfL: 16.0,
    halfB: 1.9,
    beamWater: 1.72,
  },
  wasp: {
    id: 'wasp',
    elevatorMode: 'deck-edge',
    deckY: 2.3,
    hangarY: 1.25,
    liftX: -2.2,
    liftZ: -2.79,
    hangarWaitX: -2.2,
    hangarWaitZ: 0.2,
    takeoffStartX: -1.8,
    bowLiftoffX: 15.35,
    landTouchX: -12.4,
    park0X: 8.0,
    park0Z: -0.32,
    park1X: 2.4,
    park1Z: 0,
    halfL: 15.73,
    halfB: 1.88,
    beamWater: 1.68,
  },
  shinano: {
    id: 'shinano',
    elevatorMode: 'centerline',
    deckY: 2.3,
    hangarY: 1.25,
    liftX: -6.1,
    liftZ: 0,
    hangarWaitX: -2.8,
    hangarWaitZ: 0,
    takeoffStartX: -3.2,
    bowLiftoffX: 15.35,
    landTouchX: -12.4,
    park0X: 8.0,
    park0Z: -0.42,
    park1X: 2.1,
    park1Z: 0,
    halfL: 15.74,
    halfB: 2.3,
    beamWater: 2.15,
  },
}

export const CARRIER_SPECS: Record<CarrierId, CarrierSpec> = {
  taiho: {
    id: 'taiho',
    team: 'B',
    name: '다이호',
    code: '1944',
    era: '1944년 취역 (장갑항공모함)',
    lengthM: 260.6,
    beamM: 27.7,
    flightDeckM: '약 257.5m × 30.0m (강철 장갑 갑판)',
    deckType: '밀폐형 격납고 · 75mm 장갑 비행갑판',
    elevatorType: '갑판 중앙(센터라인) 승강기',
    summary:
      '폭격에 버틸 수 있도록 두꺼운 강철 비행갑판과 뱃머리까지 닫힌 밀폐형 격납고, 바깥으로 기울어진 일체형 굴뚝 함교를 갖춘 장갑항공모함이에요.',
    compareNote:
      '폭탄을 막기 위해 두꺼운 강철 비행갑판과 완전히 닫힌 격납고를 만들었고, 갑판 한가운데 승강기로 비행기를 올려요!',
    historicalNote:
      '역사상 다이호는 전후 2기의 센터라인 승강기와 2층 밀폐 격납고, 10cm 2연장 고각포 6기를 갖췄어요. 게임에서는 출격 동선과 단면 내부가 한눈에 보이도록 후방 승강기 1기와 단층 격납고, 2기 편대 출격으로 단순화했어요.',
    sources: [
      {
        label: 'Japanese Aircraft Carrier Taiho — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Japanese_aircraft_carrier_Taih%C5%8D',
      },
      {
        label: 'Battle of the Philippine Sea — NHHC',
        url: 'https://www.history.navy.mil/browse-by-topic/wars-conflicts-and-operations/world-war-ii/1944/philippine-sea.html',
      },
    ],
  },
  wasp: {
    id: 'wasp',
    team: 'A',
    name: '와스프',
    code: 'CV-18',
    era: '1943년 취역 (에식스급)',
    lengthM: 265.8,
    beamM: 28.3,
    flightDeckM: '약 262.7m × 29.3m (목재 비행갑판)',
    deckType: '개방형 격납고 · 목재 비행갑판',
    elevatorType: '좌현 갑판 외측(데크-에지) 승강기',
    summary:
      '바람이 잘 통하는 셔터식 개방형 격납고와 목재 비행갑판, 그리고 배 왼쪽 옆면에 매달린 데크-에지 승강기로 빠르고 유연하게 함재기를 운용한 미국 에식스급 항공모함이에요.',
    compareNote:
      '갑판에 큰 구멍을 뚫지 않고 배 옆쪽 승강기로 비행기를 올려 활주로가 매끈해요!',
    historicalNote:
      '역사상 USS 와스프(CV-18)는 중앙 승강기 2기와 좌현 데크-에지 승강기 1기, 약 90~100대의 함재기를 운용했어요. 게임에서는 에식스급의 핵심 특징인 좌현 외측 승강기와 끊김 없는 활주로가 뚜렷하게 보이도록 좌현 외측 승강기와 2기 편대 출격으로 단순화했어요.',
    sources: [
      {
        label: 'US Navy DANFS (USS Wasp CV-18)',
        url: 'https://www.history.navy.mil/research/histories/ship-histories/danfs/w/wasp-ix.html',
      },
      {
        label: 'USS Wasp (CV-18) — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/USS_Wasp_(CV-18)',
      },
    ],
  },
  shinano: {
    id: 'shinano',
    team: 'B',
    name: '시나노',
    code: '1944',
    era: '1944년 취역 (야마토 선체 지원 항모)',
    lengthM: 266.0,
    beamM: 36.3,
    flightDeckM: '약 256m × 40m (강철 장갑 갑판)',
    deckType: '단층 격납고 · 75mm 장갑 비행갑판',
    elevatorType: '갑판 중앙(센터라인) 승강기',
    summary:
      '세계에서 가장 큰 전함 야마토의 자매함으로 짓다가 항공모함으로 바꿔 완성한 배예요. 전함의 넓고 묵직한 선체 위에 두꺼운 장갑 비행갑판을 얹고, 다른 항공모함에 비행기를 보태 주는 지원 역할을 맡으려 했어요.',
    compareNote:
      '다이호보다 배 폭이 약 9m나 더 넓어요! 야마토의 뚱뚱하고 튼튼한 몸통을 그대로 물려받아, 앞장서 싸우기보다 친구 배들을 도와주는 든든한 지원 항모예요.',
    historicalNote:
      '실제 시나노는 다른 항모에 보낼 예비 함재기까지 싣는 지원 항모로 계획됐지만, 1944년 11월 취역한 지 열흘 만에 미국 잠수함 아처피시의 어뢰에 침몰해 실전에서 비행기를 운용하지 못했어요. 게임 속 "주변 아군 재장전 +35%" 지원 효과와 빠른 정비, 출격 훈련은 이 계획된 역할에서 떠올린 상상 규칙이에요. 뱃머리는 닫힌 모양으로, 승강기는 2기 중 뒤쪽 1기만 움직이도록 단순화했어요.',
    sources: [
      {
        label: 'Japanese Aircraft Carrier Shinano — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Japanese_aircraft_carrier_Shinano',
      },
      {
        label: 'US Navy DANFS (USS Archerfish SS-311)',
        url: 'https://www.history.navy.mil/research/histories/ship-histories/danfs/a/archerfish-ss-311.html',
      },
    ],
  },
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
  waspFlightDeckMat: T.MeshStandardMaterial
  waspHangarFloorMat: T.MeshStandardMaterial
  waspHullSteelMat: T.MeshStandardMaterial
  waspLiftDeckMat: T.MeshStandardMaterial
  usnTorpedoMat: T.MeshStandardMaterial
  usnDiveMat: T.MeshStandardMaterial
  usnUnderMat: T.MeshStandardMaterial
  usnCanopyFrameMat: T.MeshStandardMaterial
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

function buildWaspFlightDeckTextures(): {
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

  const rand = mulberry32(19431124)
  const { ctx } = albedo
  const rctx = rough.ctx
  const bctx = bump.ctx

  // Base US Navy 20-B Deck Blue stained teak wood planking
  ctx.fillStyle = '#2d3c4c'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#c4c4c4'
  rctx.fillRect(0, 0, W, H)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, W, H)

  // Longitudinal teak plank courses (authentic wooden flight deck feel!)
  const plankRows = 44
  const plankH = H / plankRows
  for (let r = 0; r < plankRows; r++) {
    const py = r * plankH
    let px = -Math.floor(rand() * 90)
    while (px < W) {
      const len = 110 + Math.floor(rand() * 140)
      const d = Math.floor((rand() - 0.5) * 18)
      const warmWood = Math.floor(rand() * 7)
      ctx.fillStyle = `rgb(${43 + d + warmWood},${58 + d + Math.floor(warmWood * 0.6)},${73 + d})`
      ctx.fillRect(px, py, len, plankH)

      const rv = 186 + Math.floor((rand() - 0.5) * 32)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(px, py, len, plankH)

      const bv = 128 + Math.floor((rand() - 0.5) * 16)
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`
      bctx.fillRect(px, py, len, plankH)

      // Butt joint seam
      ctx.fillStyle = 'rgba(18,24,31,0.45)'
      ctx.fillRect(px, py, 1.5, plankH)
      bctx.fillStyle = '#484848'
      bctx.fillRect(px, py, 1.5, plankH)

      px += len
    }
    // Caulking groove between teak planks
    ctx.fillStyle = 'rgba(17,24,32,0.52)'
    ctx.fillRect(0, py, W, 1.3)
    bctx.fillStyle = '#464646'
    bctx.fillRect(0, py, W, 1.4)
  }

  // Subtle wood grain & deck-blue wear streaks
  for (let i = 0; i < 620; i++) {
    const gx = rand() * W
    const gy = rand() * H
    const glen = 40 + rand() * 160
    const alpha = 0.03 + rand() * 0.055
    ctx.fillStyle =
      rand() > 0.45
        ? `rgba(128,144,158,${alpha})`
        : `rgba(18,24,30,${alpha})`
    ctx.fillRect(gx, gy, glen, 1 + rand() * 1.8)
  }

  // World coordinate mapping for Wasp flight deck: x in [-15.55, +15.54] (span 31.09), z in [-1.88, +1.88] (span 3.76)
  // buildUVSlab maps uv.y = 1 - (z - vMin)/vSpan and CanvasTexture defaults to flipY = true,
  // so canvas y = 0 is port (z = -1.88) and canvas y = H is starboard (z = +1.88).
  const worldToU = (wx: number) => ((wx + 15.55) / 31.09) * W
  const worldToV = (wz: number) => ((wz + 1.88) / 3.76) * H

  // Heavy steel transverse expansion joints across wooden deck
  for (const jx of [-10.8, -5.2, 0.6, 6.2, 11.4]) {
    const px = worldToU(jx)
    ctx.fillStyle = 'rgba(20,27,34,0.68)'
    ctx.fillRect(px - 2, 0, 4, H)
    bctx.fillStyle = '#3c3c3c'
    bctx.fillRect(px - 2, 0, 4, H)
  }

  // Steel tie-down strip tracks
  for (const tz of [-1.45, -0.96, -0.48, 0.48, 0.96, 1.45]) {
    const py = worldToV(tz)
    ctx.fillStyle = 'rgba(25,33,42,0.42)'
    ctx.fillRect(0, py - 1.2, W, 2.4)
  }

  // Operational tire skid marks in aft arresting zone
  for (let i = 0; i < 90; i++) {
    const sx = worldToU(-14.6 + rand() * 8.4)
    const sy = worldToV((rand() - 0.5) * 1.2)
    const len = 32 + rand() * 130
    const h = 2 + rand() * 4
    ctx.fillStyle = `rgba(14,17,22,${0.14 + rand() * 0.2})`
    ctx.fillRect(sx, sy, len, h)
  }

  // Twin H4-1 bow hydraulic catapult track grooves (x in [9.6, 14.9], z = +/-0.58)
  for (const cz of [-0.58, 0.58]) {
    const py = worldToV(cz)
    const cx0 = worldToU(9.6)
    const cx1 = worldToU(14.9)
    ctx.fillStyle = 'rgba(18,22,28,0.88)'
    ctx.fillRect(cx0, py - 5, cx1 - cx0, 10)
    ctx.fillStyle = 'rgba(136,148,160,0.52)'
    ctx.fillRect(cx0, py - 7, cx1 - cx0, 2)
    ctx.fillRect(cx0, py + 5, cx1 - cx0, 2)
    // Catapult shuttle block near launch end
    ctx.fillStyle = 'rgba(218,176,56,0.9)'
    ctx.fillRect(worldToU(9.95), py - 5.5, 16, 11)
    bctx.fillStyle = '#2e2e2e'
    bctx.fillRect(cx0, py - 4, cx1 - cx0, 8)
  }

  // Crisp US Navy painted flight deck markings (100% UNBROKEN RUNWAY — NO centerline elevator cutout!)
  const paintWhite = 'rgba(234,238,240,0.88)'
  const paintSoft = 'rgba(222,228,232,0.55)'
  const paintWarn = 'rgba(232,184,52,0.92)'
  const paintDark = 'rgba(22,26,32,0.92)'

  // Runway edge lines (z = +/-1.56)
  ctx.fillStyle = paintWhite
  for (const ez of [-1.56, 1.56]) {
    const py = worldToV(ez)
    ctx.fillRect(worldToU(-15.2), py - 3.5, worldToU(11.8) - worldToU(-15.2), 7)
  }
  // Tapered bow edge lines converging neatly toward clipper bow deck
  ctx.strokeStyle = paintWhite
  ctx.lineWidth = 6.5
  for (const sgn of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(worldToU(11.8), worldToV(sgn * 1.56))
    ctx.lineTo(worldToU(15.25), worldToV(sgn * 1.12))
    ctx.stroke()
  }

  // Unbroken crisp white dashed runway centerline (z = 0, full length!)
  const midY = worldToV(0)
  ctx.fillStyle = paintWhite
  for (let wx = -15.1; wx < 15.1; wx += 1.2) {
    // Pause dashes cleanly around bow/stern "18" numbers
    if ((wx > 12.1 && wx < 14.7) || (wx > -14.7 && wx < -12.3)) continue
    const x0 = worldToU(wx)
    const x1 = worldToU(Math.min(wx + 0.72, 15.2))
    ctx.fillRect(x0, midY - 4.5, x1 - x0, 9)
  }

  // Aft landing ramp threshold bars (x = -15.35 to -14.75)
  ctx.fillStyle = paintWhite
  for (const gz of [-1.2, -0.78, -0.36, 0.36, 0.78, 1.2]) {
    const py = worldToV(gz)
    ctx.fillRect(
      worldToU(-15.35),
      py - 4.5,
      worldToU(-14.72) - worldToU(-15.35),
      9,
    )
  }

  // Transverse spotting / foul lines
  ctx.fillStyle = paintSoft
  for (const sx of [-11.4, -7.2, -4.0, 0.2, 4.6, 8.8]) {
    const px = worldToU(sx)
    ctx.fillRect(px - 2.5, worldToV(-1.5), 5, worldToV(1.5) - worldToV(-1.5))
  }

  // Bold USN hull number "18" painted cleanly near bow (x = +13.45) and stern (x = -13.45)
  const drawDeckNumber = (wx: number, fontSize: number) => {
    const cx = worldToU(wx)
    const cy = worldToV(0)
    ctx.save()
    ctx.translate(cx, cy)
    // +PI/2 puts the top of "18" toward bow (+X) so landing pilots read "18" upright!
    ctx.rotate(Math.PI / 2)
    ctx.font = `900 ${fontSize}px "Arial Black", Impact, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // Subtle dark drop outline for crisp contrast on deck blue
    ctx.lineWidth = 6
    ctx.strokeStyle = 'rgba(18,24,32,0.55)'
    ctx.strokeText('18', 0, 0)
    ctx.fillStyle = 'rgba(240,244,246,0.92)'
    ctx.fillText('18', 0, 0)
    ctx.restore()
  }
  drawDeckNumber(13.45, 118)
  drawDeckNumber(-13.45, 108)

  // Port Deck-Edge Elevator safety hazard border & inward taxi guide stripe (x in [-3.42, -0.98], port edge z = -1.88 -> canvas y = 0!)
  const elX0 = worldToU(-3.42)
  const elX1 = worldToU(-0.98)
  const bandH = 18
  ctx.fillStyle = paintWarn
  ctx.fillRect(elX0, 0, elX1 - elX0, bandH)
  ctx.strokeStyle = paintDark
  ctx.lineWidth = 7
  for (let hx = elX0 - 10; hx < elX1 + 12; hx += 24) {
    ctx.beginPath()
    ctx.moveTo(hx, 0)
    ctx.lineTo(hx + 12, bandH)
    ctx.stroke()
  }
  // Curved yellow taxi guide line from port elevator (-2.2, -1.88) onto centerline (-1.4, 0)
  ctx.save()
  ctx.strokeStyle = 'rgba(232,188,62,0.78)'
  ctx.lineWidth = 6
  ctx.setLineDash([14, 10])
  ctx.beginPath()
  ctx.moveTo(worldToU(-2.2), worldToV(-1.75))
  ctx.quadraticCurveTo(
    worldToU(-2.2),
    worldToV(-0.65),
    worldToU(-1.4),
    worldToV(0),
  )
  ctx.stroke()
  ctx.restore()

  // Subtle plank wear over paint so markings feel organically weathered
  for (let i = 0; i < 220; i++) {
    const sx = rand() * W
    const sy = rand() * H
    ctx.fillStyle = `rgba(44,58,72,${0.12 + rand() * 0.24})`
    ctx.fillRect(sx, sy, 4 + rand() * 14, 1.5 + rand() * 3)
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

function buildWaspLiftDeckTextures(): {
  map: T.CanvasTexture | null
  roughnessMap: T.CanvasTexture | null
} {
  const W = 512
  const H = 512
  const albedo = createCanvas(W, H)
  const rough = createCanvas(W, H)
  if (!albedo || !rough) return { map: null, roughnessMap: null }

  const rand = mulberry32(19431802)
  const { ctx } = albedo
  const rctx = rough.ctx

  // Steel-framed wood/nonskid deck-edge elevator platform (matches 20-B Deck Blue!)
  ctx.fillStyle = '#2f4052'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#b0b0b0'
  rctx.fillRect(0, 0, W, H)

  const planks = 24
  const ph = H / planks
  for (let i = 0; i < planks; i++) {
    const d = Math.floor((rand() - 0.5) * 16)
    ctx.fillStyle = `rgb(${46 + d},${62 + d},${78 + d})`
    ctx.fillRect(0, i * ph, W, ph - 1.5)
    ctx.fillStyle = 'rgba(18,24,32,0.55)'
    ctx.fillRect(0, i * ph + ph - 1.5, W, 1.5)
  }

  // Heavy outer yellow-black safety border around fore, aft & outboard port edges
  // With flipY = true and buildUVSlab, canvas y = 0 is outer port edge (local z = -0.90) and y = H is inner edge next to flight deck (local z = +0.90)!
  const bw = 22
  ctx.fillStyle = 'rgba(232,184,52,0.92)'
  ctx.fillRect(0, 0, W, bw) // outer port edge
  ctx.fillRect(0, 0, bw, H) // aft edge
  ctx.fillRect(W - bw, 0, bw, H) // fore edge

  ctx.strokeStyle = 'rgba(22,26,32,0.92)'
  ctx.lineWidth = 10
  for (let i = -20; i < W + 20; i += 34) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + 14, bw)
    ctx.stroke()
  }

  // White aircraft centering frame & directional arrow pointing inboard (+Z, toward canvas y = H / flight deck)
  ctx.strokeStyle = 'rgba(236,240,242,0.85)'
  ctx.lineWidth = 8
  ctx.strokeRect(bw + 24, bw + 20, W - (bw + 24) * 2, H - bw - 44)
  ctx.beginPath()
  ctx.moveTo(W * 0.5, H * 0.28)
  ctx.lineTo(W * 0.5, H * 0.78)
  ctx.moveTo(W * 0.42, H * 0.64)
  ctx.lineTo(W * 0.5, H * 0.78)
  ctx.lineTo(W * 0.58, H * 0.64)
  ctx.stroke()

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8

  const roughnessMap = new T.CanvasTexture(rough.canvas)
  roughnessMap.anisotropy = 4

  return { map, roughnessMap }
}

function buildWaspHangarFloorTextures(): {
  map: T.CanvasTexture | null
  roughnessMap: T.CanvasTexture | null
} {
  const W = 1024
  const H = 256
  const albedo = createCanvas(W, H)
  const rough = createCanvas(W, H)
  if (!albedo || !rough) return { map: null, roughnessMap: null }

  const rand = mulberry32(19431803)
  const { ctx } = albedo
  const rctx = rough.ctx

  // Brighter USN steel nonskid hangar floor (x in [-11.6, +10.6] len 22.2, z in [-1.72, +1.72] w 3.44)
  ctx.fillStyle = '#535e69'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#929292'
  rctx.fillRect(0, 0, W, H)

  const cols = 30
  const rows = 10
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const d = Math.floor((rand() - 0.5) * 14)
      ctx.fillStyle = `rgb(${80 + d},${90 + d},${100 + d})`
      ctx.fillRect(c * pw, r * ph, pw, ph)
    }
  }

  ctx.strokeStyle = 'rgba(26,32,38,0.42)'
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

  const worldToU = (wx: number) => ((wx + 11.6) / 22.2) * W
  const worldToV = (wz: number) => ((wz + 1.72) / 3.44) * H

  // Central transit corridor & bright yellow staging lane straight out the port elevator portal (x = -2.2)
  ctx.fillStyle = 'rgba(232,188,62,0.86)'
  for (const lz of [-0.9, 0.9]) {
    ctx.fillRect(0, worldToV(lz) - 2, W, 4)
  }
  for (let wx = -11.2; wx < 10.2; wx += 1.1) {
    ctx.fillRect(
      worldToU(wx),
      worldToV(0) - 2.5,
      worldToU(wx + 0.55) - worldToU(wx),
      5,
    )
  }

  // Port deck-edge elevator bay threshold hazard band (x in [-3.45, -0.95], port edge z = -1.72 -> canvas y = 0)
  const px0 = worldToU(-3.45)
  const px1 = worldToU(-0.95)
  ctx.fillStyle = 'rgba(232,184,52,0.92)'
  ctx.fillRect(px0, 0, px1 - px0, 14)
  ctx.fillStyle = 'rgba(24,28,34,0.88)'
  for (let hx = px0; hx < px1; hx += 18) {
    ctx.fillRect(hx, 0, 8, 14)
  }
  // Yellow staging guide at (hangarWaitX = -2.2, hangarWaitZ = 0.2) leading straight to port doorway (y = 14)
  ctx.strokeStyle = 'rgba(232,188,62,0.88)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(worldToU(-2.2), worldToV(0.45))
  ctx.lineTo(worldToU(-2.2), 14)
  ctx.stroke()

  // White parking bay dividers
  ctx.fillStyle = 'rgba(232,236,240,0.58)'
  for (const bx of [-8.6, -5.6, 1.0, 4.2, 7.2]) {
    const px = worldToU(bx)
    ctx.fillRect(px - 1.5, 4, 3, worldToV(-0.92) - 4)
    ctx.fillRect(px - 1.5, worldToV(0.92), 3, H - worldToV(0.92) - 4)
  }

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8

  const roughnessMap = new T.CanvasTexture(rough.canvas)
  roughnessMap.anisotropy = 4

  return { map, roughnessMap }
}

function buildUsnAircraftSkinTexture(kind: WarplaneKind): {
  map: T.CanvasTexture | null
  bumpMap: T.CanvasTexture | null
} {
  const S = 512
  const albedo = createCanvas(S, S)
  const bump = createCanvas(S, S)
  if (!albedo || !bump) return { map: null, bumpMap: null }

  const rand = mulberry32(kind === 'torpedo' ? 1943181 : 1943182)
  const { ctx } = albedo
  const bctx = bump.ctx

  // 1944 US Navy Sea Blue / Intermediate Blue riveted aluminum skin
  // Torpedo (TBF Avenger): Deep Gloss/Intermediate Sea Blue; Dive (SB2C Helldiver): Rich Dark Sea Blue
  ctx.fillStyle = kind === 'torpedo' ? '#253f5e' : '#1d324d'
  ctx.fillRect(0, 0, S, S)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, S, S)

  const grid = 8
  const step = S / grid
  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const d = Math.floor((rand() - 0.5) * 15)
      if (kind === 'torpedo') {
        ctx.fillStyle = `rgb(${36 + d},${63 + d},${94 + d})`
      } else {
        ctx.fillStyle = `rgb(${28 + d},${50 + d},${78 + d})`
      }
      ctx.fillRect(gx * step, gy * step, step, step)
    }
  }

  // Crisp riveted aluminum seams
  ctx.strokeStyle = 'rgba(10,18,28,0.52)'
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

  // Rivet rows & subtle bare-aluminum edge glint
  bctx.fillStyle = 'rgba(190,190,190,0.45)'
  ctx.fillStyle = 'rgba(176,194,212,0.16)'
  for (let i = 0; i < grid; i++) {
    const seam = i * step + 4
    for (let t = 6; t < S; t += 10) {
      bctx.fillRect(seam, t, 1.5, 1.5)
      bctx.fillRect(t, seam, 1.5, 1.5)
      ctx.fillRect(seam, t, 1.2, 1.2)
    }
  }

  for (let i = 0; i < 85; i++) {
    const px = Math.floor(rand() * grid) * step + (rand() - 0.5) * 6
    const py = rand() * S
    ctx.fillStyle = `rgba(192,206,220,${0.12 + rand() * 0.22})`
    ctx.fillRect(px, py, 2 + rand() * 5, 1.5 + rand() * 3)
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

function tagSharedMaterial<M extends T.Material>(mat: M, key: string): M {
  mat.customProgramCacheKey = () => `naval-carrier-${key}`
  return mat
}

function getAssets(): SharedAssets {
  if (cachedAssets) return cachedAssets

  const deckTex = buildFlightDeckTextures()
  const hangarTex = buildHangarFloorTextures()
  const hullTex = buildHullPlateTextures()
  const torpTex = buildAircraftSkinTexture('torpedo')
  const diveTex = buildAircraftSkinTexture('dive')
  const waspDeckTex = buildWaspFlightDeckTextures()
  const waspLiftTex = buildWaspLiftDeckTextures()
  const waspHangarTex = buildWaspHangarFloorTextures()
  const usnTorpTex = buildUsnAircraftSkinTexture('torpedo')
  const usnDiveTex = buildUsnAircraftSkinTexture('dive')

  cachedAssets = {
    flightDeckMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: deckTex.map,
        roughnessMap: deckTex.roughnessMap,
        bumpMap: deckTex.bumpMap,
        bumpScale: 0.012,
        roughness: 0.84,
        metalness: 0.24,
      }),
      'taiho-flight-deck',
    ),
    hangarFloorMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: hangarTex.map,
        roughnessMap: hangarTex.roughnessMap,
        roughness: 0.72,
        metalness: 0.32,
      }),
      'taiho-hangar-floor',
    ),
    hullSteelMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: hullTex.map,
        bumpMap: hullTex.bumpMap,
        bumpScale: 0.014,
        roughness: 0.64,
        metalness: 0.42,
      }),
      'hull-steel',
    ),
    steelVCMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.58,
        metalness: 0.48,
      }),
      'steel-vc',
    ),
    hangarWallMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.7,
        metalness: 0.34,
      }),
      'hangar-wall',
    ),
    warmLampMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffe4ad,
        emissive: new T.Color(0xffb85c),
        emissiveIntensity: 2.1,
        roughness: 0.25,
        metalness: 0.1,
      }),
      'warm-lamp',
    ),
    bridgeGlassMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x1e3442,
        emissive: new T.Color(0x162630),
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.85,
      }),
      'bridge-glass',
    ),
    navLightRedMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xff453a,
        emissive: new T.Color(0xe62e24),
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
      'nav-red',
    ),
    navLightGreenMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x34e070,
        emissive: new T.Color(0x20b854),
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
      'nav-green',
    ),
    planeTorpedoMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: torpTex.map,
        bumpMap: torpTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.54,
        metalness: 0.34,
      }),
      'ijn-torpedo',
    ),
    planeDiveMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: diveTex.map,
        bumpMap: diveTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.5,
        metalness: 0.38,
      }),
      'ijn-dive',
    ),
    planeUnderMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x9aa49c,
        roughness: 0.6,
        metalness: 0.28,
      }),
      'ijn-under',
    ),
    planeMetalVCMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.58,
      }),
      'plane-metal-vc',
    ),
    planeCanopyGlassMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x3c6472,
        roughness: 0.08,
        metalness: 0.42,
        transparent: true,
        opacity: 0.46,
      }),
      'plane-canopy-glass',
    ),
    planeCanopyFrameMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x222c24,
        roughness: 0.48,
        metalness: 0.46,
      }),
      'ijn-canopy-frame',
    ),
    planeRubberMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x1b1d20,
        roughness: 0.88,
        metalness: 0.08,
      }),
      'plane-rubber',
    ),
    payloadMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.62,
      }),
      'plane-payload',
    ),
    waspFlightDeckMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: waspDeckTex.map,
        roughnessMap: waspDeckTex.roughnessMap,
        bumpMap: waspDeckTex.bumpMap,
        bumpScale: 0.015,
        roughness: 0.88,
        metalness: 0.14,
      }),
      'wasp-flight-deck',
    ),
    waspHangarFloorMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: waspHangarTex.map,
        roughnessMap: waspHangarTex.roughnessMap,
        roughness: 0.7,
        metalness: 0.34,
      }),
      'wasp-hangar-floor',
    ),
    waspHullSteelMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: hullTex.map,
        bumpMap: hullTex.bumpMap,
        bumpScale: 0.014,
        roughness: 0.62,
        metalness: 0.4,
      }),
      'wasp-hull-steel',
    ),
    waspLiftDeckMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: waspLiftTex.map,
        roughnessMap: waspLiftTex.roughnessMap,
        roughness: 0.84,
        metalness: 0.22,
      }),
      'wasp-lift-deck',
    ),
    usnTorpedoMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: usnTorpTex.map,
        bumpMap: usnTorpTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.42,
        metalness: 0.36,
      }),
      'usn-torpedo',
    ),
    usnDiveMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: usnDiveTex.map,
        bumpMap: usnDiveTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.4,
        metalness: 0.38,
      }),
      'usn-dive',
    ),
    usnUnderMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xe6ebf0,
        roughness: 0.56,
        metalness: 0.16,
      }),
      'usn-under',
    ),
    usnCanopyFrameMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0x1b2f47,
        roughness: 0.44,
        metalness: 0.44,
      }),
      'usn-canopy-frame',
    ),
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

function addUsnBarInsignia(
  batch: MeshBatcher,
  assets: SharedAssets,
  matrix: T.Matrix4,
  scale = 1,
): void {
  // Crisp kid-friendly geometric 1944 US Navy bar-insignia (navy border, white side bars, navy disc + crisp inner white diamond/circle)
  // Built in local X-Z plane facing +Y (thickness along local Y)
  const add = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    batch.add(
      'usnInsignia',
      assets.planeMetalVCMat,
      g,
      matrix.clone().multiply(m),
      { color, castShadow: false },
    )
  }
  const s = scale
  // Dark navy backing bar
  add(
    new T.BoxGeometry(0.115 * s, 0.004, 0.038 * s),
    mat4TRS(0, 0.001, 0),
    0x13243b,
  )
  // White horizontal side bars
  add(
    new T.BoxGeometry(0.104 * s, 0.0045, 0.025 * s),
    mat4TRS(0, 0.0022, 0),
    0xf2f5f8,
  )
  // Central navy disc
  add(
    new T.CylinderGeometry(0.032 * s, 0.032 * s, 0.005, 14),
    mat4TRS(0, 0.003, 0),
    0x13243b,
  )
  // Crisp central white geometric emblem (rotated square + small core disc)
  add(
    new T.BoxGeometry(0.032 * s, 0.0052, 0.032 * s),
    mat4TRS(0, 0.0038, 0, 0, Math.PI / 4, 0),
    0xf6f8fa,
  )
  add(
    new T.CylinderGeometry(0.017 * s, 0.017 * s, 0.0054, 10),
    mat4TRS(0, 0.0041, 0),
    0xf6f8fa,
  )
}

function addUsnCanopy(
  batch: MeshBatcher,
  assets: SharedAssets,
  kind: WarplaneKind,
): void {
  const isTorp = kind === 'torpedo'
  // TBF Avenger: long tall greenhouse canopy merging into rear dorsal ball turret dome!
  // SB2C Helldiver: long sleek greenhouse canopy above muscular fuselage
  const xFront = isTorp ? 0.25 : 0.22
  const xRear = isTorp ? -0.18 : -0.26
  const xMid = (xFront + xRear) * 0.5
  const len = xFront - xRear
  const width = isTorp ? 0.155 : 0.132
  const baseY = isTorp ? 0.355 : 0.322
  const peakH = isTorp ? 0.125 : 0.102

  // Interior cockpit tub + crew seats
  batch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.BoxGeometry(len * 0.88, 0.045, width * 0.78),
    mat4TRS(xMid, baseY + 0.014, 0),
    { color: 0x2a3c2d },
  )
  const seats = isTorp ? [0.13, -0.02] : [0.1, -0.1]
  for (const sx of seats) {
    batch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.032, 0.072, 0.06),
      mat4TRS(sx, baseY + 0.048, 0, 0, 0, 0.15),
      { color: 0x453b31 },
    )
  }

  // Translucent multi-frame greenhouse glazing
  const glassProfile: Array<[number, number]> = [
    [xRear - 0.03, 0.02],
    [xRear + 0.04, width * 0.44],
    [xMid, width * 0.52],
    [xFront - 0.08, width * 0.49],
    [xFront - 0.01, width * 0.34],
    [xFront + 0.03, 0.005],
  ]
  const glassGeom = buildFuselageLathe(glassProfile)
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

  // Sea-blue greenhouse canopy hoops & mullions
  const hoopXs = isTorp
    ? [xFront - 0.05, 0.08, -0.04, xRear + 0.03]
    : [xFront - 0.05, 0.06, -0.06, -0.16, xRear + 0.04]
  for (let hi = 0; hi < hoopXs.length; hi++) {
    const hx = hoopXs[hi]
    const t = (hx - xRear) / len
    const archFactor = Math.sin(Math.max(0.1, Math.min(0.92, t)) * Math.PI)
    const rArch = width * (0.37 + 0.14 * archFactor)
    const hoop = new T.TorusGeometry(rArch, 0.0068, 5, 12, Math.PI)
    hoop.scale(1, (peakH / (width * 0.51)) * (0.78 + 0.24 * archFactor), 1)
    hoop.rotateY(Math.PI / 2)
    batch.add(
      'canopyFrame',
      assets.usnCanopyFrameMat,
      hoop,
      mat4TRS(hx, baseY + 0.008, 0, 0, 0, hi === 0 ? 0.34 : 0),
    )
  }
  for (const [fy, fz] of [
    [baseY + peakH * 0.92, 0],
    [baseY + peakH * 0.48, width * 0.45],
    [baseY + peakH * 0.48, -width * 0.45],
    [baseY + 0.012, width * 0.49],
    [baseY + 0.012, -width * 0.49],
  ]) {
    batch.add(
      'canopyFrame',
      assets.usnCanopyFrameMat,
      new T.BoxGeometry(len * 0.84, 0.008, 0.008),
      mat4TRS(xMid, fy, fz),
    )
  }

  if (isTorp) {
    // Iconic TBF Avenger rear dorsal spherical power ball-turret dome!
    const turretX = -0.24
    const turretY = baseY + 0.025
    const turretR = 0.072
    // Turret steel base ring
    batch.add(
      'canopyFrame',
      assets.usnCanopyFrameMat,
      new T.CylinderGeometry(turretR * 1.04, turretR * 1.08, 0.028, 12),
      mat4TRS(turretX, turretY - 0.01, 0),
    )
    // Glass ball turret dome
    batch.add(
      'canopyGlass',
      assets.planeCanopyGlassMat,
      new T.SphereGeometry(turretR, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      mat4TRS(turretX, turretY, 0),
      { castShadow: false, receiveShadow: false },
    )
    // Turret framing band + .50-cal dorsal barrel pointing aft
    const band = new T.TorusGeometry(turretR * 1.01, 0.0055, 5, 12, Math.PI)
    batch.add(
      'canopyFrame',
      assets.usnCanopyFrameMat,
      band,
      mat4TRS(turretX, turretY, 0),
    )
    const gun = makeTubeBetween(
      new T.Vector3(turretX - 0.02, turretY + 0.038, 0),
      new T.Vector3(turretX - 0.14, turretY + 0.068, 0),
      0.0055,
      0.004,
      6,
    )
    batch.add('planeMetal', assets.planeMetalVCMat, gun.geom, gun.mat, {
      color: 0x1c2026,
    })
  } else {
    // SB2C Helldiver twin rear defensive gun barrels
    for (const gz of [-0.012, 0.012]) {
      const gun = makeTubeBetween(
        new T.Vector3(xRear + 0.05, baseY + 0.06, gz),
        new T.Vector3(xRear - 0.085, baseY + 0.086, gz),
        0.0045,
        0.0035,
        5,
      )
      batch.add('planeMetal', assets.planeMetalVCMat, gun.geom, gun.mat, {
        color: 0x1e2228,
      })
    }
  }
}

function createUsnWarplane(kind: WarplaneKind): WarplaneModel {
  const assets = getAssets()
  const root = new T.Group()
  root.name = `warplane_${kind}_usn`

  const isTorp = kind === 'torpedo'
  const skinMat = isTorp ? assets.usnTorpedoMat : assets.usnDiveMat
  const staticBatch = new MeshBatcher()

  // --- 1. Distinct USN Fuselage (+X nose to -X tail) ---
  const fuseY = isTorp ? 0.275 : 0.262
  if (isTorp) {
    // TBF Avenger-inspired: deep, plump rounded mid-wing fuselage with spacious torpedo belly
    const fuseProfile: Array<[number, number]> = [
      [-0.78, 0.02],
      [-0.64, 0.056],
      [-0.4, 0.096],
      [-0.14, 0.124],
      [0.14, 0.132],
      [0.37, 0.128],
      [0.49, 0.12],
      [0.54, 0.102],
    ]
    const fuseG = buildFuselageLathe(fuseProfile)
    fuseG.scale(1, 1.24, 1.02)
    staticBatch.add('skin', skinMat, fuseG, mat4TRS(0, fuseY, 0))

    // Tri-color USN Intermediate Blue fuselage side flanks + Insignia White lower belly
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.92, 0.075, 0.238),
      mat4TRS(-0.08, fuseY - 0.032, 0),
      { color: 0x4b6c8c },
    )
    staticBatch.add(
      'under',
      assets.usnUnderMat,
      new T.BoxGeometry(0.84, 0.056, 0.21),
      mat4TRS(-0.04, fuseY - 0.118, 0),
    )
    // Ventral torpedo-bay door cheeks (hugging the slung Mk 13 torpedo!)
    for (const sgn of [-1, 1]) {
      staticBatch.add(
        'under',
        assets.usnUnderMat,
        new T.BoxGeometry(0.54, 0.055, 0.016),
        mat4TRS(0.05, fuseY - 0.145, sgn * 0.068),
      )
    }

    // Broad Wright R-2600 Cyclone radial cowling + light white/blue nose lip accent
    staticBatch.add(
      'skin',
      skinMat,
      new T.CylinderGeometry(0.122, 0.132, 0.17, 18),
      mat4TRS(0.455, fuseY, 0, 0, 0, Math.PI / 2),
    )
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.124, 0.127, 0.028, 18),
      mat4TRS(0.525, fuseY, 0, 0, 0, Math.PI / 2),
      { color: 0xe6ebf0 },
    )
    // Recessed radial engine face + 9 silver cylinders
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.102, 0.102, 0.02, 16),
      mat4TRS(0.534, fuseY, 0, 0, 0, Math.PI / 2),
      { color: 0x14181e },
    )
    for (let c = 0; c < 9; c++) {
      const ang = (c / 9) * Math.PI * 2
      staticBatch.add(
        'planeMetal',
        assets.planeMetalVCMat,
        new T.CylinderGeometry(0.014, 0.015, 0.078, 6),
        mat4TRS(
          0.538,
          fuseY + Math.cos(ang) * 0.055,
          Math.sin(ang) * 0.055,
          ang,
          0,
          0,
        ),
        { color: 0x6f7a85 },
      )
    }
    // Lower cowling oil-cooler scoop
    staticBatch.add(
      'under',
      assets.usnUnderMat,
      new T.BoxGeometry(0.15, 0.036, 0.072),
      mat4TRS(0.44, fuseY - 0.132, 0),
    )
  } else {
    // SB2C Helldiver-inspired: muscular radial-cowl dive bomber fuselage (totally distinct from IJN inline D4Y!)
    const fuseProfile: Array<[number, number]> = [
      [-0.76, 0.018],
      [-0.62, 0.05],
      [-0.38, 0.084],
      [-0.12, 0.108],
      [0.14, 0.114],
      [0.38, 0.112],
      [0.5, 0.106],
      [0.55, 0.092],
    ]
    const fuseG = buildFuselageLathe(fuseProfile)
    fuseG.scale(1, 1.18, 0.94)
    staticBatch.add('skin', skinMat, fuseG, mat4TRS(0, fuseY, 0))

    // Tri-color Intermediate Blue flanks + Insignia White lower belly
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.84, 0.062, 0.205),
      mat4TRS(-0.08, fuseY - 0.025, 0),
      { color: 0x45678a },
    )
    staticBatch.add(
      'under',
      assets.usnUnderMat,
      new T.BoxGeometry(0.76, 0.048, 0.175),
      mat4TRS(-0.02, fuseY - 0.104, 0),
    )

    // Sleek Curtiss radial engine cowling + upper carb scoop + lower chin cooler
    staticBatch.add(
      'skin',
      skinMat,
      new T.CylinderGeometry(0.108, 0.118, 0.17, 18),
      mat4TRS(0.465, fuseY, 0, 0, 0, Math.PI / 2),
    )
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.092, 0.092, 0.02, 16),
      mat4TRS(0.544, fuseY, 0, 0, 0, Math.PI / 2),
      { color: 0x14181e },
    )
    for (let c = 0; c < 9; c++) {
      const ang = (c / 9) * Math.PI * 2
      staticBatch.add(
        'planeMetal',
        assets.planeMetalVCMat,
        new T.CylinderGeometry(0.012, 0.013, 0.068, 6),
        mat4TRS(
          0.548,
          fuseY + Math.cos(ang) * 0.048,
          Math.sin(ang) * 0.048,
          ang,
          0,
          0,
        ),
        { color: 0x6c7782 },
      )
    }
    staticBatch.add(
      'skin',
      skinMat,
      new T.BoxGeometry(0.13, 0.028, 0.044),
      mat4TRS(0.45, fuseY + 0.116, 0),
    )
    staticBatch.add(
      'under',
      assets.usnUnderMat,
      new T.BoxGeometry(0.16, 0.04, 0.072),
      mat4TRS(0.45, fuseY - 0.106, 0),
    )
    // Swinging dive-bomb trapeze crutch
    for (const sgn of [-1, 1]) {
      const arm = makeTubeBetween(
        new T.Vector3(0.14, fuseY - 0.098, sgn * 0.046),
        new T.Vector3(0.05, 0.142, sgn * 0.032),
        0.005,
        0.005,
        5,
      )
      staticBatch.add('planeMetal', assets.planeMetalVCMat, arm.geom, arm.mat, {
        color: 0x353e47,
      })
    }
  }

  // Fuselage flank USN bar-insignia (both port & starboard)
  for (const sgn of [-1, 1] as const) {
    const flankZ = sgn * (isTorp ? 0.102 : 0.088)
    const m = mat4TRS(-0.37, fuseY + 0.008, flankZ, sgn * (Math.PI / 2), 0, 0)
    addUsnBarInsignia(staticBatch, assets, m, isTorp ? 1.0 : 0.9)
  }

  // --- 2. USN Canopy (+ Avenger dorsal ball turret!) ---
  addUsnCanopy(staticBatch, assets, kind)

  // --- 3. Inner Fixed Wings ---
  const hingeZ = isTorp ? 0.315 : 0.3
  const wingY = isTorp ? 0.225 : 0.205
  const wingX = isTorp ? 0.085 : 0.08
  const rootChord = isTorp ? 0.41 : 0.38
  const midChord = isTorp ? 0.35 : 0.31
  const tipChord = isTorp ? 0.19 : 0.13
  const rootThick = isTorp ? 0.066 : 0.056
  const midThick = isTorp ? 0.052 : 0.044
  const tipThick = isTorp ? 0.024 : 0.018
  const outerSpan = (isTorp ? 0.94 : 0.9) - hingeZ

  for (const dir of [-1, 1] as const) {
    const innerWing = createAirfoilGeometry({
      span: hingeZ,
      dir,
      rootChord,
      tipChord: midChord,
      rootThick,
      tipThick: midThick,
      sweepX: isTorp ? -0.018 : -0.032,
      dihedralY: 0.014,
      rootOffsetX: wingX,
      roundedTip: false,
      stations: 4,
    })
    staticBatch.add('skin', skinMat, innerWing, mat4TRS(0, wingY, 0))

    // Insignia White inner lower wing panel
    staticBatch.add(
      'under',
      assets.usnUnderMat,
      new T.BoxGeometry(midChord * 0.72, 0.01, hingeZ * 0.86),
      mat4TRS(wingX - 0.02, wingY - 0.018, dir * (hingeZ * 0.52)),
    )

    // Wing-fold hinge rib fairing
    staticBatch.add(
      'planeMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(midChord * 0.78, midThick * 0.65, 0.016),
      mat4TRS(wingX - 0.02, wingY + 0.014, dir * hingeZ),
      { color: 0x3b4958 },
    )

    // Helldiver signature perforated-look dive-flap stripe along inner wing trailing edge
    if (!isTorp) {
      staticBatch.add(
        'planeMetal',
        assets.planeMetalVCMat,
        new T.BoxGeometry(0.065, 0.014, hingeZ * 0.68),
        mat4TRS(wingX - 0.125, wingY + 0.008, dir * (hingeZ * 0.54)),
        { color: 0x7a2b2a },
      )
      for (let d = 0; d < 4; d++) {
        staticBatch.add(
          'planeMetal',
          assets.planeMetalVCMat,
          new T.BoxGeometry(0.02, 0.018, 0.022),
          mat4TRS(
            wingX - 0.125,
            wingY + 0.008,
            dir * (0.1 + d * 0.048),
          ),
          { color: 0x1c2026 },
        )
      }
    }
  }

  // --- 4. USN Tail Surfaces (Tall Grumman/Curtiss Fins & Tailhook) ---
  const tailX = -0.67
  for (const dir of [-1, 1] as const) {
    const hStab = createAirfoilGeometry({
      span: isTorp ? 0.31 : 0.28,
      dir,
      rootChord: isTorp ? 0.22 : 0.2,
      tipChord: isTorp ? 0.125 : 0.095,
      rootThick: 0.025,
      tipThick: 0.013,
      sweepX: isTorp ? -0.032 : -0.048,
      dihedralY: 0.008,
      rootOffsetX: tailX,
      roundedTip: !isTorp,
      stations: 4,
    })
    staticBatch.add('skin', skinMat, hStab, mat4TRS(0, fuseY + 0.03, 0))
  }

  // Tall broad USN vertical tail fin (Avenger: taller & broader; Helldiver: tall curved Curtiss fin)
  const vFin = createAirfoilGeometry({
    span: isTorp ? 0.28 : 0.255,
    dir: 1,
    rootChord: isTorp ? 0.28 : 0.26,
    tipChord: isTorp ? 0.16 : 0.115,
    rootThick: 0.028,
    tipThick: 0.014,
    sweepX: isTorp ? -0.02 : -0.042,
    dihedralY: 0,
    rootOffsetX: 0,
    roundedTip: true,
    stations: 4,
  })
  staticBatch.add(
    'skin',
    skinMat,
    vFin,
    mat4TRS(tailX, fuseY + 0.022, 0, -Math.PI / 2, 0, 0),
  )

  // Crisp white geometric carrier-air-group rudder tip stripe (non-text, distinct USN silhouette!)
  staticBatch.add(
    'under',
    assets.usnUnderMat,
    new T.BoxGeometry(0.11, 0.035, 0.026),
    mat4TRS(tailX - 0.02, fuseY + (isTorp ? 0.225 : 0.205), 0),
  )

  // Radio mast + aerial wire
  const mastTop = new T.Vector3(
    isTorp ? 0.04 : 0.09,
    fuseY + (isTorp ? 0.275 : 0.248),
    0,
  )
  const mastBase = new T.Vector3(isTorp ? 0.02 : 0.07, fuseY + 0.11, 0)
  const mastTube = makeTubeBetween(mastBase, mastTop, 0.007, 0.0035, 6)
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    mastTube.geom,
    mastTube.mat,
    { color: 0x263240 },
  )
  const finTip = new T.Vector3(
    tailX - 0.03,
    fuseY + (isTorp ? 0.275 : 0.25),
    0,
  )
  const wire = makeTubeBetween(mastTop, finTip, 0.0018, 0.0018, 4)
  staticBatch.add('planeMetal', assets.planeMetalVCMat, wire.geom, wire.mat, {
    color: 0x728292,
    castShadow: false,
  })

  // Carrier arrestor tailhook
  const hookArm = makeTubeBetween(
    new T.Vector3(-0.46, fuseY - 0.085, 0),
    new T.Vector3(-0.74, fuseY - 0.115, 0),
    0.005,
    0.004,
    5,
  )
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    hookArm.geom,
    hookArm.mat,
    { color: 0x3b444e },
  )
  staticBatch.add(
    'planeMetal',
    assets.planeMetalVCMat,
    new T.BoxGeometry(0.026, 0.018, 0.01),
    mat4TRS(-0.75, fuseY - 0.12, 0),
    { color: 0x24282e },
  )

  staticBatch.flush(root)

  // --- 5. Folding Outer Wings (Port & Starboard) ---
  const buildOuterWing = (dir: 1 | -1): T.Group => {
    const pivot = new T.Group()
    pivot.position.set(wingX - 0.02, wingY + 0.014, dir * hingeZ)

    const wBatch = new MeshBatcher()
    const outerG = createAirfoilGeometry({
      span: outerSpan,
      dir,
      rootChord: midChord,
      tipChord,
      rootThick: midThick,
      tipThick,
      sweepX: isTorp ? -0.035 : -0.075,
      dihedralY: 0.044,
      rootOffsetX: 0,
      roundedTip: !isTorp,
      stations: 6,
    })
    wBatch.add('outerSkin', skinMat, outerG)

    // Insignia White lower outer wing surface (tri-color scheme!)
    wBatch.add(
      'outerUnder',
      assets.usnUnderMat,
      new T.BoxGeometry(midChord * 0.58, 0.008, outerSpan * 0.78),
      mat4TRS(-0.02, -0.006, dir * outerSpan * 0.44, dir * 0.068, 0, 0),
    )

    // Crisp USN white/blue bar-insignia on upper wing surface (aligned spanwise!)
    const insM = mat4TRS(
      -0.015,
      0.036,
      dir * (outerSpan * 0.52),
      dir * 0.068,
      Math.PI / 2,
      0,
    )
    addUsnBarInsignia(wBatch, assets, insM, isTorp ? 1.45 : 1.35)

    // Helldiver perforated-look outer dive-flap stripe
    if (!isTorp) {
      wBatch.add(
        'outerMetal',
        assets.planeMetalVCMat,
        new T.BoxGeometry(0.052, 0.012, outerSpan * 0.42),
        mat4TRS(-0.1, 0.016, dir * (outerSpan * 0.24), dir * 0.068, 0, 0),
        { color: 0x7a2b2a },
      )
      for (let d = 0; d < 4; d++) {
        wBatch.add(
          'outerMetal',
          assets.planeMetalVCMat,
          new T.BoxGeometry(0.018, 0.015, 0.022),
          mat4TRS(
            -0.1,
            0.017,
            dir * (0.045 + d * 0.058),
            dir * 0.068,
            0,
            0,
          ),
          { color: 0x1c2026 },
        )
      }
    }

    // Wingtip navigation light (port = red, starboard = green)
    wBatch.add(
      'navLight',
      dir < 0 ? assets.navLightRedMat : assets.navLightGreenMat,
      new T.SphereGeometry(0.011, 8, 6),
      mat4TRS(isTorp ? -0.02 : -0.05, 0.044, dir * (outerSpan - 0.012)),
      { castShadow: false },
    )

    wBatch.flush(pivot)
    root.add(pivot)
    return pivot
  }

  const leftWingPivot = buildOuterWing(-1)
  const rightWingPivot = buildOuterWing(1)

  // --- 6. Propeller Group (spin around +X, matches Carrier.tsx propDisc alignment) ---
  const propGroup = new T.Group()
  const propX = isTorp ? 0.565 : 0.575
  propGroup.position.set(propX, fuseY, 0)

  const propGeoms: T.BufferGeometry[] = []
  const pushProp = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    propGeoms.push(normalizeGeometry(g, m, color, true))
    g.dispose()
  }

  // Hamilton Standard silver-steel hub dome
  const hubRad = isTorp ? 0.036 : 0.042
  pushProp(
    new T.SphereGeometry(hubRad, 12, 8),
    mat4TRS(0.02, 0, 0, 0, 0, 0, 1.3, 1, 1),
    0xb4bec8,
  )
  pushProp(
    new T.CylinderGeometry(hubRad * 0.9, hubRad * 0.95, 0.025, 12),
    mat4TRS(-0.01, 0, 0, 0, 0, Math.PI / 2),
    0x3a424a,
  )

  // 3-blade for TBF Avenger, 4-blade for SB2C Helldiver (matte black + yellow tip)
  const bladeCount = isTorp ? 3 : 4
  const bladeLen = isTorp ? 0.215 : 0.205
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2
    const bladeRoot = new T.Matrix4()
      .makeRotationX(ang)
      .multiply(mat4TRS(0.002, bladeLen * 0.48, 0, 0, 0.34, 0))
    pushProp(
      new T.BoxGeometry(0.012, bladeLen * 0.82, 0.034),
      bladeRoot,
      0x1d2024,
    )
    const tipMat = new T.Matrix4()
      .makeRotationX(ang)
      .multiply(mat4TRS(0.002, bladeLen * 0.92, 0, 0, 0.34, 0))
    pushProp(new T.BoxGeometry(0.01, bladeLen * 0.14, 0.028), tipMat, 0xe8bc34)
  }

  const propMesh = new T.Mesh(safeMerge(propGeoms), assets.planeMetalVCMat)
  propMesh.castShadow = true
  propGroup.add(propMesh)
  root.add(propGroup)

  // --- 7. Retractable Landing Gear (wheels rest strictly at y = 0.000 when down!) ---
  const wheelRadius = 0.064
  const gearPivotY = 0.195
  const gearX = 0.19
  const gearZ = isTorp ? 0.258 : 0.242
  const strutLen = gearPivotY - wheelRadius // 0.131 -> wheel bottom = 0.000

  const buildMainGear = (dir: 1 | -1): { leg: T.Group; door: T.Group } => {
    const leg = new T.Group()
    leg.position.set(gearX, gearPivotY, dir * gearZ)

    const gBatch = new MeshBatcher()
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.012, 0.011, strutLen * 0.62, 8),
      mat4TRS(0, -strutLen * 0.31, 0),
      { color: 0xdce2e8 },
    )
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(0.0085, 0.0085, strutLen * 0.44, 8),
      mat4TRS(0, -strutLen * 0.78, 0),
      { color: 0xc2ccd6 },
    )
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.BoxGeometry(0.016, 0.028, 0.007),
      mat4TRS(-0.012, -strutLen * 0.62, 0, 0, 0, 0.3),
      { color: 0x5c6670 },
    )
    gBatch.add(
      'gearDoor',
      assets.usnUnderMat,
      new T.BoxGeometry(0.048, strutLen * 0.76, 0.007),
      mat4TRS(0, -strutLen * 0.42, dir * 0.016),
    )
    gBatch.add(
      'rubber',
      assets.planeRubberMat,
      new T.CylinderGeometry(wheelRadius, wheelRadius, 0.036, 14),
      mat4TRS(0, -strutLen, -dir * 0.016, Math.PI / 2, 0, 0),
    )
    gBatch.add(
      'gearMetal',
      assets.planeMetalVCMat,
      new T.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 0.04, 10),
      mat4TRS(0, -strutLen, -dir * 0.016, Math.PI / 2, 0, 0),
      { color: 0xcfd6dc },
    )
    gBatch.flush(leg)
    root.add(leg)

    const door = new T.Group()
    door.position.set(gearX, 0.168, dir * 0.085)
    const doorMesh = new T.Mesh(
      new T.BoxGeometry(0.125, 0.007, 0.13),
      assets.usnUnderMat,
    )
    doorMesh.position.set(0, 0, dir * 0.065)
    doorMesh.castShadow = true
    door.add(doorMesh)
    root.add(door)

    return { leg, door }
  }

  const leftGear = buildMainGear(-1)
  const rightGear = buildMainGear(1)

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
      { color: 0xd0d8e0 },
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

  // --- 9. Wing-Fold, Propeller Spin & Gear Closures ---
  const diveAxisR = new T.Vector3(-0.621, -0.451, 0.641).normalize()
  const diveAxisL = new T.Vector3(-0.621, -0.451, -0.641).normalize()

  const fold = (amount: number): void => {
    const t = Math.max(0, Math.min(1, amount))
    if (isTorp) {
      // Classic upward-inward carrier fold (clears hangar ceiling & zero tip clip)
      const angle = t * 2.02
      rightWingPivot.rotation.set(-angle, 0, 0)
      leftWingPivot.rotation.set(angle, 0, 0)
    } else {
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
      rightGear.leg.rotation.x = Math.PI * 0.5
      leftGear.leg.rotation.x = -Math.PI * 0.5
      rightGear.door.rotation.x = 0
      leftGear.door.rotation.x = 0
      tailGearGroup.rotation.z = -Math.PI * 0.48
      tailGearGroup.position.y = 0.24
      tailGearGroup.visible = false
    }
  }

  fold(0)
  gear(true)

  return { root, fold, spin, gear }
}

export function createWarplane(
  kind: WarplaneKind,
  faction: WarplaneFaction = 'ijn',
): WarplaneModel {
  if (faction === 'usn') return createUsnWarplane(kind)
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

/**
 * Closes an open-topped hull section with a solid deck that follows the hull plan.
 * Hull plating is single-sided, so without this the cutaway (flight deck hidden) looks
 * straight through the far side and leaves its guns & anchors hanging in mid-air.
 */
function addHullDeckCap(
  batch: MeshBatcher,
  key: string,
  xStations: number[],
  yTop: number,
  beamFn: (x: number, y: number) => number,
  color: number,
): void {
  const steel = getAssets().steelVCMat
  for (let i = 0; i < xStations.length - 1; i++) {
    const x0 = xStations[i]
    const x1 = xStations[i + 1]
    const b0 = beamFn(x0, yTop) - 0.004
    const b1 = beamFn(x1, yTop) - 0.004
    batch.add(
      key,
      steel,
      buildUVSlab(x0, x1, -b0, b0, yTop, 0.05, 0, 1, 0, 1, {
        z0End: -b1,
        z1End: b1,
      }),
      undefined,
      { color },
    )
  }
}

/** Bower anchor & hawsepipe lying flush on the flared bow plating at (ax, ay). */
function addBowerAnchor(
  batch: MeshBatcher,
  key: string,
  ax: number,
  ay: number,
  sgn: 1 | -1,
  scale: number,
  beamFn: (x: number, y: number) => number,
): void {
  const steel = getAssets().steelVCMat
  const e = 0.12
  const flare = (beamFn(ax, ay + e) - beamFn(ax, ay - e)) / (2 * e)
  const rake = (beamFn(ax + e, ay) - beamFn(ax - e, ay)) / (2 * e)
  const base = mat4TRS(
    ax,
    ay,
    sgn * beamFn(ax, ay),
    sgn * Math.atan(flare),
    -sgn * Math.atan(rake),
    0,
    scale,
    scale,
    scale,
  )
  batch.add(
    key,
    steel,
    new T.TorusGeometry(0.075, 0.024, 6, 12),
    base.clone().multiply(mat4TRS(0, 0.09, sgn * 0.01)),
    { color: 0x252b32 },
  )
  batch.add(
    key,
    steel,
    new T.BoxGeometry(0.11, 0.26, 0.07),
    base.clone().multiply(mat4TRS(-0.02, -0.05, sgn * 0.02, 0, 0, 0.12)),
    { color: 0x2a3038 },
  )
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
  // Same stations as the lower hull so the seam at y = 1.25 has no see-through slits
  const bowXStations = [10.8, 12.2, 13.4, 14.4, 15.1, 15.65, 15.8]
  const bowUpperG = buildLoftedHullSection(
    bowXStations,
    upperYLevels,
    [-1, 1],
    hullBeamAt,
    hullColorAt,
    false,
    { aft: true, fore: true },
  )
  rootBatch.add('hull', assets.hullSteelMat, bowUpperG)
  // Solid bow deck just under the flight deck: carries the bow AA mounts in the cutaway
  addHullDeckCap(rootBatch, 'steelVC', bowXStations, 2.19, hullBeamAt, 0x3b444d)

  // Heavy naval bower anchors & hawsepipes recessed into bow cheeks
  for (const sgn of [-1, 1] as const) {
    addBowerAnchor(rootBatch, 'steelVC', 13.6, 1.59, sgn, 1, hullBeamAt)
  }

  // Aft stern upper enclosure (x = -16.0 to -12.4) & angled flight deck stern support pillars
  const sternXStations = [-16.0, -15.4, -14.6, -13.6, -12.4]
  const sternUpperG = buildLoftedHullSection(
    sternXStations,
    [1.25, 1.56, 1.86],
    [-1, 1],
    hullBeamAt,
    hullColorAt,
    false,
    { aft: true, fore: true },
  )
  rootBatch.add('hull', assets.hullSteelMat, sternUpperG)
  addHullDeckCap(
    rootBatch,
    'steelVC',
    sternXStations,
    1.855,
    hullBeamAt,
    0x3b444d,
  )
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

// ---------------------------------------------------------------------------
// USS Wasp (CV-18, 1943) Essex-Class Aircraft Carrier Builder
// Length: 265.8m -> 31.46 scene units (x in [-15.73, +15.73])
// Port Deck-Edge Cantilever Elevator at (liftX = -2.2, liftZ = -2.79)
// ---------------------------------------------------------------------------

function waspWaterlineHalfBeam(x: number): number {
  const halfL = 15.73
  if (x >= 0) {
    const u = Math.min(1, x / halfL)
    // Sleek Essex fast-carrier clipper bow entry (beamWater = 1.68)
    return 1.68 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.25)), 0.66)
  }
  const u = Math.min(1, -x / halfL)
  // Essex transom-tapered stern run
  return 1.68 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.65)), 0.6)
}

function waspHangarHalfBeam(x: number): number {
  // Hangar outer hull width +/-1.78 across x in [-11.6, +10.6]
  if (x >= -11.6 && x <= 10.6) return 1.78
  if (x > 10.6) {
    const t = smoothstep(10.6, 15.73, x)
    return 1.78 * (1 - t) + 0.03 * t
  }
  const t = smoothstep(-11.6, -15.73, x)
  return 1.78 * (1 - t) + 0.62 * t
}

function waspHullBeamAt(x: number, y: number): number {
  const wl = waspWaterlineHalfBeam(x)
  const hg = waspHangarHalfBeam(x)
  if (y <= 0) {
    const f = Math.max(0, Math.min(1, (y + 0.85) / 0.85))
    const bilge = 0.26 + 0.74 * Math.pow(f, 0.42)
    // Subtle Essex bulbous bow forefoot below waterline
    const bulb =
      x > 13.9 && x < 15.55 && y < -0.15
        ? 0.12 * Math.sin(((x - 13.9) / 1.65) * Math.PI)
        : 0
    return Math.max(0.02, wl * bilge + bulb)
  }
  if (y <= 1.25) {
    const t = smoothstep(0, 1.25, y)
    // Clipper flare on forward bow forecastle
    const bowFlare = x > 10.6 ? 0.14 * smoothstep(10.6, 15.2, x) * t : 0
    return wl * (1 - t) + hg * t + bowFlare
  }
  return hg
}

function waspHullColorAt(x: number, y: number): T.Color {
  // Red anti-fouling lower hull, black waterline boot-topping, Measure 32 dark blue-gray / haze-gray flanks
  if (y < -0.06) return new T.Color(0x6c2824)
  if (y <= 0.14) return new T.Color(0x1b2128)
  // Subtle Measure 32 geometric blue-gray tone bands along hull length
  const band = Math.sin(x * 0.42 + y * 0.55)
  if (band > 0.28) return new T.Color(0x56697a) // Ocean / Haze Gray
  if (band < -0.32) return new T.Color(0x364758) // 5-N Deep Navy Blue-Gray
  return new T.Color(0x45586b) // Medium US Navy Blue-Gray
}

function addTwin5Inch38Turret(
  batch: MeshBatcher,
  assets: SharedAssets,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const baseMat = mat4TRS(x, y, z, 0, yaw, 0)
  const addLocal = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    batch.add('waspSteelVC', assets.steelVCMat, g, baseMat.clone().multiply(m), {
      color,
    })
  }

  // Barbette pedestal
  addLocal(
    new T.CylinderGeometry(0.24, 0.27, 0.22, 12),
    mat4TRS(0, -0.04, 0),
    0x445668,
  )
  // Signature boxy sloped Mk 32 Twin 5"/38 DP gun house
  addLocal(
    new T.BoxGeometry(0.38, 0.26, 0.34),
    mat4TRS(-0.02, 0.2, 0),
    0x516476,
  )
  addLocal(
    new T.BoxGeometry(0.14, 0.2, 0.32),
    mat4TRS(0.16, 0.18, 0, 0, 0, -0.22),
    0x4b5d6f,
  )
  // Twin 5"/38 barrels angled slightly upward & outward
  for (const bz of [-0.075, 0.075]) {
    addLocal(
      new T.CylinderGeometry(0.013, 0.02, 0.48, 8),
      mat4TRS(0.34, 0.29, bz, 0, 0, -Math.PI * 0.4),
      0x27303a,
    )
  }
}

function addQuad40mmMount(
  batch: MeshBatcher,
  assets: SharedAssets,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const baseMat = mat4TRS(x, y, z, 0, yaw, 0)
  const addLocal = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    batch.add('waspSteelVC', assets.steelVCMat, g, baseMat.clone().multiply(m), {
      color,
    })
  }

  // Sponson tub & circular splinter shield
  addLocal(
    new T.CylinderGeometry(0.27, 0.21, 0.09, 12),
    mat4TRS(0, -0.04, 0),
    0x3b4b5c,
  )
  addLocal(
    new T.CylinderGeometry(0.27, 0.27, 0.13, 12, 1, true),
    mat4TRS(0, 0.06, 0),
    0x4d5f70,
  )
  // Quad 40mm Bofors gun carriage & gunners' shields
  addLocal(
    new T.CylinderGeometry(0.06, 0.08, 0.12, 8),
    mat4TRS(0, 0.06, 0),
    0x344250,
  )
  addLocal(
    new T.BoxGeometry(0.15, 0.09, 0.2),
    mat4TRS(-0.02, 0.14, 0),
    0x435364,
  )
  // Four 40mm Bofors barrels in twin pairs
  for (const bz of [-0.072, -0.032, 0.032, 0.072]) {
    addLocal(
      new T.CylinderGeometry(0.008, 0.011, 0.26, 6),
      mat4TRS(0.14, 0.21, bz, 0, 0, -Math.PI * 0.35),
      0x232a32,
    )
  }
}

function buildWaspIsland(roofBatch: MeshBatcher, assets: SharedAssets): void {
  // Iconic tall narrow Essex-class starboard island (x in [-0.6, +5.2], z in [+1.66, +2.38], clear of runway!)
  const add = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    roofBatch.add('waspIslandSteel', assets.steelVCMat, g, m, { color })
  }

  // 1. Starboard island gallery sponson & support brackets (spans x in [-3.1, +7.6] for 5"/38 turrets + island)
  add(
    new T.BoxGeometry(10.6, 0.22, 0.68),
    mat4TRS(2.25, 2.18, 2.04),
    0x3c4d5e,
  )
  for (let gx = -2.6; gx <= 7.2; gx += 1.2) {
    const strut = makeTubeBetween(
      new T.Vector3(gx, 1.72, 1.78),
      new T.Vector3(gx, 2.14, 2.34),
      0.032,
      0.032,
      6,
    )
    add(strut.geom, strut.mat, 0x344352)
  }

  // 2. Lower Armored Island Deckhouse (x in [-0.4, +5.0], z = 2.00)
  add(
    new T.BoxGeometry(5.2, 0.68, 0.62),
    mat4TRS(2.3, 2.64, 2.0),
    0x4b5d70,
  )
  // Rounded streamlined bow & stern corners of island deckhouse
  add(
    new T.CylinderGeometry(0.3, 0.31, 0.68, 12),
    mat4TRS(4.9, 2.64, 2.0),
    0x4b5d70,
  )
  add(
    new T.CylinderGeometry(0.28, 0.3, 0.68, 12),
    mat4TRS(-0.3, 2.64, 2.0),
    0x4b5d70,
  )
  // Flight-deck-side catwalk & watertight doors
  add(
    new T.BoxGeometry(4.8, 0.05, 0.12),
    mat4TRS(2.3, 2.98, 1.66),
    0x3c4d5e,
  )
  for (const dx of [0.4, 1.8, 3.2, 4.4]) {
    add(new T.BoxGeometry(0.15, 0.34, 0.03), mat4TRS(dx, 2.52, 1.685), 0x2f3d4b)
  }

  // 3. Tall Tiered Forward Bridge Tower (x in [+2.4, +4.95], y = 2.98 to 4.78)
  // Tier 2: Flag Bridge & Ready Rooms
  add(new T.BoxGeometry(2.35, 0.62, 0.58), mat4TRS(3.65, 3.29, 2.0), 0x516478)
  add(
    new T.CylinderGeometry(0.28, 0.29, 0.62, 12),
    mat4TRS(4.82, 3.29, 2.0),
    0x516478,
  )
  // Open Signal Bridge Wings + Primary Flight Control ("Pri-Fly") overhanging flight deck side (clears z=1.55!)
  add(new T.BoxGeometry(1.75, 0.14, 0.84), mat4TRS(3.85, 3.62, 2.0), 0x455769)
  // Pri-Fly glazed lookout booth on port-side of tier 2/3
  add(new T.BoxGeometry(0.68, 0.34, 0.28), mat4TRS(3.2, 3.82, 1.72), 0x4a5d70)
  roofBatch.add(
    'waspBridgeGlass',
    assets.bridgeGlassMat,
    new T.BoxGeometry(0.58, 0.16, 0.3),
    mat4TRS(3.2, 3.86, 1.72),
  )

  // Tier 3: Enclosed Navigation Bridge with wrap-around dark glass windows
  add(new T.BoxGeometry(1.48, 0.48, 0.54), mat4TRS(3.98, 3.92, 2.0), 0x54687c)
  roofBatch.add(
    'waspBridgeGlass',
    assets.bridgeGlassMat,
    new T.BoxGeometry(0.14, 0.18, 0.48),
    mat4TRS(4.71, 3.96, 2.0),
  )
  roofBatch.add(
    'waspBridgeGlass',
    assets.bridgeGlassMat,
    new T.BoxGeometry(1.26, 0.18, 0.56),
    mat4TRS(3.98, 3.96, 2.0),
  )
  // Bridge roof visor
  add(new T.BoxGeometry(1.62, 0.08, 0.66), mat4TRS(3.98, 4.18, 2.0), 0x3e4f60)

  // Tier 4: Air-Defense / Compass Deck
  add(new T.BoxGeometry(1.18, 0.34, 0.5), mat4TRS(3.88, 4.38, 2.0), 0x4e6174)

  // 4. Iconic Upright Tall Essex Merged Funnel (vertical with slight ~3 deg aft rake, dark soot cap!)
  const funnelMat = mat4TRS(1.45, 2.98, 2.02, 0, 0, 0.05)
  const addFunnel = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, funnelMat.clone().multiply(m), color)
  }
  // Tall streamlined rectangular-oval Essex stack casing (distinctly upright vs Taiho's canted stack!)
  addFunnel(
    new T.CylinderGeometry(0.42, 0.48, 2.25, 16),
    mat4TRS(0, 1.1, 0, 0, 0, 0, 2.05, 1, 0.68),
    0x4e6174,
  )
  // Structural bands & steam pipes along funnel
  for (const fy of [0.65, 1.35, 1.92]) {
    addFunnel(
      new T.CylinderGeometry(0.44, 0.45, 0.06, 16),
      mat4TRS(0, fy, 0, 0, 0, 0, 2.08, 1, 0.72),
      0x3b4c5e,
    )
  }
  // Soot-blackened Essex stack cap & twin internal flue openings
  addFunnel(
    new T.CylinderGeometry(0.43, 0.44, 0.32, 16),
    mat4TRS(0, 2.26, 0, 0, 0, 0, 2.06, 1, 0.7),
    0x1a1e24,
  )
  addFunnel(
    new T.CylinderGeometry(0.36, 0.36, 0.06, 14),
    mat4TRS(0, 2.42, 0, 0, 0, 0, 1.92, 1, 0.62),
    0x0e1116,
  )
  for (const px of [-0.92, 0.92]) {
    addFunnel(
      new T.CylinderGeometry(0.025, 0.028, 2.15, 7),
      mat4TRS(px, 1.12, 0.08),
      0x344352,
    )
  }

  // 5. Two Iconic US Navy Mk 37 Gun Fire-Control Directors (1 forward atop bridge, 1 aft of funnel)
  const addMk37Director = (dx: number, dy: number, dz: number) => {
    // Cylindrical support barbette
    add(
      new T.CylinderGeometry(0.18, 0.21, 0.34, 12),
      mat4TRS(dx, dy, dz),
      0x46586a,
    )
    // Boxy rectangular Mk 37 cupola
    add(
      new T.BoxGeometry(0.42, 0.26, 0.36),
      mat4TRS(dx, dy + 0.28, dz),
      0x586b7e,
    )
    // Rangefinder optical ears
    add(
      new T.CylinderGeometry(0.032, 0.032, 0.64, 8),
      mat4TRS(dx + 0.04, dy + 0.3, dz, Math.PI / 2, 0, 0),
      0x3a4a5a,
    )
    // Mk 4 / Mk 12 fire-control radar crossbar atop cupola
    add(
      new T.BoxGeometry(0.04, 0.14, 0.38),
      mat4TRS(dx + 0.05, dy + 0.5, dz),
      0x6b7e90,
    )
  }
  addMk37Director(4.02, 4.72, 2.0) // Fore Mk 37
  addMk37Director(0.05, 3.36, 2.0) // Aft Mk 37 behind funnel

  // 6. Iconic Essex Tall Lattice Mainmast + SK "Bedspring" Air-Search Radar + Aft Pole Mast + Ensign
  const mastBaseX = 2.95
  const mastTop = new T.Vector3(mastBaseX, 6.28, 2.02)
  const legBases = [
    new T.Vector3(mastBaseX + 0.28, 4.35, 2.02),
    new T.Vector3(mastBaseX - 0.22, 3.68, 1.82),
    new T.Vector3(mastBaseX - 0.22, 3.68, 2.22),
  ]
  for (const lb of legBases) {
    const leg = makeTubeBetween(lb, mastTop, 0.034, 0.015, 7)
    add(leg.geom, leg.mat, 0x4b5d70)
  }
  // Lattice cross-braces & radar platform
  add(
    new T.BoxGeometry(0.46, 0.08, 0.42),
    mat4TRS(mastBaseX, 5.15, 2.02),
    0x3e4f60,
  )
  add(
    new T.CylinderGeometry(0.013, 0.02, 1.15, 7),
    mat4TRS(mastBaseX, 6.82, 2.02),
    0x526578,
  )
  // Signal yardarms
  add(
    new T.CylinderGeometry(0.011, 0.013, 1.38, 6),
    mat4TRS(mastBaseX, 5.75, 2.02, Math.PI / 2, 0, 0),
    0x4a5c6e,
  )
  add(
    new T.CylinderGeometry(0.009, 0.011, 0.86, 6),
    mat4TRS(mastBaseX, 6.45, 2.02, Math.PI / 2, 0, 0),
    0x4a5c6e,
  )

  // SK "Bedspring" Square Air-Search Radar Array atop mainmast platform
  const skMat = mat4TRS(mastBaseX, 5.42, 2.02, 0, -0.32, 0)
  const addSk = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, skMat.clone().multiply(m), color)
  }
  addSk(new T.BoxGeometry(0.03, 0.028, 0.68), mat4TRS(0, 0.24, 0), 0x627588)
  addSk(new T.BoxGeometry(0.03, 0.028, 0.68), mat4TRS(0, -0.24, 0), 0x627588)
  for (const rz of [-0.32, -0.16, 0, 0.16, 0.32]) {
    addSk(new T.BoxGeometry(0.02, 0.5, 0.02), mat4TRS(0, 0, rz), 0x76899c)
  }
  for (const ry of [-0.12, 0, 0.12]) {
    addSk(new T.BoxGeometry(0.016, 0.016, 0.66), mat4TRS(0, ry, 0), 0x76899c)
  }

  // Secondary SG surface-search radar dish high on foremast
  add(
    new T.BoxGeometry(0.05, 0.12, 0.34),
    mat4TRS(mastBaseX + 0.04, 6.96, 2.02, 0, 0.4, 0),
    0x788b9e,
  )

  // Aft Essex pole mast behind funnel + SC-2 radar + clean geometric US Navy ensign
  const aftMastX = 0.22
  add(
    new T.CylinderGeometry(0.016, 0.028, 2.65, 7),
    mat4TRS(aftMastX, 4.95, 2.02),
    0x4d6073,
  )
  // SC radar crossbar atop aft pole mast
  add(
    new T.BoxGeometry(0.03, 0.22, 0.44),
    mat4TRS(aftMastX, 6.22, 2.02, 0, 0.25, 0),
    0x6d8094,
  )
  // Gaff boom + simplified clean geometric red-white-blue naval ensign (starless, clean stripes + blue canton)
  const gaff = makeTubeBetween(
    new T.Vector3(aftMastX, 5.25, 2.02),
    new T.Vector3(aftMastX - 0.58, 5.75, 2.02),
    0.011,
    0.008,
    6,
  )
  add(gaff.geom, gaff.mat, 0x4b5d70)
  // Ensign stripes (fluttering cleanly aft of gaff tip)
  const fx = aftMastX - 0.84
  const fy = 5.62
  const fz = 2.02
  for (let s = 0; s < 5; s++) {
    add(
      new T.BoxGeometry(0.48, 0.045, 0.012),
      mat4TRS(fx, fy + (2 - s) * 0.046, fz),
      s % 2 === 0 ? 0xc23438 : 0xf2f4f7,
    )
  }
  // Navy blue canton
  add(
    new T.BoxGeometry(0.2, 0.135, 0.016),
    mat4TRS(fx + 0.14, fy + 0.048, fz),
    0x1c3664,
  )

  // 7. Four Twin 5-inch/38 DP Turrets (2 superfiring fore, 2 superfiring aft of island along starboard!)
  // Pointed outward-starboard so barrels never encroach on flight deck runway!
  addTwin5Inch38Turret(roofBatch, assets, 5.75, 2.52, 2.0, -Math.PI * 0.42)
  addTwin5Inch38Turret(roofBatch, assets, 6.85, 2.34, 2.0, -Math.PI * 0.36)
  addTwin5Inch38Turret(roofBatch, assets, -1.05, 2.52, 2.0, -Math.PI * 0.58)
  addTwin5Inch38Turret(roofBatch, assets, -2.15, 2.34, 2.0, -Math.PI * 0.64)

  // 8. Stowed Essex Aircraft Deck-Edge Crane ("Tilly" / boom crane aft of island, x = -3.45, z = 2.02)
  add(
    new T.CylinderGeometry(0.11, 0.14, 0.46, 10),
    mat4TRS(-3.45, 2.48, 2.04),
    0x455769,
  )
  const craneBoom = makeTubeBetween(
    new T.Vector3(-3.45, 2.66, 2.04),
    new T.Vector3(-4.65, 3.22, 2.08),
    0.045,
    0.025,
    6,
  )
  add(craneBoom.geom, craneBoom.mat, 0x56697c)
  const craneStay = makeTubeBetween(
    new T.Vector3(-3.45, 2.74, 2.04),
    new T.Vector3(-4.58, 3.22, 2.08),
    0.012,
    0.012,
    4,
  )
  add(craneStay.geom, craneStay.mat, 0x2e3740)
}

function addWaspHangarServiceGear(
  rootBatch: MeshBatcher,
  assets: SharedAssets,
): void {
  const floorY = 1.25
  const add = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    rootBatch.add('waspSteelVC', assets.steelVCMat, g, m, { color })
  }

  // 1. Iconic Bright Yellow US Navy Flight-Deck Tractor ("Mule") tucked forward-port (x = 9.6, z = -1.32)
  const muleMat = mat4TRS(9.65, floorY, -1.32, 0, 0.2, 0)
  const addMule = (g: T.BufferGeometry, m: T.Matrix4, color: number) => {
    add(g, muleMat.clone().multiply(m), color)
  }
  addMule(new T.BoxGeometry(0.54, 0.18, 0.28), mat4TRS(0, 0.15, 0), 0xe6b422)
  addMule(new T.BoxGeometry(0.26, 0.14, 0.22), mat4TRS(0.12, 0.26, 0), 0xd4a21c)
  addMule(new T.BoxGeometry(0.15, 0.1, 0.2), mat4TRS(-0.15, 0.27, 0), 0x2c3036)
  for (const [wx, wz] of [
    [-0.17, -0.15],
    [-0.17, 0.15],
    [0.17, -0.15],
    [0.17, 0.15],
  ]) {
    addMule(
      new T.CylinderGeometry(0.072, 0.072, 0.05, 10),
      mat4TRS(wx, 0.072, wz, Math.PI / 2, 0, 0),
      0x1a1d22,
    )
  }

  // 2. USN Bomb & Torpedo Ordnance Skid Carts tucked cleanly along aft/fore walls (outside x in [-5.2, +0.8]!)
  const addBombSkid = (bx: number, bz: number) => {
    add(
      new T.BoxGeometry(0.62, 0.04, 0.26),
      mat4TRS(bx, floorY + 0.08, bz),
      0xe0ae24,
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
        0x48543d,
      )
      add(
        new T.ConeGeometry(0.044, 0.09, 10),
        mat4TRS(bx + 0.22, floorY + 0.145, bz + oz, 0, 0, -Math.PI / 2),
        0xe2b634,
      )
    }
  }
  addBombSkid(-10.8, 1.38)
  addBombSkid(9.7, 1.38)

  // 3. Tool lockers & red fire-fighting foam cylinders against port bulkhead piers (clear of open roller doors!)
  for (const tx of [-11.0, -5.8, 1.2, 6.2, 9.8]) {
    add(
      new T.BoxGeometry(0.32, 0.28, 0.12),
      mat4TRS(tx, floorY + 0.14, -1.64),
      0x526170,
    )
    add(
      new T.CylinderGeometry(0.028, 0.028, 0.18, 8),
      mat4TRS(tx + 0.22, floorY + 0.09, -1.64),
      0xc2302a,
    )
  }
}

export function createWasp(): CarrierModel {
  const assets = getAssets()
  const deck = CARRIER_DECKS.wasp

  const root = new T.Group()
  root.name = 'wasp_root'

  // Match createTaiho()'s exact lift.position convention: top of platform sits at local y = 0!
  const lift = new T.Group()
  lift.name = 'wasp_lift'
  lift.position.set(deck.liftX, deck.deckY, deck.liftZ)

  const roof = new T.Group()
  roof.name = 'wasp_roof'

  const side = new T.Group()
  side.name = 'wasp_side'

  root.add(lift)
  root.add(roof)
  root.add(side)

  const rootBatch = new MeshBatcher()
  const liftBatch = new MeshBatcher()
  const roofBatch = new MeshBatcher()
  const sideBatch = new MeshBatcher()

  // =========================================================================
  // 1. LOWER HULL (y = -0.85 to 1.25, full 31.46 length x in [-15.73, +15.73])
  // =========================================================================
  const fullXStations = [
    -15.73, -15.1, -14.2, -13.0, -11.6, -9.8, -7.6, -5.2, -2.2, 0.8, 3.8, 6.8,
    9.2, 10.6, 12.0, 13.2, 14.2, 14.95, 15.45, 15.73,
  ]
  const lowerYLevels = [-0.85, -0.62, -0.32, -0.06, 0.14, 0.52, 0.92, 1.25]
  const lowerHullG = buildLoftedHullSection(
    fullXStations,
    lowerYLevels,
    [-1, 1],
    waspHullBeamAt,
    waspHullColorAt,
    true,
    { aft: true, fore: true },
  )
  rootBatch.add('waspHull', assets.waspHullSteelMat, lowerHullG)

  // Underwater bilge keels, 4 bronze propellers & twin Essex semi-balanced rudders
  for (const sgn of [-1, 1]) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(11.2, 0.04, 0.22),
      mat4TRS(-0.4, -0.52, sgn * 1.42, sgn * 0.65, 0, 0),
      { color: 0x5c221f },
    )
  }
  for (const [sx, sz] of [
    [-13.5, -0.54],
    [-13.5, 0.54],
    [-14.3, -0.25],
    [-14.3, 0.25],
  ]) {
    const shaft = makeTubeBetween(
      new T.Vector3(sx + 1.5, -0.58, sz * 0.85),
      new T.Vector3(sx, -0.66, sz),
      0.032,
      0.028,
      6,
    )
    rootBatch.add('waspSteelVC', assets.steelVCMat, shaft.geom, shaft.mat, {
      color: 0x3b444d,
    })
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.CylinderGeometry(0.042, 0.035, 0.09, 8),
      mat4TRS(sx, -0.66, sz, 0, 0, Math.PI / 2),
      { color: 0xc2963e },
    )
    for (let b = 0; b < 4; b++) {
      rootBatch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.024, 0.24, 0.068),
        mat4TRS(sx - 0.02, -0.66, sz, (b / 4) * Math.PI * 2, 0.35, 0),
        { color: 0xd4a848 },
      )
    }
  }
  for (const rz of [-0.28, 0.28]) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.46, 0.44, 0.06),
      mat4TRS(-14.95, -0.58, rz),
      { color: 0x5c221f },
    )
  }

  // =========================================================================
  // 2. ICONIC ESSEX OPEN FORECASTLE BOW & STERN OVERHANG (NOT hurricane bow!)
  // =========================================================================
  // Open steel forecastle deck at y = 1.25 (x in [10.6, 15.65])
  const bowStations = [10.6, 11.8, 13.0, 14.2, 15.1, 15.65]
  for (let i = 0; i < bowStations.length - 1; i++) {
    const x0 = bowStations[i]
    const x1 = bowStations[i + 1]
    const b0 = waspHullBeamAt(x0, 1.25) - 0.02
    const b1 = waspHullBeamAt(x1, 1.25) - 0.02
    const slab = buildUVSlab(x0, x1, -b0, b0, 1.25, 0.08, 0, 1, 0, 1, {
      z0End: -b1,
      z1End: b1,
    })
    rootBatch.add('waspSteelVC', assets.steelVCMat, slab, undefined, {
      color: 0x3b4d5e,
    })
  }

  // Anchor chains, capstans & hawsepipes on open forecastle
  for (const sgn of [-1, 1]) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(2.8, 0.04, 0.07),
      mat4TRS(12.9, 1.28, sgn * 0.42, 0, sgn * 0.1, 0),
      { color: 0x262c34 },
    )
    const ax = 14.1
    const az = sgn * (waspHullBeamAt(ax, 0.92) + 0.04)
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.TorusGeometry(0.072, 0.022, 6, 10),
      mat4TRS(ax, 1.04, az, 0, sgn * 0.25, 0),
      { color: 0x242a32 },
    )
  }

  // Signature Essex twin 40mm Quad Bofors AA mounts perched on open bow forecastle under flight deck!
  addQuad40mmMount(rootBatch, assets, 14.35, 1.32, -0.44, Math.PI * 0.12)
  addQuad40mmMount(rootBatch, assets, 14.35, 1.32, 0.44, -Math.PI * 0.12)

  // Angled steel bents supporting the cantilevered forward flight deck overhang
  for (const [px, pz] of [
    [11.6, -1.35],
    [11.6, 1.35],
    [13.0, -1.05],
    [13.0, 1.05],
    [14.2, -0.82],
    [14.2, 0.82],
  ]) {
    const leg = makeTubeBetween(
      new T.Vector3(px - 0.18, 1.25, pz * 0.82),
      new T.Vector3(px + 0.28, 2.2, pz * 1.15),
      0.06,
      0.052,
      7,
    )
    rootBatch.add('waspSteelVC', assets.steelVCMat, leg.geom, leg.mat, {
      color: 0x3f5062,
    })
  }

  // Open stern fantail deck (y = 1.25, x in [-15.73, -11.6]) + stern AA mounts + aft flight deck girders
  const sternStations = [-15.65, -14.4, -13.0, -11.6]
  for (let i = 0; i < sternStations.length - 1; i++) {
    const x0 = sternStations[i]
    const x1 = sternStations[i + 1]
    const b0 = waspHullBeamAt(x0, 1.25) - 0.02
    const b1 = waspHullBeamAt(x1, 1.25) - 0.02
    const slab = buildUVSlab(x0, x1, -b0, b0, 1.25, 0.08, 0, 1, 0, 1, {
      z0End: -b1,
      z1End: b1,
    })
    rootBatch.add('waspSteelVC', assets.steelVCMat, slab, undefined, {
      color: 0x3b4d5e,
    })
  }
  addQuad40mmMount(rootBatch, assets, -14.7, 1.32, -0.58, Math.PI * 0.88)
  addQuad40mmMount(rootBatch, assets, -14.7, 1.32, 0.58, -Math.PI * 0.88)

  for (const [px, pz] of [
    [-14.8, -0.92],
    [-14.8, 0.92],
    [-13.2, -1.3],
    [-13.2, 1.3],
    [-14.0, 0],
  ]) {
    const leg = makeTubeBetween(
      new T.Vector3(px + 0.2, 1.25, pz * 0.8),
      new T.Vector3(px - 0.15, 2.2, pz * 1.08),
      0.062,
      0.052,
      7,
    )
    rootBatch.add('waspSteelVC', assets.steelVCMat, leg.geom, leg.mat, {
      color: 0x3f5062,
    })
  }

  // =========================================================================
  // 3. OPEN-SHUTTER HANGAR SIDES: PORT (root) & STARBOARD (side)
  //    x in [-11.6, +10.6], inner face |z| = 1.72, outer skin |z| = 1.78
  //    Open roller-shutter bays let kids peek into the bright hangar even when closed!
  //    Port elevator portal at x in [-3.55, -0.85] is 100% open floor-to-ceiling!
  // =========================================================================
  const buildOpenShutterSide = (
    batch: MeshBatcher,
    sgn: 1 | -1,
    solidSegments: Array<[number, number]>,
    shutterBays: Array<[number, number]>,
  ) => {
    const zOuter = sgn * 1.78
    const zMid = sgn * 1.75
    const zInner = sgn * 1.72

    // Continuous upper gallery deck fascia beam above openings (y in [1.98, 2.22])
    batch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(22.2, 0.24, 0.08),
      mat4TRS(-0.5, 2.1, zMid),
      { color: 0x425466 },
    )
    // Solid armored pier/curtain wall segments between shutter openings
    for (const [x0, x1] of solidSegments) {
      const len = x1 - x0
      const cx = (x0 + x1) * 0.5
      // Exterior steel plating
      batch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.BoxGeometry(len, 0.74, 0.05),
        mat4TRS(cx, 1.62, zOuter),
        { color: 0x475a6d },
      )
      // Bright interior hangar wall liner
      batch.add(
        'hangarWall',
        assets.hangarWallMat,
        new T.BoxGeometry(len, 0.74, 0.03),
        mat4TRS(cx, 1.62, zInner),
        { color: 0x7b8690 },
      )
    }

    // Authentic Essex rolled-up roller-shutter bays (open view into hangar!)
    for (const [x0, x1] of shutterBays) {
      const len = x1 - x0
      const cx = (x0 + x1) * 0.5
      // Corrugated rolled-up steel shutter drum tucked under upper header
      batch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.CylinderGeometry(0.065, 0.065, len, 10),
        mat4TRS(cx, 1.94, zMid, 0, 0, Math.PI / 2),
        { color: 0x5d6d7d },
      )
      // Low kick-coaming & thin safety guardrail across bottom of open bay
      batch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.BoxGeometry(len, 0.07, 0.05),
        mat4TRS(cx, 1.285, zMid),
        { color: 0x3b4c5d },
      )
      batch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.BoxGeometry(len, 0.022, 0.022),
        mat4TRS(cx, 1.48, zOuter),
        { color: 0x6c7d8e },
      )
    }
  }

  // Port side (sgn = -1, in root): wide-open deck-edge elevator bay at x in [-3.55, -0.85] + 3 open roller-shutter bays!
  buildOpenShutterSide(
    rootBatch,
    -1,
    [
      [-11.6, -10.5],
      [-6.5, -3.55],
      [-0.85, 1.6],
      [5.4, 6.9],
      [9.9, 10.6],
    ],
    [
      [-10.5, -6.5],
      [1.6, 5.4],
      [6.9, 9.9],
    ],
  )

  // Starboard side (sgn = +1, in side so cutaway opens the entire starboard side cleanly!)
  buildOpenShutterSide(
    sideBatch,
    1,
    [
      [-11.6, -10.4],
      [-6.4, -4.6],
      [-0.6, 1.5],
      [5.5, 7.0],
      [9.9, 10.6],
    ],
    [
      [-10.4, -6.4],
      [-4.6, -0.6],
      [1.5, 5.5],
      [7.0, 9.9],
    ],
  )

  // Port Deck-Edge Elevator Portal Threshold Bridge (connects hangar floor z=-1.72 seamlessly to lift z=-1.89 at y=1.25)
  rootBatch.add(
    'waspSteelVC',
    assets.steelVCMat,
    new T.BoxGeometry(2.56, 0.08, 0.18),
    mat4TRS(deck.liftX, 1.21, -1.8),
    { color: 0x455667 },
  )
  // Heavy steel vertical elevator guide tracks flanking the port elevator portal (x = -3.44 and -0.96, z = -1.83)
  // Completely outside elevator X span [-3.38, -1.02] so zero clipping at any height!
  for (const gx of [deck.liftX - 1.24, deck.liftX + 1.24]) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.11, 1.92, 0.1),
      mat4TRS(gx, 1.32, -1.83),
      { color: 0x2e3b48 },
    )
    // Guide rail channel lip
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.05, 1.9, 0.14),
      mat4TRS(gx, 1.32, -1.87),
      { color: 0x5a6b7c },
    )
  }
  // Yellow safety arch frame around port elevator doorway
  rootBatch.add(
    'waspSteelVC',
    assets.steelVCMat,
    new T.BoxGeometry(2.68, 0.07, 0.08),
    mat4TRS(deck.liftX, 2.04, -1.82),
    { color: 0xdca82e },
  )

  // Forward (+10.6) & Aft (-11.6) Hangar Bulkheads (in root)
  for (const bx of [-11.6, 10.6]) {
    rootBatch.add(
      'hangarWall',
      assets.hangarWallMat,
      new T.BoxGeometry(0.12, 0.96, 3.5),
      mat4TRS(bx, 1.73, 0),
      { color: 0x6e7984 },
    )
    const dirIn = bx > 0 ? -1 : 1
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.06, 0.56, 0.72),
      mat4TRS(bx + dirIn * 0.08, 1.54, 0),
      { color: 0x455360 },
    )
  }

  // Interior Hangar Structural Web-Frame Columns (strictly outside port elevator doorway [-3.55, -0.85]!)
  const columnXs = [-11.2, -6.5, -3.65, -0.75, 1.55, 5.45, 9.95]
  for (const cx of columnXs) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.11, 0.95, 0.1),
      mat4TRS(cx, 1.725, -1.68),
      { color: 0x526170 },
    )
    sideBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.11, 0.95, 0.1),
      mat4TRS(cx, 1.725, 1.68),
      { color: 0x526170 },
    )
  }

  // Bright industrial hangar lighting (cool-warm USN hangar lamps + PointLights in root)
  const lampXs = [-9.8, -6.6, -3.6, -0.8, 2.2, 5.4, 8.6]
  for (const lx of lampXs) {
    rootBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.ConeGeometry(0.095, 0.055, 8),
      mat4TRS(lx, 2.09, -1.55),
      { color: 0x354352 },
    )
    rootBatch.add(
      'warmLamp',
      assets.warmLampMat,
      new T.SphereGeometry(0.052, 8, 6),
      mat4TRS(lx, 2.045, -1.55),
      { castShadow: false, receiveShadow: false },
    )
  }
  for (const plx of [-9.4, -2.4, 3.2, 8.4]) {
    const light = new T.PointLight(0xffe1b8, 2.5, 9.5, 1.6)
    light.position.set(plx, 2.04, -0.15)
    root.add(light)
  }

  // =========================================================================
  // 4. HANGAR FLOOR (y = 1.25, UNBROKEN — no centerline pit!)
  // =========================================================================
  const hangarFloorG = buildUVSlab(
    -11.6,
    10.6,
    -1.72,
    1.72,
    1.25,
    0.08,
    -11.6,
    22.2,
    -1.72,
    3.44,
  )
  rootBatch.add('waspHangarFloor', assets.waspHangarFloorMat, hangarFloorG, undefined, {
    castShadow: false,
    receiveShadow: true,
  })

  addWaspHangarServiceGear(rootBatch, assets)

  // =========================================================================
  // 5. PORT DECK-EDGE CANTILEVER ELEVATOR (lift)
  //    Positioned at (liftX = -2.2, y, liftZ = -2.79)
  //    Size: 2.36 (X) x 1.80 (Z) -> z in [-3.69, -1.89], flush with port deck edge z = -1.88!
  //    Top surface at local y = 0.00!
  // =========================================================================
  const liftLen = 2.36
  const liftWid = 1.8
  const liftDeckG = buildUVSlab(
    -liftLen * 0.5,
    liftLen * 0.5,
    -liftWid * 0.5,
    liftWid * 0.5,
    0.0,
    0.075,
    -liftLen * 0.5,
    liftLen,
    -liftWid * 0.5,
    liftWid,
  )
  liftBatch.add('waspLiftDeck', assets.waspLiftDeckMat, liftDeckG, undefined, {
    castShadow: true,
    receiveShadow: true,
  })

  // Cantilevered steel truss underside bracing sloping back toward port hull side (local z = +0.90)
  for (const lx of [-1.12, -0.56, 0, 0.56, 1.12]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.07, 0.1, liftWid - 0.04),
      mat4TRS(lx, -0.095, 0),
      { color: 0x334252 },
    )
    // Diagonal cantilever gusset strut tapering down toward inner hull edge
    const brace = makeTubeBetween(
      new T.Vector3(lx, -0.1, -liftWid * 0.44),
      new T.Vector3(lx, -0.34, liftWid * 0.47),
      0.032,
      0.032,
      6,
    )
    liftBatch.add('liftSteel', assets.steelVCMat, brace.geom, brace.mat, {
      color: 0x2c3947,
    })
  }
  for (const lz of [-0.86, -0.28, 0.28, 0.86]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(liftLen - 0.04, 0.09, 0.065),
      mat4TRS(0, -0.095, lz),
      { color: 0x3c4d5e },
    )
  }
  // Inner vertical sliding carriage frame & roller shoes engaging hull tracks
  liftBatch.add(
    'liftSteel',
    assets.steelVCMat,
    new T.BoxGeometry(liftLen + 0.12, 0.36, 0.07),
    mat4TRS(0, -0.18, liftWid * 0.48),
    { color: 0x283440 },
  )
  // Yellow safety rim accent + outboard safety-net edge trim
  liftBatch.add(
    'liftSteel',
    assets.steelVCMat,
    new T.BoxGeometry(liftLen, 0.036, 0.018),
    mat4TRS(0, -0.02, -liftWid * 0.5),
    { color: 0xe0b234 },
  )
  for (const lx of [-1.17, 1.17]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.018, 0.036, liftWid),
      mat4TRS(lx, -0.02, 0),
      { color: 0xe0b234 },
    )
  }
  // Outboard fold-out safety net stanchions & rail along outer port edge
  for (const lx of [-1.05, -0.35, 0.35, 1.05]) {
    liftBatch.add(
      'liftSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.024, 0.024, 0.18),
      mat4TRS(lx, -0.04, -liftWid * 0.5 - 0.08, 0.25, 0, 0),
      { color: 0x4b5d70 },
    )
  }
  liftBatch.add(
    'liftSteel',
    assets.steelVCMat,
    new T.BoxGeometry(liftLen, 0.02, 0.02),
    mat4TRS(0, -0.02, -liftWid * 0.5 - 0.16),
    { color: 0x586b7e },
  )

  // =========================================================================
  // 6. UNBROKEN WOODEN FLIGHT DECK + ISLAND + CEILING TRUSSES (roof, y = 2.30)
  //    NO hole in the middle of the runway!
  // =========================================================================
  const dUMin = -15.55
  const dUSpan = 31.09
  const dVMin = -1.88
  const dVSpan = 3.76
  const deckPanels: T.BufferGeometry[] = [
    // Main straight unbroken wooden flight deck (x in [-15.55, +11.8])
    buildUVSlab(-15.55, 11.8, -1.88, 1.88, 2.3, 0.1, dUMin, dUSpan, dVMin, dVSpan),
    // Gently tapered Essex bow flight deck (x in [11.8, 15.54], tip half-width 1.34)
    buildUVSlab(11.8, 15.54, -1.88, 1.88, 2.3, 0.1, dUMin, dUSpan, dVMin, dVSpan, {
      z0End: -1.34,
      z1End: 1.34,
    }),
  ]
  for (const dp of deckPanels) {
    roofBatch.add('waspFlightDeck', assets.waspFlightDeckMat, dp, undefined, {
      castShadow: true,
      receiveShadow: true,
    })
  }

  // 8 US Navy Mk 4 Arresting Gear Wires across aft landing zone (low profile y = 2.307)
  const arrestorXs = [-14.4, -13.5, -12.6, -11.7, -10.8, -9.8, -8.8, -7.8]
  for (const ax of arrestorXs) {
    roofBatch.add(
      'waspRoofSteel',
      assets.steelVCMat,
      new T.CylinderGeometry(0.008, 0.008, 3.44, 6),
      mat4TRS(ax, 2.307, 0, Math.PI / 2, 0, 0),
      { color: 0x1c2128, castShadow: false },
    )
    for (const sgn of [-1, 1]) {
      roofBatch.add(
        'waspRoofSteel',
        assets.steelVCMat,
        new T.BoxGeometry(0.1, 0.042, 0.09),
        mat4TRS(ax, 2.314, sgn * 1.81),
        { color: 0x3b4d5f },
      )
    }
  }

  // Deck-edge catwalks & safety netting (SKIPPING port elevator x in [-3.46, -0.94] and starboard island x in [-3.2, +7.6]!)
  // Port catwalk aft of deck-edge elevator
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(11.9, 0.06, 0.22),
    mat4TRS(-9.45, 2.14, -1.99),
    { color: 0x394a5b },
  )
  // Port catwalk fore of deck-edge elevator
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(12.6, 0.06, 0.22),
    mat4TRS(5.4, 2.14, -1.99),
    { color: 0x394a5b },
  )
  // Starboard catwalk aft & fore of island/turret gallery
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(12.1, 0.06, 0.22),
    mat4TRS(-9.35, 2.14, 1.99),
    { color: 0x394a5b },
  )
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(4.1, 0.06, 0.22),
    mat4TRS(9.7, 2.14, 1.99),
    { color: 0x394a5b },
  )

  // Safety-net brackets & life-raft floater baskets along catwalks
  for (let nx = -14.8; nx <= 11.4; nx += 1.65) {
    if (nx < -3.65 || nx > -0.75) {
      roofBatch.add(
        'waspRoofSteel',
        assets.steelVCMat,
        new T.BoxGeometry(0.03, 0.03, 0.22),
        mat4TRS(nx, 2.16, -2.02, 0.22, 0, 0),
        { color: 0x4b5d70 },
      )
    }
    if (nx < -3.3 || nx > 7.7) {
      roofBatch.add(
        'waspRoofSteel',
        assets.steelVCMat,
        new T.BoxGeometry(0.03, 0.03, 0.22),
        mat4TRS(nx, 2.16, 2.02, -0.22, 0, 0),
        { color: 0x4b5d70 },
      )
    }
  }
  // Safety-net rails
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(11.7, 0.022, 0.022),
    mat4TRS(-9.45, 2.19, -2.12),
    { color: 0x526578 },
  )
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(12.4, 0.022, 0.022),
    mat4TRS(5.4, 2.19, -2.12),
    { color: 0x526578 },
  )
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(11.9, 0.022, 0.022),
    mat4TRS(-9.35, 2.19, 2.12),
    { color: 0x526578 },
  )
  roofBatch.add(
    'waspRoofSteel',
    assets.steelVCMat,
    new T.BoxGeometry(4.0, 0.022, 0.022),
    mat4TRS(9.7, 2.19, 2.12),
    { color: 0x526578 },
  )

  // Stowed US Navy floater-net life rafts along port & starboard deck edges
  for (const [rx, sgn] of [
    [-10.8, -1],
    [-6.0, -1],
    [3.8, -1],
    [8.2, -1],
    [-10.6, 1],
    [-6.2, 1],
    [9.4, 1],
  ] as const) {
    roofBatch.add(
      'waspRoofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.46, 0.14, 0.09),
      mat4TRS(rx, 2.18, sgn * 2.1),
      { color: 0x627486 },
    )
  }

  // Hangar Ceiling Girders & Lights under Flight Deck (in roof so hiding roof reveals bright hangar!)
  for (const gx of [-10.8, -8.4, -6.0, -3.6, -1.0, 1.5, 4.0, 6.4, 8.8, 10.2]) {
    roofBatch.add(
      'waspRoofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(0.13, 0.1, 3.42),
      mat4TRS(gx, 2.145, 0),
      { color: 0x455667 },
    )
  }
  for (const sgn of [-1, 1]) {
    roofBatch.add(
      'waspRoofSteel',
      assets.steelVCMat,
      new T.BoxGeometry(21.8, 0.07, 0.1),
      mat4TRS(-0.5, 2.13, sgn * 1.18),
      { color: 0x526374 },
    )
  }
  for (const cx of [-9.6, -7.2, -4.8, -2.2, 0.4, 2.8, 5.2, 7.6, 9.6]) {
    roofBatch.add(
      'roofLamp',
      assets.warmLampMat,
      new T.BoxGeometry(0.3, 0.025, 0.08),
      mat4TRS(cx, 2.115, 0),
      { castShadow: false, receiveShadow: false },
    )
  }

  // Build iconic Essex starboard island + 4 twin 5"/38 turrets + deck crane inside roof!
  buildWaspIsland(roofBatch, assets)

  // =========================================================================
  // 7. SIDE SPONSONS WITH 40mm BOFORS QUAD AA MOUNTS & SHIP'S BOATS
  //    Port sponsons (root) strictly skip the deck-edge elevator zone x in [-4.2, -0.2]!
  //    Starboard sponsons (side) hide cleanly in cutaway!
  // =========================================================================
  // Port side 40mm quad sponsons (root)
  addQuad40mmMount(rootBatch, assets, 10.2, 1.9, -2.06, Math.PI * 0.48)
  addQuad40mmMount(rootBatch, assets, 5.8, 1.92, -2.1, Math.PI * 0.5)
  addQuad40mmMount(rootBatch, assets, 1.6, 1.92, -2.1, Math.PI * 0.5)
  addQuad40mmMount(rootBatch, assets, -5.8, 1.92, -2.1, Math.PI * 0.5)
  addQuad40mmMount(rootBatch, assets, -10.8, 1.9, -2.06, Math.PI * 0.54)

  // Starboard side 40mm quad sponsons (side, hidden cleanly in cutaway!)
  addQuad40mmMount(sideBatch, assets, 10.0, 1.9, 2.06, -Math.PI * 0.48)
  addQuad40mmMount(sideBatch, assets, -5.8, 1.92, 2.1, -Math.PI * 0.5)
  addQuad40mmMount(sideBatch, assets, -10.8, 1.9, 2.06, -Math.PI * 0.54)

  // Stowed USN motor whaleboats in recessed aft-hull boat pockets
  for (const [bx, sgn, targetBatch] of [
    [-8.2, -1, rootBatch],
    [-8.2, 1, sideBatch],
  ] as const) {
    const bz = sgn * 1.92
    targetBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(1.38, 0.06, 0.28),
      mat4TRS(bx, 1.4, bz),
      { color: 0x3b4c5e },
    )
    targetBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(1.12, 0.16, 0.23),
      mat4TRS(bx, 1.51, bz),
      { color: 0x5c6f82 },
    )
    targetBatch.add(
      'waspSteelVC',
      assets.steelVCMat,
      new T.BoxGeometry(0.42, 0.1, 0.17),
      mat4TRS(bx + 0.06, 1.63, bz),
      { color: 0xe2e6ea },
    )
  }

  // =========================================================================
  // 8. PARKED FOLDED USN WARPLANES IN HANGAR (root, floor y = 1.25)
  //    Strictly clear of port elevator transit bay (x in [-5.2, +0.8]) & walls!
  // =========================================================================
  const parkedSpecs: Array<{
    kind: WarplaneKind
    x: number
    z: number
    rotY: number
  }> = [
    { kind: 'torpedo', x: 2.6, z: -1.26, rotY: 0 },
    { kind: 'dive', x: 5.8, z: -1.26, rotY: 0 },
    { kind: 'torpedo', x: 8.6, z: -1.26, rotY: 0 },
    { kind: 'dive', x: 3.4, z: 1.26, rotY: 0 },
    { kind: 'torpedo', x: -7.6, z: 1.26, rotY: 0 },
  ]

  for (const spec of parkedSpecs) {
    const plane = createWarplane(spec.kind, 'usn')
    plane.fold(1)
    plane.gear(true)
    plane.root.position.set(spec.x, 1.25, spec.z)
    plane.root.rotation.y = spec.rotY
    root.add(plane.root)

    for (const cz of [-0.25, 0.25]) {
      rootBatch.add(
        'waspSteelVC',
        assets.steelVCMat,
        new T.BoxGeometry(0.045, 0.032, 0.06),
        mat4TRS(spec.x + 0.27, 1.266, spec.z + cz),
        { color: 0xe6b62c },
      )
    }
  }

  rootBatch.flush(root)
  liftBatch.flush(lift)
  roofBatch.flush(roof)
  sideBatch.flush(side)

  return { root, lift, roof, side }
}

// ---------------------------------------------------------------------------
// Shinano (1944) — Yamato-Class Hull Completed as an Armored Support Carrier
// Length: 266.0m -> 31.48 scene units (x in [-15.74, +15.74])
// Hull beam 36.3m -> beamWater 2.15, ~40m flight deck -> halfB 2.30
// ---------------------------------------------------------------------------

const SHINANO_HALF_L = 15.74
const SHINANO_DECK_AFT = -15.6
const SHINANO_DECK_FORE = 15.74
const SHINANO_DECK_TAPER = 11.8
const SHINANO_DECK_TIP_HALF_B = 1.5
const SHINANO_DECK_HALF_B = 2.3
const SHINANO_HANGAR_AFT = -12.2
const SHINANO_HANGAR_FORE = 10.6
const SHINANO_HANGAR_HALF_B = 2.2
const SHINANO_FLOOR_HALF_B = 2.13
// Elevator well cutout (platform is 2.30 x 2.05, so there is a 0.01 gap all round)
const SHINANO_WELL_HALF_X = 1.16
const SHINANO_WELL_HALF_Z = 1.035

// Upper and lower hull lofts share these stations so their seam stays watertight
const SHINANO_STERN_STATIONS = [
  -15.74, -15.3, -14.7, -14.3, -13.6, -12.9, -12.2,
]
const SHINANO_BOW_STATIONS = [
  10.6, 11.2, 11.8, 12.6, 13.4, 14.0, 14.5, 15.0, 15.4, 15.74,
]
// Aft of here the keel is cut away to leave the main rudder hanging free
const SHINANO_CUTUP_INDEX = 3

interface ShinanoAssets {
  flightDeckMat: T.MeshStandardMaterial
  hangarFloorMat: T.MeshStandardMaterial
}

let cachedShinanoAssets: ShinanoAssets | null = null

function buildShinanoFlightDeckTextures(): {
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

  const deck = CARRIER_DECKS.shinano
  const rand = mulberry32(19441119)
  const { ctx } = albedo
  const rctx = rough.ctx
  const bctx = bump.ctx

  // Canvas y = 0 is port and y = H is starboard (same convention as Taiho & Wasp)
  const spanX = SHINANO_DECK_FORE - SHINANO_DECK_AFT
  const toU = (wx: number) => ((wx - SHINANO_DECK_AFT) / spanX) * W
  const toV = (wz: number) =>
    ((wz + SHINANO_DECK_HALF_B) / (SHINANO_DECK_HALF_B * 2)) * H

  // Dark matte base: armor plate under a gritty, concrete-like shock-absorbing coat
  ctx.fillStyle = '#34383b'
  ctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#d0d0d0'
  rctx.fillRect(0, 0, W, H)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, W, H)

  // Large poured slabs — much bigger panels than Taiho's steel mosaic
  const cols = 26
  const rows = 8
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const d = Math.floor((rand() - 0.5) * 13)
      ctx.fillStyle = `rgb(${54 + d},${58 + d},${60 + d})`
      ctx.fillRect(c * pw, r * ph, pw, ph)
      const rv = 206 + Math.floor((rand() - 0.5) * 26)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(c * pw, r * ph, pw, ph)
    }
  }

  // Fine aggregate speckle & soft trowel mottling
  for (let i = 0; i < 5200; i++) {
    const light = rand() > 0.5
    const a = 0.05 + rand() * 0.11
    ctx.fillStyle = light ? `rgba(168,172,170,${a})` : `rgba(12,14,16,${a})`
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2)
  }
  for (let i = 0; i < 1500; i++) {
    const v = rand() > 0.5 ? 160 : 92
    bctx.fillStyle = `rgba(${v},${v},${v},0.4)`
    bctx.fillRect(rand() * W, rand() * H, 1.5, 1.5)
  }
  for (let i = 0; i < 70; i++) {
    const cx = rand() * W
    const cy = rand() * H
    const rad = 26 + rand() * 80
    const light = rand() > 0.5
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad)
    g.addColorStop(0, light ? 'rgba(128,132,130,0.09)' : 'rgba(14,16,18,0.14)')
    g.addColorStop(1, 'rgba(60,64,66,0)')
    ctx.fillStyle = g
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  // Slab seams & heavier armor joints
  const seam = (x: number, y: number, w: number, h: number, a: number) => {
    ctx.fillStyle = `rgba(16,18,20,${a})`
    ctx.fillRect(x, y, w, h)
    bctx.fillStyle = `rgba(48,48,48,${a})`
    bctx.fillRect(x, y, w, h)
  }
  for (let c = 1; c < cols; c++) seam(c * pw - 0.8, 0, 1.6, H, 0.55)
  for (let r = 1; r < rows; r++) seam(0, r * ph - 0.8, W, 1.6, 0.5)
  for (const jx of [-12.9, -8.9, -3.4, 1.2, 5.2, 9.9, 12.6]) {
    seam(toU(jx) - 2.5, 0, 5, H, 0.8)
  }

  // Tire scuffs through the landing zone & oil stains forward
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = `rgba(10,11,13,${0.12 + rand() * 0.2})`
    ctx.fillRect(
      toU(-14.5 + rand() * 8.8),
      toV((rand() - 0.5) * 1.3),
      30 + rand() * 130,
      2 + rand() * 4,
    )
  }
  for (let i = 0; i < 22; i++) {
    const cx = toU(-3 + rand() * 14)
    const cy = toV((rand() - 0.5) * 1.8)
    const rad = 14 + rand() * 34
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad)
    g.addColorStop(0, 'rgba(15,14,12,0.3)')
    g.addColorStop(1, 'rgba(15,14,12,0)')
    ctx.fillStyle = g
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  // --- Painted operational markings ---
  const paintWhite = 'rgba(226,228,220,0.86)'
  const paintRed = 'rgba(168,52,42,0.9)'
  const paintWarn = 'rgba(222,176,58,0.9)'
  const paintDark = 'rgba(24,26,28,0.92)'

  // Solid inner runway edge lines plus the taper toward the bow
  const edgeZ = 1.72
  ctx.fillStyle = paintWhite
  ctx.strokeStyle = paintWhite
  ctx.lineWidth = 6
  for (const sgn of [-1, 1]) {
    ctx.fillRect(
      toU(-14.6),
      toV(sgn * edgeZ) - 3,
      toU(SHINANO_DECK_TAPER) - toU(-14.6),
      6,
    )
    ctx.beginPath()
    ctx.moveTo(toU(SHINANO_DECK_TAPER), toV(sgn * edgeZ))
    ctx.lineTo(toU(15.4), toV(sgn * 1.12))
    ctx.stroke()
  }

  // Dashed centerline along z = 0
  ctx.fillStyle = paintWhite
  for (let wx = -14.3; wx < 15.1; wx += 1.3) {
    const x1 = Math.min(wx + 0.78, 15.2)
    ctx.fillRect(toU(wx), toV(0) - 4.5, toU(x1) - toU(wx), 9)
  }

  // Red & white landing stripes across the stern round-down
  const stripes = 16
  const sx0 = toU(-15.5)
  const sx1 = toU(-14.72)
  for (let i = 0; i < stripes; i++) {
    const z0 = -2.08 + (4.16 * i) / stripes
    const z1 = -2.08 + (4.16 * (i + 1)) / stripes
    ctx.fillStyle = i % 2 === 0 ? paintRed : paintWhite
    ctx.fillRect(sx0, toV(z0), sx1 - sx0, toV(z1) - toV(z0))
  }

  // Transverse spotting lines
  ctx.fillStyle = 'rgba(216,218,210,0.42)'
  for (const lx of [-13.3, -10.4, -8.1, -2.4, 3.4, 10.6, 13.4]) {
    ctx.fillRect(toU(lx) - 2, toV(-1.62), 4, toV(1.62) - toV(-1.62))
  }

  // Elevator outlines: working aft lift & flush closed forward lift
  const elevatorBorder = (cx: number, hx: number, hz: number, lid: boolean) => {
    const x0 = toU(cx - hx)
    const x1 = toU(cx + hx)
    const y0 = toV(-hz)
    const y1 = toV(hz)
    if (lid) {
      ctx.fillStyle = 'rgba(44,48,51,0.9)'
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.fillStyle = paintWhite
      ctx.fillRect(x0, toV(0) - 4.5, x1 - x0, 9)
      ctx.strokeStyle = paintDark
      ctx.lineWidth = 3
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    }
    const bw = 9
    ctx.strokeStyle = paintWarn
    ctx.lineWidth = bw
    ctx.strokeRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12)
    ctx.strokeStyle = paintDark
    ctx.lineWidth = 5
    for (let hxPx = x0 - 6; hxPx < x1 + 2; hxPx += 18) {
      ctx.beginPath()
      ctx.moveTo(hxPx, y0 - 10)
      ctx.lineTo(hxPx + 8, y0 - 2)
      ctx.moveTo(hxPx, y1 + 2)
      ctx.lineTo(hxPx + 8, y1 + 10)
      ctx.stroke()
    }
  }
  elevatorBorder(deck.liftX, 1.15, 1.025, false)
  elevatorBorder(7.7, 1.22, 1.14, true)

  // Paint wear
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(54,58,60,${0.12 + rand() * 0.26})`
    ctx.fillRect(rand() * W, rand() * H, 3 + rand() * 14, 1.5 + rand() * 3)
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

function buildShinanoHangarFloorTexture(): T.CanvasTexture | null {
  const W = 1024
  const H = 256
  const albedo = createCanvas(W, H)
  if (!albedo) return null

  const deck = CARRIER_DECKS.shinano
  const rand = mulberry32(19441108)
  const { ctx } = albedo
  const spanX = SHINANO_HANGAR_FORE - SHINANO_HANGAR_AFT
  const toU = (wx: number) => ((wx - SHINANO_HANGAR_AFT) / spanX) * W
  const toV = (wz: number) =>
    ((wz + SHINANO_FLOOR_HALF_B) / (SHINANO_FLOOR_HALF_B * 2)) * H

  const cols = 30
  const rows = 10
  const pw = W / cols
  const ph = H / rows
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const d = Math.floor((rand() - 0.5) * 13)
      ctx.fillStyle = `rgb(${72 + d},${76 + d},${79 + d})`
      ctx.fillRect(c * pw, r * ph, pw + 1, ph + 1)
    }
  }
  ctx.fillStyle = 'rgba(22,25,28,0.42)'
  for (let c = 1; c < cols; c++) ctx.fillRect(c * pw, 0, 1, H)
  for (let r = 1; r < rows; r++) ctx.fillRect(0, r * ph, W, 1)

  // Oil stains
  for (let i = 0; i < 30; i++) {
    const cx = rand() * W
    const cy = rand() * H
    const rad = 9 + rand() * 22
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad)
    g.addColorStop(0, 'rgba(20,18,15,0.3)')
    g.addColorStop(1, 'rgba(20,18,15,0)')
    ctx.fillStyle = g
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  // Transit aisle, dashed tow line & parking stalls
  ctx.fillStyle = 'rgba(222,180,68,0.84)'
  for (const lz of [-1.08, 1.08]) ctx.fillRect(0, toV(lz) - 2, W, 4)
  for (let wx = -11.8; wx < 10.2; wx += 1.1) {
    ctx.fillRect(toU(wx), toV(0) - 2.5, toU(wx + 0.55) - toU(wx), 5)
  }
  ctx.fillStyle = 'rgba(220,222,216,0.55)'
  for (const bx of [-0.75, 1.55, 3.85, 6.15, 8.45]) {
    ctx.fillRect(toU(bx) - 1.5, 3, 3, toV(-1.1) - 3)
    ctx.fillRect(toU(bx) - 1.5, toV(1.1), 3, H - toV(1.1) - 3)
  }

  // Green maintenance bay forward of the lift, where the second plane is serviced
  ctx.strokeStyle = 'rgba(96,196,150,0.8)'
  ctx.lineWidth = 4
  ctx.strokeRect(
    toU(deck.hangarWaitX - 0.95),
    toV(-0.86),
    toU(deck.hangarWaitX + 0.95) - toU(deck.hangarWaitX - 0.95),
    toV(0.86) - toV(-0.86),
  )

  // Hazard border around the elevator pit
  ctx.strokeStyle = 'rgba(226,178,58,0.92)'
  ctx.lineWidth = 6
  ctx.strokeRect(
    toU(deck.liftX - SHINANO_WELL_HALF_X) - 4,
    toV(-SHINANO_WELL_HALF_Z) - 4,
    toU(deck.liftX + SHINANO_WELL_HALF_X) -
      toU(deck.liftX - SHINANO_WELL_HALF_X) +
      8,
    toV(SHINANO_WELL_HALF_Z) - toV(-SHINANO_WELL_HALF_Z) + 8,
  )

  const map = new T.CanvasTexture(albedo.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Built on first use so players who never open Shinano pay nothing for these canvases.
function getShinanoAssets(): ShinanoAssets {
  if (cachedShinanoAssets) return cachedShinanoAssets
  const deckTex = buildShinanoFlightDeckTextures()
  cachedShinanoAssets = {
    flightDeckMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: deckTex.map,
        roughnessMap: deckTex.roughnessMap,
        bumpMap: deckTex.bumpMap,
        bumpScale: 0.014,
        roughness: 0.94,
        metalness: 0.1,
      }),
      'shinano-flight-deck',
    ),
    hangarFloorMat: tagSharedMaterial(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        map: buildShinanoHangarFloorTexture(),
        roughness: 0.74,
        metalness: 0.28,
      }),
      'shinano-hangar-floor',
    ),
  }
  return cachedShinanoAssets
}

function shinanoWaterlineHalfBeam(x: number): number {
  const u = Math.min(1, Math.abs(x) / SHINANO_HALF_L)
  // Long full-width midbody, fine Yamato bow entry, broad heavy stern
  return x >= 0
    ? 1.98 * Math.pow(1 - Math.pow(u, 2.75), 0.82)
    : 1.98 * Math.pow(1 - Math.pow(u, 2.9), 0.6)
}

function shinanoHangarHalfBeam(x: number): number {
  if (x > SHINANO_HANGAR_FORE) {
    const t = smoothstep(SHINANO_HANGAR_FORE, SHINANO_HALF_L, x)
    return SHINANO_HANGAR_HALF_B * (1 - t) + 0.05 * t
  }
  if (x < SHINANO_HANGAR_AFT) {
    const t = smoothstep(-SHINANO_HANGAR_AFT, SHINANO_HALF_L, -x)
    return SHINANO_HANGAR_HALF_B * (1 - t) + 0.62 * t
  }
  return SHINANO_HANGAR_HALF_B
}

// Linear taper, so the hull top always sits just inside the straight-edged deck slab
function shinanoDeckHalfBeam(x: number): number {
  const t = Math.max(
    0,
    (x - SHINANO_DECK_TAPER) / (SHINANO_DECK_FORE - SHINANO_DECK_TAPER),
  )
  return (
    SHINANO_DECK_HALF_B + (SHINANO_DECK_TIP_HALF_B - SHINANO_DECK_HALF_B) * t
  )
}

function shinanoHullBeamAt(x: number, y: number): number {
  const wl = shinanoWaterlineHalfBeam(x)
  const hg = shinanoHangarHalfBeam(x)

  // Yamato anti-torpedo bulge: swells under water and breaks the surface as a low shoulder
  let bulge = 0
  if (y > -0.72 && y < 0.22) {
    const along = smoothstep(-12.6, -8.6, x) * (1 - smoothstep(7.4, 12, x))
    bulge = 0.3 * along * Math.sin(((y + 0.72) / 0.94) * Math.PI)
  }

  if (y <= 0) {
    const f = Math.max(0, Math.min(1, (y + 0.85) / 0.85))
    let b = wl * (0.3 + 0.7 * Math.pow(f, 0.22))
    // Stern tucks into a narrow skeg so the screws & rudders hang in clear water
    if (x < -11) {
      const tuck = smoothstep(11, 13.6, -x) * smoothstep(0.1, 0.46, -y)
      b *= 1 - 0.9 * tuck
    }
    // Large Yamato bulbous forefoot
    if (x > 13.6 && y < -0.1) {
      b +=
        0.24 *
        Math.sin(Math.min(1, (x - 13.6) / 2.14) * Math.PI) *
        smoothstep(0.1, 0.4, -y)
    }
    return Math.max(0.02, b + bulge)
  }
  if (y <= 1.25) {
    const t = smoothstep(0, 1.25, y)
    return wl * (1 - t) + hg * t + bulge
  }
  if (x >= SHINANO_HANGAR_AFT && x <= SHINANO_HANGAR_FORE) return hg
  // Hurricane bow flare & stern gallery swelling out to meet the flight deck
  const t = smoothstep(1.25, 2.22, y)
  return hg * (1 - t) + (shinanoDeckHalfBeam(x) - 0.05) * t
}

function shinanoHullColorAt(x: number, y: number): T.Color {
  if (y < -0.03) return new T.Color(0x5e2723)
  if (y <= 0.15) return new T.Color(0x191d21)
  // Heavier, slightly greener grey than Taiho
  const shade = 0.95 + 0.05 * Math.sin(x * 0.31)
  return new T.Color(0x485256).multiplyScalar(shade)
}

type ShinanoPut = (
  g: T.BufferGeometry,
  m: T.Matrix4,
  color: number,
  castShadow?: boolean,
) => void

function shinanoPutter(batch: MeshBatcher, base?: T.Matrix4): ShinanoPut {
  const steel = getAssets().steelVCMat
  return (g, m, color, castShadow = true) =>
    batch.add('shinanoSteel', steel, g, base ? base.clone().multiply(m) : m, {
      color,
      castShadow,
    })
}

/** Twin 12.7cm/40 Type 89 high-angle mount on a heavy bracketed sponson. */
function addShinanoTwin127Mount(
  batch: MeshBatcher,
  x: number,
  sgn: 1 | -1,
): void {
  const z = sgn * 2.64
  const world = shinanoPutter(batch)
  // Slab sponson tied back to the hull with diagonal gussets
  world(
    new T.BoxGeometry(0.96, 0.1, 0.62),
    mat4TRS(x, 1.84, sgn * 2.46),
    0x384144,
  )
  for (const gx of [-0.36, 0, 0.36]) {
    const g = makeTubeBetween(
      new T.Vector3(x + gx, 1.42, sgn * 2.18),
      new T.Vector3(x + gx, 1.82, sgn * 2.74),
      0.036,
      0.036,
      6,
    )
    world(g.geom, g.mat, 0x32393c)
  }

  const put = shinanoPutter(
    batch,
    mat4TRS(x, 1.89, z, 0, -sgn * Math.PI * 0.5, 0),
  )
  put(new T.CylinderGeometry(0.4, 0.36, 0.08, 14), mat4TRS(0, 0, 0), 0x3b4447)
  put(
    new T.CylinderGeometry(0.4, 0.4, 0.15, 14, 1, true),
    mat4TRS(0, 0.1, 0),
    0x48524f,
  )
  put(
    new T.CylinderGeometry(0.17, 0.21, 0.16, 12),
    mat4TRS(0, 0.1, 0),
    0x353d40,
  )
  // Open-backed gun shield
  put(
    new T.BoxGeometry(0.06, 0.3, 0.46),
    mat4TRS(0.15, 0.27, 0, 0, 0, 0.16),
    0x4c5659,
  )
  for (const s of [-1, 1]) {
    put(
      new T.BoxGeometry(0.28, 0.27, 0.03),
      mat4TRS(0, 0.26, s * 0.22),
      0x465053,
    )
  }
  for (const bz of [-0.085, 0.085]) {
    put(
      new T.BoxGeometry(0.26, 0.12, 0.1),
      mat4TRS(0, 0.25, bz, 0, 0, 0.42),
      0x343b3e,
    )
    put(
      new T.CylinderGeometry(0.018, 0.028, 0.56, 8),
      mat4TRS(0.33, 0.4, bz, 0, 0, -Math.PI * 0.36),
      0x23282b,
    )
  }
}

/** 28-barrel 12cm anti-aircraft rocket launcher box. */
function addShinanoRocketLauncher(
  batch: MeshBatcher,
  x: number,
  sgn: 1 | -1,
): void {
  const put = shinanoPutter(
    batch,
    mat4TRS(x, 1.9, sgn * 2.5, 0, -sgn * Math.PI * 0.5, 0),
  )
  put(
    new T.CylinderGeometry(0.21, 0.17, 0.08, 10),
    mat4TRS(0, -0.02, 0),
    0x3a4346,
  )
  put(
    new T.CylinderGeometry(0.06, 0.08, 0.14, 8),
    mat4TRS(0, 0.08, 0),
    0x30373a,
  )
  const tilt = mat4TRS(0, 0.22, 0, 0, 0, 0.85)
  put(new T.BoxGeometry(0.24, 0.15, 0.28), tilt, 0x4a5457)
  for (const by of [-0.045, 0, 0.045]) {
    for (const bz of [-0.1, -0.05, 0, 0.05, 0.1]) {
      put(
        new T.BoxGeometry(0.01, 0.028, 0.032),
        tilt.clone().multiply(mat4TRS(0.123, by, bz)),
        0x14171a,
        false,
      )
    }
  }
}

function buildShinanoIsland(roofBatch: MeshBatcher): void {
  // Larger, heavier relative of Taiho's island: x in [+1.0, +7.7], inner face at z = +2.02
  const assets = getAssets()
  const put = shinanoPutter(roofBatch)
  const cz = 2.5

  // 1. Overhanging armored sponson with deep gusset brackets
  put(new T.BoxGeometry(7.0, 0.3, 0.98), mat4TRS(4.35, 2.14, 2.66), 0x384144)
  for (let gx = 1.1; gx <= 7.7; gx += 0.82) {
    const strut = makeTubeBetween(
      new T.Vector3(gx, 1.5, 2.2),
      new T.Vector3(gx, 2.04, 3.06),
      0.048,
      0.048,
      6,
    )
    put(strut.geom, strut.mat, 0x32393c)
  }

  // 2. Armored deckhouse with rounded ends
  put(new T.BoxGeometry(5.7, 0.74, 0.94), mat4TRS(4.35, 2.66, cz), 0x465053)
  put(
    new T.CylinderGeometry(0.46, 0.48, 0.74, 14),
    mat4TRS(7.18, 2.66, cz),
    0x465053,
  )
  put(
    new T.CylinderGeometry(0.44, 0.46, 0.74, 14),
    mat4TRS(1.5, 2.66, cz),
    0x465053,
  )
  put(new T.BoxGeometry(5.5, 0.06, 0.2), mat4TRS(4.35, 3.05, 2.08), 0x394245)
  for (const dx of [2.3, 3.7, 5.1, 6.5]) {
    put(new T.BoxGeometry(0.2, 0.42, 0.03), mat4TRS(dx, 2.54, 2.02), 0x2d3437)
  }

  // 3. Stepped bridge tower
  put(new T.BoxGeometry(2.3, 0.62, 0.86), mat4TRS(5.95, 3.34, cz), 0x4b5558)
  put(
    new T.CylinderGeometry(0.42, 0.43, 0.62, 14),
    mat4TRS(7.08, 3.34, cz),
    0x4b5558,
  )
  put(new T.BoxGeometry(2.0, 0.12, 1.16), mat4TRS(6.05, 3.68, cz), 0x40494c)
  put(new T.BoxGeometry(1.8, 0.54, 0.78), mat4TRS(6.05, 3.98, cz), 0x505a5d)
  put(
    new T.CylinderGeometry(0.38, 0.39, 0.54, 14),
    mat4TRS(6.93, 3.98, cz),
    0x505a5d,
  )
  for (const [g, m] of [
    [new T.BoxGeometry(1.62, 0.19, 0.81), mat4TRS(6.02, 4.05, cz)],
    [new T.CylinderGeometry(0.4, 0.4, 0.19, 14), mat4TRS(6.93, 4.05, cz)],
  ] as const) {
    roofBatch.add('shinanoGlass', assets.bridgeGlassMat, g, m)
  }
  put(new T.BoxGeometry(2.1, 0.09, 0.94), mat4TRS(6.12, 4.29, cz), 0x394245)
  put(new T.BoxGeometry(1.4, 0.3, 0.7), mat4TRS(6.1, 4.47, cz), 0x485255)

  // 4. Dual Type 94 high-angle directors: one fore, one aft of the funnel
  const director = (x: number, y: number) => {
    put(
      new T.CylinderGeometry(0.27, 0.31, 0.24, 14),
      mat4TRS(x, y, cz),
      0x424b4e,
    )
    put(
      new T.CylinderGeometry(0.22, 0.24, 0.26, 14),
      mat4TRS(x, y + 0.24, cz),
      0x525c5f,
    )
    put(
      new T.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat4TRS(x, y + 0.37, cz),
      0x525c5f,
    )
    put(
      new T.CylinderGeometry(0.038, 0.038, 0.84, 8),
      mat4TRS(x + 0.04, y + 0.3, cz, Math.PI / 2, 0, 0),
      0x32393c,
    )
  }
  director(6.35, 4.72)
  put(new T.BoxGeometry(0.98, 0.42, 0.78), mat4TRS(1.62, 3.24, cz), 0x465053)
  director(1.62, 3.55)

  // 5. Massive raked armored funnel, canted ~27 degrees outboard and leaning aft
  const funnel = shinanoPutter(
    roofBatch,
    mat4TRS(3.3, 2.86, 2.56, 0.47, 0, 0.1),
  )
  const oval = (rt: number, rb: number, h: number, y: number, color: number) =>
    funnel(
      new T.CylinderGeometry(rt, rb, h, 20),
      mat4TRS(0, y, 0, 0, 0, 0, 1.62, 1, 0.8),
      color,
    )
  oval(0.58, 0.7, 2.3, 1.05, 0x465053)
  for (const fy of [0.5, 1.05, 1.6]) oval(0.645, 0.655, 0.08, fy, 0x363e41)
  oval(0.6, 0.61, 0.34, 2.24, 0x17191b)
  oval(0.5, 0.5, 0.06, 2.42, 0x0c0d0f)
  for (const pz of [-0.22, 0, 0.22]) {
    funnel(
      new T.CylinderGeometry(0.034, 0.04, 2.1, 8),
      mat4TRS(-1.08, 1.04, pz),
      0x30373a,
    )
  }
  // Armored uptake shoulder joining the funnel to the deckhouse
  put(
    new T.BoxGeometry(2.3, 0.4, 0.94),
    mat4TRS(3.3, 3.12, 2.6, 0.2, 0, 0),
    0x414b4e,
  )

  // 6. Searchlight platforms
  for (const [sx, sy] of [
    [4.62, 3.62],
    [2.3, 3.5],
  ]) {
    put(
      new T.CylinderGeometry(0.2, 0.14, 0.08, 10),
      mat4TRS(sx, sy, 2.2),
      0x394245,
    )
    put(
      new T.CylinderGeometry(0.11, 0.11, 0.17, 12),
      mat4TRS(sx, sy + 0.17, 2.2, 0, 0, Math.PI / 2),
      0x2c3336,
    )
  }

  // 7. Tripod lattice mast with yardarms and the ladder-shaped air-search aerial
  const top = new T.Vector3(4.86, 6.0, 2.5)
  const feet = [
    new T.Vector3(5.2, 4.28, 2.5),
    new T.Vector3(4.6, 3.05, 2.2),
    new T.Vector3(4.6, 3.05, 2.84),
  ]
  const tube = (
    a: T.Vector3,
    b: T.Vector3,
    r0: number,
    r1: number,
    c: number,
  ) => {
    const t = makeTubeBetween(a, b, r0, r1, 6)
    put(t.geom, t.mat, c)
  }
  for (const f of feet) tube(f, top, 0.042, 0.018, 0x424b4e)
  // Lattice bracing between the legs
  const rungs = [0.42, 0.56, 0.7, 0.84]
  rungs.forEach((k, i) => {
    const p = feet.map((f) => f.clone().lerp(top, k))
    for (let e = 0; e < 3; e++) {
      tube(p[e], p[(e + 1) % 3], 0.012, 0.012, 0x4a5457)
      if (i > 0) {
        const prev = feet[(e + 1) % 3].clone().lerp(top, rungs[i - 1])
        tube(p[e], prev, 0.009, 0.009, 0x4a5457)
      }
    }
  })
  put(
    new T.CylinderGeometry(0.17, 0.14, 0.1, 10),
    mat4TRS(4.86, 5.96, 2.5),
    0x394245,
  )
  put(
    new T.CylinderGeometry(0.012, 0.02, 1.05, 7),
    mat4TRS(4.86, 6.5, 2.5),
    0x465053,
  )
  for (const [y, len] of [
    [5.62, 1.5],
    [6.34, 0.86],
  ]) {
    put(
      new T.CylinderGeometry(0.01, 0.012, len, 6),
      mat4TRS(4.86, y, 2.5, Math.PI / 2, 0, 0),
      0x424b4e,
    )
  }
  // Type 13 ladder aerial on the mast
  for (const lz of [-0.07, 0.07]) {
    put(
      new T.BoxGeometry(0.014, 0.7, 0.014),
      mat4TRS(4.72, 6.42, 2.5 + lz),
      0x626c6f,
    )
  }
  for (let i = 0; i < 5; i++) {
    put(
      new T.BoxGeometry(0.014, 0.014, 0.34),
      mat4TRS(4.7, 6.14 + i * 0.14, 2.5),
      0x6e787b,
    )
  }
  // Type 21 mattress aerial above the forward bridge
  const rad = shinanoPutter(roofBatch, mat4TRS(5.52, 4.98, cz, 0, -0.3, 0))
  rad(
    new T.CylinderGeometry(0.04, 0.05, 0.42, 8),
    mat4TRS(0, -0.24, 0),
    0x363e41,
  )
  for (const ry of [-0.2, -0.1, 0, 0.1, 0.2]) {
    rad(new T.BoxGeometry(0.018, 0.018, 0.76), mat4TRS(0.02, ry, 0), 0x687275)
  }
  for (const rz of [-0.37, -0.185, 0, 0.185, 0.37]) {
    rad(new T.BoxGeometry(0.018, 0.42, 0.018), mat4TRS(0, 0, rz), 0x5c6669)
  }
}

/** Support-deck stores & maintenance carts, kept clear of the central transit aisle. */
function addShinanoServiceGear(batch: MeshBatcher): void {
  const fy = CARRIER_DECKS.shinano.hangarY
  const put = shinanoPutter(batch)
  const wheels = (x: number, z: number, hx: number, hz: number, r: number) => {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        put(
          new T.CylinderGeometry(r, r, 0.035, 10),
          mat4TRS(x + sx * hx, fy + r, z + sz * hz, Math.PI / 2, 0, 0),
          0x17191b,
        )
      }
    }
  }

  // Yellow towing tractors
  for (const [tx, tz] of [
    [-8.7, -1.62],
    [9.55, 1.5],
  ]) {
    put(
      new T.BoxGeometry(0.62, 0.18, 0.32),
      mat4TRS(tx, fy + 0.16, tz),
      0xc99630,
    )
    put(
      new T.BoxGeometry(0.3, 0.13, 0.26),
      mat4TRS(tx + 0.14, fy + 0.3, tz),
      0xb78427,
    )
    put(
      new T.BoxGeometry(0.1, 0.17, 0.22),
      mat4TRS(tx - 0.2, fy + 0.32, tz),
      0x35302a,
    )
    wheels(tx, tz, 0.2, 0.17, 0.08)
  }

  // Torpedo dollies
  for (const [dx, dz] of [
    [-10.6, -1.66],
    [-3.3, -1.72],
  ]) {
    put(new T.BoxGeometry(0.8, 0.04, 0.24), mat4TRS(dx, fy + 0.1, dz), 0x454e50)
    wheels(dx, dz, 0.28, 0.12, 0.048)
    put(
      new T.CylinderGeometry(0.052, 0.052, 0.62, 12),
      mat4TRS(dx, fy + 0.18, dz, 0, 0, Math.PI / 2),
      0x8a9498,
    )
    put(
      new T.SphereGeometry(0.052, 10, 8),
      mat4TRS(dx + 0.31, fy + 0.18, dz),
      0x2c3235,
    )
  }

  // Bomb carts (starboard side, visible in the cutaway foreground)
  for (const bx of [-10.4, -3.4]) {
    const bz = 1.7
    put(new T.BoxGeometry(0.66, 0.04, 0.3), mat4TRS(bx, fy + 0.1, bz), 0x4a5355)
    wheels(bx, bz, 0.23, 0.14, 0.046)
    for (const oz of [-0.07, 0.07]) {
      put(
        new T.CylinderGeometry(0.05, 0.04, 0.38, 10),
        mat4TRS(bx, fy + 0.17, bz + oz, 0, 0, Math.PI / 2),
        0x3b443e,
      )
      put(
        new T.ConeGeometry(0.05, 0.1, 10),
        mat4TRS(bx + 0.24, fy + 0.17, bz + oz, 0, 0, -Math.PI / 2),
        0xd8a834,
      )
    }
  }

  // Engine overhaul stands: a radial engine with its propeller hub on a trestle
  for (const [ex, ez] of [
    [-8.6, 1.66],
    [-1.6, 1.72],
  ]) {
    put(
      new T.BoxGeometry(0.4, 0.04, 0.36),
      mat4TRS(ex, fy + 0.05, ez),
      0x3b4447,
    )
    for (const s of [-1, 1]) {
      put(
        new T.BoxGeometry(0.04, 0.26, 0.04),
        mat4TRS(ex, fy + 0.17, ez + s * 0.13, s * -0.3, 0, 0),
        0xb58a2e,
      )
    }
    put(
      new T.CylinderGeometry(0.13, 0.13, 0.13, 14),
      mat4TRS(ex, fy + 0.35, ez, 0, 0, Math.PI / 2),
      0x5a6265,
    )
    put(
      new T.CylinderGeometry(0.05, 0.07, 0.12, 10),
      mat4TRS(ex + 0.11, fy + 0.35, ez, 0, 0, Math.PI / 2),
      0x25292b,
    )
  }

  // Spare-parts crates: Shinano's real job was carrying replacements for other carriers
  for (const [cx, cz, h] of [
    [-11.6, -1.72, 0.34],
    [-11.55, 1.7, 0.3],
    [9.9, -1.72, 0.36],
    [9.45, -1.76, 0.24],
  ]) {
    put(new T.BoxGeometry(0.4, h, 0.4), mat4TRS(cx, fy + h / 2, cz), 0x8a6a42)
    for (const s of [-1, 1]) {
      put(
        new T.BoxGeometry(0.03, h + 0.01, 0.42),
        mat4TRS(cx + s * 0.14, fy + h / 2, cz),
        0x6a4f30,
      )
    }
  }

  // Wall cabinets, workbenches & red extinguishers along the port wall
  for (const tx of [-9.55, -7.0, -5.1, -1.9]) {
    put(
      new T.BoxGeometry(0.42, 0.3, 0.16),
      mat4TRS(tx, fy + 0.15, -2.0),
      0x4d5759,
    )
    put(
      new T.CylinderGeometry(0.03, 0.03, 0.19, 8),
      mat4TRS(tx + 0.3, fy + 0.1, -2.0),
      0xae2f28,
    )
  }
  // Fuel & oil drums
  for (const [ox, oz] of [
    [-6.2, 1.78],
    [10.1, 0.98],
  ]) {
    for (let i = 0; i < 4; i++) {
      put(
        new T.CylinderGeometry(0.068, 0.068, 0.23, 10),
        mat4TRS(ox + (i % 2) * 0.16, fy + 0.115, oz + (i >> 1) * 0.16),
        i === 1 ? 0x74452c : 0x3d4b44,
      )
    }
  }
}

export function createShinano(): CarrierModel {
  const assets = getAssets()
  const own = getShinanoAssets()
  const deck = CARRIER_DECKS.shinano

  const root = new T.Group()
  root.name = 'shinano_root'

  // Same lift convention as Taiho & Wasp: platform top sits at local y = 0
  const lift = new T.Group()
  lift.name = 'shinano_lift'
  lift.position.set(deck.liftX, deck.deckY, deck.liftZ)

  const roof = new T.Group()
  roof.name = 'shinano_roof'

  const side = new T.Group()
  side.name = 'shinano_side'

  root.add(lift, roof, side)

  const rootBatch = new MeshBatcher()
  const liftBatch = new MeshBatcher()
  const roofBatch = new MeshBatcher()
  const sideBatch = new MeshBatcher()
  const putRoot = shinanoPutter(rootBatch)
  const putLift = shinanoPutter(liftBatch)
  const putRoof = shinanoPutter(roofBatch)
  const putSide = shinanoPutter(sideBatch)

  const hangarLen = SHINANO_HANGAR_FORE - SHINANO_HANGAR_AFT
  const hangarMid = (SHINANO_HANGAR_FORE + SHINANO_HANGAR_AFT) / 2
  const wellAft = deck.liftX - SHINANO_WELL_HALF_X
  const wellFore = deck.liftX + SHINANO_WELL_HALF_X

  // =========================================================================
  // 1. LOWER YAMATO HULL (y = -0.85 to 1.25) WITH ANTI-TORPEDO BULGE
  // =========================================================================
  const lowerYLevels = [
    -0.85, -0.7, -0.5, -0.28, -0.12, -0.03, 0.06, 0.15, 0.24, 0.5, 0.88, 1.25,
  ]
  const lowerHullSections: Array<[number[], number[], boolean]> = [
    // Raised counter above the rudder
    [
      SHINANO_STERN_STATIONS.slice(0, SHINANO_CUTUP_INDEX + 1),
      lowerYLevels.slice(4),
      false,
    ],
    [
      [
        ...SHINANO_STERN_STATIONS.slice(SHINANO_CUTUP_INDEX),
        -11,
        -9.7,
        -8.4,
        -6,
        -3,
        0,
        3,
        6,
        7.8,
        9.2,
        ...SHINANO_BOW_STATIONS,
      ],
      lowerYLevels,
      true,
    ],
  ]
  for (const [xs, ys, isMain] of lowerHullSections) {
    rootBatch.add(
      'shinanoHull',
      assets.hullSteelMat,
      buildLoftedHullSection(
        xs,
        ys,
        [-1, 1],
        shinanoHullBeamAt,
        shinanoHullColorAt,
        true,
        { aft: true, fore: isMain },
      ),
    )
  }

  // Bilge keels
  for (const sgn of [-1, 1]) {
    putRoot(
      new T.BoxGeometry(12, 0.045, 0.24),
      mat4TRS(-0.6, -0.62, sgn * 1.78, sgn * 0.65, 0, 0),
      0x4f211e,
    )
  }

  // Four bronze screws hanging beside the tucked stern skeg
  for (const [sx, sz] of [
    [-13.3, -0.86],
    [-13.3, 0.86],
    [-14.25, -0.42],
    [-14.25, 0.42],
  ]) {
    const sy = -0.58
    const shaft = makeTubeBetween(
      new T.Vector3(sx + 2.3, -0.5, sz * 0.92),
      new T.Vector3(sx, sy, sz),
      0.042,
      0.036,
      8,
    )
    putRoot(shaft.geom, shaft.mat, 0x3b4245)
    // A-bracket strut
    const strut = makeTubeBetween(
      new T.Vector3(sx + 0.24, sy, sz),
      new T.Vector3(sx + 0.3, -0.14, sz * 0.72),
      0.026,
      0.03,
      6,
    )
    putRoot(strut.geom, strut.mat, 0x5a2723)
    putRoot(
      new T.CylinderGeometry(0.058, 0.044, 0.14, 10),
      mat4TRS(sx, sy, sz, 0, 0, Math.PI / 2),
      0xb98f3b,
    )
    for (let b = 0; b < 3; b++) {
      putRoot(
        new T.BoxGeometry(0.024, 0.4, 0.1),
        mat4TRS(sx - 0.02, sy, sz, (b / 3) * Math.PI, 0.38, 0),
        0xd0a548,
      )
    }
  }
  // Yamato's huge main rudder on the centerline, with the small auxiliary rudder ahead of it
  putRoot(
    new T.BoxGeometry(0.86, 0.66, 0.15),
    mat4TRS(-15.12, -0.5, 0),
    0x6a2d27,
  )
  putRoot(
    new T.CylinderGeometry(0.075, 0.075, 0.66, 10),
    mat4TRS(-14.66, -0.48, 0),
    0x6a2d27,
  )
  putRoot(
    new T.BoxGeometry(0.42, 0.4, 0.2),
    mat4TRS(-13.72, -0.62, 0),
    0x55241f,
  )

  // =========================================================================
  // 2. ENCLOSED HURRICANE BOW FLARE & STERN GALLERY (y = 1.25..2.22)
  // =========================================================================
  const upperYLevels = [1.25, 1.48, 1.72, 1.97, 2.22]
  rootBatch.add(
    'shinanoHull',
    assets.hullSteelMat,
    buildLoftedHullSection(
      SHINANO_BOW_STATIONS,
      upperYLevels,
      [-1, 1],
      shinanoHullBeamAt,
      shinanoHullColorAt,
      false,
      { aft: true, fore: true },
    ),
  )
  // Solid bow deck just under the flight deck: carries the bow AA mounts in the cutaway
  addHullDeckCap(
    rootBatch,
    'shinanoSteel',
    SHINANO_BOW_STATIONS,
    2.17,
    shinanoHullBeamAt,
    0x394245,
  )
  // Bower anchors in the flared bow cheeks
  for (const sgn of [-1, 1] as const) {
    addBowerAnchor(
      rootBatch,
      'shinanoSteel',
      13.3,
      1.53,
      sgn,
      1.25,
      shinanoHullBeamAt,
    )
  }

  // Stern enclosure, mooring deck & flight deck support pillars
  const sternTop = 1.72
  rootBatch.add(
    'shinanoHull',
    assets.hullSteelMat,
    buildLoftedHullSection(
      SHINANO_STERN_STATIONS,
      [1.25, 1.48, sternTop],
      [-1, 1],
      shinanoHullBeamAt,
      shinanoHullColorAt,
      false,
      { aft: true, fore: true },
    ),
  )
  for (let i = 0; i < SHINANO_STERN_STATIONS.length - 1; i++) {
    const x0 = SHINANO_STERN_STATIONS[i]
    const x1 = SHINANO_STERN_STATIONS[i + 1]
    const b0 = shinanoHullBeamAt(x0, sternTop) - 0.01
    const b1 = shinanoHullBeamAt(x1 - 0.001, sternTop) - 0.01
    rootBatch.add(
      'shinanoSteel',
      assets.steelVCMat,
      buildUVSlab(x0, x1, -b0, b0, sternTop, 0.06, 0, 1, 0, 1, {
        z0End: -b1,
        z1End: b1,
      }),
      undefined,
      { color: 0x394245 },
    )
  }
  for (const [px, pz] of [
    [-15.0, -1.05],
    [-15.0, 1.05],
    [-13.9, -1.6],
    [-13.9, 1.6],
    [-14.5, 0],
    [-12.9, -1.85],
    [-12.9, 1.85],
  ]) {
    const pillar = makeTubeBetween(
      new T.Vector3(px + 0.28, sternTop, pz * 0.86),
      new T.Vector3(px, 2.2, pz),
      0.085,
      0.07,
      8,
    )
    putRoot(pillar.geom, pillar.mat, 0x373f42)
  }

  // =========================================================================
  // 3. HANGAR WALLS: PORT (root) & STARBOARD (side)
  // =========================================================================
  const wallStations = [
    SHINANO_HANGAR_AFT,
    -9,
    -5,
    -1,
    3,
    7,
    SHINANO_HANGAR_FORE,
  ]
  const columnXs = [
    -11.9, -9.95, -7.6, -4.6, -0.75, 1.55, 3.85, 6.15, 8.45, 10.35,
  ]
  for (const sgn of [-1, 1] as const) {
    const batch = sgn < 0 ? rootBatch : sideBatch
    const put = sgn < 0 ? putRoot : putSide
    batch.add(
      'shinanoHull',
      assets.hullSteelMat,
      buildLoftedHullSection(
        wallStations,
        upperYLevels,
        [sgn],
        shinanoHullBeamAt,
        shinanoHullColorAt,
        false,
      ),
    )
    batch.add(
      'shinanoHangarWall',
      assets.hangarWallMat,
      new T.BoxGeometry(hangarLen, 0.94, 0.04),
      mat4TRS(hangarMid, 1.73, sgn * 2.14),
      { color: 0x687074 },
    )
    // Exterior steel roller shutters (the real ship could open these to vent the hangar)
    for (const sx of [-6.9, -4.4, -1.9, 0.7, 3.2]) {
      put(
        new T.BoxGeometry(1.7, 0.4, 0.03),
        mat4TRS(sx, 1.58, sgn * 2.205),
        0x2f3639,
      )
      for (let i = 0; i < 6; i++) {
        put(
          new T.BoxGeometry(1.66, 0.022, 0.03),
          mat4TRS(sx, 1.415 + i * 0.066, sgn * 2.225),
          0x495356,
          false,
        )
      }
    }
    // Armor-belt shelf running along the flank above the bulge
    put(
      new T.BoxGeometry(20.6, 0.07, 0.1),
      mat4TRS(-0.9, 1.25, sgn * 2.23),
      0x32393c,
    )
    // Web-frame columns & knee braces
    for (const cx of columnXs) {
      put(
        new T.BoxGeometry(0.13, 0.95, 0.1),
        mat4TRS(cx, 1.725, sgn * 2.08),
        0x4a5457,
      )
      put(
        new T.BoxGeometry(0.11, 0.26, 0.2),
        mat4TRS(cx, 2.05, sgn * 1.98, sgn * -0.55, 0, 0),
        0x424b4e,
      )
    }
  }

  // Forward & aft hangar bulkheads
  for (const bx of [SHINANO_HANGAR_AFT, SHINANO_HANGAR_FORE]) {
    const dirIn = bx > 0 ? -1 : 1
    rootBatch.add(
      'shinanoHangarWall',
      assets.hangarWallMat,
      new T.BoxGeometry(0.12, 0.96, 4.3),
      mat4TRS(bx, 1.73, 0),
      { color: 0x596164 },
    )
    for (const bz of [-1.7, -1.0, -0.5, 0.5, 1.0, 1.7]) {
      putRoot(
        new T.BoxGeometry(0.19, 0.94, 0.06),
        mat4TRS(bx, 1.73, bz),
        0x454e51,
      )
    }
    putRoot(
      new T.BoxGeometry(0.06, 0.6, 0.8),
      mat4TRS(bx + dirIn * 0.08, 1.56, 0),
      0x3a4346,
    )
    for (const vz of [-1.35, 1.35]) {
      putRoot(
        new T.BoxGeometry(0.08, 0.18, 0.5),
        mat4TRS(bx + dirIn * 0.08, 2.02, vz),
        0x363e41,
      )
    }
  }

  // Port wall piping & warm lamps (stay visible in the cutaway)
  for (const [py, r, color] of [
    [1.93, 0.024, 0xa2342d],
    [2.01, 0.019, 0x7c8588],
  ]) {
    putRoot(
      new T.CylinderGeometry(r, r, hangarLen - 0.4, 8),
      mat4TRS(hangarMid, py, -2.02, 0, 0, Math.PI / 2),
      color,
    )
  }
  for (const lx of [-11, -8.8, -6.1, -2.9, 0.4, 2.7, 5, 7.3, 9.4]) {
    putRoot(
      new T.ConeGeometry(0.1, 0.06, 8),
      mat4TRS(lx, 2.09, -1.86),
      0x2d3437,
    )
    rootBatch.add(
      'shinanoLamp',
      assets.warmLampMat,
      new T.SphereGeometry(0.055, 8, 6),
      mat4TRS(lx, 2.045, -1.86),
      { castShadow: false, receiveShadow: false },
    )
  }
  // Same light count as Taiho, a little stronger for the wider hall
  for (const plx of [-10, -3.8, 2.2, 7.8]) {
    const light = new T.PointLight(0xffbd70, 2.7, 9.2, 1.65)
    light.position.set(plx, 2.02, -0.3)
    root.add(light)
  }

  // =========================================================================
  // 4. HANGAR FLOOR WITH RECESSED ELEVATOR PIT (root)
  // =========================================================================
  const floorPanels: Array<[number, number, number, number]> = [
    [SHINANO_HANGAR_AFT, wellAft, -SHINANO_FLOOR_HALF_B, SHINANO_FLOOR_HALF_B],
    [
      wellFore,
      SHINANO_HANGAR_FORE,
      -SHINANO_FLOOR_HALF_B,
      SHINANO_FLOOR_HALF_B,
    ],
    [wellAft, wellFore, -SHINANO_FLOOR_HALF_B, -SHINANO_WELL_HALF_Z],
    [wellAft, wellFore, SHINANO_WELL_HALF_Z, SHINANO_FLOOR_HALF_B],
  ]
  for (const [x0, x1, z0, z1] of floorPanels) {
    rootBatch.add(
      'shinanoHangarFloor',
      own.hangarFloorMat,
      buildUVSlab(
        x0,
        x1,
        z0,
        z1,
        deck.hangarY,
        0.08,
        SHINANO_HANGAR_AFT,
        hangarLen,
        -SHINANO_FLOOR_HALF_B,
        SHINANO_FLOOR_HALF_B * 2,
      ),
      undefined,
      { castShadow: false, receiveShadow: true },
    )
  }
  putRoot(
    new T.BoxGeometry(2.38, 0.06, 2.12),
    mat4TRS(deck.liftX, 1.01, 0),
    0x24292c,
  )
  for (const s of [-1, 1]) {
    putRoot(
      new T.BoxGeometry(0.06, 0.22, 2.12),
      mat4TRS(deck.liftX + s * 1.19, 1.13, 0),
      0x2e3538,
    )
    putRoot(
      new T.BoxGeometry(2.38, 0.22, 0.06),
      mat4TRS(deck.liftX, 1.13, s * 1.065),
      0x2e3538,
    )
    putRoot(
      new T.CylinderGeometry(0.12, 0.15, 0.08, 10),
      mat4TRS(deck.liftX + s * 0.55, 1.06, 0),
      0x5c6467,
    )
  }
  addShinanoServiceGear(rootBatch)

  // =========================================================================
  // 5. ELEVATOR PLATFORM (lift): 2.30 x 2.05, top surface at local y = 0
  // =========================================================================
  const deckUSpan = SHINANO_DECK_FORE - SHINANO_DECK_AFT
  const deckVSpan = SHINANO_DECK_HALF_B * 2
  const deckSlab = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    yTop: number,
    thickness: number,
    taper?: { z0End: number; z1End: number },
  ) =>
    buildUVSlab(
      x0,
      x1,
      z0,
      z1,
      yTop,
      thickness,
      SHINANO_DECK_AFT,
      deckUSpan,
      -SHINANO_DECK_HALF_B,
      deckVSpan,
      taper,
    )

  // World-continuous UVs, then shifted into lift-local space
  const liftDeckG = deckSlab(
    deck.liftX - 1.15,
    deck.liftX + 1.15,
    -1.025,
    1.025,
    0,
    0.08,
  )
  liftDeckG.translate(-deck.liftX, 0, 0)
  liftBatch.add('shinanoLiftDeck', own.flightDeckMat, liftDeckG)
  for (const lx of [-1.11, -0.55, 0, 0.55, 1.11]) {
    putLift(
      new T.BoxGeometry(0.07, 0.09, 2.03),
      mat4TRS(lx, -0.095, 0),
      0x343c3f,
    )
  }
  for (const lz of [-0.99, -0.48, 0, 0.48, 0.99]) {
    putLift(
      new T.BoxGeometry(2.28, 0.09, 0.07),
      mat4TRS(0, -0.095, lz),
      0x3b4447,
    )
  }
  for (const s of [-1, 1]) {
    putLift(
      new T.BoxGeometry(2.29, 0.035, 0.015),
      mat4TRS(0, -0.02, s * 1.022),
      0xcc9f32,
    )
    putLift(
      new T.BoxGeometry(0.015, 0.035, 2.04),
      mat4TRS(s * 1.147, -0.02, 0),
      0xcc9f32,
    )
  }

  // =========================================================================
  // 6. ARMORED FLIGHT DECK, ISLAND & CEILING STRUCTURE (roof, top y = 2.30)
  // =========================================================================
  const dB = SHINANO_DECK_HALF_B
  const deckPanels = [
    deckSlab(SHINANO_DECK_AFT, wellAft, -dB, dB, deck.deckY, 0.12),
    deckSlab(wellFore, SHINANO_DECK_TAPER, -dB, dB, deck.deckY, 0.12),
    deckSlab(SHINANO_DECK_TAPER, SHINANO_DECK_FORE, -dB, dB, deck.deckY, 0.12, {
      z0End: -SHINANO_DECK_TIP_HALF_B,
      z1End: SHINANO_DECK_TIP_HALF_B,
    }),
    deckSlab(wellAft, wellFore, -dB, -SHINANO_WELL_HALF_Z, deck.deckY, 0.12),
    deckSlab(wellAft, wellFore, SHINANO_WELL_HALF_Z, dB, deck.deckY, 0.12),
  ]
  for (const g of deckPanels) {
    roofBatch.add('shinanoFlightDeck', own.flightDeckMat, g)
  }
  // Elevator well collar
  for (const s of [-1, 1]) {
    putRoof(
      new T.BoxGeometry(0.04, 0.11, 2.11),
      mat4TRS(deck.liftX + s * 1.18, 2.235, 0),
      0x24292c,
    )
    putRoof(
      new T.BoxGeometry(2.36, 0.11, 0.04),
      mat4TRS(deck.liftX, 2.235, s * 1.056),
      0x24292c,
    )
  }

  // Arresting wires: a full aft set plus the forward set for landing over the bow
  const wireXs = [
    -14.3, -13.7, -13.1, -12.5, -11.9, -11.1, -10.3, -9.5, -8.7, -7.9, 10.4,
    11.1, 11.7,
  ]
  for (const ax of wireXs) {
    putRoof(
      new T.CylinderGeometry(0.009, 0.009, 4.2, 6),
      mat4TRS(ax, 2.307, 0, Math.PI / 2, 0, 0),
      0x141718,
      false,
    )
    for (const s of [-1, 1]) {
      putRoof(
        new T.BoxGeometry(0.12, 0.05, 0.11),
        mat4TRS(ax, 2.317, s * 2.2),
        0x3b4447,
      )
    }
  }

  // Deck-edge catwalks & safety-net rails (starboard run breaks for the island)
  const catwalks: Array<[number, number, 1 | -1]> = [
    [-14.8, 11.6, -1],
    [-14.8, 0.7, 1],
    [8.0, 11.6, 1],
  ]
  for (const [x0, x1, s] of catwalks) {
    const len = x1 - x0
    const cx = (x0 + x1) / 2
    putRoof(
      new T.BoxGeometry(len, 0.06, 0.24),
      mat4TRS(cx, 2.13, s * 2.41),
      0x353d40,
    )
    putRoof(
      new T.BoxGeometry(len, 0.026, 0.026),
      mat4TRS(cx, 2.24, s * 2.54),
      0x4a5457,
    )
    for (let nx = x0 + 0.2; nx < x1; nx += 1.1) {
      putRoof(
        new T.BoxGeometry(0.026, 0.13, 0.026),
        mat4TRS(nx, 2.18, s * 2.53),
        0x4a5457,
      )
    }
  }

  // Folding radio masts swung outboard for flight operations
  for (const [mx, s] of [
    [6.9, -1],
    [-8.4, -1],
    [12.3, 1],
    [-8.4, 1],
  ]) {
    const edge = shinanoDeckHalfBeam(mx) + 0.12
    const pole = makeTubeBetween(
      new T.Vector3(mx, 2.16, s * edge),
      new T.Vector3(mx, 2.46, s * (edge + 1.5)),
      0.032,
      0.014,
      6,
    )
    putRoof(pole.geom, pole.mat, 0x465053)
    putRoof(
      new T.CylinderGeometry(0.009, 0.009, 0.48, 5),
      mat4TRS(mx, 2.43, s * (edge + 1.35), 0, 0, Math.PI / 2),
      0x525c5f,
    )
  }

  // Port-side landing aid lights
  for (const [lx, red] of [
    [-12.7, true],
    [-11.3, false],
  ] as const) {
    putRoof(
      new T.BoxGeometry(0.26, 0.16, 0.18),
      mat4TRS(lx, 2.27, -2.44),
      0x2d3437,
    )
    roofBatch.add(
      red ? 'shinanoNavRed' : 'shinanoNavGreen',
      red ? assets.navLightRedMat : assets.navLightGreenMat,
      new T.BoxGeometry(0.04, 0.09, 0.1),
      mat4TRS(lx - 0.14, 2.28, -2.44),
      { castShadow: false },
    )
  }

  // Hangar ceiling girders, crane rails, ducts & strip lights (all clear of the lift well)
  for (const gx of columnXs) {
    putRoof(new T.BoxGeometry(0.16, 0.11, 4.2), mat4TRS(gx, 2.125, 0), 0x3b4447)
  }
  for (const s of [-1, 1]) {
    putRoof(
      new T.BoxGeometry(hangarLen - 0.4, 0.08, 0.12),
      mat4TRS(hangarMid, 2.12, s * 1.3),
      0x454e51,
    )
    putRoof(
      new T.BoxGeometry(hangarLen - 0.6, 0.06, 0.18),
      mat4TRS(hangarMid, 2.14, s * 1.72),
      0x646e71,
    )
  }
  for (const cx of [-10.9, -8.7, -3.6, -1.6, 0.4, 2.7, 5, 7.3, 9.4]) {
    roofBatch.add(
      'shinanoRoofLamp',
      assets.warmLampMat,
      new T.BoxGeometry(0.3, 0.025, 0.09),
      mat4TRS(cx, 2.1, 0),
      { castShadow: false, receiveShadow: false },
    )
  }

  buildShinanoIsland(roofBatch)

  // =========================================================================
  // 7. AA BATTERY: 8 TWIN 12.7cm (two per corner), 25mm TUBS & ROCKET LAUNCHERS
  // =========================================================================
  for (const gx of [11.0, 9.5, -9.9, -11.4]) {
    addShinanoTwin127Mount(rootBatch, gx, -1)
    // Starboard mounts on the hangar wall fold away with the cutaway side
    addShinanoTwin127Mount(
      gx > SHINANO_HANGAR_FORE ? rootBatch : sideBatch,
      gx,
      1,
    )
  }

  // Bow & stern tubs
  for (const s of [-1, 1] as const) {
    // Bracketed platforms tie the bow tubs back to the flared plating
    for (const [bx, bz] of [
      [13.1, 2.12],
      [14.5, 1.82],
    ]) {
      const inner = shinanoHullBeamAt(bx, 1.86) - 0.12
      putRoot(
        new T.BoxGeometry(0.34, 0.07, bz - inner),
        mat4TRS(bx, 1.87, (s * (bz + inner)) / 2),
        0x384144,
      )
      for (const gx of [-0.12, 0.12]) {
        const strut = makeTubeBetween(
          new T.Vector3(bx + gx, 1.5, s * (shinanoHullBeamAt(bx, 1.5) - 0.03)),
          new T.Vector3(bx + gx, 1.86, s * (bz + 0.04)),
          0.03,
          0.03,
          6,
        )
        putRoot(strut.geom, strut.mat, 0x32393c)
      }
    }
    addTriple25mmMount(
      rootBatch,
      assets,
      13.1,
      1.95,
      s * 2.12,
      -s * Math.PI * 0.35,
    )
    addTriple25mmMount(
      rootBatch,
      assets,
      14.5,
      1.95,
      s * 1.82,
      -s * Math.PI * 0.2,
    )
    addTriple25mmMount(
      rootBatch,
      assets,
      -13.4,
      1.82,
      s * 2.18,
      -s * Math.PI * 0.6,
    )
    addTriple25mmMount(
      rootBatch,
      assets,
      -15.4,
      1.78,
      s * 0.72,
      -s * Math.PI * 0.9,
    )
  }
  // Broadside tubs with bracket plates
  const tub = (batch: MeshBatcher, x: number, s: 1 | -1) => {
    addTriple25mmMount(batch, assets, x, 1.92, s * 2.52, -s * Math.PI * 0.5)
    shinanoPutter(batch)(
      new T.BoxGeometry(0.06, 0.34, 0.3),
      mat4TRS(x, 1.68, s * 2.32, s * -0.42, 0, 0),
      0x32393c,
    )
  }
  for (const x of [7.9, 5.7, 4.4, 3.1, 0.6, -0.8, -3.2, -5.7, -7.2]) {
    tub(rootBatch, x, -1)
  }
  for (const x of [8.4, 0.3, -0.9, -3.2, -5.7, -7.2]) tub(sideBatch, x, 1)
  for (const x of [1.9, -2.0]) addShinanoRocketLauncher(rootBatch, x, -1)
  for (const x of [-2.05, -4.4]) addShinanoRocketLauncher(sideBatch, x, 1)

  // =========================================================================
  // 8. PARKED FOLDED PLANES (root) — outside the |z| < 1.08 transit aisle
  // =========================================================================
  const parked: Array<[WarplaneKind, number, 1 | -1]> = [
    ['torpedo', 0.4, -1],
    ['dive', 2.7, -1],
    ['torpedo', 5.0, -1],
    ['dive', 7.3, -1],
    ['dive', 2.7, 1],
    ['torpedo', 5.0, 1],
    ['dive', 7.3, 1],
  ]
  for (const [kind, px, s] of parked) {
    const pz = s * 1.58
    const plane = createWarplane(kind)
    plane.fold(1)
    plane.gear(true)
    plane.root.position.set(px, deck.hangarY, pz)
    root.add(plane.root)
    for (const cz of [-0.25, 0.25]) {
      putRoot(
        new T.BoxGeometry(0.045, 0.032, 0.06),
        mat4TRS(px + 0.27, 1.266, pz + cz),
        0xd6a62e,
      )
    }
  }

  rootBatch.flush(root)
  liftBatch.flush(lift)
  roofBatch.flush(roof)
  sideBatch.flush(side)

  return { root, lift, roof, side }
}

export function createCarrier(id: CarrierId): CarrierModel {
  switch (id) {
    case 'wasp':
      return createWasp()
    case 'shinano':
      return createShinano()
    default:
      return createTaiho()
  }
}
