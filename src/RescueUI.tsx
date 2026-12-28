import { useEffect, useRef, type ReactNode } from 'react'
import {
  Anchor,
  Compass,
  LogOut,
  Map as MapIcon,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  Ship,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react'
import RescueChart from './RescueChart'
import { SHIP_SPECS } from './ship'
import { HARBOR_ZONE, type ShipClass } from './sim'
import type { Point, Rescue, RescueShip, Route } from './rescue'

export type Helm = 'auto' | 'manual' | 'stop'
type Act = (k: string, v?: unknown) => void

export const otherRoute = (route: Route): Route =>
  route === 'inner' ? 'outer' : 'inner'

// The route to repeat a finished trip the other way round.
export const nextRoute = (r: Rescue): Route =>
  otherRoute(r.outbound ?? r.route ?? 'outer')

const ROUTE_NAME: Record<Route, string> = {
  inner: '섬 안쪽 길',
  outer: '바깥 바닷길',
}
const ROUTE_HINT: Record<'outbound' | 'return', Record<Route, string>> = {
  outbound: {
    inner: '물결이 잔잔해요',
    outer: '너울이 크고 멀리 보여요',
  },
  return: {
    inner: '잔잔해서 따라오기 쉬워요',
    outer: '너울을 넘으며 크게 돌아요',
  },
}

// Two soft foghorns. No melody, and nothing plays while the game is muted.
export function createHorn() {
  let ctx: AudioContext | null = null
  return {
    unlock() {
      try {
        ctx ??= new AudioContext()
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      } catch {
        ctx = null
      }
    },
    play(kind: 'ship' | 'craft', level: number) {
      if (!ctx || ctx.state !== 'running' || level <= 0.01) return
      const own = kind === 'ship'
      const t = ctx.currentTime + 0.03
      const long = own ? 1.5 : 0.6
      const out = ctx.createGain()
      const soft = ctx.createBiquadFilter()
      soft.type = 'lowpass'
      soft.frequency.value = own ? 620 : 1100
      out.gain.setValueAtTime(0.0001, t)
      out.gain.linearRampToValueAtTime((own ? 0.11 : 0.06) * level, t + 0.16)
      out.gain.setValueAtTime((own ? 0.11 : 0.06) * level, t + long * 0.6)
      out.gain.exponentialRampToValueAtTime(0.0001, t + long)
      soft.connect(out)
      out.connect(ctx.destination)
      for (const freq of own ? [116.5, 146.8] : [293.7, 349.2]) {
        const osc = ctx.createOscillator()
        osc.type = 'triangle'
        osc.frequency.value = freq
        osc.connect(soft)
        osc.start(t)
        osc.stop(t + long + 0.05)
      }
    },
  }
}

export function LighthouseIcon() {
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
      <path d="M9.5 9h5l1.5 11H8L9.5 9Z" />
      <path d="M10 9V5.5L12 4l2 1.500V9M9 14.500h6M5 20h14" />
      <path d="M6.500 6.500 3 5.500M17.500 6.500 21 5.500" />
    </svg>
  )
}

