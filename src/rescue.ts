import {
  DUEL_ISLANDS,
  HARBOR_ANCHOR,
  HARBOR_ZONE,
  SHIP_STATS,
  clamp,
  islandEval,
  isLand,
  spawn,
  start,
  terrainHeight,
  weatherParams,
  type IslandDef,
  type ShipClass,
  type Weather,
  type World,
} from './sim'
import {
  closeScope,
  createLookout,
  createMarks,
  createWatch,
  focusScope,
  openScope,
  panScope,
  startScan,
  stepLookout,
  type Lookout,
  type Subject,
  type Watch,
} from './lookout'
import { REEF_ISLANDS } from './reef'
import { FAR_ISLAND, OCEAN_EDGE } from './ocean'
import { CLIFFS, SOUTH_ISLANDS, STRAIT, VOLCANO } from './regions'

export type RescueShip = 'iowa' | 'bismarck'
export type Route = 'inner' | 'outer'
export type Point = { x: number; z: number }
export type SpotId =
  | 'palms'
  | 'gulls'
  | 'fishing'
  | 'light'
  | 'reef'
  | 'cape'
  | 'strait'
  | 'volcano'
  | 'home'

// Present only on a free voyage, which stays in phase 'search' throughout.
export type FreeSail = {
  weather: Weather
  dusk: boolean
  destination: SpotId | null
  nearby: SpotId | null
  // In order of discovery; each spot is listed once.
  seen: SpotId[]
  // What the telescope finds is kept apart from the places visited.
  scope: Lookout
  watch: Watch
}

// Helm and escort bookkeeping. The UI and the 3D view never need to read it.
export type RescueNav = {
  mode: 'idle' | 'manual' | 'route'
  queue: Point[]
  dest: Point | null
  halted: 'manual' | 'route' | null
  replanAt: number
  wake: Point[]
  craftSpeed: number
  craftReplanAt: number
  slip: Point[] | null
  moored: number
}

export type Rescue = {
  world: World
  ship: ShipClass
  free?: FreeSail
  phase: 'depart' | 'search' | 'signal' | 'choice' | 'escort' | 'arrived'
  craft: Point & { heading: number }
  visible: boolean
  home: Point
  beacon: Point
  // Outbound order: harbor, around the island, drifting craft.
  paths: Record<Route, Point[]>
  trail: Point[]
  goal: Point | null
  route: Route | null
  slow: boolean
  gap: number
  speed: 'slow' | 'cruise' | 'fast'
  found: Point | null
  outbound: Route | null
  nav: RescueNav
}

export type Order =
  | { type: 'sail'; point: Point }
  | { type: 'outbound'; route: Route }
  | { type: 'answer' }
  | { type: 'return'; route: Route }
  | { type: 'speed'; speed: Rescue['speed'] }
  | { type: 'stop' }
  | { type: 'resume' }

export type LookoutOrder =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'focus'; subject: Subject }
  | { type: 'pan'; yaw: number; pitch: number }
  | { type: 'zoom'; zoom: Lookout['zoom'] }
  | { type: 'scan' }

const HOME: Point = { x: HARBOR_ZONE.x, z: HARBOR_ZONE.z }
// Clear of the pier head even with the whole bow pointing at the quay.
const BERTH: Point = { x: 57, z: 54 }
// Behind the island on the line of sight from the harbor.
const CRAFT: Point = { x: -162, z: -156 }
const BEACON: Point = { x: -94, z: -94 }

// Walk ashore from the water south of the quay until the beach starts to rise.
const GROVE: Point = (() => {
  const from: Point = { x: 62, z: 108 }
  const isle = DUEL_ISLANDS.find((i) => i.harbor) ?? DUEL_ISLANDS[0]
  const steps = 100
  for (let i = 0; i < steps; i++) {
    const x = from.x + ((isle.x - from.x) * i) / steps,
      z = from.z + ((isle.z - from.z) * i) / steps
    if (terrainHeight('duel', x, z) >= 3) return { x, z }
  }
  return { x: isle.x, z: isle.z }
})()

export const SPOTS: Record<SpotId, Point & { name: string; tip: string }> = {
  palms: {
    ...GROVE,
    name: '야자수 해변',
    tip: '야자수 잎이 바람에 살랑살랑 흔들려요.',
  },
  gulls: {
    x: -55,
    z: 12,
    name: '갈매기 여울',
    tip: '갈매기들이 물고기를 찾아 빙글빙글 돌아요.',
  },
  fishing: {
    x: -141,
    z: -25,
    name: '어선',
    tip: '작은 어선이 물결을 타며 물고기를 잡고 있어요.',
  },
  light: {
    ...BEACON,
    name: '등대',
    tip: '등대는 배들에게 섬이 어디 있는지 불빛으로 알려 줘요.',
  },
  reef: {
    x: 116,
    z: -154,
    name: '거북바위',
    tip: '거북이 등껍질처럼 둥근 바위섬이 맑은 산호초 바다에 떠 있어요.',
  },
  cape: {
    x: FAR_ISLAND.x,
    z: FAR_ISLAND.z,
    name: '해돋이섬',
    tip: '먼 수평선 너머로 우뚝 솟은 섬에 아침 해가 가장 먼저 떠올라요.',
  },
  strait: {
    x: STRAIT.x,
    z: STRAIT.z,
    name: '안개 해협',
    tip: '깎아지른 절벽 사이로 안개가 흐르는 좁은 해협이에요.',
  },
  volcano: {
    x: VOLCANO.x,
    z: VOLCANO.z,
    name: '화산 열도',
    tip: '검은 바위 봉우리에서 연기가 피어오르는 화산섬이에요.',
  },
  home: {
    ...HOME,
    name: '항구',
    tip: '방파제가 파도를 막아 주어서 항구 안은 잔잔해요.',
  },
}
const SPOT_IDS: readonly SpotId[] = [
  'palms',
  'gulls',
  'fishing',
  'light',
  'reef',
  'cape',
  'strait',
  'volcano',
  'home',
]
const MARKS = createMarks(SPOTS.fishing, SPOTS.light)

const COURSES: Record<Route, readonly [number, number][]> = {
  // Sheltered, winding water on the northeast side.
  inner: [
    [8, 4],
    [-32, -50],
    [-44, -98],
    [-62, -135],
    [-95, -158],
    [-126, -172],
  ],
  // A wide arc through the open western swell.
  outer: [
    [-5, 34],
    [-80, 6],
    [-146, -32],
    [-186, -82],
    [-196, -138],
  ],
}

const TELEGRAPH: Record<Rescue['speed'], number> = {
  slow: 1.3,
  cruise: 2.55,
  fast: 4.8,
}
const TICK = 0.05
const THRUST = 0.3
const BRAKE = 0.45
const HELM_RESPONSE = 1.6
const LOOK_AHEAD = 24

