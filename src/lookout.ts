import {
  SHIP_STATS,
  clamp,
  terrainHeight,
  type Boat,
  type ShipClass,
  type Weather,
} from './sim'
import { reefHeight } from './reef'
import { OCEAN_EDGE, oceanHeight } from './ocean'

// The captain's telescope and the two search aids of a free voyage.

export type Subject = 'fishing' | 'light'
export type Lookout = {
  open: boolean
  // Absolute, atan2(dz, dx). Pitch is positive upward.
  yaw: number
  pitch: number
  zoom: 2 | 4
  // The assisted subject, or else the closest one in view.
  focus: Subject | null
  status: 'search' | 'blocked' | 'far' | 'aim' | 'steady' | 'found'
  progress: number
  // Seen with the player's own eyes, in order.
  found: Subject[]
  // Reported by radar or planes: a clue, never a sighting.
  contacts: Subject[]
  // Contacts of the latest scan alone, kept until the next one starts.
  hits: Subject[]
  // Elapsed share of a running search, or -1.
  scan: number
  // Bank is positive with the right wing down, as in a turn toward +yaw.
  planes: { x: number; y: number; z: number; yaw: number; bank: number }[]
}

type Point = { x: number; z: number }
type Flight = Point & { beam: 1 | -1; turn: 1 | -1 }

// Bookkeeping behind the telescope. The UI and the 3D view never need it.
export type Watch = {
  // The player has aimed since the telescope opened. Nothing is found before.
  armed: boolean
  lock: Subject | null
  glide: number
  held: number
  scanFrom: number
  flights: Flight[]
}

type Station = { scope: Lookout; watch: Watch }
// `y` is the point to center on; `low` to `high` is the whole silhouette.
type Mark = Point & { y: number; low: number; high: number; half: number }
export type Marks = Record<Subject, Mark>

export const EYE = 10
export const SUBJECTS: readonly Subject[] = ['fishing', 'light']

const SCOPE_FOV = { 2: 26, 4: 13 } as const
const TAU = Math.PI * 2
const HOLD = 0.8
const GLIDE = 0.6
// Wider turns cut straight to the subject instead of whirling past the sea.
const CUT = 0.7
// Shares of the field of view: just around the drawn ring, and anywhere in sight.
const CENTER = 0.09
const IN_VIEW = 0.42
// The telescope opens a little beside its subject, leaving the find to the player.
const BESIDE = 0.35
const PITCH_DOWN = -0.6
const PITCH_UP = 0.75
const TREETOPS = 1

// How far each silhouette still stands out from the haze. Even in fog this is
// about twice the distance at which the ship stops beside a landmark.
const SIGHT: Record<Weather, Record<Subject, number>> = {
  clear: { light: 278, fishing: 180 },
  storm: { light: 230, fishing: 130 },
  typhoon: { light: 170, fishing: 105 },
  fog: { light: 130, fishing: 90 },
}

const RADAR_TIME = 5
const RADAR_REACH = 135
// Share of a turn that a bearing may slip past the sweep between two steps.
const RADAR_SLIP = 0.005
const FLIGHT_TIME = 16
const LAUNCH_GAP = 0.45
const PLANE_SIGHT = 80
const PLANE_LOOKS_FROM = 1.5

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const shortFov = (zoom: 2 | 4) => (SCOPE_FOV[zoom] * Math.PI) / 180
const smooth = (v: number) => {
  const x = Math.max(0, Math.min(1, v))
  return x * x * (3 - 2 * x)
}

// Vertical field of view in degrees, fixed across the shorter screen side.
export function scopeFov(zoom: 2 | 4, aspect: number): number {
  const base = SCOPE_FOV[zoom]
  if (!(aspect > 0) || aspect >= 1) return base
  const half = Math.tan((base * Math.PI) / 360) / aspect
  return (Math.atan(half) * 360) / Math.PI
}

const groundHeight = (x: number, z: number) =>
  Math.max(terrainHeight('duel', x, z), reefHeight(x, z), oceanHeight(x, z))

// Heights follow the 3D models: the wheelhouse of the boat and the lamp of the
// lighthouse, 15.15 above the ground it stands on.
export function createMarks(fishing: Point, light: Point): Marks {
  const ground = groundHeight(light.x, light.z)
  return {
    fishing: { x: fishing.x, z: fishing.z, y: 1.1, low: 0, high: 3, half: 2.4 },
    light: {
      x: light.x,
      z: light.z,
      y: ground + 15.15,
      low: ground + 2,
      high: ground + 18.7,
      half: 2.4,
    },
  }
}

