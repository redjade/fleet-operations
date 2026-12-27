export type Mode = 'training' | 'duel'
export type Difficulty = 'easy' | 'normal'
export type ShipClass = 'iowa' | 'bismarck'
export type Outcome = 'playing' | 'win' | 'lose' | 'draw'
export type ShotResult = 'flying' | 'hit' | 'glance' | 'miss'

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
  ship: ShipClass
  team: 0 | 1
  ai: Difficulty | null
  hp: number
  maxHp: number
  aiTimer: number
}
export type Shot = {
  from: number
  team: 0 | 1
  x: number
  z: number
  tx: number
  tz: number
  age: number
  duration: number
  kind: number
  resolved: boolean
  result: ShotResult
  damage: number
}
export type World = {
  time: number
  mode: Mode
  difficulty: Difficulty
  outcome: Outcome
  seed: number
  boats: Boat[]
  shots: Shot[]
  targets: { x: number; z: number; hp: number }[]
  win: boolean
}
export const start = (
  mode: Mode = 'training',
  difficulty: Difficulty = 'easy',
): World => ({
  time: 0,
  mode,
  difficulty,
  outcome: 'playing',
  seed: 1337,
  boats: [],
  shots: [],
  win: false,
  targets:
    mode === 'duel'
      ? []
      : [
          [125, -74],
          [150, 100],
          [-152, 108],
          [-110, -145],
          [0, 185],
        ].map(([x, z]) => ({ x, z, hp: 3 })),
})
export const spawn = (
  slot: number,
  opts?: Partial<
    Pick<Boat, 'ship' | 'team' | 'ai' | 'x' | 'z' | 'yaw' | 'hp' | 'maxHp'>
  >,
): Boat => {
  const maxHp = opts?.maxHp ?? 100
  return {
    slot,
    x: opts?.x ?? 0,
    z: opts?.z ?? (slot === 0 ? 0 : (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 30),
    yaw: opts?.yaw ?? 0,
    yawRate: 0,
    speed: 0,
    goal: null,
    reload: 0,
    flight: 0,
    score: 0,
    ship: opts?.ship ?? 'iowa',
    team: opts?.team ?? 0,
    ai: opts?.ai ?? null,
    hp: opts?.hp ?? maxHp,
    maxHp,
    aiTimer: 0,
  }
}
export const duel = (
  difficulty: Difficulty = 'easy',
  playerShip: ShipClass = 'iowa',
): World => {
  const enemyShip: ShipClass = playerShip === 'iowa' ? 'bismarck' : 'iowa'
  const w = start('duel', difficulty)
  w.boats.push(
    spawn(0, {
      ship: playerShip,
      team: 0,
      ai: null,
      x: -65,
      z: 45,
      yaw: -0.65,
      hp: 100,
      maxHp: 100,
    }),
    spawn(1, {
      ship: enemyShip,
      team: 1,
      ai: difficulty,
      x: 60,
      z: -80,
      yaw: Math.PI - 0.65,
      hp: 100,
      maxHp: 100,
    }),
  )
  return w
}
export const clamp = (x: number, max: number) =>
  Math.max(-max, Math.min(max, x))

function nextRand(w: World) {
  w.seed = (w.seed * 16807) % 2147483647
  return (w.seed - 1) / 2147483646
}

export function shellDuration(w: World, shooter: Boat, dist: number) {
  if (w.mode === 'training') return 1.8
  if (shooter.ai === null) {
    return w.difficulty === 'easy'
      ? Math.min(3.1, Math.max(2.1, 2.0 + dist / 180))
      : Math.min(3.3, Math.max(2.3, 2.2 + dist / 170))
  }
  return shooter.ai === 'easy'
    ? Math.min(4.2, Math.max(3.4, 3.3 + dist / 180))
    : Math.min(3.5, Math.max(2.7, 2.6 + dist / 180))
}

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

function stepAi(w: World, b: Boat, dt: number) {
  if (!b.ai || b.hp <= 0) return
  const foe = w.boats.find((o) => o.team !== b.team && o.hp > 0)
  if (!foe) return
  b.aiTimer = Math.max(0, b.aiTimer - dt)

  let dodging = false
  if (b.ai === 'normal') {
    const incoming = w.shots.find(
      (s) =>
        s.team !== b.team &&
        !s.resolved &&
        s.duration - s.age > 0.6 &&
        Math.hypot(s.tx - b.x, s.tz - b.z) < 26,
    )
    if (incoming) {
      dodging = true
      const alreadyDodging =
        b.goal && Math.hypot(b.goal[0] - incoming.tx, b.goal[1] - incoming.tz) >= 38
      if (!alreadyDodging || Math.abs(b.x) > 165 || Math.abs(b.z) > 165) {
        const dx = incoming.tx - incoming.x,
          dz = incoming.tz - incoming.z
        const len = Math.hypot(dx, dz) || 1
        const px = -dz / len,
          pz = dx / len
        const c1: [number, number] = [
          clamp(b.x + px * 70, 165),
          clamp(b.z + pz * 70, 165),
        ]
        const c2: [number, number] = [
          clamp(b.x - px * 70, 165),
          clamp(b.z - pz * 70, 165),
        ]
        b.goal = Math.hypot(c1[0], c1[1]) <= Math.hypot(c2[0], c2[1]) ? c1 : c2
        b.aiTimer = 1.6
      }
    }
  }

  if (
    !dodging &&
    (b.aiTimer <= 0 || !b.goal || Math.abs(b.x) > 165 || Math.abs(b.z) > 165)
  ) {
    b.aiTimer = b.ai === 'easy' ? 2.8 : 1.6
    const vx = b.x - foe.x,
      vz = b.z - foe.z
    const dist = Math.hypot(vx, vz)
    const angle = dist > 1 ? Math.atan2(vz, vx) : b.yaw
    const nextAngle = angle + (b.ai === 'easy' ? 0.55 : 0.75)
    const radius = dist < 70 ? Math.max(115, dist + 45) : 115
    b.goal = [
      clamp(foe.x + Math.cos(nextAngle) * radius, 165),
      clamp(foe.z + Math.sin(nextAngle) * radius, 165),
    ]
  }

  const grace = b.ai === 'easy' ? 2.0 : 1.2
  if (w.time >= grace && b.reload <= 0) command(w, b, 'fire', foe.slot)
}

export function command(w: World, b: Boat, kind: string, v: unknown) {
  if (w.outcome !== 'playing' || w.win || b.hp <= 0) return
  if (
    kind === 'sail' &&
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 210)
  )
    b.goal = [v[0], v[1]]
  if (kind === 'stop') b.goal = null
  if (kind === 'scout' && !b.flight) b.flight = 16
  if (kind !== 'fire' || b.reload > 0) return

  if (w.mode === 'training') {
    if (!Number.isInteger(v)) return
    const t = w.targets[Number(v)]
    if (!t?.hp) return
    b.reload = 3
    w.shots.push({
      from: b.slot,
      team: b.team,
      x: b.x,
      z: b.z,
      tx: t.x,
      tz: t.z,
      age: 0,
      duration: 1.8,
      kind: Number(v),
      resolved: false,
      result: 'flying',
      damage: 0,
    })
    return
  }

  if (
    Array.isArray(v) &&
    v.length === 2 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 210)
  ) {
    const dist = Math.hypot(v[0] - b.x, v[1] - b.z)
    b.reload = b.ai === 'easy' ? 5.5 : b.ai === 'normal' ? 3.7 : 3
    w.shots.push({
      from: b.slot,
      team: b.team,
      x: b.x,
      z: b.z,
      tx: v[0],
      tz: v[1],
      age: 0,
      duration: shellDuration(w, b, dist),
      kind: -1,
      resolved: false,
      result: 'flying',
      damage: 0,
    })
    return
  }

  if (v !== undefined && v !== null && !Number.isInteger(v)) return
  const foe =
    w.boats.find((o) => o.slot === v && o.team !== b.team && o.hp > 0) ??
    w.boats.find((o) => o.team !== b.team && o.hp > 0)
  if (!foe) return
  const dist = Math.hypot(foe.x - b.x, foe.z - b.z)
  const duration = shellDuration(w, b, dist)
  const spread =
    b.ai === 'easy'
      ? 2.0
      : b.ai === 'normal'
        ? 1.1
        : w.difficulty === 'easy'
          ? 1.0
          : 1.4
  const tx = clamp(
    foe.x + Math.cos(foe.yaw) * foe.speed * duration + (nextRand(w) * 2 - 1) * spread,
    210,
  )
  const tz = clamp(
    foe.z + Math.sin(foe.yaw) * foe.speed * duration + (nextRand(w) * 2 - 1) * spread,
    210,
  )
  b.reload = b.ai === 'easy' ? 5.5 : b.ai === 'normal' ? 3.7 : 3
  w.shots.push({
    from: b.slot,
    team: b.team,
    x: b.x,
    z: b.z,
    tx,
    tz,
    age: 0,
    duration,
    kind: foe.slot,
    resolved: false,
    result: 'flying',
    damage: 0,
  })
}