// The hull's center keeps this far from shore, so the ship may face any way
// there without its bow or stern touching land.
const SAFE = 20
const HARD = 18.5
// A planned leg stays valid with a little drift, so tight marks cannot stall.
const TRACK = 19.2
// Shallow-draft destroyers only need ~11 units around the reef islands, letting
// Asashio take the central pass while larger ships keep full 18.5+ clearance.
const REEF_SLACK = 7.5
const EDGE = 206
const CRAFT_KEEP = 6
const CRAFT_ROOM = 8

const SIGHT_RANGE = 220
const SIGNAL_RANGE = 85
const SIGNAL_LOST = 95
const HARBOR_EXIT = 46
const HARBOR_CATCH = 40

const FOLLOW_GAP = 27
const SLOW_ON = 58
const SLOW_OFF = 40
const WAIT_GAP = 85
const CRAFT_CALM = 3.8
const CRAFT_SWELL = 2.9
const CRAFT_THRUST = 0.55
const CRAFT_TURN = 0.6
const MOOR_TIMEOUT = 60

// Quay, pier and breakwater reach past the shoreline toward open water.
const QUAY = (() => {
  const len = Math.hypot(HARBOR_ANCHOR.x, HARBOR_ANCHOR.z)
  return {
    x: HARBOR_ANCHOR.x - (HARBOR_ANCHOR.x / len) * 6,
    z: HARBOR_ANCHOR.z - (HARBOR_ANCHOR.z / len) * 6,
    r: 15.5,
  }
})()

type Obstacle = Point & { moored?: Point & { radius: number }; chart?: Chart }
type ReefMode = 'none' | 'deep' | 'shallow'

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const isRoute = (v: unknown): v is Route => v === 'inner' || v === 'outer'
const reefMode = (r: Rescue): ReefMode =>
  !r.free ? 'none' : r.ship === 'asashio' ? 'shallow' : 'deep'
const navEdge = (reef: ReefMode) => (reef === 'none' ? EDGE : OCEAN_EDGE)

function islandRoom(isl: IslandDef, x: number, z: number): number {
  const ev = islandEval(isl, x, z)
  return (ev.r - ev.shoreRadius) * Math.min(isl.rx, isl.rz)
}

// Conservative circle radius around an island outside which islandRoom >= need.
function islandBound(isl: IslandDef, need: number): number {
  return (
    (1.15 + (need + 1) / Math.min(isl.rx, isl.rz)) * Math.max(isl.rx, isl.rz)
  )
}

// Approximate distance from a point to the nearest solid shore or quay.
function shoreRoom(x: number, z: number, reef: ReefMode = 'none'): number {
  let room = Math.hypot(x - QUAY.x, z - QUAY.z) - QUAY.r
  for (const isl of DUEL_ISLANDS) {
    if (
      reef !== 'none' &&
      (Math.abs(x - isl.x) > 130 || Math.abs(z - isl.z) > 130)
    )
      continue
    room = Math.min(room, islandRoom(isl, x, z))
  }
  if (reef !== 'none') {
    const slack = reef === 'shallow' ? REEF_SLACK : 0
    for (const isl of REEF_ISLANDS) {
      if (Math.abs(x - isl.x) > 55 || Math.abs(z - isl.z) > 55) continue
      room = Math.min(room, islandRoom(isl, x, z) + slack)
    }
    if (
      Math.abs(x - FAR_ISLAND.x) <= 130 &&
      Math.abs(z - FAR_ISLAND.z) <= 130
    )
      room = Math.min(room, islandRoom(FAR_ISLAND, x, z))
    for (const isl of SOUTH_ISLANDS) {
      if (Math.abs(x - isl.x) > 165 || Math.abs(z - isl.z) > 165) continue
      room = Math.min(room, islandRoom(isl, x, z))
    }
  }
  return room
}

// Same measure with the map edge and, if given, a small boat lying still.
function clearance(
  x: number,
  z: number,
  avoid: Obstacle | null,
  reef: ReefMode = 'none',
): number {
  let room = Math.min(
    shoreRoom(x, z, reef),
    SAFE + navEdge(reef) - Math.max(Math.abs(x), Math.abs(z)),
  )
  if (avoid)
    room = Math.min(room, Math.hypot(x - avoid.x, z - avoid.z) - CRAFT_KEEP)
  if (avoid?.moored)
    room = Math.min(
      room,
      Math.hypot(x - avoid.moored.x, z - avoid.moored.z) -
        (avoid.moored.radius - SAFE),
    )
  return room
}

function checkSpan(
  a: Point,
  b: Point,
  n: number,
  k0: number,
  k1: number,
  need: number,
  avoid: Obstacle | null,
  reef: ReefMode,
): boolean {
  const start = Math.max(1, k0)
  const end = Math.min(n, k1)
  if (start > end) return true
  const dx = b.x - a.x,
    dz = b.z - a.z
  const uPrev = (start - 1) / n
  let prev = clearance(a.x + dx * uPrev, a.z + dz * uPrev, avoid, reef)
  for (let i = start; i <= end; i++) {
    const u = i / n
    const room = clearance(a.x + dx * u, a.z + dz * u, avoid, reef)
    // A shallow tangent along a cliff may lose only centimetres per sample.
    // Match the helm's braking test there so it can plot a way back out.
    const tolerance = need >= TRACK && room < HARD + 0.4 ? 0 : 0.05
    if (room < need && room < prev - tolerance) return false
    prev = room
  }
  return true
}

function checkCircle(
  a: Point,
  b: Point,
  dx: number,
  dz: number,
  len: number,
  lenSq: number,
  n: number,
  cx: number,
  cz: number,
  radius: number,
  need: number,
  avoid: Obstacle | null,
  reef: ReefMode,
): boolean {
  if (radius <= 0) return true
  const fx = cx - a.x,
    fz = cz - a.z
  const t = (fx * dx + fz * dz) / lenSq
  const px = fx - dx * t,
    pz = fz - dz * t
  const perpSq = px * px + pz * pz
  const rSq = radius * radius
  if (perpSq >= rSq) return true
  const half = Math.sqrt(rSq - perpSq) / len
  if (t + half < 0 || t - half > 1) return true
  const u0 = Math.max(0, t - half)
  const u1 = Math.min(1, t + half)
  return checkSpan(
    a,
    b,
    n,
    Math.floor(u0 * n),
    Math.ceil(u1 * n),
    need,
    avoid,
    reef,
  )
}

