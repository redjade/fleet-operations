import type { FamilyInfo } from './FamilyUI'
import { panScope } from './lookout'
import type { Rescue } from './rescue'

export type FamilyUpdate = { info: FamilyInfo; r: Rescue | null }

// The server sails both ships. This side only smooths what it reports, and
// turns the telescope at once instead of waiting for the reply.

// Seconds behind the newest report, so there is always a next one to glide to.
const DELAY = 0.12
const MAX_LAG = 0.6
const MAX_REPORTS = 30
const PAN_EVERY = 80
// How long the player's own aim, zoom or closing outlasts older reports, in ms.
const PAN_HOLD = 450
const FOCUS_HOLD = 200
const OPEN_HOLD = 250
const GUESS_HOLD = 600
const JUMP = 12
const CUT = 0.7

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const turn = (a: number, b: number, u: number) => a + wrap(b - a) * u
const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v))

// A voyage of its own to draw from, so that no report is ever changed.
const copyVoyage = (r: Rescue): Rescue => ({
  ...r,
  world: { ...r.world, boats: r.world.boats.map((b) => ({ ...b })) },
  craft: { ...r.craft },
  paths: { inner: [], outer: [] },
  trail: [],
  free: r.free && {
    ...r.free,
    scope: { ...r.free.scope },
    watch: { ...r.free.watch },
  },
})

