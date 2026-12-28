// Zero-dependency procedural Web Audio soundscape (gunfire, reverb, ambience).
export type AmbienceState = {
  speedRatio: number
  weather: 'clear' | 'fog' | 'storm' | 'typhoon'
  scoutActive: boolean
  active: boolean
}

export type AudioController = {
  unlock: () => void
  muted: () => boolean
  toggleMute: () => boolean
  getVolume: () => number
  setVolume: (v: number) => void
  salvo: (
    barrels: number,
    distance: number,
    isEnemy: boolean,
    broadside?: boolean,
  ) => void
  secondarySalvo: (distance: number) => void
  splash: (distance: number) => void
  terrainHit: (distance: number) => void
  hit: (
    glance: boolean,
    isPlayerHurt: boolean,
    distance: number,
    critical?: boolean,
  ) => void
  warning: () => void
  crash: (heavy: boolean) => void
  thunder: () => void
  repairTick: () => void
  outcome: (result: 'win' | 'lose' | 'draw') => void
  aaFlak: () => void
  airstrikeLaunch: () => void
  airstrikeAlarm: () => void
  reconPing: () => void
  rescueChime: () => void
  updateAmbience: (state: AmbienceState) => void
}

const atten = (distance: number) =>
  Math.max(0.14, Math.min(1, 1 / (1 + Math.max(0, distance) / 145)))

