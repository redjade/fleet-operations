import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  createShip,
  aircraft,
  HULL_PROFILES,
  SHIP_PARTS,
  type ShipModel,
  type PartId,
} from './ship'
import { updateShipDetail } from './shipDetail'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sea, seaHeight, seaState, setOceanView, type Weather } from './sea'
import { createRadarFx, createTacticalFx, effects } from './effects'
import {
  createWarplane,
  type WarplaneFaction,
  type WarplaneKind,
  type WarplaneModel,
} from './taiho'
import { createDestroyerFx } from './destroyer'
import { EYE, scopeFov, type Lookout } from './lookout'
import { SPOTS, type Rescue } from './rescue'
import { reefHeight } from './reef'
import { BEACONS } from './regions'
import { oceanHeight, OCEAN_LIMIT, SAIL_RANGE } from './ocean'
import { createRescueScene } from './rescueScene'
import {
  airstrikePosition,
  CAP_DURATION,
  clamp,
  FULL_SPEED,
  HARBOR_ZONE,
  isLand,
  RECON_RADIUS,
  SHIP_STATS,
  terrainHeight,
  TURRET_REST_ELEV,
  TURRET_SPECS,
  type World,
  type AirStrike,
  type Boat,
  type Mode,
  type ShipClass,
} from './sim'

type ShipEntry = {
  kind: ShipClass
  tint: number
  model: ShipModel
  plane: T.Object3D
}

export type InspectState = {
  ship: ShipClass
  part: PartId | null
}

type InspectFreeFrame = {
  left: number
  top: number
  width: number
  height: number
  cx: number
  cy: number
}

type InspectCamAnim = {
  startTime: number
  duration: number
  fromLocal: T.Vector3
  toLocal: T.Vector3
  fromTheta: number
  toTheta: number
  fromPhi: number
  toPhi: number
  fromDist: number
  toDist: number
}

const INSPECT_MIN_DIST = 0.6
const Y_AXIS = new T.Vector3(0, 1, 0)
const INSPECT_HULL_DIMS: Record<
  ShipClass,
  { deckY: number; topY: number; pivotY: number }
> = {
  iowa: { deckY: 1.55, topY: 6.9, pivotY: 1.9 },
  washington: { deckY: 1.55, topY: 6.95, pivotY: 1.9 },
  bismarck: { deckY: 1.5, topY: 6.8, pivotY: 1.88 },
  tiger: { deckY: 1.32, topY: 5.95, pivotY: 1.62 },
  asashio: { deckY: 1.05, topY: 3.85, pivotY: 1.15 },
  mizuho: { deckY: 1.36, topY: 4.5, pivotY: 1.55 },
  wasp: { deckY: 2.3, topY: 6.2, pivotY: 2.2 },
  taiho: { deckY: 2.3, topY: 5.9, pivotY: 2.2 },
  shinano: { deckY: 2.3, topY: 6.3, pivotY: 2.2 },
  fuso: { deckY: 1.25, topY: 7.45, pivotY: 2.05 },
  montana: { deckY: 1.55, topY: 6.95, pivotY: 1.9 },
}

const smooth01 = (u: number) => {
  const c = T.MathUtils.clamp(u, 0, 1)
  return c * c * (3 - 2 * c)
}
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const PLANE_SCALE = 1.75
const FLOATPLANE_SCALE = 1.6
const FIGHTER_SCALE = 1.35
const CAP_ORBIT = 26
// Matches the comet arcs of the patrol ring, so each fighter leads one.
const CAP_TURN = 0.55
// The sim keeps a finished strike this long; planes fly off within it.
const EGRESS_TIME = 1.15
const DROP_RING = 6.6

const RECON_GLOW_SEGS = 192
// Units past the scan edge, units above the sea, alpha: a soft halo on the water,
// a crisp line, then a glow fading upward. The edge is far off and seen almost
// side-on, where a flat ring alone thins to a hairline.
const RECON_GLOW_BANDS = [
  [5, 0, 0],
  [0.1, 0, 0.55],
  [0.1, 0.15, 1],
  [0.1, 0.95, 1],
  [0.1, 1.1, 0.3],
  [0.1, 3.4, 0],
] as const

// A bright outer edge for Mizuho's recon ring, so the scan area reads at normal
// zoom. It sits just outside the dashed ring in effects.ts and leaves the water
// inside clear. A pure function of the world, so it needs no reset.
function createReconGlow(scene: T.Scene) {
  const rows = RECON_GLOW_BANDS.length
  const count = (RECON_GLOW_SEGS + 1) * rows
  const index: number[] = []
  for (let i = 0; i < RECON_GLOW_SEGS; i++)
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j,
        b = a + rows
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const make = () => {
    const geo = new T.BufferGeometry()
    const pos = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const col = new T.BufferAttribute(new Float32Array(count * 4).fill(1), 4)
    geo.setAttribute('position', pos.setUsage(T.DynamicDrawUsage))
    geo.setAttribute('color', col.setUsage(T.DynamicDrawUsage))
    geo.setIndex(index)
    const mat = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    scene.add(mesh)
    return { mesh, mat, pos, col }
  }
  const rings: ReturnType<typeof make>[] = []

  return function update(
    w: World,
    team: 0 | 1,
    weather: Weather,
    hidden: boolean,
    reduceFx: boolean,
  ) {
    const planes = hidden || w.waiting ? [] : (w.reconPlanes ?? [])
    planes.forEach((p, pi) => {
      const ring = (rings[pi] ??= make())
      const own = p.team === team
      const fade =
        T.MathUtils.clamp(p.age / 0.7, 0, 1) *
        T.MathUtils.clamp((p.duration - p.age) / 0.9, 0, 1)
      ring.mesh.visible = fade > 0.004
      ring.mat.color.set(own ? 0x8ff2ff : 0xff9a80)
      ring.mat.opacity = (own ? 0.6 : 0.34) * (reduceFx ? 0.65 : 1) * fade
      for (let i = 0; i <= RECON_GLOW_SEGS; i++) {
        const ang = ((i % RECON_GLOW_SEGS) / RECON_GLOW_SEGS) * Math.PI * 2
        const c = Math.cos(ang),
          s = Math.sin(ang)
        const ex = p.x + c * RECON_RADIUS,
          ez = p.z + s * RECON_RADIUS
        // Planes of one team share an area: light only its outer outline.
        const inside = planes.some(
          (q, qi) =>
            qi !== pi &&
            q.team === p.team &&
            Math.hypot(ex - q.x, ez - q.z) <
              RECON_RADIUS + (qi < pi ? 0.05 : -0.05),
        )
        const y = seaHeight(ex, ez, w.time, weather, w.mode) + 0.62
        RECON_GLOW_BANDS.forEach(([out, up, alpha], j) => {
          const r = RECON_RADIUS + out
          ring.pos.setXYZ(i * rows + j, p.x + c * r, y + up, p.z + s * r)
          ring.col.setW(i * rows + j, inside ? 0 : alpha)
        })
      }
      ring.pos.needsUpdate = ring.col.needsUpdate = true
    })
    for (let i = planes.length; i < rings.length; i++)
      rings[i].mesh.visible = false
  }
}