function ShipSide({ ship }: { ship: RescueShip }) {
  const iowa = ship === 'iowa'
  return (
    <svg className="rsq-ship-art" viewBox="0 0 240 82" aria-hidden="true">
      <g fill="#33536a">
        {iowa ? (
          <>
            {/* Three triple turrets and two funnels */}
            <path d="M92 50V34h7V20h9V11h4v9h8v14h6v16Z" />
            <path d="M80 50l2-24h11l2 24ZM57 50l2-20h11l2 20Z" />
            <path d="M74 26V15h2v11ZM114 11V4h2v7Z" />
            <path d="M139 44h17v-7l26-2v2l-25 3v4h2v6h-20Z" />
            <path d="M165 50h16v-6l27-2v2l-25 3v5h-18Z" />
            <path d="M52 50H33v-6L8 41v-2l27 1h15Z" />
          </>
        ) : (
          <>
            {/* Four twin turrets and one funnel */}
            <path d="M104 50V33h6V18h8V9h5v9h8v15h7v17Z" />
            <path d="M82 50l2-25h17l1 25ZM82 25l3-5h18l-2 5Z" />
            <path d="M120 9V3h2v6ZM73 50V24h2v26Z" />
            <path d="M144 44h15v-7l22-2v2l-21 3v4h2v6h-18Z" />
            <path d="M167 50h15v-6l22-2v2l-20 3v5h-17Z" />
            <path d="M68 50H52v-7l-23-3v-2l25 1h13Z" />
            <path d="M46 50H31v-5L8 43v-2l24 1h14Z" />
          </>
        )}
      </g>
      <path
        d={
          iowa
            ? 'M6 49H186Q212 48 235 41L222 66H15Q8 62 6 49Z'
            : 'M7 49H190Q212 47 230 42Q224 57 215 66H18Q9 61 7 49Z'
        }
        fill="#4e738b"
      />
      <path
        d={iowa ? 'M12 61H225L222 66H15Z' : 'M13 61H219L215 66H18Z'}
        fill="#a14a35"
      />
      <path
        d="M0 69q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v13H0Z"
        fill="#8fc7c9"
      />
    </svg>
  )
}

function RouteArt({ route }: { route: Route }) {
  const calm = route === 'inner'
  return (
    <svg
      className="rsq-route-art"
      viewBox="0 0 120 62"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="120" height="62" fill={calm ? '#bfe2da' : '#8fc0d2'} />
      <circle cx={calm ? 96 : 22} cy="15" r="8" fill="#ffb765" />
      {calm ? (
        <>
          <path d="M0 40Q8 17 27 16t31 24Z" fill="#5d8568" />
          <path d="M23 17l2-12h5l2 12Z" fill="#fffaf0" />
          <path d="M24 12h7l-.6-3h-5.800Z" fill="#c4452f" />
          <rect y="38" width="120" height="24" fill="#5fb0ac" />
          <path
            d="M8 47q5-3 10 0t10 0M44 55q5-3 10 0t10 0M88 46q5-3 10 0t10 0"
            className="rsq-art-wave"
          />
        </>
      ) : (
        <>
          <path
            d="M0 36Q15 18 30 36T60 36 90 36 120 36V62H0Z"
            fill="#4b93ae"
          />
          <path d="M-12 50Q8 27 28 50T68 50 108 50 148 50V62H-12Z" fill="#2c718f" />
          <path
            d="M2 41Q14 30 23 44M42 41Q54 30 63 44M82 41Q94 30 103 44"
            className="rsq-art-wave"
          />
        </>
      )}
      <g transform={calm ? 'translate(78 41)' : 'translate(66 30) rotate(-9)'}>
        <path d="M-15-1H17L11 7H-11Z" fill="#17384c" />
        <path d="M-7-1v-6h5v-5h6v5h4v6Z" fill="#fffaf0" />
      </g>
    </svg>
  )
}

