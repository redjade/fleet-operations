export type Mode = 'training' | 'duel'
export type Difficulty = 'easy' | 'normal'
export type ShipClass =
  | 'iowa'
  | 'washington'
  | 'tiger'
  | 'wasp'
  | 'bismarck'
  | 'mizuho'
  | 'asashio'
  | 'taiho'
  | 'shinano'
  | 'fuso'
  | 'montana'
export type ShipRole =
  | 'battleship'
  | 'cruiser'
  | 'destroyer'
  | 'seaplane'
  | 'carrier'
export type StrikeKind = 'torpedo' | 'dive'
export const PLAYABLE_SHIPS: readonly ShipClass[] = [
  'iowa',
  'washington',
  'tiger',
  'wasp',
  'bismarck',
  'mizuho',
  'asashio',
  'taiho',
  'shinano',
  'fuso',
  'montana',
]
export const SURFACE_SHIPS: readonly ShipClass[] = [
  'iowa',
  'washington',
  'tiger',
  'bismarck',
  'mizuho',
  'asashio',
  'fuso',
  'montana',
]
export const CARRIER_SHIPS: readonly ShipClass[] = ['wasp', 'taiho', 'shinano']
export function isShipClass(v: unknown): v is ShipClass {
  return PLAYABLE_SHIPS.includes(v as ShipClass)
}
export function isCarrierClass(ship: ShipClass): boolean {
  return SHIP_STATS[ship].role === 'carrier'
}
export type Outcome = 'playing' | 'win' | 'lose' | 'draw'
export type ShotResult = 'flying' | 'hit' | 'glance' | 'miss' | 'terrain'
export type Caliber = 'main' | 'secondary'
export type SalvoArc = 'fore' | 'aft' | 'broadside'
export type Weather = 'clear' | 'fog' | 'storm' | 'typhoon'
export type HitZone = 'none' | 'citadel' | 'turret' | 'bow' | 'stern'
export type HarborState =
  | 'none'
  | 'repair'
  | 'resupply'
  | 'contested'
  | 'fast'
  | 'empty'
export type AimTarget = number | [number, number]
export type CancelReason = 'changed' | 'lost' | 'range' | 'expired'
export type QueuedShot = {
  target: AimTarget
  ttl: number
}
export type CancelNote = {
  reason: CancelReason
  age: number
}
export type TurretSpec = {
  fore: boolean
  restYaw: number
  arcLimit: number
  // Dead zone around restYaw (radians); enforces broadside-only arcs for amidships turrets.
  minArc?: number
  traverseRate: number
}
export type TurretStatus = {
  reachable: number[]
  ready: number[]
  turning: boolean
  queued: boolean
  ttl: number
}

export const TURRET_ALIGN_TOL = 0.065
export const TURRET_REST_ELEV = 0.115
export const TURRET_ELEV_RATE = 0.45
export const QUEUE_TTL = 4.5
export const CANCEL_NOTE_TTL = 1.6
export const TORP_RANGE = 210
export const TORP_SPEED = 19
export const TORP_SPREAD = 0.095
export const TORP_RELOAD = 18
export const SMOKE_RELOAD = 26
export const SMOKE_DURATION = 11
export const RADAR_DURATION = 10
export const RADAR_RELOAD = 24
export const RADAR_RANGE = 240
export const ESCORT_RADAR_RADIUS = 75
export const RECON_DURATION = 16
export const RECON_RELOAD = 26
export const RECON_RADIUS = 135
export const CAP_DURATION = 12
export const CAP_RELOAD = 24
export const CAP_RADIUS = 95
export const SUPPORT_DECK_RADIUS = 85
export const SUPPORT_RELOAD_BOOST = 0.35
export const AIRSTRIKE_SPEED = 24

const TORP_MAX_AGE = TORP_RANGE / TORP_SPEED
const TORP_RESOLVED_TTL = 0.65
// Even a full three-hit fan leaves a healthy destroyer time to retreat.
const TORP_DMG = 18
const TORP_AI_DMG = 14
const TORP_HULL_PAD = 0.75
const TORP_BUOY_RADIUS = 5.5
const SMOKE_START_RADIUS = 13
const SMOKE_END_RADIUS = 24
// Share of the extra spread that remains while a radar lock is held.
const RADAR_WEATHER_KEEP = 0.3
const RADAR_SMOKE_KEEP = 0.25
// Recon planes report from above: helpful, but never sharper than a radar lock.
const RECON_WEATHER_KEEP = 0.4
const RECON_SMOKE_KEEP = 0.4
const RECON_CRUISE = 120
const RECON_ARC = 0.9
const RECON_AI_RANGE = 140
const STRIKE_MIN_TIME = 2.2
const STRIKE_MAX_TIME = 11
// Pilots stop correcting here, so a late turn can still dodge the drop.
const STRIKE_TRACK_END = 0.72
const STRIKE_TRACK_RATE = 3
const STRIKE_RESOLVED_TTL = 1.2
// Orbit goals sit a little wider, because ships cut the corner between them.
const STRIKE_AI_STANDOFF = 210
const STRIKE_AI_ORBIT = STRIKE_AI_STANDOFF * 1.18
const AA_INTERVAL = 0.42
const AA_DAMAGE = 4.6
const CAP_AA_MULT = 2.4
const AA_BURST_TTL = 0.55
const MAX_SUNK_AGE = 120

export type ShipSimStat = {
  team: 0 | 1
  role: ShipRole
  maxHp: number
  topSpeed: number
  turnMult: number
  mainRange: number
  minMainRange: number
  mainReload: number
  mainDmg: number
  aiEasyReload: number
  aiNormalReload: number
  aiEasyDmg: number
  aiNormalDmg: number
  secRange: number
  secReload: number
  secDmg: number
  aiEasySecDmg: number
  aiNormalSecDmg: number
  halfL: number
  halfB: number
  beamWater: number
  beltMult: number
  ramArmorMult: number
  aftSalvoMult: number
  hasScout: boolean
  hasRadar: boolean
  hasRecon: boolean
  hasAirstrike: boolean
  hasCap: boolean
  hasSupportAura: boolean
  aaRange: number
  aaPower: number
  strikeReload: number
  strikeDmg: number
  turrets: readonly TurretSpec[]
}

export const SHIP_STATS: Record<ShipClass, ShipSimStat> = {
  iowa: {
    team: 0,
    role: 'battleship',
    maxHp: 100,
    topSpeed: 8.0,
    turnMult: 1.0,
    mainRange: 295,
    minMainRange: 45,
    mainReload: 3.0,
    mainDmg: 24,
    aiEasyReload: 5.5,
    aiNormalReload: 3.7,
    aiEasyDmg: 16,
    aiNormalDmg: 20,
    secRange: 115,
    secReload: 2.4,
    secDmg: 6,
    aiEasySecDmg: 4,
    aiNormalSecDmg: 5,
    halfL: 15.5,
    halfB: 3.1,
    beamWater: 1.83,
    beltMult: 1.0,
    ramArmorMult: 1.0,
    aftSalvoMult: 0.85,
    hasScout: true,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 80,
    aaPower: 1.7,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 1.92, traverseRate: 1.05 },
      { fore: true, restYaw: 0, arcLimit: 1.92, traverseRate: 1.05 },
      { fore: false, restYaw: Math.PI, arcLimit: 1.92, traverseRate: 1.05 },
    ],
  },
  washington: {
    team: 0,
    role: 'battleship',
    maxHp: 108,
    topSpeed: 7.05,
    turnMult: 1.14,
    mainRange: 265,
    minMainRange: 38,
    mainReload: 2.95,
    mainDmg: 24,
    aiEasyReload: 5.4,
    aiNormalReload: 3.6,
    aiEasyDmg: 16,
    aiNormalDmg: 20,
    secRange: 132,
    secReload: 1.85,
    secDmg: 6,
    aiEasySecDmg: 4,
    aiNormalSecDmg: 5,
    halfL: 13.15,
    halfB: 3.15,
    beamWater: 1.92,
    beltMult: 0.94,
    ramArmorMult: 0.92,
    aftSalvoMult: 0.9,
    hasScout: true,
    hasRadar: true,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 86,
    aaPower: 2.0,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 1.96, traverseRate: 1.14 },
      { fore: true, restYaw: 0, arcLimit: 1.96, traverseRate: 1.14 },
      { fore: false, restYaw: Math.PI, arcLimit: 1.96, traverseRate: 1.14 },
    ],
  },
  bismarck: {
    team: 1,
    role: 'battleship',
    maxHp: 100,
    topSpeed: 7.35,
    turnMult: 1.0,
    mainRange: 275,
    minMainRange: 45,
    mainReload: 3.0,
    mainDmg: 24,
    aiEasyReload: 5.5,
    aiNormalReload: 3.7,
    aiEasyDmg: 16,
    aiNormalDmg: 20,
    secRange: 115,
    secReload: 2.4,
    secDmg: 6,
    aiEasySecDmg: 4,
    aiNormalSecDmg: 5,
    halfL: 15.5,
    halfB: 3.4,
    beamWater: 2.12,
    beltMult: 0.92,
    ramArmorMult: 0.9,
    aftSalvoMult: 1.0,
    hasScout: true,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 70,
    aaPower: 1.2,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 2.05, traverseRate: 1.1 },
      { fore: true, restYaw: 0, arcLimit: 2.05, traverseRate: 1.1 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.05, traverseRate: 1.1 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.05, traverseRate: 1.1 },
    ],
  },
  tiger: {
    team: 0,
    role: 'cruiser',
    maxHp: 78,
    topSpeed: 8.6,
    turnMult: 1.28,
    mainRange: 235,
    minMainRange: 30,
    mainReload: 1.85,
    mainDmg: 14,
    aiEasyReload: 3.4,
    aiNormalReload: 2.3,
    aiEasyDmg: 9,
    aiNormalDmg: 12,
    secRange: 95,
    secReload: 2.0,
    secDmg: 5,
    aiEasySecDmg: 3,
    aiNormalSecDmg: 4,
    halfL: 11.2,
    halfB: 2.2,
    beamWater: 1.45,
    beltMult: 1.06,
    ramArmorMult: 1.15,
    aftSalvoMult: 1.0,
    hasScout: false,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 92,
    aaPower: 2.3,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 2.15, traverseRate: 1.65 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.15, traverseRate: 1.65 },
    ],
  },
  asashio: {
    team: 1,
    role: 'destroyer',
    maxHp: 62,
    topSpeed: 9.4,
    turnMult: 1.52,
    mainRange: 195,
    minMainRange: 22,
    mainReload: 1.55,
    mainDmg: 11,
    aiEasyReload: 2.85,
    aiNormalReload: 1.9,
    aiEasyDmg: 7,
    aiNormalDmg: 9,
    secRange: 0,
    secReload: 0,
    secDmg: 0,
    aiEasySecDmg: 0,
    aiNormalSecDmg: 0,
    halfL: 8.8,
    halfB: 1.75,
    beamWater: 1.08,
    beltMult: 1.12,
    ramArmorMult: 1.25,
    aftSalvoMult: 1.0,
    hasScout: false,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 52,
    aaPower: 0.6,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 2.2, traverseRate: 1.95 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.2, traverseRate: 1.95 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.2, traverseRate: 1.95 },
    ],
  },
  mizuho: {
    team: 1,
    role: 'seaplane',
    maxHp: 74,
    topSpeed: 6.2,
    turnMult: 1.18,
    mainRange: 205,
    minMainRange: 25,
    mainReload: 2.1,
    mainDmg: 12,
    aiEasyReload: 3.85,
    aiNormalReload: 2.6,
    aiEasyDmg: 8,
    aiNormalDmg: 10,
    secRange: 75,
    secReload: 2.2,
    secDmg: 4,
    aiEasySecDmg: 3,
    aiNormalSecDmg: 3,
    halfL: 11.4,
    halfB: 2.25,
    beamWater: 1.5,
    beltMult: 1.06,
    ramArmorMult: 1.15,
    aftSalvoMult: 1.0,
    hasScout: true,
    hasRadar: false,
    hasRecon: true,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 60,
    aaPower: 0.8,
    strikeReload: 0,
    strikeDmg: 0,
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 2.1, traverseRate: 1.65 },
      { fore: true, restYaw: 0, arcLimit: 2.1, traverseRate: 1.65 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.1, traverseRate: 1.65 },
    ],
  },
  wasp: {
    team: 0,
    role: 'carrier',
    maxHp: 92,
    topSpeed: 7.9,
    turnMult: 0.92,
    mainRange: 290,
    minMainRange: 0,
    mainReload: 0,
    mainDmg: 0,
    aiEasyReload: 0,
    aiNormalReload: 0,
    aiEasyDmg: 0,
    aiNormalDmg: 0,
    secRange: 90,
    secReload: 2.1,
    secDmg: 4,
    aiEasySecDmg: 3,
    aiNormalSecDmg: 3,
    halfL: 15.73,
    halfB: 2.8,
    beamWater: 1.68,
    beltMult: 1.04,
    ramArmorMult: 1.1,
    aftSalvoMult: 1.0,
    hasScout: false,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: true,
    hasCap: true,
    hasSupportAura: false,
    aaRange: 74,
    aaPower: 1.3,
    strikeReload: 9.5,
    strikeDmg: 16,
    turrets: [],
  },
  taiho: {
    team: 1,
    role: 'carrier',
    maxHp: 110,
    topSpeed: 7.8,
    turnMult: 0.9,
    mainRange: 290,
    minMainRange: 0,
    mainReload: 0,
    mainDmg: 0,
    aiEasyReload: 0,
    aiNormalReload: 0,
    aiEasyDmg: 0,
    aiNormalDmg: 0,
    secRange: 90,
    secReload: 2.2,
    secDmg: 4,
    aiEasySecDmg: 3,
    aiNormalSecDmg: 3,
    halfL: 16.0,
    halfB: 2.9,
    beamWater: 1.72,
    beltMult: 0.9,
    ramArmorMult: 0.95,
    aftSalvoMult: 1.0,
    hasScout: false,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: true,
    hasCap: true,
    hasSupportAura: false,
    aaRange: 70,
    aaPower: 1.1,
    strikeReload: 11.0,
    strikeDmg: 18,
    turrets: [],
  },
  shinano: {
    team: 1,
    role: 'carrier',
    maxHp: 132,
    topSpeed: 6.7,
    turnMult: 0.82,
    mainRange: 275,
    minMainRange: 0,
    mainReload: 0,
    mainDmg: 0,
    aiEasyReload: 0,
    aiNormalReload: 0,
    aiEasyDmg: 0,
    aiNormalDmg: 0,
    secRange: 100,
    secReload: 2.0,
    secDmg: 5,
    aiEasySecDmg: 3,
    aiNormalSecDmg: 4,
    halfL: 15.74,
    halfB: 3.6,
    beamWater: 2.15,
    beltMult: 0.84,
    ramArmorMult: 0.85,
    aftSalvoMult: 1.0,
    hasScout: false,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: true,
    hasCap: true,
    hasSupportAura: true,
    aaRange: 78,
    aaPower: 1.4,
    strikeReload: 11.5,
    strikeDmg: 15,
    turrets: [],
  },
  fuso: {
    team: 1,
    role: 'battleship',
    maxHp: 102,
    topSpeed: 6.4,
    turnMult: 1.08,
    mainRange: 260,
    minMainRange: 40,
    mainReload: 3.15,
    mainDmg: 22,
    aiEasyReload: 5.7,
    aiNormalReload: 3.85,
    aiEasyDmg: 15,
    aiNormalDmg: 19,
    secRange: 105,
    secReload: 2.3,
    secDmg: 6,
    aiEasySecDmg: 4,
    aiNormalSecDmg: 5,
    halfL: 12.61,
    halfB: 3.1,
    beamWater: 1.92,
    beltMult: 0.96,
    ramArmorMult: 0.95,
    aftSalvoMult: 1.0,
    hasScout: true,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 72,
    aaPower: 1.35,
    strikeReload: 0,
    strikeDmg: 0,
    // Order: 1 (+8.65), 2 (+6.4), 3 (+0.6) fore; 4 (-3.0), 5 (-6.7), 6 (-8.95) aft.
    // Central turrets 3 & 4 are broadside-only so they never shoot through pagoda or funnel.
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 2.02, traverseRate: 0.96 },
      { fore: true, restYaw: 0, arcLimit: 2.02, traverseRate: 0.96 },
      {
        fore: true,
        restYaw: 0,
        minArc: 0.82,
        arcLimit: 2.32,
        traverseRate: 0.96,
      },
      {
        fore: false,
        restYaw: Math.PI,
        minArc: 0.82,
        arcLimit: 2.32,
        traverseRate: 0.96,
      },
      { fore: false, restYaw: Math.PI, arcLimit: 2.02, traverseRate: 0.96 },
      { fore: false, restYaw: Math.PI, arcLimit: 2.02, traverseRate: 0.96 },
    ],
  },
  montana: {
    team: 0,
    role: 'battleship',
    maxHp: 115,
    topSpeed: 6.9,
    turnMult: 0.83,
    mainRange: 295,
    minMainRange: 45,
    mainReload: 3.65,
    mainDmg: 26,
    aiEasyReload: 6.4,
    aiNormalReload: 4.5,
    aiEasyDmg: 16,
    aiNormalDmg: 21,
    secRange: 118,
    secReload: 2.3,
    secDmg: 6,
    aiEasySecDmg: 4,
    aiNormalSecDmg: 5,
    halfL: 16.0,
    halfB: 3.35,
    beamWater: 2.08,
    beltMult: 0.88,
    ramArmorMult: 0.88,
    aftSalvoMult: 1.0,
    hasScout: true,
    hasRadar: false,
    hasRecon: false,
    hasAirstrike: false,
    hasCap: false,
    hasSupportAura: false,
    aaRange: 82,
    aaPower: 1.85,
    strikeReload: 0,
    strikeDmg: 0,
    // Order: 1 & 2 fore (2 raised), 3 & 4 aft (3 raised) — 2 turrets each end, 4 broadside.
    turrets: [
      { fore: true, restYaw: 0, arcLimit: 1.98, traverseRate: 0.95 },
      { fore: true, restYaw: 0, arcLimit: 1.98, traverseRate: 0.95 },
      { fore: false, restYaw: Math.PI, arcLimit: 1.98, traverseRate: 0.95 },
      { fore: false, restYaw: Math.PI, arcLimit: 1.98, traverseRate: 0.95 },
    ],
  },
}

