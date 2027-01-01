import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Eye,
  LogOut,
  Map as MapIcon,
  Menu,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Ship,
  Square,
  Sun,
  Sunset,
  Telescope,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  FamilyMenu,
  ReconnectDialog,
  mateName,
  withObject,
  withSubject,
  type FamilyInfo,
} from './FamilyUI'
import RescueChart, { isOffshore, type ChartScale } from './RescueChart'
import { canHurry } from './passage'
import { dolphinGreeting } from './dolphins'
import { FAR_ISLAND } from './ocean'
import { STRAIT, VOLCANO } from './regions'
import { PauseCard, SpeedDial, TURNS, turnIndex, type Helm } from './RescueUI'
import { ScopePanel, ScopeSight } from './ScopeView'
import {
  AidButton,
  SUBJECTS,
  SearchBar,
  aidFor,
  searchNote,
  useSearch,
} from './SearchAids'
import type { FishZone } from './fishBook'
import { SHIP_SPECS } from './ship'
import { ShoreActivity, type ShoreActivityKind } from './ShoreActivity'
import { RestDialog, SignalButton, SignalTray, useSignals } from './Signals'
import { SHIP_STATS, type Boat, type Weather } from './sim'
import { SPOTS, type Point, type Rescue, type SpotId } from './rescue'
import {
  FAR_SPOT_IDS,
  SPOT_IDS,
  SpotIcon,
  isFarSpot,
  type FarSpotId,
} from './spots'

const LazyFishing = lazy(() => import('./Fishing'))

type Act = (k: string, v?: unknown) => void
type Free = NonNullable<Rescue['free']>
type ActivityKind = 'fish' | ShoreActivityKind
type ActivityMeta = {
  kind: ActivityKind
  action: string
  tag: string
}
type OpenActivity = {
  spot: FishZone
  kind: ActivityKind
}

const FISH_ACTIVITY: ActivityMeta = {
  kind: 'fish',
  action: '낚시하기',
  tag: '낚시',
}

const SPOT_SPECIAL_ACTIVITY: Partial<Record<SpotId, ActivityMeta>> = {
  palms: { kind: 'treasure', action: '상륙 탐험', tag: '탐험' },
  cape: { kind: 'treasure', action: '상륙 탐험', tag: '탐험' },
  reef: { kind: 'rescue', action: '해군 구조', tag: '구조' },
  light: { kind: 'rescue', action: '해군 구조', tag: '구조' },
}

function isFishZone(id: SpotId): id is FishZone {
  return id !== 'home'
}

function activitiesForSpot(id: SpotId): readonly ActivityMeta[] {
  if (!isFishZone(id)) return []
  const special = SPOT_SPECIAL_ACTIVITY[id]
  return special ? [special, FISH_ACTIVITY] : [FISH_ACTIVITY]
}

function activityKey(spot: SpotId, kind: ActivityKind) {
  return `${spot}:${kind}`
}

function FishingLoadingFallback({
  place,
  onClose,
}: {
  place: string
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div
      className="free-fish-loading"
      role="dialog"
      aria-modal="true"
      aria-label={`${place} 선상 낚시 준비 중`}
    >
      <div className="free-fish-loading-card">
        <b>{place} · 선상 낚시</b>
        <span>낚시 화면을 준비하고 있어요...</span>
        <button type="button" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  )
}

const NAV_TIPS: Partial<Record<SpotId, string>> = {
  strait: '절벽 양쪽에서 번갈아 등대를 찾아봐요.',
  volcano: '검은 해안과 우뚝 솟은 칼데라를 둘러보며 조심스레 항해해요.',
}

function ActivityIcon({ kind }: { kind: ActivityKind }) {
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
      {kind === 'fish' && (
        <>
          <path d="M21 12c-3-4.5-8.5-5.5-13.5-2L3 7v10l4.5-3c5 3.5 10.5 2.5 13.5-2Z" />
          <circle cx="16.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === 'treasure' && (
        <>
          <path d="M4 10h16v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" />
          <path d="M4 10c0-3 3-5 8-5s8 2 8 5" />
          <path d="M10 10v3.5h4V10" />
        </>
      )}
      {kind === 'rescue' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M6 6l3.2 3.2M18 6l-3.2 3.2M6 18l3.2-3.2M18 18l-3.2-3.2" />
        </>
      )}
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.2 8.4 6.5 11.7 12.8 4.8" />
    </svg>
  )
}

const WEATHERS = [
  ['clear', '맑음', CloudSun],
  ['fog', '안개', CloudFog],
  ['storm', '폭풍우', CloudRain],
  ['typhoon', '태풍', CloudLightning],
] as const satisfies readonly (readonly [Weather, string, typeof CloudSun])[]

// Korean direction particle: 등대로 and 여울로, but 해변으로.
function toward(name: string) {
  const final = (name.charCodeAt(name.length - 1) - 0xac00) % 28
  return name + (final === 0 || final === 8 ? '로' : '으로')
}

const HEADINGS = [
  '동쪽',
  '남동쪽',
  '남쪽',
  '남서쪽',
  '서쪽',
  '북서쪽',
  '북쪽',
  '북동쪽',
] as const

