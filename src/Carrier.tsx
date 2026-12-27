// Standalone 3D Taiho Carrier Sortie Training Scenario — MIT License
import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  Anchor,
  Award,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Crosshair,
  Eye,
  FastForward,
  Layers,
  Navigation,
  Pause,
  Plane,
  Play,
  Ship,
  Target,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react'
import { sea } from './sea'
import { createShip } from './ship'
import { spawn, type Boat, type Weather } from './sim'
import { createTaiho, createWarplane } from './taiho'
import './carrier.css'

type PlaneKind = 'torpedo' | 'dive'
type CamMode = 'overview' | 'deck' | 'hangar' | 'follow'
type Phase =
  | 'ready'
  | 'launch'
  | 'transit'
  | 'attack'
  | 'strike'
  | 'return'
  | 'landing'
  | 'maintenance'

type AttackGrade = 'perfect' | 'good' | 'near' | 'assist'

type SortieResult = {
  grade: AttackGrade
  label: string
  hits: number
  points: number
  detail: string
  tone: 'perfect' | 'good' | 'warn'
}

type HudSnapshot = {
  phase: Phase
  kind: PlaneKind
  weather: Weather
  camMode: CamMode
  cutaway: boolean
  paused: boolean
  speedMult: 1 | 2
  muted: boolean
  liftY: number
  liftMoving: boolean
  planeStates: [string, string]
  targetHp: number
  targetMaxHp: number
  sortieCount: number
  totalScore: number
  maintProgress: number
  attackCursor: number
  attackTimeLeft: number
  attackWindowTotal: number
  perfectHalfWidth: number
  goodHalfWidth: number
  lastResult: SortieResult | null
  noticeText: string
  noticeTone: 'perfect' | 'good' | 'warn'
}

type WeatherRule = {
  label: string
  cue: string
  shortCue: string
  cursorSpeed: number
  jitter: number
  perfectHalf: number
  goodHalf: number
  dispersion: number
  bonus: number
  waveMotion: number
  isRough: boolean
}

const WEATHER_RULES: Record<Weather, WeatherRule> = {
  clear: {
    label: '맑음',
    cue: '맑은 날씨 · 시야 양호 (최적 조준)',
    shortCue: '산포 낮음 · 표준 속도',
    cursorSpeed: 1.05,
    jitter: 0,
    perfectHalf: 0.16,
    goodHalf: 0.36,
    dispersion: 0.35,
    bonus: 0,
    waveMotion: 1.0,
    isRough: false,
  },
  fog: {
    label: '안개',
    cue: '짙은 안개 · 시정 저하 (집중 조준)',
    shortCue: '시야 감소 · 소폭 산포',
    cursorSpeed: 1.18,
    jitter: 0.03,
    perfectHalf: 0.13,
    goodHalf: 0.31,
    dispersion: 1.25,
    bonus: 20,
    waveMotion: 0.85,
    isRough: false,
  },
  storm: {
    label: '폭풍우',
    cue: '폭풍우 · 강풍 산포↑ (조준 속도 빠름)',
    shortCue: '강풍 산포↑ · 빠른 조준',
    cursorSpeed: 1.42,
    jitter: 0.07,
    perfectHalf: 0.11,
    goodHalf: 0.27,
    dispersion: 2.55,
    bonus: 45,
    waveMotion: 1.75,
    isRough: true,
  },
  typhoon: {
    label: '태풍',
    cue: '태풍 · 강풍/난기류 (산포 대폭 증가)',
    shortCue: '난기류 · 최대 산포',
    cursorSpeed: 1.68,
    jitter: 0.11,
    perfectHalf: 0.09,
    goodHalf: 0.23,
    dispersion: 3.9,
    bonus: 75,
    waveMotion: 2.35,
    isRough: true,
  },
}

const DECK_Y = 2.3
const HANGAR_Y = 1.25
const LIFT_X = -6.0
const HANGAR_WAIT_X = -2.75
const TAKEOFF_START_X = -3.15
const BOW_LIFTOFF_X = 15.65
const LAND_TOUCH_X = -12.6
const PARK_0_X = 8.1
const PARK_0_Z = -0.34
const PARK_1_X = 2.15
const TARGET_ORBIT_CX = 90
const TARGET_ORBIT_CZ = -26
const TARGET_ORBIT_R = 16
const TARGET_MAX_HP = 100

const PHASE_LABELS: Record<Phase, string> = {
  ready: '출격 대기',
  launch: '승강기 · 발함',
  transit: '편대 비행',
  attack: '공격 타이밍!',
  strike: '무장 투하 · 이탈',
  return: '모함 복귀',
  landing: '순차 착함',
  maintenance: '격납 · 정비',
}

const TIMELINE_STEPS: { id: Phase; label: string }[] = [
  { id: 'launch', label: '출격·이함' },
  { id: 'transit', label: '목표접근' },
  { id: 'attack', label: '공격조준' },
  { id: 'strike', label: '타격·이탈' },
  { id: 'landing', label: '착함' },
  { id: 'maintenance', label: '격납정비' },
]

const PHASE_ORDER: Record<Phase, number> = {
  ready: 0,
  launch: 1,
  transit: 2,
  attack: 3,
  strike: 4,
  return: 5,
  landing: 6,
  maintenance: 7,
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (t: number) => {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)
const easeInQuad = (t: number) => {
  const u = clamp(t, 0, 1)
  return u * u
}

type CarrierAudio = {
  unlock: () => void
  setMuted: (m: boolean) => void
  liftHum: () => void
  release: (kind: PlaneKind) => void
  splash: () => void
  hit: (perfect: boolean) => void
  flak: () => void
  touchdown: () => void
  readyChime: () => void
  setPropLevel: (level: number, divePitch: number) => void
  dispose: () => void
}

function createCarrierAudio(initialMuted = false): CarrierAudio {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let noiseBuf: AudioBuffer | null = null
  let propOsc: OscillatorNode | null = null
  let propGain: GainNode | null = null
  let muted = initialMuted

  const activeCtx = (): AudioContext | null => {
    if (muted || !ctx) return null
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    return ctx.state === 'running' ? ctx : null
  }

  function unlock() {
    if (muted) return
    try {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AC) return
      if (!ctx) {
        ctx = new AC()
        master = ctx.createGain()
        master.gain.value = muted ? 0 : 0.35
        master.connect(ctx.destination)

        const len = Math.floor(ctx.sampleRate * 1.5)
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
        const d = noiseBuf.getChannelData(0)
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1

        propOsc = ctx.createOscillator()
        propOsc.type = 'sawtooth'
        propOsc.frequency.value = 72
        const filt = ctx.createBiquadFilter()
        filt.type = 'lowpass'
        filt.frequency.value = 260
        propGain = ctx.createGain()
        propGain.gain.value = 0
        propOsc.connect(filt)
        filt.connect(propGain)
        propGain.connect(master)
        propOsc.start()
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
    } catch {
      ctx = null
    }
  }

  function tone(
    c: AudioContext,
    delay: number,
    dur: number,
    f0: number,
    f1: number,
    peak: number,
    type: OscillatorType = 'sine',
  ) {
    if (!master) return
    const t0 = c.currentTime + delay
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t0)
    if (f1 !== f0)
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.25))
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    o.connect(g)
    g.connect(master)
    o.start(t0)
    o.stop(t0 + dur + 0.04)
  }

  function burst(
    c: AudioContext,
    delay: number,
    dur: number,
    f0: number,
    f1: number,
    peak: number,
    type: BiquadFilterType = 'lowpass',
  ) {
    if (!master || !noiseBuf) return
    const t0 = c.currentTime + delay
    const s = c.createBufferSource()
    s.buffer = noiseBuf
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(f0, t0)
    if (f1 !== f0)
      f.frequency.exponentialRampToValueAtTime(Math.max(50, f1), t0 + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(peak, t0 + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    s.connect(f)
    f.connect(g)
    g.connect(master)
    s.start(t0, Math.random() * 0.4, dur + 0.04)
  }

  return {
    unlock,
    setMuted(m: boolean) {
      muted = m
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.35, ctx.currentTime, 0.03)
      }
    },
    liftHum() {
      const c = activeCtx()
      if (!c) return
      tone(c, 0, 0.35, 160, 210, 0.14, 'triangle')
    },
    release(kind: PlaneKind) {
      const c = activeCtx()
      if (!c) return
      if (kind === 'dive') {
        tone(c, 0, 0.55, 780, 280, 0.18, 'sine')
      } else {
        tone(c, 0, 0.24, 240, 110, 0.22, 'triangle')
      }
    },
    splash() {
      const c = activeCtx()
      if (!c) return
      burst(c, 0, 0.45, 950, 240, 0.38, 'bandpass')
      tone(c, 0, 0.18, 120, 48, 0.2, 'sine')
    },
    hit(perfect: boolean) {
      const c = activeCtx()
      if (!c) return
      tone(c, 0, 0.52, perfect ? 96 : 112, 24, perfect ? 0.65 : 0.5, 'sine')
      burst(c, 0, 0.72, 780, 110, perfect ? 0.62 : 0.48, 'lowpass')
      if (perfect) {
        tone(c, 0.08, 0.24, 523.25, 523.25, 0.16, 'triangle')
        tone(c, 0.2, 0.32, 783.99, 783.99, 0.18, 'triangle')
      }
    },
    flak() {
      const c = activeCtx()
      if (!c) return
      burst(c, 0, 0.22, 620, 160, 0.22, 'bandpass')
    },
    touchdown() {
      const c = activeCtx()
      if (!c) return
      burst(c, 0, 0.18, 1350, 420, 0.25, 'bandpass')
      tone(c, 0, 0.16, 150, 62, 0.2, 'triangle')
    },
    readyChime() {
      const c = activeCtx()
      if (!c) return
      tone(c, 0, 0.18, 440, 440, 0.14, 'triangle')
      tone(c, 0.14, 0.28, 659.25, 659.25, 0.16, 'triangle')
    },
    setPropLevel(level: number, divePitch: number) {
      if (!ctx || ctx.state !== 'running' || !propOsc || !propGain) return
      const now = ctx.currentTime
      const gain = muted ? 0 : clamp(level, 0, 1) * 0.085
      propGain.gain.setTargetAtTime(gain, now, 0.1)
      propOsc.frequency.setTargetAtTime(
        64 + level * 52 + divePitch * 55,
        now,
        0.12,
      )
    },
    dispose() {
      if (propOsc) {
        try {
          propOsc.stop()
          propOsc.disconnect()
        } catch {
          // ignore if already stopped
        }
      }
      if (propGain) {
        try {
          propGain.disconnect()
        } catch {
          // ignore
        }
      }
      if (master) {
        try {
          master.disconnect()
        } catch {
          // ignore
        }
      }
      if (ctx) {
        void ctx.close().catch(() => {})
        ctx = null
        master = null
        noiseBuf = null
        propOsc = null
        propGain = null
      }
    },
  }
}

type WarplaneRig = ReturnType<typeof createWarplane>

type PlaneActor = {
  id: 0 | 1
  rig: WarplaneRig
  propDisc: T.Mesh
  payload?: T.Object3D
  propMat: T.MeshBasicMaterial
  pos: T.Vector3
  dir: T.Vector3
  bank: number
  propAngle: number
  propRpm: number
  foldAmt: number
  gearDown: boolean
  status: string
  // Snapshot vectors for smooth handoff between phases
  snapPos: T.Vector3
  snapDir: T.Vector3
}

type Particle = {
  active: boolean
  pos: T.Vector3
  vel: T.Vector3
  age: number
  life: number
  size0: number
  size1: number
  kind: 'fire' | 'smoke' | 'splash' | 'foam' | 'flak' | 'vapor'
  gravity: number
}

type Tracer = {
  active: boolean
  pos: T.Vector3
  vel: T.Vector3
  age: number
  life: number
}

type Ordnance = {
  active: boolean
  kind: PlaneKind
  mesh: T.Group
  pos: T.Vector3
  vel: T.Vector3
  aimLocal: T.Vector3
  targetPos: T.Vector3
  delay: number
  launched: boolean
  inWater: boolean
  impacted: boolean
  willHit: boolean
  damage: number
  wakeAcc: number
  grade: AttackGrade
  planeIdx: 0 | 1
}

type DamageSmokePoint = {
  local: T.Vector3
  life: number
  acc: number
}

function makeTorpedoMesh(): T.Group {
  const g = new T.Group()
  const bodyMat = new T.MeshStandardMaterial({
    color: 0x3b4a54,
    metalness: 0.6,
    roughness: 0.35,
  })
  const headMat = new T.MeshStandardMaterial({
    color: 0xc94f38,
    metalness: 0.3,
    roughness: 0.45,
  })
  const finMat = new T.MeshStandardMaterial({
    color: 0xd8a84a,
    metalness: 0.5,
    roughness: 0.4,
  })
  const body = new T.Mesh(
    new T.CylinderGeometry(0.11, 0.1, 1.35, 10).rotateZ(-Math.PI / 2),
    bodyMat,
  )
  const nose = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), headMat)
  nose.position.x = 0.67
  const finH = new T.Mesh(new T.BoxGeometry(0.26, 0.03, 0.36), finMat)
  finH.position.x = -0.6
  const finV = new T.Mesh(new T.BoxGeometry(0.26, 0.36, 0.03), finMat)
  finV.position.x = -0.6
  g.add(body, nose, finH, finV)
  return g
}

