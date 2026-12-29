import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  Anchor,
  BookOpen,
  Compass,
  Layers,
  Pause,
  Play,
  Plane,
  RotateCcw,
  Ship,
  X,
} from 'lucide-react'
import {
  createShip,
  aircraft,
  HULL_PROFILES,
  hullHalfWidthAt,
  SHIP_SPECS,
  type ShipModel,
} from './ship'
import { SHIP_STATS, SURFACE_SHIPS, type ShipClass } from './sim'
import {
  CARRIER_DECKS,
  CARRIER_SPECS,
  createCarrier,
  createWarplane,
  type CarrierId,
  type CarrierModel,
  type WarplaneFaction,
} from './taiho'
import './museum.css'

type ExhibitTab = 'surface' | 'carrier'
type MuseumMode = 'scale' | 'underwater' | 'cutaway' | 'walk'
type ScaleFocus = 'overview' | 'human-gun' | 'bow-diff' | 'beam'
type CarrierFocus = 'overview' | 'elevators' | 'human-plane' | 'hangars'
type CarrierLiftStatus = 'deck' | 'moving-down' | 'hangar' | 'moving-up'
type UnderwaterEnv = 'drydock' | 'water'
type UnderwaterFocus = 'full' | 'props' | 'bow'
type CutawayZoneId =
  'armor' | 'ammo-fore' | 'boiler' | 'engine' | 'crew' | 'steering'
type WalkStopId = 'bow' | 'turret' | 'bridge' | 'stern'
// Carriers have their own exhibit; the surface hall never builds or selects one
type SurfaceShip = Exclude<ShipClass, CarrierId>
type DetailedShip = 'iowa' | 'bismarck'

interface MuseumProps {
  ship: ShipClass
  onClose: () => void
  initialExhibit?: ExhibitTab
}

interface PinItem {
  id: string
  label: string
  worldPos: T.Vector3
  kind: 'cutaway' | 'underwater' | 'scale' | 'carrier'
}

interface CameraGoal {
  pos: T.Vector3
  target: T.Vector3
}

interface FreeRect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
  cx: number
  cy: number
}

interface CutawayZoneMeta {
  id: CutawayZoneId
  label: string
  title: string
  desc: string
  fact: string
  pos: [number, number, number]
  camOffset: [number, number, number]
}

interface WalkStopMeta {
  id: WalkStopId
  label: string
  t: number
  lookYaw: number
  lookPitch: number
  title: string
  desc: string
  fact: string
}

// Ship models in ship.ts span x in [-16, 16] (32 scene units).
// Map Iowa (270.4m) to 32 units so 1 scene unit = 8.45 meters universally.
const MODEL_LEN = 32
const IOWA_LEN_M = SHIP_SPECS.iowa.lengthM
const BISMARCK_LEN_M = SHIP_SPECS.bismarck.lengthM
const MONTANA_LEN_M = SHIP_SPECS.montana.lengthM
const MAX_SURFACE_LEN_M = Math.max(IOWA_LEN_M, MONTANA_LEN_M)
const UNITS_PER_METER = MODEL_LEN / IOWA_LEN_M
const SURFACE_RULER_LEN_U = MAX_SURFACE_LEN_M * UNITS_PER_METER
const HUMAN_HEIGHT_M = 1.65
const HUMAN_HEIGHT_U = HUMAN_HEIGHT_M * UNITS_PER_METER
const EYE_HEIGHT_M = 1.56
const EYE_HEIGHT_U = EYE_HEIGHT_M * UNITS_PER_METER

// Carrier comparison layout (true scale at 32 / 270.4 units/meter)
const MUSEUM_CARRIERS: readonly CarrierId[] = ['shinano', 'wasp', 'taiho']
const CARRIER_RULER_Z = -3.1
const CARRIER_LIFT_CYCLE_S = 6.4

function isCarrierId(kind: ShipClass): kind is CarrierId {
  return kind === 'wasp' || kind === 'taiho' || kind === 'shinano'
}

function isSurfaceShip(kind: ShipClass): kind is SurfaceShip {
  return !isCarrierId(kind)
}

const MUSEUM_SURFACE_SHIPS: readonly SurfaceShip[] =
  SURFACE_SHIPS.filter(isSurfaceShip)

// ship.ts builds every surface hull at true scale except Bismarck (32 units);
// Montana normalizes against its true 280.8m length regardless of hull halfLength.
function shipScale(kind: ShipClass): number {
  if (isCarrierId(kind)) return carrierScale(kind)
  if (kind === 'bismarck') return BISMARCK_LEN_M / IOWA_LEN_M
  if (kind === 'montana') {
    return (
      (MONTANA_LEN_M * UNITS_PER_METER) /
      (HULL_PROFILES.montana.halfLength * 2)
    )
  }
  return 1.0
}

function shipSternAlignX(kind: ShipClass): number {
  return -16 + HULL_PROFILES[kind].halfLength * shipScale(kind)
}

function hasDetailedInterior(kind: ShipClass): kind is DetailedShip {
  return kind === 'iowa' || kind === 'bismarck'
}

// Lane of each ship in its own exhibit: A team on -Z and B team on +Z of the surface ruler,
// and the three carriers side by side in the carrier hall (Wasp outermost, so its port lift shows)
const SCALE_SHIP_Z: Record<ShipClass, number> = {
  montana: -4.6,
  iowa: -10.8,
  washington: -16.6,
  tiger: -21.2,
  bismarck: 4.5,
  fuso: 10.3,
  mizuho: 15.1,
  asashio: 18.8,
  wasp: -8.6,
  shinano: 2.2,
  taiho: 9.0,
}

// Deck spot (ship-local x, z) for the 1.65m human: beside the main turret, or on the flight deck
const SCALE_HUMAN_XZ: Record<ShipClass, [number, number]> = {
  iowa: [9.6, 1.18],
  washington: [7.6, 1.2],
  tiger: [5.6, 0.72],
  bismarck: [10.55, 1.2],
  mizuho: [7.4, 0.62],
  asashio: [3.8, 0.44],
  fuso: [7.7, 1.18],
  montana: [9.8, 1.28],
  wasp: [1.35, -1.12],
  taiho: [1.15, -1.12],
  shinano: [1.15, -1.45],
}

// Bulbous bow push along x and z
const BOW_BULB: Record<ShipClass, [number, number]> = {
  iowa: [0.34, 0.12],
  washington: [0.26, 0.1],
  bismarck: [0.16, 0.06],
  tiger: [0.09, 0.035],
  asashio: [0.04, 0.015],
  mizuho: [0.05, 0.02],
  fuso: [0.12, 0.045],
  montana: [0.34, 0.12],
  // taiho.ts lofts complete carrier hulls, bow included
  wasp: [0, 0],
  taiho: [0, 0],
  shinano: [0, 0],
}

const PROPULSION_TEXT: Record<
  ShipClass,
  { pin: string; title: string; desc: string }
> = {
  iowa: {
    pin: '4축 프로펠러 · 쌍타',
    title: '4개의 거대한 청동 프로펠러와 쌍타',
    desc: '아이오와 뒤쪽에는 4개의 청동 프로펠러(바깥쪽 4날, 안쪽 5날)와 나란히 선 2개의 큰 방향타가 있어 고속에서도 민첩하게 선회해요.',
  },
  washington: {
    pin: '4축 프로펠러 · 쌍타',
    title: '4개의 청동 프로펠러와 나란한 쌍타',
    desc: '워싱턴은 4개의 청동 프로펠러로 28노트를 냈어요. 안쪽 프로펠러 바로 뒤에 방향타 2개가 나란히 있어 물살을 받아 배를 돌려요.',
  },
  bismarck: {
    pin: '3축 프로펠러 · 경사 쌍타',
    title: '3개의 청동 프로펠러와 경사 쌍타',
    desc: '비스마르크는 중앙과 양옆에 3개의 3날 청동 프로펠러가 있고, 살짝 기울어진 2개의 방향타로 5만 톤 선체를 조종해요.',
  },
  tiger: {
    pin: '4축 순양함 프로펠러 · 중앙타',
    title: '순양함 4축 청동 프로펠러와 중앙타',
    desc: 'HMS 타이거는 영국 경순양함 특유의 4축 청동 프로펠러와 중앙의 큰 방향타로 31.5노트 속도를 냈어요.',
  },
  asashio: {
    pin: '2축 고속 프로펠러 · 중앙타',
    title: '고속 구축함 2축 프로펠러와 중앙타',
    desc: '아사시오는 날렵한 구축함 선체 아래 2개의 고속 청동 프로펠러와 중앙 방향타를 갖춰 35노트로 빠르게 달렸어요.',
  },
  mizuho: {
    pin: '2축 프로펠러 · 중앙타',
    title: '디젤 엔진이 돌리는 2축 프로펠러와 중앙타',
    desc: '미즈호는 증기 터빈 대신 디젤 엔진으로 2개의 프로펠러를 돌려 22노트로 달렸어요. 날씬한 선체 끝에는 방향타가 있어 배의 방향을 바꿔요. 전시 모형은 가운데 방향타 하나로 단순하게 표현했어요.',
  },
  wasp: {
    pin: '4축 프로펠러',
    title: '4개의 프로펠러로 33노트',
    desc: '와스프는 증기 터빈으로 4개의 프로펠러를 돌려 33노트로 달렸어요.',
  },
  taiho: {
    pin: '4축 프로펠러',
    title: '4개의 프로펠러로 33노트',
    desc: '다이호는 증기 터빈으로 4개의 프로펠러를 돌려 33노트로 달렸어요.',
  },
  shinano: {
    pin: '4축 프로펠러',
    title: '야마토 선체를 미는 4개의 프로펠러',
    desc: '시나노는 야마토급 전함의 넓은 선체를 4개의 프로펠러로 밀어 27노트를 내도록 만들어졌어요.',
  },
  fuso: {
    pin: '4축 프로펠러 · 중앙타',
    title: '4개의 청동 프로펠러와 추진축',
    desc: '후소는 4개의 청동 프로펠러로 묵직한 전함 선체를 밀어 24.5노트로 항해했어요. 함미 아래 4개의 추진축과 방향타가 배치돼 있어요.',
  },
  montana: {
    pin: '4축 프로펠러 · 쌍타',
    title: '4개의 청동 프로펠러와 쌍타 (계획 설계)',
    desc: '몬태나는 4개의 청동 프로펠러와 나란한 2개의 방향타로 거대한 6만 톤급 선체를 28노트로 밀도록 설계됐어요. 실제로 건조되지는 못한 계획함이에요.',
  },
}

const MUSEUM_SHIP_LABELS: Record<ShipClass, string> = {
  iowa: '아이오와',
  washington: '워싱턴',
  tiger: 'HMS 타이거',
  bismarck: '비스마르크',
  asashio: '아사시오',
  mizuho: '미즈호',
  wasp: '와스프',
  taiho: '다이호',
  shinano: '시나노',
  fuso: '후소',
  montana: '몬태나',
}

// Planes, crew and plaques dressing each carrier (deck spots are carrier-local x, z)
const CARRIER_EXHIBIT: Record<
  CarrierId,
  {
    faction: WarplaneFaction
    deckPlane: [number, number]
    plaque: string
    accent: string
    lift: string
    deck: string
    armored: boolean
  }
> = {
  shinano: {
    faction: 'ijn',
    deckPlane: [2.2, -0.42],
    plaque: '야마토 선체 · 폭 36.3m',
    accent: '#ffd166',
    lift: '중앙 승강기',
    deck: '강철 장갑 갑판',
    armored: true,
  },
  wasp: {
    faction: 'usn',
    deckPlane: [2.4, -0.35],
    plaque: '목재 갑판 · 좌현 외측 승강기',
    accent: '#7be3ff',
    lift: '좌현 외측 승강기',
    deck: '목재 갑판',
    armored: false,
  },
  taiho: {
    faction: 'ijn',
    deckPlane: [2.2, -0.32],
    plaque: '강철 장갑 갑판 · 중앙 승강기',
    accent: '#ff9e7d',
    lift: '중앙 승강기',
    deck: '강철 장갑 갑판',
    armored: true,
  },
}

function carrierScale(id: CarrierId): number {
  return (
    (CARRIER_SPECS[id].lengthM * UNITS_PER_METER) /
    (CARRIER_DECKS[id].halfL * 2)
  )
}

function carrierXOffset(id: CarrierId): number {
  return -16 + CARRIER_DECKS[id].halfL * carrierScale(id)
}

function isSharedCarrierMaterial(mat: T.Material): boolean {
  const key = mat.customProgramCacheKey?.()
  return typeof key === 'string' && key.startsWith('naval-carrier-')
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = T.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function keelDepthAt(x: number, kind: ShipClass): number {
  const p = HULL_PROFILES[kind]
  const sternRise = smoothstep(p.sternCutStart, -p.halfLength + 0.05, x)
  const bowRise = smoothstep(p.bowRiseStart, p.halfLength - 0.05, x) * 0.42
  return T.MathUtils.lerp(
    p.maxKeelDepth,
    p.bottomY - 0.01,
    Math.max(sternRise, bowRise),
  )
}

// Zone and walk-stop ids for ships whose interior is not modelled yet; their text is never shown
function detailShip(kind: ShipClass): DetailedShip {
  return hasDetailedInterior(kind) ? kind : 'iowa'
}

function getCutawayZones(kind: DetailedShip): CutawayZoneMeta[] {
  const isIowa = kind === 'iowa'
  return [
    {
      id: 'armor',
      label: '집중방호 장갑',
      title: '집중방호 구역과 두꺼운 강철 장갑',
      desc: isIowa
        ? '아이오와는 배의 심장부(기관실·탄약고)를 기울어진 307mm 강철 장갑과 두꺼운 갑판 장갑으로 감싸 포탄을 튕겨 내도록 설계됐어요.'
        : '비스마르크는 320mm 두께의 수직 측면 주 장갑대와 거북등 모양의 경사 장갑 갑판으로 배의 핵심 구역을 단단히 보호했어요.',
      fact: '전함의 장갑판 한 장은 작은 자동차 여러 대를 합친 것보다 훨씬 무거워요!',
      pos: [isIowa ? 4.2 : 4.5, 0.32, 0.08],
      camOffset: [2.2, 2.2, 10.5],
    },
    {
      id: 'ammo-fore',
      label: '탄약고·양탄기',
      title: '전방 탄약고와 포탄 엘리베이터(양탄기)',
      desc: isIowa
        ? '16인치 주포탑 바로 아래 깊은 곳에 철갑탄과 장약을 안전하게 나눠 보관해요. 수직 양탄기를 타고 포탑까지 빠르게 올라가요.'
        : '38cm 안톤·브루노 포탑 아래에 거대한 포탄과 화약통이 보관돼 있어요. 방폭문을 거친 양탄기가 포탑으로 포탄을 올려줘요.',
      fact: isIowa
        ? '아이오와 16인치 철갑탄 한 발 무게는 약 1.2톤으로 경차 한 대와 비슷해요!'
        : '비스마르크 38cm 포탄 한 발 무게는 약 800kg으로 큰 말 한 마리보다 무거워요!',
      pos: [isIowa ? 7.6 : 8.4, -0.35, 0.08],
      camOffset: [2.6, 1.4, 9.2],
    },
    {
      id: 'boiler',
      label: '보일러실',
      title: '고압 증기를 만드는 보일러실',
      desc: '연돌(굴뚝) 바로 아래에서 기름을 태워 물을 아주 뜨거운 고압 증기로 끓여 내요. 이 증기가 거대한 터빈을 돌리는 힘이 돼요.',
      fact: isIowa
        ? '아이오와의 보일러 8기는 21만 마력이 넘는 힘을 내 33노트(시속 약 61km)로 달렸어요!'
        : '비스마르크의 보일러 12기는 약 15만 마력의 힘으로 5만 톤 선체를 30노트로 밀어줬어요!',
      pos: [isIowa ? 0.2 : -0.3, -0.45, 0.08],
      camOffset: [1.5, 1.5, 9.6],
    },
    {
      id: 'engine',
      label: '기관실·추진축',
      title: '증기 터빈 기관실과 긴 추진축',
      desc: '보일러에서 온 증기가 바람개비 같은 터빈 날개를 초고속으로 돌리고, 감속 기어와 긴 강철 축을 통해 배 뒤쪽 스크루를 돌려요.',
      fact: isIowa
        ? '아이오와는 4개의 긴 추진축이 배 뒤쪽 4개의 청동 프로펠러를 각각 돌려요.'
        : '비스마르크는 3개의 추진축이 중앙과 양옆 3개의 청동 프로펠러를 힘차게 돌려요.',
      pos: [isIowa ? -3.4 : -3.2, -0.5, 0.08],
      camOffset: [-1.4, 1.5, 9.6],
    },
    {
      id: 'crew',
      label: '지휘·생활 구역',
      title: '지휘 통제실과 승조원 생활 공간',
      desc: '함교 아래쪽 상부 갑판에는 레이더와 해도를 보며 작전을 짜는 공간과 수천 명의 승조원이 쉬고 식사하던 생활 구역이 있어요.',
      fact: '전함은 바다 위를 떠다니는 작은 도시 같아서 병원, 빵집, 이발소까지 갖추고 있었어요!',
      pos: [isIowa ? 2.1 : 2.9, 0.85, 0.08],
      camOffset: [2.4, 1.8, 9.2],
    },
    {
      id: 'steering',
      label: '후방 탄약고·조타실',
      title: '후방 주포 탄약고와 유압 조타기실',
      desc: '배 뒤쪽 주포 아래에도 탄약고가 있고, 가장 끝부분에는 거대한 두 개의 방향타를 힘차게 움직이는 유압 조타기가 들어 있어요.',
      fact: '방향타는 전함이 바다 위에서 왼쪽·오른쪽으로 부드럽게 방향을 틀게 해 주는 핸들 역할을 해요.',
      pos: [isIowa ? -10.8 : -10.2, -0.25, 0.08],
      camOffset: [-3.2, 1.6, 10.2],
    },
  ]
}

function getWalkStops(kind: DetailedShip): WalkStopMeta[] {
  const isIowa = kind === 'iowa'
  return [
    {
      id: 'bow',
      label: '함수 (뱃머리)',
      t: 0.02,
      lookYaw: Math.PI,
      lookPitch: 0.14,
      title: '함수 갑판에서 올려다본 전함',
      desc: '날카로운 뱃머리 끝에 서 있어요. 눈앞의 굵은 닻줄과 파도를 막아 주는 방파판 너머로 거대한 주포탑과 함교가 산처럼 솟아 있어요!',
      fact: '실제 키 약 1.65m 사람의 눈높이예요. 난간 바로 위로 드넓은 바다가 펼쳐져요.',
    },
    {
      id: 'turret',
      label: '주포탑 앞',
      t: 0.24,
      lookYaw: -2.25,
      lookPitch: 0.24,
      title: isIowa
        ? '16인치 3연장 주포탑 바로 옆'
        : '38cm 2연장 주포탑(안톤·브루노) 옆',
      desc: isIowa
        ? '머리 위로 길쭉한 16인치(40.6cm) 포신 세 개가 나란히 뻗어 있어요. 포탑 하나만 해도 작은 집 한 채만큼 크답니다!'
        : '짙은 회색 지붕을 얹은 비스마르크의 주포탑 바로 옆이에요. 양옆에 달린 광학 거리측정기 귀가 아주 독특해요.',
      fact: '고개를 위로 들어(위로 드래그) 하늘을 향해 뻗은 거대한 포신을 올려다보세요!',
    },
    {
      id: 'bridge',
      label: '함교 전망대',
      t: 0.49,
      lookYaw: 0.2,
      lookPitch: -0.1,
      title: isIowa
        ? '아이오와 함교 날개 전망대'
        : '비스마르크 제독 함교 전망대',
      desc: '높은 함교 옆 전망대에 올라왔어요! 함장과 항해사들이 넓은 바다와 앞쪽 주포탑을 한눈에 내려다보며 배를 지휘하던 자리예요.',
      fact: '여기서 위를 올려다보면 먼 바다를 탐지하는 격자형 레이더 마스트가 우뚝 서 있어요.',
    },
    {
      id: 'stern',
      label: '함미 (배꼬리)',
      t: 0.96,
      lookYaw: 0.08,
      lookPitch: 0.12,
      title: isIowa
        ? '함미 수상기 사출기와 크레인'
        : '함미 후방 주포와 깃발 갑판',
      desc: isIowa
        ? '배 맨 뒤쪽에는 정찰용 수상기를 하늘로 띄우던 사출기와 바다에서 비행기를 끌어올리는 격자 크레인이 놓여 있어요.'
        : '후방 주포(체자르·도라)를 지나 배 꼬리까지 걸어왔어요. 길고 넓은 티크 나무 갑판 위로 거대한 함교가 멀리 보여요.',
      fact: '함수에서 함미까지 걸어가면 실제 거리로 250~270m나 되는 긴 산책 코스예요!',
    },
  ]
}

function buildWalkCurve(kind: ShipClass): T.CatmullRomCurve3 {
  if (!hasDetailedInterior(kind)) {
    const p = HULL_PROFILES[kind]
    return new T.CatmullRomCurve3([
      new T.Vector3(p.halfLength * 0.7, p.deckSheer(p.halfLength * 0.7), 0),
      new T.Vector3(0, p.deckSheer(0), 0),
      new T.Vector3(-p.halfLength * 0.7, p.deckSheer(-p.halfLength * 0.7), 0),
    ])
  }
  const s = shipScale(kind)
  const sheerFn = HULL_PROFILES[kind].deckSheer
  const pts: [number, number, number][] =
    kind === 'iowa'
      ? [
          [14.3, sheerFn(14.3), 0.0],
          [12.7, sheerFn(12.7), 0.08],
          [10.9, sheerFn(10.9), 1.04],
          [8.9, sheerFn(8.9), 1.38],
          [6.35, 1.22, 1.48],
          [5.1, 1.65, 1.22],
          [4.45, 2.17, 0.9],
          [3.55, 3.04, 0.86],
          [2.1, 3.04, 0.86],
          [0.7, 2.95, 0.86],
          [-0.5, 2.17, 0.86],
          [-2.8, 2.17, 0.86],
          [-4.95, 2.98, 0.84],
          [-6.4, 2.17, 0.88],
          [-8.15, 1.22, 1.48],
          [-9.95, 1.22, 1.38],
          [-12.2, 1.22, 1.06],
          [-14.3, 1.22, 1.02],
        ]
      : [
          [14.4, sheerFn(14.4), 0.0],
          [13.1, sheerFn(13.1), 0.12],
          [11.35, sheerFn(11.35), 1.04],
          [9.95, 1.18, 1.24],
          [6.8, 1.18, 1.5],
          [4.85, 1.74, 1.15],
          [4.35, 2.05, 1.02],
          [3.65, 2.96, 0.98],
          [2.25, 2.96, 0.98],
          [0.4, 2.65, 0.96],
          [-1.3, 2.75, 0.94],
          [-2.4, 2.92, 0.92],
          [-4.15, 3.05, 0.92],
          [-5.6, 1.74, 1.18],
          [-6.8, 1.18, 1.54],
          [-10.0, 1.18, 1.38],
          [-12.1, 1.18, 0.86],
          [-13.4, 1.18, 0.0],
        ]
  return new T.CatmullRomCurve3(
    pts.map(([x, y, z]) => new T.Vector3(x * s, y * s, z * s)),
    false,
    'catmullrom',
    0.35,
  )
}

function createHullRedTexture(
  kind: ShipClass,
  ownedTextures: Set<T.Texture>,
): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  if (kind === 'bismarck') {
    g.addColorStop(0, '#5a241f')
    g.addColorStop(0.22, '#792b24')
    g.addColorStop(0.7, '#6b231d')
    g.addColorStop(1, '#4c1814')
  } else {
    g.addColorStop(0, '#682f28')
    g.addColorStop(0.22, '#8b2f27')
    g.addColorStop(0.7, '#79261f')
    g.addColorStop(1, '#541a15')
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 256)
  // Subtle hull plate courses and vertical weld seams.
  let seed = kind === 'bismarck' ? 401 : 610
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < 256; y += 32) {
    for (let x = -Math.floor(rand() * 80); x < 1024; x += 92) {
      ctx.fillStyle =
        rand() < 0.5 ? 'rgba(20,6,6,0.14)' : 'rgba(255,190,165,0.08)'
      ctx.fillRect(x, y, 92, 32)
      ctx.fillStyle = 'rgba(24,8,8,0.28)'
      ctx.fillRect(x, y, 92, 1.5)
      ctx.fillRect(x, y, 1.2, 32)
    }
  }
  // White draft marks near bow and stern.
  ctx.fillStyle = 'rgba(240, 245, 248, 0.72)'
  ctx.font = 'bold 11px sans-serif'
  for (const mx of [78, 934]) {
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(mx, 26 + i * 48, 12, 2)
      ctx.fillText(String(10 - i * 2) + 'M', mx + 15, 31 + i * 48)
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  tex.anisotropy = 4
  ownedTextures.add(tex)
  return tex
}

