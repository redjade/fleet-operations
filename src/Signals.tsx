import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  Coffee,
  Flag,
  Hand,
  LifeBuoy,
  LogOut,
  Megaphone,
  Pointer,
  Ship,
  ThumbsUp,
} from 'lucide-react'
import {
  Scene,
  mateName,
  withObject,
  withSubject,
  type FamilyInfo,
  type FamilySignal,
} from './FamilyUI'
import { SPOTS, type SpotId } from './rescue'
import { SPOT_IDS, SpotIcon, isFarSpot } from './spots'
import './signals.css'

type Act = (k: string, v?: unknown) => void
type Kind = FamilySignal['kind']

const SIGNALS: Record<Kind, { label: string; Icon: typeof Hand }> = {
  look: { label: '저기 봐', Icon: Pointer },
  wait: { label: '기다려 줘', Icon: Hand },
  follow: { label: '따라와', Icon: Flag },
  praise: { label: '잘했어', Icon: ThumbsUp },
  help: { label: '도와줘', Icon: LifeBuoy },
}
const KINDS = Object.keys(SIGNALS) as Kind[]

// The same limits the server keeps, in voyage seconds.
const SHOWN_FOR = 5
const SEND_EVERY = 3
const ASK_EVERY = 8

// Kept from one round to the next, until the page is closed.
let keptQuiet = false

const newLog = (voyage: string) => ({
  voyage,
  asked: null as FamilyInfo['rest']['asked'],
  askedAt: -Infinity,
  endedAt: -Infinity,
  withdrawn: false,
  sentAt: -Infinity,
  mateAway: false,
  awayAt: -Infinity,
  backAt: -Infinity,
})

export function useSignals(
  time: number,
  family?: FamilyInfo,
  reconnecting = false,
) {
  const [quiet, setQuiet] = useState(keptQuiet)
  const log = useRef(newLog('')).current
  if (!family) return null
  const { self, signals, rest, away } = family
  const mate = self === 0 ? 1 : 0
  const mateAway = away[mate]
  const anyAway = away[0] || away[1]
  const voyage = `${family.code}:${family.round}`
  if (log.voyage !== voyage) Object.assign(log, newLog(voyage))
  if (reconnecting) log.asked = null
  if (mateAway !== log.mateAway) {
    if (mateAway) {
      log.awayAt = time
      log.backAt = -Infinity
    } else {
      log.backAt = time
      log.awayAt = -Infinity
    }
    log.mateAway = mateAway
  }
  // A break clears the signal itself, but not the wait before the next one.
  const last = signals[self]
  if (last) log.sentAt = Math.max(log.sentAt, last.at)
  if (rest.asked !== log.asked) {
    if (rest.asked === self) {
      log.askedAt = time
      log.withdrawn = false
    } else if (
      log.asked === self &&
      !rest.paused &&
      !log.withdrawn &&
      !anyAway &&
      !reconnecting
    )
      log.endedAt = time
    log.asked = rest.asked
  }
  const live = (signal: FamilySignal | null) =>
    signal && time - signal.at < SHOWN_FOR ? signal : null
  const sent = anyAway ? null : live(signals[self])
  const received = quiet || anyAway ? null : live(signals[mate])
  const calling = !anyAway && rest.asked === mate
  const asking = !anyAway && rest.asked === self
  const unanswered =
    !anyAway && rest.asked === null && time - log.endedAt < 3
  const mateJustLeft = mateAway && time - log.awayAt < 5
  const mateJustBack = !mateAway && time - log.backAt < 4
  return {
    quiet,
    setQuiet: (next: boolean) => setQuiet((keptQuiet = next)),
    mateAway,
    mateJustLeft,
    mateJustBack,
    sent,
    received,
    justSent: !!sent && time - sent.at < 2,
    cooling: time - log.sentAt < SEND_EVERY,
    markSent: () => {
      log.sentAt = Math.max(log.sentAt, time)
    },
    calling,
    asking,
    unanswered,
    canAsk:
      !anyAway &&
      rest.asked === null &&
      !rest.paused &&
      time - log.askedAt >= ASK_EVERY,
    withdraw: () => {
      log.withdrawn = true
    },
    // Something is in the tray under the top bar.
    showing:
      !!received ||
      calling ||
      asking ||
      unanswered ||
      mateJustLeft ||
      mateJustBack,
  }
}
type Signals = NonNullable<ReturnType<typeof useSignals>>