// A line that starts too close to land still counts while it leads away.
// Only spans intersecting an obstacle's conservative circle are sampled.
function lineClear(
  a: Point,
  b: Point,
  need: number,
  avoid: Obstacle | null,
  reef: ReefMode = 'none',
): boolean {
  if (clearance(b.x, b.z, avoid, reef) < need) return false
  const dx = b.x - a.x,
    dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-12) return true
  const len = Math.sqrt(lenSq)
  const n = Math.max(1, Math.ceil(len / 2))
  const edge = navEdge(reef)
  if (
    need > SAFE ||
    Math.max(Math.abs(a.x), Math.abs(a.z)) > edge ||
    Math.max(Math.abs(b.x), Math.abs(b.z)) > edge
  )
    return checkSpan(a, b, n, 1, n, need, avoid, reef)
  if (
    !checkCircle(
      a,
      b,
      dx,
      dz,
      len,
      lenSq,
      n,
      QUAY.x,
      QUAY.z,
      QUAY.r + need + 1,
      need,
      avoid,
      reef,
    )
  )
    return false
  for (const isl of DUEL_ISLANDS) {
    if (
      !checkCircle(
        a,
        b,
        dx,
        dz,
        len,
        lenSq,
        n,
        isl.x,
        isl.z,
        islandBound(isl, need),
        need,
        avoid,
        reef,
      )
    )
      return false
  }
  if (reef !== 'none') {
    for (const isl of REEF_ISLANDS) {
      if (
        !checkCircle(
          a,
          b,
          dx,
          dz,
          len,
          lenSq,
          n,
          isl.x,
          isl.z,
          islandBound(isl, need),
          need,
          avoid,
          reef,
        )
      )
        return false
    }
    if (
      !checkCircle(
        a,
        b,
        dx,
        dz,
        len,
        lenSq,
        n,
        FAR_ISLAND.x,
        FAR_ISLAND.z,
        islandBound(FAR_ISLAND, need),
        need,
        avoid,
        reef,
      )
    )
      return false
    for (const isl of SOUTH_ISLANDS) {
      if (
        !checkCircle(
          a,
          b,
          dx,
          dz,
          len,
          lenSq,
          n,
          isl.x,
          isl.z,
          islandBound(isl, need),
          need,
          avoid,
          reef,
        )
      )
        return false
    }
  }
  if (
    avoid &&
    !checkCircle(
      a,
      b,
      dx,
      dz,
      len,
      lenSq,
      n,
      avoid.x,
      avoid.z,
      CRAFT_KEEP + need + 1,
      need,
      avoid,
      reef,
    )
  )
    return false
  if (
    avoid?.moored &&
    !checkCircle(
      a,
      b,
      dx,
      dz,
      len,
      lenSq,
      n,
      avoid.moored.x,
      avoid.moored.z,
      avoid.moored.radius - SAFE + need + 1,
      need,
      avoid,
      reef,
    )
  )
    return false
  return true
}

function freePoint(
  p: Point,
  avoid: Obstacle | null,
  reef: ReefMode = 'none',
): Point {
  const edge = navEdge(reef)
  const x = clamp(p.x, edge - 1.5),
    z = clamp(p.z, edge - 1.5)
  if (clearance(x, z, avoid, reef) >= SAFE + 1) return { x, z }
  for (let radius = 2; radius <= 140; radius += 2) {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const q = { x: x + Math.cos(a) * radius, z: z + Math.sin(a) * radius }
      if (clearance(q.x, q.z, avoid, reef) >= SAFE + 1) return q
    }
  }
  return { ...BERTH }
}

// Safe marks with a close view of each spot. Every mark lies well inside
// `near`, so a ship that reaches one has always discovered the spot.
type Vantage = { marks: Point[]; near: number }

function findVantage(spot: Point): Vantage {
  const marks: Point[] = []
  let last = 100
  for (let radius = 16; radius <= last; radius += 2) {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const x = spot.x + Math.cos(a) * radius,
        z = spot.z + Math.sin(a) * radius
      if (clearance(x, z, SPOTS.fishing, 'deep') < SAFE + 1) continue
      // A few rings past the closest one let the ship stop on its own side.
      if (!marks.length) last = radius + 8
      marks.push({ x, z })
    }
  }
  return { marks, near: last + 8 }
}

// Around a large elliptical island, sample the closest safe ring on every
// bearing so ships approaching from any side stop on their own coast.
function findIslandVantage(spot: Point): Vantage {
  const marks: Point[] = []
  let farthest = 0
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    const c = Math.cos(a),
      s = Math.sin(a)
    for (let radius = 48; radius <= 110; radius += 2) {
      const x = spot.x + c * radius,
        z = spot.z + s * radius
      if (clearance(x, z, SPOTS.fishing, 'deep') >= SAFE + 1) {
        marks.push({ x, z })
        if (radius > farthest) farthest = radius
        break
      }
    }
  }
  return { marks, near: farthest + 10 }
}

// Multiple safe viewpoints inside the strait channel so solo and family ships
// stop between the cliffs (never outside the pass) and can berth well apart.
function findStraitVantage(): Vantage {
  const dx = CLIFFS[1].x - CLIFFS[0].x
  const dz = CLIFFS[1].z - CLIFFS[0].z
  const len = Math.hypot(dx, dz) || 1
  const crossX = dx / len,
    crossZ = dz / len
  const alongX = crossZ,
    alongZ = -crossX
  const alongR = 38
  const crossR = 21
  const marks: Point[] = []
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    const x =
      STRAIT.x + alongX * Math.cos(a) * alongR + crossX * Math.sin(a) * crossR
    const z =
      STRAIT.z + alongZ * Math.cos(a) * alongR + crossZ * Math.sin(a) * crossR
    if (clearance(x, z, SPOTS.fishing, 'deep') >= SAFE + 1) marks.push({ x, z })
  }
  return { marks, near: alongR + 12 }
}

const VANTAGES: Record<SpotId, Vantage> = {
  palms: findVantage(SPOTS.palms),
  gulls: findVantage(SPOTS.gulls),
  fishing: findVantage(SPOTS.fishing),
  light: findVantage(SPOTS.light),
  reef: findVantage(SPOTS.reef),
  cape: findIslandVantage(SPOTS.cape),
  strait: findStraitVantage(),
  volcano: findIslandVantage(SPOTS.volcano),
  home: { marks: [BERTH], near: HARBOR_ZONE.r },
}

type Chart = {
  nodes: Point[]
  cost: number[][]
  base: Chart | null
  kept: number[] | null
}
// One chart per avoided boat and reef clearance regime.
const charts = new Map<string, Chart>()

const chartKey = (avoid: Obstacle | null, reef: ReefMode) =>
  `${avoid ? `${avoid.x},${avoid.z}` : 'none'}:${reef}`

