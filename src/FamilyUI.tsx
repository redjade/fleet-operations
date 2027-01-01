import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Coffee, LogOut, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { SPOTS, type SpotId } from './rescue'
import { SHIP_SPECS } from './ship'
import type { ShipClass } from './sim'
import { SpotIcon } from './spots'

export type FamilySignal = {
  kind: 'look' | 'wait' | 'follow' | 'praise' | 'help'
  // Only 'look' points at a place.
  spot: SpotId | null
  // Voyage time in seconds.
  at: number
}

export type FamilyInfo = {
  code: string
  phase: 'waiting' | 'playing' | 'done' | 'ended'
  self: 0 | 1
  // Indexed by slot.
  ships: ShipClass[]
  round: number
  target: SpotId | null
  leader: 0 | 1 | null
  discoveries: { subject: 'light' | 'fishing'; by: 0 | 1 }[]
  home: [boolean, boolean]
  // True while a seat is disconnected (temporary helm or after grace timeout).
  away: [boolean, boolean]
  hurry: [boolean, boolean]
  canHurry: boolean
  // The last signal of each sender.
  signals: [FamilySignal | null, FamilySignal | null]
  // `asked` is the ship that asked for a rest and still waits for an answer.
  rest: { asked: 0 | 1 | null; paused: boolean; ready: [boolean, boolean] }
}

type Act = (k: string, v?: unknown) => void

