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
  type World,
} from './sim'

export type RescueShip = 'iowa' | 'bismarck'
export type Route = 'inner' | 'outer'
export type Point = { x: number; z: number }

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
  ship: RescueShip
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

const HOME: Point = { x: HARBOR_ZONE.x, z: HARBOR_ZONE.z }
// Clear of the pier head even with the whole bow pointing at the quay.
const BERTH: Point = { x: 57, z: 54 }
// Behind the island on the line of sight from the harbor.
const CRAFT: Point = { x: -162, z: -156 }
const BEACON: Point = { x: -94, z: -94 }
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

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const isRoute = (v: unknown): v is Route => v === 'inner' || v === 'outer'

// Approximate distance from a point to the nearest solid shore or quay.
function shoreRoom(x: number, z: number): number {
  let room = Math.hypot(x - QUAY.x, z - QUAY.z) - QUAY.r
  for (const isl of DUEL_ISLANDS) {
    const ev = islandEval(isl, x, z)
    room = Math.min(room, (ev.r - ev.shoreRadius) * Math.min(isl.rx, isl.rz))
  }
  return room
}

// Same measure with the map edge and, before contact, the drifting craft.
function clearance(x: number, z: number, avoidCraft: boolean): number {
  let room = Math.min(
    shoreRoom(x, z),
    SAFE + EDGE - Math.max(Math.abs(x), Math.abs(z)),
  )
  if (avoidCraft)
    room = Math.min(room, Math.hypot(x - CRAFT.x, z - CRAFT.z) - CRAFT_KEEP)
  return room
}

// A line that starts too close to land still counts while it leads away.
function lineClear(
  a: Point,
  b: Point,
  need: number,
  avoidCraft: boolean,
): boolean {
  const n = Math.max(1, Math.ceil(dist(a, b) / 2))
  let prev = clearance(a.x, a.z, avoidCraft)
  for (let i = 1; i <= n; i++) {
    const u = i / n
    const room = clearance(
      a.x + (b.x - a.x) * u,
      a.z + (b.z - a.z) * u,
      avoidCraft,
    )
    if (room < need && room < prev - 0.05) return false
    prev = room
  }
  return prev >= need
}

function freePoint(p: Point, avoidCraft: boolean): Point {
  const x = clamp(p.x, EDGE - 1.5),
    z = clamp(p.z, EDGE - 1.5)
  if (clearance(x, z, avoidCraft) >= SAFE + 1) return { x, z }
  for (let radius = 2; radius <= 140; radius += 2) {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const q = { x: x + Math.cos(a) * radius, z: z + Math.sin(a) * radius }
      if (clearance(q.x, q.z, avoidCraft) >= SAFE + 1) return q
    }
  }
  return { ...BERTH }
}

type Chart = { nodes: Point[]; cost: number[][] }
const charts: { open: Chart | null; craft: Chart | null } = {
  open: null,
  craft: null,
}

// Rings of safe water around each obstacle, linked wherever a hull can pass.
function chartFor(avoidCraft: boolean): Chart {
  const key = avoidCraft ? 'craft' : 'open'
  const known = charts[key]
  if (known) return known
  const nodes: Point[] = []
  const add = (x: number, z: number) => {
    if (clearance(x, z, avoidCraft) >= SAFE + 1) nodes.push({ x, z })
  }
  for (const isl of DUEL_ISLANDS) {
    for (let i = 0; i < 24; i++) {
      const c = Math.cos((i / 24) * Math.PI * 2),
        s = Math.sin((i / 24) * Math.PI * 2)
      let radius = 90
      while (
        radius > 20 &&
        shoreRoom(isl.x + c * (radius - 1), isl.z + s * (radius - 1)) >= SAFE + 4
      )
        radius--
      add(isl.x + c * radius, isl.z + s * radius)
    }
  }
  if (avoidCraft) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      add(CRAFT.x + Math.cos(a) * 31, CRAFT.z + Math.sin(a) * 31)
    }
  }
  const cost = nodes.map(() => nodes.map(() => Infinity))
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++)
      if (lineClear(nodes[i], nodes[j], SAFE, avoidCraft))
        cost[i][j] = cost[j][i] = dist(nodes[i], nodes[j])
  const chart = { nodes, cost }
  charts[key] = chart
  return chart
}

