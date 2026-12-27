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
  Swords,
  Target,
  AlertTriangle,
  Ship,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  start,
  spawn,
  duel,
  step,
  command,
  FULL_SPEED,
  type World,
  type ShipClass,
} from './sim'
import { view } from './view'
import { createAudio } from './audio'
import './style.css'

const shipMeta: Record<
  ShipClass,
  {
    code: string
    role: string
    name: string
    en: string
    speedKn: number
    tabs: [string, string, string, string]
    facts: [string, string][]
  }
> = {
  iowa: {
    code: 'BB-61',
    role: '전함',
    name: '아이오와',
    en: 'USS IOWA',
    speedKn: 33,
    tabs: ['전경', '주포', '함교', '수상기'],
    facts: [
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
    ],
  },
  bismarck: {
    code: '1941',
    role: '전함',
    name: '비스마르크',
    en: 'BISMARCK',
    speedKn: 30,
    tabs: ['전경', '주포', '함교', '연돌·수상기'],
    facts: [
      [
        '비스마르크급 전함',
        '1941년의 비스마르크를 바탕으로 만든 관찰용 모형이에요. 넓은 선체와 짙은 회색 포탑 지붕이 특징이에요.',
      ],
      [
        '주포 · 38cm',
        '포탑 하나에 포신이 두 개씩 있어요. 앞쪽 두 곳과 뒤쪽 두 곳을 합치면 모두 여덟 문이에요.',
      ],
      [
        '장갑 함교와 거리측정기',
        '계단식으로 솟은 튼튼한 함교 위에는 적의 거리를 재는 광학 측정기가 올라가 있어요.',
      ],
      [
        '단일 연돌과 수상기',
        '가운데의 커다란 굴뚝 하나와 선체 중앙의 수상기 발사대가 비스마르크만의 실루엣을 만들어요.',
      ],
    ],
  },
}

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
let w = solo(),
  slot = 0,
  target = 0,
  stopped = false,
  dusk = false,
  panel = '',
  focus = 0,
  wide = false
let notice: Notice | null = null
const seenLaunched = new Set<string>()
const seenResolved = new Set<string>()
let prevOutcome: World['outcome'] = 'playing'
const sfx = createAudio()
let muted = false
let room: import('@colyseus/sdk').Room | null = null
let previous: World | undefined
let received = 0
let error = '',
  busy = false
const endpoint = import.meta.env.VITE_GAME_URL as string | undefined
const me = () => w.boats.find((b) => b.slot === slot) ?? w.boats[0]
const shotKey = (s: World['shots'][number]) =>
  `${s.from}:${s.x.toFixed(1)}:${s.z.toFixed(1)}:${s.tx.toFixed(1)}:${s.tz.toFixed(1)}`
const resetFeedback = () => {
  notice = null
  seenLaunched.clear()
  seenResolved.clear()
  prevOutcome = 'playing'
}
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
  if (k === 'mute') {
    sfx.unlock()
    muted = sfx.toggleMute()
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
  if (k === 'ship') {
    if (room) return
    ship = ship === 'iowa' ? 'bismarck' : 'iowa'
    if (w.mode === 'duel') {
      w = duel(w.difficulty, ship)
      target = 1
    } else {
      w = solo(ship)
      target = 0
    }
    slot = 0
    stopped = false
    resetFeedback()
    close()
    world.reset((wide = false))
    return
  }
  if (k === 'mode') {
    if (room) return
    if (v === 'training') {
      w = solo(ship)
      slot = 0
      target = 0
    } else {
      w = duel(v === 'normal' ? 'normal' : 'easy', ship)
      slot = 0
      target = 1
    }
    stopped = false
    resetFeedback()
    close()
    world.reset((wide = false))
    return
  }
  if (k === 'again') {
    if (room) room.send(k)
    else {
      if (w.mode === 'duel') {
        w = duel(w.difficulty, ship)
        target = 1
      } else {
        w = solo(ship)
        target = 0
      }
      slot = 0
      stopped = false
      resetFeedback()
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
    resetFeedback()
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
        ship = 'iowa'
        w = solo('iowa')
        resetFeedback()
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
          sfx.salvo(
            shooter?.ship === 'bismarck' ? 2 : 3,
            dist,
            s.team !== playerTeam,
          )
          if (s.from === slot) world.shake(0.32)
          if (w.mode === 'duel' && s.team !== playerTeam) sfx.warning()
        }
      }
      if (s.resolved && !seenResolved.has(key)) {
        seenResolved.add(key)
        const dist = Math.hypot(s.tx - playerBoat.x, s.tz - playerBoat.z)
        if (w.mode === 'duel' && (s.result === 'hit' || s.result === 'glance')) {
          const playerHurt = s.team !== playerTeam
          sfx.hit(s.result === 'glance', playerHurt, dist)
          if (playerHurt) world.shake(s.result === 'hit' ? 0.55 : 0.25)
        } else {
          sfx.splash(dist)
        }
        if (w.mode === 'duel') {
          if (s.team === playerTeam) {
            if (s.result === 'hit')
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
            if (s.damage > 0)
              notice = {
                text: '피격! -' + s.damage,
                tone: 'hurt',
                until: now + 1600,
              }
            else notice = { text: '회피 성공!', tone: 'hit', until: now + 1300 }
          }
        }
      }
    }
  }
  if (w.mode === 'training') {
    if (w.targets.length > 0 && !w.targets[target]?.hp)
      target = Math.max(
        0,
        w.targets.findIndex((t) => t.hp),
      )
  } else {
    const foe =
      w.boats.find(
        (o) => o.slot === target && o.team !== playerTeam && o.hp > 0,
      ) ?? w.boats.find((o) => o.team !== playerTeam && o.hp > 0)
    if (foe) target = foe.slot
    if (notice && now >= notice.until) notice = null
  }
  if (prevOutcome === 'playing' && w.outcome !== 'playing') {
    sfx.outcome(w.outcome)
  }
  prevOutcome = w.outcome
  const display = displayState(now)
  const player = display.boats.find((b) => b.slot === slot)
  if (player) world.draw(display, player, target, dusk, focus)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
