import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  Anchor,
  Crosshair,
  Compass,
  X,
  Square,
  RotateCcw,
  AlertTriangle,
  CloudSun,
  CloudFog,
  CloudRain,
  CloudLightning,
  Target,
} from 'lucide-react'
import {
  DUEL_ISLANDS,
  CAP_RADIUS,
  ESCORT_RADAR_RADIUS,
  FULL_SPEED,
  HARBOR_ANCHOR,
  HARBOR_ZONE,
  RADAR_DURATION,
  RECON_RADIUS,
  SHIP_STATS,
  SMOKE_DURATION,
  SUPPORT_DECK_RADIUS,
  SUPPORT_RELOAD_BOOST,
  TORP_RANGE,
  airstrikePosition,
  arenaLimit,
  clamp,
  firingArc,
  hasReconBonus,
  isCarrierClass,
  isReconSpotted,
  isShotBlockedByTerrain,
  islandContour,
  islandEval,
  mainRange,
  minMainRange,
  radarShareSource,
  secondaryRange,
  shellDuration,
  smokeBetween,
  supportAuraSource,
  torpedoFan,
  weatherParams,
  type AirStrike,
  type Boat,
  type IslandDef,
  type ReconPlane,
  type ShipClass,
  type Smoke,
  type Torpedo,
  type Weather,
  type World,
} from './sim'
import { HULL_PROFILES, SHIP_SPECS } from './ship'
import { CARRIER_DECKS, type CarrierId } from './taiho'
import './chart.css'

const SHIP_META: Record<
  ShipClass,
  { name: string; code: string; speedKn: number }
> = {
  iowa: { name: '아이오와', code: 'BB-61', speedKn: 33 },
  washington: { name: '워싱턴', code: 'BB-56', speedKn: 28 },
  bismarck: { name: '비스마르크', code: '1941', speedKn: 30 },
  tiger: { name: 'HMS 타이거', code: 'C20', speedKn: 31.5 },
  asashio: { name: '아사시오', code: '1937', speedKn: 35 },
  mizuho: { name: '미즈호', code: '1939', speedKn: 22 },
  wasp: { name: '와스프', code: 'CV-18', speedKn: 33 },
  taiho: { name: '다이호', code: '1944', speedKn: 33 },
  shinano: { name: '시나노', code: '1944', speedKn: 27 },
  fuso: { name: '후소', code: '1944', speedKn: 24.5 },
  montana: { name: '몬태나', code: 'BB-67', speedKn: 28 },
}

const fmtKm = (units: number): string => (units * 0.1).toFixed(1)

const WEATHER_LABELS: Record<Weather, string> = {
  clear: '맑음',
  fog: '안개',
  storm: '폭풍우',
  typhoon: '태풍',
}

const ISLAND_NAMES = ['북서 암초도', '동남 항만도'] as const

const MIN_ZOOM = 0.85
const MAX_ZOOM = 3.2
const DRAG_THRESHOLD_PX = 8
const COMPACT_WIDTH = 1040
const COMPACT_HEIGHT = 680

function isCompactViewport(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.innerWidth < COMPACT_WIDTH || window.innerHeight < COMPACT_HEIGHT
  )
}

type Pt = [number, number]

function toHeadingDeg(rad: number): number {
  return ((Math.round((rad * 180) / Math.PI + 90) % 360) + 360) % 360
}

function fmtBearing(deg: number): string {
  return String(((Math.round(deg) % 360) + 360) % 360).padStart(3, '0') + '°'
}

function cardinalKr(deg: number): string {
  const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return dirs[idx]
}

function ptsAttr(pts: Pt[]): string {
  return pts.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ')
}

function scaledIslandRing(isl: IslandDef, scale: number, steps = 64): Pt[] {
  const pts: Pt[] = []
  const c = Math.cos(isl.angle)
  const s = Math.sin(isl.angle)
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2
    const rad =
      (1 +
        0.08 * Math.sin(theta * 3 + isl.angle * 5) +
        0.05 * Math.cos(theta * 5 - isl.angle * 3)) *
      scale
    const lx = Math.cos(theta) * rad * isl.rx
    const lz = Math.sin(theta) * rad * isl.rz
    pts.push([isl.x + lx * c - lz * s, isl.z + lx * s + lz * c])
  }
  return pts
}

function buildHachures(
  ring: Pt[],
  cx: number,
  cz: number,
  length: number,
  step: number,
): string {
  const segs: string[] = []
  for (let i = 0; i < ring.length; i += step) {
    const [x, z] = ring[i]
    const dx = x - cx
    const dz = z - cz
    const len = Math.hypot(dx, dz) || 1
    const nx = dx / len
    const nz = dz / len
    segs.push(
      `M ${(x - nx * 0.4).toFixed(1)} ${(z - nz * 0.4).toFixed(1)} L ${(x + nx * length).toFixed(1)} ${(z + nz * length).toFixed(1)}`,
    )
  }
  return segs.join(' ')
}

type IslandGeometry = {
  def: IslandDef
  name: string
  shore: string
  reef: string
  isobath20: string
  isobath50: string
  elev1: string
  elev2: string
  elev3: string
  hachure1: string
  hachure2: string
}

const DUEL_ISLAND_GEOMS: IslandGeometry[] = DUEL_ISLANDS.map((isl, idx) => {
  const shorePts = islandContour(isl, 72)
  const minR = Math.min(isl.rx, isl.rz)
  const reefScale = 1 + 10 / minR
  const elev1Pts = scaledIslandRing(isl, 0.78, 56)
  const elev2Pts = scaledIslandRing(isl, 0.54, 48)
  const elev3Pts = scaledIslandRing(isl, 0.31, 36)
  return {
    def: isl,
    name: ISLAND_NAMES[idx] ?? `도서 ${idx + 1}`,
    shore: ptsAttr(shorePts),
    reef: ptsAttr(scaledIslandRing(isl, reefScale, 64)),
    isobath20: ptsAttr(scaledIslandRing(isl, 1.48, 60)),
    isobath50: ptsAttr(scaledIslandRing(isl, 2.02, 56)),
    elev1: ptsAttr(elev1Pts),
    elev2: ptsAttr(elev2Pts),
    elev3: ptsAttr(elev3Pts),
    hachure1: buildHachures(elev1Pts, isl.x, isl.z, 3.6, 2),
    hachure2: buildHachures(elev2Pts, isl.x, isl.z, 3.2, 2),
  }
})

type ScenicCoast = {
  id: string
  label: string
  labelPos: Pt
  shore: Pt[]
  shoal: Pt[]
  elev: Pt[]
  lighthouse?: Pt
  rocks?: Pt[]
}

function buildScenicCoasts(lim: number, outer: number): ScenicCoast[] {
  const pad = outer + 6
  const nwShore: Pt[] = [
    [-pad, -pad],
    [-lim * 0.24, -pad],
    [-lim * 0.27, -lim - 42],
    [-lim * 0.42, -lim - 26],
    [-lim * 0.62, -lim - 34],
    [-lim * 0.82, -lim - 20],
    [-lim - 18, -lim - 16],
    [-lim - 28, -lim * 0.78],
    [-lim - 20, -lim * 0.56],
    [-lim - 34, -lim * 0.35],
    [-lim - 24, -lim * 0.16],
    [-pad, -lim * 0.14],
  ]
  const nwShoal: Pt[] = [
    [-pad, -pad],
    [-lim * 0.18, -pad],
    [-lim * 0.21, -lim - 30],
    [-lim * 0.41, -lim - 15],
    [-lim * 0.63, -lim - 23],
    [-lim * 0.84, -lim - 10],
    [-lim - 10, -lim - 9],
    [-lim - 17, -lim * 0.77],
    [-lim - 10, -lim * 0.55],
    [-lim - 22, -lim * 0.34],
    [-lim - 12, -lim * 0.14],
    [-pad, -lim * 0.08],
  ]
  const nwElev: Pt[] = [
    [-pad, -pad],
    [-lim * 0.45, -pad],
    [-lim * 0.55, -lim - 46],
    [-lim * 0.85, -lim - 38],
    [-lim - 38, -lim - 34],
    [-lim - 46, -lim * 0.62],
    [-lim - 44, -lim * 0.32],
    [-pad, -lim * 0.26],
  ]

  const neShore: Pt[] = [
    [lim * 0.38, -pad],
    [pad, -pad],
    [pad, -lim * 0.22],
    [lim + 34, -lim * 0.26],
    [lim + 24, -lim * 0.48],
    [lim + 36, -lim * 0.7],
    [lim + 20, -lim - 18],
    [lim * 0.84, -lim - 24],
    [lim * 0.64, -lim - 38],
    [lim * 0.46, -lim - 32],
  ]
  const neShoal: Pt[] = [
    [lim * 0.32, -pad],
    [pad, -pad],
    [pad, -lim * 0.16],
    [lim + 22, -lim * 0.23],
    [lim + 12, -lim * 0.48],
    [lim + 23, -lim * 0.72],
    [lim + 10, -lim - 10],
    [lim * 0.82, -lim - 13],
    [lim * 0.63, -lim - 26],
    [lim * 0.42, -lim - 22],
  ]
  const neElev: Pt[] = [
    [lim * 0.54, -pad],
    [pad, -pad],
    [pad, -lim * 0.42],
    [lim + 42, -lim * 0.54],
    [lim + 36, -lim - 34],
    [lim * 0.74, -lim - 44],
  ]

  const swShore: Pt[] = [
    [-pad, lim * 0.26],
    [-lim - 28, lim * 0.3],
    [-lim - 20, lim * 0.54],
    [-lim - 32, lim * 0.76],
    [-lim - 18, lim + 18],
    [-lim * 0.82, lim + 24],
    [-lim * 0.58, lim + 36],
    [-lim * 0.34, lim + 28],
    [-lim * 0.22, pad],
    [-pad, pad],
  ]
  const swShoal: Pt[] = [
    [-pad, lim * 0.18],
    [-lim - 16, lim * 0.28],
    [-lim - 10, lim * 0.54],
    [-lim - 20, lim * 0.78],
    [-lim - 10, lim + 10],
    [-lim * 0.82, lim + 14],
    [-lim * 0.58, lim + 24],
    [-lim * 0.32, lim + 18],
    [-lim * 0.16, pad],
    [-pad, pad],
  ]
  const swElev: Pt[] = [
    [-pad, lim * 0.46],
    [-lim - 42, lim * 0.58],
    [-lim - 38, lim + 34],
    [-lim * 0.72, lim + 44],
    [-lim * 0.46, pad],
    [-pad, pad],
  ]

  const seShore: Pt[] = [
    [pad, lim * 0.24],
    [lim + 32, lim * 0.28],
    [lim + 22, lim * 0.52],
    [lim + 34, lim * 0.74],
    [lim + 18, lim + 18],
    [lim * 0.78, lim + 24],
    [lim * 0.52, lim + 38],
    [lim * 0.28, lim + 28],
    [lim * 0.18, pad],
    [pad, pad],
  ]
  const seShoal: Pt[] = [
    [pad, lim * 0.17],
    [lim + 20, lim * 0.25],
    [lim + 11, lim * 0.52],
    [lim + 21, lim * 0.76],
    [lim + 9, lim + 9],
    [lim * 0.78, lim + 13],
    [lim * 0.52, lim + 26],
    [lim * 0.26, lim + 18],
    [lim * 0.12, pad],
    [pad, pad],
  ]
  const seElev: Pt[] = [
    [pad, lim * 0.45],
    [lim + 42, lim * 0.58],
    [lim + 36, lim + 34],
    [lim * 0.68, lim + 46],
    [lim * 0.42, pad],
    [pad, pad],
  ]

  return [
    {
      id: 'nw',
      label: '서북 외해 곶',
      labelPos: [-lim - 32, -lim - 36],
      shore: nwShore,
      shoal: nwShoal,
      elev: nwElev,
      lighthouse: [-lim - 20, -lim - 20],
      rocks: [
        [-lim - 14, -lim * 0.64],
        [-lim * 0.52, -lim - 18],
      ],
    },
    {
      id: 'ne',
      label: '동북 암초 열도',
      labelPos: [lim + 22, -lim - 42],
      shore: neShore,
      shoal: neShoal,
      elev: neElev,
      rocks: [
        [lim + 16, -lim * 0.36],
        [lim * 0.74, -lim - 16],
      ],
    },
    {
      id: 'sw',
      label: '남서 암초곶',
      labelPos: [-lim - 24, lim + 40],
      shore: swShore,
      shoal: swShoal,
      elev: swElev,
      rocks: [
        [-lim - 14, lim * 0.44],
        [-lim * 0.46, lim + 22],
      ],
    },
    {
      id: 'se',
      label: '동남 외해안',
      labelPos: [lim + 20, lim + 42],
      shore: seShore,
      shoal: seShoal,
      elev: seElev,
      lighthouse: [lim + 22, lim + 22],
      rocks: [[lim * 0.64, lim + 20]],
    },
  ]
}

type SoundingPt = { x: number; z: number; depth: number; shoal: boolean }

function generateSoundings(
  mode: World['mode'],
  lim: number,
  outer: number,
): SoundingPt[] {
  const pts: SoundingPt[] = []
  const step = 62
  const compassX = 0
  const compassZ = -168
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      const hash = Math.sin(gx * 127.1 + gz * 311.7) * 43758.5453
      const frac1 = hash - Math.floor(hash)
      const hash2 = Math.sin(gx * 269.5 + gz * 183.3) * 43758.5453
      const frac2 = hash2 - Math.floor(hash2)
      const x = gx * step + (frac1 - 0.5) * 26
      const z = gz * step + (frac2 - 0.5) * 26
      if (Math.abs(x) > outer - 18 || Math.abs(z) > outer - 18) continue
      if (Math.hypot(x - compassX, z - compassZ) < 46) continue
      if (x < -lim - 8 && z < -lim * 0.08) continue
      if (x < -lim * 0.16 && z < -lim - 8) continue
      if (x > lim + 8 && z < -lim * 0.12) continue
      if (x > lim * 0.28 && z < -lim - 8) continue
      if (x < -lim - 8 && z > lim * 0.14) continue
      if (x < -lim * 0.14 && z > lim + 8) continue
      if (x > lim + 8 && z > lim * 0.14) continue
      if (x > lim * 0.12 && z > lim + 8) continue

      let minNorm = 9
      if (mode === 'duel') {
        for (const isl of DUEL_ISLANDS) {
          const ev = islandEval(isl, x, z)
          if (ev.normDist < minNorm) minNorm = ev.normDist
        }
        if (minNorm < 1.24) continue
        if (Math.hypot(x - HARBOR_ZONE.x, z - HARBOR_ZONE.z) < 22) continue
      }

      let depth =
        122 +
        52 * Math.sin(x * 0.011 + 0.6) * Math.cos(z * 0.012 - 0.4) +
        24 * Math.cos((x - z) * 0.0085)

      if (mode === 'duel' && minNorm < 2.4) {
        const t = Math.max(0, Math.min(1, (minNorm - 1.24) / 1.16))
        depth = 12 + t * (depth * 0.65)
      }
      const edgeDist = Math.min(outer - Math.abs(x), outer - Math.abs(z))
      if (edgeDist < 68) {
        depth *= 0.35 + 0.65 * (edgeDist / 68)
      }
      const rounded = Math.max(9, Math.min(235, Math.round(depth)))
      pts.push({ x, z, depth: rounded, shoal: rounded < 36 })
    }
  }
  return pts
}

function harborStatusText(
  b: Boat,
): { label: string; tone: 'ok' | 'gold' | 'warn' } | null {
  if (b.harbor === 'repair')
    return { label: `항구 수리 중 (물자 ${b.supply})`, tone: 'ok' }
  if (b.harbor === 'resupply') return { label: '항구 탄약 보급 중', tone: 'ok' }
  if (b.harbor === 'fast')
    return { label: '정박지 진입 · 감속 시 수리', tone: 'gold' }
  if (b.harbor === 'contested') return { label: '정박지 교전 중', tone: 'warn' }
  if (b.harbor === 'empty')
    return { label: '수리 물자 소진 · 재장전 가속', tone: 'gold' }
  return null
}

// Lift position on the carrier icon, scaled from the real deck layout
const liftMark = (id: CarrierId) => ({
  x: (CARRIER_DECKS[id].liftX / 16) * 12.8,
  edge: CARRIER_DECKS[id].elevatorMode === 'deck-edge',
})
const CARRIER_LIFT_MARK: Record<CarrierId, { x: number; edge: boolean }> = {
  wasp: liftMark('wasp'),
  taiho: liftMark('taiho'),
  shinano: liftMark('shinano'),
}

// Small top-view aircraft pointing along +x
function PlaneGlyph({
  fill,
  stroke,
  floats = false,
}: {
  fill: string
  stroke: string
  floats?: boolean
}) {
  return (
    <g fill={fill} stroke={stroke} strokeWidth={0.7} strokeLinejoin="round">
      {floats && (
        <g strokeWidth={1} strokeLinecap="round">
          <line x1={2.6} y1={-1.9} x2={-1.8} y2={-1.9} />
          <line x1={2.6} y1={1.9} x2={-1.8} y2={1.9} />
        </g>
      )}
      <path d="M 1.5 -4.9 L 2.1 0 L 1.5 4.9 L -0.3 4.9 L -0.7 0 L -0.3 -4.9 Z" />
      <path d="M -3 -1.9 L -2.5 0 L -3 1.9 L -4.2 1.9 L -4.2 -1.9 Z" />
      <path d="M 4.3 0 L 3 -0.9 L -4.4 -0.5 L -4.4 0.5 L 3 0.9 Z" />
    </g>
  )
}