// Everything that flies: strike wings and their drop rings, Mizuho's
// floatplanes and the fighter patrol. Models are built once and reused.
function createAirGroup(scene: T.Scene) {
  type Flyer = { key: string; model: WarplaneModel; payload?: T.Object3D }
  type Wing = { flyers: [Flyer, Flyer] }
  type ReconFlight = {
    obj: T.Object3D
    x: number
    z: number
    yaw: number
    bank: number
  }
  const idle = new Map<string, Flyer[]>()
  const wings = new Map<number, Wing>()
  const patrols = new Map<number, [Flyer, Flyer]>()
  const recon = new Map<number, ReconFlight>()
  const idleFloatplanes: T.Object3D[] = []
  let floatplane: T.Object3D | null = null
  let lastTime = -1

  function build(key: string): Flyer {
    const [kind, faction] = key.split(':') as [WarplaneKind, WarplaneFaction]
    const model = createWarplane(kind, faction)
    model.fold(0)
    model.gear(false)
    // Small and high above the sea: their shadows would cost more than they show.
    model.root.traverse((o) => (o.castShadow = false))
    model.root.visible = false
    scene.add(model.root)
    return { key, model, payload: model.root.getObjectByName('payload') }
  }
  const take = (key: string) => idle.get(key)?.pop() ?? build(key)
  function give(f: Flyer) {
    f.model.root.visible = false
    const list = idle.get(f.key)
    if (list) list.push(f)
    else idle.set(f.key, [f])
  }

  const dropRings: {
    g: T.Group
    fill: T.Mesh
    marks: T.Group
    lineMat: T.MeshBasicMaterial
    fillMat: T.MeshBasicMaterial
  }[] = []
  function dropRing(i: number) {
    if (dropRings[i]) return dropRings[i]
    const mat = () =>
      new T.MeshBasicMaterial({
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        fog: false,
      })
    const lineMat = mat(),
      fillMat = mat()
    const g = new T.Group()
    const flat = new T.Group()
    flat.rotation.x = -Math.PI / 2
    const fill = new T.Mesh(new T.CircleGeometry(DROP_RING, 40), fillMat)
    const line = new T.Mesh(
      new T.RingGeometry(DROP_RING, DROP_RING + 0.55, 48),
      lineMat,
    )
    // Four outer brackets set this apart from the shell warning circle.
    const marks = new T.Group()
    for (let k = 0; k < 4; k++)
      marks.add(
        new T.Mesh(
          new T.RingGeometry(
            DROP_RING + 1.2,
            DROP_RING + 2,
            10,
            1,
            (k * Math.PI) / 2 - 0.34,
            0.68,
          ),
          lineMat,
        ),
      )
    flat.add(fill, line, marks)
    g.add(flat)
    g.visible = false
    scene.add(g)
    return (dropRings[i] = { g, fill, marks, lineMat, fillMat })
  }

  const factionOf = (w: World, slot: number, team: 0 | 1): WarplaneFaction => {
    const ship = w.boats.find((o) => o.slot === slot)?.ship
    if (ship === 'wasp') return 'usn'
    if (ship === 'taiho' || ship === 'shinano') return 'ijn'
    return team === 0 ? 'usn' : 'ijn'
  }

  // Nose is +X, so yaw turns it, Z pitches it up and X rolls it to starboard.
  const pose = (
    o: T.Object3D,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    bank: number,
    scale: number,
  ) => {
    o.visible = true
    o.position.set(x, y, z)
    o.rotation.set(bank, yaw, pitch, 'YZX')
    o.scale.setScalar(scale)
  }

  function drawWing(w: World, a: AirStrike, wing: Wing) {
    const past = Math.max(0, a.age - a.duration)
    const gone =
      a.planesLeft <= 0 || a.result === 'shotdown' || past >= EGRESS_TIME
    const pos = airstrikePosition(a)
    const dx = a.tx - a.x,
      dz = a.tz - a.z
    const dist = Math.hypot(dx, dz)
    const fx = dist > 0.01 ? dx / dist : 1,
      fz = dist > 0.01 ? dz / dist : 0
    const yaw = Math.atan2(-fz, fx)
    const speed = dist / Math.max(0.1, a.duration)
    // Average the climb over a short window: the flight profile has corners.
    const win = a.duration * 0.05
    const at = (age: number) => airstrikePosition({ ...a, age }).y
    const rise = at(a.age + win) - at(a.age - win)
    let pitch = Math.atan2(rise, Math.max(0.5, speed * win * 2)) * 0.7
    let { x, y, z } = pos
    if (a.resolved) {
      // Bombs away: pull up and fly clear of the target.
      x += fx * speed * past
      z += fz * speed * past
      y += 7 * past * past
      pitch = T.MathUtils.lerp(pitch, 0.34, smooth01(past / 0.4))
    }
    pitch = T.MathUtils.clamp(pitch, -0.55, 0.34)
    const spread = smooth01(a.age / Math.max(0.6, a.duration * 0.14))
    const scale =
      PLANE_SCALE *
      (0.55 + 0.45 * smooth01(a.age / 0.6)) *
      (1 - smooth01((past - 0.75) / (EGRESS_TIME - 0.75)))
    wing.flyers.forEach((f, i) => {
      const { root } = f.model
      if (gone || i >= a.planesLeft || scale < 0.02) {
        root.visible = false
        return
      }
      // The wingman holds echelon: behind, to starboard and a little higher.
      const back = i * 2.5,
        side = i * 2.5 * spread
      const bank =
        Math.sin(a.age * 1.5 + a.id + i * 0.8) * 0.1 +
        (a.resolved ? 0.4 * smooth01(past / 0.5) : 0)
      pose(
        root,
        x - fx * back - fz * side,
        y + i * 0.35,
        z - fz * back + fx * side,
        yaw,
        pitch,
        bank,
        scale,
      )
      f.model.spin(a.age * 34 + i)
      if (f.payload) f.payload.visible = !a.resolved
    })
  }

  function hideAll() {
    for (const wing of wings.values())
      for (const f of wing.flyers) f.model.root.visible = false
    for (const pair of patrols.values())
      for (const f of pair) f.model.root.visible = false
    for (const r of recon.values()) r.obj.visible = false
    for (const d of dropRings) d.g.visible = false
  }

  function reset() {
    for (const wing of wings.values()) wing.flyers.forEach(give)
    for (const pair of patrols.values()) pair.forEach(give)
    for (const r of recon.values()) {
      r.obj.visible = false
      idleFloatplanes.push(r.obj)
    }
    wings.clear()
    patrols.clear()
    recon.clear()
    for (const d of dropRings) d.g.visible = false
    lastTime = -1
  }

  function update(
    w: World,
    player: Boat,
    hidden: boolean,
    reduceFx: boolean,
    ringY: (x: number, z: number, radius: number) => number,
  ) {
    const t = w.time
    const dt = lastTime >= 0 ? Math.max(0, t - lastTime) : 0
    lastTime = t
    const strikes = w.airstrikes ?? []

    // Build the planes with the fleet, not in the middle of the first launch.
    for (const b of w.boats) {
      if (!SHIP_STATS[b.ship].hasAirstrike) continue
      const faction = factionOf(w, b.slot, b.team)
      for (const kind of ['torpedo', 'dive']) {
        const key = `${kind}:${faction}`
        if (!idle.has(key)) idle.set(key, [build(key), build(key)])
      }
    }

    const liveStrikes = new Set(strikes.map((a) => a.id))
    for (const [id, wing] of wings) {
      if (liveStrikes.has(id)) continue
      wing.flyers.forEach(give)
      wings.delete(id)
    }
    const planes = w.reconPlanes ?? []
    const livePlanes = new Set(planes.map((p) => p.id))
    for (const [id, r] of recon) {
      if (livePlanes.has(id)) continue
      r.obj.visible = false
      idleFloatplanes.push(r.obj)
      recon.delete(id)
    }
    for (const [slot, pair] of patrols) {
      if (w.boats.some((b) => b.slot === slot && b.hp > 0 && b.cap > 0)) continue
      pair.forEach(give)
      patrols.delete(slot)
    }
    if (hidden) {
      hideAll()
      return
    }

    let used = 0
    for (const a of strikes) {
      let wing = wings.get(a.id)
      if (!wing) {
        const key = `${a.kind}:${factionOf(w, a.from, a.team)}`
        wing = { flyers: [take(key), take(key)] }
        wings.set(a.id, wing)
      }
      drawWing(w, a, wing)
      if (a.resolved) continue
      const ring = dropRing(used++)
      const own = a.team === player.team
      const color = own ? 0x59e6ff : 0xff6552
      const beat = reduceFx ? 0 : Math.sin(t * 6)
      ring.g.visible = true
      ring.g.position.set(a.tx, ringY(a.tx, a.tz, DROP_RING + 2), a.tz)
      ring.lineMat.color.set(color)
      ring.fillMat.color.set(own ? color : 0xff3a26)
      ring.lineMat.opacity = (own ? 0.72 : 0.86) + 0.12 * beat
      ring.fillMat.opacity = own ? 0.14 : 0.34
      ring.fill.scale.setScalar(
        Math.max(0.05, Math.min(1, a.age / Math.max(0.1, a.duration))),
      )
      ring.marks.scale.setScalar(1 + 0.05 * beat)
      ring.marks.rotation.z = reduceFx ? 0 : t * 0.6
    }
    for (let i = used; i < dropRings.length; i++) dropRings[i].g.visible = false

    planes.forEach((p, i) => {
      let r = recon.get(p.id)
      if (!r) {
        const obj =
          idleFloatplanes.pop() ?? (floatplane ??= aircraft()).clone()
        obj.traverse((o) => (o.castShadow = false))
        if (!obj.parent) scene.add(obj)
        r = { obj, x: p.x, z: p.z, yaw: -p.angle, bank: 0 }
        recon.set(p.id, r)
      }
      const dx = p.x - r.x,
        dz = p.z - r.z
      if (dt > 0 && Math.hypot(dx, dz) > 0.002) {
        const off = wrapPi(Math.atan2(-dz, dx) - r.yaw)
        const turn = off * (1 - Math.exp(-dt * 3.6))
        r.yaw = wrapPi(r.yaw + turn)
        // Lean into the turn: a starboard turn lowers yaw and rolls to +X.
        const lean = clamp(-off * 0.85, 0.55)
        r.bank += (lean - r.bank) * (1 - Math.exp(-dt * 4))
        r.x = p.x
        r.z = p.z
      }
      const left = p.duration - p.age
      const climb = smooth01(p.age / 2.2) * smooth01(left / 2)
      const y = 2.2 + (6.9 + (i % 3) * 0.5) * climb + Math.sin(t * 1.3 + p.id) * 0.16 * climb
      const pitch = 0.2 * (1 - smooth01(p.age / 2.2)) - 0.16 * (1 - smooth01(left / 2))
      const scale = FLOATPLANE_SCALE * Math.min(smooth01(p.age / 0.4), smooth01(left / 0.4))
      pose(r.obj, p.x, y, p.z, r.yaw, pitch, r.bank, Math.max(0.01, scale))
    })

    for (const b of w.boats) {
      if (b.hp <= 0 || !(b.cap > 0)) continue
      let pair = patrols.get(b.slot)
      if (!pair) {
        const key = `dive:${factionOf(w, b.slot, b.team)}`
        pair = [take(key), take(key)]
        patrols.set(b.slot, pair)
      }
      const up =
        smooth01((CAP_DURATION - b.cap) / 1.2) * smooth01(b.cap / 1.2)
      const radius = CAP_ORBIT * (0.35 + 0.65 * up)
      const y = 4 + 11.5 * up
      pair.forEach((f, i) => {
        const ang = t * CAP_TURN + i * Math.PI
        pose(
          f.model.root,
          b.x + Math.cos(ang) * radius,
          y + Math.sin(t * 1.1 + i * 2) * 0.35,
          b.z + Math.sin(ang) * radius,
          -(ang + Math.PI / 2),
          0,
          0.42,
          FIGHTER_SCALE * Math.max(0.01, up),
        )
        f.model.spin(t * 36 + i)
        if (f.payload) f.payload.visible = false
      })
    }
  }
  return { update, reset }
}

const LIFEBOAT_START = 0.2
const LIFEBOAT_GAP = 0.55
const LIFEBOAT_MAX = 24

// One compact lifeboat: tapered hull, gunwale trim and a rounded canopy.
function lifeboatGeometry(hull: number, canopy: number): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, hex: number) => {
    const flat = g.index ? g.toNonIndexed() : g
    flat.deleteAttribute('uv')
    const c = new T.Color(hex)
    const n = flat.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    flat.setAttribute('color', new T.BufferAttribute(col, 3))
    parts.push(flat)
  }
  add(
    new T.SphereGeometry(1, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      .scale(1.15, 0.5, 0.46)
      .translate(0, 0.26, 0),
    hull,
  )
  add(
    new T.CircleGeometry(1, 18)
      .rotateX(-Math.PI / 2)
      .scale(1.15, 1, 0.46)
      .translate(0, 0.27, 0),
    hull,
  )
  add(
    new T.TorusGeometry(1, 0.075, 6, 24)
      .rotateX(Math.PI / 2)
      .scale(1.15, 0.8, 0.46)
      .translate(0, 0.27, 0),
    canopy,
  )
  add(
    new T.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(0.84, 0.42, 0.38)
      .translate(-0.06, 0.28, 0),
    canopy,
  )
  add(new T.BoxGeometry(0.2, 0.1, 0.62).translate(-0.06, 0.62, 0), hull)
  for (const s of [-1, 1])
    add(new T.BoxGeometry(0.72, 0.1, 0.03).translate(0, 0.42, s * 0.36), 0x24516b)
  add(new T.SphereGeometry(0.07, 8, 6).translate(-0.06, 0.74, 0), 0xfff2a8)
  return mergeGeometries(parts)!
}

