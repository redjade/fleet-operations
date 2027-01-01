import { createRoot } from 'react-dom/client'
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Anchor,
  BookOpen,
  Crosshair,
  Plane,
  Pause,
  Play,
  Map,
  Sun,
  Sunset,
  X,
  Square,
  Users,
  RotateCcw,
  HelpCircle,
  Navigation,
  Check,
  Swords,
  Target,
  AlertTriangle,
  Ship,
  Volume2,
  VolumeX,
  CloudSun,
  CloudFog,
  CloudRain,
  CloudLightning,
  Maximize2,
  Minimize2,
  Eye,
  Binoculars,
  ChevronsDown,
  LifeBuoy,
  Shield,
} from 'lucide-react'
import {
  start,
  spawn,
  duel,
  step,
  command,
  arenaLimit,
  mainRange,
  minMainRange,
  HARBOR_ZONE,
  isShotBlockedByTerrain,
  shellDuration,
  firingArc,
  DUEL_ISLANDS,
  islandContour,
  FULL_SPEED,
  QUEUE_TTL,
  PLAYABLE_SHIPS,
  SHIP_STATS,
  TURRET_SPECS,
  isShipClass,
  turretStatus,
  TORP_RANGE,
  TORP_SPEED,
  TORP_RELOAD,
  SMOKE_RELOAD,
  SMOKE_DURATION,
  smokeBetween,
  torpedoFan,
  radarShareSource,
  RADAR_DURATION,
  RADAR_RELOAD,
  ESCORT_RADAR_RADIUS,
  RECON_DURATION,
  RECON_RELOAD,
  RECON_RADIUS,
  CAP_DURATION,
  CAP_RELOAD,
  CAP_RADIUS,
  SUPPORT_RELOAD_BOOST,
  isCarrierClass,
  supportAuraSource,
  isReconSpotted,
  airstrikePosition,
  type AimTarget,
  type Boat,
  type World,
  type ShipClass,
} from './sim'
import { view, type InspectState } from './view'
import { SHIP_PARTS, SHIP_SPECS, type PartId } from './ship'
import type { Weather } from './sea'
import { createAudio } from './audio'
import { STRAIT } from './regions'
import { canHurry } from './passage'
import {
  SPOTS,
  orderLookout,
  orderRescue,
  setSea,
  startFreeSail,
  startRescue,
  stepRescue,
  visitSpot,
  type Order,
  type Rescue,
  type RescueShip,
  type Route,
  type SpotId,
} from './rescue'
import RescueUI, {
  LighthouseIcon,
  createHorn,
  nextRoute,
  type Helm,
} from './RescueUI'
import FreeSailUI from './FreeSailUI'
import { FamilyUI } from './FamilyUI'
import { createFamily, type FamilyUpdate } from './family'
import './style.css'
import './battle.css'
import './book.css'
import './rescue.css'
import './freeSail.css'

const Chart = lazy(() => import('./Chart'))
const Carrier = lazy(() => import('./Carrier'))
const Museum = lazy(() => import('./Museum'))