const headingOf = (yaw: number) =>
  HEADINGS[((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8]

const FAR_CENTERS: Record<FarSpotId, Point> = {
  cape: FAR_ISLAND,
  strait: STRAIT,
  volcano: VOLCANO,
}

const nearFarRegion = (p: Point, id: FarSpotId) =>
  Math.hypot(p.x - FAR_CENTERS[id].x, p.z - FAR_CENTERS[id].z) < 220

const farRegionOf = (p: Point): FarSpotId | null =>
  FAR_SPOT_IDS.find((id) => nearFarRegion(p, id)) ?? null

const inOpenSea = (p: Point) =>
  Math.hypot(p.x, p.z) > 280 &&
  FAR_SPOT_IDS.every(
    (id) => Math.hypot(p.x - FAR_CENTERS[id].x, p.z - FAR_CENTERS[id].z) > 260,
  )

function bearing(b: Boat, p: Point) {
  const d = Math.atan2(p.z - b.z, p.x - b.x) - b.yaw
  return Math.atan2(Math.sin(d), Math.cos(d))
}

// The place seen from the bridge: straight up is dead ahead.
function Bearing({ rel }: { rel: number }) {
  return (
    <svg className="free-bearing" viewBox="-32 -32 64 64" aria-hidden="true">
      <circle r="30" fill="#0b2536" stroke="#f6ead0" strokeOpacity="0.4" />
      <path
        transform={`rotate(${((rel * 180) / Math.PI).toFixed(0)})`}
        d="M0-29-8-15H8Z"
        fill="#ffc54f"
      />
      <path d="M0-13C4-7 4.500 0 4 11H-4C-4.500 0-4-7 0-13Z" fill="#dceaf0" />
    </svg>
  )
}

type VoyageLeg = {
  progress: number
  km: string
  target: FarSpotId | null
}

type Note = {
  art: ReactNode
  title: string
  sub: string
  voyage?: VoyageLeg
}

// Measure along the plotted route to the berth. A new choice in mid-ocean
// starts a new leg, and stopping the engines keeps the last known distance.
function useVoyageLeg(voyage: Rescue, r: Rescue, free: Free): VoyageLeg | null {
  const ref = useRef<{
    voyage: Rescue
    key: string
    start: number
    left: number
  } | null>(null)
  const boat = r.world.boats[0]
  const { dest, queue } = r.nav
  if (!dest || (!queue.length && !r.nav.halted)) {
    ref.current = null
    return null
  }
  const key = `${free.destination ?? 'goal'}:${dest.x}:${dest.z}`
  const target: FarSpotId | null = free.destination
    ? isFarSpot(free.destination)
      ? free.destination
      : null
    : farRegionOf(dest)
  let leg = ref.current
  if (!leg || leg.voyage !== voyage || leg.key !== key) {
    ref.current = null
    if (!target && (!isOffshore(boat) || isOffshore(dest))) return null
    if (!free.destination && target && nearFarRegion(boat, target)) return null
    leg = ref.current = { voyage, key, start: 0, left: 0 }
  }
  if (queue.length || !leg.start) {
    let from: Point = boat
    let remaining = 0
    for (const next of queue) {
      remaining += Math.hypot(next.x - from.x, next.z - from.z)
      from = next
    }
    leg.left = remaining + Math.hypot(dest.x - from.x, dest.z - from.z)
    leg.start = Math.max(leg.start, leg.left, 1)
  }
  return {
    progress: 1 - leg.left / leg.start,
    km: (leg.left * 0.1).toFixed(1),
    target,
  }
}

function voyageCue(
  weather: Weather,
  rel: number,
  openSea: boolean,
  leg: VoyageLeg,
): string {
  if (Math.abs(rel) > Math.PI / 3) return '방향을 맞추고 있어요'
  if (leg.target === 'strait') {
    if (leg.progress >= 0.72) return '등대 불빛과 뱃고동 소리를 따라가요'
    if (leg.progress > 0.45) return '안개 해협에 가까워져요 · 등대 불빛을 살펴요'
  }
  if (leg.target === 'volcano') {
    if (leg.progress >= 0.72) return '검은 해안과 칼데라가 가까이 보여요'
    if (leg.progress > 0.45) return '화산 열도가 다가와요 · 검은 해안을 살펴요'
  }
  if (leg.progress >= 0.78) return '조금만 더 가면 도착해요'
  if (leg.progress > 0.5) return '벌써 반을 넘었어요'
  if (openSea) {
    if (weather === 'fog') return '안개 속에서도 잘 가고 있어요'
    if (weather === 'storm' || weather === 'typhoon')
      return '파도를 넘어 잘 가고 있어요'
    return '넓은 바다를 잘 가고 있어요'
  }
  return '잘 가고 있어요'
}

// One quiet line about the voyage, or nothing while simply sailing along.
function noteFor(
  r: Rescue,
  free: Free,
  stopped: boolean,
  fresh: boolean,
  voyageLeg: VoyageLeg | null,
): Note | null {
  const { destination, nearby } = free
  const b = r.world.boats[0]
  const offshore = isOffshore(b)
  const openSea = inOpenSea(b)
  if (fresh)
    return {
      art: <Compass />,
      title: '어디로 갈까요?',
      sub: '갈 곳을 눌러요',
    }
  if (destination && destination !== nearby) {
    const spot = SPOTS[destination]
    const rel = bearing(b, spot)
    if (voyageLeg)
      return {
        art: <Bearing rel={rel} />,
        title: stopped ? '잠깐 멈췄어요' : `${toward(spot.name)} 가는 중`,
        sub: stopped
          ? `출발을 누르면 ${toward(spot.name)} 가요`
          : voyageCue(free.weather, rel, openSea, voyageLeg),
        voyage: voyageLeg,
      }
    const km = (Math.hypot(spot.x - b.x, spot.z - b.z) * 0.1).toFixed(1)
    const heading = headingOf(b.yaw)
    return {
      art: <Bearing rel={rel} />,
      title: stopped ? '잠깐 멈췄어요' : `${toward(spot.name)} 가는 중`,
      sub: stopped
        ? `출발을 누르면 ${toward(spot.name)} 가요`
        : destination === 'reef' && b.z > -60
          ? b.ship === 'asashio'
            ? '얕은 샛길도 지날 수 있어요'
            : '깊은 물길로 돌아가요'
          : openSea
            ? `먼바다 · ${heading} · ${km} km`
            : offshore || isFarSpot(destination)
              ? `${TURNS[turnIndex(rel)]} · ${heading} · ${km} km`
              : `${TURNS[turnIndex(rel)]} · ${km} km`,
    }
  }
  if (nearby)
    return {
      art: <SpotIcon id={nearby} />,
      title: SPOTS[nearby].name,
      sub: NAV_TIPS[nearby] ?? SPOTS[nearby].tip,
    }
  if (stopped)
    return {
      art: <Compass />,
      title: offshore ? '먼바다에 멈췄어요' : '잠깐 멈췄어요',
      sub: r.goal
        ? '출발을 누르면 이어서 가요'
        : '해도에서 갈 곳을 골라 봐요',
    }
  if (r.goal) {
    const dest = b.goal ? { x: b.goal[0], z: b.goal[1] } : r.goal
    if (!offshore && !isOffshore(dest)) return null
    const rel = bearing(b, dest)
    if (voyageLeg)
      return {
        art: <Bearing rel={rel} />,
        title: voyageLeg.target
          ? `${SPOTS[voyageLeg.target].name} 쪽으로 가는 중`
          : '항구 쪽으로 가는 중',
        sub: voyageCue(free.weather, rel, openSea, voyageLeg),
        voyage: voyageLeg,
      }
    const km = (Math.hypot(dest.x - b.x, dest.z - b.z) * 0.1).toFixed(1)
    const heading = headingOf(b.yaw)
    return {
      art: <Bearing rel={rel} />,
      title: openSea ? '먼바다 항해 중' : '넓은 바다로 가는 중',
      sub: `${heading} · ${km} km`,
    }
  }
  if (offshore) {
    const region = farRegionOf(b)
    const tip = region && NAV_TIPS[region]
    if (region && tip)
      return {
        art: <SpotIcon id={region} />,
        title: SPOTS[region].name,
        sub: tip,
      }
    const homeKm = (
      Math.hypot(SPOTS.home.x - b.x, SPOTS.home.z - b.z) * 0.1
    ).toFixed(1)
    return {
      art: <Compass />,
      title: openSea ? '넓은 먼바다예요' : '도착했어요',
      sub: `${headingOf(b.yaw)} · 항구에서 ${homeKm} km`,
    }
  }
  return {
    art: <Compass />,
    title: '도착했어요',
    sub: '다음엔 어디로 가 볼까요?',
  }
}

// Every family update brings a new voyage object. This one lasts a whole round,
// so the search log built on it does too.
function useVoyage(r: Rescue, family?: FamilyInfo): Rescue {
  const ref = useRef<{ key: string; r: Rescue } | null>(null)
  if (!family) return r
  const key = `${family.code}:${family.round}`
  let kept = ref.current
  if (!kept || kept.key !== key) kept = ref.current = { key, r: { ...r } }
  kept.r.world = r.world
  return kept.r
}

const NEWS_TIME = 6

// What just happened on the shared voyage: a find, or a place the other picked.
function useNews(time: number, family?: FamilyInfo) {
  const ref = useRef<{
    key: string
    finds: number
    course: string
    foundAt: number
    pickedAt: number
  } | null>(null)
  if (!family) return { found: false, picked: false }
  const key = `${family.code}:${family.round}`
  const finds = family.discoveries.length
  const course = `${family.leader}:${family.target}`
  let log = ref.current
  if (!log || log.key !== key)
    log = ref.current = {
      key,
      finds,
      course,
      foundAt: -Infinity,
      pickedAt: -Infinity,
    }
  if (finds > log.finds) log.foundAt = time
  if (course !== log.course) {
    const theirs = family.leader !== null && family.leader !== family.self
    log.pickedAt = theirs && family.target ? time : -Infinity
  }
  log.finds = finds
  log.course = course
  return {
    found: time - log.foundAt < NEWS_TIME,
    picked: time - log.pickedAt < NEWS_TIME,
  }
}

const missing = (free: Free) =>
  SUBJECTS.find((id) => !free.scope.found.includes(id))

// The family news worth a line on the chart as well as over the sea.
function familyCue(
  r: Rescue,
  free: Free,
  family: FamilyInfo,
  stopped: boolean,
  news: { found: boolean; picked: boolean },
): Note | null {
  const { self, target, home, away, discoveries } = family
  const mate = mateName(family)
  const mateAway = away[1 - self]
  const left = missing(free)
  const find = news.found && discoveries[discoveries.length - 1]
  if (find) {
    const what = withObject(SPOTS[find.subject].name)
    return {
      art: <SpotIcon id={find.subject} />,
      title:
        find.by === self
          ? `${what} 찾았어요!`
          : `${withSubject(mate)} ${what} 찾았어요!`,
      sub: left
        ? mateAway
          ? `이제 ${withObject(SPOTS[left].name)} 찾아봐요`
          : `이제 ${withObject(SPOTS[left].name)} 함께 찾아봐요`
        : mateAway
          ? '항구를 누르면 돌아가요'
          : '항구를 누르면 함께 돌아가요',
    }
  }
  if (!left) {
    const returning = target === 'home' && free.destination === 'home'
    if (target === 'home' && home[self] && !mateAway)
      return {
        art: <SpotIcon id="home" />,
        title: '항구에 먼저 왔어요',
        sub: `${withObject(mate)} 기다려요`,
      }
    if (!returning)
      return {
        art: <SpotIcon id="home" />,
        title: target === 'home' ? '항구에서 만나요' : '둘 다 찾았어요!',
        sub: mateAway
          ? '항구를 누르면 혼자서도 마칠 수 있어요'
          : '항구를 누르면 함께 돌아가요',
      }
    if (!stopped && !mateAway && home[self === 0 ? 1 : 0])
      return {
        art: <SpotIcon id="home" />,
        title: '함께 항구로 가는 중',
        sub: `${withSubject(mate)} 먼저 도착했어요`,
      }
  }
  if (news.picked && target && target === free.destination)
    return {
      art: <SpotIcon id={target} />,
      title: `함께 ${toward(SPOTS[target].name)} 가요`,
      sub: `${withSubject(mate)} 골랐어요`,
    }
  if (!target && !r.goal && !stopped && free.seen.every((id) => id === 'home'))
    return {
      art: <Compass />,
      title: '어디로 갈까요?',
      sub: '해도에서 고르면 두 배가 함께 가요',
    }
  return null
}

function familyNote(
  r: Rescue,
  free: Free,
  family: FamilyInfo,
  stopped: boolean,
  voyageLeg: VoyageLeg | null,
): Note | null {
  const { destination, nearby } = free
  const { target } = family
  const usual = noteFor(r, free, stopped, false, voyageLeg)
  if (destination && destination !== nearby)
    return usual && !stopped && destination === target
      ? { ...usual, title: `함께 ${usual.title}` }
      : usual
  const mate = r.world.boats[1]
  if (target && destination !== target && nearby !== target && mate?.goal) {
    const name = SPOTS[target].name
    return {
      art: <SpotIcon id={target} />,
      title: r.goal ? '내 배만 따로 가요' : `가족은 ${toward(name)} 가요`,
      sub: `해도에서 ${withObject(name)} 누르면 함께 가요`,
    }
  }
  const left = missing(free)
  if (
    !left ||
    isOffshore(r.world.boats[0]) ||
    (nearby && nearby !== 'light' && nearby !== 'fishing')
  )
    return usual
  if (nearby && !free.scope.found.includes(nearby))
    return {
      art: <SpotIcon id={nearby} />,
      title: `${SPOTS[nearby].name} 근처예요`,
      sub: '망원경을 눌러 찾아봐요',
    }
  if (stopped || r.goal) return usual
  return {
    art: <SpotIcon id={left} />,
    title: `이제 ${withObject(SPOTS[left].name)} 찾아봐요`,
    sub: '해도에서 고르면 두 배가 함께 가요',
  }
}

function MateLine({ r, family }: { r: Rescue; family: FamilyInfo }) {
  const [own, mate] = r.world.boats
  if (!mate) return null
  const away = family.away[1 - family.self]
  const km = (Math.hypot(mate.x - own.x, mate.z - own.z) * 0.1).toFixed(1)
  return (
    <span className="free-mate-line" data-away={away || undefined}>
      <i className="fam-dot" />
      {mateName(family)}
      {away ? <strong className="sig-away-tag">임시 조종</strong> : <em>{km} km</em>}
    </span>
  )
}

function SkySheet({ free, act }: { free: Free; act: Act }) {
  return (
    <section
      id="free-sky"
      className="rsq-card free-sky"
      aria-label="시간과 날씨"
    >
      <div className="free-choices is-time" role="group" aria-label="시간">
        <button
          type="button"
          aria-pressed={!free.dusk}
          onClick={() => act('time', false)}
        >
          <Sun />낮
        </button>
        <button
          type="button"
          aria-pressed={free.dusk}
          onClick={() => act('time', true)}
        >
          <Sunset />
          노을
        </button>
      </div>
      <div className="free-choices is-weather" role="group" aria-label="날씨">
        {WEATHERS.map(([id, label, Icon]) => (
          <button
            type="button"
            key={id}
            aria-pressed={free.weather === id}
            onClick={() => act('weather', id)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

function SpotList({
  free,
  boat,
  family,
  homeward,
  doneActivities,
  onVisit,
}: {
  free: Free
  boat: Boat
  family?: FamilyInfo
  homeward: boolean
  doneActivities: readonly string[]
  onVisit: (id: SpotId) => void
}) {
  const baySpots = SPOT_IDS.filter((id) => !isFarSpot(id))
  return (
    <div
      className="free-spots"
      role="group"
      aria-label={family ? '함께 갈 곳' : '가 볼 곳'}
    >
      {baySpots.map((id) => {
        const seen = id !== 'home' && free.seen.includes(id)
        const acts = !family ? activitiesForSpot(id) : []
        const primary = acts[0]
        const secondary = acts[1]
        const primaryDone =
          !!primary && doneActivities.includes(activityKey(id, primary.kind))
        const secondaryDone =
          !!secondary &&
          doneActivities.includes(activityKey(id, secondary.kind))
        const anyDone = primaryDone || secondaryDone
        const labelParts = [SPOTS[id].name]
        if (acts.length) labelParts.push(acts.map((a) => a.tag).join(' · '))
        const label =
          labelParts.join(' ') +
          (anyDone ? ' · 완료' : seen ? ' · 가 봤어요' : '')
        return (
          <button
            type="button"
            key={id}
            data-spot={id}
            data-seen={seen || undefined}
            data-shared={family?.target === id || undefined}
            data-ready={(homeward && id === 'home') || undefined}
            aria-pressed={free.destination === id}
            aria-label={label}
            onClick={() => onVisit(id)}
          >
            {secondary && (
              <em
                className="free-spot-fish-pip"
                data-done={secondaryDone || undefined}
                aria-hidden="true"
              >
                <ActivityIcon kind={secondary.kind} />
              </em>
            )}
            <SpotIcon id={id} />
            <span>{SPOTS[id].name}</span>
            {primary && (
              <em
                className="free-spot-act"
                data-kind={primary.kind}
                data-done={primaryDone || undefined}
                aria-hidden="true"
              >
                <ActivityIcon kind={primary.kind} />
                {primary.tag}
              </em>
            )}
          </button>
        )
      })}
      <div className="free-spots-far" role="group" aria-label="먼바다">
        {FAR_SPOT_IDS.map((id) => {
          const spot = SPOTS[id]
          const seen = free.seen.includes(id)
          const acts = !family ? activitiesForSpot(id) : []
          const primary = acts[0]
          const secondary = acts[1]
          const primaryDone =
            !!primary && doneActivities.includes(activityKey(id, primary.kind))
          const secondaryDone =
            !!secondary &&
            doneActivities.includes(activityKey(id, secondary.kind))
          const anyDone = primaryDone || secondaryDone
          const km = (Math.hypot(spot.x - boat.x, spot.z - boat.z) * 0.1).toFixed(
            1,
          )
          const distText = free.nearby === id ? '도착' : `${km} km`
          const labelParts = [spot.name, distText]
          if (acts.length) labelParts.push(acts.map((a) => a.tag).join(' · '))
          const label =
            labelParts.join(' ') +
            ' · 먼바다' +
            (anyDone ? ' · 완료' : seen ? ' · 가 봤어요' : '')
          return (
            <button
              type="button"
              key={id}
              data-spot={id}
              data-far="true"
              data-seen={seen || undefined}
              data-shared={family?.target === id || undefined}
              aria-pressed={free.destination === id}
              aria-label={label}
              onClick={() => onVisit(id)}
            >
              <span className="free-spot-far-head">
                <SpotIcon id={id} />
                <span>{spot.name}</span>
              </span>
              <span className="free-spot-far-meta">
                <small className="free-spot-far">{distText}</small>
                {primary && (
                  <em
                    className="free-spot-act"
                    data-kind={primary.kind}
                    data-done={primaryDone || undefined}
                    aria-hidden="true"
                  >
                    <ActivityIcon kind={primary.kind} />
                    {primary.tag}
                  </em>
                )}
                {secondary && (
                  <em
                    className="free-spot-act is-compact"
                    data-kind={secondary.kind}
                    data-done={secondaryDone || undefined}
                    aria-hidden="true"
                  >
                    <ActivityIcon kind={secondary.kind} />
                  </em>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ScopeButton({ free, act }: { free: Free; act: Act }) {
  const { found } = free.scope
  // It lights up beside something that is still waiting to be spotted.
  const ready = SUBJECTS.some((id) => id === free.nearby && !found.includes(id))
  return (
    <button
      type="button"
      className="free-scope-btn"
      data-ready={ready || undefined}
      onClick={() => act('scope')}
    >
      <Telescope />
      망원경
      <span className="free-pips" aria-hidden="true">
        {SUBJECTS.map((id) => (
          <span key={id} data-on={found.includes(id) || undefined} />
        ))}
      </span>
    </button>
  )
}

export default function FreeSailUI({
  onShore,
  hurry,
  r,
  free,
  helm,
  paused,
  chart,
  hidden,
  sky,
  fresh,
  muted,
  volume,
  reduceFx,
  family,
  reconnecting = false,
  reconnected = false,
  act,
}: {
  r: Rescue
  free: Free
  onShore: (active: boolean) => void
  hurry: boolean
  // Present on a family voyage: boats[0] is ours and boats[1] is the other ship.
  family?: FamilyInfo
  reconnecting?: boolean
  reconnected?: boolean
  helm: Helm
  paused: boolean
  chart: boolean
  hidden: boolean
  sky: boolean
  fresh: boolean
  muted: boolean
  volume: number
  reduceFx: boolean
  act: Act
}) {
  const calm = reduceFx || undefined
  const allowed = family ? family.canHurry : canHurry(r)
  const mine = family ? family.hurry?.[family.self] : hurry
  const both = family ? family.hurry?.every(Boolean) : hurry
  const requested = family?.hurry?.some(Boolean) && !both
  const timeLabel = both ? '2배 끄기' : requested ? mine ? '요청 취소' : '2배 동의' : family ? '2배 요청' : '시간 2배'
  const { scope } = free
  const voyage = useVoyage(r, family)
  const { tracks, reporting } = useSearch(voyage, scope)
  const voyageLeg = useVoyageLeg(voyage, r, free)
  const [prevVoyage, setPrevVoyage] = useState(voyage)
  const [doneActivities, setDoneActivities] = useState<string[]>([])
  const [openActivity, setOpenActivity] = useState<OpenActivity | null>(null)
  if (voyage !== prevVoyage) {
    setPrevVoyage(voyage)
    setDoneActivities([])
    setOpenActivity(null)
  }
  if (family && openActivity) setOpenActivity(null)
  useLayoutEffect(() => {
    if (!openActivity) return
    onShore(true)
    return () => onShore(false)
  }, [openActivity, onShore])
  const news = useNews(r.world.time, family)
  const signals = useSignals(r.world.time, family, reconnecting)
  const scoping = scope.open && !chart && !paused
  const [b, mate] = r.world.boats
  // Default to local detail in the home bay, and full ocean overview offshore.
  const [prevChart, setPrevChart] = useState(chart)
  const [chartScale, setChartScale] = useState<ChartScale>(() =>
    isOffshore(b) ? 'ocean' : 'local',
  )
  if (chart !== prevChart) {
    setPrevChart(chart)
    if (chart) setChartScale(isOffshore(b) ? 'ocean' : 'local')
  }
  const visit = (id: SpotId) => {
    act('visit', id)
    if (
      chart &&
      chartScale === 'local' &&
      (isFarSpot(id) ? !nearFarRegion(b, id) : isOffshore(b))
    ) {
      setChartScale('ocean')
    }
  }
  const look = signals?.received?.spot
  const tray = family && signals && (
    <SignalTray
      s={signals}
      family={family}
      side={look ? TURNS[turnIndex(bearing(b, SPOTS[look]))] : null}
      sky={sky}
      reconnected={reconnected}
      act={act}
    />
  )
  const modal = reconnecting ? (
    <ReconnectDialog phase={family?.phase ?? 'playing'} act={act} />
  ) : (
    family?.rest.paused && <RestDialog family={family} act={act} />
  )
  if (hidden && !scoping)
    return (
      <div className="rsq free" data-calm={calm}>
        {modal}
        <div className="rsq-top">
          {tray}
          <button
            type="button"
            className="rsq-pill free-show"
            aria-label="조작 화면 다시 보기"
            onClick={() => act('hudView')}
          >
            <Eye />
            조작
          </button>
        </div>
      </div>
    )

  const spec = SHIP_SPECS[b.ship]
  const knots = Math.round(
    (b.speed / (SHIP_STATS[b.ship].topSpeed || 1)) * spec.speedKn,
  )
  // The other captain can set our ship going again, so ask the ship itself.
  const stopped = family ? r.nav.halted !== null : helm === 'stop'
  const search = searchNote(b.ship, scope, reporting, chart)
  const AidIcon = aidFor(b.ship)?.Icon
  const cue = family ? familyCue(r, free, family, stopped, news) : null
  const note: Note | null =
    cue && news.found
      ? cue
      : search && AidIcon
        ? { art: <AidIcon />, ...search }
        : family
          ? (cue ?? familyNote(r, free, family, stopped, voyageLeg))
          : noteFor(r, free, stopped, fresh, voyageLeg)
  const atAnchor =
    !family &&
    !chart &&
    !paused &&
    !scoping &&
    !hidden &&
    !fresh &&
    !search &&
    !!free.nearby &&
    (!free.destination || free.destination === free.nearby) &&
    !r.goal &&
    Math.abs(b.speed) < 0.5
  const anchorSpot = atAnchor ? free.nearby : null
  const anchorZone = anchorSpot && isFishZone(anchorSpot) ? anchorSpot : null
  const anchorActivities = anchorZone ? activitiesForSpot(anchorZone) : []
  const anchorDone =
    !!anchorZone &&
    anchorActivities.some((a) =>
      doneActivities.includes(activityKey(anchorZone, a.kind)),
    )
  const markDone = (spot: FishZone, kind: ActivityKind) => {
    const key = activityKey(spot, kind)
    setDoneActivities((prev) => (prev.includes(key) ? prev : [...prev, key]))
  }
  const activityModal =
    !family && openActivity ? (
      openActivity.kind === 'fish' ? (
        <Suspense
          fallback={
            <FishingLoadingFallback
              place={SPOTS[openActivity.spot].name}
              onClose={() => setOpenActivity(null)}
            />
          }
        >
          <LazyFishing
            zone={openActivity.spot}
            place={SPOTS[openActivity.spot].name}
            weather={free.weather}
            dusk={free.dusk}
            reduceFx={reduceFx}
            onComplete={() => markDone(openActivity.spot, 'fish')}
            onClose={() => setOpenActivity(null)}
          />
        </Suspense>
      ) : (
        <ShoreActivity
          kind={openActivity.kind}
          place={SPOTS[openActivity.spot].name}
          reduceFx={reduceFx}
          variant={openActivity.spot === 'palms' ? 1 : 0}
          onComplete={() => markDone(openActivity.spot, openActivity.kind)}
          onClose={() => setOpenActivity(null)}
        />
      )
    ) : null
  const say = cue && news.found ? cue : (search ?? cue)
  // Everything is found and our ship has not been sent home yet.
  const homeward =
    !!family &&
    !missing(free) &&
    free.destination !== 'home' &&
    !(family.target === 'home' && family.home[family.self])
  const SkyIcon =
    free.weather === 'clear'
      ? free.dusk
        ? Sunset
        : Sun
      : (WEATHERS.find(([id]) => id === free.weather)?.[2] ?? Sun)

  return (
    <div
      className="rsq free"
      data-chart={chart || undefined}
      data-scope={scoping || undefined}
      data-tray={(signals?.showing || reconnected) || undefined}
      data-own-menu={(family && paused) || undefined}
      data-calm={calm}
    >
      {modal}
      {activityModal}
      {scoping && <ScopeSight scope={scope} sky={sky} act={act} />}
      <div className="rsq-top">
        {tray}
        {scoping ? (
          <button
            type="button"
            className="rsq-pill free-scope-close"
            aria-label="망원경 닫기"
            onClick={() => act('scope')}
          >
            <X />
            닫기
          </button>
        ) : (
          <div className="free-ship">
            <b>{spec.name}</b>
            <span>
              <Navigation />
              {knots} kn{both ? ' · 시간 2배' : ''}
            </span>
            {family && <MateLine r={r} family={family} />}
          </div>
        )}
        <div className="rsq-top-tools">
          {/* The leftmost tool, so the others stay put when the menu hides it. */}
          {signals && !paused && <SignalButton s={signals} sky={sky} act={act} />}
          <button
            type="button"
            className="rsq-pill free-sky-btn"
            aria-label="시간과 날씨 바꾸기"
            aria-expanded={sky}
            aria-controls="free-sky"
            onClick={() => act('sky')}
          >
            <SkyIcon />
            날씨
          </button>
          <button
            type="button"
            className="rsq-pill free-map-btn"
            aria-pressed={chart}
            onClick={() => act('map')}
          >
            {chart ? <Ship /> : <MapIcon />}
            {chart ? '바다' : '해도'}
          </button>
          {!chart && !paused && !scoping && (
            <button
              type="button"
              className="rsq-pill free-hide"
              aria-label="감상 · 바다만 보기"
              onClick={() => act('hudView')}
            >
              <Eye />
              감상
            </button>
          )}
          <button
            type="button"
            className="rsq-pill free-pause-btn"
            aria-label={
              family
                ? paused
                  ? '내 메뉴 닫기'
                  : '내 메뉴 열기'
                : paused
                  ? '계속하기'
                  : '쉬기와 나가기'
            }
            onClick={() => act('pause')}
          >
            {family ? (
              paused ? (
                <X />
              ) : (
                <Menu />
              )
            ) : paused ? (
              <Play />
            ) : (
              <Pause />
            )}
            {family ? (paused ? '닫기' : '메뉴') : paused ? '계속' : '쉬기'}
          </button>
        </div>
        {sky && <SkySheet free={free} act={act} />}
      </div>

      {chart && (
        <div className="rsq-chart">
          <RescueChart
            r={r}
            scale={chartScale}
            search={{ tracks, reporting }}
            mate={
              family && mate
                ? {
                    x: mate.x,
                    z: mate.z,
                    yaw: mate.yaw,
                    name: mateName(family),
                    target: family.target,
                    looks: [signals?.sent?.spot ?? null, look ?? null],
                  }
                : undefined
            }
            onSail={(p) => act('sail', p)}
            onVisit={visit}
            onScale={setChartScale}
          />
          <div
            className="free-chart-scale"
            role="group"
            aria-label="해도 크기와 항해 시간"
          >
            <button
              type="button"
              data-scale="local"
              aria-pressed={chartScale === 'local'}
              onClick={() => setChartScale('local')}
            >
              <ZoomIn />
              가까이
            </button>
            <button
              type="button"
              data-scale="ocean"
              aria-pressed={chartScale === 'ocean'}
              onClick={() => setChartScale('ocean')}
            >
              <ZoomOut />
              먼바다
            </button>
            {allowed && (
              <button type="button" className="free-hurry" aria-pressed={!!mine}
                onClick={() => act('hurry', !mine)}>{timeLabel}</button>
            )}
          </div>
          {say && !paused && !signals?.showing && (
            <div className="free-chart-say">
              <b role="status">{say.title}</b>
              <span>{say.sub}</span>
            </div>
          )}
        </div>
      )}

      {scoping ? (
        <ScopePanel
          r={r}
          free={free}
          search={news.found || news.picked || homeward ? say : search}
          act={act}
        />
      ) : (
        <div className="rsq-bottom">
          {paused && family ? (
            <FamilyMenu
              chart={chart}
              muted={muted}
              volume={volume}
              reduceFx={reduceFx}
              canRest={!!signals?.canAsk}
              mateAway={!!signals?.mateAway}
              act={act}
            />
          ) : paused ? (
            <PauseCard
              chart={chart}
              muted={muted}
              volume={volume}
              reduceFx={reduceFx}
              act={act}
            >
              {!chart && (
                <button type="button" onClick={() => act('reset')}>
                  <RotateCcw />
                  시점 복귀
                </button>
              )}
              <button type="button" onClick={() => act('reships')}>
                <Ship />
                모험 고르기
              </button>
              <button type="button" onClick={() => act('leave')}>
                <LogOut />
                나가기
              </button>
            </PauseCard>
          ) : (
            <>
              {chart ? (
                <SpotList
                  free={free}
                  boat={b}
                  family={family}
                  homeward={homeward}
                  doneActivities={doneActivities}
                  onVisit={visit}
                />
              ) : (
                <div className="free-deck">
                  <div className="free-say">
                    {note && (
                      <div
                        className="rsq-card free-note"
                        data-action={anchorActivities[0]?.kind}
                        data-dual={anchorActivities.length > 1 || undefined}
                      >
                        {note.art}
                        <div className="free-note-body">
                          <div className="free-note-head">
                            <b role="status">{note.title}</b>
                            {anchorDone && (
                              <span className="free-note-done" data-done="true">
                                <CheckIcon />
                                완료
                              </span>
                            )}
                          </div>
                          {anchorActivities.length === 0 && (
                            <span>
                              {note.voyage && !stopped && dolphinGreeting(r) &&
                              (free.weather === 'clear' || free.weather === 'fog')
                                ? '배 옆에 돌고래가 왔어요!'
                                : note.sub}
                            </span>
                          )}
                          {note.voyage && scope.scan < 0 && (
                            <div
                              className="free-voyage-prog"
                              aria-label={`남은 거리 ${note.voyage.km} km`}
                            >
                              <div
                                className="free-voyage-track"
                                aria-hidden="true"
                              >
                                <i
                                  className="free-voyage-fill"
                                  style={{
                                    transform: `scaleX(${note.voyage.progress.toFixed(3)})`,
                                  }}
                                />
                              </div>
                              <em className="free-voyage-dist">
                                {note.voyage.km} km
                              </em>
                            </div>
                          )}
                          {scope.scan >= 0 && <SearchBar scan={scope.scan} />}
                        </div>
                        {anchorZone && anchorActivities.length === 1 && (
                          <button
                            type="button"
                            className="free-act-btn"
                            data-activity={anchorActivities[0].kind}
                            data-done={
                              doneActivities.includes(
                                activityKey(
                                  anchorZone,
                                  anchorActivities[0].kind,
                                ),
                              ) || undefined
                            }
                            onClick={() =>
                              setOpenActivity({
                                spot: anchorZone,
                                kind: anchorActivities[0].kind,
                              })
                            }
                          >
                            <ActivityIcon kind={anchorActivities[0].kind} />
                            {anchorActivities[0].action}
                          </button>
                        )}
                        {anchorZone && anchorActivities.length > 1 && (
                          <div className="free-act-group">
                            {anchorActivities.map((meta, idx) => {
                              const done = doneActivities.includes(
                                activityKey(anchorZone, meta.kind),
                              )
                              return (
                                <button
                                  type="button"
                                  key={meta.kind}
                                  className={
                                    idx === 0
                                      ? 'free-act-btn'
                                      : 'free-act-btn is-secondary'
                                  }
                                  data-activity={meta.kind}
                                  data-done={done || undefined}
                                  onClick={() =>
                                    setOpenActivity({
                                      spot: anchorZone,
                                      kind: meta.kind,
                                    })
                                  }
                                >
                                  <ActivityIcon kind={meta.kind} />
                                  {meta.action}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <ScopeButton free={free} act={act} />
                </div>
              )}
              <div className="rsq-dock">
                <SpeedDial speed={r.speed} stopped={stopped} act={act} />
                <button
                  type="button"
                  className={stopped ? 'rsq-stop is-go' : 'rsq-stop'}
                  disabled={!stopped && !r.goal}
                  onClick={() => act(stopped ? 'resume' : 'stop')}
                >
                  {stopped ? <Play /> : <Square />}
                  {stopped ? '출발' : '멈춤'}
                </button>
                {chart ? (
                  <AidButton
                    ship={b.ship}
                    scope={scope}
                    className="rsq-stop"
                    act={act}
                  />
                ) : (
                  <button
                    type="button"
                    className="rsq-stop free-home"
                    data-ready={homeward || undefined}
                    aria-pressed={free.destination === 'home'}
                    onClick={() => act('visit', 'home')}
                  >
                    <SpotIcon id="home" />
                    항구로
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
