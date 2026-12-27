// Zero-dependency procedural Web Audio synthesizer for naval gunfire and cues.
export type AudioController = {
  unlock: () => void
  muted: () => boolean
  toggleMute: () => boolean
  salvo: (barrels: number, distance: number, isEnemy: boolean) => void
  splash: (distance: number) => void
  hit: (glance: boolean, isPlayerHurt: boolean, distance: number) => void
  warning: () => void
  outcome: (result: 'win' | 'lose' | 'draw') => void
}

const atten = (distance: number) =>
  Math.max(0.18, Math.min(1, 1 / (1 + Math.max(0, distance) / 110)))

export function createAudio(): AudioController {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let noise: AudioBuffer | null = null
  let isMuted = false

  function ensure(): AudioContext | null {
    if (isMuted) return null
    if (!ctx) return null
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    return ctx.state === 'running' ? ctx : null
  }

  function unlock() {
    try {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AC) return
      if (!ctx) {
        ctx = new AC()
        const comp = ctx.createDynamicsCompressor()
        comp.threshold.value = -14
        comp.knee.value = 18
        comp.ratio.value = 6
        comp.attack.value = 0.005
        comp.release.value = 0.18
        master = ctx.createGain()
        master.gain.value = isMuted ? 0 : 0.42
        master.connect(comp)
        comp.connect(ctx.destination)

        const len = Math.floor(ctx.sampleRate * 2)
        noise = ctx.createBuffer(1, len, ctx.sampleRate)
        const data = noise.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
    } catch {
      ctx = null
    }
  }

  function toggleMute() {
    isMuted = !isMuted
    if (master && ctx) {
      master.gain.setTargetAtTime(isMuted ? 0 : 0.42, ctx.currentTime, 0.02)
    }
    return isMuted
  }

  function tone(
    c: AudioContext,
    start: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    type: OscillatorType = 'sine',
  ) {
    if (!master) return
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, start)
    if (freqEnd !== freqStart)
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(18, freqEnd),
        start + duration,
      )
    g.gain.setValueAtTime(0.0001, start)
    g.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, duration * 0.25))
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(start)
    osc.stop(start + duration + 0.03)
  }

  function burst(
    c: AudioContext,
    start: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    filterType: BiquadFilterType = 'lowpass',
    q = 0.8,
  ) {
    if (!master || !noise) return
    const src = c.createBufferSource()
    src.buffer = noise
    const filt = c.createBiquadFilter()
    filt.type = filterType
    filt.Q.value = q
    filt.frequency.setValueAtTime(freqStart, start)
    if (freqEnd !== freqStart)
      filt.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        start + duration,
      )
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, start)
    g.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.02, duration * 0.15))
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    src.connect(filt)
    filt.connect(g)
    g.connect(master)
    src.start(start, Math.random() * 0.6, duration + 0.04)
  }

  function salvo(barrels: number, distance: number, isEnemy: boolean) {
    const c = ensure()
    if (!c) return
    const a = atten(distance) * (isEnemy ? 0.72 : 1)
    const n = Math.max(1, Math.min(4, barrels))
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.042
      tone(c, t, 0.34, isEnemy ? 84 : 95, 26, 0.52 * a, 'sine')
      burst(
        c,
        t,
        0.72,
        isEnemy ? 460 : 680,
        115,
        0.65 * a,
        'lowpass',
        0.7,
      )
      burst(c, t + 0.02, 0.18, 1250, 320, 0.22 * a, 'bandpass', 0.9)
    }
  }

  function splash(distance: number) {
    const c = ensure()
    if (!c) return
    const a = atten(distance)
    const t = c.currentTime
    tone(c, t, 0.22, 108, 42, 0.22 * a, 'sine')
    burst(c, t, 0.58, 920, 260, 0.44 * a, 'bandpass', 0.65)
    burst(c, t + 0.08, 0.62, 540, 180, 0.22 * a, 'lowpass', 0.5)
  }

  function hit(glance: boolean, isPlayerHurt: boolean, distance: number) {
    const c = ensure()
    if (!c) return
    const a = (isPlayerHurt ? 0.95 : atten(distance))
    const t = c.currentTime
    if (glance) {
      tone(c, t, 0.28, 780, 420, 0.26 * a, 'triangle')
      tone(c, t + 0.012, 0.16, 1240, 620, 0.12 * a, 'sine')
      burst(c, t, 0.24, 1500, 420, 0.28 * a, 'bandpass', 2.1)
    } else {
      tone(c, t, 0.42, isPlayerHurt ? 105 : 125, 28, 0.62 * a, 'sine')
      burst(c, t, 0.65, 860, 120, 0.68 * a, 'lowpass', 0.85)
      burst(c, t, 0.22, 1600, 380, 0.3 * a, 'bandpass', 1.1)
    }
  }

  function warning() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.14, 520, 520, 0.14, 'sine')
    tone(c, t + 0.11, 0.16, 660, 660, 0.16, 'sine')
  }

  function outcome(result: 'win' | 'lose' | 'draw') {
    const c = ensure()
    if (!c) return
    const t = c.currentTime + 0.08
    if (result === 'win') {
      tone(c, t, 0.28, 523.25, 523.25, 0.2, 'triangle')
      tone(c, t + 0.16, 0.3, 659.25, 659.25, 0.2, 'triangle')
      tone(c, t + 0.32, 0.55, 783.99, 783.99, 0.22, 'triangle')
    } else {
      tone(c, t, 0.34, 196, 185, 0.2, 'triangle')
      tone(c, t + 0.26, 0.52, 146.83, 130.81, 0.2, 'triangle')
    }
  }

  return {
    unlock,
    muted: () => isMuted,
    toggleMute,
    salvo,
    splash,
    hit,
    warning,
    outcome,
  }
}