function createRulerTexture(ownedTextures: Set<T.Texture>): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0d2336'
  ctx.fillRect(0, 0, 2048, 256)
  // Subtle blueprint stripes
  ctx.fillStyle = '#14334c'
  ctx.fillRect(0, 0, 2048, 22)
  ctx.fillRect(0, 234, 2048, 22)
  ctx.fillStyle = 'rgba(255, 209, 102, 0.45)'
  ctx.fillRect(0, 22, 2048, 3)
  ctx.fillRect(0, 231, 2048, 3)

  const pxPerM = 2048 / MAX_SURFACE_LEN_M
  for (let m = 0; m <= 280; m += 5) {
    const x = m * pxPerM
    const major = m % 50 === 0
    const mid = m % 10 === 0
    const tickH = major ? 62 : mid ? 36 : 18
    ctx.fillStyle = major
      ? '#ffd166'
      : mid
        ? '#8cd8f5'
        : 'rgba(140,216,245,0.45)'
    ctx.fillRect(x - (major ? 2.5 : 1), 25, major ? 5 : 2, tickH)
    ctx.fillRect(x - (major ? 2.5 : 1), 231 - tickH, major ? 5 : 2, tickH)
    if (major) {
      ctx.fillStyle = '#fff5d4'
      ctx.font = '900 44px "Malgun Gothic", sans-serif'
      // Numbers step aside where a ship mark stands close to their tick
      const align =
        m === 0 || m === 200 ? 'left' : m === 250 ? 'right' : 'center'
      ctx.textAlign = align
      ctx.fillText(
        `${m}m`,
        align === 'left' ? x + 8 : align === 'right' ? x - 12 : x,
        144,
      )
    }
  }
  // Exact 8-ship length marks. Each label clears the ticks behind it and neighboring marks.
  const marks: [
    ShipClass,
    string,
    string,
    number,
    number,
    'left' | 'right',
  ][] = [
    ['asashio', '아사시오', '#ffd166', 24, 205, 'right'],
    ['tiger', '타이거', '#6cf0c2', 24, 82, 'right'],
    ['mizuho', '미즈호', '#ffb3d1', 22, 205, 'right'],
    ['fuso', '후소', '#f7b267', 23, 82, 'right'],
    ['washington', '워싱턴', '#a9c8ff', 22, 82, 'left'],
    ['bismarck', '비스마르크', '#ff9878', 22, 212, 'right'],
    ['iowa', '아이오와', '#7be3ff', 21, 82, 'right'],
  ]
  for (const [id, name, color, size, y, align] of marks) {
    const x = SHIP_SPECS[id].lengthM * pxPerM
    const text = `${SHIP_SPECS[id].lengthM.toFixed(1)}m ${name}`
    ctx.font = `900 ${size}px "Malgun Gothic", sans-serif`
    const w = ctx.measureText(text).width
    const tx = align === 'left' ? x + 8 : x - (id === 'bismarck' ? 16 : 8)
    ctx.fillStyle = '#0d2336'
    ctx.fillRect(
      (align === 'left' ? tx : tx - w) - 4,
      y < 128 ? 25 : y - size,
      w + 8,
      y < 128 ? y - 17 : 231 - y + size,
    )
    ctx.fillStyle = color
    ctx.fillRect(x - 3, 25, 6, 206)
    ctx.textAlign = align
    ctx.fillText(text, tx, y)
  }

  // New longest ship (280.8m Montana) in two clean lines at the right end
  ctx.fillStyle = '#0d2336'
  ctx.fillRect(1934, 140, 108, 91)
  ctx.fillStyle = '#ffe066'
  ctx.fillRect(2042, 25, 6, 206)
  ctx.font = '900 24px "Malgun Gothic", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`${MONTANA_LEN_M.toFixed(1)}m`, 2034, 174)
  ctx.fillText('몬태나', 2034, 206)

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  ownedTextures.add(tex)
  return tex
}

function createCarrierRulerTexture(
  ownedTextures: Set<T.Texture>,
): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0d2336'
  ctx.fillRect(0, 0, 2048, 256)
  ctx.fillStyle = '#14334c'
  ctx.fillRect(0, 0, 2048, 22)
  ctx.fillRect(0, 234, 2048, 22)
  ctx.fillStyle = 'rgba(255, 209, 102, 0.45)'
  ctx.fillRect(0, 22, 2048, 3)
  ctx.fillRect(0, 231, 2048, 3)

  // Mapped for the port (-Z) hero camera where stern (0m, x=-16) sits on the right
  // and bow (+270.4m, x=+16) sits on the left so all numbers read upright left-to-right.
  const pxPerM = 2048 / IOWA_LEN_M
  const mToX = (m: number) => 2048 - m * pxPerM

  for (let m = 0; m <= 270; m += 5) {
    const x = mToX(m)
    const major = m % 50 === 0
    const mid = m % 10 === 0
    const tickH = major ? 62 : mid ? 36 : 18
    ctx.fillStyle = major
      ? '#ffd166'
      : mid
        ? '#8cd8f5'
        : 'rgba(140,216,245,0.45)'
    ctx.fillRect(x - (major ? 2.5 : 1), 25, major ? 5 : 2, tickH)
    ctx.fillRect(x - (major ? 2.5 : 1), 231 - tickH, major ? 5 : 2, tickH)
    if (major) {
      ctx.fillStyle = '#fff5d4'
      ctx.font = '900 44px "Malgun Gothic", sans-serif'
      ctx.textAlign = m === 0 ? 'right' : 'center'
      ctx.fillText(
        `${m}m`,
        m === 0 ? x - 8 : m === 250 ? x - 8 : x,
        144,
      )
    }
  }

  // Exact 260.6m Taiho, 265.8m Wasp & 266.0m Shinano markers. Taiho is labelled beside its own end
  // post. Wasp and Shinano differ by only 0.2m, so their marks touch: both labels sit inboard of
  // the yellow end posts, cleanly clear of both the 250m and 200m numbers, with leaders back to the mark.
  ctx.font = '900 32px "Malgun Gothic", sans-serif'
  ctx.textAlign = 'left'
  const markLabel = (id: CarrierId) =>
    `${CARRIER_SPECS[id].lengthM.toFixed(1)}m ${CARRIER_SPECS[id].name}`
  const inboardX = 246

  const taihoX = mToX(CARRIER_SPECS.taiho.lengthM)
  ctx.fillStyle = '#0d2336'
  ctx.fillRect(taihoX, 25, ctx.measureText(markLabel('taiho')).width + 22, 65)
  ctx.fillRect(28, 158, 444, 73)
  ctx.fillStyle = CARRIER_EXHIBIT.taiho.accent
  ctx.fillRect(taihoX - 1, 25, 4, 80)
  ctx.fillText(markLabel('taiho'), taihoX + 14, 72)

  // [id, text baseline, leader height]
  const longRows: [CarrierId, number, number][] = [
    ['shinano', 142, 172],
    ['wasp', 214, 202],
  ]
  for (const [id, y, leadY] of longRows) {
    const x = mToX(CARRIER_SPECS[id].lengthM)
    const elbowX = inboardX - 12
    const midY = y - 12
    ctx.fillStyle = CARRIER_EXHIBIT[id].accent
    ctx.fillRect(id === 'shinano' ? x - 4 : x - 1, 25, 4, 206)
    ctx.fillRect(x, leadY - 2, elbowX - x, 4)
    ctx.fillRect(elbowX - 4, Math.min(midY, leadY) - 2, 4, Math.abs(leadY - midY) + 4)
    ctx.fillText(markLabel(id), inboardX, y)
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  ownedTextures.add(tex)
  return tex
}

function createPlaqueTexture(
  title: string,
  subtitle: string,
  accent: string,
  ownedTextures: Set<T.Texture>,
): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 144
  const ctx = c.getContext('2d')!
  ctx.fillStyle = 'rgba(7, 28, 46, 0.92)'
  ctx.fillRect(0, 0, 512, 144)
  ctx.strokeStyle = accent
  ctx.lineWidth = 6
  ctx.strokeRect(4, 4, 504, 136)
  ctx.textAlign = 'center'
  const line = (text: string, weight: number, size: number, y: number) => {
    const font = (px: number) => `${weight} ${px}px "Malgun Gothic", sans-serif`
    ctx.font = font(size)
    const w = ctx.measureText(text).width
    if (w > 474) ctx.font = font(Math.floor((size * 474) / w))
    ctx.fillText(text, 256, y)
  }
  ctx.fillStyle = accent
  line(title, 900, 46, 66)
  ctx.fillStyle = '#e8f5fc'
  line(subtitle, 700, 28, 114)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  ownedTextures.add(tex)
  return tex
}

function createEnvMap(renderer: T.WebGLRenderer): {
  texture: T.Texture
  renderTarget: T.WebGLRenderTarget
} {
  const pmrem = new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const envScene = new T.Scene()
  const domeGeo = new T.SphereGeometry(50, 24, 16)
  const domeMat = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {},
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = mix(vec3(0.06, 0.14, 0.22), vec3(0.28, 0.48, 0.68), smoothstep(-0.2, 0.35, y));
        col = mix(col, vec3(0.75, 0.87, 0.98), smoothstep(0.35, 0.95, y));
        float sun = pow(max(0.0, dot(vDir, normalize(vec3(0.55, 0.52, 0.65)))), 28.0);
        col += vec3(1.1, 0.95, 0.72) * sun;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const dome = new T.Mesh(domeGeo, domeMat)
  envScene.add(dome)
  const stripMat = new T.MeshBasicMaterial({ color: 0xfff0d4 })
  const stripGeo = new T.PlaneGeometry(24, 5)
  const strip1 = new T.Mesh(stripGeo, stripMat)
  strip1.position.set(16, 22, 18)
  strip1.lookAt(0, 0, 0)
  const strip2 = new T.Mesh(
    stripGeo,
    new T.MeshBasicMaterial({ color: 0x99d6ff }),
  )
  strip2.position.set(-20, 14, -14)
  strip2.lookAt(0, 0, 0)
  envScene.add(strip1, strip2)

  const rt = pmrem.fromScene(envScene, 0.04)
  domeGeo.dispose()
  domeMat.dispose()
  stripGeo.dispose()
  stripMat.dispose()
  ;(strip2.material as T.Material).dispose()
  pmrem.dispose()
  return { texture: rt.texture, renderTarget: rt }
}

function buildHumanSilhouette(
  heightU: number,
  jacketColor: number,
  accent: number,
  ownedMaterials: Set<T.Material>,
  showGauge = false,
): T.Group {
  const g = new T.Group()
  const jacketMat = new T.MeshStandardMaterial({
    color: jacketColor,
    roughness: 0.34,
    metalness: 0.08,
    emissive: accent,
    emissiveIntensity: 0.28,
  })
  const pantsMat = new T.MeshStandardMaterial({
    color: 0x162b42,
    roughness: 0.62,
    metalness: 0.08,
  })
  const skinMat = new T.MeshStandardMaterial({
    color: 0xf3c69f,
    roughness: 0.54,
    metalness: 0.04,
  })
  const capMat = new T.MeshStandardMaterial({
    color: 0xf5f9fc,
    roughness: 0.42,
    metalness: 0.06,
  })
  const ringMat = new T.MeshBasicMaterial({
    color: accent,
    side: T.DoubleSide,
  })
  ownedMaterials.add(jacketMat)
  ownedMaterials.add(pantsMat)
  ownedMaterials.add(skinMat)
  ownedMaterials.add(capMat)
  ownedMaterials.add(ringMat)

  const h = heightU
  // High-contrast base ring so the 1.65m human stays clearly grounded on deck
  const baseRing = new T.Mesh(
    new T.RingGeometry(h * 0.26, h * 0.38, 24),
    ringMat,
  )
  baseRing.rotation.x = -Math.PI / 2
  baseRing.position.y = 0.002
  g.add(baseRing)

  // Dark navy trousers for strong contrast beneath the warm yellow jacket
  for (const s of [-1, 1]) {
    const leg = new T.Mesh(
      new T.CylinderGeometry(h * 0.048, h * 0.038, h * 0.46, 10),
      pantsMat,
    )
    leg.position.set(0, h * 0.23, s * h * 0.068)
    leg.castShadow = true
    g.add(leg)
  }
  // High-contrast warm yellow maritime jacket torso
  const torso = new T.Mesh(
    new T.CylinderGeometry(h * 0.125, h * 0.095, h * 0.36, 12),
    jacketMat,
  )
  torso.scale.set(0.76, 1, 1.2)
  torso.position.y = h * 0.62
  torso.castShadow = true
  g.add(torso)
  // Dark belt band separating jacket and trousers
  const belt = new T.Mesh(
    new T.CylinderGeometry(h * 0.098, h * 0.098, h * 0.035, 12),
    pantsMat,
  )
  belt.scale.set(0.78, 1, 1.22)
  belt.position.y = h * 0.455
  g.add(belt)
  // Warm yellow jacket sleeves
  for (const s of [-1, 1]) {
    const arm = new T.Mesh(
      new T.CylinderGeometry(h * 0.036, h * 0.028, h * 0.31, 8),
      jacketMat,
    )
    arm.position.set(0, h * 0.6, s * h * 0.16)
    arm.rotation.x = s * 0.09
    arm.castShadow = true
    g.add(arm)
  }
  // Head + crisp naval cap silhouette
  const head = new T.Mesh(new T.SphereGeometry(h * 0.084, 14, 12), skinMat)
  head.position.y = h * 0.885
  head.castShadow = true
  g.add(head)
  const capBand = new T.Mesh(
    new T.CylinderGeometry(h * 0.086, h * 0.086, h * 0.025, 14),
    pantsMat,
  )
  capBand.position.y = h * 0.945
  g.add(capBand)
  const cap = new T.Mesh(
    new T.CylinderGeometry(h * 0.102, h * 0.084, h * 0.042, 14),
    capMat,
  )
  cap.position.y = h * 0.972
  g.add(cap)

  if (showGauge) {
    const poleMat = new T.MeshBasicMaterial({ color: 0xffd166 })
    ownedMaterials.add(poleMat)
    const pole = new T.Mesh(
      new T.CylinderGeometry(h * 0.012, h * 0.012, h, 8),
      poleMat,
    )
    pole.position.set(0, h * 0.5, -h * 0.34)
    g.add(pole)
    const topTick = new T.Mesh(
      new T.BoxGeometry(h * 0.02, h * 0.018, h * 0.14),
      poleMat,
    )
    topTick.position.set(0, h, -h * 0.28)
    g.add(topTick)
  }

  return g
}

function buildPropeller(
  blades: number,
  radius: number,
  bronzeMat: T.Material,
): T.Group {
  const prop = new T.Group()
  const hub = new T.Mesh(
    new T.CylinderGeometry(radius * 0.18, radius * 0.24, radius * 0.48, 14),
    bronzeMat,
  )
  hub.rotation.z = Math.PI / 2
  prop.add(hub)
  const cone = new T.Mesh(
    new T.ConeGeometry(radius * 0.18, radius * 0.28, 14),
    bronzeMat,
  )
  cone.rotation.z = Math.PI / 2
  cone.position.x = -radius * 0.36
  prop.add(cone)

  const bladeShape = new T.Shape()
  bladeShape.moveTo(0, 0)
  bladeShape.quadraticCurveTo(
    radius * 0.34,
    radius * 0.42,
    radius * 0.14,
    radius,
  )
  bladeShape.quadraticCurveTo(0, radius * 1.06, -radius * 0.14, radius * 0.96)
  bladeShape.quadraticCurveTo(-radius * 0.26, radius * 0.45, 0, 0)
  const bladeGeo = new T.ExtrudeGeometry(bladeShape, {
    depth: radius * 0.055,
    bevelEnabled: true,
    bevelThickness: radius * 0.014,
    bevelSize: radius * 0.014,
    bevelSegments: 2,
  })
  bladeGeo.translate(0, 0, -radius * 0.028)

  for (let i = 0; i < blades; i++) {
    const holder = new T.Group()
    holder.rotation.x = (i / blades) * Math.PI * 2
    const mesh = new T.Mesh(bladeGeo, bronzeMat)
    mesh.rotation.y = 0.52
    mesh.castShadow = true
    holder.add(mesh)
    prop.add(holder)
  }
  return prop
}