export function createAudio(): AudioController {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let noise: AudioBuffer | null = null
  let isMuted = false
  let volume = 0.8

  // Continuous low-CPU ambient synth nodes (created lazily on unlock).
  let engineOsc: OscillatorNode | null = null
  let engineGain: GainNode | null = null
  let surfFilter: BiquadFilterNode | null = null
  let surfGain: GainNode | null = null
  let planeGain: GainNode | null = null

  const applyMaster = () => {
    if (master && ctx) {
      master.gain.setTargetAtTime(isMuted ? 0 : volume * 0.5, ctx.currentTime, 0.03)
    }
  }

  function ensure(): AudioContext | null {
    if (isMuted || volume <= 0.001) return null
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
        comp.release.value = 0.2
        master = ctx.createGain()
        master.gain.value = isMuted ? 0 : volume * 0.5
        master.connect(comp)
        comp.connect(ctx.destination)

        const len = Math.floor(ctx.sampleRate * 2.5)
        noise = ctx.createBuffer(1, len, ctx.sampleRate)
        const data = noise.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1

        // 1. Engine rumble loop.
        engineOsc = ctx.createOscillator()
        engineOsc.type = 'sawtooth'
        engineOsc.frequency.value = 42
        const engineFilt = ctx.createBiquadFilter()
        engineFilt.type = 'lowpass'
        engineFilt.frequency.value = 115
        engineGain = ctx.createGain()
        engineGain.gain.value = 0
        engineOsc.connect(engineFilt)
        engineFilt.connect(engineGain)
        engineGain.connect(master)
        engineOsc.start()

        // 2. Ocean surf / wind loop.
        const surfSrc = ctx.createBufferSource()
        surfSrc.buffer = noise
        surfSrc.loop = true
        surfFilter = ctx.createBiquadFilter()
        surfFilter.type = 'lowpass'
        surfFilter.frequency.value = 340
        surfFilter.Q.value = 0.55
        surfGain = ctx.createGain()
        surfGain.gain.value = 0
        surfSrc.connect(surfFilter)
        surfFilter.connect(surfGain)
        surfGain.connect(master)
        surfSrc.start()

        // 3. Scout plane AM propeller hum.
        const planeCarrier = ctx.createOscillator()
        planeCarrier.type = 'triangle'
        planeCarrier.frequency.value = 108
        const planeLfo = ctx.createOscillator()
        planeLfo.frequency.value = 24
        const lfoDepth = ctx.createGain()
        lfoDepth.gain.value = 0.35
        const planeMod = ctx.createGain()
        planeMod.gain.value = 0.65
        planeGain = ctx.createGain()
        planeGain.gain.value = 0
        planeLfo.connect(lfoDepth)
        lfoDepth.connect(planeMod.gain)
        planeCarrier.connect(planeMod)
        planeMod.connect(planeGain)
        planeGain.connect(master)
        planeCarrier.start()
        planeLfo.start()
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
    applyMaster()
    return isMuted
  }

  function setVolume(v: number) {
    volume = Math.max(0, Math.min(1, v))
    if (volume > 0 && isMuted) isMuted = false
    applyMaster()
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
    g.gain.linearRampToValueAtTime(
      gainPeak,
      start + Math.min(0.015, duration * 0.25),
    )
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
    g.gain.linearRampToValueAtTime(
      gainPeak,
      start + Math.min(0.02, duration * 0.15),
    )
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    src.connect(filt)
    filt.connect(g)
    g.connect(master)
    src.start(start, Math.random() * 0.8, duration + 0.04)
  }

  function salvo(
    barrels: number,
    distance: number,
    isEnemy: boolean,
    broadside = false,
  ) {
    const c = ensure()
    if (!c) return
    const a = atten(distance) * (isEnemy ? 0.74 : 1) * (broadside ? 1.15 : 1)
    const distNorm = Math.min(1, distance / 360)
    const topFreq = (isEnemy ? 480 : 720) * (1 - 0.52 * distNorm)
    const n = Math.max(1, Math.min(4, broadside ? barrels + 1 : barrels))
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.044
      tone(c, t, 0.36, isEnemy ? 84 : 96, 25, 0.5 * a, 'sine')
      burst(c, t, 0.78, topFreq, 105, 0.64 * a, 'lowpass', 0.7)
      burst(c, t + 0.02, 0.2, 1280 * (1 - 0.5 * distNorm), 300, 0.2 * a, 'bandpass', 0.9)
    }
    // Delayed ocean rolling echo tail scaled by distance.
    const echoDelay = 0.24 + distNorm * 0.24
    burst(
      c,
      c.currentTime + echoDelay,
      0.95 + distNorm * 0.45,
      280 * (1 - 0.35 * distNorm),
      75,
      0.26 * a,
      'lowpass',
      0.55,
    )
  }

  function secondarySalvo(distance: number) {
    const c = ensure()
    if (!c) return
    const a = atten(distance) * 0.55
    for (let i = 0; i < 2; i++) {
      const t = c.currentTime + i * 0.08
      tone(c, t, 0.14, 210, 78, 0.22 * a, 'triangle')
      burst(c, t, 0.22, 1180, 290, 0.32 * a, 'bandpass', 1.1)
    }
  }

  function splash(distance: number) {
    const c = ensure()
    if (!c) return
    const a = atten(distance)
    const t = c.currentTime
    tone(c, t, 0.22, 108, 42, 0.22 * a, 'sine')
    burst(c, t, 0.58, 920, 260, 0.44 * a, 'bandpass', 0.65)
    burst(c, t + 0.08, 0.64, 540, 175, 0.22 * a, 'lowpass', 0.5)
  }

  function terrainHit(distance: number) {
    const c = ensure()
    if (!c) return
    const a = atten(distance)
    const t = c.currentTime
    tone(c, t, 0.34, 88, 28, 0.46 * a, 'sine')
    burst(c, t, 0.62, 520, 95, 0.52 * a, 'lowpass', 0.8)
    burst(c, t + 0.14, 0.55, 760, 180, 0.24 * a, 'bandpass', 0.9)
  }

  function hit(
    glance: boolean,
    isPlayerHurt: boolean,
    distance: number,
    critical = false,
  ) {
    const c = ensure()
    if (!c) return
    const a = (isPlayerHurt ? 0.95 : atten(distance)) * (critical ? 1.15 : 1)
    const t = c.currentTime
    if (glance) {
      tone(c, t, 0.28, 780, 420, 0.26 * a, 'triangle')
      tone(c, t + 0.012, 0.16, 1240, 620, 0.12 * a, 'sine')
      burst(c, t, 0.24, 1500, 420, 0.28 * a, 'bandpass', 2.1)
    } else {
      tone(
        c,
        t,
        critical ? 0.56 : 0.44,
        critical ? 88 : isPlayerHurt ? 105 : 125,
        critical ? 22 : 28,
        (critical ? 0.78 : 0.64) * a,
        'sine',
      )
      burst(c, t, critical ? 0.8 : 0.68, 860, 115, 0.68 * a, 'lowpass', 0.85)
      burst(c, t, 0.22, 1600, 380, 0.3 * a, 'bandpass', 1.1)
      if (critical) {
        tone(c, t + 0.03, 0.24, 420, 190, 0.28 * a, 'sawtooth')
      }
    }
  }

  function warning() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.14, 520, 520, 0.14, 'sine')
    tone(c, t + 0.11, 0.16, 660, 660, 0.16, 'sine')
  }

  function crash(heavy: boolean) {
    const c = ensure()
    if (!c) return
    const a = heavy ? 0.9 : 0.45
    const t = c.currentTime
    tone(c, t, 0.36, 78, 22, 0.72 * a, 'sine')
    burst(c, t, 0.48, 560, 95, 0.65 * a, 'lowpass', 0.95)
    burst(c, t + 0.03, 0.32, 1120, 260, 0.34 * a, 'bandpass', 1.8)
  }

  function thunder() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.95, 72, 24, 0.42, 'sine')
    burst(c, t, 0.65, 620, 130, 0.44, 'lowpass', 0.65)
    burst(c, t + 0.22, 2.0, 260, 58, 0.38, 'lowpass', 0.5)
  }

  function repairTick() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.14, 587.33, 783.99, 0.14, 'triangle')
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

  // Distant high-angle guns: a short pop, then a softer thump rolling in.
  function aaFlak() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    for (const [delay, level] of [
      [0, 1],
      [0.09, 0.62],
    ]) {
      burst(c, t + delay, 0.09, 1900, 620, 0.17 * level, 'bandpass', 1.2)
      tone(c, t + delay, 0.17, 165, 58, 0.2 * level, 'sine')
      burst(c, t + delay + 0.03, 0.3, 460, 120, 0.15 * level, 'lowpass', 0.6)
    }
  }

  // Propeller buzz climbing away from the deck, with a rush of air.
  function airstrikeLaunch() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.95, 88, 205, 0.1, 'sawtooth')
    tone(c, t + 0.04, 0.95, 93, 214, 0.08, 'sawtooth')
    burst(c, t, 0.9, 380, 1500, 0.2, 'bandpass', 0.8)
  }

  // Two-tone klaxon, high then low, twice. The shell warning only rises.
  function airstrikeAlarm() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.4
      tone(c, at, 0.2, 932.33, 932.33, 0.13, 'square')
      tone(c, at + 0.19, 0.22, 698.46, 698.46, 0.13, 'square')
    }
    tone(c, t + 0.78, 0.42, 1500, 820, 0.07, 'sine')
  }

  // Radio chirp with two fading echoes.
  function reconPing() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 0.5, 1174.66, 1174.66, 0.13, 'sine')
    tone(c, t + 0.13, 0.62, 1567.98, 1567.98, 0.11, 'sine')
    tone(c, t + 0.46, 0.5, 1567.98, 1567.98, 0.045, 'sine')
    tone(c, t + 0.78, 0.45, 1567.98, 1567.98, 0.02, 'sine')
  }

  // Warm rising major chord that ends held: everyone is safe.
  function rescueChime() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime + 0.05
    const notes = [261.63, 329.63, 392, 523.25]
    notes.forEach((f, i) => {
      const at = t + i * 0.15
      tone(c, at, 1.5 - i * 0.15, f, f, 0.12, 'triangle')
      tone(c, at, 1.1 - i * 0.12, f * 2, f * 2, 0.03, 'sine')
    })
  }

  function updateAmbience(state: AmbienceState) {
    if (!ctx || ctx.state !== 'running' || !engineOsc || !engineGain || !surfFilter || !surfGain || !planeGain)
      return
    const now = ctx.currentTime
    if (!state.active || isMuted) {
      engineGain.gain.setTargetAtTime(0, now, 0.12)
      surfGain.gain.setTargetAtTime(0, now, 0.12)
      planeGain.gain.setTargetAtTime(0, now, 0.12)
      return
    }
    const sr = Math.max(0, Math.min(1, state.speedRatio))
    engineOsc.frequency.setTargetAtTime(38 + sr * 28, now, 0.15)
    engineGain.gain.setTargetAtTime(0.015 + sr * 0.05, now, 0.18)

    const surfLevel =
      state.weather === 'typhoon'
        ? 0.28
        : state.weather === 'storm'
          ? 0.16
          : state.weather === 'fog'
            ? 0.08
            : 0.06
    const surfFreq =
      state.weather === 'typhoon'
        ? 1150
        : state.weather === 'storm'
          ? 780
          : state.weather === 'fog'
            ? 280
            : 380
    surfFilter.frequency.setTargetAtTime(surfFreq, now, 0.35)
    surfGain.gain.setTargetAtTime(surfLevel + sr * 0.04, now, 0.28)

    planeGain.gain.setTargetAtTime(state.scoutActive ? 0.035 : 0, now, 0.2)
  }

  return {
    unlock,
    muted: () => isMuted,
    toggleMute,
    getVolume: () => volume,
    setVolume,
    salvo,
    secondarySalvo,
    splash,
    terrainHit,
    hit,
    warning,
    crash,
    thunder,
    repairTick,
    outcome,
    aaFlak,
    airstrikeLaunch,
    airstrikeAlarm,
    reconPing,
    rescueChime,
    updateAmbience,
  }
}