addEventListener('pointerdown', () => sfx.unlock(), { passive: true })
addEventListener('keydown', (e) => {
  sfx.unlock()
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
function App() {
  const [, refresh] = useState(0)
  useEffect(() => {
    const id = setInterval(() => refresh((n) => n + 1), 100)
    return () => clearInterval(id)
  }, [])
  const b = me()
  if (!b) return null
  const myMeta = shipMeta[b.ship]
  const isDuel = w.mode === 'duel'
  const enemy = isDuel
    ? (w.boats.find((o) => o.slot === target && o.team !== b.team) ??
      w.boats.find((o) => o.team !== b.team))
    : undefined
  const enemyMeta = enemy ? shipMeta[enemy.ship] : undefined
  const hit = w.targets.reduce((n, t) => n + 3 - t.hp, 0)
  const blocked = !room && (stopped || !!panel)
  const incoming =
    isDuel &&
    w.outcome === 'playing' &&
    !panel &&
    !stopped &&
    w.shots.some((s) => !s.resolved && s.team !== b.team)
  const fireDisabled = isDuel
    ? blocked || b.reload > 0 || b.hp <= 0 || !enemy || enemy.hp <= 0
    : blocked || b.reload > 0 || !w.targets[target]?.hp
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
          {!room && (
            <button title="함선 변경" onClick={() => act('ship')}>
              <Ship />
              {myMeta.name}
            </button>
          )}
          {!room &&
            (isDuel ? (
              <>
                <button
                  title="난이도 변경"
                  onClick={() =>
                    act('mode', w.difficulty === 'easy' ? 'normal' : 'easy')
                  }
                >
                  {w.difficulty === 'easy' ? '초급' : '중급'}
                </button>
                <button
                  title="사격 훈련으로"
                  onClick={() => act('mode', 'training')}
                >
                  <Target />
                  훈련
                </button>
              </>
            ) : (
              <button
                title="해전 시작"
                onClick={() => act('mode', 'easy')}
              >
                <Swords />
                해전
              </button>
            ))}
          {endpoint && (
            <button onClick={() => act('crew')}>
              <Users />
              {room ? room.roomId : '함께하기'}
            </button>
          )}
          <button title="시간대 변경" onClick={() => act('time')}>
            {dusk ? <Sunset /> : <Sun />}
          </button>
          <button
            title={muted ? '소리 켜기' : '소리 끄기'}
            onClick={() => act('mute')}
          >
            {muted ? <VolumeX /> : <Volume2 />}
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
          {isDuel ? (
            <>
              <small>
                싱글 해전 &nbsp; · &nbsp;{' '}
                {w.difficulty === 'easy' ? '초급' : '중급'}
              </small>
              <div className="hp-row">
                <span>{myMeta.name}</span>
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
              {enemy && enemyMeta && (
                <>
                  <div className="hp-row enemy">
                    <span>{enemyMeta.name}</span>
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
                </>
              )}
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      )}
      {!panel && (incoming || notice) && (
        <div className="alerts">
          {incoming && (
            <div className="alert warn">
              <AlertTriangle size={17} />적 포탄 접근! 선회로 회피
            </div>
          )}
          {notice && <div className={'alert ' + notice.tone}>{notice.text}</div>}
        </div>
      )}
      {!panel &&
        !stopped &&
        !b.goal &&
        b.speed === 0 &&
        !w.shots.length &&
        (isDuel ? (
          w.time < 5 && (
            <div className="hint">
              적 포탄의 붉은 원을 보고 선회해 피하세요
            </div>
          )
        ) : (
          hit === 0 &&
          b.flight === 0 && (
            <div className="hint">바다를 눌러 이동 · 드래그로 둘러보기</div>
          )
        ))}
      {!panel && (
        <footer>
          <section className="info">
            <small>
              {myMeta.code} &nbsp; / &nbsp; {myMeta.role}
            </small>
            <b>{myMeta.name}</b>
            <span>
              <Navigation size={15} />{' '}
              {Math.round((b.speed / FULL_SPEED) * myMeta.speedKn)} kn &nbsp; ·
              &nbsp;{' '}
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
              disabled={fireDisabled}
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
                          target = i
                        }}
                        style={{
                          left: 50 + t.x / 4.2 + '%',
                          top: 50 + t.z / 4.2 + '%',
                        }}
                      />
                    ),
                )}
              {isDuel &&
                w.shots
                  .filter((s) => !s.resolved && s.team !== b.team)
                  .map((s, i) => (
                    <span
                      key={i}
                      className="incoming-dot"
                      style={{
                        left: 50 + s.tx / 4.2 + '%',
                        top: 50 + s.tz / 4.2 + '%',
                      }}
                    />
                  ))}
              {w.boats.map((p) => {
                const isFoe = p.team !== b.team
                if (isDuel && isFoe && p.hp <= 0) return null
                return isFoe ? (
                  <button
                    key={p.slot}
                    aria-label={'적함 ' + shipMeta[p.ship].name}
                    className={
                      'enemy-mark' + (target === p.slot ? ' picked' : '')
                    }
                    onClick={(e) => {
                      e.stopPropagation()
                      target = p.slot
                    }}
                    style={{
                      left: 50 + p.x / 4.2 + '%',
                      top: 50 + p.z / 4.2 + '%',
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
                      left: 50 + p.x / 4.2 + '%',
                      top: 50 + p.z / 4.2 + '%',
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
        <aside>
          <small>
            함선 대백과 &nbsp; / &nbsp; {myMeta.en}
          </small>
          <button className="close" onClick={close} title="닫기">
            <X />
          </button>
          <h2>{myMeta.facts[focus][0]}</h2>
          <p>{myMeta.facts[focus][1]}</p>
          <div className="tabs">
            {myMeta.tabs.map((n, i) => (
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
      {stopped && !panel && w.outcome === 'playing' && (
        <button className="resume" onClick={() => act('pause')}>
          <Play />
          관찰 중 · 계속하기
        </button>
      )}
      {(w.outcome !== 'playing' || panel === 'help' || panel === 'crew') && (
        <div className="shade">
          <section className="modal">
            {w.outcome !== 'playing' ? (
              isDuel ? (
                <>
                  {w.outcome === 'win' ? (
                    <Check />
                  ) : (
                    <AlertTriangle color="#ff8e7a" />
                  )}
                  <h2>
                    {w.outcome === 'win'
                      ? '해전 승리!'
                      : w.outcome === 'draw'
                        ? '동시 전투 불능!'
                        : '전투 불능'}
                  </h2>
                  <p>
                    {w.outcome === 'win'
                      ? (enemyMeta ? enemyMeta.name + '를' : '적함을') +
                        ' 제압했어요.'
                      : w.outcome === 'draw'
                        ? '두 함선이 동시에 전투력을 잃었어요.'
                        : '다음에는 붉은 예고 원을 보고 선회해 보세요.'}
                  </p>
                  <p className="summary">
                    명중 {b.score}발 · 남은 내구도 {b.hp} · {Math.round(w.time)}
                    초
                  </p>
                  <div className="modal-actions">
                    <button onClick={() => act('again')}>
                      <RotateCcw />
                      다시 도전
                    </button>
                    {w.outcome === 'win' && w.difficulty === 'easy' && (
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
                  </div>
                </>
              ) : (
                <>
                  <Check />
                  <h2>모든 표적 명중!</h2>
                  <p>내가 맞힌 포탄은 {b.score}발이에요.</p>
                  <button onClick={() => act('again')}>
                    <RotateCcw />
                    다시 훈련하기
                  </button>
                </>
              )
            ) : (
              <>
                <button className="close" title="닫기" onClick={close}>
                  <X />
                </button>
                {panel === 'help' ? (
                  <>
                    <small>함장 안내서</small>
                    <h2>사격 훈련과 1대1 해전</h2>
                    <p>
                      오른쪽 위 <b>함선 변경</b> 버튼으로 아이오와와
                      비스마르크를 바꿀 수 있어요. <b>훈련</b>에서는 해도의
                      빨간 점을 눌러 표적을 선택하고 주포 발사나 스페이스 키로
                      쏘세요.
                    </p>
                    <p>
                      <b>해전</b>에서는 오른쪽 위 <b>해전</b> 버튼으로 상대
                      전함과 겨룰 수 있어요. 적 포탄이 날아오면 바다에 붉은
                      원이 생기니, 원이 차오르기 전에 바다를 눌러 선회해
                      피하세요.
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
                        ship = 'iowa'
                        w = solo('iowa')
                        slot = 0
                        resetFeedback()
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
