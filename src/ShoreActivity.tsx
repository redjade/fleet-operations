import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type SyntheticEvent,
} from 'react'
import { createPortal } from 'react-dom'
import './shoreActivity.css'

export type ShoreActivityKind = 'fish' | 'treasure' | 'rescue'

export interface ShoreActivityProps {
  kind: ShoreActivityKind
  place: string
  reduceFx: boolean
  variant: number
  onClose: () => void
  onComplete: () => void
}

const META: Record<
  ShoreActivityKind,
  { title: string; subtitle: string; replayLabel: string }
> = {
  fish: {
    title: '바다 낚시',
    subtitle: '잔잔한 바다에서 물고기를 만나 보아요',
    replayLabel: '다시 낚시하기',
  },
  treasure: {
    title: '해변 보물찾기',
    subtitle: '작은 배를 타고 해변의 숨겨진 보물을 찾아요',
    replayLabel: '새 보물 찾기',
  },
  rescue: {
    title: '해군 구조하기',
    subtitle: '구명튜브를 던져 반가운 선원들을 태워요',
    replayLabel: '다시 구조하기',
  },
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    onChange()
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  return reduced
}

function useClock(active: boolean) {
  const [time, setTime] = useState(0)

  useEffect(() => {
    if (!active) {
      setTime(0)
      return
    }
    let raf = 0
    let start = 0
    let lastFrame = -1
    const tick = (now: number) => {
      if (!start) start = now
      // Decorative wave motion needs fewer updates than the direct tap actions.
      const frame = Math.floor((now - start) * 0.02)
      if (frame !== lastFrame) {
        lastFrame = frame
        setTime(frame / 20)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])

  return time
}

function onSvgButtonKeyDown(action: () => void) {
  return (e: ReactKeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      action()
    }
  }
}

function easeOutCubic(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return 1 - (1 - c) ** 3
}

function easeInOutQuad(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return c < 0.5 ? 2 * c * c : 1 - (-2 * c + 2) ** 2 / 2
}

function hasBatchim(word: string) {
  if (!word) return false
  const code = word.charCodeAt(word.length - 1)
  if (code < 0xac00 || code > 0xd7a3) return false
  return (code - 0xac00) % 28 !== 0
}

function withObj(word: string) {
  return word + (hasBatchim(word) ? '을' : '를')
}

function withVoc(word: string) {
  return word + (hasBatchim(word) ? '아' : '야')
}

/* ============================================================================
   Shared Minimal Original UI Icons (no external icon library dependency)
============================================================================ */

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconReplay() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M4.5 11.5A7.5 7.5 0 1 1 7.2 17.3"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M4.5 6.5V11.8H9.8"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconKindEmblem({ kind }: { kind: ShoreActivityKind }) {
  if (kind === 'fish') {
    return (
      <svg viewBox="0 0 28 28" aria-hidden="true" fill="none">
        <path
          d="M5 14C8.5 9.2 15.5 8.5 20.8 14C15.5 19.5 8.5 18.8 5 14Z"
          fill="#ffc54f"
          stroke="#fff6dd"
          strokeWidth="1.4"
        />
        <path d="M19.5 14L24.5 9.5V18.5L19.5 14Z" fill="#ff9e6d" />
        <circle cx="10.2" cy="13.2" r="1.4" fill="#0b2536" />
      </svg>
    )
  }
  if (kind === 'treasure') {
    return (
      <svg viewBox="0 0 28 28" aria-hidden="true" fill="none">
        <rect
          x="5"
          y="11"
          width="18"
          height="11"
          rx="2.5"
          fill="#c9853b"
          stroke="#ffe091"
          strokeWidth="1.6"
        />
        <path
          d="M5 11C5 7.8 8.2 6 14 6C19.8 6 23 7.8 23 11H5Z"
          fill="#e2a04f"
          stroke="#ffe091"
          strokeWidth="1.6"
        />
        <rect x="12.2" y="10.2" width="3.6" height="5" rx="1" fill="#ffc54f" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" fill="none">
      <circle
        cx="14"
        cy="14"
        r="8.5"
        stroke="#fff7e2"
        strokeWidth="4.2"
      />
      <path
        d="M14 5.5A8.5 8.5 0 0 1 22.5 14M14 22.5A8.5 8.5 0 0 1 5.5 14"
        stroke="#e3624b"
        strokeWidth="4.2"
        strokeLinecap="butt"
      />
      <circle cx="14" cy="14" r="4.5" stroke="#ffc54f" strokeWidth="1.2" />
    </svg>
  )
}

function NauticalStar({
  x,
  y,
  r = 7,
  fill = '#fff3b8',
  className,
}: {
  x: number
  y: number
  r?: number
  fill?: string
  className?: string
}) {
  const ir = r * 0.34
  const d = `M ${x} ${y - r} L ${x + ir} ${y - ir} L ${x + r} ${y} L ${x + ir} ${y + ir} L ${x} ${y + r} L ${x - ir} ${y + ir} L ${x - r} ${y} L ${x - ir} ${y - ir} Z`
  return <path d={d} fill={fill} className={className} />
}

/* ============================================================================
   1. SEA FISHING MINIGAME (cast -> bobber dips -> reel in -> see fish -> release)
============================================================================ */

interface FishSpecies {
  id: string
  name: string
  tagline: string
  bodyTop: string
  bodyBottom: string
  fin: string
  accent: string
  stripe: string
  shape: 'bream' | 'wrasse' | 'angel' | 'puffer'
}

const FISH_SPECIES: readonly FishSpecies[] = [
  {
    id: 'bream',
    name: '참돔',
    tagline: '햇빛을 받아 분홍빛과 금빛 비늘이 곱게 반짝여요!',
    bodyTop: '#f07c6b',
    bodyBottom: '#fde3c8',
    fin: '#f7b267',
    accent: '#ffd87a',
    stripe: '#d95d4c',
    shape: 'bream',
  },
  {
    id: 'wrasse',
    name: '황금놀래기',
    tagline: '노을빛 황금 지느러미에 청록 줄무늬가 멋져요!',
    bodyTop: '#f4b942',
    bodyBottom: '#fff2be',
    fin: '#38b5a0',
    accent: '#ffe38c',
    stripe: '#1f7a8c',
    shape: 'wrasse',
  },
  {
    id: 'angel',
    name: '청줄돔',
    tagline: '깊은 바다빛과 크림색 줄무늬가 우아하게 춤춰요!',
    bodyTop: '#247ba0',
    bodyBottom: '#78d2dc',
    fin: '#ffc54f',
    accent: '#fff7de',
    stripe: '#114461',
    shape: 'angel',
  },
  {
    id: 'puffer',
    name: '별무늬 복어',
    tagline: '동글동글 볼에 별빛 무늬가 콕콕 박혀 있어요!',
    bodyTop: '#4bb8a8',
    bodyBottom: '#fbf0d4',
    fin: '#ffd166',
    accent: '#fffaf0',
    stripe: '#1d6b66',
    shape: 'puffer',
  },
]

function IllustratedFish({
  species,
  scale = 1,
  flip = false,
}: {
  species: FishSpecies
  scale?: number
  flip?: boolean
}) {
  const gradId = `fish-grad-${species.id}`
  const sx = flip ? -scale : scale
  return (
    <g transform={`scale(${sx}, ${scale})`}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={species.bodyTop} />
          <stop offset="68%" stopColor={species.bodyBottom} />
          <stop offset="100%" stopColor="#fffaf0" />
        </linearGradient>
      </defs>

      {species.shape === 'puffer' ? (
        <>
          <path
            d="M 40 0 L 66 -17 C 61 -4 61 4 66 17 Z"
            fill={species.fin}
            stroke="#0b2536"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
          <path
            d="M -6 -29 C 8 -40 24 -38 30 -24 C 18 -23 6 -23 -6 -29 Z"
            fill={species.fin}
          />
          <path
            d="M 4 27 C 14 36 25 34 30 23 Z"
            fill={species.fin}
          />
          <ellipse
            cx="2"
            cy="0"
            rx="44"
            ry="32"
            fill={`url(#${gradId})`}
            stroke="#0b2536"
            strokeOpacity="0.22"
            strokeWidth="1.8"
          />
          <circle cx="8" cy="-12" r="4.2" fill={species.accent} opacity="0.88" />
          <circle cx="22" cy="-5" r="3.4" fill={species.accent} opacity="0.85" />
          <circle cx="-6" cy="-15" r="3" fill={species.accent} opacity="0.85" />
          <circle cx="14" cy="4" r="2.8" fill={species.stripe} opacity="0.28" />
          <path
            d="M -6 3 C 6 -4 14 2 12 10 C 4 13 -4 10 -6 3 Z"
            fill={species.fin}
            opacity="0.9"
          />
          <circle cx="-22" cy="-6" r="6.2" fill="#ffffff" />
          <circle cx="-23.4" cy="-6.2" r="3.5" fill="#0b2536" />
          <circle cx="-24.6" cy="-7.6" r="1.3" fill="#ffffff" />
          <path
            d="M -39 4 Q -33 10 -26 6"
            fill="none"
            stroke="#0b2536"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <ellipse cx="-19" cy="4" rx="4.2" ry="2.2" fill="#ff9e85" opacity="0.55" />
        </>
      ) : (
        <>
          {/* Tail fin */}
          <path
            d="M 42 0 L 76 -26 C 67 -10 67 10 76 26 Z"
            fill={species.fin}
            stroke="#0b2536"
            strokeOpacity="0.2"
            strokeWidth="1.6"
          />
          {/* Dorsal fin */}
          <path
            d={
              species.shape === 'angel'
                ? 'M -18 -20 C 2 -48 28 -44 42 -12 C 26 -16 6 -16 -18 -20 Z'
                : 'M -18 -22 C 0 -42 26 -38 40 -14 C 24 -16 2 -18 -18 -22 Z'
            }
            fill={species.fin}
            stroke="#0b2536"
            strokeOpacity="0.16"
            strokeWidth="1.4"
          />
          {/* Ventral fin */}
          <path
            d="M 2 22 C 14 38 30 34 38 14 C 24 18 14 20 2 22 Z"
            fill={species.fin}
            opacity="0.92"
          />
          {/* Main sleek body */}
          <path
            d={
              species.shape === 'angel'
                ? 'M -52 0 C -36 -32 14 -36 48 0 C 14 36 -36 32 -52 0 Z'
                : 'M -54 0 C -34 -28 16 -30 48 0 C 16 30 -34 28 -54 0 Z'
            }
            fill={`url(#${gradId})`}
            stroke="#0b2536"
            strokeOpacity="0.22"
            strokeWidth="1.8"
          />
          {/* Pattern stripes or scales */}
          {species.shape === 'angel' ? (
            <>
              <path
                d="M -14 -24 C -8 -8 -8 8 -14 24"
                fill="none"
                stroke={species.accent}
                strokeWidth="5.5"
                strokeLinecap="round"
                opacity="0.88"
              />
              <path
                d="M 6 -25 C 12 -8 12 8 6 25"
                fill="none"
                stroke={species.accent}
                strokeWidth="5.5"
                strokeLinecap="round"
                opacity="0.88"
              />
              <path
                d="M 24 -19 C 29 -6 29 6 24 19"
                fill="none"
                stroke={species.stripe}
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.55"
              />
            </>
          ) : species.shape === 'wrasse' ? (
            <>
              <path
                d="M -22 -10 Q 4 -18 32 -6"
                fill="none"
                stroke={species.stripe}
                strokeWidth="4.2"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M -16 2 Q 8 -4 36 2"
                fill="none"
                stroke={species.fin}
                strokeWidth="3.8"
                strokeLinecap="round"
                opacity="0.78"
              />
              <path
                d="M -10 12 Q 10 8 28 11"
                fill="none"
                stroke={species.accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.85"
              />
            </>
          ) : (
            <g fill="none" stroke={species.accent} strokeWidth="2" opacity="0.7">
              <path d="M -8 -10 A 7 7 0 0 1 -8 2" />
              <path d="M 4 -12 A 7 7 0 0 1 4 0" />
              <path d="M 16 -10 A 7 7 0 0 1 16 2" />
              <path d="M 0 0 A 7 7 0 0 1 0 12" />
              <path d="M 12 0 A 7 7 0 0 1 12 12" />
            </g>
          )}
          {/* Gill curve & pectoral fin */}
          <path
            d="M -20 -13 C -14 -4 -14 5 -20 14"
            fill="none"
            stroke="#0b2536"
            strokeOpacity="0.24"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M -12 4 C 2 -4 14 2 10 13 C 0 16 -8 11 -12 4 Z"
            fill={species.fin}
            opacity="0.88"
          />
          {/* Friendly bright eye & smile */}
          <circle cx="-31" cy="-5" r="5.6" fill="#ffffff" />
          <circle cx="-32.3" cy="-5.2" r="3.1" fill="#0b2536" />
          <circle cx="-33.4" cy="-6.4" r="1.2" fill="#ffffff" />
          <path
            d="M -47 4 Q -41 9 -34 6"
            fill="none"
            stroke="#0b2536"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  )
}

type FishStage = 'ready' | 'casting' | 'waiting' | 'bite' | 'caught' | 'released'

function FishGame({
  round,
  reducedMotion,
  onSuccess,
  onReplay,
  onClose,
}: {
  round: number
  reducedMotion: boolean
  onSuccess: () => void
  onReplay: () => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<FishStage>('ready')
  const [castT, setCastT] = useState(0)
  const [waitT, setWaitT] = useState(0)
  const [reelCount, setReelCount] = useState(0)
  const [reelVisual, setReelVisual] = useState(0)
  const reelVisualRef = useRef(0)
  const [releaseT, setReleaseT] = useState(0)
  const [gentleHint, setGentleHint] = useState<string | null>(null)

  reelVisualRef.current = reelVisual

  const clock = useClock(!reducedMotion)
  const species = FISH_SPECIES[round % FISH_SPECIES.length]

  // Cast flight animation
  useEffect(() => {
    if (stage !== 'casting') return
    if (reducedMotion) {
      setCastT(1)
      setStage('waiting')
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 520
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setCastT(p)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else {
        setStage('waiting')
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reducedMotion])

  // Waiting -> deterministic curious fish approach -> bite
  useEffect(() => {
    if (stage !== 'waiting') return
    const duration = reducedMotion ? 450 : 1200
    let raf = 0
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setWaitT(p)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else {
        setGentleHint(null)
        setStage('bite')
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reducedMotion])

  // Smooth reel pull visual interpolation
  useEffect(() => {
    if (stage !== 'bite') return
    const target = Math.min(1, reelCount / 3)
    if (reducedMotion) {
      setReelVisual(target)
      if (reelCount >= 3) {
        setStage('caught')
      }
      return
    }
    let raf = 0
    const startVal = reelVisualRef.current
    const start = performance.now()
    const duration = 260
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const val = startVal + (target - startVal) * easeOutCubic(p)
      reelVisualRef.current = val
      setReelVisual(val)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else if (reelCount >= 3) {
        setStage('caught')
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reelCount, reducedMotion])

  // Release splash animation
  useEffect(() => {
    if (stage !== 'released') return
    if (reducedMotion) {
      setReleaseT(1)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 900
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setReleaseT(p)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reducedMotion])

  const handleCast = () => {
    if (stage !== 'ready') return
    setCastT(0)
    setWaitT(0)
    setReelCount(0)
    setReelVisual(0)
    setGentleHint(null)
    setStage('casting')
  }

  const handleReel = () => {
    if (stage === 'waiting') {
      setGentleHint('물고기가 찌 가까이 헤엄쳐 오고 있어요. 잠깐만요!')
      return
    }
    if (stage !== 'bite') return
    setReelCount((c) => Math.min(3, c + 1))
  }

  const handleRelease = () => {
    if (stage !== 'caught') return
    setReleaseT(0)
    setStage('released')
    onSuccess()
  }

  // Geometry calculations
  const wave = reducedMotion ? 0 : Math.sin(clock * 2.1)
  const waveSlow = reducedMotion ? 0 : Math.sin(clock * 1.3 + 1.1)
  const boatBob = wave * 2.4

  const rodTipBaseX = 212
  const rodTipBaseY = 84 + boatBob
  const bend = stage === 'bite' ? 14 + reelVisual * 18 + Math.abs(wave) * 4 : stage === 'casting' ? -10 * Math.sin(castT * Math.PI) : 0
  const rodTipX = rodTipBaseX + bend * 0.5
  const rodTipY = rodTipBaseY + bend

  // Bobber coordinates
  let bobberX = rodTipX + 2
  let bobberY = rodTipY + 42
  if (stage === 'casting') {
    const t = easeOutCubic(castT)
    // Quadratic bezier from rod tip to (425, 200)
    const p0x = rodTipX
    const p0y = rodTipY + 20
    const p1x = 328
    const p1y = 40
    const p2x = 425
    const p2y = 200
    bobberX = (1 - t) * (1 - t) * p0x + 2 * (1 - t) * t * p1x + t * t * p2x
    bobberY = (1 - t) * (1 - t) * p0y + 2 * (1 - t) * t * p1y + t * t * p2y
  } else if (stage === 'waiting') {
    bobberX = 425
    bobberY = 200 + wave * 3
  } else if (stage === 'bite') {
    const dip = reducedMotion ? 9 : 8 + Math.sin(clock * 8.5) * 6.5
    bobberX = 425 - reelVisual * 145
    bobberY = 200 + dip * (1 - reelVisual * 0.55)
  }

  // Approach fish under water
  const approachT = easeInOutQuad(waitT)
  const underFishX =
    stage === 'waiting'
      ? 585 - approachT * 128
      : stage === 'bite'
        ? bobberX + 16
        : 530 - (reducedMotion ? 0 : (clock * 18) % 280)
  const underFishY =
    stage === 'waiting'
      ? 296 - approachT * 52
      : stage === 'bite'
        ? 250 - reelVisual * 44 + (reducedMotion ? 0 : Math.sin(clock * 9) * 3)
        : 294 + waveSlow * 8

  // Step dots: Cast -> Bite/Reel -> Admire -> Release
  const stepIndex =
    stage === 'ready' || stage === 'casting'
      ? 0
      : stage === 'waiting' || stage === 'bite'
        ? 1
        : stage === 'caught'
          ? 2
          : 3

  const statusBadge =
    stage === 'ready' || stage === 'casting'
      ? '1단계 · 찌 던지기'
      : stage === 'waiting'
        ? '2단계 · 기다리기'
        : stage === 'bite'
          ? `2단계 · 릴 감기 (${Math.min(3, reelCount)}/3)`
          : stage === 'caught'
            ? `3단계 · ${species.name} 만남`
            : '낚시 완료'

  const storyText =
    stage === 'ready'
      ? '잔잔한 물결 위로 낚싯줄을 던져 볼까요?'
      : stage === 'casting'
        ? '휘잉! 낚싯줄이 부드럽게 바다로 날아가요.'
        : stage === 'waiting'
          ? gentleHint ?? '물고기가 반짝이는 찌 가까이 다가오고 있어요...'
          : stage === 'bite'
            ? reelCount === 0
              ? '찌가 쏙 내려갔어요! 지금 릴을 감아 올리세요!'
              : reelCount === 1
                ? '좋아요! 반짝이는 지느러미가 보여요. 한 번 더!'
                : '거의 다 올라왔어요! 마지막으로 쓱 감아 올려요!'
            : stage === 'caught'
              ? `${withObj(species.name)} 만났어요! ${species.tagline}`
              : `잘 가, ${withVoc(species.name)}! 넓은 바다로 건강하게 돌아갔어요.`

  const storySubtext =
    stage === 'ready'
      ? '바다 위의 반짝이는 고리나 아래 버튼을 눌러 주세요.'
      : stage === 'bite'
        ? '찌나 아래 버튼을 가볍게 눌러 천천히 끌어올려요.'
        : stage === 'caught'
          ? '예쁜 물고기를 충분히 구경한 뒤 바다로 놓아 주세요.'
          : stage === 'released'
            ? '바다 친구에게 인사를 건넸어요. 한 번 더 낚시해 볼까요?'
            : '잠시만 기다리면 귀여운 바다 물고기가 인사하러 와요.'

  const reelAngle = reelCount * 120 + reelVisual * 180

  return (
    <div className="shore-body" data-shore-stage={stage}>
      <div className="shore-stage-wrap">
        <div className="shore-stage-frame">
          <svg
            className="shore-svg"
            viewBox="0 0 640 360"
            preserveAspectRatio="xMidYMid slice"
            aria-label="바다 낚시 풍경"
          >
            <defs>
              <linearGradient id="fish-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8ed3df" />
                <stop offset="56%" stopColor="#d8f2ee" />
                <stop offset="100%" stopColor="#faedd0" />
              </linearGradient>
              <linearGradient id="fish-sea-top" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2ca6a4" />
                <stop offset="42%" stopColor="#1b6f84" />
                <stop offset="100%" stopColor="#0c344d" />
              </linearGradient>
              <linearGradient id="fish-sunray" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#fff8d6" stopOpacity="0.46" />
                <stop offset="100%" stopColor="#7be3ff" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="fish-medal" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#fffdf2" />
                <stop offset="62%" stopColor="#dff7f5" />
                <stop offset="100%" stopColor="#8cd6d4" />
              </radialGradient>
            </defs>

            {/* Sky */}
            <rect x="0" y="0" width="640" height="202" fill="url(#fish-sky)" />

            {/* Warm sun & soft glow */}
            <circle cx="520" cy="64" r="56" fill="#fff4c4" opacity="0.35" />
            <circle cx="520" cy="64" r="30" fill="#ffd466" />
            <circle cx="520" cy="64" r="22" fill="#fff4cc" opacity="0.6" />

            {/* Clouds */}
            <g className="shore-cloud" fill="#fffaf0" opacity="0.9">
              <path d="M 122 52 Q 134 34 156 40 Q 170 28 192 42 Q 208 42 210 56 Q 168 62 122 52 Z" />
              <path d="M 332 42 Q 345 26 368 32 Q 382 22 400 35 Q 414 36 414 48 Q 372 52 332 42 Z" />
            </g>

            {/* Distant islands & lighthouse */}
            <path
              d="M 270 186 Q 325 138 390 162 Q 445 142 505 186 Z"
              fill="#6ba7ad"
              opacity="0.58"
            />
            <path
              d="M 462 186 Q 535 134 640 162 L 640 190 L 462 190 Z"
              fill="#468591"
              opacity="0.72"
            />
            {/* Tiny lighthouse on far cape */}
            <g transform="translate(558, 128)">
              <path d="M -5 22 L -3 0 L 3 0 L 5 22 Z" fill="#fff8e8" />
              <rect x="-4" y="6" width="8" height="4" fill="#d9634c" />
              <path d="M -5 0 L 0 -6 L 5 0 Z" fill="#d9634c" />
              <circle cx="0" cy="-2" r="2.2" fill="#ffd466" />
            </g>

            {/* Gentle seabirds */}
            <g
              fill="none"
              stroke="#24586e"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.6"
            >
              <path d="M 284 78 Q 290 71 296 78 Q 302 71 308 78" />
              <path d="M 316 92 Q 321 87 326 92 Q 331 87 336 92" />
            </g>

            {/* Calm sea surface + underwater cutaway */}
            <rect x="0" y="184" width="640" height="176" fill="url(#fish-sea-top)" />

            {/* Underwater sunbeams */}
            <polygon points="340,192 415,192 465,360 305,360" fill="url(#fish-sunray)" />
            <polygon points="462,192 528,192 585,360 448,360" fill="url(#fish-sunray)" />

            {/* Swaying underwater seaweed */}
            <g fill="none" stroke="#16605c" strokeWidth="7" strokeLinecap="round" opacity="0.65">
              <path d={`M 238 360 Q ${230 + waveSlow * 8} 324 242 294`} />
              <path d={`M 255 360 Q ${265 + wave * 6} 330 254 306`} />
              <path d={`M 556 360 Q ${544 + wave * 8} 320 560 282`} />
              <path d={`M 578 360 Q ${590 + waveSlow * 7} 330 574 298`} />
            </g>

            {/* Underwater ambient little fish silhouettes */}
            <g fill="#0a2d42" opacity="0.28">
              <g transform={`translate(${240 + (reducedMotion ? 0 : Math.sin(clock * 0.7) * 26)}, 312)`}>
                <ellipse cx="0" cy="0" rx="14" ry="7" />
                <polygon points="12,0 22,-6 22,6" />
              </g>
              <g transform={`translate(${510 + (reducedMotion ? 0 : Math.cos(clock * 0.6) * 22)}, 328)`}>
                <ellipse cx="0" cy="0" rx="11" ry="5.5" />
                <polygon points="-10,0 -18,-5 -18,5" />
              </g>
            </g>

            {/* Curious featured fish swimming under the water (waiting / bite) */}
            {(stage === 'ready' || stage === 'casting' || stage === 'waiting' || stage === 'bite') && (
              <g
                transform={`translate(${underFishX.toFixed(1)}, ${underFishY.toFixed(1)})`}
                opacity={stage === 'ready' || stage === 'casting' ? 0.48 : 0.94}
              >
                <IllustratedFish
                  species={species}
                  scale={stage === 'bite' ? 0.56 : 0.48}
                />
              </g>
            )}

            {/* Released fish diving joyfully back into the sea */}
            {stage === 'released' && (
              <g
                transform={`translate(${(340 + easeOutCubic(releaseT) * 185).toFixed(1)}, ${(214 + easeOutCubic(releaseT) * 76).toFixed(1)}) rotate(${(18 - releaseT * 14).toFixed(1)})`}
                opacity={Math.max(0.25, 1 - releaseT * 0.45)}
              >
                <IllustratedFish species={species} scale={0.58} flip />
              </g>
            )}

            {/* Surface wave ribbon */}
            <path
              d={`M 0 192 Q 80 ${184 + wave * 3} 160 192 T 320 192 T 480 192 T 640 192 L 640 206 Q 560 ${212 - wave * 3} 480 206 T 320 206 T 160 206 T 0 206 Z`}
              fill="#65cfc9"
              opacity="0.45"
            />
            <path
              d={`M 0 192 Q 80 ${185 + wave * 2.5} 160 192 T 320 192 T 480 192 T 640 192`}
              fill="none"
              stroke="#fff8e3"
              strokeWidth="2.5"
              opacity="0.82"
            />

            {/* Anchored ship bow & cozy fishing deck on left */}
            <g transform={`translate(0, ${boatBob.toFixed(1)})`}>
              {/* Ship hull */}
              <path
                d="M -10 176 L 154 176 C 146 218 122 246 84 256 L -10 256 Z"
                fill="#113650"
                stroke="#071e2f"
                strokeWidth="2"
              />
              {/* Cream hull stripe */}
              <path
                d="M -8 190 L 149 190 L 146 200 L -8 200 Z"
                fill="#f8edd5"
              />
              {/* Gold trim line */}
              <path
                d="M -8 203 L 144 203"
                stroke="#ffc54f"
                strokeWidth="2.5"
              />
              {/* Brass portholes */}
              <circle cx="44" cy="222" r="9.5" fill="#1e6d82" stroke="#ffc54f" strokeWidth="2.5" />
              <circle cx="88" cy="222" r="9.5" fill="#1e6d82" stroke="#ffc54f" strokeWidth="2.5" />
              {/* Wooden deck rail & cabin corner */}
              <rect x="0" y="138" width="70" height="38" rx="4" fill="#f8edd5" stroke="#113650" strokeWidth="2" />
              <rect x="14" y="148" width="22" height="16" rx="3" fill="#2a7c92" />
              <line x1="70" y1="154" x2="148" y2="154" stroke="#fff7e2" strokeWidth="4" strokeLinecap="round" />
              <line x1="92" y1="154" x2="92" y2="176" stroke="#fff7e2" strokeWidth="3.5" />
              <line x1="120" y1="154" x2="120" y2="176" stroke="#fff7e2" strokeWidth="3.5" />
              <line x1="144" y1="154" x2="144" y2="176" stroke="#fff7e2" strokeWidth="3.5" />

              {/* Fishing rod anchored in holder */}
              <path
                d={`M 118 164 Q ${(165 + bend * 0.2).toFixed(1)} ${(118 + bend * 0.25).toFixed(1)} ${rodTipX.toFixed(1)} ${(rodTipY - boatBob).toFixed(1)}`}
                fill="none"
                stroke="#8d5524"
                strokeWidth="5.2"
                strokeLinecap="round"
              />
              <path
                d={`M 118 164 Q ${(165 + bend * 0.2).toFixed(1)} ${(118 + bend * 0.25).toFixed(1)} ${rodTipX.toFixed(1)} ${(rodTipY - boatBob).toFixed(1)}`}
                fill="none"
                stroke="#f5c976"
                strokeWidth="1.6"
                strokeDasharray="10 14"
                strokeLinecap="round"
              />
              {/* Spinning golden reel */}
              <g transform="translate(132, 152)">
                <circle cx="0" cy="0" r="10.5" fill="#174461" stroke="#ffc54f" strokeWidth="2.5" />
                <g transform={`rotate(${reelAngle.toFixed(0)})`}>
                  <line x1="-6" y1="0" x2="6" y2="0" stroke="#fff4d2" strokeWidth="2.2" strokeLinecap="round" />
                  <circle cx="6.5" cy="0" r="2.6" fill="#ffc54f" />
                </g>
              </g>
            </g>

            {/* Fishing line & bobber */}
            {stage !== 'caught' && stage !== 'released' && (
              <>
                <path
                  d={`M ${rodTipX.toFixed(1)} ${rodTipY.toFixed(1)} Q ${((rodTipX + bobberX) / 2).toFixed(1)} ${(Math.max(rodTipY, bobberY) - (stage === 'bite' ? 10 : 28)).toFixed(1)} ${bobberX.toFixed(1)} ${bobberY.toFixed(1)}`}
                  fill="none"
                  stroke="#fffaf0"
                  strokeWidth="1.8"
                  opacity="0.9"
                />
                {/* Underwater line to hook */}
                {(stage === 'waiting' || stage === 'bite') && (
                  <line
                    x1={bobberX}
                    y1={bobberY + 8}
                    x2={stage === 'bite' ? underFishX - 18 : bobberX}
                    y2={stage === 'bite' ? underFishY - 2 : bobberY + 46}
                    stroke="#dff7ff"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                    opacity="0.72"
                  />
                )}
                {/* Water ripples around bobber */}
                {(stage === 'waiting' || stage === 'bite') && (
                  <g>
                    <ellipse
                      cx={bobberX}
                      cy={202}
                      rx={stage === 'bite' ? 28 + Math.abs(wave) * 14 : 18 + Math.abs(wave) * 6}
                      ry={stage === 'bite' ? 8 : 5}
                      fill="none"
                      stroke="#fff8e3"
                      strokeWidth={stage === 'bite' ? 2.4 : 1.5}
                      opacity={stage === 'bite' ? 0.9 : 0.55}
                    />
                    {stage === 'bite' && (
                      <ellipse
                        cx={bobberX}
                        cy={202}
                        rx={46}
                        ry={13}
                        fill="none"
                        stroke="#ffc54f"
                        strokeWidth="2.4"
                        className="shore-pulse"
                      />
                    )}
                  </g>
                )}
                {/* Classic red & cream bobber */}
                <g transform={`translate(${bobberX.toFixed(1)}, ${bobberY.toFixed(1)})`}>
                  <line x1="0" y1="-12" x2="0" y2="10" stroke="#fff7e2" strokeWidth="2.2" />
                  <path d="M -8 0 A 8 8 0 0 1 8 0 Z" fill="#e35a44" />
                  <path d="M -8 0 A 8 8 0 0 0 8 0 Z" fill="#fffaf0" />
                  <circle cx="0" cy="0" r="8" fill="none" stroke="#0b2536" strokeWidth="1.4" />
                  <circle cx="-2.5" cy="-3" r="2" fill="#ffffff" opacity="0.65" />
                </g>
              </>
            )}

            {/* Splash droplets during bite / release */}
            {(stage === 'bite' || stage === 'released') && (
              <g fill="#fffaf0" opacity="0.9">
                <circle cx={(stage === 'bite' ? bobberX : 365) - 18} cy={186 - Math.abs(wave) * 6} r="3.5" />
                <circle cx={(stage === 'bite' ? bobberX : 365) + 19} cy={184 - Math.abs(waveSlow) * 6} r="3" />
                <circle cx={(stage === 'bite' ? bobberX : 365) + 5} cy={176 - Math.abs(wave) * 8} r="2.6" />
              </g>
            )}

            {/* Interactive target: READY (cast into water) */}
            {stage === 'ready' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="바다에 낚싯줄 던지기"
                data-shore-action="scene-cast"
                onClick={handleCast}
                onKeyDown={onSvgButtonKeyDown(handleCast)}
              >
                <circle cx="425" cy="200" r="52" fill="transparent" />
                <ellipse
                  cx="425"
                  cy="200"
                  rx="44"
                  ry="16"
                  fill="rgba(255, 197, 79, 0.2)"
                  stroke="#ffc54f"
                  strokeWidth="2.8"
                  strokeDasharray="6 5"
                  className="shore-pulse"
                />
                <circle cx="425" cy="200" r="48" className="shore-focus-ring" />
                <rect x="355" y="148" width="140" height="28" rx="14" fill="#0b2536" fillOpacity="0.86" stroke="#ffc54f" strokeWidth="1.5" />
                <text x="425" y="167" textAnchor="middle" fill="#fffaf0" fontSize="13" fontWeight="800">
                  여기를 눌러 던지기
                </text>
              </g>
            )}

            {/* Interactive target: BITE (tap bobber/water to reel) */}
            {stage === 'bite' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="찌를 눌러 릴 감아 올리기"
                data-shore-action="scene-reel"
                onClick={handleReel}
                onKeyDown={onSvgButtonKeyDown(handleReel)}
              >
                <circle cx={bobberX} cy={bobberY} r="56" fill="transparent" />
                <circle cx={bobberX} cy={bobberY} r="48" className="shore-focus-ring" />
                <rect
                  x={Math.max(210, Math.min(480, bobberX - 66))}
                  y={132}
                  width="132"
                  height="28"
                  rx="14"
                  fill="#ffc54f"
                  stroke="#0b2536"
                  strokeWidth="1.8"
                />
                <text
                  x={Math.max(276, Math.min(546, bobberX))}
                  y={151}
                  textAnchor="middle"
                  fill="#2b1704"
                  fontSize="13"
                  fontWeight="900"
                >
                  톡! 감아 올리기 ({reelCount}/3)
                </text>
              </g>
            )}

            {/* Caught fish spotlight medallion */}
            {stage === 'caught' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label={`${species.name} 바다로 놓아주기`}
                data-shore-action="scene-release"
                onClick={handleRelease}
                onKeyDown={onSvgButtonKeyDown(handleRelease)}
              >
                <circle cx="330" cy="174" r="96" fill="rgba(11, 37, 54, 0.25)" />
                <circle
                  cx="330"
                  cy="174"
                  r="86"
                  fill="url(#fish-medal)"
                  stroke="#ffc54f"
                  strokeWidth="4.5"
                />
                <circle
                  cx="330"
                  cy="174"
                  r="78"
                  fill="none"
                  stroke="#2fb59a"
                  strokeWidth="1.6"
                  strokeDasharray="5 5"
                  opacity="0.7"
                />
                <circle cx="330" cy="174" r="92" className="shore-focus-ring" />
                <g transform={`translate(330, ${(170 + wave * 3).toFixed(1)})`}>
                  <IllustratedFish species={species} scale={1.12} />
                </g>
                <NauticalStar x={256} y={114} r={10} fill="#ffc54f" className="shore-twinkle" />
                <NauticalStar x={406} y={122} r={8} fill="#fff3b8" className="shore-twinkle" />
                <NauticalStar x={398} y={230} r={9} fill="#ffc54f" className="shore-twinkle" />
                <rect x="266" y="242" width="128" height="28" rx="14" fill="#0e2f46" stroke="#ffc54f" strokeWidth="1.8" />
                <text x="330" y="261" textAnchor="middle" fill="#fffaf0" fontSize="14" fontWeight="900">
                  {species.name}
                </text>
              </g>
            )}

            {/* Gentle completion sparkle */}
            {stage === 'released' && (
              <g>
                <NauticalStar x={365} y={152} r={11} fill="#ffc54f" className="shore-twinkle" />
                <NauticalStar x={412} y={132} r={8} fill="#fffaf0" className="shore-twinkle" />
                <NauticalStar x={452} y={162} r={9} fill="#ffc54f" className="shore-twinkle" />
                <circle cx={435} cy={238} r="4.5" fill="#fffaf0" opacity="0.78" />
                <circle cx={452} cy={224} r="3" fill="#fffaf0" opacity="0.7" />
              </g>
            )}
          </svg>
        </div>
      </div>

      <div className="shore-panel">
        <div
          className={`shore-story${stage === 'released' ? ' shore-story--done' : ''}`}
          aria-live="polite"
        >
          <div className="shore-status-row">
            <span
              className={`shore-badge${stage === 'released' ? ' shore-badge--done' : ''}`}
            >
              {statusBadge}
            </span>
            <div className="shore-dots" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`shore-dot${
                    i < stepIndex
                      ? ' shore-dot--done'
                      : i === stepIndex
                        ? ' shore-dot--active'
                        : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <p className="shore-text">{storyText}</p>
          <p className="shore-subtext">{storySubtext}</p>
        </div>

        <div className="shore-actions">
          {stage === 'ready' && (
            <button
              type="button"
              className="shore-btn-primary"
              data-shore-action="cast"
              onClick={handleCast}
            >
              낚싯줄 던지기
            </button>
          )}
          {(stage === 'casting' || stage === 'waiting') && (
            <button
              type="button"
              className="shore-btn-waiting"
              data-shore-action="waiting"
              onClick={handleReel}
            >
              {stage === 'casting' ? '찌가 날아가는 중...' : '입질을 기다리는 중...'}
            </button>
          )}
          {stage === 'bite' && (
            <button
              type="button"
              className="shore-btn-primary"
              data-shore-action="reel"
              onClick={handleReel}
            >
              릴 감아 올리기 ({reelCount}/3)
            </button>
          )}
          {stage === 'caught' && (
            <button
              type="button"
              className="shore-btn-teal"
              data-shore-action="release"
              onClick={handleRelease}
            >
              바다로 놓아주기
            </button>
          )}
          {stage === 'released' && (
            <div className="shore-actions-row">
              <button
                type="button"
                className="shore-btn-primary"
                data-shore-action="replay"
                onClick={onReplay}
              >
                {META.fish.replayLabel}
              </button>
              <button
                type="button"
                className="shore-btn-secondary"
                data-shore-action="done-close"
                onClick={onClose}
              >
                배로 돌아가기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   2. BEACH TREASURE HUNT (launch landing -> clues & treasure map -> dig chest)
============================================================================ */

type SpotKey = 'pine' | 'rock' | 'anchor' | 'star'

interface BeachSpot {
  key: SpotKey
  label: string
  x: number
  y: number
  mapX: number
  mapY: number
  surprise: string
}

const BEACH_SPOTS: readonly BeachSpot[] = [
  {
    key: 'pine',
    label: '소나무 언덕',
    x: 112,
    y: 282,
    mapX: 486,
    mapY: 96,
    surprise: '솔방울 사이로 귀여운 다람쥐가 쏙 고개를 내밀었어요!',
  },
  {
    key: 'rock',
    label: '조개 바위',
    x: 298,
    y: 214,
    mapX: 526,
    mapY: 74,
    surprise: '바위 틈에서 반짝이는 분홍 가리비 조개를 찾았어요!',
  },
  {
    key: 'anchor',
    label: '오래된 닻',
    x: 472,
    y: 232,
    mapX: 572,
    mapY: 82,
    surprise: '닻 고리에서 작은 소라게가 집게를 흔들며 인사해요!',
  },
  {
    key: 'star',
    label: '별모래 모래톱',
    x: 430,
    y: 312,
    mapX: 560,
    mapY: 112,
    surprise: '고운 모래 위에서 예쁜 모래별을 발견했어요!',
  },
]

interface TreasureTrail {
  clueSpot: SpotKey
  chestSpot: SpotKey
  clueHint: string
  chestHint: string
  rewardName: string
  rewardNote: string
}

const TREASURE_TRAILS: readonly TreasureTrail[] = [
  {
    clueSpot: 'rock',
    chestSpot: 'anchor',
    clueHint: '"조개 바위" 옆에 유리병에 든 편지가 숨겨져 있어요!',
    chestHint: '지도가 빛나요! 점선을 따라 "오래된 닻" 아래 모래를 살펴보세요!',
    rewardName: '황금 나침반과 진주 조개',
    rewardNote: '어느 바다에서나 길을 밝혀 주는 반짝이는 나침반이에요!',
  },
  {
    clueSpot: 'pine',
    chestSpot: 'star',
    clueHint: '바람이 쉬어가는 "소나무 언덕"을 먼저 살펴보세요!',
    chestHint: '유리병 속 지도가 열렸어요! "별모래 모래톱"에 보물이 잠들어 있어요!',
    rewardName: '별빛 망원경과 바다 유리',
    rewardNote: '먼 수평선과 밤하늘 별을 함께 볼 수 있는 보물이에요!',
  },
  {
    clueSpot: 'star',
    chestSpot: 'pine',
    clueHint: '반짝이는 "별모래 모래톱"에서 열쇠 단서를 찾아 보세요!',
    chestHint: '단서가 이어졌어요! 푸른 그늘의 "소나무 언덕" 아래에 상자가 있어요!',
    rewardName: '항해일지와 황금 메달',
    rewardNote: '옛 선장님이 남긴 다정한 바다 이야기와 금빛 메달이에요!',
  },
]

type TreasureStage = 'landing' | 'gliding' | 'clue1' | 'clue2' | 'dig' | 'found'

function TreasureGame({
  round,
  reducedMotion,
  onSuccess,
  onReplay,
  onClose,
}: {
  round: number
  reducedMotion: boolean
  onSuccess: () => void
  onReplay: () => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<TreasureStage>('landing')
  const [glideT, setGlideT] = useState(0)
  const [visited, setVisited] = useState<SpotKey[]>([])
  const [feedback, setFeedback] = useState<string | null>(null)
  const [digCount, setDigCount] = useState(0)

  const clock = useClock(!reducedMotion)
  const trail = TREASURE_TRAILS[round % TREASURE_TRAILS.length]
  const clueSpotObj = BEACH_SPOTS.find((s) => s.key === trail.clueSpot)!
  const chestSpotObj = BEACH_SPOTS.find((s) => s.key === trail.chestSpot)!

  useEffect(() => {
    if (stage !== 'gliding') return
    if (reducedMotion) {
      setGlideT(1)
      setStage('clue1')
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 680
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setGlideT(p)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else {
        setStage('clue1')
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reducedMotion])

  const handleLand = () => {
    if (stage !== 'landing') return
    setGlideT(0)
    setStage('gliding')
  }

  const handlePickSpot = (spot: BeachSpot) => {
    if (stage === 'clue1') {
      if (spot.key === trail.clueSpot) {
        setVisited((prev) => (prev.includes(spot.key) ? prev : [...prev, spot.key]))
        setFeedback(null)
        setStage('clue2')
      } else {
        setVisited((prev) => (prev.includes(spot.key) ? prev : [...prev, spot.key]))
        setFeedback(
          `${spot.surprise} 첫 단서는 "${clueSpotObj.label}" 쪽에 있어요!`,
        )
      }
      return
    }
    if (stage === 'clue2') {
      if (spot.key === trail.chestSpot) {
        setVisited((prev) => (prev.includes(spot.key) ? prev : [...prev, spot.key]))
        setFeedback(null)
        setDigCount(0)
        setStage('dig')
      } else if (spot.key === trail.clueSpot) {
        setFeedback(
          `편지는 이미 찾았어요! 이제 지도의 X 표시인 "${chestSpotObj.label}"으로 가 볼까요?`,
        )
      } else {
        setVisited((prev) => (prev.includes(spot.key) ? prev : [...prev, spot.key]))
        setFeedback(
          `${spot.surprise} 보물은 "${chestSpotObj.label}" 아래에 있대요!`,
        )
      }
    }
  }

  const handleDig = () => {
    if (stage !== 'dig') return
    if (digCount === 0) {
      setDigCount(1)
    } else {
      setDigCount(2)
      setStage('found')
      onSuccess()
    }
  }

  const wave = reducedMotion ? 0 : Math.sin(clock * 2)
  const launchProgress = stage === 'landing' ? 0 : stage === 'gliding' ? easeInOutQuad(glideT) : 1
  const launchX = 122 + launchProgress * 76
  const launchY = 148 + launchProgress * 66 + (1 - launchProgress) * wave * 2.5

  const stepIndex =
    stage === 'landing' || stage === 'gliding'
      ? 0
      : stage === 'clue1'
        ? 1
        : stage === 'clue2'
          ? 2
          : stage === 'dig'
            ? 3
            : 4

  const statusBadge =
    stage === 'landing' || stage === 'gliding'
      ? '1단계 · 해변에 상륙'
      : stage === 'clue1'
        ? '2단계 · 첫 단서 찾기'
        : stage === 'clue2'
          ? '3단계 · 보물 자리 찾기'
          : stage === 'dig'
            ? `4단계 · 모래 파내기 (${digCount}/2)`
            : '보물 발견 완료'

  const storyText =
    stage === 'landing'
      ? '작은 배를 타고 따뜻한 모래 해변에 상륙해 볼까요?'
      : stage === 'gliding'
        ? '첨벙첨벙! 작은 배가 잔잔한 물결을 가르며 해변으로 다가갑니다.'
        : stage === 'clue1'
          ? feedback ?? trail.clueHint
          : stage === 'clue2'
            ? feedback ?? trail.chestHint
            : stage === 'dig'
              ? digCount === 0
                ? `"${chestSpotObj.label}" 아래에 금빛 표시가 나타났어요! 모래를 파 볼까요?`
                : '어라, 반짝이는 나무 상자 뚜껑이 보여요! 한 번 더 파 볼까요?'
              : `보물상자를 열었어요! ${trail.rewardName}!`

  const storySubtext =
    stage === 'landing'
      ? '해변이나 아래 버튼을 눌러 상륙하세요.'
      : stage === 'clue1' || stage === 'clue2'
        ? '해변 그림 속 장소나 아래 장소 버튼을 눌러 살펴볼 수 있어요.'
        : stage === 'dig'
          ? '빛나는 X 표시나 아래 버튼을 눌러 상자를 꺼내요.'
          : stage === 'found'
            ? trail.rewardNote
            : '곧 보물 지도를 펼칠 수 있어요.'

  const canPickSpots = stage === 'clue1' || stage === 'clue2'

  return (
    <div className="shore-body" data-shore-stage={stage}>
      <div className="shore-stage-wrap">
        <div className="shore-stage-frame">
          <svg
            className="shore-svg"
            viewBox="0 0 640 360"
            preserveAspectRatio="xMidYMid slice"
            aria-label="해변 보물찾기 풍경"
          >
            <defs>
              <linearGradient id="tr-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#89d0de" />
                <stop offset="68%" stopColor="#daf3ee" />
                <stop offset="100%" stopColor="#fbf0d5" />
              </linearGradient>
              <linearGradient id="tr-sea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b6b82" />
                <stop offset="65%" stopColor="#2ca8a5" />
                <stop offset="100%" stopColor="#80dcd0" />
              </linearGradient>
              <linearGradient id="tr-sand" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f6e3b4" />
                <stop offset="60%" stopColor="#eed094" />
                <stop offset="100%" stopColor="#dfba74" />
              </linearGradient>
              <radialGradient id="tr-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fff7c2" stopOpacity="0.95" />
                <stop offset="65%" stopColor="#ffc54f" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#ffc54f" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Sky */}
            <rect x="0" y="0" width="640" height="122" fill="url(#tr-sky)" />
            <circle cx="242" cy="54" r="24" fill="#ffd974" />
            <circle cx="242" cy="54" r="36" fill="#fff4c8" opacity="0.32" />
            <g className="shore-cloud" fill="#fffaf0" opacity="0.88">
              <path d="M 38 44 Q 52 28 74 34 Q 88 22 108 36 Q 120 38 120 48 Q 78 52 38 44 Z" />
              <path d="M 308 38 Q 320 24 340 30 Q 354 20 370 33 Q 382 34 382 44 Q 345 47 308 38 Z" />
            </g>

            {/* Calm sea */}
            <rect x="0" y="108" width="640" height="122" fill="url(#tr-sea)" />

            {/* Anchored mother ship out in the bay */}
            <g transform={`translate(56, ${(102 + wave * 1.6).toFixed(1)})`}>
              <path d="M -22 18 L 76 18 L 66 34 L -12 34 Z" fill="#113650" />
              <rect x="-12" y="21" width="80" height="4" fill="#f8edd5" />
              <rect x="8" y="4" width="38" height="14" rx="2" fill="#f8edd5" />
              <rect x="20" y="-6" width="14" height="10" rx="1.5" fill="#1d5673" />
              <line x1="27" y1="-22" x2="27" y2="-6" stroke="#fff7e2" strokeWidth="2" />
              <path d="M 27 -22 L 42 -17 L 27 -13 Z" fill="#ffc54f" />
            </g>

            {/* Curved sandy cove shoreline */}
            <path
              d="M -10 212 C 110 198 188 184 295 178 C 415 172 522 182 650 198 L 650 365 L -10 365 Z"
              fill="url(#tr-sand)"
            />
            {/* Gentle surf foam along the beach curve */}
            <path
              d={`M -10 ${212 + wave * 2} C 110 ${198 + wave * 2} 188 ${184 + wave * 2} 295 ${178 + wave * 2} C 415 ${172 + wave * 2} 522 ${182 + wave * 2} 650 ${198 + wave * 2}`}
              fill="none"
              stroke="#fffaf0"
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.78"
            />

            {/* Soft sand dune contours */}
            <path
              d="M 10 330 Q 170 296 340 326 T 640 318"
              fill="none"
              stroke="#d7ae63"
              strokeWidth="3"
              opacity="0.45"
            />

            {/* Wooden launch boat (단정) */}
            <g transform={`translate(${launchX.toFixed(1)}, ${launchY.toFixed(1)})`}>
              {launchProgress > 0.05 && launchProgress < 0.98 && (
                <path
                  d="M -36 10 Q -52 14 -64 8"
                  fill="none"
                  stroke="#fffaf0"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity="0.75"
                />
              )}
              <ellipse cx="0" cy="14" rx="28" ry="6" fill="#0b2536" opacity="0.18" />
              <path
                d="M -28 2 L 26 2 C 22 12 12 16 0 16 C -14 16 -24 12 -28 2 Z"
                fill="#154261"
                stroke="#fff8e3"
                strokeWidth="1.8"
              />
              <path d="M -24 2 L 22 2 L 18 -3 L -20 -3 Z" fill="#f8edd5" />
              <rect x="-10" y="-2" width="18" height="4" rx="1" fill="#c98840" />
              {/* Tiny oar & flag */}
              <line x1="-16" y1="-2" x2="-16" y2="-16" stroke="#fff7e2" strokeWidth="2" />
              <path d="M -16 -16 L -4 -12 L -16 -8 Z" fill="#ffc54f" />
            </g>

            {/* LANDMARK 1: Pine Hill (소나무 언덕) */}
            <g
              className={canPickSpots ? 'shore-hit' : undefined}
              role={canPickSpots ? 'button' : undefined}
              tabIndex={canPickSpots ? 0 : undefined}
              aria-label={canPickSpots ? '소나무 언덕 살펴보기' : undefined}
              data-shore-action={canPickSpots ? 'scene-spot-pine' : undefined}
              onClick={canPickSpots ? () => handlePickSpot(BEACH_SPOTS[0]) : undefined}
              onKeyDown={
                canPickSpots
                  ? onSvgButtonKeyDown(() => handlePickSpot(BEACH_SPOTS[0]))
                  : undefined
              }
            >
              <circle cx="112" cy="276" r="52" fill="transparent" />
              <circle cx="112" cy="276" r="46" className="shore-focus-ring" />
              <ellipse cx="112" cy="300" rx="54" ry="18" fill="#6da665" />
              <ellipse cx="112" cy="296" rx="44" ry="13" fill="#82bc74" />
              {/* Pine trunk & lush foliage */}
              <path d="M 106 296 Q 108 272 114 252 L 122 254 Q 118 274 118 296 Z" fill="#7d4f2a" />
              <ellipse cx="95" cy="252" rx="22" ry="14" fill="#2a6f59" />
              <ellipse cx="132" cy="254" rx="21" ry="13" fill="#2a6f59" />
              <ellipse cx="114" cy="236" rx="28" ry="17" fill="#37896c" />
              <ellipse cx="110" cy="232" rx="18" ry="10" fill="#4aa482" opacity="0.7" />
              {canPickSpots && (
                <>
                  <rect x="64" y="308" width="96" height="22" rx="11" fill="#0b2536" fillOpacity="0.86" stroke="#ffc54f" strokeWidth="1.2" />
                  <text x="112" y="323" textAnchor="middle" fill="#fffaf0" fontSize="11.5" fontWeight="800">
                    소나무 언덕
                  </text>
                </>
              )}
            </g>

            {/* LANDMARK 2: Shell Rock (조개 바위) */}
            <g
              className={canPickSpots ? 'shore-hit' : undefined}
              role={canPickSpots ? 'button' : undefined}
              tabIndex={canPickSpots ? 0 : undefined}
              aria-label={canPickSpots ? '조개 바위 살펴보기' : undefined}
              data-shore-action={canPickSpots ? 'scene-spot-rock' : undefined}
              onClick={canPickSpots ? () => handlePickSpot(BEACH_SPOTS[1]) : undefined}
              onKeyDown={
                canPickSpots
                  ? onSvgButtonKeyDown(() => handlePickSpot(BEACH_SPOTS[1]))
                  : undefined
              }
            >
              <circle cx="298" cy="212" r="46" fill="transparent" />
              <circle cx="298" cy="212" r="40" className="shore-focus-ring" />
              <ellipse cx="298" cy="228" rx="40" ry="10" fill="#c79e58" opacity="0.55" />
              <path
                d="M 264 226 C 264 198 282 184 304 186 C 324 188 336 204 334 226 Z"
                fill="#7f8f96"
                stroke="#4b5d66"
                strokeWidth="1.6"
              />
              <path
                d="M 276 226 C 282 204 300 194 316 198 C 304 206 294 214 292 226 Z"
                fill="#9fb0b5"
                opacity="0.7"
              />
              {/* Scallop shells */}
              <path d="M 279 224 A 9 9 0 0 1 297 224 Z" fill="#f7b7a3" stroke="#fff8e8" strokeWidth="1" />
              <path d="M 304 225 A 8 8 0 0 1 320 225 Z" fill="#fff5d9" stroke="#d9a564" strokeWidth="1" />
              {canPickSpots && (
                <>
                  <rect x="258" y="234" width="80" height="22" rx="11" fill="#0b2536" fillOpacity="0.86" stroke="#ffc54f" strokeWidth="1.2" />
                  <text x="298" y="249" textAnchor="middle" fill="#fffaf0" fontSize="11.5" fontWeight="800">
                    조개 바위
                  </text>
                </>
              )}
            </g>

            {/* LANDMARK 3: Old Anchor (오래된 닻) */}
            <g
              className={canPickSpots ? 'shore-hit' : undefined}
              role={canPickSpots ? 'button' : undefined}
              tabIndex={canPickSpots ? 0 : undefined}
              aria-label={canPickSpots ? '오래된 닻 살펴보기' : undefined}
              data-shore-action={canPickSpots ? 'scene-spot-anchor' : undefined}
              onClick={canPickSpots ? () => handlePickSpot(BEACH_SPOTS[2]) : undefined}
              onKeyDown={
                canPickSpots
                  ? onSvgButtonKeyDown(() => handlePickSpot(BEACH_SPOTS[2]))
                  : undefined
              }
            >
              <circle cx="472" cy="232" r="46" fill="transparent" />
              <circle cx="472" cy="232" r="40" className="shore-focus-ring" />
              <ellipse cx="472" cy="248" rx="34" ry="9" fill="#c79e58" opacity="0.55" />
              <g transform="translate(472, 226) rotate(16)" fill="none" stroke="#8f5c28" strokeLinecap="round">
                <circle cx="0" cy="-22" r="6" strokeWidth="3.5" stroke="#d9a13b" />
                <line x1="0" y1="-16" x2="0" y2="20" strokeWidth="5.5" />
                <line x1="-15" y1="-8" x2="15" y2="-8" strokeWidth="4.5" />
                <path d="M -22 6 C -18 22 18 22 22 6" strokeWidth="5.5" />
                <path d="M -25 9 L -22 3 L -15 8" strokeWidth="3" />
                <path d="M 25 9 L 22 3 L 15 8" strokeWidth="3" />
              </g>
              {canPickSpots && (
                <>
                  <rect x="428" y="254" width="88" height="22" rx="11" fill="#0b2536" fillOpacity="0.86" stroke="#ffc54f" strokeWidth="1.2" />
                  <text x="472" y="269" textAnchor="middle" fill="#fffaf0" fontSize="11.5" fontWeight="800">
                    오래된 닻
                  </text>
                </>
              )}
            </g>

            {/* LANDMARK 4: Star Sand Mound (별모래 모래톱) */}
            <g
              className={canPickSpots ? 'shore-hit' : undefined}
              role={canPickSpots ? 'button' : undefined}
              tabIndex={canPickSpots ? 0 : undefined}
              aria-label={canPickSpots ? '별모래 모래톱 살펴보기' : undefined}
              data-shore-action={canPickSpots ? 'scene-spot-star' : undefined}
              onClick={canPickSpots ? () => handlePickSpot(BEACH_SPOTS[3]) : undefined}
              onKeyDown={
                canPickSpots
                  ? onSvgButtonKeyDown(() => handlePickSpot(BEACH_SPOTS[3]))
                  : undefined
              }
            >
              <circle cx="430" cy="306" r="46" fill="transparent" />
              <circle cx="430" cy="306" r="40" className="shore-focus-ring" />
              <ellipse cx="430" cy="312" rx="44" ry="15" fill="#f3d696" stroke="#d5aa5b" strokeWidth="1.5" />
              {/* Cheerful coral starfish */}
              <path
                d="M 430 293 L 434 303 L 445 304 L 436 310 L 439 321 L 430 315 L 421 321 L 424 310 L 415 304 L 426 303 Z"
                fill="#e97254"
                stroke="#fff4dc"
                strokeWidth="1.2"
              />
              <circle cx="454" cy="312" r="4.5" fill="#fff6df" stroke="#d49e58" strokeWidth="1" />
              {canPickSpots && (
                <>
                  <rect x="378" y="328" width="104" height="22" rx="11" fill="#0b2536" fillOpacity="0.86" stroke="#ffc54f" strokeWidth="1.2" />
                  <text x="430" y="343" textAnchor="middle" fill="#fffaf0" fontSize="11.5" fontWeight="800">
                    별모래 모래톱
                  </text>
                </>
              )}
            </g>

            {/* Subtle golden clue glint on target spot during clue2 */}
            {stage === 'clue2' && (
              <g pointerEvents="none">
                <NauticalStar x={chestSpotObj.x + 26} y={chestSpotObj.y - 22} r={8} fill="#ffc54f" className="shore-twinkle" />
                <NauticalStar x={chestSpotObj.x - 24} y={chestSpotObj.y - 16} r={6} fill="#fffaf0" className="shore-twinkle" />
              </g>
            )}

            {/* Found message bottle badge on clue1 spot once discovered */}
            {(stage === 'clue2' || stage === 'dig') && (
              <g transform={`translate(${clueSpotObj.x}, ${clueSpotObj.y - 34})`} pointerEvents="none">
                <circle cx="0" cy="0" r="14" fill="#2fb59a" stroke="#fffaf0" strokeWidth="2" />
                <path d="M -5 0 L -1 4 L 6 -4" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}

            {/* Original illustrated parchment Treasure Map Scroll (top-right) */}
            {stage !== 'landing' && (
              <g pointerEvents="none">
                <rect x="462" y="14" width="162" height="122" rx="12" fill="#fbf0d4" stroke="#b3823d" strokeWidth="2.5" />
                <rect x="468" y="20" width="150" height="110" rx="8" fill="none" stroke="#d9b473" strokeWidth="1.2" strokeDasharray="4 3" />
                <text x="480" y="37" fill="#6b4513" fontSize="11.5" fontWeight="900">
                  보물 지도
                </text>
                {/* Miniature compass rose */}
                <g transform="translate(598, 35)">
                  <circle cx="0" cy="0" r="10" fill="#fff9e8" stroke="#b3823d" strokeWidth="1.2" />
                  <path d="M 0 -8 L 2.5 0 L 0 8 L -2.5 0 Z" fill="#c94b3b" />
                  <path d="M -8 0 L 0 -2.5 L 8 0 L 0 2.5 Z" fill="#174966" />
                </g>
                {/* Mini cove coast outline */}
                <path
                  d="M 474 78 Q 515 62 560 66 T 612 76 L 612 122 L 474 122 Z"
                  fill="#edd49c"
                  opacity="0.7"
                />
                {/* Mini map spots */}
                {BEACH_SPOTS.map((s) => (
                  <circle
                    key={s.key}
                    cx={s.mapX}
                    cy={s.mapY}
                    r="4.2"
                    fill={
                      s.key === trail.clueSpot
                        ? '#2fb59a'
                        : visited.includes(s.key)
                          ? '#9baab0'
                          : '#c9974c'
                    }
                    stroke="#6b4513"
                    strokeWidth="1"
                  />
                ))}
                {/* Dotted golden path once Clue 1 is found */}
                {stage !== 'clue1' && (
                  <>
                    <path
                      d={`M ${clueSpotObj.mapX} ${clueSpotObj.mapY} Q ${(clueSpotObj.mapX + chestSpotObj.mapX) / 2} ${(clueSpotObj.mapY + chestSpotObj.mapY) / 2 - 14} ${chestSpotObj.mapX} ${chestSpotObj.mapY}`}
                      fill="none"
                      stroke="#c94b3b"
                      strokeWidth="2.4"
                      strokeDasharray="4 3"
                    />
                    <g transform={`translate(${chestSpotObj.mapX}, ${chestSpotObj.mapY})`}>
                      <path
                        d="M -6 -6 L 6 6 M 6 -6 L -6 6"
                        stroke="#c94b3b"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                    </g>
                  </>
                )}
              </g>
            )}

            {/* Landing target overlay */}
            {stage === 'landing' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="작은 배로 해변에 상륙하기"
                data-shore-action="scene-land"
                onClick={handleLand}
                onKeyDown={onSvgButtonKeyDown(handleLand)}
              >
                <circle cx="204" cy="214" r="56" fill="transparent" />
                <ellipse
                  cx="204"
                  cy="218"
                  rx="42"
                  ry="16"
                  fill="rgba(255, 197, 79, 0.28)"
                  stroke="#ffc54f"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  className="shore-pulse"
                />
                <circle cx="204" cy="214" r="48" className="shore-focus-ring" />
                <rect x="134" y="168" width="140" height="28" rx="14" fill="#0b2536" fillOpacity="0.88" stroke="#ffc54f" strokeWidth="1.6" />
                <text x="204" y="187" textAnchor="middle" fill="#fffaf0" fontSize="13" fontWeight="800">
                  해변에 상륙하기
                </text>
              </g>
            )}

            {/* Digging X spot & peeking chest */}
            {stage === 'dig' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="보물 자리 모래 파내기"
                data-shore-action="scene-dig"
                onClick={handleDig}
                onKeyDown={onSvgButtonKeyDown(handleDig)}
              >
                <circle cx={chestSpotObj.x} cy={chestSpotObj.y} r="62" fill="url(#tr-glow)" />
                <circle cx={chestSpotObj.x} cy={chestSpotObj.y} r="52" className="shore-focus-ring" />
                {digCount === 0 ? (
                  <g transform={`translate(${chestSpotObj.x}, ${chestSpotObj.y})`}>
                    <path
                      d="M -18 -14 L 18 14 M 18 -14 L -18 14"
                      stroke="#d94f3a"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -18 -14 L 18 14 M 18 -14 L -18 14"
                      stroke="#ffd878"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>
                ) : (
                  /* Half-unearthed wooden chest lid peeking out of sand */
                  <g transform={`translate(${chestSpotObj.x}, ${chestSpotObj.y + 4})`}>
                    <path
                      d="M -32 8 C -32 -16 -16 -24 0 -24 C 16 -24 32 -16 32 8 Z"
                      fill="#b87132"
                      stroke="#ffd670"
                      strokeWidth="3"
                    />
                    <rect x="-7" y="-8" width="14" height="14" rx="2" fill="#ffc54f" stroke="#6b4104" strokeWidth="1.5" />
                    <ellipse cx="0" cy="10" rx="38" ry="8" fill="#e5be75" />
                  </g>
                )}
                <rect
                  x={Math.max(120, Math.min(480, chestSpotObj.x - 62))}
                  y={chestSpotObj.y - 62}
                  width="124"
                  height="28"
                  rx="14"
                  fill="#ffc54f"
                  stroke="#0b2536"
                  strokeWidth="1.8"
                />
                <text
                  x={Math.max(182, Math.min(542, chestSpotObj.x))}
                  y={chestSpotObj.y - 43}
                  textAnchor="middle"
                  fill="#2f1a04"
                  fontSize="13"
                  fontWeight="900"
                >
                  모래 파내기 ({digCount}/2)
                </text>
              </g>
            )}

            {/* Revealed open ornate Treasure Chest celebration */}
            {stage === 'found' && (
              <g>
                <circle cx="320" cy="196" r="118" fill="url(#tr-glow)" />
                <g transform="translate(320, 212)">
                  {/* Shadow */}
                  <ellipse cx="0" cy="54" rx="74" ry="16" fill="#0b2536" opacity="0.24" />
                  {/* Open lid behind */}
                  <path
                    d="M -60 -16 C -60 -58 -30 -72 0 -72 C 30 -72 60 -58 60 -16 Z"
                    fill="#7c471d"
                    stroke="#ffc54f"
                    strokeWidth="4"
                  />
                  <path
                    d="M -52 -18 C -52 -50 -24 -62 0 -62 C 24 -62 52 -50 52 -18 Z"
                    fill="#143a56"
                  />
                  {/* Gleaming treasure pile: coins, pearls, compass, star medal */}
                  <circle cx="-26" cy="-14" r="11" fill="#ffd460" stroke="#c98e1e" strokeWidth="1.8" />
                  <circle cx="-8" cy="-22" r="12" fill="#ffe285" stroke="#c98e1e" strokeWidth="1.8" />
                  <circle cx="14" cy="-18" r="11" fill="#ffd460" stroke="#c98e1e" strokeWidth="1.8" />
                  <circle cx="30" cy="-12" r="10" fill="#ffcf54" stroke="#c98e1e" strokeWidth="1.8" />
                  {/* Pearls & teal gem */}
                  <circle cx="-38" cy="-6" r="6.5" fill="#fffaf0" stroke="#d4c7a9" strokeWidth="1.2" />
                  <circle cx="24" cy="-6" r="6.5" fill="#fffaf0" stroke="#d4c7a9" strokeWidth="1.2" />
                  <polygon points="0,-36 12,-22 0,-8 -12,-22" fill="#46d4be" stroke="#fffaf0" strokeWidth="1.8" />
                  {/* Chest base */}
                  <rect
                    x="-62"
                    y="-14"
                    width="124"
                    height="64"
                    rx="10"
                    fill="#a86228"
                    stroke="#ffc54f"
                    strokeWidth="4"
                  />
                  <line x1="-60" y1="8" x2="60" y2="8" stroke="#6b3b15" strokeWidth="3" />
                  <line x1="-60" y1="28" x2="60" y2="28" stroke="#6b3b15" strokeWidth="3" />
                  {/* Vertical navy & brass bands */}
                  <rect x="-42" y="-14" width="12" height="64" fill="#143a56" stroke="#ffc54f" strokeWidth="2" />
                  <rect x="30" y="-14" width="12" height="64" fill="#143a56" stroke="#ffc54f" strokeWidth="2" />
                  {/* Center brass clasp */}
                  <rect x="-12" y="-18" width="24" height="28" rx="5" fill="#ffd166" stroke="#7c4c0a" strokeWidth="2.2" />
                  <circle cx="0" cy="-5" r="4" fill="#0b2536" />
                </g>
                <NauticalStar x={228} y={136} r={12} fill="#fff4bd" className="shore-twinkle" />
                <NauticalStar x={412} y={142} r={11} fill="#ffc54f" className="shore-twinkle" />
                <NauticalStar x={320} y={108} r={10} fill="#ffffff" className="shore-twinkle" />
              </g>
            )}
          </svg>
        </div>
      </div>

      <div className="shore-panel">
        <div
          className={`shore-story${stage === 'found' ? ' shore-story--done' : ''}`}
          aria-live="polite"
        >
          <div className="shore-status-row">
            <span
              className={`shore-badge${stage === 'found' ? ' shore-badge--done' : ''}`}
            >
              {statusBadge}
            </span>
            <div className="shore-dots" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`shore-dot${
                    i < stepIndex
                      ? ' shore-dot--done'
                      : i === stepIndex
                        ? ' shore-dot--active'
                        : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <p className="shore-text">{storyText}</p>
          <p className="shore-subtext">{storySubtext}</p>
        </div>

        <div className="shore-actions">
          {stage === 'landing' && (
            <button
              type="button"
              className="shore-btn-primary"
              data-shore-action="land"
              onClick={handleLand}
            >
              해변에 상륙하기
            </button>
          )}

          {stage === 'gliding' && (
            <button
              type="button"
              className="shore-btn-waiting"
              disabled
              data-shore-action="gliding"
            >
              작은 배가 해변으로 이동 중...
            </button>
          )}

          {canPickSpots && (
            <div className="shore-spot-grid">
              {BEACH_SPOTS.map((spot, idx) => {
                const isClueFound =
                  stage === 'clue2' && spot.key === trail.clueSpot
                const isVisited = visited.includes(spot.key) && !isClueFound
                return (
                  <button
                    key={spot.key}
                    type="button"
                    className={`shore-spot-btn${
                      isClueFound
                        ? ' shore-spot-btn--found'
                        : isVisited
                          ? ' shore-spot-btn--visited'
                          : ''
                    }`}
                    data-shore-action={`spot-${spot.key}`}
                    onClick={() => handlePickSpot(spot)}
                  >
                    <span className="shore-spot-chip" aria-hidden="true">
                      {isClueFound ? 'V' : idx + 1}
                    </span>
                    <span>{spot.label}</span>
                  </button>
                )
              })}
            </div>
          )}

          {stage === 'dig' && (
            <button
              type="button"
              className="shore-btn-primary"
              data-shore-action="dig"
              onClick={handleDig}
            >
              모래 파내기 ({digCount}/2)
            </button>
          )}

          {stage === 'found' && (
            <div className="shore-actions-row">
              <button
                type="button"
                className="shore-btn-primary"
                data-shore-action="replay"
                onClick={onReplay}
              >
                {META.treasure.replayLabel}
              </button>
              <button
                type="button"
                className="shore-btn-secondary"
                data-shore-action="done-close"
                onClick={onClose}
              >
                배로 돌아가기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   3. SAILOR RESCUE MINIGAME (friendly sailors in lifejackets -> throw buoy -> pull)
============================================================================ */

function FriendlySailor({
  x,
  y,
  waving = true,
  inBuoy = false,
  capRibbon = '#ffc54f',
  hairColor = '#1e3547',
  scale = 1,
}: {
  x: number
  y: number
  waving?: boolean
  inBuoy?: boolean
  capRibbon?: string
  hairColor?: string
  scale?: number
}) {
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale})`}>
      {/* Arms */}
      {inBuoy ? (
        <>
          <path d="M -11 6 Q -18 14 -14 20" fill="none" stroke="#184363" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M 11 6 Q 18 14 14 20" fill="none" stroke="#184363" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="-14" cy="20" r="3.4" fill="#fcd2b0" />
          <circle cx="14" cy="20" r="3.4" fill="#fcd2b0" />
        </>
      ) : (
        <>
          <path
            d={waving ? 'M -11 6 Q -21 -4 -19 -14' : 'M -11 6 Q -16 14 -14 22'}
            fill="none"
            stroke="#184363"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx={waving ? -19 : -14} cy={waving ? -15 : 22} r="3.4" fill="#fcd2b0" />
          <path
            d={waving ? 'M 11 6 Q 22 -4 20 -15' : 'M 11 6 Q 16 14 14 22'}
            fill="none"
            stroke="#184363"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx={waving ? 20 : 14} cy={waving ? -16 : 22} r="3.4" fill="#fcd2b0" />
        </>
      )}

      {/* Navy uniform torso */}
      <rect x="-11" y="1" width="22" height="24" rx="7" fill="#174463" />
      {/* Bright friendly orange-gold safety lifejacket */}
      <rect x="-12" y="2" width="10.5" height="20" rx="4" fill="#f78c36" stroke="#c95e14" strokeWidth="1.2" />
      <rect x="1.5" y="2" width="10.5" height="20" rx="4" fill="#f78c36" stroke="#c95e14" strokeWidth="1.2" />
      {/* Reflective cream stripes on lifejacket */}
      <rect x="-10" y="7" width="7" height="3.2" rx="1" fill="#fff6d6" />
      <rect x="3" y="7" width="7" height="3.2" rx="1" fill="#fff6d6" />
      {/* Lifejacket collar */}
      <path d="M -10 2 Q 0 8 10 2" fill="none" stroke="#ffad5c" strokeWidth="3.5" strokeLinecap="round" />

      {/* Head */}
      <circle cx="0" cy="-10" r="11.5" fill="#fcd2b0" stroke="#d9a17c" strokeWidth="1" />
      {/* Hair tuft */}
      <path d="M -10 -14 Q 0 -22 10 -14 Q 6 -17 -6 -17 Z" fill={hairColor} />
      {/* Friendly smiling eyes & cheeks */}
      <circle cx="-4" cy="-10.5" r="1.5" fill="#0b2536" />
      <circle cx="4" cy="-10.5" r="1.5" fill="#0b2536" />
      <ellipse cx="-6.8" cy="-7.6" rx="2.2" ry="1.2" fill="#f29482" opacity="0.65" />
      <ellipse cx="6.8" cy="-7.6" rx="2.2" ry="1.2" fill="#f29482" opacity="0.65" />
      <path d="M -4 -6.4 Q 0 -2.6 4 -6.4" fill="none" stroke="#0b2536" strokeWidth="1.6" strokeLinecap="round" />

      {/* Crisp navy sailor cap */}
      <ellipse cx="0" cy="-21" rx="13.5" ry="5.5" fill="#fffaf0" stroke="#113650" strokeWidth="1.4" />
      <rect x="-10.5" y="-19.5" width="21" height="4.5" rx="1.8" fill="#113650" />
      <rect x="-4" y="-18.6" width="8" height="2.4" rx="1" fill={capRibbon} />
    </g>
  )
}

function LifebuoyGraphic({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale})`}>
      <ellipse cx="0" cy="4" rx="22" ry="10" fill="none" stroke="#fff9e8" strokeWidth="9" />
      <path
        d="M -18 -1 A 22 10 0 0 1 0 -6 M 18 9 A 22 10 0 0 1 0 14"
        fill="none"
        stroke="#e35a44"
        strokeWidth="9"
      />
      <ellipse cx="0" cy="4" rx="22" ry="10" fill="none" stroke="#0b2536" strokeOpacity="0.22" strokeWidth="1.4" />
      <ellipse cx="0" cy="4" rx="15" ry="6.2" fill="none" stroke="#ffc54f" strokeWidth="1.4" opacity="0.8" />
    </g>
  )
}

type RescueStage = 'aim' | 'throwing' | 'pulling' | 'boarding' | 'rescued'

function RescueGame({
  reducedMotion,
  onSuccess,
  onReplay,
  onClose,
}: {
  reducedMotion: boolean
  onSuccess: () => void
  onReplay: () => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<RescueStage>('aim')
  const [savedCount, setSavedCount] = useState(0)
  const [throwT, setThrowT] = useState(0)
  const [pullStep, setPullStep] = useState(0)
  const [pullVisual, setPullVisual] = useState(0)
  const pullVisualRef = useRef(0)

  pullVisualRef.current = pullVisual

  const clock = useClock(!reducedMotion)

  // Lifebuoy throw arc
  useEffect(() => {
    if (stage !== 'throwing') return
    if (reducedMotion) {
      setThrowT(1)
      setPullStep(0)
      setPullVisual(0)
      setStage('pulling')
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 560
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setThrowT(p)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else {
        setPullStep(0)
        setPullVisual(0)
        setStage('pulling')
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, reducedMotion])

  // Smooth pulling glide
  useEffect(() => {
    if (stage !== 'pulling' && stage !== 'boarding') return
    const target = Math.min(1, pullStep / 2)
    if (reducedMotion) {
      setPullVisual(target)
      if (pullStep >= 2) {
        const nextSaved = savedCount + 1
        setSavedCount(nextSaved)
        if (nextSaved >= 2) {
          setStage('rescued')
          onSuccess()
        } else {
          setPullStep(0)
          setPullVisual(0)
          setStage('aim')
        }
      }
      return
    }
    let raf = 0
    const startVal = pullVisualRef.current
    const start = performance.now()
    const duration = 360
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const val = startVal + (target - startVal) * easeOutCubic(p)
      pullVisualRef.current = val
      setPullVisual(val)
      if (p < 1) {
        raf = requestAnimationFrame(step)
      } else if (pullStep >= 2) {
        const nextSaved = savedCount + 1
        setSavedCount(nextSaved)
        if (nextSaved >= 2) {
          setStage('rescued')
          onSuccess()
        } else {
          setPullStep(0)
          pullVisualRef.current = 0
          setPullVisual(0)
          setStage('aim')
        }
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stage, pullStep, reducedMotion, savedCount, onSuccess])

  const handleThrow = () => {
    if (stage !== 'aim') return
    setThrowT(0)
    setStage('throwing')
  }

  const handlePull = () => {
    if (stage !== 'pulling') return
    setPullStep((p) => {
      const next = Math.min(2, p + 1)
      if (next >= 2) setStage('boarding')
      return next
    })
  }

  const wave = reducedMotion ? 0 : Math.sin(clock * 2)
  const raftBob = reducedMotion ? 0 : Math.sin(clock * 1.8 + 0.8) * 3.5
  const shipBob = wave * 2

  const cleatX = 178
  const cleatY = 178 + shipBob
  const buoyLandingX = 428
  const buoyLandingY = 236 + raftBob

  // Lifebuoy current position
  let buoyX = buoyLandingX
  let buoyY = buoyLandingY
  if (stage === 'throwing') {
    const t = easeOutCubic(throwT)
    const cpx = 310
    const cpy = 68
    buoyX = (1 - t) * (1 - t) * cleatX + 2 * (1 - t) * t * cpx + t * t * buoyLandingX
    buoyY = (1 - t) * (1 - t) * cleatY + 2 * (1 - t) * t * cpy + t * t * buoyLandingY
  } else if (stage === 'pulling' || stage === 'boarding') {
    buoyX = buoyLandingX - pullVisual * 212
    buoyY = buoyLandingY - pullVisual * 14 + wave * 2.5
  }

  const activeSailorIndex = savedCount // 0 or 1
  const sailor0OnRaft = savedCount === 0 && stage !== 'pulling' && stage !== 'boarding'
  const sailor1OnRaft = savedCount === 0 || (savedCount === 1 && stage !== 'pulling' && stage !== 'boarding')
  const sailorInBuoy = stage === 'pulling' || stage === 'boarding'

  const stepIndex =
    stage === 'rescued'
      ? 4
      : savedCount === 0
        ? stage === 'aim' || stage === 'throwing'
          ? 0
          : 1
        : stage === 'aim' || stage === 'throwing'
          ? 2
          : 3

  const statusBadge =
    stage === 'rescued'
      ? '구조 완료 (2/2)'
      : `구조 진행 중 (${savedCount}/2명)`

  const storyText =
    stage === 'aim'
      ? savedCount === 0
        ? '뗏목 위에서 해군 한 명이 반갑게 손을 흔들어요! 구명튜브를 던져 주세요.'
        : '멋져요! 이제 남은 한 명에게도 구명튜브를 던져 줄까요?'
      : stage === 'throwing'
        ? '휘잉! 빨간 줄무늬 구명튜브가 뗏목 옆으로 정확히 날아가요!'
        : stage === 'pulling' || stage === 'boarding'
          ? pullStep === 0
            ? '구명튜브를 꽉 잡았어요! 줄을 천천히 당겨 배로 모셔 오세요.'
            : '거의 다 왔어요! 한 번 더 힘차게 당겨 올리세요!'
          : '두 명 모두 무사히 배에 올랐어요! 고마워요, 선장님!'

  const storySubtext =
    stage === 'aim'
      ? '뗏목 옆 빛나는 고리나 아래 버튼을 눌러 구명튜브를 던져요.'
      : stage === 'pulling'
        ? '구명튜브나 아래 버튼을 눌러 부드럽게 끌어당겨요.'
        : stage === 'rescued'
          ? '안전한 갑판 위에서 선원들이 반갑게 경례하고 있어요.'
          : '파도가 잔잔해서 아주 안전하게 이동하고 있어요.'

  return (
    <div className="shore-body" data-shore-stage={stage}>
      <div className="shore-stage-wrap">
        <div className="shore-stage-frame">
          <svg
            className="shore-svg"
            viewBox="0 0 640 360"
            preserveAspectRatio="xMidYMid slice"
            aria-label="표류 선원 구조 풍경"
          >
            <defs>
              <linearGradient id="rs-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#85cde0" />
                <stop offset="62%" stopColor="#d7f2ee" />
                <stop offset="100%" stopColor="#fbf0d5" />
              </linearGradient>
              <linearGradient id="rs-sea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#26879c" />
                <stop offset="52%" stopColor="#175c76" />
                <stop offset="100%" stopColor="#0c344d" />
              </linearGradient>
            </defs>

            {/* Sky */}
            <rect x="0" y="0" width="640" height="202" fill="url(#rs-sky)" />
            <circle cx="348" cy="58" r="26" fill="#ffd76e" />
            <circle cx="348" cy="58" r="44" fill="#fff5cc" opacity="0.34" />
            <g className="shore-cloud" fill="#fffaf0" opacity="0.9">
              <path d="M 164 48 Q 178 32 198 38 Q 214 26 232 40 Q 246 42 246 52 Q 204 56 164 48 Z" />
              <path d="M 452 46 Q 466 30 488 36 Q 504 26 522 39 Q 534 40 534 50 Q 492 54 452 46 Z" />
            </g>

            {/* Far calm island */}
            <path
              d="M 290 194 Q 355 154 422 174 Q 478 158 532 194 Z"
              fill="#6da6ac"
              opacity="0.52"
            />

            {/* Calm sea */}
            <rect x="0" y="190" width="640" height="170" fill="url(#rs-sea)" />

            {/* Soft back wave */}
            <path
              d={`M 0 212 Q 80 ${204 + wave * 3} 160 212 T 320 212 T 480 212 T 640 212 L 640 236 L 0 236 Z`}
              fill="#38a6b0"
              opacity="0.45"
            />

            {/* Our Rescue Ship on left */}
            <g transform={`translate(0, ${shipBob.toFixed(1)})`}>
              {/* Mast & celebratory nautical bunting when all rescued */}
              <line x1="66" y1="62" x2="66" y2="144" stroke="#fff7e2" strokeWidth="4" />
              <path d="M 66 64 L 96 72 L 66 80 Z" fill="#ffc54f" />
              {stage === 'rescued' && (
                <g>
                  <path d="M 66 76 Q 124 106 184 132" fill="none" stroke="#fff7e2" strokeWidth="1.6" />
                  <polygon points="82,84 94,90 84,99" fill="#ffc54f" />
                  <polygon points="104,95 116,101 106,110" fill="#e3624b" />
                  <polygon points="126,106 138,112 128,121" fill="#2fb59a" />
                  <polygon points="148,116 160,122 150,131" fill="#ffc54f" />
                </g>
              )}

              {/* Cabin */}
              <rect x="6" y="128" width="90" height="52" rx="6" fill="#f8edd5" stroke="#113650" strokeWidth="2" />
              <rect x="20" y="140" width="22" height="18" rx="3" fill="#24788e" />
              <rect x="52" y="140" width="22" height="18" rx="3" fill="#24788e" />
              <rect x="4" y="122" width="96" height="9" rx="4" fill="#133d5a" />

              {/* Rescued friendly sailors standing safely aboard deck! */}
              {savedCount >= 1 && (
                <FriendlySailor x={118} y={162} waving capRibbon="#ffc54f" hairColor="#1e3547" scale={0.94} />
              )}
              {savedCount >= 2 && (
                <FriendlySailor x={156} y={162} waving capRibbon="#38c4aa" hairColor="#3b2c25" scale={0.94} />
              )}

              {/* Deck railing */}
              <line x1="96" y1="162" x2="186" y2="162" stroke="#fffaf0" strokeWidth="3.8" strokeLinecap="round" />
              <line x1="112" y1="162" x2="112" y2="182" stroke="#fffaf0" strokeWidth="3" />
              <line x1="146" y1="162" x2="146" y2="182" stroke="#fffaf0" strokeWidth="3" />
              <line x1="178" y1="162" x2="178" y2="182" stroke="#fffaf0" strokeWidth="3" />

              {/* Ship hull */}
              <path
                d="M -12 180 L 196 180 C 188 228 164 256 120 264 L -12 264 Z"
                fill="#113650"
                stroke="#071e2f"
                strokeWidth="2"
              />
              <path d="M -10 194 L 191 194 L 188 205 L -10 205 Z" fill="#f8edd5" />
              <path d="M -10 208 L 186 208" stroke="#ffc54f" strokeWidth="2.8" />
              <circle cx="46" cy="230" r="10" fill="#1d6d82" stroke="#ffc54f" strokeWidth="2.5" />
              <circle cx="96" cy="230" r="10" fill="#1d6d82" stroke="#ffc54f" strokeWidth="2.5" />
              <circle cx="144" cy="230" r="10" fill="#1d6d82" stroke="#ffc54f" strokeWidth="2.5" />

              {/* Coiled spare rope & deck cleat */}
              <circle cx="178" cy="178" r="5" fill="#ffc54f" stroke="#7d500a" strokeWidth="1.4" />
            </g>

            {/* Drifting Wooden Raft on right */}
            <g transform={`translate(506, ${(234 + raftBob).toFixed(1)})`}>
              {/* Soft raft reflection */}
              <ellipse cx="0" cy="22" rx="68" ry="12" fill="#072234" opacity="0.34" />
              {/* Wooden signal mast with cream flag */}
              <line x1="42" y1="-44" x2="42" y2="6" stroke="#8a5628" strokeWidth="4" strokeLinecap="round" />
              <path d="M 42 -42 L 72 -32 L 42 -22 Z" fill="#ffc54f" stroke="#fff7e2" strokeWidth="1.2" />

              {/* Friendly navy sailors waiting on raft */}
              {sailor0OnRaft && (
                <FriendlySailor x={-22} y={-24} waving capRibbon="#ffc54f" hairColor="#1e3547" />
              )}
              {sailor1OnRaft && (
                <FriendlySailor x={18} y={-22} waving capRibbon="#38c4aa" hairColor="#3b2c25" />
              )}

              {/* Lashed timber logs of the raft */}
              <rect x="-64" y="0" width="128" height="12" rx="6" fill="#c98e4e" stroke="#6e441c" strokeWidth="1.8" />
              <rect x="-58" y="8" width="116" height="11" rx="5.5" fill="#ad7338" stroke="#6e441c" strokeWidth="1.8" />
              {/* Rope lashings */}
              <rect x="-38" y="-1" width="7" height="21" rx="2" fill="#f5e3ba" stroke="#8a6a38" strokeWidth="1" />
              <rect x="28" y="-1" width="7" height="21" rx="2" fill="#f5e3ba" stroke="#8a6a38" strokeWidth="1" />
            </g>

            {/* Guiding dotted aim arc (stage === 'aim') */}
            {stage === 'aim' && (
              <path
                d={`M ${cleatX} ${cleatY} Q 310 74 ${buoyLandingX} ${buoyLandingY}`}
                fill="none"
                stroke="#fff7d6"
                strokeWidth="2.6"
                strokeDasharray="7 7"
                opacity="0.86"
              />
            )}

            {/* Taut/curved rescue rope while throwing or pulling */}
            {(stage === 'throwing' || stage === 'pulling' || stage === 'boarding') && (
              <path
                d={`M ${cleatX} ${cleatY} Q ${((cleatX + buoyX) / 2).toFixed(1)} ${(Math.max(cleatY, buoyY) + (stage === 'throwing' ? -24 : 18 - pullVisual * 10)).toFixed(1)} ${buoyX.toFixed(1)} ${buoyY.toFixed(1)}`}
                fill="none"
                stroke="#fff6da"
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}

            {/* Lifebuoy + smiling sailor holding on */}
            {(stage === 'throwing' || stage === 'pulling' || stage === 'boarding') && (
              <g>
                {sailorInBuoy && (
                  <>
                    {/* Gentle wake trails */}
                    <ellipse cx={buoyX + 18} cy={buoyY + 8} rx="32" ry="8" fill="none" stroke="#fff8e3" strokeWidth="2" opacity="0.7" />
                    <FriendlySailor
                      x={buoyX}
                      y={buoyY - 12}
                      inBuoy
                      capRibbon={activeSailorIndex === 0 ? '#ffc54f' : '#38c4aa'}
                      hairColor={activeSailorIndex === 0 ? '#1e3547' : '#3b2c25'}
                      scale={0.96}
                    />
                  </>
                )}
                <LifebuoyGraphic x={buoyX} y={buoyY} scale={1.06} />
              </g>
            )}

            {/* Front sparkling waves */}
            <path
              d={`M 0 278 Q 80 ${270 - wave * 3.5} 160 278 T 320 278 T 480 278 T 640 278 L 640 360 L 0 360 Z`}
              fill="#10445e"
              opacity="0.52"
            />
            <path
              d={`M 0 318 Q 95 ${310 + wave * 3} 190 318 T 380 318 T 570 318 T 640 318`}
              fill="none"
              stroke="#7fd8da"
              strokeWidth="2.2"
              opacity="0.35"
            />

            {/* Interactive target: AIM (tap raft/ring to throw lifebuoy) */}
            {stage === 'aim' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="뗏목 옆으로 구명튜브 던지기"
                data-shore-action="scene-throw"
                onClick={handleThrow}
                onKeyDown={onSvgButtonKeyDown(handleThrow)}
              >
                <circle cx={buoyLandingX} cy={buoyLandingY - 6} r="58" fill="transparent" />
                <ellipse
                  cx={buoyLandingX}
                  cy={buoyLandingY}
                  rx="36"
                  ry="14"
                  fill="rgba(255, 197, 79, 0.24)"
                  stroke="#ffc54f"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  className="shore-pulse"
                />
                <circle cx={buoyLandingX} cy={buoyLandingY} r="48" className="shore-focus-ring" />
                <rect x="358" y="138" width="144" height="28" rx="14" fill="#ffc54f" stroke="#0b2536" strokeWidth="1.8" />
                <text x="430" y="157" textAnchor="middle" fill="#2f1a04" fontSize="13" fontWeight="900">
                  구명튜브 던지기
                </text>
              </g>
            )}

            {/* Interactive target: PULLING (tap lifebuoy/rope to pull aboard) */}
            {stage === 'pulling' && (
              <g
                className="shore-hit"
                role="button"
                tabIndex={0}
                aria-label="구명튜브 줄 당겨 올리기"
                data-shore-action="scene-pull"
                onClick={handlePull}
                onKeyDown={onSvgButtonKeyDown(handlePull)}
              >
                <circle cx={buoyX} cy={buoyY - 6} r="58" fill="transparent" />
                <circle cx={buoyX} cy={buoyY - 4} r="46" className="shore-focus-ring" />
                <rect
                  x={Math.max(198, Math.min(462, buoyX - 70))}
                  y={144}
                  width="140"
                  height="28"
                  rx="14"
                  fill="#ffc54f"
                  stroke="#0b2536"
                  strokeWidth="1.8"
                />
                <text
                  x={Math.max(268, Math.min(532, buoyX))}
                  y={163}
                  textAnchor="middle"
                  fill="#2f1a04"
                  fontSize="13"
                  fontWeight="900"
                >
                  줄 당겨 올리기 ({pullStep}/2)
                </text>
              </g>
            )}

            {/* Celebration stars on deck when rescued */}
            {stage === 'rescued' && (
              <g>
                <NauticalStar x={118} y={108} r={10} fill="#ffc54f" className="shore-twinkle" />
                <NauticalStar x={158} y={114} r={9} fill="#fff8cc" className="shore-twinkle" />
                <NauticalStar x={196} y={136} r={8} fill="#ffc54f" className="shore-twinkle" />
              </g>
            )}
          </svg>
        </div>
      </div>

      <div className="shore-panel">
        <div
          className={`shore-story${stage === 'rescued' ? ' shore-story--done' : ''}`}
          aria-live="polite"
        >
          <div className="shore-status-row">
            <span
              className={`shore-badge${stage === 'rescued' ? ' shore-badge--done' : ''}`}
            >
              {statusBadge}
            </span>
            <div className="shore-dots" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`shore-dot${
                    i < stepIndex
                      ? ' shore-dot--done'
                      : i === stepIndex && stage !== 'rescued'
                        ? ' shore-dot--active'
                        : stage === 'rescued'
                          ? ' shore-dot--done'
                          : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <p className="shore-text">{storyText}</p>
          <p className="shore-subtext">{storySubtext}</p>
        </div>

        <div className="shore-actions">
          {stage === 'aim' && (
            <button
              type="button"
              className="shore-btn-primary"
              data-shore-action="throw"
              onClick={handleThrow}
            >
              구명튜브 던지기
            </button>
          )}
          {stage === 'throwing' && (
            <button
              type="button"
              className="shore-btn-waiting"
              disabled
              data-shore-action="throwing"
            >
              구명튜브가 날아가는 중...
            </button>
          )}
          {(stage === 'pulling' || stage === 'boarding') && (
            <button
              type="button"
              className="shore-btn-teal"
              data-shore-action="pull"
              disabled={stage === 'boarding'}
              onClick={handlePull}
            >
              {stage === 'boarding'
                ? '안전하게 승선하는 중...'
                : `줄 당겨 올리기 (${pullStep}/2)`}
            </button>
          )}
          {stage === 'rescued' && (
            <div className="shore-actions-row">
              <button
                type="button"
                className="shore-btn-primary"
                data-shore-action="replay"
                onClick={onReplay}
              >
                {META.rescue.replayLabel}
              </button>
              <button
                type="button"
                className="shore-btn-secondary"
                data-shore-action="done-close"
                onClick={onClose}
              >
                배로 돌아가기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   Main Standalone Modal Component (Portal, Focus Containment, Event Shield)
============================================================================ */

export function ShoreActivity({
  kind,
  place,
  reduceFx,
  variant,
  onClose,
  onComplete,
}: ShoreActivityProps) {
  const [playId, setPlayId] = useState(0)
  const [portalHost] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null
    const el = document.createElement('div')
    el.setAttribute('data-shore-portal', 'true')
    return el
  })
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  const onCompleteRef = useRef(onComplete)
  const completedKeyRef = useRef<string | null>(null)

  onCloseRef.current = onClose
  onCompleteRef.current = onComplete

  const reducedMotion = useReducedMotion() || reduceFx
  const meta = META[kind]
  const playKey = `${kind}:${playId}`

  // Mount dedicated portal container under document.body so global .rsq/.free rules
  // never match and events stopped at the backdrop never bubble up to window/game.
  useLayoutEffect(() => {
    if (!portalHost) return
    document.body.appendChild(portalHost)
    return () => {
      portalHost.remove()
    }
  }, [portalHost])

  // Reset completion guard cleanly if kind prop changes or player replays
  useEffect(() => {
    completedKeyRef.current = null
  }, [kind, playId])

  const handleSuccess = useCallback(() => {
    if (completedKeyRef.current === playKey) return
    completedKeyRef.current = playKey
    onCompleteRef.current()
  }, [playKey])

  const handleReplay = useCallback(() => {
    setPlayId((n) => n + 1)
  }, [])

  // Focus containment, initial focus, restore focus, Escape & Tab trap
  useEffect(() => {
    const prevFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

    dialogRef.current?.focus({ preventScroll: true })

    const onDocKeyDown = (e: KeyboardEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return

      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
        return
      }

      if (e.key === 'Tab') {
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.getClientRects().length > 0)

        if (focusables.length === 0) {
          e.preventDefault()
          dialog.focus({ preventScroll: true })
          return
        }

        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement as HTMLElement | null

        if (!active || !dialog.contains(active)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus({ preventScroll: true })
          return
        }

        if (e.shiftKey && (active === first || active === dialog)) {
          e.preventDefault()
          last.focus({ preventScroll: true })
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus({ preventScroll: true })
        }
        e.stopPropagation()
        return
      }

      // Keep focus inside the modal; events targeting elements inside dialog are
      // allowed down to their controls and then shielded on the backdrop bubble phase.
      if (!dialog.contains(e.target as Node | null)) {
        e.preventDefault()
        e.stopPropagation()
        dialog.focus({ preventScroll: true })
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return
      if (e.target instanceof Node && !dialog.contains(e.target)) {
        dialog.focus({ preventScroll: true })
      }
    }

    document.addEventListener('keydown', onDocKeyDown, true)
    document.addEventListener('focusin', onFocusIn, true)

    return () => {
      document.removeEventListener('keydown', onDocKeyDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  // Stop both React tree propagation (to FreeSailUI) and native DOM bubbling
  // (from portalHost up to document/window where game shortcuts/canvas listen).
  const shieldEvent = useCallback((e: SyntheticEvent) => {
    e.stopPropagation()
    e.nativeEvent.stopPropagation()
  }, [])

  const modal = (
    <div
      className="shore-backdrop"
      data-calm={reducedMotion || undefined}
      onPointerDown={shieldEvent}
      onPointerMove={shieldEvent}
      onPointerUp={shieldEvent}
      onMouseDown={shieldEvent}
      onMouseUp={shieldEvent}
      onClick={shieldEvent}
      onTouchStart={shieldEvent}
      onTouchMove={shieldEvent}
      onTouchEnd={shieldEvent}
      onWheel={shieldEvent}
      onContextMenu={shieldEvent}
      onKeyDown={shieldEvent}
      onKeyUp={shieldEvent}
    >
      <div
        ref={dialogRef}
        className="shore-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-shore-kind={kind}
      >
        <div className="shore-head">
          <div className="shore-head-info">
            <div className="shore-emblem" aria-hidden="true">
              <IconKindEmblem kind={kind} />
            </div>
            <div className="shore-titles">
              <span className="shore-place">{place || '잔잔한 앞바다'}</span>
              <h2 id={titleId} className="shore-title">
                {meta.title}
              </h2>
            </div>
          </div>

          <div className="shore-head-actions">
            <button
              type="button"
              className="shore-head-btn"
              data-shore-action="restart"
              aria-label="처음부터 다시 하기"
              title="처음부터 다시 하기"
              onClick={handleReplay}
            >
              <IconReplay />
              <span className="shore-head-btn-label">처음부터</span>
            </button>
            <button
              type="button"
              className="shore-close-btn"
              data-shore-action="close"
              aria-label="활동 닫기"
              title="닫기"
              onClick={onClose}
            >
              <IconClose />
            </button>
          </div>
        </div>

        {kind === 'fish' && (
          <FishGame
            key={playKey}
            round={playId + variant}
            reducedMotion={reducedMotion}
            onSuccess={handleSuccess}
            onReplay={handleReplay}
            onClose={onClose}
          />
        )}
        {kind === 'treasure' && (
          <TreasureGame
            key={playKey}
            round={playId + variant}
            reducedMotion={reducedMotion}
            onSuccess={handleSuccess}
            onReplay={handleReplay}
            onClose={onClose}
          />
        )}
        {kind === 'rescue' && (
          <RescueGame
            key={playKey}
            reducedMotion={reducedMotion}
            onSuccess={handleSuccess}
            onReplay={handleReplay}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  )

  if (!portalHost) return modal
  return createPortal(modal, portalHost)
}