export function step(w: World, dt: number) {
  if (w.outcome !== 'playing') return
  w.time += dt
  for (const b of w.boats) {
    if (b.hp <= 0) {
      b.goal = null
      b.speed = 0
      b.yawRate = 0
      continue
    }
    b.reload = Math.max(0, b.reload - dt)
    b.flight = Math.max(0, b.flight - dt)
    if (w.mode === 'duel' && b.ai) stepAi(w, b, dt)
    const steps = Math.max(1, Math.ceil(dt * 40))
    for (let i = 0; i < steps; i++) navigate(b, dt / steps)
  }
  for (const s of w.shots) {
    s.age += dt
    if (!s.resolved && s.age >= s.duration) {
      s.resolved = true
      const shooter = w.boats.find((b) => b.slot === s.from)
      if (w.mode === 'training') {
        const t = w.targets[s.kind]
        if (t?.hp) {
          t.hp--
          s.result = 'hit'
          s.damage = 1
          if (shooter) shooter.score++
        } else {
          s.result = 'miss'
          s.damage = 0
        }
      } else {
        const base =
          shooter?.ai !== null ? (w.difficulty === 'easy' ? 16 : 20) : 24
        let result: ShotResult = 'miss'
        let dmg = 0
        for (const o of w.boats) {
          if (o.team === s.team || o.hp <= 0) continue
          const dx = s.tx - o.x,
            dz = s.tz - o.z
          const c = Math.cos(o.yaw),
            sn = Math.sin(o.yaw)
          const lx = dx * c + dz * sn
          const lz = -dx * sn + dz * c
          const halfL = 15.5,
            halfB = o.ship === 'bismarck' ? 3.4 : 3.1
          const core = Math.abs(lx) <= halfL && Math.abs(lz) <= halfB
          const edge =
            Math.abs(lx) <= halfL + 2.0 && Math.abs(lz) <= halfB + 1.3
          if (!core && !edge) continue
          const inAngle = Math.atan2(s.tz - s.z, s.tx - s.x)
          const broadside = Math.abs(Math.sin(inAngle - o.yaw))
          if (core) {
            const armorFactor = 0.65 + 0.35 * broadside
            dmg = Math.round(base * armorFactor)
            result = broadside < 0.45 ? 'glance' : 'hit'
          } else {
            dmg = Math.round(base * 0.55)
            result = 'glance'
          }
          o.hp = Math.max(0, o.hp - dmg)
          if (dmg > 0 && shooter) shooter.score++
          break
        }
        s.result = result
        s.damage = dmg
      }
    }
  }
  w.shots = w.shots.filter((s) => s.age < s.duration + 1.2)
  if (w.mode === 'training') {
    const won =
      w.targets.length > 0 && w.targets.every((t) => !t.hp) && !w.shots.length
    w.win = won
    w.outcome = won ? 'win' : 'playing'
  } else {
    const alliesAlive = w.boats.some((b) => b.team === 0 && b.hp > 0)
    const enemiesAlive = w.boats.some((b) => b.team === 1 && b.hp > 0)
    if (!alliesAlive && !enemiesAlive) {
      w.outcome = 'draw'
      w.win = false
    } else if (!enemiesAlive) {
      w.outcome = 'win'
      w.win = true
    } else if (!alliesAlive) {
      w.outcome = 'lose'
      w.win = false
    }
  }
}
