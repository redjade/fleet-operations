import { useRef, useState, type ReactNode } from 'react'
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
import { FAR_ISLAND } from './ocean'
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
import { SHIP_SPECS } from './ship'
import { RestDialog, SignalButton, SignalTray, useSignals } from './Signals'
import { SHIP_STATS, type Boat, type Weather } from './sim'
import { SPOTS, type Point, type Rescue, type SpotId } from './rescue'
import { SPOT_IDS, SpotIcon } from './spots'

type Act = (k: string, v?: unknown) => void
type Free = NonNullable<Rescue['free']>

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

const inOpenSea = (p: Point) =>
  Math.hypot(p.x, p.z) > 280 &&
  Math.hypot(p.x - FAR_ISLAND.x, p.z - FAR_ISLAND.z) > 260

const nearCape = (p: Point) =>
  Math.hypot(p.x - FAR_ISLAND.x, p.z - FAR_ISLAND.z) < 220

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

type Note = { art: ReactNode; title: string; sub: string }

// One quiet line about the voyage, or nothing while simply sailing along.
function noteFor(
  r: Rescue,
  free: Free,
  stopped: boolean,
  fresh: boolean,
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
            : offshore || destination === 'cape'
              ? `${TURNS[turnIndex(rel)]} · ${heading} · ${km} km`
              : `${TURNS[turnIndex(rel)]} · ${km} km`,
    }
  }
  if (nearby)
    return {
      art: <SpotIcon id={nearby} />,
      title: SPOTS[nearby].name,
      sub: SPOTS[nearby].tip,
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
    const km = (Math.hypot(dest.x - b.x, dest.z - b.z) * 0.1).toFixed(1)
    const heading = headingOf(b.yaw)
    return {
      art: <Bearing rel={rel} />,
      title: openSea ? '먼바다 항해 중' : '넓은 바다로 가는 중',
      sub: `${heading} · ${km} km`,
    }
  }
  if (offshore) {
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
): Note | null {
  const { destination, nearby } = free
  const { target } = family
  const usual = noteFor(r, free, stopped, false)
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
  onVisit,
}: {
  free: Free
  boat: Boat
  family?: FamilyInfo
  homeward: boolean
  onVisit: (id: SpotId) => void
}) {
  const cape = SPOTS.cape
  const capeKm = (Math.hypot(cape.x - boat.x, cape.z - boat.z) * 0.1).toFixed(1)
  return (
    <div
      className="free-spots"
      role="group"
      aria-label={family ? '함께 갈 곳' : '가 볼 곳'}
    >
      {SPOT_IDS.map((id) => {
        const seen = id !== 'home' && free.seen.includes(id)
        return (
          <button
            type="button"
            key={id}
            data-spot={id}
            data-seen={seen || undefined}
            data-shared={family?.target === id || undefined}
            data-ready={(homeward && id === 'home') || undefined}
            aria-pressed={free.destination === id}
            aria-label={SPOTS[id].name + (seen ? ' · 가 봤어요' : '')}
            onClick={() => onVisit(id)}
          >
            <SpotIcon id={id} />
            <span>{SPOTS[id].name}</span>
            {id === 'cape' && (
              <small className="free-spot-far">
                {free.nearby === 'cape' ? '먼바다 · 도착' : `먼바다 · ${capeKm} km`}
              </small>
            )}
          </button>
        )
      })}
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
  const { scope } = free
  const { tracks, reporting } = useSearch(useVoyage(r, family), scope)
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
      (id === 'cape' ? !nearCape(b) : isOffshore(b))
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
          ? (cue ?? familyNote(r, free, family, stopped))
          : noteFor(r, free, stopped, fresh)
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
              {knots} kn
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
            aria-label="해도 보기 크기"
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
                  onVisit={visit}
                />
              ) : (
                <div className="free-deck">
                  <div className="free-say">
                    {note && (
                      <div className="rsq-card free-note">
                        {note.art}
                        <div>
                          <b role="status">{note.title}</b>
                          <span>{note.sub}</span>
                          {scope.scan >= 0 && <SearchBar scan={scope.scan} />}
                        </div>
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