// Rings of safe water around each obstacle; legs are verified lazily on demand.
function chartFor(avoid: Obstacle | null, reef: ReefMode = 'none'): Chart {
  const key = chartKey(avoid, reef)
  const known = avoid?.moored ? avoid.chart : charts.get(key)
  if (known) return known
  // Reuse the static chart for a temporary obstruction. Only legs to
  // new turning points need a fresh survey of every island.
  const base = avoid?.moored ? chartFor(SPOTS.fishing, reef) : null
  const kept: number[] | null = base ? [] : null
  if (base && kept && avoid?.moored)
    base.nodes.forEach((p, i) => {
      if (dist(p, avoid.moored!) >= avoid.moored!.radius + 1) kept.push(i)
    })
  const nodes: Point[] = base && kept ? kept.map((i) => base.nodes[i]) : []
  const add = (x: number, z: number) => {
    if (clearance(x, z, avoid, reef) >= SAFE + 1) nodes.push({ x, z })
  }
  if (!base) {
    for (const isl of DUEL_ISLANDS) {
      for (let i = 0; i < 24; i++) {
        const c = Math.cos((i / 24) * Math.PI * 2),
          s = Math.sin((i / 24) * Math.PI * 2)
        let radius = 90
        while (
          radius > 20 &&
          shoreRoom(isl.x + c * (radius - 1), isl.z + s * (radius - 1), reef) >=
            SAFE + 4
        )
          radius--
        add(isl.x + c * radius, isl.z + s * radius)
      }
    }
    if (reef !== 'none') {
      const slack = reef === 'shallow' ? REEF_SLACK : 0
      for (const isl of REEF_ISLANDS) {
        const start = Math.min(isl.rx, isl.rz)
        for (let i = 0; i < 16; i++) {
          const c = Math.cos((i / 16) * Math.PI * 2),
            s = Math.sin((i / 16) * Math.PI * 2)
          // Step outward from this island alone so nearby cays do not hide
          // safe nodes facing a narrow passage.
          let radius = start
          while (
            radius < 90 &&
            islandRoom(isl, isl.x + c * radius, isl.z + s * radius) + slack <
              SAFE + 2.5
          )
            radius++
          add(isl.x + c * radius, isl.z + s * radius)
        }
      }
      for (let i = 0; i < REEF_ISLANDS.length; i++)
        for (let j = i + 1; j < REEF_ISLANDS.length; j++)
          add(
            (REEF_ISLANDS[i].x + REEF_ISLANDS[j].x) * 0.5,
            (REEF_ISLANDS[i].z + REEF_ISLANDS[j].z) * 0.5,
          )
      for (let i = 0; i < 20; i++) {
        const c = Math.cos((i / 20) * Math.PI * 2),
          s = Math.sin((i / 20) * Math.PI * 2)
        let radius = 110
        while (
          radius > 40 &&
          islandRoom(
            FAR_ISLAND,
            FAR_ISLAND.x + c * (radius - 1),
            FAR_ISLAND.z + s * (radius - 1),
          ) >=
            SAFE + 4
        )
          radius--
        add(FAR_ISLAND.x + c * radius, FAR_ISLAND.z + s * radius)
      }
      for (const isl of SOUTH_ISLANDS) {
        const count = isl.rx > 40 ? 20 : 16
        const startR = Math.ceil(islandBound(isl, SAFE + 4)) + 4
        const minR = Math.min(isl.rx, isl.rz)
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2
          const c = Math.cos(a),
            s = Math.sin(a)
          let radius = startR
          while (
            radius > minR &&
            islandRoom(
              isl,
              isl.x + c * (radius - 1),
              isl.z + s * (radius - 1),
            ) >=
              SAFE + 4
          )
            radius--
          add(isl.x + c * radius, isl.z + s * radius)
        }
      }
      const dx = CLIFFS[1].x - CLIFFS[0].x
      const dz = CLIFFS[1].z - CLIFFS[0].z
      const len = Math.hypot(dx, dz) || 1
      const alongX = dz / len,
        alongZ = -dx / len
      add(STRAIT.x, STRAIT.z)
      add(STRAIT.x + alongX * 52, STRAIT.z + alongZ * 52)
      add(STRAIT.x - alongX * 52, STRAIT.z - alongZ * 52)
    }
    if (avoid) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        add(avoid.x + Math.cos(a) * 31, avoid.z + Math.sin(a) * 31)
      }
    }
  }
  if (avoid?.moored) {
    for (let i = 0; i < 20; i++) {
      const a = (i / 10) * Math.PI
      const radius = avoid.moored.radius + 5
      add(
        avoid.moored.x + Math.cos(a) * radius,
        avoid.moored.z + Math.sin(a) * radius,
      )
    }
  }
  // -1 marks an unverified leg; Infinity marks a blocked leg.
  const cost = nodes.map(() => nodes.map(() => -1))
  for (let i = 0; i < nodes.length; i++) cost[i][i] = Infinity
  const chart: Chart = { nodes, cost, base, kept }
  if (avoid?.moored) avoid.chart = chart
  else charts.set(key, chart)
  return chart
}

function edgeCost(
  chart: Chart,
  i: number,
  j: number,
  avoid: Obstacle | null,
  reef: ReefMode,
): number {
  const known = chart.cost[i][j]
  if (known >= 0) return known
  const p = chart.nodes[i],
    q = chart.nodes[j]
  let span = Infinity
  if (
    chart.base &&
    chart.kept &&
    avoid?.moored &&
    i < chart.kept.length &&
    j < chart.kept.length
  ) {
    const baseSpan = edgeCost(
      chart.base,
      chart.kept[i],
      chart.kept[j],
      SPOTS.fishing,
      reef,
    )
    if (Number.isFinite(baseSpan) && baseSpan > 0) {
      const { x, z, radius } = avoid.moored
      const u = Math.max(
        0,
        Math.min(
          1,
          ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) /
            (baseSpan * baseSpan),
        ),
      )
      if (
        Math.hypot(p.x + (q.x - p.x) * u - x, p.z + (q.z - p.z) * u - z) >=
        radius
      )
        span = baseSpan
    }
  } else if (lineClear(p, q, SAFE, avoid, reef)) {
    span = dist(p, q)
  }
  chart.cost[i][j] = chart.cost[j][i] = span
  return span
}

function segDistSq(a: Point, b: Point, x: number, z: number): number {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  const u =
    lenSq > 0
      ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq))
      : 0
  const px = a.x + dx * u - x,
    pz = a.z + dz * u - z
  return px * px + pz * pz
}

function searchChart(
  chart: Chart,
  from: Point,
  b: Point,
  avoid: Obstacle | null,
  reef: ReefMode,
  active: readonly number[],
): Point[] | null {
  const count = active.length
  if (!count) return null
  const { nodes } = chart
  const dStart = new Float64Array(count)
  const dGoal = new Float64Array(count)
  const best = new Float64Array(count)
  const prev = new Int32Array(count)
  const done = new Uint8Array(count)
  const startTried = new Uint8Array(count)
  for (let k = 0; k < count; k++) {
    const p = nodes[active[k]]
    dStart[k] = dist(from, p)
    dGoal[k] = dist(p, b)
    best[k] = Infinity
    prev[k] = -1
  }
  let total = Infinity,
    last = -1
  for (;;) {
    let pick = -1,
      pickF = total,
      isStart = false
    for (let k = 0; k < count; k++) {
      if (done[k]) continue
      if (best[k] < Infinity) {
        const f = best[k] + dGoal[k]
        if (f < pickF) {
          pickF = f
          pick = k
          isStart = false
        }
      }
      if (!startTried[k] && dStart[k] < best[k]) {
        const f = dStart[k] + dGoal[k]
        if (f < pickF) {
          pickF = f
          pick = k
          isStart = true
        }
      }
    }
    if (pick < 0) break
    const nodeIdx = active[pick]
    if (isStart) {
      startTried[pick] = 1
      if (lineClear(from, nodes[nodeIdx], SAFE, avoid, reef)) {
        best[pick] = dStart[pick]
        prev[pick] = -1
      }
      continue
    }
    done[pick] = 1
    if (
      best[pick] + dGoal[pick] < total &&
      lineClear(nodes[nodeIdx], b, SAFE, avoid, reef)
    ) {
      total = best[pick] + dGoal[pick]
      last = pick
      break
    }
    for (let k = 0; k < count; k++) {
      if (done[k]) continue
      const nextIdx = active[k]
      const lower = best[pick] + dist(nodes[nodeIdx], nodes[nextIdx])
      if (lower >= best[k] || lower + dGoal[k] >= total) continue
      const span = edgeCost(chart, nodeIdx, nextIdx, avoid, reef)
      const next = best[pick] + span
      if (next < best[k]) {
        best[k] = next
        prev[k] = pick
      }
    }
  }
  if (last < 0) return null
  const course: Point[] = []
  for (let i = last; i >= 0; i = prev[i]) course.unshift({ ...nodes[active[i]] })
  return course
}