function buildUnderwaterHull(
  kind: SurfaceShip,
  clipPlanes: T.Plane[],
  ownedMaterials: Set<T.Material>,
  ownedTextures: Set<T.Texture>,
): { group: T.Group; propellers: T.Object3D[] } {
  const group = new T.Group()
  const propellers: T.Object3D[] = []
  const prof = HULL_PROFILES[kind]
  const halfL = prof.halfLength

  const redTex = createHullRedTexture(kind, ownedTextures)
  const hullRedMat = new T.MeshStandardMaterial({
    map: redTex,
    roughness: 0.48,
    metalness: 0.15,
    side: T.DoubleSide,
    clippingPlanes: clipPlanes,
    clipShadows: true,
  })
  const shaftMat = new T.MeshStandardMaterial({
    color: 0x6f7c85,
    roughness: 0.32,
    metalness: 0.78,
    clippingPlanes: clipPlanes,
  })
  const bronzeMat = new T.MeshStandardMaterial({
    color: 0xd9a246,
    roughness: 0.22,
    metalness: 0.88,
    clippingPlanes: clipPlanes,
  })
  ownedMaterials.add(hullRedMat)
  ownedMaterials.add(shaftMat)
  ownedMaterials.add(bronzeMat)

  // Sample finely along x from -halfL to +halfL so the curved lower hull matches ship.ts watertightly.
  const xs: number[] = []
  const segCount = 68
  for (let i = 0; i <= segCount; i++) {
    xs.push(T.MathUtils.lerp(-halfL, halfL, i / segCount))
  }

  const ringFracs = [0, 0.26, 0.56, 0.84, 1.0]
  const widthFracs = [1.0, 0.94, 0.76, 0.44, 0.0]

  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const beamMult = prof.bottomBeamMult
  const rakeFactor = prof.rakeFactor
  const rakeTop = prof.rakeTop
  const rakePow = prof.rakePow
  const bottomY = prof.bottomY
  const [bulbXScale, bulbZScale] = BOW_BULB[kind]

  for (const side of [1, -1]) {
    const baseVertex = positions.length / 3
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i]
      const w0 = hullHalfWidthAt(x, kind) * beamMult
      const rake0 =
        (rakeTop - bottomY) * Math.pow(Math.max(0, x / halfL), rakePow)
      const xTop = x - rakeFactor * rake0
      const yKeel = keelDepthAt(x, kind)
      const sternNarrow = 1 - 0.72 * smoothstep(-halfL * 0.7, -halfL, x)

      for (let j = 0; j < ringFracs.length; j++) {
        const f = ringFracs[j]
        const y = T.MathUtils.lerp(bottomY + 0.002, yKeel, f)
        // Subtle hydrodynamic bulbous bow flare near the lower forefoot.
        const bulbZone =
          smoothstep(halfL * 0.8, halfL * 0.944, x) *
          (1 - smoothstep(halfL * 0.944, halfL, x))
        const bulbPushX = bulbXScale * bulbZone * Math.sin(f * Math.PI)
        const bulbPushZ = bulbZScale * bulbZone * Math.sin(f * Math.PI)

        const wf =
          j === 0 ? 0.996 : widthFracs[j] * (1 - (1 - sternNarrow) * f * 0.85)
        const z = side * (w0 * wf + bulbPushZ)
        const px = xTop + bulbPushX * (1 - f * 0.25)

        positions.push(px, y, z)
        uvs.push((x + halfL) / (halfL * 2), 1 - f)
      }
    }

    const cols = ringFracs.length
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const v00 = baseVertex + i * cols + j
        const v10 = baseVertex + (i + 1) * cols + j
        const v01 = baseVertex + i * cols + (j + 1)
        const v11 = baseVertex + (i + 1) * cols + (j + 1)
        if (side === 1) {
          indices.push(v00, v01, v10, v10, v01, v11)
        } else {
          indices.push(v00, v10, v01, v10, v11, v01)
        }
      }
    }
  }

  const lowerGeo = new T.BufferGeometry()
  lowerGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  lowerGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  lowerGeo.setIndex(indices)
  lowerGeo.computeVertexNormals()
  const lowerMesh = new T.Mesh(lowerGeo, hullRedMat)
  lowerMesh.castShadow = true
  lowerMesh.receiveShadow = true
  group.add(lowerMesh)

  // Bilge keels along midship turn of bilge
  for (const side of [1, -1]) {
    const bkLen = halfL * 0.84
    const bkW = Math.max(0.14, 0.26 * (prof.maxHalfBeam / 1.96))
    const bkGeo = new T.BoxGeometry(bkLen, 0.048, bkW)
    const bk = new T.Mesh(bkGeo, hullRedMat)
    const midZ = prof.maxHalfBeam * 0.67 * side
    const midY = T.MathUtils.lerp(bottomY, prof.maxKeelDepth, 0.52)
    bk.position.set(-halfL * 0.04, midY, midZ)
    bk.rotation.x = side * 0.62
    group.add(bk)
  }

  // Propellers, shafts, skegs & rudders matched to each vessel's real propulsion layout
  if (kind === 'iowa') {
    // Iowa: 4 shafts (2 inboard skeg shafts + 2 outboard shafts with A-brackets) + twin parallel rudders
    for (const side of [-1, 1]) {
      const skeg = new T.Mesh(new T.BoxGeometry(3.4, 0.44, 0.14), hullRedMat)
      skeg.position.set(-11.55, -1.08, side * 0.54)
      group.add(skeg)

      const inShaft = new T.Mesh(
        new T.CylinderGeometry(0.045, 0.045, 1.35, 10),
        shaftMat,
      )
      inShaft.rotation.z = Math.PI / 2
      inShaft.position.set(-13.0, -1.24, side * 0.54)
      group.add(inShaft)

      const inProp = buildPropeller(5, 0.31, bronzeMat)
      inProp.position.set(-13.52, -1.24, side * 0.54)
      group.add(inProp)
      propellers.push(inProp)

      const outShaft = new T.Mesh(
        new T.CylinderGeometry(0.045, 0.045, 3.6, 10),
        shaftMat,
      )
      outShaft.rotation.z = Math.PI / 2
      outShaft.position.set(-10.1, -1.17, side * 1.06)
      group.add(outShaft)

      const strut1 = new T.Mesh(
        new T.CylinderGeometry(0.025, 0.025, 0.48, 8),
        hullRedMat,
      )
      strut1.position.set(-11.55, -0.98, side * 0.94)
      strut1.rotation.x = side * 0.48
      group.add(strut1)

      const strut2 = new T.Mesh(
        new T.CylinderGeometry(0.025, 0.025, 0.44, 8),
        hullRedMat,
      )
      strut2.position.set(-11.55, -1.04, side * 1.18)
      strut2.rotation.x = -side * 0.42
      group.add(strut2)

      const outProp = buildPropeller(4, 0.32, bronzeMat)
      outProp.position.set(-11.95, -1.17, side * 1.06)
      group.add(outProp)
      propellers.push(outProp)

      const rudderGeo = new T.BoxGeometry(0.68, 0.62, 0.09)
      const rudder = new T.Mesh(rudderGeo, hullRedMat)
      rudder.position.set(-14.62, -1.14, side * 0.5)
      rudder.castShadow = true
      group.add(rudder)

      const stock = new T.Mesh(
        new T.CylinderGeometry(0.045, 0.045, 0.36, 10),
        shaftMat,
      )
      stock.position.set(-14.48, -0.82, side * 0.5)
      group.add(stock)
    }
  } else if (kind === 'washington') {
    // Washington: 4 shafts (2 inboard in skegs + 2 outboard on struts) + twin rudders right behind the inboard screws
    for (const side of [-1, 1]) {
      const add = (
        geo: T.BufferGeometry,
        mat: T.Material,
        x: number,
        y: number,
        z: number,
      ) => {
        const m = new T.Mesh(geo, mat)
        m.position.set(x, y, side * z)
        group.add(m)
        return m
      }
      const addShaft = (len: number, x: number, y: number, z: number) => {
        const geo = new T.CylinderGeometry(0.043, 0.043, len, 10)
        add(geo, shaftMat, x, y, z).rotation.z = Math.PI / 2
      }
      const addScrew = (
        blades: number,
        radius: number,
        x: number,
        y: number,
        z: number,
      ) => {
        const prop = buildPropeller(blades, radius, bronzeMat)
        prop.position.set(x, y, side * z)
        group.add(prop)
        propellers.push(prop)
      }

      add(new T.BoxGeometry(2.8, 0.46, 0.15), hullRedMat, -9.5, -1.08, 0.52)
      addShaft(1.1, -10.7, -1.22, 0.52)
      addScrew(4, 0.3, -11.14, -1.22, 0.52)

      addShaft(3.0, -8.35, -1.15, 1.06)
      for (const [y, z, lean] of [
        [-0.96, 0.94, 0.48],
        [-1.02, 1.18, -0.42],
      ]) {
        const geo = new T.CylinderGeometry(0.025, 0.025, 0.46, 8)
        add(geo, hullRedMat, -9.55, y, z).rotation.x = side * lean
      }
      addScrew(5, 0.29, -9.9, -1.15, 1.06)

      const rudder = new T.BoxGeometry(0.62, 0.62, 0.09)
      add(rudder, hullRedMat, -11.92, -1.13, 0.52).castShadow = true
      const stock = new T.CylinderGeometry(0.045, 0.045, 0.36, 10)
      add(stock, shaftMat, -11.8, -0.82, 0.52)
    }
  } else if (kind === 'bismarck') {
    // Bismarck: 3 shafts (1 centerline + 2 wing) with 3-blade screws + twin canted rudders
    const centerSkeg = new T.Mesh(
      new T.BoxGeometry(3.8, 0.42, 0.16),
      hullRedMat,
    )
    centerSkeg.position.set(-11.4, -1.08, 0)
    group.add(centerSkeg)

    const cShaft = new T.Mesh(
      new T.CylinderGeometry(0.045, 0.045, 1.4, 10),
      shaftMat,
    )
    cShaft.rotation.z = Math.PI / 2
    cShaft.position.set(-13.1, -1.21, 0)
    group.add(cShaft)

    const cProp = buildPropeller(3, 0.3, bronzeMat)
    cProp.position.set(-13.68, -1.21, 0)
    group.add(cProp)
    propellers.push(cProp)

    for (const side of [-1, 1]) {
      const wShaft = new T.Mesh(
        new T.CylinderGeometry(0.044, 0.044, 3.5, 10),
        shaftMat,
      )
      wShaft.rotation.z = Math.PI / 2
      wShaft.position.set(-10.55, -1.15, side * 0.9)
      group.add(wShaft)

      const strut = new T.Mesh(
        new T.CylinderGeometry(0.028, 0.028, 0.45, 8),
        hullRedMat,
      )
      strut.position.set(-11.9, -0.96, side * 0.8)
      strut.rotation.x = side * 0.4
      group.add(strut)

      const wProp = buildPropeller(3, 0.3, bronzeMat)
      wProp.position.set(-12.35, -1.15, side * 0.9)
      group.add(wProp)
      propellers.push(wProp)

      const rudder = new T.Mesh(new T.BoxGeometry(0.66, 0.58, 0.09), hullRedMat)
      rudder.position.set(-14.62, -1.12, side * 0.52)
      rudder.rotation.x = side * 0.14
      rudder.castShadow = true
      group.add(rudder)

      const stock = new T.Mesh(
        new T.CylinderGeometry(0.045, 0.045, 0.34, 10),
        shaftMat,
      )
      stock.position.set(-14.48, -0.82, side * 0.52)
      group.add(stock)
    }
  } else if (kind === 'tiger') {
    // HMS Tiger (C20): Royal Navy cruiser 4-shaft propulsion + single centerline semi-balanced rudder
    for (const side of [-1, 1]) {
      const inShaft = new T.Mesh(
        new T.CylinderGeometry(0.032, 0.032, 2.2, 10),
        shaftMat,
      )
      inShaft.rotation.z = Math.PI / 2
      inShaft.position.set(-7.15, -0.98, side * 0.34)
      group.add(inShaft)

      const inProp = buildPropeller(3, 0.21, bronzeMat)
      inProp.position.set(-8.28, -0.98, side * 0.34)
      group.add(inProp)
      propellers.push(inProp)

      const outShaft = new T.Mesh(
        new T.CylinderGeometry(0.032, 0.032, 2.4, 10),
        shaftMat,
      )
      outShaft.rotation.z = Math.PI / 2
      outShaft.position.set(-5.85, -0.95, side * 0.68)
      group.add(outShaft)

      const strut = new T.Mesh(
        new T.CylinderGeometry(0.02, 0.02, 0.34, 8),
        hullRedMat,
      )
      strut.position.set(-6.9, -0.8, side * 0.6)
      strut.rotation.x = side * 0.44
      group.add(strut)

      const outProp = buildPropeller(3, 0.21, bronzeMat)
      outProp.position.set(-7.08, -0.95, side * 0.68)
      group.add(outProp)
      propellers.push(outProp)
    }
    const rudder = new T.Mesh(new T.BoxGeometry(0.56, 0.46, 0.08), hullRedMat)
    rudder.position.set(-9.18, -0.94, 0)
    rudder.castShadow = true
    group.add(rudder)

    const stock = new T.Mesh(
      new T.CylinderGeometry(0.036, 0.036, 0.28, 10),
      shaftMat,
    )
    stock.position.set(-9.08, -0.68, 0)
    group.add(stock)
  } else if (kind === 'mizuho') {
    // Mizuho: diesel twin screws on long exposed shafts + single centerline rudder
    for (const side of [-1, 1]) {
      const shaft = new T.Mesh(
        new T.CylinderGeometry(0.03, 0.03, 2.7, 10),
        shaftMat,
      )
      shaft.rotation.z = Math.PI / 2
      shaft.position.set(-7.95, -0.97, side * 0.44)
      group.add(shaft)

      const strut = new T.Mesh(
        new T.CylinderGeometry(0.02, 0.02, 0.34, 8),
        hullRedMat,
      )
      strut.position.set(-9.02, -0.84, side * 0.37)
      strut.rotation.x = side * 0.42
      group.add(strut)

      const prop = buildPropeller(3, 0.2, bronzeMat)
      prop.position.set(-9.32, -0.97, side * 0.44)
      group.add(prop)
      propellers.push(prop)
    }
    const rudder = new T.Mesh(new T.BoxGeometry(0.58, 0.44, 0.075), hullRedMat)
    rudder.position.set(-10.35, -0.9, 0)
    rudder.castShadow = true
    group.add(rudder)

    const stock = new T.Mesh(
      new T.CylinderGeometry(0.034, 0.034, 0.28, 10),
      shaftMat,
    )
    stock.position.set(-10.24, -0.66, 0)
    group.add(stock)
  } else if (kind === 'fuso') {
    // Fuso: 4 shafts (2 inboard + 2 outboard with struts) with 4-blade bronze screws + centerline rudder
    for (const side of [-1, 1]) {
      const skeg = new T.Mesh(new T.BoxGeometry(2.5, 0.34, 0.13), hullRedMat)
      skeg.position.set(-8.6, -0.88, side * 0.48)
      group.add(skeg)

      const inShaft = new T.Mesh(
        new T.CylinderGeometry(0.04, 0.04, 1.7, 10),
        shaftMat,
      )
      inShaft.rotation.z = Math.PI / 2
      inShaft.position.set(-9.75, -1.04, side * 0.48)
      group.add(inShaft)

      const inProp = buildPropeller(4, 0.27, bronzeMat)
      inProp.position.set(-10.65, -1.04, side * 0.48)
      group.add(inProp)
      propellers.push(inProp)

      const outShaft = new T.Mesh(
        new T.CylinderGeometry(0.04, 0.04, 2.9, 10),
        shaftMat,
      )
      outShaft.rotation.z = Math.PI / 2
      outShaft.position.set(-7.95, -0.98, side * 0.98)
      group.add(outShaft)

      for (const [y, z, lean] of [
        [-0.82, 0.88, 0.46],
        [-0.86, 1.08, -0.4],
      ]) {
        const strut = new T.Mesh(
          new T.CylinderGeometry(0.023, 0.023, 0.42, 8),
          hullRedMat,
        )
        strut.position.set(-9.05, y, side * z)
        strut.rotation.x = side * lean
        group.add(strut)
      }

      const outProp = buildPropeller(4, 0.27, bronzeMat)
      outProp.position.set(-9.45, -0.98, side * 0.98)
      group.add(outProp)
      propellers.push(outProp)
    }
    const rudder = new T.Mesh(new T.BoxGeometry(0.64, 0.56, 0.085), hullRedMat)
    rudder.position.set(-11.45, -0.95, 0)
    rudder.castShadow = true
    group.add(rudder)

    const stock = new T.Mesh(
      new T.CylinderGeometry(0.042, 0.042, 0.34, 10),
      shaftMat,
    )
    stock.position.set(-11.35, -0.66, 0)
    group.add(stock)
  } else if (kind === 'montana') {
    // Montana: 4 shafts (2 inboard skeg shafts + 2 outboard shafts with A-brackets) + twin parallel rudders
    const lx = halfL / 16
    const bz = prof.maxHalfBeam / 1.96
    const inZ = 0.54 * bz
    const outZ = 1.06 * bz
    const skegY = T.MathUtils.lerp(bottomY, prof.maxKeelDepth, 0.33)
    const inY = T.MathUtils.lerp(bottomY, prof.maxKeelDepth, 0.58)
    const outY = T.MathUtils.lerp(bottomY, prof.maxKeelDepth, 0.47)
    const rudY = T.MathUtils.lerp(bottomY, prof.maxKeelDepth, 0.42)
    const stockTop = bottomY + 0.08
    const stockLen = Math.max(0.36, stockTop - rudY)
    for (const side of [-1, 1]) {
      const skeg = new T.Mesh(
        new T.BoxGeometry(3.4 * lx, 0.46, 0.15),
        hullRedMat,
      )
      skeg.position.set(-11.55 * lx, skegY, side * inZ)
      group.add(skeg)

      const inShaft = new T.Mesh(
        new T.CylinderGeometry(0.046, 0.046, 1.35 * lx, 10),
        shaftMat,
      )
      inShaft.rotation.z = Math.PI / 2
      inShaft.position.set(-13.0 * lx, inY, side * inZ)
      group.add(inShaft)

      const inProp = buildPropeller(5, 0.32, bronzeMat)
      inProp.position.set(-13.52 * lx, inY, side * inZ)
      group.add(inProp)
      propellers.push(inProp)

      const outShaft = new T.Mesh(
        new T.CylinderGeometry(0.046, 0.046, 3.6 * lx, 10),
        shaftMat,
      )
      outShaft.rotation.z = Math.PI / 2
      outShaft.position.set(-10.1 * lx, outY, side * outZ)
      group.add(outShaft)

      const strut1 = new T.Mesh(
        new T.CylinderGeometry(0.026, 0.026, 0.5, 8),
        hullRedMat,
      )
      strut1.position.set(-11.55 * lx, outY + 0.19, side * (outZ - 0.12))
      strut1.rotation.x = side * 0.48
      group.add(strut1)

      const strut2 = new T.Mesh(
        new T.CylinderGeometry(0.026, 0.026, 0.46, 8),
        hullRedMat,
      )
      strut2.position.set(-11.55 * lx, outY + 0.13, side * (outZ + 0.12))
      strut2.rotation.x = -side * 0.42
      group.add(strut2)

      const outProp = buildPropeller(4, 0.33, bronzeMat)
      outProp.position.set(-11.95 * lx, outY, side * outZ)
      group.add(outProp)
      propellers.push(outProp)

      const rudder = new T.Mesh(
        new T.BoxGeometry(0.7, 0.64, 0.095),
        hullRedMat,
      )
      rudder.position.set(-14.62 * lx, rudY, side * (inZ * 0.94))
      rudder.castShadow = true
      group.add(rudder)

      const stock = new T.Mesh(
        new T.CylinderGeometry(0.046, 0.046, stockLen, 10),
        shaftMat,
      )
      stock.position.set(
        -14.48 * lx,
        rudY + stockLen * 0.5,
        side * (inZ * 0.94),
      )
      group.add(stock)
    }
  } else {
    // Asashio: high-speed twin-shaft destroyer propulsion + single centerline rudder
    for (const side of [-1, 1]) {
      const shaft = new T.Mesh(
        new T.CylinderGeometry(0.026, 0.026, 2.0, 10),
        shaftMat,
      )
      shaft.rotation.z = Math.PI / 2
      shaft.position.set(-4.72, -0.8, side * 0.34)
      group.add(shaft)

      const strut = new T.Mesh(
        new T.CylinderGeometry(0.018, 0.018, 0.28, 8),
        hullRedMat,
      )
      strut.position.set(-5.55, -0.68, side * 0.28)
      strut.rotation.x = side * 0.42
      group.add(strut)

      const prop = buildPropeller(3, 0.17, bronzeMat)
      prop.position.set(-5.76, -0.8, side * 0.34)
      group.add(prop)
      propellers.push(prop)
    }
    const rudder = new T.Mesh(new T.BoxGeometry(0.42, 0.38, 0.065), hullRedMat)
    rudder.position.set(-6.35, -0.78, 0)
    rudder.castShadow = true
    group.add(rudder)

    const stock = new T.Mesh(
      new T.CylinderGeometry(0.028, 0.028, 0.24, 10),
      shaftMat,
    )
    stock.position.set(-6.26, -0.56, 0)
    group.add(stock)
  }

  return { group, propellers }
}

function buildCutawayInterior(
  kind: DetailedShip,
  ownedMaterials: Set<T.Material>,
): { group: T.Group; glowMeshes: T.Mesh[]; spinningShafts: T.Object3D[] } {
  const group = new T.Group()
  const glowMeshes: T.Mesh[] = []
  const spinningShafts: T.Object3D[] = []
  const isIowa = kind === 'iowa'

  const bulkheadMat = new T.MeshStandardMaterial({
    color: 0x16293a,
    roughness: 0.72,
    metalness: 0.25,
  })
  const deckPlateMat = new T.MeshStandardMaterial({
    color: 0x2c4254,
    roughness: 0.62,
    metalness: 0.35,
  })
  const armorMat = new T.MeshStandardMaterial({
    color: 0xd6b05c,
    roughness: 0.28,
    metalness: 0.78,
    emissive: 0x5c3e0a,
    emissiveIntensity: 0.22,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xe6b655,
    roughness: 0.24,
    metalness: 0.85,
  })
  const shellTipMat = new T.MeshStandardMaterial({
    color: 0xd9483b,
    roughness: 0.32,
    metalness: 0.45,
  })
  const propellantMat = new T.MeshStandardMaterial({
    color: 0xe59f4d,
    roughness: 0.55,
    metalness: 0.12,
  })
  const boilerMat = new T.MeshStandardMaterial({
    color: 0x556470,
    roughness: 0.42,
    metalness: 0.65,
  })
  const fireMat = new T.MeshStandardMaterial({
    color: 0xff9238,
    emissive: 0xff621a,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  })
  const turbineMat = new T.MeshStandardMaterial({
    color: 0x2e8c78,
    roughness: 0.34,
    metalness: 0.58,
  })
  const steelMat = new T.MeshStandardMaterial({
    color: 0xb7cad6,
    roughness: 0.26,
    metalness: 0.82,
  })
  const crewMat = new T.MeshStandardMaterial({
    color: 0x4580b5,
    roughness: 0.45,
    metalness: 0.22,
  })
  const radarGlowMat = new T.MeshStandardMaterial({
    color: 0x62e5ff,
    emissive: 0x27c4eb,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  })
  const hydroMat = new T.MeshStandardMaterial({
    color: 0xc26e45,
    roughness: 0.38,
    metalness: 0.62,
  })

  for (const m of [
    bulkheadMat,
    deckPlateMat,
    armorMat,
    brassMat,
    shellTipMat,
    propellantMat,
    boilerMat,
    fireMat,
    turbineMat,
    steelMat,
    crewMat,
    radarGlowMat,
    hydroMat,
  ]) {
    ownedMaterials.add(m)
  }

  // Clean recessed dark bulkhead backing wall tucked strictly inside the curved port hull
  const backWall = new T.Mesh(new T.BoxGeometry(22.2, 2.08, 0.07), bulkheadMat)
  backWall.position.set(-0.9, 0.02, -0.64)
  group.add(backWall)

  // Horizontal deck dividers inside the hull
  for (const y of [-1.02, -0.32, 0.42, 1.06]) {
    const floor = new T.Mesh(new T.BoxGeometry(22.0, 0.055, 0.6), deckPlateMat)
    floor.position.set(-0.9, y, -0.32)
    group.add(floor)
  }

  // Vertical watertight bulkheads separating compartments
  const dividers = [-11.9, -8.3, -5.2, -1.6, 1.8, 5.2, 10.1]
  for (const x of dividers) {
    const wall = new T.Mesh(new T.BoxGeometry(0.07, 2.08, 0.6), deckPlateMat)
    wall.position.set(x, 0.02, -0.32)
    group.add(wall)
  }

  // 1. Armored Citadel Frame (Main Armor Belt + Armored Deck) — highlighted in metallic gold-steel
  const citadelSpan = isIowa ? 17.6 : 18.2
  const citadelX = isIowa ? -0.4 : -0.1
  // Armored main deck plate
  const armorDeck = new T.Mesh(
    new T.BoxGeometry(citadelSpan, 0.11, 0.66),
    armorMat,
  )
  armorDeck.position.set(citadelX, 0.44, -0.31)
  group.add(armorDeck)
  // Inclined lower armor belt rim along the cutaway face
  const beltBar = new T.Mesh(
    new T.BoxGeometry(citadelSpan, 0.14, 0.11),
    armorMat,
  )
  beltBar.position.set(citadelX, -0.3, -0.02)
  group.add(beltBar)
  // Vertical citadel end-bulkheads
  for (const dx of [-citadelSpan / 2, citadelSpan / 2]) {
    const endArmor = new T.Mesh(new T.BoxGeometry(0.14, 1.54, 0.64), armorMat)
    endArmor.position.set(citadelX + dx, -0.28, -0.31)
    group.add(endArmor)
  }
  // Angled internal torpedo bulkhead ribs
  for (let x = -7.5; x <= 7.5; x += 2.5) {
    const rib = new T.Mesh(new T.BoxGeometry(0.08, 1.36, 0.14), armorMat)
    rib.position.set(x, -0.32, -0.56)
    rib.rotation.x = 0.16
    group.add(rib)
  }

  // 2. Ammo Stores & Vertical Shell Hoists beneath main turrets
  const turretXs = isIowa ? [8.92, 6.36, -9.95] : [10.0, 6.8, -6.8, -10.0]
  for (const tx of turretXs) {
    // Armored barbette elevator shaft going straight up to the turret
    const barbette = new T.Mesh(
      new T.CylinderGeometry(
        0.32,
        0.34,
        2.18,
        16,
        1,
        false,
        Math.PI * 0.5,
        Math.PI,
      ),
      armorMat,
    )
    barbette.position.set(tx, 0.08, -0.3)
    group.add(barbette)

    // Internal hoist rail & rising shell visual
    const rail = new T.Mesh(new T.BoxGeometry(0.08, 2.08, 0.08), steelMat)
    rail.position.set(tx, 0.05, -0.22)
    group.add(rail)

    // Rows of gleaming artillery shells in the lower magazine
    for (let i = -2; i <= 2; i++) {
      const sx = tx + i * 0.24
      const shellBody = new T.Mesh(
        new T.CylinderGeometry(0.055, 0.058, 0.34, 10),
        brassMat,
      )
      shellBody.position.set(sx, -0.82, -0.24)
      group.add(shellBody)
      const shellNose = new T.Mesh(
        new T.ConeGeometry(0.055, 0.12, 10),
        shellTipMat,
      )
      shellNose.position.set(sx, -0.59, -0.24)
      group.add(shellNose)
    }

    // Separate propellant charge canisters on upper handling room
    for (let i = -1; i <= 1; i++) {
      const can = new T.Mesh(
        new T.CylinderGeometry(0.075, 0.075, 0.28, 10),
        propellantMat,
      )
      can.rotation.z = Math.PI / 2
      can.position.set(tx + i * 0.36, -0.1, -0.26)
      group.add(can)
    }
  }

  // 3. Boiler Rooms (glowing furnaces + copper steam drums + funnel uptakes)
  const boilerXs = isIowa ? [-0.6, 0.8, 2.4, 3.8] : [-1.0, 0.1, 1.2, 2.4]
  for (const bx of boilerXs) {
    const casing = new T.Mesh(new T.BoxGeometry(0.95, 0.52, 0.46), boilerMat)
    casing.position.set(bx, -0.73, -0.32)
    group.add(casing)

    // Glowing firebox viewport
    const furnace = new T.Mesh(new T.BoxGeometry(0.62, 0.22, 0.06), fireMat)
    furnace.position.set(bx, -0.78, -0.08)
    group.add(furnace)
    glowMeshes.push(furnace)

    // Steam drum on top
    const drum = new T.Mesh(
      new T.CylinderGeometry(0.11, 0.11, 0.86, 14),
      brassMat,
    )
    drum.rotation.z = Math.PI / 2
    drum.position.set(bx, -0.42, -0.3)
    group.add(drum)

    // Steam uptake pipes rising toward funnels
    const pipe = new T.Mesh(
      new T.CylinderGeometry(0.055, 0.055, 1.46, 10),
      steelMat,
    )
    pipe.position.set(bx, 0.34, -0.4)
    group.add(pipe)
  }

  // 4. Engine / Steam Turbine Rooms + Rotating Propeller Shaft
  for (const ex of [-4.4, -2.5]) {
    const turbine = new T.Mesh(
      new T.CylinderGeometry(0.21, 0.26, 1.14, 16),
      turbineMat,
    )
    turbine.rotation.z = Math.PI / 2
    turbine.position.set(ex, -0.71, -0.3)
    group.add(turbine)

    const gearBox = new T.Mesh(new T.BoxGeometry(0.46, 0.48, 0.46), boilerMat)
    gearBox.position.set(ex - 0.65, -0.74, -0.3)
    group.add(gearBox)

    const gauge = new T.Mesh(
      new T.CylinderGeometry(0.075, 0.075, 0.04, 12),
      brassMat,
    )
    gauge.rotation.x = Math.PI / 2
    gauge.position.set(ex + 0.15, -0.58, -0.06)
    group.add(gauge)
  }
  // Long gleaming propeller shaft running aft from turbine room to stern
  const shaftGroup = new T.Group()
  shaftGroup.position.set(-7.4, -0.84, -0.22)
  const mainShaft = new T.Mesh(
    new T.CylinderGeometry(0.055, 0.055, 9.2, 12),
    steelMat,
  )
  mainShaft.rotation.z = Math.PI / 2
  shaftGroup.add(mainShaft)
  for (let i = -4; i <= 4; i++) {
    const flange = new T.Mesh(
      new T.CylinderGeometry(0.095, 0.095, 0.08, 12),
      brassMat,
    )
    flange.rotation.z = Math.PI / 2
    flange.position.x = i * 1.05
    shaftGroup.add(flange)
  }
  group.add(shaftGroup)
  spinningShafts.push(shaftGroup)

  // 5. Command / CIC & Crew Quarters (Upper hull beneath bridge)
  const cicX = isIowa ? 2.1 : 2.9
  const cicTable = new T.Mesh(new T.BoxGeometry(0.9, 0.24, 0.44), crewMat)
  cicTable.position.set(cicX, 0.62, -0.32)
  group.add(cicTable)
  const cicScreen = new T.Mesh(
    new T.BoxGeometry(0.76, 0.04, 0.34),
    radarGlowMat,
  )
  cicScreen.position.set(cicX, 0.76, -0.32)
  group.add(cicScreen)
  const wallRadar = new T.Mesh(
    new T.BoxGeometry(0.65, 0.34, 0.05),
    radarGlowMat,
  )
  wallRadar.position.set(cicX, 0.88, -0.57)
  group.add(wallRadar)

  // Crew bunks (clean stylized tiers)
  for (const cx of [cicX + 1.5, cicX - 1.6]) {
    for (const cy of [0.58, 0.78, 0.98]) {
      const bunk = new T.Mesh(new T.BoxGeometry(0.75, 0.06, 0.32), crewMat)
      bunk.position.set(cx, cy, -0.44)
      group.add(bunk)
    }
  }

  // 6. Stern Hydraulic Steering Gear Room
  const steerX = -11.15
  const steerBase = new T.Mesh(new T.BoxGeometry(1.1, 0.36, 0.44), hydroMat)
  steerBase.position.set(steerX, -0.81, -0.3)
  group.add(steerBase)
  const ram = new T.Mesh(
    new T.CylinderGeometry(0.075, 0.075, 1.25, 12),
    steelMat,
  )
  ram.rotation.z = Math.PI / 2
  ram.position.set(steerX - 0.1, -0.62, -0.2)
  group.add(ram)
  const rudderLink = new T.Mesh(
    new T.CylinderGeometry(0.07, 0.07, 0.72, 10),
    brassMat,
  )
  rudderLink.position.set(-11.72, -0.78, -0.26)
  group.add(rudderLink)

  return { group, glowMeshes, spinningShafts }
}