export const createLookout = (): Lookout => ({
  open: false,
  yaw: 0,
  pitch: 0,
  zoom: 2,
  focus: null,
  status: 'search',
  progress: 0,
  found: [],
  contacts: [],
  hits: [],
  scan: -1,
  planes: [],
})

export const createWatch = (): Watch => ({
  armed: false,
  lock: null,
  glide: 0,
  held: 0,
  scanFrom: 0,
  flights: [],
})

function bearing(from: Point, to: Point) {
  const dx = to.x - from.x,
    dz = to.z - from.z
  return { yaw: Math.atan2(dz, dx), range: Math.max(1, Math.hypot(dx, dz)) }
}

function hillBetween(from: Point, mark: Mark): boolean {
  const n = Math.ceil(bearing(from, mark).range / 2)
  for (let i = 1; i < n; i++) {
    const u = i / n
    const ground = groundHeight(
      from.x + (mark.x - from.x) * u,
      from.z + (mark.z - from.z) * u,
    )
    if (ground > 0 && ground + TREETOPS > EYE + (mark.y - EYE) * u) return true
  }
  return false
}

function clearAim({ scope, watch }: Station) {
  watch.lock = null
  watch.held = 0
  scope.focus = null
  scope.status = 'search'
  scope.progress = 0
}

export function openScope(
  s: Station,
  boat: Boat,
  marks: Marks,
  toward: Subject | null,
) {
  if (s.scope.open) return
  clearAim(s)
  s.watch.armed = false
  s.scope.open = true
  s.scope.yaw = wrap(
    (toward ? bearing(boat, marks[toward]).yaw : boat.yaw) -
      shortFov(s.scope.zoom) * BESIDE,
  )
  s.scope.pitch = 0
}

export function closeScope(s: Station) {
  s.scope.open = false
  s.watch.armed = false
  clearAim(s)
}

export function focusScope(
  s: Station,
  boat: Boat,
  marks: Marks,
  subject: Subject,
) {
  const { scope, watch } = s
  if (scope.open && watch.lock === subject) return
  const { yaw } = bearing(boat, marks[subject])
  const cut = !scope.open || Math.abs(wrap(yaw - scope.yaw)) > CUT
  const same = scope.open && scope.focus === subject
  if (!same) clearAim(s)
  scope.open = true
  scope.focus = subject
  watch.armed = true
  watch.lock = subject
  watch.glide = cut ? 0 : GLIDE
  if (!same) scope.status = 'aim'
  if (cut) track(s, boat, marks, 0)
}