// Shortest safe course from a to b, excluding a. b must be free water.
function planCourse(
  a: Point,
  b: Point,
  avoid: Obstacle | null,
  reef: ReefMode = 'none',
): Point[] {
  const lead: Point[] = []
  let from = a
  if (clearance(a.x, a.z, avoid, reef) < SAFE) {
    from = freePoint(a, avoid, reef)
    lead.push(from)
  }
  if (lineClear(from, b, SAFE, avoid, reef)) return [...lead, { ...b }]
  const chart = chartFor(avoid, reef)
  const { nodes } = chart
  const pad = 180
  const minX = Math.min(from.x, b.x) - pad
  const maxX = Math.max(from.x, b.x) + pad
  const minZ = Math.min(from.z, b.z) - pad
  const maxZ = Math.max(from.z, b.z) + pad
  const maxCorridorSq = 240 * 240
  const active: number[] = []
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i]
    if (
      p.x >= minX &&
      p.x <= maxX &&
      p.z >= minZ &&
      p.z <= maxZ &&
      segDistSq(from, b, p.x, p.z) <= maxCorridorSq
    )
      active.push(i)
  }
  const course =
    searchChart(chart, from, b, avoid, reef, active) ??
    (active.length < nodes.length
      ? searchChart(
          chart,
          from,
          b,
          avoid,
          reef,
          nodes.map((_, i) => i),
        )
      : null) ??
    []
  return [...lead, ...course, { ...b }]
}

function buildPath(route: Route): Point[] {
  const marks = [BERTH, ...COURSES[route].map(([x, z]) => ({ x, z }))]
  const path: Point[] = [{ ...HOME }, { ...BERTH }]
  for (let i = 0; i + 1 < marks.length; i++) {
    const p1 = marks[i],
      p2 = marks[i + 1]
    const p0 = marks[i - 1] ?? p1,
      p3 = marks[i + 2] ?? p2
    const n = Math.max(1, Math.ceil(dist(p1, p2) / 12))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const curve = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (c - a) * t +
          (2 * a - 5 * b + 4 * c - d) * t * t +
          (3 * b - a - 3 * c + d) * t * t * t)
      path.push(
        freePoint(
          {
            x: curve(p0.x, p1.x, p2.x, p3.x),
            z: curve(p0.z, p1.z, p2.z, p3.z),
          },
          CRAFT,
        ),
      )
    }
  }
  path.push({ ...CRAFT })
  return path
}

const AT_BERTH = {
  ...BERTH,
  yaw: Math.atan2(4 - BERTH.z, 8 - BERTH.x),
}

function embark(
  ship: ShipClass,
  { x, z, yaw }: Point & { yaw: number },
  craft: Point,
): Rescue {
  const world = start('duel', 'easy')
  world.boats.push(spawn(0, { ship, team: 0, ai: null, x, z, yaw }))
  return {
    world,
    ship,
    phase: 'depart',
    craft: { x: craft.x, z: craft.z, heading: 0.6 },
    visible: false,
    home: { ...HOME },
    beacon: { ...BEACON },
    paths: { inner: buildPath('inner'), outer: buildPath('outer') },
    trail: [{ x, z }],
    goal: null,
    route: null,
    slow: false,
    gap: dist({ x, z }, craft),
    speed: 'cruise',
    found: null,
    outbound: null,
    nav: {
      mode: 'idle',
      queue: [],
      dest: null,
      halted: null,
      replanAt: 0,
      wake: [],
      craftSpeed: 0,
      craftReplanAt: 0,
      slip: null,
      moored: 0,
    },
  }
}

export function startRescue(ship: RescueShip): Rescue {
  return embark(ship, AT_BERTH, CRAFT)
}

// Sail for its own sake. After a finished rescue the same ship carries on from
// where it moored, still in the evening light.
export function startFreeSail(ship: ShipClass, previous?: Rescue): Rescue {
  const from =
    previous?.phase === 'arrived' ? previous.world.boats[0] : undefined
  const r = embark(from?.ship ?? ship, from ?? AT_BERTH, SPOTS.fishing)
  r.phase = 'search'
  r.visible = true
  r.free = {
    weather: 'clear',
    dusk: !!from,
    destination: null,
    nearby: null,
    seen: [],
    scope: createLookout(),
    watch: createWatch(),
  }
  lookAround(r, r.free)
  return r
}

export function setSea(r: Rescue, weather: Weather, dusk: boolean): void {
  if (!r.free) return
  r.free.weather = weather
  r.free.dusk = dusk
  r.world.weather = weather
}

export function orderLookout(r: Rescue, o: LookoutOrder): void {
  const { free } = r
  if (!free) return
  const b = r.world.boats[0]
  switch (o.type) {
    case 'open': {
      // Look toward the landmark being visited, or else over the bow.
      const spot = free.destination ?? free.nearby
      const toward =
        (spot === 'fishing' || spot === 'light') &&
        !free.scope.found.includes(spot)
          ? spot
          : null
      openScope(free, b, MARKS, toward)
      break
    }
    case 'close':
      closeScope(free)
      break
    case 'focus':
      focusScope(free, b, MARKS, o.subject)
      break
    case 'pan':
      panScope(free, o.yaw, o.pitch)
      break
    case 'zoom':
      free.scope.zoom = o.zoom
      break
    case 'scan':
      startScan(free, b, MARKS, r.world.time)
      break
  }
}

export function visitSpot(r: Rescue, id: SpotId): void {
  if (!r.free || !Object.hasOwn(SPOTS, id)) return
  closeScope(r.free)
  const b = r.world.boats[0]
  const { marks, near } = VANTAGES[id]
  if (b.speed < 0.5 && dist(b, SPOTS[id]) <= near - 8) {
    // Lying still with a good view already: the next step counts as arrival.
    halt(r)
    r.nav.halted = null
    r.nav.dest = null
  } else {
    const mark = marks.reduce((best, p) =>
      dist(b, p) < dist(b, best) ? p : best,
    )
    steer(r, { ...mark })
  }
  r.free.destination = id
  syncGoal(r)
}