export function createFamily(send: (k: string, v?: unknown) => void) {
  let info: FamilyInfo | null = null
  // The same object for a whole round; the camera and the charts rely on it.
  let shown: Rescue | null = null
  let reports: Rescue[] = []
  let clock = 0
  let receivedAt = 0
  let pan: [number, number] = [0, 0]
  let panSentAt = 0
  let aimHeldUntil = 0
  let slip = { yaw: 0, pitch: 0 }
  let closedUntil = 0
  let zoomed: { zoom: 2 | 4; until: number } | null = null
  let offline = false
  let needsResync = false

  // Both players agreed to a break: the shared sea stands still.
  const resting = () => info?.phase === 'playing' && info.rest.paused

  function setOffline(next: boolean) {
    offline = next
    if (next) {
      needsResync = true
      pan = [0, 0]
      slip = { yaw: 0, pitch: 0 }
      aimHeldUntil = closedUntil = 0
      zoomed = null
    }
  }

  function flushPan(now: number) {
    if (!pan[0] && !pan[1]) return
    send('pan', pan)
    pan = [0, 0]
    panSentAt = now
  }

  function begin(next: Rescue) {
    reports = [next]
    clock = next.world.time
    shown = copyVoyage(next)
    pan = [0, 0]
    slip = { yaw: 0, pitch: 0 }
    aimHeldUntil = closedUntil = 0
    zoomed = null
  }

  // Everything but motion counts as soon as it is known.
  function adopt(r: Rescue, next: Rescue, now: number) {
    const { world, craft: _craft, paths: _paths, trail: _trail, free, ...rest } =
      next
    Object.assign(r, rest)
    const { time: _time, boats, ...sea } = world
    Object.assign(r.world, sea)
    r.world.boats = boats.map((b) => {
      const old = r.world.boats.find((o) => o.slot === b.slot)
      if (!old) return { ...b }
      const { x, z, yaw, yawRate, speed } = old
      return Object.assign(old, b, { x, z, yaw, yawRate, speed })
    })
    if (!free || !r.free) return
    const { scope, watch, ...voyage } = free
    Object.assign(r.free, voyage)
    Object.assign(r.free.watch, watch)
    const mine = r.free.scope
    if (zoomed && (zoomed.zoom === scope.zoom || now >= zoomed.until))
      zoomed = null
    const open = scope.open && now >= closedUntil
    const opened = open && !mine.open
    const { yaw, pitch } = opened ? scope : mine
    const { scan, planes } = mine
    Object.assign(mine, scope, {
      open,
      yaw,
      pitch,
      scan,
      planes,
      zoom: zoomed?.zoom ?? scope.zoom,
    })
    // Older reports still hold the aim from before the telescope was raised.
    if (opened) aimHeldUntil = now + OPEN_HOLD
  }

  // Returns true when a new round begins or a reconnect resyncs the voyage.
  function receive({ info: news, r: next }: FamilyUpdate, now: number): boolean {
    const round = info?.round
    const resyncing = needsResync
    offline = false
    needsResync = false
    info = news
    receivedAt = now
    if (resting()) {
      // Orders still on their way are refused, so only the report counts.
      pan = [0, 0]
      closedUntil = 0
      zoomed = null
    }
    let fresh = false
    if (news.phase === 'waiting') {
      shown = null
      reports = []
    } else if (next) {
      const newest = reports[reports.length - 1]
      fresh =
        resyncing ||
        !shown ||
        !newest ||
        round !== news.round ||
        next.world.time < newest.world.time
      if (fresh) begin(next)
      else if (shown) {
        if (next.world.time > newest.world.time) reports.push(next)
        else reports[reports.length - 1] = next
        if (reports.length > MAX_REPORTS) reports.shift()
        adopt(shown, next, now)
      }
    }
    if (news.phase !== 'playing') {
      pan = [0, 0]
      if (shown?.free) shown.free.scope.open = false
    }
    return fresh
  }

  function tick(now: number, dt: number) {
    const newest = reports[reports.length - 1].world.time
    if (info?.phase !== 'playing') {
      // The ships lie still, but the waves behind the card keep rolling.
      clock += dt
      return
    }
    const still = resting() || offline
    const since = still ? 0 : Math.min(0.2, (now - receivedAt) / 1000)
    const rate = info.hurry?.every(Boolean) ? 2 : 1
    const lag = newest + (since - DELAY) * rate - clock
    // A break holds the clock where it is, so the glide goes on from there.
    if (lag > MAX_LAG) clock += lag
    else if (!still) clock += dt * rate * clamp(1 + lag * 3, 0.5, 1.5)
    clock = Math.min(clock, newest)
  }

  function advance(now: number, dt: number) {
    if (!offline && now - panSentAt >= PAN_EVERY) flushPan(now)
    const r = shown
    if (!r || !reports.length) return
    tick(now, dt)
    while (reports.length > 2 && reports[1].world.time <= clock) reports.shift()
    const a = reports[0],
      b = reports[1] ?? a
    const span = b.world.time - a.world.time
    const u = span > 0 ? clamp((clock - a.world.time) / span, 0, 1) : 1

    r.world.time = clock
    for (const boat of r.world.boats) {
      const to = b.world.boats.find((o) => o.slot === boat.slot)
      if (!to) continue
      const from = a.world.boats.find((o) => o.slot === boat.slot) ?? to
      const k = Math.hypot(to.x - from.x, to.z - from.z) > JUMP ? 1 : u
      boat.x = mix(from.x, to.x, k)
      boat.z = mix(from.z, to.z, k)
      boat.yaw = turn(from.yaw, to.yaw, k)
      boat.yawRate = mix(from.yawRate, to.yawRate, k)
      boat.speed = mix(from.speed, to.speed, k)
    }
    r.craft.x = mix(a.craft.x, b.craft.x, u)
    r.craft.z = mix(a.craft.z, b.craft.z, u)
    r.craft.heading = turn(a.craft.heading, b.craft.heading, u)

    const from = a.free?.scope,
      to = b.free?.scope,
      scope = r.free?.scope
    if (!from || !to || !scope) return
    scope.scan =
      from.scan >= 0 && to.scan >= from.scan
        ? mix(from.scan, to.scan, u)
        : to.scan
    scope.planes =
      from.planes.length === to.planes.length
        ? to.planes.map((q, i) => {
            const p = from.planes[i]
            return {
              x: mix(p.x, q.x, u),
              y: mix(p.y, q.y, u),
              z: mix(p.z, q.z, u),
              yaw: turn(p.yaw, q.yaw, u),
              bank: mix(p.bank, q.bank, u),
            }
          })
        : to.planes
    if (!scope.open) return
    const k = Math.abs(wrap(to.yaw - from.yaw)) > CUT ? 1 : u
    const yaw = turn(from.yaw, to.yaw, k),
      pitch = mix(from.pitch, to.pitch, k)
    if (now < aimHeldUntil) {
      slip = { yaw: wrap(scope.yaw - yaw), pitch: scope.pitch - pitch }
      return
    }
    // Ease away whatever still differs, unless the view really cut elsewhere.
    const keep = Math.abs(slip.yaw) > CUT ? 0 : Math.exp(-dt * 10)
    slip = { yaw: slip.yaw * keep, pitch: slip.pitch * keep }
    scope.yaw = wrap(yaw + slip.yaw)
    scope.pitch = pitch + slip.pitch
  }

  function look(v: unknown, now: number) {
    const free = shown?.free
    if (!free?.scope.open || !Array.isArray(v)) return
    const yaw = Number(v[0]),
      before = free.scope.pitch
    if (!Number.isFinite(yaw) || !Number.isFinite(Number(v[1]))) return
    panScope(free, yaw, Number(v[1]))
    pan[0] += yaw
    pan[1] += free.scope.pitch - before
    aimHeldUntil = now + PAN_HOLD
    if (now - panSentAt >= PAN_EVERY) flushPan(now)
  }

  function order(k: string, v?: unknown) {
    if (offline) return
    if (resting() && !(k === 'rest' && v === 'ready')) return
    const now = performance.now()
    if (k === 'pan') {
      look(v, now)
      return
    }
    // The last of a drag goes first, or it would undo what follows.
    flushPan(now)
    const scope = shown?.free?.scope
    if (k === 'close' || k === 'visit') {
      closedUntil = now + GUESS_HOLD
      if (scope) scope.open = false
    } else if (k === 'open' || k === 'focus') {
      closedUntil = 0
      if (k === 'focus') aimHeldUntil = Math.min(aimHeldUntil, now + FOCUS_HOLD)
    } else if (k === 'zoom' && (v === 2 || v === 4)) {
      zoomed = { zoom: v, until: now + GUESS_HOLD }
      if (scope) scope.zoom = v
    }
    send(k, v)
  }

  return {
    info: () => info,
    voyage: () => shown,
    resting,
    setOffline,
    receive,
    advance,
    order,
  }
}