// Shortest safe course from a to b, excluding a. b must be free water.
function planCourse(a: Point, b: Point, avoidCraft: boolean): Point[] {
  const lead: Point[] = []
  let from = a
  if (clearance(a.x, a.z, avoidCraft) < SAFE) {
    from = freePoint(a, avoidCraft)
    lead.push(from)
  }
  if (lineClear(from, b, SAFE, avoidCraft)) return [...lead, { ...b }]
  const { nodes, cost } = chartFor(avoidCraft)
  const best = nodes.map((n) =>
    lineClear(from, n, SAFE, avoidCraft) ? dist(from, n) : Infinity,
  )
  const finish = nodes.map((n) =>
    lineClear(n, b, SAFE, avoidCraft) ? dist(n, b) : Infinity,
  )
  const prev = nodes.map(() => -1)
  const done = nodes.map(() => false)
  let total = Infinity,
    last = -1
  for (;;) {
    let i = -1
    for (let k = 0; k < nodes.length; k++)
      if (!done[k] && best[k] < Infinity && (i < 0 || best[k] < best[i])) i = k
    if (i < 0 || best[i] >= total) break
    done[i] = true
    if (best[i] + finish[i] < total) {
      total = best[i] + finish[i]
      last = i
    }
    for (let k = 0; k < nodes.length; k++) {
      const next = best[i] + cost[i][k]
      if (!done[k] && next < best[k]) {
        best[k] = next
        prev[k] = i
      }
    }
  }
  const course: Point[] = []
  for (let i = last; i >= 0; i = prev[i]) course.unshift({ ...nodes[i] })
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
          { x: curve(p0.x, p1.x, p2.x, p3.x), z: curve(p0.z, p1.z, p2.z, p3.z) },
          true,
        ),
      )
    }
  }
  path.push({ ...CRAFT })
  return path
}