// Notice whatever is close by, however the ship came to be there.
function lookAround(r: Rescue, free: FreeSail) {
  const b = r.world.boats[0]
  const within = (id: SpotId, slack = 0) =>
    dist(b, SPOTS[id]) <= VANTAGES[id].near + slack
  const close = SPOT_IDS.filter((id) => within(id))
  const fresh = close.filter((id) => !free.seen.includes(id))
  if (fresh.length) free.seen = [...free.seen, ...fresh]
  if (free.destination && close.includes(free.destination))
    free.nearby = free.destination
  // A little slack keeps the name from flickering along the boundary.
  else if (!free.nearby || !within(free.nearby, 6))
    free.nearby =
      close.sort((p, q) => dist(b, SPOTS[p]) - dist(b, SPOTS[q]))[0] ?? null
  if (r.nav.mode === 'idle' && !r.nav.halted) free.destination = null
}

const adrift = (r: Rescue) =>
  r.phase === 'depart' || r.phase === 'search' || r.phase === 'signal'

// The boat lying still that the ship must steer around, if any.
const moorings = new WeakMap<Rescue, Obstacle>()
const hazard = (r: Rescue): Obstacle | null =>
  r.free ? (moorings.get(r) ?? SPOTS.fishing) : adrift(r) ? CRAFT : null

// A stationary partner may block a whole channel. Keep the detour local
// to this voyage, separate from the shared charts and the wire snapshot.
export function avoidMoored(r: Rescue, other: Point | null, radius: number) {
  const b = r.world.boats[0]
  const dest = r.nav.dest
  if (!other || !dest || r.nav.mode === 'idle') {
    moorings.delete(r)
    return
  }
  const old = moorings.get(r)
  radius = Math.min(radius, Math.max(1, dist(dest, other) - 1))
  if (
    old?.moored &&
    dist(old.moored, other) < 1 &&
    old.moored.radius === radius
  )
    return
  const obstacle = {
    ...SPOTS.fishing,
    moored: { x: other.x, z: other.z, radius },
  }
  moorings.set(r, obstacle)
  // A partner may have stopped beyond the next bend.
  const reef = reefMode(r)
  let from: Point = b
  for (const next of r.nav.queue) {
    if (!lineClear(from, next, SAFE, obstacle, reef)) {
      steer(r, dest)
      break
    }
    from = next
  }
}

function syncGoal(r: Rescue) {
  const { nav } = r
  const b = r.world.boats[0]
  const next = nav.queue[0]
  r.goal = next ? { ...next } : null
  // The tapped mark stays put while the helm works around an island.
  const mark = nav.mode === 'manual' ? nav.dest : r.goal
  b.goal = next && mark ? [mark.x, mark.z] : null
}

// Set the helm for a mark already known to be safe water.
function steer(r: Rescue, dest: Point) {
  const { nav } = r
  nav.mode = 'manual'
  nav.halted = null
  nav.dest = dest
  nav.queue = planCourse(r.world.boats[0], dest, hazard(r), reefMode(r))
}

function sailTo(r: Rescue, point: Point) {
  let dest = freePoint(point, hazard(r), reefMode(r))
  // Any tap at the harbor while escorting means bringing everyone in.
  if (
    r.phase === 'escort' &&
    Math.min(dist(point, HOME), dist(dest, HOME)) < HARBOR_CATCH
  )
    dest = { ...BERTH }
  steer(r, dest)
}

// Join the chosen course at its nearest leg, wherever the ship is now.
function followRoute(r: Rescue, route: Route, inbound: boolean) {
  const { nav } = r
  const b = r.world.boats[0]
  const course = r.paths[route].slice(1, -1)
  if (inbound) course.reverse()
  let join = course.length - 1,
    nearest = Infinity
  for (let i = 0; i + 1 < course.length; i++) {
    const p = course[i],
      q = course[i + 1]
    const dx = q.x - p.x,
      dz = q.z - p.z
    const u = Math.max(
      0,
      Math.min(
        1,
        ((b.x - p.x) * dx + (b.z - p.z) * dz) / (dx * dx + dz * dz || 1),
      ),
    )
    const d = Math.hypot(b.x - p.x - dx * u, b.z - p.z - dz * u)
    if (d < nearest) {
      nearest = d
      join = i + 1
    }
  }
  nav.mode = 'route'
  nav.halted = null
  nav.dest = null
  nav.queue = [
    ...planCourse(b, course[join], hazard(r)),
    ...course.slice(join + 1).map((p) => ({ ...p })),
  ]
}

function resume(r: Rescue) {
  const { nav } = r
  if (r.free) {
    if (nav.dest) steer(r, nav.dest)
    return
  }
  // The chosen course comes first, even when a hand-picked mark was stopped.
  if (r.phase === 'escort' && r.route) followRoute(r, r.route, true)
  else if (adrift(r) && r.outbound) followRoute(r, r.outbound, false)
  else if (nav.halted === 'manual' && nav.dest) sailTo(r, nav.dest)
}

function halt(r: Rescue) {
  r.nav.mode = 'idle'
  r.nav.queue = []
}

export function orderRescue(r: Rescue, o: Order): void {
  if (r.phase === 'arrived') return
  const { nav } = r
  switch (o.type) {
    case 'sail':
      if (!Number.isFinite(o.point?.x) || !Number.isFinite(o.point?.z)) return
      sailTo(r, o.point)
      if (r.free) r.free.destination = null
      break
    case 'outbound':
      if (r.free || !adrift(r) || !isRoute(o.route)) return
      r.outbound = o.route
      followRoute(r, o.route, false)
      break
    case 'answer':
      if (r.phase !== 'signal') return
      halt(r)
      nav.halted = null
      nav.dest = null
      nav.wake = []
      r.phase = 'choice'
      r.found = { x: r.craft.x, z: r.craft.z }
      break
    case 'return':
      if ((r.phase !== 'choice' && r.phase !== 'escort') || !isRoute(o.route))
        return
      r.phase = 'escort'
      r.route = o.route
      followRoute(r, o.route, true)
      break
    case 'speed':
      if (Object.hasOwn(TELEGRAPH, o.speed)) r.speed = o.speed
      return
    case 'stop':
      if (nav.mode !== 'idle') nav.halted = nav.mode
      halt(r)
      break
    case 'resume':
      resume(r)
      break
  }
  nav.slip = null
  nav.moored = 0
  syncGoal(r)
}

// The far western side is open to the swell; the east lies in the lee.
function swellAt(p: Point): number {
  const len = dist(HOME, CRAFT)
  const ex = (CRAFT.x - HOME.x) / len,
    ez = (CRAFT.z - HOME.z) / len
  const west = ez * (p.x - HOME.x) - ex * (p.z - HOME.z)
  return Math.max(0, Math.min(1, (west - 8) / 35))
}

// Position of a point in the ship's own frame: x ahead, z to one beam.
function toLocal(r: Rescue, p: Point): Point {
  const b = r.world.boats[0]
  const c = Math.cos(b.yaw),
    s = Math.sin(b.yaw)
  const dx = p.x - b.x,
    dz = p.z - b.z
  return { x: dx * c + dz * s, z: dz * c - dx * s }
}

