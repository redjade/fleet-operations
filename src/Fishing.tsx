import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, HelpCircle, RotateCcw, X } from 'lucide-react'
import {
  recordFish,
  rollFish,
  type FishCatch,
  type FishZone,
} from './fishBook'
import { FishAtlas } from './FishAtlas'
import { createFishingScene, type FishFrame } from './fishingScene'
import type { Weather } from './sea'
import './fishing.css'

export const PRODUCT_VERSION = 'v0.7.7.1'

export interface FishingProps {
  zone: FishZone
  place: string
  weather: Weather
  dusk: boolean
  reduceFx: boolean
  onComplete: () => void
  onClose: () => void
}

type FishPhase = FishFrame['phase']
type TensionBand = 'safe' | 'taut' | 'high'
type RecordStats = ReturnType<typeof recordFish>

interface SimState {
  phase: FishPhase
  elapsed: number
  progress: number
  tension: number
  catch: FishCatch | null
  waitDuration: number
  stamina: number
  surgeClock: number
  surging: boolean
  tapBoost: number
}

interface HudSnapshot {
  phase: FishPhase
  progressPct: number
  tensionPct: number
  tensionBand: TensionBand
  surging: boolean
  holding: boolean
  notice: string | null
  landedCatch: FishCatch | null
  stats: RecordStats | null
}