function makeBombMesh(): T.Group {
  const g = new T.Group()
  const bodyMat = new T.MeshStandardMaterial({
    color: 0x26313a,
    metalness: 0.45,
    roughness: 0.45,
  })
  const bandMat = new T.MeshStandardMaterial({
    color: 0xf0be4a,
    roughness: 0.4,
  })
  const body = new T.Mesh(
    new T.CylinderGeometry(0.12, 0.16, 1.05, 10).rotateZ(-Math.PI / 2),
    bodyMat,
  )
  const nose = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), bodyMat)
  nose.position.x = 0.5
  const band = new T.Mesh(
    new T.CylinderGeometry(0.165, 0.165, 0.12, 10).rotateZ(-Math.PI / 2),
    bandMat,
  )
  band.position.x = 0.25
  const fins = new T.Mesh(new T.BoxGeometry(0.32, 0.34, 0.34), bodyMat)
  fins.position.x = -0.55
  g.add(body, nose, band, fins)
  return g
}

function makeSoftSpriteTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.72)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const tex = new T.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function orientPlane(
  obj: T.Object3D,
  dir: T.Vector3,
  bank: number,
  tmpFwd: T.Vector3,
  tmpRight: T.Vector3,
  tmpUp: T.Vector3,
  tmpBankRight: T.Vector3,
  tmpBankUp: T.Vector3,
  tmpMat: T.Matrix4,
) {
  tmpFwd.copy(dir)
  if (tmpFwd.lengthSq() < 1e-6) tmpFwd.set(1, 0, 0)
  else tmpFwd.normalize()
  tmpRight.set(-tmpFwd.z, 0, tmpFwd.x)
  if (tmpRight.lengthSq() < 1e-5) tmpRight.set(0, 0, 1)
  else tmpRight.normalize()
  tmpUp.crossVectors(tmpRight, tmpFwd).normalize()
  const cb = Math.cos(bank)
  const sb = Math.sin(bank)
  tmpBankRight.copy(tmpRight).multiplyScalar(cb).addScaledVector(tmpUp, -sb)
  tmpBankUp.copy(tmpUp).multiplyScalar(cb).addScaledVector(tmpRight, sb)
  tmpMat.makeBasis(tmpFwd, tmpBankUp, tmpBankRight)
  obj.quaternion.setFromRotationMatrix(tmpMat)
}

function isSharedNavalMaterial(
  m: T.Material,
  sharedMaterials?: Set<T.Material>,
) {
  if (sharedMaterials?.has(m)) return true
  return (
    typeof m.customProgramCacheKey === 'function' &&
    m.customProgramCacheKey().startsWith('naval-')
  )
}

function disposeObject3D(root: T.Object3D, sharedMaterials?: Set<T.Material>) {
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()

  root.traverse((obj) => {
    const mesh = obj as T.Mesh
    if (mesh.geometry) {
      geometries.add(mesh.geometry)
    }
    if (obj instanceof T.InstancedMesh) {
      obj.dispose()
    }
    const mat = mesh.material
    if (!mat) return
    const mats = Array.isArray(mat) ? mat : [mat]
    for (const m of mats) {
      if (isSharedNavalMaterial(m, sharedMaterials)) continue
      materials.add(m)
    }
  })

  for (const g of geometries) {
    g.dispose()
  }

  for (const m of materials) {
    if (m instanceof T.ShaderMaterial && m.uniforms) {
      for (const u of Object.values(m.uniforms)) {
        if (u?.value instanceof T.Texture) {
          textures.add(u.value)
        }
      }
    }
    if (
      m instanceof T.MeshBasicMaterial ||
      m instanceof T.MeshStandardMaterial ||
      m instanceof T.SpriteMaterial
    ) {
      if (m.map) textures.add(m.map)
    }
    m.dispose()
  }

  for (const tex of textures) {
    tex.dispose()
  }
}