function toWorld(r: Rescue, x: number, z: number): Point {
  const b = r.world.boats[0]
  const c = Math.cos(b.yaw),
    s = Math.sin(b.yaw)
  return { x: b.x + x * c - z * s, z: b.z + x * s + z * c }
}

function trimQueue(r: Rescue, avoid: Obstacle | null, reef: ReefMode) {
  const { nav } = r
  const b = r.world.boats[0]
  while (nav.queue.length > 1) {
    const [p, q] = nav.queue
    const passed = (q.x - p.x) * (b.x - p.x) + (q.z - p.z) * (b.z - p.z) > 0
    if (!passed && dist(b, p) > LOOK_AHEAD) break
    if (!lineClear(b, q, TRACK, avoid, reef)) break
    nav.queue.shift()
  }
  if (
    nav.queue.length &&
    r.world.time >= nav.replanAt &&
    !lineClear(b, nav.queue[0], TRACK, avoid, reef)
  ) {
    nav.replanAt = r.world.time + 0.6
    // A moored partner can occupy a former waypoint. Only the final
    // destination is guaranteed to be outside its exclusion radius.
    nav.queue = avoid?.moored && nav.mode === 'manual' && nav.dest
      ? planCourse(b, nav.dest, avoid, reef)
      : [...planCourse(b, nav.queue[0], avoid, reef), ...nav.queue.slice(1)]
  }
}

function stepShip(r: Rescue, dt: number) {
  const { nav } = r
  const b = r.world.boats[0]
  const stat = SHIP_STATS[b.ship]
  const sea = weatherParams(r.world.weather)
  const avoid = hazard(r)
  const reef = reefMode(r)
  let wantSpeed = 0,
    wantTurn = 0
  trimQueue(r, avoid, reef)
  const target = nav.queue[0]
  if (target) {
    const d = dist(b, target)
    let error = wrap(Math.atan2(target.z - b.z, target.x - b.x) - b.yaw)
    // Hold the rudder on one side for marks nearly dead astern.
    if (Math.abs(error) > Math.PI - 0.1 && Math.abs(b.yawRate) > 0.01)
      error = Math.sign(b.yawRate) * Math.abs(error)
    const off = Math.abs(error)
    const last = nav.queue.length === 1
    if (last && (d < 2 || (d < 4 && b.speed < 0.15) || (d < 7 && off > 1.2))) {
      nav.queue = []
      nav.mode = 'idle'
      nav.dest = null
    } else {
      const turnLimit = (0.06 + 0.028 * b.speed) * stat.turnMult * sea.turnMult
      wantTurn = clamp(error * 0.35, turnLimit)
      wantSpeed =
        TELEGRAPH[r.speed] *
        sea.speedMult *
        Math.sqrt(stat.topSpeed / 8) *
        (1 - 0.45 * Math.min(1, off / 1.4))
      // Slow until the turning circle can actually reach the mark.
      wantSpeed = Math.min(
        wantSpeed,
        (d * turnLimit) /
          Math.max(0.01, 2.3 * Math.sin(Math.min(Math.PI / 2, off))),
      )
      if (last)
        wantSpeed = Math.min(
          wantSpeed,
          Math.sqrt(2 * BRAKE * 0.8 * Math.max(0.02, d - 1)),
        )
      if (r.phase === 'escort') {
        if (dist(b, HOME) < 48) wantSpeed = Math.min(wantSpeed, 1.7)
        if (r.slow)
          wantSpeed = Math.min(
            wantSpeed,
            r.gap > WAIT_GAP ? 0 : CRAFT_SWELL * 0.5,
          )
      }
      if (!avoid) {
        const c = toLocal(r, r.craft)
        if (c.x > 0 && c.x < 50 && Math.abs(c.z) < stat.halfB + 6)
          wantSpeed = Math.min(
            wantSpeed,
            Math.max(0.6, (c.x - stat.halfL - 6) * 0.12),
          )
      }
    }
  }

  // Never carry more way than can be taken off before shoaling water.
  const cos = Math.cos(b.yaw),
    sin = Math.sin(b.yaw)
  const here = clearance(b.x, b.z, avoid, reef)
  const reach = (b.speed * b.speed) / (2 * BRAKE) + 8
  for (let s = 2; s <= reach; s += 2) {
    const room = clearance(b.x + cos * s, b.z + sin * s, avoid, reef)
    if (room < HARD + 0.4 && room < here) {
      wantSpeed = Math.min(wantSpeed, Math.sqrt(2 * BRAKE * Math.max(0, s - 3)))
      break
    }
  }

  const oldSpeed = b.speed,
    oldRate = b.yawRate
  b.speed = Math.max(
    0,
    oldSpeed +
      clamp(wantSpeed - oldSpeed, dt * (wantSpeed > oldSpeed ? THRUST : BRAKE)),
  )
  b.yawRate += (wantTurn - oldRate) * (1 - Math.exp(-dt / HELM_RESPONSE))
  if (!target && Math.abs(b.yawRate) < 0.0005) b.yawRate = 0
  const turn = (oldRate + b.yawRate) * dt * 0.5
  const travel = (oldSpeed + b.speed) * dt * 0.5
  const nx = b.x + travel * Math.cos(b.yaw + turn / 2),
    nz = b.z + travel * Math.sin(b.yaw + turn / 2)
  b.yaw += turn
  const room = clearance(nx, nz, avoid, reef)
  if (room < HARD && room < here - 0.01) {
    b.speed = 0
  } else {
    b.x = nx
    b.z = nz
  }
  if (dist(b, r.trail[r.trail.length - 1]) >= 4) {
    r.trail.push({ x: b.x, z: b.z })
    // Long detours keep their shape but not every breadcrumb.
    if (r.trail.length > 1600)
      r.trail = r.trail.filter((_, i) => i % 2 === 0 || i > 1400)
  }
}

function chooseSlip(r: Rescue): Point[] {
  const stat = SHIP_STATS[r.ship]
  const abeam = stat.halfB + 8
  const c = toLocal(r, r.craft)
  const room = (side: number) => {
    const p = toWorld(r, -2, side * abeam)
    return shoreRoom(p.x, p.z)
  }
  let side = room(1) >= room(-1) ? 1 : -1
  // Stay on the side it already holds rather than crossing under the stern.
  if (Math.abs(c.z) > 6 && room(Math.sign(c.z)) >= CRAFT_ROOM)
    side = Math.sign(c.z)
  // A slip outside the harbor cannot finish the trip, so take the inner side.
  const inside = (s: number) =>
    dist(toWorld(r, -2, s * abeam), HOME) <= HARBOR_ZONE.r - 2.5
  const swap = !inside(side) && inside(-side) && room(-side) >= CRAFT_ROOM
  if (swap) side = -side
  const slip = [toWorld(r, -2, side * abeam)]
  if (c.x < -stat.halfL) slip.unshift(toWorld(r, -stat.halfL - 5, side * abeam))
  else if (swap && c.z * side < 0)
    // Already alongside the other beam: go around the stern.
    slip.unshift(
      toWorld(r, -stat.halfL - 8, -side * abeam),
      toWorld(r, -stat.halfL - 8, side * abeam),
    )
  return slip
}