export function startRescue(ship: RescueShip): Rescue {
  const world = start('duel', 'easy')
  world.boats.push(
    spawn(0, {
      ship,
      team: 0,
      ai: null,
      x: BERTH.x,
      z: BERTH.z,
      yaw: Math.atan2(4 - BERTH.z, 8 - BERTH.x),
    }),
  )
  return {
    world,
    ship,
    phase: 'depart',
    craft: { ...CRAFT, heading: 0.6 },
    visible: false,
    home: { ...HOME },
    beacon: { ...BEACON },
    paths: { inner: buildPath('inner'), outer: buildPath('outer') },
    trail: [{ ...BERTH }],
    goal: null,
    route: null,
    slow: false,
    gap: dist(BERTH, CRAFT),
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

const adrift = (r: Rescue) =>
  r.phase === 'depart' || r.phase === 'search' || r.phase === 'signal'

function syncGoal(r: Rescue) {
  const { nav } = r
  const b = r.world.boats[0]
  const next = nav.queue[0]
  r.goal = next ? { ...next } : null
  // The tapped mark stays put while the helm works around an island.
  const mark = nav.mode === 'manual' ? nav.dest : r.goal
  b.goal = next && mark ? [mark.x, mark.z] : null
}

function sailTo(r: Rescue, point: Point) {
  const { nav } = r
  let dest = freePoint(point, adrift(r))
  // Any tap at the harbor while escorting means bringing everyone in.
  if (
    r.phase === 'escort' &&
    Math.min(dist(point, HOME), dist(dest, HOME)) < HARBOR_CATCH
  )
    dest = { ...BERTH }
  nav.mode = 'manual'
  nav.halted = null
  nav.dest = dest
  nav.queue = planCourse(r.world.boats[0], dest, adrift(r))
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
    ...planCourse(b, course[join], adrift(r)),
    ...course.slice(join + 1).map((p) => ({ ...p })),
  ]
}

function resume(r: Rescue) {
  const { nav } = r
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
      break
    case 'outbound':
      if (!adrift(r) || !isRoute(o.route)) return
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

function trimQueue(r: Rescue, avoidCraft: boolean) {
  const { nav } = r
  const b = r.world.boats[0]
  while (nav.queue.length > 1) {
    const [p, q] = nav.queue
    const passed = (q.x - p.x) * (b.x - p.x) + (q.z - p.z) * (b.z - p.z) > 0
    if (!passed && dist(b, p) > LOOK_AHEAD) break
    if (!lineClear(b, q, TRACK, avoidCraft)) break
    nav.queue.shift()
  }
  if (
    nav.queue.length &&
    r.world.time >= nav.replanAt &&
    !lineClear(b, nav.queue[0], TRACK, avoidCraft)
  ) {
    nav.replanAt = r.world.time + 0.6
    nav.queue = [
      ...planCourse(b, nav.queue[0], avoidCraft),
      ...nav.queue.slice(1),
    ]
  }
}

function stepShip(r: Rescue, dt: number) {
  const { nav } = r
  const b = r.world.boats[0]
  const stat = SHIP_STATS[b.ship]
  const avoidCraft = adrift(r)
  let wantSpeed = 0,
    wantTurn = 0
  trimQueue(r, avoidCraft)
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
      const turnLimit = (0.06 + 0.028 * b.speed) * stat.turnMult
      wantTurn = clamp(error * 0.35, turnLimit)
      wantSpeed =
        TELEGRAPH[r.speed] *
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
          wantSpeed = Math.min(wantSpeed, r.gap > WAIT_GAP ? 0 : CRAFT_SWELL * 0.5)
      }
      if (!avoidCraft) {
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
  const here = clearance(b.x, b.z, avoidCraft)
  const reach = (b.speed * b.speed) / (2 * BRAKE) + 8
  for (let s = 2; s <= reach; s += 2) {
    const room = clearance(b.x + cos * s, b.z + sin * s, avoidCraft)
    if (room < HARD + 0.4 && room < here) {
      wantSpeed = Math.min(
        wantSpeed,
        Math.sqrt(2 * BRAKE * Math.max(0, s - 3)),
      )
      break
    }
  }

  const oldSpeed = b.speed,
    oldRate = b.yawRate
  b.speed = Math.max(
    0,
    oldSpeed +
      clamp(
        wantSpeed - oldSpeed,
        dt * (wantSpeed > oldSpeed ? THRUST : BRAKE),
      ),
  )
  b.yawRate += (wantTurn - oldRate) * (1 - Math.exp(-dt / HELM_RESPONSE))
  if (!target && Math.abs(b.yawRate) < 0.0005) b.yawRate = 0
  const turn = (oldRate + b.yawRate) * dt * 0.5
  const travel = (oldSpeed + b.speed) * dt * 0.5
  const nx = b.x + travel * Math.cos(b.yaw + turn / 2),
    nz = b.z + travel * Math.sin(b.yaw + turn / 2)
  b.yaw += turn
  const room = clearance(nx, nz, avoidCraft)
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
    want =
      nav.slip.length === 1 && d < 2 ? 0 : Math.min(1.5, 0.35 + d * 0.16)
  } else if (lineClear(craft, b, CRAFT_ROOM, false)) {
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
        lineClear(craft, nav.wake[1], CRAFT_ROOM, false))
    )
      nav.wake.shift()
    const lost =
      !nav.wake.length ||
      (nav.wake.length === 1 && dist(craft, nav.wake[0]) < 5) ||
      !lineClear(craft, nav.wake[0], CRAFT_ROOM, false)
    if (lost && r.world.time >= nav.craftReplanAt) {
      nav.craftReplanAt = r.world.time + 1
      nav.wake = planCourse(craft, freePoint(b, false), false)
    } else if (nav.wake.length) {
      const tail = nav.wake[nav.wake.length - 1]
      if (dist(tail, b) > 6 && lineClear(tail, b, CRAFT_ROOM, false))
        nav.wake.push({ x: b.x, z: b.z })
    }
    aim = nav.wake[0] ?? null
    want = top
  }

  want = Math.max(0, Math.min(top, want))
  if (aim) {
    const error = wrap(Math.atan2(aim.z - craft.z, aim.x - craft.x) - craft.heading)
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
    nav.queue.length === 0 &&
    b.speed < 0.05 &&
    dist(b, HOME) <= HARBOR_ZONE.r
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
      isLand(
        'duel',
        b.x + (r.craft.x - b.x) * u,
        b.z + (r.craft.z - b.z) * u,
      )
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
  }
  r.visible = inSight(r)
  updatePhase(r)
  syncGoal(r)
}
