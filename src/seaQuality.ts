export type QualityTier = 0 | 1 | 2

export type SeaQualitySample = {
  now: number
  simTime: number
  inspect: boolean
  currentRatio: number
  hidden?: boolean
  canScaleRatio?: boolean
}

export type SeaQualityDecision = {
  tier: QualityTier
  pixelRatio: number
  reflectionInterval: 1 | 2 | 3
}

const TIER1_RATIO_CAP = 1.25
const TIER2_RATIO_CAP = 1.0
const SLOW_FRAME_MS = 38
const FAST_FRAME_MS = 24
const MIN_FRAME_MS = 1
const MAX_FRAME_MS = 180
const MAX_SUSTAINED_FRAME_MS = 750
const OVERRUN_STREAK_MIN = 3
const DOWNGRADE_HOLD_MS = 1400
const DOWNGRADE_MIN_FRAMES = 18
const UPGRADE_HOLD_MS = 8000
const UPGRADE_MIN_FRAMES = 240
const DOWNGRADE_COOLDOWN_MS = 2200
const UPGRADE_COOLDOWN_MS = 4500
const THRASH_WINDOW_MS = 16000
const RECOVER_RESET_MS = 30000
const WARMUP_FRAMES = 3

export function isAdaptiveRatioDevice(): boolean {
  if (typeof window === 'undefined') return false
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  if (coarse) return true
  const touchPoints =
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0
  const w = window.innerWidth || 0
  const h = window.innerHeight || 0
  const shortSide = Math.min(w, h)
  if (touchPoints > 0 && shortSide > 0 && shortSide <= 1024) return true
  if (w > 0 && w < 1100 && (window.devicePixelRatio || 1) > 1.05) return true
  return false
}

function targetRatioFor(
  base: number,
  tier: QualityTier,
  allowScale: boolean,
): number {
  if (!allowScale || tier === 0) return base
  const cap = tier === 1 ? TIER1_RATIO_CAP : TIER2_RATIO_CAP
  return Math.min(base, cap)
}

function reflectionIntervalFor(tier: QualityTier): 1 | 2 | 3 {
  return tier === 0 ? 1 : tier === 1 ? 2 : 3
}