export function panScope({ scope, watch }: Station, yaw: number, pitch: number) {
  if (!scope.open || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return
  if (!yaw && !pitch) return
  watch.armed = true
  watch.lock = null
  scope.yaw = wrap(scope.yaw + yaw)
  scope.pitch = Math.max(PITCH_DOWN, Math.min(PITCH_UP, scope.pitch + pitch))
}

// Ease onto the assisted subject, then hold it exactly while the ship moves.
function track({ scope, watch }: Station, boat: Boat, marks: Marks, dt: number) {
  if (!watch.lock) return
  const mark = marks[watch.lock]
  const { yaw, range } = bearing(boat, mark)
  const pitch = Math.atan2(mark.y - EYE, range)
  const k = watch.glide > 0 ? Math.min(1, (2 * dt) / watch.glide) : 1
  watch.glide = k < 1 ? watch.glide - dt : 0
  scope.yaw = wrap(scope.yaw + wrap(yaw - scope.yaw) * k)
  scope.pitch += (pitch - scope.pitch) * k
}

// Angle from the middle of the view to the nearest part of the silhouette.
function offCenter(scope: Lookout, boat: Boat, mark: Mark): number {
  const { yaw, range } = bearing(boat, mark)
  const side = wrap(yaw - scope.yaw) * Math.cos(scope.pitch)
  const low = Math.atan2(mark.low - EYE, range),
    high = Math.atan2(mark.high - EYE, range)
  const rise = Math.max(0, low - scope.pitch, scope.pitch - high)
  return Math.max(0, Math.hypot(side, rise) - mark.half / range)
}

function observe(
  s: Station,
  boat: Boat,
  weather: Weather,
  marks: Marks,
  dt: number,
) {
  const { scope, watch } = s
  const fov = shortFov(scope.zoom)
  const [target] = SUBJECTS.map((id) => ({
    id,
    off: offCenter(scope, boat, marks[id]),
  }))
    .filter(({ id, off }) =>
      watch.lock ? id === watch.lock : off <= fov * IN_VIEW,
    )
    .map(({ id, off }) => {
      const known = scope.found.includes(id)
      const hidden = known
        ? null
        : hillBetween(boat, marks[id])
          ? ('blocked' as const)
          : bearing(boat, marks[id]).range > SIGHT[weather][id]
            ? ('far' as const)
            : null
      // Of two subjects side by side, prefer the one that can be found now.
      const rank = off + (known || hidden ? fov * 0.2 : 0)
      return { id, off, known, hidden, rank }
    })
    .sort((a, b) => a.rank - b.rank)
  if (!target) {
    clearAim(s)
    return
  }
  if (scope.focus !== target.id) watch.held = 0
  scope.focus = target.id
  if (target.known) {
    scope.status = 'found'
  } else if (target.hidden) {
    scope.status = target.hidden
    watch.held = 0
  } else if (!watch.armed || target.off > fov * CENTER) {
    // Luck on opening does not count. A small slip only takes back a little.
    scope.status = 'aim'
    watch.held = Math.max(0, watch.held - dt)
  } else {
    scope.status = 'steady'
    watch.held += dt
    if (watch.held >= HOLD - 1e-9) {
      scope.status = 'found'
      scope.found = [...scope.found, target.id]
    }
  }
  scope.progress =
    scope.status === 'found' ? 1 : Math.min(1, watch.held / HOLD)
}

const scanTime = (ship: ShipClass) =>
  SHIP_STATS[ship].hasRadar
    ? RADAR_TIME
    : SHIP_STATS[ship].hasRecon
      ? FLIGHT_TIME
      : 0

export function startScan(s: Station, boat: Boat, marks: Marks, time: number) {
  if (s.scope.scan >= 0 || !scanTime(boat.ship)) return
  s.scope.scan = 0
  s.scope.hits = []
  s.watch.scanFrom = time
  if (!SHIP_STATS[boat.ship].hasRecon) return
  s.watch.flights = planFlights(boat, marks)
  s.scope.planes = s.watch.flights.map((f, i) => planeAt(boat, marks, f, i, 0))
}

function report(scope: Lookout, id: Subject) {
  if (!scope.contacts.includes(id)) scope.contacts = [...scope.contacts, id]
  if (!scope.hits.includes(id)) scope.hits = [...scope.hits, id]
}

function stepScan(
  { scope, watch }: Station,
  boat: Boat,
  marks: Marks,
  time: number,
) {
  if (scope.scan < 0) return
  const elapsed = time - watch.scanFrom
  const share = Math.min(1, elapsed / scanTime(boat.ship))
  if (SHIP_STATS[boat.ship].hasRadar) {
    // One clockwise turn from north. Radar pierces fog but not a mountain.
    const swept = share - scope.scan + RADAR_SLIP
    for (const id of SUBJECTS) {
      const { yaw, range } = bearing(boat, marks[id])
      const at = (yaw / TAU + 1.25) % 1
      // How far the sweep is past the subject, also across north.
      const past = (share - at + 1) % 1
      const crossed =
        past <= swept || (share >= 1 && at <= RADAR_SLIP)
      if (range <= RADAR_REACH && crossed && !hillBetween(boat, marks[id]))
        report(scope, id)
    }
  } else {
    scope.planes = watch.flights.map((f, i) =>
      planeAt(boat, marks, f, i, elapsed),
    )
    scope.planes.forEach((p, i) => {
      if (elapsed - i * LAUNCH_GAP < PLANE_LOOKS_FROM) return
      for (const id of SUBJECTS)
        if (bearing(p, marks[id]).range <= PLANE_SIGHT) report(scope, id)
    })
  }
  scope.scan = share < 1 ? share : -1
  if (share >= 1) scope.planes = []
}

// Each plane flies a leaf-shaped loop: out along one edge, around the tip and
// home along the other. LEAF is its half width as a share of its length.
const LEAF = 0.25
const LEAF_LENGTHS = (() => {
  const steps = 128
  const sums = [0]
  for (let i = 0; i < steps; i++) {
    const s = ((i + 0.5) / steps) * Math.PI
    sums.push(sums[i] + Math.hypot(Math.cos(s), 2 * LEAF * Math.cos(2 * s)))
  }
  return sums.map((v) => v / sums[steps])
})()

// Place on the loop, 0 to 1, after a share of the flight time. Planes gather
// speed, hurry outward and slow down again beside the ship.
function leafAt(share: number): number {
  const ramp = 0.12
  const u = Math.pow(Math.max(0, Math.min(1, share)), 0.85)
  const way =
    (u < ramp
      ? (u * u) / (2 * ramp)
      : u > 1 - ramp
        ? 1 - ramp - ((1 - u) * (1 - u)) / (2 * ramp)
        : u - ramp / 2) /
    (1 - ramp)
  const last = LEAF_LENGTHS.length - 1
  let i = 1
  while (i < last && LEAF_LENGTHS[i] < way) i++
  const from = LEAF_LENGTHS[i - 1]
  return Math.min(1, (i - 1 + (way - from) / (LEAF_LENGTHS[i] - from)) / last)
}

// Heading on the loop, relative to the line from the ship to its tip.
const leafYaw = (s: number, turn: number) =>
  Math.atan2(turn * 2 * LEAF * Math.cos(TAU * s), Math.cos(Math.PI * s))

// A fan of three: one over each subject, one over the open bay beside them.
function planFlights(boat: Boat, marks: Marks): Flight[] {
  const out = (yaw: number, reach: number): Point => ({
    x: boat.x + Math.cos(yaw) * reach,
    z: boat.z + Math.sin(yaw) * reach,
  })
  const lines = SUBJECTS.map((id) => bearing(boat, marks[id]))
  const tips = lines.map(({ yaw, range }) =>
    // From the far corners a distant look is enough.
    out(
      yaw,
      Math.min(
        340,
        range > 230 ? 230 + (range - 230) * 0.75 : Math.max(95, range),
      ),
    ),
  )
  const fan = wrap(lines[1].yaw - lines[0].yaw) < 0 ? -0.7 : 0.7
  const [bay] = [out(lines[0].yaw - fan, 140), out(lines[1].yaw + fan, 140)]
    .map((p) => ({
      x: clamp(p.x, OCEAN_EDGE - 16),
      z: clamp(p.z, OCEAN_EDGE - 16),
    }))
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
  return [...tips, bay].map((tip): Flight => {
    // Leave on the side of the tip and swing away from the hull.
    const rel = bearing(boat, tip).yaw - boat.yaw
    const beam: Flight['beam'] = Math.sin(rel) < 0 ? -1 : 1
    return { ...tip, beam, turn: Math.cos(rel) < 0 ? (beam > 0 ? -1 : 1) : beam }
  })
}

function planeAt(
  boat: Boat,
  marks: Marks,
  { x, z, beam, turn }: Flight,
  index: number,
  elapsed: number,
): Lookout['planes'][number] {
  const span = FLIGHT_TIME - index * LAUNCH_GAP
  const t = Math.max(0, Math.min(span, elapsed - index * LAUNCH_GAP))
  const s = leafAt(t / span)
  // Take off beside the moving stern and land on its other side.
  const stat = SHIP_STATS[boat.ship]
  const aft = 2 - stat.halfL - index * 4,
    abeam = beam * (stat.halfB + 3) * Math.cos(Math.PI * s)
  const c = Math.cos(boat.yaw),
    n = Math.sin(boat.yaw)
  const stern = { x: boat.x + aft * c - abeam * n, z: boat.z + aft * n + abeam * c }
  const { yaw, range } = bearing(stern, { x, z })
  const ahead = range * Math.sin(Math.PI * s),
    side = turn * range * LEAF * Math.sin(TAU * s)
  const at = {
    x: stern.x + Math.cos(yaw) * ahead - Math.sin(yaw) * side,
    z: stern.z + Math.sin(yaw) * ahead + Math.cos(yaw) * side,
  }

  // Cruise low enough to watch from the ship, rising over hills and the tower.
  const climb = smooth(t / 3) * smooth((span - t) / 3.5)
  const cruise = 0.8 + (21 + index * 3) * climb
  const floor = Math.max(
    groundHeight(at.x, at.z) * 1.3,
    ...SUBJECTS.map(
      (id) =>
        (marks[id].high + 6) *
        smooth(1 - bearing(at, marks[id]).range / 50) *
        climb,
    ),
  )
  const y = (cruise + floor + Math.hypot(cruise - floor, 2)) / 2

  const swing = wrap(
    leafYaw(leafAt((t + 0.15) / span), turn) -
      leafYaw(leafAt((t - 0.15) / span), turn),
  )
  return {
    ...at,
    y,
    yaw: wrap(yaw + leafYaw(s, turn)),
    bank: clamp((swing / 0.3) * 0.9, 0.7) * climb,
  }
}

export function stepLookout(
  s: Station,
  boat: Boat,
  weather: Weather,
  marks: Marks,
  time: number,
  dt: number,
) {
  stepScan(s, boat, marks, time)
  if (!s.scope.open) return
  track(s, boat, marks, dt)
  observe(s, boat, weather, marks, dt)
}