export const TURRET_SPECS: Record<ShipClass, readonly TurretSpec[]> = {
  iowa: SHIP_STATS.iowa.turrets,
  washington: SHIP_STATS.washington.turrets,
  bismarck: SHIP_STATS.bismarck.turrets,
  tiger: SHIP_STATS.tiger.turrets,
  asashio: SHIP_STATS.asashio.turrets,
  mizuho: SHIP_STATS.mizuho.turrets,
  wasp: SHIP_STATS.wasp.turrets,
  taiho: SHIP_STATS.taiho.turrets,
  shinano: SHIP_STATS.shinano.turrets,
  fuso: SHIP_STATS.fuso.turrets,
  montana: SHIP_STATS.montana.turrets,
}

export function weatherParams(weather: Weather) {
  if (weather === 'typhoon') {
    return {
      speedMult: 0.85,
      turnMult: 0.82,
      driftX: -0.78,
      driftZ: 0.34,
      spreadMult: 1.85,
    }
  }
  if (weather === 'storm') {
    return {
      speedMult: 0.93,
      turnMult: 0.92,
      driftX: -0.32,
      driftZ: 0.14,
      spreadMult: 1.45,
    }
  }
  if (weather === 'fog') {
    return {
      speedMult: 0.98,
      turnMult: 0.98,
      driftX: 0,
      driftZ: 0,
      spreadMult: 1.15,
    }
  }
  return {
    speedMult: 1.0,
    turnMult: 1.0,
    driftX: 0,
    driftZ: 0,
    spreadMult: 1.0,
  }
}
export type CrashEvent = {
  a: number
  b: number
  x: number
  z: number
  dmgA: number
  dmgB: number
  age: number
}

export type IslandDef = {
  x: number
  z: number
  rx: number
  rz: number
  h: number
  angle: number
  harbor?: boolean
}

// Single source of truth shared by 3D terrain, radar/chart SVG, collisions and AI.
export const DUEL_ISLANDS: readonly IslandDef[] = [
  { x: -108, z: -108, rx: 32, rz: 22, h: 29, angle: 0.45 },
  { x: 112, z: 105, rx: 36, rz: 25, h: 25, angle: -0.35, harbor: true },
]

export const HARBOR_ANCHOR = { x: 88, z: 83 }
export const HARBOR_ZONE = { x: 68, z: 64, r: 28 }
export const MAX_HARBOR_SUPPLY = 50

export const activeIslands = (mode: Mode): readonly IslandDef[] =>
  mode === 'duel' ? DUEL_ISLANDS : []

export const arenaLimit = (mode: Mode): number => (mode === 'duel' ? 228 : 210)

export function islandEval(isl: IslandDef, x: number, z: number) {
  const dx = x - isl.x,
    dz = z - isl.z
  const c = Math.cos(isl.angle),
    s = Math.sin(isl.angle)
  const u = (dx * c + dz * s) / isl.rx
  const v = (dz * c - dx * s) / isl.rz
  const r = Math.hypot(u, v)
  const theta = Math.atan2(v, u)
  const wobble =
    0.08 * Math.sin(theta * 3 + isl.angle * 5) +
    0.05 * Math.cos(theta * 5 - isl.angle * 3)
  const shoreRadius = 1 + wobble
  return { normDist: r / shoreRadius, r, shoreRadius, dx, dz }
}

export function duelIslandHeight(isl: IslandDef, x: number, z: number): number {
  const ev = islandEval(isl, x, z)
  if (ev.normDist > 1) return 0
  const ridge =
    0.84 +
    0.16 *
      Math.sin(x * 0.09 + z * 0.07) *
      Math.cos(x * 0.05 - z * 0.11)
  return Math.pow(Math.max(0, 1 - ev.normDist), 0.78) * isl.h * ridge
}

export function terrainHeight(mode: Mode, x: number, z: number): number {
  let maxH = 0
  for (const isl of activeIslands(mode)) {
    const h = duelIslandHeight(isl, x, z)
    if (h > maxH) maxH = h
  }
  return maxH
}

export function shellArcHeight(caliber: Caliber, duration: number): number {
  return caliber === 'secondary' ? 12 + 4 * duration : 44 + 9 * duration
}

export function shellHeightAt(
  caliber: Caliber,
  duration: number,
  u: number,
  startY = 2.2,
): number {
  return startY * (1 - u) + shellArcHeight(caliber, duration) * u * (1 - u)
}

export function isShotBlockedByTerrain(
  mode: Mode,
  sx: number,
  sz: number,
  tx: number,
  tz: number,
  caliber: Caliber,
  duration: number,
): boolean {
  if (mode !== 'duel') return false
  for (let i = 0; i < 32; i++) {
    const u = 0.05 + (i / 31) * 0.91
    const px = sx + (tx - sx) * u
    const pz = sz + (tz - sz) * u
    const py = shellHeightAt(caliber, duration, u)
    const gh = terrainHeight(mode, px, pz)
    if (gh > 0.35 && py <= gh) return true
  }
  return false
}

export function isLand(
  mode: Mode,
  x: number,
  z: number,
  margin = 0,
): boolean {
  for (const isl of activeIslands(mode)) {
    const ev = islandEval(isl, x, z)
    const pad = margin / Math.min(isl.rx, isl.rz)
    if (ev.r <= ev.shoreRadius + pad) return true
  }
  return false
}

export function islandContour(
  isl: IslandDef,
  steps = 36,
): [number, number][] {
  const pts: [number, number][] = []
  const c = Math.cos(isl.angle),
    s = Math.sin(isl.angle)
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2
    const rad =
      1 +
      0.08 * Math.sin(theta * 3 + isl.angle * 5) +
      0.05 * Math.cos(theta * 5 - isl.angle * 3)
    const lx = Math.cos(theta) * rad * isl.rx
    const lz = Math.sin(theta) * rad * isl.rz
    pts.push([isl.x + lx * c - lz * s, isl.z + lx * s + lz * c])
  }
  return pts
}

export function safeWaterPoint(
  mode: Mode,
  x: number,
  z: number,
  margin = 12,
): [number, number] {
  const lim = arenaLimit(mode)
  let px = clamp(x, lim),
    pz = clamp(z, lim)
  for (let iter = 0; iter < 3; iter++) {
    let pushed = false
    for (const isl of activeIslands(mode)) {
      const ev = islandEval(isl, px, pz)
      const pad = margin / Math.min(isl.rx, isl.rz)
      const need = ev.shoreRadius + pad
      if (ev.r <= need) {
        const len = Math.hypot(ev.dx, ev.dz)
        const dirX = len > 0.01 ? ev.dx / len : 1
        const dirZ = len > 0.01 ? ev.dz / len : 0
        const scale = (need - ev.r) * Math.max(isl.rx, isl.rz) + 1.5
        px = clamp(px + dirX * scale, lim)
        pz = clamp(pz + dirZ * scale, lim)
        pushed = true
      }
    }
    if (!pushed) break
  }
  return [px, pz]
}

