export type Boat = {
  slot: number
  x: number
  z: number
  yaw: number
  yawRate: number
  speed: number
  goal: [number, number] | null
  reload: number
  flight: number
  score: number
}
export type Shot = {
  from: number
  x: number
  z: number
  tx: number
  tz: number
  age: number
  kind: number
}
export type World = {
  time: number
  boats: Boat[]
  shots: Shot[]
  targets: { x: number; z: number; hp: number }[]
  win: boolean
}
export const start = (): World => ({
  time: 0,
  boats: [],
  shots: [],
  win: false,
  targets: [
    [125, -74],
    [150, 100],
    [-152, 108],
    [-110, -145],
    [0, 185],
  ].map(([x, z]) => ({ x, z, hp: 3 })),
})
export const spawn = (slot: number): Boat => ({
  slot,
  x: 0,
  z: slot === 0 ? 0 : (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 30,
  yaw: 0,
  yawRate: 0,
  speed: 0,
  goal: null,
  reload: 0,
  flight: 0,
  score: 0,
})
export const clamp = (x: number, max: number) =>
  Math.max(-max, Math.min(max, x))

// Compressed game scale. A hull length is 32 scene units.
export const FULL_SPEED = 8
const THRUST = 1.85
const BRAKE = 2.65
const HELM_RESPONSE = 0.48
const ARRIVAL = 0.85

function navigate(b: Boat, dt: number) {
  let requestedSpeed = 0,
    requestedTurn = 0
  if (b.goal) {
    const dx = b.goal[0] - b.x,
      dz = b.goal[1] - b.z
    const distance = Math.hypot(dx, dz)
    if (distance <= ARRIVAL && b.speed <= 2.5) {
      b.goal = null
    } else {
      const delta = Math.atan2(dz, dx) - b.yaw
      let error = Math.atan2(Math.sin(delta), Math.cos(delta))
      // Keep the rudder on the same side for destinations nearly dead astern.
      if (Math.abs(error) > Math.PI - 0.06 && Math.abs(b.yawRate) > 0.04)
        error = Math.sign(b.yawRate) * Math.abs(error)

      const speedRatio = b.speed / FULL_SPEED
      const limit =
        (0.235 + 0.19 * Math.min(1, b.speed / 3)) * (1 - 0.2 * speedRatio ** 2)
      requestedTurn = clamp(error * 1.1, limit)

      // Ease off in hard turns and start braking before reaching the mark.
      // A tighter speed cap inside the turning circle prevents endless orbits.
      const bend = Math.min(1, Math.abs(error) / 1.45)
      const approach = Math.sqrt(2 * BRAKE * Math.max(0, distance - 0.45))
      const turnSpeed =
        (distance * limit) /
        Math.max(0.01, 2.9 * Math.sin(Math.min(Math.PI / 2, Math.abs(error))))
      requestedSpeed = Math.min(
        FULL_SPEED * (1 - 0.35 * bend),
        approach,
        turnSpeed,
      )
    }
  }
  const oldSpeed = b.speed,
    oldRate = b.yawRate
  b.speed += clamp(
    requestedSpeed - oldSpeed,
    dt * (requestedSpeed > oldSpeed ? THRUST : BRAKE),
  )
  b.yawRate += (requestedTurn - oldRate) * (1 - Math.exp(-dt / HELM_RESPONSE))
  if (!b.goal && Math.abs(b.yawRate) < 0.0001) b.yawRate = 0
  const turn = (b.yawRate + oldRate) * dt * 0.5
  const travel = (oldSpeed + b.speed) * dt * 0.5
  b.x = clamp(b.x + travel * Math.cos(b.yaw + turn / 2), 210)
  b.z = clamp(b.z + travel * Math.sin(b.yaw + turn / 2), 210)
  b.yaw += turn
}

export function command(w: World, b: Boat, kind: string, v: unknown) {
  if (w.win) return
  if (
    kind === 'sail' &&
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => Number.isFinite(n) && Math.abs(n) <= 210)
  )
    b.goal = [v[0], v[1]]
  if (kind === 'stop') b.goal = null
  if (kind === 'scout' && !b.flight) b.flight = 16
  if (kind !== 'fire' || b.reload > 0 || !Number.isInteger(v)) return
  const t = w.targets[Number(v)]
  if (!t?.hp) return
  b.reload = 3
  w.shots.push({
    from: b.slot,
    x: b.x,
    z: b.z,
    tx: t.x,
    tz: t.z,
    age: 0,
    kind: Number(v),
  })
}
export function step(w: World, dt: number) {
  if (w.win) return
  w.time += dt
  for (const b of w.boats) {
    b.reload = Math.max(0, b.reload - dt)
    b.flight = Math.max(0, b.flight - dt)
    const steps = Math.max(1, Math.ceil(dt * 40))
    for (let i = 0; i < steps; i++) navigate(b, dt / steps)
  }
  for (const s of w.shots) {
    const prev = s.age
    s.age += dt
    if (prev < 1.8 && s.age >= 1.8) {
      const t = w.targets[s.kind],
        b = w.boats.find((b) => b.slot === s.from)
      if (t.hp) {
        t.hp--
        if (b) b.score++
      }
    }
  }
  w.shots = w.shots.filter((s) => s.age < 3)
  w.win = w.targets.every((t) => !t.hp) && !w.shots.length
}