export default function Carrier({
  weather,
  onClose,
  initialMuted = false,
}: {
  weather: Weather
  onClose: () => void
  initialMuted?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const wr = WEATHER_RULES[weather]
    return {
      phase: 'ready',
      kind: 'torpedo',
      weather,
      camMode: 'overview',
      cutaway: false,
      paused: false,
      speedMult: 1,
      muted: initialMuted,
      liftY: HANGAR_Y,
      liftMoving: false,
      planeStates: ['격납고 대기 (승강기)', '격납고 대기'],
      targetHp: TARGET_MAX_HP,
      targetMaxHp: TARGET_MAX_HP,
      sortieCount: 0,
      totalScore: 0,
      maintProgress: 0,
      attackCursor: 0,
      attackTimeLeft: 4.5,
      attackWindowTotal: 4.5,
      perfectHalfWidth: wr.perfectHalf,
      goodHalfWidth: wr.goodHalf,
      lastResult: null,
      noticeText: '',
      noticeTone: 'good',
    }
  })

  // Mutable command bridge between React controls and Three.js animation loop.
  const ctrlRef = useRef<{
    setKind: (k: PlaneKind) => void
    startSortie: () => void
    triggerAttack: () => void
    setCamMode: (m: CamMode) => void
    toggleCutaway: () => void
    togglePause: () => void
    toggleSpeed: () => void
    toggleMute: () => void
    cycleWeather: () => void
    syncWeather: (w: Weather) => void
  } | null>(null)

  useEffect(() => {
    ctrlRef.current?.syncWeather(weather)
  }, [weather])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap

    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(42, 1, 0.1, 1800)
    const orbit = new OrbitControls(camera, canvas)
    orbit.enableDamping = true
    orbit.dampingFactor = 0.08
    orbit.enablePan = true
    orbit.enableZoom = true
    orbit.enableRotate = true
    orbit.minDistance = 4.5
    orbit.maxDistance = 240
    orbit.maxPolarAngle = 1.52

    const glare = new T.Vector4(0, 0, 0, 0)
    const impact = new T.Vector4(0, 0, 0, 0)
    const updateSea = sea(scene, renderer, { glare, impact })

    // Build Taiho carrier via contract.
    const taiho = createTaiho()
    taiho.root.traverse((c) => c.layers.enable(1))
    taiho.lift.position.set(LIFT_X, HANGAR_Y, 0)
    scene.add(taiho.root)

    // Warm interior hangar light + subtle deck elevator edge beacons.
    const hangarLight = new T.PointLight(0xffdfb0, 0, 14, 1.4)
    hangarLight.position.set(-4.6, 2.05, 0)
    taiho.root.add(hangarLight)

    const deckBeaconGroup = new T.Group()
    const beaconMat = new T.MeshBasicMaterial({ color: 0x5ff2be, fog: false })
    const beaconGeo = new T.SphereGeometry(0.08, 8, 6)
    const beaconCoords: [number, number, number][] = [
      [LIFT_X - 1.25, DECK_Y + 0.06, -1.14],
      [LIFT_X + 1.25, DECK_Y + 0.06, -1.14],
      [LIFT_X - 1.25, DECK_Y + 0.06, 1.14],
      [LIFT_X + 1.25, DECK_Y + 0.06, 1.14],
    ]
    for (const [bx, by, bz] of beaconCoords) {
      const m = new T.Mesh(beaconGeo, beaconMat)
      m.position.set(bx, by, bz)
      deckBeaconGroup.add(m)
    }
    // Stern landing guide lights along port/starboard aft edge (outside z=0 runway).
    const sternLightMat = new T.MeshBasicMaterial({
      color: 0xffd166,
      fog: false,
    })
    for (const sz of [-1.72, 1.72]) {
      for (const sx of [-15.2, -13.4, -11.6]) {
        const m = new T.Mesh(beaconGeo, sternLightMat)
        m.position.set(sx, DECK_Y + 0.05, sz)
        deckBeaconGroup.add(m)
      }
    }
    taiho.root.add(deckBeaconGroup)

    // Build target ship (Bismarck) via existing createShip().
    const targetShip = createShip('bismarck')
    targetShip.root.traverse((c) => c.layers.enable(1))
    scene.add(targetShip.root)

    // Preserve shared cached materials (e.g. navalFinish) during unmount disposal.
    const sharedMaterials = new Set<T.Material>()
    targetShip.root.traverse((obj) => {
      const mesh = obj as T.Mesh
      const mat = mesh.material
      if (!mat) return
      const mats = Array.isArray(mat) ? mat : [mat]
      for (const m of mats) sharedMaterials.add(m)
    })

    // Target highlight ring on water (visible during transit/attack/strike).
    const targetRingMat = new T.MeshBasicMaterial({
      color: 0xff7a5c,
      transparent: true,
      opacity: 0.72,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const targetRing = new T.Mesh(
      new T.RingGeometry(15.5, 16.9, 56),
      targetRingMat,
    )
    targetRing.rotation.x = -Math.PI / 2
    targetRing.position.y = 0.42
    targetRing.visible = false
    scene.add(targetRing)

    // Boat structs for sea() shader wakes & bow waves.
    const carrierBoat: Boat = spawn(0, { x: 0, z: 0, yaw: 0, ship: 'iowa' })
    carrierBoat.speed = 3.2
    const targetBoat: Boat = spawn(1, {
      x: TARGET_ORBIT_CX + TARGET_ORBIT_R,
      z: TARGET_ORBIT_CZ,
      yaw: Math.PI * 0.5,
      ship: 'bismarck',
      team: 1,
      hp: TARGET_MAX_HP,
      maxHp: TARGET_MAX_HP,
    })
    targetBoat.speed = 2.6

    // Pooled billboard particle system (fire, smoke, water plumes, torpedo wakes, flak, rain).
    const spriteTex = makeSoftSpriteTexture()
    const PARTICLE_CAP = 320
    const particles: Particle[] = []
    const particleSprites: T.Sprite[] = []
    const particleMats: T.SpriteMaterial[] = []
    const particleGroup = new T.Group()
    for (let i = 0; i < PARTICLE_CAP; i++) {
      const mat = new T.SpriteMaterial({
        map: spriteTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0xffffff,
      })
      const sp = new T.Sprite(mat)
      sp.visible = false
      particleGroup.add(sp)
      particleSprites.push(sp)
      particleMats.push(mat)
      particles.push({
        active: false,
        pos: new T.Vector3(),
        vel: new T.Vector3(),
        age: 0,
        life: 1,
        size0: 1,
        size1: 2,
        kind: 'smoke',
        gravity: 0,
      })
    }
    scene.add(particleGroup)

    let particleCursor = 0
    function spawnParticle(
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      life: number,
      size0: number,
      size1: number,
      kind: Particle['kind'],
      gravity = 0,
    ) {
      const idx = particleCursor
      particleCursor = (particleCursor + 1) % PARTICLE_CAP
      const p = particles[idx]
      p.active = true
      p.pos.set(x, y, z)
      p.vel.set(vx, vy, vz)
      p.age = 0
      p.life = life
      p.size0 = size0
      p.size1 = size1
      p.kind = kind
      p.gravity = gravity
      const sp = particleSprites[idx]
      sp.visible = true
      sp.position.set(x, y, z)
      sp.scale.setScalar(size0)
    }

    // Pooled AA tracer streaks.
    const TRACER_CAP = 28
    const tracerGeo = new T.BoxGeometry(0.11, 0.11, 2.6)
    const tracerMat = new T.MeshBasicMaterial({ color: 0xffb347, fog: false })
    const tracers: Tracer[] = []
    const tracerMeshes: T.Mesh[] = []
    const tracerGroup = new T.Group()
    for (let i = 0; i < TRACER_CAP; i++) {
      const m = new T.Mesh(tracerGeo, tracerMat)
      m.visible = false
      tracerGroup.add(m)
      tracerMeshes.push(m)
      tracers.push({
        active: false,
        pos: new T.Vector3(),
        vel: new T.Vector3(),
        age: 0,
        life: 1,
      })
    }
    scene.add(tracerGroup)
    let tracerCursor = 0
    function spawnTracer(origin: T.Vector3, target: T.Vector3) {
      const idx = tracerCursor
      tracerCursor = (tracerCursor + 1) % TRACER_CAP
      const tr = tracers[idx]
      tr.active = true
      tr.pos.copy(origin)
      const dir = target.clone().sub(origin)
      const dist = dir.length()
      dir.normalize()
      const speed = 58
      tr.vel.copy(dir).multiplyScalar(speed)
      tr.age = 0
      tr.life = clamp(dist / speed + 0.15, 0.45, 1.35)
      const m = tracerMeshes[idx]
      m.visible = true
      m.position.copy(origin)
      m.lookAt(target)
    }

    // Rain streaks for storm/typhoon around camera.
    const RAIN_COUNT = 240
    const rainPositions = new Float32Array(RAIN_COUNT * 6)
    const rainGeo = new T.BufferGeometry()
    rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3))
    const rainMat = new T.LineBasicMaterial({
      color: 0xc8dff0,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
    const rainLines = new T.LineSegments(rainGeo, rainMat)
    rainLines.frustumCulled = false
    rainLines.visible = false
    scene.add(rainLines)
    const rainSeeds = Array.from({ length: RAIN_COUNT }, () => ({
      x: (Math.random() - 0.5) * 62,
      y: Math.random() * 28,
      z: (Math.random() - 0.5) * 62,
      speed: 24 + Math.random() * 14,
    }))

    // Explosion dynamic point light.
    const blastLight = new T.PointLight(0xff9b3d, 0, 48, 1.4)
    scene.add(blastLight)

    // Create 2 warplanes from contract.
    const planes: PlaneActor[] = []
    function createPlanesForKind(kind: PlaneKind) {
      for (const p of planes) {
        scene.remove(p.rig.root)
        disposeObject3D(p.rig.root, sharedMaterials)
      }
      planes.length = 0
      for (const id of [0, 1] as const) {
        const rig = createWarplane(kind)
        rig.root.traverse((c) => c.layers.enable(1))
        rig.fold(1)
        rig.gear(true)
        const discGeo = new T.CircleGeometry(0.28, 18)
        discGeo.rotateY(Math.PI / 2)
        const propMat = new T.MeshBasicMaterial({
          color: 0xdde8f0,
          transparent: true,
          opacity: 0,
          side: T.DoubleSide,
          depthWrite: false,
        })
        const propDisc = new T.Mesh(discGeo, propMat)
        propDisc.position.set(
          kind === 'torpedo' ? 0.565 : 0.575,
          kind === 'torpedo' ? 0.275 : 0.262,
          0,
        )
        rig.root.add(propDisc)
        scene.add(rig.root)
        planes.push({
          id,
          rig,
          propDisc,
          payload: rig.root.getObjectByName('payload'),
          propMat,
          pos: new T.Vector3(id === 0 ? LIFT_X : HANGAR_WAIT_X, HANGAR_Y, 0),
          dir: new T.Vector3(1, 0, 0),
          bank: 0,
          propAngle: 0,
          propRpm: 0,
          foldAmt: 1,
          gearDown: true,
          status: id === 0 ? '격납고 대기 (승강기)' : '격납고 대기',
          snapPos: new T.Vector3(),
          snapDir: new T.Vector3(1, 0, 0),
        })
      }
    }

    let currentKind: PlaneKind = 'torpedo'
    createPlanesForKind(currentKind)

    // Active ordnance pool (up to 2 per sortie).
    const ordnances: Ordnance[] = []
    function clearOrdnances() {
      for (const o of ordnances) {
        scene.remove(o.mesh)
        disposeObject3D(o.mesh)
      }
      ordnances.length = 0
    }

    const damageSmokes: DamageSmokePoint[] = []

    const audio = createCarrierAudio(initialMuted)

    // Simulation state
    let disposed = false
    let activeWeather: Weather = weather
    let phase: Phase = 'ready'
    let phaseTime = 0
    let simTime = 0
    let waterTime = 0
    let paused = false
    let speedMult: 1 | 2 = 1
    let muted = initialMuted
    let cutaway = false
    let camMode: CamMode = 'overview'
    let userCamOverride = false
    let userOrbited = false
    let launchCutawayAutoDone = true
    let camTransition = 0
    let liftY = HANGAR_Y
    let prevLiftY = HANGAR_Y
    let liftMoving = false
    let targetAngle = 0.2
    let targetHp = TARGET_MAX_HP
    let sortieCount = 0
    let totalScore = 0
    let maintProgress = 0

    // Attack timing state
    const ATTACK_WINDOW = 4.6
    let attackPhaseAcc = 0
    let attackCursor = -0.6
    let attackReleased = false
    let lastResult: SortieResult | null = null
    let noticeText = ''
    let noticeTone: 'perfect' | 'good' | 'warn' = 'good'
    let noticeTimer = 0
    let aaTimer = 0
    let impactAge = 10
    let glarePower = 0
    let strikeHits = 0
    let strikePoints = 0
    let strikeGrade: AttackGrade = 'good'
    let strikeResolvedCount = 0
    let liftSoundCooldown = 0
    let touchdownFired: [boolean, boolean] = [false, false]

    // Camera animation targets
    const desiredCamPos = new T.Vector3(21, 9.5, 22)
    const desiredCamTarget = new T.Vector3(0, 1.8, 0)
    const followPrevFocus = new T.Vector3()
    let followFocusInit = false

    // Temporary scratch vectors to avoid per-frame allocations
    const tmpFwd = new T.Vector3()
    const tmpRight = new T.Vector3()
    const tmpUp = new T.Vector3()
    const tmpBankRight = new T.Vector3()
    const tmpBankUp = new T.Vector3()
    const tmpMat = new T.Matrix4()
    const tmpV1 = new T.Vector3()
    const tmpV2 = new T.Vector3()
    const tmpV3 = new T.Vector3()
    const tmpTargetPos = new T.Vector3()
    const tmpAxisU = new T.Vector3()
    const tmpAxisV = new T.Vector3()

    function setNotice(
      text: string,
      tone: 'perfect' | 'good' | 'warn',
      dur = 2.6,
    ) {
      noticeText = text
      noticeTone = tone
      noticeTimer = dur
    }

    const OVERVIEW_TARGET_X = 2.8
    const OVERVIEW_TARGET_Y = 1.5
    const OVERVIEW_TARGET_Z = 0
    const OVERVIEW_OFFSET_X = 18.4
    const OVERVIEW_OFFSET_Y = 9.1
    const OVERVIEW_OFFSET_Z = 28.4

    function setOverviewVectors(outPos: T.Vector3, outTarget: T.Vector3) {
      const r = Math.max(1, 1.55 / Math.max(0.5, camera.aspect))
      outTarget.set(OVERVIEW_TARGET_X, OVERVIEW_TARGET_Y, OVERVIEW_TARGET_Z)
      outPos.set(
        OVERVIEW_TARGET_X + OVERVIEW_OFFSET_X * r,
        OVERVIEW_TARGET_Y + OVERVIEW_OFFSET_Y * r,
        OVERVIEW_TARGET_Z + OVERVIEW_OFFSET_Z * r,
      )
    }

    function applyCutaway(next: boolean) {
      cutaway = next
      taiho.roof.visible = !cutaway
      taiho.side.visible = !cutaway
      deckBeaconGroup.visible = !cutaway
      hangarLight.intensity = cutaway ? 5.2 : 0
    }

    function selectCamMode(mode: CamMode, fromUser: boolean) {
      camMode = mode
      userCamOverride = fromUser
      userOrbited = false
      camTransition = 1.0
      followFocusInit = false
      if (mode === 'hangar') {
        if (!cutaway) applyCutaway(true)
      } else if (cutaway) {
        applyCutaway(false)
      }
    }

    function setInitialCamera() {
      setOverviewVectors(camera.position, orbit.target)
      orbit.update()
    }

    function resize() {
      const w = canvas?.clientWidth || window.innerWidth
      const h = canvas?.clientHeight || window.innerHeight
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1))
      renderer.setSize(w, h, false)
      if (!userOrbited && camMode === 'overview') setInitialCamera()
      else if (!userOrbited && camMode !== 'follow') camTransition = 1
    }
    resize()
    window.addEventListener('resize', resize)

    // Detect manual orbit interaction so we don't fight user drag/pan/zoom.
    const onOrbitStart = () => {
      audio.unlock()
      camTransition = 0
      userOrbited = true
    }
    orbit.addEventListener('start', onOrbitStart)

    function deckToWorld(
      lx: number,
      ly: number,
      lz: number,
      localDirX: number,
      localDirY: number,
      localDirZ: number,
      outPos: T.Vector3,
      outDir: T.Vector3,
    ) {
      outPos.set(lx, ly, lz).applyMatrix4(taiho.root.matrixWorld)
      outDir
        .set(localDirX, localDirY, localDirZ)
        .applyQuaternion(taiho.root.quaternion)
        .normalize()
    }

    function getTargetFrame() {
      tmpTargetPos.set(targetBoat.x, 0, targetBoat.z)
      tmpAxisU.copy(tmpTargetPos).normalize() // Carrier -> Target
      tmpAxisV.set(-tmpAxisU.z, 0, tmpAxisU.x).normalize() // Starboard perpendicular
    }

    function startSortie() {
      audio.unlock()
      if (phase !== 'ready') return
      clearOrdnances()
      phase = 'launch'
      phaseTime = 0
      userCamOverride = false
      userOrbited = false
      launchCutawayAutoDone = !cutaway
      lastResult = null
      touchdownFired = [false, false]
      attackReleased = false
      strikeHits = 0
      strikePoints = 0
      strikeResolvedCount = 0
      audio.liftHum()
      setNotice(
        currentKind === 'torpedo'
          ? '뇌격기 편대 출격 절차 개시!'
          : '급강하 폭격기 편대 출격 절차 개시!',
        'good',
        2.5,
      )
      if (!cutaway) {
        selectCamMode('deck', false)
      }
    }

    function executeAttackRelease(autoAssisted: boolean) {
      if (phase !== 'attack' || attackReleased) return
      attackReleased = true
      audio.release(currentKind)

      const wr = WEATHER_RULES[activeWeather]
      const absErr = autoAssisted ? 0.2 : Math.abs(attackCursor)

      let grade: AttackGrade
      let basePts: number
      let dispMult: number
      if (autoAssisted) {
        grade = 'assist'
        basePts = 65
        dispMult = 0.55
      } else if (absErr <= wr.perfectHalf) {
        grade = 'perfect'
        basePts = 110
        dispMult = 0.15
      } else if (absErr <= wr.goodHalf) {
        grade = 'good'
        basePts = 75
        dispMult = 0.55
      } else {
        grade = 'near'
        basePts = 35
        dispMult = 1.35
      }

      strikeGrade = grade
      strikeHits = 0
      strikePoints = 0
      strikeResolvedCount = 0

      // Snapshot plane states for seamless strike pullout
      for (const p of planes) {
        p.snapPos.copy(p.pos)
        p.snapDir.copy(p.dir)
      }

      // Compute 2 ordnance targets with weather dispersion
      clearOrdnances()
      for (const idx of [0, 1] as const) {
        const p = planes[idx]
        const randA = (Math.random() - 0.5) * 2
        const randB = (Math.random() - 0.5) * 2
        const scatter = wr.dispersion * dispMult
        // Plane 0 aims near midship, Plane 1 slightly offset along hull (in ship local frame)
        const hullOffset = idx === 0 ? -1.4 : 2.8
        const aimAlong = hullOffset + randA * (scatter * 2.2)
        const aimCross =
          grade === 'near' && idx === 1
            ? (randB >= 0 ? 1 : -1) * (4.2 + scatter)
            : randB * scatter * 1.4

        const aimLocal = new T.Vector3(
          aimAlong,
          currentKind === 'torpedo' ? 0.15 : 1.75,
          aimCross,
        )
        const worldTarget = aimLocal
          .clone()
          .applyMatrix4(targetShip.root.matrixWorld)
        if (currentKind === 'torpedo') worldTarget.y = 0

        const willHit = Math.abs(aimAlong) <= 13.8 && Math.abs(aimCross) <= 3.1
        const dmg = willHit
          ? grade === 'perfect'
            ? 28
            : grade === 'good' || grade === 'assist'
              ? 20
              : 12
          : 0

        const mesh =
          currentKind === 'torpedo' ? makeTorpedoMesh() : makeBombMesh()
        mesh.visible = false
        scene.add(mesh)

        ordnances.push({
          active: true,
          kind: currentKind,
          mesh,
          pos: p.pos.clone(),
          vel: new T.Vector3(),
          aimLocal,
          targetPos: worldTarget,
          delay: idx === 0 ? 0 : 0.45,
          launched: false,
          inWater: false,
          impacted: false,
          willHit,
          damage: dmg,
          wakeAcc: 0,
          grade,
          planeIdx: idx,
        })
      }

      if (autoAssisted) {
        setNotice('자동 보조 투하! 안전하게 목표를 조준했어요', 'good', 2.4)
      } else if (grade === 'perfect') {
        setNotice(
          currentKind === 'torpedo'
            ? '최적 타이밍! 어뢰 투하!'
            : '최적 타이밍! 급강하 폭탄 투하!',
          'perfect',
          2.0,
        )
      } else if (grade === 'good') {
        setNotice('양호한 조준! 무장 투하!', 'good', 2.0)
      } else {
        setNotice('조준이 약간 벗어났어요! 무장 투하!', 'warn', 2.0)
      }

      // Store base points on strike state to accumulate upon impact
      strikePoints = basePts
      phase = 'strike'
      phaseTime = 0
    }

    function finalizeStrikeScore() {
      const wr = WEATHER_RULES[activeWeather]
      const hitScore = strikeHits > 0 ? strikePoints * strikeHits : 20
      const weatherBonus = strikeHits > 0 ? wr.bonus : 0
      const earned = hitScore + weatherBonus
      totalScore += earned
      sortieCount += 1

      const gradeLabel =
        strikeHits === 2 && strikeGrade === 'perfect'
          ? '완벽 명중!'
          : strikeHits === 2
            ? strikeGrade === 'assist'
              ? '자동 보조 명중!'
              : '연속 명중!'
            : strikeHits === 1
              ? '1발 명중!'
              : '근접 탄착!'

      const tone: 'perfect' | 'good' | 'warn' =
        strikeHits === 2 && strikeGrade === 'perfect'
          ? 'perfect'
          : strikeHits >= 1
            ? 'good'
            : 'warn'

      lastResult = {
        grade: strikeGrade,
        label: gradeLabel,
        hits: strikeHits,
        points: earned,
        detail:
          weatherBonus > 0
            ? `${strikeHits}/2 명중 · 기상 보너스 +${weatherBonus}`
            : `${strikeHits}/2 명중 · ${wr.label} 조건`,
        tone,
      }
      setNotice(`${gradeLabel} (+${earned}점)`, tone, 3.6)
    }

    function triggerImpactFx(
      pos: T.Vector3,
      hitShip: boolean,
      isTorpedo: boolean,
      grade: AttackGrade,
      damage: number,
    ) {
      impact.set(pos.x, 0, pos.z, 1)
      impactAge = 0
      if (hitShip) {
        strikeHits += 1
        targetHp = Math.max(0, targetHp - damage)
        glare.set(pos.x, pos.y + 1.8, pos.z, 1)
        glarePower = 1
        blastLight.position.set(pos.x, pos.y + 3.2, pos.z)
        blastLight.intensity = 90
        audio.hit(grade === 'perfect')

        // Persistent damage smoke attached to target ship local coords
        const localHit = pos.clone()
        targetShip.root.worldToLocal(localHit)
        localHit.y = Math.max(1.6, localHit.y)
        damageSmokes.push({ local: localHit, life: 22, acc: 0 })

        // Fireballs + dark smoke + tall torpedo water plume
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.4
          const spd = 2.5 + Math.random() * 6.5
          spawnParticle(
            pos.x + Math.cos(ang) * 0.9,
            pos.y + 0.8 + Math.random() * 1.4,
            pos.z + Math.sin(ang) * 0.9,
            Math.cos(ang) * spd,
            3.5 + Math.random() * 7.5,
            Math.sin(ang) * spd,
            0.75 + Math.random() * 0.45,
            2.2,
            5.8,
            'fire',
            -3.5,
          )
        }
        for (let i = 0; i < 22; i++) {
          const ang = Math.random() * Math.PI * 2
          const spd = 1.4 + Math.random() * 4.5
          spawnParticle(
            pos.x + Math.cos(ang) * 1.4,
            pos.y + 1.2,
            pos.z + Math.sin(ang) * 1.4,
            Math.cos(ang) * spd - 0.8,
            4.5 + Math.random() * 6.2,
            Math.sin(ang) * spd,
            1.8 + Math.random() * 1.2,
            2.4,
            7.8,
            'smoke',
            -0.6,
          )
        }
        if (isTorpedo) {
          for (let i = 0; i < 24; i++) {
            const ang = Math.random() * Math.PI * 2
            const r = Math.random() * 2.4
            spawnParticle(
              pos.x + Math.cos(ang) * r,
              0.4,
              pos.z + Math.sin(ang) * r,
              Math.cos(ang) * (1.2 + Math.random() * 2.8),
              10 + Math.random() * 11,
              Math.sin(ang) * (1.2 + Math.random() * 2.8),
              1.4 + Math.random() * 0.6,
              2.2,
              5.6,
              'splash',
              -12.5,
            )
          }
        }
      } else {
        audio.splash()
        for (let i = 0; i < 24; i++) {
          const ang = Math.random() * Math.PI * 2
          const r = Math.random() * 1.6
          spawnParticle(
            pos.x + Math.cos(ang) * r,
            0.3,
            pos.z + Math.sin(ang) * r,
            Math.cos(ang) * (1.6 + Math.random() * 3.8),
            8.5 + Math.random() * 10.5,
            Math.sin(ang) * (1.6 + Math.random() * 3.8),
            1.3 + Math.random() * 0.55,
            1.8,
            4.8,
            'splash',
            -13.5,
          )
        }
      }
    }

    // Bind React control bridge
    ctrlRef.current = {
      setKind(k: PlaneKind) {
        audio.unlock()
        if (phase !== 'ready' || k === currentKind) return
        currentKind = k
        createPlanesForKind(k)
      },
      startSortie,
      triggerAttack() {
        audio.unlock()
        executeAttackRelease(false)
      },
      setCamMode(m: CamMode) {
        audio.unlock()
        selectCamMode(m, true)
      },
      toggleCutaway() {
        audio.unlock()
        const next = !cutaway
        if (next) {
          selectCamMode('hangar', true)
        } else {
          applyCutaway(false)
          if (camMode === 'hangar') {
            const fallback: CamMode =
              phase === 'transit' ||
              phase === 'attack' ||
              phase === 'strike' ||
              phase === 'return'
                ? 'follow'
                : phase === 'launch' || phase === 'landing'
                  ? 'deck'
                  : 'overview'
            selectCamMode(fallback, false)
          } else {
            userCamOverride = false
          }
        }
      },
      togglePause() {
        audio.unlock()
        paused = !paused
      },
      toggleSpeed() {
        audio.unlock()
        speedMult = speedMult === 1 ? 2 : 1
      },
      toggleMute() {
        muted = !muted
        audio.setMuted(muted)
        if (!muted) {
          audio.unlock()
        }
      },
      cycleWeather() {
        audio.unlock()
        const order: Weather[] = ['clear', 'fog', 'storm', 'typhoon']
        const next = order[(order.indexOf(activeWeather) + 1) % order.length]
        activeWeather = next
        const wr = WEATHER_RULES[next]
        setNotice(`훈련 날씨: ${wr.cue}`, wr.isRough ? 'warn' : 'good', 2.2)
      },
      syncWeather(w: Weather) {
        activeWeather = w
      },
    }

    // Main simulation step
    function stepSimulation(dt: number) {
      const wr = WEATHER_RULES[activeWeather]
      simTime += dt
      waterTime += dt
      if (noticeTimer > 0) {
        noticeTimer = Math.max(0, noticeTimer - dt)
        if (noticeTimer === 0) noticeText = ''
      }
      if (liftSoundCooldown > 0) liftSoundCooldown -= dt

      // 1. Update Taiho gentle sea motion
      const mScale = wr.waveMotion
      taiho.root.position.set(0, 0.045 * mScale * Math.sin(waterTime * 1.15), 0)
      taiho.root.rotation.set(
        0.008 * mScale * Math.cos(waterTime * 0.92),
        0,
        0.004 * mScale * Math.sin(waterTime * 0.8),
        'YXZ',
      )
      taiho.root.updateMatrixWorld(true)

      // 2. Update Target Battleship patrol loop
      targetAngle += dt * 0.065
      const prevTx = targetBoat.x
      const prevTz = targetBoat.z
      targetBoat.x = TARGET_ORBIT_CX + Math.cos(targetAngle) * TARGET_ORBIT_R
      targetBoat.z = TARGET_ORBIT_CZ + Math.sin(targetAngle) * TARGET_ORBIT_R
      targetBoat.yaw = Math.atan2(targetBoat.z - prevTz, targetBoat.x - prevTx)
      targetBoat.hp = Math.max(1, targetHp)
      const sinkList = targetHp <= 0 ? 0.14 : 0
      targetShip.root.position.set(
        targetBoat.x,
        0.07 * mScale * Math.sin(waterTime * 1.2 + 1.1) -
          (targetHp <= 0 ? 0.35 : 0),
        targetBoat.z,
      )
      targetShip.root.rotation.set(
        0.015 * mScale * Math.cos(waterTime * 1.05) + sinkList,
        -targetBoat.yaw,
        0.007 * mScale * Math.sin(waterTime * 0.9),
        'YXZ',
      )
      targetShip.root.updateMatrixWorld(true)
      targetRing.position.set(targetBoat.x, 0.42, targetBoat.z)
      targetRing.visible =
        phase === 'transit' || phase === 'attack' || phase === 'strike'
      if (targetRing.visible) {
        const pulse = 1 + 0.05 * Math.sin(waterTime * 4.5)
        targetRing.scale.setScalar(pulse)
      }

      // Gently animate target ship turrets toward approaching planes
      const lead = planes[0]
      if (
        lead &&
        (phase === 'transit' || phase === 'attack' || phase === 'strike')
      ) {
        const aimAng =
          targetBoat.yaw -
          Math.atan2(lead.pos.z - targetBoat.z, lead.pos.x - targetBoat.x)
        for (const rig of targetShip.turrets) {
          const delta = Math.atan2(
            Math.sin(aimAng - rig.restYaw),
            Math.cos(aimAng - rig.restYaw),
          )
          rig.obj.rotation.y =
            rig.restYaw + clamp(delta, -rig.arcLimit, rig.arcLimit)
          rig.guns.rotation.z = 0.22
        }
      }

      prevLiftY = liftY
      let maxPropLevel = 0
      let diveAudioPitch = 0

      // 3. Mission Phase Choreography
      if (phase === 'ready') {
        liftY = HANGAR_Y
        maintProgress = 0
        deckToWorld(LIFT_X, HANGAR_Y, 0, 1, 0, 0, planes[0].pos, planes[0].dir)
        deckToWorld(
          HANGAR_WAIT_X,
          HANGAR_Y,
          0,
          1,
          0,
          0,
          planes[1].pos,
          planes[1].dir,
        )
        for (const p of planes) {
          p.foldAmt = 1
          p.gearDown = true
          p.propRpm = 0
          p.bank = 0
        }
        planes[0].status = '격납고 대기 (승강기)'
        planes[1].status = '격납고 대기'
      } else if (phase === 'launch') {
        phaseTime += dt
        const t = phaseTime

        // If sortie began in cutaway, restore roof and switch to deck as first plane exits lift.
        if (!launchCutawayAutoDone && t >= 2.1) {
          launchCutawayAutoDone = true
          if (cutaway && !userCamOverride) {
            applyCutaway(false)
            selectCamMode('deck', false)
          }
        }

        // Elevator schedule: rises for Plane 0 (0..2.1), lowers (3.3..4.9), rises for Plane 1 (6.3..8.4)
        if (t < 2.1) {
          liftY = lerp(HANGAR_Y, DECK_Y, smoothstep(t / 2.1))
        } else if (t < 3.3) {
          liftY = DECK_Y
        } else if (t < 4.9) {
          liftY = lerp(DECK_Y, HANGAR_Y, smoothstep((t - 3.3) / 1.6))
        } else if (t < 6.3) {
          liftY = HANGAR_Y
        } else if (t < 8.4) {
          if (t - dt < 6.3 && liftSoundCooldown <= 0) {
            audio.liftHum()
            liftSoundCooldown = 1.5
          }
          liftY = lerp(HANGAR_Y, DECK_Y, smoothstep((t - 6.3) / 2.1))
        } else {
          liftY = DECK_Y
        }

        // Plane 0 launch sequence
        const p0 = planes[0]
        if (t < 2.1) {
          deckToWorld(LIFT_X, liftY, 0, 1, 0, 0, p0.pos, p0.dir)
          p0.foldAmt = 1
          p0.gearDown = true
          p0.propRpm = 0
          p0.bank = 0
          p0.status = '승강기 상승 중'
        } else if (t < 3.7) {
          const u = smoothstep((t - 2.1) / 1.6)
          const lx = lerp(LIFT_X, TAKEOFF_START_X, u)
          deckToWorld(lx, DECK_Y, 0, 1, 0, 0, p0.pos, p0.dir)
          p0.foldAmt = 1 - smoothstep((t - 2.4) / 1.1)
          p0.gearDown = true
          p0.propRpm = lerp(8, 42, u)
          p0.bank = 0
          p0.status = '날개 전개 · 활주 준비'
        } else if (t < 6.1) {
          const u = (t - 3.7) / 2.4
          const lx = lerp(TAKEOFF_START_X, BOW_LIFTOFF_X, easeInQuad(u))
          const pitchUp = u > 0.72 ? smoothstep((u - 0.72) / 0.28) * 0.16 : 0
          deckToWorld(
            lx,
            DECK_Y + (u > 0.85 ? smoothstep((u - 0.85) / 0.15) * 0.22 : 0),
            0,
            Math.cos(pitchUp),
            Math.sin(pitchUp),
            0,
            p0.pos,
            p0.dir,
          )
          p0.foldAmt = 0
          p0.gearDown = true
          p0.propRpm = 56
          p0.bank = 0
          p0.status = '비행갑판 이함 활주!'
        } else {
          // Plane 0 climbs smoothly ahead while waiting for Plane 1
          const ct = t - 6.1
          const u = clamp(ct / 6.5, 0, 1)
          const x = BOW_LIFTOFF_X + ct * 7.8
          const y = 2.52 + 12.2 * easeOutCubic(u)
          const z = -6.5 * smoothstep(u)
          const dx = 7.8
          const dy = (12.2 / 6.5) * 3 * Math.pow(1 - u, 2)
          const dz = (-6.5 / 6.5) * 6 * u * (1 - u)
          p0.pos.set(x, y, z)
          p0.dir.set(dx, dy, dz).normalize()
          p0.bank = -0.18 * Math.sin(u * Math.PI)
          p0.foldAmt = 0
          p0.gearDown = ct < 0.7
          p0.propRpm = 58
          p0.status = '상승 · 2번기 합류 대기'
        }

        // Plane 1 launch sequence
        const p1 = planes[1]
        if (t < 4.9) {
          deckToWorld(HANGAR_WAIT_X, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          p1.foldAmt = 1
          p1.gearDown = true
          p1.propRpm = 0
          p1.bank = 0
          p1.status = '격납고 출격 대기'
        } else if (t < 6.3) {
          const u = smoothstep((t - 4.9) / 1.4)
          const lx = lerp(HANGAR_WAIT_X, LIFT_X, u)
          deckToWorld(lx, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          p1.foldAmt = 1
          p1.gearDown = true
          p1.propRpm = 0
          p1.bank = 0
          p1.status = '승강기 이동 중'
        } else if (t < 8.4) {
          deckToWorld(LIFT_X, liftY, 0, 1, 0, 0, p1.pos, p1.dir)
          p1.foldAmt = 1
          p1.gearDown = true
          p1.propRpm = 0
          p1.bank = 0
          p1.status = '승강기 상승 중'
        } else if (t < 10.0) {
          const u = smoothstep((t - 8.4) / 1.6)
          const lx = lerp(LIFT_X, TAKEOFF_START_X, u)
          deckToWorld(lx, DECK_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          p1.foldAmt = 1 - smoothstep((t - 8.7) / 1.1)
          p1.gearDown = true
          p1.propRpm = lerp(8, 42, u)
          p1.bank = 0
          p1.status = '날개 전개 · 활주 준비'
        } else if (t < 12.4) {
          const u = (t - 10.0) / 2.4
          const lx = lerp(TAKEOFF_START_X, BOW_LIFTOFF_X, easeInQuad(u))
          const pitchUp = u > 0.72 ? smoothstep((u - 0.72) / 0.28) * 0.16 : 0
          deckToWorld(
            lx,
            DECK_Y + (u > 0.85 ? smoothstep((u - 0.85) / 0.15) * 0.22 : 0),
            0,
            Math.cos(pitchUp),
            Math.sin(pitchUp),
            0,
            p1.pos,
            p1.dir,
          )
          p1.foldAmt = 0
          p1.gearDown = true
          p1.propRpm = 56
          p1.bank = 0
          p1.status = '비행갑판 이함 활주!'
        } else {
          const ct = t - 12.4
          p1.pos.set(BOW_LIFTOFF_X + ct * 11.5, 2.52 + ct * 4.5, ct * 0.4)
          p1.dir.set(11.5, 4.5, 0.4).normalize()
          p1.foldAmt = 0
          p1.gearDown = false
          p1.propRpm = 58
          p1.bank = 0
          p1.status = '이함 완료 · 상승 중'
        }

        maxPropLevel = Math.max(p0.propRpm, p1.propRpm) / 58

        if (t >= 12.6) {
          for (const p of planes) {
            p.snapPos.copy(p.pos)
            p.snapDir.copy(p.dir)
          }
          phase = 'transit'
          phaseTime = 0
          if (!cutaway && !userCamOverride) {
            selectCamMode('follow', false)
          }
          setNotice('편대 합류 완료 · 목표 전함으로 접근 중!', 'good', 2.4)
        }
      } else if (phase === 'transit') {
        phaseTime += dt
        const dur = 5.0
        const u = clamp(phaseTime / dur, 0, 1)
        const su = smoothstep(u)
        getTargetFrame()

        // Desired attack entry point relative to live target ship
        const entryDist = currentKind === 'torpedo' ? 46 : 36
        const entryAlt = currentKind === 'torpedo' ? 3.5 : 27.5
        const entryPos = tmpV1
          .copy(tmpTargetPos)
          .addScaledVector(tmpAxisU, -entryDist)
          .addScaledVector(tmpAxisV, currentKind === 'torpedo' ? 12 : 4)
        entryPos.y = entryAlt

        // Smooth cubic Bezier from snapPos -> entryPos for each plane
        for (const p of planes) {
          const wingOffU =
            p.id === 0 ? 0 : currentKind === 'torpedo' ? -3.4 : -3.8
          const wingOffV =
            p.id === 0 ? 0 : currentKind === 'torpedo' ? 3.2 : 2.9
          const wingOffY =
            p.id === 0 ? 0 : currentKind === 'torpedo' ? 0.35 : 3.6
          const endPos = tmpV2
            .copy(entryPos)
            .addScaledVector(tmpAxisU, wingOffU)
            .addScaledVector(tmpAxisV, wingOffV)
          endPos.y += wingOffY

          const p0Pos = p.snapPos
          const ctrl1 = p0Pos.clone().addScaledVector(p.snapDir, 18)
          ctrl1.y = Math.max(ctrl1.y, currentKind === 'dive' ? 19 : 11)
          const approachDir = tmpV3
            .copy(tmpTargetPos)
            .sub(entryPos)
            .setY(0)
            .normalize()
          const ctrl2 = endPos.clone().addScaledVector(approachDir, -16)
          ctrl2.y = currentKind === 'dive' ? entryAlt + 1.5 : entryAlt + 3.5

          // Evaluate cubic Bezier & derivative
          const omt = 1 - su
          const x =
            omt * omt * omt * p0Pos.x +
            3 * omt * omt * su * ctrl1.x +
            3 * omt * su * su * ctrl2.x +
            su * su * su * endPos.x
          const y =
            omt * omt * omt * p0Pos.y +
            3 * omt * omt * su * ctrl1.y +
            3 * omt * su * su * ctrl2.y +
            su * su * su * endPos.y
          const z =
            omt * omt * omt * p0Pos.z +
            3 * omt * omt * su * ctrl1.z +
            3 * omt * su * su * ctrl2.z +
            su * su * su * endPos.z

          const tx =
            3 * omt * omt * (ctrl1.x - p0Pos.x) +
            6 * omt * su * (ctrl2.x - ctrl1.x) +
            3 * su * su * (endPos.x - ctrl2.x)
          const ty =
            3 * omt * omt * (ctrl1.y - p0Pos.y) +
            6 * omt * su * (ctrl2.y - ctrl1.y) +
            3 * su * su * (endPos.y - ctrl2.y)
          const tz =
            3 * omt * omt * (ctrl1.z - p0Pos.z) +
            6 * omt * su * (ctrl2.z - ctrl1.z) +
            3 * su * su * (endPos.z - ctrl2.z)

          p.pos.set(x, y, z)
          p.dir.set(tx, ty, tz).normalize()
          p.bank =
            Math.sin(u * Math.PI) * (currentKind === 'torpedo' ? 0.24 : -0.18) +
            (wr.isRough ? Math.sin(simTime * 3.8 + p.id * 2) * 0.08 : 0)
          p.foldAmt = 0
          p.gearDown = false
          p.propRpm = 60
          p.status =
            currentKind === 'torpedo' ? '저고도 뇌격 접근' : '고고도 폭격 상승'
        }

        // AA tracers begin in second half of transit
        if (u > 0.55) {
          aaTimer -= dt
          if (aaTimer <= 0) {
            aaTimer = 0.24 + Math.random() * 0.16
            const muzzle = new T.Vector3(
              targetBoat.x + (Math.random() - 0.5) * 9,
              3.2,
              targetBoat.z + (Math.random() - 0.5) * 3.5,
            )
            const aimSpot = planes[Math.random() < 0.5 ? 0 : 1].pos
              .clone()
              .add(
                new T.Vector3(
                  (Math.random() - 0.5) * 10,
                  (Math.random() - 0.5) * 6,
                  (Math.random() - 0.5) * 10,
                ),
              )
            spawnTracer(muzzle, aimSpot)
            if (Math.random() < 0.45) {
              spawnParticle(
                aimSpot.x,
                aimSpot.y,
                aimSpot.z,
                0,
                0.6,
                0,
                1.0,
                1.4,
                3.4,
                'flak',
              )
              audio.flak()
            }
          }
        }

        maxPropLevel = 0.95
        if (phaseTime >= dur) {
          phase = 'attack'
          phaseTime = 0
          attackPhaseAcc = -Math.PI * 0.35
          attackCursor = Math.sin(attackPhaseAcc)
          attackReleased = false
          if (!cutaway && !userCamOverride) {
            if (camMode !== 'follow' || !userOrbited) {
              selectCamMode('follow', false)
              camTransition = 0.9
            }
          }
        }
      } else if (phase === 'attack') {
        // Keep attack timing comfortable even if user enabled 2x speed
        const atkDt = dt / speedMult
        phaseTime += atkDt
        const u = clamp(phaseTime / ATTACK_WINDOW, 0, 1)
        getTargetFrame()

        // Oscillating timing needle influenced by weather speed & turbulence
        attackPhaseAcc += atkDt * wr.cursorSpeed * 2.55
        const jitterVal =
          wr.jitter > 0
            ? Math.sin(simTime * 11.3) * wr.jitter * 0.65 +
              Math.cos(simTime * 17.1) * wr.jitter * 0.35
            : 0
        attackCursor = clamp(Math.sin(attackPhaseAcc) + jitterVal, -0.96, 0.96)

        if (currentKind === 'torpedo') {
          // Low-level torpedo run skimming over the waves toward target broadside
          const runDist = lerp(46, 15.5, u)
          const runSide = lerp(12, 3.5, u)
          const runAlt = lerp(3.5, 1.85, smoothstep(u))
          const base = tmpV1
            .copy(tmpTargetPos)
            .addScaledVector(tmpAxisU, -runDist)
            .addScaledVector(tmpAxisV, runSide)
          base.y = runAlt

          const nextBase = tmpV2
            .copy(tmpTargetPos)
            .addScaledVector(tmpAxisU, -(runDist - 3))
            .addScaledVector(tmpAxisV, runSide - 0.6)
          nextBase.y = Math.max(1.75, runAlt - 0.08)
          const fwd = tmpV3.copy(nextBase).sub(base).normalize()

          for (const p of planes) {
            const offU = p.id === 0 ? 0 : -3.4
            const offV = p.id === 0 ? 0 : 3.2
            p.pos
              .copy(base)
              .addScaledVector(tmpAxisU, offU)
              .addScaledVector(tmpAxisV, offV)
            p.pos.y += p.id === 0 ? 0 : 0.35
            p.dir.copy(fwd)
            p.bank = wr.isRough
              ? Math.sin(simTime * 4.5 + p.id * 2.1) * 0.11
              : 0.04
            p.foldAmt = 0
            p.gearDown = false
            p.propRpm = 64
            p.status = '어뢰 투하 조준!'
          }
        } else {
          // Steep ~60° dive bombing plunge toward target ship
          const runDist = lerp(36, 9.5, u)
          const runSide = lerp(4, 0.5, u)
          const runAlt = lerp(27.5, 8.2, Math.pow(u, 1.06))
          const base = tmpV1
            .copy(tmpTargetPos)
            .addScaledVector(tmpAxisU, -runDist)
            .addScaledVector(tmpAxisV, runSide)
          base.y = runAlt

          const nextU = Math.min(1.06, u + 0.06)
          const nextBase = tmpV2
            .copy(tmpTargetPos)
            .addScaledVector(tmpAxisU, -lerp(36, 9.5, nextU))
            .addScaledVector(tmpAxisV, lerp(4, 0.5, nextU))
          nextBase.y = lerp(27.5, 8.2, Math.pow(nextU, 1.06))
          const fwd = tmpV3.copy(nextBase).sub(base).normalize()

          for (const p of planes) {
            const offU = p.id === 0 ? 0 : -3.8
            const offV = p.id === 0 ? 0 : 2.9
            const offY = p.id === 0 ? 0 : 3.6
            p.pos
              .copy(base)
              .addScaledVector(tmpAxisU, offU)
              .addScaledVector(tmpAxisV, offV)
            p.pos.y += offY
            p.dir.copy(fwd)
            p.bank =
              (p.id === 0 ? -0.14 : 0.14) +
              (wr.isRough ? Math.sin(simTime * 5.2 + p.id) * 0.09 : 0)
            p.foldAmt = 0
            p.gearDown = false
            p.propRpm = 72
            p.status = '급강하 폭격 조준!'
          }
          diveAudioPitch = 0.85
        }

        // Heavy AA tracers & flak bursts during attack run!
        aaTimer -= atkDt
        if (aaTimer <= 0) {
          aaTimer = 0.16 + Math.random() * 0.14
          const muzzle = new T.Vector3(
            targetBoat.x + (Math.random() - 0.5) * 11,
            3.3,
            targetBoat.z + (Math.random() - 0.5) * 3.8,
          )
          const targetPlane = planes[Math.random() < 0.5 ? 0 : 1]
          const aimSpot = targetPlane.pos
            .clone()
            .add(
              new T.Vector3(
                (Math.random() - 0.5) * 7.5,
                (Math.random() - 0.5) * 4.5,
                (Math.random() - 0.5) * 7.5,
              ),
            )
          spawnTracer(muzzle, aimSpot)
          if (Math.random() < 0.55) {
            spawnParticle(
              aimSpot.x,
              aimSpot.y,
              aimSpot.z,
              0,
              0.7,
              0,
              1.1,
              1.6,
              3.8,
              'flak',
            )
            audio.flak()
          }
        }

        maxPropLevel = 1.0

        // Auto-assist if player didn't press within the window
        if (phaseTime >= ATTACK_WINDOW) {
          executeAttackRelease(true)
        }
      } else if (phase === 'strike') {
        phaseTime += dt
        const dur = currentKind === 'torpedo' ? 4.8 : 3.7
        const u = clamp(phaseTime / dur, 0, 1)
        getTargetFrame()

        // Pull-out & egress flight path for both planes (continuous from snapPos at u=0)
        for (const p of planes) {
          if (currentKind === 'torpedo') {
            // Bank hard right/upward to climb over/around enemy ship safely
            const turn = smoothstep(u)
            const fwdRun = u * 48
            const sideSwing = Math.pow(turn, 1.35) * (28 + p.id * 4.0)
            const climbY =
              p.snapPos.y + Math.pow(turn, 1.25) * (13.5 + p.id * 1.1)
            const prevPos = p.pos.clone()
            p.pos
              .copy(p.snapPos)
              .addScaledVector(tmpAxisU, fwdRun * (1 - 0.35 * turn))
              .addScaledVector(tmpAxisV, sideSwing)
            p.pos.y = climbY
            if (phaseTime > dt) {
              p.dir.copy(p.pos).sub(prevPos).normalize()
            }
            p.bank = 0.62 * Math.sin(u * Math.PI)
            p.status = '어뢰 투하 · 회피 상승!'
          } else {
            // Dramatic steep dive pull-out right above enemy masts -> zoom climb!
            const pull = smoothstep(clamp(u / 0.45, 0, 1))
            const climb = smoothstep(clamp((u - 0.32) / 0.68, 0, 1))
            const prevPos = p.pos.clone()
            const dipDepth = Math.min(
              7.2,
              Math.max(2.1, (p.snapPos.y - 6.8) * 0.55),
            )
            const dip = Math.sin(pull * Math.PI) * -dipDepth
            const y = p.snapPos.y + dip + climb * (16.5 + p.id * 1.2)
            const forwardDist = u * 52
            const sideDist = Math.pow(climb, 1.4) * (24 + p.id * 3.6)
            p.pos
              .copy(p.snapPos)
              .addScaledVector(tmpAxisU, forwardDist)
              .addScaledVector(tmpAxisV, sideDist)
            p.pos.y = Math.max(5.6, y)
            if (phaseTime > dt) {
              p.dir.copy(p.pos).sub(prevPos).normalize()
            }
            p.bank = 0.55 * Math.sin(climb * Math.PI)
            p.status = '폭탄 투하 · 급상승 이탈!'

            // Wingtip condensation vapor during high-G pull-out
            if (u > 0.12 && u < 0.58 && Math.random() < 0.7) {
              const wingR = new T.Vector3(0, 0, 0.9).applyQuaternion(
                p.rig.root.quaternion,
              )
              for (const s of [-1, 1]) {
                spawnParticle(
                  p.pos.x + wingR.x * s,
                  p.pos.y + wingR.y * s,
                  p.pos.z + wingR.z * s,
                  0,
                  0.1,
                  0,
                  0.45,
                  0.22,
                  0.65,
                  'vapor',
                )
              }
            }
          }
          p.foldAmt = 0
          p.gearDown = false
          p.propRpm = 64
        }

        // Step live torpedoes & bombs!
        for (const o of ordnances) {
          if (!o.active || o.impacted) continue
          // Keep targetPos synced to live moving battleship
          o.targetPos.copy(o.aimLocal).applyMatrix4(targetShip.root.matrixWorld)
          if (o.kind === 'torpedo') o.targetPos.y = 0
          if (!o.launched) {
            o.delay -= dt
            if (o.delay > 0) continue
            o.launched = true
            const owner = planes[o.planeIdx]
            o.pos.copy(owner.pos)
            o.pos.y -= 0.45
            o.mesh.visible = true
            o.mesh.position.copy(o.pos)
            if (o.kind === 'torpedo') {
              const horiz = o.targetPos.clone().sub(o.pos).setY(0).normalize()
              o.vel.copy(horiz).multiplyScalar(17.5)
              o.vel.y = -4.2
            } else {
              // Exact ballistic velocity to reach targetPos in ~0.95s
              const flightT = 0.92
              const g = -18
              o.vel.set(
                (o.targetPos.x - o.pos.x) / flightT,
                (o.targetPos.y - o.pos.y - 0.5 * g * flightT * flightT) /
                  flightT,
                (o.targetPos.z - o.pos.z) / flightT,
              )
            }
          }

          if (o.kind === 'torpedo') {
            if (!o.inWater) {
              o.vel.y -= 11.5 * dt
              o.pos.addScaledVector(o.vel, dt)
              if (o.pos.y <= 0.05) {
                o.inWater = true
                o.pos.y = -0.04
                audio.splash()
                // Torpedo water-entry splash
                for (let k = 0; k < 10; k++) {
                  const a = Math.random() * Math.PI * 2
                  spawnParticle(
                    o.pos.x,
                    0.25,
                    o.pos.z,
                    Math.cos(a) * (1.2 + Math.random() * 1.8),
                    3.2 + Math.random() * 3.5,
                    Math.sin(a) * (1.2 + Math.random() * 1.8),
                    0.65,
                    0.6,
                    1.8,
                    'splash',
                    -10,
                  )
                }
              }
            } else {
              // Steer steadily toward live updated target point if willHit
              const dest = o.targetPos
              const toDest = tmpV1.copy(dest).sub(o.pos).setY(0)
              const dist = toDest.length()
              const torpSpeed = 16.5
              if (dist <= torpSpeed * dt + 1.2) {
                o.pos.set(dest.x, 0.2, dest.z)
                o.impacted = true
                o.mesh.visible = false
                triggerImpactFx(o.pos, o.willHit, true, o.grade, o.damage)
                strikeResolvedCount += 1
                if (strikeResolvedCount === ordnances.length) {
                  finalizeStrikeScore()
                }
                continue
              }
              toDest.normalize()
              o.vel.set(toDest.x * torpSpeed, 0, toDest.z * torpSpeed)
              o.pos.addScaledVector(o.vel, dt)
              o.pos.y = -0.04

              // Highly visible bubbling underwater torpedo wake!
              o.wakeAcc += dt
              if (o.wakeAcc >= 0.028) {
                o.wakeAcc = 0
                spawnParticle(
                  o.pos.x - toDest.x * 0.55 + (Math.random() - 0.5) * 0.25,
                  0.18,
                  o.pos.z - toDest.z * 0.55 + (Math.random() - 0.5) * 0.25,
                  (Math.random() - 0.5) * 0.35,
                  0.18,
                  (Math.random() - 0.5) * 0.35,
                  1.95,
                  0.65,
                  2.45,
                  'foam',
                )
              }
            }
            o.mesh.position.copy(o.pos)
            orientPlane(
              o.mesh,
              o.vel,
              0,
              tmpFwd,
              tmpRight,
              tmpUp,
              tmpBankRight,
              tmpBankUp,
              tmpMat,
            )
          } else {
            // Dive bomb ballistic plunge
            o.vel.y -= 18 * dt
            o.pos.addScaledVector(o.vel, dt)
            o.mesh.position.copy(o.pos)
            orientPlane(
              o.mesh,
              o.vel,
              0,
              tmpFwd,
              tmpRight,
              tmpUp,
              tmpBankRight,
              tmpBankUp,
              tmpMat,
            )
            // Faint bomb fall trail
            o.wakeAcc += dt
            if (o.wakeAcc >= 0.04) {
              o.wakeAcc = 0
              spawnParticle(
                o.pos.x,
                o.pos.y,
                o.pos.z,
                0,
                0.2,
                0,
                0.4,
                0.22,
                0.5,
                'vapor',
              )
            }
            const hitAlt = o.willHit ? 1.7 : 0.15
            if (o.pos.y <= hitAlt) {
              o.pos.y = hitAlt
              o.impacted = true
              o.mesh.visible = false
              triggerImpactFx(o.pos, o.willHit, false, o.grade, o.damage)
              strikeResolvedCount += 1
              if (strikeResolvedCount === ordnances.length) {
                finalizeStrikeScore()
              }
            }
          }
        }

        // Remaining sporadic AA as planes pull out
        if (u < 0.45) {
          aaTimer -= dt
          if (aaTimer <= 0) {
            aaTimer = 0.28
            const muzzle = new T.Vector3(targetBoat.x, 3.3, targetBoat.z)
            const aimSpot = planes[0].pos
              .clone()
              .add(
                new T.Vector3(
                  (Math.random() - 0.5) * 12,
                  2,
                  (Math.random() - 0.5) * 12,
                ),
              )
            spawnTracer(muzzle, aimSpot)
          }
        }

        maxPropLevel = 0.95
        if (phaseTime >= dur) {
          // Ensure score finalized if any ordnance still flying
          if (strikeResolvedCount < ordnances.length) {
            for (const o of ordnances) {
              if (!o.impacted) {
                o.impacted = true
                o.mesh.visible = false
                triggerImpactFx(
                  o.targetPos,
                  o.willHit,
                  o.kind === 'torpedo',
                  o.grade,
                  o.damage,
                )
              }
            }
            finalizeStrikeScore()
          }
          clearOrdnances()
          for (const p of planes) {
            p.snapPos.copy(p.pos)
            p.snapDir.copy(p.dir)
          }
          phase = 'return'
          phaseTime = 0
          setNotice('공격 완료 · 모함 다이호로 복귀 비행 중', 'good', 2.4)
        }
      } else if (phase === 'return') {
        phaseTime += dt
        const dur = 5.0
        const u = clamp(phaseTime / dur, 0, 1)
        const su = smoothstep(u)

        // Wide graceful return arc lining up astern of Taiho along z = 0!
        // Plane 0 lines up at (-58, 11.2, 0); Plane 1 spaced behind at (-88, 16.5, 0)
        for (const p of planes) {
          const endPos =
            p.id === 0
              ? new T.Vector3(-58, 11.2, 0)
              : new T.Vector3(-88, 16.5, 0)
          const p0Pos = p.snapPos
          const ctrl1 = new T.Vector3(
            p0Pos.x - 10,
            Math.max(16, p0Pos.y + 4),
            Math.max(42, p0Pos.z + 36),
          )
          const ctrl2 = new T.Vector3(endPos.x - 18, endPos.y + 4, 24)
          const omt = 1 - su
          const x =
            omt * omt * omt * p0Pos.x +
            3 * omt * omt * su * ctrl1.x +
            3 * omt * su * su * ctrl2.x +
            su * su * su * endPos.x
          const y =
            omt * omt * omt * p0Pos.y +
            3 * omt * omt * su * ctrl1.y +
            3 * omt * su * su * ctrl2.y +
            su * su * su * endPos.y
          const z =
            omt * omt * omt * p0Pos.z +
            3 * omt * omt * su * ctrl1.z +
            3 * omt * su * su * ctrl2.z +
            su * su * su * endPos.z

          const tx =
            3 * omt * omt * (ctrl1.x - p0Pos.x) +
            6 * omt * su * (ctrl2.x - ctrl1.x) +
            3 * su * su * (endPos.x - ctrl2.x)
          const ty =
            3 * omt * omt * (ctrl1.y - p0Pos.y) +
            6 * omt * su * (ctrl2.y - ctrl1.y) +
            3 * su * su * (endPos.y - ctrl2.y)
          const tz =
            3 * omt * omt * (ctrl1.z - p0Pos.z) +
            6 * omt * su * (ctrl2.z - ctrl1.z) +
            3 * su * su * (endPos.z - ctrl2.z)

          p.pos.set(x, y, z)
          p.dir.set(tx, ty, tz).normalize()
          p.bank = 0.45 * Math.sin(u * Math.PI)
          p.foldAmt = 0
          p.gearDown = false
          p.propRpm = 54
          p.status =
            p.id === 0 ? '착함 항로 진입 (1번기)' : '착함 간격 유지 (2번기)'
        }

        maxPropLevel = 0.85
        if (phaseTime >= dur) {
          phase = 'landing'
          phaseTime = 0
          touchdownFired = [false, false]
          if (!cutaway && !userCamOverride) {
            selectCamMode('deck', false)
          }
          setNotice('착함 시작! 1번기 · 2번기 순차 진입', 'good', 2.8)
        }
      } else if (phase === 'landing') {
        phaseTime += dt
        const t = phaseTime
        liftY = DECK_Y

        // Helper for smooth final approach & deck rollout
        const updateLandingPlane = (
          p: PlaneActor,
          localT: number,
          parkX: number,
          parkZ: number,
          idx: 0 | 1,
        ) => {
          if (localT < 0) {
            // Plane 1 still approaching from (-88, 16.5, 0) -> (-58, 11.2, 0)
            const preU = clamp((localT + 3.6) / 3.6, 0, 1)
            const x = lerp(-88, -58, preU)
            const y = lerp(16.5, 11.2, preU)
            p.pos.set(x, y, 0)
            p.dir.set(30, -5.3, 0).normalize()
            p.bank = wr.isRough ? Math.sin(simTime * 3.5) * 0.08 : 0
            p.gearDown = preU > 0.72
            p.foldAmt = 0
            p.propRpm = 50
            p.status = '착함 대기 · 간격 유지'
            return
          }

          if (localT < 3.4) {
            // Final glide slope (-58, 11.2, 0) -> touchdown (-12.6, DECK_Y, 0)
            const u = localT / 3.4
            const x = lerp(-58, LAND_TOUCH_X, u)
            const glideY = lerp(11.2, DECK_Y, Math.pow(u, 0.86))
            const flare = u > 0.78 ? smoothstep((u - 0.78) / 0.22) * 0.14 : 0
            const pitch = -0.14 * (1 - u) + flare
            const rock = wr.isRough
              ? Math.sin(simTime * 4.2 + idx * 2) * 0.09 * (1 - u)
              : 0
            // Blend smoothly into carrier deck frame near touchdown
            const deckBlend = smoothstep((u - 0.72) / 0.28)
            deckToWorld(
              x,
              glideY,
              0,
              Math.cos(pitch),
              Math.sin(pitch),
              0,
              tmpV1,
              tmpV2,
            )
            p.pos.set(x, glideY, 0).lerp(tmpV1, deckBlend)
            p.dir
              .set(Math.cos(pitch), Math.sin(pitch), 0)
              .normalize()
              .lerp(tmpV2, deckBlend)
              .normalize()
            p.bank = rock
            p.gearDown = true
            p.foldAmt = 0
            p.propRpm = lerp(48, 34, u)
            p.status = '최종 착함 접근!'
          } else if (localT < 5.7) {
            // Touchdown & arresting wire rapid deceleration + taxi to park spot
            if (!touchdownFired[idx]) {
              touchdownFired[idx] = true
              audio.touchdown()
              deckToWorld(LAND_TOUCH_X, DECK_Y + 0.08, 0, 1, 0, 0, tmpV1, tmpV2)
              for (let k = 0; k < 8; k++) {
                spawnParticle(
                  tmpV1.x + (Math.random() - 0.5) * 0.4,
                  tmpV1.y,
                  tmpV1.z + (Math.random() - 0.5) * 0.5,
                  -1.8 - Math.random() * 1.4,
                  0.45 + Math.random() * 0.6,
                  (Math.random() - 0.5) * 1.2,
                  0.65,
                  0.28,
                  0.95,
                  'vapor',
                )
              }
            }
            const u = (localT - 3.4) / 2.3
            const decel = easeOutCubic(u)
            const lx = lerp(LAND_TOUCH_X, parkX, decel)
            const lz = lerp(
              0,
              parkZ,
              smoothstep(clamp((u - 0.45) / 0.55, 0, 1)),
            )
            const yawShift =
              u > 0.45 && Math.abs(parkZ) > 0.05
                ? -0.06 * Math.sin(((u - 0.45) / 0.55) * Math.PI)
                : 0
            deckToWorld(
              lx,
              DECK_Y,
              lz,
              Math.cos(yawShift),
              0,
              Math.sin(yawShift),
              p.pos,
              p.dir,
            )
            p.bank = 0
            p.gearDown = true
            p.foldAmt = 0
            p.propRpm = lerp(34, 16, u)
            p.status = u < 0.5 ? '착함 성공 · 감속 중!' : '갑판 주기장 이동'
          } else {
            // Fold wings on deck
            const u = smoothstep((localT - 5.7) / 1.4)
            deckToWorld(parkX, DECK_Y, parkZ, 1, 0, 0, p.pos, p.dir)
            p.bank = 0
            p.gearDown = true
            p.foldAmt = u
            p.propRpm = lerp(16, 8, u)
            p.status = u < 1 ? '날개 접는 중' : '격납 대기 (갑판)'
          }
        }

        updateLandingPlane(planes[0], t, PARK_0_X, PARK_0_Z, 0)
        updateLandingPlane(planes[1], t - 3.6, PARK_1_X, 0, 1)

        maxPropLevel = Math.max(planes[0].propRpm, planes[1].propRpm) / 58
        if (t >= 10.9) {
          phase = 'maintenance'
          phaseTime = 0
          maintProgress = 0
          setNotice('전 기체 착함 완료! 격납고 입고 및 정비 시작', 'good', 2.6)
        }
      } else if (phase === 'maintenance') {
        phaseTime += dt
        const t = phaseTime
        const p0 = planes[0]
        const p1 = planes[1]

        // Plane 1 rolls onto elevator (0..1.5), descends (1.5..3.3), rolls into hangar (3.3..4.7)
        // Elevator rises empty (4.7..6.2)
        // Plane 0 rolls onto elevator (6.2..7.9), descends (7.9..9.6)
        // Maintenance & rearming (9.6..11.4)
        if (t < 1.5) {
          liftY = DECK_Y
          const u = smoothstep(t / 1.5)
          deckToWorld(
            lerp(PARK_1_X, LIFT_X, u),
            DECK_Y,
            0,
            1,
            0,
            0,
            p1.pos,
            p1.dir,
          )
          deckToWorld(PARK_0_X, DECK_Y, PARK_0_Z, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = lerp(8, 0, u)
          p0.propRpm = 6
          p1.status = '승강기 진입 중'
          p0.status = '격납 대기 (갑판)'
        } else if (t < 3.3) {
          if (t - dt < 1.5 && liftSoundCooldown <= 0) {
            audio.liftHum()
            liftSoundCooldown = 1.4
          }
          liftY = lerp(DECK_Y, HANGAR_Y, smoothstep((t - 1.5) / 1.8))
          deckToWorld(LIFT_X, liftY, 0, 1, 0, 0, p1.pos, p1.dir)
          deckToWorld(PARK_0_X, DECK_Y, PARK_0_Z, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = 0
          p0.propRpm = 5
          p1.status = '격납고 하강 중'
          p0.status = '격납 대기 (갑판)'
        } else if (t < 4.7) {
          liftY = HANGAR_Y
          const u = smoothstep((t - 3.3) / 1.4)
          deckToWorld(
            lerp(LIFT_X, HANGAR_WAIT_X, u),
            HANGAR_Y,
            0,
            1,
            0,
            0,
            p1.pos,
            p1.dir,
          )
          deckToWorld(PARK_0_X, DECK_Y, PARK_0_Z, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = 0
          p0.propRpm = 5
          p1.status = '격납고 정비 구역 이동'
          p0.status = '격납 대기 (갑판)'
        } else if (t < 6.2) {
          liftY = lerp(HANGAR_Y, DECK_Y, smoothstep((t - 4.7) / 1.5))
          deckToWorld(HANGAR_WAIT_X, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          deckToWorld(PARK_0_X, DECK_Y, PARK_0_Z, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = 0
          p0.propRpm = 4
          p1.status = '정비·재무장 진행'
          p0.status = '승강기 대기'
        } else if (t < 7.9) {
          liftY = DECK_Y
          const u = smoothstep((t - 6.2) / 1.7)
          deckToWorld(HANGAR_WAIT_X, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          deckToWorld(
            lerp(PARK_0_X, LIFT_X, u),
            DECK_Y,
            lerp(PARK_0_Z, 0, u),
            1,
            0,
            0,
            p0.pos,
            p0.dir,
          )
          p1.propRpm = 0
          p0.propRpm = lerp(4, 0, u)
          p1.status = '정비·재무장 진행'
          p0.status = '승강기 진입 중'
        } else if (t < 9.6) {
          if (t - dt < 7.9 && liftSoundCooldown <= 0) {
            audio.liftHum()
            liftSoundCooldown = 1.4
          }
          liftY = lerp(DECK_Y, HANGAR_Y, smoothstep((t - 7.9) / 1.7))
          deckToWorld(HANGAR_WAIT_X, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          deckToWorld(LIFT_X, liftY, 0, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = 0
          p0.propRpm = 0
          p1.status = '정비·재무장 진행'
          p0.status = '격납고 하강 중'
        } else {
          liftY = HANGAR_Y
          deckToWorld(HANGAR_WAIT_X, HANGAR_Y, 0, 1, 0, 0, p1.pos, p1.dir)
          deckToWorld(LIFT_X, HANGAR_Y, 0, 1, 0, 0, p0.pos, p0.dir)
          p1.propRpm = 0
          p0.propRpm = 0
          p1.status = '재무장 완료!'
          p0.status = '정비·재무장 중'
        }

        for (const p of planes) {
          p.foldAmt = 1
          p.gearDown = true
          p.bank = 0
        }
        maintProgress = clamp(t / 11.4, 0, 1)

        if (t >= 11.4) {
          phase = 'ready'
          phaseTime = 0
          maintProgress = 1
          if (targetHp <= 0) {
            targetHp = TARGET_MAX_HP
            damageSmokes.length = 0
          }
          audio.readyChime()
          setNotice('정비·재무장 완료! 다음 출격 준비 끝!', 'perfect', 2.8)
          if (!cutaway && !userCamOverride) {
            selectCamMode('overview', false)
          }
        }
      }

      // 4. Apply elevator height & beacon colors
      taiho.lift.position.y = liftY
      liftMoving = Math.abs(liftY - prevLiftY) > 0.0006
      beaconMat.color.setHex(
        liftMoving
          ? Math.sin(waterTime * 14) > 0
            ? 0xffb833
            : 0xff6233
          : liftY > DECK_Y - 0.05
            ? 0x5ff2be
            : 0xff8040,
      )

      // 5. Apply transforms & contract calls to both warplanes
      for (const p of planes) {
        p.propAngle += p.propRpm * dt
        p.rig.root.position.copy(p.pos)
        orientPlane(
          p.rig.root,
          p.dir,
          p.bank,
          tmpFwd,
          tmpRight,
          tmpUp,
          tmpBankRight,
          tmpBankUp,
          tmpMat,
        )
        p.rig.fold(p.foldAmt)
        if (p.payload) {
          p.payload.visible =
            phase === 'ready' ||
            phase === 'launch' ||
            phase === 'transit' ||
            phase === 'attack' ||
            (phase === 'strike' && !ordnances[p.id]?.launched)
        }
        p.rig.spin(p.propAngle)
        p.rig.gear(p.gearDown)
        p.propMat.opacity = clamp((p.propRpm - 18) / 42, 0, 0.34)
        p.propDisc.visible = p.propMat.opacity > 0.01
      }

      audio.setPropLevel(maxPropLevel, diveAudioPitch)

      // 6. Update persistent smoke plumes on damaged target ship
      for (let i = damageSmokes.length - 1; i >= 0; i--) {
        const ds = damageSmokes[i]
        ds.life -= dt
        if (ds.life <= 0) {
          damageSmokes.splice(i, 1)
          continue
        }
        ds.acc += dt
        if (ds.acc >= 0.16) {
          ds.acc = 0
          const wp = ds.local.clone().applyMatrix4(targetShip.root.matrixWorld)
          spawnParticle(
            wp.x + (Math.random() - 0.5) * 0.7,
            wp.y,
            wp.z + (Math.random() - 0.5) * 0.7,
            -0.9 + (Math.random() - 0.5) * 0.6,
            2.4 + Math.random() * 1.4,
            0.3 + (Math.random() - 0.5) * 0.6,
            2.1,
            1.2,
            4.2,
            'smoke',
          )
        }
      }

      // 7. Update impact wave & glare decay
      if (impactAge < 1.5) {
        impactAge += dt
        impact.y = impactAge
        impact.w = Math.max(0, 1 - impactAge / 1.35)
      } else {
        impact.w = 0
      }
      if (glarePower > 0) {
        glarePower = Math.max(0, glarePower - dt * 1.8)
        glare.w = glarePower
        blastLight.intensity = 90 * glarePower * glarePower
      } else {
        glare.w = 0
        blastLight.intensity = 0
      }

      // 8. Update pooled particles
      for (let i = 0; i < PARTICLE_CAP; i++) {
        const p = particles[i]
        if (!p.active) continue
        p.age += dt
        if (p.age >= p.life) {
          p.active = false
          particleSprites[i].visible = false
          continue
        }
        const u = p.age / p.life
        p.vel.y += p.gravity * dt
        p.pos.addScaledVector(p.vel, dt)
        if (p.kind === 'foam') p.pos.y = 0.16
        else if (p.kind === 'splash' && p.pos.y < 0.05) p.pos.y = 0.05

        const sp = particleSprites[i]
        sp.position.copy(p.pos)
        sp.scale.setScalar(lerp(p.size0, p.size1, u))

        const mat = particleMats[i]
        if (p.kind === 'fire') {
          mat.color.setRGB(1, lerp(0.82, 0.22, u), lerp(0.32, 0.03, u))
          mat.opacity = (1 - u) * 0.92
        } else if (p.kind === 'smoke') {
          const g = lerp(0.22, 0.14, u)
          mat.color.setRGB(g, g * 1.03, g * 1.08)
          mat.opacity =
            Math.sin(Math.min(1, u * 3) * Math.PI * 0.5) * (1 - u) * 0.68
        } else if (p.kind === 'splash') {
          mat.color.setHex(0xe8f9ff)
          mat.opacity = (1 - u) * 0.85
        } else if (p.kind === 'foam') {
          mat.color.setRGB(
            lerp(0.95, 0.32, u),
            lerp(0.99, 0.85, u),
            lerp(1.0, 0.88, u),
          )
          mat.opacity = (1 - u) * 0.82
        } else if (p.kind === 'flak') {
          if (u < 0.18) {
            mat.color.setHex(0xffb552)
            mat.opacity = 0.95
          } else {
            mat.color.setHex(0x282d33)
            mat.opacity = (1 - u) * 0.72
          }
        } else {
          // vapor
          mat.color.setHex(0xf2faff)
          mat.opacity = (1 - u) * 0.42
        }
      }

      // 9. Update AA tracers
      for (let i = 0; i < TRACER_CAP; i++) {
        const tr = tracers[i]
        if (!tr.active) continue
        tr.age += dt
        if (tr.age >= tr.life) {
          tr.active = false
          tracerMeshes[i].visible = false
          continue
        }
        tr.pos.addScaledVector(tr.vel, dt)
        tracerMeshes[i].position.copy(tr.pos)
      }
    }

    // Camera update (runs even when paused so OrbitControls stays completely responsive!)
    function updateCamera(dt: number) {
      const r = Math.max(1, 1.52 / Math.max(0.55, camera.aspect))

      if (camMode === 'follow') {
        const focus = tmpV1
          .copy(planes[0].pos)
          .add(planes[1].pos)
          .multiplyScalar(0.5)

        if (
          phase === 'strike' &&
          ordnances.some((o) => o.launched && !o.impacted)
        ) {
          // Blend focus toward target ship so torpedoes/bombs & impacts stay beautifully framed!
          focus.lerp(tmpV2.set(targetBoat.x, 3.5, targetBoat.z), 0.42)
        }

        if (!followFocusInit) {
          followPrevFocus.copy(focus)
          followFocusInit = true
        }

        if (camTransition > 0) {
          const leadDir = planes[0].dir.clone().setY(0)
          if (leadDir.lengthSq() < 0.01) leadDir.set(1, 0, 0)
          else leadDir.normalize()
          const followDist =
            currentKind === 'dive' && phase === 'attack' ? 18 : 15
          const followAlt =
            currentKind === 'dive' && phase === 'attack' ? 7.5 : 5.2
          desiredCamTarget.copy(focus)
          // Leave the lower part of the frame clear for the release gauge.
          if (currentKind === 'dive' && phase === 'attack') {
            desiredCamTarget.y -= 2.4
          }
          desiredCamPos
            .copy(focus)
            .addScaledVector(leadDir, -followDist * r)
            .add(new T.Vector3(0, followAlt * r, 5.5))
          const blend = 1 - Math.exp(-dt * 4.5)
          camera.position.lerp(desiredCamPos, blend)
          orbit.target.lerp(desiredCamTarget, blend)
          camTransition = Math.max(0, camTransition - dt * 0.45)
        } else {
          // Keep user's chosen orbit offset while tracking the moving squadron!
          const delta = tmpV3.copy(focus).sub(followPrevFocus)
          camera.position.add(delta)
          orbit.target.add(delta)
        }
        followPrevFocus.copy(focus)
      } else if (camTransition > 0) {
        if (camMode === 'overview') {
          setOverviewVectors(desiredCamPos, desiredCamTarget)
        } else if (camMode === 'deck') {
          desiredCamPos.set(-17.8 * r, 6.5 * r, -9.5 * r)
          desiredCamTarget.set(1.5, 2.4, 0)
        } else {
          // hangar cutaway close inspection (starboard side +Z)
          desiredCamPos.set(-3.2 * r, 4.3 * r, 12.2 * r)
          desiredCamTarget.set(-4.6, 1.75, 0)
        }
        const blend = 1 - Math.exp(-dt * 5.2)
        camera.position.lerp(desiredCamPos, blend)
        orbit.target.lerp(desiredCamTarget, blend)
        if (
          camera.position.distanceTo(desiredCamPos) < 0.12 &&
          orbit.target.distanceTo(desiredCamTarget) < 0.12
        ) {
          camTransition = 0
        }
      }

      orbit.update()

      // Update slanted 3D rain streaks in storm/typhoon
      const showRain = activeWeather === 'storm' || activeWeather === 'typhoon'
      rainLines.visible = showRain
      if (showRain) {
        const isTy = activeWeather === 'typhoon'
        rainMat.opacity = isTy ? 0.44 : 0.28
        const windX = isTy ? -10.5 : -4.2
        const windZ = isTy ? 4.4 : 1.8
        const posAttr = rainGeo.getAttribute('position') as T.BufferAttribute
        const arr = posAttr.array as Float32Array
        for (let i = 0; i < RAIN_COUNT; i++) {
          const rs = rainSeeds[i]
          if (!paused) {
            rs.y -= rs.speed * dt * (isTy ? 1.3 : 1.0)
            if (rs.y < 0) rs.y += 28
          }
          const bx = camera.position.x + rs.x
          const by = Math.max(0.2, camera.position.y - 10 + rs.y)
          const bz = camera.position.z + rs.z
          const k = i * 6
          arr[k] = bx
          arr[k + 1] = by
          arr[k + 2] = bz
          arr[k + 3] = bx + windX * 0.08
          arr[k + 4] = by - 1.35
          arr[k + 5] = bz + windZ * 0.08
        }
        posAttr.needsUpdate = true
      }
    }

    // Animation loop
    let rafId = 0
    let lastNow = performance.now()
    let hudAcc = 0

    function frame(now: number) {
      if (disposed) return
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (!paused) {
        stepSimulation(rawDt * speedMult)
      } else {
        audio.setPropLevel(0, 0)
      }

      updateCamera(rawDt)
      updateSea(
        waterTime,
        carrierBoat,
        targetBoat,
        'training',
        false,
        activeWeather,
        camera,
      )
      renderer.render(scene, camera)

      // Push React HUD updates smoothly (~18Hz or every frame during attack timing)
      hudAcc += rawDt
      if (phase === 'attack' || hudAcc >= 0.055) {
        hudAcc = 0
        const wr = WEATHER_RULES[activeWeather]
        setHud({
          phase,
          kind: currentKind,
          weather: activeWeather,
          camMode,
          cutaway,
          paused,
          speedMult,
          muted,
          liftY,
          liftMoving,
          planeStates: [planes[0].status, planes[1].status],
          targetHp,
          targetMaxHp: TARGET_MAX_HP,
          sortieCount,
          totalScore,
          maintProgress,
          attackCursor,
          attackTimeLeft: Math.max(0, ATTACK_WINDOW - phaseTime),
          attackWindowTotal: ATTACK_WINDOW,
          perfectHalfWidth: wr.perfectHalf,
          goodHalfWidth: wr.goodHalf,
          lastResult,
          noticeText,
          noticeTone,
        })
      }

      rafId = requestAnimationFrame(frame)
    }

    rafId = requestAnimationFrame(frame)

    return () => {
      disposed = true
      ctrlRef.current = null
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      orbit.removeEventListener('start', onOrbitStart)
      orbit.dispose()
      audio.dispose()
      clearOrdnances()
      for (const p of planes) {
        scene.remove(p.rig.root)
        disposeObject3D(p.rig.root, sharedMaterials)
      }
      planes.length = 0
      damageSmokes.length = 0
      disposeObject3D(scene, sharedMaterials)
      spriteTex.dispose()
      scene.clear()
      renderer.renderLists.dispose()
      renderer.dispose()
    }
  }, [])

  const wr = WEATHER_RULES[hud.weather]
  const liftPct = clamp(
    ((hud.liftY - HANGAR_Y) / (DECK_Y - HANGAR_Y)) * 100,
    0,
    100,
  )
  const curPhaseRank = PHASE_ORDER[hud.phase]

  return (
    <div className="carrier-ops">
      <canvas ref={canvasRef} className="carrier-canvas" />
      <div className="carrier-vignette" />

      <div className="carrier-hud">
        {/* Top Bar */}
        <div className="carrier-top">
          <div className="carrier-brand-group">
            <div className="carrier-title-card">
              <div className="carrier-crest">
                <Anchor size={24} />
              </div>
              <div className="carrier-title-text">
                <h1>다이호 항공모함 출격 훈련</h1>
                <span>항공모함 발함 · 착함 훈련</span>
              </div>
            </div>

            <button
              type="button"
              className={`carrier-weather-btn w-${hud.weather}`}
              title="훈련 날씨 전환"
              onClick={() => ctrlRef.current?.cycleWeather()}
            >
              {hud.weather === 'clear' ? (
                <CloudSun size={20} />
              ) : hud.weather === 'fog' ? (
                <CloudFog size={20} />
              ) : hud.weather === 'storm' ? (
                <CloudRain size={20} />
              ) : (
                <CloudLightning size={20} />
              )}
              <span>
                {wr.label}
                <em className="w-cue"> · {wr.shortCue}</em>
              </span>
            </button>
          </div>

          <div className="carrier-top-right">
            <div className="carrier-score-pill">
              <Award size={20} color="#ffcf68" />
              <span className="score-sorties">출격 {hud.sortieCount}회</span>
              <span className="sep">|</span>
              <strong>{hud.totalScore}점</strong>
            </div>

            <button
              type="button"
              className={hud.speedMult === 2 ? 'is-active' : ''}
              title="진행 속도 전환"
              onClick={() => ctrlRef.current?.toggleSpeed()}
            >
              <FastForward size={20} />
              <span>{hud.speedMult}x</span>
            </button>

            <button
              type="button"
              className={hud.paused ? 'is-active' : ''}
              title={hud.paused ? '계속하기' : '일시정지'}
              onClick={() => ctrlRef.current?.togglePause()}
            >
              {hud.paused ? <Play size={20} /> : <Pause size={20} />}
              <span className="carrier-pause-label">
                {hud.paused ? '계속' : '정지'}
              </span>
            </button>

            <button
              type="button"
              title={hud.muted ? '소리 켜기' : '음소거'}
              onClick={() => ctrlRef.current?.toggleMute()}
            >
              {hud.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>

            <button
              type="button"
              className="carrier-close-btn"
              onClick={onClose}
            >
              <X size={20} />
              <span>닫기</span>
            </button>
          </div>
        </div>

        {/* Middle Layer: Camera Controls (Left), Notices (Center), Live Telemetry (Right) */}
        <div className="carrier-middle">
          <div className="carrier-cam-stack">
            <button
              type="button"
              className={hud.camMode === 'overview' ? 'is-active' : ''}
              onClick={() => ctrlRef.current?.setCamMode('overview')}
            >
              <Compass size={20} />
              <span>전경 시점</span>
            </button>

            <button
              type="button"
              className={hud.camMode === 'deck' ? 'is-active' : ''}
              onClick={() => ctrlRef.current?.setCamMode('deck')}
            >
              <Eye size={20} />
              <span>비행갑판</span>
            </button>

            <button
              type="button"
              className={hud.cutaway ? 'is-cutaway' : ''}
              onClick={() => ctrlRef.current?.toggleCutaway()}
            >
              <Layers size={20} />
              <span>{hud.cutaway ? '격납고 닫기' : '격납고 단면'}</span>
            </button>

            <button
              type="button"
              className={hud.camMode === 'follow' ? 'is-active' : ''}
              onClick={() => ctrlRef.current?.setCamMode('follow')}
            >
              <Plane size={20} />
              <span>편대 추적</span>
            </button>

            {hud.cutaway && (
              <div className="carrier-cutaway-badge">
                격납고 개방 중
                <br />
                {hud.liftMoving
                  ? '승강기 작동 중!'
                  : liftPct > 85
                    ? '승강기: 갑판 위치'
                    : '승강기: 격납고 위치'}
              </div>
            )}
          </div>

          <div className="carrier-center-notices">
            {hud.paused && (
              <button
                type="button"
                className="carrier-paused-pill"
                onClick={() => ctrlRef.current?.togglePause()}
              >
                <Play size={18} />
                <span>일시정지 · 3D 화면 자유 관찰 중 (눌러서 계속)</span>
              </button>
            )}

            {hud.noticeText && (
              <div className={`carrier-banner tone-${hud.noticeTone}`}>
                {hud.noticeText}
              </div>
            )}

            {hud.lastResult &&
              (hud.phase === 'return' ||
                hud.phase === 'landing' ||
                hud.phase === 'maintenance') && (
                <div className={`carrier-banner tone-${hud.lastResult.tone}`}>
                  {hud.lastResult.label} · {hud.lastResult.detail} (+
                  {hud.lastResult.points}점)
                </div>
              )}
          </div>

          <div className="carrier-telemetry">
            <div className="carrier-phase-head">
              <span className="carrier-phase-tag">작전 단계</span>
              <span className="carrier-phase-name">
                {PHASE_LABELS[hud.phase]}
              </span>
            </div>

            <div className="carrier-plane-list">
              <div className="carrier-plane-row">
                <span className="p-name">1번기</span>
                <span className="p-state">{hud.planeStates[0]}</span>
              </div>
              <div className="carrier-plane-row">
                <span className="p-name">2번기</span>
                <span className="p-state">{hud.planeStates[1]}</span>
              </div>
            </div>

            <div className="carrier-meter">
              <div className="carrier-meter-head">
                <span>승강기 높이</span>
                <em>
                  {hud.liftMoving
                    ? '작동 중'
                    : liftPct > 85
                      ? '갑판'
                      : '격납고'}
                </em>
              </div>
              <div className="carrier-bar-track">
                <div
                  className="carrier-bar-fill lift"
                  style={{ width: `${liftPct}%` }}
                />
              </div>
            </div>

            <div className="carrier-meter">
              <div className="carrier-meter-head enemy">
                <span>
                  <Ship
                    size={14}
                    style={{ verticalAlign: '-2px', marginRight: 4 }}
                  />
                  표적 전함
                </span>
                <em>
                  {hud.targetHp} / {hud.targetMaxHp}
                </em>
              </div>
              <div className="carrier-bar-track">
                <div
                  className="carrier-bar-fill enemy"
                  style={{
                    width: `${(hud.targetHp / hud.targetMaxHp) * 100}%`,
                  }}
                />
              </div>
            </div>

            {hud.phase === 'maintenance' && (
              <div className="carrier-meter">
                <div className="carrier-meter-head">
                  <span>
                    <Wrench
                      size={14}
                      style={{ verticalAlign: '-2px', marginRight: 4 }}
                    />
                    정비 · 재무장
                  </span>
                  <em>{Math.round(hud.maintProgress * 100)}%</em>
                </div>
                <div className="carrier-bar-track">
                  <div
                    className="carrier-bar-fill maint"
                    style={{ width: `${hud.maintProgress * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Interactive Command Area */}
        <div className="carrier-bottom">
          {hud.phase === 'ready' && (
            <>
              <div className="carrier-hint-chip">
                화면을 드래그해 회전 · 두 손가락으로 확대/이동 · 함재기를 고르고
                출격하세요!
              </div>
              <div className="carrier-launch-dock">
                <div className="carrier-kind-group">
                  <button
                    type="button"
                    className={`carrier-kind-btn ${hud.kind === 'torpedo' ? 'is-active' : ''}`}
                    onClick={() => ctrlRef.current?.setKind('torpedo')}
                  >
                    <span className="k-title">
                      <Navigation size={20} />
                      뇌격기
                    </span>
                    <span className="k-desc">저고도 수중 어뢰 공격</span>
                  </button>

                  <button
                    type="button"
                    className={`carrier-kind-btn ${hud.kind === 'dive' ? 'is-active' : ''}`}
                    onClick={() => ctrlRef.current?.setKind('dive')}
                  >
                    <span className="k-title">
                      <Target size={20} />
                      급강하 폭격기
                    </span>
                    <span className="k-desc">고고도 급강하 폭탄 투하</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="carrier-sortie-btn"
                  onClick={() => ctrlRef.current?.startSortie()}
                >
                  <Plane size={26} />
                  <span>출격</span>
                </button>
              </div>
            </>
          )}

          {hud.phase === 'attack' && (
            <div className="carrier-attack-dock">
              <div className="carrier-attack-top">
                <span className="carrier-attack-title">
                  {hud.kind === 'torpedo'
                    ? '어뢰 조준! 중앙 황금 구역에 맞춰 누르세요!'
                    : '급강하 조준! 중앙 황금 구역에 맞춰 누르세요!'}
                </span>
                <span
                  className={`carrier-attack-cue ${wr.isRough ? 'warn' : ''}`}
                >
                  {wr.cue}
                </span>
              </div>

              <div className="carrier-gauge-wrap">
                <div
                  className="carrier-gauge-good"
                  style={{
                    left: `${50 - hud.goodHalfWidth * 50}%`,
                    width: `${hud.goodHalfWidth * 100}%`,
                  }}
                />
                <div
                  className="carrier-gauge-perfect"
                  style={{
                    left: `${50 - hud.perfectHalfWidth * 50}%`,
                    width: `${hud.perfectHalfWidth * 100}%`,
                  }}
                />
                <div className="carrier-gauge-center-line" />
                <div
                  className="carrier-gauge-needle"
                  style={{ left: `${50 + hud.attackCursor * 50}%` }}
                />
              </div>

              <div className="carrier-attack-actions">
                <button
                  type="button"
                  className="carrier-drop-btn"
                  onClick={() => ctrlRef.current?.triggerAttack()}
                >
                  <Crosshair size={26} />
                  <span>
                    {hud.kind === 'torpedo' ? '어뢰 투하' : '폭탄 투하'}
                  </span>
                </button>
                <div className="carrier-assist-box">
                  자동 보조
                  <strong>{hud.attackTimeLeft.toFixed(1)}초</strong>
                </div>
              </div>
            </div>
          )}

          {hud.phase !== 'ready' && hud.phase !== 'attack' && (
            <div className="carrier-timeline-dock">
              {TIMELINE_STEPS.map((st) => {
                const rank = PHASE_ORDER[st.id]
                const cls =
                  hud.phase === st.id ||
                  (st.id === 'strike' && hud.phase === 'return')
                    ? 'is-now'
                    : curPhaseRank > rank
                      ? 'is-done'
                      : ''
                return (
                  <span key={st.id} className={`carrier-step-chip ${cls}`}>
                    {st.label}
                  </span>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