function Scene() {
  return (
    <svg
      className="rsq-scene"
      viewBox="0 0 1200 700"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="rsq-sky" x2="0" y2="1">
          <stop offset="0" stopColor="#1d3a5c" />
          <stop offset="0.36" stopColor="#7d6485" />
          <stop offset="0.6" stopColor="#f0966f" />
        </linearGradient>
        <linearGradient id="rsq-water" x2="0" y2="1">
          <stop offset="0" stopColor="#c5785f" />
          <stop offset="0.25" stopColor="#4a6a7e" />
          <stop offset="1" stopColor="#0c2a3c" />
        </linearGradient>
        <linearGradient id="rsq-ray" x1="1" x2="0">
          <stop offset="0" stopColor="#ffe9ac" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffe9ac" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1200" height="700" fill="url(#rsq-sky)" />
      <circle cx="610" cy="318" r="112" fill="#ffc88a" opacity="0.26" />
      <circle cx="610" cy="318" r="54" fill="#ffe0a4" />
      <path
        d="M0 340q90-42 190-24t170 24ZM900 340q90-52 190-34t110 34Z"
        fill="#66587a"
        opacity="0.7"
      />
      <rect y="338" width="1200" height="362" fill="url(#rsq-water)" />
      <path
        d="M560 352h100M536 372h146M572 394h82M548 420h126M584 448h60"
        stroke="#ffdc9e"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path d="M764 214 330 130v112Z" fill="url(#rsq-ray)" className="rsq-ray" />
      <path
        d="M640 372q40-76 96-84 40-6 70 20 66 6 116 64Z"
        fill="#2b3f45"
      />
      <path d="M752 296l9-72h26l9 72Z" fill="#fff4dc" />
      <path d="M756 268h36l-2.600-20h-30.800Z" fill="#c4452f" />
      <path d="M758 224v-18h32v18ZM754 206l20-16 20 16Z" fill="#4a2b22" />
      <circle cx="774" cy="215" r="8" fill="#ffe28a" />
      <g className="rsq-scene-craft">
        <circle cx="478" cy="372" r="42" fill="#ffd77e" opacity="0.2" />
        <circle cx="478" cy="372" r="17" fill="#ffd77e" opacity="0.4" />
        <path d="M452 392h52l-9 15h-34Z" fill="#26343f" />
        <path d="M470 392v-20h16v20Z" fill="#e9d8b8" />
        <circle cx="478" cy="369" r="6" fill="#fff6cf" />
      </g>
      <path
        d="M0 470q60-20 120 0t120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0"
        fill="none"
        stroke="#dcecea"
        strokeWidth="3"
        opacity="0.18"
      />
    </svg>
  )
}