function buildDrydock(
  ownedMaterials: Set<T.Material>,
  ownedTextures: Set<T.Texture>,
): { group: T.Group; keelBlocks: T.Group } {
  const dock = new T.Group()
  const concreteMat = new T.MeshStandardMaterial({
    color: 0x3b4854,
    roughness: 0.88,
    metalness: 0.06,
  })
  const stepMat = new T.MeshStandardMaterial({
    color: 0x4b5b69,
    roughness: 0.82,
    metalness: 0.08,
  })
  const woodBlockMat = new T.MeshStandardMaterial({
    color: 0x6b5239,
    roughness: 0.86,
    metalness: 0.04,
  })
  const safetyMat = new T.MeshStandardMaterial({
    color: 0xe6b84c,
    roughness: 0.45,
    metalness: 0.25,
  })
  const waterlineMat = new T.MeshBasicMaterial({
    color: 0x5ce6ff,
    transparent: true,
    opacity: 0.65,
  })
  for (const m of [
    concreteMat,
    stepMat,
    woodBlockMat,
    safetyMat,
    waterlineMat,
  ]) {
    ownedMaterials.add(m)
  }

  // Main drydock basin floor at y = -2.25 (open near-side & ends so hull is never occluded)
  const floor = new T.Mesh(new T.BoxGeometry(42, 0.4, 14.4), concreteMat)
  floor.position.set(0, -2.45, -0.6)
  floor.receiveShadow = true
  dock.add(floor)

  // Stepped architectural altars only on the far (-z) backdrop wall so front, overview, and stern stay completely unobstructed
  const steps: [number, number, number][] = [
    [-1.95, 0.6, -5.8],
    [-1.25, 0.8, -6.6],
    [-0.35, 1.0, -7.4],
    [0.65, 1.0, -8.2],
  ]
  for (const [y, h, zPos] of steps) {
    const altar = new T.Mesh(new T.BoxGeometry(42, h, 1.1), stepMat)
    altar.position.set(0, y, zPos)
    altar.receiveShadow = true
    dock.add(altar)
  }
  // Yellow safety coping stripe along far top quay
  const coping = new T.Mesh(new T.BoxGeometry(41.8, 0.08, 0.2), safetyMat)
  coping.position.set(0, 1.18, -7.72)
  dock.add(coping)

  // Glowing waterline 0m guide line along far drydock wall
  const wl = new T.Mesh(new T.BoxGeometry(36, 0.04, 0.05), waterlineMat)
  wl.position.set(0, 0.0, -6.82)
  dock.add(wl)

  // Low floor uplight floodlight fixtures illuminating the red lower hull
  for (const s of [-1, 1]) {
    for (let x = -13; x <= 13; x += 6.5) {
      const lamp = new T.Mesh(new T.BoxGeometry(0.42, 0.22, 0.32), safetyMat)
      lamp.position.set(x, -2.14, s * 3.1)
      dock.add(lamp)
    }
  }

  // Keel blocks along the centerline supporting the ship hull
  const keelBlocks = new T.Group()
  for (let x = -10.0; x <= 12.6; x += 1.45) {
    const block = new T.Mesh(new T.BoxGeometry(0.48, 0.72, 1.05), woodBlockMat)
    block.position.set(x, -1.89, 0)
    block.receiveShadow = true
    block.castShadow = true
    keelBlocks.add(block)
  }
  dock.add(keelBlocks)

  // Dock floor plaque
  const plaqueTex = createPlaqueTexture(
    '건선거 (드라이독)',
    '물을 빼고 물 아래 선체·스크루를 살펴보세요',
    '#ffd166',
    ownedTextures,
  )
  const plaqueMat = new T.MeshBasicMaterial({ map: plaqueTex })
  ownedMaterials.add(plaqueMat)
  const plaque = new T.Mesh(new T.PlaneGeometry(5.6, 1.55), plaqueMat)
  plaque.rotation.x = -Math.PI / 2
  plaque.position.set(0, -2.23, 3.9)
  dock.add(plaque)

  return { group: dock, keelBlocks }
}