export type Boat = {
  slot: number
  x: number
  z: number
  yaw: number
  yawRate: number
  speed: number
  goal: [number, number] | null
  reload: number
  secReload: number
  torpReload: number
  smokeReload: number
  radar: number
  radarCd: number
  recon: number
  reconCd: number
  cap: number
  capCd: number
  strikeKind: StrikeKind
  // Seconds since hp reached 0; drives the lifeboat rescue scene.
  sunkAge: number
  ramCd: number
  flight: number
  score: number
  ship: ShipClass
  team: 0 | 1
  ai: Difficulty | null
  hp: number
  maxHp: number
  supply: number
  repairAcc: number
  harbor: HarborState
  aiTimer: number
  turrets: number[]
  elev: number
  aim: AimTarget | null
  queued: QueuedShot | null
  cancelNote: CancelNote | null
}
export type Shot = {
  from: number
  team: 0 | 1
  x: number
  z: number
  tx: number
  tz: number
  ix: number
  iy: number
  iz: number
  age: number
  duration: number
  kind: number
  caliber: Caliber
  salvo: SalvoArc
  turrets: number[]
  resolved: boolean
  result: ShotResult
  zone: HitZone
  damage: number
}
export type Torpedo = {
  hitSlot?: number
  from: number
  team: 0 | 1
  x: number
  z: number
  vx: number
  vz: number
  age: number
  resolved: boolean
  hit: boolean
}
export type Smoke = {
  x: number
  z: number
  age: number
  radius: number
  from: number
  team: 0 | 1
}
export type ReconPlane = {
  id: number
  from: number
  team: 0 | 1
  x: number
  z: number
  // Radial heading assigned at launch; the flight path is derived from it.
  angle: number
  // Follows the launching ship while it lives, then stays where it was lost.
  originX: number
  originZ: number
  age: number
  duration: number
}
export type AirStrike = {
  id: number
  from: number
  team: 0 | 1
  kind: StrikeKind
  // Launch origin. Use airstrikePosition() for the live position.
  x: number
  z: number
  // Drop point; for a wing shot down it becomes the place where it fell.
  tx: number
  tz: number
  // Enemy slot, training buoy index, or -1 for a chart coordinate.
  targetSlot: number
  age: number
  duration: number
  planesLeft: number
  aaHp: number
  aaTick: number
  resolved: boolean
  result: 'flying' | 'hit' | 'miss' | 'shotdown'
  damage: number
  hitSlot: number
}
export type AaBurst = {
  x: number
  z: number
  y: number
  from: number
  team: 0 | 1
  hit: boolean
  age: number
}
export type World = {
  time: number
  mode: Mode
  difficulty: Difficulty
  weather: Weather
  outcome: Outcome
  winner: -1 | 0 | 1
  waiting: boolean
  hostSlot: number
  seed: number
  boats: Boat[]
  shots: Shot[]
  torpedoes: Torpedo[]
  smokes: Smoke[]
  crashes: CrashEvent[]
  reconPlanes: ReconPlane[]
  airstrikes: AirStrike[]
  aaBursts: AaBurst[]
  nextAirId: number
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
  weather: 'clear',
  outcome: 'playing',
  winner: -1,
  waiting: false,
  hostSlot: -1,
  seed: 1337,
  boats: [],
  shots: [],
  torpedoes: [],
  smokes: [],
  crashes: [],
  reconPlanes: [],
  airstrikes: [],
  aaBursts: [],
  nextAirId: 1,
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
  const ship: ShipClass = opts?.ship ?? 'iowa'
  const stat = SHIP_STATS[ship]
  const maxHp = opts?.maxHp ?? stat.maxHp
  return {
    slot,
    x: opts?.x ?? 0,
    z:
      opts?.z ??
      (slot === 0 ? 0 : (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 30),
    yaw: opts?.yaw ?? 0,
    yawRate: 0,
    speed: 0,
    goal: null,
    reload: 0,
    secReload: 0,
    torpReload: 0,
    smokeReload: 0,
    radar: 0,
    radarCd: 0,
    recon: 0,
    reconCd: 0,
    cap: 0,
    capCd: 0,
    strikeKind: 'torpedo',
    sunkAge: 0,
    ramCd: 0,
    flight: 0,
    score: 0,
    ship,
    team: opts?.team ?? 0,
    ai: opts?.ai ?? null,
    hp: opts?.hp ?? maxHp,
    maxHp,
    supply: MAX_HARBOR_SUPPLY,
    repairAcc: 0,
    harbor: 'none',
    aiTimer: 0,
    turrets: stat.turrets.map((t) => (t.minArc ? Math.PI * 0.5 : 0)),
    elev: TURRET_REST_ELEV,
    aim: null,
    queued: null,
    cancelNote: null,
  }
}
const DEFAULT_RIVAL: Record<ShipClass, ShipClass> = {
  iowa: 'bismarck',
  washington: 'bismarck',
  bismarck: 'iowa',
  tiger: 'asashio',
  asashio: 'tiger',
  mizuho: 'tiger',
  wasp: 'taiho',
  taiho: 'wasp',
  shinano: 'wasp',
  fuso: 'washington',
  montana: 'fuso',
}

export const duel = (
  difficulty: Difficulty = 'easy',
  playerShip: ShipClass = 'iowa',
  enemyShip: ShipClass = DEFAULT_RIVAL[playerShip],
): World => {
  const w = start('duel', difficulty)
  const pPos =
    difficulty === 'normal'
      ? { x: -155, z: 130, yaw: -0.68 }
      : { x: -65, z: 45, yaw: -0.65 }
  const ePos =
    difficulty === 'normal'
      ? { x: 155, z: -130, yaw: Math.PI - 0.68 }
      : { x: 60, z: -80, yaw: Math.PI - 0.65 }
  w.boats.push(
    spawn(0, {
      ship: playerShip,
      team: 0,
      ai: null,
      ...pPos,
    }),
    spawn(1, {
      ship: enemyShip,
      team: 1,
      ai: difficulty,
      ...ePos,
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

export function pvpFormation(
  team: 0 | 1,
  indexInTeam: number,
  difficulty: Difficulty,
): { x: number; z: number; yaw: number } {
  const yaw = team === 0 ? -0.68 : Math.PI - 0.68
  const baseX =
    team === 0
      ? difficulty === 'normal'
        ? -155
        : -65
      : difficulty === 'normal'
        ? 155
        : 60
  const baseZ =
    team === 0
      ? difficulty === 'normal'
        ? 130
        : 45
      : difficulty === 'normal'
        ? -130
        : -80
  const offsets = [0, 42, -42, 84, -84]
  const offset = offsets[Math.max(0, Math.min(offsets.length - 1, indexInTeam))]
  const rawX = baseX - Math.sin(yaw) * offset
  const rawZ = baseZ + Math.cos(yaw) * offset
  const [x, z] = safeWaterPoint('duel', rawX, rawZ, 20)
  return { x, z, yaw }
}

// Compressed game scale. A hull length is 32 scene units; 10 units ≈ 1 km.
export const FULL_SPEED = 8
export const MIN_MAIN_RANGE = 45
export const SECONDARY_RANGE = 115
const THRUST = 1.85
const BRAKE = 2.65
const HELM_RESPONSE = 0.48
const ARRIVAL = 0.85

export const shipTopSpeed = (ship: ShipClass): number =>
  SHIP_STATS[ship].topSpeed

export const mainRange = (ship: ShipClass): number =>
  SHIP_STATS[ship].mainRange

export const minMainRange = (ship: ShipClass): number =>
  SHIP_STATS[ship].minMainRange

export const secondaryRange = (ship: ShipClass): number =>
  SHIP_STATS[ship].secRange

export function firingArc(shooter: Boat, tx: number, tz: number): SalvoArc {
  const delta = Math.atan2(tz - shooter.z, tx - shooter.x) - shooter.yaw
  const rel = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)))
  if (rel < 0.55) return 'fore'
  if (rel > Math.PI - 0.55) return 'aft'
  return 'broadside'
}

export function shellDuration(w: World, shooter: Boat, dist: number) {
  if (w.mode === 'training') return 1.8
  if (shooter.ai === null) {
    return Math.min(4.3, Math.max(2.1, 2.1 + dist / 150))
  }
  return shooter.ai === 'easy'
    ? Math.min(4.4, Math.max(3.4, 3.3 + dist / 180))
    : Math.min(4.4, Math.max(2.7, 2.7 + dist / 155))
}

function resolveHullCollision(b: Boat, mode: Mode) {
  const islands = activeIslands(mode)
  if (!islands.length) return
  const stat = SHIP_STATS[b.ship]
  const cs = Math.cos(b.yaw),
    sn = Math.sin(b.yaw)
  const lim = arenaLimit(mode)
  const probeOff = stat.halfL * 0.84
  const hullPad = stat.halfL * 0.355
  let collided = false
  for (const offset of [-probeOff, 0, probeOff]) {
    const hx = b.x + cs * offset
    const hz = b.z + sn * offset
    for (const isl of islands) {
      const ev = islandEval(isl, hx, hz)
      const pad = hullPad / Math.min(isl.rx, isl.rz)
      const need = ev.shoreRadius + pad
      if (ev.r < need) {
        const cx = b.x - isl.x,
          cz = b.z - isl.z
        const len = Math.hypot(cx, cz)
        const dirX = len > 0.01 ? cx / len : 1
        const dirZ = len > 0.01 ? cz / len : 0
        const push = (need - ev.r) * Math.max(isl.rx, isl.rz) + 0.8
        b.x = clamp(b.x + dirX * push, lim)
        b.z = clamp(b.z + dirZ * push, lim)
        collided = true
      }
    }
  }
  if (collided) {
    b.speed *= 0.65
    if (b.goal && isLand(mode, b.goal[0], b.goal[1], Math.max(6, stat.halfL * 0.65)))
      b.goal = null
  }
}

function obbOverlap(a: Boat, b: Boat): { depth: number; nx: number; nz: number } | null {
  const ca = Math.cos(a.yaw),
    sa = Math.sin(a.yaw)
  const cb = Math.cos(b.yaw),
    sb = Math.sin(b.yaw)
  const saStat = SHIP_STATS[a.ship],
    sbStat = SHIP_STATS[b.ship]
  const haL = saStat.halfL,
    haB = saStat.halfB
  const hbL = sbStat.halfL,
    hbB = sbStat.halfB
  const dx = a.x - b.x,
    dz = a.z - b.z
  const axes: [number, number][] = [
    [ca, sa],
    [-sa, ca],
    [cb, sb],
    [-sb, cb],
  ]
  let minOverlap = Infinity
  let bestNx = 1,
    bestNz = 0
  for (const [ax, az] of axes) {
    const rA =
      haL * Math.abs(ca * ax + sa * az) + haB * Math.abs(-sa * ax + ca * az)
    const rB =
      hbL * Math.abs(cb * ax + sb * az) + hbB * Math.abs(-sb * ax + cb * az)
    const dist = Math.abs(dx * ax + dz * az)
    const overlap = rA + rB - dist
    if (overlap <= 0) return null
    if (overlap < minOverlap) {
      minOverlap = overlap
      const sign = dx * ax + dz * az < 0 ? -1 : 1
      bestNx = ax * sign
      bestNz = az * sign
    }
  }
  return { depth: minOverlap, nx: bestNx, nz: bestNz }
}

function resolveShipCollisions(w: World) {
  const lim = arenaLimit(w.mode)
  const n = w.boats.length
  for (let i = 0; i < n; i++) {
    const a = w.boats[i]
    if (a.hp <= 0) continue
    for (let j = i + 1; j < n; j++) {
      const b = w.boats[j]
      if (b.hp <= 0) continue
      const broad = SHIP_STATS[a.ship].halfL + SHIP_STATS[b.ship].halfL + 4
      if (Math.hypot(a.x - b.x, a.z - b.z) > broad) continue
      const hit = obbOverlap(a, b)
      if (!hit) continue

      const push = hit.depth * 0.52 + 0.2
      a.x = clamp(a.x + hit.nx * push, lim)
      a.z = clamp(a.z + hit.nz * push, lim)
      b.x = clamp(b.x - hit.nx * push, lim)
      b.z = clamp(b.z - hit.nz * push, lim)
      resolveHullCollision(a, w.mode)
      resolveHullCollision(b, w.mode)

      if (w.mode === 'training' || a.team === b.team) {
        a.speed *= 0.85
        b.speed *= 0.85
        continue
      }

      const relSpeed = Math.hypot(
        a.speed * Math.cos(a.yaw) - b.speed * Math.cos(b.yaw),
        a.speed * Math.sin(a.yaw) - b.speed * Math.sin(b.yaw),
      )
      a.speed *= 0.45
      b.speed *= 0.45
      if (a.ramCd <= 0 && b.ramCd <= 0) {
        const abx = b.x - a.x,
          abz = b.z - a.z
        const abLen = Math.hypot(abx, abz) || 1
        const dirABx = abx / abLen,
          dirABz = abz / abLen
        const aBow = Math.cos(a.yaw) * dirABx + Math.sin(a.yaw) * dirABz
        const bBow = -(Math.cos(b.yaw) * dirABx + Math.sin(b.yaw) * dirABz)
        let multA = 1,
          multB = 1
        if (aBow > 0.65 && Math.abs(bBow) < 0.45) {
          multA = 0.85
          multB = 1.15
        } else if (bBow > 0.65 && Math.abs(aBow) < 0.45) {
          multA = 1.15
          multB = 0.85
        }
        const base = Math.max(8, Math.min(26, Math.round(7 + relSpeed * 1.45)))
        const dmgA = Math.max(
          4,
          Math.round(base * multA * SHIP_STATS[a.ship].ramArmorMult),
        )
        const dmgB = Math.max(
          4,
          Math.round(base * multB * SHIP_STATS[b.ship].ramArmorMult),
        )
        a.hp = Math.max(0, a.hp - dmgA)
        b.hp = Math.max(0, b.hp - dmgB)
        a.ramCd = 1.6
        b.ramCd = 1.6
        w.crashes.push({
          a: a.slot,
          b: b.slot,
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          dmgA,
          dmgB,
          age: 0,
        })
      }
    }
  }
}

function nearestEnemy(w: World, b: Boat): Boat | undefined {
  let best: Boat | undefined
  let bestDist = Infinity
  for (const o of w.boats) {
    if (o.team === b.team || o.hp <= 0) continue
    const d = Math.hypot(o.x - b.x, o.z - b.z)
    if (d < bestDist) {
      bestDist = d
      best = o
    }
  }
  return best
}

// The boat whose radar currently guides b's guns: itself, or the nearest escort.
export function radarShareSource(w: World, b: Boat): Boat | null {
  if (b.hp <= 0) return null
  if (b.radar > 0) return b
  let best: Boat | null = null
  let bestDist = Infinity
  for (const o of w.boats) {
    if (o === b || o.team !== b.team || o.hp <= 0 || o.radar <= 0) continue
    const d = Math.hypot(o.x - b.x, o.z - b.z)
    if (d <= ESCORT_RADAR_RADIUS && d < bestDist) {
      bestDist = d
      best = o
    }
  }
  return best
}

export function hasRadarLock(w: World, b: Boat): boolean {
  return radarShareSource(w, b) !== null
}

// The support deck serving b: itself, or the nearest living allied one.
export function supportAuraSource(w: World, b: Boat): Boat | null {
  if (b.hp <= 0) return null
  if (SHIP_STATS[b.ship].hasSupportAura) return b
  let best: Boat | null = null
  let bestDist = Infinity
  for (const o of w.boats) {
    if (o === b || o.team !== b.team || o.hp <= 0) continue
    if (!SHIP_STATS[o.ship].hasSupportAura) continue
    const d = Math.hypot(o.x - b.x, o.z - b.z)
    if (d <= SUPPORT_DECK_RADIUS && d < bestDist) {
      bestDist = d
      best = o
    }
  }
  return best
}

export function isReconSpotted(
  w: World,
  team: 0 | 1,
  x: number,
  z: number,
): boolean {
  return w.reconPlanes.some(
    (p) =>
      p.team === team &&
      p.age < p.duration &&
      Math.hypot(p.x - x, p.z - z) <= RECON_RADIUS,
  )
}

export function hasReconBonus(
  w: World,
  shooter: Boat,
  tx: number,
  tz: number,
): boolean {
  return isReconSpotted(w, shooter.team, tx, tz)
}

// Live position of a wing between its carrier (x, z) and its drop point.
export function airstrikePosition(a: AirStrike): {
  x: number
  y: number
  z: number
} {
  const u =
    a.duration > 0 ? Math.max(0, Math.min(1, a.age / a.duration)) : 1
  const climb = Math.min(1, u / 0.12)
  const drop =
    a.kind === 'dive'
      ? Math.max(0, (u - 0.8) / 0.2)
      : Math.min(1, Math.max(0, (u - 0.6) / 0.3))
  const cruise = a.kind === 'dive' ? 30 : 20
  const low = a.kind === 'dive' ? 7 : 4
  return {
    x: a.x + (a.tx - a.x) * u,
    y: 3 + (cruise - 3) * climb + (low - cruise) * drop,
    z: a.z + (a.tz - a.z) * u,
  }
}

function navigate(
  b: Boat,
  dt: number,
  mode: Mode,
  weather: Weather,
  time: number,
) {
  const wp = weatherParams(weather)
  const stat = SHIP_STATS[b.ship]
  const topSpeed = stat.topSpeed * wp.speedMult
  const lim = arenaLimit(mode)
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

      const speedRatio = topSpeed > 0 ? b.speed / topSpeed : 0
      const limit =
        (0.235 + 0.19 * Math.min(1, b.speed / 3)) *
        (1 - 0.2 * speedRatio ** 2) *
        stat.turnMult *
        wp.turnMult
      requestedTurn = clamp(error * 1.1, limit)

      // Ease off in hard turns and start braking before reaching the mark.
      const bend = Math.min(1, Math.abs(error) / 1.45)
      const approach = Math.sqrt(2 * BRAKE * Math.max(0, distance - 0.45))
      const turnSpeed =
        (distance * limit) /
        Math.max(0.01, 2.9 * Math.sin(Math.min(Math.PI / 2, Math.abs(error))))
      requestedSpeed = Math.min(
        topSpeed * (1 - 0.35 * bend),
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
  let nx = b.x + travel * Math.cos(b.yaw + turn / 2)
  let nz = b.z + travel * Math.sin(b.yaw + turn / 2)
  if (wp.driftX !== 0 || wp.driftZ !== 0) {
    const shelter =
      b.harbor === 'repair' || b.harbor === 'resupply' ? 0.2 : 1.0
    const surge = 0.72 + 0.48 * Math.sin(time * 0.95 + b.slot * 1.7)
    nx += wp.driftX * surge * shelter * dt
    nz += wp.driftZ * surge * shelter * dt
  }
  b.x = clamp(nx, lim)
  b.z = clamp(nz, lim)
  b.yaw += turn
  resolveHullCollision(b, mode)
}

function routeClear(
  mode: Mode,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  margin = 16,
): IslandDef | null {
  for (let i = 1; i <= 5; i++) {
    const u = i / 5
    const sx = x1 + (x2 - x1) * u
    const sz = z1 + (z2 - z1) * u
    for (const isl of activeIslands(mode)) {
      const ev = islandEval(isl, sx, sz)
      const pad = margin / Math.min(isl.rx, isl.rz)
      if (ev.r <= ev.shoreRadius + pad) return isl
    }
  }
  return null
}

function steerAround(
  mode: Mode,
  b: Boat,
  gx: number,
  gz: number,
): [number, number] {
  const safeLim = arenaLimit(mode) - 26
  const [tx, tz] = safeWaterPoint(
    mode,
    clamp(gx, safeLim),
    clamp(gz, safeLim),
    18,
  )
  const blocker = routeClear(mode, b.x, b.z, tx, tz, 16)
  if (!blocker) return [tx, tz]
  const dx = tx - b.x,
    dz = tz - b.z
  const len = Math.hypot(dx, dz) || 1
  const px = -dz / len,
    pz = dx / len
  const clearance = Math.max(blocker.rx, blocker.rz) + 32
  const c1 = safeWaterPoint(
    mode,
    clamp(blocker.x + px * clearance, safeLim),
    clamp(blocker.z + pz * clearance, safeLim),
    18,
  )
  const c2 = safeWaterPoint(
    mode,
    clamp(blocker.x - px * clearance, safeLim),
    clamp(blocker.z - pz * clearance, safeLim),
    18,
  )
  return Math.hypot(c1[0], c1[1]) <= Math.hypot(c2[0], c2[1]) ? c1 : c2
}

function stepAi(w: World, b: Boat, dt: number) {
  if (!b.ai || b.hp <= 0) return
  const foe = nearestEnemy(w, b)
  if (!foe) return
  b.aiTimer = Math.max(0, b.aiTimer - dt)
  const distToFoe = Math.hypot(foe.x - b.x, foe.z - b.z)
  const safeLim = arenaLimit(w.mode) - 26
  const carrier = isCarrierClass(b.ship)

  let dodging = false
  if (b.ai === 'normal') {
    const incoming = w.shots.find(
      (s) =>
        s.team !== b.team &&
        s.caliber === 'main' &&
        !s.resolved &&
        s.duration - s.age > 0.6 &&
        Math.hypot(s.tx - b.x, s.tz - b.z) < 28,
    )
    if (incoming) {
      dodging = true
      const alreadyDodging =
        b.goal &&
        Math.hypot(b.goal[0] - incoming.tx, b.goal[1] - incoming.tz) >= 38
      if (!alreadyDodging || Math.abs(b.x) > safeLim || Math.abs(b.z) > safeLim) {
        const dx = incoming.tx - incoming.x,
          dz = incoming.tz - incoming.z
        const len = Math.hypot(dx, dz) || 1
        const px = -dz / len,
          pz = dx / len
        const g1 = steerAround(w.mode, b, b.x + px * 75, b.z + pz * 75)
        const g2 = steerAround(w.mode, b, b.x - px * 75, b.z - pz * 75)
        b.goal = Math.hypot(g1[0], g1[1]) <= Math.hypot(g2[0], g2[1]) ? g1 : g2
        b.aiTimer = 1.6
      }
    }
  }

  if (
    !dodging &&
    (b.aiTimer <= 0 ||
      !b.goal ||
      Math.abs(b.x) > safeLim ||
      Math.abs(b.z) > safeLim)
  ) {
    b.aiTimer = b.ai === 'easy' ? 2.8 : 1.7
    if (b.ai === 'normal' && distToFoe > mainRange(b.ship) - 15) {
      b.goal = steerAround(w.mode, b, foe.x, foe.z)
    } else {
      const vx = b.x - foe.x,
        vz = b.z - foe.z
      const angle = distToFoe > 1 ? Math.atan2(vz, vx) : b.yaw
      const nextAngle = angle + (b.ai === 'easy' ? 0.55 : 0.65)
      const desiredRadius = carrier
        ? STRIKE_AI_ORBIT
        : b.ai === 'easy'
          ? Math.min(125, mainRange(b.ship) * 0.65)
          : Math.min(205, mainRange(b.ship) * 0.75)
      const radius =
        distToFoe < 80 ? Math.max(desiredRadius, distToFoe + 50) : desiredRadius
      const orbit = (heading: number) =>
        steerAround(
          w.mode,
          b,
          foe.x + Math.cos(heading) * radius,
          foe.z + Math.sin(heading) * radius,
        )
      b.goal = orbit(nextAngle)
      if (carrier) {
        // Turn back rather than be squeezed between the foe and the sea's edge.
        const other = orbit(2 * angle - nextAngle)
        const gap = (g: [number, number]) =>
          Math.hypot(g[0] - foe.x, g[1] - foe.z)
        if (gap(other) > gap(b.goal) + 1) b.goal = other
      }
    }
  }

  const grace = b.ai === 'easy' ? 2.0 : 1.2
  const inRange =
    (w.difficulty === 'easy' && !carrier) ||
    (distToFoe <= mainRange(b.ship) && distToFoe >= minMainRange(b.ship))
  // Planes fly over the islands that stop shells.
  const blocked =
    b.ai === 'normal' &&
    !carrier &&
    isShotBlockedByTerrain(
      w.mode,
      b.x,
      b.z,
      foe.x,
      foe.z,
      'main',
      shellDuration(w, b, distToFoe),
    )
  if (blocked && !dodging) {
    const dx = foe.x - b.x,
      dz = foe.z - b.z
    const len = Math.hypot(dx, dz) || 1
    const px = -dz / len,
      pz = dx / len
    b.goal = steerAround(w.mode, b, b.x + px * 85, b.z + pz * 85)
  }
  // Switch the radar on before firing so this salvo already benefits.
  if (
    b.ai === 'normal' &&
    SHIP_STATS[b.ship].hasRadar &&
    b.radar <= 0 &&
    b.radarCd <= 0 &&
    w.boats.some(
      (o) =>
        o.team !== b.team &&
        o.hp > 0 &&
        Math.hypot(o.x - b.x, o.z - b.z) <= RADAR_RANGE &&
        (w.weather !== 'clear' || smokeBetween(w, b.x, b.z, o.x, o.z)),
    )
  ) {
    command(w, b, 'radar')
  }
  if (
    b.ai === 'normal' &&
    SHIP_STATS[b.ship].hasRecon &&
    b.recon <= 0 &&
    b.reconCd <= 0 &&
    (w.weather !== 'clear' ||
      w.smokes.length > 0 ||
      distToFoe > RECON_AI_RANGE)
  ) {
    command(w, b, 'recon')
  }
  // Fighters only reach CAP_RADIUS, so scramble for wings that will cross it.
  if (
    b.ai === 'normal' &&
    SHIP_STATS[b.ship].hasCap &&
    b.cap <= 0 &&
    b.capCd <= 0 &&
    w.airstrikes.some((a) => {
      if (a.resolved || a.team === b.team) return false
      const p = airstrikePosition(a)
      return (
        pointToSegmentDistSq(b.x, b.z, p.x, p.z, a.tx, a.tz) <=
        CAP_RADIUS * CAP_RADIUS
      )
    })
  ) {
    command(w, b, 'cap')
  }
  if (w.time >= grace && b.reload <= 0 && inRange && !blocked) {
    command(w, b, 'fire', foe.slot)
  }
  if (
    b.ship === 'asashio' &&
    b.ai === 'normal' &&
    w.difficulty === 'normal'
  ) {
    if (
      b.smokeReload <= 0 &&
      w.time >= 2.0 &&
      !smokeBetween(w, b.x, b.z, foe.x, foe.z)
    ) {
      const damaged =
        b.hp <= b.maxHp * 0.72 && distToFoe <= mainRange(foe.ship) + 10
      const pressured = distToFoe < 95 && b.hp < b.maxHp
      if (dodging || damaged || pressured) {
        command(w, b, 'smoke')
      }
    }
    if (
      b.torpReload <= 0 &&
      w.time >= 4.0 &&
      distToFoe >= 85 &&
      distToFoe <= TORP_RANGE - 15 &&
      segmentIslandHit(w.mode, b.x, b.z, foe.x - b.x, foe.z - b.z) === null &&
      nextRand(w) < dt * 0.45
    ) {
      command(w, b, 'torpedo', foe.slot)
    }
  }
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1
  const dz = z2 - z1
  const lenSq = dx * dx + dz * dz
  if (lenSq <= 1e-12) {
    const ex = px - x1
    const ez = pz - z1
    return ex * ex + ez * ez
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq),
  )
  const cx = x1 + dx * t
  const cz = z1 + dz * t
  const ex = px - cx
  const ez = pz - cz
  return ex * ex + ez * ez
}

function smokeCoverCount(
  w: World,
  x: number,
  z: number,
  tx: number,
  tz: number,
): number {
  let count = 0
  for (const sm of w.smokes) {
    if (sm.age >= SMOKE_DURATION - 1e-9 || sm.radius <= 0) continue
    if (
      pointToSegmentDistSq(sm.x, sm.z, x, z, tx, tz) <=
      sm.radius * sm.radius
    ) {
      count++
    }
  }
  return count
}

export function smokeBetween(
  w: World,
  x: number,
  z: number,
  tx: number,
  tz: number,
): boolean {
  return smokeCoverCount(w, x, z, tx, tz) > 0
}

// Share of a spread penalty left after radar and recon. The better one counts
// and they never stack.
function spreadKeep(
  w: World,
  b: Boat,
  tx: number,
  tz: number,
  radarKeep: number,
  reconKeep: number,
): number {
  return Math.min(
    hasRadarLock(w, b) ? radarKeep : 1,
    hasReconBonus(w, b, tx, tz) ? reconKeep : 1,
  )
}

// Radar and recon only shrink these spreads and never zero a penalty, so every
// shot draws the same number of random values with or without them.
function smokeGunSpread(
  w: World,
  b: Boat,
  tx: number,
  tz: number,
  caliber: Caliber,
): number {
  const count = smokeCoverCount(w, b.x, b.z, tx, tz)
  if (count <= 0) return 0
  const spread =
    caliber === 'secondary'
      ? Math.min(9.5, 6.0 + (count - 1) * 2.5)
      : Math.min(9.0, 5.5 + (count - 1) * 2.5)
  return spread * spreadKeep(w, b, tx, tz, RADAR_SMOKE_KEEP, RECON_SMOKE_KEEP)
}

function weatherKeep(w: World, b: Boat, tx: number, tz: number): number {
  return spreadKeep(w, b, tx, tz, RADAR_WEATHER_KEEP, RECON_WEATHER_KEEP)
}

function weatherSpreadMult(
  w: World,
  b: Boat,
  tx: number,
  tz: number,
): number {
  const { spreadMult } = weatherParams(w.weather)
  const keep = weatherKeep(w, b, tx, tz)
  return keep < 1 ? 1 + (spreadMult - 1) * keep : spreadMult
}

function torpedoAngles(w: World, b: Boat, target: unknown): number[] {
  if (
    w.outcome !== 'playing' ||
    w.win ||
    w.waiting ||
    b.hp <= 0 ||
    b.ship !== 'asashio' ||
    !w.boats.includes(b)
  ) {
    return []
  }
  if (typeof target !== 'number' || !Number.isInteger(target)) return []
  let base: number
  if (w.mode === 'training') {
    const t = w.targets[target]
    if (!t || t.hp <= 0) return []
    const dist = Math.hypot(t.x - b.x, t.z - b.z)
    if (dist <= 1e-6 || dist > TORP_RANGE) return []
    base = Math.atan2(t.z - b.z, t.x - b.x)
  } else {
    const foe = w.boats.find(
      (o) => o.slot === target && o.team !== b.team && o.hp > 0,
    )
    if (!foe) return []
    const dist = Math.hypot(foe.x - b.x, foe.z - b.z)
    if (dist <= 1e-6 || dist > TORP_RANGE) return []
    const leadT = Math.min(3.0, (dist / TORP_SPEED) * 0.5)
    const aimX = foe.x + Math.cos(foe.yaw) * foe.speed * leadT
    const aimZ = foe.z + Math.sin(foe.yaw) * foe.speed * leadT
    const dx = aimX - b.x
    const dz = aimZ - b.z
    base =
      Math.hypot(dx, dz) > 1e-6
        ? Math.atan2(dz, dx)
        : Math.atan2(foe.z - b.z, foe.x - b.x)
  }
  return [base - TORP_SPREAD, base, base + TORP_SPREAD]
}

export function torpedoFan(
  w: World,
  b: Boat,
  target: number,
): [number, number][] {
  const angles = torpedoAngles(w, b, target)
  return angles.map((a) => [
    b.x + Math.cos(a) * TORP_RANGE,
    b.z + Math.sin(a) * TORP_RANGE,
  ])
}

function segmentAabbHit(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  hx: number,
  hz: number,
): number | null {
  let tmin = 0
  let tmax = 1
  if (Math.abs(dx) < 1e-9) {
    if (x0 < -hx || x0 > hx) return null
  } else {
    const inv = 1 / dx
    let t1 = (-hx - x0) * inv
    let t2 = (hx - x0) * inv
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
    if (tmin > tmax) return null
  }
  if (Math.abs(dz) < 1e-9) {
    if (z0 < -hz || z0 > hz) return null
  } else {
    const inv = 1 / dz
    let t1 = (-hz - z0) * inv
    let t2 = (hz - z0) * inv
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
    if (tmin > tmax) return null
  }
  return tmin >= 0 && tmin <= 1 ? tmin : null
}

function segmentCircleHit(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  r: number,
): number | null {
  const fx = x0 - cx
  const fz = z0 - cz
  if (fx * fx + fz * fz <= r * r) return 0
  const a = dx * dx + dz * dz
  if (a < 1e-12) return null
  const b = 2 * (fx * dx + fz * dz)
  const c = fx * fx + fz * fz - r * r
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const t1 = (-b - Math.sqrt(disc)) / (2 * a)
  return t1 >= 0 && t1 <= 1 ? t1 : null
}

function segmentArenaExit(
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  lim: number,
): number | null {
  if (Math.abs(x0) > lim || Math.abs(z0) > lim) return 0
  let best: number | null = null
  if (x0 + dx > lim && dx > 1e-9) {
    const u = (lim - x0) / dx
    if (u >= 0 && u <= 1 && (best === null || u < best)) best = u
  } else if (x0 + dx < -lim && dx < -1e-9) {
    const u = (-lim - x0) / dx
    if (u >= 0 && u <= 1 && (best === null || u < best)) best = u
  }
  if (z0 + dz > lim && dz > 1e-9) {
    const u = (lim - z0) / dz
    if (u >= 0 && u <= 1 && (best === null || u < best)) best = u
  } else if (z0 + dz < -lim && dz < -1e-9) {
    const u = (-lim - z0) / dz
    if (u >= 0 && u <= 1 && (best === null || u < best)) best = u
  }
  return best
}

function segmentIslandHit(
  mode: Mode,
  x0: number,
  z0: number,
  dx: number,
  dz: number,
): number | null {
  if (!activeIslands(mode).length) return null
  if (isLand(mode, x0, z0, 0)) return 0
  const segLen = Math.hypot(dx, dz)
  if (segLen < 1e-9) return null
  const samples = Math.max(4, Math.ceil(segLen / 0.5))
  for (let k = 1; k <= samples; k++) {
    const u = k / samples
    if (isLand(mode, x0 + dx * u, z0 + dz * u, 0)) {
      let lo = (k - 1) / samples
      let hi = u
      for (let iter = 0; iter < 5; iter++) {
        const mid = (lo + hi) * 0.5
        if (isLand(mode, x0 + dx * mid, z0 + dz * mid, 0)) hi = mid
        else lo = mid
      }
      return hi
    }
  }
  return null
}

function stepSmokes(w: World, dt: number) {
  const lim = arenaLimit(w.mode)
  const wp = weatherParams(w.weather)
  const driftX = -0.55 + wp.driftX * 2.2
  const driftZ = 0.24 + wp.driftZ * 2.2
  const grow = 1 + (wp.spreadMult - 1) * 0.35
  for (const sm of w.smokes) {
    sm.age += dt
    sm.x = clamp(sm.x + driftX * dt, lim)
    sm.z = clamp(sm.z + driftZ * dt, lim)
    const frac = Math.min(1, sm.age / SMOKE_DURATION)
    sm.radius =
      SMOKE_START_RADIUS +
      (SMOKE_END_RADIUS - SMOKE_START_RADIUS) * frac * grow
  }
  w.smokes = w.smokes.filter((sm) => sm.age < SMOKE_DURATION - 1e-9)
}

function stepTorpedoes(w: World, dt: number) {
  const lim = arenaLimit(w.mode)
  for (const t of w.torpedoes) {
    if (t.resolved) {
      t.age += dt
      continue
    }
    const rem = Math.max(0, TORP_MAX_AGE - t.age)
    const moveDt = Math.min(dt, rem)
    const x0 = t.x
    const z0 = t.z
    const dx = t.vx * moveDt
    const dz = t.vz * moveDt

    let bestU = Infinity
    let hitKind: 'none' | 'arena' | 'island' | 'buoy' | 'ship' = 'none'
    let hitBuoy = -1
    let hitShip: Boat | null = null

    const arenaU = segmentArenaExit(x0, z0, dx, dz, lim)
    if (arenaU !== null && arenaU < bestU) {
      bestU = arenaU
      hitKind = 'arena'
    }

    const islandU = segmentIslandHit(w.mode, x0, z0, dx, dz)
    if (islandU !== null && islandU < bestU) {
      bestU = islandU
      hitKind = 'island'
    }

    if (w.mode === 'training') {
      for (let i = 0; i < w.targets.length; i++) {
        const buoy = w.targets[i]
        if (!buoy || buoy.hp <= 0) continue
        const u = segmentCircleHit(
          x0,
          z0,
          dx,
          dz,
          buoy.x,
          buoy.z,
          TORP_BUOY_RADIUS,
        )
        if (u !== null && u < bestU) {
          bestU = u
          hitKind = 'buoy'
          hitBuoy = i
        }
      }
    } else {
      for (const o of w.boats) {
        if (o.team === t.team || o.hp <= 0) continue
        const stat = SHIP_STATS[o.ship]
        const c = Math.cos(o.yaw)
        const sn = Math.sin(o.yaw)
        const rx = x0 - o.x
        const rz = z0 - o.z
        const lx0 = rx * c + rz * sn
        const lz0 = -rx * sn + rz * c
        const ldx = dx * c + dz * sn
        const ldz = -dx * sn + dz * c
        const u = segmentAabbHit(
          lx0,
          lz0,
          ldx,
          ldz,
          stat.halfL + TORP_HULL_PAD,
          stat.halfB + TORP_HULL_PAD,
        )
        if (u !== null && u < bestU) {
          bestU = u
          hitKind = 'ship'
          hitShip = o
        }
      }
    }

    if (hitKind !== 'none') {
      t.x = clamp(x0 + dx * bestU, lim)
      t.z = clamp(z0 + dz * bestU, lim)
      t.resolved = true
      t.age = 0
      const shooter = w.boats.find((b) => b.slot === t.from)
      if (hitKind === 'buoy' && hitBuoy >= 0) {
        t.hit = true
        const buoy = w.targets[hitBuoy]
        if (buoy && buoy.hp > 0) {
          buoy.hp--
          if (shooter) shooter.score++
        }
      } else if (hitKind === 'ship' && hitShip && hitShip.hp > 0) {
        t.hit = true
        t.hitSlot = hitShip.slot
        const isAi = shooter !== undefined && shooter.ai !== null
        const dmg = isAi ? TORP_AI_DMG : TORP_DMG
        hitShip.hp = Math.max(0, hitShip.hp - dmg)
        if (hitShip.hp <= 0) hitShip.queued = null
        if (shooter) shooter.score++
      } else {
        t.hit = false
      }
      continue
    }

    t.x = x0 + dx
    t.z = z0 + dz
    t.age += dt
    if (t.age >= TORP_MAX_AGE - 1e-9) {
      t.resolved = true
      t.hit = false
      t.age = 0
    }
  }
  w.torpedoes = w.torpedoes.filter(
    (t) => !t.resolved || t.age < TORP_RESOLVED_TTL - 1e-9,
  )
}

function stepReconPlanes(w: World, dt: number) {
  for (const p of w.reconPlanes) {
    p.age += dt
    const ship = w.boats.find(
      (b) => b.slot === p.from && b.team === p.team && b.hp > 0,
    )
    if (ship) {
      p.originX = ship.x
      p.originZ = ship.z
    }
    const u = Math.min(1, p.age / p.duration)
    // Fly out, sweep an arc at the edge, then come home.
    const arc = Math.max(0, Math.min(1, (u - 0.45) / 0.3))
    const r =
      u < 0.45
        ? (RECON_CRUISE * u) / 0.45
        : u > 0.75
          ? (RECON_CRUISE * (1 - u)) / 0.25
          : RECON_CRUISE
    const heading = p.angle + RECON_ARC * arc
    p.x = p.originX + Math.cos(heading) * r
    p.z = p.originZ + Math.sin(heading) * r
  }
  w.reconPlanes = w.reconPlanes.filter((p) => p.age < p.duration - 1e-9)
}

function interceptAirstrike(w: World, a: AirStrike) {
  const p = airstrikePosition(a)
  let power = 0
  for (const o of w.boats) {
    if (o.team === a.team || o.hp <= 0) continue
    const stat = SHIP_STATS[o.ship]
    const d = Math.hypot(o.x - p.x, o.z - p.z)
    const guns = d <= stat.aaRange
    const fighters = o.cap > 0 && d <= CAP_RADIUS
    if (!guns && !fighters) continue
    if (guns) power += stat.aaPower
    if (fighters) power += stat.aaPower * CAP_AA_MULT
    // Scatter from the event itself, leaving the gunnery random stream alone.
    const jitter = a.id * 2.4 + o.slot * 1.7 + a.age * 5
    w.aaBursts.push({
      x: p.x + Math.cos(jitter) * 3,
      z: p.z + Math.sin(jitter) * 3,
      y: p.y + Math.sin(jitter * 1.3) * 2,
      from: o.slot,
      team: o.team,
      hit: true,
      age: 0,
    })
  }
  if (power <= 0) return
  a.aaHp = Math.max(0, a.aaHp - power * AA_DAMAGE)
  if (a.aaHp <= 0) {
    a.planesLeft = 0
    a.resolved = true
    a.result = 'shotdown'
    a.damage = 0
    a.tx = p.x
    a.tz = p.z
    a.duration = a.age
  } else if (a.aaHp <= 50 && a.planesLeft > 1) {
    a.planesLeft = 1
  }
}

function resolveAirstrike(w: World, a: AirStrike) {
  a.resolved = true
  a.result = 'miss'
  const shooter = w.boats.find((b) => b.slot === a.from)
  if (w.mode === 'training') {
    const t = w.targets[a.targetSlot]
    if (!t || t.hp <= 0) return
    a.damage = Math.min(t.hp, a.planesLeft)
    t.hp -= a.damage
    a.result = 'hit'
    if (shooter) shooter.score++
    return
  }
  // Dive bombs need a tighter drop; torpedoes forgive more on the beam.
  const padL = a.kind === 'dive' ? 3 : 4
  const padB = a.kind === 'dive' ? 3 : 5
  for (const o of w.boats) {
    if (o.team === a.team || o.hp <= 0) continue
    const stat = SHIP_STATS[o.ship]
    const dx = a.tx - o.x,
      dz = a.tz - o.z
    const c = Math.cos(o.yaw),
      sn = Math.sin(o.yaw)
    if (
      Math.abs(dx * c + dz * sn) > stat.halfL + padL ||
      Math.abs(-dx * sn + dz * c) > stat.halfB + padB
    )
      continue
    const from = shooter ? SHIP_STATS[shooter.ship] : SHIP_STATS.wasp
    const kindMult = a.kind === 'dive' ? 1.15 : 1.0
    a.damage = Math.round(
      from.strikeDmg *
        kindMult *
        a.planesLeft *
        (w.weather === 'typhoon' ? 0.85 : 1.0) *
        stat.beltMult,
    )
    a.hitSlot = o.slot
    a.result = 'hit'
    o.hp = Math.max(0, o.hp - a.damage)
    if (o.hp <= 0) o.queued = null
    if (shooter) shooter.score++
    return
  }
}

function strikeAimPoint(w: World, foe: Boat, time: number): [number, number] {
  const lim = arenaLimit(w.mode)
  return [
    clamp(foe.x + Math.cos(foe.yaw) * foe.speed * time, lim),
    clamp(foe.z + Math.sin(foe.yaw) * foe.speed * time, lim),
  ]
}

function stepAirstrikes(w: World, dt: number) {
  for (const burst of w.aaBursts) burst.age += dt
  w.aaBursts = w.aaBursts.filter((burst) => burst.age < AA_BURST_TTL - 1e-9)
  for (const a of w.airstrikes) {
    a.age += dt
    if (a.resolved) continue
    const u = a.age / a.duration
    if (w.mode === 'duel' && a.targetSlot >= 0 && u <= STRIKE_TRACK_END) {
      const foe = w.boats.find(
        (o) => o.slot === a.targetSlot && o.team !== a.team && o.hp > 0,
      )
      if (foe) {
        const [ax, az] = strikeAimPoint(w, foe, a.duration - a.age)
        const pull = 1 - Math.exp(-dt * STRIKE_TRACK_RATE)
        a.tx += (ax - a.tx) * pull
        a.tz += (az - a.tz) * pull
      }
    }
    if (u > 0.12 && u < 0.96) {
      a.aaTick += dt
      while (!a.resolved && a.aaTick >= AA_INTERVAL - 1e-9) {
        a.aaTick -= AA_INTERVAL
        interceptAirstrike(w, a)
      }
    }
    if (!a.resolved && a.age >= a.duration) resolveAirstrike(w, a)
  }
  w.airstrikes = w.airstrikes.filter(
    (a) => !a.resolved || a.age < a.duration + STRIKE_RESOLVED_TTL - 1e-9,
  )
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

function cloneTarget(target: AimTarget): AimTarget {
  return Array.isArray(target) ? [target[0], target[1]] : target
}

function sameTarget(a: AimTarget, b: AimTarget): boolean {
  if (typeof a === 'number' && typeof b === 'number') return a === b
  if (Array.isArray(a) && Array.isArray(b))
    return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-6
  return false
}

function isValidCoord(v: unknown, lim: number): v is [number, number] {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    v.every(
      (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= lim,
    )
  )
}

function validateAimTarget(w: World, b: Boat, v: unknown): AimTarget | null {
  if (w.mode === 'training') {
    if (!Number.isInteger(v)) return null
    const idx = Number(v)
    return w.targets[idx]?.hp ? idx : null
  }
  const lim = arenaLimit(w.mode)
  if (isValidCoord(v, lim)) return [v[0], v[1]]
  if (Number.isInteger(v)) {
    const idx = Number(v)
    if (w.boats.some((o) => o.slot === idx && o.team !== b.team && o.hp > 0))
      return idx
  }
  return null
}

function resolveTargetPoint(
  w: World,
  b: Boat,
  target: AimTarget | null | undefined,
): { x: number; z: number; kind: number } | null {
  if (target === null || target === undefined) return null
  if (w.mode === 'training') {
    if (typeof target !== 'number' || !Number.isInteger(target)) return null
    const t = w.targets[target]
    return t?.hp ? { x: t.x, z: t.z, kind: target } : null
  }
  const lim = arenaLimit(w.mode)
  if (isValidCoord(target, lim)) {
    return { x: target[0], z: target[1], kind: -1 }
  }
  if (typeof target === 'number' && Number.isInteger(target)) {
    const foe = w.boats.find(
      (o) => o.slot === target && o.team !== b.team && o.hp > 0,
    )
    if (foe) return { x: foe.x, z: foe.z, kind: foe.slot }
  }
  return null
}

function autoAimTarget(w: World, b: Boat): AimTarget | null {
  if (w.mode === 'training') {
    const idx = w.targets.findIndex((t) => t.hp > 0)
    return idx >= 0 ? idx : null
  }
  return nearestEnemy(w, b)?.slot ?? null
}

function normalizeTurrets(b: Boat) {
  const len = TURRET_SPECS[b.ship].length
  if (!Array.isArray(b.turrets)) {
    b.turrets = Array(len).fill(0)
    return
  }
  while (b.turrets.length < len) b.turrets.push(0)
  if (b.turrets.length > len) b.turrets.length = len
}

function turretDesiredOffset(
  spec: TurretSpec,
  delta: number,
  cur: number,
): number {
  if (!spec.minArc) return clamp(delta, spec.arcLimit)
  // When the target lies beyond a stop, stay on the current side instead
  // of traversing across the ship as the bearing wraps at the bow or stern.
  const side =
    Math.abs(delta) >= spec.minArc && Math.abs(delta) <= spec.arcLimit
      ? Math.sign(delta)
      : cur < 0 ? -1 : 1
  const mag = Math.max(spec.minArc, Math.min(spec.arcLimit, Math.abs(delta)))
  return side * mag
}

function evaluateTurrets(b: Boat, tx: number, tz: number) {
  const specs = TURRET_SPECS[b.ship]
  const a = b.yaw - Math.atan2(tz - b.z, tx - b.x)
  const reachable: number[] = []
  const ready: number[] = []
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]
    const minArc = spec.minArc ?? 0
    const delta = wrapAngle(a - spec.restYaw)
    if (Math.abs(delta) >= minArc && Math.abs(delta) <= spec.arcLimit) {
      reachable.push(i)
      const cur = b.turrets[i] ?? 0
      if (
        Math.abs(cur) >= minArc - 1e-6 &&
        Math.abs(cur) <= spec.arcLimit + 1e-6 &&
        Math.abs(cur - delta) <= TURRET_ALIGN_TOL
      ) {
        ready.push(i)
      }
    }
  }
  return { reachable, ready }
}

export function salvoFromTurrets(
  ship: ShipClass,
  turrets: readonly number[],
): SalvoArc {
  const specs = TURRET_SPECS[ship]
  let hasFore = false
  let hasAft = false
  for (const idx of turrets) {
    const spec = specs[idx]
    if (!spec) continue
    if (spec.fore) hasFore = true
    else hasAft = true
  }
  if (hasFore && hasAft) return 'broadside'
  if (hasAft) return 'aft'
  return 'fore'
}

export function turretStatus(
  w: World,
  b: Boat,
  targetOverride?: AimTarget | null,
): TurretStatus {
  let pt: { x: number; z: number; kind: number } | null = null
  if (targetOverride !== undefined) {
    pt = resolveTargetPoint(w, b, targetOverride)
  } else {
    pt =
      resolveTargetPoint(w, b, b.queued?.target) ??
      resolveTargetPoint(w, b, b.aim) ??
      resolveTargetPoint(w, b, autoAimTarget(w, b))
  }
  const queued =
    b.queued !== null &&
    (targetOverride === undefined ||
      (targetOverride !== null && sameTarget(b.queued.target, targetOverride)))
  const ttl = queued && b.queued ? Math.max(0, b.queued.ttl) : 0
  if (!pt) {
    return { reachable: [], ready: [], turning: false, queued, ttl }
  }
  const { reachable, ready } = evaluateTurrets(b, pt.x, pt.z)
  return {
    reachable,
    ready,
    turning: reachable.length > 0 && ready.length < reachable.length,
    queued,
    ttl,
  }
}

function launchMainShot(
  w: World,
  b: Boat,
  target: AimTarget,
  ready: number[],
): boolean {
  const lim = arenaLimit(w.mode)
  const stat = SHIP_STATS[b.ship]
  const salvo = salvoFromTurrets(b.ship, ready)
  const turrets = [...ready]
  if (w.mode === 'training') {
    if (typeof target !== 'number' || !Number.isInteger(target)) return false
    const t = w.targets[target]
    if (!t?.hp) return false
    const smokeSpread = smokeGunSpread(w, b, t.x, t.z, 'main')
    const tx = smokeSpread
      ? clamp(t.x + (nextRand(w) * 2 - 1) * smokeSpread, lim)
      : t.x
    const tz = smokeSpread
      ? clamp(t.z + (nextRand(w) * 2 - 1) * smokeSpread, lim)
      : t.z
    b.reload = stat.mainReload
    w.shots.push({
      from: b.slot,
      team: b.team,
      x: b.x,
      z: b.z,
      tx,
      tz,
      ix: tx,
      iy: 0,
      iz: tz,
      age: 0,
      duration: 1.8,
      kind: target,
      caliber: 'main',
      salvo,
      turrets,
      resolved: false,
      result: 'flying',
      zone: 'none',
      damage: 0,
    })
    return true
  }

  if (Array.isArray(target)) {
    const dist = Math.hypot(target[0] - b.x, target[1] - b.z)
    const waveScatter =
      w.weather === 'typhoon' ? 2.4 : w.weather === 'storm' ? 1.1 : 0
    const totalScatter =
      waveScatter * weatherKeep(w, b, target[0], target[1]) +
      smokeGunSpread(w, b, target[0], target[1], 'main')
    const tx = totalScatter
      ? clamp(target[0] + (nextRand(w) * 2 - 1) * totalScatter, lim)
      : target[0]
    const tz = totalScatter
      ? clamp(target[1] + (nextRand(w) * 2 - 1) * totalScatter, lim)
      : target[1]
    b.reload =
      b.ai === 'easy'
        ? stat.aiEasyReload
        : b.ai === 'normal'
          ? stat.aiNormalReload
          : stat.mainReload
    w.shots.push({
      from: b.slot,
      team: b.team,
      x: b.x,
      z: b.z,
      tx,
      tz,
      ix: tx,
      iy: 0,
      iz: tz,
      age: 0,
      duration: shellDuration(w, b, dist),
      kind: -1,
      caliber: 'main',
      salvo,
      turrets,
      resolved: false,
      result: 'flying',
      zone: 'none',
      damage: 0,
    })
    return true
  }

  const foe = w.boats.find(
    (o) => o.slot === target && o.team !== b.team && o.hp > 0,
  )
  if (!foe) return false
  const dist = Math.hypot(foe.x - b.x, foe.z - b.z)
  const duration = shellDuration(w, b, dist)
  const baseSpread =
    b.ai === 'easy'
      ? 2.0
      : b.ai === 'normal'
        ? 1.1
        : w.difficulty === 'easy'
          ? 1.0
          : 1.4
  const extraRangeSpread =
    w.difficulty === 'normal' && dist > 210 ? (dist - 210) * 0.012 : 0
  const spread =
    (baseSpread + extraRangeSpread) * weatherSpreadMult(w, b, foe.x, foe.z) +
    smokeGunSpread(w, b, foe.x, foe.z, 'main')
  const tx = clamp(
    foe.x +
      Math.cos(foe.yaw) * foe.speed * duration +
      (nextRand(w) * 2 - 1) * spread,
    lim,
  )
  const tz = clamp(
    foe.z +
      Math.sin(foe.yaw) * foe.speed * duration +
      (nextRand(w) * 2 - 1) * spread,
    lim,
  )
  b.reload =
    b.ai === 'easy'
      ? stat.aiEasyReload
      : b.ai === 'normal'
        ? stat.aiNormalReload
        : stat.mainReload
  w.shots.push({
    from: b.slot,
    team: b.team,
    x: b.x,
    z: b.z,
    tx,
    tz,
    ix: tx,
    iy: 0,
    iz: tz,
    age: 0,
    duration,
    kind: foe.slot,
    caliber: 'main',
    salvo,
    turrets,
    resolved: false,
    result: 'flying',
    zone: 'none',
    damage: 0,
  })
  return true
}

function launchAirstrike(
  w: World,
  b: Boat,
  target: AimTarget,
  pt: { x: number; z: number },
) {
  const stat = SHIP_STATS[b.ship]
  const dist = Math.hypot(pt.x - b.x, pt.z - b.z)
  const aKind = b.strikeKind
  const speed = aKind === 'dive' ? AIRSTRIKE_SPEED * 1.15 : AIRSTRIKE_SPEED
  const duration = Math.min(
    STRIKE_MAX_TIME,
    Math.max(STRIKE_MIN_TIME, dist / speed),
  )
  const foe =
    w.mode === 'duel' && typeof target === 'number'
      ? w.boats.find((o) => o.slot === target)
      : undefined
  const [tx, tz] = foe ? strikeAimPoint(w, foe, duration) : [pt.x, pt.z]
  b.reload =
    stat.strikeReload + (b.ai === 'easy' ? 4.5 : b.ai === 'normal' ? 2 : 0)
  w.airstrikes.push({
    id: w.nextAirId++,
    from: b.slot,
    team: b.team,
    kind: aKind,
    x: b.x,
    z: b.z,
    tx,
    tz,
    targetSlot: typeof target === 'number' ? target : -1,
    age: 0,
    duration,
    planesLeft: 2,
    aaHp: 100,
    aaTick: 0,
    resolved: false,
    result: 'flying',
    damage: 0,
    hitSlot: -1,
  })
}

export function command(w: World, b: Boat, kind: string, v?: unknown) {
  if (
    w.outcome !== 'playing' ||
    w.win ||
    w.waiting ||
    b.hp <= 0 ||
    !w.boats.includes(b)
  )
    return
  const lim = arenaLimit(w.mode)
  if (kind === 'sail' && isValidCoord(v, lim)) {
    b.goal = isLand(w.mode, v[0], v[1], 10)
      ? safeWaterPoint(w.mode, v[0], v[1], 14)
      : [v[0], v[1]]
    return
  }
  if (kind === 'stop') {
    b.goal = null
    return
  }
  if (kind === 'scout') {
    if (SHIP_STATS[b.ship].hasScout && !b.flight) b.flight = 16
    return
  }
  if (kind === 'radar') {
    if (!SHIP_STATS[b.ship].hasRadar || b.radar > 0 || b.radarCd > 0) return
    b.radar = RADAR_DURATION
    b.radarCd = RADAR_RELOAD
    return
  }
  if (kind === 'recon') {
    if (!SHIP_STATS[b.ship].hasRecon || b.recon > 0 || b.reconCd > 0) return
    b.recon = RECON_DURATION
    b.reconCd = RECON_RELOAD
    for (const turn of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
      w.reconPlanes.push({
        id: w.nextAirId++,
        from: b.slot,
        team: b.team,
        x: b.x,
        z: b.z,
        angle: b.yaw + turn,
        originX: b.x,
        originZ: b.z,
        age: 0,
        duration: RECON_DURATION,
      })
    }
    return
  }
  if (kind === 'cap') {
    if (!SHIP_STATS[b.ship].hasCap || b.cap > 0 || b.capCd > 0) return
    b.cap = CAP_DURATION
    b.capCd = CAP_RELOAD
    return
  }
  if (kind === 'strikeKind') {
    if (!SHIP_STATS[b.ship].hasAirstrike) return
    if (v === 'torpedo' || v === 'dive') b.strikeKind = v
    return
  }
  if (kind === 'torpedo') {
    if (b.ship !== 'asashio' || b.torpReload > 0) return
    const angles = torpedoAngles(w, b, v)
    if (angles.length !== 3) return
    b.torpReload = TORP_RELOAD
    for (const a of angles) {
      w.torpedoes.push({
        from: b.slot,
        team: b.team,
        x: b.x,
        z: b.z,
        vx: Math.cos(a) * TORP_SPEED,
        vz: Math.sin(a) * TORP_SPEED,
        age: 0,
        resolved: false,
        hit: false,
      })
    }
    return
  }
  if (kind === 'smoke') {
    if (b.ship !== 'asashio' || b.smokeReload > 0) return
    b.smokeReload = SMOKE_RELOAD
    w.smokes.push({
      x: b.x,
      z: b.z,
      age: 0,
      radius: SMOKE_START_RADIUS,
      from: b.slot,
      team: b.team,
    })
    return
  }
  if (kind === 'aim') {
    const resolved = validateAimTarget(w, b, v)
    if (resolved === null) return
    b.aim = resolved
    if (b.queued && !sameTarget(b.queued.target, resolved)) {
      b.queued = null
      b.cancelNote = { reason: 'changed', age: 0 }
    }
    return
  }
  if (kind !== 'fire' || b.reload > 0) return

  let resolvedTarget: AimTarget | null = null
  if (w.mode === 'training') {
    if (!Number.isInteger(v)) return
    const idx = Number(v)
    if (!w.targets[idx]?.hp) return
    resolvedTarget = idx
  } else if (isValidCoord(v, lim)) {
    resolvedTarget = [v[0], v[1]]
  } else if (v === undefined || v === null || Number.isInteger(v)) {
    const foe =
      (Number.isInteger(v)
        ? w.boats.find((o) => o.slot === v && o.team !== b.team && o.hp > 0)
        : undefined) ?? nearestEnemy(w, b)
    if (!foe) return
    resolvedTarget = foe.slot
  } else {
    return
  }

  const pt = resolveTargetPoint(w, b, resolvedTarget)
  if (!pt) return
  if (w.mode === 'duel' && w.difficulty === 'normal') {
    const dist = Math.hypot(pt.x - b.x, pt.z - b.z)
    if (dist > mainRange(b.ship) || dist < minMainRange(b.ship)) return
  }

  normalizeTurrets(b)
  if (b.queued && !sameTarget(b.queued.target, resolvedTarget)) {
    b.queued = null
    b.cancelNote = { reason: 'changed', age: 0 }
  }
  b.aim = cloneTarget(resolvedTarget)
  if (isCarrierClass(b.ship)) {
    launchAirstrike(w, b, resolvedTarget, pt)
    return
  }

  const { reachable, ready } = evaluateTurrets(b, pt.x, pt.z)
  if (reachable.length === 0) return
  if (ready.length === reachable.length) {
    b.queued = null
    launchMainShot(w, b, resolvedTarget, ready)
    return
  }
  if (!b.queued) {
    b.queued = { target: cloneTarget(resolvedTarget), ttl: QUEUE_TTL }
  }
}

function stepSunk(b: Boat, dt: number) {
  b.sunkAge = Math.min(MAX_SUNK_AGE, b.sunkAge + dt)
}

function clearActiveSupport(b: Boat) {
  b.radar = 0
  b.radarCd = 0
  b.recon = 0
  b.reconCd = 0
  b.cap = 0
  b.capCd = 0
}

export function step(w: World, dt: number) {
  if (w.outcome !== 'playing') {
    // The battle is over, but the last crew still gets its lifeboats.
    for (const b of w.boats) if (b.hp <= 0) stepSunk(b, dt)
    return
  }
  w.time += dt
  if (w.waiting) return
  const lim = arenaLimit(w.mode)
  for (const b of w.boats) {
    if (b.hp <= 0) {
      b.goal = null
      b.speed = 0
      b.yawRate = 0
      b.queued = null
      b.cancelNote = null
      clearActiveSupport(b)
      stepSunk(b, dt)
      continue
    }
    b.sunkAge = 0
    const loadDt = supportAuraSource(w, b) ? dt * (1 + SUPPORT_RELOAD_BOOST) : dt
    b.reload = Math.max(0, b.reload - loadDt)
    b.secReload = Math.max(0, b.secReload - loadDt)
    b.torpReload = Math.max(0, b.torpReload - dt)
    b.smokeReload = Math.max(0, b.smokeReload - dt)
    b.radar = Math.max(0, b.radar - dt)
    b.radarCd = Math.max(0, b.radarCd - dt)
    b.recon = Math.max(0, b.recon - dt)
    b.reconCd = Math.max(0, b.reconCd - dt)
    b.cap = Math.max(0, b.cap - dt)
    b.capCd = Math.max(0, b.capCd - dt)
    b.ramCd = Math.max(0, b.ramCd - dt)
    b.flight = Math.max(0, b.flight - dt)
    if (b.cancelNote) {
      b.cancelNote.age += dt
      if (b.cancelNote.age >= CANCEL_NOTE_TTL) b.cancelNote = null
    }
    if (w.mode === 'duel' && b.ai) stepAi(w, b, dt)
    const steps = Math.max(1, Math.ceil(dt * 40))
    for (let i = 0; i < steps; i++)
      navigate(b, dt / steps, w.mode, w.weather, w.time)

    // Automatic close-range secondary batteries in duel mode.
    const stat = SHIP_STATS[b.ship]
    if (w.mode === 'duel' && stat.secRange > 0 && b.secReload <= 0) {
      const foe = nearestEnemy(w, b)
      if (foe) {
        const dist = Math.hypot(foe.x - b.x, foe.z - b.z)
        if (dist <= stat.secRange) {
          b.secReload = stat.secReload
          const duration = Math.min(1.8, Math.max(1.0, 1.0 + dist / 110))
          const secSpread =
            3.6 * weatherSpreadMult(w, b, foe.x, foe.z) +
            smokeGunSpread(w, b, foe.x, foe.z, 'secondary')
          const tx = clamp(
            foe.x +
              Math.cos(foe.yaw) * foe.speed * duration +
              (nextRand(w) * 2 - 1) * secSpread,
            lim,
          )
          const tz = clamp(
            foe.z +
              Math.sin(foe.yaw) * foe.speed * duration +
              (nextRand(w) * 2 - 1) * secSpread,
            lim,
          )
          w.shots.push({
            from: b.slot,
            team: b.team,
            x: b.x,
            z: b.z,
            tx,
            tz,
            ix: tx,
            iy: 0,
            iz: tz,
            age: 0,
            duration,
            kind: foe.slot,
            caliber: 'secondary',
            salvo: 'broadside',
            turrets: [],
            resolved: false,
            result: 'flying',
            zone: 'none',
            damage: 0,
          })
        }
      }
    }
  }
  resolveShipCollisions(w)
  if (w.mode === 'duel') {
    const inside = w.boats.filter(
      (o) =>
        o.hp > 0 &&
        Math.hypot(o.x - HARBOR_ZONE.x, o.z - HARBOR_ZONE.z) <= HARBOR_ZONE.r,
    )
    const contested =
      inside.some((o) => o.team === 0) && inside.some((o) => o.team === 1)
    for (const b of w.boats) {
      if (b.hp <= 0) {
        b.harbor = 'none'
        b.repairAcc = 0
        continue
      }
      if (!inside.includes(b)) {
        b.harbor = 'none'
        b.repairAcc = 0
      } else if (contested) {
        b.harbor = 'contested'
        b.repairAcc = 0
      } else if (b.speed > 4.2) {
        b.harbor = 'fast'
        b.repairAcc = 0
      } else {
        b.reload = Math.max(0, b.reload - dt * 0.45)
        b.secReload = Math.max(0, b.secReload - dt * 0.45)
        if (b.hp < b.maxHp && b.supply > 0) {
          b.repairAcc += dt * 6
          if (b.repairAcc >= 1) {
            const pts = Math.min(
              Math.floor(b.repairAcc),
              b.maxHp - b.hp,
              b.supply,
            )
            b.hp += pts
            b.supply -= pts
            b.repairAcc -= pts
          }
          b.harbor = 'repair'
        } else if (b.supply <= 0) {
          b.harbor = 'empty'
          b.repairAcc = 0
        } else {
          b.harbor = 'resupply'
          b.repairAcc = 0
        }
      }
    }
  }
  // Turret traversal, elevation slewing, and single-shot reservation execution.
  for (const b of w.boats) {
    if (b.hp <= 0) {
      b.queued = null
      continue
    }
    normalizeTurrets(b)
    if (b.queued) {
      const qPt = resolveTargetPoint(w, b, b.queued.target)
      if (!qPt) {
        b.queued = null
        b.cancelNote = { reason: 'lost', age: 0 }
      } else if (w.mode === 'duel' && w.difficulty === 'normal') {
        const dist = Math.hypot(qPt.x - b.x, qPt.z - b.z)
        if (dist > mainRange(b.ship) || dist < minMainRange(b.ship)) {
          b.queued = null
          b.cancelNote = { reason: 'range', age: 0 }
        }
      }
    }
    if (b.aim !== null && !resolveTargetPoint(w, b, b.aim)) {
      b.aim = null
    }
    const aimTarget = b.queued?.target ?? b.aim ?? autoAimTarget(w, b)
    const aimPt = resolveTargetPoint(w, b, aimTarget)
    const specs = TURRET_SPECS[b.ship]
    if (aimPt) {
      const a = b.yaw - Math.atan2(aimPt.z - b.z, aimPt.x - b.x)
      for (let i = 0; i < specs.length; i++) {
        const spec = specs[i]
        const delta = wrapAngle(a - spec.restYaw)
        const desired = turretDesiredOffset(spec, delta, b.turrets[i])
        b.turrets[i] = clamp(
          b.turrets[i] + clamp(desired - b.turrets[i], spec.traverseRate * dt),
          spec.arcLimit,
        )
      }
    } else {
      for (let i = 0; i < specs.length; i++) {
        const spec = specs[i]
        const restOff = spec.minArc
          ? (b.turrets[i] < 0 ? -1 : 1) * (Math.PI * 0.5)
          : 0
        b.turrets[i] = clamp(
          b.turrets[i] + clamp(restOff - b.turrets[i], spec.traverseRate * dt),
          spec.arcLimit,
        )
      }
    }
    const firingShot = w.shots.find(
      (s) => s.from === b.slot && s.caliber === 'main' && !s.resolved,
    )
    let targetElev = TURRET_REST_ELEV
    if ((b.queued || b.aim !== null) && aimPt) {
      const dist = Math.hypot(aimPt.x - b.x, aimPt.z - b.z)
      targetElev = Math.min(0.4, Math.max(0.14, 0.14 + dist / 520))
    } else if (firingShot) {
      const dist = Math.hypot(firingShot.tx - b.x, firingShot.tz - b.z)
      targetElev = Math.min(0.4, Math.max(0.14, 0.14 + dist / 520))
    }
    b.elev += clamp(targetElev - b.elev, TURRET_ELEV_RATE * dt)

    if (b.queued) {
      b.queued.ttl -= dt
      if (b.queued.ttl <= 0) {
        b.queued = null
        b.cancelNote = { reason: 'expired', age: 0 }
      } else {
        const qPt = resolveTargetPoint(w, b, b.queued.target)
        if (qPt) {
          const { reachable, ready } = evaluateTurrets(b, qPt.x, qPt.z)
          if (
            reachable.length > 0 &&
            ready.length === reachable.length &&
            b.reload <= 0
          ) {
            const target = b.queued.target
            b.queued = null
            launchMainShot(w, b, target, ready)
          }
        }
      }
    }
  }
  for (const c of w.crashes) c.age += dt
  w.crashes = w.crashes.filter((c) => c.age < 1.5)
  stepSmokes(w, dt)
  stepReconPlanes(w, dt)
  for (const s of w.shots) {
    const prevAge = s.age
    s.age += dt
    if (!s.resolved && w.mode === 'duel' && s.duration > 0) {
      const endAge = Math.min(s.age, s.duration)
      for (let k = 1; k <= 4; k++) {
        const sampleAge = prevAge + ((endAge - prevAge) * k) / 4
        const u = sampleAge / s.duration
        if (u > 0.04 && u < 0.985) {
          const px = s.x + (s.tx - s.x) * u
          const pz = s.z + (s.tz - s.z) * u
          const py = shellHeightAt(s.caliber, s.duration, u)
          const gh = terrainHeight(w.mode, px, pz)
          if (gh > 0.35 && py <= gh) {
            s.ix = px
            s.iy = gh
            s.iz = pz
            s.duration = sampleAge
            s.age = sampleAge
            s.resolved = true
            s.result = 'terrain'
            s.damage = 0
            break
          }
        }
      }
    }
    if (!s.resolved && s.age >= s.duration) {
      s.resolved = true
      s.ix = s.tx
      s.iy = 0
      s.iz = s.tz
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
        const shooterStat = shooter ? SHIP_STATS[shooter.ship] : SHIP_STATS.iowa
        const isAi = shooter?.ai !== null
        const base =
          s.caliber === 'secondary'
            ? isAi
              ? w.difficulty === 'easy'
                ? shooterStat.aiEasySecDmg
                : shooterStat.aiNormalSecDmg
              : shooterStat.secDmg
            : isAi
              ? w.difficulty === 'easy'
                ? shooterStat.aiEasyDmg
                : shooterStat.aiNormalDmg
              : shooterStat.mainDmg
        const salvoMult =
          s.caliber === 'secondary'
            ? 1.0
            : s.salvo === 'broadside'
              ? s.turrets.length >= 6
                ? 1.38
                : 1.2
              : s.salvo === 'aft'
                ? shooterStat.aftSalvoMult
                : 1.0
        let result: ShotResult = 'miss'
        let zone: HitZone = 'none'
        let dmg = 0
        for (const o of w.boats) {
          if (o.team === s.team || o.hp <= 0) continue
          const targetStat = SHIP_STATS[o.ship]
          const dx = s.tx - o.x,
            dz = s.tz - o.z
          const c = Math.cos(o.yaw),
            sn = Math.sin(o.yaw)
          const lx = dx * c + dz * sn
          const lz = -dx * sn + dz * c
          const halfL = targetStat.halfL,
            halfB = targetStat.halfB
          const core = Math.abs(lx) <= halfL && Math.abs(lz) <= halfB
          const edge =
            Math.abs(lx) <= halfL + 2.0 && Math.abs(lz) <= halfB + 1.3
          if (!core && !edge) continue
          const inAngle = Math.atan2(s.tz - s.z, s.tx - s.x)
          const broadside = Math.abs(Math.sin(inAngle - o.yaw))
          const beltMult =
            s.caliber === 'main' ? targetStat.beltMult : 1.0
          const citadelLim = 0.355 * halfL
          const turretLim = 0.677 * halfL
          let zoneMult = 1.0
          if (Math.abs(lx) <= citadelLim) {
            zone = 'citadel'
            zoneMult =
              s.caliber === 'main' && core && broadside >= 0.55 ? 1.35 : 1.05
          } else if (Math.abs(lx) <= turretLim) {
            zone = 'turret'
            zoneMult = 1.0
            if (s.caliber === 'main' && core) {
              // A carrier's longer strike cooldown must not be cut to the cap.
              o.reload = Math.max(o.reload, Math.min(5.5, o.reload + 0.6))
            }
          } else if (lx > turretLim) {
            zone = 'bow'
            zoneMult = 0.78
          } else {
            zone = 'stern'
            zoneMult = 0.78
            if (s.caliber === 'main' && core) {
              o.speed *= 0.75
            }
          }
          if (core) {
            const armorFactor = 0.65 + 0.35 * broadside
            dmg = Math.max(
              1,
              Math.round(base * salvoMult * armorFactor * beltMult * zoneMult),
            )
            result = broadside < 0.45 ? 'glance' : 'hit'
          } else {
            dmg = Math.max(
              1,
              Math.round(
                base * salvoMult * 0.55 * beltMult * Math.min(1, zoneMult),
              ),
            )
            result = 'glance'
          }
          o.hp = Math.max(0, o.hp - dmg)
          if (o.hp <= 0) o.queued = null
          if (dmg > 0 && shooter && s.caliber === 'main') shooter.score++
          break
        }
        s.result = result
        s.zone = zone
        s.damage = dmg
      }
    }
  }
  w.shots = w.shots.filter((s) => s.age < s.duration + 1.2)
  stepTorpedoes(w, dt)
  stepAirstrikes(w, dt)
  if (w.mode === 'training') {
    const won =
      w.targets.length > 0 &&
      w.targets.every((t) => !t.hp) &&
      !w.shots.length &&
      !w.airstrikes.some((a) => !a.resolved)
    w.win = won
    w.outcome = won ? 'win' : 'playing'
    w.winner = won ? 0 : -1
  } else {
    const alliesAlive = w.boats.some((b) => b.team === 0 && b.hp > 0)
    const enemiesAlive = w.boats.some((b) => b.team === 1 && b.hp > 0)
    if (!alliesAlive && !enemiesAlive) {
      w.outcome = 'draw'
      w.win = false
      w.winner = -1
    } else if (!enemiesAlive) {
      w.outcome = 'win'
      w.win = true
      w.winner = 0
    } else if (!alliesAlive) {
      w.outcome = 'lose'
      w.win = false
      w.winner = 1
    }
  }
  if (w.outcome !== 'playing') {
    for (const b of w.boats) {
      b.queued = null
      // The next step returns early, so a ship sunk this tick is cleared here.
      if (b.hp <= 0) clearActiveSupport(b)
    }
  }
}