// Korean particles: 워싱턴이 and 워싱턴을, but 미즈호가 and 미즈호를.
const closed = (name: string) =>
  (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0
export const withSubject = (name: string) => name + (closed(name) ? '이' : '가')
export const withObject = (name: string) => name + (closed(name) ? '을' : '를')

// Two ships of one class would share a name, so the other one is just family.
export function mateName({ ships, self }: FamilyInfo) {
  const mate = ships[1 - self]
  return mate && mate !== ships[self] ? SHIP_SPECS[mate].name : '가족 배'
}

const HULL =
  'M0 20H96L86 36H11Q3 32 0 20ZM30 20V10H38V2H46V10H60V20ZM64 20V13H76V20ZM14 20V15H24V20Z'

export function Scene({ mate }: { mate: 'here' | 'awaited' | 'gone' }) {
  return (
    <svg
      className="fam-art"
      viewBox="0 0 480 170"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fam-sky" x2="0" y2="1">
          <stop offset="0" stopColor="#2f6f8c" />
          <stop offset="0.55" stopColor="#f0a878" />
          <stop offset="1" stopColor="#ffd99a" />
        </linearGradient>
        <linearGradient id="fam-ray">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 0H480V170H0Z" fill="url(#fam-sky)" />
      {/* A tall frame shows only the middle, so freeSail.css gathers the sun, the
          lighthouse and both ships there. */}
      <circle className="fam-sun" cx="262" cy="104" r="30" fill="#fff0bd" />
      <g className="fam-light">
        <g className="fam-ray" fill="url(#fam-ray)">
          <path d="M346 42 500 18V66Z" />
          <path d="M346 42 500 18V66Z" transform="translate(692 0) scale(-1 1)" />
        </g>
        <path d="M286 112Q312 88 346 86T410 112Z" fill="#6f5a4b" />
        <path d="M338 88 341 50H351L354 88Z" fill="#fffaf0" />
        <path d="M339.500 72H352.500L351.600 61H340.400Z" fill="#c4452f" />
        <path d="M340 50V38L346 32 352 38V50Z" fill="#ffc54f" stroke="#4a2b22" strokeWidth="2" />
      </g>
      <path d="M0 108H480V170H0Z" fill="#2d7389" />
      <path className="fam-sun" d="M232 114H292M242 121H282M250 128H274" stroke="#ffe3a8" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      <g className="fam-boat-own" transform="translate(128 98)">
        <path d={HULL} fill="#17384c" />
        <path d="M42 2V-10L56-5.500 42-1" fill="#ffc54f" stroke="#17384c" strokeWidth="1.500" />
      </g>
      <g
        className="fam-boat-mate"
        transform="translate(246 112)"
        opacity={mate === 'gone' ? 0.3 : 1}
      >
        <path
          d={HULL}
          fill={mate === 'awaited' ? '#ffffff26' : '#1f8f7a'}
          stroke={mate === 'awaited' ? '#fff8e6' : 'none'}
          strokeWidth="2"
          strokeDasharray="5 4"
        />
        {mate !== 'awaited' && (
          <path d="M42 2V-10L56-5.500 42-1" fill="#fff8e6" stroke="#17384c" strokeWidth="1.500" />
        )}
      </g>
      <path
        d="M0 138q15-9 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0V170H0Z"
        fill="#1d5a70"
      />
      <path
        d="M-15 152q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0V170H-15Z"
        fill="#17485b"
      />
    </svg>
  )
}

function Crew({ info }: { info: FamilyInfo }) {
  return (
    <ul className="fam-crew" aria-label="함께한 배">
      {([info.self, info.self === 0 ? 1 : 0] as const).map((slot) => {
        const ship = info.ships[slot]
        const own = slot === info.self
        const away = !own && info.away[slot]
        return (
          <li key={slot} data-mate={!own || undefined}>
            <span className="fam-dot" />
            <span>
              {own ? '내 배' : away ? '가족 배 · 임시 조종' : '가족 배'}
              <b>{ship ? SHIP_SPECS[ship].name : '기다리는 중'}</b>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Waiting({ info }: { info: FamilyInfo }) {
  return (
    <>
      <div className="fam-code">
        <span>방 번호</span>
        <strong>{info.code}</strong>
      </div>
      <ol className="fam-steps">
        <li>다른 기기를 같은 와이파이에 연결해요</li>
        <li>함께하기에서 초대 암호와 방 번호를 넣어요</li>
        <li>타고 싶은 배를 골라 입장하면 바로 출항!</li>
      </ol>
    </>
  )
}

function Logbook({ info }: { info: FamilyInfo }) {
  return (
    <ul className="fam-log">
      {info.discoveries.map(({ subject, by }) => (
        <li key={subject}>
          <SpotIcon id={subject} />
          <b>{SPOTS[subject].name}</b>
          <span>
            {by === info.self ? '내가' : withSubject(mateName(info))} 찾았어요
          </span>
        </li>
      ))}
      {info.phase === 'done' && (
        <li>
          <SpotIcon id="home" />
          <b>항구</b>
          <span>
            {info.away[1 - info.self]
              ? '항구에 무사히 돌아왔어요'
              : '두 배가 함께 돌아왔어요'}
          </span>
        </li>
      )}
    </ul>
  )
}

// Shown while the SDK automatically reconnects in the same tab.
// Blocks offline controls underneath while keeping explicit exit possible.
export function ReconnectDialog({
  phase,
  act,
}: {
  phase: FamilyInfo['phase']
  act: Act
}) {
  const box = useRef<HTMLDialogElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    head.current?.focus({ preventScroll: true })
    const hold = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') e.preventDefault()
    }
    addEventListener('keydown', hold, true)
    return () => {
      removeEventListener('keydown', hold, true)
      dialog?.close()
    }
  }, [])

  return (
    <dialog
      ref={box}
      className="fam-shade sig-rest sig-reconn"
      aria-labelledby="reconn-title"
      onCancel={(e) => e.preventDefault()}
      onClose={() => box.current?.showModal()}
    >
      <section className="fam-card">
        <Scene mate="awaited" />
        <div className="fam-page">
          <div>
            <small>가족 항해 · 임시 조종</small>
            <h2 id="reconn-title" ref={head} tabIndex={-1}>
              다시 연결하고 있어요
            </h2>
            <p role="status">
              {phase === 'done'
                ? '잠시만 기다려 주세요. 연결되면 항해일지로 바로 돌아가요.'
                : '잠시만 기다려 주세요. 내 배는 임시 조종으로 안전하게 항해해요.'}
            </p>
          </div>
          <div className="sig-reconn-pill" aria-hidden="true">
            <RotateCcw className="sig-spin" />
            <span>같은 배로 돌아가는 중</span>
          </div>
          <button
            type="button"
            className="fam-leave"
            onClick={() => act('leave')}
          >
            <LogOut />
            나가기
          </button>
        </div>
      </section>
    </dialog>
  )
}

export function FamilyUI({
  info,
  reconnecting = false,
  act,
}: {
  info: FamilyInfo
  reconnecting?: boolean
  act: Act
}) {
  const { phase } = info
  const mateAway = info.away[1 - info.self]
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus({ preventScroll: true }), [phase])

  let title = '곧 출항해요'
  let lead = '바다를 준비하고 있어요'
  let body: ReactNode = null
  if (phase === 'waiting') {
    title = '가족을 기다려요'
    lead = '두 배가 모이면 함께 출항해요'
    body = <Waiting info={info} />
  } else if (phase === 'done') {
    title = mateAway ? '무사히 마쳤어요!' : '함께 해냈어요!'
    lead = mateAway
      ? '가족이 1분 안에 돌아오지 못하면 새 방에서 다시 만나요.'
      : info.round > 1
        ? `벌써 ${info.round}번째 가족 항해를 마쳤어요`
        : '우리 가족의 항해일지'
    body = (
      <>
        <Crew info={info} />
        <Logbook info={info} />
      </>
    )
  } else if (phase === 'ended') {
    title = '항해가 끝났어요'
    lead = '함께하던 배와 연결이 끝났어요. 새 방에서 다시 만나요'
    body = info.discoveries.length > 0 && <Logbook info={info} />
  }

  return (
    <div className="rsq fam" data-phase={phase}>
      {reconnecting && <ReconnectDialog phase={phase} act={act} />}
      <div className="fam-shade">
        <section className="fam-card" aria-labelledby="fam-title">
          <Scene
            mate={
              phase === 'waiting'
                ? 'awaited'
                : phase === 'ended' || mateAway
                  ? 'gone'
                  : 'here'
            }
          />
          <div className="fam-page">
            <div>
              <small>가족 항해</small>
              <h2 id="fam-title" ref={head} tabIndex={-1}>
                {title}
              </h2>
              <p role="status">{lead}</p>
            </div>
            {body}
            {phase === 'done' && (
              <button
                type="button"
                className="rsq-main"
                disabled={mateAway || reconnecting}
                onClick={() => act('again')}
              >
                <RotateCcw />
                {mateAway
                  ? '가족이 돌아오면 다시 출항해요'
                  : '한 번 더 항해하기'}
              </button>
            )}
            <button type="button" className="fam-leave" onClick={() => act('leave')}>
              <LogOut />
              {phase === 'ended' ? '돌아가기' : '나가기'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

// Only this player's menu: the shared sea does not wait for it.
export function FamilyMenu({
  chart,
  muted,
  volume,
  reduceFx,
  canRest,
  mateAway = false,
  act,
}: {
  chart: boolean
  muted: boolean
  volume: number
  reduceFx: boolean
  canRest: boolean
  mateAway?: boolean
  act: Act
}) {
  return (
    <section className="rsq-card rsq-pause" aria-label="내 메뉴">
      <div className="rsq-say">
        <div>
          <b>내 메뉴</b>
          <span>
            {mateAway
              ? '가족 배는 임시 조종 중이에요. 혼자서도 항해를 마칠 수 있어요.'
              : '바다와 배는 계속 움직여요. 나가면 함께하는 항해가 끝나요.'}
          </span>
        </div>
      </div>
      <button type="button" className="rsq-main" onClick={() => act('pause')}>
        <Play />
        항해로 돌아가기
      </button>
      <div className="rsq-set">
        <button
          type="button"
          aria-label={muted ? '소리 켜기' : '소리 끄기'}
          onClick={() => act('mute')}
        >
          {muted || volume <= 0.01 ? <VolumeX /> : <Volume2 />}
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
      <div className="rsq-links">
        {!chart && (
          <button type="button" onClick={() => act('reset')}>
            <RotateCcw />
            시점 복귀
          </button>
        )}
        <button
          type="button"
          disabled={!canRest}
          onClick={() => act('rest', 'ask')}
        >
          <Coffee />
          함께 쉬기
        </button>
        <button type="button" onClick={() => act('leave')}>
          <LogOut />
          나가기
        </button>
      </div>
    </section>
  )
}