const DUEL_CONTOURS = DUEL_ISLANDS.map((isl) => ({
  harbor: !!isl.harbor,
  pts: islandContour(isl, 40)
    .map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`)
    .join(' '),
}))

const SHIP_MENU_LABEL: Record<ShipClass, string> = {
  iowa: '아이오와',
  washington: '워싱턴',
  tiger: 'HMS 타이거',
  wasp: '와스프',
  bismarck: '비스마르크',
  mizuho: '미즈호',
  asashio: '아사시오',
  taiho: '다이호',
  shinano: '시나노',
  fuso: '후소',
  montana: '몬태나',
}
const ROLE_BADGE: Record<ShipClass, string> = {
  iowa: '전함',
  washington: '전함',
  tiger: '전후 경순양함 (1959)',
  wasp: '항공모함',
  bismarck: '전함',
  mizuho: '수상기 모함',
  asashio: '구축함',
  taiho: '항공모함',
  shinano: '지원 항모',
  fuso: '전함',
  montana: '계획 전함 (미건조)',
}
const BOOK_BADGE: Partial<Record<ShipClass, [cls: string, text: string]>> = {
  washington: ['era-dd', '호위 특기 · 레이더 10초 · 7.5km 안의 아군과 공유'],
  tiger: ['era-postwar', '전후 취역 (1959) · 2차대전 실전 미참가'],
  wasp: ['era-dd', '항모 특기 · 함재기 출격 · 전투기 엄호 12초'],
  mizuho: ['era-dd', '정찰 특기 · 수상기 3기가 16초 동안 넓은 바다를 살펴요'],
  asashio: ['era-dd', '구축함 특기 · 3발 부채꼴 어뢰 (21km) · 연막 전개'],
  taiho: ['era-dd', '장갑 항모 · 함재기 출격 · 전투기 엄호 12초'],
  shinano: ['era-dd', '지원 특기 · 8.5km 안의 아군 재장전 35% 가속'],
  fuso: ['era-dd', '6포탑 12문 일제 사격 · 중앙 3·4번 포탑은 측면 전용'],
  montana: ['era-planned', 'BB-67 · 앞뒤로 주포탑 두 기씩'],
}
// Team sizes the server accepts: the 4 v 5 special operation.
const TEAM_CAP = [4, 5] as const
const MAX_AI_OPPONENTS = 4
const TEAM_SHIPS = ([0, 1] as const).map((t) =>
  PLAYABLE_SHIPS.filter((id) => SHIP_STATS[id].team === t),
)
// Barrels per turret, for the main gun sound. Carriers have no main guns.
const barrelsPerTurret = (id: ShipClass) =>
  id === 'iowa' || id === 'washington' || id === 'montana' ? 3 : 2

// Korean object particle: 을 after a final consonant (워싱턴을), 를 otherwise.
const withObjectMark = (name: string) =>
  name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '을' : '를')

let ship: ShipClass = 'iowa'
const solo = (s: ShipClass = ship) => {
  const w = start()
  w.boats.push(spawn(0, { ship: s }))
  return w
}
type Notice = {
  text: string
  tone: 'hit' | 'glance' | 'miss' | 'hurt'
  until: number
}
type BookTab = 'overview' | PartId | 'compare'

let w = solo(),
  slot = 0,
  target = 0,
  stopped = false,
  dusk = false,
  panel = '',
  bookShip: ShipClass = 'iowa',
  bookTab: BookTab = 'overview',
  bookInfoOpen = false,
  bookPins = true,
  bookFocusTick = 0,
  pendingFocus = false,
  pendingReset = false,
  prevWaiting = false,
  wide = false,
  moreMenu = false,
  shipMenu = false,
  hudHidden = false,
  isFullscreen = false,
  fsTipUntil = 0

const HINT_DURATION_MS = 6000
const HINT_FADE_MS = 500
let hintStartAt = performance.now()
let hintDismissAt: number | null = null
let uiTick: (() => void) | null = null
const bumpUi = () => {
  uiTick?.()
}
const resetHint = () => {
  hintStartAt = performance.now()
  hintDismissAt = null
}
const dismissHint = () => {
  if (hintDismissAt === null) {
    hintDismissAt = performance.now()
    bumpUi()
  }
}

const REDUCE_FX_KEY = 'fleet_reduce_fx'
let reduceFx = (() => {
  try {
    return localStorage.getItem(REDUCE_FX_KEY) === '1'
  } catch {
    return false
  }
})()

let notice: Notice | null = null
const seenLaunched = new Set<string>()
const seenResolved = new Set<string>()
const seenCrashes = new Set<string>()
const seenTorpLaunched = new Set<string>()
const seenTorpResolved = new Set<string>()
let lastTorpLaunchFx = 0
let lastSmokeFx = 0
let prevTorpWarn = false
let prevOutcome: World['outcome'] = 'playing'
let prevFlash = false
let prevPlayerHp = 100
const seenRecon = new Set<number>()
const seenStrikes = new Set<number>()
const seenStrikeAlarms = new Set<number>()
const seenStrikeResults = new Set<number>()
const seenAaBursts = new Set<string>()
// Ships seen alive, so each sinking is reported once and late joiners never are.
const afloat = new Set<number>()
let rescueNote: { text: string; until: number } | null = null
let lastFlakFx = 0
let lastWorldTime = 0
const sfx = createAudio()
let muted = false
let volume = sfx.getVolume()
let room: import('@colyseus/sdk').Room | null = null
let previous: World | undefined
let received = 0
let error = '',
  busy = false
let joinAttempt = 0
const isLan = !!(window as unknown as { __FLEET_LAN__?: boolean }).__FLEET_LAN__
const endpoint =
  (import.meta.env.VITE_GAME_URL as string | undefined) ||
  (isLan
    ? `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`
    : undefined)
const me = () => w.boats.find((b) => b.slot === slot) ?? w.boats[0]
const shotKey = (s: World['shots'][number]) =>
  `${s.caliber}:${s.from}:${s.x.toFixed(1)}:${s.z.toFixed(1)}:${s.tx.toFixed(1)}:${s.tz.toFixed(1)}`
const crashKey = (c: NonNullable<World['crashes']>[number]) =>
  `${c.a}:${c.b}:${Math.round(c.x)}:${Math.round(c.z)}:${c.dmgA}:${c.dmgB}`
const outcomeFor = (worldState: World, team: 0 | 1): World['outcome'] => {
  if (worldState.mode !== 'duel' || worldState.outcome === 'playing')
    return worldState.outcome
  if (worldState.outcome === 'draw') return 'draw'
  return worldState.winner === team ? 'win' : 'lose'
}
const resetAirFeedback = () => {
  seenRecon.clear()
  seenStrikes.clear()
  seenStrikeAlarms.clear()
  seenStrikeResults.clear()
  seenAaBursts.clear()
  afloat.clear()
  rescueNote = null
  lastFlakFx = 0
  lastWorldTime = 0
}
const resetFeedback = () => {
  notice = null
  resetAirFeedback()
  seenLaunched.clear()
  seenResolved.clear()
  seenCrashes.clear()
  seenTorpLaunched.clear()
  seenTorpResolved.clear()
  lastTorpLaunchFx = 0
  lastSmokeFx = 0
  prevTorpWarn = false
  prevOutcome = 'playing'
  prevFlash = false
  prevPlayerHp = me()?.maxHp ?? 100
  world.clearFx()
}

type TorpThreat = {
  eta: number
  rel: number
}

function incomingTorpThreat(worldState: World, b: Boat): TorpThreat | null {
  if (b.hp <= 0) return null
  const torps = worldState.torpedoes
  if (!torps || torps.length === 0) return null
  const stat = SHIP_STATS[b.ship]
  const threatR = stat.halfL + 7.5
  const horizon = 6.2
  const bvx = b.speed * Math.cos(b.yaw)
  const bvz = b.speed * Math.sin(b.yaw)
  let best: TorpThreat | null = null

  for (const t of torps) {
    if (t.resolved || t.team === b.team || t.from === b.slot) continue
    const spd = Math.hypot(t.vx, t.vz) || TORP_SPEED
    const remTime = TORP_RANGE / spd - t.age
    if (remTime <= 0) continue

    const rx = t.x - b.x
    const rz = t.z - b.z
    const curDist = Math.hypot(rx, rz)
    const maxT = Math.min(horizon, remTime + 0.25)

    const rvx = t.vx - bvx
    const rvz = t.vz - bvz
    const rv2 = rvx * rvx + rvz * rvz
    let hitEta = Infinity
    if (rv2 > 1e-4) {
      const tRel = -(rx * rvx + rz * rvz) / rv2
      if (tRel >= 0 && tRel <= maxT) {
        const dRel = Math.hypot(rx + rvx * tRel, rz + rvz * tRel)
        if (dRel <= threatR) hitEta = Math.min(hitEta, tRel)
      }
    }

    const tv2 = spd * spd
    const tAbs = -(rx * t.vx + rz * t.vz) / tv2
    if (tAbs >= 0 && tAbs <= maxT) {
      const dAbs = Math.hypot(rx + t.vx * tAbs, rz + t.vz * tAbs)
      if (dAbs <= threatR - 1) hitEta = Math.min(hitEta, tAbs)
    }

    if (
      curDist <= threatR &&
      (rx * t.vx + rz * t.vz < 0 || rx * rvx + rz * rvz < 0)
    ) {
      hitEta = Math.min(hitEta, Math.max(0.1, curDist / spd))
    }

    if (hitEta <= horizon) {
      const ang = Math.atan2(t.z - b.z, t.x - b.x)
      const rel = Math.atan2(Math.sin(ang - b.yaw), Math.cos(ang - b.yaw))
      if (!best || hitEta < best.eta) {
        best = { eta: hitEta, rel }
      }
    }
  }
  return best
}

type AirThreat = {
  eta: number
  atMe: boolean
}

// The most urgent enemy wing: one coming for this ship beats one for an ally.
function incomingAirThreat(worldState: World, b: Boat): AirThreat | null {
  if (worldState.mode !== 'duel' || b.hp <= 0) return null
  let best: AirThreat | null = null
  for (const a of worldState.airstrikes) {
    if (a.resolved || a.team === b.team) continue
    const eta = Math.max(0, a.duration - a.age)
    const atMe =
      a.targetSlot === b.slot || Math.hypot(a.tx - b.x, a.tz - b.z) <= 45
    if (!best || (atMe !== best.atMe ? atMe : eta < best.eta))
      best = { eta, atMe }
  }
  return best
}

// Drop ids that left the world, so a rematch can reuse them.
function pruneSeen<T>(seen: Set<T>, active: Set<T>) {
  for (const k of seen) if (!active.has(k)) seen.delete(k)
}

function airFeedback(now: number, me: Boat) {
  if (w.time < lastWorldTime - 0.5) resetAirFeedback()
  lastWorldTime = w.time

  let newRecon = false
  for (const p of w.reconPlanes) {
    if (seenRecon.has(p.id)) continue
    seenRecon.add(p.id)
    if (p.age > 0.35) continue
    newRecon = true
    if (p.from === slot)
      notice = {
        text: '수상기 3기 정찰 시작!',
        tone: 'hit',
        until: now + 1400,
      }
  }
  if (newRecon) sfx.reconPing()
  pruneSeen(seenRecon, new Set(w.reconPlanes.map((p) => p.id)))

  const alarmOn =
    !stopped && !panel && !w.waiting && w.outcome === 'playing' && me.hp > 0
  for (const a of w.airstrikes) {
    const mine = a.from === slot
    const hostile = w.mode === 'duel' && a.team !== me.team
    if (!seenStrikes.has(a.id)) {
      seenStrikes.add(a.id)
      if (!a.resolved && a.age <= 0.35) {
        sfx.airstrikeLaunch()
        if (mine)
          notice = {
            text: a.kind === 'dive' ? '급강하 편대 출격!' : '뇌격 편대 출격!',
            tone: 'glance',
            until: now + 1300,
          }
      }
    }
    if (hostile && !a.resolved && alarmOn && !seenStrikeAlarms.has(a.id)) {
      seenStrikeAlarms.add(a.id)
      sfx.airstrikeAlarm()
    }
    if (!a.resolved || seenStrikeResults.has(a.id)) continue
    seenStrikeResults.add(a.id)
    if (a.age > a.duration + 0.35) continue
    const hitMe = a.result === 'hit' && a.hitSlot === me.slot
    if (a.result === 'hit') {
      sfx.hit(false, hitMe, Math.hypot(a.tx - me.x, a.tz - me.z), true)
      if (hitMe) world.shake(0.6)
    }
    if (hitMe)
      notice = {
        text: '함재기 피격! -' + a.damage,
        tone: 'hurt',
        until: now + 1700,
      }
    else if (mine)
      notice =
        a.result === 'hit'
          ? {
              text:
                w.mode === 'duel'
                  ? '함재기 명중! -' + a.damage
                  : '함재기 표적 명중!',
              tone: 'hit',
              until: now + 1650,
            }
          : a.result === 'shotdown'
            ? {
                text: '대공포에 막혔어요! 다시 준비해요',
                tone: 'miss',
                until: now + 1650,
              }
            : { text: '함재기 공격 빗나감', tone: 'miss', until: now + 1400 }
    else if (hostile && a.targetSlot === me.slot && me.hp > 0)
      notice = {
        text: a.result === 'shotdown' ? '적 함재기 격퇴!' : '함재기 회피 성공!',
        tone: 'hit',
        until: now + 1400,
      }
  }
  const strikeIds = new Set(w.airstrikes.map((a) => a.id))
  pruneSeen(seenStrikes, strikeIds)
  pruneSeen(seenStrikeAlarms, strikeIds)
  pruneSeen(seenStrikeResults, strikeIds)

  const bursts = new Set<string>()
  let newBurst = false
  for (const f of w.aaBursts) {
    const key = `${f.from}:${f.x.toFixed(2)}:${f.z.toFixed(2)}`
    bursts.add(key)
    if (seenAaBursts.has(key)) continue
    seenAaBursts.add(key)
    newBurst = true
  }
  pruneSeen(seenAaBursts, bursts)
  if (newBurst && now - lastFlakFx > 350) {
    lastFlakFx = now
    sfx.aaFlak()
  }

  for (const o of w.boats) {
    if (o.hp > 0) {
      afloat.add(o.slot)
    } else if (afloat.has(o.slot) && o.sunkAge > 0.3) {
      afloat.delete(o.slot)
      sfx.rescueChime()
      rescueNote = {
        text:
          o.slot === slot
            ? '구명보트 진수 · 승무원 구조 완료!'
            : `${SHIP_SPECS[o.ship].name} 승무원 구조 완료!`,
        until: now + 2600,
      }
    }
  }
  pruneSeen(afloat, new Set(w.boats.map((o) => o.slot)))
}

function TorpedoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12c-1.8-2.2-4.6-3.2-7.8-3.2H7.5L5 6.8v10.4l2.5-2h5.7c3.2 0 6-1 7.8-3.2Z" />
      <path d="M15.5 9.2v5.6" />
      <path d="M3 10.2h2M3 13.8h2" />
    </svg>
  )
}

function SmokeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6.5 16.5h11a3.5 3.5 0 0 0 .6-6.95A4.8 4.8 0 0 0 8.8 7.8a3.6 3.6 0 0 0-2.3 8.7Z" />
      <path d="M4 20h10M16.5 20H20" />
    </svg>
  )
}

function RadarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.6" opacity="0.6" />
      <path d="M12 12 18.4 5.6" />
      <circle cx="16.4" cy="14.6" r="1" fill="currentColor" />
    </svg>
  )
}

function MoreIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="19" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.7 5.1A10.9 10.9 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7" />
      <path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M14.1 14.1a3 3 0 0 1-4.2-4.2" />
      <path d="M2 2l20 20" />
    </svg>
  )
}

function PinIcon({ off = false }: { off?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s-6-5.2-6-10.2a6 6 0 1 1 12 0C18 15.8 12 21 12 21Z" />
      <circle cx="12" cy="10.8" r="2.2" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

const syncFullscreen = () => {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null
  }
  isFullscreen = !!(doc.fullscreenElement ?? doc.webkitFullscreenElement)
  bumpUi()
}
document.addEventListener('fullscreenchange', syncFullscreen)
document.addEventListener('webkitfullscreenchange', syncFullscreen)

async function toggleFullscreen() {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null
    webkitExitFullscreen?: () => Promise<void> | void
  }
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void
  }
  try {
    if (doc.fullscreenElement ?? doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) await doc.exitFullscreen()
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen()
    } else if (el.requestFullscreen) {
      await el.requestFullscreen()
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen()
    } else {
      fsTipUntil = performance.now() + 4000
    }
  } catch {
    fsTipUntil = performance.now() + 4000
  }
  syncFullscreen()
}

const canvas = document.createElement('canvas')
document.body.prepend(canvas)
const world = (() => {
  try {
    const v = view(canvas, act)
    v.setReduceFx(reduceFx)
    return v
  } catch (e) {
    document.getElementById('root')!.textContent =
      '3D 화면을 열 수 없어요. WebGL 2와 하드웨어 가속을 지원하는 브라우저에서 다시 열어 주세요.'
    throw e
  }
})()

function blurCrewInput(scope?: Node | null) {
  const el = document.activeElement
  if (
    el instanceof HTMLInputElement &&
    (scope ? scope.contains(el) : el.closest('.crew-form'))
  )
    el.blur()
}

function requestBookFocus() {
  bookFocusTick++
  if (uiTick) bumpUi()
  else pendingFocus = true
}

function close() {
  if (panel === 'crew') {
    blurCrewInput()
    joinAttempt++
    busy = false
  }
  if (panel === 'museum') {
    panel = 'book'
    requestBookFocus()
    return
  }
  if (panel === 'book') {
    bookTab = 'overview'
    bookInfoOpen = false
    pendingFocus = false
    world.reset(wide)
  }
  panel = ''
  error = ''
  moreMenu = false
  shipMenu = false
  bumpUi()
}

function currentInspect(): InspectState | null {
  if (panel !== 'book') return null
  if (bookTab === 'compare') return { ship: bookShip, part: null }
  return {
    ship: bookShip,
    part: bookTab === 'overview' ? null : bookTab,
  }
}

function sendAim(nextTarget: AimTarget) {
  if (room) {
    if (w.mode === 'duel' && w.waiting) return
    room.send('aim', nextTarget)
  } else {
    if (stopped || panel) return
    const b = me()
    if (b) command(w, b, 'aim', nextTarget)
  }
}

// The lighthouse adventure runs in its own world while panel === 'rescue'.
// The solo game in `w` is neither stepped nor drawn until the player leaves.
let rescue: Rescue | null = null
let rescueHelm: Helm = 'auto'
let rescuePaused = false
let rescueChart = false
let rescueChoosing = false
let rescuePhase: Rescue['phase'] = 'depart'
let rescueSeen = false
let rescueClock = 0
let rescueNextHorn = 0
let rescueArrivedAt = 0
let rescueCue = 0
let rescueTip: { text: string; until: number } | null = null
// Free sail shares that world and its helm, without the mission.
let freeSky = false
let freeHidden = false
// A solo shore visit owns input and suspends the 3D scene until it closes.
let ashore = false
function setAshore(active: boolean) {
  ashore = active
}
let freeFresh = true
let hurry = false
let straitPulse = -1
const horn = createHorn()
const blowHorn = (kind: 'ship' | 'craft', level = 1) => {
  if (!muted) horn.play(kind, volume * level)
}
// Sound and comfort settings are shared with the rest of the game.
const SHARED_ACTS = new Set(['mute', 'volume', 'reduceFx'])

function clearRescue() {
  if (rescue) {
    world.clearFx()
    pendingReset = true
  }
  rescue = null
  rescueHelm = 'auto'
  rescuePaused = rescueChart = rescueChoosing = rescueSeen = false
  freeSky = freeHidden = ashore = false
  freeFresh = true
  hurry = false
  straitPulse = -1
  rescuePhase = 'depart'
  rescueClock = rescueArrivedAt = 0
  rescueNextHorn = 5
  rescueTip = null
}

function beginRescue(id: RescueShip, outbound?: Route) {
  clearRescue()
  world.clearFx()
  rescue = startRescue(id)
  rescuePhase = rescue.phase
  pendingReset = true
  if (outbound) rescueAct('outbound', outbound)
}

function beginFreeSail(id: ShipClass, after?: Rescue) {
  clearRescue()
  world.clearFx()
  rescue = startFreeSail(id, after)
  rescuePhase = rescue.phase
  pendingReset = true
}

// Only two ships take part in the rescue.
const missionShip = (id: unknown): RescueShip =>
  id === 'bismarck' ? 'bismarck' : 'iowa'
const isWeather = (v: unknown): v is Weather =>
  v === 'clear' || v === 'fog' || v === 'storm' || v === 'typhoon'
const isSpot = (v: unknown): v is SpotId =>
  typeof v === 'string' && Object.hasOwn(SPOTS, v)

// A family voyage borrows the free sail screen, but its server sails the ships.
// It never touches `room` or `w`, which belong to battles and solo play.
type Room = import('@colyseus/sdk').Room
let family: {
  room: Room
  session: ReturnType<typeof createFamily>
  reconnecting: boolean
  reconnectedUntil: number
} | null = null

function syncFamilyReconnection(r: Room, phase: FamilyUpdate['info']['phase']) {
  const allow = isLan && (phase === 'playing' || phase === 'done')
  r.reconnection.enabled = allow
  r.reconnection.maxEnqueuedMessages = 0
  if (allow) {
    r.reconnection.minUptime = 0
    r.reconnection.minDelay = 500
    r.reconnection.maxDelay = 3000
    r.reconnection.maxRetries = 25
  } else {
    r.reconnection.maxRetries = 0
    r.reconnection.enqueuedMessages = []
  }
}

function beginFamily(r: Room) {
  clearRescue()
  moreMenu = shipMenu = hudHidden = wide = false
  panel = 'rescue'
  r.reconnection.enabled = false
  r.reconnection.maxRetries = 0
  r.reconnection.maxEnqueuedMessages = 0
  r.reconnection.enqueuedMessages = []
  family = {
    room: r,
    session: createFamily((k, v) => {
      if (
        family?.room !== r ||
        family.reconnecting ||
        !r.connection?.isOpen
      )
        return
      r.send('order', v === undefined ? { k } : { k, v })
    }),
    reconnecting: false,
    reconnectedUntil: 0,
  }
}

function endFamily() {
  family = null
  clearRescue()
  panel = ''
}

// What passes between the two players, to redraw as soon as it changes.
const familyTalk = (info: FamilyUpdate['info'] | null) =>
  JSON.stringify([info?.away, info?.signals, info?.rest])

// Only the five known pictures are ever sent, and only 'look' names a place.
function signalFor(v: unknown) {
  if (!v || typeof v !== 'object') return null
  const { kind, spot } = v as { kind?: unknown; spot?: unknown }
  if (kind === 'look') return isSpot(spot) ? { kind, spot } : null
  return kind === 'wait' ||
    kind === 'follow' ||
    kind === 'praise' ||
    kind === 'help'
    ? { kind }
    : null
}

function updateFamily(
  state: NonNullable<typeof family>,
  update: FamilyUpdate,
) {
  const { room: rObj, session } = state
  const before = session.info()?.phase
  const talk = familyTalk(session.info())
  const wasOpen = !!rescue?.free?.scope.open
  const wasReconnecting = state.reconnecting
  const now = performance.now()
  const fresh = session.receive(update, now)
  syncFamilyReconnection(rObj, update.info.phase)
  state.reconnecting = false
  if (wasReconnecting && update.info.phase === 'playing') {
    state.reconnectedUntil = now + 4000
  }
  const r = session.voyage()
  if (fresh || !r) clearRescue()
  if (fresh) {
    world.clearFx()
    pendingReset = true
  }
  rescue = r
  if (r) {
    const { halted } = r.nav
    rescueHelm = halted ? 'stop' : r.free?.destination ? 'auto' : 'manual'
    if (
      halted ||
      r.goal ||
      r.free?.destination ||
      r.world.time > 1 ||
      update.info.discoveries.length > 0
    )
      freeFresh = false
  }
  const { phase } = update.info
  if (phase !== 'playing') {
    if (rescueChart) pendingReset = true
    rescuePaused = rescueChart = freeSky = freeHidden = false
  }
  // The break card takes the place of this player's own menu and sheet.
  if (session.resting()) {
    rescuePaused = freeSky = false
    // The break came before the chart could put the telescope away.
    if (rescueChart && r?.free?.scope.open) {
      rescueChart = false
      pendingReset = true
    }
  }
  if (phase === 'done' && before === 'playing' && !wasReconnecting)
    blowHorn('ship')
  if (
    wasReconnecting ||
    fresh ||
    phase !== before ||
    wasOpen !== !!r?.free?.scope.open ||
    talk !== familyTalk(update.info)
  )
    bumpUi()
}

function familyAct(
  state: NonNullable<typeof family>,
  k: string,
  v: unknown,
) {
  const { room: r, session } = state
  if (k === 'leave') {
    r.reconnection.enabled = false
    r.reconnection.maxRetries = 0
    r.reconnection.enqueuedMessages = []
    endFamily()
    void r.leave()
    return
  }
  if (state.reconnecting) return
  const info = session.info()
  const phase = info?.phase
  const away = !!(info?.away[0] || info?.away[1])
  if (k === 'again') {
    if (phase === 'done' && !away) session.order(k)
    return
  }
  const free = rescue?.free
  if (phase !== 'playing' || !free) return
  // These work from every screen, even with this player's own menu open.
  if (k === 'signal') {
    if (away) return
    const signal = signalFor(v)
    if (signal) session.order(k, signal)
    return
  }
  if (k === 'rest') {
    if (away && v !== 'ready') return
    if (v === 'ask' || v === 'yes' || v === 'no' || v === 'ready')
      session.order(k, v)
    return
  }
  if (session.resting()) return
  if (k === 'hurry') {
    session.order(k, v === true)
    return
  }
  const leaveChart = () => {
    // The 3D view was not drawn meanwhile, so bring the camera back to the ship.
    if (rescueChart) pendingReset = true
    rescueChart = false
  }
  if (k === 'pause' || k === 'map' || k === 'hudView') {
    session.order('close')
    freeSky = false
    if (k === 'hudView') freeHidden = !freeHidden
    else {
      freeHidden = false
      if (k === 'pause') rescuePaused = !rescuePaused
      else if (rescueChart) leaveChart()
      else rescueChart = true
    }
  } else if (k === 'reset') {
    pendingReset = true
  } else if (k === 'sky' || (k === 'sail' && freeSky)) {
    // A sea tap beside the open sheet only closes it and keeps the course.
    freeSky = !freeSky
  } else if (k === 'weather') {
    if (isWeather(v)) session.order(k, v)
  } else if (k === 'time') {
    session.order(k, v === true)
  } else if (rescuePaused) {
    // Only this player's menu is open; the voyage itself goes on.
    return
  } else if (k === 'scope' || k === 'focus') {
    if (k === 'scope') session.order(free.scope.open ? 'close' : 'open')
    else if (v === 'fishing' || v === 'light') session.order(k, v)
    else return
    freeSky = freeHidden = false
    leaveChart()
  } else if (k === 'sail') {
    // Nothing behind the eyepiece takes a course order.
    if (free.scope.open || !Array.isArray(v)) return
    session.order(k, [Number(v[0]), Number(v[1])])
    freeFresh = false
  } else if (k === 'visit') {
    if (!isSpot(v)) return
    session.order(k, v)
    freeSky = freeFresh = false
  } else if (k === 'speed') {
    session.order(k, v === 'slow' || v === 'fast' ? v : 'cruise')
  } else if (k === 'zoom') {
    if (v === 2 || v === 4) session.order(k, v)
  } else if (k === 'pan') {
    session.order(k, v)
  } else if (k === 'stop' || k === 'resume' || k === 'scan') {
    session.order(k)
  }
}

function rescueAct(k: string, v?: unknown) {
  horn.unlock()
  if (family) {
    familyAct(family, k, v)
    if (k !== 'pan') bumpUi()
    return
  }
  const r = rescue
  if (k === 'leave') {
    clearRescue()
    panel = ''
  } else if (k === 'begin') {
    beginRescue(missionShip(v))
  } else if (k === 'free') {
    beginFreeSail(ship)
  } else if (!r) {
    return
  } else if (k === 'reships') {
    clearRescue()
  } else if (r.free && freeAct(r, r.free, k, v)) {
    // Handled by free sail; pause, chart and view reset are shared below.
  } else if (k === 'restart') {
    beginRescue(missionShip(r.ship))
  } else if (k === 'replay') {
    beginRescue(missionShip(r.ship), nextRoute(r))
  } else if (k === 'explore') {
    if (r.phase !== 'arrived') return
    beginFreeSail(r.ship, r)
  } else if (r.phase === 'arrived') {
    return
  } else if (k === 'pause') {
    rescuePaused = !rescuePaused
    freeSky = freeHidden = false
  } else if (k === 'map') {
    freeSky = freeHidden = false
    // The 3D view was not drawn meanwhile, so bring the camera back to the ship.
    if (rescueChart) pendingReset = true
    rescueChart = !rescueChart
  } else if (k === 'reset') {
    pendingReset = true
  } else if (!rescuePaused) {
    rescueSteer(r, k, v)
  }
  // A drag arrives faster than the interface needs to redraw.
  if (k !== 'pan') bumpUi()
}

// Returns false for the few controls free sail shares with the mission.
function freeAct(
  r: Rescue,
  free: NonNullable<Rescue['free']>,
  k: string,
  v: unknown,
): boolean {
  if (k === 'hurry') {
    hurry = v === true && canHurry(r)
    return true
  }
  if (['stop', 'sail', 'visit', 'scope', 'scan', 'pause'].includes(k)) hurry = false
  if (k === 'pause' || k === 'map' || k === 'reset') {
    if (k !== 'reset') orderLookout(r, { type: 'close' })
    return false
  }
  // A sea tap beside the open sheet only closes it and keeps the course.
  if (k === 'sky' || (k === 'sail' && freeSky)) freeSky = !freeSky
  else if (k === 'hudView') {
    orderLookout(r, { type: 'close' })
    freeHidden = !freeHidden
    freeSky = false
  } else if (k === 'weather') {
    if (isWeather(v)) setSea(r, v, free.dusk)
  } else if (k === 'time') setSea(r, free.weather, v === true)
  else if (!rescuePaused && !freeScope(r, free, k, v)) freeSteer(r, free, k, v)
  return true
}

// The telescope and the search aids. Returns false for any other control.
function freeScope(
  r: Rescue,
  { scope }: NonNullable<Rescue['free']>,
  k: string,
  v: unknown,
): boolean {
  if (k === 'scope') {
    orderLookout(r, { type: scope.open ? 'close' : 'open' })
  } else if (k === 'focus') {
    if (v === 'fishing' || v === 'light')
      orderLookout(r, { type: 'focus', subject: v })
  } else if (k === 'pan') {
    if (Array.isArray(v))
      orderLookout(r, { type: 'pan', yaw: Number(v[0]), pitch: Number(v[1]) })
  } else if (k === 'zoom') {
    if (v === 2 || v === 4) orderLookout(r, { type: 'zoom', zoom: v })
  } else if (k === 'scan') {
    orderLookout(r, { type: 'scan' })
    return true
  } else {
    // Nothing behind the eyepiece takes a course order.
    return k === 'sail' && scope.open
  }
  if (scope.open) {
    freeSky = freeHidden = false
    if (rescueChart) {
      rescueChart = false
      // Frame the ship again, once the telescope is put away.
      pendingReset = true
    }
  }
  return true
}

function freeSteer(
  r: Rescue,
  free: NonNullable<Rescue['free']>,
  k: string,
  v: unknown,
) {
  if (k === 'sail' && Array.isArray(v)) {
    orderRescue(r, {
      type: 'sail',
      point: { x: Number(v[0]), z: Number(v[1]) },
    })
    rescueHelm = 'manual'
    freeFresh = false
  } else if (k === 'visit' && isSpot(v)) {
    freeSky = false
    visitSpot(r, v)
    rescueHelm = 'auto'
    freeFresh = false
  } else if (k === 'stop') {
    if (!r.goal) return
    orderRescue(r, { type: 'stop' })
    rescueHelm = 'stop'
  } else if (k === 'speed' || k === 'resume') {
    if (k === 'speed')
      orderRescue(r, {
        type: 'speed',
        speed: v === 'slow' || v === 'fast' ? v : 'cruise',
      })
    if (rescueHelm !== 'stop') return
    orderRescue(r, { type: 'resume' })
    rescueHelm = free.destination ? 'auto' : 'manual'
  }
}

function rescueSteer(r: Rescue, k: string, v: unknown) {
  const order = (o: Order, helm?: Helm) => {
    orderRescue(r, o)
    if (helm) {
      rescueHelm = helm
      rescueChoosing = false
    }
  }
  const guided = r.phase === 'escort' ? r.route : r.outbound
  if (k === 'sail') {
    // Picking the way home comes first; a stray tap must not leave the boat.
    if (r.phase === 'choice' || !Array.isArray(v)) return
    order(
      { type: 'sail', point: { x: Number(v[0]), z: Number(v[1]) } },
      'manual',
    )
  } else if (k === 'rescueAnswer') {
    if (r.phase === 'signal') {
      order({ type: 'answer' }, 'auto')
      blowHorn('ship', 0.8)
    } else if (r.phase === 'depart' || r.phase === 'search')
      rescueTip = {
        text: '조금 더 가까이 가면 대답할 수 있어요',
        until: rescueClock + 4,
      }
  } else if (k === 'outbound' || k === 'return') {
    order({ type: k, route: v === 'outer' ? 'outer' : 'inner' }, 'auto')
    blowHorn('ship')
  } else if (k === 'speed') {
    order({
      type: 'speed',
      speed: v === 'slow' || v === 'fast' ? v : 'cruise',
    })
    if (rescueHelm === 'stop' && guided) order({ type: 'resume' }, 'auto')
  } else if (k === 'stop') {
    order({ type: 'stop' }, 'stop')
  } else if (k === 'resume' && guided) {
    order({ type: 'resume' }, 'auto')
  } else if (k === 'choose') {
    rescueChoosing = true
  }
}

function rescueKey(e: KeyboardEvent) {
  if (ashore || e.defaultPrevented) return
  if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (family?.reconnecting) return
  if (e.key === 'Escape') {
    if (!rescue || rescue.phase === 'arrived') rescueAct('leave')
    else if (rescue.free?.scope.open) rescueAct('scope')
    else if (freeSky) rescueAct('sky')
    else if (freeHidden) rescueAct('hudView')
    else rescueAct(rescueChart && !rescuePaused ? 'map' : 'pause')
  } else if (e.key.toLowerCase() === 'p' || e.code === 'KeyP') {
    rescueAct('pause')
  } else if (e.key.toLowerCase() === 'm' || e.code === 'KeyM') {
    rescueAct('map')
  } else if (e.key.toLowerCase() === 'r' || e.code === 'KeyR') {
    rescueAct('reset')
  } else if (
    rescue?.free &&
    (e.key.toLowerCase() === 'b' || e.code === 'KeyB')
  ) {
    rescueAct('scope')
  }
}

function rescueFrame(dt: number, now: number) {
  family?.session.advance(now, dt)
  const r = rescue
  const boat = r?.world.boats[0]
  const running =
    !!r &&
    !(family ? family.reconnecting || family.session.resting() : rescuePaused)
  if (r && running && !family) {
    if (hurry && !canHurry(r)) hurry = false
    for (let i = 0; i < (hurry ? 2 : 1); i++) {
      stepRescue(r, dt)
      rescueClock += dt
    }
    if (rescueTip && rescueClock >= rescueTip.until) rescueTip = null
    if (r.phase !== rescuePhase) {
      rescuePhase = r.phase
      if (r.phase === 'signal') blowHorn('craft')
      if (r.phase === 'escort') rescueHelm = 'auto'
      if (r.phase === 'arrived') {
        rescueArrivedAt = rescueClock
        if (rescueChart) pendingReset = true
        rescueChart = false
        blowHorn('ship')
      }
      bumpUi()
    }
    const searching =
      !r.free && (r.phase === 'depart' || r.phase === 'search')
    // Each horn also lights the direction dial, so it can be played in silence.
    if (
      searching &&
      ((r.visible && !rescueSeen) || rescueClock >= rescueNextHorn)
    ) {
      rescueNextHorn = rescueClock + 11
      rescueCue++
      blowHorn('craft', Math.max(0.3, 1 - r.gap / 320))
    }
    rescueSeen = r.visible
  }
  const weather = r?.free?.weather ?? 'clear'
  if (r?.free && boat && running) {
    const pulse = Math.floor(r.world.time / 12)
    const distance = Math.hypot(boat.x - STRAIT.x, boat.z - STRAIT.z)
    if (pulse !== straitPulse && straitPulse >= 0 && distance < 158 &&
        !r.free.nearby && boat.speed > 0.1)
      blowHorn('ship', 0.14 + 0.2 * (1 - distance / 158))
    straitPulse = pulse
  }
  sfx.updateAmbience({
    speedRatio: boat ? boat.speed / FULL_SPEED : 0,
    // Free sail stays gentle: no thunder, and never the loudest surf.
    weather: weather === 'typhoon' ? 'storm' : weather,
    scoutActive: false,
    active: running && r?.phase !== 'arrived',
  })
  if (!r || !boat || rescueChart) return
  world.draw(
    r.world,
    boat,
    0,
    r.free?.dusk ?? true,
    weather,
    null,
    reduceFx,
    r,
  )
  if (pendingReset && !r.free?.scope.open) {
    world.reset(false, r.world.mode)
    pendingReset = false
  }
}

function act(k: string, v?: unknown) {
  if (panel === 'rescue' && !SHARED_ACTS.has(k)) {
    rescueAct(k, v)
    return
  }
  if (k === 'rescue') {
    if (room || busy) return
    clearRescue()
    moreMenu = false
    shipMenu = false
    hudHidden = false
    wide = false
    panel = 'rescue'
    bumpUi()
    return
  }
  if (k === 'aim') {
    const next = Array.isArray(v)
      ? ([Number(v[0]), Number(v[1])] as [number, number])
      : Number(v)
    if (typeof next === 'number') target = next
    sendAim(next)
    dismissHint()
    return
  }
  if (k === 'reduceFx') {
    reduceFx = !reduceFx
    try {
      localStorage.setItem(REDUCE_FX_KEY, reduceFx ? '1' : '0')
    } catch {
      // ignore storage restrictions
    }
    world.setReduceFx(reduceFx)
    return
  }
  if (k === 'time') {
    dusk = !dusk
    return
  }
  if (k === 'weather') {
    const cur = w.weather ?? 'clear'
    const next: Weather =
      cur === 'clear'
        ? 'fog'
        : cur === 'fog'
          ? 'storm'
          : cur === 'storm'
            ? 'typhoon'
            : 'clear'
    const label =
      next === 'clear'
        ? '맑음'
        : next === 'fog'
          ? '안개'
          : next === 'storm'
            ? '폭풍우 (파도·산포↑)'
            : '태풍 (강풍·표류/산포↑)'
    if (room) {
      if (w.hostSlot === me()?.slot) {
        room.send('weather', next)
        notice = {
          text: `날씨: ${label}`,
          tone: next === 'typhoon' ? 'hurt' : 'miss',
          until: performance.now() + 1500,
        }
      } else {
        notice = {
          text: '방장만 전장 날씨를 바꿀 수 있어요',
          tone: 'miss',
          until: performance.now() + 1500,
        }
      }
    } else {
      w.weather = next
      notice = {
        text: `날씨: ${label}`,
        tone: next === 'typhoon' ? 'hurt' : 'miss',
        until: performance.now() + 1500,
      }
    }
    return
  }
  if (k === 'moreMenu' || k === 'audioMenu') {
    sfx.unlock()
    shipMenu = false
    moreMenu = !moreMenu
    if (moreMenu) dismissHint()
    bumpUi()
    return
  }
  if (k === 'hudView') {
    moreMenu = false
    shipMenu = false
    hudHidden = !hudHidden
    dismissHint()
    bumpUi()
    return
  }
  if (k === 'shipMenu') {
    moreMenu = false
    shipMenu = !shipMenu
    if (shipMenu) dismissHint()
    bumpUi()
    return
  }
  if (k === 'mute') {
    sfx.unlock()
    muted = sfx.toggleMute()
    return
  }
  if (k === 'volume') {
    sfx.unlock()
    volume = Math.max(0, Math.min(1, Number(v)))
    sfx.setVolume(volume)
    muted = sfx.muted()
    return
  }
  if (k === 'fullscreen') {
    moreMenu = false
    void toggleFullscreen()
    bumpUi()
    return
  }
  if (k === 'map') {
    moreMenu = false
    shipMenu = false
    wide = !wide
    dismissHint()
    bumpUi()
    return
  }
  if ((k === 'carrier' || k === 'museum') && !room) {
    moreMenu = false
    shipMenu = false
    hudHidden = false
    wide = false
    panel = k
    bumpUi()
    return
  }
  if (k === 'pause') {
    if (!room) stopped = !stopped
    bumpUi()
    return
  }
  if (k === 'reset') {
    wide = false
    pendingReset = true
    dismissHint()
    return
  }
  if (k === 'bookInfo') {
    bookInfoOpen = typeof v === 'boolean' ? v : !bookInfoOpen
    bumpUi()
    return
  }
  if (k === 'bookPins') {
    bookPins = typeof v === 'boolean' ? v : !bookPins
    bumpUi()
    return
  }
  if (k === 'bookShip') {
    bookShip = isShipClass(v) ? v : 'iowa'
    bookTab = 'overview'
    requestBookFocus()
    return
  }
  if (k === 'part') {
    const id = v as BookTab
    bookTab = id
    if (id === 'compare') {
      bookInfoOpen = true
      bumpUi()
    } else if (id === 'overview') {
      requestBookFocus()
    } else {
      bookInfoOpen = true
      requestBookFocus()
    }
    return
  }
  if (k === 'book' || k === 'help' || k === 'crew') {
    moreMenu = false
    shipMenu = false
    hudHidden = false
    if (panel === k) close()
    else {
      if (panel) close()
      panel = k
      if (k === 'book') {
        wide = false
        bookShip = me()?.ship ?? ship
        bookTab = 'overview'
        bookInfoOpen = false
        bookPins = true
        requestBookFocus()
      } else {
        bumpUi()
      }
    }
    bumpUi()
    return
  }
  if (k === 'ship') {
    if (room) return
    const weather = w.weather
    if (isShipClass(v)) {
      ship = v
    } else {
      const idx = PLAYABLE_SHIPS.indexOf(ship)
      ship = PLAYABLE_SHIPS[(idx + 1) % PLAYABLE_SHIPS.length]
    }
    if (w.mode === 'duel') {
      w = duel(w.difficulty, ship)
      target = 1
    } else {
      w = solo(ship)
      target = 0
    }
    w.weather = weather
    stopped = false
    moreMenu = false
    shipMenu = false
    hudHidden = false
    resetFeedback()
    resetHint()
    close()
    wide = false
    pendingReset = true
    bumpUi()
    return
  }
  if (k === 'mode') {
    if (room) return
    const prevWeather = w.weather ?? 'clear'
    if (v === 'training') {
      w = solo(ship)
      slot = 0
      target = 0
    } else {
      w = duel(v === 'normal' ? 'normal' : 'easy', ship)
      slot = 0
      target = 1
    }
    w.weather = prevWeather
    stopped = false
    moreMenu = false
    shipMenu = false
    hudHidden = false
    resetFeedback()
    resetHint()
    close()
    wide = false
    pendingReset = true
    bumpUi()
    return
  }
  if (k === 'again') {
    hudHidden = false
    moreMenu = false
    shipMenu = false
    resetHint()
    if (room) room.send(k)
    else {
      const prevWeather = w.weather ?? 'clear'
      if (w.mode === 'duel') {
        w = duel(w.difficulty, ship)
        target = 1
      } else {
        w = solo(ship)
        target = 0
      }
      w.weather = prevWeather
      slot = 0
      stopped = false
      resetFeedback()
      close()
      wide = false
      pendingReset = true
    }
    bumpUi()
    return
  }
  if ((!room && stopped) || panel || (room && w.mode === 'duel' && w.waiting))
    return
  dismissHint()
  if (k === 'scout') {
    const selfBoat = me()
    if (!selfBoat || !SHIP_STATS[selfBoat.ship].hasScout) return
  }
  if (k === 'torpedo') {
    const selfBoat = me()
    if (
      !selfBoat ||
      selfBoat.ship !== 'asashio' ||
      selfBoat.hp <= 0 ||
      selfBoat.torpReload > 0
    )
      return
    const torpTarget = typeof v === 'number' ? v : target
    if (torpedoFan(w, selfBoat, torpTarget).length === 0) return
    v = torpTarget
  }
  if (k === 'smoke') {
    const selfBoat = me()
    if (
      !selfBoat ||
      selfBoat.ship !== 'asashio' ||
      selfBoat.hp <= 0 ||
      selfBoat.smokeReload > 0
    )
      return
    v = undefined
  }
  if (k === 'radar') {
    const selfBoat = me()
    if (
      !selfBoat ||
      !SHIP_STATS[selfBoat.ship].hasRadar ||
      selfBoat.hp <= 0 ||
      selfBoat.radar > 0 ||
      selfBoat.radarCd > 0
    )
      return
    v = undefined
  }
  if (k === 'recon' || k === 'cap') {
    const selfBoat = me()
    if (!selfBoat || selfBoat.hp <= 0) return
    const stat = SHIP_STATS[selfBoat.ship]
    if (
      k === 'recon'
        ? !stat.hasRecon || selfBoat.recon > 0 || selfBoat.reconCd > 0
        : !stat.hasCap || selfBoat.cap > 0 || selfBoat.capCd > 0
    )
      return
    v = undefined
  }
  if (k === 'strikeKind') {
    const selfBoat = me()
    if (
      !selfBoat ||
      !SHIP_STATS[selfBoat.ship].hasAirstrike ||
      selfBoat.hp <= 0
    )
      return
    v = selfBoat.strikeKind === 'dive' ? 'torpedo' : 'dive'
  }
  if (k === 'fire') {
    const selfBoat = me()
    if (selfBoat?.queued && selfBoat.queued.target === target) return
    v = target
  }
  if (room) {
    if (v === undefined) room.send(k)
    else room.send(k, v)
  } else command(w, me(), k, v)
}

type CreateMode = 'training' | 'pvp-easy' | 'pvp-normal' | 'family'
const CREATE_MODES: readonly (readonly [CreateMode, string])[] = [
  ['training', '협동 훈련'],
  ['pvp-easy', 'PvP 초급'],
  ['pvp-normal', 'PvP 중급'],
  ...(isLan ? ([['family', '가족 항해']] as const) : []),
]
const FIRST_REPLY_MS = 6000

async function join(
  invite: string,
  code: string,
  opts: { createMode: CreateMode; ship: ShipClass },
) {
  if (!endpoint || busy) return
  const attempt = ++joinAttempt
  busy = true
  error = ''
  try {
    const { ColyseusSDK } = await import('@colyseus/sdk')
    if (attempt !== joinAttempt) return
    const sdk = new ColyseusSDK(endpoint)
    const r = code
      ? await sdk.joinById(code, { invite, ship: opts.ship })
      : await sdk.create('fleet', {
          invite,
          mode:
            opts.createMode === 'training' || opts.createMode === 'family'
              ? opts.createMode
              : 'duel',
          difficulty: opts.createMode === 'pvp-normal' ? 'normal' : 'easy',
          ship: opts.ship,
        })
    if (attempt !== joinAttempt || panel !== 'crew') {
      void r.leave()
      return
    }
    // On a home network the first message tells which kind of room this is, so
    // the form stays open until then.
    let entered = false
    let settle: (ok: boolean) => void = () => {}
    const settled = new Promise<boolean>((resolve) => {
      settle = resolve
    })
    const enter = (kind: 'battle' | 'family') => {
      if (entered) return (kind === 'family' ? family?.room : room) === r
      if (attempt !== joinAttempt || panel !== 'crew') {
        settle(false)
        return false
      }
      entered = true
      if (kind === 'family') {
        close()
        beginFamily(r)
      } else {
        room = r
        previous = undefined
        received = 0
        resetFeedback()
        stopped = false
        close()
      }
      settle(true)
      return true
    }
    r.onMessage('family', (update: FamilyUpdate) => {
      if (isLan && enter('family') && family) updateFamily(family, update)
    })
    r.onMessage('slot', (s: number) => {
      if (enter('battle')) slot = s
    })
    r.onMessage('state', (state: World) => {
      if (!enter('battle')) return
      // A server that has not been updated yet sends no air operations.
      state.reconPlanes ??= []
      state.airstrikes ??= []
      state.aaBursts ??= []
      previous =
        received && state.time > w.time && !state.waiting ? w : undefined
      received = performance.now()
      w = state
    })
    r.onDrop(() => {
      if (family?.room !== r) return
      const phase = family.session.info()?.phase
      if (!isLan || (phase !== 'playing' && phase !== 'done')) {
        r.reconnection.enabled = false
        r.reconnection.maxRetries = 0
        r.reconnection.enqueuedMessages = []
        return
      }
      r.reconnection.enqueuedMessages = []
      family.reconnecting = true
      family.reconnectedUntil = 0
      family.session.setOffline(true)
      freeSky = false
      bumpUi()
    })
    r.onReconnect(() => {
      if (family?.room !== r) return
      r.reconnection.enqueuedMessages = []
      family.session.setOffline(true)
      queueMicrotask(() => {
        if (family?.room === r && r.connection?.isOpen) r.send('sync')
      })
    })
    r.onLeave(() => {
      settle(false)
      if (family?.room === r) {
        const wasReconnecting = family.reconnecting
        endFamily()
        panel = 'crew'
        error = wasReconnecting
          ? '다시 연결하지 못했어요. 새 방에서 다시 만나요.'
          : '연결이 끊겼어요.'
        bumpUi()
      } else if (room === r) {
        room = null
        slot = 0
        ship = 'iowa'
        w = solo('iowa')
        hudHidden = false
        resetFeedback()
        resetHint()
        panel = 'crew'
        error = '연결이 끊겼어요.'
        bumpUi()
      }
    })
    if (!isLan) enter('battle')
    r.send('sync')
    if (isLan) {
      const timer = setTimeout(() => settle(false), FIRST_REPLY_MS)
      const ok = await settled
      clearTimeout(timer)
      if (!ok) {
        void r.leave()
        throw new Error('no-reply')
      }
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : ''
    if (attempt === joinAttempt && panel === 'crew')
      error = reason.includes('coop-full')
        ? '협동전 자리가 가득 찼어요. 최대 4명까지 참가할 수 있어요.'
        : isLan && /full|locked/.test(reason)
          ? '방이 가득 찼어요.'
          : reason === 'no-reply'
            ? '방에서 대답이 없어요. 다시 입장해 주세요.'
            : '초대 암호와 방 번호를 확인해 주세요.'
  } finally {
    if (attempt === joinAttempt) busy = false
  }
}

function leaveRoom() {
  const r = room
  room = null
  void r?.leave()
  ship = 'iowa'
  w = solo('iowa')
  slot = 0
  stopped = false
  hudHidden = false
  resetFeedback()
  resetHint()
  close()
  world.reset((wide = false))
}

let last = performance.now()
function displayState(now: number): World {
  const prev = previous
  if (!room || !prev) return w
  const interval = w.time - prev.time
  if (interval <= 0 || interval > 0.25) return w
  const fraction = Math.max(
    0,
    Math.min(1, (now - received) / (interval * 1000)),
  )
  const mix = (a: number, b: number) => a + (b - a) * fraction
  // Timers only count down, so a rise means a fresh activation: show it at once.
  const mixTimer = (a: number, b: number) => (b > a ? b : mix(a, b))
  const backDt = (1 - fraction) * interval
  const prevSmokes = prev.smokes ?? []
  return {
    ...w,
    time: mix(prev.time, w.time),
    boats: w.boats.map((b) => {
      const a = prev.boats.find((p) => p.slot === b.slot)
      const maxStep =
        Math.max(FULL_SPEED, SHIP_STATS[b.ship].topSpeed) * interval + 0.25
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > maxStep) {
        return {
          ...b,
          turrets: Array.isArray(b.turrets) ? [...b.turrets] : b.turrets,
        }
      }
      const turrets =
        Array.isArray(b.turrets) &&
        Array.isArray(a.turrets) &&
        a.turrets.length === b.turrets.length
          ? b.turrets.map((val, idx) => mix(a.turrets[idx], val))
          : Array.isArray(b.turrets)
            ? [...b.turrets]
            : b.turrets
      const elev =
        typeof a.elev === 'number' && typeof b.elev === 'number'
          ? mix(a.elev, b.elev)
          : b.elev
      return {
        ...b,
        x: mix(a.x, b.x),
        z: mix(a.z, b.z),
        yaw: mix(a.yaw, b.yaw),
        yawRate: mix(a.yawRate, b.yawRate),
        speed: mix(a.speed, b.speed),
        radar: mixTimer(a.radar, b.radar),
        radarCd: mixTimer(a.radarCd, b.radarCd),
        recon: mixTimer(a.recon, b.recon),
        reconCd: mixTimer(a.reconCd, b.reconCd),
        cap: mixTimer(a.cap, b.cap),
        capCd: mixTimer(a.capCd, b.capCd),
        strikeKind: b.strikeKind,
        // Only counts up while sunk, so a drop means the ship is back in play.
        sunkAge: b.sunkAge > a.sunkAge ? mix(a.sunkAge, b.sunkAge) : b.sunkAge,
        turrets,
        elev,
      }
    }),
    torpedoes: (w.torpedoes ?? []).map((t) => {
      if (t.resolved) {
        return {
          ...t,
          age: Math.max(0, t.age - backDt),
        }
      }
      const back = Math.min(Math.max(0, t.age), backDt)
      return {
        ...t,
        x: t.x - t.vx * back,
        z: t.z - t.vz * back,
        age: Math.max(0, t.age - back),
      }
    }),
    smokes: (w.smokes ?? []).map((s) => {
      const p = prevSmokes.find(
        (o) =>
          o.from === s.from &&
          o.team === s.team &&
          Math.abs(s.age - o.age - interval) < 0.08 &&
          Math.hypot(s.x - o.x, s.z - o.z) < 8,
      )
      if (!p) {
        return {
          ...s,
          age: Math.max(0, s.age - backDt),
        }
      }
      return {
        ...s,
        x: mix(p.x, s.x),
        z: mix(p.z, s.z),
        age: mix(p.age, s.age),
        radius: mix(p.radius, s.radius),
      }
    }),
    reconPlanes: w.reconPlanes.map((r) => {
      const p = prev.reconPlanes.find((o) => o.id === r.id)
      if (!p) return { ...r, age: Math.max(0, r.age - backDt) }
      return {
        ...r,
        x: mix(p.x, r.x),
        z: mix(p.z, r.z),
        originX: mix(p.originX, r.originX),
        originZ: mix(p.originZ, r.originZ),
        age: mix(p.age, r.age),
      }
    }),
    airstrikes: w.airstrikes.map((a) => {
      // A finished wing stays at its end point: never rewind it into flight.
      if (a.resolved) return { ...a, age: Math.max(a.duration, a.age - backDt) }
      const p = prev.airstrikes.find((o) => o.id === a.id)
      if (!p) return { ...a, age: Math.max(0, a.age - backDt) }
      return {
        ...a,
        tx: mix(p.tx, a.tx),
        tz: mix(p.tz, a.tz),
        age: mix(p.age, a.age),
      }
    }),
    aaBursts: w.aaBursts.map((f) => ({
      ...f,
      age: Math.max(0, f.age - backDt),
    })),
  }
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (panel === 'rescue') {
    if (!ashore) rescueFrame(dt, now)
    requestAnimationFrame(frame)
    return
  }
  if (!room && !stopped && !panel) step(w, dt)
  const playerBoat = me()
  const playerTeam = playerBoat?.team ?? 0
  if (playerBoat) {
    for (const s of w.shots) {
      const key = shotKey(s)
      if (!s.resolved && !seenLaunched.has(key)) {
        seenLaunched.add(key)
        if (s.age <= 0.35) {
          const shooter = w.boats.find((o) => o.slot === s.from)
          const dist = Math.hypot(s.x - playerBoat.x, s.z - playerBoat.z)
          if (s.caliber === 'secondary') {
            sfx.secondarySalvo(dist)
          } else if (!shooter || !isCarrierClass(shooter.ship)) {
            sfx.salvo(
              shooter ? barrelsPerTurret(shooter.ship) : 2,
              dist,
              s.team !== playerTeam,
              s.salvo === 'broadside',
            )
            if (s.from === slot) {
              world.shake(s.salvo === 'broadside' ? 0.42 : 0.3)
              if (w.mode === 'duel' && s.salvo === 'broadside') {
                notice = {
                  text:
                    s.turrets.length >= 6
                      ? '6포탑 일제 사격!'
                      : '전포탑 일제 사격!',
                  tone: 'glance',
                  until: now + 1100,
                }
              }
            }
            if (w.mode === 'duel' && s.team !== playerTeam) sfx.warning()
          }
        }
      }
      if (s.resolved && !seenResolved.has(key)) {
        seenResolved.add(key)
        const ix = s.ix ?? s.tx
        const iz = s.iz ?? s.tz
        const dist = Math.hypot(ix - playerBoat.x, iz - playerBoat.z)
        if (w.mode === 'duel' && s.result === 'terrain') {
          sfx.terrainHit(dist)
          if (s.team === playerTeam && s.caliber === 'main') {
            notice = {
              text: '지형 충돌! 산에 가로막힘',
              tone: 'miss',
              until: now + 1500,
            }
          }
        } else if (
          w.mode === 'duel' &&
          (s.result === 'hit' || s.result === 'glance')
        ) {
          const playerHurt = s.team !== playerTeam
          const critical = s.zone === 'citadel' && s.result === 'hit'
          sfx.hit(s.result === 'glance', playerHurt, dist, critical)
          if (playerHurt)
            world.shake(critical ? 0.72 : s.result === 'hit' ? 0.55 : 0.25)
        } else {
          sfx.splash(dist)
        }
        if (w.mode === 'duel' && s.result !== 'terrain') {
          if (s.team === playerTeam) {
            if (s.caliber === 'secondary') {
              if (s.damage > 0)
                notice = {
                  text: '부포 명중! -' + s.damage,
                  tone: 'hit',
                  until: now + 1100,
                }
            } else if (s.zone === 'citadel' && s.result === 'hit') {
              notice = {
                text: '집중방호 관통! -' + s.damage,
                tone: 'hit',
                until: now + 1650,
              }
            } else if (s.zone === 'turret' && s.result === 'hit') {
              notice = {
                text: '포탑 구역 명중! -' + s.damage,
                tone: 'hit',
                until: now + 1500,
              }
            } else if (s.zone === 'bow' && s.damage > 0) {
              notice = {
                text: '함수 피격 -' + s.damage,
                tone: 'glance',
                until: now + 1400,
              }
            } else if (s.zone === 'stern' && s.damage > 0) {
              notice = {
                text: '함미·조타 피격 -' + s.damage,
                tone: 'glance',
                until: now + 1400,
              }
            } else if (s.result === 'hit')
              notice = {
                text: '명중! -' + s.damage,
                tone: 'hit',
                until: now + 1500,
              }
            else if (s.result === 'glance')
              notice = {
                text: '장갑 방호! -' + s.damage,
                tone: 'glance',
                until: now + 1500,
              }
            else notice = { text: '빗나감', tone: 'miss', until: now + 1300 }
          } else {
            if (s.damage > 0) {
              const hurtText =
                s.caliber === 'main' &&
                s.zone === 'citadel' &&
                s.result === 'hit'
                  ? '집중방호 피격! -' + s.damage
                  : s.caliber === 'main' && s.zone === 'turret'
                    ? '포탑 충격! -' + s.damage
                    : s.caliber === 'main' && s.zone === 'bow'
                      ? '함수 피격 -' + s.damage
                      : s.caliber === 'main' && s.zone === 'stern'
                        ? '함미·추진 충격! -' + s.damage
                        : '피격! -' + s.damage
              notice = {
                text: hurtText,
                tone: 'hurt',
                until: now + 1650,
              }
            } else if (s.caliber === 'main')
              notice = { text: '회피 성공!', tone: 'hit', until: now + 1300 }
          }
        }
      }
    }
    for (const c of w.crashes ?? []) {
      const ck = crashKey(c)
      if (!seenCrashes.has(ck)) {
        seenCrashes.add(ck)
        if (c.age <= 0.35) {
          const isMe = c.a === slot || c.b === slot
          if (isMe) {
            const myDmg = c.a === slot ? c.dmgA : c.dmgB
            sfx.crash(true)
            world.shake(0.62)
            notice = {
              text: '선체 충돌! -' + myDmg,
              tone: 'hurt',
              until: now + 1700,
            }
          } else if (Math.hypot(c.x - playerBoat.x, c.z - playerBoat.z) < 220) {
            sfx.crash(false)
          }
        }
      }
    }
    const activeTorpLaunchKeys = new Set<string>()
    const activeTorpResolvedKeys = new Set<string>()
    for (const t of w.torpedoes ?? []) {
      if (!t.resolved) {
        const lk = `${t.from}:${t.team}:${t.vx.toFixed(2)}:${t.vz.toFixed(2)}`
        activeTorpLaunchKeys.add(lk)
        if (!seenTorpLaunched.has(lk)) {
          seenTorpLaunched.add(lk)
          if (t.age <= 0.35 && now - lastTorpLaunchFx > 300) {
            lastTorpLaunchFx = now
            const dist = Math.hypot(t.x - playerBoat.x, t.z - playerBoat.z)
            sfx.splash(dist)
            if (t.from === slot) {
              notice = {
                text: '어뢰 3발 발사!',
                tone: 'glance',
                until: now + 1300,
              }
            }
          }
        }
      } else {
        const rk = `${t.from}:${t.team}:${Math.round(t.x)}:${Math.round(t.z)}:${t.hit ? 1 : 0}`
        activeTorpResolvedKeys.add(rk)
        if (!seenTorpResolved.has(rk)) {
          seenTorpResolved.add(rk)
          if (t.age <= 0.35 && t.hit) {
            const dist = Math.hypot(t.x - playerBoat.x, t.z - playerBoat.z)
            if (t.team === playerTeam) {
              sfx.hit(false, false, dist, true)
              notice = {
                text: w.mode === 'duel' ? '어뢰 명중!' : '어뢰 표적 명중!',
                tone: 'hit',
                until: now + 1650,
              }
            } else {
              const hitMe = t.hitSlot === playerBoat.slot
              sfx.hit(false, hitMe, dist, true)
              if (hitMe) {
                world.shake(0.75)
                notice = {
                  text: '어뢰 피격!',
                  tone: 'hurt',
                  until: now + 1750,
                }
              }
            }
          }
        }
      }
    }
    for (const k of seenTorpLaunched) {
      if (!activeTorpLaunchKeys.has(k)) seenTorpLaunched.delete(k)
    }
    for (const k of seenTorpResolved) {
      if (!activeTorpResolvedKeys.has(k)) seenTorpResolved.delete(k)
    }
    for (const sm of w.smokes ?? []) {
      if (sm.age <= 0.35 && sm.from === slot && now - lastSmokeFx > 1500) {
        lastSmokeFx = now
        notice = {
          text: '연막 전개! 주포 명중률 감소',
          tone: 'miss',
          until: now + 1500,
        }
      }
    }
    airFeedback(now, playerBoat)
    const hasTorpThreat =
      !stopped &&
      !panel &&
      !w.waiting &&
      w.outcome === 'playing' &&
      incomingTorpThreat(w, playerBoat) !== null
    if (hasTorpThreat && !prevTorpWarn) sfx.warning()
    prevTorpWarn = hasTorpThreat
    if (playerBoat.hp > prevPlayerHp && playerBoat.harbor === 'repair') {
      sfx.repairTick()
    }
    prevPlayerHp = playerBoat.hp
    const activeWeather = w.weather ?? 'clear'
    sfx.updateAmbience({
      speedRatio: playerBoat.speed / FULL_SPEED,
      weather: activeWeather,
      scoutActive: playerBoat.flight > 0,
      active: !stopped && !panel && !w.waiting && w.outcome === 'playing',
    })
  }
  if (prevWaiting && !w.waiting && w.mode === 'duel') {
    pendingReset = true
    resetHint()
  }
  prevWaiting = w.waiting
  if (w.mode === 'training') {
    if (w.targets.length > 0 && !w.targets[target]?.hp) {
      const next = Math.max(
        0,
        w.targets.findIndex((t) => t.hp),
      )
      if (next !== target) {
        target = next
        sendAim(target)
      }
    }
  } else {
    const foe =
      w.boats.find(
        (o) => o.slot === target && o.team !== playerTeam && o.hp > 0,
      ) ?? w.boats.find((o) => o.team !== playerTeam && o.hp > 0)
    if (foe && foe.slot !== target) {
      target = foe.slot
      sendAim(target)
    }
  }
  if (notice && now >= notice.until) notice = null
  if (rescueNote && now >= rescueNote.until) rescueNote = null
  const myOutcome = w.waiting ? 'playing' : outcomeFor(w, playerTeam)
  if (prevOutcome === 'playing' && myOutcome !== 'playing') {
    sfx.outcome(myOutcome)
    moreMenu = false
    shipMenu = false
  }
  prevOutcome = myOutcome

  const display = displayState(now)
  const player = display.boats.find((b) => b.slot === slot)
  const inspect = currentInspect()
  if (w.waiting || myOutcome !== 'playing' || panel) wide = false
  if (player && !wide && panel !== 'carrier' && panel !== 'museum') {
    const lightning = world.draw(
      display,
      player,
      target,
      dusk,
      display.weather ?? 'clear',
      inspect,
      reduceFx,
    )
    if (pendingReset && !inspect) {
      world.reset(wide, display.mode)
      pendingReset = false
    }
    if (lightning && !prevFlash && !stopped && !panel && !w.waiting) {
      sfx.thunder()
      world.shake(0.18)
    }
    prevFlash = lightning
    if (pendingFocus && inspect) {
      world.focusPart(inspect.ship, inspect.part)
      pendingFocus = false
    }
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
addEventListener(
  'pointerdown',
  (e) => {
    sfx.unlock()
    const el = e.target instanceof Element ? e.target : null
    if (moreMenu && !el?.closest('.more-wrap')) {
      moreMenu = false
      bumpUi()
    }
    if (shipMenu && !el?.closest('.ship-wrap')) {
      shipMenu = false
      bumpUi()
    }
    if (el === canvas && !panel && !stopped && !w.waiting) {
      dismissHint()
    }
  },
  { passive: true },
)
addEventListener('keydown', (e) => {
  sfx.unlock()
  if (panel === 'rescue') {
    rescueKey(e)
    return
  }
  if (
    e.key === 'Escape' &&
    moreMenu &&
    e.target instanceof Element &&
    e.target.closest('.more-pop')
  ) {
    moreMenu = false
    if (e.target instanceof HTMLElement) e.target.blur()
    bumpUi()
    return
  }
  if (e.target instanceof HTMLInputElement || e.repeat) return
  if (e.key === 'Escape') {
    if (wide) wide = false
    else if (shipMenu) shipMenu = false
    else if (moreMenu) moreMenu = false
    else if (panel) close()
    else if (hudHidden) hudHidden = false
    else act('pause')
    bumpUi()
    return
  }
  if (panel) return
  // T and E do whatever the current ship's own tactical buttons do.
  const own = me()
  const stat = own && SHIP_STATS[own.ship]
  const weaponKey = stat?.hasAirstrike ? 'strikeKind' : 'torpedo'
  const supportKey = stat?.hasCap ? 'cap' : stat?.hasRecon ? 'recon' : 'radar'
  const key =
    (
      {
        ' ': 'fire',
        m: 'map',
        p: 'pause',
        r: 'reset',
        f: 'scout',
        t: weaponKey,
        g: 'smoke',
        e: supportKey,
      } as Record<string, string>
    )[e.key.toLowerCase()] ??
    (
      {
        KeyT: weaponKey,
        KeyG: 'smoke',
        KeyE: supportKey,
      } as Record<string, string>
    )[e.code]
  if (key) {
    e.preventDefault()
    act(key)
  }
})

// Recon and fighter cover: a timed effect whose cooldown runs from activation.
function SupportButton({
  cls,
  icon,
  prefix,
  label,
  hint,
  active,
  cd,
  duration,
  reload,
  disabled,
  onUse,
}: {
  cls: string
  icon: ReactNode
  prefix: string
  label: string
  hint: string
  active: number
  cd: number
  duration: number
  reload: number
  disabled: boolean
  onUse: () => void
}) {
  const on = active > 0
  const waiting = !on && cd > 0
  const status = on
    ? `${Math.ceil(active)}초`
    : waiting
      ? `${Math.ceil(cd)}초`
      : '(E)'
  return (
    <button
      className={`dd-btn ${cls}${on ? ' support-active' : ''}`}
      title={hint}
      aria-label={`${prefix}${label}${waiting ? ' 대기' : ''} ${status}`}
      onClick={onUse}
      disabled={disabled || on || waiting}
    >
      {icon}
      <span>
        <span className="lbl-long">{prefix}</span>
        {label}
      </span>
      <span className={'btn-meta' + (waiting ? ' meta-cd' : '')}>{status}</span>
      {(on || waiting) && (
        <span className="cd-bar" aria-hidden="true">
          <span
            style={{
              width:
                Math.max(
                  0,
                  Math.min(
                    100,
                    (on ? active / duration : 1 - cd / (reload - duration)) *
                      100,
                  ),
                ) + '%',
            }}
          />
        </span>
      )}
    </button>
  )
}

function CrewForm({ defaultShip }: { defaultShip: ShipClass }) {
  const [createMode, setCreateMode] = useState<CreateMode>('training')
  const [joinShip, setJoinShip] = useState<ShipClass>(defaultShip)
  const [code, setCode] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    const form = formRef.current
    return () => blurCrewInput(form)
  }, [])
  return (
    <form
      ref={formRef}
      className="crew-form"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        blurCrewInput(e.currentTarget)
        void join(String(data.get('key')), code.trim(), {
          createMode,
          ship: joinShip,
        })
      }}
    >
      <h2>함께하기</h2>
      <input
        type={isLan ? 'text' : 'password'}
        inputMode={isLan ? 'numeric' : undefined}
        required
        name="key"
        placeholder={isLan ? '초대 암호 (숫자 4자리)' : '초대 암호'}
        autoComplete="off"
      />
      <input
        name="code"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        inputMode={isLan ? 'numeric' : undefined}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder={
          isLan ? '방 번호 4자리 · 비우면 새 방' : '방 번호 · 비우면 새 방'
        }
        maxLength={12}
      />
      {!code.trim() && (
        <div className="join-opts">
          <small>방 만들기 모드</small>
          <div className={isLan ? 'join-row is-lan' : 'join-row'}>
            {CREATE_MODES.map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={createMode === id ? 'active' : ''}
                onClick={() => setCreateMode(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="join-opts">
        <small>
          {createMode === 'family' && !code.trim()
            ? '출항 함선'
            : '출항 함선 (A팀 / B팀)'}
        </small>
        <div className="join-grid">
          {PLAYABLE_SHIPS.map((id) => (
            <button
              type="button"
              key={id}
              className={joinShip === id ? 'active' : ''}
              onClick={() => setJoinShip(id)}
            >
              {SHIP_MENU_LABEL[id]}
            </button>
          ))}
        </div>
      </div>
      <button disabled={busy}>{busy ? '접속 중' : '입장'}</button>
      {error && <p>{error}</p>}
    </form>
  )
}

function App() {
  const [, refresh] = useState(0)
  const appliedBookFocus = useRef(0)
  useEffect(() => {
    uiTick = () => refresh((n) => n + 1)
    const id = setInterval(() => refresh((n) => n + 1), 100)
    return () => {
      uiTick = null
      clearInterval(id)
    }
  }, [])
  useLayoutEffect(() => {
    if (panel === 'book' && appliedBookFocus.current !== bookFocusTick) {
      appliedBookFocus.current = bookFocusTick
      pendingFocus = true
    }
  }, [panel, bookShip, bookTab, bookInfoOpen, bookFocusTick])
  const bookTabs = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // Keep the chosen ship visible when the tab strip scrolls sideways.
    const strip = bookTabs.current
    const tab = strip?.querySelector<HTMLElement>('.active')
    if (strip && tab)
      strip.scrollLeft +=
        tab.getBoundingClientRect().left -
        strip.getBoundingClientRect().left -
        (strip.clientWidth - tab.offsetWidth) / 2
  }, [panel, bookShip, bookTab, bookInfoOpen])
  const b = me()
  const isDuelState = w.mode === 'duel'
  const lobbyState = !!room && isDuelState && w.waiting
  const outcomeState = b && !lobbyState ? outcomeFor(w, b.team) : 'playing'
  const photoModeOn =
    !!b &&
    hudHidden &&
    !panel &&
    !wide &&
    !lobbyState &&
    outcomeState === 'playing'
  useEffect(() => {
    document.body.classList.toggle('photo-mode', photoModeOn)
    return () => {
      document.body.classList.remove('photo-mode')
    }
  }, [photoModeOn])
  if (!b) return null
  const mySpec = SHIP_SPECS[b.ship]
  const weather: Weather = w.weather ?? 'clear'
  const isDuel = w.mode === 'duel'
  const isNormal = isDuel && w.difficulty === 'normal'
  const lobbyOpen = !!room && isDuel && w.waiting
  const isHost = !room || w.hostSlot === b.slot
  const myOutcome = lobbyOpen ? 'playing' : outcomeFor(w, b.team)
  const overlayOpen = !!panel || lobbyOpen
  const photoView = hudHidden && !overlayOpen && myOutcome === 'playing'
  const weatherLabel =
    weather === 'clear'
      ? '맑음'
      : weather === 'fog'
        ? '안개'
        : weather === 'storm'
          ? '폭풍우'
          : '태풍'
  const lobbyModalOpen = myOutcome === 'playing' && lobbyOpen && !!room
  const crewFormOpen =
    myOutcome === 'playing' && !lobbyOpen && panel === 'crew' && !room
  const team0 = w.boats.filter((o) => o.team === 0)
  const team1 = w.boats.filter((o) => o.team === 1)
  const team0Alive = team0.filter((o) => o.hp > 0).length
  const team1Alive = team1.filter((o) => o.hp > 0).length
  const humans = w.boats.filter((o) => o.ai === null)
  const humanTeam0 = humans.filter((o) => o.team === 0)
  const humanTeam1 = humans.filter((o) => o.team === 1)
  const hasAi = w.boats.some((o) => o.ai !== null)
  const aiCount = Math.min(MAX_AI_OPPONENTS, humans.length)
  const isPveReady =
    (humanTeam0.length > 0 && humanTeam1.length === 0) ||
    (humanTeam1.length > 0 && humanTeam0.length === 0)
  const enemy = isDuel
    ? (w.boats.find((o) => o.slot === target && o.team !== b.team) ??
      w.boats.find((o) => o.team !== b.team))
    : undefined
  const enemySpec = enemy ? SHIP_SPECS[enemy.ship] : undefined
  const distToEnemy =
    enemy && enemy.hp > 0 ? Math.hypot(enemy.x - b.x, enemy.z - b.z) : 0
  const maxGunRange = mainRange(b.ship)
  const minGunRange = minMainRange(b.ship)
  const hasScout = SHIP_STATS[b.ship].hasScout
  const isAsashio = b.ship === 'asashio'
  const hasRadar = SHIP_STATS[b.ship].hasRadar
  const isCarrier = isCarrierClass(b.ship)
  const hasRecon = SHIP_STATS[b.ship].hasRecon
  const diving = b.strikeKind === 'dive'
  // The cooldown runs from activation, so 14 s are left when the radar ends.
  const radarText =
    b.radar > 0
      ? `레이더 ${Math.ceil(b.radar)}초`
      : b.radarCd > 0
        ? `레이더 대기 ${Math.ceil(b.radarCd)}초`
        : '레이더 (E)'
  const radarSource = radarShareSource(w, b)
  const radarTag = radarSource && (
    <span className="tag-radar">
      {radarSource === b
        ? '레이더 엄호 · 내 레이더'
        : `${SHIP_SPECS[radarSource.ship].name} 레이더 엄호 중`}
    </span>
  )
  const targetPos = isDuel
    ? enemy && enemy.hp > 0
      ? { x: enemy.x, z: enemy.z }
      : null
    : w.targets[target]?.hp
      ? w.targets[target]
      : null
  const supportTag = supportAuraSource(w, b) && (
    <span className="tag-support">
      지원 갑판 가속 (+{Math.round(SUPPORT_RELOAD_BOOST * 100)}%)
    </span>
  )
  const reconTag = targetPos &&
    isReconSpotted(w, b.team, targetPos.x, targetPos.z) && (
      <span className="tag-recon">미즈호 정찰 포착</span>
    )
  const distToTarget = targetPos
    ? Math.hypot(targetPos.x - b.x, targetPos.z - b.z)
    : Infinity
  const smokeOnLine =
    !!targetPos &&
    b.hp > 0 &&
    smokeBetween(w, b.x, b.z, targetPos.x, targetPos.z)
  const outOfRange =
    isNormal && !!enemy && enemy.hp > 0 && distToEnemy > maxGunRange
  const tooClose =
    isNormal && !!enemy && enemy.hp > 0 && distToEnemy < minGunRange
  // Planes fly over the islands that stop shells.
  const terrainBlocked =
    isDuel &&
    !isCarrier &&
    !!enemy &&
    enemy.hp > 0 &&
    isShotBlockedByTerrain(
      w.mode,
      b.x,
      b.z,
      enemy.x,
      enemy.z,
      'main',
      shellDuration(w, b, distToEnemy),
    )
  const harborMsg =
    isDuel && b.hp > 0 && b.harbor !== 'none'
      ? b.harbor === 'repair'
        ? {
            text: `항구 수리·보급 중 (잔여 물자 ${b.supply})`,
            tone: 'hit',
          }
        : b.harbor === 'resupply'
          ? { text: '항구 탄약 보급 중 (재장전 가속)', tone: 'hit' }
          : b.harbor === 'fast'
            ? { text: '항구 도착 · 속력을 줄이면 수리 시작', tone: 'glance' }
            : b.harbor === 'contested'
              ? {
                  text: '항구 교전 중 · 적함 격퇴 후 수리 가능',
                  tone: 'warn',
                }
              : { text: '항구 수리 물자 소진 · 탄약 보급 중', tone: 'miss' }
      : null
  const arc =
    enemy && enemy.hp > 0 ? firingArc(b, enemy.x, enemy.z) : 'broadside'
  const arcLabel =
    arc === 'broadside'
      ? '일제 사격'
      : arc === 'fore'
        ? '선수 포탑'
        : '함미 포탑'

  const lim = arenaLimit(w.mode)
  const hit = w.targets.reduce((n, t) => n + 3 - t.hp, 0)
  const blocked = !room && (stopped || overlayOpen)
  const incoming =
    isDuel &&
    myOutcome === 'playing' &&
    !overlayOpen &&
    !stopped &&
    b.hp > 0 &&
    w.shots.some(
      (s) => !s.resolved && s.team !== b.team && s.caliber === 'main',
    )
  const torpThreat =
    myOutcome === 'playing' && !overlayOpen && !stopped
      ? incomingTorpThreat(w, b)
      : null
  const torpThreatText = torpThreat
    ? (() => {
        const sec = Math.max(1, Math.ceil(torpThreat.eta))
        if (Math.abs(torpThreat.rel) < 0.48)
          return `적 어뢰 접근! 앞쪽 (${sec}초) 옆으로 크게 꺾어요`
        if (Math.abs(torpThreat.rel) > Math.PI - 0.48)
          return `적 어뢰 접근! 뒤쪽 (${sec}초) 옆으로 크게 꺾어요`
        return torpThreat.rel > 0
          ? `적 어뢰 접근! 오른쪽 (${sec}초) 크게 꺾어요`
          : `적 어뢰 접근! 왼쪽 (${sec}초) 크게 꺾어요`
      })()
    : null
  const airThreat =
    myOutcome === 'playing' && !overlayOpen && !stopped
      ? incomingAirThreat(w, b)
      : null
  const airThreatText = airThreat
    ? `적 함재기 접근! (${Math.max(1, Math.ceil(airThreat.eta))}초) ` +
      (airThreat.atMe ? '방향을 크게 꺾어요' : '우리 편을 지켜요')
    : null
  const torpCd = b.torpReload ?? 0
  const smokeCd = b.smokeReload ?? 0
  const torpFan = isAsashio && b.hp > 0 ? torpedoFan(w, b, target) : []
  const torpOutOfRange =
    isAsashio &&
    !!targetPos &&
    (distToTarget > TORP_RANGE || torpFan.length === 0)
  const torpDisabled =
    !isAsashio ||
    blocked ||
    overlayOpen ||
    b.hp <= 0 ||
    torpCd > 0 ||
    torpFan.length === 0
  const smokeDisabled =
    !isAsashio || blocked || overlayOpen || b.hp <= 0 || smokeCd > 0
  const mySmokeActive =
    isAsashio &&
    (w.smokes ?? []).some((sm) => sm.from === b.slot && sm.age < SMOKE_DURATION)
  const fireDisabled = isDuel
    ? blocked ||
      overlayOpen ||
      b.reload > 0 ||
      b.hp <= 0 ||
      !enemy ||
      enemy.hp <= 0 ||
      outOfRange ||
      tooClose
    : blocked || b.reload > 0 || !w.targets[target]?.hp

  const tStatus = turretStatus(w, b, target)
  const turretCount = TURRET_SPECS[b.ship].length
  const cancelMsg = b.cancelNote
    ? b.cancelNote.reason === 'changed'
      ? '목표가 바뀌어 예약을 취소했어요'
      : b.cancelNote.reason === 'lost'
        ? '목표가 사라져 예약을 취소했어요'
        : b.cancelNote.reason === 'range'
          ? '사거리 밖이라 예약을 취소했어요'
          : '예약 시간이 지나 취소했어요'
    : null

  const now = performance.now()
  const activeAlert: {
    text: string
    tone: string
    danger?: boolean
  } | null = torpThreatText
    ? { text: torpThreatText, tone: 'torp-warn', danger: true }
    : airThreatText
      ? { text: airThreatText, tone: 'air-warn', danger: true }
      : incoming
        ? { text: '적 포탄 접근! 선회로 회피', tone: 'warn', danger: true }
        : photoView
          ? null
          : now < fsTipUntil
            ? {
                text: "브라우저 '공유 → 홈 화면에 추가'로 전체화면을 쓸 수 있어요",
                tone: 'miss',
              }
            : stopped
              ? null
              : rescueNote
                ? { text: rescueNote.text, tone: 'rescue' }
                : room && isDuel && b.hp <= 0 && myOutcome === 'playing'
                  ? { text: '전투 불능 · 아군 관전 중', tone: 'miss' }
                  : notice
                    ? { text: notice.text, tone: notice.tone }
                    : cancelMsg
                      ? { text: cancelMsg, tone: 'glance' }
                      : harborMsg
                        ? { text: harborMsg.text, tone: harborMsg.tone }
                        : null

  const hintBaseEligible =
    !overlayOpen &&
    !photoView &&
    !stopped &&
    !activeAlert &&
    !b.goal &&
    b.speed === 0 &&
    !w.shots.length &&
    !w.airstrikes.length &&
    (isDuel ? w.time < 6 : hit === 0 && b.flight === 0)
  const hintEndAt =
    hintDismissAt !== null
      ? Math.min(hintStartAt + HINT_DURATION_MS, hintDismissAt + HINT_FADE_MS)
      : hintStartAt + HINT_DURATION_MS
  const hintVisible = hintBaseEligible && now < hintEndAt
  const hintFading =
    hintVisible &&
    (hintDismissAt !== null ||
      now >= hintStartAt + HINT_DURATION_MS - HINT_FADE_MS)

  const activeSpec = SHIP_SPECS[bookShip]
  const bookBadge = BOOK_BADGE[bookShip]
  const activePart =
    bookTab !== 'overview' && bookTab !== 'compare'
      ? SHIP_PARTS[bookShip].find((p) => p.id === bookTab)
      : undefined

  const familyInfo = family?.session.info() ?? undefined
  const familyReconnecting = !!family?.reconnecting
  const familyReconnected = !!family && now < family.reconnectedUntil
  if (familyInfo && (familyInfo.phase !== 'playing' || !rescue?.free))
    return (
      <FamilyUI
        info={familyInfo}
        reconnecting={familyReconnecting}
        act={act}
      />
    )
  if (panel === 'rescue' && rescue?.free)
    return (
      <FreeSailUI
        onShore={setAshore}
        hurry={hurry}
        family={familyInfo}
        reconnecting={familyReconnecting}
        reconnected={familyReconnected}
        r={rescue}
        free={rescue.free}
        helm={rescueHelm}
        paused={rescuePaused}
        chart={rescueChart}
        hidden={freeHidden}
        sky={freeSky}
        fresh={freeFresh}
        muted={muted}
        volume={volume}
        reduceFx={reduceFx}
        act={act}
      />
    )
  if (panel === 'rescue')
    return (
      <RescueUI
        r={rescue}
        freeShip={ship}
        helm={rescueHelm}
        paused={rescuePaused}
        chart={rescueChart}
        choosing={rescueChoosing}
        journal={
          rescue?.phase === 'arrived' && rescueClock - rescueArrivedAt > 2.2
        }
        cue={rescueCue}
        tip={rescueTip?.text ?? null}
        muted={muted}
        volume={volume}
        reduceFx={reduceFx}
        act={act}
      />
    )

  if (panel === 'carrier' || panel === 'museum' || wide)
    return (
      <Suspense
        fallback={
          <button
            className="scene-loading"
            onClick={() => (wide ? act('map') : close())}
          >
            준비 중 · 돌아가기
          </button>
        }
      >
        {panel === 'carrier' ? (
          <Carrier
            weather={weather}
            initialMuted={muted || volume <= 0.01}
            onClose={close}
          />
        ) : panel === 'museum' ? (
          <Museum ship={bookShip} onClose={close} />
        ) : (
          <Chart w={w} b={b} target={target} act={act} reduceFx={reduceFx} />
        )}
      </Suspense>
    )

  return (
    <>
      {!photoView && (
        <header>
          <div className="brand">
            <div className="crest">
              <Anchor size={27} />
            </div>
            <div>
              함대 대작전<small>FLEET OPERATIONS</small>
            </div>
          </div>
          <div className="tools">
            {!room && !panel && !isDuel && myOutcome === 'playing' && (
              <button
                type="button"
                className="rescue-entry"
                title="모험 · 등대 너머의 신호"
                onClick={() => act('rescue')}
              >
                <LighthouseIcon />
                모험
              </button>
            )}
            {!room && !panel && myOutcome === 'playing' && (
              <button
                type="button"
                className="flight-entry"
                title="항공모함 출격 훈련 (와스프·다이호·시나노)"
                onClick={() => act('carrier')}
              >
                <Plane />
                항모
              </button>
            )}
            {!room && (
              <div className="ship-wrap">
                <button
                  type="button"
                  className={shipMenu ? 'active' : ''}
                  title={`함선 선택 (${PLAYABLE_SHIPS.length}척)`}
                  aria-expanded={shipMenu}
                  aria-haspopup="menu"
                  onClick={() => act('shipMenu')}
                >
                  <Ship />
                  <span className="btn-label">{mySpec.name} ▾</span>
                </button>
                {shipMenu && (
                  <div className="ship-pop" role="menu" aria-label="함선 선택">
                    {TEAM_SHIPS.map((ids, t) => (
                      <div className="ship-group" key={t}>
                        <small>
                          {t === 0 ? 'A팀' : 'B팀'} ({ids.length}척)
                        </small>
                        {ids.map((id) => (
                          <button
                            key={id}
                            type="button"
                            className={ship === id ? 'active' : ''}
                            onClick={() => act('ship', id)}
                          >
                            <span>{SHIP_MENU_LABEL[id]}</span>
                            <em>
                              {ROLE_BADGE[id].replace(
                                / \((?:1959|미건조)\)/,
                                '',
                              )}
                            </em>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {!room &&
              (isDuel ? (
                <>
                  <button
                    type="button"
                    title="난이도 변경"
                    onClick={() =>
                      act('mode', w.difficulty === 'easy' ? 'normal' : 'easy')
                    }
                  >
                    {w.difficulty === 'easy' ? '초급' : '중급'}
                  </button>
                  <button
                    type="button"
                    title="사격 훈련으로"
                    onClick={() => act('mode', 'training')}
                  >
                    <Target />
                    <span className="btn-label">훈련</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  title="해전 시작"
                  onClick={() => act('mode', 'easy')}
                >
                  <Swords />
                  <span className="btn-label">해전</span>
                </button>
              ))}
            {endpoint && (
              <button
                type="button"
                className="crew-btn"
                onClick={() => act('crew')}
              >
                <Users />
                {room ? room.roomId : '함께하기'}
              </button>
            )}
            {!overlayOpen && myOutcome === 'playing' && (
              <button
                type="button"
                className="view-btn"
                title="화면만 보기"
                aria-label="보기 · 화면만 보기"
                aria-pressed={false}
                onClick={() => act('hudView')}
              >
                <Eye />
              </button>
            )}
            <div className="more-wrap">
              <button
                type="button"
                className={moreMenu ? 'active more-btn' : 'more-btn'}
                title="더보기"
                aria-label="더보기"
                aria-expanded={moreMenu}
                aria-haspopup="dialog"
                aria-controls="more-popover"
                onClick={() => act('moreMenu')}
              >
                <MoreIcon />
                <span className="btn-label">더보기</span>
              </button>
              {moreMenu && (
                <div
                  id="more-popover"
                  className="more-pop"
                  role="dialog"
                  aria-label="더보기 메뉴"
                >
                  <div className="more-grid">
                    <button
                      type="button"
                      title="시간대 변경"
                      onClick={() => {
                        act('time')
                        bumpUi()
                      }}
                    >
                      {dusk ? <Sunset /> : <Sun />}
                      <span className="more-item-text">
                        <span>시간</span>
                        <small>{dusk ? '노을' : '낮'}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      title={`날씨 변경 (${weatherLabel})`}
                      onClick={() => {
                        act('weather')
                        bumpUi()
                      }}
                    >
                      {weather === 'clear' ? (
                        <CloudSun />
                      ) : weather === 'fog' ? (
                        <CloudFog />
                      ) : weather === 'storm' ? (
                        <CloudRain />
                      ) : (
                        <CloudLightning />
                      )}
                      <span className="more-item-text">
                        <span>날씨</span>
                        <small>{weatherLabel}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      title={isFullscreen ? '전체화면 종료' : '전체화면'}
                      onClick={() => act('fullscreen')}
                    >
                      {isFullscreen ? <Minimize2 /> : <Maximize2 />}
                      <span className="more-item-text">
                        <span>{isFullscreen ? '창 모드' : '전체화면'}</span>
                        <small>{isFullscreen ? '켜짐' : '꺼짐'}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      title="조작법"
                      onClick={() => act('help')}
                    >
                      <HelpCircle />
                      <span className="more-item-text">
                        <span>조작법</span>
                        <small>안내서</small>
                      </span>
                    </button>
                  </div>
                  <div className="more-audio">
                    <button
                      type="button"
                      className="mini-btn"
                      title={muted ? '소리 켜기' : '소리 끄기'}
                      onClick={() => {
                        act('mute')
                        bumpUi()
                      }}
                    >
                      {muted || volume <= 0.01 ? (
                        <VolumeX size={16} />
                      ) : (
                        <Volume2 size={16} />
                      )}
                      {muted ? '켜기' : '음소거'}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={muted ? 0 : Math.round(volume * 100)}
                      aria-label="음량"
                      onInput={(e) => {
                        act('volume', Number(e.currentTarget.value) / 100)
                        bumpUi()
                      }}
                      onChange={(e) => {
                        act('volume', Number(e.currentTarget.value) / 100)
                        bumpUi()
                      }}
                    />
                    <span>{muted ? 0 : Math.round(volume * 100)}%</span>
                  </div>
                  <label className="reduce-fx-toggle">
                    <input
                      type="checkbox"
                      checked={reduceFx}
                      onChange={() => {
                        act('reduceFx')
                        bumpUi()
                      }}
                    />
                    흔들림·섬광 줄이기
                  </label>
                </div>
              )}
            </div>
            {!room && (
              <button
                type="button"
                title={stopped ? '계속하기' : '일시정지'}
                aria-label={stopped ? '계속하기' : '일시정지'}
                onClick={() => act('pause')}
              >
                {stopped ? <Play /> : <Pause />}
              </button>
            )}
          </div>
        </header>
      )}
      {photoView && (
        <div className="photo-bar">
          {!room && stopped && (
            <button
              type="button"
              className="photo-pill photo-resume"
              title="계속하기"
              aria-label="계속하기"
              onClick={() => act('pause')}
            >
              <Play size={15} />
              <span>계속</span>
            </button>
          )}
          <button
            type="button"
            className="photo-pill photo-restore"
            title="조작 화면 복원"
            aria-label="보기 복원 · 조작 화면 표시"
            aria-pressed={true}
            onClick={() => act('hudView')}
          >
            <EyeOffIcon />
            <span>보기 복원</span>
          </button>
        </div>
      )}
      {!overlayOpen && !photoView && (
        <div className="objective">
          {isDuel ? (
            <>
              <small>
                {room ? (hasAi ? 'AI 협동 해전' : 'PvP 해전') : '싱글 해전'}{' '}
                &nbsp; · &nbsp; {w.difficulty === 'easy' ? '초급' : '중급'}
              </small>
              <div className="hp-row">
                <span>
                  {mySpec.name}
                  {w.boats.length > 2
                    ? ` (${b.team === 0 ? 'A팀' : 'B팀'})`
                    : ''}
                </span>
                <em>
                  {b.hp} / {b.maxHp}
                </em>
              </div>
              <div className="bars">
                <i className="hp-track">
                  <u
                    className="hp-ally"
                    style={{ width: (b.hp / b.maxHp) * 100 + '%' }}
                  />
                </i>
              </div>
              {w.boats.length > 2 && (
                <div className="tactics team-summary">
                  <span className="tag-ok">
                    A팀
                    {room && team0.length > 0 && humanTeam0.length === 0
                      ? ' AI'
                      : ''}{' '}
                    {team0Alive}/{team0.length}
                  </span>
                  <span className="tag-warn">
                    B팀
                    {room && team1.length > 0 && humanTeam1.length === 0
                      ? ' AI'
                      : ''}{' '}
                    {team1Alive}/{team1.length}
                  </span>
                </div>
              )}
              {enemy && enemySpec && (
                <>
                  <div className="hp-row enemy">
                    <span>
                      {enemySpec.name}
                      {room && enemy.ai !== null ? ' (AI)' : ''}
                    </span>
                    <em>
                      {enemy.hp} / {enemy.maxHp}
                    </em>
                  </div>
                  <div className="bars">
                    <i className="hp-track">
                      <u
                        className="hp-enemy"
                        style={{
                          width: (enemy.hp / enemy.maxHp) * 100 + '%',
                        }}
                      />
                    </i>
                  </div>
                  <div className="tactics">
                    <span>거리 {(distToEnemy * 0.1).toFixed(1)} km</span>
                    {isNormal && (
                      <span
                        className={
                          outOfRange || tooClose ? 'tag-warn' : 'tag-ok'
                        }
                      >
                        {tooClose
                          ? `근접 사각 (<${(minGunRange * 0.1).toFixed(1)})`
                          : outOfRange
                            ? `사거리 밖 (${(maxGunRange * 0.1).toFixed(1)})`
                            : '사정권'}
                      </span>
                    )}
                    {!isCarrier && (
                      <span className={arc === 'broadside' ? 'tag-gold' : ''}>
                        {arcLabel}
                      </span>
                    )}
                    {terrainBlocked && (
                      <span className="tag-warn">산악 차폐</span>
                    )}
                    {smokeOnLine && (
                      <span className="tag-smoke">연막 · 쌍방 명중↓</span>
                    )}
                    {radarTag}
                    {reconTag}
                    {supportTag}
                    {(weather === 'storm' || weather === 'typhoon') && (
                      <span className="tag-warn">
                        {weather === 'typhoon'
                          ? '태풍·표류/산포↑'
                          : '폭풍·산포↑'}
                      </span>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <small>
                {room
                  ? '협동 훈련  ·  ' + w.boats.length + ' / 8'
                  : '사격 훈련'}{' '}
                &nbsp; / &nbsp; 01
              </small>
              <strong>
                해상 표적 맞히기 <em>{hit} / 15</em>
              </strong>
              <div className="bars">
                {w.targets.map((t, i) => (
                  <i key={i}>
                    <u style={{ width: ((3 - t.hp) / 3) * 100 + '%' }} />
                  </i>
                ))}
              </div>
              {(smokeOnLine || radarTag || reconTag || supportTag) && (
                <div className="tactics">
                  {smokeOnLine && (
                    <span className="tag-smoke">연막 · 주포 명중↓</span>
                  )}
                  {radarTag}
                  {reconTag}
                  {supportTag}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {!overlayOpen && activeAlert && (
        <div className={photoView ? 'alerts photo-alerts' : 'alerts'}>
          <div
            className={'alert ' + activeAlert.tone}
            role={activeAlert.danger ? 'alert' : 'status'}
          >
            {activeAlert.danger ? (
              <AlertTriangle size={activeAlert.tone === 'warn' ? 17 : 18} />
            ) : (
              activeAlert.tone === 'rescue' && <LifeBuoy size={18} />
            )}
            {activeAlert.text}
          </div>
        </div>
      )}
      {hintVisible && (
        <div className={hintFading ? 'hint hint-fading' : 'hint'}>
          {isDuel
            ? isCarrier
              ? '적함을 고르고 함재기를 출격시키세요'
              : isNormal
                ? '사정권 안에서 측면을 돌려 일제 사격하세요'
                : '붉은 원을 보고 선회해 포탄을 피하세요'
            : '바다를 눌러 이동 · 드래그로 둘러보기'}
        </div>
      )}
      {!overlayOpen && !photoView && (
        <footer>
          <section className="info">
            <small>
              {mySpec.code} &nbsp; / &nbsp; {mySpec.role}
            </small>
            <b>{mySpec.name}</b>
            <span>
              <Navigation size={15} />{' '}
              {Math.round(
                (b.speed / (SHIP_STATS[b.ship].topSpeed || 1)) *
                  SHIP_SPECS[b.ship].speedKn,
              )}{' '}
              kn &nbsp; · &nbsp;{' '}
              {String(
                ((Math.round((b.yaw * 180) / Math.PI + 90) % 360) + 360) % 360,
              ).padStart(3, '0')}
              °
            </span>
          </section>
          <nav
            className={
              isAsashio || hasRadar || hasRecon || isCarrier
                ? 'has-dd-tools'
                : undefined
            }
          >
            <button title="함선 대백과" onClick={() => act('book')}>
              <BookOpen />
              대백과
            </button>
            <button
              title="기관 정지"
              onClick={() => act('stop')}
              disabled={blocked}
            >
              <Square />
              정지
            </button>
            <div className="fire-wrap">
              {!isCarrier && (
                <div className="turret-hud" aria-live="polite">
                  <span className="turret-dots" title="포탑 조준 상태">
                    {Array.from({ length: turretCount }, (_, i) => {
                      const cls = tStatus.ready.includes(i)
                        ? 'ready'
                        : tStatus.reachable.includes(i)
                          ? 'turning'
                          : 'blocked'
                      return <span key={i} className={'turret-dot ' + cls} />
                    })}
                  </span>
                  {tStatus.turning && (
                    <span className="turret-label">포탑이 돌고 있어요</span>
                  )}
                  {tStatus.queued && (
                    <span className="queue-track">
                      <span
                        className="queue-fill"
                        style={{
                          width:
                            Math.max(
                              0,
                              Math.min(100, (tStatus.ttl / QUEUE_TTL) * 100),
                            ) + '%',
                        }}
                      />
                    </span>
                  )}
                </div>
              )}
              <button
                className={
                  'fire' +
                  (isCarrier ? ' launch' : tStatus.queued ? ' queued' : '')
                }
                onClick={() => act('fire')}
                disabled={fireDisabled}
              >
                {isCarrier ? <Plane /> : <Crosshair />}
                {b.reload > 0
                  ? Math.ceil(b.reload) + '초'
                  : outOfRange
                    ? '사거리 밖'
                    : tooClose
                      ? '근접 사각'
                      : isCarrier
                        ? '함재기 출격'
                        : tStatus.queued
                          ? '발사 예약됨'
                          : '주포 발사'}
              </button>
            </div>
            {isAsashio && (
              <>
                <button
                  className="dd-btn torp-btn"
                  title={`어뢰 3발 발사 (사거리 ${(TORP_RANGE * 0.1).toFixed(0)}km · 재장전 ${TORP_RELOAD}초 · 단축키 T)`}
                  onClick={() => act('torpedo')}
                  disabled={torpDisabled}
                >
                  <TorpedoIcon />
                  <span>어뢰</span>
                  <span
                    className={
                      'btn-meta' +
                      (torpCd > 0
                        ? ' meta-cd'
                        : torpOutOfRange || !targetPos
                          ? ' meta-warn'
                          : '')
                    }
                  >
                    {torpCd > 0
                      ? `${Math.ceil(torpCd)}초`
                      : !targetPos
                        ? '표적 없음'
                        : torpOutOfRange
                          ? `${(TORP_RANGE * 0.1).toFixed(0)}km 밖`
                          : `${(TORP_RANGE * 0.1).toFixed(0)}km`}
                  </span>
                  {torpCd > 0 && (
                    <span className="cd-bar" aria-hidden="true">
                      <span
                        style={{
                          width:
                            Math.max(
                              0,
                              Math.min(
                                100,
                                ((TORP_RELOAD - torpCd) / TORP_RELOAD) * 100,
                              ),
                            ) + '%',
                        }}
                      />
                    </span>
                  )}
                </button>
                <button
                  className={
                    'dd-btn smoke-btn' + (mySmokeActive ? ' smoke-active' : '')
                  }
                  title={`연막 전개 (${SMOKE_DURATION}초 지속 · 재장전 ${SMOKE_RELOAD}초 · 단축키 G)`}
                  onClick={() => act('smoke')}
                  disabled={smokeDisabled}
                >
                  <SmokeIcon />
                  <span>연막</span>
                  <span
                    className={'btn-meta' + (smokeCd > 0 ? ' meta-cd' : '')}
                  >
                    {smokeCd > 0 ? `${Math.ceil(smokeCd)}초` : '준비'}
                  </span>
                  {smokeCd > 0 && (
                    <span className="cd-bar" aria-hidden="true">
                      <span
                        style={{
                          width:
                            Math.max(
                              0,
                              Math.min(
                                100,
                                ((SMOKE_RELOAD - smokeCd) / SMOKE_RELOAD) * 100,
                              ),
                            ) + '%',
                        }}
                      />
                    </span>
                  )}
                </button>
              </>
            )}
            {hasRadar && (
              <button
                className={
                  'dd-btn radar-btn' + (b.radar > 0 ? ' radar-active' : '')
                }
                title={`레이더 작동 (${RADAR_DURATION}초 · 켠 뒤 ${RADAR_RELOAD}초마다 · ${(ESCORT_RADAR_RADIUS * 0.1).toFixed(1)}km 안의 아군과 공유 · 단축키 E)`}
                aria-label={radarText}
                onClick={() => act('radar')}
                disabled={
                  blocked ||
                  overlayOpen ||
                  b.hp <= 0 ||
                  b.radar > 0 ||
                  b.radarCd > 0
                }
              >
                <RadarIcon />
                <span>레이더</span>
                <span
                  className={
                    'btn-meta' +
                    (b.radar <= 0 && b.radarCd > 0 ? ' meta-cd' : '')
                  }
                >
                  {b.radar > 0
                    ? `${Math.ceil(b.radar)}초`
                    : b.radarCd > 0
                      ? `${Math.ceil(b.radarCd)}초`
                      : '(E)'}
                </span>
                {(b.radar > 0 || b.radarCd > 0) && (
                  <span className="cd-bar" aria-hidden="true">
                    <span
                      style={{
                        width:
                          (b.radar > 0
                            ? b.radar / RADAR_DURATION
                            : 1 - b.radarCd / (RADAR_RELOAD - RADAR_DURATION)) *
                            100 +
                          '%',
                      }}
                    />
                  </span>
                )}
              </button>
            )}
            {isCarrier && (
              <button
                className={'dd-btn kind-btn' + (diving ? ' kind-dive' : '')}
                title="다음 출격 기종 바꾸기: 뇌격(어뢰) ↔ 급강하(폭탄) · 단축키 T"
                aria-label={
                  diving
                    ? '급강하 (T) · 뇌격으로 바꾸기'
                    : '뇌격 (T) · 급강하로 바꾸기'
                }
                onClick={() => act('strikeKind')}
                disabled={blocked || overlayOpen || b.hp <= 0}
              >
                {diving ? <ChevronsDown /> : <TorpedoIcon />}
                <span>{diving ? '급강하' : '뇌격'}</span>
                <span className="btn-meta">(T)</span>
              </button>
            )}
            {isCarrier && (
              <SupportButton
                cls="cap-btn"
                icon={<Shield />}
                prefix={b.ship === 'shinano' ? '지원 갑판 · ' : '전투기 '}
                label="엄호"
                hint={`전투기 엄호 (${CAP_DURATION}초 · 부른 뒤 ${CAP_RELOAD}초마다 · ${(CAP_RADIUS * 0.1).toFixed(1)}km 안의 적 함재기를 막아요 · 단축키 E)`}
                active={b.cap}
                cd={b.capCd}
                duration={CAP_DURATION}
                reload={CAP_RELOAD}
                disabled={blocked || overlayOpen || b.hp <= 0}
                onUse={() => act('cap')}
              />
            )}
            {hasRecon && (
              <SupportButton
                cls="recon-btn"
                icon={<Binoculars />}
                prefix="수상기 "
                label="정찰"
                hint={`수상기 3기 정찰 (${RECON_DURATION}초 · 부른 뒤 ${RECON_RELOAD}초마다 · 찾아낸 적을 우리 편 모두가 더 정확히 겨눠요 · 단축키 E)`}
                active={b.recon}
                cd={b.reconCd}
                duration={RECON_DURATION}
                reload={RECON_RELOAD}
                disabled={blocked || overlayOpen || b.hp <= 0}
                onUse={() => act('recon')}
              />
            )}
            {hasScout && (
              <button
                onClick={() => act('scout')}
                disabled={blocked || b.flight > 0}
              >
                <Plane />
                {b.flight > 0 ? Math.ceil(b.flight) + '초' : '수상기'}
              </button>
            )}
            <button onClick={() => act('map')}>
              <Map />
              해도
            </button>
          </nav>
          <section className="radar">
            <div className="north">N</div>
            <div
              className="plot"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                act('sail', [
                  ((e.clientX - r.left) / r.width - 0.5) * lim * 2,
                  ((e.clientY - r.top) / r.height - 0.5) * lim * 2,
                ])
              }}
            >
              <svg
                className="chart-svg"
                viewBox={`${-lim} ${-lim} ${lim * 2} ${lim * 2}`}
                aria-hidden="true"
              >
                {isDuel &&
                  DUEL_CONTOURS.map((c, idx) => (
                    <polygon
                      key={idx}
                      points={c.pts}
                      fill={c.harbor ? '#467458' : '#3a6650'}
                      stroke="#60c8c8"
                      strokeWidth={6}
                    />
                  ))}
                {isDuel && (
                  <g>
                    <circle
                      cx={HARBOR_ZONE.x}
                      cy={HARBOR_ZONE.z}
                      r={HARBOR_ZONE.r}
                      fill="#2ec49222"
                      stroke="#55eba8cc"
                      strokeWidth={3}
                      strokeDasharray="8 6"
                    />
                    <path
                      d={`M ${HARBOR_ZONE.x - 7} ${HARBOR_ZONE.z} H ${HARBOR_ZONE.x + 7} M ${HARBOR_ZONE.x} ${HARBOR_ZONE.z - 7} V ${HARBOR_ZONE.z + 7}`}
                      stroke="#a4ffda"
                      strokeWidth={3}
                    />
                  </g>
                )}
                {isNormal && b.hp > 0 && (
                  <>
                    <circle
                      cx={b.x}
                      cy={b.z}
                      r={maxGunRange}
                      fill="none"
                      stroke="#ffcf6866"
                      strokeWidth={3}
                      strokeDasharray="10 8"
                    />
                    {minGunRange > 0 && (
                      <circle
                        cx={b.x}
                        cy={b.z}
                        r={minGunRange}
                        fill="none"
                        stroke="#ff7c6688"
                        strokeWidth={2.5}
                        strokeDasharray="6 6"
                      />
                    )}
                  </>
                )}
                {isAsashio && b.hp > 0 && (
                  <circle
                    cx={b.x}
                    cy={b.z}
                    r={TORP_RANGE}
                    fill="none"
                    stroke="#66e5ff55"
                    strokeWidth={2.5}
                    strokeDasharray="6 8"
                  />
                )}
                {w.boats.map(
                  (o) =>
                    o.hp > 0 &&
                    o.radar > 0 && (
                      <circle
                        key={'rd-' + o.slot}
                        cx={o.x}
                        cy={o.z}
                        r={ESCORT_RADAR_RADIUS}
                        fill={o.team === b.team ? '#4ff5d21f' : '#ff9a7a1f'}
                        stroke={o.team === b.team ? '#4ff5d2' : '#ff9a7a'}
                        strokeWidth={3}
                      />
                    ),
                )}
                {w.reconPlanes
                  .filter((p) => p.team === b.team)
                  .map((p) => (
                    <circle
                      key={'rc-' + p.id}
                      cx={p.x}
                      cy={p.z}
                      r={RECON_RADIUS}
                      fill="#8fd0ff14"
                      stroke="#8fd0ff88"
                      strokeWidth={2}
                      strokeDasharray="4 8"
                    />
                  ))}
                {(w.smokes ?? []).map((sm, idx) => (
                  <circle
                    key={'sm-' + idx}
                    cx={sm.x}
                    cy={sm.z}
                    r={sm.radius}
                    fill="#d8e8f244"
                    stroke="#d8e8f299"
                    strokeWidth={2}
                  />
                ))}
                {(w.torpedoes ?? [])
                  .filter((t) => !t.resolved)
                  .map((t, idx) => {
                    const spd = Math.hypot(t.vx, t.vz) || 1
                    const ux = t.vx / spd
                    const uz = t.vz / spd
                    const hostile = t.team !== b.team
                    return (
                      <line
                        key={'tp-' + idx}
                        x1={t.x - ux * 10}
                        y1={t.z - uz * 10}
                        x2={t.x + ux * 6}
                        y2={t.z + uz * 6}
                        stroke={hostile ? '#ff5c4d' : '#6df0ff'}
                        strokeWidth={hostile ? 4.5 : 3.5}
                        strokeLinecap="round"
                      />
                    )
                  })}
                {w.airstrikes
                  .filter((a) => !a.resolved)
                  .map((a) => {
                    const p = airstrikePosition(a)
                    const color = a.team !== b.team ? '#ff5c4d' : '#ffe08a'
                    return (
                      <g key={'as-' + a.id}>
                        <line
                          x1={p.x}
                          y1={p.z}
                          x2={a.tx}
                          y2={a.tz}
                          stroke={color}
                          strokeOpacity={0.6}
                          strokeWidth={2.5}
                          strokeDasharray="5 6"
                        />
                        <circle cx={p.x} cy={p.z} r={7} fill={color} />
                      </g>
                    )
                  })}
              </svg>
              {!isDuel &&
                w.targets.map(
                  (t, i) =>
                    t.hp > 0 && (
                      <button
                        aria-label={'표적 ' + (i + 1)}
                        key={i}
                        className={target === i ? 'picked' : ''}
                        onClick={(e) => {
                          e.stopPropagation()
                          act('aim', i)
                        }}
                        style={{
                          left: 50 + (t.x / lim) * 50 + '%',
                          top: 50 + (t.z / lim) * 50 + '%',
                        }}
                      />
                    ),
                )}
              {isDuel &&
                w.shots
                  .filter(
                    (s) =>
                      !s.resolved && s.team !== b.team && s.caliber === 'main',
                  )
                  .map((s, i) => (
                    <span
                      key={i}
                      className="incoming-dot"
                      style={{
                        left: 50 + (s.tx / lim) * 50 + '%',
                        top: 50 + (s.tz / lim) * 50 + '%',
                      }}
                    />
                  ))}
              {w.boats.map((p) => {
                const isFoe = p.team !== b.team
                if (isDuel && isFoe && p.hp <= 0) return null
                return isFoe ? (
                  <button
                    key={p.slot}
                    aria-label={
                      '적함 ' +
                      SHIP_SPECS[p.ship].name +
                      (room && p.ai !== null ? ' (AI)' : '')
                    }
                    className={
                      'enemy-mark' + (target === p.slot ? ' picked' : '')
                    }
                    onClick={(e) => {
                      e.stopPropagation()
                      act('aim', p.slot)
                    }}
                    style={{
                      left: 50 + (p.x / lim) * 50 + '%',
                      top: 50 + (p.z / lim) * 50 + '%',
                    }}
                  >
                    <Navigation
                      size={15}
                      fill="#ff6f5b"
                      color="#ffd4cc"
                      style={{
                        position: 'static',
                        transform:
                          'rotate(' + (45 + (p.yaw * 180) / Math.PI) + 'deg)',
                      }}
                    />
                  </button>
                ) : (
                  <Navigation
                    key={p.slot}
                    size={15}
                    fill={p === b ? 'white' : 'cyan'}
                    style={{
                      left: 50 + (p.x / lim) * 50 + '%',
                      top: 50 + (p.z / lim) * 50 + '%',
                      transform:
                        'translate(-50%,-50%) rotate(' +
                        (45 + (p.yaw * 180) / Math.PI) +
                        'deg)',
                    }}
                  />
                )
              })}
            </div>
          </section>
        </footer>
      )}
      {panel === 'book' && (
        <div
          className="book-shell"
          data-pins={bookPins ? 'on' : 'off'}
          data-info={bookInfoOpen ? 'open' : 'closed'}
          role="region"
          aria-label="함선 대백과"
        >
          <div
            className="book-topbar"
            role="toolbar"
            aria-label="함선 대백과 도구"
          >
            <div className="book-title">
              <span className="book-kicker">함선 대백과</span>
              <span className="book-ship-name">
                {SHIP_MENU_LABEL[bookShip]}
                {activePart
                  ? ` · ${activePart.label}`
                  : bookTab === 'compare'
                    ? ' · 비교'
                    : ''}
              </span>
            </div>
            <div className="book-actions">
              <button
                type="button"
                className={
                  'book-btn book-info-btn' + (bookInfoOpen ? ' active' : '')
                }
                aria-expanded={bookInfoOpen}
                aria-controls="book-info-panel"
                aria-label="함선 설명"
                title={bookInfoOpen ? '설명 접기' : '설명 열기'}
                onClick={() => act('bookInfo')}
              >
                <BookOpen />
                <span>설명</span>
              </button>
              {!room && (
                <button
                  type="button"
                  className="book-btn tour-entry"
                  aria-label="3D 전시실 열기"
                  title={`3D 전시실 · ${PLAYABLE_SHIPS.length}척 비교와 단면`}
                  onClick={() => act('museum')}
                >
                  <Ship />
                  <span>3D 전시실</span>
                </button>
              )}
              <button
                type="button"
                className="book-btn book-reset-btn"
                aria-label="전경 초기화"
                title="전경으로 초기화"
                onClick={() => act('part', 'overview')}
              >
                <RotateCcw />
                <span className="book-btn-label">전경</span>
              </button>
              <button
                type="button"
                className={
                  'book-btn book-pins-btn' + (bookPins ? ' active' : '')
                }
                aria-pressed={bookPins}
                aria-label={bookPins ? '부위 핀 숨기기' : '부위 핀 보이기'}
                title={bookPins ? '부위 핀 숨기기' : '부위 핀 보이기'}
                onClick={() => act('bookPins')}
              >
                <PinIcon off={!bookPins} />
                <span className="book-btn-label">핀</span>
              </button>
              <button
                type="button"
                className="book-btn book-close-btn"
                aria-label="함선 대백과 닫기"
                title="함선 대백과 닫기"
                onClick={close}
              >
                <X />
              </button>
            </div>
          </div>

          <div className="book-stage">
            {bookInfoOpen && (
              <aside
                id="book-info-panel"
                className="book book-drawer"
                aria-label="함선 상세 설명"
              >
                <div className="book-drawer-head">
                  <small>
                    함선 대백과 ·{' '}
                    {bookTab === 'compare'
                      ? '제원 비교'
                      : `${activeSpec.en} (${activeSpec.year})`}
                  </small>
                  <div className="book-drawer-head-actions">
                    {(activePart || bookTab === 'compare') && (
                      <button
                        type="button"
                        className="book-mini-btn"
                        aria-label="전경 전체 보기"
                        title="전경으로 돌아가고 설명 접기"
                        onClick={() => {
                          act('bookInfo', false)
                          act('part', 'overview')
                        }}
                      >
                        전체 보기
                      </button>
                    )}
                    <button
                      type="button"
                      className="book-mini-btn"
                      aria-label="패널 접기"
                      title="설명 접기"
                      onClick={() => act('bookInfo', false)}
                    >
                      접기
                    </button>
                  </div>
                </div>

                <div
                  ref={bookTabs}
                  className="book-switch"
                  role="group"
                  aria-label="함선 전환 및 비교"
                >
                  {PLAYABLE_SHIPS.map((id) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={bookTab !== 'compare' && bookShip === id}
                      className={
                        bookTab !== 'compare' && bookShip === id ? 'active' : ''
                      }
                      onClick={() => act('bookShip', id)}
                    >
                      {SHIP_MENU_LABEL[id]}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={bookTab === 'compare'}
                    className={bookTab === 'compare' ? 'active' : ''}
                    onClick={() => act('part', 'compare')}
                  >
                    함선 비교
                  </button>
                </div>

                {bookTab === 'compare' ? (
                  <div className="compare">
                    <div className="cmp-roles">
                      {PLAYABLE_SHIPS.map((id) => (
                        <span
                          key={id}
                          className={
                            SHIP_STATS[id].team === 0 ? 'role-a' : 'role-b'
                          }
                        >
                          <b>{SHIP_MENU_LABEL[id]}</b>
                          {ROLE_BADGE[id]}
                        </span>
                      ))}
                    </div>
                    {(
                      [
                        [
                          '전장',
                          290,
                          (id: ShipClass) => SHIP_SPECS[id].lengthM,
                          (id: ShipClass) => `${SHIP_SPECS[id].lengthM}m`,
                        ],
                        [
                          '속력',
                          38,
                          (id: ShipClass) => SHIP_SPECS[id].speedKn,
                          (id: ShipClass) => `${SHIP_SPECS[id].speedKn}kn`,
                        ],
                        [
                          '주포 포탑',
                          6,
                          (id: ShipClass) => SHIP_STATS[id].turrets.length,
                          (id: ShipClass) =>
                            isCarrierClass(id)
                              ? '함재기로 공격'
                              : `${SHIP_STATS[id].turrets.length}기`,
                        ],
                        [
                          '게임 대공 방어',
                          2.5,
                          (id: ShipClass) => SHIP_STATS[id].aaPower,
                          (id: ShipClass) => SHIP_STATS[id].aaPower.toFixed(1),
                        ],
                        [
                          '게임 사거리 (항모는 함재기)',
                          32,
                          (id: ShipClass) => mainRange(id) / 10,
                          (id: ShipClass) =>
                            `${(mainRange(id) / 10).toFixed(1)}km`,
                        ],
                      ] as const
                    ).map(([label, maxVal, getter, fmtVal]) => (
                      <div key={label} className="cmp-block">
                        <span className="cmp-title">{label}</span>
                        <div className="cmp-grid">
                          {PLAYABLE_SHIPS.map((id) => {
                            const val = getter(id)
                            const isTeamA = SHIP_STATS[id].team === 0
                            return (
                              <div key={id} className="cmp-item">
                                <i className="cmp-bar">
                                  <u
                                    className={isTeamA ? 'hp-ally' : 'hp-enemy'}
                                    style={{
                                      width: (val / maxVal) * 100 + '%',
                                    }}
                                  />
                                </i>
                                <small>
                                  {SHIP_MENU_LABEL[id]} {fmtVal(id)}
                                </small>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                    <div className="book-badges">
                      <span className="era-badge era-postwar">
                        HMS 타이거: 전후 취역 (1959) · 2차대전 실전 미참가
                      </span>
                      <span className="era-badge era-dd">
                        아사시오: 3발 부채꼴 어뢰 (21km) · 연막 전개 가능
                      </span>
                      <span className="era-badge era-dd">
                        미즈호: 수상기 3기 정찰 · 우리 편 조준을 도와요
                      </span>
                      <span className="era-badge era-dd">
                        시나노: 8.5km 안의 아군 재장전 35% 가속
                      </span>
                      <span className="era-badge era-dd">
                        후소: 356mm 6포탑(12문) · 중앙 3·4번 포탑은 측면 전용
                      </span>
                      <span className="era-badge era-planned">
                        몬태나 (BB-67): 미건조 계획 전함 · 16인치 4포탑(12문) ·
                        두꺼운 장갑
                      </span>
                    </div>
                    <p className="cmp-note cmp-duo">
                      <b>
                        아이오와(고속) vs 워싱턴(호위·레이더) vs
                        몬태나(계획함·중장갑)
                      </b>
                      <br />
                      아이오와는 빠르고, 워싱턴은 레이더로 가까운 친구를
                      도와요. 실제로 지어지지 못한 계획함 몬태나는 느리게
                      돌지만 두꺼운 장갑과 앞뒤 대칭 4포탑으로 묵직하게
                      맞서요.
                    </p>
                    <p className="cmp-note">
                      실제 제원은 각 함선 기준 연도 기록(몬태나는 미건조 계획
                      제원)이며, 게임 사거리·재장전은 짧은 해전 템포에 맞춰
                      조정한 수치예요.
                    </p>
                    <div className="book-sources">
                      {PLAYABLE_SHIPS.flatMap(
                        (id) => SHIP_SPECS[id].sources,
                      ).map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {src.label}
                        </a>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <h2>
                      {activePart
                        ? activePart.title
                        : `${SHIP_MENU_LABEL[bookShip]} (${activeSpec.year})`}
                    </h2>
                    <div className="book-badges">
                      <span className="era-badge era-role">
                        {ROLE_BADGE[bookShip]}
                      </span>
                      {bookBadge && (
                        <span className={'era-badge ' + bookBadge[0]}>
                          {bookBadge[1]}
                        </span>
                      )}
                      <div className="spec-chip">
                        {activePart
                          ? activePart.spec
                          : `전장 ${activeSpec.lengthM}m · 전폭 ${activeSpec.beamM}m · 만재 ${activeSpec.displacementT.toLocaleString()}t · ${activeSpec.speedKn}kn`}
                      </div>
                    </div>
                    <p>
                      {activePart
                        ? activePart.desc
                        : `${activeSpec.mainGuns}. ${activeSpec.armorNote}. 배 위의 부위 핀을 누르면 해당 부위가 중앙으로 확대돼요.`}
                    </p>
                    <div
                      className="tabs part-tabs"
                      role="tablist"
                      aria-label="함선 부위 선택"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={bookTab === 'overview'}
                        className={bookTab === 'overview' ? 'active' : ''}
                        onClick={() => act('part', 'overview')}
                      >
                        전경
                      </button>
                      {SHIP_PARTS[bookShip].map((part) => (
                        <button
                          type="button"
                          role="tab"
                          key={part.id}
                          aria-selected={bookTab === part.id}
                          className={bookTab === part.id ? 'active' : ''}
                          onClick={() => act('part', part.id)}
                        >
                          {part.label}
                        </button>
                      ))}
                    </div>
                    <div className="book-sources">
                      {activeSpec.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {src.label}
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </aside>
            )}
            <div className="book-frame" aria-hidden="true" />
          </div>

          <p className="book-hint">
            {bookPins
              ? '배를 누르면 가까이 · 동그라미를 누르면 설명'
              : '배를 누르면 가까이 · 핀을 켜면 부위 표시'}
          </p>
        </div>
      )}
      {stopped && !overlayOpen && !photoView && myOutcome === 'playing' && (
        <button className="resume" onClick={() => act('pause')}>
          <Play />
          관찰 중 · 계속하기
        </button>
      )}
      {(myOutcome !== 'playing' ||
        lobbyOpen ||
        panel === 'help' ||
        panel === 'crew') && (
        <div
          className={
            crewFormOpen
              ? 'shade crew-shade'
              : lobbyModalOpen
                ? 'shade lobby-shade'
                : 'shade'
          }
        >
          <section className={lobbyModalOpen ? 'modal lobby-modal' : 'modal'}>
            {myOutcome !== 'playing' ? (
              isDuel ? (
                <>
                  {myOutcome === 'win' ? (
                    <Check />
                  ) : (
                    <AlertTriangle color="#ff8e7a" />
                  )}
                  <h2>
                    {myOutcome === 'win'
                      ? '해전 승리!'
                      : myOutcome === 'draw'
                        ? '동시 전투 불능!'
                        : '전투 불능'}
                  </h2>
                  <p>
                    {myOutcome === 'win'
                      ? w.boats.length > 2
                        ? '적 함대를 제압했어요.'
                        : (enemySpec
                            ? withObjectMark(enemySpec.name)
                            : '적함을') + ' 제압했어요.'
                      : myOutcome === 'draw'
                        ? '양측이 동시에 전투력을 잃었어요.'
                        : '다음에는 붉은 예고 원을 보고 선회해 보세요.'}
                  </p>
                  <p className="summary">
                    명중 {b.score}발 · 남은 내구도 {b.hp} · {Math.round(w.time)}
                    초
                  </p>
                  {w.boats.some((o) => o.hp <= 0) && (
                    <p className="rescue-line">
                      <LifeBuoy size={16} />
                      구명보트 진수 · 승무원 구조 완료!
                    </p>
                  )}
                  <div className="reselect-box">
                    <small>다음 판 함선 선택</small>
                    <div className="join-grid">
                      {PLAYABLE_SHIPS.map((id) => (
                        <button
                          type="button"
                          key={id}
                          className={
                            (room ? b.ship : ship) === id ? 'active' : ''
                          }
                          onClick={() => {
                            if (room) room.send('ship', id)
                            else {
                              ship = id
                              refresh((n) => n + 1)
                            }
                          }}
                        >
                          {SHIP_MENU_LABEL[id]}
                        </button>
                      ))}
                    </div>
                    {room && (
                      <div className="reselect-roster">
                        <span>
                          <b>A팀</b>:{' '}
                          {humanTeam0.length > 0
                            ? humanTeam0
                                .map(
                                  (o) =>
                                    SHIP_MENU_LABEL[o.ship] +
                                    (o.slot === b.slot ? '(나)' : ''),
                                )
                                .join(' · ')
                            : humans.length > 0
                              ? `AI 함대 ${aiCount}척 자동 편성`
                              : '비어 있음'}
                        </span>
                        <span>
                          <b>B팀</b>:{' '}
                          {humanTeam1.length > 0
                            ? humanTeam1
                                .map(
                                  (o) =>
                                    SHIP_MENU_LABEL[o.ship] +
                                    (o.slot === b.slot ? '(나)' : ''),
                                )
                                .join(' · ')
                            : humans.length > 0
                              ? `AI 함대 ${aiCount}척 자동 편성`
                              : '비어 있음'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="modal-actions">
                    {room ? (
                      isHost ? (
                        <>
                          <button
                            className="accent-btn"
                            onClick={() => room?.send('again')}
                          >
                            <RotateCcw />
                            다시 대결
                          </button>
                          <button onClick={() => room?.send('lobby')}>
                            <Users />
                            대기실로
                          </button>
                          <button onClick={leaveRoom}>나가기</button>
                        </>
                      ) : (
                        <>
                          <span className="spec-chip">
                            방장이 다음 판을 준비 중이에요
                          </span>
                          <button onClick={leaveRoom}>나가기</button>
                        </>
                      )
                    ) : (
                      <>
                        <button onClick={() => act('again')}>
                          <RotateCcw />
                          다시 도전
                        </button>
                        {myOutcome === 'win' && w.difficulty === 'easy' && (
                          <button
                            className="accent-btn"
                            onClick={() => act('mode', 'normal')}
                          >
                            <Swords />
                            중급 도전
                          </button>
                        )}
                        <button onClick={() => act('mode', 'training')}>
                          <Target />
                          훈련으로
                        </button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <Check />
                  <h2>모든 표적 명중!</h2>
                  <p>내가 맞힌 포탄은 {b.score}발이에요.</p>
                  <div className="reselect-box">
                    <small>다음 판 함선 선택</small>
                    <div className="join-grid">
                      {PLAYABLE_SHIPS.map((id) => (
                        <button
                          type="button"
                          key={id}
                          className={
                            (room ? b.ship : ship) === id ? 'active' : ''
                          }
                          onClick={() => {
                            if (room) room.send('ship', id)
                            else {
                              ship = id
                              refresh((n) => n + 1)
                            }
                          }}
                        >
                          {SHIP_MENU_LABEL[id]}
                        </button>
                      ))}
                    </div>
                    {room && (
                      <div className="reselect-roster">
                        <span>
                          <b>참가 함대</b>:{' '}
                          {humans
                            .map(
                              (o) =>
                                SHIP_MENU_LABEL[o.ship] +
                                (o.slot === b.slot ? '(나)' : ''),
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="modal-actions">
                    <button onClick={() => act('again')}>
                      <RotateCcw />
                      다시 훈련하기
                    </button>
                    {room && <button onClick={leaveRoom}>나가기</button>}
                  </div>
                </>
              )
            ) : lobbyOpen && room ? (
              <div className="lobby">
                <div className="lobby-body">
                  <small>PvP / AI 협동 대기실 · {humans.length} / 8</small>
                  <h2>방 번호 {room.roomId}</h2>
                  <div className="lobby-row">
                    <span>난이도</span>
                    {isHost ? (
                      <div className="join-row">
                        <button
                          className={w.difficulty === 'easy' ? 'active' : ''}
                          onClick={() => room?.send('difficulty', 'easy')}
                        >
                          초급
                        </button>
                        <button
                          className={w.difficulty === 'normal' ? 'active' : ''}
                          onClick={() => room?.send('difficulty', 'normal')}
                        >
                          중급
                        </button>
                      </div>
                    ) : (
                      <span className="spec-chip">
                        {w.difficulty === 'easy' ? '초급' : '중급'}
                      </span>
                    )}
                  </div>
                  <div className="lobby-row">
                    <span>날씨</span>
                    {isHost ? (
                      <div className="join-row">
                        {(
                          [
                            ['clear', '맑음'],
                            ['fog', '안개'],
                            ['storm', '폭풍'],
                            ['typhoon', '태풍'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            className={weather === id ? 'active' : ''}
                            onClick={() => room?.send('weather', id)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="spec-chip">
                        {weather === 'clear'
                          ? '맑음'
                          : weather === 'fog'
                            ? '안개'
                            : weather === 'storm'
                              ? '폭풍우'
                              : '태풍'}
                      </span>
                    )}
                  </div>
                  <div className="lobby-teams">
                    {([0, 1] as const).map((t) => {
                      const list = t === 0 ? humanTeam0 : humanTeam1
                      return (
                        <div key={t} className="team-col">
                          <b>
                            {t === 0 ? 'A팀' : 'B팀'} ({list.length}/
                            {TEAM_CAP[t]})
                          </b>
                          {list.map((o) => (
                            <div key={o.slot} className="team-member">
                              {SHIP_SPECS[o.ship].name}
                              {o.slot === b.slot ? ' (나)' : ''}
                              {o.slot === w.hostSlot ? ' (방장)' : ''}
                            </div>
                          ))}
                          {list.length === 0 &&
                            (humans.length > 0 ? (
                              <div className="team-ai">
                                AI 함대 {aiCount}척 자동 편성
                              </div>
                            ) : (
                              <div className="team-empty">비어 있음</div>
                            ))}
                        </div>
                      )
                    })}
                  </div>
                  {isPveReady && (
                    <div className="pve-banner">
                      AI 협동전 · {humanTeam0.length > 0 ? 'A팀' : 'B팀'}(
                      {humans.length}) vs{' '}
                      {humanTeam0.length > 0 ? 'B팀' : 'A팀'} AI({aiCount})
                    </div>
                  )}
                  <div className="join-opts">
                    <small>내 함선 (A팀 / B팀)</small>
                    <div className="join-grid">
                      {PLAYABLE_SHIPS.map((id) => (
                        <button
                          key={id}
                          className={b.ship === id ? 'active' : ''}
                          onClick={() => room?.send('ship', id)}
                        >
                          {SHIP_MENU_LABEL[id]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="join-opts">
                    <small>내 팀</small>
                    <div className="join-row">
                      <button
                        className={b.team === 0 ? 'active' : ''}
                        disabled={
                          b.team !== 0 && humanTeam0.length >= TEAM_CAP[0]
                        }
                        onClick={() => room?.send('team', 0)}
                      >
                        A팀
                      </button>
                      <button
                        className={b.team === 1 ? 'active' : ''}
                        disabled={
                          b.team !== 1 && humanTeam1.length >= TEAM_CAP[1]
                        }
                        onClick={() => room?.send('team', 1)}
                      >
                        B팀
                      </button>
                    </div>
                  </div>
                  {!isHost && (
                    <p className="cmp-note">
                      방장이 전투를 시작할 때까지 기다려 주세요.
                    </p>
                  )}
                </div>
                <div className="modal-actions">
                  {isHost && (
                    <button
                      className="accent-btn"
                      disabled={humans.length < 1}
                      onClick={() => room?.send('start')}
                    >
                      <Swords />
                      {isPveReady ? '전투 시작 (AI 협동)' : '전투 시작'}
                    </button>
                  )}
                  <button onClick={leaveRoom}>나가기</button>
                </div>
              </div>
            ) : (
              <>
                <button className="close" title="닫기" onClick={close}>
                  <X />
                </button>
                {panel === 'help' ? (
                  <>
                    <small>함장 안내서</small>
                    <h2>사격 훈련과 해전</h2>
                    {!room && (
                      <p>
                        훈련 화면의 <b>모험</b>을 누르면 등대 너머의 작은 배를
                        찾아 함께 항구로 돌아와요. <b>자유 항해</b>에서는 지금
                        고른 배로 마음껏 둘러봐요. 시간제한과 전투가 없어요.
                      </p>
                    )}
                    {!room && (
                      <p>
                        <b>항모</b>에서 와스프·다이호·시나노 출격 훈련을 시작해요.
                        함선 {PLAYABLE_SHIPS.length}척을 구석구석 살펴보려면{' '}
                        <b>대백과 → 3D 전시실</b>을 눌러요. 돌아올 때까지 혼자
                        하던 전투는 멈춰요.
                      </p>
                    )}
                    <p>
                      <b>해도</b>에서 항로와 날씨를 확인해요. 해도를 보는
                      동안에도 바다에서는 시간이 흘러요.
                    </p>
                    <p>
                      오른쪽 위 <b>함선</b> 버튼과 <b>더보기</b> 메뉴에서{' '}
                      <b>날씨</b>(맑음·안개·폭풍우·태풍), <b>시간</b>,{' '}
                      <b>소리/음량</b>, <b>전체화면</b>을 바꿀 수 있고, 눈
                      아이콘으로 <b>화면만 보기</b>를 전환할 수 있어요.
                    </p>
                    <p>
                      파도가 높은 <b>폭풍우·태풍</b>에서는 속력이 줄고 바람에
                      밀리며(항구 안은 잔잔함), 포탄 분산도 커져요. 선체{' '}
                      <b>중앙 집중방호</b>에 측면 직각으로 맞으면
                      치명타(1.35배),
                      <b>포탑 구역</b>은 재장전 지연, <b>함미</b>는 일시 감속이
                      발생해요.
                    </p>
                    <p>
                      포탄 경로에 높은 산이 있으면 <b>지형 충돌</b>로 막히니
                      섬을 돌아 사격하세요. 남동쪽 <b>항구(초록 점선 원)</b>에
                      들어가 속력을 줄이면 <b>수리와 탄약 보급</b>(재장전
                      가속)이 이뤄져요.
                    </p>
                    <p>
                      <b>중급 해전</b>에서는 주포 사거리(노란 점선)와{' '}
                      <b>근접 사각(함급별 2.2~4.5 km, 붉은 점선)</b> 사이에서만
                      주포를 쏠 수 있어요. 배 측면을 돌리면 <b>일제 사격</b>이
                      나가고, 전함·순양함은 가까워지면 부포가 자동으로 발사돼요.
                    </p>
                    <p>
                      <b>아사시오(구축함)</b>는 훈련과 해전 모두에서 사거리{' '}
                      <b>21 km</b> 안에 <b>어뢰(T)</b> 3발을 부채꼴로 쏘고,{' '}
                      <b>연막(G)</b>을 펼쳐 <b>양쪽 모두의 주포 명중률</b>을
                      낮출 수 있어요(어뢰는 연막 영향을 받지 않아요). 적 어뢰
                      경보가 뜨면 바로 옆으로 크게 꺾어 피하세요!
                    </p>
                    <p>
                      <b>워싱턴(전함)</b>은 <b>레이더(E)</b>를 10초 동안 켜요.
                      날씨와 연막 때문에 흩어지던 포탄이 잘 모이고,{' '}
                      <b>7.5 km</b> 안의 아군도 함께 도움을 받아요. 켠 순간부터
                      24초 뒤에 다시 쓸 수 있어요.
                    </p>
                    <p>
                      <b>11척 함대(A 5척 / B 6척)</b>: 계획함{' '}
                      <b>몬태나</b>는 두꺼운 장갑과 앞뒤 대칭 4포탑으로 묵직하게
                      싸워요. 미즈호는 <b>정찰(E)</b>로 우리 편의 조준을 돕고,
                      후소는 <b>6개 주포탑</b>의 측면 일제 사격이 강력해요.
                      항모는 <b>출격</b>·<b>엄호(E)</b>·<b>기종 전환(T)</b>을
                      써요. 적 함재기는 모든 배가 <b>대공 방어</b>로 막고, 전투
                      불능이 된 배의 승무원은 <b>구명보트</b>로 모두 구조돼요.
                    </p>
                    <p>
                      해전에서 적함과 <b>충돌</b>하면 상대 속도에 따라 양쪽
                      내구도가 깎이고 배가 밀려나요. 아군이나 협동 훈련에서는
                      피해 없이 살짝 밀려나요.
                    </p>
                    <p>
                      <b>대백과</b>에서 함선의 노란 점을 눌러 부위별 설명과 제원
                      비교를 볼 수 있으며, 싱글 전투 중 열어도 내구도와 장전이
                      유지돼요.
                    </p>
                    <p>
                      <b>함께하기</b> 대기실에서 모두가 한 팀에 모이면 AI 함대가
                      자동 편성되어 협동 PvE로 출격할 수 있고, 종료 화면에서도
                      다음 판 함선을 바로 바꿀 수 있어요.
                    </p>
                    <p>
                      M 해도　 R 시점 복귀　 F 수상기　 T 어뢰·기종　 G 연막　 E
                      레이더·정찰·엄호
                      <br />
                      {room
                        ? '함께 플레이할 때는 시간이 계속 흘러요.'
                        : 'P 일시정지 후에도 카메라는 움직여요.'}
                    </p>
                    <button
                      onClick={() => {
                        close()
                        act('reset')
                      }}
                    >
                      기본 시점으로
                    </button>
                    <p>
                      <a
                        href="./THIRD_PARTY.txt"
                        target="_blank"
                        rel="noreferrer"
                      >
                        라이선스
                      </a>
                    </p>
                  </>
                ) : room ? (
                  <>
                    <h2>방 번호 {room.roomId}</h2>
                    <p>함께하는 함장 {humans.length} / 8</p>
                    <button onClick={leaveRoom}>나가기</button>
                  </>
                ) : (
                  <CrewForm defaultShip={ship} />
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