export function SignalButton({
  s,
  sky,
  act,
}: {
  s: Signals
  sky: boolean
  act: Act
}) {
  const [open, setOpen] = useState(false)
  const [aiming, setAiming] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const close = () => {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  const send = (kind: Kind, spot?: SpotId) => {
    act('signal', spot ? { kind, spot } : { kind })
    s.markSent()
    close()
  }

  // Only one sheet at a time, and none over a question from the other ship.
  useEffect(() => {
    if (sky) setOpen(false)
  }, [sky])
  useEffect(() => {
    if (s.calling || s.mateAway) setOpen(false)
  }, [s.calling, s.mateAway])
  useEffect(() => {
    if (open) sheet.current?.focus({ preventScroll: true })
  }, [open, aiming])
  useEffect(() => {
    if (!open) return
    // A tap beside the sheet only closes it: the sea never takes it as a course.
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (sheet.current?.contains(el) || button.current?.contains(el)) return
      if (!el?.closest('button, input')) e.stopPropagation()
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    addEventListener('pointerdown', onDown, true)
    addEventListener('keydown', onKey, true)
    return () => {
      removeEventListener('pointerdown', onDown, true)
      removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const Icon = s.justSent ? Check : s.quiet ? BellOff : Megaphone
  return (
    <>
      <button
        ref={button}
        type="button"
        className="rsq-pill sig-btn"
        disabled={s.mateAway}
        data-sent={s.justSent || undefined}
        aria-label={
          s.mateAway
            ? '임시 조종 중에는 신호를 보낼 수 없어요'
            : '가족 신호 보내기' + (s.quiet ? ' · 받는 신호 꺼짐' : '')
        }
        aria-expanded={open && !s.mateAway}
        aria-controls="sig-sheet"
        onClick={() => {
          if (s.mateAway) return
          if (sky) act('sky')
          setAiming(false)
          setOpen(!open)
        }}
      >
        <Icon />
        신호
      </button>
      <span className="sig-sr" role="status">
        {s.justSent && s.sent && `${SIGNALS[s.sent.kind].label} 신호를 보냈어요`}
      </span>
      {open && !s.mateAway && (
        <section
          ref={sheet}
          id="sig-sheet"
          className="rsq-card sig-sheet"
          aria-label="가족 신호"
          tabIndex={-1}
        >
          <div className="sig-head">
            {aiming && (
              <button
                type="button"
                aria-label="다른 신호 고르기"
                onClick={() => setAiming(false)}
              >
                <ChevronLeft />
              </button>
            )}
            <b>
              {s.cooling
                ? '방금 보냈어요'
                : aiming
                  ? '어디를 보라고 할까요?'
                  : s.quiet
                    ? '받는 신호를 껐어요'
                    : '신호를 보내요'}
            </b>
            {!aiming && (
              <button type="button" onClick={() => s.setQuiet(!s.quiet)}>
                {s.quiet ? <Bell /> : <BellOff />}
                {s.quiet ? '신호 켜기' : '신호 끄기'}
              </button>
            )}
          </div>
          {aiming ? (
            <div className="sig-grid" role="group" aria-label="가리킬 곳">
              {SPOT_IDS.map((id) => (
                <button
                  type="button"
                  key={id}
                  data-spot={id}
                  data-far={isFarSpot(id) || undefined}
                  aria-label={`${SPOTS[id].name} 가리키기`}
                  disabled={s.cooling}
                  onClick={() => send('look', id)}
                >
                  <SpotIcon id={id} />
                  {SPOTS[id].name}
                </button>
              ))}
            </div>
          ) : (
            <div className="sig-grid" role="group" aria-label="보낼 신호">
              {KINDS.map((kind) => {
                const { label, Icon } = SIGNALS[kind]
                return (
                  <button
                    type="button"
                    key={kind}
                    disabled={s.cooling}
                    onClick={() =>
                      kind === 'look' ? setAiming(true) : send(kind)
                    }
                  >
                    <Icon />
                    {label}
                  </button>
                )
              })}
              <button
                type="button"
                className="sig-rest-btn"
                disabled={!s.canAsk}
                onClick={() => {
                  act('rest', 'ask')
                  close()
                }}
              >
                <Coffee />
                함께 쉬기
              </button>
            </div>
          )}
        </section>
      )}
    </>
  )
}

// Under the top bar on every screen. Signals let taps through; only a question
// about resting has buttons.
export function SignalTray({
  s,
  family,
  side,
  sky,
  reconnected = false,
  act,
}: {
  s: Signals
  family: FamilyInfo
  // Which way to look from our own bridge.
  side: string | null
  sky: boolean
  reconnected?: boolean
  act: Act
}) {
  // Here, not in the button: a question can also come while the menu is open.
  useEffect(() => {
    if (s.calling && sky) act('sky')
  }, [s.calling])
  if (!s.showing && !reconnected) return null
  const mate = mateName(family)
  const signal = s.received
  const Icon = signal && SIGNALS[signal.kind].Icon
  return (
    <div className="sig-tray">
      {(s.calling || s.asking) && (
        <div className="sig-note sig-ask" role="group" aria-label="함께 쉬기 부탁">
          <Coffee />
          <div>
            <b role="status">{s.calling ? '함께 쉴까요?' : '대답을 기다려요'}</b>
            <span>{s.calling ? mate : '함께 쉬기'}</span>
          </div>
          <div className="sig-acts">
            {s.calling ? (
              <>
                <button
                  type="button"
                  className="is-yes"
                  aria-label="좋아요, 함께 쉬기"
                  onClick={() => act('rest', 'yes')}
                >
                  좋아요
                </button>
                <button
                  type="button"
                  aria-label="나중에 쉬기"
                  onClick={() => act('rest', 'no')}
                >
                  나중에
                </button>
              </>
            ) : (
              <button
                type="button"
                aria-label="함께 쉬기 취소"
                onClick={() => {
                  s.withdraw()
                  act('rest', 'no')
                }}
              >
                취소
              </button>
            )}
          </div>
        </div>
      )}
      {reconnected ? (
        <div className="sig-note sig-reconnected">
          <Check />
          <div>
            <b role="status">다시 연결됐어요</b>
            <span>항해를 이어가요</span>
          </div>
        </div>
      ) : s.mateJustLeft ? (
        <div className="sig-note sig-away-note">
          <Ship />
          <div>
            <b role="status">임시 조종 중</b>
            <span>{withSubject(mate)} 잠시 떨어졌어요</span>
          </div>
        </div>
      ) : (
        s.mateJustBack && (
          <div className="sig-note sig-reconnected">
            <Check />
            <div>
              <b role="status">{withSubject(mate)} 돌아왔어요</b>
              <span>다시 함께 항해해요</span>
            </div>
          </div>
        )
      )}
      {s.unanswered && (
        <div className="sig-note">
          <Coffee />
          <div>
            <b role="status">다음에 함께 쉬어요</b>
            <span>지금은 계속 항해해요</span>
          </div>
        </div>
      )}
      {signal && Icon && (
        <div className="sig-note" data-signal={signal.kind}>
          <Icon />
          <div>
            <b role="status">
              {SIGNALS[signal.kind].label}
              {signal.spot && ` · ${SPOTS[signal.spot].name}`}
            </b>
            <span>
              {mate}
              {side && ` · 내 배 ${side}`}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

// A modal dialog keeps every tap and key away from the chart or telescope below.
export function RestDialog({ family, act }: { family: FamilyInfo; act: Act }) {
  const box = useRef<HTMLDialogElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  const { self, rest, away } = family
  const mate = mateName(family)
  const mateAway = away[1 - self]
  const ready = rest.ready[self]
  useLayoutEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    // Not the button: a key already held down must not answer for anyone.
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
      className="fam-shade sig-rest"
      aria-labelledby="rest-title"
      onCancel={(e) => e.preventDefault()}
      // The system's back gesture may close it anyway; the rest is not over yet.
      onClose={() => box.current?.showModal()}
    >
      <section className="fam-card">
        <Scene mate={mateAway ? 'gone' : 'here'} />
        <div className="fam-page">
          <div>
            <small>가족 항해</small>
            <h2 id="rest-title" ref={head} tabIndex={-1}>
              함께 쉬는 중
            </h2>
            <p role="status">
              {mateAway
                ? '가족 배는 임시 조종 중이에요. 준비되면 혼자서도 바로 출항해요'
                : ready
                  ? `${withObject(mate)} 기다려요`
                  : '두 배 모두 멈췄어요. 둘 다 준비되면 출항해요'}
            </p>
          </div>
          <ul className="fam-crew" aria-label="출항 준비">
            {([self, self === 0 ? 1 : 0] as const).map((slot) => {
              const slotAway = slot !== self && mateAway
              const slotReady = rest.ready[slot] || slotAway
              return (
                <li key={slot} data-mate={slot !== self || undefined}>
                  {slotReady ? <Check /> : <Coffee />}
                  <span>
                    {slot === self ? '내 배' : mate}
                    <b>
                      {slotAway
                        ? '임시 조종'
                        : rest.ready[slot]
                          ? '준비 끝!'
                          : '쉬는 중'}
                    </b>
                  </span>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="rsq-main"
            disabled={ready}
            onClick={() => act('rest', 'ready')}
          >
            <Ship />
            {ready ? '준비했어요' : '다시 출항할래요'}
          </button>
          <button type="button" className="fam-leave" onClick={() => act('leave')}>
            <LogOut />
            나가기
          </button>
        </div>
      </section>
    </dialog>
  )
}
