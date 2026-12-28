import type { ReactNode } from 'react'
import {
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Eye,
  LogOut,
  Map as MapIcon,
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
} from 'lucide-react'
import RescueChart from './RescueChart'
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
import { SHIP_STATS, type Boat, type Weather } from './sim'
import { SPOTS, type Point, type Rescue } from './rescue'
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
  if (fresh)
    return {
      art: <Compass />,
      title: '어디로 갈까요?',
      sub: '갈 곳을 눌러요',
    }
  if (destination && destination !== nearby) {
    const spot = SPOTS[destination]
    const b = r.world.boats[0]
    const rel = bearing(b, spot)
    const km = (Math.hypot(spot.x - b.x, spot.z - b.z) * 0.1).toFixed(1)
    return {
      art: <Bearing rel={rel} />,
      title: stopped ? '잠깐 멈췄어요' : `${toward(spot.name)} 가는 중`,
      sub: stopped
        ? `출발을 누르면 ${toward(spot.name)} 가요`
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
      title: '잠깐 멈췄어요',
      sub: '출발을 누르면 이어서 가요',
    }
  if (r.goal) return null
  return {
    art: <Compass />,
    title: '도착했어요',
    sub: '다음엔 어디로 가 볼까요?',
  }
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

function SpotList({ free, act }: { free: Free; act: Act }) {
  return (
    <div className="free-spots" role="group" aria-label="가 볼 곳">
      {SPOT_IDS.map((id) => {
        const seen = id !== 'home' && free.seen.includes(id)
        return (
          <button
            type="button"
            key={id}
            data-spot={id}
            data-seen={seen || undefined}
            aria-pressed={free.destination === id}
            aria-label={SPOTS[id].name + (seen ? ' · 가 봤어요' : '')}
            onClick={() => act('visit', id)}
          >
            <SpotIcon id={id} />
            <span>{SPOTS[id].name}</span>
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
  act,
}: {
  r: Rescue
  free: Free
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
  const { tracks, reporting } = useSearch(r, scope)
  const scoping = scope.open && !chart && !paused
  if (hidden && !scoping)
    return (
      <div className="rsq free" data-calm={calm}>
        <div className="rsq-top">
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

  const b = r.world.boats[0]
  const spec = SHIP_SPECS[b.ship]
  const knots = Math.round(
    (b.speed / (SHIP_STATS[b.ship].topSpeed || 1)) * spec.speedKn,
  )
  const stopped = helm === 'stop'
  const search = searchNote(b.ship, scope, reporting, chart)
  const AidIcon = aidFor(b.ship)?.Icon
  const note: Note | null =
    search && AidIcon
      ? { art: <AidIcon />, ...search }
      : noteFor(r, free, stopped, fresh)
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
      data-calm={calm}
    >
      {scoping && <ScopeSight scope={scope} sky={sky} act={act} />}
      <div className="rsq-top">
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
          </div>
        )}
        <div className="rsq-top-tools">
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
            aria-label={paused ? '계속하기' : '쉬기와 나가기'}
            onClick={() => act('pause')}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? '계속' : '쉬기'}
          </button>
        </div>
        {sky && <SkySheet free={free} act={act} />}
      </div>

      {chart && (
        <div className="rsq-chart">
          <RescueChart
            r={r}
            search={{ tracks, reporting }}
            onSail={(p) => act('sail', p)}
            onVisit={(id) => act('visit', id)}
          />
          {search && !paused && (
            <div className="free-chart-say">
              <b role="status">{search.title}</b>
              <span>{search.sub}</span>
            </div>
          )}
        </div>
      )}

      {scoping ? (
        <ScopePanel r={r} free={free} search={search} act={act} />
      ) : (
        <div className="rsq-bottom">
          {paused ? (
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
                <SpotList free={free} act={act} />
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