function Picker({ freeShip, act }: { freeShip: ShipClass; act: Act }) {
  return (
    <div className="rsq-pick" role="region" aria-label="모험 고르기">
      <Scene />
      <button
        type="button"
        className="rsq-pill rsq-pick-exit"
        onClick={() => act('leave')}
      >
        <LogOut />
        나가기
      </button>
      <div className="rsq-pick-body">
        <div className="rsq-pick-copy">
          <h1>등대 너머의 신호</h1>
          <p>
            섬 너머에서 작은 불빛이 깜빡여요. 찾아가서 함께 항구로 돌아와요.
          </p>
          <ol className="rsq-pick-steps">
            <li>
              <Search />
              찾기
            </li>
            <li>
              <LampIcon />
              대답하기
            </li>
            <li>
              <Anchor />
              함께 돌아오기
            </li>
          </ol>
        </div>
        <div className="rsq-pick-ships">
          <h2>어떤 배로 갈까요?</h2>
          <div className="rsq-ship-row">
            {(['iowa', 'bismarck'] as const).map((id) => (
              <button
                type="button"
                key={id}
                className="rsq-ship"
                aria-label={`${SHIP_SPECS[id].name} 타고 출항하기`}
                onClick={() => act('begin', id)}
              >
                <ShipSide ship={id} />
                <span className="rsq-ship-name">{SHIP_SPECS[id].name}</span>
                <span className="rsq-ship-fact">
                  길이 {Math.round(SHIP_SPECS[id].lengthM)}m
                </span>
                <span className="rsq-ship-go">
                  <Play />
                  출항
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="rsq-free-entry"
            onClick={() => act('free')}
          >
            <Compass />
            <span>
              <b>자유 항해</b>
              <span>{SHIP_SPECS[freeShip].name} 타고 마음껏 둘러보기</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

function LampIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 8h8l3-3v14l-3-3H4Z" />
      <path d="M19 12h3M18.500 7.500l2-1.500M18.500 16.500l2 1.500M7 16v4" />
    </svg>
  )
}

export const TURNS = [
  '앞쪽',
  '오른쪽 앞',
  '오른쪽',
  '오른쪽 뒤',
  '뒤쪽',
  '왼쪽 뒤',
  '왼쪽',
  '왼쪽 앞',
]
const relTurn = (r: Rescue) => {
  const b = r.world.boats[0]
  const d = Math.atan2(r.craft.z - b.z, r.craft.x - b.x) - b.yaw
  return Math.atan2(Math.sin(d), Math.cos(d))
}
export const turnIndex = (rel: number) =>
  ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8

// Where the light or its horn is, seen from the bridge. While the island hides
// the light this only knows the rough side, and it pulses with every horn.
function Finder({ r, cue }: { r: Rescue; cue: number }) {
  const rel = relTurn(r)
  const turn = r.visible ? (rel * 180) / Math.PI : turnIndex(rel) * 45
  return (
    <svg
      className={'rsq-finder' + (r.visible ? ' is-seen' : '')}
      viewBox="-32 -32 64 64"
      aria-hidden="true"
    >
      <circle r="30" fill="#0b2536" stroke="#f6ead0" strokeOpacity="0.4" />
      <g key={r.visible ? 'seen' : cue} className="rsq-finder-petal">
        <path
          transform={`rotate(${turn.toFixed(0)})`}
          d={
            r.visible ? 'M0-29-8-15H8Z' : 'M-17-21Q0-34 17-21L9-13Q0-19-9-13Z'
          }
          fill="#ffc54f"
        />
      </g>
      <path d="M0-13C4-7 4.500 0 4 11H-4C-4.500 0-4-7 0-13Z" fill="#dceaf0" />
    </svg>
  )
}

function Tow({ gap, slow }: { gap: number; slow: boolean }) {
  const x = 62 - Math.min(1, Math.max(0, gap - 10) / 60) * 50
  return (
    <svg
      className={'rsq-tow' + (slow ? ' is-slow' : '')}
      viewBox="0 0 120 34"
      role="img"
      aria-label={slow ? '작은 배와 멀어졌어요' : '작은 배가 가까이 있어요'}
    >
      <path
        d={`M${x + 9} 22H80`}
        stroke={slow ? '#ffb45e' : '#82d8c9'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 6"
      />
      <g transform={`translate(${x.toFixed(1)} 22)`}>
        <path d="M-10 0H10L6 7H-7Z" fill="#e8674a" />
        <path d="M-4 0v-7h6v7Z" fill="#fffaf0" />
        <circle cy="-10" r="3" fill="#ffd76f" />
      </g>
      <path d="M80 20h38l-7 11H84Z" fill="#a9c6d5" />
      <path d="M89 20v-6h6V6h6v8h5v6Z" fill="#dceaf0" />
    </svg>
  )
}

function Card({
  art,
  title,
  sub,
  children,
  calling,
}: {
  art?: ReactNode
  title: string
  sub?: string
  children?: ReactNode
  calling?: boolean
}) {
  return (
    <section className={'rsq-card' + (calling ? ' is-calling' : '')}>
      <div className="rsq-say">
        {art}
        <div role="status">
          <b>{title}</b>
          {sub && <span>{sub}</span>}
        </div>
      </div>
      {children}
    </section>
  )
}

function RoutePick({
  kind,
  title,
  sub,
  act,
}: {
  kind: 'outbound' | 'return'
  title: string
  sub: string
  act: Act
}) {
  return (
    <Card title={title} sub={sub}>
      <div className="rsq-routes">
        {/* Same left and right as on the chart: outer is west, inner is east. */}
        {(['outer', 'inner'] as const).map((route) => (
          <button
            type="button"
            key={route}
            className={'rsq-route is-' + route}
            onClick={() => act(kind, route)}
          >
            <RouteArt route={route} />
            <span>
              <b>{ROUTE_NAME[route]}</b>
              <span>{ROUTE_HINT[kind][route]}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}

const near = (a: Point, b: Point, d: number) =>
  Math.hypot(a.x - b.x, a.z - b.z) < d

function NextStep({
  r,
  helm,
  picking,
  tip,
  cue,
  act,
}: {
  r: Rescue
  helm: Helm
  picking: 'outbound' | 'return' | null
  tip: string | null
  cue: number
  act: Act
}) {
  if (picking === 'return')
    return (
      <RoutePick
        kind="return"
        title="“여기 있어요!”"
        sub="작은 배가 대답했어요. 어느 길로 돌아갈까요?"
        act={act}
      />
    )
  if (r.phase === 'signal')
    return (
      <Card
        calling
        art={<Finder r={r} cue={cue} />}
        title="찾았다! 작은 배예요"
        sub="불빛으로 대답해 주세요"
      >
        <button
          type="button"
          className="rsq-main"
          onClick={() => act('rescueAnswer')}
        >
          <LampIcon />
          대답하기
        </button>
      </Card>
    )
  if (picking === 'outbound')
    return (
      <RoutePick
        kind="outbound"
        title="어느 길로 찾아갈까요?"
        sub="길을 고르면 배가 알아서 가요"
        act={act}
      />
    )

  const escort = r.phase === 'escort'
  const guided = escort ? !!r.route : !!r.outbound
  const back =
    helm === 'auto' ? null : (
      <button
        type="button"
        className="rsq-main"
        onClick={() => act(guided ? 'resume' : 'choose')}
      >
        <Navigation />
        {!guided ? '길 고르기' : helm === 'stop' ? '다시 출발' : '길 따라가기'}
      </button>
    )

  if (escort) {
    const tow = <Tow gap={r.gap} slow={r.slow} />
    const ship = r.world.boats[0]
    const waiting = helm === 'stop' || (helm === 'manual' && !r.goal)
    const allInside =
      near(ship, r.home, HARBOR_ZONE.r) && near(r.craft, r.home, HARBOR_ZONE.r)
    // Stopped at the harbor mouth: the trip only ends with both boats inside.
    if (waiting && near(ship, r.home, 35) && !allInside)
      return (
        <Card
          art={tow}
          title="항구 안으로 조금만 더!"
          sub="작은 배도 함께 들어가야 해요"
        >
          {back}
        </Card>
      )
    if (r.slow)
      return (
        <Card
          art={tow}
          title="조금만 천천히"
          sub={
            r.speed === 'slow' || helm === 'stop'
              ? '작은 배가 따라오고 있어요'
              : '작은 배가 멀어졌어요'
          }
        >
          {back ??
            (r.speed !== 'slow' && (
              <button
                type="button"
                className="rsq-main"
                onClick={() => act('speed', 'slow')}
              >
                <SpeedIcon n={1} />
                천천히 가기
              </button>
            ))}
        </Card>
      )
    if (helm === 'stop')
      return (
        <Card art={tow} title="배를 멈췄어요" sub="작은 배도 곁에서 기다려요">
          {back}
        </Card>
      )
    return (
      <Card
        art={tow}
        title={near(r.world.boats[0], r.home, 62) ? '항구가 보여요' : '함께 가는 중'}
        sub={
          near(r.world.boats[0], r.home, 62)
            ? '작은 배와 나란히 들어가요'
            : '작은 배가 뒤따라와요'
        }
      >
        {back}
      </Card>
    )
  }

  if (r.phase === 'depart' && helm === 'auto')
    return (
      <Card
        art={<Finder r={r} cue={cue} />}
        title="등대 너머로 출발!"
        sub={tip ?? '바다를 누르면 그쪽으로도 가요'}
      />
    )
  const side = TURNS[turnIndex(relTurn(r))]
  if (r.visible)
    return (
      <Card
        art={<Finder r={r} cue={cue} />}
        title="저기, 움직이는 불빛!"
        sub={tip ?? `우리 배의 ${side}이에요. 가까이 가요`}
      >
        {back}
      </Card>
    )
  return (
    <Card
      art={<Finder r={r} cue={cue} />}
      title={
        helm === 'stop'
          ? '멈춰서 둘러봐요'
          : helm === 'manual'
            ? r.goal
              ? '가리킨 바다로 가는 중'
              : '여기서 둘러봐요'
            : '깜빡이는 불빛을 찾는 중'
      }
      sub={tip ?? `${side}에서 작은 뱃고동이 울려요`}
    >
      {back}
    </Card>
  )
}

function SpeedIcon({ n }: { n: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${14.5 - n * 3 + i * 6} 6l5 6-5 6`} />
      ))}
    </svg>
  )
}

export function SpeedDial({
  speed,
  stopped,
  act,
}: {
  speed: Rescue['speed']
  stopped: boolean
  act: Act
}) {
  return (
    <div className="rsq-speed" role="group" aria-label="속력">
      {(
        [
          ['slow', '천천히'],
          ['cruise', '보통'],
          ['fast', '빠르게'],
        ] as const
      ).map(([id, label], i) => (
        <button
          type="button"
          key={id}
          aria-pressed={!stopped && speed === id}
          onClick={() => act('speed', id)}
        >
          <SpeedIcon n={i + 1} />
          {label}
        </button>
      ))}
    </div>
  )
}

function Dock({ r, helm, act }: { r: Rescue; helm: Helm; act: Act }) {
  const stopped = helm === 'stop'
  return (
    <div className="rsq-dock">
      <SpeedDial speed={r.speed} stopped={stopped} act={act} />
      <button
        type="button"
        className="rsq-stop"
        disabled={stopped}
        onClick={() => act('stop')}
      >
        <Square />
        멈춤
      </button>
    </div>
  )
}

const STEPS = [
  ['출항', Ship],
  ['찾기', Search],
  ['함께', LampIcon],
  ['항구', Anchor],
] as const
const STEP_OF: Record<Rescue['phase'], number> = {
  depart: 0,
  search: 1,
  signal: 1,
  choice: 2,
  escort: 2,
  arrived: 3,
}

export function PauseCard({
  chart,
  muted,
  volume,
  reduceFx,
  act,
  children,
}: {
  chart: boolean
  muted: boolean
  volume: number
  reduceFx: boolean
  act: Act
  children: ReactNode
}) {
  const silent = muted || volume <= 0.01
  return (
    <section className="rsq-card rsq-pause" aria-label="잠깐 쉬기">
      <div className="rsq-say">
        <div>
          <b>잠깐 쉬어요</b>
          <span>
            {chart
              ? '배는 이 자리에서 기다려요'
              : '화면을 돌리거나 확대해서 둘러봐요'}
          </span>
        </div>
      </div>
      <button type="button" className="rsq-main" onClick={() => act('pause')}>
        <Play />
        계속하기
      </button>
      <div className="rsq-set">
        <button
          type="button"
          aria-label={muted ? '소리 켜기' : '소리 끄기'}
          onClick={() => act('mute')}
        >
          {silent ? <VolumeX /> : <Volume2 />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={muted ? 0 : Math.round(volume * 100)}
          aria-label="음량"
          onChange={(e) => act('volume', Number(e.currentTarget.value) / 100)}
        />
        <button
          type="button"
          aria-pressed={reduceFx}
          onClick={() => act('reduceFx')}
        >
          흔들림 줄이기
        </button>
      </div>
      <div className="rsq-links">{children}</div>
    </section>
  )
}

function foundPlace(r: Rescue) {
  if (!r.found) return '섬 너머'
  const names = ['동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽']
  return `등대 ${names[turnIndex(Math.atan2(r.found.z - r.beacon.z, r.found.x - r.beacon.x))]}`
}

function Journal({ r, act }: { r: Rescue; act: Act }) {
  const next = nextRoute(r)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus({ preventScroll: true }), [])
  return (
    <div className="rsq-journal-shade">
      <section className="rsq-journal" aria-labelledby="rsq-journal-title">
        <div className="rsq-journal-map">
          <RescueChart r={r} journal />
        </div>
        <div className="rsq-journal-page">
          <h2 id="rsq-journal-title" ref={head} tabIndex={-1}>
            모두 돌아왔어요!
          </h2>
          <p>{SHIP_SPECS[r.ship].name}의 항해일지</p>
          <dl>
            <div className="is-out">
              <dt>갈 때</dt>
              <dd>{r.outbound ? ROUTE_NAME[r.outbound] : '우리가 찾은 길'}</dd>
            </div>
            <div className="is-found">
              <dt>만난 곳</dt>
              <dd>{foundPlace(r)}</dd>
            </div>
            <div className="is-back">
              <dt>올 때</dt>
              <dd>{r.route ? ROUTE_NAME[r.route] : '우리가 찾은 길'}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="rsq-main"
            onClick={() => act('replay')}
          >
            <RotateCcw />
            이번엔 {ROUTE_NAME[next]}로
          </button>
          <button
            type="button"
            className="rsq-explore"
            onClick={() => act('explore')}
          >
            <Compass />
            더 둘러보기
          </button>
          <div className="rsq-links">
            <button type="button" onClick={() => act('reships')}>
              <Ship />
              배 바꾸기
            </button>
            <button type="button" onClick={() => act('leave')}>
              <LogOut />
              나가기
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default function RescueUI({
  r,
  freeShip,
  helm,
  paused,
  chart,
  choosing,
  journal,
  cue,
  tip,
  muted,
  volume,
  reduceFx,
  act,
}: {
  r: Rescue | null
  freeShip: ShipClass
  helm: Helm
  paused: boolean
  chart: boolean
  choosing: boolean
  journal: boolean
  cue: number
  tip: string | null
  muted: boolean
  volume: number
  reduceFx: boolean
  act: Act
}) {
  if (!r)
    return (
      <div className="rsq" data-calm={reduceFx || undefined}>
        <Picker freeShip={freeShip} act={act} />
      </div>
    )
  if (journal)
    return (
      <div className="rsq" data-calm={reduceFx || undefined}>
        <Journal r={r} act={act} />
      </div>
    )
  const early = r.phase === 'depart' || r.phase === 'search'
  const picking =
    r.phase === 'choice'
      ? 'return'
      : early && !r.outbound && (choosing || helm !== 'manual')
        ? 'outbound'
        : null
  const step = STEP_OF[r.phase]
  const arrived = r.phase === 'arrived'
  return (
    <div
      className="rsq"
      data-chart={chart || undefined}
      data-calm={reduceFx || undefined}
    >
      <div className="rsq-top">
        <ol className="rsq-steps" aria-label="모험 순서">
          {STEPS.map(([label, Icon], i) => (
            <li
              key={label}
              className={i < step ? 'is-done' : i === step ? 'is-now' : ''}
              aria-current={i === step ? 'step' : undefined}
            >
              <Icon />
              <span>{label}</span>
            </li>
          ))}
        </ol>
        {!arrived && (
          <div className="rsq-top-tools">
            <button
              type="button"
              className="rsq-pill"
              aria-pressed={chart}
              onClick={() => act('map')}
            >
              {chart ? <Ship /> : <MapIcon />}
              {chart ? '바다' : '해도'}
            </button>
            <button
              type="button"
              className="rsq-pill"
              aria-label={paused ? '계속하기' : '쉬기와 나가기'}
              onClick={() => act('pause')}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? '계속' : '쉬기'}
            </button>
          </div>
        )}
      </div>
      {chart && (
        <div className="rsq-chart">
          <RescueChart
            r={r}
            choosing={paused ? null : picking}
            manual={helm === 'manual'}
            onSail={(p) => act('sail', p)}
            onAnswer={() => act('rescueAnswer')}
            onRoute={(route) => {
              if (picking) act(picking, route)
            }}
          />
        </div>
      )}
      <div className="rsq-bottom">
        {paused ? (
          <PauseCard
            chart={chart}
            muted={muted}
            volume={volume}
            reduceFx={reduceFx}
            act={act}
          >
            <button type="button" onClick={() => act('restart')}>
              <RotateCcw />
              처음부터
            </button>
            <button type="button" onClick={() => act('reships')}>
              <Ship />
              배 바꾸기
            </button>
            <button type="button" onClick={() => act('leave')}>
              <LogOut />
              나가기
            </button>
          </PauseCard>
        ) : arrived ? (
          <Card title="항구에 도착!" sub="작은 배도 무사히 돌아왔어요" />
        ) : (
          <>
            <NextStep
              r={r}
              helm={helm}
              picking={picking}
              tip={tip}
              cue={cue}
              act={act}
            />
            {!picking && <Dock r={r} helm={helm} act={act} />}
          </>
        )}
      </div>
    </div>
  )
}