function stepCraft(r: Rescue, dt: number) {
  const { nav, craft } = r
  const b = r.world.boats[0]
  const stat = SHIP_STATS[b.ship]
  const local = toLocal(r, craft)
  const gap = dist(craft, b)
  const top = CRAFT_CALM + (CRAFT_SWELL - CRAFT_CALM) * swellAt(craft)
  let aim: Point | null = null,
    want = 0

  if (nav.slip) {
    if (nav.slip.length > 1 && dist(craft, nav.slip[0]) < 3.5) nav.slip.shift()
    aim = nav.slip[0]
    const d = dist(craft, aim)
    want = nav.slip.length === 1 && d < 2 ? 0 : Math.min(1.5, 0.35 + d * 0.16)
  } else if (lineClear(craft, b, CRAFT_ROOM, null)) {
    nav.wake = []
    if (local.x < -stat.halfL + 3) {
      aim = toWorld(r, -stat.halfL, 0)
      want = gap < 21 ? 0 : b.speed + (gap - FOLLOW_GAP) * 0.22
    } else {
      // Let the ship go by, then fall in astern.
      aim = toWorld(r, -stat.halfL - 13, local.z < 0 ? -15 : 15)
      want = (gap - 42) * 0.2
    }
  } else {
    // Land is in between, so follow the safe water the ship has marked.
    while (
      nav.wake.length > 1 &&
      (dist(craft, nav.wake[0]) < 5 ||
        lineClear(craft, nav.wake[1], CRAFT_ROOM, null))
    )
      nav.wake.shift()
    const lost =
      !nav.wake.length ||
      (nav.wake.length === 1 && dist(craft, nav.wake[0]) < 5) ||
      !lineClear(craft, nav.wake[0], CRAFT_ROOM, null)
    if (lost && r.world.time >= nav.craftReplanAt) {
      nav.craftReplanAt = r.world.time + 1
      nav.wake = planCourse(craft, freePoint(b, null), null)
    } else if (nav.wake.length) {
      const tail = nav.wake[nav.wake.length - 1]
      if (dist(tail, b) > 6 && lineClear(tail, b, CRAFT_ROOM, null))
        nav.wake.push({ x: b.x, z: b.z })
    }
    aim = nav.wake[0] ?? null
    want = top
  }

  want = Math.max(0, Math.min(top, want))
  if (aim) {
    const error = wrap(
      Math.atan2(aim.z - craft.z, aim.x - craft.x) - craft.heading,
    )
    if (want > 0.05 || nav.craftSpeed > 0.05)
      craft.heading = wrap(craft.heading + clamp(error * 1.2, CRAFT_TURN) * dt)
    want *= Math.max(0.12, Math.cos(error))
  }
  nav.craftSpeed += clamp(want - nav.craftSpeed, CRAFT_THRUST * dt)

  let nx = craft.x + Math.cos(craft.heading) * nav.craftSpeed * dt,
    nz = craft.z + Math.sin(craft.heading) * nav.craftSpeed * dt
  // The small boat always gives way and sidesteps the big hull.
  const berthing = nav.slip !== null
  const beam = stat.halfB + (berthing ? 3.5 : 7)
  const ahead = stat.halfL + (b.speed > 0.3 ? 16 : 3)
  if (
    local.x > -stat.halfL - 3 &&
    local.x < ahead &&
    Math.abs(local.z) < beam
  ) {
    const push =
      3 * Math.min(1, ((beam - Math.abs(local.z)) / beam) * 2.5 + 0.1) * dt
    const side = local.z < 0 ? -1 : 1
    nx -= Math.sin(b.yaw) * side * push
    nz += Math.cos(b.yaw) * side * push
  }
  const room = shoreRoom(nx, nz)
  if (room >= CRAFT_ROOM - 1 || room >= shoreRoom(craft.x, craft.z)) {
    craft.x = nx
    craft.z = nz
  } else {
    nav.craftSpeed = 0
  }
}

function stepMooring(r: Rescue, dt: number) {
  const { nav } = r
  const b = r.world.boats[0]
  const moored =
    nav.queue.length === 0 && b.speed < 0.05 && dist(b, HOME) <= HARBOR_ZONE.r
  if (!moored) {
    nav.slip = null
    nav.moored = 0
    return
  }
  if (r.gap > 45) return
  if (!nav.slip) nav.slip = chooseSlip(r)
  nav.moored += dt
  const alongside =
    nav.slip.length === 1 &&
    dist(r.craft, nav.slip[0]) < 3 &&
    nav.craftSpeed < 0.7
  const late = nav.moored > MOOR_TIMEOUT
  if (dist(r.craft, HOME) > HARBOR_ZONE.r) {
    // Still outside the harbor: never arrived, but try the approach afresh.
    if (late) {
      nav.slip = null
      nav.moored = 0
    }
    return
  }
  if (alongside || late) {
    r.phase = 'arrived'
    r.slow = false
    nav.craftSpeed = 0
    nav.halted = null
    b.speed = 0
    b.yawRate = 0
  }
}

function inSight(r: Rescue): boolean {
  const b = r.world.boats[0]
  const d = dist(b, r.craft)
  if (d > SIGHT_RANGE) return false
  const n = Math.max(1, Math.ceil(d / 3))
  for (let i = 1; i < n; i++) {
    const u = i / n
    if (
      isLand('duel', b.x + (r.craft.x - b.x) * u, b.z + (r.craft.z - b.z) * u)
    )
      return false
  }
  return true
}

function updatePhase(r: Rescue) {
  if (r.phase === 'depart' && dist(r.world.boats[0], HOME) > HARBOR_EXIT)
    r.phase = 'search'
  if (r.phase === 'signal') {
    if (!r.visible || r.gap > SIGNAL_LOST) r.phase = 'search'
  } else if (adrift(r) && r.visible && r.gap <= SIGNAL_RANGE) {
    r.phase = 'signal'
  }
}

export function stepRescue(r: Rescue, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return
  const steps = Math.max(1, Math.ceil(dt / TICK - 1e-9))
  const h = dt / steps
  const b = r.world.boats[0]
  for (let i = 0; i < steps; i++) {
    r.world.time += h
    if (r.phase === 'arrived') continue
    stepShip(r, h)
    if (adrift(r)) {
      r.craft.heading = 0.6 + 0.16 * Math.sin(r.world.time * 0.31)
    } else {
      stepCraft(r, h)
    }
    r.gap = dist(b, r.craft)
    if (r.phase === 'escort') {
      r.slow = r.gap > (r.slow ? SLOW_OFF : SLOW_ON)
      stepMooring(r, h)
    }
    if (r.free) stepLookout(r.free, b, r.free.weather, MARKS, r.world.time, h)
  }
  if (r.free) {
    lookAround(r, r.free)
    if (!r.nav.dest) moorings.delete(r)
  } else {
    r.visible = inSight(r)
    updatePhase(r)
  }
  syncGoal(r)
}