const CAST_DURATION = 1.25
const WAIT_MIN = 1.65
const WAIT_MAX = 3.15
const BITE_WINDOW = 8.0

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function formatCm(cm: number) {
  if (!Number.isFinite(cm)) return '0'
  const rounded = Math.round(cm * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function fishHeft(c: FishCatch | null): number {
  if (!c) return 0.35
  const sizeNorm = clamp((c.cm - 18) / 145, 0, 1)
  const span = Math.max(1, c.species.maxCm - c.species.minCm)
  const withinSpec = clamp((c.cm - c.species.minCm) / span, 0, 1)
  return clamp(sizeNorm * 0.72 + withinSpec * 0.28, 0.08, 1)
}

function tensionBandOf(tension: number): TensionBand {
  if (tension >= 0.84) return 'high'
  if (tension >= 0.56) return 'taut'
  return 'safe'
}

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

function createInitialSim(): SimState {
  return {
    phase: 'ready',
    elapsed: 0,
    progress: 0,
    tension: 0,
    catch: null,
    waitDuration: 2.2,
    stamina: 1,
    surgeClock: 1.8,
    surging: false,
    tapBoost: 0,
  }
}

function createInitialHud(notice: string | null = null): HudSnapshot {
  return {
    phase: 'ready',
    progressPct: 0,
    tensionPct: 0,
    tensionBand: 'safe',
    surging: false,
    holding: false,
    notice,
    landedCatch: null,
    stats: null,
  }
}

export function Fishing({
  zone,
  place,
  weather,
  dusk,
  reduceFx,
  onComplete,
  onClose,
}: FishingProps) {
  const [portalHost] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null
    const el = document.createElement('div')
    el.setAttribute('data-fishing-portal', 'true')
    return el
  })

  const [atlasOpen, setAtlasOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [sceneFailed, setSceneFailed] = useState(false)
  const [sceneAttempt, setSceneAttempt] = useState(0)
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud())

  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mainBtnRef = useRef<HTMLButtonElement | null>(null)
  const progressFillRef = useRef<HTMLSpanElement | null>(null)
  const tensionFillRef = useRef<HTMLSpanElement | null>(null)

  const sceneRef = useRef<ReturnType<typeof createFishingScene> | null>(null)
  const simRef = useRef<SimState>(createInitialSim())
  const recordedRef = useRef(false)
  const pointerHoldRef = useRef(false)
  const keyHoldRef = useRef(false)
  const noticeRef = useRef<string | null>(null)
  const lastHudSyncRef = useRef(0)

  const atlasOpenRef = useRef(atlasOpen)
  const helpOpenRef = useRef(helpOpen)
  const onCloseRef = useRef(onClose)
  const onCompleteRef = useRef(onComplete)

  atlasOpenRef.current = atlasOpen
  helpOpenRef.current = helpOpen
  onCloseRef.current = onClose
  onCompleteRef.current = onComplete

  const effectiveReduceFx = reduceFx || useReducedMotion()
  const paused = atlasOpen || helpOpen

  const syncMetersDom = useCallback((progress: number, tension: number) => {
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${clamp(progress, 0, 1).toFixed(4)})`
    }
    if (tensionFillRef.current) {
      tensionFillRef.current.style.transform = `scaleX(${clamp(tension, 0, 1).toFixed(4)})`
    }
  }, [])

  const syncHudFromSim = useCallback(
    (statsOverride?: RecordStats | null) => {
      const s = simRef.current
      const holding = pointerHoldRef.current || keyHoldRef.current
      setHud((prev) => ({
        phase: s.phase,
        progressPct: Math.round(clamp(s.progress, 0, 1) * 100),
        tensionPct: Math.round(clamp(s.tension, 0, 1) * 100),
        tensionBand: tensionBandOf(s.tension),
        surging: s.surging,
        holding,
        notice: noticeRef.current,
        // Never reveal catch in HUD before landed.
        landedCatch: s.phase === 'landed' ? s.catch : null,
        stats:
          statsOverride !== undefined
            ? statsOverride
            : s.phase === 'landed'
              ? prev.stats
              : null,
      }))
    },
    [],
  )

  const releaseAllHolds = useCallback(() => {
    const wasHolding = pointerHoldRef.current || keyHoldRef.current
    pointerHoldRef.current = false
    keyHoldRef.current = false
    if (wasHolding && simRef.current.phase === 'reel') {
      syncHudFromSim()
    }
  }, [syncHudFromSim])

  const resetToReady = useCallback(
    (notice: string | null = null) => {
      pointerHoldRef.current = false
      keyHoldRef.current = false
      recordedRef.current = false
      noticeRef.current = notice
      simRef.current = createInitialSim()
      syncMetersDom(0, 0)
      setHud(createInitialHud(notice))
    },
    [syncMetersDom],
  )

  const landCurrentFish = useCallback(() => {
    const s = simRef.current
    if (s.phase === 'landed') return
    s.phase = 'landed'
    s.elapsed = 0
    s.progress = 1
    s.tension = 0
    s.surging = false
    s.tapBoost = 0
    pointerHoldRef.current = false
    keyHoldRef.current = false
    noticeRef.current = null
    syncMetersDom(1, 0)

    let stats: RecordStats | null = null
    if (!recordedRef.current && s.catch) {
      recordedRef.current = true
      stats = recordFish(s.catch)
      onCompleteRef.current()
    }
    syncHudFromSim(stats)
  }, [syncHudFromSim, syncMetersDom])

  const startCast = useCallback(() => {
    const s = simRef.current
    if (s.phase !== 'ready') return
    const nextCatch = rollFish(zone)
    recordedRef.current = false
    noticeRef.current = null
    pointerHoldRef.current = false
    keyHoldRef.current = false
    s.phase = 'cast'
    s.elapsed = 0
    s.progress = 0
    s.tension = 0
    s.catch = nextCatch
    s.waitDuration = randomRange(WAIT_MIN, WAIT_MAX)
    s.stamina = 1
    s.surging = false
    s.surgeClock = 1.8
    s.tapBoost = 0
    syncMetersDom(0, 0)
    syncHudFromSim(null)
  }, [zone, syncHudFromSim, syncMetersDom])

  const hookFish = useCallback(
    (engageHold: boolean, fromKey: boolean) => {
      const s = simRef.current
      if (s.phase !== 'bite') return
      const heft = fishHeft(s.catch)
      noticeRef.current = null
      s.phase = 'reel'
      s.elapsed = 0
      s.progress = 0.08
      s.tension = 0.22
      s.stamina = 1
      s.surging = false
      s.surgeClock = 1.35 + (1 - heft) * 1.15
      s.tapBoost = 0.2
      if (engageHold) {
        if (fromKey) keyHoldRef.current = true
        else pointerHoldRef.current = true
      }
      syncMetersDom(s.progress, s.tension)
      syncHudFromSim()
    },
    [syncHudFromSim, syncMetersDom],
  )

  const pulseReel = useCallback(
    (engageHold: boolean, fromKey: boolean) => {
      const s = simRef.current
      if (s.phase !== 'reel') return
      const heft = fishHeft(s.catch)
      if (engageHold) {
        if (fromKey) keyHoldRef.current = true
        else pointerHoldRef.current = true
      }
      // Forgiving tap boost so both tapping and holding land the fish smoothly.
      if (s.tension < 0.88) {
        const tapGain = 0.042 + (1 - heft) * 0.036
        s.progress = Math.min(1, s.progress + tapGain)
        s.tension = Math.min(0.95, s.tension + 0.055 + heft * 0.035)
      }
      s.tapBoost = Math.max(s.tapBoost, 0.22)
      syncMetersDom(s.progress, s.tension)
      if (s.progress >= 1) {
        landCurrentFish()
        return
      }
      syncHudFromSim()
    },
    [landCurrentFish, syncHudFromSim, syncMetersDom],
  )

  const triggerMainPress = useCallback(
    (engageHold: boolean, fromKey: boolean) => {
      if (atlasOpenRef.current || helpOpenRef.current) return
      const s = simRef.current
      if (s.phase === 'ready') {
        startCast()
        return
      }
      if (s.phase === 'wait') {
        noticeRef.current = '아직 입질이 없어요. 찌가 가라앉을 때까지 기다려요.'
        syncHudFromSim()
        return
      }
      if (s.phase === 'bite') {
        hookFish(engageHold, fromKey)
        return
      }
      if (s.phase === 'reel') {
        pulseReel(engageHold, fromKey)
      }
    },
    [hookFish, pulseReel, startCast, syncHudFromSim],
  )

  // Reset cleanly if zone changes while open.
  const prevZoneRef = useRef(zone)
  useEffect(() => {
    if (prevZoneRef.current !== zone) {
      prevZoneRef.current = zone
      resetToReady()
    }
  }, [zone, resetToReady])

  // Restore focus to fishing dialog after closing Atlas.
  const wasAtlasOpenRef = useRef(false)
  useEffect(() => {
    if (wasAtlasOpenRef.current && !atlasOpen) {
      dialogRef.current?.focus({ preventScroll: true })
    }
    wasAtlasOpenRef.current = atlasOpen
  }, [atlasOpen])

  // Mount dedicated portal container under document.body.
  useLayoutEffect(() => {
    if (!portalHost) return
    document.body.appendChild(portalHost)
    return () => {
      portalHost.remove()
    }
  }, [portalHost])

  // Release holds whenever paused (atlas/help) or window loses focus.
  useEffect(() => {
    if (paused) releaseAllHolds()
  }, [paused, releaseAllHolds])

  useEffect(() => {
    const onBlur = () => releaseAllHolds()
    const onPointerEnd = () => {
      if (pointerHoldRef.current) {
        pointerHoldRef.current = false
        if (simRef.current.phase === 'reel') syncHudFromSim()
      }
    }
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [releaseAllHolds, syncHudFromSim])

  // Initialize and dispose the 3D fishing scene with WebGL failure protection.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || sceneFailed) return

    let disposed = false
    let scene: ReturnType<typeof createFishingScene> | null = null

    const onContextLost = (e: Event) => {
      e.preventDefault()
      if (disposed) return
      if (sceneRef.current) {
        try {
          sceneRef.current.dispose()
        } catch {
          // Ignore dispose failure after context loss.
        }
        sceneRef.current = null
      }
      setSceneFailed(true)
    }

    canvas.addEventListener('webglcontextlost', onContextLost, false)

    try {
      scene = createFishingScene(canvas, {
        zone,
        weather,
        dusk,
        reduceFx: effectiveReduceFx,
      })
      sceneRef.current = scene
      const s = simRef.current
      scene.draw(
        {
          phase: s.phase,
          elapsed: s.elapsed,
          progress: s.progress,
          tension: s.tension,
          catch: s.catch,
        },
        0,
      )
    } catch {
      sceneRef.current = null
      if (scene) {
        try {
          scene.dispose()
        } catch {
          // Ignore secondary cleanup error.
        }
      }
      setSceneFailed(true)
    }

    return () => {
      disposed = true
      canvas.removeEventListener('webglcontextlost', onContextLost, false)
      const active = sceneRef.current
      sceneRef.current = null
      if (active) {
        try {
          active.dispose()
        } catch {
          // Ignore cleanup error on unmount.
        }
      }
    }
  }, [zone, weather, dusk, effectiveReduceFx, sceneFailed, sceneAttempt])

  // Main RAF simulation and draw loop. Paused cleanly while Atlas or Help is open.
  useEffect(() => {
    if (paused) return

    let raf = 0
    let lastNow = 0

    const tick = (now: number) => {
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0
      lastNow = now

      const s = simRef.current
      s.elapsed += dt

      let needsHudSync = false

      if (s.phase === 'cast' && s.elapsed >= CAST_DURATION) {
        s.phase = 'wait'
        s.elapsed = 0
        noticeRef.current = null
        needsHudSync = true
      } else if (s.phase === 'wait' && s.elapsed >= s.waitDuration) {
        s.phase = 'bite'
        s.elapsed = 0
        s.tension = 0.16
        noticeRef.current = null
        needsHudSync = true
      } else if (s.phase === 'bite' && s.elapsed >= BITE_WINDOW) {
        // Forgiving: no harsh game over; fish swims off and another approaches soon.
        s.phase = 'wait'
        s.elapsed = 0
        s.tension = 0
        s.waitDuration = randomRange(1.3, 2.2)
        noticeRef.current = '입질이 지나갔어요. 잠시 후 다시 다가올 거예요.'
        needsHudSync = true
      } else if (s.phase === 'reel') {
        const heft = fishHeft(s.catch)
        const pulling =
          pointerHoldRef.current || keyHoldRef.current || s.tapBoost > 0
        if (s.tapBoost > 0) s.tapBoost = Math.max(0, s.tapBoost - dt)

        const prevSurging = s.surging
        const prevBand = tensionBandOf(s.tension)

        // Larger fish pull in rhythmic surges that gradually soften as they tire.
        s.surgeClock -= dt
        if (s.surgeClock <= 0) {
          if (!s.surging && heft >= 0.28 && s.stamina > 0.2) {
            s.surging = true
            s.surgeClock =
              (0.95 + heft * 0.75) * (0.55 + 0.45 * s.stamina)
          } else {
            s.surging = false
            s.surgeClock =
              1.65 + (1 - heft) * 1.0 + (1 - s.stamina) * 0.8
          }
        }

        const activeSurge = s.surging && heft >= 0.28
        const tiredScale = 0.38 + 0.62 * s.stamina

        if (pulling) {
          s.stamina = Math.max(
            0.14,
            s.stamina - dt * (activeSurge ? 0.16 : 0.095),
          )
          const riseRate = activeSurge
            ? 0.34 + heft * 0.3 * tiredScale
            : 0.11 + heft * 0.13 * tiredScale
          const tensionCap = activeSurge ? 0.98 : 0.52 + heft * 0.28
          if (s.tension < tensionCap) {
            s.tension = Math.min(tensionCap, s.tension + riseRate * dt)
          } else {
            s.tension = Math.max(tensionCap, s.tension - 0.14 * dt)
          }

          if (s.tension >= 0.93) {
            // Automatic drag slip protects the line without punitive game over.
            s.progress = Math.max(0.05, s.progress - dt * 0.075)
          } else {
            const calmGain = 0.34 - heft * 0.12 + (1 - s.stamina) * 0.1
            const surgeGain =
              (0.13 - heft * 0.04) *
              (1 - Math.max(0, s.tension - 0.6) * 0.9)
            const gain = activeSurge ? surgeGain : calmGain
            s.progress = Math.min(1, s.progress + Math.max(0.03, gain) * dt)
          }
        } else {
          const relaxRate = s.tension > 0.7 ? 0.72 : 0.54
          s.tension = Math.max(0.06, s.tension - relaxRate * dt)
          if (activeSurge) {
            s.stamina = Math.max(0.14, s.stamina - dt * 0.22)
            s.progress = Math.max(
              0.05,
              s.progress - dt * (0.035 * heft * tiredScale),
            )
          }
        }

        syncMetersDom(s.progress, s.tension)

        if (s.progress >= 1) {
          landCurrentFish()
        } else if (
          s.surging !== prevSurging ||
          tensionBandOf(s.tension) !== prevBand ||
          now - lastHudSyncRef.current >= 75
        ) {
          lastHudSyncRef.current = now
          needsHudSync = true
        }
      }

      if (needsHudSync) {
        syncHudFromSim()
      }

      const activeScene = sceneRef.current
      if (activeScene) {
        try {
          activeScene.draw(
            {
              phase: s.phase,
              elapsed: s.elapsed,
              progress: s.progress,
              tension: s.tension,
              catch: s.catch,
            },
            dt,
          )
        } catch {
          try {
            activeScene.dispose()
          } catch {
            // Ignore cleanup failure after draw error.
          }
          sceneRef.current = null
          setSceneFailed(true)
        }
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [paused, landCurrentFish, syncHudFromSim, syncMetersDom])

  // Dialog focus containment, Escape priority (Atlas -> Help -> Fishing), and Space/Enter controls.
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
        if (atlasOpenRef.current) {
          setAtlasOpen(false)
          return
        }
        if (helpOpenRef.current) {
          setHelpOpen(false)
          return
        }
        onCloseRef.current()
        return
      }

      // When Atlas is open, let FishAtlas own Tab/focus (works whether inline or portaled).
      if (atlasOpenRef.current) return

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

      // When Atlas or Help is open, keep keyboard events inside the overlay without triggering fishing.
      if (atlasOpenRef.current || helpOpenRef.current) {
        if (!dialog.contains(e.target as Node | null)) {
          e.preventDefault()
          e.stopPropagation()
        }
        return
      }

      if (e.key === ' ' || e.key === 'Enter') {
        const active = document.activeElement as HTMLElement | null
        const onOtherButton =
          active instanceof HTMLButtonElement &&
          active !== mainBtnRef.current &&
          dialog.contains(active)
        if (onOtherButton) {
          // Let focused header/secondary buttons activate naturally.
          return
        }

        e.preventDefault()
        e.stopPropagation()

        if (simRef.current.phase === 'landed') {
          if (!e.repeat) {
            resetToReady('바다로 놓아주었어요. 준비되면 찌를 던져 보세요.')
          }
          return
        }

        if (e.repeat) {
          if (simRef.current.phase === 'reel') {
            keyHoldRef.current = true
          }
          return
        }

        triggerMainPress(true, true)
        return
      }

      if (!dialog.contains(e.target as Node | null)) {
        e.preventDefault()
        e.stopPropagation()
        dialog.focus({ preventScroll: true })
      }
    }

    const onDocKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        if (keyHoldRef.current) {
          keyHoldRef.current = false
          if (simRef.current.phase === 'reel') syncHudFromSim()
        }
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      if (atlasOpenRef.current) return
      const dialog = dialogRef.current
      if (!dialog) return
      if (e.target instanceof Node && !dialog.contains(e.target)) {
        dialog.focus({ preventScroll: true })
      }
    }

    document.addEventListener('keydown', onDocKeyDown, true)
    document.addEventListener('keyup', onDocKeyUp, true)
    document.addEventListener('focusin', onFocusIn, true)

    return () => {
      document.removeEventListener('keydown', onDocKeyDown, true)
      document.removeEventListener('keyup', onDocKeyUp, true)
      document.removeEventListener('focusin', onFocusIn, true)
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [resetToReady, syncHudFromSim, triggerMainPress])

  const shieldEvent = useCallback((e: SyntheticEvent) => {
    e.stopPropagation()
    e.nativeEvent.stopPropagation()
  }, [])

  // Pointer handler on the single main action button: handles cast, hook, hold-reel, and tap-reel.
  const pointerDownHandledRef = useRef(false)

  const handleMainPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    pointerDownHandledRef.current = true
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events or unsupported browsers may not allow pointer capture.
    }
    triggerMainPress(true, false)
  }

  const handleMainPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore release mismatch.
    }
    if (pointerHoldRef.current) {
      pointerHoldRef.current = false
      if (simRef.current.phase === 'reel') syncHudFromSim()
    }
  }

  const handleMainClick = () => {
    // Keyboard/programmatic .click() without a preceding pointerdown still works seamlessly.
    if (pointerDownHandledRef.current) {
      pointerDownHandledRef.current = false
      return
    }
    triggerMainPress(false, false)
  }

  const phase = hud.phase
  const isReel = phase === 'reel'
  const isBite = phase === 'bite'
  const isLanded = phase === 'landed'

  const statusLine = (() => {
    if (phase === 'ready') {
      return hud.notice ?? '바다 위로 찌를 던져 낚시를 시작해요.'
    }
    if (phase === 'cast') {
      return '찌를 바다 위로 던지는 중...'
    }
    if (phase === 'wait') {
      return hud.notice ?? '수면의 찌를 살펴보며 입질을 기다려요.'
    }
    if (phase === 'bite') {
      return '입질이 왔어요! 지금 챔질하세요.'
    }
    if (phase === 'reel') {
      if (hud.tensionBand === 'high') {
        return '줄이 팽팽해요 · 잠깐 손을 떼어 늦춰요'
      }
      if (hud.surging && hud.tensionBand === 'taut') {
        return '물고기가 세게 당겨요 · 잠깐 쉬면 지쳐요'
      }
      if (hud.surging) {
        return '물고기가 당기는 중 · 장력을 보며 감아요'
      }
      if (hud.progressPct >= 72) {
        return '거의 다 올라왔어요 · 차분히 감아 올려요'
      }
      return '길게 누르거나 여러 번 눌러 릴을 감아요'
    }
    return ''
  })()

  const mainButtonLabel = (() => {
    if (phase === 'ready') return '찌 던지기'
    if (phase === 'cast') return '던지는 중...'
    if (phase === 'wait') return '입질 기다리는 중'
    if (phase === 'bite') return '챔질하기'
    if (phase === 'reel') {
      if (hud.holding && hud.tensionBand === 'high') return '잠깐 놓기'
      if (hud.holding) return '감는 중...'
      return '릴 감기'
    }
    return '찌 던지기'
  })()

  const tensionLabel =
    hud.tensionBand === 'high'
      ? '팽팽함'
      : hud.tensionBand === 'taut'
        ? '당김'
        : '안정'

  const modal = (
    <div
      className="fish-root"
      data-phase={phase}
      data-calm={effectiveReduceFx || undefined}
      data-dusk={dusk || undefined}
      data-fallback={sceneFailed || undefined}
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
        className="fish-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-fishing-zone={zone}
      >
        <div className="fish-stage" aria-hidden="true">
          {!sceneFailed ? (
            <canvas ref={canvasRef} className="fish-canvas" />
          ) : (
            <div className="fish-fallback-backdrop">
              <div className="fish-fallback-horizon" />
              <div className="fish-fallback-sea" />
            </div>
          )}
        </div>

        <div className="fish-hud">
          <div className="fish-top">
            <div className="fish-place-card">
              <span className="fish-eyebrow">
                선상 낚시 · {PRODUCT_VERSION}
              </span>
              <h2 id={titleId} className="fish-place-name">
                {place}
              </h2>
            </div>

            <div className="fish-top-tools">
              <button
                type="button"
                className="fish-tool-btn fish-atlas-btn"
                data-fishing-action="atlas"
                aria-label="어족 도감"
                aria-expanded={atlasOpen}
                onClick={() => {
                  setHelpOpen(false)
                  setAtlasOpen(true)
                }}
              >
                <BookOpen aria-hidden="true" />
                <span>
                  <span className="fish-atlas-prefix">어족 </span>도감
                </span>
              </button>

              <button
                type="button"
                className="fish-tool-btn fish-icon-btn"
                data-fishing-action="help"
                aria-label="낚시 도움말"
                aria-expanded={helpOpen}
                title="낚시 도움말"
                onClick={() => {
                  setAtlasOpen(false)
                  setHelpOpen((prev) => !prev)
                }}
              >
                <HelpCircle aria-hidden="true" />
                <span className="fish-tool-label">안내</span>
              </button>

              <button
                type="button"
                className="fish-tool-btn fish-exit-btn"
                data-fishing-action="exit"
                aria-label="낚시 나가기"
                title="배로 돌아가기"
                onClick={onClose}
              >
                <X aria-hidden="true" />
                <span className="fish-tool-label">나가기</span>
              </button>
            </div>
          </div>

          {sceneFailed && (
            <div className="fish-fallback-banner" role="status">
              <span>
                3D 바다 화면을 불러오지 못해 간소화 화면으로 전환했어요. 낚시와
                도감은 그대로 이용할 수 있어요.
              </span>
              <button
                type="button"
                className="fish-retry-btn"
                onClick={() => {
                  setSceneFailed(false)
                  setSceneAttempt((n) => n + 1)
                }}
              >
                <RotateCcw aria-hidden="true" />
                다시 시도
              </button>
            </div>
          )}

          {helpOpen && (
            <div
              className="fish-help-card"
              role="region"
              aria-label="선상 낚시 안내"
            >
              <div className="fish-help-head">
                <div>
                  <span className="fish-help-ver">
                    함대 대작전 {PRODUCT_VERSION}
                  </span>
                  <h3>선상 낚시 안내</h3>
                </div>
                <button
                  type="button"
                  className="fish-help-close"
                  aria-label="안내 닫기"
                  onClick={() => setHelpOpen(false)}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <ol className="fish-help-list">
                <li>
                  <strong>찌 던지기</strong>: 아래 버튼이나{' '}
                  <kbd>Space</kbd>로 찌를 바다에 던집니다.
                </li>
                <li>
                  <strong>챔질</strong>: 입질이 오면 바로 눌러 물고기를
                  겁니다.
                </li>
                <li>
                  <strong>릴 감기</strong>: 길게 누르거나 여러 번 눌러
                  감아올립니다. 장력이 높아지면 잠깐 손을 떼어 줄을 늦추며
                  물고기 힘을 뺍니다.
                </li>
                <li>
                  <strong>어족 도감</strong>: 위쪽 도감 버튼으로 해역별
                  어종과 기록을 언제든 볼 수 있습니다. (<kbd>Esc</kbd>로 닫기)
                </li>
              </ol>
            </div>
          )}

          <div className="fish-bottom">
            {isLanded && hud.landedCatch ? (
              <section
                className="fish-result-card"
                aria-live="polite"
                aria-label="낚시 결과"
              >
                <div className="fish-result-main">
                  <div className="fish-result-head">
                    <h3 className="fish-species-name">
                      {hud.landedCatch.species.name}
                    </h3>
                    <span className="fish-length-badge">
                      {formatCm(hud.landedCatch.cm)} cm
                    </span>
                  </div>

                  {hud.landedCatch.species.hint && (
                    <p className="fish-species-hint">
                      {hud.landedCatch.species.hint}
                    </p>
                  )}

                  {hud.stats && (
                    <dl className="fish-stats" aria-label="누적 기록">
                      <div>
                        <dt>누적</dt>
                        <dd>{hud.stats.count}마리</dd>
                      </div>
                      <div>
                        <dt>평균</dt>
                        <dd>{formatCm(hud.stats.average)} cm</dd>
                      </div>
                      <div>
                        <dt>최대</dt>
                        <dd>{formatCm(hud.stats.best)} cm</dd>
                      </div>
                    </dl>
                  )}

                  {hud.stats && !hud.stats.saved && (
                    <p className="fish-save-warn" role="status">
                      브라우저 저장이 제한되어 이번 기록은 현재 화면에서만
                      유지돼요.
                    </p>
                  )}
                </div>

                <div className="fish-result-actions">
                  <button
                    type="button"
                    className="fish-btn-primary"
                    data-fishing-action="repeat"
                    onClick={() =>
                      resetToReady(
                        '바다로 놓아주었어요. 준비되면 찌를 던져 보세요.',
                      )
                    }
                  >
                    놓아주고 다시 낚시
                  </button>
                  <button
                    type="button"
                    className="fish-btn-secondary"
                    data-fishing-action="release-exit"
                    onClick={onClose}
                  >
                    배로 돌아가기
                  </button>
                </div>
              </section>
            ) : (
              <div
                className="fish-control-dock"
                data-bite={isBite || undefined}
                data-tension={isReel ? hud.tensionBand : undefined}
              >
                <p className="fish-status-line" role="status" aria-live="polite">
                  {statusLine}
                </p>

                {isReel && (
                  <div className="fish-meters">
                    <div className="fish-meter">
                      <div className="fish-meter-head">
                        <span>감기</span>
                        <em>{hud.progressPct}%</em>
                      </div>
                      <div
                        className="fish-meter-track"
                        role="progressbar"
                        aria-label="릴 감기 진행률"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={hud.progressPct}
                      >
                        <span
                          ref={progressFillRef}
                          className="fish-meter-fill is-progress"
                          style={{
                            transform: `scaleX(${(hud.progressPct / 100).toFixed(3)})`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="fish-meter">
                      <div className="fish-meter-head">
                        <span>줄 장력</span>
                        <em data-band={hud.tensionBand}>{tensionLabel}</em>
                      </div>
                      <div
                        className="fish-meter-track"
                        role="meter"
                        aria-label="낚싯줄 장력"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={hud.tensionPct}
                      >
                        <span
                          ref={tensionFillRef}
                          className="fish-meter-fill is-tension"
                          data-band={hud.tensionBand}
                          style={{
                            transform: `scaleX(${(hud.tensionPct / 100).toFixed(3)})`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  ref={mainBtnRef}
                  type="button"
                  className="fish-main-btn"
                  data-fishing-action="main"
                  data-phase={phase}
                  data-holding={hud.holding || undefined}
                  data-band={isReel ? hud.tensionBand : undefined}
                  disabled={phase === 'cast'}
                  onPointerDown={handleMainPointerDown}
                  onPointerUp={handleMainPointerUp}
                  onPointerCancel={handleMainPointerUp}
                  onClick={handleMainClick}
                >
                  <span>{mainButtonLabel}</span>
                  {(phase === 'ready' || isBite || isReel) && (
                    <kbd className="fish-key-hint" aria-hidden="true">
                      Space
                    </kbd>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {atlasOpen && (
          <div className="fish-atlas-layer">
            <FishAtlas zone={zone} onClose={() => setAtlasOpen(false)} />
          </div>
        )}
      </div>
    </div>
  )

  if (!portalHost) return modal
  return createPortal(modal, portalHost)
}

export default Fishing
