import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { Navigation } from 'lucide-react'
import { scopeFov, type Lookout } from './lookout'
import { SPOTS, type Rescue } from './rescue'
import { AidButton, SUBJECTS } from './SearchAids'
import { SpotIcon } from './spots'

type Act = (k: string, v?: unknown) => void
type Free = NonNullable<Rescue['free']>
type Words = { title: string; sub: string }

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}

// The eyepiece. It covers the whole sea, so no touch can steer the ship.
export function ScopeSight({
  scope,
  sky,
  act,
}: {
  scope: Lookout
  sky: boolean
  act: Act
}) {
  const glass = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number; live: boolean }>())
  const spread = useRef(0)
  useEffect(() => glass.current?.focus({ preventScroll: true }), [])

  // The scenery stays under the finger at either magnification.
  const pan = (right: number, up: number) => {
    const box = glass.current?.getBoundingClientRect()
    if (!box?.height) return
    const fov = (scopeFov(scope.zoom, box.width / box.height) * Math.PI) / 180
    const perPixel = (2 * Math.tan(fov / 2)) / box.height
    act('pan', [right * perPixel, up * perPixel])
  }
  const zoom = (next: 2 | 4) => {
    if (next !== scope.zoom) act('zoom', next)
  }
  const apart = () => {
    const [a, b] = [...fingers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (sky) act('sky')
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, live: false })
    if (fingers.current.size === 2) spread.current = apart()
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const finger = fingers.current.get(e.pointerId)
    if (!finger) return
    const dx = e.clientX - finger.x
    const dy = e.clientY - finger.y
    // A resting finger trembles a little; that must not let go of the target.
    if (!finger.live && Math.hypot(dx, dy) < 4) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, live: true })
    if (fingers.current.size === 1) pan(-dx, dy)
    else if (fingers.current.size === 2) {
      const now = apart()
      if (now > spread.current * 1.25) zoom(4)
      else if (now < spread.current * 0.8) zoom(2)
      else return
      spread.current = now
    }
  }
  const onEnd = (e: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId)
  }
  const onKey = (e: KeyboardEvent) => {
    const step = KEYS[e.key]
    if (!step) return
    e.preventDefault()
    pan(step[0] * 20, step[1] * 20)
  }

  const found = scope.status === 'found'
  return (
    <div
      ref={glass}
      className="scope-sight"
      data-status={scope.status}
      role="group"
      aria-label="망원경으로 보는 바다. 끌거나 화살표 키로 둘러봐요"
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onLostPointerCapture={onEnd}
      onWheel={(e) => {
        if (e.deltaY) zoom(e.deltaY < 0 ? 4 : 2)
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={onKey}
    >
      <svg className="scope-reticle" viewBox="-100 -100 200 200" aria-hidden="true">
        <circle r="98.500" stroke="#c9a45c" strokeWidth="2.500" />
        <circle r="96" stroke="#f6ead0" strokeOpacity="0.35" strokeWidth="0.800" />
        <path
          d="M-46 0H-26M26 0H46M0-46V-26M0 26V46"
          stroke="#fff"
          strokeOpacity="0.700"
        />
        <circle r="19" stroke="#fff" strokeOpacity="0.750" strokeWidth="1.200" />
        <circle
          className="scope-progress"
          r="19"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={found ? 0 : 1 - scope.progress}
          stroke={found ? '#8fe0c8' : '#ffc54f'}
          strokeWidth="3.500"
          transform="rotate(-90)"
        />
      </svg>
    </div>
  )
}

// Korean subject and object particles: 어선이 and 어선을, but 등대가 and 등대를.
const ends = (name: string) => (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0
const subject = (name: string) => name + (ends(name) ? '이' : '가')
const object = (name: string) => name + (ends(name) ? '을' : '를')

const HAZY: Record<Free['weather'], string> = {
  clear: '아직 멀어서 잘 안 보여요',
  fog: '안개가 껴서 흐릿해요',
  storm: '비바람에 흐릿해요',
  typhoon: '태풍 때문에 흐릿해요',
}

function wordsFor(free: Free, search: Words | null, sailing: boolean): Words {
  const { status, focus, found } = free.scope
  const name = focus ? SPOTS[focus].name : ''
  const all = found.length === SUBJECTS.length
  const closer = sailing
    ? '지금 그쪽으로 가고 있어요'
    : '배를 움직여 더 가까이 가 봐요'
  switch (status) {
    case 'blocked':
      return { title: '섬에 가려서 안 보여요', sub: closer }
    case 'far':
      return { title: HAZY[free.weather], sub: closer }
    case 'aim':
      return {
        title: name ? `${subject(name)} 보여요` : '무언가 보여요',
        sub: '바다를 끌거나 단추로 골라요',
      }
    case 'steady':
      return { title: '좋아요, 그대로!', sub: '잠깐만 가만히 바라봐요' }
    case 'found':
      if (all) return { title: '둘 다 찾았어요!', sub: '눈이 밝은 함장님이에요' }
      return {
        title: name ? `${object(name)} 찾았어요!` : '찾았어요!',
        sub: '남은 하나도 찾아봐요',
      }
  }
  if (search) return search
  return all
    ? { title: '둘 다 찾았어요!', sub: '마음껏 둘러봐요' }
    : { title: '천천히 둘러봐요', sub: '바다를 끌거나 단추를 눌러요' }
}

export function ScopePanel({
  r,
  free,
  search,
  act,
}: {
  r: Rescue
  free: Free
  search: Words | null
  act: Act
}) {
  const { scope } = free
  const { focus, status } = scope
  const sailing = !!focus && free.destination === focus && !!r.goal
  const { title, sub } = wordsFor(free, search, sailing)
  const closer =
    focus && !sailing && (status === 'blocked' || status === 'far') ? focus : null
  return (
    <>
      <div className="scope-say" data-status={status}>
        <div>
          <b role="status">{title}</b>
          <span>{sub}</span>
        </div>
        {closer && (
          <button
            type="button"
            className="scope-closer"
            aria-label={`${SPOTS[closer].name} 쪽으로 가까이 가기`}
            onClick={() => act('visit', closer)}
          >
            <Navigation />
            가까이 가기
          </button>
        )}
      </div>
      <div className="scope-tools">
        <div className="scope-row" role="group" aria-label="찾아볼 것">
          {SUBJECTS.map((id) => {
            const state = scope.found.includes(id)
              ? 'found'
              : scope.contacts.includes(id)
                ? 'contact'
                : 'open'
            const label =
              state === 'found'
                ? '찾았어요'
                : state === 'contact'
                  ? '신호!'
                  : '바라보기'
            return (
              <button
                type="button"
                key={id}
                className="scope-target"
                data-subject={id}
                data-state={state}
                aria-pressed={focus === id}
                aria-label={`${SPOTS[id].name} ${label}`}
                onClick={() => act('focus', id)}
              >
                <SpotIcon id={id} />
                <span>
                  <b>{SPOTS[id].name}</b>
                  <span>{label}</span>
                </span>
              </button>
            )
          })}
        </div>
        <div className="scope-row">
          <div className="scope-zoom" role="group" aria-label="크게 보기">
            {([2, 4] as const).map((n) => (
              <button
                type="button"
                key={n}
                data-zoom={n}
                aria-pressed={scope.zoom === n}
                onClick={() => act('zoom', n)}
              >
                {n}배
              </button>
            ))}
          </div>
          <AidButton
            ship={r.world.boats[0].ship}
            scope={scope}
            className="scope-aid"
            act={act}
          />
        </div>
      </div>
    </>
  )
}