function ShipSilhouette({
  ship,
  fill,
  stroke,
  isSelf,
}: {
  ship: ShipClass
  fill: string
  stroke: string
  isSelf?: boolean
}) {
  const prof = HULL_PROFILES[ship]
  const lenSc = 0.56 + 0.44 * (prof.halfLength / 16)
  const halfBeam = Math.max(2.3, (prof.waterlineHalfBeam / 1.8) * 3.8)
  const bow = 12.8 * lenSc
  const foreCtrl = 9.2 * lenSc
  const midFore = 4.5 * lenSc
  const midAft = -2.5 * lenSc
  const sternCorner = -10.5 * lenSc
  const sternTip = -11.8 * lenSc
  const hullStroke = isSelf ? 1.4 : 1.15

  if (isCarrierClass(ship)) {
    // Flight deck from above: blunt ends, starboard island, lift where the real ship had it
    const deck = (prof.maxHalfBeam / 1.9) * 4.5
    const lift = CARRIER_LIFT_MARK[ship as CarrierId]
    return (
      <g>
        <path
          d={`M ${bow.toFixed(1)} ${(-deck * 0.52).toFixed(2)} L ${(9.4 * lenSc).toFixed(1)} ${(-deck).toFixed(2)} L ${(-10.6 * lenSc).toFixed(1)} ${(-deck).toFixed(2)} L ${(-12.2 * lenSc).toFixed(1)} ${(-deck * 0.7).toFixed(2)} L ${(-12.2 * lenSc).toFixed(1)} ${(deck * 0.7).toFixed(2)} L ${(-10.6 * lenSc).toFixed(1)} ${deck.toFixed(2)} L ${(9.4 * lenSc).toFixed(1)} ${deck.toFixed(2)} L ${bow.toFixed(1)} ${(deck * 0.52).toFixed(2)} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={hullStroke}
          strokeLinejoin="round"
        />
        <line
          x1={-10.4 * lenSc}
          y1={0}
          x2={10.8 * lenSc}
          y2={0}
          stroke={stroke}
          strokeWidth={0.7}
          strokeDasharray="2.4 1.5"
          opacity={0.75}
        />
        <rect
          x={lift.x - 1.5}
          y={lift.edge ? -deck - 1.5 : -1.5}
          width={3}
          height={lift.edge ? 2.2 : 3}
          fill={fill}
          stroke={stroke}
          strokeWidth={0.8}
        />
        <rect
          x={0.6}
          y={deck - 1.9}
          width={4.6}
          height={1.5}
          rx={0.5}
          fill={stroke}
        />
      </g>
    )
  }

  if (ship === 'mizuho') {
    // Slender seaplane tender: guns forward, open aircraft deck with a floatplane aft
    return (
      <g>
        <path
          d={`M ${bow.toFixed(1)} 0 C ${foreCtrl.toFixed(1)} ${(-halfBeam * 0.8).toFixed(2)}, ${midFore.toFixed(1)} ${(-halfBeam).toFixed(2)}, ${midAft.toFixed(1)} ${(-halfBeam).toFixed(2)} L ${sternTip.toFixed(1)} ${(-halfBeam * 0.82).toFixed(2)} L ${sternTip.toFixed(1)} ${(halfBeam * 0.82).toFixed(2)} L ${midAft.toFixed(1)} ${halfBeam.toFixed(2)} C ${midFore.toFixed(1)} ${halfBeam.toFixed(2)}, ${foreCtrl.toFixed(1)} ${(halfBeam * 0.8).toFixed(2)}, ${bow.toFixed(1)} 0 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={hullStroke}
          strokeLinejoin="round"
        />
        <circle cx={7.2 * lenSc} cy={0} r={0.95} fill={stroke} />
        <rect
          x={-1.4 * lenSc}
          y={-1.15}
          width={6.4 * lenSc}
          height={2.3}
          rx={0.7}
          fill={stroke}
          opacity={0.85}
        />
        <g stroke={stroke} strokeWidth={0.75} strokeLinecap="round">
          <line x1={-8.6 * lenSc} y1={0} x2={-4.6 * lenSc} y2={0} />
          <line x1={-5.8 * lenSc} y1={-1.5} x2={-5.8 * lenSc} y2={1.5} />
          <line x1={-8.4 * lenSc} y1={-0.7} x2={-8.4 * lenSc} y2={0.7} />
        </g>
      </g>
    )
  }

  if (ship === 'fuso') {
    // Distinctive 6-turret pagoda-mast battleship silhouette: 6 turrets along centerline,
    // compact towering pagoda forward of single funnel.
    const turretXs = [7.6, 5.5, 0.5, -2.6, -5.8, -7.8]
    return (
      <g>
        <path
          d={`M ${bow.toFixed(1)} 0 C ${foreCtrl.toFixed(1)} ${(-halfBeam * 0.84).toFixed(2)}, ${midFore.toFixed(1)} ${(-halfBeam).toFixed(2)}, ${midAft.toFixed(1)} ${(-halfBeam).toFixed(2)} L ${sternCorner.toFixed(1)} ${(-halfBeam * 0.72).toFixed(2)} L ${sternTip.toFixed(1)} 0 L ${sternCorner.toFixed(1)} ${(halfBeam * 0.72).toFixed(2)} L ${midAft.toFixed(1)} ${halfBeam.toFixed(2)} C ${midFore.toFixed(1)} ${halfBeam.toFixed(2)}, ${foreCtrl.toFixed(1)} ${(halfBeam * 0.84).toFixed(2)}, ${bow.toFixed(1)} 0 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={hullStroke}
          strokeLinejoin="round"
        />
        {/* Tall pagoda bridge block + compact single funnel */}
        <rect
          x={(2.1 * lenSc).toFixed(2)}
          y={(-1.55).toFixed(2)}
          width={(2.4 * lenSc).toFixed(2)}
          height={(3.1).toFixed(2)}
          rx={0.7}
          fill={stroke}
          opacity={0.9}
        />
        <rect
          x={(-1.7 * lenSc).toFixed(2)}
          y={(-1.05).toFixed(2)}
          width={(1.45 * lenSc).toFixed(2)}
          height={(2.1).toFixed(2)}
          rx={0.55}
          fill={stroke}
          opacity={0.82}
        />
        {turretXs.map((tx, idx) => (
          <circle
            key={idx}
            cx={(tx * lenSc).toFixed(2)}
            cy={0}
            r={Math.max(0.8, 0.96 * lenSc)}
            fill={stroke}
          />
        ))}
      </g>
    )
  }

  if (ship === 'montana') {
    // Broad 4-turret battleship silhouette: 2 triple turrets fore, 2 aft, compact bridge & twin funnels.
    const turretXs = [8.0, 5.4, -5.4, -8.0]
    return (
      <g>
        <path
          d={`M ${bow.toFixed(1)} 0 C ${foreCtrl.toFixed(1)} ${(-halfBeam * 0.85).toFixed(2)}, ${midFore.toFixed(1)} ${(-halfBeam).toFixed(2)}, ${midAft.toFixed(1)} ${(-halfBeam).toFixed(2)} L ${sternCorner.toFixed(1)} ${(-halfBeam * 0.74).toFixed(2)} L ${sternTip.toFixed(1)} 0 L ${sternCorner.toFixed(1)} ${(halfBeam * 0.74).toFixed(2)} L ${midAft.toFixed(1)} ${halfBeam.toFixed(2)} C ${midFore.toFixed(1)} ${halfBeam.toFixed(2)}, ${foreCtrl.toFixed(1)} ${(halfBeam * 0.85).toFixed(2)}, ${bow.toFixed(1)} 0 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={hullStroke}
          strokeLinejoin="round"
        />
        {/* Armored bridge block + two distinct funnels */}
        <rect
          x={(1.5 * lenSc).toFixed(2)}
          y={(-1.55).toFixed(2)}
          width={(2.2 * lenSc).toFixed(2)}
          height={(3.1).toFixed(2)}
          rx={0.7}
          fill={stroke}
          opacity={0.9}
        />
        <rect
          x={(-0.5 * lenSc).toFixed(2)}
          y={(-1.05).toFixed(2)}
          width={(1.3 * lenSc).toFixed(2)}
          height={(2.1).toFixed(2)}
          rx={0.55}
          fill={stroke}
          opacity={0.82}
        />
        <rect
          x={(-2.4 * lenSc).toFixed(2)}
          y={(-1.05).toFixed(2)}
          width={(1.3 * lenSc).toFixed(2)}
          height={(2.1).toFixed(2)}
          rx={0.55}
          fill={stroke}
          opacity={0.82}
        />
        {turretXs.map((tx, idx) => (
          <circle
            key={idx}
            cx={(tx * lenSc).toFixed(2)}
            cy={0}
            r={Math.max(0.9, 1.05 * lenSc)}
            fill={stroke}
          />
        ))}
      </g>
    )
  }

  return (
    <g>
      <path
        d={`M ${bow.toFixed(1)} 0 C ${foreCtrl.toFixed(1)} ${(-halfBeam * 0.82).toFixed(2)}, ${midFore.toFixed(1)} ${(-halfBeam).toFixed(2)}, ${midAft.toFixed(1)} ${(-halfBeam).toFixed(2)} L ${sternCorner.toFixed(1)} ${(-halfBeam * 0.72).toFixed(2)} L ${sternTip.toFixed(1)} 0 L ${sternCorner.toFixed(1)} ${(halfBeam * 0.72).toFixed(2)} L ${midAft.toFixed(1)} ${halfBeam.toFixed(2)} C ${midFore.toFixed(1)} ${halfBeam.toFixed(2)}, ${foreCtrl.toFixed(1)} ${(halfBeam * 0.82).toFixed(2)}, ${bow.toFixed(1)} 0 Z`}
        fill={fill}
        stroke={stroke}
        strokeWidth={hullStroke}
        strokeLinejoin="round"
      />
      <rect
        x={-4.6 * lenSc}
        y={-1.5 * Math.min(1, halfBeam / 3.4)}
        width={6.8 * lenSc}
        height={3.0 * Math.min(1, halfBeam / 3.4)}
        rx={0.9}
        fill={stroke}
        opacity={0.85}
      />
      <circle
        cx={6.2 * lenSc}
        cy={0}
        r={Math.max(0.9, 1.25 * lenSc)}
        fill={stroke}
      />
      <circle
        cx={-7.2 * lenSc}
        cy={0}
        r={Math.max(0.85, 1.15 * lenSc)}
        fill={stroke}
      />
    </g>
  )
}

// Label box in chart units: centre plus half width and half height
type LabelBox = { x: number; z: number; hw: number; hh: number }

const labelHalfWidth = (text: string, size: number): number => {
  let em = 0
  for (const ch of text) {
    em += ch === ' ' || ch === '.' ? 0.3 : ch.charCodeAt(0) > 0x2e80 ? 1 : 0.64
  }
  return (em * size) / 2 + 1.5
}

const boxOverlap = (a: LabelBox, o: LabelBox): number =>
  Math.max(0, a.hw + o.hw - Math.abs(a.x - o.x)) *
  Math.max(0, a.hh + o.hh - Math.abs(a.z - o.z))

const PLANE_LABEL_TURNS = [0, 0.6, -0.6, 1.1, -1.1]
const PLANE_LABEL_GAPS = [0, 6, 14, 22, 32, 44, 58, 74]

// Seat a plane's label beside its flight track, on whichever side is clear of every obstacle.
// The last side is kept while it stays clear so the label does not flip around in flight.
function seatPlaneLabel(
  id: number,
  x: number,
  z: number,
  trackRad: number,
  text: string,
  size: number,
  obstacles: LabelBox[],
  limit: number,
  sides: Map<number, number>,
): LabelBox & { gap: number } {
  const hw = labelHalfWidth(text, size)
  const hh = size * 0.7
  // The upper side of the track comes first
  const up = Math.cos(trackRad) >= 0 ? -Math.PI / 2 : Math.PI / 2
  const angles = [up, up + Math.PI].flatMap((side) =>
    PLANE_LABEL_TURNS.map((turn) => trackRad + side + turn),
  )
  const last = sides.get(id)
  const order = angles.map((_, i) => i)
  if (last !== undefined) order.unshift(last)

  let best: (LabelBox & { gap: number }) | null = null
  let bestSide = 0
  let bestCost = Infinity
  for (const gap of PLANE_LABEL_GAPS) {
    for (const i of order) {
      const ux = Math.cos(angles[i])
      const uz = Math.sin(angles[i])
      const d = 11 + gap + Math.abs(ux) * hw + Math.abs(uz) * hh
      const box = { x: x + ux * d, z: z + uz * d, hw, hh, gap }
      const outside =
        Math.max(0, Math.abs(box.x) + hw - limit) +
        Math.max(0, Math.abs(box.z) + hh - limit)
      let cost = outside * 40
      for (const o of obstacles) cost += boxOverlap(box, o)
      if (cost < bestCost) {
        best = box
        bestSide = i
        bestCost = cost
      }
      if (cost === 0) break
    }
    if (bestCost === 0) break
  }
  sides.set(id, bestSide)
  return best!
}

export default function Chart({
  w,
  b,
  target,
  act,
  reduceFx = false,
}: {
  w: World
  b: Boat
  target: number
  act: (k: string, v?: unknown) => void
  reduceFx?: boolean
}) {
  const isDuel = w.mode === 'duel'
  const isNormal = isDuel && w.difficulty === 'normal'
  const lim = arenaLimit(w.mode)
  const outer = lim + 68
  const margin = 22
  const sheet = outer + margin
  const fitSpan = (sheet + 8) * 2

  const stageRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1200,
    h: typeof window !== 'undefined' ? window.innerHeight - 120 : 680,
  })
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [showRings, setShowRings] = useState(true)
  const [showInfo, setShowInfo] = useState(() => !isCompactViewport())
  const [showLegend, setShowLegend] = useState(() => !isCompactViewport())
  const [showAirLegend, setShowAirLegend] = useState(() => !isCompactViewport())
  const [cursorWorld, setCursorWorld] = useState<{
    x: number
    z: number
    inside: boolean
  } | null>(null)
  const [tapRipple, setTapRipple] = useState<{
    x: number
    z: number
    id: number
  } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // Pointer & pinch tracking refs (prevents accidental sail on drag/pinch)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragRef = useRef<{
    active: boolean
    pointerId: number
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    moved: boolean
    wasMultiTouch: boolean
    aimId: number | null
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    moved: false,
    wasMultiTouch: false,
    aimId: null,
  })
  const pinchRef = useRef<{
    dist: number
    zoom: number
    panX: number
    panY: number
    midX: number
    midY: number
  } | null>(null)
  // Last seen position and heading of each recon plane, so icons point where they fly
  const reconTrackRef = useRef<
    Map<number, { x: number; z: number; deg: number }>
  >(new Map())
  // Side of the flight track each plane label sits on, by air id
  const planeLabelSideRef = useRef(new Map<number, number>())
  const toastTimerRef = useRef<number | null>(null)
  const wheelFnRef = useRef<(e: WheelEvent) => void>(() => {})
  const winSizeRef = useRef<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1200,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  })

  useEffect(() => {
    const onResize = () => {
      const nextW = window.innerWidth
      const nextH = window.innerHeight
      const prev = winSizeRef.current
      const shrunk = nextW < prev.w || nextH < prev.h
      const wasCompact = prev.w < COMPACT_WIDTH || prev.h < COMPACT_HEIGHT
      const nowCompact = nextW < COMPACT_WIDTH || nextH < COMPACT_HEIGHT
      winSizeRef.current = { w: nextW, h: nextH }
      if (nowCompact && (shrunk || !wasCompact)) {
        setShowInfo(false)
        setShowLegend(false)
        setShowAirLegend(false)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const toggleInfo = () => {
    setShowInfo((prev) => {
      const next = !prev
      if (next && isCompactViewport()) {
        setShowLegend(false)
      }
      return next
    })
  }

  const toggleLegend = () => {
    setShowLegend((prev) => {
      const next = !prev
      if (next && isCompactViewport()) {
        setShowInfo(false)
      }
      return next
    })
  }

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        setViewport({ w: r.width, h: r.height })
      }
    }
    update()
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update)
      ro.observe(el)
      return () => ro.disconnect()
    }
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => wheelFnRef.current(e)
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Keyboard zoom shortcuts (+, -, 0) without capturing Escape or M
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        setZoom((z) => Math.min(MAX_ZOOM, Number((z * 1.25).toFixed(3))))
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        setZoom((z) => Math.max(MIN_ZOOM, Number((z / 1.25).toFixed(3))))
      } else if (e.key === '0') {
        e.preventDefault()
        setZoom(1)
        setPan({ x: 0, y: 0 })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const showNotice = (msg: string) => {
    setToast(msg)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1600)
  }

  // Isometric viewBox math
  const baseScale = Math.min(viewport.w / fitSpan, viewport.h / fitSpan) || 1
  const unitsPerPx = 1 / (baseScale * zoom)
  const viewW = viewport.w * unitsPerPx
  const viewH = viewport.h * unitsPerPx
  const viewX = pan.x - viewW / 2
  const viewY = pan.y - viewH / 2

  const clampPan = (nx: number, ny: number) => ({
    x: clamp(nx, sheet * 0.92),
    y: clamp(ny, sheet * 0.92),
  })

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return { x: 0, z: 0 }
    const rect = svg.getBoundingClientRect()
    const fx = (clientX - rect.left) / (rect.width || 1)
    const fy = (clientY - rect.top) / (rect.height || 1)
    return {
      x: viewX + fx * viewW,
      z: viewY + fy * viewH,
    }
  }

  const zoomAt = (
    nextZoomRaw: number,
    anchorClientX?: number,
    anchorClientY?: number,
  ) => {
    const nextZoom = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(3))),
    )
    const svg = svgRef.current
    if (svg && anchorClientX !== undefined && anchorClientY !== undefined) {
      const rect = svg.getBoundingClientRect()
      const fx = (anchorClientX - rect.left) / (rect.width || 1)
      const fy = (anchorClientY - rect.top) / (rect.height || 1)
      const wx = viewX + fx * viewW
      const wz = viewY + fy * viewH
      const nextUpp = 1 / (baseScale * nextZoom)
      const nextVW = viewport.w * nextUpp
      const nextVH = viewport.h * nextUpp
      setZoom(nextZoom)
      setPan(clampPan(wx - (fx - 0.5) * nextVW, wz - (fy - 0.5) * nextVH))
    } else {
      setZoom(nextZoom)
    }
  }

  wheelFnRef.current = (e: WheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16
    zoomAt(zoom * factor, e.clientX, e.clientY)
  }

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    const aimEl = (e.target as Element | null)?.closest?.('[data-aim-id]')
    const rawAim = aimEl?.getAttribute('data-aim-id')
    const aimId =
      rawAim !== null && rawAim !== undefined ? Number(rawAim) : null

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        moved: false,
        wasMultiTouch: false,
        aimId: Number.isFinite(aimId) ? aimId : null,
      }
      pinchRef.current = null
    } else if (pointersRef.current.size === 2) {
      dragRef.current.wasMultiTouch = true
      dragRef.current.moved = true
      setIsPanning(true)
      const pts = Array.from(pointersRef.current.values())
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1
      pinchRef.current = {
        dist,
        zoom,
        panX: pan.x,
        panY: pan.y,
        midX: (pts[0].x + pts[1].x) * 0.5,
        midY: (pts[0].y + pts[1].y) * 0.5,
      }
    }
  }

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const wPt = clientToWorld(e.clientX, e.clientY)
    if (e.pointerType === 'mouse') {
      setCursorWorld({
        x: wPt.x,
        z: wPt.z,
        inside: Math.abs(wPt.x) <= lim && Math.abs(wPt.z) <= lim,
      })
    }

    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values())
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1
      const curMidX = (pts[0].x + pts[1].x) * 0.5
      const curMidY = (pts[0].y + pts[1].y) * 0.5
      const ratio = curDist / pinchRef.current.dist
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((pinchRef.current.zoom * ratio).toFixed(3))),
      )
      const upp = 1 / (baseScale * nextZoom)
      const dxMid = curMidX - pinchRef.current.midX
      const dyMid = curMidY - pinchRef.current.midY
      setZoom(nextZoom)
      setPan(
        clampPan(
          pinchRef.current.panX - dxMid * upp,
          pinchRef.current.panY - dyMid * upp,
        ),
      )
      return
    }

    const d = dragRef.current
    if (!d.active || d.pointerId !== e.pointerId || d.wasMultiTouch) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      d.moved = true
      setIsPanning(true)
    }
    if (d.moved) {
      setPan(
        clampPan(d.startPanX - dx * unitsPerPx, d.startPanY - dy * unitsPerPx),
      )
    }
  }

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    const hadPointer = pointersRef.current.has(e.pointerId)
    pointersRef.current.delete(e.pointerId)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }

    const d = dragRef.current
    if (pointersRef.current.size === 0) {
      const shouldTap =
        hadPointer &&
        d.active &&
        d.pointerId === e.pointerId &&
        !d.moved &&
        !d.wasMultiTouch

      dragRef.current.active = false
      pinchRef.current = null
      setIsPanning(false)

      if (shouldTap) {
        if (d.aimId !== null) {
          act('aim', d.aimId)
          return
        }
        const pt = clientToWorld(e.clientX, e.clientY)
        if (Math.abs(pt.x) <= lim && Math.abs(pt.z) <= lim) {
          act('sail', [pt.x, pt.z])
          setTapRipple({ x: pt.x, z: pt.z, id: Date.now() })
        } else {
          showNotice('작전 해역 경계 안쪽 바다를 눌러 항로를 설정하세요')
        }
      }
    } else if (pointersRef.current.size < 2) {
      pinchRef.current = null
    }
  }

  const handlePointerCancel = (e: PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false
      pinchRef.current = null
      setIsPanning(false)
    }
  }

  // Static chart features memoized per mode
  const scenicCoasts = useMemo(
    () => buildScenicCoasts(lim, outer),
    [lim, outer],
  )
  const soundings = useMemo(
    () => generateSoundings(w.mode, lim, outer),
    [w.mode, lim, outer],
  )
  const gridTicks = useMemo(() => {
    const ticks: number[] = []
    const step = 50
    const maxTick = Math.floor(outer / step) * step
    for (let v = -maxTick; v <= maxTick; v += step) ticks.push(v)
    return ticks
  }, [outer])

  // Live weather & tactical state from weatherParams
  const weather: Weather = w.weather ?? 'clear'
  const wp = weatherParams(weather)
  const driftMag = Math.hypot(wp.driftX, wp.driftZ)
  const driftRad = driftMag > 0 ? Math.atan2(wp.driftZ, wp.driftX) : 0
  const driftCompassDeg = driftMag > 0 ? toHeadingDeg(driftRad) : 0
  const driftSvgDeg = (driftRad * 180) / Math.PI

  const myMeta = SHIP_META[b.ship]
  const myHeadingDeg = toHeadingDeg(b.yaw)
  // Full ahead reads as the real ship's top speed (unified with battle HUD)
  const myTopSpeed = SHIP_STATS[b.ship].topSpeed || 1
  const knPerUnit = SHIP_SPECS[b.ship].speedKn / myTopSpeed
  const mySpeedKn = Math.round(
    (b.speed / myTopSpeed) * SHIP_SPECS[b.ship].speedKn,
  )
  const driftKn =
    driftMag > 0 ? Math.max(0.5, driftMag * knPerUnit).toFixed(1) : '0.0'
  const myMainRange = mainRange(b.ship)
  const myMinRange = minMainRange(b.ship)
  const mySecRange = secondaryRange(b.ship)

  const boats = w.boats ?? []
  const shots = w.shots ?? []
  const targets = w.targets ?? []
  const crashes = w.crashes ?? []
  const torpedoes: Torpedo[] = w.torpedoes ?? []
  const smokes: Smoke[] = w.smokes ?? []

  const reconPlanes: ReconPlane[] = w.reconPlanes ?? []
  const airstrikes: AirStrike[] = w.airstrikes ?? []
  const aaBursts = w.aaBursts ?? []

  const isCarrier = isCarrierClass(b.ship)
  const isAsashio = b.ship === 'asashio'
  const torpReload = b.torpReload ?? 0
  const smokeReload = b.smokeReload ?? 0

  const lockedEnemy = isDuel
    ? (boats.find((o) => o.slot === target && o.team !== b.team && o.hp > 0) ??
      boats.find((o) => o.team !== b.team && o.hp > 0))
    : undefined
  const lockedBuoy =
    !isDuel && targets[target]?.hp ? targets[target] : undefined

  const activeAimPos: Pt | null = lockedEnemy
    ? [lockedEnemy.x, lockedEnemy.z]
    : lockedBuoy
      ? [lockedBuoy.x, lockedBuoy.z]
      : null

  const aimDist = activeAimPos
    ? Math.hypot(activeAimPos[0] - b.x, activeAimPos[1] - b.z)
    : 0
  const aimBearingDeg = activeAimPos
    ? toHeadingDeg(Math.atan2(activeAimPos[1] - b.z, activeAimPos[0] - b.x))
    : 0

  const outOfRange = isNormal && !!lockedEnemy && aimDist > myMainRange
  const tooClose = isNormal && !!lockedEnemy && aimDist < myMinRange
  // Planes fly over islands and smoke, so neither affects a carrier's strike
  const terrainBlocked =
    isDuel &&
    !isCarrier &&
    !!lockedEnemy &&
    isShotBlockedByTerrain(
      w.mode,
      b.x,
      b.z,
      lockedEnemy.x,
      lockedEnemy.z,
      'main',
      shellDuration(w, b, aimDist),
    )
  const smokeInLine =
    !!activeAimPos &&
    !isCarrier &&
    b.hp > 0 &&
    smokeBetween(w, b.x, b.z, activeAimPos[0], activeAimPos[1])

  const arc =
    lockedEnemy && !isCarrier
      ? firingArc(b, lockedEnemy.x, lockedEnemy.z)
      : null
  const arcLabel =
    arc === 'broadside'
      ? '일제 사격'
      : arc === 'fore'
        ? '선수 포탑'
        : arc === 'aft'
          ? '함미 포탑'
          : ''

  const playableNow =
    w.outcome === 'playing' && !w.waiting && !w.win && b.hp > 0

  const rawTorpFan = isAsashio && playableNow ? torpedoFan(w, b, target) : []
  const sortedTorpFan: Pt[] = (() => {
    if (rawTorpFan.length <= 2) return rawTorpFan
    let sx = 0
    let sz = 0
    for (const [ex, ez] of rawTorpFan) {
      const dx = ex - b.x
      const dz = ez - b.z
      const len = Math.hypot(dx, dz) || 1
      sx += dx / len
      sz += dz / len
    }
    const mid = Math.atan2(sz, sx)
    return [...rawTorpFan].sort((p1, p2) => {
      const a1 = Math.atan2(p1[1] - b.z, p1[0] - b.x) - mid
      const a2 = Math.atan2(p2[1] - b.z, p2[0] - b.x) - mid
      return (
        Math.atan2(Math.sin(a1), Math.cos(a1)) -
        Math.atan2(Math.sin(a2), Math.cos(a2))
      )
    })
  })()

  const torpHasTarget = !!activeAimPos
  const torpOutOfRange =
    isAsashio &&
    torpHasTarget &&
    (aimDist > TORP_RANGE || rawTorpFan.length === 0)

  const canTorp =
    isAsashio &&
    playableNow &&
    torpReload <= 0 &&
    torpHasTarget &&
    !torpOutOfRange

  const torpBtnLabel =
    torpReload > 0
      ? `어뢰 ${Math.ceil(torpReload)}초`
      : torpOutOfRange
        ? '어뢰 사거리밖'
        : '어뢰'

  const torpBtnTitle =
    torpReload > 0
      ? `어뢰 재장전 중 (${Math.ceil(torpReload)}초)`
      : !torpHasTarget
        ? '조준할 표적을 먼저 선택하세요'
        : torpOutOfRange
          ? `어뢰 사거리 밖 (최대 ${(TORP_RANGE * 0.1).toFixed(1)}km · 현재 ${(aimDist * 0.1).toFixed(1)}km)`
          : `선택 표적 방향으로 어뢰 3발 발사 (${(TORP_RANGE * 0.1).toFixed(1)}km)`

  const canSmoke = isAsashio && playableNow && smokeReload <= 0
  const smokeBtnLabel =
    smokeReload > 0 ? `연막 ${Math.ceil(smokeReload)}초` : '연막'
  const smokeBtnTitle =
    smokeReload > 0
      ? `연막 재장전 중 (${Math.ceil(smokeReload)}초)`
      : '연막 전개 · 아군·적군 양측 포격 명중률 저하 (은신 없음 · 어뢰 무관)'

  const hasRadar = SHIP_STATS[b.ship].hasRadar
  const canRadar =
    hasRadar && playableNow && !(b.radar > 0) && !(b.radarCd > 0)
  const radarSource = radarShareSource(w, b)
  const radarCoverLabel = radarSource
    ? radarSource === b
      ? '레이더 엄호 · 내 레이더'
      : `${SHIP_META[radarSource.ship].name} 레이더 엄호 중`
    : null
  const radarBtnLabel =
    b.radar > 0
      ? `레이더 ${Math.ceil(b.radar)}초`
      : b.radarCd > 0
        ? `레이더 대기 ${Math.ceil(b.radarCd)}초`
        : '레이더 (E)'

  const canFire =
    playableNow &&
    b.reload <= 0 &&
    (isDuel ? !!lockedEnemy && !outOfRange && !tooClose : !!lockedBuoy)

  const fireLabel =
    b.reload > 0
      ? `${isCarrier ? '출격 준비' : '재장전'} ${Math.ceil(b.reload)}초`
      : outOfRange
        ? isCarrier
          ? '작전 반경 밖'
          : '사거리 밖'
        : tooClose
          ? '근접 사각'
          : !activeAimPos
            ? '표적 없음'
            : isCarrier
              ? '함재기 출격'
              : '주포 발사'

  const hasRecon = SHIP_STATS[b.ship].hasRecon
  const hasCap = SHIP_STATS[b.ship].hasCap
  const myAaRange = SHIP_STATS[b.ship].aaRange
  const supportSource = supportAuraSource(w, b)
  const supportLabel = supportSource
    ? `${supportSource === b ? '지원 갑판' : `${SHIP_META[supportSource.ship].name} 지원`} · 재장전 +${Math.round(SUPPORT_RELOAD_BOOST * 100)}%`
    : null
  const aimSpotted =
    !!lockedEnemy && hasReconBonus(w, b, lockedEnemy.x, lockedEnemy.z)

  // Own AA umbrella, plus allies close enough to share one
  const aaShips =
    isDuel && showRings && b.hp > 0
      ? boats.filter(
          (p) =>
            p.hp > 0 &&
            p.team === b.team &&
            (p.slot === b.slot ||
              Math.hypot(p.x - b.x, p.z - b.z) <=
                Math.max(myAaRange, SHIP_STATS[p.ship].aaRange)),
        )
      : []
  const hostileWingUp = airstrikes.some((a) => !a.resolved && a.team !== b.team)
  const supportShips = boats.filter(
    (p) => p.hp > 0 && SHIP_STATS[p.ship].hasSupportAura,
  )
  const capShips = boats.filter((p) => p.hp > 0 && p.cap > 0)

  // Label spot on a ring: own ship uses a fixed bearing, others face away from own ship
  const ringLabelPos = (p: Boat, r: number, selfRad: number, turn = 0): Pt => {
    const dx = p.x - b.x
    const dz = p.z - b.z
    const rad =
      p.slot === b.slot || Math.hypot(dx, dz) < 1
        ? selfRad
        : Math.atan2(dz, dx) + turn
    return [p.x + Math.cos(rad) * r, p.z + Math.sin(rad) * r]
  }

  // Own label sits astern of the plotted course, clear of its text
  const aaLabelPos = (p: Boat): Pt =>
    ringLabelPos(
      p,
      SHIP_STATS[p.ship].aaRange + 5,
      b.goal
        ? Math.atan2(b.goal[1] - b.z, b.goal[0] - b.x) + Math.PI
        : Math.PI * 0.75,
    )
  const supportLabelPos = (p: Boat): Pt =>
    ringLabelPos(p, SUPPORT_DECK_RADIUS - 7, Math.PI * 0.75, 0.7)

  const reconTrack = reconTrackRef.current
  for (const id of reconTrack.keys()) {
    if (!reconPlanes.some((p) => p.id === id)) reconTrack.delete(id)
  }
  const reconDeg = (p: ReconPlane): number => {
    const prev = reconTrack.get(p.id)
    if (!prev) {
      const deg = (p.angle * 180) / Math.PI
      reconTrack.set(p.id, { x: p.x, z: p.z, deg })
      return deg
    }
    const dx = p.x - prev.x
    const dz = p.z - prev.z
    if (Math.hypot(dx, dz) > 0.05) {
      prev.deg = (Math.atan2(dz, dx) * 180) / Math.PI
      prev.x = p.x
      prev.z = p.z
    }
    return prev.deg
  }

  // Pick newest smoke puff per ship so only one clean label appears per smoke screen
  const newestSmokeIdxByFrom = new Map<number, number>()
  smokes.forEach((s, idx) => {
    const prevIdx = newestSmokeIdxByFrom.get(s.from)
    if (prevIdx === undefined || s.age < smokes[prevIdx].age) {
      newestSmokeIdxByFrom.set(s.from, idx)
    }
  })

  const goalDist = b.goal ? Math.hypot(b.goal[0] - b.x, b.goal[1] - b.z) : 0
  const goalBearingDeg = b.goal
    ? toHeadingDeg(Math.atan2(b.goal[1] - b.z, b.goal[0] - b.x))
    : 0

  // Bearing plate halfway to the target, lifted when the two ships are close
  const aimPlatePos: Pt | null =
    activeAimPos && b.hp > 0 && aimDist > 26
      ? [
          (b.x + activeAimPos[0]) * 0.5,
          (b.z + activeAimPos[1]) * 0.5 - (aimDist < 72 ? 34 : 0),
        ]
      : null

  // Strike and recon timers ride beside their planes, clear of hulls, nameplates and other plates
  const labelObstacles: LabelBox[] = boats.map((p) =>
    p.hp > 0
      ? {
          x: p.x,
          z: p.z + 5,
          hw: Math.max(
            27,
            labelHalfWidth(`아군 ${SHIP_META[p.ship].name}`, 6.7),
          ),
          hh: 24,
        }
      : {
          x: p.x,
          z: p.z + 3,
          hw: labelHalfWidth(`침몰 (${SHIP_META[p.ship].name})`, 6.5),
          hh: 11,
        },
  )
  if (aimPlatePos) {
    labelObstacles.push({ x: aimPlatePos[0], z: aimPlatePos[1], hw: 33, hh: 8 })
    if (torpOutOfRange || smokeInLine) {
      labelObstacles.push({
        x: aimPlatePos[0],
        z: aimPlatePos[1] + 14,
        hw: 38,
        hh: 7,
      })
    }
  }
  if (b.goal && b.hp > 0) {
    labelObstacles.push({ x: b.goal[0], z: b.goal[1] - 6, hw: 34, hh: 12 })
  }
  for (const p of aaShips) {
    const [x, z] = aaLabelPos(p)
    labelObstacles.push({ x, z: z - 2.2, hw: p.slot === b.slot ? 18 : 33, hh: 5 })
  }
  for (const p of supportShips) {
    const [x, z] = supportLabelPos(p)
    labelObstacles.push({ x, z: z - 2.2, hw: 32, hh: 5 })
  }
  if (showRings && b.hp > 0) {
    for (const r of [50, 100, 150, 200]) {
      labelObstacles.push({ x: b.x + 12, z: b.z - r - 4.7, hw: 13, hh: 6 })
    }
    if (isDuel) {
      labelObstacles.push({
        x: b.x + myMainRange * 0.68 + 18,
        z: b.z - myMainRange * 0.72 - 2.2,
        hw: 20,
        hh: 5.5,
      })
    }
    if (isAsashio) {
      labelObstacles.push({
        x: b.x - TORP_RANGE * 0.68 - 16,
        z: b.z - TORP_RANGE * 0.72 - 2.2,
        hw: 18,
        hh: 5.5,
      })
    }
  }
  if (isNormal) {
    labelObstacles.push({
      x: HARBOR_ZONE.x - 2,
      z: HARBOR_ZONE.z - HARBOR_ZONE.r - 7.6,
      hw: 33,
      hh: 5.8,
    })
  }
  for (const p of capShips) {
    labelObstacles.push({ x: p.x, z: p.z + CAP_RADIUS + 6, hw: 43, hh: 5 })
  }
  for (const p of boats) {
    if (p.hp > 0 && p.radar > 0) {
      labelObstacles.push({
        x: p.x,
        z: p.z - ESCORT_RADAR_RADIUS - 5.8,
        hw: 38,
        hh: 5.5,
      })
    }
  }
  const smokeLabels: {
    key: string
    text: string
    fill: string
    box: LabelBox
  }[] = []
  for (const idx of newestSmokeIdxByFrom.values()) {
    const s = smokes[idx]
    const r = Math.max(4, s.radius)
    const text = `연막 ${Math.max(1, Math.ceil(SMOKE_DURATION - s.age))}초 (명중↓)`
    const hw = labelHalfWidth(text, 6.4) + 2
    const hh = 5.4
    const candidates: Pt[] = [
      [s.x, s.z - r - 6.4],
      [s.x, s.z + r + 7.2],
      [s.x - r * 0.7 - hw * 0.55, s.z - r - 6.4],
      [s.x + r * 0.7 + hw * 0.55, s.z - r - 6.4],
      [s.x - r - hw - 3, s.z],
      [s.x + r + hw + 3, s.z],
      [s.x - r * 0.7 - hw * 0.55, s.z + r + 7.2],
      [s.x + r * 0.7 + hw * 0.55, s.z + r + 7.2],
      [s.x, s.z - r - 18],
      [s.x, s.z + r + 19],
    ]
    let bestBox: LabelBox = { x: candidates[0][0], z: candidates[0][1], hw, hh }
    let bestCost = Infinity
    for (const [cx, cz] of candidates) {
      const box: LabelBox = { x: cx, z: cz, hw, hh }
      const outside =
        Math.max(0, Math.abs(box.x) + hw - outer) +
        Math.max(0, Math.abs(box.z) + hh - outer)
      let cost = outside * 40
      for (const o of labelObstacles) cost += boxOverlap(box, o)
      if (cost < bestCost) {
        bestBox = box
        bestCost = cost
      }
      if (cost === 0) break
    }
    labelObstacles.push(bestBox)
    smokeLabels.push({
      key: 'smoke-' + idx,
      text,
      fill: isDuel && s.team !== b.team ? '#6e3d39' : '#2c4f61',
      box: bestBox,
    })
  }
  const liveStrikes = airstrikes.filter((a) => !a.resolved)
  for (const a of liveStrikes) {
    const pos = airstrikePosition(a)
    labelObstacles.push({ x: pos.x, z: pos.z, hw: 9, hh: 9 })
    labelObstacles.push({ x: a.tx, z: a.tz, hw: 12, hh: 12 })
  }
  for (const p of reconPlanes) {
    labelObstacles.push({ x: p.x, z: p.z, hw: 7, hh: 7 })
  }

  const planeLabelSides = planeLabelSideRef.current
  for (const id of planeLabelSides.keys()) {
    if (
      !airstrikes.some((a) => a.id === id) &&
      !reconPlanes.some((p) => p.id === id)
    ) {
      planeLabelSides.delete(id)
    }
  }
  const planeLabels: {
    key: string
    text: string
    size: number
    fill: string
    x: number
    z: number
    box: LabelBox & { gap: number }
  }[] = []
  const addPlaneLabel = (
    kind: 'strike' | 'recon',
    id: number,
    x: number,
    z: number,
    trackRad: number,
    text: string,
    size: number,
    fill: string,
  ) => {
    const box = seatPlaneLabel(
      id,
      x,
      z,
      trackRad,
      text,
      size,
      labelObstacles,
      outer,
      planeLabelSides,
    )
    labelObstacles.push(box)
    planeLabels.push({ key: `${kind}-label-${id}`, text, size, fill, x, z, box })
  }
  for (const a of airstrikes) {
    if (a.resolved && a.result !== 'shotdown') continue
    const foe = a.team !== b.team
    const pos = a.resolved ? { x: a.tx, z: a.tz } : airstrikePosition(a)
    addPlaneLabel(
      'strike',
      a.id,
      pos.x,
      pos.z,
      Math.atan2(a.tz - a.z, a.tx - a.x),
      a.resolved
        ? `${foe ? '적기' : '아군기'} 격추`
        : `${foe ? '적 ' : ''}${a.kind === 'dive' ? '급강하 폭격' : '항공 어뢰'} ${Math.max(1, Math.ceil(a.duration - a.age))}초`,
      6.7,
      foe ? '#8d1f17' : '#064c60',
    )
  }
  for (const p of reconPlanes) {
    const foe = p.team !== b.team
    addPlaneLabel(
      'recon',
      p.id,
      p.x,
      p.z,
      (reconDeg(p) * Math.PI) / 180,
      `${foe ? '적 정찰' : '정찰'} ${Math.max(1, Math.ceil(p.duration - p.age))}초`,
      6.2,
      foe ? '#8d1f17' : '#0b5f73',
    )
  }

  const harborInfo = isDuel ? harborStatusText(b) : null
  const clearedBuoys = targets.reduce((acc, t) => acc + (t.hp === 0 ? 1 : 0), 0)

  const windAnchors: Pt[] = useMemo(
    () => [
      [-155, -75],
      [15, -88],
      [148, -62],
      [-140, 68],
      [18, 42],
      [148, 152],
    ],
    [],
  )

  const compassTicks = useMemo(() => {
    const items: { deg: number; major: boolean; cardinal: boolean }[] = []
    for (let deg = 0; deg < 360; deg += 5) {
      items.push({ deg, major: deg % 30 === 0, cardinal: deg % 90 === 0 })
    }
    return items
  }, [])

  const neatSegments = useMemo(() => {
    const segs: { from: number; to: number; dark: boolean }[] = []
    const step = 50
    let cur = -outer
    let idx = 0
    while (cur < outer) {
      const next = Math.min(outer, Math.floor(cur / step + 1) * step)
      segs.push({ from: cur, to: next, dark: idx % 2 === 0 })
      cur = next
      idx++
    }
    return segs
  }, [outer])

  const WeatherIcon =
    weather === 'clear'
      ? CloudSun
      : weather === 'fog'
        ? CloudFog
        : weather === 'storm'
          ? CloudRain
          : CloudLightning

  return (
    <div
      className="navchart"
      role="dialog"
      aria-modal="true"
      aria-label="항해 해도"
    >
      {/* ==================== TOP HEADER BAR ==================== */}
      <div className="navchart-topbar">
        <div className="navchart-topbar-group">
          <div className="navchart-seal" aria-hidden="true">
            <Compass size={19} />
          </div>
          <div className="navchart-titleblock">
            <span className="navchart-title">
              <span className="navchart-title-full">
                항해 해도 ·{' '}
                {isDuel
                  ? `해전 작전 구역 (${w.difficulty === 'normal' ? '중급' : '초급'})`
                  : '표적 부표 훈련 수역'}
              </span>
              <span className="navchart-title-compact">
                {isDuel
                  ? `해전 해도 · ${w.difficulty === 'normal' ? '중급' : '초급'}`
                  : '훈련 해도'}
              </span>
            </span>
            <span className="navchart-sub">
              가상 수심 · 게임 전용 · 바다 탭으로 항로 지정, 드래그로 이동
            </span>
          </div>
        </div>

        <div className="navchart-telemetry">
          <div className="navchart-stat">
            <span className="navchart-stat-k">기함</span>
            <span className="navchart-stat-v">
              {myMeta.name} ({myMeta.code})
            </span>
          </div>
          <div className="navchart-stat">
            <span className="navchart-stat-k">속력 · 침로</span>
            <span className="navchart-stat-v">
              {mySpeedKn} kn · {fmtBearing(myHeadingDeg)}
            </span>
          </div>
          <div className="navchart-stat">
            <span className="navchart-stat-k">좌표 (km)</span>
            <span className="navchart-stat-v">
              {b.x >= 0 ? 'E' : 'W'}
              {(Math.abs(b.x) * 0.1).toFixed(1)} · {b.z <= 0 ? 'N' : 'S'}
              {(Math.abs(b.z) * 0.1).toFixed(1)}
            </span>
          </div>
          {isDuel ? (
            <div className="navchart-stat">
              <span className="navchart-stat-k">내구도</span>
              <div className="navchart-hpwrap">
                <div className="navchart-hpbar" aria-hidden="true">
                  <div
                    className={
                      'navchart-hpfill' +
                      (b.hp / b.maxHp <= 0.35 ? ' navchart-hpfill--low' : '')
                    }
                    style={{
                      width: `${Math.max(0, (b.hp / b.maxHp) * 100)}%`,
                    }}
                  />
                </div>
                <span className="navchart-stat-v">
                  {b.hp}/{b.maxHp}
                </span>
              </div>
            </div>
          ) : (
            <div className="navchart-stat">
              <span className="navchart-stat-k">격파 표적</span>
              <span className="navchart-stat-v">
                {clearedBuoys} / {targets.length}
              </span>
            </div>
          )}
        </div>

        <div className="navchart-close-wrap">
          <button
            type="button"
            className={
              'navchart-btn--info' + (showInfo ? ' navchart-btn--active' : '')
            }
            onClick={toggleInfo}
            aria-expanded={showInfo}
            aria-controls="navchart-info-panels"
            title={showInfo ? '기상·정보 접기' : '기상·정보 펼치기'}
          >
            <WeatherIcon size={16} aria-hidden="true" />
            <span>기상·정보</span>
          </button>
          <button
            type="button"
            className="navchart-btn--close"
            onClick={() => act('map')}
            aria-label="해도 닫고 전장으로 복귀"
            title="해도 닫기 (M / Esc)"
          >
            <X size={17} />
            <span>복귀</span>
          </button>
        </div>
      </div>

      {/* ==================== MIDDLE WORKSPACE (STAGE + INSTRUMENTS + LEGEND) ==================== */}
      <div className="navchart-workspace">
        {/* Weather & Tactical Summary Cards (left margin on desktop, collapsible overlay on compact viewports) */}
        {showInfo && (
          <div id="navchart-info-panels" className="navchart-leftcol">
            <section className="navchart-card" aria-label="기상 및 해류 영향">
              <div className="navchart-card-head">
                <span className="navchart-card-title">
                  <WeatherIcon size={15} />
                  기상·해류 정보
                </span>
                <div className="navchart-card-head-right">
                  <span
                    className={
                      'navchart-badge ' +
                      (weather === 'typhoon' || weather === 'storm'
                        ? 'navchart-badge--warn'
                        : weather === 'fog'
                          ? 'navchart-badge--gold'
                          : 'navchart-badge--ok')
                    }
                  >
                    {WEATHER_LABELS[weather]}
                  </span>
                  <button
                    type="button"
                    className="navchart-legend-close navchart-info-close"
                    onClick={() => setShowInfo(false)}
                    aria-label="기상·정보 닫기"
                    title="기상·정보 닫기"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="navchart-weather-top">
                <div className="navchart-wind-dial" aria-hidden="true">
                  <svg width="34" height="34" viewBox="-18 -18 36 36">
                    <circle
                      cx="0"
                      cy="0"
                      r="15"
                      fill="none"
                      stroke="#3a5d73"
                      strokeWidth="0.8"
                      strokeDasharray="2 2"
                    />
                    <text
                      x="0"
                      y="-11.5"
                      textAnchor="middle"
                      fontSize="5.2"
                      fontWeight="800"
                      fill="#8d3b5c"
                    >
                      N
                    </text>
                    {driftMag > 0 ? (
                      <g transform={`rotate(${driftSvgDeg.toFixed(1)})`}>
                        <line
                          x1="-9"
                          y1="0"
                          x2="7"
                          y2="0"
                          stroke="#164b68"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                        <polygon
                          points="11.5,0 5.5,-3.6 5.5,3.6"
                          fill="#164b68"
                        />
                        <line
                          x1="-9"
                          y1="0"
                          x2="-12"
                          y2="-3.6"
                          stroke="#164b68"
                          strokeWidth="1.4"
                        />
                        {weather === 'typhoon' && (
                          <line
                            x1="-6"
                            y1="0"
                            x2="-9"
                            y2="-3.6"
                            stroke="#164b68"
                            strokeWidth="1.4"
                          />
                        )}
                      </g>
                    ) : (
                      <circle cx="0" cy="0" r="3" fill="#2d7a64" />
                    )}
                  </svg>
                </div>
                <div className="navchart-wind-meta">
                  <span className="navchart-wind-meta-main">
                    {driftMag > 0
                      ? `해류 ${fmtBearing(driftCompassDeg)} (${cardinalKr(driftCompassDeg)})`
                      : '표류 없음 · 잔잔한 바다'}
                  </span>
                  <span className="navchart-wind-meta-sub">
                    {driftMag > 0
                      ? `${driftKn} kn${isDuel ? ' · 정박지 80% 완화' : ''}`
                      : '바람·해류 영향 없음'}
                  </span>
                </div>
              </div>

              <div className="navchart-weather-grid">
                <div className="navchart-weather-cell">
                  <span>최고 속력</span>
                  <b className={wp.speedMult < 0.95 ? 'is-alert' : ''}>
                    {Math.round(wp.speedMult * 100)}%
                  </b>
                </div>
                <div className="navchart-weather-cell">
                  <span>선회 속도</span>
                  <b className={wp.turnMult < 0.95 ? 'is-alert' : ''}>
                    {Math.round(wp.turnMult * 100)}%
                  </b>
                </div>
                <div className="navchart-weather-cell">
                  <span>탄착 범위</span>
                  <b className={wp.spreadMult > 1.2 ? 'is-alert' : ''}>
                    ×{wp.spreadMult.toFixed(2)}
                  </b>
                </div>
              </div>
            </section>

            <section
              className="navchart-card"
              aria-label="전술 조준 및 항로 정보"
            >
              <div className="navchart-card-head">
                <span className="navchart-card-title">
                  <Target size={15} />
                  {isDuel ? '조준 표적 · 항로' : '선택 표적 · 항로'}
                </span>
                {harborInfo && (
                  <span
                    className={
                      'navchart-badge navchart-badge--' + harborInfo.tone
                    }
                  >
                    <Anchor size={11} />
                    정박지
                  </span>
                )}
              </div>

              <div className="navchart-tactical-list">
                {isDuel && lockedEnemy ? (
                  <>
                    <div className="navchart-tactical-row">
                      <span>조준 대상</span>
                      <b>
                        {SHIP_META[lockedEnemy.ship].name} ({lockedEnemy.hp}/
                        {lockedEnemy.maxHp})
                      </b>
                    </div>
                    <div className="navchart-tactical-row">
                      <span>방위 · 거리</span>
                      <b>
                        {fmtBearing(aimBearingDeg)} ·{' '}
                        {(aimDist * 0.1).toFixed(1)} km
                      </b>
                    </div>
                    <div className="navchart-tactical-tags">
                      {arcLabel && (
                        <span
                          className={
                            'navchart-badge ' +
                            (arc === 'broadside' ? 'navchart-badge--gold' : '')
                          }
                        >
                          {arcLabel}
                        </span>
                      )}
                      {isNormal && (
                        <span
                          className={
                            'navchart-badge ' +
                            (outOfRange || tooClose
                              ? 'navchart-badge--warn'
                              : 'navchart-badge--ok')
                          }
                        >
                          {tooClose
                            ? '근접 사각'
                            : outOfRange
                              ? '사거리 밖'
                              : '사정권 내'}
                        </span>
                      )}
                      {terrainBlocked && (
                        <span className="navchart-badge navchart-badge--warn">
                          <AlertTriangle size={11} />
                          섬에 가림
                        </span>
                      )}
                      {smokeInLine && (
                        <span className="navchart-badge navchart-badge--smoke">
                          연막 차폐 · 양측 명중↓
                        </span>
                      )}
                      {radarCoverLabel && (
                        <span className="navchart-badge navchart-badge--ok">
                          {radarCoverLabel}
                        </span>
                      )}
                      {aimSpotted && (
                        <span className="navchart-badge navchart-badge--ok">
                          정찰기 포착
                        </span>
                      )}
                      {supportLabel && (
                        <span className="navchart-badge navchart-badge--gold">
                          {supportLabel}
                        </span>
                      )}
                    </div>
                  </>
                ) : !isDuel && lockedBuoy ? (
                  <>
                    <div className="navchart-tactical-row">
                      <span>선택 표적</span>
                      <b>
                        표적 {target + 1} (남은 명중 {lockedBuoy.hp})
                      </b>
                    </div>
                    <div className="navchart-tactical-row">
                      <span>방위 · 거리</span>
                      <b>
                        {fmtBearing(aimBearingDeg)} ·{' '}
                        {(aimDist * 0.1).toFixed(1)} km
                      </b>
                    </div>
                    {smokeInLine && (
                      <div className="navchart-tactical-tags">
                        <span className="navchart-badge navchart-badge--smoke">
                          연막 차폐 · 양측 명중↓
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="navchart-tactical-row">
                    <span>조준 대상</span>
                    <b>없음</b>
                  </div>
                )}

                {isAsashio && (
                  <>
                    <div className="navchart-tactical-row">
                      <span>어뢰 ({(TORP_RANGE * 0.1).toFixed(1)}km)</span>
                      <b
                        className={
                          torpOutOfRange
                            ? 'navchart-val--warn'
                            : canTorp
                              ? 'navchart-val--cyan'
                              : ''
                        }
                      >
                        {torpReload > 0
                          ? `재장전 ${Math.ceil(torpReload)}초`
                          : !torpHasTarget
                            ? '표적 없음'
                            : torpOutOfRange
                              ? `사거리 밖 (${(aimDist * 0.1).toFixed(1)}km)`
                              : '발사 가능'}
                      </b>
                    </div>
                    <div className="navchart-tactical-row">
                      <span>연막</span>
                      <b className={canSmoke ? 'navchart-val--ok' : ''}>
                        {smokeReload > 0
                          ? `재장전 ${Math.ceil(smokeReload)}초`
                          : '사용 가능'}
                      </b>
                    </div>
                  </>
                )}

                {hasRadar && (
                  <div className="navchart-tactical-row">
                    <span>
                      레이더 ({(ESCORT_RADAR_RADIUS * 0.1).toFixed(1)}km 엄호)
                    </span>
                    <b
                      className={
                        b.radar > 0
                          ? 'navchart-val--cyan'
                          : canRadar
                            ? 'navchart-val--ok'
                            : ''
                      }
                    >
                      {b.radar > 0
                        ? `작동 중 ${Math.ceil(b.radar)}초`
                        : b.radarCd > 0
                          ? `대기 ${Math.ceil(b.radarCd)}초`
                          : '사용 가능'}
                    </b>
                  </div>
                )}

                {(
                  [
                    [hasRecon, '수상기 정찰', RECON_RADIUS, b.recon, b.reconCd],
                    [hasCap, '전투기 초계', CAP_RADIUS, b.cap, b.capCd],
                  ] as const
                ).map(
                  ([has, label, radius, active, cooldown]) =>
                    has && (
                      <div key={label} className="navchart-tactical-row">
                        <span>
                          {label} ({fmtKm(radius)}km)
                        </span>
                        <b
                          className={
                            active > 0
                              ? 'navchart-val--cyan'
                              : cooldown > 0
                                ? ''
                                : 'navchart-val--ok'
                          }
                        >
                          {active > 0
                            ? `작동 중 ${Math.ceil(active)}초`
                            : cooldown > 0
                              ? `대기 ${Math.ceil(cooldown)}초`
                              : '사용 가능'}
                        </b>
                      </div>
                    ),
                )}

                {isDuel && (
                  <div className="navchart-tactical-row">
                    <span>대공 우산</span>
                    <b>{fmtKm(myAaRange)} km</b>
                  </div>
                )}

                <div className="navchart-tactical-row">
                  <span>설정 항로</span>
                  <b>
                    {b.goal
                      ? `${fmtBearing(goalBearingDeg)} · ${(goalDist * 0.1).toFixed(1)} km`
                      : '대기 중'}
                  </b>
                </div>
              </div>

              {(smokeInLine || smokes.length > 0 || isAsashio) && (
                <div className="navchart-tactical-note">
                  연막은 시야를 가리지 않으며 통과 사격 시 아군·적군 양측 포격
                  명중률을 낮춥니다 (어뢰 무관).
                </div>
              )}

              {harborInfo && (
                <div className="navchart-tactical-note">{harborInfo.label}</div>
              )}
            </section>
          </div>
        )}

        {/* Full-bleed interactive paper nautical chart SVG */}
        <div className="navchart-stage" ref={stageRef}>
          <svg
            ref={svgRef}
            className={
              'navchart-svg' +
              (isPanning
                ? ' is-panning'
                : cursorWorld?.inside
                  ? ' is-playable'
                  : '')
            }
            viewBox={`${viewX.toFixed(2)} ${viewY.toFixed(2)} ${viewW.toFixed(2)} ${viewH.toFixed(2)}`}
            preserveAspectRatio="none"
            role="application"
            aria-label="상호작용 항해 해도 — 바다를 눌러 항로를 설정하고 드래그해 이동하세요"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={() => setCursorWorld(null)}
          >
            <defs>
              {/* Seafoam-blue ocean wash gradient */}
              <radialGradient id="navchart-ocean" cx="50%" cy="48%" r="68%">
                <stop offset="0%" stopColor="#e3f2f2" />
                <stop offset="56%" stopColor="#d3eaee" />
                <stop offset="100%" stopColor="#bddce4" />
              </radialGradient>

              {/* Training practice basin deeper tint */}
              <radialGradient id="navchart-basin" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#e8f5f4" stopOpacity="0.85" />
                <stop offset="72%" stopColor="#cce6ec" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#b2d7e2" stopOpacity="0.65" />
              </radialGradient>

              {/* Fog veil */}
              <radialGradient id="navchart-fog" cx="50%" cy="50%" r="62%">
                <stop offset="0%" stopColor="#f4f2ea" stopOpacity="0.06" />
                <stop offset="75%" stopColor="#ebe8df" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#e4e0d5" stopOpacity="0.38" />
              </radialGradient>

              {/* Drifting smoke gradients (translucent, never hides ships) */}
              <radialGradient
                id="navchart-smoke-ally"
                cx="46%"
                cy="44%"
                r="58%"
              >
                <stop offset="0%" stopColor="#f8fbfc" stopOpacity="0.68" />
                <stop offset="62%" stopColor="#c9d9e0" stopOpacity="0.46" />
                <stop offset="100%" stopColor="#86a2b0" stopOpacity="0.16" />
              </radialGradient>
              <radialGradient id="navchart-smoke-foe" cx="46%" cy="44%" r="58%">
                <stop offset="0%" stopColor="#f8f4f2" stopOpacity="0.64" />
                <stop offset="62%" stopColor="#d5c6c3" stopOpacity="0.44" />
                <stop offset="100%" stopColor="#9c7e7b" stopOpacity="0.16" />
              </radialGradient>

              {/* Ivory land stippling pattern */}
              <pattern
                id="navchart-stipple"
                width="7"
                height="7"
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx="1.6"
                  cy="1.8"
                  r="0.55"
                  fill="#8b7752"
                  opacity="0.32"
                />
                <circle
                  cx="5.2"
                  cy="4.9"
                  r="0.48"
                  fill="#7c6844"
                  opacity="0.28"
                />
                <circle
                  cx="5.8"
                  cy="1.4"
                  r="0.35"
                  fill="#9c8861"
                  opacity="0.24"
                />
              </pattern>

              {/* Engraved topographic contour hatching */}
              <pattern
                id="navchart-hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(34)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="#856e49"
                  strokeWidth="0.65"
                  opacity="0.36"
                />
              </pattern>

              {/* Subtle paper grain on margin */}
              <pattern
                id="navchart-papergrain"
                width="12"
                height="12"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="3" r="0.45" fill="#7f6c4a" opacity="0.1" />
                <circle cx="9" cy="8" r="0.4" fill="#6f5e3e" opacity="0.09" />
                <line
                  x1="0"
                  y1="6"
                  x2="12"
                  y2="6"
                  stroke="#8c7a58"
                  strokeWidth="0.25"
                  opacity="0.06"
                />
              </pattern>

              {/* Outer non-playable sea subtle cross-wash */}
              <pattern
                id="navchart-outerwash"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="10"
                  stroke="#2c5970"
                  strokeWidth="0.5"
                  opacity="0.11"
                />
              </pattern>

              <clipPath id="navchart-sea-clip">
                <rect
                  x={-outer}
                  y={-outer}
                  width={outer * 2}
                  height={outer * 2}
                />
              </clipPath>

              <mask id="navchart-outside-playable">
                <rect
                  x={-outer}
                  y={-outer}
                  width={outer * 2}
                  height={outer * 2}
                  fill="white"
                />
                <rect
                  x={-lim}
                  y={-lim}
                  width={lim * 2}
                  height={lim * 2}
                  fill="black"
                />
              </mask>
            </defs>

            {/* Chart Paper Sheet Background & Drop Shadow */}
            <rect
              x={-sheet + 4}
              y={-sheet + 5}
              width={sheet * 2}
              height={sheet * 2}
              rx={3}
              fill="#8e7f61"
              opacity="0.26"
            />
            <rect
              x={-sheet}
              y={-sheet}
              width={sheet * 2}
              height={sheet * 2}
              rx={2}
              fill="#f4ecd8"
              stroke="#2a485c"
              strokeWidth="1.6"
            />
            <rect
              x={-sheet}
              y={-sheet}
              width={sheet * 2}
              height={sheet * 2}
              fill="url(#navchart-papergrain)"
              pointerEvents="none"
            />

            {/* ==================== CLIPPED CHART SEA INTERIOR ==================== */}
            <g clipPath="url(#navchart-sea-clip)">
              <rect
                x={-outer}
                y={-outer}
                width={outer * 2}
                height={outer * 2}
                fill="url(#navchart-ocean)"
              />

              {!isDuel && (
                <g pointerEvents="none">
                  <rect
                    x={-outer}
                    y={-outer}
                    width={outer * 2}
                    height={outer * 2}
                    fill="url(#navchart-basin)"
                  />
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={lim * 0.92}
                    ry={lim * 0.88}
                    fill="none"
                    stroke="#5d9cb0"
                    strokeWidth="0.9"
                    strokeDasharray="6 4"
                    opacity="0.55"
                  />
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={lim * 0.62}
                    ry={lim * 0.58}
                    fill="none"
                    stroke="#6faab9"
                    strokeWidth="0.8"
                    strokeDasharray="4 4"
                    opacity="0.45"
                  />
                </g>
              )}

              {/* Outer non-playable coastal shading */}
              <rect
                x={-outer}
                y={-outer}
                width={outer * 2}
                height={outer * 2}
                fill="url(#navchart-outerwash)"
                mask="url(#navchart-outside-playable)"
                pointerEvents="none"
              />

              {/* Coordinate Graticule Grid (50u = 5km intervals) */}
              <g pointerEvents="none">
                {gridTicks.map((v) => (
                  <g key={v}>
                    <line
                      x1={v}
                      y1={-outer}
                      x2={v}
                      y2={outer}
                      stroke={v === 0 ? '#1e4b64' : '#35667e'}
                      strokeWidth={v === 0 ? 0.9 : 0.55}
                      opacity={v === 0 ? 0.32 : 0.19}
                    />
                    <line
                      x1={-outer}
                      y1={v}
                      x2={outer}
                      y2={v}
                      stroke={v === 0 ? '#1e4b64' : '#35667e'}
                      strokeWidth={v === 0 ? 0.9 : 0.55}
                      opacity={v === 0 ? 0.32 : 0.19}
                    />
                  </g>
                ))}
              </g>

              {/* Surrounding Scenic Coastlines (strictly outside playable ±lim) */}
              <g pointerEvents="none">
                {scenicCoasts.map((coast) => (
                  <g key={coast.id}>
                    <polygon
                      points={ptsAttr(coast.shoal)}
                      fill="#95cad7"
                      fillOpacity="0.62"
                      stroke="#3b7e92"
                      strokeWidth="0.85"
                      strokeDasharray="3 3"
                    />
                    <polygon
                      points={ptsAttr(coast.shore)}
                      fill="#ede1c2"
                      stroke="#44392b"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                    <polygon
                      points={ptsAttr(coast.shore)}
                      fill="url(#navchart-stipple)"
                    />
                    <polygon
                      points={ptsAttr(coast.elev)}
                      fill="#e0cfa4"
                      stroke="#8e7752"
                      strokeWidth="0.75"
                    />
                    <polygon
                      points={ptsAttr(coast.elev)}
                      fill="url(#navchart-hatch)"
                    />
                    {coast.rocks?.map(([rx, rz], i) => (
                      <g
                        key={i}
                        transform={`translate(${rx.toFixed(1)}, ${rz.toFixed(1)})`}
                        stroke="#2a576d"
                        strokeWidth="0.9"
                      >
                        <line x1="-2.4" y1="0" x2="2.4" y2="0" />
                        <line x1="0" y1="-2.4" x2="0" y2="2.4" />
                        <circle
                          cx="0"
                          cy="0"
                          r="3.8"
                          fill="none"
                          strokeDasharray="1.5 1.8"
                          strokeWidth="0.6"
                        />
                      </g>
                    ))}
                    {coast.lighthouse && (
                      <g
                        transform={`translate(${coast.lighthouse[0].toFixed(1)}, ${coast.lighthouse[1].toFixed(1)})`}
                      >
                        <path
                          d="M 0 0 L -7 -11 A 13 13 0 0 1 7 -11 Z"
                          fill="#8d3b5c"
                          opacity="0.22"
                        />
                        <circle
                          cx="0"
                          cy="0"
                          r="2.2"
                          fill="#8d3b5c"
                          stroke="#f6efe0"
                          strokeWidth="0.7"
                        />
                      </g>
                    )}
                    <text
                      x={coast.labelPos[0]}
                      y={coast.labelPos[1]}
                      textAnchor="middle"
                      fontSize="8.2"
                      fontWeight="700"
                      fill="#4c4030"
                      letterSpacing="0.8"
                    >
                      {coast.label}
                    </text>
                  </g>
                ))}
                {/* Outer channel maritime labels */}
                <text
                  x={-lim - 34}
                  y={10}
                  textAnchor="middle"
                  fontSize="7.4"
                  fontWeight="700"
                  fontStyle="italic"
                  fill="#2c5c72"
                  opacity="0.72"
                  transform={`rotate(-90, ${-lim - 34}, 10)`}
                >
                  서부 외해 수로
                </text>
                <text
                  x={lim + 34}
                  y={4}
                  textAnchor="middle"
                  fontSize="7.4"
                  fontWeight="700"
                  fontStyle="italic"
                  fill="#2c5c72"
                  opacity="0.72"
                  transform={`rotate(90, ${lim + 34}, 4)`}
                >
                  동부 외해 수로
                </text>
              </g>

              {/* DUEL MODE ONLY: Exact DUEL_ISLANDS bathymetry, shorelines, hatching & HARBOR_ZONE */}
              {isDuel && (
                <g pointerEvents="none">
                  {DUEL_ISLAND_GEOMS.map((ig, idx) => (
                    <g key={idx}>
                      <polygon
                        points={ig.isobath50}
                        fill="#c3e1e8"
                        fillOpacity="0.62"
                        stroke="#5d99ac"
                        strokeWidth="0.75"
                        strokeDasharray="6 4"
                      />
                      <polygon
                        points={ig.isobath20}
                        fill="#a3d0dc"
                        fillOpacity="0.72"
                        stroke="#3f8096"
                        strokeWidth="0.85"
                        strokeDasharray="4 3"
                      />
                      <polygon
                        points={ig.reef}
                        fill="#86bfd0"
                        fillOpacity="0.78"
                        stroke="#256278"
                        strokeWidth="1.05"
                        strokeDasharray="2.2 2.4"
                      />
                      <polygon
                        points={ig.shore}
                        fill="#efe3c5"
                        stroke="#608f9f"
                        strokeWidth="3.0"
                        strokeLinejoin="round"
                      />
                      <polygon
                        points={ig.shore}
                        fill="#efe3c5"
                        stroke="#3c3123"
                        strokeWidth="1.45"
                        strokeLinejoin="round"
                      />
                      <polygon
                        points={ig.shore}
                        fill="url(#navchart-stipple)"
                      />

                      <polygon
                        points={ig.elev1}
                        fill="#e4d3a9"
                        stroke="#89724d"
                        strokeWidth="0.7"
                      />
                      <polygon points={ig.elev1} fill="url(#navchart-hatch)" />
                      <path
                        d={ig.hachure1}
                        stroke="#7a633f"
                        strokeWidth="0.65"
                        opacity="0.65"
                      />

                      <polygon
                        points={ig.elev2}
                        fill="#d7c08e"
                        stroke="#7c6541"
                        strokeWidth="0.75"
                      />
                      <path
                        d={ig.hachure2}
                        stroke="#6b5432"
                        strokeWidth="0.65"
                        opacity="0.68"
                      />

                      <polygon
                        points={ig.elev3}
                        fill="#c9ad76"
                        stroke="#6c5636"
                        strokeWidth="0.7"
                      />

                      <g transform={`translate(${ig.def.x}, ${ig.def.z})`}>
                        <polygon
                          points="0,-3.2 2.9,2.1 -2.9,2.1"
                          fill="#4a3925"
                        />
                        <text
                          x={0}
                          y={-5.8}
                          textAnchor="middle"
                          fontSize="7.4"
                          fontWeight="800"
                          fill="#372b1d"
                        >
                          {ig.name}
                        </text>
                        <text
                          x={0}
                          y={10.2}
                          textAnchor="middle"
                          fontSize="6.6"
                          fontWeight="700"
                          fill="#5a472f"
                        >
                          ▲ {ig.def.h}m
                        </text>
                      </g>
                    </g>
                  ))}

                  {/* HARBOR_ZONE & HARBOR_ANCHOR */}
                  <g>
                    <circle
                      cx={HARBOR_ZONE.x}
                      cy={HARBOR_ZONE.z}
                      r={HARBOR_ZONE.r}
                      fill="#26a37a"
                      fillOpacity="0.16"
                      stroke="#177858"
                      strokeWidth="1.65"
                      strokeDasharray="6 4"
                    />
                    <circle
                      cx={HARBOR_ZONE.x}
                      cy={HARBOR_ZONE.z}
                      r={HARBOR_ZONE.r - 3.5}
                      fill="none"
                      stroke="#177858"
                      strokeWidth="0.6"
                      opacity="0.55"
                    />
                    <g
                      transform={`translate(${HARBOR_ZONE.x}, ${HARBOR_ZONE.z})`}
                      stroke="#146a4d"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    >
                      <line x1="-4.5" y1="0" x2="4.5" y2="0" />
                      <line x1="0" y1="-4.5" x2="0" y2="4.5" />
                    </g>
                    <g
                      transform={`translate(${HARBOR_ANCHOR.x}, ${HARBOR_ANCHOR.z})`}
                      fill="none"
                      stroke="#125b43"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="0" cy="-4.5" r="1.6" />
                      <line x1="0" y1="-2.9" x2="0" y2="4.8" />
                      <line x1="-3.4" y1="-1" x2="3.4" y2="-1" />
                      <path d="M -4.4 2.2 C -3.8 5.2, 3.8 5.2, 4.4 2.2" />
                    </g>
                    <text
                      x={HARBOR_ZONE.x - 2}
                      y={HARBOR_ZONE.z - HARBOR_ZONE.r - 5}
                      textAnchor="middle"
                      fontSize="7.6"
                      fontWeight="800"
                      fill="#115c43"
                    >
                      보급·수리 정박지
                    </text>
                  </g>
                </g>
              )}

              {/* TRAINING MODE ONLY: Buoy Field & Firing Range Sector */}
              {!isDuel && (
                <g pointerEvents="none">
                  <rect
                    x={-lim + 18}
                    y={-lim + 18}
                    width={(lim - 18) * 2}
                    height={(lim - 18) * 2}
                    fill="none"
                    stroke="#8d3b5c"
                    strokeWidth="0.95"
                    strokeDasharray="7 5"
                    opacity="0.45"
                  />
                  {(
                    [
                      [0, -lim + 18, '북표지'],
                      [lim - 18, 0, '동표지'],
                      [0, lim - 18, '남표지'],
                      [-lim + 18, 0, '서표지'],
                    ] as const
                  ).map(([bx, bz, lbl]) => (
                    <g key={lbl} transform={`translate(${bx}, ${bz})`}>
                      <circle
                        cx="0"
                        cy="0"
                        r="3.2"
                        fill="#f5e7c3"
                        stroke="#8d3b5c"
                        strokeWidth="1.1"
                      />
                      <polygon
                        points="0,-6.2 2.4,-2.6 -2.4,-2.6"
                        fill="#8d3b5c"
                      />
                      <text
                        x="0"
                        y="10.2"
                        textAnchor="middle"
                        fontSize="6.4"
                        fontWeight="700"
                        fill="#743450"
                      >
                        {lbl}
                      </text>
                    </g>
                  ))}
                  <text
                    x={-lim + 28}
                    y={-lim + 32}
                    fontSize="8.2"
                    fontWeight="800"
                    fill="#6c304a"
                    opacity="0.82"
                  >
                    표적 부표 훈련 수역 (사격장)
                  </text>
                </g>
              )}

              {/* Fictional Hydrographic Soundings (explicitly game-only) */}
              <g pointerEvents="none">
                {soundings.map((s, i) => (
                  <text
                    key={i}
                    x={s.x}
                    y={s.z}
                    textAnchor="middle"
                    fontSize={s.shoal ? '6.6' : '6.3'}
                    fontStyle="italic"
                    fontWeight={s.shoal ? '700' : '600'}
                    fill={s.shoal ? '#1d566c' : '#3a6a80'}
                    opacity={s.shoal ? 0.72 : 0.56}
                  >
                    {s.depth}
                  </text>
                ))}
              </g>

              {/* Playable Operational Area Border (±arenaLimit) */}
              <g pointerEvents="none">
                <rect
                  x={-lim}
                  y={-lim}
                  width={lim * 2}
                  height={lim * 2}
                  fill="none"
                  stroke="#18435a"
                  strokeWidth="1.6"
                  strokeDasharray="12 5 2 5"
                />
                <rect
                  x={-lim - 2.6}
                  y={-lim - 2.6}
                  width={(lim + 2.6) * 2}
                  height={(lim + 2.6) * 2}
                  fill="none"
                  stroke="#18435a"
                  strokeWidth="0.55"
                  opacity="0.48"
                />
                <text
                  x={0}
                  y={-lim - 6.5}
                  textAnchor="middle"
                  fontSize="7.4"
                  fontWeight="800"
                  fill="#18435a"
                  letterSpacing="1.1"
                >
                  작전 해역 경계 ({(lim * 0.2).toFixed(1)} km ×{' '}
                  {(lim * 0.2).toFixed(1)} km)
                </text>
              </g>

              {/* Ornate Magenta Nautical Compass Rose (True North) */}
              <g
                transform="translate(0, -168)"
                pointerEvents="none"
                opacity="0.74"
              >
                <circle
                  cx="0"
                  cy="0"
                  r="31"
                  fill="#f6efe0"
                  fillOpacity="0.22"
                  stroke="#8d3b5c"
                  strokeWidth="1.1"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="26.5"
                  fill="none"
                  stroke="#8d3b5c"
                  strokeWidth="0.65"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="14.5"
                  fill="none"
                  stroke="#8d3b5c"
                  strokeWidth="0.6"
                  strokeDasharray="2 2"
                />
                {compassTicks.map((t) => {
                  const rad = ((t.deg - 90) * Math.PI) / 180
                  const rOut = 31
                  const rIn = t.cardinal ? 23.5 : t.major ? 25.5 : 28.5
                  return (
                    <line
                      key={t.deg}
                      x1={Math.cos(rad) * rIn}
                      y1={Math.sin(rad) * rIn}
                      x2={Math.cos(rad) * rOut}
                      y2={Math.sin(rad) * rOut}
                      stroke="#8d3b5c"
                      strokeWidth={t.cardinal ? 1.15 : t.major ? 0.85 : 0.45}
                    />
                  )
                })}
                {[45, 135, 225, 315].map((ang) => (
                  <polygon
                    key={ang}
                    points="0,-16 2.6,-2.6 0,0 -2.6,-2.6"
                    fill="#8d3b5c"
                    opacity="0.45"
                    transform={`rotate(${ang})`}
                  />
                ))}
                {[0, 90, 180, 270].map((ang) => (
                  <g key={ang} transform={`rotate(${ang})`}>
                    <polygon points="0,-24.5 3.6,-3.6 0,0" fill="#8d3b5c" />
                    <polygon
                      points="0,-24.5 -3.6,-3.6 0,0"
                      fill="#f6efe0"
                      stroke="#8d3b5c"
                      strokeWidth="0.65"
                    />
                  </g>
                ))}
                <polygon points="0,-35.5 3.1,-29.5 -3.1,-29.5" fill="#8d3b5c" />
                <text
                  x="0"
                  y="-37.2"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="900"
                  fill="#7a2949"
                >
                  북 N
                </text>
                <text
                  x="35.5"
                  y="2.6"
                  textAnchor="start"
                  fontSize="6.8"
                  fontWeight="800"
                  fill="#8d3b5c"
                >
                  동
                </text>
                <text
                  x="0"
                  y="38.5"
                  textAnchor="middle"
                  fontSize="6.8"
                  fontWeight="800"
                  fill="#8d3b5c"
                >
                  남
                </text>
                <text
                  x="-35.5"
                  y="2.6"
                  textAnchor="end"
                  fontSize="6.8"
                  fontWeight="800"
                  fill="#8d3b5c"
                >
                  서
                </text>
                <circle
                  cx="0"
                  cy="0"
                  r="2.2"
                  fill="#f6efe0"
                  stroke="#8d3b5c"
                  strokeWidth="1"
                />
              </g>

              {/* Chart Scale Bar & Game-Only Cartouche in Bottom Open Margin */}
              <g transform={`translate(0, ${lim + 34})`} pointerEvents="none">
                <rect
                  x="-106"
                  y="-15"
                  width="212"
                  height="30"
                  rx="3"
                  fill="#f6efe0"
                  fillOpacity="0.9"
                  stroke="#295066"
                  strokeWidth="0.95"
                />
                <text
                  x="-98"
                  y="-3.5"
                  fontSize="6.9"
                  fontWeight="800"
                  fill="#173247"
                >
                  거리 축척 (km) · 가상 수심(m) 게임 전용
                </text>
                <g transform="translate(-98, 2.5)">
                  <rect x="0" y="0" width="25" height="4.4" fill="#173247" />
                  <rect
                    x="25"
                    y="0"
                    width="25"
                    height="4.4"
                    fill="#f6efe0"
                    stroke="#173247"
                    strokeWidth="0.7"
                  />
                  <rect x="50" y="0" width="50" height="4.4" fill="#173247" />
                  <text
                    x="0"
                    y="10.8"
                    fontSize="5.8"
                    fontWeight="700"
                    fill="#173247"
                  >
                    0
                  </text>
                  <text
                    x="50"
                    y="10.8"
                    textAnchor="middle"
                    fontSize="5.8"
                    fontWeight="700"
                    fill="#173247"
                  >
                    5 km
                  </text>
                  <text
                    x="100"
                    y="10.8"
                    textAnchor="middle"
                    fontSize="5.8"
                    fontWeight="700"
                    fill="#173247"
                  >
                    10 km
                  </text>
                </g>
                <g transform="translate(88, 0)">
                  <line
                    x1="0"
                    y1="8"
                    x2="0"
                    y2="-8"
                    stroke="#173247"
                    strokeWidth="1.2"
                  />
                  <polygon points="0,-10 3.2,-4 -3.2,-4" fill="#173247" />
                  <text
                    x="0"
                    y="-11.5"
                    textAnchor="middle"
                    fontSize="5.8"
                    fontWeight="900"
                    fill="#173247"
                  >
                    N
                  </text>
                </g>
              </g>

              {/* Weather Wind/Drift Streamlines across the sea when storm or typhoon */}
              {driftMag > 0 && (
                <g
                  pointerEvents="none"
                  opacity={weather === 'typhoon' ? 0.62 : 0.44}
                >
                  {windAnchors.map(([wx, wz], idx) => (
                    <g
                      key={idx}
                      transform={`translate(${wx}, ${wz}) rotate(${driftSvgDeg.toFixed(1)})`}
                    >
                      <line
                        x1="-22"
                        y1="0"
                        x2="18"
                        y2="0"
                        stroke="#1b5470"
                        strokeWidth={weather === 'typhoon' ? 1.5 : 1.15}
                        strokeDasharray="10 6"
                        className={
                          weather === 'typhoon'
                            ? 'navchart-anim-wind--fast'
                            : 'navchart-anim-wind'
                        }
                      />
                      <polygon points="22,0 14,-3.8 14,3.8" fill="#1b5470" />
                      <line
                        x1="-22"
                        y1="0"
                        x2="-26"
                        y2="-5.2"
                        stroke="#1b5470"
                        strokeWidth="1.2"
                      />
                      {weather === 'typhoon' && (
                        <line
                          x1="-17"
                          y1="0"
                          x2="-21"
                          y2="-5.2"
                          stroke="#1b5470"
                          strokeWidth="1.2"
                        />
                      )}
                    </g>
                  ))}
                </g>
              )}

              {/* Subtle fog mist overlay when weather === 'fog' */}
              {weather === 'fog' && (
                <rect
                  x={-outer}
                  y={-outer}
                  width={outer * 2}
                  height={outer * 2}
                  fill="url(#navchart-fog)"
                  pointerEvents="none"
                />
              )}

              {/* LAYER 1 · SMOKE. Translucent drifting circles at exact sim coords, under every ring and ship */}
              {smokes.length > 0 && (
                <g pointerEvents="none">
                  {smokes.map((s, idx) => {
                    const fadeIn = Math.min(1, s.age / 0.35)
                    const fadeOut = Math.min(
                      1,
                      Math.max(0, (SMOKE_DURATION - s.age) / 2.2),
                    )
                    const op = Math.max(0.08, Math.min(1, fadeIn * fadeOut))
                    const isFoeSmoke = isDuel && s.team !== b.team
                    const r = Math.max(4, s.radius)
                    return (
                      <g
                        key={idx}
                        transform={`translate(${s.x.toFixed(1)}, ${s.z.toFixed(1)})`}
                        opacity={op.toFixed(2)}
                      >
                        <circle
                          cx="0"
                          cy="0"
                          r={r}
                          fill={
                            isFoeSmoke
                              ? 'url(#navchart-smoke-foe)'
                              : 'url(#navchart-smoke-ally)'
                          }
                        />
                        <circle
                          cx={(-r * 0.24).toFixed(1)}
                          cy={(-r * 0.16).toFixed(1)}
                          r={(r * 0.44).toFixed(1)}
                          fill="#f7fafb"
                          fillOpacity="0.22"
                        />
                        <circle
                          cx={(r * 0.22).toFixed(1)}
                          cy={(r * 0.18).toFixed(1)}
                          r={(r * 0.38).toFixed(1)}
                          fill="#f7fafb"
                          fillOpacity="0.18"
                        />
                        <circle
                          cx="0"
                          cy="0"
                          r={r}
                          fill="none"
                          stroke={isFoeSmoke ? '#825753' : '#3f6475'}
                          strokeWidth="1.25"
                          strokeDasharray="5 3.5"
                          opacity="0.82"
                        />
                      </g>
                    )
                  })}
                </g>
              )}

              {/* LAYER 2 · TACTICAL RINGS. Toggleable distance circles & gunnery range rings centered on own ship */}
              {showRings && b.hp > 0 && (
                <g pointerEvents="none">
                  {[50, 100, 150, 200].map((r) => (
                    <circle
                      key={r}
                      cx={b.x}
                      cy={b.z}
                      r={r}
                      fill="none"
                      stroke="#1f536e"
                      strokeWidth="0.75"
                      strokeDasharray="4 5"
                      opacity="0.44"
                    />
                  ))}
                  {isDuel && (
                    <>
                      <circle
                        cx={b.x}
                        cy={b.z}
                        r={myMainRange}
                        fill="none"
                        stroke="#b57a17"
                        strokeWidth="1.35"
                        strokeDasharray="10 6"
                        opacity={isNormal ? 0.85 : 0.45}
                      />
                      {mySecRange > 0 && (
                        <circle
                          cx={b.x}
                          cy={b.z}
                          r={mySecRange}
                          fill="none"
                          stroke="#2a7d96"
                          strokeWidth="1"
                          strokeDasharray="5 4"
                          opacity="0.58"
                        />
                      )}
                      {myMinRange > 0 && (
                        <circle
                          cx={b.x}
                          cy={b.z}
                          r={myMinRange}
                          fill="#b83227"
                          fillOpacity={isNormal ? 0.06 : 0.02}
                          stroke="#b83227"
                          strokeWidth="1.1"
                          strokeDasharray="4 4"
                          opacity={isNormal ? 0.8 : 0.35}
                        />
                      )}
                    </>
                  )}
                  {isAsashio && (
                    <circle
                      cx={b.x}
                      cy={b.z}
                      r={TORP_RANGE}
                      fill="none"
                      stroke="#0d8aa6"
                      strokeWidth="1.2"
                      strokeDasharray="7 5"
                      opacity={torpOutOfRange ? 0.82 : 0.56}
                    />
                  )}
                </g>
              )}

              {/* Asashio-only Subtle Cyan Three-Lane Torpedo Fan Overlay */}
              {isAsashio && sortedTorpFan.length > 0 && (
                <g pointerEvents="none" opacity={torpReload > 0 ? 0.48 : 0.92}>
                  {sortedTorpFan.length === 3 && (
                    <>
                      <polygon
                        points={`${b.x.toFixed(1)},${b.z.toFixed(1)} ${ptsAttr(sortedTorpFan)}`}
                        fill="#14a3bf"
                        fillOpacity={torpReload > 0 ? 0.045 : 0.095}
                      />
                      <polyline
                        points={ptsAttr(sortedTorpFan)}
                        fill="none"
                        stroke="#0d8aa6"
                        strokeWidth="0.9"
                        strokeDasharray="3 3"
                        opacity="0.65"
                      />
                    </>
                  )}
                  {sortedTorpFan.map(([ex, ez], idx) => {
                    const isCenter =
                      sortedTorpFan.length === 3 ? idx === 1 : idx === 0
                    const angDeg =
                      (Math.atan2(ez - b.z, ex - b.x) * 180) / Math.PI
                    return (
                      <g key={idx}>
                        <line
                          x1={b.x}
                          y1={b.z}
                          x2={ex}
                          y2={ez}
                          stroke={isCenter ? '#097c96' : '#1298b3'}
                          strokeWidth={isCenter ? 1.35 : 1.0}
                          strokeDasharray={isCenter ? '9 4' : '6 4'}
                          opacity={isCenter ? 0.8 : 0.62}
                        />
                        <g
                          transform={`translate(${ex.toFixed(1)}, ${ez.toFixed(1)}) rotate(${angDeg.toFixed(1)})`}
                        >
                          <line
                            x1="0"
                            y1="-3.2"
                            x2="0"
                            y2="3.2"
                            stroke="#097c96"
                            strokeWidth="1.2"
                            opacity="0.85"
                          />
                          <polygon
                            points="2.8,0 -2.4,-2.2 -2.4,2.2"
                            fill="#0e8fa8"
                            opacity="0.82"
                          />
                        </g>
                      </g>
                    )
                  })}
                </g>
              )}

              {/* Active radar: 7.5 km escort ring + rotating sweep (driven by Boat.radar, so it freezes on pause) */}
              {boats.map((p) => {
                if (p.hp <= 0 || !(p.radar > 0)) return null
                const ink = p.team === b.team ? '#0797a8' : '#b85046'
                const R = ESCORT_RADAR_RADIUS
                const arc = 0.95
                const age = RADAR_DURATION - p.radar
                return (
                  <g
                    key={'radar-' + p.slot}
                    className="navchart-radar"
                    transform={`translate(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`}
                    pointerEvents="none"
                    opacity={Math.min(1, p.radar / 0.6).toFixed(2)}
                  >
                    <circle
                      r={R}
                      fill={ink}
                      fillOpacity="0.09"
                      stroke={ink}
                      strokeWidth="1.7"
                    />
                    {!reduceFx && (
                      <>
                        <circle
                          r={(R * ((age / 2) % 1)).toFixed(1)}
                          fill="none"
                          stroke={ink}
                          strokeWidth="1.2"
                          opacity={(0.75 * (1 - ((age / 2) % 1))).toFixed(2)}
                        />
                        <g
                          className="navchart-radar-sweep"
                          style={{ transform: `rotate(${age * 144}deg)` }}
                        >
                          {[1, 0.66, 0.33].map((f) => (
                            <path
                              key={f}
                              d={`M 0 0 L ${R} 0 A ${R} ${R} 0 0 0 ${(R * Math.cos(arc * f)).toFixed(2)} ${(-R * Math.sin(arc * f)).toFixed(2)} Z`}
                              fill={ink}
                              fillOpacity="0.13"
                            />
                          ))}
                          <line x2={R} stroke={ink} strokeWidth="1.6" />
                        </g>
                      </>
                    )}
                  </g>
                )
              })}

              {/* Shared AA umbrellas: own ship and nearby allies */}
              {aaShips.map((p) => (
                <circle
                  key={'aa-' + p.slot}
                  cx={p.x}
                  cy={p.z}
                  r={SHIP_STATS[p.ship].aaRange}
                  fill="#3f56b5"
                  fillOpacity={p.slot === b.slot ? 0.045 : 0.02}
                  stroke={p.slot === b.slot ? '#3f51a8' : '#1d8a86'}
                  strokeWidth={p.slot === b.slot ? 1.25 : 1}
                  strokeDasharray="2.5 3.5"
                  opacity={hostileWingUp ? 0.95 : 0.62}
                  pointerEvents="none"
                />
              ))}

              {/* Shinano support deck: allies inside reload faster */}
              {supportShips.map((p) => (
                <circle
                  key={'support-' + p.slot}
                  cx={p.x}
                  cy={p.z}
                  r={SUPPORT_DECK_RADIUS}
                  fill="#e0a92e"
                  fillOpacity={p.team === b.team ? 0.07 : 0.03}
                  stroke="#c08a17"
                  strokeWidth="1.45"
                  strokeDasharray="8 4"
                  opacity={p.team === b.team ? 0.85 : 0.5}
                  pointerEvents="none"
                />
              ))}

              {/* Active fighter patrol: two fighters circle the carrier */}
              {capShips.map((p) => {
                const foe = p.team !== b.team
                const spin = reduceFx ? 0 : -p.cap * 40
                return (
                  <g
                    key={'cap-' + p.slot}
                    transform={`translate(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`}
                    pointerEvents="none"
                    opacity={Math.min(1, p.cap / 0.6).toFixed(2)}
                  >
                    <circle
                      r={CAP_RADIUS}
                      fill="#1677ff"
                      fillOpacity="0.06"
                      stroke="#1677ff"
                      strokeWidth="1.8"
                    />
                    {foe && (
                      <circle
                        r={CAP_RADIUS - 2.8}
                        fill="none"
                        stroke="#c5362b"
                        strokeWidth="0.9"
                        strokeDasharray="4 4"
                      />
                    )}
                    {[0, 180].map((turn) => (
                      <g
                        key={turn}
                        transform={`rotate(${(spin + turn).toFixed(1)}) translate(${CAP_RADIUS}, 0) rotate(90)`}
                      >
                        <PlaneGlyph
                          fill={foe ? '#f0a79c' : '#d9e9ff'}
                          stroke={foe ? '#8d1f17' : '#0c4fae'}
                        />
                      </g>
                    ))}
                  </g>
                )
              })}

              {/* Recon scan circles */}
              {reconPlanes.map((p) => (
                <circle
                  key={'scan-' + p.id}
                  cx={p.x}
                  cy={p.z}
                  r={RECON_RADIUS}
                  fill={p.team === b.team ? '#19a5c4' : '#c5503f'}
                  fillOpacity="0.035"
                  stroke={p.team === b.team ? '#1287a3' : '#b85046'}
                  strokeWidth="0.9"
                  strokeDasharray="1.5 4"
                  opacity="0.6"
                  pointerEvents="none"
                />
              ))}

              {/* Bearing line to the active target (its label is in the top layer) */}
              {activeAimPos && b.hp > 0 && (
                <g pointerEvents="none">
                  <line
                    x1={b.x}
                    y1={b.z}
                    x2={activeAimPos[0]}
                    y2={activeAimPos[1]}
                    stroke={
                      terrainBlocked
                        ? '#b83227'
                        : smokeInLine
                          ? '#466575'
                          : '#8d3b5c'
                    }
                    strokeWidth="1.25"
                    strokeDasharray={terrainBlocked ? '3 3' : '8 5'}
                    opacity="0.82"
                  />
                  {torpOutOfRange && aimDist > TORP_RANGE && (
                    <g
                      transform={`translate(${(b.x + ((activeAimPos[0] - b.x) / aimDist) * TORP_RANGE).toFixed(1)}, ${(b.z + ((activeAimPos[1] - b.z) / aimDist) * TORP_RANGE).toFixed(1)}) rotate(${((Math.atan2(activeAimPos[1] - b.z, activeAimPos[0] - b.x) * 180) / Math.PI).toFixed(1)})`}
                    >
                      <line
                        x1="0"
                        y1="-6.5"
                        x2="0"
                        y2="6.5"
                        stroke="#0d8aa6"
                        strokeWidth="1.6"
                      />
                      <circle
                        cx="0"
                        cy="0"
                        r="2.4"
                        fill="#f8f2e4"
                        stroke="#0d8aa6"
                        strokeWidth="1.2"
                      />
                    </g>
                  )}
                </g>
              )}

              {/* Dashed Plotted Course to Waypoint (b.goal) */}
              {b.goal && b.hp > 0 && (
                <g pointerEvents="none">
                  <line
                    x1={b.x}
                    y1={b.z}
                    x2={b.goal[0]}
                    y2={b.goal[1]}
                    stroke="#12508a"
                    strokeWidth="1.75"
                    strokeDasharray="7 5"
                    className="navchart-anim-course"
                  />
                  <g transform={`translate(${b.goal[0]}, ${b.goal[1]})`}>
                    <polygon
                      points="0,-6.5 6.5,0 0,6.5 -6.5,0"
                      fill="#f7f0df"
                      stroke="#12508a"
                      strokeWidth="1.5"
                    />
                    <circle cx="0" cy="0" r="2" fill="#12508a" />
                  </g>
                </g>
              )}

              {/* Tap-to-sail ink ripple feedback */}
              {tapRipple && (
                <g
                  key={tapRipple.id}
                  transform={`translate(${tapRipple.x}, ${tapRipple.z})`}
                  pointerEvents="none"
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="14"
                    fill="none"
                    stroke="#12508a"
                    className="navchart-anim-ripple"
                  />
                </g>
              )}

              {/* LAYER 3 · UNITS. Live flying shells & incoming danger circles */}
              <g pointerEvents="none">
                {shots.map((s, idx) => {
                  if (s.resolved) return null
                  const u = s.duration > 0 ? Math.min(1, s.age / s.duration) : 1
                  const sx = s.x + (s.tx - s.x) * u
                  const sz = s.z + (s.tz - s.z) * u
                  const isHostile = s.team !== b.team
                  return (
                    <g key={idx}>
                      <line
                        x1={s.x}
                        y1={s.z}
                        x2={sx}
                        y2={sz}
                        stroke={isHostile ? '#c5362b' : '#b87f1c'}
                        strokeWidth={s.caliber === 'main' ? 1.15 : 0.75}
                        strokeDasharray="3 3"
                        opacity="0.72"
                      />
                      <circle
                        cx={sx}
                        cy={sz}
                        r={s.caliber === 'main' ? 2.6 : 1.6}
                        fill={isHostile ? '#d63e31' : '#c68a1e'}
                      />
                      {isDuel && isHostile && s.caliber === 'main' && (
                        <g transform={`translate(${s.tx}, ${s.tz})`}>
                          <circle
                            cx="0"
                            cy="0"
                            r="11"
                            fill="#d63e31"
                            fillOpacity="0.16"
                            stroke="#c5362b"
                            strokeWidth="1.4"
                            strokeDasharray="4 3"
                            className="navchart-anim-pulse"
                          />
                          <circle cx="0" cy="0" r="2.2" fill="#c5362b" />
                        </g>
                      )}
                    </g>
                  )
                })}

                {crashes.map((c, idx) => (
                  <g key={idx} transform={`translate(${c.x}, ${c.z})`}>
                    <circle
                      cx="0"
                      cy="0"
                      r="10"
                      fill="none"
                      stroke="#b83227"
                      strokeWidth="1.5"
                      opacity={Math.max(0, 1 - c.age / 1.5)}
                    />
                  </g>
                ))}
              </g>

              {/* TRAINING MODE: Interactive Target Buoys */}
              {!isDuel &&
                targets.map((t, i) => {
                  const alive = t.hp > 0
                  const picked = target === i && alive
                  return (
                    <g
                      key={i}
                      transform={`translate(${t.x}, ${t.z})`}
                      data-aim-id={alive ? i : undefined}
                      className={alive ? 'navchart-target-hit' : undefined}
                      role={alive ? 'button' : undefined}
                      tabIndex={alive ? 0 : undefined}
                      aria-label={
                        alive
                          ? `표적 ${i + 1}, 남은 체력 ${t.hp}`
                          : `표적 ${i + 1} 완료`
                      }
                      onKeyDown={(e) => {
                        if (alive && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          act('aim', i)
                        }
                      }}
                    >
                      {alive && (
                        <circle cx="0" cy="0" r="18" fill="transparent" />
                      )}
                      <circle
                        cx="0"
                        cy="0"
                        r="13.5"
                        fill="none"
                        className="navchart-focus-ring"
                      />
                      {picked && (
                        <circle
                          cx="0"
                          cy="0"
                          r="14.5"
                          fill="none"
                          stroke="#8d3b5c"
                          strokeWidth="1.8"
                          strokeDasharray="5 3"
                          className="navchart-anim-pulse"
                        />
                      )}
                      {alive ? (
                        <>
                          <circle
                            cx="0"
                            cy="0"
                            r="8.5"
                            fill="#d64a38"
                            fillOpacity="0.16"
                            stroke="#b83227"
                            strokeWidth="1.15"
                          />
                          <polygon
                            points="0,-9.5 5.2,3.5 -5.2,3.5"
                            fill="#d64a38"
                            stroke="#591812"
                            strokeWidth="1"
                          />
                          <circle
                            cx="0"
                            cy="3.5"
                            r="2.6"
                            fill="#f7eed9"
                            stroke="#591812"
                            strokeWidth="0.9"
                          />
                          <g transform="translate(0, 11)">
                            {[0, 1, 2].map((pip) => (
                              <circle
                                key={pip}
                                cx={(pip - 1) * 5.2}
                                cy="0"
                                r="1.9"
                                fill={pip < t.hp ? '#c63b2f' : '#efe5cc'}
                                stroke="#5a241f"
                                strokeWidth="0.7"
                              />
                            ))}
                          </g>
                          <text
                            x="0"
                            y="-13"
                            textAnchor="middle"
                            fontSize="7.4"
                            fontWeight="800"
                            fill={picked ? '#7b2246' : '#85241b'}
                          >
                            표적 {i + 1}
                          </text>
                        </>
                      ) : (
                        <g opacity="0.52">
                          <line
                            x1="-4.5"
                            y1="-4.5"
                            x2="4.5"
                            y2="4.5"
                            stroke="#526977"
                            strokeWidth="1.4"
                          />
                          <line
                            x1="4.5"
                            y1="-4.5"
                            x2="-4.5"
                            y2="4.5"
                            stroke="#526977"
                            strokeWidth="1.4"
                          />
                          <text
                            x="0"
                            y="12"
                            textAnchor="middle"
                            fontSize="6.6"
                            fontWeight="700"
                            fill="#4a6372"
                          >
                            완료
                          </text>
                        </g>
                      )}
                    </g>
                  )
                })}

              {/* Ships: Allies, Enemies, and Own Ship */}
              {boats.map((p) => {
                const isSelf = p.slot === b.slot
                const isFoe = p.team !== b.team
                const alive = p.hp > 0
                const picked = isDuel && isFoe && alive && target === p.slot
                const deg = (p.yaw * 180) / Math.PI
                const speedRatio = Math.min(1, p.speed / FULL_SPEED)
                const wakeLen = 8 + speedRatio * 20
                const meta = SHIP_META[p.ship]
                const radarPing =
                  isDuel &&
                  isFoe &&
                  alive &&
                  !!radarSource &&
                  smokeBetween(w, b.x, b.z, p.x, p.z)

                if (!alive) {
                  return (
                    <g
                      key={p.slot}
                      transform={`translate(${p.x}, ${p.z})`}
                      pointerEvents="none"
                      opacity="0.55"
                    >
                      <line
                        x1="-6"
                        y1="0"
                        x2="6"
                        y2="0"
                        stroke="#3c4c57"
                        strokeWidth="1.4"
                      />
                      <line
                        x1="-2.5"
                        y1="-3"
                        x2="-2.5"
                        y2="3"
                        stroke="#3c4c57"
                        strokeWidth="1.1"
                      />
                      <line
                        x1="2.5"
                        y1="-3"
                        x2="2.5"
                        y2="3"
                        stroke="#3c4c57"
                        strokeWidth="1.1"
                      />
                    </g>
                  )
                }

                return (
                  <g
                    key={p.slot}
                    transform={`translate(${p.x}, ${p.z})`}
                    data-aim-id={isDuel && isFoe ? p.slot : undefined}
                    className={
                      isDuel && isFoe ? 'navchart-target-hit' : undefined
                    }
                    role={isDuel && isFoe ? 'button' : undefined}
                    tabIndex={isDuel && isFoe ? 0 : undefined}
                    aria-label={
                      isDuel && isFoe
                        ? `적함 ${meta.name}, 내구도 ${p.hp}/${p.maxHp}`
                        : undefined
                    }
                    onKeyDown={(e) => {
                      if (
                        isDuel &&
                        isFoe &&
                        (e.key === 'Enter' || e.key === ' ')
                      ) {
                        e.preventDefault()
                        act('aim', p.slot)
                      }
                    }}
                  >
                    {isDuel && isFoe && (
                      <circle cx="0" cy="0" r="19" fill="transparent" />
                    )}
                    <circle
                      cx="0"
                      cy="0"
                      r="15"
                      fill="none"
                      className="navchart-focus-ring"
                    />

                    {isSelf && (
                      <circle
                        cx="0"
                        cy="0"
                        r="16.5"
                        fill="#145994"
                        fillOpacity="0.09"
                        stroke="#b98324"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                    )}

                    {radarPing && (
                      <circle
                        r="13"
                        fill="none"
                        stroke="#0797a8"
                        strokeWidth="1.7"
                        className={
                          reduceFx
                            ? 'navchart-radar-ping'
                            : 'navchart-radar-ping navchart-anim-pulse'
                        }
                      />
                    )}

                    {isFoe && isReconSpotted(w, b.team, p.x, p.z) && (
                      <g fill="none" strokeLinejoin="round">
                        <polygon
                          points="0,-15.5 15.5,0 0,15.5 -15.5,0"
                          stroke="#e3ae2b"
                          strokeWidth="2.6"
                        />
                        <polygon
                          points="0,-15.5 15.5,0 0,15.5 -15.5,0"
                          stroke="#08a5c4"
                          strokeWidth="1.2"
                        />
                      </g>
                    )}

                    {picked && (
                      <g className="navchart-anim-pulse">
                        <circle
                          cx="0"
                          cy="0"
                          r="17"
                          fill="none"
                          stroke="#b83227"
                          strokeWidth="1.8"
                          strokeDasharray="6 3"
                        />
                        <line
                          x1="-21"
                          y1="0"
                          x2="-15"
                          y2="0"
                          stroke="#b83227"
                          strokeWidth="1.4"
                        />
                        <line
                          x1="15"
                          y1="0"
                          x2="21"
                          y2="0"
                          stroke="#b83227"
                          strokeWidth="1.4"
                        />
                        <line
                          x1="0"
                          y1="-21"
                          x2="0"
                          y2="-15"
                          stroke="#b83227"
                          strokeWidth="1.4"
                        />
                        <line
                          x1="0"
                          y1="15"
                          x2="0"
                          y2="21"
                          stroke="#b83227"
                          strokeWidth="1.4"
                        />
                      </g>
                    )}

                    {/* Rotated ship orientation, animated wake & bow heading vector */}
                    <g transform={`rotate(${deg.toFixed(2)})`}>
                      {speedRatio > 0.05 && (
                        <g
                          stroke={isFoe ? '#b85046' : '#2a779e'}
                          strokeWidth="1.05"
                          strokeDasharray="4 3"
                          opacity={0.45 + speedRatio * 0.4}
                          className="navchart-anim-wake"
                        >
                          <line
                            x1={-11}
                            y1={-1.8}
                            x2={-11 - wakeLen}
                            y2={-4.6 - speedRatio * 3}
                          />
                          <line
                            x1={-11}
                            y1={1.8}
                            x2={-11 - wakeLen}
                            y2={4.6 + speedRatio * 3}
                          />
                        </g>
                      )}

                      <line
                        x1="13"
                        y1="0"
                        x2={isSelf ? 32 : 24}
                        y2="0"
                        stroke={
                          isFoe ? '#b83227' : isSelf ? '#12508a' : '#1b7899'
                        }
                        strokeWidth={isSelf ? 1.25 : 0.95}
                        strokeDasharray="2.5 2.5"
                        opacity="0.78"
                      />
                      <polygon
                        points={
                          isSelf ? '34,0 29,-2.4 29,2.4' : '26,0 22,-2 22,2'
                        }
                        fill={
                          isFoe ? '#b83227' : isSelf ? '#12508a' : '#1b7899'
                        }
                        opacity="0.82"
                      />

                      <ShipSilhouette
                        ship={p.ship}
                        fill={
                          isFoe ? '#d84b3e' : isSelf ? '#fdfaf2' : '#3296ba'
                        }
                        stroke={
                          isFoe ? '#6d1711' : isSelf ? '#124a80' : '#0f4961'
                        }
                        isSelf={isSelf}
                      />
                    </g>

                    {p.flight > 0 && (
                      <circle
                        cx="0"
                        cy="0"
                        r="25"
                        fill="none"
                        stroke="#2a799e"
                        strokeWidth="0.9"
                        strokeDasharray="2 4"
                        opacity="0.65"
                      />
                    )}
                  </g>
                )
              })}

              {/* Active Torpedo Wakes, Contrasting Danger Vectors & Resolved Impacts */}
              {torpedoes.length > 0 && (
                <g pointerEvents="none">
                  {torpedoes.map((t, idx) => {
                    const isHostile = isDuel && t.team !== b.team
                    if (t.resolved) {
                      const prog = Math.min(1, Math.max(0, t.age / 0.65))
                      const alpha = Math.max(0, 1 - prog)
                      return (
                        <g
                          key={idx}
                          transform={`translate(${t.x.toFixed(1)}, ${t.z.toFixed(1)})`}
                          opacity={alpha.toFixed(2)}
                        >
                          {t.hit ? (
                            <>
                              <circle
                                cx="0"
                                cy="0"
                                r={(4 + prog * 14).toFixed(1)}
                                fill="#e86a2c"
                                fillOpacity="0.24"
                                stroke="#c62828"
                                strokeWidth="1.7"
                              />
                              <circle
                                cx="0"
                                cy="0"
                                r={(2.5 + prog * 6).toFixed(1)}
                                fill="#f6c144"
                                fillOpacity="0.72"
                              />
                            </>
                          ) : (
                            <circle
                              cx="0"
                              cy="0"
                              r={(3 + prog * 8).toFixed(1)}
                              fill="none"
                              stroke="#3b7487"
                              strokeWidth="1.1"
                              strokeDasharray="2.5 2.5"
                            />
                          )}
                        </g>
                      )
                    }

                    const spd = Math.hypot(t.vx, t.vz)
                    const deg =
                      spd > 0.001 ? (Math.atan2(t.vz, t.vx) * 180) / Math.PI : 0
                    const wakeLen = Math.min(
                      36,
                      Math.max(8, Math.min(t.age * spd, 8 + t.age * 11)),
                    )
                    const bodyFill = isHostile ? '#e02424' : '#088ca8'
                    const bodyStroke = isHostile ? '#5e0b0b' : '#053b4a'
                    const dangerStroke = isHostile ? '#d11f26' : '#0a7a94'

                    return (
                      <g
                        key={idx}
                        transform={`translate(${t.x.toFixed(1)}, ${t.z.toFixed(1)})`}
                      >
                        {isHostile && (
                          <circle
                            cx="0"
                            cy="0"
                            r="9.5"
                            fill="#e02424"
                            fillOpacity="0.14"
                            stroke="#d11f26"
                            strokeWidth="1.35"
                            strokeDasharray="3.5 2.5"
                            className="navchart-anim-pulse"
                          />
                        )}
                        <g transform={`rotate(${deg.toFixed(1)})`}>
                          {/* Frothy moving torpedo wake */}
                          <line
                            x1="-4"
                            y1="0"
                            x2={(-4 - wakeLen).toFixed(1)}
                            y2="0"
                            stroke="#ffffff"
                            strokeWidth={isHostile ? 2.8 : 2.3}
                            strokeLinecap="round"
                            opacity="0.82"
                          />
                          <line
                            x1="-4"
                            y1="0"
                            x2={(-4 - wakeLen).toFixed(1)}
                            y2="0"
                            stroke={dangerStroke}
                            strokeWidth="1.15"
                            strokeDasharray="4 3"
                            opacity="0.88"
                            className="navchart-anim-wake"
                          />
                          {/* Contrasting forward moving-heading vector */}
                          <line
                            x1="5.5"
                            y1="0"
                            x2={isHostile ? 26 : 16}
                            y2="0"
                            stroke={dangerStroke}
                            strokeWidth={isHostile ? 1.55 : 1.15}
                            strokeDasharray={isHostile ? '4 2.5' : '3 2.5'}
                            opacity={isHostile ? 0.95 : 0.85}
                          />
                          <polygon
                            points={
                              isHostile
                                ? '29.5,0 23.5,-3 23.5,3'
                                : '19,0 14.5,-2.3 14.5,2.3'
                            }
                            fill={dangerStroke}
                          />
                          {/* Slender torpedo silhouette */}
                          <path
                            d="M 5.4 0 L 1.6 -1.8 L -4.8 -1.3 L -5.6 0 L -4.8 1.3 L 1.6 1.8 Z"
                            fill={bodyFill}
                            stroke={bodyStroke}
                            strokeWidth="0.9"
                            strokeLinejoin="round"
                          />
                          <circle
                            cx="3.4"
                            cy="0"
                            r="0.9"
                            fill={isHostile ? '#ffe169' : '#d6fbff'}
                          />
                        </g>
                      </g>
                    )
                  })}
                </g>
              )}

              {/* Airstrikes: launch point → live wing → drop point */}
              {airstrikes.map((a) => {
                const foe = a.team !== b.team
                const ink = foe ? '#d63e31' : '#0a93b5'
                const dark = foe ? '#7a1710' : '#064c60'
                if (a.resolved) {
                  const prog = Math.min(
                    1,
                    Math.max(0, (a.age - a.duration) / 1.2),
                  )
                  return (
                    <g
                      key={'strike-' + a.id}
                      transform={`translate(${a.tx.toFixed(1)}, ${a.tz.toFixed(1)})`}
                      opacity={(1 - prog).toFixed(2)}
                      pointerEvents="none"
                    >
                      <circle
                        r={(5 + prog * 13).toFixed(1)}
                        fill={a.result === 'hit' ? '#f0a13a' : 'none'}
                        fillOpacity="0.28"
                        stroke={a.result === 'hit' ? '#c62828' : ink}
                        strokeWidth="1.6"
                        strokeDasharray={a.result === 'hit' ? undefined : '3 3'}
                      />
                      {a.result === 'shotdown' && (
                        <path
                          d="M -4 -4 L 4 4 M 4 -4 L -4 4"
                          stroke={dark}
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  )
                }
                const pos = airstrikePosition(a)
                const deg =
                  (Math.atan2(a.tz - a.z, a.tx - a.x) * 180) / Math.PI
                return (
                  <g key={'strike-' + a.id} pointerEvents="none">
                    <line
                      x1={a.x}
                      y1={a.z}
                      x2={pos.x}
                      y2={pos.z}
                      stroke={ink}
                      strokeWidth="1"
                      strokeDasharray="2 4"
                      opacity="0.55"
                    />
                    <line
                      x1={pos.x}
                      y1={pos.z}
                      x2={a.tx}
                      y2={a.tz}
                      stroke={ink}
                      strokeWidth="1.5"
                      strokeDasharray="7 5"
                      className={reduceFx ? undefined : 'navchart-anim-course'}
                    />
                    <g
                      transform={`translate(${a.tx.toFixed(1)}, ${a.tz.toFixed(1)})`}
                    >
                      <circle
                        r="12"
                        fill={ink}
                        fillOpacity="0.14"
                        stroke={ink}
                        strokeWidth="1.7"
                        strokeDasharray="5 3"
                        className={reduceFx ? undefined : 'navchart-anim-pulse'}
                      />
                      <circle r="2" fill={ink} />
                    </g>
                    <g
                      transform={`translate(${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}) rotate(${deg.toFixed(1)})`}
                    >
                      {(a.planesLeft > 1 ? [-5.6, 5.6] : [0]).map((off) => (
                        <g key={off} transform={`translate(0, ${off})`}>
                          <PlaneGlyph fill={ink} stroke={dark} />
                        </g>
                      ))}
                    </g>
                  </g>
                )
              })}

              {/* AA bursts around intercepted wings */}
              {aaBursts.map((burst, idx) => (
                <circle
                  key={'aa-burst-' + idx}
                  cx={burst.x}
                  cy={burst.z}
                  r={(1.4 + burst.age * 5).toFixed(1)}
                  fill="#4a4f5c"
                  opacity={Math.max(0, 0.7 - burst.age * 1.2).toFixed(2)}
                  pointerEvents="none"
                />
              ))}

              {/* Recon floatplanes */}
              {reconPlanes.map((p) => (
                <g
                  key={'recon-' + p.id}
                  transform={`translate(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) rotate(${reconDeg(p).toFixed(1)})`}
                  pointerEvents="none"
                >
                  <PlaneGlyph
                    floats
                    fill={p.team === b.team ? '#fdf3cf' : '#f3b3a8'}
                    stroke={p.team === b.team ? '#0b6f86' : '#8d1f17'}
                  />
                </g>
              ))}

              {/* LAYER 4 · LABELS. Every ring, smoke, course, bearing text and ship nameplate sits above all ship & plane drawings */}
              <g pointerEvents="none" fontWeight="800">
                {smokeLabels.map((l) => (
                  <text
                    key={l.key}
                    className="navchart-halo"
                    x={l.box.x.toFixed(1)}
                    y={(l.box.z + 6.4 * 0.35).toFixed(1)}
                    textAnchor="middle"
                    fontSize="6.4"
                    fill={l.fill}
                  >
                    {l.text}
                  </text>
                ))}

                {showRings && b.hp > 0 && (
                  <>
                    {[50, 100, 150, 200].map((r) => (
                      <text
                        key={r}
                        className="navchart-halo"
                        x={b.x + 3}
                        y={b.z - r - 2.5}
                        fontSize="6.4"
                        fill="#1f536e"
                      >
                        {(r * 0.1).toFixed(0)}km
                      </text>
                    ))}
                    {isDuel && (
                      <text
                        className="navchart-halo"
                        x={b.x + myMainRange * 0.68}
                        y={b.z - myMainRange * 0.72}
                        fontSize="6.8"
                        fill="#8f5d0c"
                      >
                        {isCarrier ? '작전 반경' : '주포'} {fmtKm(myMainRange)}
                        km
                      </text>
                    )}
                    {isAsashio && (
                      <text
                        className="navchart-halo"
                        x={b.x - TORP_RANGE * 0.68}
                        y={b.z - TORP_RANGE * 0.72}
                        textAnchor="end"
                        fontSize="6.7"
                        fill="#0a6b82"
                      >
                        어뢰 {fmtKm(TORP_RANGE)}km
                      </text>
                    )}
                  </>
                )}

                {aaShips.map((p) => {
                  const r = SHIP_STATS[p.ship].aaRange
                  const [lx, lz] = aaLabelPos(p)
                  return (
                    <text
                      key={'aa-label-' + p.slot}
                      className="navchart-halo"
                      x={lx}
                      y={lz}
                      textAnchor="middle"
                      fontSize="6.4"
                      fill={p.slot === b.slot ? '#33438f' : '#126b68'}
                    >
                      {p.slot === b.slot ? '' : `${SHIP_META[p.ship].name} `}
                      대공 {fmtKm(r)}km
                    </text>
                  )
                })}

                {supportShips.map((p) => {
                  const [lx, lz] = supportLabelPos(p)
                  return (
                    <text
                      key={'support-label-' + p.slot}
                      className="navchart-halo"
                      x={lx}
                      y={lz}
                      textAnchor="middle"
                      fontSize="6.4"
                      fill={p.team === b.team ? '#80590a' : '#8d1f17'}
                    >
                      {p.team === b.team ? '' : '적 '}지원 갑판{' '}
                      {fmtKm(SUPPORT_DECK_RADIUS)}km
                    </text>
                  )
                })}

                {capShips.map((p) => (
                  <text
                    key={'cap-label-' + p.slot}
                    className="navchart-halo"
                    x={p.x}
                    y={p.z + CAP_RADIUS + 8.5}
                    textAnchor="middle"
                    fontSize="6.7"
                    fill={p.team === b.team ? '#0c4fae' : '#8d1f17'}
                  >
                    {p.team === b.team ? '' : '적 '}전투기 초계{' '}
                    {fmtKm(CAP_RADIUS)}km · {Math.ceil(p.cap)}초
                  </text>
                ))}

                {boats.map((p) =>
                  p.hp > 0 && p.radar > 0 ? (
                    <text
                      key={'radar-label-' + p.slot}
                      className="navchart-halo"
                      x={p.x}
                      y={p.z - ESCORT_RADAR_RADIUS - 3.5}
                      textAnchor="middle"
                      fontSize="6.7"
                      fill={p.team === b.team ? '#067684' : '#8d3a31'}
                    >
                      레이더 엄호 {fmtKm(ESCORT_RADAR_RADIUS)}km ·{' '}
                      {Math.ceil(p.radar)}초
                    </text>
                  ) : null,
                )}

                {/* Ship nameplates & HP bars rendered above all ship & plane icons */}
                {boats.map((p) => {
                  const isSelf = p.slot === b.slot
                  const isFoe = p.team !== b.team
                  const meta = SHIP_META[p.ship]
                  if (p.hp <= 0) {
                    return (
                      <text
                        key={'ship-label-' + p.slot}
                        x={p.x}
                        y={p.z + 10.5}
                        textAnchor="middle"
                        fontSize="6.5"
                        fontWeight="700"
                        fill="#425563"
                        opacity="0.55"
                      >
                        침몰 ({meta.name})
                      </text>
                    )
                  }
                  return (
                    <g
                      key={'ship-label-' + p.slot}
                      transform={`translate(${p.x}, ${p.z + 18.5})`}
                    >
                      <rect
                        x="-26"
                        y="-5.5"
                        width="52"
                        height={isDuel ? 14.5 : 11}
                        rx="3"
                        fill="#f8f2e4"
                        fillOpacity="0.9"
                        stroke={
                          isFoe ? '#b83227' : isSelf ? '#12508a' : '#1c6d8a'
                        }
                        strokeWidth="0.7"
                      />
                      <text
                        x="0"
                        y="2.4"
                        textAnchor="middle"
                        fontSize="6.7"
                        fontWeight="800"
                        fill={
                          isFoe ? '#8d1f17' : isSelf ? '#0f3d69' : '#13536b'
                        }
                      >
                        {isSelf
                          ? `기함 ${meta.name}`
                          : isFoe
                            ? `적 ${meta.name}`
                            : `아군 ${meta.name}`}
                      </text>
                      {isDuel && (
                        <g transform="translate(-20, 5.2)">
                          <rect
                            x="0"
                            y="0"
                            width="40"
                            height="2.4"
                            rx="1"
                            fill="#d9cfb8"
                          />
                          <rect
                            x="0"
                            y="0"
                            width={Math.max(0, (p.hp / p.maxHp) * 40)}
                            height="2.4"
                            rx="1"
                            fill={isFoe ? '#cc3b2e' : '#1b6eb2'}
                          />
                        </g>
                      )}
                    </g>
                  )
                })}

                {/* Strike & recon timers beside their planes, with a leader when pushed further out */}
                {planeLabels.map((l) => (
                  <g key={l.key}>
                    {l.box.gap > 8 && (
                      <line
                        x1={l.x}
                        y1={l.z}
                        x2={Math.max(
                          l.box.x - l.box.hw,
                          Math.min(l.box.x + l.box.hw, l.x),
                        )}
                        y2={Math.max(
                          l.box.z - l.box.hh,
                          Math.min(l.box.z + l.box.hh, l.z),
                        )}
                        stroke={l.fill}
                        strokeWidth="0.8"
                        opacity="0.7"
                      />
                    )}
                    <text
                      className="navchart-halo"
                      x={l.box.x.toFixed(1)}
                      y={(l.box.z + l.size * 0.35).toFixed(1)}
                      textAnchor="middle"
                      fontSize={l.size}
                      fill={l.fill}
                    >
                      {l.text}
                    </text>
                  </g>
                ))}

                {b.goal && b.hp > 0 && (
                  <text
                    className="navchart-halo"
                    x={b.goal[0]}
                    y={b.goal[1] - 10}
                    textAnchor="middle"
                    fontSize="7"
                    fill="#0f4273"
                  >
                    침로 {fmtBearing(goalBearingDeg)} · {fmtKm(goalDist)}km
                  </text>
                )}

                  {aimPlatePos && (
                    <g
                      transform={`translate(${aimPlatePos[0].toFixed(1)}, ${aimPlatePos[1].toFixed(1)})`}
                    >
                      <rect
                        x="-32"
                        y="-7.5"
                        width="64"
                        height="14.5"
                        rx="7"
                        fill="#f8f2e4"
                        fillOpacity="0.94"
                        stroke={terrainBlocked ? '#b83227' : '#8d3b5c'}
                        strokeWidth="0.9"
                      />
                      <text
                        x="0"
                        y="2.3"
                        textAnchor="middle"
                        fontSize="6.7"
                        fontWeight="800"
                        fill={terrainBlocked ? '#9e231a' : '#732947'}
                      >
                        {fmtBearing(aimBearingDeg)} ·{' '}
                        {(aimDist * 0.1).toFixed(1)}
                        km
                      </text>
                      {(torpOutOfRange || smokeInLine) && (
                        <g transform="translate(0, 14)">
                          <rect
                            x="-37"
                            y="-6.2"
                            width="74"
                            height="12.4"
                            rx="6"
                            fill="#f8f2e4"
                            fillOpacity="0.94"
                            stroke={torpOutOfRange ? '#b83227' : '#466575'}
                            strokeWidth="0.85"
                          />
                          <text
                            x="0"
                            y="2.2"
                            textAnchor="middle"
                            fontSize="6.1"
                            fontWeight="800"
                            fill={torpOutOfRange ? '#9e231a' : '#2d4d5e'}
                          >
                            {torpOutOfRange
                              ? '어뢰 사거리 밖'
                              : '연막 차폐 · 명중↓'}
                          </text>
                        </g>
                      )}
                    </g>
                  )}
              </g>
            </g>

            {/* ==================== GRADUATED NAUTICAL NEATLINE MARGINS ==================== */}
            <g pointerEvents="none">
              <rect
                x={-outer}
                y={-outer}
                width={outer * 2}
                height={outer * 2}
                fill="none"
                stroke="#173247"
                strokeWidth="1.6"
              />
              <rect
                x={-outer - 6}
                y={-outer - 6}
                width={(outer + 6) * 2}
                height={(outer + 6) * 2}
                fill="none"
                stroke="#173247"
                strokeWidth="1.0"
              />

              {neatSegments.map((seg, i) => (
                <g key={i}>
                  <rect
                    x={seg.from}
                    y={-outer - 6}
                    width={seg.to - seg.from}
                    height={6}
                    fill={seg.dark ? '#1c3e55' : '#f6efe0'}
                    stroke="#173247"
                    strokeWidth="0.6"
                  />
                  <rect
                    x={seg.from}
                    y={outer}
                    width={seg.to - seg.from}
                    height={6}
                    fill={seg.dark ? '#1c3e55' : '#f6efe0'}
                    stroke="#173247"
                    strokeWidth="0.6"
                  />
                  <rect
                    x={-outer - 6}
                    y={seg.from}
                    width={6}
                    height={seg.to - seg.from}
                    fill={seg.dark ? '#1c3e55' : '#f6efe0'}
                    stroke="#173247"
                    strokeWidth="0.6"
                  />
                  <rect
                    x={outer}
                    y={seg.from}
                    width={6}
                    height={seg.to - seg.from}
                    fill={seg.dark ? '#1c3e55' : '#f6efe0'}
                    stroke="#173247"
                    strokeWidth="0.6"
                  />
                </g>
              ))}

              {(
                [
                  [-outer - 6, -outer - 6],
                  [outer, -outer - 6],
                  [-outer - 6, outer],
                  [outer, outer],
                ] as const
              ).map(([cx, cy], idx) => (
                <rect
                  key={idx}
                  x={cx}
                  y={cy}
                  width={6}
                  height={6}
                  fill="#173247"
                />
              ))}

              {gridTicks.map((v) => {
                const xLbl =
                  v === 0
                    ? '0'
                    : v > 0
                      ? `E${(v * 0.1).toFixed(0)}`
                      : `W${(Math.abs(v) * 0.1).toFixed(0)}`
                const zLbl =
                  v === 0
                    ? '0'
                    : v < 0
                      ? `N${(Math.abs(v) * 0.1).toFixed(0)}`
                      : `S${(v * 0.1).toFixed(0)}`
                return (
                  <g key={v}>
                    <text
                      x={v}
                      y={-outer - 10}
                      textAnchor="middle"
                      fontSize="7.2"
                      fontWeight="700"
                      fill="#1f3f55"
                    >
                      {xLbl}
                    </text>
                    <text
                      x={v}
                      y={outer + 15.5}
                      textAnchor="middle"
                      fontSize="7.2"
                      fontWeight="700"
                      fill="#1f3f55"
                    >
                      {xLbl}
                    </text>
                    <text
                      x={-outer - 10}
                      y={v + 2.5}
                      textAnchor="end"
                      fontSize="7.2"
                      fontWeight="700"
                      fill="#1f3f55"
                    >
                      {zLbl}
                    </text>
                    <text
                      x={outer + 10}
                      y={v + 2.5}
                      textAnchor="start"
                      fontSize="7.2"
                      fontWeight="700"
                      fill="#1f3f55"
                    >
                      {zLbl}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>

          {/* Brief feedback toast */}
          {toast && (
            <div className="navchart-toast" role="status" aria-live="polite">
              {toast}
            </div>
          )}
        </div>

        {/* Collapsible Legend Card */}
        {showLegend && (
          <section
            className="navchart-card navchart-legend"
            aria-label="해도 범례"
          >
            <div className="navchart-card-head">
              <span className="navchart-card-title">해도 범례</span>
              <button
                type="button"
                className="navchart-legend-close"
                onClick={() => setShowLegend(false)}
                aria-label="범례 접기"
                title="범례 접기"
              >
                <X size={14} />
              </button>
            </div>
            <div className="navchart-legend-list">
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="14" viewBox="-14 -7 28 14">
                    <ShipSilhouette
                      ship={b.ship}
                      fill="#fdfaf2"
                      stroke="#124a80"
                      isSelf
                    />
                  </svg>
                </span>
                <span>아군 기함 (선택 함선)</span>
              </div>
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="14" viewBox="-14 -7 28 14">
                    <ShipSilhouette
                      ship={b.ship}
                      fill="#3296ba"
                      stroke="#0f4961"
                    />
                  </svg>
                </span>
                <span>아군 함선</span>
              </div>
              {isDuel ? (
                <div className="navchart-legend-item">
                  <span className="navchart-legend-swatch" aria-hidden="true">
                    <svg width="24" height="14" viewBox="-14 -7 28 14">
                      <ShipSilhouette
                        ship={lockedEnemy?.ship ?? 'bismarck'}
                        fill="#d84b3e"
                        stroke="#6d1711"
                      />
                    </svg>
                  </span>
                  <span>적함 (탭하여 조준)</span>
                </div>
              ) : (
                <div className="navchart-legend-item">
                  <span className="navchart-legend-swatch" aria-hidden="true">
                    <svg width="24" height="16" viewBox="-12 -8 24 16">
                      <polygon
                        points="0,-6 4.5,4 -4.5,4"
                        fill="#d64a38"
                        stroke="#591812"
                        strokeWidth="1"
                      />
                    </svg>
                  </span>
                  <span>표적 부표 (탭하여 조준)</span>
                </div>
              )}
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="12" viewBox="0 0 24 12">
                    <line
                      x1="1"
                      y1="6"
                      x2="18"
                      y2="6"
                      stroke="#12508a"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                    <polygon
                      points="20,2.5 23.5,6 20,9.5 16.5,6"
                      fill="#f7f0df"
                      stroke="#12508a"
                      strokeWidth="1.2"
                    />
                  </svg>
                </span>
                <span>설정 항로 및 경유점</span>
              </div>
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="12" viewBox="0 0 24 12">
                    <line
                      x1="1"
                      y1="6"
                      x2="23"
                      y2="6"
                      stroke="#8d3b5c"
                      strokeWidth="1.6"
                      strokeDasharray="5 3"
                    />
                  </svg>
                </span>
                <span>조준 방위선</span>
              </div>
              {isDuel && (
                <>
                  <div className="navchart-legend-item">
                    <span className="navchart-legend-swatch" aria-hidden="true">
                      <svg width="24" height="14" viewBox="0 0 24 14">
                        <ellipse
                          cx="12"
                          cy="7"
                          rx="10"
                          ry="5.5"
                          fill="#86bfd0"
                          stroke="#256278"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                        <ellipse
                          cx="12"
                          cy="7"
                          rx="6.5"
                          ry="3.5"
                          fill="#efe3c5"
                          stroke="#3c3123"
                          strokeWidth="1"
                        />
                      </svg>
                    </span>
                    <span>섬 지형 · 얕은 암초</span>
                  </div>
                  <div className="navchart-legend-item">
                    <span className="navchart-legend-swatch" aria-hidden="true">
                      <svg width="24" height="14" viewBox="0 0 24 14">
                        <circle
                          cx="12"
                          cy="7"
                          r="6"
                          fill="#26a37a2b"
                          stroke="#177858"
                          strokeWidth="1.3"
                          strokeDasharray="3 2"
                        />
                        <line
                          x1="9.5"
                          y1="7"
                          x2="14.5"
                          y2="7"
                          stroke="#146a4d"
                          strokeWidth="1.5"
                        />
                        <line
                          x1="12"
                          y1="4.5"
                          x2="12"
                          y2="9.5"
                          stroke="#146a4d"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </span>
                    <span>보급·수리 정박지</span>
                  </div>
                  <div className="navchart-legend-item">
                    <span className="navchart-legend-swatch" aria-hidden="true">
                      <svg width="24" height="14" viewBox="0 0 24 14">
                        <circle
                          cx="12"
                          cy="7"
                          r="5.5"
                          fill="#d63e3128"
                          stroke="#c5362b"
                          strokeWidth="1.3"
                          strokeDasharray="3 2"
                        />
                      </svg>
                    </span>
                    <span>적 주포 낙하 예고</span>
                  </div>
                </>
              )}
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="14" viewBox="0 0 24 14">
                    <circle
                      cx="12"
                      cy="7"
                      r="5.5"
                      fill="none"
                      stroke="#b57a17"
                      strokeWidth="1.3"
                      strokeDasharray="3 2"
                    />
                  </svg>
                </span>
                <span>거리환 · 사거리 원</span>
              </div>
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="12" viewBox="0 0 24 12">
                    <line
                      x1="1"
                      y1="6"
                      x2="13"
                      y2="6"
                      stroke="#ffffff"
                      strokeWidth="2.8"
                    />
                    <line
                      x1="1"
                      y1="6"
                      x2="13"
                      y2="6"
                      stroke="#0a7a94"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <polygon points="22,6 15,3.2 15,8.8" fill="#d11f26" />
                    <path
                      d="M 16 6 L 13 4.4 L 8.5 4.8 L 8.5 7.2 L 13 7.6 Z"
                      fill="#088ca8"
                      stroke="#053b4a"
                      strokeWidth="0.7"
                    />
                  </svg>
                </span>
                <span>어뢰 항적 · 진행 방향 (적 붉은 경고)</span>
              </div>
              {isAsashio && (
                <div className="navchart-legend-item">
                  <span className="navchart-legend-swatch" aria-hidden="true">
                    <svg width="24" height="14" viewBox="0 0 24 14">
                      <polygon
                        points="2,7 22,2 22,12"
                        fill="#14a3bf"
                        fillOpacity="0.16"
                      />
                      <line
                        x1="2"
                        y1="7"
                        x2="22"
                        y2="2.5"
                        stroke="#1298b3"
                        strokeWidth="1"
                        strokeDasharray="3 2"
                      />
                      <line
                        x1="2"
                        y1="7"
                        x2="22"
                        y2="7"
                        stroke="#097c96"
                        strokeWidth="1.3"
                        strokeDasharray="4 2"
                      />
                      <line
                        x1="2"
                        y1="7"
                        x2="22"
                        y2="11.5"
                        stroke="#1298b3"
                        strokeWidth="1"
                        strokeDasharray="3 2"
                      />
                    </svg>
                  </span>
                  <span>어뢰 3발 조준선 (21.0km)</span>
                </div>
              )}
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="14" viewBox="0 0 24 14">
                    <circle
                      cx="12"
                      cy="7"
                      r="5.8"
                      fill="#c9d9e0"
                      fillOpacity="0.55"
                      stroke="#3f6475"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                  </svg>
                </span>
                <span>연막 (쌍방 포격 명중↓ · 어뢰 무관)</span>
              </div>
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="12" viewBox="0 0 24 12">
                    <line
                      x1="2"
                      y1="6"
                      x2="17"
                      y2="6"
                      stroke="#1b5470"
                      strokeWidth="1.6"
                    />
                    <polygon points="22,6 16,3 16,9" fill="#1b5470" />
                  </svg>
                </span>
                <span>바람·해류 이동 방향</span>
              </div>
              <div className="navchart-legend-item">
                <span className="navchart-legend-swatch" aria-hidden="true">
                  <svg width="24" height="14" viewBox="0 0 24 14">
                    <circle
                      cx="12"
                      cy="7"
                      r="5.8"
                      fill="#0797a8"
                      fillOpacity="0.14"
                      stroke="#0797a8"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M 12 7 L 17.8 7 A 5.8 5.8 0 0 0 14.6 1.8 Z"
                      fill="#0797a8"
                      fillOpacity="0.5"
                    />
                  </svg>
                </span>
                <span>워싱턴 레이더 엄호 (7.5km)</span>
              </div>
            </div>
            <div className="navchart-air">
              <button
                type="button"
                className="navchart-air-toggle"
                aria-expanded={showAirLegend}
                onClick={() => setShowAirLegend((v) => !v)}
              >
                <span>항공·대공 표시</span>
                <span aria-hidden="true">{showAirLegend ? '−' : '+'}</span>
              </button>
              {showAirLegend && (
                <ul className="navchart-air-chips">
                  {(
                    [
                      ['aa', '대공 우산'],
                      ['support', '지원 갑판 8.5km'],
                      ['cap', '전투기 초계 9.5km'],
                      ['recon', '정찰 범위 13.5km'],
                      ['spot', '정찰 포착'],
                      ['ally', '아군 공습'],
                      ['foe', '적 공습'],
                    ] as const
                  ).map(([kind, label]) => (
                    <li key={kind}>
                      <i
                        className={`navchart-air-dot navchart-air-dot--${kind}`}
                        aria-hidden="true"
                      />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="navchart-legend-note">
              연막은 함선을 숨기지 않으며 통과 사격 시 아군·적군 양측 포격
              명중률만 낮춥니다(어뢰 영향 없음). 표기된 수심(m) 및 외곽 연안
              지형은 게임 항해 연출용 가상 자료입니다.
            </div>
          </section>
        )}
      </div>

      {/* ==================== BOTTOM CONTROLS DOCK ==================== */}
      <div className="navchart-dock">
        <div
          className="navchart-group navchart-group--combat"
          role="toolbar"
          aria-label="함선 명령"
        >
          <button
            type="button"
            className="navchart-btn--stop"
            onClick={() => act('stop')}
            disabled={b.hp <= 0 || w.outcome !== 'playing'}
            title="기관 정지 및 항로 취소"
            aria-label="기관 정지"
          >
            <Square size={15} />
            <span>정지</span>
          </button>
          <button
            type="button"
            className="navchart-btn--fire"
            onClick={() => act('fire')}
            disabled={!canFire}
            title={
              isCarrier
                ? '조준 중인 대상에게 함재기 출격'
                : '조준 중인 대상에게 주포 발사'
            }
            aria-label={fireLabel}
          >
            <Crosshair size={16} />
            <span>{fireLabel}</span>
          </button>
          {isAsashio && (
            <>
              <button
                type="button"
                className={
                  'navchart-btn--torp' +
                  (torpOutOfRange && torpReload <= 0
                    ? ' navchart-btn--torp-oor'
                    : '')
                }
                onClick={() => act('torpedo')}
                disabled={!canTorp}
                title={torpBtnTitle}
                aria-label={torpBtnTitle}
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 10h11" />
                  <path d="M12.5 6.8L17.5 10l-5 3.2" />
                  <path d="M3.5 7.2L6.2 10l-2.7 2.8" />
                </svg>
                <span>{torpBtnLabel}</span>
              </button>
              <button
                type="button"
                className="navchart-btn--smoke"
                onClick={() => {
                  act('smoke')
                  showNotice(
                    '연막 전개 · 아군·적군 양측 포격 명중률 저하 (어뢰 무관)',
                  )
                }}
                disabled={!canSmoke}
                title={smokeBtnTitle}
                aria-label={smokeBtnTitle}
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5.5 14.5h9a3.2 3.2 0 0 0 .4-6.35A4.4 4.4 0 0 0 6.5 7a3.2 3.2 0 0 0-1 7.5Z" />
                  <path d="M4.5 17.2h10.5" strokeDasharray="2.5 2.5" />
                </svg>
                <span>{smokeBtnLabel}</span>
              </button>
            </>
          )}
          {hasRadar && (
            <button
              type="button"
              className="navchart-btn--smoke"
              onClick={() => act('radar')}
              disabled={!canRadar}
              title="레이더 작동 · 7.5km 안의 아군까지 날씨·연막 흩어짐 감소"
              aria-label={radarBtnLabel}
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7.5" />
                <path d="M10 10 15.3 4.7" />
                <circle cx="10" cy="10" r="1.2" fill="currentColor" />
              </svg>
              <span>{radarBtnLabel}</span>
            </button>
          )}
        </div>

        <div className="navchart-dock-aux">
          <div
            className="navchart-group navchart-group--tools"
            role="toolbar"
            aria-label="해도 표시"
          >
            <button
              type="button"
              className={showRings ? 'navchart-btn--active' : ''}
              aria-pressed={showRings}
              onClick={() => setShowRings((v) => !v)}
              title="거리환 및 사거리 원 표시 전환"
              aria-label="거리환 표시 전환"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7.5" strokeDasharray="3 2" />
                <circle cx="10" cy="10" r="3.8" />
                <circle cx="10" cy="10" r="1" fill="currentColor" />
              </svg>
              <span className="navchart-btn-txt">거리환</span>
            </button>
            <button
              type="button"
              className={showLegend ? 'navchart-btn--active' : ''}
              aria-pressed={showLegend}
              onClick={toggleLegend}
              title="해도 범례 열기 또는 닫기"
              aria-label="범례 표시 전환"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <rect x="3" y="3.5" width="14" height="13" rx="2" />
                <line x1="6.5" y1="7.5" x2="13.5" y2="7.5" />
                <line x1="6.5" y1="10.5" x2="13.5" y2="10.5" />
                <line x1="6.5" y1="13.5" x2="11" y2="13.5" />
              </svg>
              <span className="navchart-btn-txt">범례</span>
            </button>
          </div>

          {cursorWorld && (
            <div className="navchart-cursor-readout" aria-hidden="true">
              {cursorWorld.inside ? '항로 지정 가능' : '작전 해역 외곽'} ·{' '}
              {cursorWorld.x >= 0 ? 'E' : 'W'}
              {(Math.abs(cursorWorld.x) * 0.1).toFixed(1)}km,{' '}
              {cursorWorld.z <= 0 ? 'N' : 'S'}
              {(Math.abs(cursorWorld.z) * 0.1).toFixed(1)}km ·{' '}
              {fmtBearing(
                toHeadingDeg(
                  Math.atan2(cursorWorld.z - b.z, cursorWorld.x - b.x),
                ),
              )}{' '}
              (
              {(
                Math.hypot(cursorWorld.x - b.x, cursorWorld.z - b.z) * 0.1
              ).toFixed(1)}
              km)
            </div>
          )}

          <div
            className="navchart-group navchart-group--zoom"
            role="toolbar"
            aria-label="해도 확대 및 시점 조절"
          >
            <button
              type="button"
              className="navchart-btn--icon"
              onClick={() => zoomAt(zoom / 1.25)}
              disabled={zoom <= MIN_ZOOM + 0.001}
              aria-label="해도 축소"
              title="축소 (-)"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <line
                  x1="4.5"
                  y1="10"
                  x2="15.5"
                  y2="10"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <span className="navchart-zoom-val" aria-live="polite">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="navchart-btn--icon"
              onClick={() => zoomAt(zoom * 1.25)}
              disabled={zoom >= MAX_ZOOM - 0.001}
              aria-label="해도 확대"
              title="확대 (+)"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <line
                  x1="10"
                  y1="4.5"
                  x2="10"
                  y2="15.5"
                  strokeLinecap="round"
                />
                <line
                  x1="4.5"
                  y1="10"
                  x2="15.5"
                  y2="10"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => {
                setPan(clampPan(b.x, b.z))
                if (zoom < 1.35) setZoom(1.5)
              }}
              aria-label="내 함선 중심으로 이동"
              title="기함 중심 보기"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="4.5" />
                <line x1="10" y1="2.2" x2="10" y2="5.2" strokeLinecap="round" />
                <line
                  x1="10"
                  y1="14.8"
                  x2="10"
                  y2="17.8"
                  strokeLinecap="round"
                />
                <line x1="2.2" y1="10" x2="5.2" y2="10" strokeLinecap="round" />
                <line
                  x1="14.8"
                  y1="10"
                  x2="17.8"
                  y2="10"
                  strokeLinecap="round"
                />
              </svg>
              <span className="navchart-btn-txt">기함</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1)
                setPan({ x: 0, y: 0 })
              }}
              aria-label="해도 시점 초기화"
              title="전체 해역 보기 (0)"
            >
              <RotateCcw size={15} />
              <span className="navchart-btn-txt">초기화</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