// Lifeboats leaving a knocked-out ship. Positions come only from sunkAge and
// sim time, so they hold still on pause.
function createLifeboats(scene: T.Scene) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    emissive: 0xffffff,
    emissiveIntensity: 0.05,
  })
  const kinds = [
    lifeboatGeometry(0xff7a1f, 0xfff6e6),
    lifeboatGeometry(0xfff6e6, 0xff7a1f),
  ].map((geo) => {
    const mesh = new T.InstancedMesh(geo, material, LIFEBOAT_MAX)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.visible = false
    mesh.count = 0
    scene.add(mesh)
    return mesh
  })
  // Late-joining spectators also have hp 0. Only a ship this client saw afloat
  // launches boats, and only near the place it was last seen.
  const afloat = new Map<number, { ship: ShipClass; x: number; z: number }>()
  const dummy = new T.Object3D()

  function reset() {
    afloat.clear()
    for (const m of kinds) {
      m.count = 0
      m.visible = false
    }
  }

  function update(
    w: World,
    weather: Weather,
    hidden: boolean,
    reduceFx: boolean,
  ) {
    for (const m of kinds) m.count = 0
    if (w.waiting) afloat.clear()
    else
      for (const b of w.boats) {
        if (b.hp > 0) {
          const seen = afloat.get(b.slot)
          if (seen) {
            seen.ship = b.ship
            seen.x = b.x
            seen.z = b.z
          } else afloat.set(b.slot, { ship: b.ship, x: b.x, z: b.z })
          continue
        }
        const seen = afloat.get(b.slot)
        if (
          hidden ||
          !(b.sunkAge > LIFEBOAT_START) ||
          seen?.ship !== b.ship ||
          Math.hypot(seen.x - b.x, seen.z - b.z) > 40
        )
          continue
        const prof = HULL_PROFILES[b.ship]
        const deckY = INSPECT_HULL_DIMS[b.ship].deckY
        const cs = Math.cos(b.yaw),
          sn = Math.sin(b.yaw)
        const crew = prof.halfLength > 12 ? 3 : 2
        for (let i = 0; i < crew; i++) {
          const age = b.sunkAge - LIFEBOAT_START - i * LIFEBOAT_GAP
          if (age <= 0) continue
          const side = i % 2 ? -1 : 1
          const lower = smooth01(age / 0.9)
          // Ease away from the hull, curving gently toward the bow.
          const away = smooth01((age - 0.6) / 1.2) * (1 - Math.exp(-age / 3.4))
          const place = (reach: number): [number, number] => {
            const lx =
              (i - (crew - 1) / 2) * prof.halfLength * 0.5 +
              reach * away * away * (4.5 - i * 1.6)
            const lz =
              side *
              (prof.maxHalfBeam + 0.75 + reach * away * (8.5 + i * 1.3))
            return [b.x + cs * lx - sn * lz, b.z + sn * lx + cs * lz]
          }
          let [x, z] = place(1)
          for (const reach of [0.6, 0.25]) {
            if (!isLand(w.mode, x, z, 1.5)) break
            ;[x, z] = place(reach)
          }
          const st = seaState(x, z, w.time, weather, w.mode)
          const tilt = reduceFx ? 0.25 : 0.6
          const heading =
            b.yaw + side * T.MathUtils.lerp(0.15, 0.95, away) + i * 0.12
          const hc = Math.cos(heading),
            hs = Math.sin(heading)
          const bob = reduceFx ? 0 : Math.sin(b.sunkAge * 1.7 + i * 2.1) * 0.05
          dummy.position.set(
            x,
            T.MathUtils.lerp(deckY + 0.2, st.y - 0.06 + bob, lower),
            z,
          )
          dummy.rotation.set(
            -clamp((-st.slopeX * hs + st.slopeZ * hc) * tilt, 0.35) * lower,
            -heading,
            clamp((st.slopeX * hc + st.slopeZ * hs) * tilt, 0.35) * lower,
            'YXZ',
          )
          dummy.scale.setScalar(0.5 + 0.5 * smooth01(age / 0.5))
          dummy.updateMatrix()
          const mesh = kinds[(i + b.slot) % 2]
          if (mesh.count < LIFEBOAT_MAX)
            mesh.setMatrixAt(mesh.count++, dummy.matrix)
        }
      }
    for (const m of kinds) {
      m.visible = m.count > 0
      if (m.count) m.instanceMatrix.needsUpdate = true
    }
  }
  return { update, reset }
}