export function createSeaQuality() {
  let tier: QualityTier = 0
  let baseRatio: number | null = null
  let appliedRatio: number | null = null
  let lastNow: number | null = null
  let lastSimTime: number | null = null
  let pausedMs = 0
  let warmup = WARMUP_FRAMES
  let overrunStreak = 0
  let emaMs = 16.7
  let slowMs = 0
  let slowFrames = 0
  let fastMs = 0
  let fastFrames = 0
  let downgradeCooldownUntil = -Infinity
  let upgradeCooldownUntil = -Infinity
  let lastUpgradeAt = -Infinity
  let recoverMult = 1

  function clearEvidence() {
    slowMs = 0
    slowFrames = 0
    fastMs = 0
    fastFrames = 0
    overrunStreak = 0
  }

  function result(allowScale: boolean): SeaQualityDecision {
    const pixelRatio = targetRatioFor(baseRatio ?? 1, tier, allowScale)
    appliedRatio = pixelRatio
    return {
      tier,
      pixelRatio,
      reflectionInterval: reflectionIntervalFor(tier),
    }
  }

  function update(sample: SeaQualitySample): SeaQualityDecision {
    const { now, simTime, inspect } = sample
    const safeRatio =
      Number.isFinite(sample.currentRatio) && sample.currentRatio > 0
        ? sample.currentRatio
        : 1
    const hidden =
      sample.hidden ?? (typeof document !== 'undefined' && document.hidden)
    const allowScale = sample.canScaleRatio ?? isAdaptiveRatioDevice()

    if (
      baseRatio === null ||
      appliedRatio === null ||
      Math.abs(safeRatio - appliedRatio) > 1e-4
    ) {
      baseRatio = safeRatio
    }

    if (inspect) {
      tier = 0
      lastNow = null
      lastSimTime = null
      lastUpgradeAt = -Infinity
      pausedMs = 0
      warmup = WARMUP_FRAMES
      clearEvidence()
      appliedRatio = baseRatio
      return {
        tier: 0,
        pixelRatio: baseRatio,
        reflectionInterval: 1,
      }
    }

    if (hidden) {
      lastNow = null
      lastSimTime = null
      pausedMs = 0
      warmup = WARMUP_FRAMES
      clearEvidence()
      return result(allowScale)
    }

    if (lastNow === null || lastSimTime === null) {
      lastNow = now
      lastSimTime = simTime
      warmup = WARMUP_FRAMES
      overrunStreak = 0
      return result(allowScale)
    }

    const dtMs = now - lastNow
    const simDelta = simTime - lastSimTime
    lastNow = now
    lastSimTime = simTime

    if (dtMs < MIN_FRAME_MS || dtMs > MAX_SUSTAINED_FRAME_MS) {
      pausedMs = 0
      warmup = WARMUP_FRAMES
      clearEvidence()
      return result(allowScale)
    }

    if (simDelta <= 1e-6 || simDelta > 1.0) {
      overrunStreak = 0
      pausedMs += dtMs
      if (pausedMs >= 250 || simDelta < -1e-6 || simDelta > 1.0) {
        warmup = Math.max(warmup, 2)
        clearEvidence()
      }
      return result(allowScale)
    }
    pausedMs = 0

    let sampleDtMs = dtMs
    if (dtMs > MAX_FRAME_MS) {
      overrunStreak += 1
      if (overrunStreak < OVERRUN_STREAK_MIN) {
        fastMs = 0
        fastFrames = 0
        return result(allowScale)
      }
      sampleDtMs = MAX_FRAME_MS
    } else {
      overrunStreak = 0
    }

    if (warmup > 0) {
      warmup -= 1
      if (warmup === 0) {
        emaMs = Math.max(12, Math.min(45, sampleDtMs))
      }
      return result(allowScale)
    }

    emaMs = emaMs * 0.85 + sampleDtMs * 0.15

    if (
      tier === 0 &&
      recoverMult > 1 &&
      now - lastUpgradeAt >= RECOVER_RESET_MS
    ) {
      recoverMult = 1
    }

    if (emaMs >= SLOW_FRAME_MS) {
      fastMs = 0
      fastFrames = 0
      if (tier < 2 && now >= downgradeCooldownUntil) {
        slowMs += sampleDtMs
        slowFrames += 1
        if (slowMs >= DOWNGRADE_HOLD_MS && slowFrames >= DOWNGRADE_MIN_FRAMES) {
          tier = (tier + 1) as QualityTier
          if (now - lastUpgradeAt < THRASH_WINDOW_MS) {
            recoverMult = Math.min(3, recoverMult + 1)
          }
          clearEvidence()
          warmup = 2
          downgradeCooldownUntil = now + DOWNGRADE_COOLDOWN_MS
          upgradeCooldownUntil = now + UPGRADE_COOLDOWN_MS
        }
      }
    } else {
      slowMs = Math.max(0, slowMs - sampleDtMs * 2)
      slowFrames = Math.max(0, slowFrames - 1)
      if (tier > 0 && emaMs <= FAST_FRAME_MS && sampleDtMs < SLOW_FRAME_MS) {
        if (now >= upgradeCooldownUntil) {
          fastMs += sampleDtMs
          fastFrames += 1
          if (
            fastMs >= UPGRADE_HOLD_MS * recoverMult &&
            fastFrames >= UPGRADE_MIN_FRAMES * recoverMult
          ) {
            tier = (tier - 1) as QualityTier
            lastUpgradeAt = now
            clearEvidence()
            warmup = 2
            downgradeCooldownUntil = now + DOWNGRADE_COOLDOWN_MS
            upgradeCooldownUntil = now + UPGRADE_COOLDOWN_MS
          }
        }
      } else {
        fastMs = Math.max(0, fastMs - sampleDtMs * 2)
        fastFrames = Math.max(0, fastFrames - 2)
      }
    }

    return result(allowScale)
  }

  return { update }
}
