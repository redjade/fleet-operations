import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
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
  Compass,
  X,
  Square,
  Users,
  RotateCcw,
  HelpCircle,
  Navigation,
  Check,
} from 'lucide-react'
import { start, spawn, step, command, FULL_SPEED, type World } from './sim'
import { view } from './view'
import './style.css'

const solo = () => {
  const w = start()
  w.boats.push(spawn(0))
  return w
}
let w = solo(),
  slot = 0,
  target = 0,
  stopped = false,
  dusk = false,
  panel = '',
  focus = 0,
  wide = false
let room: import('@colyseus/sdk').Room | null = null
let previous: World | undefined
let received = 0
let error = '',
  busy = false
const endpoint = import.meta.env.VITE_GAME_URL as string | undefined
const me = () => w.boats.find((b) => b.slot === slot) ?? w.boats[0]
const canvas = document.createElement('canvas')
document.body.prepend(canvas)
const world = (() => {
  try {
    return view(canvas, act)
  } catch (e) {
    document.getElementById('root')!.textContent =
      '3D 화면을 열 수 없어요. WebGL 2와 하드웨어 가속을 지원하는 브라우저에서 다시 열어 주세요.'
    throw e
  }
})()
function close() {
  if (panel === 'book') {
    focus = 0
    world.reset(wide)
  }
  panel = ''
  error = ''
}
function act(k: string, v?: unknown) {
  if (k === 'aim') {
    target = Number(v)
    return
  }
  if (k === 'time') {
    dusk = !dusk
    return
  }
  if (k === 'map') {
    wide = !wide
    world.reset(wide)
    return
  }
  if (k === 'pause') {
    if (!room) stopped = !stopped
    return
  }
  if (k === 'reset') {
    world.reset((wide = false))
    return
  }
  if (k === 'book' || k === 'help' || k === 'crew') {
    if (panel) close()
    else {
      panel = k
      if (k === 'book') {
        wide = false
        world.reset()
      }
    }
    return
  }
  if (k === 'again') {
    if (room) room.send(k)
    else {
      w = solo()
      target = 0
      stopped = false
      close()
      world.reset((wide = false))
    }
    return
  }
  if ((!room && stopped) || panel) return
  if (k === 'fire') v = target
  if (room) room.send(k, v)
  else command(w, me(), k, v)
}
async function join(invite: string, code: string) {
  if (!endpoint || busy) return
  busy = true
  error = ''
  try {
    const { ColyseusSDK } = await import('@colyseus/sdk')
    const sdk = new ColyseusSDK(endpoint)
    const r = code
      ? await sdk.joinById(code, { invite })
      : await sdk.create('fleet', { invite })
    room = r
    previous = undefined
    received = 0
    r.onMessage('slot', (s: number) => {
      slot = s
    })
    r.onMessage('state', (state: World) => {
      if (room !== r) return
      previous = received && state.time > w.time ? w : undefined
      received = performance.now()
      w = state
    })
    r.onLeave(() => {
      if (room === r) {
        room = null
        slot = 0
        w = solo()
        panel = 'crew'
        error = '연결이 끊겼어요.'
      }
    })
    stopped = false
    close()
  } catch {
    error = '초대 암호와 방 번호를 확인해 주세요.'
  } finally {
    busy = false
  }
}
let last = performance.now()
// Render between received positions; orders and scoring use the latest state.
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
  return {
    ...w,
    time: mix(prev.time, w.time),
    boats: w.boats.map((b) => {
      const a = prev.boats.find((p) => p.slot === b.slot)
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > FULL_SPEED * interval + 0.1)
        return b
      return {
        ...b,
        x: mix(a.x, b.x),
        z: mix(a.z, b.z),
        yaw: mix(a.yaw, b.yaw),
        yawRate: mix(a.yawRate, b.yawRate),
        speed: mix(a.speed, b.speed),
      }
    }),
  }
}
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!room && !stopped && !panel) step(w, dt)
  if (!w.targets[target].hp)
    target = Math.max(
      0,
      w.targets.findIndex((t) => t.hp),
    )
  const display = displayState(now)
  const player = display.boats.find((b) => b.slot === slot)
  if (player) world.draw(display, player, target, dusk, focus)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.repeat) return
  if (e.key === 'Escape') {
    if (panel) close()
    else act('pause')
    return
  }
  if (panel) return
  const key = (
    { ' ': 'fire', m: 'map', p: 'pause', r: 'reset', f: 'scout' } as Record<
      string,
      string
    >
  )[e.key.toLowerCase()]
  if (key) {
    e.preventDefault()
    act(key)
  }
})
const facts = [
  [
    '아이오와급 전함',
    '1944년의 아이오와를 바탕으로 만든 관찰용 모형이에요. 손가락이나 마우스로 돌려 보세요.',
  ],
  [
    '주포 · 16인치',
    '포탑 하나에 포신이 세 개씩 있어요. 앞쪽 두 곳과 뒤쪽 한 곳을 합치면 모두 아홉 문이에요.',
  ],
  [
    '함교와 마스트',
    '함교에서는 항로를 살피고 배를 지휘해요. 높이 솟은 마스트에는 먼 곳을 살피는 장비가 있어요.',
  ],
  [
    '함미의 수상기',
    '배 뒤쪽 발사기에서 출발해요. 돌아올 때는 바다에 내려앉고, 배의 기중기로 끌어올려요.',
  ],
]
function App() {
  const [, refresh] = useState(0)
  useEffect(() => {
    const id = setInterval(() => refresh((n) => n + 1), 100)
    return () => clearInterval(id)
  }, [])
  const b = me()
  if (!b) return null
  const hit = w.targets.reduce((n, t) => n + 3 - t.hp, 0)
  const blocked = !room && (stopped || !!panel)
  return (
    <>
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
          {endpoint && (
            <button onClick={() => act('crew')}>
              <Users />
              {room ? room.roomId : '함께하기'}
            </button>
          )}
          <button title="시간대 변경" onClick={() => act('time')}>
            {dusk ? <Sunset /> : <Sun />}
          </button>
          <button title="조작법" onClick={() => act('help')}>
            <HelpCircle />
          </button>
          {!room && (
            <button
              title={stopped ? '계속하기' : '일시정지'}
              onClick={() => act('pause')}
            >
              {stopped ? <Play /> : <Pause />}
            </button>
          )}
        </div>
      </header>
      {!panel && (
        <div className="objective">
          <small>
            {room ? '협동 훈련  ·  ' + w.boats.length + ' / 8' : '사격 훈련'}{' '}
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
        </div>
      )}
      {!panel &&
        !stopped &&
        !b.goal &&
        b.speed === 0 &&
        !w.shots.length &&
        hit === 0 &&
        b.flight === 0 && (
          <div className="hint">바다를 눌러 이동 · 드래그로 둘러보기</div>
        )}
      {!panel && (
        <footer>
          <section className="info">
            <small>BB-61 &nbsp; / &nbsp; 전함</small>
            <b>아이오와</b>
            <span>
              <Navigation size={15} /> {Math.round((b.speed / FULL_SPEED) * 33)}{' '}
              kn &nbsp; · &nbsp;{' '}
              {String(
                ((Math.round((b.yaw * 180) / Math.PI + 90) % 360) + 360) % 360,
              ).padStart(3, '0')}
              °
            </span>
          </section>
          <nav>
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
            <button
              className="fire"
              onClick={() => act('fire')}
              disabled={blocked || b.reload > 0 || !w.targets[target].hp}
            >
              <Crosshair />
              {b.reload > 0 ? Math.ceil(b.reload) + '초' : '주포 발사'}
            </button>
            <button
              onClick={() => act('scout')}
              disabled={blocked || b.flight > 0}
            >
              <Plane />
              {b.flight > 0 ? Math.ceil(b.flight) + '초' : '수상기'}
            </button>
            <button onClick={() => act('map')}>
              {wide ? <Compass /> : <Map />}
              {wide ? '복귀' : '해도'}
            </button>
          </nav>
          <section className="radar">
            <div className="north">N</div>
            <div
              className="plot"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                act('sail', [
                  ((e.clientX - r.left) / r.width - 0.5) * 420,
                  ((e.clientY - r.top) / r.height - 0.5) * 420,
                ])
              }}
            >
              {w.targets.map(
                (t, i) =>
                  t.hp > 0 && (
                    <button
                      aria-label={'표적 ' + (i + 1)}
                      key={i}
                      className={target === i ? 'picked' : ''}
                      onClick={(e) => {
                        e.stopPropagation()
                        target = i
                      }}
                      style={{
                        left: 50 + t.x / 4.2 + '%',
                        top: 50 + t.z / 4.2 + '%',
                      }}
                    />
                  ),
              )}
              {w.boats.map((p) => (
                <Navigation
                  key={p.slot}
                  size={15}
                  fill={p === b ? 'white' : 'cyan'}
                  style={{
                    left: 50 + p.x / 4.2 + '%',
                    top: 50 + p.z / 4.2 + '%',
                    transform:
                      'translate(-50%,-50%) rotate(' +
                      (45 + (p.yaw * 180) / Math.PI) +
                      'deg)',
                  }}
                />
              ))}
            </div>
          </section>
        </footer>
      )}
      {panel === 'book' && (
        <aside>
          <small>함선 대백과 &nbsp; / &nbsp; USS IOWA</small>
          <button className="close" onClick={close} title="닫기">
            <X />
          </button>
          <h2>{facts[focus][0]}</h2>
          <p>{facts[focus][1]}</p>
          <div className="tabs">
            {['전경', '주포', '함교', '수상기'].map((n, i) => (
              <button
                className={i === focus ? 'active' : ''}
                key={n}
                onClick={() => {
                  focus = i
                  world.focus(i)
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </aside>
      )}
      {stopped && !panel && !w.win && (
        <button className="resume" onClick={() => act('pause')}>
          <Play />
          관찰 중 · 계속하기
        </button>
      )}
      {(w.win || panel === 'help' || panel === 'crew') && (
        <div className="shade">
          <section className="modal">
            {w.win ? (
              <>
                <Check />
                <h2>모든 표적 명중!</h2>
                <p>내가 맞힌 포탄은 {b.score}발이에요.</p>
                <button onClick={() => act('again')}>
                  <RotateCcw />
                  다시 훈련하기
                </button>
              </>
            ) : (
              <>
                <button className="close" title="닫기" onClick={close}>
                  <X />
                </button>
                {panel === 'help' ? (
                  <>
                    <small>함장 안내서</small>
                    <h2>다섯 표적을 세 번씩!</h2>
                    <p>
                      오른쪽 해도의 빨간 점을 누르면 표적이 선택돼요. 주포 발사
                      버튼이나 스페이스 키로 포탄을 쏘세요. 재장전에는 3초가
                      걸려요.
                    </p>
                    <p>
                      바다를 누르면 이동하고 배를 누르면 자세히 볼 수 있어요.
                      드래그로 회전하고 휠이나 두 손가락으로 확대하세요.
                    </p>
                    <p>
                      M 해도　 R 시점 복귀　 F 수상기
                      <br />
                      {room
                        ? '함께 훈련할 때는 시간이 계속 흘러요.'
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
                    <p>함께하는 함장 {w.boats.length} / 8</p>
                    <button
                      onClick={() => {
                        const r = room
                        room = null
                        void r?.leave()
                        w = solo()
                        slot = 0
                        close()
                      }}
                    >
                      나가기
                    </button>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      const data = new FormData(e.currentTarget)
                      void join(
                        String(data.get('key')),
                        String(data.get('code')).trim(),
                      )
                    }}
                  >
                    <h2>함께 훈련하기</h2>
                    <input
                      type="password"
                      required
                      name="key"
                      placeholder="초대 암호"
                      autoComplete="off"
                    />
                    <input
                      name="code"
                      placeholder="방 번호 · 비우면 새 방"
                      maxLength={12}
                    />
                    <button disabled={busy}>{busy ? '접속 중' : '입장'}</button>
                    <p>{error}</p>
                  </form>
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