export function view(
  canvas: HTMLCanvasElement,
  act: (k: string, v?: unknown) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.06, 1900)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.screenSpacePanning = true
  orbit.zoomToCursor = false
  orbit.minDistance = 4
  orbit.maxDistance = 800
  orbit.maxPolarAngle = 1.51
  let wide = false,
    initialized = false,
    lastWorld: World | null = null,
    lastPlayer: Boat | null = null
  let lastInspect: InspectState | null = null
  let inspectRoot: T.Object3D | null = null
  let inspectYaw = 0
  let wasInspecting = false
  let prevInspectShip: ShipClass | null = null
  let justEnteredInspect = false
  let userMovedInspectCam = false
  let internalOrbitUpdate = false
  let viewOffsetApplied = false
  let lastViewOffsetKey = ''
  let lastFramedW = 0
  let lastFramedH = 0
  let lastFramedPart: PartId | null = null
  let camAnim: InspectCamAnim | null = null
  let deferredFocus: { ship: ShipClass; partId: PartId | null } | null = null
  let hasInspectPivot = false
  let shakeAmt = 0
  let lastDrawTime = -1
  let reduceMotion = false
  const inspectPivotLocal = new T.Vector3()
  const lastInspectTargetWorld = new T.Vector3()
  const lastInspectInvMatrix = new T.Matrix4()
  const savedCam = new T.Vector3()
  const tmpV = new T.Vector3()
  const tmpV2 = new T.Vector3()
  const tmpMat = new T.Matrix4()
  const activePointers = new Set<number>()

  // Rescue mission: the camera eases behind the ship until the player looks around.
  let rescue: Rescue | null = null
  let framedPaths: Rescue['paths'] | null = null
  let followTime = -1
  let lookHeld = false
  let heldYaw = 0
  let heldAt = 0
  let heldCourse = ''
  let lifted = 0
  let downTheta = 0
  let downPhi = 0
  const swing = new T.Spherical()
  // The captain's telescope looks through a lens of its own. The normal camera
  // keeps following the ship meanwhile, so there is nothing to put back later.
  const glass = new T.PerspectiveCamera(26, 1, 0.5, 1900)
  glass.rotation.order = 'YXZ'
  const rainAt = new T.Vector3()
  let scoped = false
  // Free sailing: slightly raised at sea, lower beside a landmark so that the
  // lighthouse top stays inside the frame.
  const FREE_PHI = 1.36
  const FREE_LOW = 1.45
  // Same distance on every screen: farther back is behind the harbor hill.
  const FREE_BACK = 58

  function syncOrbit() {
    internalOrbitUpdate = true
    orbit.update()
    internalOrbitUpdate = false
  }

  orbit.addEventListener('change', () => {
    if (internalOrbitUpdate) return
    if (lastInspect) {
      camAnim = null
      userMovedInspectCam = true
    } else if (
      rescue &&
      lastPlayer &&
      activePointers.size > 0 &&
      (Math.abs(wrapPi(orbit.getAzimuthalAngle() - downTheta)) > 0.03 ||
        Math.abs(orbit.getPolarAngle() - downPhi) > 0.03)
    ) {
      lookHeld = true
      heldYaw = lastPlayer.yaw
      heldAt = rescue.world.time
      heldCourse = freeCourse(rescue, lastPlayer)
      lifted = 0
    }
  })

  // Free sailing: what the player last asked for, or '' when nothing is set.
  function freeCourse(r: Rescue, b: Boat): string {
    return r.free?.destination ?? b.goal?.join() ?? ''
  }

  // The landmark being sailed to, or the one alongside once the ship has stopped.
  // The harbor never counts, so the view does not swing round to the quay.
  function landmark(r: Rescue) {
    if (!r.free) return null
    const { destination, nearby } = r.free
    if (destination === 'home') return null
    if (nearby === 'strait' && !r.goal) return BEACONS[0]
    if (destination) return SPOTS[destination]
    return nearby && nearby !== 'home' && !r.goal ? SPOTS[nearby] : null
  }

  // Where the mission camera should look: toward the next goal, but never far
  // from the bow once the ship is under way.
  function rescueLook(r: Rescue, b: Boat): number {
    const sight = landmark(r)
    const spot =
      sight ??
      (r.phase === 'signal' || r.phase === 'choice'
        ? r.craft
        : (r.goal ?? (r.phase === 'depart' ? r.beacon : null)))
    let off = 0
    const away = spot ? Math.hypot(spot.x - b.x, spot.z - b.z) : 0
    if (spot && away > 8) {
      off = wrapPi(Math.atan2(spot.z - b.z, spot.x - b.x) - b.yaw)
      // Close to a landmark the view may leave the bow to keep it in frame.
      const bowward = smooth01(b.speed / 3) * (sight ? smooth01((away - 65) / 45) : 1)
      off = T.MathUtils.lerp(off, clamp(off, 1) * 0.7, bowward)
    }
    // A slight quarter view keeps the hull from covering the way ahead. In free
    // sailing it leans to the side where pier and breakwater leave the ship clear.
    const quarter = r.free
      ? -0.4 * Math.min(0.56, camera.aspect)
      : 0.26 * Math.min(1, camera.aspect)
    return b.yaw + off + quarter
  }

  function hillBetween(phi: number, clearance: number): boolean {
    for (let i = 2; i <= 14; i++) {
      const u = i / 14
      const flat = Math.sin(phi) * swing.radius * u
      const x = orbit.target.x + Math.sin(swing.theta) * flat
      const z = orbit.target.z + Math.cos(swing.theta) * flat
      const h = Math.max(terrainHeight('duel', x, z), rescue?.free ? Math.max(reefHeight(x, z), oceanHeight(x, z)) : 0)
      if (
        h > 0.4 &&
        h + clearance > orbit.target.y + 1.5 + Math.cos(phi) * swing.radius * u
      )
        return true
    }
    return false
  }

  function followRescue(r: Rescue, b: Boat, reduceFx: boolean) {
    const t = r.world.time
    const dt = followTime < 0 ? 0 : clamp(t - followTime, 0.1)
    followTime = t
    if (r.free) {
      // The player's own view stays put until a new course is chosen.
      const course = freeCourse(r, b)
      if (lookHeld && course && course !== heldCourse) lookHeld = false
      else if (!course) heldCourse = ''
    } else if (
      lookHeld &&
      b.speed > 0.6 &&
      t - heldAt > 5 &&
      Math.abs(wrapPi(b.yaw - heldYaw)) > 0.6
    )
      lookHeld = false
    if (dt <= 0 || lookHeld || activePointers.size > 0 || r.phase === 'arrived')
      return
    swing.setFromVector3(tmpV.copy(camera.position).sub(orbit.target))
    if (swing.phi < 0.12) return
    const sight = landmark(r)
    if (
      b.speed > 0.4 ||
      r.goal ||
      sight ||
      r.phase === 'signal' ||
      r.phase === 'choice'
    ) {
      // The look angle runs clockwise from +X; theta runs the other way from +Z.
      const off = wrapPi(rescueLook(r, b) - (-Math.PI / 2 - swing.theta))
      if (Math.abs(off) > 0.035)
        swing.theta -= clamp(
          off * (1 - Math.exp(-dt * 0.6)),
          (reduceFx ? 0.2 : 0.34) * dt,
        )
    }
    const beside = !!sight && Math.hypot(sight.x - b.x, sight.z - b.z) < 95
    // Rise over a hill that hides the ship, then settle back once it is clear.
    if (swing.phi > 0.6 && hillBetween(swing.phi, 2.5)) {
      const up = Math.min(0.45 * dt, swing.phi - 0.6)
      swing.phi -= up
      lifted += up
    } else if (lifted > 0 && !hillBetween(swing.phi + 0.08, 4.5)) {
      const down = Math.min(0.12 * dt, lifted)
      swing.phi += down
      lifted -= down
    } else if (
      beside &&
      lifted <= 0 &&
      swing.phi > 0.6 &&
      swing.phi < FREE_LOW &&
      !hillBetween(swing.phi + 0.08, 4.5)
    ) {
      // Sink toward the water so hilltops and gulls stand against the sky.
      swing.phi = Math.min(FREE_LOW, swing.phi + (reduceFx ? 0.05 : 0.09) * dt)
    } else if (r.free && !beside && swing.phi > FREE_PHI) {
      swing.phi = Math.max(FREE_PHI, swing.phi - 0.05 * dt)
    }
    camera.position.setFromSpherical(swing).add(orbit.target)
  }

  function aimGlass(scope: Lookout, b: Boat, roll: number, reduceFx: boolean) {
    glass.fov = scopeFov(scope.zoom, camera.aspect)
    glass.aspect = camera.aspect
    glass.updateProjectionMatrix()
    glass.position.set(b.x, EYE, b.z)
    // A trace of the ship's roll. It turns about the line of sight, so whatever
    // is centred stays centred.
    const tilt = reduceFx ? 0 : clamp(roll * Math.cos(scope.yaw - b.yaw) * 0.2, 0.022)
    glass.rotation.set(scope.pitch, -scope.yaw - Math.PI / 2, -tilt)
    glass.updateMatrixWorld()
    // Rain falls around this point: far enough out that no drop fills the lens.
    glass.getWorldDirection(rainAt).multiplyScalar(60).add(glass.position)
    rainAt.y = EYE
  }

  function arePinsHidden(): boolean {
    return !!document.querySelector('.book-shell[data-pins="off"]')
  }

  function getInspectFrame(): InspectFreeFrame {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const el = document.querySelector('.book-frame')
    if (el) {
      const r = el.getBoundingClientRect()
      const left = Math.max(0, Math.min(w, r.left))
      const top = Math.max(0, Math.min(h, r.top))
      const right = Math.max(left, Math.min(w, r.right))
      const bottom = Math.max(top, Math.min(h, r.bottom))
      const width = right - left
      const height = bottom - top
      if (width >= 40 && height >= 40) {
        return {
          left,
          top,
          width,
          height,
          cx: left + width * 0.5,
          cy: top + height * 0.5,
        }
      }
    }
    return { left: 0, top: 0, width: w, height: h, cx: w * 0.5, cy: h * 0.5 }
  }

  function clearInspectViewOffset() {
    if (!viewOffsetApplied && !lastViewOffsetKey) return
    camera.clearViewOffset()
    camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight)
    camera.updateProjectionMatrix()
    viewOffsetApplied = false
    lastViewOffsetKey = ''
  }

  function applyInspectViewOffset(force = false) {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const frame = getInspectFrame()
    const ox = clamp(w * 0.5 - frame.cx, w * 0.36)
    const oy = clamp(h * 0.5 - frame.cy, h * 0.36)
    const key = `${w}|${h}|${Math.round(ox * 2)}|${Math.round(oy * 2)}`
    if (force || key !== lastViewOffsetKey) {
      camera.aspect = w / h
      if (Math.abs(ox) < 0.5 && Math.abs(oy) < 0.5) {
        camera.clearViewOffset()
        viewOffsetApplied = false
      } else {
        camera.setViewOffset(w, h, ox, oy, w, h)
        viewOffsetApplied = true
      }
      camera.updateProjectionMatrix()
      lastViewOffsetKey = key
    }
    return { frame, ox, oy }
  }

  function configureOrbitForInspect(
    inspect: InspectState | null,
    maxDist?: number,
  ) {
    if (inspect) {
      orbit.enablePan = true
      orbit.screenSpacePanning = true
      orbit.zoomToCursor = true
      orbit.minDistance = INSPECT_MIN_DIST
      orbit.maxDistance = Math.max(110, maxDist ?? orbit.maxDistance)
      orbit.maxPolarAngle = 1.51
    } else {
      orbit.enablePan = false
      orbit.zoomToCursor = false
      orbit.minDistance = 4
      orbit.maxDistance = 800
      orbit.maxPolarAngle = 1.51
    }
  }

  function clampInspectPivotLocal(v: T.Vector3, ship: ShipClass): T.Vector3 {
    const prof = HULL_PROFILES[ship]
    const maxX = prof.halfLength + 2.5
    const maxZ = Math.max(3.2, prof.maxHalfBeam + 2.4)
    const maxY =
      ship === 'asashio'
        ? 5.2
        : ship === 'tiger'
          ? 7.2
          : ship === 'fuso'
            ? 9.2
            : 8.6
    v.x = clamp(v.x, maxX)
    v.z = clamp(v.z, maxZ)
    v.y = T.MathUtils.clamp(v.y, -0.15, maxY)
    return v
  }

  function inspectAvailTan(
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
    fillX: number,
    fillY: number,
  ) {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const tanVFull = Math.tan(T.MathUtils.degToRad(camera.fov * 0.5))
    const tanHFull = tanVFull * (w / h)
    const projCx = w * 0.5 - ox
    const projCy = h * 0.5 - oy
    const availHalfX = Math.max(
      24,
      Math.min(projCx - frame.left, frame.left + frame.width - projCx),
    )
    const availHalfY = Math.max(
      24,
      Math.min(projCy - frame.top, frame.top + frame.height - projCy),
    )
    return {
      tanH: Math.max(0.06, tanHFull * (availHalfX / (w * 0.5)) * fillX),
      tanV: Math.max(0.06, tanVFull * (availHalfY / (h * 0.5)) * fillY),
    }
  }

  function computeOverviewPose(
    ship: ShipClass,
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
  ) {
    const prof = HULL_PROFILES[ship]
    const dims = INSPECT_HULL_DIMS[ship]
    const frameAspect = frame.width / Math.max(1, frame.height)
    const portraitBlend = T.MathUtils.clamp((1.15 - frameAspect) / 0.45, 0, 1)
    const fillX = T.MathUtils.lerp(0.86, 0.89, portraitBlend)
    const { tanH, tanV } = inspectAvailTan(frame, ox, oy, fillX, 0.84)
    const dirLocal = new T.Vector3(
      T.MathUtils.lerp(0.42, 0.58, portraitBlend),
      T.MathUtils.lerp(0.24, 0.28, portraitBlend),
      T.MathUtils.lerp(0.875, 0.765, portraitBlend),
    ).normalize()
    const fwd = dirLocal.clone().negate()
    const right = new T.Vector3().crossVectors(fwd, Y_AXIS).normalize()
    const up = new T.Vector3().crossVectors(right, fwd).normalize()
    const L = prof.halfLength * 1.02
    const B = prof.maxHalfBeam * 1.04
    let dist = Math.max(5, prof.halfLength * 0.9)
    const fitBox = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
    ) => {
      for (const cx of [x0, x1]) {
        for (const cy of [y0, y1]) {
          for (const cz of [z0, z1]) {
            const rx = cx
            const ry = cy - dims.pivotY
            const rz = cz
            const zRel = rx * fwd.x + ry * fwd.y + rz * fwd.z
            const xRel = Math.abs(rx * right.x + ry * right.y + rz * right.z)
            const yRel = Math.abs(rx * up.x + ry * up.y + rz * up.z)
            const need = Math.max(xRel / tanH, yRel / tanV) - zRel
            if (need > dist) dist = need
          }
        }
      }
    }
    fitBox(-L, L, -0.15, dims.deckY, -B, B)
    fitBox(-L * 0.48, L * 0.42, dims.deckY, dims.topY, -B * 0.85, B * 0.85)
    dist = T.MathUtils.clamp(
      dist,
      Math.max(5, prof.halfLength * 0.9),
      Math.max(150, prof.halfLength * 9),
    )
    const pivotLocal = new T.Vector3(0, dims.pivotY, 0)
    const offsetWorld = dirLocal
      .multiplyScalar(dist)
      .applyAxisAngle(Y_AXIS, -inspectYaw)
    return { pivotLocal, offsetWorld, dist }
  }

  function computePartPose(
    ship: ShipClass,
    partId: PartId,
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
  ) {
    const part = SHIP_PARTS[ship].find((p) => p.id === partId)
    if (!part) return null
    const { tanH, tanV } = inspectAvailTan(frame, ox, oy, 0.86, 0.84)
    const partScale = T.MathUtils.clamp(
      0.35 / Math.min(tanH, tanV * 1.25),
      1,
      1.65,
    )
    const pivotLocal = new T.Vector3(...part.pos)
    const offsetWorld = new T.Vector3(...part.cam)
      .multiplyScalar(partScale)
      .applyAxisAngle(Y_AXIS, -inspectYaw)
    return { pivotLocal, offsetWorld }
  }

  function ensureOffsetAboveWater(
    targetWorld: T.Vector3,
    offset: T.Vector3,
  ): T.Vector3 {
    const dist = Math.max(INSPECT_MIN_DIST, offset.length())
    const minOffsetY = Math.max(0.35 - targetWorld.y, dist * Math.cos(1.51))
    if (offset.y < minOffsetY) {
      const clampedY = Math.min(dist * 0.96, minOffsetY)
      const horizSq = Math.max(0.0001, dist * dist - clampedY * clampedY)
      const curHoriz = Math.hypot(offset.x, offset.z)
      if (curHoriz > 1e-4) {
        const sc = Math.sqrt(horizSq) / curHoriz
        offset.x *= sc
        offset.z *= sc
      } else {
        offset.x = 0
        offset.z = Math.sqrt(horizSq)
      }
      offset.y = clampedY
    }
    return offset
  }

  function startInspectTransition(
    toLocal: T.Vector3,
    toOffset: T.Vector3,
    animate: boolean,
    ship: ShipClass,
  ) {
    if (!inspectRoot) return
    inspectRoot.updateMatrixWorld(true)
    const clampedLocal = clampInspectPivotLocal(toLocal.clone(), ship)
    const targetWorld = tmpV
      .copy(clampedLocal)
      .applyMatrix4(inspectRoot.matrixWorld)
    const safeOffset = ensureOffsetAboveWater(targetWorld, toOffset.clone())

    if (!animate || reduceMotion || !hasInspectPivot) {
      camAnim = null
      inspectPivotLocal.copy(clampedLocal)
      hasInspectPivot = true
      orbit.target.copy(targetWorld)
      camera.position.copy(targetWorld).add(safeOffset)
      syncOrbit()
      lastInspectTargetWorld.copy(orbit.target)
      lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
      return
    }

    const fromOffset = camera.position.clone().sub(orbit.target)
    if (
      inspectPivotLocal.distanceTo(clampedLocal) < 0.01 &&
      fromOffset.distanceTo(safeOffset) < 0.05
    ) {
      camAnim = null
      inspectPivotLocal.copy(clampedLocal)
      orbit.target.copy(targetWorld)
      camera.position.copy(targetWorld).add(safeOffset)
      syncOrbit()
      lastInspectTargetWorld.copy(orbit.target)
      lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
      return
    }

    const fromDist = Math.max(INSPECT_MIN_DIST, fromOffset.length())
    const toDist = Math.max(INSPECT_MIN_DIST, safeOffset.length())
    const fromTheta = Math.atan2(fromOffset.x, fromOffset.z)
    let toTheta = Math.atan2(safeOffset.x, safeOffset.z)
    let dTheta = toTheta - fromTheta
    if (dTheta > Math.PI) dTheta -= Math.PI * 2
    if (dTheta < -Math.PI) dTheta += Math.PI * 2
    toTheta = fromTheta + dTheta
    const fromPhi = Math.acos(T.MathUtils.clamp(fromOffset.y / fromDist, -1, 1))
    const toPhi = Math.acos(T.MathUtils.clamp(safeOffset.y / toDist, -1, 1))

    camAnim = {
      startTime: performance.now(),
      duration: 400,
      fromLocal: inspectPivotLocal.clone(),
      toLocal: clampedLocal,
      fromTheta,
      toTheta,
      fromPhi,
      toPhi,
      fromDist,
      toDist,
    }
  }

  function applyPartCamera(
    ship: ShipClass,
    partId: PartId | null,
    animate = false,
  ) {
    if (!inspectRoot) {
      deferredFocus = { ship, partId }
      return
    }
    inspectRoot.updateMatrixWorld(true)
    const { frame, ox, oy } = applyInspectViewOffset(false)
    const overview = computeOverviewPose(ship, frame, ox, oy)
    configureOrbitForInspect({ ship, part: partId }, overview.dist * 1.8)
    lastFramedW = frame.width
    lastFramedH = frame.height
    lastFramedPart = partId
    userMovedInspectCam = false
    if (!partId) {
      startInspectTransition(
        overview.pivotLocal,
        overview.offsetWorld,
        animate,
        ship,
      )
      return
    }
    const partPose = computePartPose(ship, partId, frame, ox, oy)
    if (!partPose) {
      startInspectTransition(
        overview.pivotLocal,
        overview.offsetWorld,
        animate,
        ship,
      )
      return
    }
    startInspectTransition(
      partPose.pivotLocal,
      partPose.offsetWorld,
      animate,
      ship,
    )
  }

  function exitInspectCamera() {
    wasInspecting = false
    prevInspectShip = null
    justEnteredInspect = false
    hasInspectPivot = false
    userMovedInspectCam = false
    camAnim = null
    deferredFocus = null
    lastFramedW = 0
    lastFramedH = 0
    lastFramedPart = null
    clearInspectViewOffset()
    configureOrbitForInspect(null)
  }

  function resize() {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    camera.aspect = w / h
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(w, h)
    if (initialized && lastInspect) {
      applyInspectViewOffset(true)
      if (!userMovedInspectCam && inspectRoot) {
        applyPartCamera(lastInspect.ship, lastInspect.part, false)
      } else {
        syncOrbit()
      }
      return
    }
    if (viewOffsetApplied) {
      camera.clearViewOffset()
      viewOffsetApplied = false
      lastViewOffsetKey = ''
    }
    camera.updateProjectionMatrix()
    if (initialized) reset(wide, lastWorld?.mode)
  }
  window.addEventListener('resize', resize)
  document.addEventListener('fullscreenchange', resize)
  document.addEventListener('webkitfullscreenchange', resize)
  resize()
  function reset(overhead = false, mode?: Mode) {
    lastInspect = null
    exitInspectCamera()
    wide = overhead
    if (!wide && lastPlayer) {
      orbit.target.set(lastPlayer.x, 1.65, lastPlayer.z)
    }
    const r = Math.max(1, 1.62 / camera.aspect)
    const activeMode = mode ?? lastWorld?.mode ?? 'training'
    if (wide) {
      camera.position
        .set(0.01, Math.min(800, 620 * Math.max(1, 1 / camera.aspect)), 1)
        .add(orbit.target)
    } else if (rescue && lastPlayer) {
      const look = rescueLook(rescue, lastPlayer)
      // Free sailing takes any ship, so step closer to the small ones.
      const hull = HULL_PROFILES[lastPlayer.ship].halfLength / 16
      const back = rescue.free ? FREE_BACK * (0.6 + 0.4 * hull) : 64 * r
      camera.position.set(
        orbit.target.x - Math.cos(look) * back,
        orbit.target.y + (rescue.free ? back / Math.tan(FREE_PHI) : 25 * r),
        orbit.target.z - Math.sin(look) * back,
      )
      lookHeld = false
      lifted = 0
      if (rescue.free) {
        // Start above any hill in the way instead of rising over it later.
        swing.setFromVector3(tmpV.copy(camera.position).sub(orbit.target))
        while (swing.phi > 0.6 && hillBetween(swing.phi, 4.5)) {
          swing.phi -= 0.04
          lifted += 0.04
        }
        camera.position.setFromSpherical(swing).add(orbit.target)
      }
    } else if (activeMode === 'duel') {
      const px = lastPlayer?.x ?? orbit.target.x
      const pz = lastPlayer?.z ?? orbit.target.z
      const foe = lastWorld?.boats.find(
        (o) => lastPlayer && o.team !== lastPlayer.team && o.hp > 0,
      )
      let dx = foe ? foe.x - px : -px
      let dz = foe ? foe.z - pz : -pz
      const len = Math.hypot(dx, dz)
      if (len > 0.1) {
        dx /= len
        dz /= len
      } else {
        dx = 1
        dz = 0
      }
      const ang = 0.3
      const rx = dx * Math.cos(ang) - dz * Math.sin(ang)
      const rz = dx * Math.sin(ang) + dz * Math.cos(ang)
      camera.position.set(
        orbit.target.x - rx * 64 * r,
        orbit.target.y + 27 * r,
        orbit.target.z - rz * 64 * r,
      )
    } else {
      const lenRatio = lastPlayer
        ? HULL_PROFILES[lastPlayer.ship].halfLength / 16
        : 1
      const camSc = 0.56 + 0.44 * lenRatio
      camera.position
        .set(
          -16 * r * camSc,
          8.85 * r * (0.62 + 0.38 * lenRatio),
          29 * r * camSc,
        )
        .add(orbit.target)
    }
    syncOrbit()
  }
  reset()
  initialized = true
  const fx = effects(scene)
  const water = sea(scene, renderer, fx)
  const destroyerFx = createDestroyerFx(scene)
  const radarFx = createRadarFx(scene)
  const tacticalFx = createTacticalFx(scene)
  const reconGlow = createReconGlow(scene)
  const air = createAirGroup(scene)
  const lifeboats = createLifeboats(scene)
  const rescueScene = createRescueScene(scene)
  let lastAirTime = -1
  let lastAirMode: Mode | null = null
  const SHIP_POOL_MAX = 3
  const PREVIEW_CACHE_MAX = 2
  const scoutTemplate = aircraft()
  const ships: (ShipEntry | null)[] = Array(10).fill(null)
  const inactiveShips: ShipEntry[] = []
  const liveSlots = new Set<number>()
  const previewCache = new Map<ShipClass, ShipModel>()
  let activePreview: ShipModel | null = null

  const isSharedMaterial = (mat: T.Material) =>
    !!mat.userData?.shared ||
    (Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') &&
      mat.customProgramCacheKey().startsWith('naval-'))

  function disposeShipModel(model: ShipModel) {
    model.root.removeFromParent()
    const geos = new Set<T.BufferGeometry>()
    const mats = new Set<T.Material>()
    const texs = new Set<T.Texture>()
    model.root.traverse((obj) => {
      if ('geometry' in obj && obj.geometry instanceof T.BufferGeometry) {
        if (obj.geometry !== scoutTemplate.geometry) geos.add(obj.geometry)
      }
      if ('material' in obj && obj.material) {
        const list = Array.isArray(obj.material)
          ? obj.material
          : [obj.material]
        for (const m of list) {
          if (m instanceof T.Material && !isSharedMaterial(m)) mats.add(m)
        }
      }
    })
    for (const geo of geos) geo.dispose()
    for (const mat of mats) {
      for (const val of Object.values(mat)) {
        if (val instanceof T.Texture) texs.add(val)
      }
      mat.dispose()
    }
    for (const tex of texs) tex.dispose()
  }

  function resetShipEntry(entry: ShipEntry) {
    const { root, turrets } = entry.model
    root.visible = false
    root.position.set(0, 0, 0)
    root.rotation.set(0, 0, 0, 'YXZ')
    root.scale.set(1, 1, 1)
    for (let i = 0; i < turrets.length; i++) {
      const rig = turrets[i]
      const spec = TURRET_SPECS[entry.kind]?.[i]
      const restYaw = spec ? spec.restYaw : rig.restYaw
      rig.obj.rotation.y = restYaw + (spec?.minArc ? Math.PI * 0.5 : 0)
      rig.guns.rotation.z = TURRET_REST_ELEV
      for (const bObj of rig.barrelObjs) bObj.position.x = 0
    }
    entry.plane.visible = false
    entry.plane.position.set(0, 0, 0)
    entry.plane.rotation.set(0, 0, 0, 'XYZ')
    entry.plane.scale.set(1, 1, 1)
  }

  function parkShip(entry: ShipEntry) {
    entry.model.root.removeFromParent()
    entry.plane.removeFromParent()
    entry.model.root.visible = false
    entry.plane.visible = false
    inactiveShips.push(entry)
  }

  function trimShipPool() {
    while (inactiveShips.length > SHIP_POOL_MAX) {
      const evicted = inactiveShips.shift()!
      evicted.plane.removeFromParent()
      disposeShipModel(evicted.model)
    }
  }

  function acquireShip(kind: ShipClass, tint: number): ShipEntry {
    for (let i = inactiveShips.length - 1; i >= 0; i--) {
      const pooled = inactiveShips[i]
      if (pooled.kind === kind && pooled.tint === tint) {
        inactiveShips.splice(i, 1)
        resetShipEntry(pooled)
        scene.add(pooled.model.root, pooled.plane)
        return pooled
      }
    }
    const model = createShip(kind, tint)
    model.root.traverse((child) => child.layers.enable(1))
    const plane = scoutTemplate.clone()
    plane.visible = false
    scene.add(model.root, plane)
    return { kind, tint, model, plane }
  }

  // Dedicated read-only preview ship when inspecting a ship not currently live.
  function getPreview(kind: ShipClass): ShipModel {
    let m = previewCache.get(kind)
    if (m) {
      previewCache.delete(kind)
      previewCache.set(kind, m)
      return m
    }
    while (previewCache.size >= PREVIEW_CACHE_MAX) {
      const oldestKey = previewCache.keys().next().value!
      const oldest = previewCache.get(oldestKey)!
      previewCache.delete(oldestKey)
      if (activePreview === oldest) activePreview = null
      disposeShipModel(oldest)
    }
    m = createShip(kind, 0)
    m.root.traverse((c) => c.layers.enable(1))
    m.root.visible = false
    previewCache.set(kind, m)
    return m
  }

  function ensureShip(slot: number, kind: ShipClass, tint: number): ShipEntry {
    const existing = ships[slot]
    if (existing && existing.kind === kind && existing.tint === tint)
      return existing
    const entry = acquireShip(kind, tint)
    if (existing) parkShip(existing)
    ships[slot] = entry
    return entry
  }

  const buoys = Array.from({ length: 5 }, () => {
    const o = new T.Group()
    for (const [y, h, r, c] of [
      [0.61, 2.78, 3.3, 0xe34723],
      [2.3, 0.7, 2, 0xffedbe],
      [3.4, 1.6, 1.3, 0xef4126],
      [5.2, 2, 0.21, 0xfff9e9],
      [6.4, 0.48, 0.51, 0xffba29],
    ]) {
      const part = new T.Mesh(
        new T.CylinderGeometry(r * 0.8, r, h, 14),
        new T.MeshStandardMaterial({ color: c }),
      )
      part.position.y = y
      o.add(part)
    }
    scene.add(o)
    return o
  })
  const marker = (c: number) => {
    const o = new T.Mesh(
      new T.RingGeometry(3.5, 3.8, 60),
      new T.MeshBasicMaterial({
        color: c,
        side: T.DoubleSide,
        fog: false,
      }),
    )
    o.rotation.x = -Math.PI / 2
    scene.add(o)
    return o
  }
  const goal = marker(0x72ffdc),
    aim = marker(0xffbd5e)

  // Harbor repair & resupply anchorage zone ring + 4 mooring buoys (duel only).
  const harborZoneGroup = new T.Group()
  const hzRingMat = new T.MeshBasicMaterial({
    color: 0x45e0a8,
    transparent: true,
    opacity: 0.45,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const hzRing = new T.Mesh(
    new T.RingGeometry(HARBOR_ZONE.r - 0.65, HARBOR_ZONE.r + 0.35, 64),
    hzRingMat,
  )
  hzRing.rotation.x = -Math.PI / 2
  const hzFillMat = new T.MeshBasicMaterial({
    color: 0x2ec492,
    transparent: true,
    opacity: 0.08,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const hzFill = new T.Mesh(
    new T.CircleGeometry(HARBOR_ZONE.r - 0.65, 64),
    hzFillMat,
  )
  hzFill.rotation.x = -Math.PI / 2
  harborZoneGroup.add(hzFill, hzRing)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4
    const mb = new T.Mesh(
      new T.CylinderGeometry(0.45, 0.62, 0.9, 10),
      new T.MeshStandardMaterial({ color: i % 2 ? 0xe8b94f : 0x35c995 }),
    )
    mb.position.set(
      Math.cos(ang) * (HARBOR_ZONE.r - 1.2),
      0.32,
      Math.sin(ang) * (HARBOR_ZONE.r - 1.2),
    )
    const tip = new T.Mesh(
      new T.SphereGeometry(0.24, 8, 6),
      new T.MeshBasicMaterial({ color: 0xbaffde, fog: false }),
    )
    tip.position.y = 0.68
    mb.add(tip)
    harborZoneGroup.add(mb)
  }
  harborZoneGroup.position.set(HARBOR_ZONE.x, 0.36, HARBOR_ZONE.z)
  harborZoneGroup.visible = false
  scene.add(harborZoneGroup)

  // Pool of incoming enemy shell warning rings (fog:false keeps alerts crisp in fog/storm).
  const warnings = Array.from({ length: 12 }, () => {
    const g = new T.Group()
    const outerMat = new T.MeshBasicMaterial({
      color: 0xff5b4a,
      transparent: true,
      opacity: 0.9,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const outer = new T.Mesh(new T.RingGeometry(7.4, 8.3, 48), outerMat)
    outer.rotation.x = -Math.PI / 2
    const innerMat = new T.MeshBasicMaterial({
      color: 0xff6b52,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const inner = new T.Mesh(new T.CircleGeometry(7.4, 48), innerMat)
    inner.rotation.x = -Math.PI / 2
    g.add(inner, outer)
    g.visible = false
    scene.add(g)
    return { g, inner, outerMat }
  })

  // 6 glowing interactive 3D hotspot pins for Encyclopedia part inspection.
  const pins = Array.from({ length: 6 }, () => {
    const g = new T.Group()
    const coreMat = new T.MeshBasicMaterial({
      color: 0xffd76a,
      transparent: true,
      opacity: 0.88,
      depthTest: false,
      fog: false,
    })
    const core = new T.Mesh(new T.SphereGeometry(0.2, 16, 12), coreMat)
    core.renderOrder = 7
    const haloMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthTest: false,
      fog: false,
    })
    const halo = new T.Mesh(new T.RingGeometry(0.32, 0.42, 24), haloMat)
    halo.renderOrder = 6
    const hitMat = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    })
    const hit = new T.Mesh(new T.SphereGeometry(0.62, 10, 8), hitMat)
    g.add(core, halo, hit)
    g.visible = false
    g.userData.partId = ''
    scene.add(g)
    return { g, core, coreMat, halo, haloMat }
  })

  const ray = new T.Raycaster(),
    mouse = new T.Vector2(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let down = [0, 0],
    drag = false,
    downButton = 0,
    active = 0

  function isObjectVisible(obj: T.Object3D | null): boolean {
    let cur: T.Object3D | null = obj
    while (cur) {
      if (!cur.visible) return false
      cur = cur.parent
    }
    return true
  }

  function isVisibleMeshHit(hit: T.Intersection): boolean {
    if (!(hit.object instanceof T.Mesh)) return false
    if (!isObjectVisible(hit.object)) return false
    const mat = hit.object.material
    if (Array.isArray(mat)) {
      return mat.some((m) => m.visible && (!m.transparent || m.opacity > 0.02))
    }
    return mat.visible && (!mat.transparent || mat.opacity > 0.02)
  }

  function focusInspectPoint(hitPointWorld: T.Vector3) {
    if (!lastInspect || !inspectRoot) return
    inspectRoot.updateMatrixWorld(true)
    const targetLocal = hitPointWorld
      .clone()
      .applyMatrix4(tmpMat.copy(inspectRoot.matrixWorld).invert())
    const curOffset = camera.position.clone().sub(orbit.target)
    const curDist = Math.max(INSPECT_MIN_DIST, curOffset.length())
    const dir =
      curOffset.lengthSq() > 1e-6
        ? curOffset.normalize()
        : new T.Vector3(0, 0.35, 1).normalize()
    const maxTapDist = Math.max(
      4.5,
      HULL_PROFILES[lastInspect.ship].halfLength * 0.68,
    )
    const nextDist =
      curDist <= 1.2
        ? Math.max(INSPECT_MIN_DIST, curDist * 0.78)
        : T.MathUtils.clamp(
            Math.min(curDist * 0.62, maxTapDist),
            INSPECT_MIN_DIST,
            curDist,
          )
    userMovedInspectCam = true
    startInspectTransition(
      targetLocal,
      dir.multiplyScalar(nextDist),
      !reduceMotion,
      lastInspect.ship,
    )
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (lastInspect) camAnim = null
    if (activePointers.size > 0 || !e.isPrimary) {
      drag = true
    } else {
      down = [e.clientX, e.clientY]
      downButton = e.button
      drag = e.pointerType === 'mouse' && e.button !== 0
      downTheta = orbit.getAzimuthalAngle()
      downPhi = orbit.getPolarAngle()
    }
    activePointers.add(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.size === 0) return
    if (
      activePointers.size > 1 ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
    ) {
      drag = true
    }
  })
  const clearPointer = (e: PointerEvent) => {
    activePointers.delete(e.pointerId)
  }
  canvas.addEventListener('pointercancel', clearPointer)
  window.addEventListener('pointerup', clearPointer)
  window.addEventListener('pointercancel', clearPointer)
  window.addEventListener('blur', () => {
    activePointers.clear()
    drag = false
  })
  canvas.addEventListener(
    'wheel',
    () => {
      if (lastInspect) {
        camAnim = null
        userMovedInspectCam = true
      }
    },
    { passive: true },
  )
  canvas.addEventListener('pointerup', (e) => {
    const tracked = activePointers.has(e.pointerId)
    activePointers.delete(e.pointerId)
    // A press that began before the telescope opened is not a sailing order.
    if (!tracked || scoped) return
    const wasMultiOrDrag =
      drag ||
      activePointers.size > 0 ||
      !e.isPrimary ||
      (e.pointerType === 'mouse' && (e.button !== 0 || downButton !== 0)) ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
    if (wasMultiOrDrag) return
    const rect = canvas.getBoundingClientRect()
    const rw = rect.width || innerWidth || 1
    const rh = rect.height || innerHeight || 1
    mouse.set(
      ((e.clientX - rect.left) / rw) * 2 - 1,
      1 - ((e.clientY - rect.top) / rh) * 2,
    )
    ray.setFromCamera(mouse, camera)
    if (lastInspect) {
      if (!arePinsHidden()) {
        for (const pin of pins) {
          if (pin.g.visible && ray.intersectObject(pin.g, true).length) {
            act('part', pin.g.userData.partId)
            return
          }
        }
      }
      if (inspectRoot && isObjectVisible(inspectRoot)) {
        inspectRoot.updateMatrixWorld(true)
        const hit = ray
          .intersectObject(inspectRoot, true)
          .find(isVisibleMeshHit)
        if (hit) focusInspectPoint(hit.point)
      }
      return
    }
    if (rescue) {
      const { phase, craft } = rescue
      if (
        (phase === 'search' || phase === 'signal') &&
        rescueScene.hitCraft(
          rescue,
          camera,
          e.clientX - rect.left,
          e.clientY - rect.top,
          rw,
          rh,
        )
      ) {
        // Still too far to answer: a tap on the light steers toward it.
        if (rescue.free) act('visit', 'fishing')
        else if (phase === 'signal') act('rescueAnswer')
        else act('sail', [craft.x, craft.z])
        return
      }
    } else if (lastWorld?.mode === 'duel' && lastPlayer) {
      for (const o of lastWorld.boats) {
        if (o.team === lastPlayer.team || o.hp <= 0) continue
        const entry = ships[o.slot]
        if (
          entry?.model.root.visible &&
          ray.intersectObject(entry.model.root).length
        ) {
          act('aim', o.slot)
          return
        }
      }
    } else {
      for (let i = 0; i < 5; i++)
        if (buoys[i].visible && ray.intersectObject(buoys[i]).length) {
          act('aim', i)
          return
        }
    }
    const own = ships[active]
    if (own && ray.intersectObject(own.model.root).length) {
      if (!rescue) act('book')
      return
    }
    const hit = ray.ray.intersectPlane(plane, new T.Vector3())
    if (hit) {
      const lim = rescue?.free ? OCEAN_LIMIT : lastWorld?.mode === 'duel' ? 228 : 210
      act('sail', [clamp(hit.x, lim), clamp(hit.z, lim)])
    }
  })

  function draw(
    w: World,
    b: Boat,
    target: number,
    dusk: boolean,
    weather: Weather,
    inspect: InspectState | null,
    reduceFx = false,
    mission: Rescue | null = null,
  ) {
    rescue = mission
    setOceanView(!!mission?.free && !inspect, b.x, b.z)
    if (!mission) {
      framedPaths = null
      followTime = -1
    }
    lastWorld = w
    lastPlayer = b
    lastInspect = inspect
    reduceMotion = reduceFx
    active = b.slot
    const scope = !inspect && mission?.free?.scope.open ? mission.free.scope : null
    scoped = !!scope
    orbit.enabled = !scoped
    const lens = scope ? glass : camera
    const t = w.time
    const waveDamp = inspect ? 0.14 : reduceFx ? 0.25 : 1.0
    liveSlots.clear()
    for (const p of w.boats) liveSlots.add(p.slot)
    for (let i = 0; i < ships.length; i++) {
      const entry = ships[i]
      if (!entry) continue
      if (!liveSlots.has(i)) {
        ships[i] = null
        parkShip(entry)
      } else {
        entry.model.root.visible = entry.plane.visible = false
      }
    }

    const mark = w.mode === 'training' ? w.targets[target] : undefined
    const foe =
      w.mode === 'duel'
        ? (w.boats.find(
            (o) => o.slot === target && o.team !== b.team && o.hp > 0,
          ) ?? w.boats.find((o) => o.team !== b.team && o.hp > 0))
        : undefined
    const visibleMate = (p: Boat) =>
      !mission?.free || !!inspect || p.slot === b.slot ||
      Math.hypot(p.x - b.x, p.z - b.z) < SAIL_RANGE[weather]
    const boatHeaves = new Map<number, number>()
    for (const p of w.boats) {
      if (!visibleMate(p)) continue
      const tint =
        p.ship === 'iowa' &&
        ((w.mode === 'training' && p.slot > 0) ||
          (w.mode === 'duel' && p.team === 1))
          ? 1
          : 0
      const { model, plane } = ensureShip(p.slot, p.ship, tint)
      const { root, turrets, scoutPos } = model
      root.visible = true

      // Reset barrel recoil every frame; active main shots below drive exact recoil from s.age.
      for (const rig of turrets) {
        for (const bObj of rig.barrelObjs) bObj.position.x = 0
      }

      // 5-point hull buoyancy sampling scaled to each ship's real length & beam.
      const cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw)
      const prof = HULL_PROFILES[p.ship]
      const longOff = prof.halfLength * 0.72
      const latOff = Math.max(1.2, prof.waterlineHalfBeam * 1.5)
      const hC = seaHeight(p.x, p.z, t, weather, w.mode)
      const hBow = seaHeight(
        p.x + longOff * cs,
        p.z + longOff * sn,
        t,
        weather,
        w.mode,
      )
      const hStern = seaHeight(
        p.x - longOff * cs,
        p.z - longOff * sn,
        t,
        weather,
        w.mode,
      )
      const hStbd = seaHeight(
        p.x - latOff * sn,
        p.z + latOff * cs,
        t,
        weather,
        w.mode,
      )
      const hPort = seaHeight(
        p.x + latOff * sn,
        p.z - latOff * cs,
        t,
        weather,
        w.mode,
      )

      const heave = clamp(
        (hC * 0.44 + (hBow + hStern) * 0.16 + (hStbd + hPort) * 0.12) *
          waveDamp,
        2.8,
      )
      boatHeaves.set(p.slot, heave)
      const wavePitch = clamp(
        Math.atan2(hBow - hStern, longOff * 2) * 0.78 * waveDamp,
        0.16,
      )
      const waveRoll = clamp(
        -Math.atan2(hStbd - hPort, latOff * 2) * 0.56 * waveDamp,
        0.21,
      )
      const heel = -0.12 * p.yawRate * (p.speed / FULL_SPEED)
      const totalRoll = clamp(waveRoll + heel, 0.24)

      if (p.hp <= 0) {
        // Ease from the living pose into a slight list, then stay afloat there.
        const settle = smooth01((p.sunkAge ?? 0) / 5)
        const calm = heave * (1 - 0.75 * settle)
        root.position.set(p.x, calm - 0.65 * settle, p.z)
        root.rotation.set(
          T.MathUtils.lerp(totalRoll, 0.2 + waveRoll * 0.12, settle),
          -p.yaw,
          T.MathUtils.lerp(wavePitch, -0.05 + wavePitch * 0.12, settle),
          'YXZ',
        )
        root.updateMatrixWorld(true)
        plane.visible = false
        boatHeaves.set(p.slot, calm)
        continue
      }

      root.position.set(p.x, heave, p.z)
      root.rotation.set(totalRoll, -p.yaw, wavePitch, 'YXZ')

      // The firing arcs limit discharge. Follow the continuous traverse between beams.
      const specs = TURRET_SPECS[p.ship]
      const simElev = typeof p.elev === 'number' ? p.elev : TURRET_REST_ELEV
      for (let i = 0; i < turrets.length; i++) {
        const rig = turrets[i]
        const spec = specs?.[i]
        const restYaw = spec ? spec.restYaw : rig.restYaw
        const offset = p.turrets?.[i] ?? 0
        rig.obj.rotation.y = restYaw + offset
        rig.guns.rotation.z = simElev
      }

      // Staggered per-barrel recoil purely from active main shots & s.age (freezes on pause).
      for (const s of w.shots) {
        if (s.from !== p.slot || s.caliber !== 'main') continue
        const firedTurrets = s.turrets ?? []
        for (const ti of firedTurrets) {
          const rig = turrets[ti]
          if (!rig) continue
          for (let k = 0; k < rig.barrelObjs.length; k++) {
            const localAge = s.age - k * 0.025
            if (localAge < 0 || localAge >= 0.62) continue
            let offset: number
            if (localAge < 0.06) {
              const u = localAge / 0.06
              offset = -0.42 * (1 - (1 - u) * (1 - u))
            } else {
              const u = (localAge - 0.06) / 0.56
              const smooth = u * u * (3 - 2 * u)
              offset = -0.42 * (1 - smooth)
            }
            if (offset < rig.barrelObjs[k].position.x) {
              rig.barrelObjs[k].position.x = offset
            }
          }
        }
      }

      // Update full hierarchy world matrices before effects reads rig.guns.matrixWorld.
      root.updateMatrixWorld(true)

      plane.visible = p.ai === null && SHIP_STATS[p.ship].hasScout
      if (plane.visible) {
        if (!p.flight) {
          plane.position
            .set(scoutPos[0], scoutPos[1], scoutPos[2])
            .applyMatrix4(root.matrix)
          plane.quaternion.copy(root.quaternion)
          plane.rotateY(Math.PI)
        } else {
          const u = (16 - p.flight) / 16
          const r = Math.sin(u * Math.PI)
          plane.position
            .set(
              scoutPos[0] - 37 * Math.sin(2 * Math.PI * u),
              scoutPos[1] + 11 * r,
              scoutPos[2] - 34 * r * r,
            )
            .applyMatrix4(root.matrix)
          plane.rotation.x = 0
          plane.rotation.y =
            -p.yaw +
            Math.atan2(
              34 * Math.sin(2 * Math.PI * u),
              -74 * Math.cos(2 * Math.PI * u),
            )
          plane.rotation.z = 0.12 * Math.cos(Math.PI * u)
        }
      }
    }
    trimShipPool()

    // Read-only ship inspection target (never mutates world state).
    let inspectBoat: Boat = b
    inspectRoot = ships[b.slot]?.model.root ?? null
    inspectYaw = b.yaw
    let nextPreview: ShipModel | null = null
    if (inspect) {
      const liveMatch = w.boats.find((o) => o.ship === inspect.ship)
      if (liveMatch) {
        inspectBoat = liveMatch
        inspectRoot = ships[liveMatch.slot]?.model.root ?? null
        inspectYaw = liveMatch.yaw
      } else {
        const ownEntry = ships[b.slot]
        if (ownEntry) {
          ownEntry.model.root.visible = false
          ownEntry.plane.visible = false
        }
        const preview = getPreview(inspect.ship)
        if (!preview.root.parent) scene.add(preview.root)
        preview.root.visible = true
        const py = seaHeight(b.x, b.z, t, weather, w.mode) * 0.14
        preview.root.position.set(b.x, py, b.z)
        preview.root.rotation.set(
          0.008 * Math.cos(t),
          -b.yaw,
          0.004 * Math.sin(t),
          'YXZ',
        )
        preview.root.updateMatrixWorld(true)
        inspectRoot = preview.root
        inspectYaw = b.yaw
        nextPreview = preview
      }
    }
    if (activePreview && activePreview !== nextPreview) {
      activePreview.root.removeFromParent()
      activePreview.root.visible = false
    }
    activePreview = nextPreview

    // Update camera before pins & effects so billboards, water, and raycasts align this frame.
    if (inspect && inspectRoot) {
      inspectRoot.updateMatrixWorld(true)
      const { frame } = applyInspectViewOffset(false)
      const entering = !wasInspecting || prevInspectShip !== inspect.ship
      justEnteredInspect = entering
      if (entering) {
        wasInspecting = true
        prevInspectShip = inspect.ship
        userMovedInspectCam = false
        camAnim = null
        hasInspectPivot = false
        const targetPart =
          deferredFocus?.ship === inspect.ship
            ? deferredFocus.partId
            : inspect.part
        deferredFocus = null
        applyPartCamera(inspect.ship, targetPart, false)
      } else if (deferredFocus && deferredFocus.ship === inspect.ship) {
        const targetPart = deferredFocus.partId
        deferredFocus = null
        applyPartCamera(inspect.ship, targetPart, !reduceMotion)
      } else if (
        !userMovedInspectCam &&
        !camAnim &&
        inspect.part === lastFramedPart &&
        (Math.abs(frame.width - lastFramedW) > 6 ||
          Math.abs(frame.height - lastFramedH) > 6)
      ) {
        applyPartCamera(inspect.ship, inspect.part, false)
      } else if (camAnim) {
        const u =
          camAnim.duration <= 0
            ? 1
            : Math.min(
                1,
                (performance.now() - camAnim.startTime) / camAnim.duration,
              )
        const ease = 1 - Math.pow(1 - u, 3)
        inspectPivotLocal.lerpVectors(camAnim.fromLocal, camAnim.toLocal, ease)
        clampInspectPivotLocal(inspectPivotLocal, inspect.ship)
        const targetWorld = tmpV
          .copy(inspectPivotLocal)
          .applyMatrix4(inspectRoot.matrixWorld)
        const theta = T.MathUtils.lerp(camAnim.fromTheta, camAnim.toTheta, ease)
        const phi = T.MathUtils.lerp(camAnim.fromPhi, camAnim.toPhi, ease)
        const dist = T.MathUtils.lerp(camAnim.fromDist, camAnim.toDist, ease)
        const sinPhi = Math.sin(phi)
        tmpV2.set(
          dist * sinPhi * Math.sin(theta),
          dist * Math.cos(phi),
          dist * sinPhi * Math.cos(theta),
        )
        ensureOffsetAboveWater(targetWorld, tmpV2)
        orbit.target.copy(targetWorld)
        camera.position.copy(targetWorld).add(tmpV2)
        syncOrbit()
        lastInspectTargetWorld.copy(orbit.target)
        lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
        hasInspectPivot = true
        if (u >= 1) camAnim = null
      } else {
        configureOrbitForInspect(inspect)
        if (
          hasInspectPivot &&
          orbit.target.distanceToSquared(lastInspectTargetWorld) > 1e-10
        ) {
          inspectPivotLocal
            .copy(orbit.target)
            .applyMatrix4(lastInspectInvMatrix)
          clampInspectPivotLocal(inspectPivotLocal, inspect.ship)
        }
        const targetWorld = tmpV
          .copy(inspectPivotLocal)
          .applyMatrix4(inspectRoot.matrixWorld)
        tmpV2.copy(targetWorld).sub(orbit.target)
        camera.position.add(tmpV2)
        orbit.target.copy(targetWorld)
        if (camera.position.y < 0.25) camera.position.y = 0.25
        syncOrbit()
        lastInspectTargetWorld.copy(orbit.target)
        lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
        hasInspectPivot = true
      }
    } else {
      if (wasInspecting || viewOffsetApplied) exitInspectCamera()
      if (mission && (framedPaths !== mission.paths || t < followTime - 0.01)) {
        framedPaths = mission.paths
        followTime = -1
        reset(wide, w.mode)
      }
      let center: T.Vector3
      if (wide) {
        center = new T.Vector3(0, 0, 0)
      } else {
        const camHeave = reduceFx
          ? 0
          : (boatHeaves.get(inspectBoat.slot) ?? 0) * 0.32
        center = new T.Vector3(inspectBoat.x, 1.65 + camHeave, inspectBoat.z)
        // Aim a little above the deck: the ship sits lower, the scenery gets room.
        if (mission?.free)
          center.y += Math.min(6, 0.06 * camera.position.distanceTo(orbit.target))
      }
      camera.position.add(center.clone().sub(orbit.target))
      orbit.target.copy(center)
      if (mission && !wide) followRescue(mission, b, reduceFx)
      syncOrbit()
    }

    camera.updateMatrixWorld()
    for (const p of w.boats) {
      const root = ships[p.slot]?.model.root
      if (root) {
        updateShipDetail(root, camera, !!inspect || p.slot === b.slot)
      }
    }
    if (scope) {
      const own = ships[b.slot]
      aimGlass(scope, b, own?.model.root.rotation.x ?? 0, reduceFx)
      // Neither mast nor bow may cover the view. The next frame shows them again.
      if (own) own.model.root.visible = own.plane.visible = false
    }

    // Update 3D part hotspot pins.
    const pinsHidden = arePinsHidden()
    if (inspect && inspectRoot && !pinsHidden) {
      inspectRoot.updateMatrixWorld(true)
      const parts = SHIP_PARTS[inspect.ship]
      const pulse = 1 + 0.14 * Math.sin(performance.now() * 0.006)
      pins.forEach((pin, i) => {
        const part = parts[i]
        pin.g.visible = !!part
        if (!part) return
        pin.g.userData.partId = part.id
        const selected = inspect.part === part.id
        pin.g.position
          .set(part.pos[0], part.pos[1] + (selected ? 0.55 : 0.25), part.pos[2])
          .applyMatrix4(inspectRoot!.matrixWorld)
        pin.g.quaternion.copy(camera.quaternion)
        const camDist = camera.position.distanceTo(pin.g.position)
        const scale = Math.max(0.28, Math.min(1.35, camDist * 0.032))
        pin.g.scale.setScalar(scale)
        pin.core.scale.setScalar(selected ? 1.05 : 0.85)
        pin.halo.scale.setScalar(selected ? 1.15 * pulse : 0.9)
        pin.coreMat.color.set(selected ? 0x5fffe0 : 0xffd76a)
        pin.coreMat.opacity = selected ? 0.88 : 0.62
        pin.haloMat.opacity = selected ? 0.88 : 0.58
      })
    } else {
      for (const pin of pins) pin.g.visible = false
    }

    buoys.forEach((o, i) => {
      const v = w.targets[i]
      o.visible = !!v?.hp
      if (v) {
        const st = seaState(v.x, v.z, t, weather, w.mode)
        o.position.set(v.x, st.y * waveDamp, v.z)
        o.rotation.set(
          clamp(-st.slopeZ * 0.42 * waveDamp, 0.26),
          0,
          clamp(st.slopeX * 0.42 * waveDamp, 0.26),
        )
      }
    })
    fx.salvo(
      w,
      // No bow spray from a ship that is not drawn.
      scoped ? { ...b, hp: 0 } : b,
      ships.map((s) => s?.model ?? null),
      dusk,
      weather,
      scoped ? rainAt : camera.position,
      reduceFx,
      Boolean(inspect),
    )
    const ringSeaMax = (
      x: number,
      z: number,
      radius: number,
      samples: 4 | 8,
    ) => {
      let maxH = seaHeight(x, z, t, weather, w.mode)
      const step = (Math.PI * 2) / samples
      for (let k = 0; k < samples; k++) {
        const ang = k * step
        const h = seaHeight(
          x + Math.cos(ang) * radius,
          z + Math.sin(ang) * radius,
          t,
          weather,
          w.mode,
        )
        if (h > maxH) maxH = h
      }
      return maxH
    }
    const incoming = w.shots.filter((s) => s.team !== b.team && !s.resolved)
    warnings.forEach((ring, i) => {
      const s = incoming[i]
      ring.g.visible = !inspect && !!s
      if (s) {
        const progress = Math.max(
          0.05,
          Math.min(1, s.age / (s.duration || 1.8)),
        )
        const wy = Math.max(0.5, ringSeaMax(s.tx, s.tz, 8.3, 8) + 0.55)
        ring.g.position.set(s.tx, wy, s.tz)
        ring.inner.scale.setScalar(progress)
        ring.outerMat.opacity = 0.72 + 0.28 * Math.sin(t * 10)
      }
    })
    harborZoneGroup.visible =
      w.mode === 'duel' && !inspect &&
      (!mission?.free ||
        Math.hypot(b.x - HARBOR_ZONE.x, b.z - HARBOR_ZONE.z) < SAIL_RANGE[weather] * 0.7)
    if (harborZoneGroup.visible) {
      const hzY = ringSeaMax(
        HARBOR_ZONE.x,
        HARBOR_ZONE.z,
        HARBOR_ZONE.r * 0.92,
        8,
      )
      harborZoneGroup.position.set(
        HARBOR_ZONE.x,
        mission ? hzY * 0.5 : Math.max(0.45, hzY + 0.5),
        HARBOR_ZONE.z,
      )
      // The mission keeps the mooring buoys but not the repair-zone overlay.
      hzRing.visible = hzFill.visible = !mission
      const docked = b.harbor === 'repair' || b.harbor === 'resupply'
      hzRingMat.opacity = docked
        ? 0.75 + 0.2 * Math.sin(t * 5)
        : 0.38 + 0.14 * Math.sin(t * 2.2)
      hzFillMat.opacity = docked ? 0.16 : 0.06
    }

    goal.visible = !inspect && !mission && !!b.goal && b.hp > 0
    if (b.goal) {
      const goalSc = 0.72 + 0.28 * (HULL_PROFILES[b.ship].halfLength / 16)
      const gy = Math.max(
        0.48,
        ringSeaMax(b.goal[0], b.goal[1], 3.8 * goalSc, 4) + 0.52,
      )
      goal.position.set(b.goal[0], gy, b.goal[1])
      goal.scale.setScalar(goalSc)
    }
    if (w.mode === 'training') {
      aim.visible = !inspect && !!mark?.hp
      if (mark) {
        const ay = Math.max(0.5, ringSeaMax(mark.x, mark.z, 6.0, 4) + 0.54)
        aim.position.set(mark.x, ay, mark.z)
        aim.scale.setScalar(1.54 + 0.12 * Math.sin(t * 3))
      }
    } else {
      aim.visible = !inspect && !!foe && foe.hp > 0
      if (foe) {
        const foeSc = Math.max(
          2.15,
          (HULL_PROFILES[foe.ship].halfLength / 16) * 4.4,
        )
        const ay = Math.max(
          0.52,
          ringSeaMax(foe.x, foe.z, foeSc * 3.8, 8) + 0.58,
        )
        aim.position.set(foe.x, ay, foe.z)
        aim.scale.setScalar(foeSc + 0.14 * Math.sin(t * 3))
      }
    }

    const other =
      foe ?? w.boats.find((o) => o.slot !== b.slot && o.hp > 0 && visibleMate(o)) ?? null
    const flash = water(
      t,
      b,
      other,
      w.mode,
      dusk,
      weather,
      lens,
      Boolean(inspect),
    )
    destroyerFx.update(
      w,
      b,
      dusk,
      weather,
      lens.position,
      Boolean(inspect),
      reduceFx,
      flash,
    )
    radarFx.update(w, b.team, weather, Boolean(inspect), reduceFx)
    tacticalFx.update(w, b, weather, Boolean(inspect), reduceFx)
    reconGlow(w, b.team, weather, Boolean(inspect), reduceFx)
    // A rewound clock or another mode means a new battle: drop the old one's props.
    if (t < lastAirTime - 0.01 || (lastAirMode && lastAirMode !== w.mode)) {
      air.reset()
      lifeboats.reset()
    }
    lastAirTime = t
    lastAirMode = w.mode
    air.update(w, b, Boolean(inspect), reduceFx, (x, z, radius) =>
      Math.max(0.5, ringSeaMax(x, z, radius, 8) + 0.55),
    )
    lifeboats.update(w, weather, Boolean(inspect), reduceFx)
    rescueScene.update(
      inspect ? null : mission,
      b,
      dusk,
      weather,
      lens,
      reduceFx,
    )
    const advancing = lastDrawTime >= 0 && t > lastDrawTime
    if (advancing) {
      shakeAmt *= Math.exp(-(t - lastDrawTime) * 5.2)
      if (shakeAmt < 0.004) shakeAmt = 0
    }
    lastDrawTime = t
    if (advancing && shakeAmt > 0 && !inspect && !scoped) {
      const effShake = reduceFx ? shakeAmt * 0.22 : shakeAmt
      savedCam.copy(camera.position)
      camera.position.x += Math.sin(t * 67) * effShake
      camera.position.y += Math.cos(t * 53) * effShake * 0.72
      camera.position.z += Math.sin(t * 43 + 1.1) * effShake * 0.55
      renderer.render(scene, camera)
      camera.position.copy(savedCam)
    } else {
      renderer.render(scene, lens)
    }
    return flash > 0.35
  }
  return {
    draw,
    reset,
    clearFx: () => {
      fx.reset()
      destroyerFx.reset()
      air.reset()
      lifeboats.reset()
      lastAirTime = -1
      lastAirMode = null
      shakeAmt = 0
      lastDrawTime = -1
    },
    setReduceFx: (v: boolean) => {
      reduceMotion = v
    },
    shake: (strength: number) => {
      const scaled = reduceMotion ? strength * 0.22 : strength
      shakeAmt = Math.min(0.85, Math.max(shakeAmt, scaled))
    },
    focusPart: (ship: ShipClass, partId: PartId | null) => {
      applyPartCamera(ship, partId, !justEnteredInspect && !reduceMotion)
    },
  }
}