function buildWaterPlane(ownedMaterials: Set<T.Material>): {
  mesh: T.Mesh
  uniforms: { uTime: { value: number }; uOpacity: { value: number } }
} {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.44 },
  }
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(dot(wp.xz, vec2(0.28, 0.19)) + uTime * 0.95) * 0.022;
        float w2 = sin(dot(wp.xz, vec2(-0.17, 0.34)) - uTime * 0.78) * 0.018;
        float w3 = sin(dot(wp.xz, vec2(0.41, -0.29)) + uTime * 1.12) * 0.012;
        wp.y += w1 + w2 + w3;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.03 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float dist = length(vWorldPos.xz);
        vec2 p = vWorldPos.xz * 0.13;
        vec2 drift1 = vec2(uTime * 0.05, -uTime * 0.03);
        vec2 drift2 = vec2(-uTime * 0.038, uTime * 0.044);

        float warp = fbm(p * 0.85 + drift1);
        float swellA = fbm(p * 1.4 + vec2(warp * 1.3, -warp * 1.05) + drift2);
        float swellB = fbm(p * 2.9 - drift1 * 1.35 + vec2(swellA * 0.85));

        float waveBand =
          0.5 +
          0.26 * sin(dot(vWorldPos.xz, vec2(0.24, 0.37)) + warp * 3.1 + uTime * 0.68) +
          0.20 * sin(dot(vWorldPos.xz, vec2(-0.33, 0.21)) + swellA * 2.7 - uTime * 0.55);

        vec3 deep = vec3(0.045, 0.21, 0.36);
        vec3 mid = vec3(0.085, 0.34, 0.50);
        vec3 shallow = vec3(0.13, 0.48, 0.63);
        vec3 col = mix(shallow, mid, smoothstep(8.0, 48.0, dist));
        col = mix(col, deep, smoothstep(42.0, 125.0, dist));

        col += vec3(0.05, 0.11, 0.14) * (swellA - 0.5) * 0.72;
        float glint = smoothstep(0.65, 0.93, swellB * 0.65 + waveBand * 0.35);
        col += vec3(0.15, 0.27, 0.34) * glint * 0.32;

        float fade = 1.0 - smoothstep(85.0, 170.0, dist);
        gl_FragColor = vec4(col, uOpacity * fade);
      }
    `,
  })
  ownedMaterials.add(mat)
  const geo = new T.PlaneGeometry(340, 340, 72, 72)
  geo.rotateX(-Math.PI / 2)
  const mesh = new T.Mesh(geo, mat)
  mesh.renderOrder = 4
  return { mesh, uniforms }
}

function buildSkyDome(ownedMaterials: Set<T.Material>): {
  mesh: T.Mesh
  uniforms: {
    uTop: { value: T.Color }
    uHorizon: { value: T.Color }
    uBottom: { value: T.Color }
  }
} {
  const uniforms = {
    uTop: { value: new T.Color(0x0b2540) },
    uHorizon: { value: new T.Color(0x3a6f96) },
    uBottom: { value: new T.Color(0x071828) },
  }
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 col = y >= 0.0
          ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.65))
          : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  ownedMaterials.add(mat)
  const mesh = new T.Mesh(new T.SphereGeometry(240, 32, 20), mat)
  return { mesh, uniforms }
}

function cloneForClipping(
  root: T.Object3D,
  kind: ShipClass,
  clipPlanes: T.Plane[],
  ownedMaterials: Set<T.Material>,
) {
  const map = new Map<T.Material, T.Material>()
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const apply = (m: T.Material): T.Material => {
      const cached = map.get(m)
      if (cached) return cached
      const cloned = m.clone()
      if (
        m instanceof T.MeshStandardMaterial &&
        cloned instanceof T.MeshStandardMaterial
      ) {
        cloned.onBeforeCompile = m.onBeforeCompile
        cloned.customProgramCacheKey = () => `museum-clip-${kind}`
      }
      cloned.clippingPlanes = clipPlanes
      cloned.clipShadows = true
      ownedMaterials.add(cloned)
      map.set(m, cloned)
      return cloned
    }
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(apply)
    } else if (obj.material) {
      obj.material = apply(obj.material)
    }
  })
}

function disposeObjectGeometries(root: T.Object3D) {
  const seen = new Set<T.BufferGeometry>()
  root.traverse((obj) => {
    if (
      (obj instanceof T.Mesh ||
        obj instanceof T.Line ||
        obj instanceof T.Points) &&
      obj.geometry
    ) {
      seen.add(obj.geometry)
    }
  })
  for (const geo of seen) geo.dispose()
}

interface CarrierComparisonRig {
  group: T.Group
  models: Record<CarrierId, CarrierModel>
  closedHangarInternals: T.Object3D[]
  hangarShown: boolean
  plaques: T.Group
  ownedMaterials: Set<T.Material>
  ownedTextures: Set<T.Texture>
}

function isClosedHangarMaterial(mat: T.Material | T.Material[]): boolean {
  if (Array.isArray(mat)) {
    return mat.length > 0 && mat.every(isClosedHangarMaterial)
  }
  const key = mat.customProgramCacheKey?.()
  return (
    key === 'naval-carrier-hangar-wall' ||
    key === 'naval-carrier-warm-lamp' ||
    key === 'naval-carrier-taiho-hangar-floor' ||
    key === 'naval-carrier-shinano-hangar-floor'
  )
}

// One carrier at true scale, stern on the 0m line, dressed with planes and 1.65m crew
function addCarrierToRig(
  id: CarrierId,
  group: T.Group,
  plaques: T.Group,
  closedHangarInternals: T.Object3D[],
  ownedMaterials: Set<T.Material>,
  ownedTextures: Set<T.Texture>,
): CarrierModel {
  const s = carrierScale(id)
  const deck = CARRIER_DECKS[id]
  const show = CARRIER_EXHIBIT[id]
  const model = createCarrier(id)

  const wrapper = new T.Group()
  wrapper.position.set(carrierXOffset(id), 0, SCALE_SHIP_Z[id])
  const inner = new T.Group()
  inner.scale.setScalar(s)
  inner.add(model.root)
  wrapper.add(inner)
  group.add(wrapper)

  // Folded-wing torpedo bomber riding flush on the elevator platform
  const liftPlane = createWarplane('torpedo', show.faction)
  liftPlane.fold(1)
  liftPlane.gear(true)
  model.lift.add(liftPlane.root)

  // Everything on the flight deck hangs off `roof`, so the cutaway hides it too
  const deckPlane = createWarplane('dive', show.faction)
  deckPlane.fold(0)
  deckPlane.gear(true)
  deckPlane.root.position.set(show.deckPlane[0], deck.deckY, show.deckPlane[1])
  model.roof.add(deckPlane.root)

  const addHuman = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    yaw: number,
    lead = true,
  ) => {
    const human = buildHumanSilhouette(
      HUMAN_HEIGHT_U / s,
      lead ? 0xffc41f : 0xffb319,
      lead ? 0xf59e0b : 0xea8c00,
      ownedMaterials,
      lead,
    )
    human.position.set(x, y, z)
    human.rotation.y = yaw
    parent.add(human)
    return human
  }
  const [humanX, humanZ] = SCALE_HUMAN_XZ[id]
  addHuman(model.roof, humanX, deck.deckY, humanZ, 0.55)
  // Hangar crew, so the cutaway keeps its human scale
  const hangarHuman = addHuman(model.root, -0.4, deck.hangarY, -0.55, 0.4)
  if (id === 'wasp') {
    addHuman(model.roof, -0.62, deck.deckY, -1.52, -2.3, false)
  }

  // Enclosed armored hangars (Taiho & Shinano) are fully sealed when closed;
  // Wasp has open roller shutters so its hangar stays visible.
  if (deck.elevatorMode === 'centerline') {
    closedHangarInternals.push(hangarHuman)
    for (const child of model.root.children) {
      if (
        child.name.startsWith('warplane_') ||
        (child instanceof T.Mesh && isClosedHangarMaterial(child.material))
      ) {
        closedHangarInternals.push(child)
      }
    }
    for (const child of model.roof.children) {
      if (child instanceof T.Mesh && isClosedHangarMaterial(child.material)) {
        closedHangarInternals.push(child)
      }
    }
    for (const child of model.side.children) {
      if (child instanceof T.Mesh && isClosedHangarMaterial(child.material)) {
        closedHangarInternals.push(child)
      }
    }
  }

  // Name plaque beyond the bow, upright for the port (-Z) hero camera
  const plaqueMat = new T.MeshBasicMaterial({
    map: createPlaqueTexture(
      `${CARRIER_SPECS[id].name} ${CARRIER_SPECS[id].code} (${CARRIER_SPECS[id].lengthM.toFixed(1)}m)`,
      show.plaque,
      show.accent,
      ownedTextures,
    ),
  })
  ownedMaterials.add(plaqueMat)
  const plaqueGeo = new T.PlaneGeometry(6.6, 1.86)
  plaqueGeo.rotateX(-Math.PI / 2)
  plaqueGeo.rotateY(Math.PI)
  const plaque = new T.Mesh(plaqueGeo, plaqueMat)
  plaque.position.set(20.3, 0.06, SCALE_SHIP_Z[id])
  plaques.add(plaque)

  return model
}

function buildCarrierComparisonRig(): CarrierComparisonRig {
  const group = new T.Group()
  const ownedMaterials = new Set<T.Material>()
  const ownedTextures = new Set<T.Texture>()
  const closedHangarInternals: T.Object3D[] = []
  const plaques = new T.Group()
  group.add(plaques)
  const add = (id: CarrierId) =>
    addCarrierToRig(
      id,
      group,
      plaques,
      closedHangarInternals,
      ownedMaterials,
      ownedTextures,
    )
  const models: Record<CarrierId, CarrierModel> = {
    shinano: add('shinano'),
    wasp: add('wasp'),
    taiho: add('taiho'),
  }

  // Common true-scale 0m-270m meter ruler between Wasp and Shinano
  const rulerBaseMat = new T.MeshStandardMaterial({
    color: 0x0d2336,
    roughness: 0.6,
    metalness: 0.2,
  })
  const rulerTopMat = new T.MeshStandardMaterial({
    map: createCarrierRulerTexture(ownedTextures),
    roughness: 0.48,
    metalness: 0.14,
  })
  ownedMaterials.add(rulerBaseMat)
  ownedMaterials.add(rulerTopMat)

  const rulerBase = new T.Mesh(
    new T.BoxGeometry(32.0, 0.08, 2.35),
    rulerBaseMat,
  )
  rulerBase.position.set(0, 0.04, CARRIER_RULER_Z)
  rulerBase.receiveShadow = true
  group.add(rulerBase)

  const rulerTopGeo = new T.PlaneGeometry(32.0, 2.35)
  rulerTopGeo.rotateX(-Math.PI / 2)
  rulerTopGeo.rotateY(Math.PI)
  const rulerTop = new T.Mesh(rulerTopGeo, rulerTopMat)
  rulerTop.position.set(0, 0.084, CARRIER_RULER_Z)
  rulerTop.receiveShadow = true
  group.add(rulerTop)

  // Bow length bracket over the ruler: 260.6m Taiho to 266.0m Shinano (Wasp is 0.2m shorter)
  const taihoBowX = -16 + CARRIER_SPECS.taiho.lengthM * UNITS_PER_METER
  const longBowX = -16 + CARRIER_SPECS.shinano.lengthM * UNITS_PER_METER
  const diffMat = new T.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.85,
  })
  ownedMaterials.add(diffMat)
  const diffBar = new T.Mesh(
    new T.BoxGeometry(longBowX - taihoBowX, 0.06, 0.12),
    diffMat,
  )
  diffBar.position.set((taihoBowX + longBowX) * 0.5, 0.15, CARRIER_RULER_Z)
  group.add(diffBar)
  // The Taiho post stops at the centre line so it never crosses the Shinano and Wasp rows
  const endPosts: [number, number, number][] = [
    [taihoBowX, 1.175, 0.5875],
    [longBowX, 2.35, 0],
  ]
  for (const [bx, len, dz] of endPosts) {
    const post = new T.Mesh(new T.BoxGeometry(0.06, 0.1, len), diffMat)
    post.position.set(bx, 0.13, CARRIER_RULER_Z + dz)
    group.add(post)
  }

  // 1.65m visitor on the ruler walkway near the bows
  const rulerHuman = buildHumanSilhouette(
    HUMAN_HEIGHT_U,
    0xffc41f,
    0xf59e0b,
    ownedMaterials,
    true,
  )
  rulerHuman.position.set(13.6, 0.08, CARRIER_RULER_Z)
  group.add(rulerHuman)

  return {
    group,
    models,
    closedHangarInternals,
    hangarShown: true,
    plaques,
    ownedMaterials,
    ownedTextures,
  }
}

function disposeCarrierComparisonRig(rig: CarrierComparisonRig) {
  rig.closedHangarInternals.length = 0
  disposeObjectGeometries(rig.group)
  for (const mat of rig.ownedMaterials) {
    if (!isSharedCarrierMaterial(mat)) {
      mat.dispose()
    }
  }
  for (const tex of rig.ownedTextures) {
    tex.dispose()
  }
  rig.ownedMaterials.clear()
  rig.ownedTextures.clear()
}

// Inline SVG icons for mode buttons & controls (zero risk of missing icon exports)
function IconRuler() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" />
      <path d="m14.5 12.5 2-2" />
      <path d="m11.5 9.5 2-2" />
      <path d="m8.5 6.5 2-2" />
      <path d="m17.5 15.5 2-2" />
    </svg>
  )
}

function IconWaves() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
      <path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
      <path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
    </svg>
  )
}

function IconCutaway() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
    </svg>
  )
}

function IconWalk() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="13" cy="4.5" r="2" />
      <path d="M10.5 21 12 15l-2.5-2.5 1.5-4.5 3.5 1.5 2.5 2" />
      <path d="m14.5 15.5 2 5.5" />
      <path d="m7.5 10.5 2-2.5" />
    </svg>
  )
}

function IconArrow({ dir }: { dir: 'up' | 'down' | 'left' | 'right' }) {
  const rot =
    dir === 'up' ? 0 : dir === 'right' ? 90 : dir === 'down' ? 180 : 270
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: `rotate(${rot}deg)` }}
    >
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  )
}

function IconChevron({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function IconPin({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
      {!active && <path d="M4 4l16 16" />}
    </svg>
  )
}

function isObjectChainVisible(obj: T.Object3D | null): boolean {
  let cur: T.Object3D | null = obj
  while (cur) {
    if (!cur.visible) return false
    cur = cur.parent
  }
  return true
}

function frameGoalForViewport(
  goal: CameraGoal,
  minAspectH: number,
  maxScale: number,
  free: FreeRect,
): CameraGoal {
  const h = Math.max(1, window.innerHeight)
  const freeAspectH = Math.max(0.24, free.width / h)
  const freeHeightRatio = Math.max(0.28, free.height / h)
  const scaleX = minAspectH / freeAspectH
  const scaleY = freeHeightRatio < 0.78 ? 0.78 / freeHeightRatio : 1
  const distScale = T.MathUtils.clamp(Math.max(1, scaleX, scaleY), 1, maxScale)
  if (distScale <= 1.005) return goal
  const offset = goal.pos.clone().sub(goal.target).multiplyScalar(distScale)
  return {
    pos: goal.target.clone().add(offset),
    target: goal.target.clone(),
  }
}

export default function Museum({
  ship,
  onClose,
  initialExhibit,
}: MuseumProps) {
  // Opening the museum from a carrier goes straight to the carrier hall
  const [exhibit, setExhibit] = useState<ExhibitTab>(
    initialExhibit ?? (isCarrierId(ship) ? 'carrier' : 'surface'),
  )
  const [mode, setMode] = useState<MuseumMode>('scale')
  const [activeShip, setActiveShip] = useState<SurfaceShip>(
    isSurfaceShip(ship) ? ship : 'iowa',
  )
  const [scaleFocus, setScaleFocus] = useState<ScaleFocus>('overview')
  const [carrierFocus, setCarrierFocus] = useState<CarrierFocus>('overview')
  const [carrierCutaway, setCarrierCutaway] = useState<boolean>(false)
  const [carrierLiftRunning, setCarrierLiftRunning] = useState<boolean>(false)
  const [carrierLiftStatus, setCarrierLiftStatus] =
    useState<CarrierLiftStatus>('deck')
  const [underwaterEnv, setUnderwaterEnv] = useState<UnderwaterEnv>('drydock')
  const [underwaterFocus, setUnderwaterFocus] =
    useState<UnderwaterFocus>('full')
  const [cutawayZone, setCutawayZone] = useState<CutawayZoneId>('armor')
  const [cutawayOpen, setCutawayOpen] = useState<number>(100)
  const [walkStop, setWalkStop] = useState<WalkStopId>('bow')
  const [walkProgress, setWalkProgress] = useState<number>(0.02)
  const [autoWalk, setAutoWalk] = useState<boolean>(false)
  const [cardCollapsed, setCardCollapsed] = useState<boolean>(true)
  const [pinsVisible, setPinsVisible] = useState(false)
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [activePad, setActivePad] = useState<string>('')
  const [pinList, setPinList] = useState<PinItem[]>([])

  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const topbarRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const pinElsRef = useRef<Record<string, HTMLButtonElement | null>>({})

  // Live mutable refs accessed inside the Three.js RAF loop without re-creating the scene
  const stateRef = useRef({
    exhibit,
    mode,
    activeShip,
    scaleFocus,
    carrierFocus,
    carrierCutaway,
    carrierLiftRunning,
    underwaterEnv,
    underwaterFocus,
    cutawayZone,
    cutawayOpen,
    walkStop,
    autoWalk,
    cardCollapsed,
    pinsVisible,
  })
  stateRef.current = {
    exhibit,
    mode,
    activeShip,
    scaleFocus,
    carrierFocus,
    carrierCutaway,
    carrierLiftRunning,
    underwaterEnv,
    underwaterFocus,
    cutawayZone,
    cutawayOpen,
    walkStop,
    autoWalk,
    cardCollapsed,
    pinsVisible,
  }

  const freeRectRef = useRef<FreeRect>({
    left: 8,
    top: 88,
    right: Math.max(120, window.innerWidth - 8),
    bottom: Math.max(180, window.innerHeight - 56),
    width: Math.max(100, window.innerWidth - 16),
    height: Math.max(100, window.innerHeight - 144),
    cx: window.innerWidth * 0.5,
    cy: window.innerHeight * 0.5,
  })

  const viewOffsetRef = useRef({
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    appliedX: 0,
    appliedY: 0,
    lastW: 0,
    lastH: 0,
    initialized: false,
  })

  const isManualOrbitRef = useRef<boolean>(false)

  const measureFreeRect = useCallback((): FreeRect => {
    const w = Math.max(1, window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    let left = 8
    let right = w - 8
    let top = 8
    let bottom = h - 8

    const topbar = topbarRef.current
    if (topbar) {
      const r = topbar.getBoundingClientRect()
      if (r.height > 0) {
        top = Math.min(h * 0.44, Math.max(top, r.bottom + 6))
      }
    } else {
      top = w < 640 ? 112 : h < 480 ? 74 : 88
    }

    const collapsed = stateRef.current.cardCollapsed
    const card = cardRef.current
    if (!collapsed && card) {
      const r = card.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        const isBottomSheet = w < 640 || r.width >= w * 0.62
        if (isBottomSheet) {
          bottom = Math.max(top + 110, Math.min(bottom, r.top - 8))
        } else {
          left = Math.min(w * 0.54, Math.max(left, r.right + 10))
        }
      }
    } else if (collapsed && dockRef.current) {
      const r = dockRef.current.getBoundingClientRect()
      if (r.height > 0) {
        bottom = Math.max(top + 120, Math.min(bottom, r.top - 6))
      }
    } else {
      bottom = Math.max(top + 120, h - 54)
    }

    const width = Math.max(100, right - left)
    const height = Math.max(100, bottom - top)
    const next: FreeRect = {
      left,
      top,
      right,
      bottom,
      width,
      height,
      cx: (left + right) * 0.5,
      cy: (top + bottom) * 0.5,
    }
    freeRectRef.current = next
    const vo = viewOffsetRef.current
    if (
      stateRef.current.exhibit === 'surface' &&
      stateRef.current.mode === 'walk'
    ) {
      vo.targetX = 0
      vo.targetY = 0
    } else {
      vo.targetX = w * 0.5 - next.cx
      vo.targetY = h * 0.5 - next.cy
    }
    return next
  }, [])

  const carrierLiftRef = useRef({
    cycleTime: 0,
    // 0 = flight deck, 1 = hangar floor
    depth: 0,
    status: 'deck' as CarrierLiftStatus,
  })

  const walkRef = useRef({
    t: 0.02,
    targetT: null as number | null,
    yaw: Math.PI,
    pitch: 0.14,
    targetYaw: null as number | null,
    targetPitch: null as number | null,
    forward: 0,
    turn: 0,
    walkSign: 1,
    lastUiSync: 0,
  })

  const camGoalRef = useRef<CameraGoal | null>(null)
  const keysRef = useRef<Set<string>>(new Set())
  const padInputRef = useRef({ forward: 0, turn: 0 })
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Compute target camera framing for orbit modes (adapts to portrait & free viewport)
  const computeOrbitGoal = useCallback(
    (
      nextMode: MuseumMode,
      nextShip: ShipClass,
      nextScaleFocus: ScaleFocus,
      nextUnderwaterFocus: UnderwaterFocus,
      nextCutawayZone: CutawayZoneId,
      freeOverride?: FreeRect,
    ): CameraGoal => {
      const free = freeOverride ?? measureFreeRect()
      const s = shipScale(nextShip)
      const prof = HULL_PROFILES[nextShip]
      const lenRatio = (prof.halfLength * s) / 16
      if (nextMode === 'scale') {
        if (nextScaleFocus === 'human-gun') {
          const shipZ = SCALE_SHIP_Z[nextShip]
          const shipXOffset = shipSternAlignX(nextShip)
          const [localHumanX, localHumanZ] = SCALE_HUMAN_XZ[nextShip]
          const deckY = prof.deckSheer(localHumanX) * s
          const humanX = localHumanX * s + shipXOffset
          const humanZ = shipZ + localHumanZ * s
          return frameGoalForViewport(
            {
              pos: new T.Vector3(humanX + 0.45, deckY + 0.36, humanZ + 1.12),
              target: new T.Vector3(
                humanX - 0.52,
                deckY + 0.3,
                shipZ + 0.22 * s,
              ),
            },
            0.88,
            1.65,
            free,
          )
        }
        if (nextScaleFocus === 'bow-diff') {
          return frameGoalForViewport(
            {
              pos: new T.Vector3(22.2, 8.2, 13.8),
              target: new T.Vector3(15.2, 0.9, -2.8),
            },
            1.02,
            1.95,
            free,
          )
        }
        if (nextScaleFocus === 'beam') {
          return frameGoalForViewport(
            {
              pos: new T.Vector3(45.5, 13.8, -1.4),
              target: new T.Vector3(2.5, 0.6, -1.4),
            },
            1.32,
            2.9,
            free,
          )
        }
        return frameGoalForViewport(
          {
            pos: new T.Vector3(10.0, 57.5, 34.5),
            target: new T.Vector3(3.2, -0.8, -1.4),
          },
          1.26,
          4.2,
          free,
        )
      }

      if (nextMode === 'underwater') {
        const effHalfL = prof.halfLength * s
        const zoomSc = 0.48 + 0.52 * lenRatio
        if (nextUnderwaterFocus === 'props') {
          return frameGoalForViewport(
            {
              pos: new T.Vector3(
                -effHalfL * 1.22,
                -0.65 - 0.2 * lenRatio,
                6.4 * zoomSc,
              ),
              target: new T.Vector3(
                -effHalfL * 0.82,
                prof.maxKeelDepth * s * 0.72,
                0.0,
              ),
            },
            0.92,
            1.75,
            free,
          )
        }
        if (nextUnderwaterFocus === 'bow') {
          return frameGoalForViewport(
            {
              pos: new T.Vector3(effHalfL * 1.18, -0.32, 6.8 * zoomSc),
              target: new T.Vector3(
                effHalfL * 0.82,
                prof.maxKeelDepth * s * 0.58,
                0.0,
              ),
            },
            0.92,
            1.75,
            free,
          )
        }
        return frameGoalForViewport(
          {
            pos: new T.Vector3(-9.0 * zoomSc, -0.85, 28.5 * zoomSc),
            target: new T.Vector3(-2.2 * zoomSc, -1.35 * zoomSc, 0.0),
          },
          1.54,
          4.4,
          free,
        )
      }

      // Cutaway mode (or orbit overview for ships without detailed cutaway yet)
      if (!hasDetailedInterior(nextShip)) {
        const zoomSc = 0.48 + 0.52 * lenRatio
        return frameGoalForViewport(
          {
            pos: new T.Vector3(6.0 * zoomSc, 5.2 * zoomSc, 21.5 * zoomSc),
            target: new T.Vector3(0, 0.6, 0),
          },
          1.64,
          4.8,
          free,
        )
      }
      const zones = getCutawayZones(nextShip)
      const zMeta = zones.find((z) => z.id === nextCutawayZone) ?? zones[0]
      if (nextCutawayZone === 'armor') {
        return frameGoalForViewport(
          {
            pos: new T.Vector3(2.5, 3.2, 23.2),
            target: new T.Vector3(-0.3, 0.0, 0.0),
          },
          1.87,
          5.3,
          free,
        )
      }
      return frameGoalForViewport(
        {
          pos: new T.Vector3(
            zMeta.pos[0] * s + zMeta.camOffset[0],
            zMeta.pos[1] * s + zMeta.camOffset[1],
            zMeta.pos[2] * s + zMeta.camOffset[2],
          ),
          target: new T.Vector3(
            zMeta.pos[0] * s,
            zMeta.pos[1] * s,
            zMeta.pos[2] * s,
          ),
        },
        0.92,
        1.8,
        free,
      )
    },
    [measureFreeRect],
  )

  const jumpToWalkStop = useCallback(
    (stopId: WalkStopId, nextShip: ShipClass = stateRef.current.activeShip) => {
      const stops = getWalkStops(detailShip(nextShip))
      const st = stops.find((item) => item.id === stopId) ?? stops[0]
      setWalkStop(st.id)
      setAutoWalk(false)
      walkRef.current.targetT = st.t
      walkRef.current.targetYaw = st.lookYaw
      walkRef.current.targetPitch = st.lookPitch
    },
    [],
  )

  const handleModeChange = useCallback(
    (nextMode: MuseumMode) => {
      setMode(nextMode)
      setAutoWalk(false)
      isManualOrbitRef.current = false
      if (nextMode === 'walk') {
        const curShip = stateRef.current.activeShip
        const stops = getWalkStops(detailShip(curShip))
        const bow = stops[0]
        setWalkStop('bow')
        setWalkProgress(bow.t)
        walkRef.current.t = bow.t
        walkRef.current.targetT = null
        walkRef.current.yaw = bow.lookYaw
        walkRef.current.pitch = bow.lookPitch
        walkRef.current.targetYaw = null
        walkRef.current.targetPitch = null
        // Ships without a deck walk yet are shown from the outside instead
        camGoalRef.current = hasDetailedInterior(curShip)
          ? null
          : computeOrbitGoal('walk', curShip, 'overview', 'full', 'armor')
      } else {
        if (nextMode === 'cutaway') {
          setCutawayOpen(100)
        }
        camGoalRef.current = computeOrbitGoal(
          nextMode,
          stateRef.current.activeShip,
          nextMode === 'scale' ? 'overview' : stateRef.current.scaleFocus,
          nextMode === 'underwater' ? 'full' : stateRef.current.underwaterFocus,
          nextMode === 'cutaway' ? 'armor' : stateRef.current.cutawayZone,
        )
        if (nextMode === 'scale') setScaleFocus('overview')
        if (nextMode === 'underwater') setUnderwaterFocus('full')
        if (nextMode === 'cutaway') setCutawayZone('armor')
      }
    },
    [computeOrbitGoal],
  )

  const handleShipChange = useCallback(
    (nextShip: SurfaceShip) => {
      setActiveShip(nextShip)
      setAutoWalk(false)
      const curMode = stateRef.current.mode
      if (curMode === 'walk') {
        const stops = getWalkStops(detailShip(nextShip))
        const match =
          stops.find((st) => st.id === stateRef.current.walkStop) ?? stops[0]
        walkRef.current.t = match.t
        walkRef.current.targetT = null
        walkRef.current.yaw = match.lookYaw
        walkRef.current.pitch = match.lookPitch
        walkRef.current.targetYaw = null
        walkRef.current.targetPitch = null
        setWalkProgress(match.t)
        if (!hasDetailedInterior(nextShip)) {
          isManualOrbitRef.current = false
          camGoalRef.current = computeOrbitGoal(
            'walk',
            nextShip,
            'overview',
            'full',
            'armor',
          )
        }
      } else {
        isManualOrbitRef.current = false
        camGoalRef.current = computeOrbitGoal(
          curMode,
          nextShip,
          stateRef.current.scaleFocus,
          stateRef.current.underwaterFocus,
          stateRef.current.cutawayZone,
        )
      }
    },
    [computeOrbitGoal],
  )

  const computeCarrierGoal = useCallback(
    (nextFocus: CarrierFocus, freeOverride?: FreeRect): CameraGoal => {
      const free = freeOverride ?? measureFreeRect()
      if (nextFocus === 'elevators') {
        return frameGoalForViewport(
          {
            pos: new T.Vector3(-14.8, 16.8, -20.4),
            target: new T.Vector3(-4.8, 1.7, -0.6),
          },
          1.05,
          2.3,
          free,
        )
      }
      if (nextFocus === 'human-plane') {
        const waspS = carrierScale('wasp')
        const [humanX, humanZ] = SCALE_HUMAN_XZ.wasp
        const hx = humanX * waspS + carrierXOffset('wasp')
        const hy = CARRIER_DECKS.wasp.deckY * waspS
        const hz = SCALE_SHIP_Z.wasp + humanZ * waspS
        return frameGoalForViewport(
          {
            pos: new T.Vector3(hx - 1.55, hy + 0.88, hz - 1.92),
            target: new T.Vector3(hx + 0.55, hy + 0.28, hz + 0.65),
          },
          0.88,
          1.65,
          free,
        )
      }
      if (nextFocus === 'hangars') {
        return frameGoalForViewport(
          {
            pos: new T.Vector3(11.5, 26.0, 32.5),
            target: new T.Vector3(2.2, 0.8, 0.6),
          },
          1.42,
          3.6,
          free,
        )
      }
      // Hero overview from port-elevated side so Wasp's port deck-edge elevator (-Z)
      // and the centerline elevators of Shinano and Taiho are all visible at once.
      return frameGoalForViewport(
        {
          pos: new T.Vector3(-6.0, 35.0, -30.0),
          target: new T.Vector3(3.0, 0.8, 0.4),
        },
        1.5,
        4.8,
        free,
      )
    },
    [measureFreeRect],
  )

  const handleCarrierFocus = useCallback(
    (nextFocus: CarrierFocus) => {
      setCarrierFocus(nextFocus)
      isManualOrbitRef.current = false
      if (nextFocus === 'human-plane') {
        setCarrierCutaway(false)
      } else if (nextFocus === 'hangars') {
        setCarrierCutaway(true)
      }
      camGoalRef.current = computeCarrierGoal(nextFocus)
    },
    [computeCarrierGoal],
  )

  const handleExhibitChange = useCallback(
    (nextExhibit: ExhibitTab) => {
      if (nextExhibit === stateRef.current.exhibit) return
      setExhibit(nextExhibit)
      setAutoWalk(false)
      isManualOrbitRef.current = false
      if (nextExhibit === 'carrier') {
        setCarrierFocus('overview')
        setCarrierCutaway(false)
        setCarrierLiftRunning(false)
        setCarrierLiftStatus('deck')
        carrierLiftRef.current.cycleTime = 0
        carrierLiftRef.current.depth = 0
        carrierLiftRef.current.status = 'deck'
        camGoalRef.current = computeCarrierGoal('overview')
      } else {
        const curMode = stateRef.current.mode
        const curShip = stateRef.current.activeShip
        if (curMode === 'walk') {
          camGoalRef.current = null
        } else {
          camGoalRef.current = computeOrbitGoal(
            curMode,
            curShip,
            stateRef.current.scaleFocus,
            stateRef.current.underwaterFocus,
            stateRef.current.cutawayZone,
          )
        }
      }
    },
    [computeCarrierGoal, computeOrbitGoal],
  )

  const handleReset = useCallback(() => {
    setAutoWalk(false)
    isManualOrbitRef.current = false
    const free = measureFreeRect()
    if (stateRef.current.exhibit === 'carrier') {
      setCarrierFocus('overview')
      setCarrierCutaway(false)
      setCarrierLiftRunning(false)
      setCarrierLiftStatus('deck')
      carrierLiftRef.current.cycleTime = 0
      carrierLiftRef.current.depth = 0
      carrierLiftRef.current.status = 'deck'
      camGoalRef.current = computeCarrierGoal('overview', free)
      return
    }
    const curMode = stateRef.current.mode
    const curShip = stateRef.current.activeShip
    if (curMode === 'walk') {
      const bow = getWalkStops(detailShip(curShip))[0]
      setWalkStop('bow')
      setWalkProgress(bow.t)
      walkRef.current.t = bow.t
      walkRef.current.targetT = null
      walkRef.current.yaw = bow.lookYaw
      walkRef.current.pitch = bow.lookPitch
      walkRef.current.targetYaw = null
      walkRef.current.targetPitch = null
    } else if (curMode === 'scale') {
      setScaleFocus('overview')
      camGoalRef.current = computeOrbitGoal(
        'scale',
        curShip,
        'overview',
        stateRef.current.underwaterFocus,
        stateRef.current.cutawayZone,
        free,
      )
    } else if (curMode === 'underwater') {
      setUnderwaterFocus('full')
      camGoalRef.current = computeOrbitGoal(
        'underwater',
        curShip,
        stateRef.current.scaleFocus,
        'full',
        stateRef.current.cutawayZone,
        free,
      )
    } else {
      setCutawayZone('armor')
      setCutawayOpen(100)
      camGoalRef.current = computeOrbitGoal(
        'cutaway',
        curShip,
        stateRef.current.scaleFocus,
        stateRef.current.underwaterFocus,
        'armor',
        free,
      )
    }
  }, [computeCarrierGoal, computeOrbitGoal, measureFreeRect])

  const reframeForLayout = useCallback(() => {
    const free = measureFreeRect()
    const st = stateRef.current
    if (st.exhibit === 'surface' && st.mode === 'walk') return
    if (isManualOrbitRef.current) return
    camGoalRef.current =
      st.exhibit === 'carrier'
        ? computeCarrierGoal(st.carrierFocus, free)
        : computeOrbitGoal(
            st.mode,
            st.activeShip,
            st.scaleFocus,
            st.underwaterFocus,
            st.cutawayZone,
            free,
          )
  }, [computeCarrierGoal, computeOrbitGoal, measureFreeRect])

  // Keep visible free area & camera framing synced when explanation card opens/closes or tabs change
  useLayoutEffect(() => {
    const free = measureFreeRect()
    const st = stateRef.current
    if (st.exhibit === 'surface' && st.mode === 'walk') return
    if (!isManualOrbitRef.current) {
      camGoalRef.current =
        st.exhibit === 'carrier'
          ? computeCarrierGoal(st.carrierFocus, free)
          : computeOrbitGoal(
              st.mode,
              st.activeShip,
              st.scaleFocus,
              st.underwaterFocus,
              st.cutawayZone,
              free,
            )
    }
  }, [
    cardCollapsed,
    exhibit,
    mode,
    activeShip,
    measureFreeRect,
    computeCarrierGoal,
    computeOrbitGoal,
  ])

  // Observe topbar/card/dock size changes (e.g. orientation flip or font reflow)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      measureFreeRect()
    })
    if (topbarRef.current) ro.observe(topbarRef.current)
    if (cardRef.current) ro.observe(cardRef.current)
    if (dockRef.current) ro.observe(dockRef.current)
    return () => ro.disconnect()
  }, [cardCollapsed, exhibit, mode, measureFreeRect])

  // Sync projected 3D pin list whenever exhibit, mode, or ship changes
  useEffect(() => {
    if (exhibit === 'carrier') {
      const deckPin = (id: CarrierId, x: number, z: number, lift: number) =>
        new T.Vector3(
          x * carrierScale(id) + carrierXOffset(id),
          CARRIER_DECKS[id].deckY * carrierScale(id) + lift,
          SCALE_SHIP_Z[id] + z * carrierScale(id),
        )
      const [humanX, humanZ] = SCALE_HUMAN_XZ.wasp
      setPinList([
        ...MUSEUM_CARRIERS.map((id) => ({
          id: `${id}-lift`,
          label: `${CARRIER_SPECS[id].name} ${id === 'wasp' ? '옆' : '중앙'} 승강기`,
          // Wasp's label hangs outboard of the lift, clear of the crew label on deck
          worldPos: deckPin(
            id,
            CARRIER_DECKS[id].liftX,
            CARRIER_DECKS[id].liftZ - (id === 'wasp' ? 1.6 : 0),
            id === 'wasp' ? -2 : 0.65,
          ),
          kind: 'carrier' as const,
        })),
        {
          id: 'human-plane',
          label: '1.65m 사람 vs 함재기',
          worldPos: deckPin('wasp', humanX, humanZ, 1.9),
          kind: 'carrier',
        },
        {
          id: 'hangars',
          label: '격납고 단면',
          worldPos: deckPin('shinano', 12.5, 0, 0.35),
          kind: 'carrier',
        },
      ])
      return
    }
    const s = shipScale(activeShip)
    const prof = HULL_PROFILES[activeShip]
    const effHalfL = prof.halfLength * s
    if (mode === 'cutaway') {
      if (!hasDetailedInterior(activeShip)) {
        setPinList([])
        return
      }
      const zones = getCutawayZones(activeShip)
      setPinList(
        zones.map((z) => ({
          id: z.id,
          label: z.label,
          worldPos: new T.Vector3(z.pos[0] * s, z.pos[1] * s, z.pos[2] * s),
          kind: 'cutaway',
        })),
      )
    } else if (mode === 'underwater') {
      setPinList([
        {
          id: 'props',
          label: PROPULSION_TEXT[activeShip].pin,
          worldPos: new T.Vector3(
            -effHalfL * 0.84,
            prof.maxKeelDepth * s * 0.78,
            0.35,
          ),
          kind: 'underwater',
        },
        {
          id: 'bow',
          label:
            activeShip === 'iowa' ||
            activeShip === 'washington' ||
            activeShip === 'montana'
              ? '구상선수 (파도 저항 감소)'
              : '함수 하부 선체',
          worldPos: new T.Vector3(
            effHalfL * 0.9,
            prof.maxKeelDepth * s * 0.68,
            0.2,
          ),
          kind: 'underwater',
        },
      ])
    } else if (mode === 'scale') {
      const shipZ = SCALE_SHIP_Z[activeShip]
      const shipOff = shipSternAlignX(activeShip)
      const [localX, localZ] = SCALE_HUMAN_XZ[activeShip]
      setPinList([
        {
          id: 'human-gun',
          label: '1.65m 사람 vs 주포',
          worldPos: new T.Vector3(
            localX * s + shipOff,
            prof.deckSheer(localX) * s + 0.42,
            shipZ + localZ * s,
          ),
          kind: 'scale',
        },
        {
          id: 'bow-diff',
          label: `최장 ${MONTANA_LEN_M.toFixed(1)}m (+${(MONTANA_LEN_M - IOWA_LEN_M).toFixed(1)}m)`,
          worldPos: new T.Vector3(
            -16 + (IOWA_LEN_M + MONTANA_LEN_M) * 0.5 * UNITS_PER_METER,
            0.65,
            0,
          ),
          kind: 'scale',
        },
      ])
    } else {
      setPinList([])
    }
  }, [exhibit, mode, activeShip])

  // Scoped keyboard handling: keeps all keys inside the museum with zero global side effects
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true })
    const keys = keysRef.current

    const handledGameKeys = new Set([' ', 'm', 'p', 'r', 'f', 'escape'])
    const moveKeys = new Set([
      'arrowup',
      'arrowdown',
      'arrowleft',
      'arrowright',
      'w',
      'a',
      's',
      'd',
    ])

    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current
      if (!root) return
      const target = e.target as Node | null
      const insideMuseum =
        target === document.body ||
        target === document.documentElement ||
        (target !== null && root.contains(target))
      if (!insideMuseum) return

      const k = e.key.toLowerCase()
      if (k === 'escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (moveKeys.has(k)) {
        e.preventDefault()
        e.stopPropagation()
        keys.add(k)
        if (
          stateRef.current.exhibit === 'surface' &&
          stateRef.current.mode === 'walk'
        ) {
          setAutoWalk(false)
          walkRef.current.targetT = null
          walkRef.current.targetYaw = null
          walkRef.current.targetPitch = null
        }
        return
      }
      if (handledGameKeys.has(k)) {
        // Block underlying main.tsx global shortcuts while the museum is open
        e.stopPropagation()
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase())
    }

    const onBlur = () => {
      keys.clear()
      padInputRef.current.forward = 0
      padInputRef.current.turn = 0
    }

    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
      keys.clear()
    }
  }, [])

  // Main Three.js Scene & Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ownedMaterials = new Set<T.Material>()
    const ownedTextures = new Set<T.Texture>()

    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.localClippingEnabled = true

    const scene = new T.Scene()
    const env = createEnvMap(renderer)
    scene.environment = env.texture

    const camera = new T.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.03,
      600,
    )
    const initFree = measureFreeRect()
    const initGoal =
      stateRef.current.exhibit === 'carrier'
        ? computeCarrierGoal('overview', initFree)
        : computeOrbitGoal(
            stateRef.current.mode,
            stateRef.current.activeShip,
            stateRef.current.scaleFocus,
            stateRef.current.underwaterFocus,
            stateRef.current.cutawayZone,
            initFree,
          )
    camera.position.copy(initGoal.pos)

    const orbit = new OrbitControls(camera, canvas)
    orbit.enableDamping = true
    orbit.dampingFactor = 0.08
    orbit.enablePan = true
    orbit.screenSpacePanning = true
    orbit.zoomToCursor = true
    orbit.panSpeed = 0.9
    orbit.minDistance = 0.55
    orbit.maxDistance = 260
    orbit.maxPolarAngle = Math.PI * 0.88
    orbit.mouseButtons = {
      LEFT: T.MOUSE.ROTATE,
      MIDDLE: T.MOUSE.DOLLY,
      RIGHT: T.MOUSE.PAN,
    }
    orbit.touches = {
      ONE: T.TOUCH.ROTATE,
      TWO: T.TOUCH.DOLLY_PAN,
    }
    orbit.target.copy(initGoal.target)
    orbit.update()

    const onOrbitStart = () => {
      camGoalRef.current = null
      isManualOrbitRef.current = true
      rootRef.current?.focus({ preventScroll: true })
    }
    orbit.addEventListener('start', onOrbitStart)

    // Lighting rig tuned dynamically per mode
    const hemiLight = new T.HemisphereLight(0xbfe4ff, 0x1e3b4e, 0.92)
    scene.add(hemiLight)

    const keyLight = new T.DirectionalLight(0xfff4df, 2.35)
    keyLight.position.set(22, 28, 24)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    keyLight.shadow.camera.near = 2
    keyLight.shadow.camera.far = 110
    keyLight.shadow.camera.left = -30
    keyLight.shadow.camera.right = 30
    keyLight.shadow.camera.top = 28
    keyLight.shadow.camera.bottom = -28
    keyLight.shadow.bias = -0.0004
    scene.add(keyLight)

    const fillLight = new T.DirectionalLight(0x88c7f2, 0.85)
    fillLight.position.set(-24, 14, -18)
    scene.add(fillLight)

    const underLight = new T.PointLight(0xffcf88, 1.4, 54, 1.35)
    underLight.position.set(-4, -1.5, 9.5)
    scene.add(underLight)

    const cutawayGlow = new T.PointLight(0xffbe72, 0, 22, 1.4)
    cutawayGlow.position.set(0.5, 0.2, 4.2)
    scene.add(cutawayGlow)

    // Sky dome & ocean water
    const sky = buildSkyDome(ownedMaterials)
    scene.add(sky.mesh)

    const water = buildWaterPlane(ownedMaterials)
    scene.add(water.mesh)

    // Underwater seabed floor for transparent water mode
    const seabedMat = new T.MeshStandardMaterial({
      color: 0x0b2a40,
      roughness: 0.92,
      metalness: 0.05,
    })
    ownedMaterials.add(seabedMat)
    const seabed = new T.Mesh(new T.PlaneGeometry(220, 220), seabedMat)
    seabed.rotation.x = -Math.PI / 2
    seabed.position.y = -3.8
    seabed.receiveShadow = true
    scene.add(seabed)

    // Clipping plane shared by single-ship showcase cutaway
    const clipPlane = new T.Plane(new T.Vector3(0, 0, -1), 50)
    const clipPlanes = [clipPlane]

    // Helper to build a complete ship assembly (upper ship.ts model + lower underwater hull + seaplane)
    interface ShipRig {
      wrapper: T.Group
      model: ShipModel
      propellers: T.Object3D[]
      cutaway: {
        group: T.Group
        glowMeshes: T.Mesh[]
        spinningShafts: T.Object3D[]
      }
      walkDots: T.Group
      walkCurve: T.CatmullRomCurve3
    }

    function createFullShipRig(
      kind: SurfaceShip,
      enableClip: boolean,
    ): ShipRig {
      const wrapper = new T.Group()
      const s = shipScale(kind)
      const inner = new T.Group()
      inner.scale.setScalar(s)

      const model = createShip(kind, 0)
      if (enableClip) {
        cloneForClipping(model.root, kind, clipPlanes, ownedMaterials)
      }
      inner.add(model.root)

      // Add scout seaplane on catapult only for ships with scout aircraft (Iowa, Washington, Bismarck & Mizuho)
      if (SHIP_STATS[kind].hasScout) {
        const plane = aircraft()
        if (enableClip) {
          cloneForClipping(plane, kind, clipPlanes, ownedMaterials)
        }
        plane.position.set(...model.scoutPos)
        plane.scale.setScalar(0.92)
        inner.add(plane)
      }

      const lower = buildUnderwaterHull(
        kind,
        enableClip ? clipPlanes : [],
        ownedMaterials,
        ownedTextures,
      )
      inner.add(lower.group)

      const cutaway = hasDetailedInterior(kind)
        ? buildCutawayInterior(kind, ownedMaterials)
        : { group: new T.Group(), glowMeshes: [], spinningShafts: [] }
      cutaway.group.visible = false
      inner.add(cutaway.group)

      wrapper.add(inner)

      // Subtle glowing deck walk guide dots along the spline
      const walkCurve = buildWalkCurve(kind)
      const walkDots = new T.Group()
      if (hasDetailedInterior(kind)) {
        const dotMat = new T.MeshBasicMaterial({
          color: 0xffd166,
          transparent: true,
          opacity: 0.72,
        })
        ownedMaterials.add(dotMat)
        const dotGeo = new T.CircleGeometry(0.055, 12)
        dotGeo.rotateX(-Math.PI / 2)
        for (let i = 0; i <= 26; i++) {
          const p = walkCurve.getPoint(i / 26)
          const dot = new T.Mesh(dotGeo, dotMat)
          dot.position.set(p.x, p.y + 0.015, p.z)
          walkDots.add(dot)
        }
      }
      walkDots.visible = false
      wrapper.add(walkDots)

      return {
        wrapper,
        model,
        propellers: lower.propellers,
        cutaway,
        walkDots,
        walkCurve,
      }
    }

    // 1. Scale Comparison Group (all 8 surface ships aligned by stern at 0m + Meter Ruler + 1.65m Humans)
    const scaleGroup = new T.Group()
    const scaleRigs: Record<SurfaceShip, ShipRig> = {
      iowa: createFullShipRig('iowa', false),
      washington: createFullShipRig('washington', false),
      tiger: createFullShipRig('tiger', false),
      bismarck: createFullShipRig('bismarck', false),
      mizuho: createFullShipRig('mizuho', false),
      asashio: createFullShipRig('asashio', false),
      fuso: createFullShipRig('fuso', false),
      montana: createFullShipRig('montana', false),
    }
    for (const kind of MUSEUM_SURFACE_SHIPS) {
      scaleRigs[kind].wrapper.position.set(
        shipSternAlignX(kind),
        0,
        SCALE_SHIP_Z[kind],
      )
      scaleGroup.add(scaleRigs[kind].wrapper)
    }

    // Visual 3D Ruler Platform running between A-team (-Z) and B-team (+Z) from 0m (-16) to 280.8m
    const rulerTex = createRulerTexture(ownedTextures)
    const rulerMat = new T.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.5,
      metalness: 0.15,
    })
    ownedMaterials.add(rulerMat)
    const rulerBoard = new T.Mesh(
      new T.BoxGeometry(SURFACE_RULER_LEN_U, 0.08, 2.2),
      rulerMat,
    )
    rulerBoard.position.set(-16 + SURFACE_RULER_LEN_U * 0.5, 0.04, 0)
    rulerBoard.receiveShadow = true
    scaleGroup.add(rulerBoard)

    // Glowing bow length-difference bracket (270.4m Iowa to 280.8m Montana = 10.4m)
    const iowaBowX = -16 + IOWA_LEN_M * UNITS_PER_METER
    const montanaBowX = -16 + MONTANA_LEN_M * UNITS_PER_METER
    const diffMat = new T.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.85,
    })
    ownedMaterials.add(diffMat)
    const diffLen = montanaBowX - iowaBowX
    const diffBar = new T.Mesh(new T.BoxGeometry(diffLen, 0.06, 0.12), diffMat)
    diffBar.position.set(iowaBowX + diffLen * 0.5, 0.34, 0)
    scaleGroup.add(diffBar)
    for (const bx of [iowaBowX, montanaBowX]) {
      const post = new T.Mesh(new T.BoxGeometry(0.08, 0.55, 6.2), diffMat)
      post.position.set(bx, 0.26, 0)
      scaleGroup.add(post)
    }

    // Name plaques on the water just past each bow, each inside its own ship's lane
    const plaqueSpecs: [
      SurfaceShip,
      string,
      string,
      string,
      [number, number],
    ][] = [
      [
        'montana',
        '몬태나 (280.8m · 계획함)',
        'A팀 계획 전함 · 16인치 12문',
        '#ffe066',
        [montanaBowX + 3.9, SCALE_SHIP_Z.montana],
      ],
      [
        'iowa',
        '아이오와 (270.4m)',
        'A팀 전함 · 16인치 9문',
        '#7be3ff',
        [19.9, SCALE_SHIP_Z.iowa],
      ],
      [
        'washington',
        '워싱턴 (222.1m)',
        'A팀 전함 · SG 레이더 호위',
        '#a9c8ff',
        [14.2, SCALE_SHIP_Z.washington],
      ],
      [
        'tiger',
        'HMS 타이거 (169.3m)',
        'A팀 전후 경순양함 (1959)',
        '#6cf0c2',
        [8.0, SCALE_SHIP_Z.tiger],
      ],
      [
        'bismarck',
        '비스마르크 (251.0m)',
        'B팀 전함 · 38cm 8문',
        '#ff9e7d',
        [17.6, SCALE_SHIP_Z.bismarck],
      ],
      [
        'mizuho',
        '미즈호 (192.5m)',
        'B팀 수상기 모함 · 정찰기 3기',
        '#ffb3d1',
        [10.7, SCALE_SHIP_Z.mizuho],
      ],
      [
        'asashio',
        '아사시오 (118.0m)',
        'B팀 구축함 · 35노트 고속',
        '#ffd166',
        [1.9, SCALE_SHIP_Z.asashio],
      ],
      [
        'fuso',
        '후소 (212.8m)',
        'B팀 전함 · 356mm 6포탑 12문',
        '#f7b267',
        [13.1, SCALE_SHIP_Z.fuso],
      ],
    ]
    for (const [, title, sub, accent, [px, pz]] of plaqueSpecs) {
      const pMat = new T.MeshBasicMaterial({
        map: createPlaqueTexture(title, sub, accent, ownedTextures),
      })
      ownedMaterials.add(pMat)
      const plaque = new T.Mesh(new T.PlaneGeometry(6.4, 1.8), pMat)
      plaque.rotation.x = -Math.PI / 2
      plaque.position.set(px, 0.06, pz)
      scaleGroup.add(plaque)
    }

    // True-to-scale 1.65m humans beside each ship's main turret, plus a second one on Iowa
    const deckHumans: T.Object3D[] = []
    const addDeckHuman = (
      kind: SurfaceShip,
      x: number,
      z: number,
      yaw: number,
      lead: boolean,
    ) => {
      const s = shipScale(kind)
      const human = buildHumanSilhouette(
        lead ? HUMAN_HEIGHT_U : HUMAN_HEIGHT_U * 0.95,
        lead ? 0xffc41f : 0xffb319,
        lead ? 0xf59e0b : 0xea8c00,
        ownedMaterials,
        lead,
      )
      human.position.set(
        x * s + shipSternAlignX(kind),
        HULL_PROFILES[kind].deckSheer(x) * s,
        SCALE_SHIP_Z[kind] + z * s,
      )
      human.rotation.y = yaw
      scaleGroup.add(human)
      deckHumans.push(human)
    }
    for (const kind of MUSEUM_SURFACE_SHIPS) {
      const [x, z] = SCALE_HUMAN_XZ[kind]
      addDeckHuman(kind, x, z, -0.6, true)
    }
    addDeckHuman('iowa', 9.22, 1.24, -0.95, false)

    const rulerHuman = buildHumanSilhouette(
      HUMAN_HEIGHT_U,
      0xffc41f,
      0xf59e0b,
      ownedMaterials,
      true,
    )
    rulerHuman.position.set(13.8, 0.08, 0.0)
    scaleGroup.add(rulerHuman)

    const scalePickTargets: T.Object3D[] = [
      ...MUSEUM_SURFACE_SHIPS.map((kind) => scaleRigs[kind].wrapper),
      ...deckHumans,
    ]

    scene.add(scaleGroup)

    // 2. Single-Ship Showcase Rigs (all 8 surface ships for Underwater; Iowa & Bismarck for Cutaway/Walk)
    const soloRigs: Record<SurfaceShip, ShipRig> = {
      iowa: createFullShipRig('iowa', true),
      washington: createFullShipRig('washington', false),
      tiger: createFullShipRig('tiger', false),
      bismarck: createFullShipRig('bismarck', true),
      mizuho: createFullShipRig('mizuho', false),
      asashio: createFullShipRig('asashio', false),
      fuso: createFullShipRig('fuso', false),
      montana: createFullShipRig('montana', false),
    }
    for (const kind of MUSEUM_SURFACE_SHIPS) {
      soloRigs[kind].wrapper.visible = false
      scene.add(soloRigs[kind].wrapper)
    }

    // Drydock structure + 1.65m engineer standing by the giant propellers
    const drydockRig = buildDrydock(ownedMaterials, ownedTextures)
    const drydock = drydockRig.group
    const dockHuman = buildHumanSilhouette(
      HUMAN_HEIGHT_U,
      0xffc41f,
      0xf59e0b,
      ownedMaterials,
      true,
    )
    dockHuman.position.set(-13.8, -2.25, 1.55)
    dockHuman.rotation.y = -0.7
    drydock.add(dockHuman)
    drydock.visible = false
    scene.add(drydock)

    // 3. Carrier Comparison Exhibit Rig (lazily constructed on enter, cleanly disposed on leave/unmount)
    let carrierRig: CarrierComparisonRig | null = null

    const ensureCarrierRig = (): CarrierComparisonRig => {
      if (!carrierRig) {
        carrierRig = buildCarrierComparisonRig()
        scene.add(carrierRig.group)
      }
      return carrierRig
    }

    const teardownCarrierRig = () => {
      if (!carrierRig) return
      scene.remove(carrierRig.group)
      disposeCarrierComparisonRig(carrierRig)
      carrierRig = null
    }

    // First-person free-look pointer drag handling (Walk) + Tap-to-pivot raycast (Orbit modes)
    let walkDragging = false
    let lastPtrX = 0
    let lastPtrY = 0
    const activePointers = new Set<number>()
    let tapCandidate: {
      pointerId: number
      startX: number
      startY: number
      startTime: number
      moved: boolean
    } | null = null
    const raycaster = new T.Raycaster()
    const pointerNdc = new T.Vector2()

    const tryPickModelPivot = (clientX: number, clientY: number) => {
      const st = stateRef.current
      if (st.exhibit === 'surface' && st.mode === 'walk') return

      let targets: T.Object3D[]
      if (st.exhibit === 'carrier') {
        if (!carrierRig) return
        const { models } = carrierRig
        targets = MUSEUM_CARRIERS.map((id) => models[id].root)
      } else if (st.mode === 'scale') {
        targets = scalePickTargets
      } else {
        targets =
          st.mode === 'underwater' && st.underwaterEnv === 'drydock'
            ? [soloRigs[st.activeShip].wrapper, dockHuman]
            : [soloRigs[st.activeShip].wrapper]
      }

      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(pointerNdc, camera)
      const hits = raycaster.intersectObjects(targets, true)

      let picked: T.Intersection<T.Object3D> | null = null
      for (const hit of hits) {
        if (!(hit.object instanceof T.Mesh)) continue
        if (!isObjectChainVisible(hit.object)) continue
        const matRaw = hit.object.material
        const mat = Array.isArray(matRaw)
          ? matRaw[hit.face?.materialIndex ?? 0]
          : matRaw
        if (
          mat?.clippingPlanes &&
          mat.clippingPlanes.some(
            (pl: T.Plane) => pl.distanceToPoint(hit.point) < -0.01,
          )
        ) {
          continue
        }
        picked = hit
        break
      }

      if (!picked) return

      const hitPoint = picked.point.clone()
      const viewDir = camera.position.clone().sub(orbit.target)
      const curDist = viewDir.length()
      if (curDist > 1e-4) {
        viewDir.divideScalar(curDist)
      } else {
        viewDir.set(0.3, 0.42, 0.85).normalize()
      }

      const desiredDist =
        curDist > 26
          ? Math.min(curDist * 0.62, 22)
          : curDist > 8
            ? curDist * 0.74
            : curDist > 2.2
              ? Math.max(2.2, curDist * 0.84)
              : curDist

      const nextPos = hitPoint.clone().addScaledVector(viewDir, desiredDist)
      if (st.exhibit === 'carrier' || st.mode !== 'underwater') {
        nextPos.y = Math.max(0.28, nextPos.y)
      }

      isManualOrbitRef.current = true
      camGoalRef.current = { pos: nextPos, target: hitPoint }
    }

    const onPointerDown = (e: PointerEvent) => {
      rootRef.current?.focus({ preventScroll: true })
      activePointers.add(e.pointerId)
      if (activePointers.size > 1) {
        tapCandidate = null
      }

      const isWalk =
        stateRef.current.exhibit === 'surface' &&
        stateRef.current.mode === 'walk'
      if (!isWalk) {
        if (
          e.target === canvas &&
          activePointers.size === 1 &&
          (e.pointerType !== 'mouse' || e.button === 0)
        ) {
          tapCandidate = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startTime: performance.now(),
            moved: false,
          }
        } else {
          tapCandidate = null
        }
        return
      }

      tapCandidate = null
      walkDragging = true
      lastPtrX = e.clientX
      lastPtrY = e.clientY
      setIsDragging(true)
      walkRef.current.targetYaw = null
      walkRef.current.targetPitch = null
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch {
        // Ignore capture failure on synthetic pointer events
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (tapCandidate && e.pointerId === tapCandidate.pointerId) {
        if (
          Math.hypot(
            e.clientX - tapCandidate.startX,
            e.clientY - tapCandidate.startY,
          ) > 7
        ) {
          tapCandidate.moved = true
        }
      }
      if (
        !walkDragging ||
        stateRef.current.exhibit !== 'surface' ||
        stateRef.current.mode !== 'walk'
      ) {
        return
      }
      const dx = e.clientX - lastPtrX
      const dy = e.clientY - lastPtrY
      lastPtrX = e.clientX
      lastPtrY = e.clientY
      walkRef.current.yaw -= dx * 0.0052
      walkRef.current.pitch = T.MathUtils.clamp(
        walkRef.current.pitch - dy * 0.0044,
        -0.95,
        1.25,
      )
    }

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId)
      if (tapCandidate && e.pointerId === tapCandidate.pointerId) {
        const cand = tapCandidate
        tapCandidate = null
        const dist = Math.hypot(
          e.clientX - cand.startX,
          e.clientY - cand.startY,
        )
        const dur = performance.now() - cand.startTime
        if (
          !cand.moved &&
          dist <= 7 &&
          dur < 420 &&
          activePointers.size === 0 &&
          e.target === canvas
        ) {
          tryPickModelPivot(e.clientX, e.clientY)
        }
      }

      if (!walkDragging) return
      walkDragging = false
      setIsDragging(false)
      try {
        canvas.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore if not captured
      }
    }

    const onPointerCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId)
      if (tapCandidate && e.pointerId === tapCandidate.pointerId) {
        tapCandidate = null
      }
      if (!walkDragging) return
      walkDragging = false
      setIsDragging(false)
      try {
        canvas.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore if not captured
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerCancel)

    let previousExhibit = stateRef.current.exhibit
    const onResize = () => {
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const nextAspect = w / h
      camera.aspect = nextAspect
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      renderer.setSize(w, h)
      viewOffsetRef.current.lastW = 0
      viewOffsetRef.current.lastH = 0
      reframeForLayout()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)

    // Reusable scratch vectors for zero-GC animation loop
    const tmpProj = new T.Vector3()
    const tmpLook = new T.Vector3()
    const cTopTarget = new T.Color()
    const cHorTarget = new T.Color()
    const cBotTarget = new T.Color()

    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0
    let shadowReady = false
    let lastShadowKey = ''
    let lastShadowLightX = Number.NaN
    let lastShadowLightY = Number.NaN
    let lastShadowLightZ = Number.NaN
    let lastShadowClip = Number.NaN
    let lastShadowLiftDepth = Number.NaN

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now
      elapsed += dt

      const st = stateRef.current
      const isCarrier = st.exhibit === 'carrier'
      const curRig = soloRigs[st.activeShip]
      const detailed = hasDetailedInterior(st.activeShip)

      // Manage Carrier Comparison rig lifecycle cleanly on exhibit switch
      if (isCarrier) {
        const cRig = ensureCarrierRig()
        cRig.group.visible = true

        // Smooth synchronized elevator cycling (each lift runs deckY <-> hangarY)
        const liftState = carrierLiftRef.current
        if (st.carrierLiftRunning) {
          liftState.cycleTime =
            (liftState.cycleTime + dt) % CARRIER_LIFT_CYCLE_S
          const ct = liftState.cycleTime
          let nextStatus: CarrierLiftStatus
          if (ct < 2.2) {
            liftState.depth = smoothstep(0, 2.2, ct)
            nextStatus = 'moving-down'
          } else if (ct < 3.2) {
            liftState.depth = 1
            nextStatus = 'hangar'
          } else if (ct < 5.4) {
            liftState.depth = 1 - smoothstep(3.2, 5.4, ct)
            nextStatus = 'moving-up'
          } else {
            liftState.depth = 0
            nextStatus = 'deck'
          }
          if (nextStatus !== liftState.status) {
            liftState.status = nextStatus
            setCarrierLiftStatus(nextStatus)
          }
        }
        // All three carriers open their decks & starboard hangar walls and move lifts together
        for (const id of MUSEUM_CARRIERS) {
          const model = cRig.models[id]
          model.roof.visible = !st.carrierCutaway
          model.side.visible = !st.carrierCutaway
          model.lift.position.y = T.MathUtils.lerp(
            CARRIER_DECKS[id].deckY,
            CARRIER_DECKS[id].hangarY,
            liftState.depth,
          )
        }
        const showClosedHangar = st.carrierCutaway || liftState.depth > 1e-4
        if (showClosedHangar !== cRig.hangarShown) {
          cRig.hangarShown = showClosedHangar
          for (const obj of cRig.closedHangarInternals) {
            obj.visible = showClosedHangar
          }
        }

        // Keep the name plaques upright from either side of the carriers
        const plaqueYaw = camera.position.z > 0 ? Math.PI : 0
        for (const plaque of cRig.plaques.children) {
          plaque.rotation.y = plaqueYaw
        }

        // Hide all surface-ship exhibition meshes cleanly
        scaleGroup.visible = false
        for (const kind of MUSEUM_SURFACE_SHIPS) {
          soloRigs[kind].wrapper.visible = false
        }
        drydock.visible = false
        seabed.visible = false
        water.mesh.visible = true
        clipPlane.constant = 50
      } else {
        if (carrierRig) {
          teardownCarrierRig()
        }

        // Visibility orchestration per surface-ship mode
        scaleGroup.visible = st.mode === 'scale'
        for (const kind of MUSEUM_SURFACE_SHIPS) {
          const isCur = kind === st.activeShip
          soloRigs[kind].wrapper.visible = st.mode !== 'scale' && isCur
          soloRigs[kind].cutaway.group.visible =
            isCur && st.mode === 'cutaway' && detailed
          soloRigs[kind].walkDots.visible =
            isCur && st.mode === 'walk' && detailed
        }
        drydock.visible =
          st.mode === 'underwater' && st.underwaterEnv === 'drydock'
        const curProf = HULL_PROFILES[st.activeShip]
        const curS = shipScale(st.activeShip)
        const keelY = curProf.maxKeelDepth * curS
        const blockScaleX = Math.max(0.45, (curProf.halfLength * curS) / 16)
        const blockH = Math.max(0.72, 2.25 + keelY)
        drydockRig.keelBlocks.scale.set(blockScaleX, blockH / 0.72, 1.0)
        drydockRig.keelBlocks.position.y =
          -2.25 + blockH * 0.5 + 1.89 * (blockH / 0.72)
        dockHuman.position.x = -curProf.halfLength * curS * 0.86
        water.mesh.visible =
          st.mode === 'scale' ||
          st.mode === 'walk' ||
          (st.mode === 'underwater' && st.underwaterEnv === 'water')
        seabed.visible =
          st.mode === 'underwater' && st.underwaterEnv === 'water'

        // Cutaway plane & interior schematic state
        const showCutaway = st.mode === 'cutaway' && detailed
        const targetClip = showCutaway
          ? T.MathUtils.lerp(2.45, 0.03, st.cutawayOpen / 100)
          : 50
        if (showCutaway) {
          const nextClip = T.MathUtils.lerp(
            clipPlane.constant,
            targetClip,
            Math.min(1, dt * 10),
          )
          clipPlane.constant =
            Math.abs(nextClip - targetClip) < 1e-4 ? targetClip : nextClip
        } else {
          clipPlane.constant = 50
        }
      }

      // Mode-specific intentional cinematography lighting & sky palette
      if (isCarrier) {
        cTopTarget.set(0x0e2f4f)
        cHorTarget.set(0x5a94bc)
        cBotTarget.set(0x0a2236)
        water.uniforms.uOpacity.value = 0.86
        keyLight.intensity = 2.45
        // Light from port-bow (-Z) so Wasp's deck-edge elevator & open shutters gleam clearly
        keyLight.position.set(16, 28, -24)
        fillLight.intensity = st.carrierCutaway ? 1.35 : 0.95
        fillLight.position.set(-18, 18, 22)
        underLight.intensity = 0.15
        cutawayGlow.intensity = 0
      } else if (st.mode === 'scale') {
        cTopTarget.set(0x0f3152)
        cHorTarget.set(0x5b95bc)
        cBotTarget.set(0x0b2438)
        water.uniforms.uOpacity.value = 0.84
        keyLight.intensity = 2.45
        keyLight.position.set(22, 28, 22)
        fillLight.intensity = 0.85
        fillLight.position.set(-24, 14, -18)
        underLight.intensity = 0.2
        cutawayGlow.intensity = 0
      } else if (st.mode === 'underwater') {
        if (st.underwaterEnv === 'drydock') {
          cTopTarget.set(0x11253a)
          cHorTarget.set(0x365973)
          cBotTarget.set(0x16222c)
          keyLight.intensity = 2.25
          keyLight.position.set(16, 26, 22)
          fillLight.intensity = 0.85
          fillLight.position.set(-24, 14, -18)
          underLight.intensity = 3.2
          underLight.position.set(-4, -1.5, 9.5)
        } else {
          cTopTarget.set(0x0d3659)
          cHorTarget.set(0x3f88ad)
          cBotTarget.set(0x04192b)
          water.uniforms.uOpacity.value = 0.42
          keyLight.intensity = 2.35
          keyLight.position.set(18, 30, 18)
          fillLight.intensity = 0.85
          fillLight.position.set(-24, 14, -18)
          underLight.intensity = 1.6
          underLight.position.set(-6, -1.6, 5.5)
        }
        cutawayGlow.intensity = 0
      } else if (st.mode === 'cutaway') {
        cTopTarget.set(0x071726)
        cHorTarget.set(0x173752)
        cBotTarget.set(0x05101b)
        keyLight.intensity = 2.1
        keyLight.position.set(10, 16, 28)
        fillLight.intensity = 0.85
        fillLight.position.set(-24, 14, -18)
        underLight.intensity = 0.5
        cutawayGlow.intensity = 1.85
      } else {
        // Golden maritime sunlight for Deck Walk
        cTopTarget.set(0x163d66)
        cHorTarget.set(0x7fb4d4)
        cBotTarget.set(0x0a253d)
        water.uniforms.uOpacity.value = 0.9
        keyLight.intensity = 2.55
        keyLight.position.set(26, 22, 18)
        fillLight.intensity = 0.85
        fillLight.position.set(-24, 14, -18)
        underLight.intensity = 0
        cutawayGlow.intensity = 0
      }

      const skyLerp = Math.min(1, dt * 4.5)
      sky.uniforms.uTop.value.lerp(cTopTarget, skyLerp)
      sky.uniforms.uHorizon.value.lerp(cHorTarget, skyLerp)
      sky.uniforms.uBottom.value.lerp(cBotTarget, skyLerp)
      water.uniforms.uTime.value = elapsed

      // Subtle living motion: bronze propellers, boiler firebox glow, cutaway shaft spin
      if (!isCarrier) {
        const showCutaway = st.mode === 'cutaway' && detailed
        const spinSpeed = st.mode === 'underwater' ? 1.6 : 0.45
        for (const p of curRig.propellers) p.rotation.x += dt * spinSpeed
        if (st.mode === 'scale') {
          for (const kind of MUSEUM_SURFACE_SHIPS) {
            for (const p of scaleRigs[kind].propellers) p.rotation.x += dt * 0.4
          }
        }
        if (showCutaway) {
          for (const sh of curRig.cutaway.spinningShafts) {
            sh.rotation.x += dt * 2.4
          }
          const pulse = 1.15 + 0.35 * Math.sin(elapsed * 4.5)
          for (const gm of curRig.cutaway.glowMeshes) {
            const mat = gm.material as T.MeshStandardMaterial
            mat.emissiveIntensity = pulse
          }
        }
      }

      // Smoothly reserve visible free viewport framing via camera view offset
      const vw = Math.max(1, window.innerWidth)
      const vh = Math.max(1, window.innerHeight)
      const vo = viewOffsetRef.current
      const wantOffsetX = !isCarrier && st.mode === 'walk' ? 0 : vo.targetX
      const wantOffsetY = !isCarrier && st.mode === 'walk' ? 0 : vo.targetY
      if (!vo.initialized) {
        vo.x = wantOffsetX
        vo.y = wantOffsetY
        vo.initialized = true
      } else {
        const vk = 1 - Math.exp(-dt * 9.5)
        vo.x = T.MathUtils.lerp(vo.x, wantOffsetX, vk)
        vo.y = T.MathUtils.lerp(vo.y, wantOffsetY, vk)
      }
      if (
        Math.abs(vo.x - vo.appliedX) > 0.25 ||
        Math.abs(vo.y - vo.appliedY) > 0.25 ||
        vw !== vo.lastW ||
        vh !== vo.lastH
      ) {
        if (Math.abs(vo.x) < 0.35 && Math.abs(vo.y) < 0.35) {
          camera.clearViewOffset()
          camera.aspect = vw / vh
          camera.updateProjectionMatrix()
        } else {
          camera.setViewOffset(vw, vh, vo.x, vo.y, vw, vh)
        }
        vo.appliedX = vo.x
        vo.appliedY = vo.y
        vo.lastW = vw
        vo.lastH = vh
      }

      // Camera Update: First-Person Deck Walk vs Smooth Orbit
      if (!isCarrier && st.mode === 'walk' && detailed) {
        orbit.enabled = false
        const w = walkRef.current
        const keys = keysRef.current
        let moveDir = padInputRef.current.forward
        let turnDir = padInputRef.current.turn
        if (keys.has('arrowup') || keys.has('w')) moveDir += 1
        if (keys.has('arrowdown') || keys.has('s')) moveDir -= 1
        if (keys.has('arrowleft') || keys.has('a')) turnDir += 1
        if (keys.has('arrowright') || keys.has('d')) turnDir -= 1

        if (moveDir !== 0) {
          const tangent = curRig.walkCurve.getTangent(w.t)
          const align =
            Math.cos(w.yaw) * tangent.x - Math.sin(w.yaw) * tangent.z
          if (Math.abs(align) > 0.22) {
            w.walkSign = align >= 0 ? 1 : -1
          }
          w.t = T.MathUtils.clamp(
            w.t + moveDir * w.walkSign * dt * 0.085,
            0.0,
            1.0,
          )
          w.targetT = null
        } else if (st.autoWalk) {
          w.t += dt * 0.036
          if (w.t >= 0.995) {
            w.t = 0.995
            setAutoWalk(false)
          }
          const tangent = curRig.walkCurve.getTangent(w.t)
          const desiredYaw = Math.atan2(-tangent.z, tangent.x)
          const delta = Math.atan2(
            Math.sin(desiredYaw - w.yaw),
            Math.cos(desiredYaw - w.yaw),
          )
          w.yaw += delta * Math.min(1, dt * 2.2)
          w.pitch = T.MathUtils.lerp(w.pitch, 0.06, Math.min(1, dt * 2.2))
        } else if (w.targetT !== null) {
          const diff = w.targetT - w.t
          if (Math.abs(diff) < 0.002) {
            w.t = w.targetT
            w.targetT = null
          } else {
            w.t += diff * Math.min(1, dt * 4.6)
          }
        }

        if (turnDir !== 0) {
          w.yaw += turnDir * dt * 1.65
          w.targetYaw = null
        } else if (w.targetYaw !== null) {
          const delta = Math.atan2(
            Math.sin(w.targetYaw - w.yaw),
            Math.cos(w.targetYaw - w.yaw),
          )
          if (Math.abs(delta) < 0.006) {
            w.yaw = w.targetYaw
            w.targetYaw = null
          } else {
            w.yaw += delta * Math.min(1, dt * 5.2)
          }
        }

        if (w.targetPitch !== null) {
          const dp = w.targetPitch - w.pitch
          if (Math.abs(dp) < 0.005) {
            w.pitch = w.targetPitch
            w.targetPitch = null
          } else {
            w.pitch += dp * Math.min(1, dt * 5.2)
          }
        }

        const deckPos = curRig.walkCurve.getPoint(w.t)
        const bob =
          moveDir !== 0 || st.autoWalk ? Math.sin(elapsed * 7.8) * 0.009 : 0
        camera.position.set(
          deckPos.x,
          deckPos.y + EYE_HEIGHT_U + bob,
          deckPos.z,
        )
        const cosP = Math.cos(w.pitch)
        tmpLook.set(
          camera.position.x + Math.cos(w.yaw) * cosP,
          camera.position.y + Math.sin(w.pitch),
          camera.position.z - Math.sin(w.yaw) * cosP,
        )
        camera.lookAt(tmpLook)

        if (now - w.lastUiSync > 90) {
          w.lastUiSync = now
          setWalkProgress(w.t)
        }
      } else {
        orbit.enabled = true
        orbit.maxPolarAngle =
          !isCarrier && st.mode === 'underwater'
            ? Math.PI * 0.92
            : Math.PI * 0.56
        const aspect = Math.max(0.35, vw / vh)
        const portraitBoost = Math.max(1, 1.55 / aspect)
        orbit.minDistance = 0.55
        orbit.maxDistance =
          (isCarrier || st.mode === 'scale' ? 92 : 58) * portraitBoost

        const goal = camGoalRef.current
        if (goal) {
          // Switching exhibits jumps across the hull to the opposite side.
          const k = previousExhibit === st.exhibit ? 1 - Math.exp(-dt * 5.8) : 1
          camera.position.lerp(goal.pos, k)
          orbit.target.lerp(goal.target, k)
          if (
            camera.position.distanceTo(goal.pos) < 0.05 &&
            orbit.target.distanceTo(goal.target) < 0.05
          ) {
            camGoalRef.current = null
          }
        }
        orbit.update()
        orbit.target.x = T.MathUtils.clamp(orbit.target.x, -28, 28)
        orbit.target.y = T.MathUtils.clamp(orbit.target.y, -4.5, 10)
        orbit.target.z = T.MathUtils.clamp(orbit.target.z, -25, 25)
      }

      const liftDepth = isCarrier ? carrierLiftRef.current.depth : 0
      const showClosedHangar = isCarrier
        ? st.carrierCutaway || liftDepth > 1e-4
        : false
      const shadowKey = isCarrier
        ? `c|${st.carrierCutaway ? 1 : 0}|${showClosedHangar ? 1 : 0}`
        : `s|${st.mode}|${st.activeShip}|${st.underwaterEnv}`
      const shadowDirty =
        !shadowReady ||
        shadowKey !== lastShadowKey ||
        keyLight.position.x !== lastShadowLightX ||
        keyLight.position.y !== lastShadowLightY ||
        keyLight.position.z !== lastShadowLightZ ||
        Math.abs(clipPlane.constant - lastShadowClip) > 1e-4 ||
        (isCarrier && Math.abs(liftDepth - lastShadowLiftDepth) > 1e-5) ||
        (!isCarrier && st.mode === 'underwater')
      if (shadowDirty) {
        renderer.shadowMap.needsUpdate = true
        shadowReady = true
        lastShadowKey = shadowKey
        lastShadowLightX = keyLight.position.x
        lastShadowLightY = keyLight.position.y
        lastShadowLightZ = keyLight.position.z
        lastShadowClip = clipPlane.constant
        lastShadowLiftDepth = liftDepth
      }

      previousExhibit = st.exhibit
      renderer.render(scene, camera)

      // Update projected 3D callout pin DOM transforms smoothly without React re-renders
      const free = freeRectRef.current
      const els = pinElsRef.current
      for (const id in els) {
        const el = els[id]
        if (!el) continue
        if (!st.pinsVisible) {
          el.style.opacity = '0'
          el.style.pointerEvents = 'none'
          continue
        }
        const px = Number(el.dataset.wx)
        const py = Number(el.dataset.wy)
        const pz = Number(el.dataset.wz)
        tmpProj.set(px, py, pz).project(camera)
        const anchorX = (tmpProj.x * 0.5 + 0.5) * vw
        const sy = (-tmpProj.y * 0.5 + 0.5) * vh
        const halfWidth = el.offsetWidth / 2 + 6
        const halfHeight = el.offsetHeight / 2 + 4
        const sx = T.MathUtils.clamp(
          anchorX,
          free.left + halfWidth,
          free.right - halfWidth,
        )
        const visible =
          tmpProj.z > -1 &&
          tmpProj.z < 1 &&
          anchorX > free.left &&
          anchorX < free.right &&
          free.right - free.left >= halfWidth * 2 &&
          sy > free.top + halfHeight &&
          sy < free.bottom - halfHeight
        el.style.visibility = visible ? 'visible' : 'hidden'
        if (visible) {
          el.style.opacity = '1'
          el.style.pointerEvents = 'auto'
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
        } else {
          el.style.opacity = '0'
          el.style.pointerEvents = 'none'
        }
      }
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      orbit.removeEventListener('start', onOrbitStart)
      orbit.dispose()

      teardownCarrierRig()
      disposeObjectGeometries(scene)
      for (const mat of ownedMaterials) {
        if (!isSharedCarrierMaterial(mat)) {
          mat.dispose()
        }
      }
      for (const tex of ownedTextures) tex.dispose()
      env.renderTarget.dispose()
      scene.environment = null
      renderer.dispose()
    }
  }, [computeCarrierGoal, computeOrbitGoal, measureFreeRect, reframeForLayout])

  // Helpers for hold-to-move touch walk pad
  const bindPad = (id: string, forward: number, turn: number) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      setAutoWalk(false)
      walkRef.current.targetT = null
      walkRef.current.targetYaw = null
      walkRef.current.targetPitch = null
      padInputRef.current.forward = forward
      padInputRef.current.turn = turn
      setActivePad(id)
    },
    onPointerUp: () => {
      padInputRef.current.forward = 0
      padInputRef.current.turn = 0
      setActivePad('')
    },
    onPointerLeave: () => {
      padInputRef.current.forward = 0
      padInputRef.current.turn = 0
      setActivePad('')
    },
    onPointerCancel: () => {
      padInputRef.current.forward = 0
      padInputRef.current.turn = 0
      setActivePad('')
    },
  })

  const spec = SHIP_SPECS[activeShip]
  const cutawayZones = getCutawayZones(detailShip(activeShip))
  const activeCutawayMeta =
    cutawayZones.find((z) => z.id === cutawayZone) ?? cutawayZones[0]
  const walkStops = getWalkStops(detailShip(activeShip))
  const activeWalkMeta =
    walkStops.find((s) => s.id === walkStop) ?? walkStops[0]

  const lengthDiffM = (MONTANA_LEN_M - IOWA_LEN_M).toFixed(1)
  const bismarckDiffM = (MONTANA_LEN_M - BISMARCK_LEN_M).toFixed(1)
  const carrierBeamDiffM = (
    CARRIER_SPECS.shinano.beamM - CARRIER_SPECS.taiho.beamM
  ).toFixed(1)

  const liftStatusLabel =
    carrierLiftStatus === 'moving-down'
      ? '격납고로 하강 중'
      : carrierLiftStatus === 'hangar'
        ? '격납고 층 도착'
        : carrierLiftStatus === 'moving-up'
          ? '비행갑판으로 상승 중'
          : '비행갑판 대기'

  const handleScaleFocusSelect = (id: ScaleFocus) => {
    setScaleFocus(id)
    isManualOrbitRef.current = false
    camGoalRef.current = computeOrbitGoal(
      'scale',
      activeShip,
      id,
      underwaterFocus,
      cutawayZone,
    )
  }

  const handleUnderwaterFocusSelect = (id: UnderwaterFocus) => {
    setUnderwaterFocus(id)
    isManualOrbitRef.current = false
    camGoalRef.current = computeOrbitGoal(
      'underwater',
      activeShip,
      scaleFocus,
      id,
      cutawayZone,
    )
  }

  const handleCutawayZoneSelect = (id: CutawayZoneId) => {
    setCutawayZone(id)
    setCutawayOpen(100)
    isManualOrbitRef.current = false
    camGoalRef.current = computeOrbitGoal(
      'cutaway',
      activeShip,
      scaleFocus,
      underwaterFocus,
      id,
    )
  }

  const handlePinClick = (pin: PinItem) => {
    if (pin.kind === 'carrier') {
      if (pin.id.endsWith('-lift')) {
        handleCarrierFocus('elevators')
      } else if (pin.id === 'human-plane') {
        handleCarrierFocus('human-plane')
      } else if (pin.id === 'hangars') {
        handleCarrierFocus('hangars')
      }
    } else if (pin.kind === 'cutaway') {
      handleCutawayZoneSelect(pin.id as CutawayZoneId)
    } else if (pin.kind === 'underwater') {
      handleUnderwaterFocusSelect(pin.id as UnderwaterFocus)
    } else if (pin.kind === 'scale') {
      handleScaleFocusSelect(pin.id as ScaleFocus)
    }
  }

  const showPinToggle = exhibit === 'carrier' || mode !== 'walk'

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`fleet-museum ${exhibit === 'surface' && mode === 'walk' ? 'is-walk-mode' : ''} ${exhibit === 'carrier' ? 'is-carrier-exhibit' : ''} ${cardCollapsed ? 'is-card-collapsed' : 'is-card-open'}`}
      role="dialog"
      aria-label="해군 3D 박물관"
    >
      <canvas
        ref={canvasRef}
        className={`fleet-museum__canvas ${isDragging ? 'is-dragging' : ''}`}
      />

      {/* 3D Projected Callout Pins */}
      {pinsVisible && (
        <div className="fleet-museum__pins">
          {pinList.map((pin) => {
            if (pin.kind === 'scale' && scaleFocus === pin.id) {
              return null
            }
            if (
              pin.kind === 'carrier' &&
              ((pin.id === 'human-plane' &&
                (carrierFocus === 'human-plane' || carrierCutaway)) ||
                (pin.id === 'hangars' && carrierFocus === 'hangars'))
            ) {
              return null
            }
            const isActive =
              (pin.kind === 'cutaway' && cutawayZone === pin.id) ||
              (pin.kind === 'underwater' && underwaterFocus === pin.id) ||
              (pin.kind === 'scale' && scaleFocus === pin.id) ||
              (pin.kind === 'carrier' &&
                ((carrierFocus === 'elevators' && pin.id.endsWith('-lift')) ||
                  (carrierFocus === 'human-plane' &&
                    pin.id === 'human-plane') ||
                  (carrierFocus === 'hangars' && pin.id === 'hangars')))
            return (
              <button
                key={`${pin.kind}-${pin.id}`}
                type="button"
                ref={(el) => {
                  const key = `${pin.kind}-${pin.id}`
                  if (el) pinElsRef.current[key] = el
                  else delete pinElsRef.current[key]
                }}
                data-wx={pin.worldPos.x}
                data-wy={pin.worldPos.y}
                data-wz={pin.worldPos.z}
                className={`fleet-museum__pin ${isActive ? 'is-active' : ''}`}
                onClick={() => handlePinClick(pin)}
              >
                <span className="fleet-museum__pin-dot" />
                {pin.label}
              </button>
            )
          })}
        </div>
      )}

      {/* Minimal Responsive Top Toolbar */}
      <div ref={topbarRef} className="fleet-museum__topbar">
        <div className="fleet-museum__top-row">
          <div className="fleet-museum__brand-group">
            <div className="fleet-museum__brand">
              <div className="fleet-museum__crest">
                <Anchor size={16} />
              </div>
              <span className="fleet-museum__title">전함 3D 박물관</span>
            </div>

            <div
              className="fleet-museum__exhibit-toggle"
              role="tablist"
              aria-label="전시실 선택"
            >
              <button
                type="button"
                role="tab"
                aria-selected={exhibit === 'surface'}
                className={`fleet-museum__exhibit-btn ${exhibit === 'surface' ? 'is-active' : ''}`}
                onClick={() => handleExhibitChange('surface')}
              >
                <Ship size={14} />
                <span>수상함</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={exhibit === 'carrier'}
                className={`fleet-museum__exhibit-btn ${exhibit === 'carrier' ? 'is-active' : ''}`}
                onClick={() => handleExhibitChange('carrier')}
              >
                <Plane size={14} />
                <span>항모 비교</span>
              </button>
            </div>
          </div>

          {exhibit === 'surface' ? (
            <div
              className="fleet-museum__modes"
              role="tablist"
              aria-label="전시 모드"
            >
              {(
                [
                  ['scale', '크기 비교', <IconRuler key="r" />],
                  ['underwater', '물 아래', <IconWaves key="u" />],
                  ['cutaway', '단면도', <IconCutaway key="c" />],
                  ['walk', '갑판 산책', <IconWalk key="w" />],
                ] as const
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  className={`fleet-museum__mode-btn ${mode === id ? 'is-active' : ''}`}
                  onClick={() => handleModeChange(id)}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ) : (
            <div
              className="fleet-museum__modes fleet-museum__modes--carrier"
              role="toolbar"
              aria-label="항모 비교 시점"
            >
              {(
                [
                  ['overview', '전체'],
                  ['elevators', '승강기'],
                  ['human-plane', '사람·기체'],
                  ['hangars', '격납고'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`fleet-museum__mode-btn ${carrierFocus === id ? 'is-active' : ''}`}
                  onClick={() => handleCarrierFocus(id)}
                >
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="fleet-museum__actions">
            {showPinToggle && (
              <button
                type="button"
                className={`fleet-museum__icon-btn ${pinsVisible ? 'is-active' : ''}`}
                onClick={() => setPinsVisible((v) => !v)}
                aria-pressed={pinsVisible}
                title={pinsVisible ? '라벨 숨기기' : '라벨 표시'}
                aria-label={pinsVisible ? '라벨 숨기기' : '라벨 표시'}
              >
                <IconPin active={pinsVisible} />
                <span className="fleet-museum__btn-text">라벨</span>
              </button>
            )}

            <button
              type="button"
              className="fleet-museum__icon-btn"
              onClick={handleReset}
              title="전체 보기 초기화"
              aria-label="전체 보기 초기화"
            >
              <RotateCcw size={16} />
              <span className="fleet-museum__btn-text">전체 보기</span>
            </button>

            <button
              type="button"
              className="fleet-museum__close-btn"
              onClick={onClose}
              title="박물관 닫기"
              aria-label="박물관 닫기"
            >
              <X size={17} />
              <span className="fleet-museum__close-text">닫기</span>
            </button>
          </div>
        </div>

        {/* Compact Secondary Strip: Ship selector / Carrier cutaway+lift / Cutaway notice */}
        <div className="fleet-museum__subbar">
          {exhibit === 'surface' ? (
            <>
              <div className="fleet-museum__ship-toggle" aria-label="함선 선택">
                {MUSEUM_SURFACE_SHIPS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`fleet-museum__ship-btn ${activeShip === id ? 'is-active' : ''}`}
                    onClick={() => handleShipChange(id)}
                  >
                    <span>
                      {id === 'tiger' ? '타이거' : MUSEUM_SHIP_LABELS[id]}
                    </span>
                  </button>
                ))}
              </div>
              {mode === 'cutaway' && (
                <div className="fleet-museum__disclaimer" role="note">
                  <span className="fleet-museum__disclaimer-tag">
                    교육용 모식도
                  </span>
                  <span className="fleet-museum__disclaimer-detail">
                    이해를 돕기 위해 내부를 단순화해 표현했어요
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="fleet-museum__carrier-tools">
              <button
                type="button"
                className={`fleet-museum__carrier-ctrl ${carrierCutaway ? 'is-active' : ''}`}
                onClick={() => setCarrierCutaway((v) => !v)}
                aria-pressed={carrierCutaway}
              >
                <Layers size={14} />
                <span>{carrierCutaway ? '단면 닫기' : '단면 보기'}</span>
              </button>
              <button
                type="button"
                className={`fleet-museum__carrier-ctrl ${carrierLiftRunning ? 'is-active' : ''}`}
                onClick={() => setCarrierLiftRunning((v) => !v)}
                aria-pressed={carrierLiftRunning}
              >
                {carrierLiftRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>
                  {carrierLiftRunning ? '승강기 정지' : '승강기 작동'}
                </span>
              </button>
              <span className="fleet-museum__status-pill">
                {liftStatusLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-left Compact Control Dock (DEFAULT collapsed) OR Expanded Info Card */}
      {cardCollapsed ? (
        <div ref={dockRef} className="fleet-museum__dock">
          <button
            type="button"
            className="fleet-museum__explain-btn"
            onClick={() => setCardCollapsed(false)}
            aria-expanded={false}
          >
            <BookOpen size={15} />
            <span>설명</span>
          </button>

          <div className="fleet-museum__quickbar">
            {exhibit === 'carrier' ? (
              <span className="fleet-museum__dock-caption">
                시나노 · 와스프 CV-18 · 다이호
              </span>
            ) : mode === 'scale' ? (
              (
                [
                  ['overview', '전체'],
                  ['human-gun', '사람·주포'],
                  ['bow-diff', '길이 차이'],
                  ['beam', '선폭'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`fleet-museum__qchip ${scaleFocus === id ? 'is-active' : ''}`}
                  onClick={() => handleScaleFocusSelect(id)}
                >
                  {label}
                </button>
              ))
            ) : mode === 'underwater' ? (
              <>
                <button
                  type="button"
                  className={`fleet-museum__qchip is-env ${underwaterEnv === 'drydock' ? 'is-active' : ''}`}
                  onClick={() =>
                    setUnderwaterEnv((v) =>
                      v === 'drydock' ? 'water' : 'drydock',
                    )
                  }
                >
                  {underwaterEnv === 'drydock' ? '건선거' : '투명 수면'}
                </button>
                {(
                  [
                    ['full', '전체'],
                    ['props', '스크루·타'],
                    ['bow', '선수'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`fleet-museum__qchip ${underwaterFocus === id ? 'is-active' : ''}`}
                    onClick={() => handleUnderwaterFocusSelect(id)}
                  >
                    {label}
                  </button>
                ))}
              </>
            ) : mode === 'cutaway' ? (
              hasDetailedInterior(activeShip) ? (
                <>
                  <label className="fleet-museum__qslider">
                    <span>단면</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={cutawayOpen}
                      aria-label="선체 단면 열기 비율"
                      onChange={(e) => setCutawayOpen(Number(e.target.value))}
                    />
                  </label>
                  {cutawayZones.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      className={`fleet-museum__qchip ${cutawayZone === z.id ? 'is-active' : ''}`}
                      onClick={() => handleCutawayZoneSelect(z.id)}
                    >
                      {z.label}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="fleet-museum__qchip is-active"
                    onClick={() => handleShipChange('iowa')}
                  >
                    아이오와 단면
                  </button>
                  <button
                    type="button"
                    className="fleet-museum__qchip"
                    onClick={() => handleShipChange('bismarck')}
                  >
                    비스마르크 단면
                  </button>
                </>
              )
            ) : hasDetailedInterior(activeShip) ? (
              walkStops.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`fleet-museum__qchip ${walkStop === st.id ? 'is-active' : ''}`}
                  onClick={() => jumpToWalkStop(st.id)}
                >
                  {st.label}
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  className="fleet-museum__qchip is-active"
                  onClick={() => handleShipChange('iowa')}
                >
                  아이오와 산책
                </button>
                <button
                  type="button"
                  className="fleet-museum__qchip"
                  onClick={() => handleShipChange('bismarck')}
                >
                  비스마르크 산책
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <aside
          ref={cardRef}
          className={`fleet-museum__card ${exhibit === 'carrier' ? 'fleet-museum__card--carrier' : ''}`}
        >
          <div className="fleet-museum__card-head">
            <div className="fleet-museum__card-title-wrap">
              <span className="fleet-museum__badge">
                {exhibit === 'carrier' ? (
                  <>
                    실제 비율 항모 비교 · {liftStatusLabel}
                    {carrierCutaway ? ' · 격납고 개방' : ''}
                  </>
                ) : (
                  <>
                    {mode === 'scale' && '실제 비율 크기 비교'}
                    {mode === 'underwater' &&
                      `${spec.name} · ${underwaterEnv === 'drydock' ? '건선거 관찰' : '투명 수면 관찰'}`}
                    {mode === 'cutaway' && `${spec.name} · 교육용 단면 모식도`}
                    {mode === 'walk' && `${spec.name} · 눈높이 약 1.65m 산책`}
                  </>
                )}
              </span>
              <h2>
                {exhibit === 'carrier' ? (
                  carrierFocus === 'elevators' ? (
                    '갑판에 구멍이 없네? — 와스프의 옆 승강기'
                  ) : carrierFocus === 'human-plane' ? (
                    '1.65m 사람과 함재기로 느끼는 항모의 크기'
                  ) : carrierFocus === 'hangars' ? (
                    '나무 갑판과 강철 갑판 아래, 세 격납고 비교'
                  ) : (
                    '시나노 · 와스프 CV-18 · 다이호 실물 비율 비교'
                  )
                ) : (
                  <>
                    {mode === 'scale' &&
                      (scaleFocus === 'human-gun'
                        ? `1.65m 사람과 ${MUSEUM_SHIP_LABELS[activeShip]} 주포 크기 비교`
                        : scaleFocus === 'bow-diff'
                          ? `몬태나가 아이오와보다 ${lengthDiffM}m 더 길어요!`
                          : scaleFocus === 'beam'
                            ? `몬태나가 선폭 ${SHIP_SPECS.montana.beamM}m로 가장 넓어요!`
                            : `${MUSEUM_SURFACE_SHIPS.length}척 수상함 실제 비율 크기 비교`)}
                    {mode === 'underwater' &&
                      (underwaterFocus === 'props'
                        ? PROPULSION_TEXT[activeShip].title
                        : underwaterFocus === 'bow'
                          ? '파도를 가르는 붉은 하부 선체와 선수'
                          : '물 아래 숨겨진 붉은 방오 선체')}
                    {mode === 'cutaway' &&
                      (hasDetailedInterior(activeShip)
                        ? activeCutawayMeta.title
                        : `${MUSEUM_SHIP_LABELS[activeShip]} 내부 단면 준비 중`)}
                    {mode === 'walk' &&
                      (hasDetailedInterior(activeShip)
                        ? activeWalkMeta.title
                        : `${MUSEUM_SHIP_LABELS[activeShip]} 갑판 산책 준비 중`)}
                  </>
                )}
              </h2>
            </div>

            <button
              type="button"
              className="fleet-museum__collapse-btn"
              onClick={() => setCardCollapsed(true)}
              aria-label="설명 접기"
              aria-expanded={true}
            >
              <IconChevron collapsed={false} />
            </button>
          </div>

          {exhibit === 'carrier' ? (
            <>
              <div className="fleet-museum__carrier-points">
                <div className="fleet-museum__carrier-point">
                  <strong>시나노는 왜 이렇게 넓을까요?</strong>
                  <p>
                    야마토급 전함으로 짓던 배를 항공모함으로 바꿨기 때문이에요.
                    길이는 와스프와 거의 같지만 폭은 36.3m로, 다이호보다{' '}
                    {carrierBeamDiffM}m나 더 넓어요!
                  </p>
                </div>
                <div className="fleet-museum__carrier-point">
                  <strong>옆 승강기(와스프) vs 중앙 승강기(시나노·다이호)</strong>
                  <p>
                    와스프는 배 왼쪽 옆면에 매달린 승강기로 비행기를 올려
                    활주로가 매끈하게 이어져요. 시나노와 다이호는 비행갑판
                    한가운데 승강기로 비행기를 올리고 내린답니다!
                  </p>
                </div>
                <div className="fleet-museum__carrier-point">
                  <strong>나무 갑판(와스프) vs 강철 장갑 갑판(시나노·다이호)</strong>
                  <p>
                    와스프는 가벼운 나무 비행갑판과 셔터가 열리는 통풍 좋은
                    격납고를 썼어요. 시나노와 다이호는 폭탄을 견디도록 75mm 강철
                    장갑을 비행갑판에 둘렀어요.
                  </p>
                </div>
              </div>

              <div className="fleet-museum__toggle-row">
                <button
                  type="button"
                  className={`fleet-museum__toggle-btn ${carrierCutaway ? 'is-active' : ''}`}
                  onClick={() => setCarrierCutaway((v) => !v)}
                >
                  <Layers size={15} />
                  <span>
                    {carrierCutaway
                      ? '단면 닫기 (갑판 복원)'
                      : '단면 보기 (격납고 개방)'}
                  </span>
                </button>
                <button
                  type="button"
                  className={`fleet-museum__toggle-btn ${carrierLiftRunning ? 'is-active' : ''}`}
                  onClick={() => setCarrierLiftRunning((v) => !v)}
                >
                  {carrierLiftRunning ? (
                    <Pause size={15} />
                  ) : (
                    <Play size={15} />
                  )}
                  <span>
                    {carrierLiftRunning ? '승강기 정지' : '승강기 작동'}
                  </span>
                </button>
              </div>

              <div className="fleet-museum__section-label">
                추천 관찰 시점
              </div>
              <div className="fleet-museum__chips">
                {(
                  [
                    ['overview', '전체 비교'],
                    ['elevators', '승강기 근접'],
                    ['human-plane', '사람·함재기'],
                    ['hangars', '격납고 비교'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`fleet-museum__chip ${carrierFocus === id ? 'is-active' : ''}`}
                    onClick={() => handleCarrierFocus(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="fleet-museum__carrier-grid">
                {MUSEUM_CARRIERS.map((cid) => {
                  const cSpec = CARRIER_SPECS[cid]
                  const show = CARRIER_EXHIBIT[cid]
                  return (
                    <div
                      key={cid}
                      className={`fleet-museum__carrier-card is-${cid}`}
                    >
                      <div className="fleet-museum__carrier-card-head">
                        <span className="fleet-museum__carrier-name">
                          {cSpec.name} ({cSpec.code})
                        </span>
                        <span className="fleet-museum__carrier-era">
                          {cSpec.era}
                        </span>
                      </div>
                      <div className="fleet-museum__carrier-dims">
                        <div>
                          길이 <strong>{cSpec.lengthM.toFixed(1)}m</strong>
                        </div>
                        <div>
                          선폭 <strong>{cSpec.beamM.toFixed(1)}m</strong>
                        </div>
                        <span
                          className="fleet-museum__beam"
                          aria-hidden="true"
                          title="선폭 비교"
                        >
                          <i
                            style={{
                              width: `${(cSpec.beamM / CARRIER_SPECS.shinano.beamM) * 100}%`,
                            }}
                          />
                        </span>
                      </div>
                      <div className="fleet-museum__carrier-tags">
                        <span
                          className={
                            CARRIER_DECKS[cid].elevatorMode === 'deck-edge'
                              ? 'is-edge'
                              : 'is-center'
                          }
                        >
                          {show.lift}
                        </span>
                        <span className={show.armored ? 'is-armor' : 'is-wood'}>
                          {show.deck}
                        </span>
                      </div>
                      <div className="fleet-museum__carrier-meta">
                        <span>{cSpec.flightDeckM}</span>
                        <span>{cSpec.deckType}</span>
                        <span>{cSpec.elevatorType}</span>
                        <span>
                          {PROPULSION_TEXT[cid].pin} · {SHIP_SPECS[cid].speedKn}
                          노트
                        </span>
                      </div>
                      <p className="fleet-museum__carrier-note">
                        {cSpec.compareNote}
                      </p>
                    </div>
                  )
                })}
              </div>

              <div className="fleet-museum__history-box">
                <strong>역사적 사실과 전시 단순화 안내</strong>
                {MUSEUM_CARRIERS.map((cid) => (
                  <p key={cid}>
                    <b>{CARRIER_SPECS[cid].name}</b>{' '}
                    {CARRIER_SPECS[cid].historicalNote}
                  </p>
                ))}
              </div>

              <div className="fleet-museum__sources">
                <span className="fleet-museum__sources-label">참고 출처</span>
                <div className="fleet-museum__sources-list">
                  {MUSEUM_CARRIERS.flatMap(
                    (cid) => CARRIER_SPECS[cid].sources,
                  ).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="fleet-museum__source-link"
                    >
                      {src.label} ↗
                    </a>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {mode === 'scale' && (
                <>
                  <p className="fleet-museum__desc">
                    {scaleFocus === 'human-gun'
                      ? '갑판 위에 서 있는 키 1.65m 사람과 주포탑을 가까이에서 비교해 보세요! 전함·순양함·수상기 모함·구축함의 체급 차이를 한눈에 느낄 수 있어요.'
                      : scaleFocus === 'bow-diff'
                        ? `여덟 척의 배꼬리(함미)를 0m에 맞춰 나란히 세웠어요. 계획 전함 몬태나(${MONTANA_LEN_M}m)가 아이오와(${IOWA_LEN_M}m)보다 ${lengthDiffM}m, 비스마르크(${BISMARCK_LEN_M}m)보다 ${bismarckDiffM}m 더 길고, 구축함 아사시오(118.0m)의 2.4배나 돼요!`
                        : scaleFocus === 'beam'
                          ? `정면에서 보면 계획 전함 몬태나의 선체 폭(${SHIP_SPECS.montana.beamM}m)이 비스마르크(36.0m)·아이오와·워싱턴(33.0m)·후소(33.1m)보다 넓고, 순양함 타이거(19.5m)·수상기 모함 미즈호(18.8m)·구축함 아사시오(10.35m)는 훨씬 날렵해요.`
                          : '계획 전함 몬태나(미건조)와 전함 아이오와·워싱턴·비스마르크·후소, 전후 경순양함 HMS 타이거(1959), 수상기 모함 미즈호, 고속 구축함 아사시오까지 8척을 실제 제원 비율 그대로 0~280m 눈금자와 나란히 세웠어요!'}
                  </p>

                  <div className="fleet-museum__stats">
                    {MUSEUM_SURFACE_SHIPS.map((id) => {
                      const s = SHIP_SPECS[id]
                      return (
                        <div key={id} className="fleet-museum__stat">
                          <span className="fleet-museum__stat-label">
                            {MUSEUM_SHIP_LABELS[id]} ({s.code})
                          </span>
                          <span className="fleet-museum__stat-val">
                            길이 {s.lengthM}m · 폭 {s.beamM}m
                          </span>
                          <span className="fleet-museum__stat-sub">
                            {id === 'tiger'
                              ? '전후 취역(1959) 경순양함'
                              : id === 'asashio'
                                ? '35노트 고속 구축함'
                                : id === 'montana'
                                  ? `미건조 계획 전함 · ${s.speedKn}kn`
                                  : `${s.role} · ${s.speedKn}kn`}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="fleet-museum__section-label">
                    추천 관찰 시점
                  </div>
                  <div className="fleet-museum__chips">
                    {(
                      [
                        ['overview', '전체 길이 비교'],
                        ['human-gun', '사람(1.65m) vs 주포'],
                        ['bow-diff', '280.8m 최장 비교'],
                        ['beam', '선폭(너비) 비교'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`fleet-museum__chip ${scaleFocus === id ? 'is-active' : ''}`}
                        onClick={() => handleScaleFocusSelect(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {mode === 'underwater' && (
                <>
                  <p className="fleet-museum__desc">
                    {underwaterFocus === 'props'
                      ? PROPULSION_TEXT[activeShip].desc
                      : underwaterFocus === 'bow'
                        ? '물 아래 앞쪽 선체가 매끈하게 좁아지며 파도 저항을 줄여 줘요. 전함·순양함·구축함의 하부 선체 깊이 차이를 비교해 보세요!'
                        : '바다 위에서는 보이지 않지만 물 아래 깊이까지 붉은 방오 도료를 칠한 하부 선체가 잠겨 있어요. 바닥의 1.65m 사람과 비교해 보세요!'}
                  </p>

                  <div className="fleet-museum__fact">
                    <span>
                      <strong>왜 빨간색일까요?</strong>
                      따개비나 해조류가 배 바닥에 달라붙어 속도가 느려지지
                      않도록 구리 성분이 든 특수 붉은 페인트를 칠했어요.
                    </span>
                  </div>

                  <div className="fleet-museum__toggle-row">
                    <button
                      type="button"
                      className={`fleet-museum__toggle-btn ${underwaterEnv === 'drydock' ? 'is-active' : ''}`}
                      onClick={() => setUnderwaterEnv('drydock')}
                    >
                      건선거 (드라이독)
                    </button>
                    <button
                      type="button"
                      className={`fleet-museum__toggle-btn ${underwaterEnv === 'water' ? 'is-active' : ''}`}
                      onClick={() => setUnderwaterEnv('water')}
                    >
                      투명 수면 보기
                    </button>
                  </div>

                  <div className="fleet-museum__chips">
                    {(
                      [
                        ['full', '전체 하부 선체'],
                        ['props', '스크루 · 방향타'],
                        ['bow', '구상선수 확대'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`fleet-museum__chip ${underwaterFocus === id ? 'is-active' : ''}`}
                        onClick={() => handleUnderwaterFocusSelect(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {mode === 'cutaway' &&
                (hasDetailedInterior(activeShip) ? (
                  <>
                    <p className="fleet-museum__desc">
                      {activeCutawayMeta.desc}
                    </p>
                    <div className="fleet-museum__fact">
                      <span>
                        <strong>알고 있나요?</strong>
                        {activeCutawayMeta.fact}
                      </span>
                    </div>

                    <div className="fleet-museum__slider-row">
                      <span>단면 열기</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={cutawayOpen}
                        aria-label="선체 단면 열기 비율"
                        onChange={(e) => setCutawayOpen(Number(e.target.value))}
                      />
                      <span className="fleet-museum__slider-val">
                        {cutawayOpen}%
                      </span>
                    </div>

                    <div className="fleet-museum__section-label">
                      내부 구역 살펴보기 (예시 모식도)
                    </div>
                    <div className="fleet-museum__chips">
                      {cutawayZones.map((z) => (
                        <button
                          key={z.id}
                          type="button"
                          className={`fleet-museum__chip ${cutawayZone === z.id ? 'is-active' : ''}`}
                          onClick={() => handleCutawayZoneSelect(z.id)}
                        >
                          {z.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="fleet-museum__desc">
                      {MUSEUM_SHIP_LABELS[activeShip]}의 내부 단면도와 갑판
                      산책은 후속 업데이트에서 추가될 예정이에요. 크기 비교와 물
                      아래 선체를 먼저 살펴보거나, 아이오와·비스마르크로 전환해
                      체험해 보세요!
                    </p>
                    <div className="fleet-museum__chips">
                      <button
                        type="button"
                        className="fleet-museum__chip is-active"
                        onClick={() => handleModeChange('scale')}
                      >
                        {MUSEUM_SURFACE_SHIPS.length}척 크기 비교 보기
                      </button>
                      <button
                        type="button"
                        className="fleet-museum__chip"
                        onClick={() => handleModeChange('underwater')}
                      >
                        물 아래 선체 보기
                      </button>
                      <button
                        type="button"
                        className="fleet-museum__chip"
                        onClick={() => handleShipChange('iowa')}
                      >
                        아이오와 단면 보기
                      </button>
                    </div>
                  </>
                ))}

              {mode === 'walk' &&
                (hasDetailedInterior(activeShip) ? (
                  <>
                    <p className="fleet-museum__desc">{activeWalkMeta.desc}</p>
                    <div className="fleet-museum__fact">
                      <span>
                        <strong>산책 팁</strong>
                        {activeWalkMeta.fact}
                      </span>
                    </div>

                    <div className="fleet-museum__slider-row">
                      <span>함수</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(walkProgress * 100)}
                        aria-label="갑판 산책 위치"
                        onChange={(e) => {
                          const nextT = Number(e.target.value) / 100
                          setAutoWalk(false)
                          setWalkProgress(nextT)
                          walkRef.current.t = nextT
                          walkRef.current.targetT = null
                        }}
                      />
                      <span>함미</span>
                    </div>

                    <div className="fleet-museum__section-label">
                      주요 지점으로 바로 이동
                    </div>
                    <div className="fleet-museum__chips">
                      {walkStops.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className={`fleet-museum__chip ${walkStop === st.id ? 'is-active' : ''}`}
                          onClick={() => jumpToWalkStop(st.id)}
                        >
                          <Compass size={14} />
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="fleet-museum__desc">
                      {MUSEUM_SHIP_LABELS[activeShip]}의 갑판 산책은 후속
                      업데이트에서 추가될 예정이에요. 크기 비교와 물 아래 선체를
                      먼저 살펴보거나, 아이오와·비스마르크로 전환해 걸어 보세요!
                    </p>
                    <div className="fleet-museum__chips">
                      <button
                        type="button"
                        className="fleet-museum__chip is-active"
                        onClick={() => handleModeChange('scale')}
                      >
                        {MUSEUM_SURFACE_SHIPS.length}척 크기 비교 보기
                      </button>
                      <button
                        type="button"
                        className="fleet-museum__chip"
                        onClick={() => handleModeChange('underwater')}
                      >
                        물 아래 선체 보기
                      </button>
                      <button
                        type="button"
                        className="fleet-museum__chip"
                        onClick={() => handleShipChange('iowa')}
                      >
                        아이오와 갑판 산책
                      </button>
                    </div>
                  </>
                ))}
            </>
          )}
        </aside>
      )}

      {/* Touch-Friendly Walk & Look Controls in Deck Walk Mode */}
      {exhibit === 'surface' &&
        mode === 'walk' &&
        hasDetailedInterior(activeShip) && (
          <div className="fleet-museum__walkpad" aria-label="갑판 이동 조종기">
            <span className="fleet-museum__walkpad-title">
              이동 · 시선 조종
            </span>
            <div className="fleet-museum__dpad">
              <button
                type="button"
                className={`fleet-museum__pad-btn fleet-museum__pad-up ${activePad === 'up' ? 'is-pressed' : ''}`}
                aria-label="앞으로 걷기"
                {...bindPad('up', 1, 0)}
              >
                <IconArrow dir="up" />
                <span>앞</span>
              </button>

              <button
                type="button"
                className={`fleet-museum__pad-btn fleet-museum__pad-left ${activePad === 'left' ? 'is-pressed' : ''}`}
                aria-label="왼쪽 둘러보기"
                {...bindPad('left', 0, 1)}
              >
                <IconArrow dir="left" />
                <span>좌</span>
              </button>

              <button
                type="button"
                className={`fleet-museum__pad-btn fleet-museum__pad-center is-center ${autoWalk ? 'is-active' : ''}`}
                aria-label={autoWalk ? '자동 산책 멈추기' : '자동 산책 시작'}
                onClick={() => {
                  walkRef.current.targetT = null
                  walkRef.current.targetYaw = null
                  walkRef.current.targetPitch = null
                  if (!autoWalk && walkRef.current.t > 0.96) {
                    walkRef.current.t = 0.02
                  }
                  setAutoWalk((v) => !v)
                }}
              >
                {autoWalk ? <Pause size={16} /> : <Play size={16} />}
                <span>{autoWalk ? '정지' : '자동'}</span>
              </button>

              <button
                type="button"
                className={`fleet-museum__pad-btn fleet-museum__pad-right ${activePad === 'right' ? 'is-pressed' : ''}`}
                aria-label="오른쪽 둘러보기"
                {...bindPad('right', 0, -1)}
              >
                <IconArrow dir="right" />
                <span>우</span>
              </button>

              <button
                type="button"
                className={`fleet-museum__pad-btn fleet-museum__pad-down ${activePad === 'down' ? 'is-pressed' : ''}`}
                aria-label="뒤로 걷기"
                {...bindPad('down', -1, 0)}
              >
                <IconArrow dir="down" />
                <span>뒤</span>
              </button>
            </div>
          </div>
        )}

      {/* Clear Simple Korean Interaction Hint (non-overlapping, shown when card collapsed) */}
      {cardCollapsed && (
        <div className="fleet-museum__hint">
          {exhibit === 'surface' && mode === 'walk' ? (
            '드래그 둘러보기 · 방향키/패드로 걷기'
          ) : (
            <>
              <span className="fleet-museum__hint-wide">
                드래그 회전 · 우클릭/두손가락 이동 · 함선 클릭 초점 · 휠/핀치
                확대
              </span>
              <span className="fleet-museum__hint-compact">
                드래그 회전 · 두손가락 이동/확대 · 함선 탭 초점
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
