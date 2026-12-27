export type Boat = {
  slot: number
  x: number
  z: number
  yaw: number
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
  speed: 0,
  goal: null,
  reload: 0,
  flight: 0,
  score: 0,
})
export const clamp = (x: number, max: number) =>
  Math.max(-max, Math.min(max, x))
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
    if (b.goal) {
      const dx = b.goal[0] - b.x,
        dz = b.goal[1] - b.z,
        dist = Math.hypot(dx, dz)
      const a = Math.atan2(dz, dx) - b.yaw
      b.yaw += clamp(Math.atan2(Math.sin(a), Math.cos(a)), dt * 1.25)
      b.speed =
        Math.min(dist * 1.5, 12, b.speed + dt * 8) * Math.max(0, Math.cos(a))
      if (dist < 1) b.goal = null
    } else b.speed = Math.max(0, b.speed - dt * 12)
    b.x = clamp(b.x + dt * b.speed * Math.cos(b.yaw), 210)
    b.z = clamp(b.z + dt * b.speed * Math.sin(b.yaw), 210)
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
