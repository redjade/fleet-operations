import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { navalFinish } from './finish'
import type { ShipClass } from './sim'
import { CARRIER_DECKS, createCarrier, type CarrierId } from './taiho'

export type PartId =
  | 'main'
  | 'secondary'
  | 'aa'
  | 'bridge'
  | 'radar'
  | 'catapult'

export type ShipPart = {
  id: PartId
  label: string
  title: string
  spec: string
  desc: string
  pos: [number, number, number]
  cam: [number, number, number]
}

export type ShipSpec = {
  name: string
  en: string
  year: string
  code: string
  role: string
  era: string
  lengthM: number
  beamM: number
  displacementT: number
  speedKn: number
  mainGuns: string
  secondaryGuns: string
  aaGuns: string
  aircraft: string
  armorNote: string
  gameRangeKm: number
  gameReloadS: number
  // Knots the HUD shows at sim speed FULL_SPEED, not at this ship's own top speed.
  gameSpeedKn: number
  sources: { label: string; url: string }[]
}

export const SHIP_SPECS: Record<ShipClass, ShipSpec> = {
  iowa: {
    name: '아이오와',
    en: 'USS IOWA',
    year: '1944',
    code: 'BB-61',
    role: '전함',
    era: '1944년 취역 (2차대전 전함)',
    lengthM: 270.4,
    beamM: 33.0,
    displacementT: 57540,
    speedKn: 33,
    mainGuns: '16인치(40.6cm) 3연장 × 3 (9문)',
    secondaryGuns: '5인치(12.7cm) 2연장 × 10 (20문)',
    aaGuns: '40mm 보포스 4연장 · 20mm 기관포 다수',
    aircraft: '수상정찰기 2기 (함미 사출기 2기)',
    armorNote: '고속 기동·장거리 정밀 사격 중심',
    gameRangeKm: 29.5,
    gameReloadS: 3.0,
    gameSpeedKn: 33,
    sources: [
      {
        label: 'US Navy DANFS (USS Iowa)',
        url: 'https://www.history.navy.mil/research/histories/ship-histories/danfs/i/iowa-iii.html',
      },
      {
        label: 'USS Iowa 수상기 사진 설명',
        url: 'https://commons.wikimedia.org/wiki/File:USS_Iowa_(BB-61)_Planes.jpg',
      },
    ],
  },
  washington: {
    name: '워싱턴',
    en: 'USS WASHINGTON',
    year: '1941',
    code: 'BB-56',
    role: '전함',
    era: '1941년 취역 (노스캐롤라이나급)',
    lengthM: 222.1,
    beamM: 33.0,
    displacementT: 44800,
    speedKn: 28,
    mainGuns: '16인치(40.6cm) 3연장 × 3 (9문)',
    secondaryGuns: '5인치(12.7cm) 2연장 × 10 (20문)',
    aaGuns: '28mm 4연장 (1943년부터 40mm 보포스 4연장) · 20mm 기관포 다수',
    aircraft: '수상정찰기 최대 3기 (함미 사출기 2기)',
    armorNote:
      '빠르고 멀리 쏘는 아이오와와 달리, 친구 배 곁을 지키며 레이더로 어두운 바다를 살피는 전함이에요. 1942년 11월 과달카날 근처의 밤바다에서 실제로 레이더의 도움을 받아 포격했어요. 7.5 km 안의 아군과 레이더를 나누는 효과는 함께 놀기 위해 만든 게임 규칙이에요',
    gameRangeKm: 26.5,
    gameReloadS: 2.95,
    gameSpeedKn: 28,
    sources: [
      {
        label: 'US Navy DANFS (USS Washington BB-56)',
        url: 'https://www.history.navy.mil/research/histories/ship-histories/danfs/w/washington-viii.html',
      },
      {
        label: 'NHHC 사진 자료 (Washington BB-56)',
        url: 'https://www.history.navy.mil/our-collections/photography/us-navy-ships/battleships/washington-bb-56.html',
      },
    ],
  },
  bismarck: {
    name: '비스마르크',
    en: 'BISMARCK',
    year: '1941',
    code: '1941',
    role: '전함',
    era: '1941년 취역 (2차대전 전함)',
    lengthM: 251.0,
    beamM: 36.0,
    displacementT: 50300,
    speedKn: 30,
    mainGuns: '38cm(15인치) 2연장 × 4 (8문)',
    secondaryGuns: '15cm 2연장 × 6 (12문)',
    aaGuns: '10.5cm 2연장 × 8 · 3.7cm/2cm 대공포',
    aircraft: '수상정찰기 (중앙 사출기·격납고)',
    armorNote: '넓은 선체·두꺼운 측면 장갑과 전후 대칭 포탑',
    gameRangeKm: 27.5,
    gameReloadS: 3.0,
    gameSpeedKn: 30,
    sources: [
      {
        label: 'German Battleship Bismarck (NHHC 개요)',
        url: 'https://www.history.navy.mil/content/history/nhhc/our-collections/photography/numerical-list-of-images/nhhc-series/nh-series/NH-50000/NH-50400.html',
      },
      {
        label: 'Bismarck 제원 참고 (Britannica)',
        url: 'https://www.britannica.com/topic/Bismarck-German-battleship',
      },
    ],
  },
  tiger: {
    name: '타이거',
    en: 'HMS TIGER',
    year: '1959',
    code: 'C20',
    role: '경순양함',
    era: '1959년 취역 (전후 경순양함)',
    lengthM: 169.3,
    beamM: 19.5,
    displacementT: 11700,
    speedKn: 31.5,
    mainGuns: '6인치(152mm) Mk 26 전자동 2연장 × 2 (4문)',
    secondaryGuns: '3인치(76mm) Mk 6 자동 양용포 2연장 × 3 (6문)',
    aaGuns: '3인치 Mk 6 고속 양용포 · 전후 사격지휘 레이더',
    aircraft: '수상기 사출기 없음 (전후 레이더 정찰 체계)',
    armorNote:
      '전후 취역 함선이며 2차대전 실전에 참가하지 않았습니다. 전자동 6인치 속사 주포와 격자 마스트 레이더를 갖춘 영국의 마지막 함포 순양함이에요',
    gameRangeKm: 23.5,
    gameReloadS: 1.85,
    gameSpeedKn: 35,
    sources: [
      {
        label: 'uboat.net — HMS Tiger (C20)',
        url: 'https://uboat.net/allies/warships/ship/4029.html',
      },
      {
        label: 'Imperial War Museums — HMS Tiger (C20)',
        url: 'https://www.iwm.org.uk/collections/item/object/205016278',
      },
    ],
  },
  asashio: {
    name: '아사시오',
    en: 'ASASHIO',
    year: '1937',
    code: '1937',
    role: '구축함',
    era: '1937년 취역 (2차대전 구축함)',
    lengthM: 118.0,
    beamM: 10.35,
    displacementT: 2635,
    speedKn: 35,
    mainGuns: '12.7cm 2연장 × 3 (6문 · 앞 1·뒤 2)',
    secondaryGuns: '61cm 4연장 어뢰 발사관 × 2',
    aaGuns: '25mm 2연장 대공기관포 · 중앙 탐조등',
    aircraft: '수상기 없음 (고속 기동·정찰 임무)',
    armorNote:
      '빠르게 움직이며 어뢰를 쏘고 연막으로 친구의 배를 지키는 구축함이에요',
    gameRangeKm: 19.5,
    gameReloadS: 1.55,
    gameSpeedKn: 38,
    sources: [
      {
        label: 'CombinedFleet — Asashio (제원·기록)',
        url: 'https://www.combinedfleet.com/asashi_t.htm',
      },
      {
        label: 'Naval Encyclopedia — Asashio-class',
        url: 'https://naval-encyclopedia.com/ww2/japan/asashio-class-destroyers.php',
      },
    ],
  },
  mizuho: {
    name: '미즈호',
    en: 'MIZUHO',
    year: '1939',
    code: '1939',
    role: '수상기 모함',
    era: '1939년 취역 (수상기 모함)',
    lengthM: 192.5,
    beamM: 18.8,
    displacementT: 11960,
    speedKn: 22,
    mainGuns: '12.7cm 2연장 × 3 (6문 · 게임 배치 앞 2·뒤 1)',
    secondaryGuns: '별도 부포 없음 (12.7cm 양용포가 주포)',
    aaGuns: '25mm 2연장 대공기관포 다수',
    aircraft: '수상기 약 24기 (게임에서는 정찰기 3기)',
    armorNote:
      '바다에 뜨는 비행기인 수상기를 싣고 다니며 멀리 살피는 배예요. 게임에서는 수상기 3기 광역 정찰로 넓은 바다를 16초 동안 밝혀, 비바람이나 연막 속에서도 우리 편이 더 정확히 겨눌 수 있어요. 정찰 시간과 조준 효과는 함께 놀기 위해 만든 게임 규칙이에요',
    gameRangeKm: 20.5,
    gameReloadS: 2.1,
    gameSpeedKn: 28.4,
    sources: [
      {
        label: 'CombinedFleet — Mizuho (항해 기록)',
        url: 'https://www.combinedfleet.com/mizuho.htm',
      },
      {
        label: 'Naval Encyclopedia — Mizuho-class',
        url: 'https://naval-encyclopedia.com/ww2/japan/mizuho-class-seaplane-carriers.php',
      },
    ],
  },
  wasp: {
    name: '와스프',
    en: 'USS WASP',
    year: '1943',
    code: 'CV-18',
    role: '항공모함',
    era: '1943년 취역 (에식스급 · CV-18)',
    lengthM: 265.8,
    beamM: 28.3,
    displacementT: 36380,
    speedKn: 33,
    mainGuns: '함재기 편대 (어뢰 공격기·급강하 폭격기)',
    secondaryGuns: '5인치(12.7cm) 양용포 12문 (2연장 × 4 · 단장 × 4)',
    aaGuns: '40mm 보포스 · 20mm 기관포 다수',
    aircraft: '실제 약 80~100기 (게임에서는 편대 출격)',
    armorNote:
      '승강기 하나가 배 왼쪽 바깥에 달려 있어 활주로 한가운데가 매끈하고, 격납고 옆면이 열려 바람이 잘 통해요. 두꺼운 강철 갑판과 닫힌 격납고를 쓴 다이호와 정반대 생각으로 만든 항공모함이에요',
    gameRangeKm: 29.0,
    gameReloadS: 9.5,
    gameSpeedKn: 33.4,
    sources: [
      {
        label: 'US Navy DANFS (USS Wasp CV-18)',
        url: 'https://www.history.navy.mil/research/histories/ship-histories/danfs/w/wasp-ix.html',
      },
      {
        label: 'HyperWar — DANFS 사본 (Wasp CV-18)',
        url: 'https://ibiblio.org/hyperwar/USN/ships/dafs/CV/cv18.html',
      },
    ],
  },
  taiho: {
    name: '다이호',
    en: 'TAIHO',
    year: '1944',
    code: '1944',
    role: '장갑 항공모함',
    era: '1944년 취역 (장갑 항모)',
    lengthM: 260.6,
    beamM: 27.7,
    displacementT: 37270,
    speedKn: 33,
    mainGuns: '함재기 편대 (어뢰 공격기·급강하 폭격기)',
    secondaryGuns: '10cm 2연장 고각포 × 6 (12문)',
    aaGuns: '25mm 대공기관포 다수',
    aircraft: '실제 약 60기 (게임에서는 편대 출격)',
    armorNote:
      '폭탄을 견디도록 비행갑판에 두꺼운 강철을 깔고 격납고를 뱃머리까지 닫은 항공모함이에요. 승강기는 갑판 한가운데 줄을 따라 앞뒤에 하나씩 있었고, 게임 모형에서는 뒤쪽 하나만 보여 줘요',
    gameRangeKm: 29.0,
    gameReloadS: 11.0,
    gameSpeedKn: 33.8,
    sources: [
      {
        label: 'CombinedFleet — Taiho (제원)',
        url: 'https://www.combinedfleet.com/ships/taiho',
      },
      {
        label: 'Naval Encyclopedia — Taiho',
        url: 'https://naval-encyclopedia.com/ww2/japan/taiho.php',
      },
    ],
  },
  shinano: {
    name: '시나노',
    en: 'SHINANO',
    year: '1944',
    code: '1944',
    role: '지원 항공모함',
    era: '1944년 취역 (야마토 선체 대형 지원 항모)',
    lengthM: 266.0,
    beamM: 36.3,
    displacementT: 71890,
    speedKn: 27,
    mainGuns: '함재기 편대 (어뢰 공격기·급강하 폭격기)',
    secondaryGuns: '12.7cm 2연장 고각포 × 8 (16문)',
    aaGuns: '25mm 대공기관포 약 145문',
    aircraft: '계획 약 47기 (게임에서는 편대 출격)',
    armorNote:
      '야마토급 전함으로 짓던 넓은 선체를 항공모함으로 바꾼 배예요. 실제로도 다른 항공모함에 연료와 탄약을 나눠 주는 지원 역할로 계획됐지만, 취역하고 열흘 만에 가라앉아 그 일을 해 보지는 못했어요. 8.5 km 안의 우리 편이 35% 더 빨리 재장전하는 효과는 그 계획에서 떠올린 게임 규칙이에요',
    gameRangeKm: 27.5,
    gameReloadS: 11.5,
    gameSpeedKn: 32.2,
    sources: [
      {
        label: 'CombinedFleet — Shinano (제원)',
        url: 'https://www.combinedfleet.com/ships/shinano',
      },
      {
        label: 'Naval Encyclopedia — Shinano',
        url: 'https://naval-encyclopedia.com/ww2/japan/shinano.php',
      },
    ],
  },
  fuso: {
    name: '후소',
    en: 'FUSO',
    year: '1944',
    code: '1944',
    role: '전함',
    era: '1915년 취역 · 1944년 모습 (제2차 세계대전)',
    lengthM: 212.75,
    beamM: 33.1,
    displacementT: 39782,
    speedKn: 24.5,
    mainGuns: '35.6cm(14인치) 2연장 × 6 (12문)',
    secondaryGuns: '15.2cm 단장 포곽 × 14 · 12.7cm 2연장 고각포 × 4',
    aaGuns: '25mm 대공기관포 약 95문 (3연장·2연장·단장 다수)',
    aircraft: '수상정찰기 3기 (함미 사출기 1기·크레인)',
    armorNote:
      '층층이 솟은 함교가 탑을 닮았어요. 속력은 느린 편이에요. 표적이 배 옆에 오도록 미리 방향을 돌려 보세요. 주포탑 여섯 기가 모두 돌아가면 열두 문을 한꺼번에 쏠 수 있어요.',
    gameRangeKm: 26,
    gameReloadS: 3.15,
    gameSpeedKn: 24.5,
    sources: [
      {
        label: 'Wikipedia — Japanese battleship Fusō',
        url: 'https://en.wikipedia.org/wiki/Japanese_battleship_Fus%C5%8D',
      },
    ],
  },
  montana: {
    name: '몬태나',
    en: 'USS MONTANA',
    year: '1941',
    code: 'BB-67',
    role: '전함',
    era: '1941년 계획 · 1943년 7월 취소 (미건조 설계안)',
    lengthM: 280.8,
    beamM: 36.93,
    displacementT: 72104,
    speedKn: 28,
    mainGuns: '16인치(40.6cm) 50구경장 3연장 × 4 (계획 12문)',
    secondaryGuns: '5인치(12.7cm) 54구경장 2연장 × 10 (계획 20문)',
    aaGuns: '대공기관포 다수 (모형의 배치는 추정)',
    aircraft: '수상정찰기 계획 탑재 (함미 사출기·크레인)',
    armorNote:
      '미국에서 설계했지만 1943년 7월에 건조 계획이 취소됐어요. 이 모형은 설계안을 보고 상상해 만든 모습이에요. 배가 천천히 도니 미리 방향을 잡고, 목표가 옆에 왔을 때 네 포탑을 함께 써 보세요',
    gameRangeKm: 29.5,
    gameReloadS: 3.65,
    gameSpeedKn: 28,
    sources: [
      {
        label: 'NHHC — Montana-class Battleships (BB-67 through BB-71)',
        url: 'https://www.history.navy.mil/content/history/nhhc/our-collections/photography/us-navy-ships/battleships/montana-class-bb-67-71.html',
      },
    ],
  },
}

export const SHIP_PARTS: Record<ShipClass, ShipPart[]> = {
  iowa: [
    {
      id: 'main',
      label: '주포',
      title: '16인치(40.6cm) 3연장 주포',
      spec: '실제 9문 (앞 2·뒤 1) · 게임 사거리 29.5 km',
      desc: '포탑 하나에 포신 세 개가 나란히 들어 있어요. 먼 곳까지 포탄을 날려 보내는 아이오와의 가장 강력한 무기예요.',
      pos: [8.92, 2.35, 0],
      cam: [5.5, 4.2, 8.2],
    },
    {
      id: 'secondary',
      label: '부포',
      title: '5인치(12.7cm) 2연장 부포',
      spec: '양측 10포탑 · 게임 자동 사격 11.5 km',
      desc: '가까이 다가온 구축함이나 항공기를 막아 내는 양용포예요. 게임에서는 적이 가까워지면 자동으로 불을 뿜어요.',
      pos: [1.28, 2.75, 1.35],
      cam: [3.2, 3.4, 7.6],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '40mm 보포스 대공포좌',
      spec: '갑판 양측 다수 배치',
      desc: '하늘에서 내려오는 공격기를 쫓아내기 위해 4개의 총신을 한데 묶어 빠르게 쏠 수 있게 만든 방공 무기예요.',
      pos: [-8.18, 2.05, 1.48],
      cam: [-2.8, 3.2, 6.8],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '장갑 함교와 지휘소',
      spec: '다층 구조 · 전방 사격지휘기',
      desc: '함장과 항해사가 항로를 살피고 배 전체를 지휘하는 곳이에요. 두꺼운 창틀과 넓은 시야를 갖추고 있어요.',
      pos: [2.1, 3.7, 0],
      cam: [3.8, 3.4, 8.2],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '격자형 대공·수상 레이더',
      spec: '전후 마스트 상단 탑재',
      desc: '안개 속이나 밤에도 전파를 쏘아 먼 곳의 배와 비행기를 찾아내요. 높이 솟은 마스트 꼭대기에 달려 있어요.',
      pos: [1.85, 6.28, 0],
      cam: [3.2, 2.0, 7.4],
    },
    {
      id: 'catapult',
      label: '사출기',
      title: '함미 수상기 사출기와 크레인',
      spec: '발사대 2기 · 회수용 격자 크레인',
      desc: '함미 발사기로 정찰용 수상기를 하늘로 띄워요. 임무를 마친 수상기는 바다에 내린 뒤 크레인으로 끌어올려요.',
      pos: [-14.0, 2.55, 0.5],
      cam: [-6.5, 4.2, 8.5],
    },
  ],
  washington: [
    {
      id: 'main',
      label: '주포',
      title: '16인치(40.6cm) 3연장 주포',
      spec: '실제 9문 (앞 2·뒤 1) · 게임 사거리 26.5 km',
      desc: '포탑 하나에 포신 세 개가 들어 있고, 하나씩 따로 뒤로 밀리며 발사돼요. 아이오와의 주포와 굵기는 같지만 포신이 조금 더 짧아요.',
      pos: [6.95, 2.3, 0],
      cam: [5.0, 4.0, 7.6],
    },
    {
      id: 'secondary',
      label: '부포',
      title: '5인치(12.7cm) 2연장 부포',
      spec: '한쪽에 5포탑씩 모두 10포탑 · 게임 자동 사격 13.2 km',
      desc: '아래층에 세 기, 위층에 두 기를 엇갈리게 놓아 서로 가리지 않아요. 게임에서는 아이오와보다 조금 더 먼 곳부터 친구 배를 지켜 줘요.',
      pos: [0.62, 2.35, 1.06],
      cam: [2.9, 3.0, 6.8],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '4연장 대공포좌',
      spec: '둥근 방호벽 안에 총신 4개 · 1943년부터 40mm 보포스',
      desc: '둥근 벽 안에 총신 네 개를 묶어 놓은 방공 무기예요. 1942년에는 28mm 포를 썼고, 1943년 4월에 모형처럼 40mm 보포스로 바꿨어요.',
      pos: [3.5, 1.65, 1.5],
      cam: [2.6, 2.6, 5.8],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '네모난 탑 모양의 장갑 함교',
      spec: '층층이 쌓은 탑 · 양옆 망보기 날개 · 사격지휘기',
      desc: '네모난 상자를 높이 쌓은 듯한 함교예요. 양옆으로 튀어나온 자리에서 망을 보고, 앞쪽 원통형 사령탑은 두꺼운 강철로 감쌌어요.',
      pos: [1.8, 3.7, 0],
      cam: [4.0, 2.8, 7.4],
    },
    {
      id: 'radar',
      label: '레이더',
      title: 'SG 수상 레이더와 CXAM 대공 레이더',
      spec: '실제: 탐색·조준 레이더가 따로 · 게임: 레이더 (E) 10초',
      desc: '함교 앞의 작은 SG는 바다 위의 배를, 마스트 꼭대기의 큰 CXAM은 하늘을 살폈어요. 주포 조준은 다른 레이더가 도왔고요. 7.5 km 안의 아군도 함께 잘 맞히는 효과는 게임에서 만든 규칙이에요.',
      pos: [1.2, 6.1, 0],
      cam: [4.2, 1.6, 6.6],
    },
    {
      id: 'catapult',
      label: '사출기',
      title: '함미 수상기 사출기와 크레인',
      spec: '발사대 2기 · 회수용 격자 크레인 1기',
      desc: '배 뒤쪽 양옆의 발사대에서 정찰용 수상기를 띄워요. 돌아온 수상기가 바다에 내리면 가운데 크레인으로 끌어올려요.',
      pos: [-11.6, 2.1, 0.72],
      cam: [-5.4, 3.8, 7.2],
    },
  ],
  bismarck: [
    {
      id: 'main',
      label: '주포',
      title: '38cm 2연장 주포 (안톤·브루노·체자르·도라)',
      spec: '실제 8문 (앞 2·뒤 2) · 게임 사거리 27.5 km',
      desc: '앞뒤 대칭으로 배치된 4개의 포탑이에요. 짙은 회색 지붕과 측면 광학 거리측정기가 비스마르크만의 특징이에요.',
      pos: [10.0, 2.35, 0],
      cam: [5.5, 4.2, 8.2],
    },
    {
      id: 'secondary',
      label: '부포',
      title: '15cm 2연장 부포',
      spec: '양측 6포탑 · 게임 자동 사격 11.5 km',
      desc: '선체 양옆에 세 기씩 나란히 서 있어요. 가까운 적함을 향해 빠른 속도로 보조 포격을 퍼붓습니다.',
      pos: [-0.05, 2.45, 1.72],
      cam: [3.0, 3.3, 7.8],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '10.5cm 중대공포',
      spec: '양측 중·경대공포 배치',
      desc: '높은 각도로 포신을 들어 올려 공중 목표에 대응하는 방공포예요. 상부 갑판 모서리마다 배치돼 있어요.',
      pos: [1.35, 2.75, 1.24],
      cam: [3.5, 3.2, 7.2],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '피라미드 장갑 함교',
      spec: '4단 계단식 · 광학 거리측정기',
      desc: '튼튼하게 계단식으로 쌓아 올린 독일식 함교예요. 꼭대기에는 빛으로 적의 거리를 재는 광학 측정기가 있어요.',
      pos: [3.08, 3.9, 0],
      cam: [4.2, 3.5, 8.6],
    },
    {
      id: 'radar',
      label: '레이더',
      title: 'FuMO 23 격자형 레이더',
      spec: '전방 마스트 상단 · 까마귀둥지',
      desc: '얇은 격자틀로 이루어진 초기 해상 레이더예요. 연돌 주변 탐조등과 함께 시야가 나쁜 북대서양에서 쓰였어요.',
      pos: [2.42, 6.2, 0],
      cam: [3.6, 2.0, 7.4],
    },
    {
      id: 'catapult',
      label: '사출기',
      title: '중앙 수상기 사출기와 격자 크레인',
      spec: '선체 중앙 가로 레일 · 양측 크레인',
      desc: '아이오와와 달리 배 한가운데에서 옆으로 수상기를 발사해요. 옆에는 트러스 구조의 크레인 두 대가 있어요.',
      pos: [-2.35, 2.75, 0],
      cam: [-1.8, 4.4, 9.2],
    },
  ],
  tiger: [
    {
      id: 'main',
      label: '주포',
      title: '6인치(152mm) Mk 26 전자동 2연장 주포',
      spec: '실제 4문 (앞 1·뒤 1) · 게임 사거리 23.5 km · 재장전 1.85초',
      desc: '포탄을 기계가 자동으로 장전해 분당 20발까지 쏠 수 있었던 전후 최신 6인치 포탑이에요. 둥글고 깔끔한 포탑 지붕이 특징이에요.',
      pos: [6.22, 1.78, 0],
      cam: [3.8, 3.1, 6.4],
    },
    {
      id: 'secondary',
      label: '양용포',
      title: '전방 3인치(76mm) Mk 6 자동 양용포',
      spec: '전방 B위치 1기 + 중앙 양측 2기 · 게임 자동 부포 9.5 km',
      desc: '함교 앞쪽 높은 포좌에 올라앉은 전자동 3인치 양용포예요. 다가오는 작은 배와 빠른 항공기를 동시에 견제해요.',
      pos: [4.18, 2.02, 0],
      cam: [3.2, 2.7, 6.0],
    },
    {
      id: 'aa',
      label: '방공포',
      title: '측면 3인치 방공포좌와 전후 구명정',
      spec: '중앙 양현 2기 · 원통형 팽창식 구명뗏목',
      desc: '두 연돌 사이 양옆에 자리한 3인치 자동 방공포예요. 상부 구조물 옆면에는 1959년 전후 함선의 상징인 흰 구명뗏목 통들이 줄지어 있어요.',
      pos: [-1.55, 2.05, 0.86],
      cam: [2.4, 2.5, 5.8],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '전후 밀폐형 함교와 작전실',
      spec: '1959년 전후 설계 · 밀폐형 조타실·레이더 지휘소',
      desc: '2차대전 함선과 달리 거친 파도와 악천후를 막아 주는 깔끔한 밀폐형 함교예요. 꼭대기에는 사격지휘용 흰 레이더 돔이 올라가 있어요.',
      pos: [2.25, 2.65, 0],
      cam: [3.2, 2.5, 6.4],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '전후 격자 마스트와 대형 대공 레이더',
      spec: '전후 4각 트러스 마스트 · Type 960/277/992 레이더',
      desc: '속이 훤히 비치는 4각 강철 격자 마스트 위에 거대한 전후 대공·해상 레이더가 달려 있어요. HMS 타이거(C20)만의 뚜렷한 실루엣이에요.',
      pos: [1.18, 5.38, 0],
      cam: [2.6, 1.8, 6.2],
    },
    {
      id: 'catapult',
      label: '후방 갑판',
      title: '후방 주포 갑판 (전후 사출기 없음)',
      spec: '1959년 전후 취역 · 2차대전 실전 미참가',
      desc: '타이거는 1959년에 취역한 전후 순양함이라 2차대전 실전에는 참가하지 않았어요. 정찰용 수상기 사출기 대신 고성능 레이더로 바다를 살폈답니다.',
      pos: [-6.78, 1.58, 0],
      cam: [-4.2, 2.9, 6.6],
    },
  ],
  asashio: [
    {
      id: 'main',
      label: '주포',
      title: '12.7cm 2연장 주포 (전방 1 · 후방 2)',
      spec: '실제 6문 · 게임 사거리 19.5 km · 재장전 1.55초',
      desc: '작고 날렵한 구축함 선체에 12.7cm 2연장 포탑을 앞 1기, 뒤 2기 실었어요. 빠른 속사와 날쌘 기동이 아사시오의 강점이에요.',
      pos: [4.38, 1.38, 0],
      cam: [2.8, 2.4, 5.0],
    },
    {
      id: 'secondary',
      label: '어뢰관',
      title: '61cm 4연장 어뢰 발사관 (중앙 2기)',
      spec: '실제 발사관 8문 · 게임에서는 한 번에 3발',
      desc: '배 한가운데에 관 네 개씩 묶인 발사대가 두 곳 있어요. 해도를 열고 어뢰가 갈 세 갈래 길을 살펴보세요. 중간에 섬이 있으면 어뢰가 섬에 부딪혀요.',
      pos: [-0.48, 1.16, 0],
      cam: [2.2, 2.3, 5.2],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '25mm 2연장 대공포와 탐조등',
      spec: '중앙 플랫폼 양측 배치 · 야간 탐조등',
      desc: '두 번째 연돌 앞쪽 높은 자리에 야간 전투용 탐조등과 25mm 대공기관포가 나란히 서 있어요.',
      pos: [-1.06, 1.48, 0.42],
      cam: [2.0, 2.2, 4.8],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '각진 구축함 함교와 삼각 마스트',
      spec: '1937년 취역 · 높은 함수와 계단식 선수루',
      desc: '거친 파도를 가르며 35노트로 달리기 위해 뱃머리를 높게 올리고 함교를 날렵하게 쌓았어요. 갑판의 갈색 리놀륨과 황동 줄도 특징이에요.',
      pos: [2.32, 2.15, 0],
      cam: [2.6, 2.2, 5.2],
    },
    {
      id: 'radar',
      label: '연돌',
      title: '뒤로 기울어진 쌍연돌과 고속 기관',
      spec: '실제 35노트 고속 · 5만 마력 증기 터빈',
      desc: '연기를 뒤로 빼내기 위해 살짝 기울여 세운 두 개의 굵은 연돌이에요. 작은 선체에 강력한 증기 터빈을 얹어 아주 빠르게 달렸어요.',
      pos: [0.68, 2.42, 0],
      cam: [2.2, 2.0, 5.0],
    },
    {
      id: 'catapult',
      label: '폭뢰·함미',
      title: '함미 폭뢰 투하 레일 (수상기 없음)',
      spec: '함미 양측 폭뢰 레일 · 잠수함 경계 장비',
      desc: '구축함은 선체가 작아 수상기 사출기가 없어요. 대신 배 맨 뒤쪽 양옆에 물속 잠수함을 막는 원통형 폭뢰 투하 레일이 달려 있어요.',
      pos: [-6.48, 1.02, 0.26],
      cam: [-3.2, 2.2, 4.8],
    },
  ],
  mizuho: [
    {
      id: 'main',
      label: '주포',
      title: '12.7cm 2연장 주포',
      spec: '게임 배치 앞 2·뒤 1 · 게임 사거리 20.5 km',
      desc: '배와 비행기를 모두 겨눌 수 있는 포예요. 포신 두 개가 따로따로 뒤로 밀리며 발사돼요. 세 번째 포의 실제 위치는 자료마다 달라서 게임에서는 격납고 지붕에 두었어요.',
      pos: [7.45, 1.75, 0],
      cam: [4.2, 3.0, 6.2],
    },
    {
      id: 'secondary',
      label: '수상기 갑판',
      title: '수상기 운반 레일과 회전판',
      spec: '실제 수상기 약 24기 · 게임 정찰기 3기',
      desc: '바다에 뜨는 비행기를 작은 수레에 얹어 레일로 옮기는 넓은 갑판이에요. 둥근 회전판에서 방향을 바꾸면 양옆 사출기로 갈 수 있어요.',
      pos: [-5.9, 1.62, 0],
      cam: [-3.2, 4.4, 6.0],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '25mm 2연장 대공기관포',
      spec: '격납고 지붕·크레인 위 배치 · 게임 자동 사격 7.5 km',
      desc: '다가오는 비행기를 막으려고 높은 곳과 갑판 양옆에 나눠 놓은 작은 포예요. 게임에서는 가까이 온 배에도 자동으로 쏴요.',
      pos: [0.7, 2.08, 0.62],
      cam: [2.4, 2.8, 5.4],
    },
    {
      id: 'bridge',
      label: '함교',
      title: '앞쪽에 모은 작은 함교',
      spec: '여러 층 구조 · 지붕 위 거리 측정기',
      desc: '갑판 뒤쪽을 비행기에게 내주려고 함교를 앞쪽에 작고 높게 쌓았어요. 맨 위 창문에서 사방을 살피며 배를 움직여요.',
      pos: [4.4, 2.6, 0],
      cam: [3.6, 2.6, 5.8],
    },
    {
      id: 'radar',
      label: '마스트',
      title: '세 발 마스트와 망루',
      spec: '신호 가로대 · 눈으로 살피는 망루 (게임 레이더 없음)',
      desc: '다리 세 개로 버티는 높은 기둥이에요. 망루에 오른 사람이 먼바다를 살펴요. 더 먼 곳은 수상 정찰기 세 대가 날아가서 알려 줘요.',
      pos: [3.28, 3.6, 0],
      cam: [2.8, 1.8, 5.6],
    },
    {
      id: 'catapult',
      label: '사출기·크레인',
      title: '양옆 사출기와 함미 크레인',
      spec: '모형 사출기 2기 (4기라는 기록도 있음) · 함미 크레인',
      desc: '사출기는 짧은 거리에서 수상기를 힘껏 밀어 띄워요. 임무를 마치고 바다에 내린 수상기는 뒤쪽 크레인이 갑판으로 끌어올려요.',
      pos: [-4.3, 1.42, 1.16],
      cam: [-3.0, 3.0, 6.2],
    },
  ],
  wasp: [
    {
      id: 'main',
      label: '비행갑판',
      title: '나무를 깐 긴 비행갑판과 함재기',
      spec: '게임 공습 거리 29.0 km · 어뢰 공격기와 급강하 폭격기',
      desc: '항공모함은 큰 대포 대신 비행기로 싸워요. 긴 갑판을 달려 날아오른 함재기가 멀리 있는 표적까지 다녀와요.',
      pos: [8.0, 2.45, 0],
      cam: [4.4, 5.6, 9.2],
    },
    {
      id: 'secondary',
      label: '5인치 포',
      title: '5인치(12.7cm) 양용포',
      spec: '실제 12문 · 게임 자동 사격 9.0 km',
      desc: '함교 앞뒤에 계단처럼 놓인 2연장 포예요. 하늘의 비행기도, 가까이 온 배도 겨눌 수 있어요.',
      pos: [6.3, 2.85, 2.0],
      cam: [3.6, 2.8, 6.4],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '40mm 보포스 4연장 대공포',
      spec: '갑판 양옆 돌출 포좌 배치',
      desc: '포신 네 개를 한데 묶은 빠른 포예요. 갑판 옆으로 튀어나온 자리에 있어서 비행기가 달리는 길을 막지 않아요.',
      pos: [10.0, 2.12, 2.06],
      cam: [4.0, 2.6, 6.2],
    },
    {
      id: 'bridge',
      label: '아일랜드',
      title: '오른쪽에 솟은 함교와 굴뚝',
      spec: '함교·비행 지휘소·굴뚝 일체 구조',
      desc: '갑판 오른쪽 끝에 섬처럼 서 있어서 아일랜드라고 불러요. 배를 움직이는 사람과 비행기 순서를 정하는 사람이 함께 일해요.',
      pos: [4.0, 3.95, 2.0],
      cam: [3.8, 2.8, 8.0],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '침대 틀 모양 대공 레이더',
      spec: '마스트 중간 SK 레이더 · 꼭대기 수상 탐색 레이더',
      desc: '네모난 철망에서 전파를 보내 멀리서 오는 비행기를 먼저 찾아내요. 일찍 알아야 전투기를 제때 띄울 수 있어요.',
      pos: [2.95, 5.42, 2.02],
      cam: [3.2, 1.8, 6.8],
    },
    {
      id: 'catapult',
      label: '승강기',
      title: '왼쪽 바깥 승강기와 열린 격납고',
      spec: '실제 승강기 3기 (가운데 2·왼쪽 바깥 1) · 모형 1기',
      desc: '승강기가 배 옆에 매달려 있어 오르내리는 동안에도 활주로에 구멍이 생기지 않아요. 옆이 열린 격납고는 바람이 잘 통해요.',
      pos: [-2.2, 2.4, -2.79],
      cam: [-3.4, 3.6, -7.4],
    },
  ],
  taiho: [
    {
      id: 'main',
      label: '비행갑판',
      title: '강철 장갑 비행갑판과 함재기',
      spec: '게임 공습 거리 29.0 km · 75mm 장갑판',
      desc: '폭탄을 견디려고 갑판에 두꺼운 강철을 넣었어요. 이 갑판에서 어뢰 공격기와 급강하 폭격기가 날아올라요.',
      pos: [0, 2.45, -0.5],
      cam: [4.4, 5.6, 9.2],
    },
    {
      id: 'secondary',
      label: '고각포',
      title: '10cm 2연장 고각포',
      spec: '실제 6기 12문 · 게임 자동 사격 9.0 km',
      desc: '긴 포신으로 높은 하늘까지 쏘는 포예요. 갑판보다 낮은 양옆 자리에 세 기씩 놓았어요.',
      pos: [11.4, 2.2, 2.04],
      cam: [4.0, 2.6, 6.4],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '25mm 3연장 대공기관포',
      spec: '뱃머리·양옆·함미 배치',
      desc: '가까이 내려오는 비행기를 막는 작은 포예요. 둥근 포좌에 포신 세 개가 나란히 서 있어요.',
      pos: [8.0, 2.15, 2.14],
      cam: [3.2, 2.6, 6.0],
    },
    {
      id: 'bridge',
      label: '아일랜드',
      title: '기울어진 굴뚝과 하나로 된 함교',
      spec: '오른쪽 배치 · 굴뚝을 바깥으로 기울인 구조',
      desc: '굴뚝을 바깥쪽으로 기울여 연기가 활주로를 가리지 않게 했어요. 함교와 굴뚝을 한 덩어리로 지은 점이 특징이에요.',
      pos: [5.6, 3.76, 1.98],
      cam: [3.8, 2.8, 8.0],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '21호 대공 레이더와 마스트',
      spec: '함교 위 격자형 안테나',
      desc: '침대 매트리스처럼 생긴 안테나로 전파를 보내 다가오는 비행기를 찾아요.',
      pos: [5.12, 4.62, 1.98],
      cam: [3.2, 1.8, 6.4],
    },
    {
      id: 'catapult',
      label: '승강기',
      title: '갑판 한가운데 승강기와 닫힌 격납고',
      spec: '실제 앞뒤 2기 · 모형 뒤쪽 1기 · 2층 밀폐 격납고',
      desc: '아래층 격납고의 비행기를 갑판으로 올려 주는 커다란 엘리베이터예요. 배 한가운데 줄에 있어서 와스프의 옆면 승강기와 비교해 보세요.',
      pos: [-6.0, 2.4, 0],
      cam: [-3.6, 5.2, 7.6],
    },
  ],
  shinano: [
    {
      id: 'main',
      label: '비행갑판',
      title: '넓은 장갑 비행갑판과 지원 갑판',
      spec: '게임 공습 거리 27.5 km · 우리 편 재장전 지원 8.5 km',
      desc: '전함 선체 위에 넓고 두꺼운 갑판을 얹었어요. 게임에서는 가까운 우리 편이 더 빨리 재장전하게 도와줘요. 실제 배는 비행기를 띄워 싸워 보기 전에 가라앉았어요.',
      pos: [0, 2.45, -0.5],
      cam: [4.4, 5.8, 9.6],
    },
    {
      id: 'secondary',
      label: '고각포',
      title: '12.7cm 2연장 고각포',
      spec: '실제 8기 16문 · 게임 자동 사격 10.0 km',
      desc: '비행기와 배를 모두 겨눌 수 있는 포예요. 갑판 네 모서리 쪽에 두 기씩 모아 놓았어요.',
      pos: [9.4, 2.2, 2.6],
      cam: [4.0, 2.8, 6.8],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '25mm 3연장 대공기관포',
      spec: '실제 약 145문 · 갑판 양옆 배치',
      desc: '낮게 다가오는 비행기를 막는 작은 포예요. 커다란 배를 지키려고 갑판 둘레에 아주 많이 달았어요.',
      pos: [8.4, 2.15, 2.52],
      cam: [3.4, 2.8, 6.4],
    },
    {
      id: 'bridge',
      label: '아일랜드',
      title: '오른쪽 함교와 기울어진 굴뚝',
      spec: '함교·굴뚝 일체 구조 · 다이호와 닮은 모양',
      desc: '다이호처럼 굴뚝을 바깥으로 기울여 연기를 활주로에서 멀리 보내요. 넓은 갑판 오른쪽 끝에 서 있어요.',
      pos: [6.4, 4.0, 2.54],
      cam: [3.8, 3.0, 8.4],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '대공 레이더와 마스트',
      spec: '함교 위 격자형 안테나',
      desc: '전파를 보내 멀리서 다가오는 비행기를 찾아요. 함교 위 높은 곳에 달아 더 멀리 살필 수 있어요.',
      pos: [5.52, 4.98, 2.54],
      cam: [3.2, 1.8, 6.8],
    },
    {
      id: 'catapult',
      label: '승강기',
      title: '승강기와 보급용 격납고',
      spec: '실제 승강기 앞뒤 2기 · 계획 함재기 약 47기',
      desc: '격납고의 비행기를 갑판으로 올리는 엘리베이터예요. 다른 항공모함에 나눠 줄 비행기와 물자까지 실을 계획이었어요.',
      pos: [-6.0, 2.4, 0],
      cam: [-3.6, 5.4, 7.8],
    },
  ],
  fuso: [
    {
      id: 'main',
      label: '주포',
      title: '35.6cm(14인치) 2연장 주포 × 6 (12문)',
      spec: '앞 2기 · 가운데 2기 · 뒤 2기 (총 12문)',
      desc: '배 앞뒤와 한가운데에 2연장 포탑을 여섯 기나 실었어요. 굴뚝 앞뒤에 있는 3번과 4번 포탑은 배 옆쪽을 겨눌 때 힘을 보태요.',
      pos: [6.4, 2.35, 0],
      cam: [4.8, 3.6, 7.6],
    },
    {
      id: 'secondary',
      label: '부포',
      title: '15.2cm 측면 포곽 부포와 12.7cm 고각포',
      spec: '선체 포곽 14문(양측 7문) · 12.7cm 2연장 고각포 4기',
      desc: '선체 옆면 장갑 안쪽에 15.2cm 부포를 한쪽에 일곱 문씩 심었고, 위쪽 갑판에는 배와 비행기를 함께 겨누는 12.7cm 2연장 고각포를 달았어요.',
      pos: [1.35, 1.5, 1.72],
      cam: [3.2, 2.6, 6.8],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '25mm 대공기관포와 단일 연돌 주변 포좌',
      spec: '1944년 개장 기준 약 95문 · 3연장·2연장 다수 배치',
      desc: '항공기 공격에 맞서려고 1944년 개장 때 파고다 함교와 단일 연돌 주변, 갑판 곳곳에 25mm 대공기관포 포좌를 빽빽하게 늘렸어요.',
      pos: [-1.2, 2.45, 1.32],
      cam: [2.8, 3.0, 6.6],
    },
    {
      id: 'bridge',
      label: '파고다 함교',
      title: '층층이 높이 솟은 파고다 마스트 함교',
      spec: '다층 계단식 탑 · 삼각 마스트 구조 · 탐조등·지휘소',
      desc: '후소를 한눈에 알아볼 수 있게 만드는 거대한 파고다 함교예요. 지휘실과 망루, 탐조등이 있는 갑판을 층층이 쌓았어요. 위로 올라가며 몇 층이나 보이는지 세어 보세요.',
      pos: [4.18, 4.15, 0],
      cam: [4.6, 2.8, 8.6],
    },
    {
      id: 'radar',
      label: '레이더',
      title: '21호 대공 레이더와 10m 광학 거리측정기',
      spec: '파고다 최상단 · 사격지휘소 · 격자형 레이더 안테나',
      desc: '파고다 함교 맨 꼭대기에는 먼 적함의 거리를 재는 긴 10m 광학 거리측정기와 그 위 격자 모양 21호 대공 레이더가 올라가 있어요.',
      pos: [4.18, 6.72, 0],
      cam: [3.4, 1.4, 6.2],
    },
    {
      id: 'catapult',
      label: '사출기',
      title: '함미 수상기 사출기와 격자 크레인',
      spec: '함미 사출기 1기 · 수상정찰기 3기 · 회수용 크레인',
      desc: '개장 과정에서 배 맨 뒤쪽 갑판으로 옮긴 수상기 사출기와 격자 크레인이에요. 정찰용 수상기를 띄우고 바다에 내린 기체를 다시 끌어올려요.',
      pos: [-11.35, 1.65, 0.2],
      cam: [-5.2, 3.4, 7.0],
    },
  ],
  montana: [
    {
      id: 'main',
      label: '주포',
      title: '16인치(40.6cm) 50구경장 3연장 주포 × 4',
      spec: '계획 12문 (앞 2·뒤 2) · 게임 사거리 29.5 km · 재장전 3.65초',
      desc: '앞에 두 기, 뒤에 두 기가 있어요. 한 포탑에 포가 세 문씩이니 모두 열두 문이에요. 후소도 열두 문인데 포탑은 몇 기일까요?',
      pos: [10.25, 2.35, 0],
      cam: [5.6, 4.2, 8.4],
    },
    {
      id: 'secondary',
      label: '부포',
      title: '5인치(12.7cm) 54구경장 2연장 부포',
      spec: '계획 10포탑 20문 (양측 5기) · 게임 자동 사격',
      desc: '아이오와의 5인치 38구경장보다 포신이 더 긴 54구경장 양용포를 한쪽에 다섯 기씩 2층으로 엇갈려 놓는 설계였어요. 가까이 다가온 배와 비행기를 함께 겨누는 역할을 맡아요.',
      pos: [1.35, 2.48, 1.3],
      cam: [3.2, 3.3, 7.6],
    },
    {
      id: 'aa',
      label: '대공포',
      title: '갑판 양옆 대공기관포좌 (상상 배치)',
      spec: '게임 모형 · 당시 미국 전함 참고',
      desc: '갑판 양쪽에서 작은 포들이 모여 있는 곳을 찾아보세요. 비행기가 어느 쪽에서 날아와도 하늘을 지킬 수 있게 당시 미국 전함을 참고해 배치했어요.',
      pos: [5.15, 1.72, 1.68],
      cam: [3.0, 2.8, 6.4],
    },
    {
      id: 'bridge',
      label: '함교·연돌',
      title: '낮고 넓은 계단식 함교와 쌍연돌',
      spec: '1941년 계획 · 전장 280.8m · 전폭 36.93m · 계획 28노트',
      desc: '속력을 28노트로 낮춘 대신 배 폭을 36.93m로 넓혀 방어력을 키운 설계예요. 넓고 낮은 선체 위로 계단식 밀폐 함교와 뒤로 살짝 기운 두 개의 연돌이 나란히 서 있어요.',
      pos: [3.04, 3.62, 0],
      cam: [4.2, 3.2, 8.4],
    },
    {
      id: 'radar',
      label: '레이더·지휘기',
      title: '사격지휘기와 마스트 대공 레이더',
      spec: '전후 주포 지휘기 · 양측 부포 지휘기 · 마스트 레이더',
      desc: '함교 앞뒤와 양옆의 사격지휘기가 표적 거리를 재고, 마스트 위 격자 레이더가 하늘과 바다를 살피는 모습으로 설계안을 재현했어요. 게임에서는 별도 레이더 기술은 없어요.',
      pos: [1.92, 5.95, 0],
      cam: [3.4, 1.9, 7.2],
    },
    {
      id: 'catapult',
      label: '사출기',
      title: '함미 수상기 사출기와 격자 크레인',
      spec: '발사대 2기 · 회수용 격자 크레인 · 게임 수상정찰기',
      desc: '4번 주포탑 뒤쪽 넓은 함미 갑판에 정찰용 수상기를 띄우는 발사대 두 기와 바다에 내린 비행기를 끌어올리는 크레인을 두었어요. 실제 항해 기록은 없는 미건조 계획함이에요.',
      pos: [-14.85, 2.15, 0.84],
      cam: [-6.4, 4.0, 8.4],
    },
  ],
}

export type HullProfile = {
  stations: [number, number][]
  deckSheer: (x: number) => number
  halfLength: number
  maxHalfBeam: number
  maxBeam: number
  waterlineHalfBeam: number
  maxKeelDepth: number
  sternCutStart: number
  bowRiseStart: number
  bottomY: number
  bottomBeamMult: number
  rakeFactor: number
  rakeTop: number
  rakePow: number
}

export type TurretRig = {
  obj: T.Object3D
  guns: T.Object3D
  barrelObjs: T.Object3D[]
  restYaw: number
  arcLimit: number
  muzzle: [number, number, number]
  barrels: number[]
  fore: boolean
}
export type ShipModel = {
  root: T.Group
  turrets: TurretRig[]
  scoutPos: [number, number, number]
}

const steel = 0x9babb4,
  dark = 0x35424b,
  white = 0xc3c9c7,
  glass = 0x142833,
  blue = 0x607381
// US Navy 1941-42 graded finish: haze-gray uprights, ocean-gray trim, deck-blue steel decks.
const ncHaze = 0xa6b2b9,
  ncOcean = 0x6f808d,
  ncDeck = 0x4d5e6d,
  ncDark = 0x29333c,
  ncWhite = 0xd2d7d5
const bisHull = 0x7d8992,
  bisMid = 0x5c6872,
  bisRoof = 0x2c343b,
  bisDark = 0x262d34
const rnLight = 0xa2b0b8,
  rnMid = 0x72818b,
  rnDeck = 0x4b555d,
  rnDark = 0x313b43,
  rnWhite = 0xdbe1e2
const ijnHull = 0x68727a,
  ijnMid = 0x4e575f,
  ijnDark = 0x252b30,
  ijnLight = 0xb8c0c4,
  ijnLino = 0x6d4c3b,
  seaplaneGreen = 0x54685a
// Late-war US Navy Measure 22 graded finish for conjectural USS Montana (BB-67).
const mtHaze = 0x9caab3,
  mtOcean = 0x627483,
  mtDeck = 0x3f5060,
  mtDark = 0x242e38,
  mtWhite = 0xd6dbd9

type Pt = [number, number, number]
const sides = [-1, 1]
function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = T.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}
const sheer = (x: number) => 1.22 + 0.28 * Math.pow(Math.max(0, (x - 8) / 8), 2)
const washSheer = (x: number) =>
  1.22 +
  0.4 * Math.pow(Math.max(0, (x - 4) / 9.14), 1.9) +
  0.06 * Math.pow(Math.max(0, (-8.5 - x) / 4.64), 2)
const bisSheer = (x: number) =>
  1.18 + 0.26 * Math.pow(Math.max(0, (x - 8) / 8), 2)
const tigerSheer = (x: number) => {
  const step = smoothstep01(-4.3, -3.5, x)
  const base = T.MathUtils.lerp(0.88, 1.12, step)
  return base + 0.32 * Math.pow(Math.max(0, (x - 5.2) / 4.82), 2)
}
const asashioSheer = (x: number) => {
  const sternRise = 0.05 * Math.pow(Math.max(0, (-4.5 - x) / 2.48), 2)
  const fcastle = smoothstep01(2.05, 2.55, x)
  const base = T.MathUtils.lerp(0.64 + sternRise, 0.88, fcastle)
  return base + 0.24 * Math.pow(Math.max(0, (x - 2.55) / 4.43), 1.85)
}
// Flush deck: level over the seaplane deck and hangar, rising only toward the bow.
const mizuhoSheer = (x: number) =>
  1.02 + 0.34 * Math.pow(Math.max(0, (x - 5) / 6.39), 2)
// Subtle quarterdeck step ahead of Turret 5, level main deck at 1.25, curved IJN bow sheer.
const fusoSheer = (x: number) => {
  const qStep = smoothstep01(-5.6, -4.9, x)
  const sternRise = 0.04 * Math.pow(Math.max(0, (-9.8 - x) / 2.805), 2)
  const base = T.MathUtils.lerp(1.06 + sternRise, 1.25, qStep)
  return base + 0.33 * Math.pow(Math.max(0, (x - 5.8) / 6.805), 1.95)
}
// Level broad battleship weatherdeck with long graceful American bow sheer and slight stern lift.
const montanaSheer = (x: number) =>
  1.24 +
  0.36 * Math.pow(Math.max(0, (x - 7.0) / 9.615), 1.9) +
  0.04 * Math.pow(Math.max(0, (-11.5 - x) / 5.115), 2)
const carrierDeck = () => 2.3

export const HULL_PROFILES: Record<ShipClass, HullProfile> = {
  iowa: {
    stations: [
      [-16, 0.64],
      [-15.78, 1.01],
      [-15.1, 1.28],
      [-13, 1.57],
      [-9, 1.86],
      [-5, 1.93],
      [3, 1.96],
      [6, 1.92],
      [9, 1.68],
      [11, 1.29],
      [14, 0.49],
      [16, 0.012],
    ],
    deckSheer: sheer,
    halfLength: 16,
    maxHalfBeam: 1.96,
    maxBeam: 3.92,
    waterlineHalfBeam: 1.8,
    maxKeelDepth: -1.52,
    sternCutStart: -10.4,
    bowRiseStart: 13.6,
    bottomY: -0.86,
    bottomBeamMult: 0.73,
    rakeFactor: 0.36,
    rakeTop: 1.5,
    rakePow: 5.0,
  },
  washington: {
    stations: [
      [-13.14, 0.68],
      [-12.92, 1.02],
      [-12.3, 1.29],
      [-10.6, 1.62],
      [-7.8, 1.87],
      [-4.4, 1.97],
      [2.6, 1.98],
      [4.9, 1.94],
      [7.2, 1.72],
      [9.0, 1.34],
      [11.2, 0.68],
      [12.4, 0.27],
      [13.14, 0.012],
    ],
    deckSheer: washSheer,
    halfLength: 13.14,
    maxHalfBeam: 1.98,
    maxBeam: 3.96,
    waterlineHalfBeam: 1.88,
    maxKeelDepth: -1.5,
    sternCutStart: -8.5,
    bowRiseStart: 11.15,
    bottomY: -0.86,
    bottomBeamMult: 0.76,
    rakeFactor: 0.42,
    rakeTop: 1.62,
    rakePow: 4.6,
  },
  bismarck: {
    stations: [
      [-16, 0.72],
      [-15.65, 1.15],
      [-14.8, 1.48],
      [-12.5, 1.84],
      [-9, 2.12],
      [-5, 2.22],
      [3, 2.22],
      [6, 2.14],
      [9, 1.84],
      [11.4, 1.38],
      [14.2, 0.52],
      [16, 0.015],
    ],
    deckSheer: bisSheer,
    halfLength: 16,
    maxHalfBeam: 2.22,
    maxBeam: 4.44,
    waterlineHalfBeam: 2.09,
    maxKeelDepth: -1.44,
    sternCutStart: -10.4,
    bowRiseStart: 13.6,
    bottomY: -0.86,
    bottomBeamMult: 0.75,
    rakeFactor: 0.42,
    rakeTop: 1.44,
    rakePow: 4.5,
  },
  tiger: {
    stations: [
      [-10.02, 0.56],
      [-9.78, 0.76],
      [-9.15, 0.94],
      [-7.6, 1.1],
      [-5.2, 1.21],
      [-4.3, 1.23],
      [-3.5, 1.24],
      [2.4, 1.24],
      [4.8, 1.18],
      [6.6, 0.96],
      [8.1, 0.62],
      [9.35, 0.24],
      [10.02, 0.012],
    ],
    deckSheer: tigerSheer,
    halfLength: 10.02,
    maxHalfBeam: 1.24,
    maxBeam: 2.48,
    waterlineHalfBeam: 1.15,
    maxKeelDepth: -1.16,
    sternCutStart: -6.4,
    bowRiseStart: 8.3,
    bottomY: -0.74,
    bottomBeamMult: 0.74,
    rakeFactor: 0.34,
    rakeTop: 1.44,
    rakePow: 4.5,
  },
  asashio: {
    stations: [
      [-6.98, 0.34],
      [-6.78, 0.49],
      [-6.2, 0.62],
      [-4.8, 0.73],
      [-2.6, 0.78],
      [1.4, 0.78],
      [2.1, 0.77],
      [2.6, 0.75],
      [3.8, 0.66],
      [5.0, 0.48],
      [6.2, 0.21],
      [6.98, 0.01],
    ],
    deckSheer: asashioSheer,
    halfLength: 6.98,
    maxHalfBeam: 0.78,
    maxBeam: 1.56,
    waterlineHalfBeam: 0.72,
    maxKeelDepth: -0.94,
    sternCutStart: -4.4,
    bowRiseStart: 5.6,
    bottomY: -0.64,
    bottomBeamMult: 0.7,
    rakeFactor: 0.38,
    rakeTop: 1.12,
    rakePow: 3.8,
  },
  mizuho: {
    stations: [
      [-11.39, 0.74],
      [-11.2, 0.88],
      [-10.4, 0.99],
      [-8.8, 1.07],
      [-6.0, 1.12],
      [-2.4, 1.13],
      [3.0, 1.13],
      [5.0, 1.09],
      [6.7, 0.95],
      [8.3, 0.67],
      [9.7, 0.37],
      [10.8, 0.13],
      [11.39, 0.012],
    ],
    deckSheer: mizuhoSheer,
    halfLength: 11.39,
    maxHalfBeam: 1.13,
    maxBeam: 2.26,
    waterlineHalfBeam: 1.06,
    maxKeelDepth: -1.06,
    sternCutStart: -7.4,
    bowRiseStart: 9.4,
    bottomY: -0.7,
    bottomBeamMult: 0.74,
    rakeFactor: 0.36,
    rakeTop: 1.36,
    rakePow: 4.2,
  },
  // Carriers are lofted in taiho.ts. These stations follow the hull and flight-deck edge there,
  // and deckSheer is the flat flight deck, so waves, wakes and cameras fit the visible ship.
  wasp: {
    stations: [
      [-15.73, 0.62],
      [-15.1, 1.02],
      [-14.2, 1.42],
      [-13.0, 1.72],
      [-11.6, 1.88],
      [11.8, 1.88],
      [13.2, 1.56],
      [14.2, 1.02],
      [14.95, 0.48],
      [15.73, 0.03],
    ],
    deckSheer: carrierDeck,
    halfLength: 15.73,
    maxHalfBeam: 1.88,
    maxBeam: 3.76,
    waterlineHalfBeam: 1.68,
    maxKeelDepth: -0.85,
    sternCutStart: -11.6,
    bowRiseStart: 13.9,
    bottomY: -0.85,
    bottomBeamMult: 0.26,
    rakeFactor: 0,
    rakeTop: 2.3,
    rakePow: 4.5,
  },
  taiho: {
    stations: [
      [-16, 0.42],
      [-15.4, 0.86],
      [-14.6, 1.36],
      [-13.6, 1.74],
      [-12.4, 1.9],
      [12.4, 1.9],
      [13.4, 1.62],
      [14.4, 1.06],
      [15.1, 0.52],
      [16, 0.04],
    ],
    deckSheer: carrierDeck,
    halfLength: 16,
    maxHalfBeam: 1.9,
    maxBeam: 3.8,
    waterlineHalfBeam: 1.72,
    maxKeelDepth: -0.85,
    sternCutStart: -12.4,
    bowRiseStart: 14.2,
    bottomY: -0.85,
    bottomBeamMult: 0.26,
    rakeFactor: 0,
    rakeTop: 2.3,
    rakePow: 4.5,
  },
  shinano: {
    stations: [
      [-15.74, 0.7],
      [-15.1, 1.2],
      [-14.2, 1.68],
      [-13.0, 2.06],
      [-11.4, 2.3],
      [8.4, 2.3],
      [10.6, 2.1],
      [12.4, 1.66],
      [13.8, 1.1],
      [14.9, 0.52],
      [15.74, 0.04],
    ],
    deckSheer: carrierDeck,
    halfLength: 15.74,
    maxHalfBeam: 2.3,
    maxBeam: 4.6,
    waterlineHalfBeam: 2.15,
    maxKeelDepth: -0.85,
    sternCutStart: -11.4,
    bowRiseStart: 13.8,
    bottomY: -0.85,
    bottomBeamMult: 0.26,
    rakeFactor: 0,
    rakeTop: 2.3,
    rakePow: 4.5,
  },
  fuso: {
    stations: [
      [-12.605, 0.54],
      [-12.35, 0.96],
      [-11.65, 1.32],
      [-10.2, 1.62],
      [-8.2, 1.84],
      [-5.6, 1.945],
      [-4.8, 1.96],
      [2.8, 1.965],
      [5.4, 1.91],
      [7.6, 1.68],
      [9.4, 1.26],
      [11.0, 0.66],
      [12.0, 0.25],
      [12.605, 0.012],
    ],
    deckSheer: fusoSheer,
    halfLength: 12.605,
    maxHalfBeam: 1.965,
    maxBeam: 3.93,
    waterlineHalfBeam: 1.92,
    maxKeelDepth: -1.15,
    sternCutStart: -8.2,
    bowRiseStart: 10.6,
    bottomY: -0.78,
    bottomBeamMult: 0.74,
    rakeFactor: 0.39,
    rakeTop: 1.58,
    rakePow: 4.3,
  },
  montana: {
    stations: [
      [-16.615, 0.76],
      [-16.32, 1.18],
      [-15.5, 1.52],
      [-13.2, 1.88],
      [-9.6, 2.12],
      [-5.6, 2.185],
      [4.0, 2.185],
      [7.0, 2.12],
      [9.8, 1.84],
      [11.8, 1.42],
      [14.0, 0.8],
      [15.6, 0.32],
      [16.615, 0.014],
    ],
    deckSheer: montanaSheer,
    halfLength: 16.615,
    maxHalfBeam: 2.185,
    maxBeam: 4.37,
    waterlineHalfBeam: 2.08,
    maxKeelDepth: -1.54,
    sternCutStart: -10.8,
    bowRiseStart: 14.12,
    bottomY: -0.86,
    bottomBeamMult: 0.76,
    rakeFactor: 0.4,
    rakeTop: 1.6,
    rakePow: 4.6,
  },
}

export function hullHalfWidthAt(x: number, kind: ShipClass): number {
  return width(x, HULL_PROFILES[kind].stations)
}

function pieces(
  mat: T.MeshStandardMaterial,
  beamSpan = 4,
  sheerFn: (x: number) => number = sheer,
  lengthSpan = 32,
  waterlineOffset = 0.38,
) {
  const parts: T.BufferGeometry[] = []
  function add(
    g: T.BufferGeometry,
    c: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    kind = 0,
  ) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    shape.deleteAttribute('uv')
    if (!shape.attributes.normal) shape.computeVertexNormals()
    const color = new T.Color(c),
      p = shape.attributes.position
    const values = new Float32Array(p.count * 3),
      finish = new Float32Array(values.length)
    for (let i = 0; i < p.count; i++) {
      color.toArray(values, i * 3)
      if (kind) {
        const a = p.getX(i)
        finish[i * 3] = 0.5 + a / lengthSpan
        finish[i * 3 + 1] =
          kind === 2
            ? 0.5 + p.getZ(i) / beamSpan
            : (p.getY(i) + waterlineOffset) / (sheerFn(a) + waterlineOffset)
        finish[i * 3 + 2] = kind
      }
    }
    shape.setAttribute('color', new T.BufferAttribute(values, 3))
    shape.setAttribute('finish', new T.BufferAttribute(finish, 3))
    parts.push(shape)
  }
  const box = (
    c: number,
    x: number,
    y: number,
    z: number,
    l: number,
    h: number,
    w: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) =>
    add(
      Math.min(l, h, w) > 0.26
        ? new RoundedBoxGeometry(l, h, w, 1, 0.046)
        : new T.BoxGeometry(l, h, w),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
  const tube = (
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    rz = 0,
    top = r,
  ) =>
    add(
      new T.CylinderGeometry(top, r, h, r > 0.45 ? 32 : 12),
      c,
      x,
      y,
      z,
      0,
      0,
      rz,
    )
  const rod = (color: number, a: Pt, b: Pt, r = 0.015) => {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const mid = from.clone().lerp(to, 0.5)
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      to.sub(from).normalize(),
    )
    add(
      new T.CylinderGeometry(r, r, mid.distanceTo(from) * 2, 6).applyQuaternion(
        q,
      ),
      color,
      mid.x,
      mid.y,
      mid.z,
    )
  }
  const slab = (
    c: number,
    x: number,
    y: number,
    z: number,
    l: number,
    h: number,
    w: number,
    corner = 0.17,
  ) => {
    const a = l / 2,
      b = w / 2,
      k = Math.min(a * 0.75, b * 0.75, corner)
    const s = new T.Shape(
      [
        [-a + k, -b],
        [a - k, -b],
        [a, -b + k],
        [a, b - k],
        [a - k, b],
        [-a + k, b],
        [-a, b - k],
        [-a, -b + k],
      ].map(([u, v]) => new T.Vector2(u, v)),
    )
    add(
      new T.ExtrudeGeometry(s, {
        depth: h,
        bevelSegments: 1,
        bevelThickness: 0.015,
        bevelSize: 0.015,
      }),
      c,
      x,
      y - h / 2,
      z,
      -Math.PI / 2,
    )
  }
  const surface = (tris: number[], finish: number, c: number) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(tris, 3))
    add(g, c, 0, 0, 0, 0, 0, 0, finish)
  }
  const build = () => {
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  return { add, box, tube, rod, slab, surface, build }
}
type Parts = ReturnType<typeof pieces>

const stations = HULL_PROFILES.iowa.stations
function width(x: number, list: [number, number][] = stations) {
  if (x <= list[0][0]) return list[0][1]
  if (x >= list[list.length - 1][0]) return list[list.length - 1][1]
  const i = Math.max(
    1,
    list.findIndex((s) => s[0] >= x),
  )
  const [a, b] = list[i - 1],
    [c, d] = list[i]
  return T.MathUtils.lerp(b, d, (x - a) / (c - a))
}
function buildHull(p: Parts, slot: number) {
  const hull: number[] = [],
    deck: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  // Vary flare along the length and round the top of the belt into the gunwale.
  function point(x: number, s: number, j: number): Pt {
    const y = [-0.86, -0.03, 0.61, sheer(x) - 0.08, sheer(x)][j]
    const rake = (1.5 - y) * Math.pow(Math.max(0, x / 16), 5)
    const beam = width(x) * [0.73, 0.92, 0.978, 1, 0.98][j]
    return [x - 0.36 * rake, y, s * beam]
  }
  for (const s of sides) {
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1][0],
        b = stations[i][0]
      const count = Math.ceil((b - a) / 0.58)
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        quad(
          deck,
          point(x, s, 4),
          point(X, s, 4),
          [X, sheer(X), 0],
          [x, sheer(x), 0],
        )
        const rail = (u: number, h: number): Pt => [
          u,
          sheer(u) + h,
          width(u) * s * 0.968,
        ]
        p.rod(blue, rail(x, -0.07), rail(x, 0.169), 0.012)
        for (const h of [0.01, 0.154])
          p.rod(
            h > 0.1 ? steel : blue,
            rail(x, h),
            rail(X, h),
            h > 0.1 ? 0.011 : 0.032,
          )
      }
    }
    for (const x of [-14, -12, -9.6, -7.75, -4.1, 1.2, 5.4, 7.8, 10.4, 12.7]) {
      const z = s * (width(x) - 0.18)
      p.box(blue, x, sheer(x) + 0.035, z, 0.33, 0.07, 0.18)
      for (const dx of [-0.085, 0.085])
        p.tube(dark, x + dx, sheer(x) + 0.12, z, 0.046, 0.13)
    }
    const az = width(14) * s
    p.rod(dark, [13.8, 1.13, az], [14.32, 0.75, az - 0.11 * s], 0.044)
    p.rod(
      blue,
      [13.99, 0.69, az + 0.023 * s],
      [14.52, 0.86, az - 0.16 * s],
      0.055,
    )
    p.rod(dark, [11.7, 1.33, s * 0.47], [14, 1.42, s * 0.34], 0.048)
    p.tube(dark, 11.7, 1.36, s * 0.47, 0.18, 0.18)
    p.tube(steel, 11.7, 1.45, s * 0.47, 0.19, 0.042)
  }
  for (const x of [-16, 16])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, slot ? 0xa7d1da : 0xffffff)
  p.surface(deck, 2, 0xffffff)
}

function radar(p: Parts, x: number, foot: number, h: number) {
  const { box, rod, tube } = p
  const y = h + 0.34
  tube(blue, x, foot + 0.165, 0, 0.39, 0.39)
  tube(dark, x, (foot + h) / 2, 0, 0.085, h - foot, 0, 0.046)
  tube(steel, x, h - 0.14, 0, 0.28, 0.08)
  for (const s of sides) {
    rod(blue, [x - 0.29, foot + 0.19, s * 0.26], [x, h - 0.14, 0], 0.045)
    rod(blue, [x, foot + 0.28, 0], [x, h - 0.48, s * 0.77], 0.016)
    rod(
      blue,
      [x - 0.19, foot + 0.71, s * 0.19],
      [x + 0.023, foot + 0.71, 0],
      0.022,
    )
    rod(blue, [x, h - 0.48, s * 0.77], [x, h - 0.015, 0], 0.012)
  }
  box(steel, x, h - 0.48, 0, 0.07, 0.052, 1.71)
  tube(dark, x, h + 0.035, 0, 0.075, 0.32)
  // Lattice antenna and its bearings share the mast's center line.
  for (const z of [-0.5, 0.5]) box(blue, x, y, z, 0.073, 0.47, 0.032)
  for (const dy of [-0.22, 0.22]) box(steel, x, y + dy, 0, 0.076, 0.038, 1.04)
  for (let i = -4; i <= 4; i++) box(dark, x, y, i * 0.1, 0.028, 0.42, 0.023)
  for (const dy of [-0.11, 0, 0.11]) box(dark, x, y + dy, 0, 0.032, 0.023, 1)
  for (const s of sides)
    rod(steel, [x, y, 0], [x, y + s * 0.22, s * 0.48], 0.018)
}
export function aircraft() {
  const { tube, box, build } = pieces(navalFinish('iowa'))
  tube(0x416481, 0, 0, 0, 0.12, 1.45, -1.57, 0.19)
  box(0x8aabbc, 0, 0, 0, 0.36, 0.07, 2)
  box(0x527ba1, -0.58, 0.04, 0, 0.23, 0.06, 0.78)
  box(0x527ba1, -0.61, 0.16, 0, 0.22, 0.3, 0.05)
  box(glass, 0.12, 0.14, 0, 0.4, 0.14, 0.13)
  box(dark, 0.76, 0, 0, 0.035, 0.75, 0.05)
  tube(0x96aeb9, 0, -0.27, 0, 0.09, 1.02, 1.57)
  for (const z of [-0.78, 0.78]) {
    box(steel, 0.02, -0.14, z, 0.04, 0.26, 0.04)
    tube(steel, 0, -0.26, z, 0.06, 0.46, 1.57)
  }
  return build()
}

function superstructure(p: Parts) {
  const { tube, box, slab, rod } = p
  slab(blue, -1, 1.5, 0, 13.7, 0.56, 2.27, 0.5)
  slab(steel, -0.63, 1.94, 0, 11.8, 0.37, 1.82, 0.47)
  slab(blue, -0.63, 2.14, 0, 11.95, 0.052, 2.05, 0.47)
  // Recessed companionways, watertight hatches and vent banks.
  for (const s of sides) {
    for (let i = 0; i < 17; i++) {
      const x = i * 0.68 - 5.98
      if (i % 3 === 1) {
        box(blue, x, 1.94, s * 0.93, 0.37, 0.27, 0.065)
        for (let j = 0; j < 4; j++)
          box(dark, x, 1.86 + j * 0.05, s * 0.966, 0.33, 0.024, 0.03)
      } else {
        box(dark, x, 1.95, s * 0.929, 0.14, 0.31, 0.03)
        box(steel, x, 1.946, s * 0.951, 0.12, 0.29, 0.02)
        box(dark, x, 1.99, s * 0.967, 0.048, 0.05, 0.015)
      }
    }
    for (let x = -5.6; x <= 5; x += 0.59)
      rod(steel, [x, 2.15, s * 0.97], [x, 2.28, s * 0.97], 0.012)
    rod(steel, [-5.6, 2.28, s * 0.97], [5, 2.28, s * 0.97], 0.012)
  }
  // Tapered bridge levels with wrap-around glazing and overhanging platforms.
  for (const [x, y, l, w, h] of [
    [2.15, 2.58, 3.31, 1.68, 0.85],
    [2.1, 3.27, 2.07, 1.46, 0.56],
    [2.04, 3.86, 1.44, 1.24, 0.58],
    [-5.05, 2.55, 1.35, 1.44, 0.83],
  ]) {
    slab(steel, x, y, 0, l, h, w, 0.29)
    const top = y + h * 0.5
    slab(blue, x, top, 0, l + 0.22, 0.06, w + 0.28, 0.32)
    slab(glass, x, top - 0.139, 0, l + 0.025, 0.105, w + 0.022, 0.29)
    for (const s of sides) {
      for (let j = 0.33; j < l - 0.29; j += 0.185)
        box(
          steel,
          x + j - l / 2,
          top - 0.14,
          s * (w / 2 + 0.029),
          0.028,
          0.145,
          0.035,
        )
      for (let j = 0.35; j < w - 0.25; j += 0.178)
        box(
          steel,
          x + s * (l / 2 + 0.025),
          top - 0.14,
          j - w / 2,
          0.03,
          0.15,
          0.035,
        )
      rod(
        steel,
        [x - l * 0.5 + 0.28, top + 0.16, s * (w * 0.5 + 0.09)],
        [x + l * 0.5 - 0.28, top + 0.16, s * (w * 0.5 + 0.09)],
        0.015,
      )
      for (let j = 0.28; j < l - 0.26; j += 0.4)
        rod(
          blue,
          [x + j - l / 2, top, s * (w * 0.5 + 0.09)],
          [x + j - l / 2, top + 0.16, s * (w * 0.5 + 0.09)],
          0.014,
        )
    }
  }
  for (const [x, y] of [
    [3.46, 3.11],
    [-5.9, 2.46],
    [4.3, 2.25],
    [-2.31, 2.48],
  ]) {
    tube(blue, x, (y + 2) / 2, 0, 0.274, y - 1.9)
    slab(steel, x, y + 0.25, 0, 0.52, 0.36, 0.61)
    box(dark, x, y + 0.495, 0, 0.08, 0.16, 0.57)
    tube(white, x, y + 0.535, 0, 0.044, 0.63, Math.PI / 2)
  }
  for (const x of [0.18, -3.36]) {
    slab(blue, x, 2.31, 0, 1.7, 0.41, 1.5, 0.32)
    for (const [height, size, depth, col] of [
      [2.97, 1, 0.99, steel],
      [3.5, 1.05, 0.075, dark],
      [3.72, 1, 0.4, blue],
      [3.975, 1.04, 0.135, dark],
      [4.044, 0.88, 0.018, 0x0c1217],
    ]) {
      const stack = new T.CylinderGeometry(0.46 * size, 0.46 * size, depth, 28)
      stack.scale(1.45, 1, 1)
      p.add(stack, col, x, height, 0)
    }
    for (const s of sides) {
      for (let k = 0; k < 2; k++)
        tube(blue, x - 0.34 + k * 0.21, 3.13, s * 0.45, 0.044, 1.28)
      for (let j = 0; j < 11; j++)
        box(white, x - 0.235, 2.59 + 0.104 * j, s * 0.487, 0.26, 0.018, 0.022)
      rod(dark, [x + 0.5, 2.36, s * 0.34], [x + 0.5, 3.82, s * 0.34], 0.053)
    }
    for (let i = -2; i <= 2; i++)
      box(blue, x + i * 0.18, 4.07, 0, 0.029, 0.045, 0.72)
    for (let i = 0; i < 3; i++) {
      const band = new T.CylinderGeometry(0.475, 0.475, 0.028, 28)
      band.scale(1.45, 1, 1)
      p.add(band, blue, x, 2.68 + i * 0.287, 0)
    }
  }
  radar(p, 1.85, 4.16, 5.94)
  radar(p, -4.95, 3, 4.94)
  for (const s of sides) {
    for (const [x, y, z] of [
      [-6.36, 1.23, 1.34],
      [-4.66, 1.8, 1.2],
      [-1.95, 1.23, 1.42],
      [1.28, 1.8, 1.19],
      [3.84, 1.23, 1.43],
    ]) {
      tube(blue, x, (y + 1.22) / 2 + 0.1, s * z, 0.43, 0.24 + y - 1.22)
      tube(dark, x, y + 0.27, s * z, 0.37, 0.08)
      slab(steel, x, y + 0.51, s * z, 0.76, 0.41, 0.69, 0.13)
      box(blue, x, y + 0.65, s * (z + 0.345), 0.62, 0.18, 0.045)
      for (const dx of [-0.125, 0.125]) {
        box(dark, x + dx, y + 0.59, s * (z + 0.33), 0.094, 0.2, 0.11)
        rod(
          dark,
          [x + dx, y + 0.59, s * (z + 0.32)],
          [x + dx, y + 0.83, s * (z + 1.29)],
          0.037,
        )
      }
    }
    for (const x of [
      -13, -11.9, -8.18, -5.63, -3.26, -0.42, 2.66, 5.34, 10.59,
    ]) {
      const z = s * (width(x) - 0.403)
      tube(blue, x, 1.375, z, 0.315, 0.31)
      tube(dark, x, 1.54, z, 0.282, 0.04)
      box(steel, x, 1.64, z, 0.38, 0.22, 0.32)
      for (let k = 0; k < 4; k++)
        box(
          dark,
          x + k * 0.089 - 0.134,
          1.8,
          z + s * 0.27,
          0.032,
          0.042,
          0.82,
          -s * 0.55,
        )
    }
  }
}

function gunhouse(mat: T.MeshStandardMaterial) {
  const p = pieces(mat)
  const { tube, box, slab, rod } = p
  tube(blue, 0, 0.145, 0, 0.92, 0.315)
  tube(dark, 0, 0.304, 0, 0.94, 0.079)
  tube(steel, 0, 0.366, 0, 0.918, 0.061)
  // Sloping front plate and chamfered sides.
  const verts: number[] = []
  const profile = [
    [-1.09, 0.65],
    [-0.84, 0.91],
    [0.69, 0.91],
    [1.06, 0.745],
    [1.06, -0.745],
    [0.69, -0.91],
    [-0.84, -0.91],
    [-1.09, -0.65],
  ]
  const top = (i: number): Pt => [
    profile[i][0] * 0.9 - 0.105,
    0.993,
    profile[i][1] * 0.955,
  ]
  const base = (i: number): Pt => [profile[i][0], 0.366, profile[i][1]]
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    verts.push(
      ...base(i),
      ...base(j),
      ...top(i),
      ...top(i),
      ...base(j),
      ...top(j),
    )
    verts.push(...top(i), ...top(j), 0, 0.993, 0)
  }
  p.surface(verts, 0, steel)
  slab(blue, -0.15, 1.01, 0, 1.72, 0.024, 1.701, 0.21)
  for (const s of sides) {
    slab(blue, -0.47, 0.78, s * 0.941, 0.54, 0.278, 0.225, 0.045)
    box(glass, -0.46, 0.81, s * 1.069, 0.34, 0.095, 0.025)
    tube(steel, -0.48, 1.057, s * 0.53, 0.18, 0.064)
    tube(blue, -0.48, 1.1, s * 0.53, 0.15, 0.04)
    for (let j = 0; j < 5; j++)
      box(blue, -0.73 + j * 0.33, 0.92, s * 0.883, 0.049, 0.046, 0.059)
    rod(white, [-0.725, 0.925, s * 0.913], [0.601, 0.925, s * 0.913], 0.014)
    for (let j = 0; j < 5; j++)
      box(dark, -1.07, 0.435 + j * 0.108, s * 0.43, 0.054, 0.028, 0.207)
    box(dark, -1.087, 0.652, s * 0.117, 0.025, 0.38, 0.172)
    box(blue, -1.099, 0.652, s * 0.117, 0.024, 0.353, 0.147)
    box(white, -1.115, 0.645, s * 0.16, 0.02, 0.022, 0.063)
    for (let i = 0; i < 6; i++)
      box(steel, -0.65 + i * 0.226, 0.5, s * 0.909, 0.042, 0.053, 0.042)
    for (let i = 0; i < 3; i++)
      box(steel, -0.54 + i * 0.226, 1.049, s * 0.75, 0.13, 0.036, 0.073)
    rod(steel, [-0.74, 1.047, s * 0.37], [0.55, 1.047, s * 0.37], 0.013)
    for (const dx of [-0.58, -0.18, 0.22, 0.51])
      box(dark, dx, 1.046, s * 0.37, 0.034, 0.053, 0.046)
  }
  for (const z of [-0.513, 0, 0.513]) {
    box(dark, 0.939, 0.67, z, 0.21, 0.52, 0.356)
  }
  const bagParts = pieces(mat)
  const barrelZ = [-0.513, 0, 0.513]
  const barrelObjs: T.Object3D[] = []
  for (const z of barrelZ) {
    bagParts.tube(dark, 1.097 - 0.94, 0, z, 0.205, 0.39, -Math.PI / 2, 0.16)
    const bParts = pieces(mat)
    for (const [x, l, r, tip, c] of [
      [1.59, 0.68, 0.14, 0.122, blue],
      [1.94, 0.052, 0.136, 0.136, dark],
      [2.81, 1.74, 0.111, 0.081, blue],
      [3.678, 0.05, 0.09, 0.09, steel],
      [3.705, 0.011, 0.065, 0.065, 0x11181c],
    ]) {
      bParts.tube(c, x - 0.94, 0, z, r, l, -Math.PI / 2, tip)
    }
    const barrelGroup = new T.Group()
    barrelGroup.add(bParts.build())
    barrelObjs.push(barrelGroup)
  }
  const group = new T.Group()
  group.add(p.build())
  const guns = new T.Group()
  guns.position.set(0.94, 0.67, 0)
  guns.rotation.z = 0.115
  guns.add(bagParts.build())
  for (const bObj of barrelObjs) guns.add(bObj)
  group.add(guns)
  return { group, guns, barrelObjs }
}

export function battleship(slot = 0): ShipModel {
  const mat = navalFinish('iowa')
  const root = new T.Group(),
    p = pieces(mat)
  buildHull(p, slot)
  superstructure(p)
  for (const s of sides) {
    // V-shaped bow breakwater ahead of Turret 1.
    const bx = 11.4,
      bz = 1.08 * s
    p.rod(blue, [bx + 0.72, sheer(bx + 0.72) + 0.11, 0], [bx - 0.45, sheer(bx - 0.45) + 0.1, bz], 0.068)
    p.rod(dark, [bx + 0.72, sheer(bx + 0.72) + 0.19, 0], [bx - 0.45, sheer(bx - 0.45) + 0.17, bz], 0.025)
    // Wing spotting scopes on the bridge wings.
    p.tube(dark, 2.18, 3.68, s * 0.96, 0.068, 0.16)
    p.tube(white, 2.24, 3.77, s * 0.96, 0.036, 0.12, Math.PI / 2)
    // Stowed midship motor launches on davit cradles.
    for (const mx of [-2.45, -3.95]) {
      const mz = s * 1.12
      p.box(dark, mx - 0.34, 2.18, mz, 0.06, 0.16, 0.34)
      p.box(dark, mx + 0.34, 2.18, mz, 0.06, 0.16, 0.34)
      p.slab(steel, mx, 2.31, mz, 0.96, 0.16, 0.32, 0.11)
      p.slab(white, mx, 2.41, mz, 0.56, 0.09, 0.22, 0.05)
    }
    for (const x of [-15, -13.62]) {
      p.tube(blue, x, 1.375, s * 0.59, 0.143, 0.31)
    }
    p.box(blue, -14.34, 1.54, s * 0.59, 2.99, 0.136, 0.159)
    for (let i = 0; i < 7; i++)
      p.box(steel, -15.67 + i * 0.424, 1.603, s * 0.59, 0.049, 0.044, 0.218)
  }
  p.tube(blue, -14, 1.64, 0.59, 0.157, 0.096)
  // Stern handling crane between the two catapults.
  p.tube(blue, -15.32, 1.66, 0, 0.105, 0.91)
  p.rod(steel, [-15.32, 2.08, 0], [-15.32, 3.14, 0], 0.044)
  p.rod(blue, [-15.32, 1.91, 0], [-12.97, 2.51, 0], 0.045)
  p.rod(dark, [-15.32, 3.14, 0], [-12.97, 2.51, 0], 0.014)
  p.rod(steel, [-15.32, 2.14, 0], [-12.97, 2.51, 0], 0.025)
  for (let j = 0; j < 8; j++) {
    const a = j / 8,
      b = (j + 1) / 8
    p.rod(
      blue,
      [-15.32 + a * 2.35, 2.14 + 0.37 * a, 0],
      [-15.32 + b * 2.35, 1.91 + 0.6 * b, 0],
      0.014,
    )
  }
  p.tube(dark, -12.99, 2.38, 0, 0.017, 0.28)
  p.tube(blue, -12.99, 2.24, 0, 0.056, 0.077)
  p.tube(blue, -15.94, 1.937, 0, 0.029, 1.474)
  p.box(slot ? 0x36c9ce : 0x1560ae, -16.25, 2.46, 0, 0.627, 0.371, 0.021)
  p.box(white, -16.25, 2.46, 0, 0.63, 0.063, 0.024)
  p.tube(blue, 6.36, 1.562, 0, 0.928, 0.687)
  root.add(p.build())
  const specs: [number, number, boolean][] = [
    [8.92, 1.22, true],
    [6.36, 1.9, true],
    [-9.95, 1.22, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const { group, guns, barrelObjs } = gunhouse(mat)
    group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    group.rotation.y = restYaw
    root.add(group)
    return {
      obj: group,
      guns,
      barrelObjs,
      restYaw,
      arcLimit: 1.92,
      muzzle: [2.77, 0, 0],
      barrels: [-0.513, 0, 0.513],
      fore,
    }
  })
  return { root, turrets, scoutPos: [-14, 2.045, 0.59] }
}

// ---------------------------------------------------------------------------
// USS Washington (BB-56 · 1941 North Carolina-class battleship)
// True scale: 222.1m -> 26.28u (x in [-13.14, +13.14]), maxHalfBeam 1.98u
// ---------------------------------------------------------------------------
function buildWashingtonHull(p: Parts) {
  const prof = HULL_PROFILES.washington
  const st = prof.stations
  const L = prof.halfLength
  const hull: number[] = [],
    deck: number[] = [],
    waterway: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = washSheer(x)
    const y = [prof.bottomY, -0.03, sy * 0.52, sy - 0.07, sy][j]
    const rake =
      (prof.rakeTop - y) * Math.pow(Math.max(0, x / L), prof.rakePow)
    // Flared bow: the sides pull in toward the waterline while the deck edge stays wide.
    const flare =
      1 - [0, 0.12, 0.07, 0, 0][j] * smoothstep01(6.5, 11.5, x)
    const beam =
      width(x, st) * [prof.bottomBeamMult, 0.95, 0.987, 1, 0.985][j] * flare
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  // Teak stops short of the edge; a painted steel waterway finishes the gunwale.
  const inner = (x: number, s: number): Pt => {
    const edge = point(x, s, 4)
    return [edge[0], edge[1], s * Math.max(0, Math.abs(edge[2]) - 0.085)]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.5))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        const e0 = inner(x, s),
          e1 = inner(X, s)
        quad(waterway, point(x, s, 4), point(X, s, 4), e1, e0)
        quad(deck, e0, e1, [e1[0], e1[1], 0], [e0[0], e0[1], 0])
        const rail = (u: number, h: number): Pt => {
          const e = point(u, s, 4)
          return [e[0], e[1] + h, e[2] * 0.985]
        }
        p.rod(ncOcean, rail(x, -0.04), rail(x, 0.16), 0.011)
        p.rod(ncOcean, rail(x, 0.01), rail(X, 0.01), 0.026)
        for (const h of [0.085, 0.155])
          p.rod(ncHaze, rail(x, h), rail(X, h), 0.009)
      }
    }
    // Bollards along the weatherdeck edge.
    for (const x of [-12.1, -10.2, -8.6, -5.9, 2.7, 5.6, 8.1, 9.7, 11.2]) {
      const z = s * (width(x, st) - 0.2)
      const sy = washSheer(x)
      p.box(ncOcean, x, sy + 0.03, z, 0.3, 0.06, 0.16)
      for (const dx of [-0.08, 0.08])
        p.tube(ncDark, x + dx, sy + 0.11, z, 0.043, 0.12)
    }
    // Hawsepipe, stockless anchor, chain run and wildcat.
    const az = (width(11.5, st) - 0.01) * s
    p.rod(ncDark, [11.24, 1.2, az], [11.62, 0.86, az - 0.05 * s], 0.042)
    p.rod(
      ncOcean,
      [11.32, 0.82, az + 0.02 * s],
      [11.86, 0.95, az - 0.14 * s],
      0.05,
    )
    p.rod(
      ncDark,
      [9.75, washSheer(9.75) + 0.06, s * 0.36],
      [11.5, washSheer(11.5) + 0.05, s * 0.24],
      0.042,
    )
    p.tube(ncDark, 9.75, washSheer(9.75) + 0.09, s * 0.36, 0.16, 0.18)
    p.tube(ncHaze, 9.75, washSheer(9.75) + 0.19, s * 0.36, 0.17, 0.04)
    // Breakwater ahead of Turret 1.
    p.rod(
      ncOcean,
      [9.3, washSheer(9.3) + 0.1, 0],
      [8.45, washSheer(8.45) + 0.09, s * 1.02],
      0.062,
    )
    p.rod(
      ncDark,
      [9.3, washSheer(9.3) + 0.17, 0],
      [8.45, washSheer(8.45) + 0.16, s * 1.02],
      0.023,
    )
  }
  for (const x of [-L, L])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
  p.surface(waterway, 0, ncDeck)
}

// Enclosed twin 5"/38 mount. yaw 0 trains to the bow; +/-PI/2 trains outboard.
function washingtonTwin5Inch(
  p: Parts,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const at = (lx: number, ly: number, lz: number): Pt => [
    x + lx * c - lz * sn,
    y + ly,
    z + lx * sn + lz * c,
  ]
  const block = (
    color: number,
    lx: number,
    ly: number,
    lz: number,
    l: number,
    h: number,
    w: number,
  ) => {
    const [bx, by, bz] = at(lx, ly, lz)
    p.add(new T.BoxGeometry(l, h, w), color, bx, by, bz, 0, -yaw)
  }
  p.tube(ncOcean, x, y + 0.04, z, 0.31, 0.08)
  p.tube(ncDark, x, y + 0.1, z, 0.28, 0.05)
  // Boxy gunhouse with a sloped face plate.
  const shell = new T.Shape(
    (
      [
        [-0.34, 0],
        [0.33, 0],
        [0.33, 0.2],
        [0.17, 0.44],
        [-0.3, 0.44],
        [-0.34, 0.38],
      ] as [number, number][]
    ).map(([u, v]) => new T.Vector2(u, v)),
  )
  const house = new T.ExtrudeGeometry(shell, {
    depth: 0.54,
    bevelSegments: 1,
    bevelThickness: 0.012,
    bevelSize: 0.012,
  }).translate(0, 0, -0.27)
  p.add(house, ncHaze, x, y + 0.13, z, 0, -yaw)
  block(ncDeck, -0.07, 0.59, 0, 0.44, 0.018, 0.52)
  block(ncOcean, -0.16, 0.615, 0.14, 0.12, 0.05, 0.1)
  block(ncDark, -0.36, 0.34, 0, 0.02, 0.26, 0.2)
  for (const dz of [-0.12, 0.12]) {
    block(ncDark, 0.27, 0.4, dz, 0.12, 0.2, 0.09)
    p.rod(ncOcean, at(0.26, 0.41, dz), at(0.55, 0.47, dz), 0.042)
    p.rod(ncHaze, at(0.5, 0.46, dz), at(1.02, 0.57, dz), 0.029)
  }
}

// Quad 40mm mount in a round splinter tub, trained outboard.
function washingtonQuad40(p: Parts, x: number, y: number, z: number) {
  const s = Math.sign(z)
  const wall = new T.CylinderGeometry(0.31, 0.31, 0.26, 20, 1, true)
  p.add(wall, ncHaze, x, y + 0.13, z)
  p.tube(ncDeck, x, y + 0.03, z, 0.305, 0.05)
  p.add(
    new T.TorusGeometry(0.31, 0.014, 6, 20),
    ncOcean,
    x,
    y + 0.26,
    z,
    Math.PI / 2,
  )
  p.tube(ncDark, x, y + 0.14, z, 0.12, 0.2)
  p.box(ncOcean, x, y + 0.31, z, 0.34, 0.15, 0.2)
  for (const dx of [-0.125, -0.055, 0.055, 0.125]) {
    p.rod(
      ncDark,
      [x + dx, y + 0.34, z + s * 0.06],
      [x + dx, y + 0.56, z + s * 0.56],
      0.015,
    )
    p.rod(
      ncDark,
      [x + dx, y + 0.53, z + s * 0.49],
      [x + dx, y + 0.57, z + s * 0.58],
      0.022,
    )
  }
}

// Mk 37 secondary-battery director with its Mk 4 radar frame on the roof.
function washingtonMk37(p: Parts, x: number, foot: number, y: number, s: number) {
  p.tube(ncOcean, x, (foot + y) / 2, 0, 0.25, y - foot)
  p.tube(ncDark, x, y + 0.02, 0, 0.27, 0.05)
  p.slab(ncHaze, x, y + 0.2, 0, 0.5, 0.31, 0.5, 0.08)
  p.slab(ncDeck, x, y + 0.37, 0, 0.44, 0.025, 0.44, 0.08)
  p.box(glass, x + s * 0.262, y + 0.25, 0, 0.02, 0.07, 0.24)
  // Optical rangefinder arms reach out on both beams.
  p.add(
    new T.CylinderGeometry(0.05, 0.05, 0.82, 10),
    ncOcean,
    x,
    y + 0.24,
    0,
    Math.PI / 2,
  )
  for (const z of [-0.12, 0.12])
    p.rod(ncDark, [x, y + 0.36, z], [x, y + 0.56, z], 0.018)
  for (const dy of [0.5, 0.63])
    p.box(ncWhite, x + s * 0.03, y + dy, 0, 0.07, 0.09, 0.46)
  for (const dz of [-0.23, 0, 0.23])
    p.box(ncDark, x + s * 0.02, y + 0.565, dz, 0.05, 0.24, 0.02)
}

// Mk 38 main-battery director with its Mk 3 fire-control radar.
function washingtonMk38(p: Parts, x: number, y: number, s: number) {
  p.tube(ncDark, x, y + 0.05, 0, 0.27, 0.1)
  p.slab(ncHaze, x, y + 0.24, 0, 0.6, 0.28, 0.56, 0.07)
  p.slab(ncDeck, x, y + 0.395, 0, 0.54, 0.025, 0.5, 0.07)
  p.add(
    new T.CylinderGeometry(0.062, 0.062, 1.2, 12),
    ncOcean,
    x - s * 0.06,
    y + 0.25,
    0,
    Math.PI / 2,
  )
  for (const z of [-0.6, 0.6])
    p.box(ncDark, x - s * 0.06, y + 0.25, z, 0.13, 0.12, 0.05)
  p.box(ncDark, x, y + 0.44, 0, 0.1, 0.08, 0.2)
  p.box(ncWhite, x + s * 0.05, y + 0.53, 0, 0.09, 0.14, 0.62)
  for (let i = -3; i <= 3; i++)
    p.box(ncDark, x + s * 0.1, y + 0.53, i * 0.085, 0.014, 0.12, 0.014)
}

// SG surface-search set: a small curved reflector on a turning post.
function washingtonSG(p: Parts, x: number, y: number) {
  p.tube(ncDark, x, y + 0.09, 0, 0.045, 0.18)
  p.tube(ncOcean, x, y + 0.2, 0, 0.075, 0.07)
  const dish = new T.CylinderGeometry(0.27, 0.27, 0.17, 16, 1, true, Math.PI, Math.PI)
    .scale(0.55, 1, 1)
    .translate(0.1, 0, 0)
  p.add(dish, ncWhite, x, y + 0.34, 0)
  for (const dy of [-0.085, 0.085])
    p.rod(ncDark, [x + 0.1, y + 0.34 + dy, -0.27], [x + 0.1, y + 0.34 + dy, 0.27], 0.011)
  p.rod(ncDark, [x - 0.04, y + 0.34, 0], [x + 0.2, y + 0.34, 0], 0.014)
  p.box(ncDark, x + 0.2, y + 0.34, 0, 0.04, 0.06, 0.12)
}

// CXAM air-search "bedspring": open frame, wire grid and rows of dipoles.
function washingtonCXAM(p: Parts, x: number, y: number) {
  const { box, rod } = p
  const w = 1.24,
    h = 0.84
  for (const z of [-w / 2, 0, w / 2]) box(ncHaze, x, y, z, 0.06, h, 0.036)
  for (const dy of [-h / 2, 0, h / 2])
    box(ncHaze, x, y + dy, 0, 0.06, 0.036, w + 0.04)
  for (let i = -7; i <= 7; i++)
    if (i % 7) box(ncDark, x - 0.02, y, i * (w / 15), 0.018, h, 0.013)
  for (let j = -4; j <= 4; j++)
    if (j % 4) box(ncDark, x - 0.02, y + j * (h / 9), 0, 0.018, 0.013, w)
  for (let i = -3; i <= 3; i++)
    for (const dy of [-0.3, -0.12, 0.12, 0.3]) {
      const z = i * 0.165
      box(ncWhite, x + 0.07, y + dy, z, 0.1, 0.013, 0.013)
      box(ncWhite, x + 0.12, y + dy, z, 0.016, 0.016, 0.115)
    }
  for (const s of sides)
    for (const dy of [-0.3, 0.3])
      rod(ncOcean, [x - 0.2, y, 0], [x - 0.02, y + dy, s * 0.42], 0.018)
}

function washingtonSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  // Two-tier deckhouse: wide lower house, narrower upper house.
  slab(ncHaze, -1.25, 1.5, 0, 8.9, 0.56, 2.24, 0.42)
  slab(ncDeck, -1.25, 1.8, 0, 9.02, 0.045, 2.36, 0.42)
  slab(ncHaze, -1.0, 2.01, 0, 7.5, 0.4, 1.34, 0.28)
  slab(ncDeck, -1.0, 2.23, 0, 7.62, 0.045, 1.46, 0.28)

  const door = (x: number, y: number, z: number) => {
    const s = Math.sign(z)
    box(ncDark, x, y, z, 0.15, 0.3, 0.024)
    box(ncOcean, x, y, z + s * 0.016, 0.12, 0.27, 0.018)
    box(ncWhite, x + 0.035, y, z + s * 0.029, 0.02, 0.05, 0.014)
  }
  // Oval life float lashed flat against a bulkhead.
  const raft = (x: number, y: number, z: number) => {
    p.add(
      new T.TorusGeometry(0.13, 0.036, 6, 16).scale(1.45, 1, 1),
      ncWhite,
      x,
      y,
      z,
    )
    for (const dx of [-0.07, 0, 0.07])
      box(ncDark, x + dx, y, z, 0.012, 0.2, 0.012)
  }
  for (const s of sides) {
    for (const x of [2.55, 1.2, 0.0, -1.4, -2.6, -4.0, -4.75])
      door(x, 1.5, s * 1.142)
    for (const x of [0.62, -1.95, -4.4]) {
      box(ncOcean, x, 1.52, s * 1.145, 0.34, 0.24, 0.04)
      for (let j = 0; j < 4; j++)
        box(ncDark, x, 1.445 + j * 0.05, s * 1.168, 0.3, 0.02, 0.018)
    }
    for (const x of [1.3, -1.35, -2.85, -4.2]) door(x, 2.01, s * 0.692)
    for (const x of [-0.35, -2.3]) raft(x, 1.53, s * 1.175)
    for (const x of [-0.1, -1.15, -3.95]) raft(x, 2.02, s * 0.72)
    // Guard rails around both deckhouse roofs.
    for (const [a, b, y, z] of [
      [-5.35, 2.85, 1.82, 1.15],
      [-4.5, 2.5, 2.25, 0.7],
    ]) {
      const n = Math.round((b - a) / 0.42)
      for (let i = 0; i <= n; i++) {
        const x = a + ((b - a) * i) / n
        rod(ncHaze, [x, y, s * z], [x, y + 0.15, s * z], 0.009)
      }
      for (const h of [0.08, 0.15])
        rod(ncHaze, [a, y + h, s * z], [b, y + h, s * z], 0.009)
    }
  }

  // Armored conning tower and forward Mk 37 director stepped ahead of the bridge.
  tube(ncHaze, 2.86, 2.32, 0, 0.3, 1.02)
  tube(ncDark, 2.86, 2.72, 0, 0.306, 0.05)
  slab(ncDeck, 2.84, 2.85, 0, 0.58, 0.045, 0.72, 0.12)
  washingtonMk37(p, 2.86, 2.85, 3.06, 1)

  // Tall, square, block-on-block tower bridge.
  const tower: [number, number, number, number, number, boolean][] = [
    // x, y-center, length, height, width, glazed
    [1.86, 2.54, 1.36, 0.6, 1.4, false],
    [1.8, 3.12, 1.2, 0.56, 1.26, false],
    [1.8, 3.66, 1.12, 0.5, 1.18, true],
    [1.72, 4.26, 0.84, 0.72, 0.84, false],
    [1.72, 4.82, 0.92, 0.38, 0.94, true],
  ]
  for (const [x, y, l, h, w, glazed] of tower) {
    const top = y + h / 2
    slab(ncHaze, x, y, 0, l, h, w, 0.045)
    slab(ncDeck, x, top + 0.02, 0, l + 0.14, 0.045, w + 0.16, 0.05)
    // Square corner stiffeners reinforce the boxy look.
    for (const sx of sides)
      for (const sz of sides)
        box(
          ncOcean,
          x + sx * (l / 2 - 0.03),
          y,
          sz * (w / 2 + 0.012),
          0.045,
          h - 0.03,
          0.026,
        )
    if (!glazed) {
      // Portholes run through to both beams.
      for (const dx of [-0.2, 0.04, 0.28])
        p.add(
          new T.CylinderGeometry(0.036, 0.036, w + 0.05, 10),
          ncDark,
          x + dx,
          y + 0.08,
          0,
          Math.PI / 2,
        )
      continue
    }
    // Wrap-around windows set in individual steel frames.
    const wy = top - 0.15,
      wh = 0.13
    slab(glass, x, wy, 0, l + 0.02, wh, w + 0.02, 0.045)
    for (const dy of [-wh / 2 - 0.012, wh / 2 + 0.012])
      slab(ncOcean, x, wy + dy, 0, l + 0.045, 0.02, w + 0.045, 0.045)
    const nl = Math.round(l / 0.15),
      nw = Math.round(w / 0.15)
    for (const s of sides) {
      for (let i = 0; i <= nl; i++)
        box(
          ncHaze,
          x - l / 2 + (l * i) / nl,
          wy,
          s * (w / 2 + 0.02),
          0.026,
          wh + 0.03,
          0.03,
        )
      for (let i = 0; i <= nw; i++)
        box(
          ncHaze,
          x + s * (l / 2 + 0.02),
          wy,
          -w / 2 + (w * i) / nw,
          0.03,
          wh + 0.03,
          0.026,
        )
    }
  }
  // Open lookout wings on the navigating-bridge level.
  for (const s of sides) {
    box(ncDeck, 1.98, 3.43, s * 0.84, 0.6, 0.045, 0.56)
    box(ncHaze, 1.98, 3.53, s * 1.105, 0.6, 0.17, 0.025)
    for (const dx of [-0.3, 0.3])
      box(ncHaze, 1.98 + dx, 3.53, s * 0.85, 0.025, 0.17, 0.52)
    rod(ncOcean, [1.98, 3.41, s * 1.06], [1.98, 3.02, s * 0.64], 0.026)
    tube(ncDark, 2.08, 3.58, s * 0.95, 0.03, 0.26)
    p.add(
      new T.CylinderGeometry(0.032, 0.032, 0.24, 8),
      ncWhite,
      2.12,
      3.73,
      s * 0.95,
      0,
      0,
      Math.PI / 2,
    )
    // Signal lamps on the upper platform.
    tube(ncDark, 1.42, 4.06, s * 0.52, 0.022, 0.24)
    p.add(
      new T.CylinderGeometry(0.075, 0.075, 0.1, 14),
      ncWhite,
      1.42,
      4.22,
      s * 0.54,
      Math.PI / 2,
    )
    raft(1.72, 2.52, s * 0.745)
  }
  washingtonMk38(p, 1.72, 5.05, 1)
  // SG radar bracketed to the forward face of the tower, as fitted in 1942.
  box(ncDeck, 2.36, 4.52, 0, 0.46, 0.04, 0.4)
  for (const s of sides)
    rod(ncOcean, [2.14, 4.16, s * 0.14], [2.54, 4.5, s * 0.14], 0.02)
  washingtonSG(p, 2.42, 4.54)

  // Foremast stands between the tower and the first funnel, carrying CXAM.
  const mast = (x: number, foot: number, top: number, yard: number, w: number) => {
    tube(ncOcean, x, (foot + top) / 2, 0, 0.066, top - foot, 0, 0.04)
    for (const s of sides) {
      rod(ncOcean, [x - 0.2, foot, s * 0.24], [x, foot + (top - foot) * 0.72, 0], 0.028)
      rod(ncDark, [x, yard, s * w], [x, top - 0.06, 0], 0.008)
      for (const dz of [0.45, 0.75, 1])
        rod(ncDark, [x, yard, s * w * dz], [x - 0.05, foot + 0.12, s * 0.5 * dz], 0.005)
    }
    box(ncHaze, x, yard, 0, 0.045, 0.045, w * 2)
    box(ncHaze, x, yard - 0.42, 0, 0.036, 0.036, w * 1.2)
  }
  mast(0.98, 2.25, 5.72, 5.34, 0.86)
  slab(ncDeck, 0.98, 5.74, 0, 0.34, 0.035, 0.34, 0.06)
  tube(ncDark, 0.98, 5.86, 0, 0.055, 0.24)
  washingtonCXAM(p, 1.16, 6.2)
  rod(ncDark, [0.98, 5.9, 0], [0.98, 6.94, 0], 0.014)

  // Two slim, nearly upright funnels standing close together.
  for (const fx of [0.2, -1.55]) {
    slab(ncOcean, fx, 2.42, 0, 1.12, 0.36, 0.86, 0.2)
    const stackX = (y: number) => fx - (y - 2.4) * 0.05
    for (const [y, r, depth, col] of [
      [3.22, 1, 1.36, ncHaze],
      [3.94, 1.05, 0.07, ncOcean],
      [4.1, 1, 0.28, ncHaze],
      [4.3, 1.05, 0.14, ncDark],
      [4.376, 0.88, 0.02, 0x0c1115],
    ]) {
      const stack = new T.CylinderGeometry(0.31 * r, 0.31 * r, depth, 28)
      stack.scale(1.42, 1, 1)
      p.add(stack, col, stackX(y), y, 0, 0, 0, 0.05)
    }
    for (const y of [2.78, 3.1, 3.42]) {
      const band = new T.CylinderGeometry(0.317, 0.317, 0.022, 28)
      band.scale(1.42, 1, 1)
      p.add(band, ncOcean, stackX(y), y, 0, 0, 0, 0.05)
    }
    for (const s of sides) {
      rod(
        ncOcean,
        [stackX(2.6) + 0.3, 2.6, s * 0.24],
        [stackX(4.16) + 0.3, 4.16, s * 0.24],
        0.03,
      )
      for (let j = 0; j < 11; j++)
        box(ncWhite, stackX(2.7 + j * 0.13) - 0.14, 2.7 + j * 0.13, s * 0.312, 0.16, 0.014, 0.02)
    }
    for (let i = -2; i <= 2; i++)
      box(ncOcean, stackX(4.4) + i * 0.14, 4.395, 0, 0.022, 0.03, 0.5)
  }

  // Mainmast behind the second funnel with a second search set.
  mast(-2.58, 2.25, 4.98, 4.62, 0.72)
  slab(ncDeck, -2.58, 5.0, 0, 0.3, 0.035, 0.3, 0.06)
  washingtonSG(p, -2.58, 5.02)

  // Aft control tower: square again, with the after Mk 38 and Mk 37 directors.
  for (const [x, y, l, h, w] of [
    [-3.6, 2.54, 1.2, 0.6, 1.14],
    [-3.6, 3.06, 0.86, 0.46, 0.84],
  ]) {
    slab(ncHaze, x, y, 0, l, h, w, 0.045)
    slab(ncDeck, x, y + h / 2 + 0.02, 0, l + 0.12, 0.045, w + 0.14, 0.05)
    for (const s of sides) door(x + 0.18, y - 0.06, s * (w / 2 + 0.02))
  }
  washingtonMk38(p, -3.6, 3.31, -1)
  washingtonMk37(p, -4.86, 1.82, 2.42, -1)

  for (const s of sides) {
    // Ten twin 5-inch mounts: three per side on the main deck, two per side one level up.
    for (const [x, lead] of [
      [1.95, 0.24],
      [-0.7, 0],
      [-3.35, -0.24],
    ])
      washingtonTwin5Inch(p, x, 1.23, s * 1.52, s * (Math.PI / 2 - lead))
    for (const [x, lead] of [
      [0.62, 0.12],
      [-2.02, -0.12],
    ]) {
      tube(ncHaze, x, 1.53, s * 1.06, 0.34, 0.64)
      tube(ncDeck, x, 1.84, s * 1.06, 0.4, 0.05)
      washingtonTwin5Inch(p, x, 1.86, s * 1.06, s * (Math.PI / 2 - lead))
    }
    // Quad 40mm tubs on the main deck and deckhouse roof.
    washingtonQuad40(p, 3.5, 1.23, s * 1.5)
    washingtonQuad40(p, 2.6, 1.83, s * 0.82)
    washingtonQuad40(p, -4.85, 1.23, s * 1.5)
    washingtonQuad40(p, -4.72, 1.83, s * 0.78)
    // Single 20mm guns with shields along the open decks.
    for (const x of [10.1, 9.55, -8.95, -9.5]) {
      const y = washSheer(x),
        z = s * (width(x, HULL_PROFILES.washington.stations) - 0.34)
      tube(ncOcean, x, y + 0.11, z, 0.035, 0.22)
      box(ncHaze, x, y + 0.25, z + s * 0.04, 0.2, 0.16, 0.018)
      rod(ncDark, [x, y + 0.25, z], [x, y + 0.36, z + s * 0.32], 0.012)
    }
    // Ship's boats on cradles, served by a lattice boat crane.
    for (const x of [-0.7, -3.3]) {
      const z = s * 0.95
      for (const dx of [-0.24, 0.24]) box(ncDark, x + dx, 1.87, z, 0.05, 0.1, 0.24)
      slab(ncHaze, x, 1.98, z, 0.86, 0.13, 0.27, 0.12)
      slab(ncWhite, x, 2.06, z, 0.74, 0.03, 0.2, 0.09)
      box(ncOcean, x - 0.12, 2.12, z, 0.26, 0.1, 0.16)
    }
    const foot: Pt = [-1.42, 1.83, s * 0.98],
      tip: Pt = [-0.42, 2.92, s * 1.3]
    tube(ncOcean, foot[0], 2.18, foot[2], 0.055, 0.72)
    const head: Pt = [foot[0], 2.54, foot[2]],
      heel: Pt = [foot[0], 2.06, foot[2]]
    rod(ncHaze, heel, tip, 0.022)
    rod(ncHaze, head, tip, 0.016)
    const mix = (a: Pt, b: Pt, t: number): Pt => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]
    for (let j = 0; j < 5; j++)
      rod(ncOcean, mix(heel, tip, j / 5), mix(head, tip, (j + 0.5) / 5), 0.01)
    rod(ncDark, tip, [tip[0], 2.62, tip[2]], 0.007)
  }
}

function washingtonGunhouse(mat: T.MeshStandardMaterial) {
  const p = pieces(mat)
  const { tube, box, slab, rod } = p
  tube(ncOcean, 0, 0.14, 0, 0.9, 0.31)
  tube(ncDark, 0, 0.3, 0, 0.92, 0.07)
  tube(ncHaze, 0, 0.355, 0, 0.9, 0.055)
  // Broad three-gun house: long flat sides, steep face, square overhanging rear.
  const profile: [number, number][] = [
    [-1.12, 0.78],
    [-1.0, 0.9],
    [0.62, 0.9],
    [1.05, 0.76],
    [1.05, -0.76],
    [0.62, -0.9],
    [-1.0, -0.9],
    [-1.12, -0.78],
  ]
  const top = (i: number): Pt => [
    profile[i][0] * 0.88 - 0.12,
    0.98,
    profile[i][1] * 0.95,
  ]
  const base = (i: number): Pt => [profile[i][0], 0.36, profile[i][1]]
  const verts: number[] = []
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    verts.push(
      ...base(i),
      ...base(j),
      ...top(i),
      ...top(i),
      ...base(j),
      ...top(j),
    )
    verts.push(...top(i), ...top(j), -0.12, 0.98, 0)
  }
  p.surface(verts, 0, ncHaze)
  slab(ncDeck, -0.18, 1.0, 0, 1.74, 0.024, 1.62, 0.12)
  for (const s of sides) {
    // Rangefinder ear, sight ports, roof hatch and ventilators.
    slab(ncHaze, -0.72, 0.76, s * 0.93, 0.42, 0.25, 0.22, 0.04)
    box(glass, -0.72, 0.79, s * 1.056, 0.26, 0.085, 0.02)
    box(ncOcean, 0.12, 0.72, s * 0.9, 0.24, 0.13, 0.05)
    box(glass, 0.14, 0.73, s * 0.93, 0.14, 0.05, 0.016)
    tube(ncOcean, -0.42, 1.035, s * 0.48, 0.13, 0.05)
    for (const dx of [-0.8, -0.1, 0.2])
      box(ncHaze, dx, 1.035, s * 0.7, 0.13, 0.045, 0.09)
    // Side ladder rungs, grab rail and rear hatch.
    for (const dy of [0.45, 0.55, 0.65, 0.75, 0.85])
      box(ncDark, -0.36, dy, s * 0.91, 0.15, 0.018, 0.03)
    rod(ncWhite, [-0.42, 0.935, s * 0.885], [0.5, 0.935, s * 0.885], 0.012)
    box(ncDark, -1.115, 0.65, s * 0.32, 0.03, 0.36, 0.18)
    box(ncOcean, -1.13, 0.65, s * 0.32, 0.022, 0.32, 0.14)
    rod(ncOcean, [-0.86, 1.045, s * 0.28], [0.5, 1.045, s * 0.28], 0.012)
  }
  const barrelZ = [-0.5, 0, 0.5]
  for (const z of barrelZ) box(ncDark, 0.93, 0.66, z, 0.2, 0.48, 0.34)

  // Bags stay on `guns`; each barrel slides back through its own bag along local -X.
  const bags = pieces(mat)
  const barrelObjs: T.Object3D[] = []
  for (const z of barrelZ) {
    bags.tube(ncDark, 0.16, 0, z, 0.2, 0.4, -Math.PI / 2, 0.158)
    const barrel = pieces(mat)
    for (const [x, l, r, tip, c] of [
      [0.55, 0.94, 0.138, 0.12, ncOcean],
      [1.03, 0.05, 0.132, 0.132, ncDark],
      [1.73, 1.4, 0.112, 0.084, ncHaze],
      [2.44, 0.05, 0.093, 0.093, ncOcean],
      [2.468, 0.012, 0.066, 0.066, 0x10161a],
    ])
      barrel.tube(c, x, 0, z, r, l, -Math.PI / 2, tip)
    const slide = new T.Group()
    slide.add(barrel.build())
    barrelObjs.push(slide)
  }
  const group = new T.Group()
  group.add(p.build())
  const guns = new T.Group()
  guns.position.set(0.94, 0.66, 0)
  guns.rotation.z = 0.115
  guns.add(bags.build(), ...barrelObjs)
  group.add(guns)
  return {
    group,
    guns,
    barrelObjs,
    muzzle: [2.475, 0, 0] as [number, number, number],
    barrels: barrelZ,
  }
}

export function washington(): ShipModel {
  const mat = navalFinish('washington')
  const root = new T.Group()
  // Constant height span: the hull sheet is painted in true height, so its bands stay level.
  const p = pieces(mat, 4.1, () => 1.62, 26.28, 0.38)
  buildWashingtonHull(p)
  washingtonSuperstructure(p)
  // Raised barbette for superfiring Turret 2.
  p.tube(ncOcean, 4.55, 1.57, 0, 0.9, 0.72)

  // Two stern catapults with the aircraft crane between them.
  const catY = washSheer(-11.6)
  for (const s of sides) {
    const z = s * 0.72
    p.tube(ncOcean, -11.6, catY + 0.12, z, 0.24, 0.24)
    p.tube(ncDark, -11.6, catY + 0.25, z, 0.26, 0.04)
    for (const dz of [-0.08, 0.08]) {
      p.box(ncHaze, -11.6, catY + 0.38, z + dz, 2.5, 0.035, 0.035)
      p.box(ncOcean, -11.6, catY + 0.28, z + dz, 2.3, 0.03, 0.03)
      for (let i = 0; i < 10; i++) {
        const x = -12.7 + i * 0.22
        p.rod(
          ncOcean,
          [x, catY + (i % 2 ? 0.28 : 0.38), z + dz],
          [x + 0.22, catY + (i % 2 ? 0.38 : 0.28), z + dz],
          0.012,
        )
      }
    }
    for (let i = 0; i < 9; i++)
      p.box(ncDark, -12.72 + i * 0.28, catY + 0.38, z, 0.035, 0.025, 0.2)
  }
  // Aircraft cradle on the starboard catapult.
  p.box(ncDark, -11.6, catY + 0.45, 0.72, 0.42, 0.1, 0.14)
  const craneX = -12.72,
    craneY = washSheer(craneX)
  const boomTip: Pt = [-11.05, 3.0, -0.98]
  p.tube(ncOcean, craneX, craneY + 0.4, 0, 0.1, 0.8)
  p.rod(ncHaze, [craneX, craneY + 0.7, 0], [craneX, craneY + 1.75, 0], 0.042)
  p.rod(ncHaze, [craneX, craneY + 0.55, 0], boomTip, 0.03)
  p.rod(ncHaze, [craneX, craneY + 0.85, 0], boomTip, 0.022)
  p.rod(ncDark, [craneX, craneY + 1.75, 0], boomTip, 0.01)
  for (let j = 0; j < 8; j++) {
    const at = (t: number, lift: number): Pt => [
      T.MathUtils.lerp(craneX, boomTip[0], t),
      T.MathUtils.lerp(craneY + lift, boomTip[1], t),
      boomTip[2] * t,
    ]
    p.rod(ncOcean, at(j / 8, 0.55), at((j + 0.5) / 8, 0.85), 0.011)
    p.rod(ncOcean, at((j + 0.5) / 8, 0.85), at((j + 1) / 8, 0.55), 0.011)
  }
  p.rod(ncDark, boomTip, [boomTip[0], 2.62, boomTip[2]], 0.008)
  p.tube(ncOcean, boomTip[0], 2.58, boomTip[2], 0.045, 0.07)

  // Plain blue-and-white naval ensign, no emblems.
  p.tube(ncOcean, -13.02, 1.96, 0, 0.024, 1.36)
  p.box(0x1f4f86, -13.31, 2.42, 0, 0.56, 0.33, 0.018)
  p.box(ncWhite, -13.31, 2.42, 0, 0.562, 0.07, 0.021)
  root.add(p.build())

  // 2 fore + 1 aft triple 16"/45 turrets, matching SHIP_STATS.washington.
  const specs: [number, number, boolean][] = [
    [6.95, 1.24, true],
    [4.55, 1.92, true],
    [-7.3, 1.22, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const { group, ...rig } = washingtonGunhouse(mat)
    group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    group.rotation.y = restYaw
    root.add(group)
    return { obj: group, ...rig, restYaw, arcLimit: 1.96, fore }
  })
  return { root, turrets, scoutPos: [-11.6, 2.08, 0.72] }
}

const bisStations = HULL_PROFILES.bismarck.stations

function bismarckGunhouse(mat: T.MeshStandardMaterial) {
  const p = pieces(mat, 4.6, bisSheer)
  const { tube, box, slab, rod } = p
  tube(bisMid, 0, 0.14, 0, 0.88, 0.31)
  tube(bisDark, 0, 0.3, 0, 0.9, 0.07)
  tube(bisHull, 0, 0.355, 0, 0.86, 0.055)
  const verts: number[] = []
  const profile: [number, number][] = [
    [-1.22, 0.62],
    [-0.92, 0.86],
    [0.62, 0.86],
    [1.05, 0.66],
    [1.05, -0.66],
    [0.62, -0.86],
    [-0.92, -0.86],
    [-1.22, -0.62],
  ]
  const top = (i: number): Pt => [
    profile[i][0] * 0.88 - 0.12,
    0.96,
    profile[i][1] * 0.92,
  ]
  const base = (i: number): Pt => [profile[i][0], 0.355, profile[i][1]]
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    verts.push(
      ...base(i),
      ...base(j),
      ...top(i),
      ...top(i),
      ...base(j),
      ...top(j),
    )
    verts.push(...top(i), ...top(j), -0.1, 0.96, 0)
  }
  p.surface(verts, 0, bisHull)
  // Dark charcoal turret roof cap with hatches, sight hoods and grab rails.
  slab(bisRoof, -0.17, 0.985, 0, 1.82, 0.036, 1.56, 0.19)
  for (const s of sides) {
    // Side optical rangefinder ear hood with dark glass visor & frame.
    slab(bisMid, -0.35, 0.76, s * 0.88, 0.44, 0.24, 0.22, 0.04)
    box(bisDark, -0.35, 0.78, s * 0.995, 0.3, 0.11, 0.025)
    box(glass, -0.33, 0.78, s * 1.008, 0.24, 0.078, 0.018)
    // Bracketed side grab rails.
    for (let j = 0; j < 5; j++)
      box(bisMid, -0.78 + j * 0.31, 0.91, s * 0.84, 0.045, 0.042, 0.055)
    rod(white, [-0.78, 0.915, s * 0.87], [0.46, 0.915, s * 0.87], 0.013)
    // Roof optical sight hood & 3 roof vent hatches per side.
    box(bisMid, -0.52, 1.035, s * 0.46, 0.28, 0.08, 0.2)
    box(glass, -0.37, 1.04, s * 0.46, 0.025, 0.05, 0.13)
    for (let i = 0; i < 3; i++) {
      tube(bisHull, -0.72 + i * 0.36, 1.02, s * 0.64, 0.085, 0.042)
      tube(bisMid, -0.72 + i * 0.36, 1.045, s * 0.64, 0.068, 0.018)
    }
    // Raised roof grab rails with 4 stanchions per side.
    rod(bisHull, [-0.82, 1.04, s * 0.31], [0.46, 1.04, s * 0.31], 0.012)
    for (const dx of [-0.72, -0.32, 0.08, 0.42])
      box(bisDark, dx, 1.025, s * 0.31, 0.032, 0.048, 0.04)
    // Lower side louver / access blocks.
    for (let i = 0; i < 5; i++)
      box(bisMid, -0.7 + i * 0.28, 0.49, s * 0.86, 0.046, 0.055, 0.042)
    // Rear bustle twin armored doors with handles.
    box(bisDark, -1.205, 0.635, s * 0.24, 0.03, 0.36, 0.175)
    box(bisMid, -1.218, 0.635, s * 0.24, 0.022, 0.33, 0.145)
    box(white, -1.233, 0.63, s * 0.28, 0.018, 0.022, 0.055)
    // 5-rung climbing ladders flanking the rear bustle.
    for (const dy of [0.44, 0.54, 0.64, 0.74, 0.84])
      box(bisDark, -1.16, dy, s * 0.47, 0.042, 0.022, 0.16)
  }
  // Stepped armored mantlet housing & blast-bag collars for twin 38cm guns.
  for (const z of [-0.36, 0.36]) {
    box(bisMid, 0.86, 0.64, z, 0.26, 0.48, 0.36)
    box(bisDark, 0.96, 0.64, z, 0.16, 0.4, 0.3)
  }
  const bagParts = pieces(mat, 4.6, bisSheer)
  const barrelZ = [-0.36, 0.36]
  const barrelObjs: T.Object3D[] = []
  for (const z of barrelZ) {
    bagParts.tube(bisDark, 1.06 - 0.92, 0, z, 0.195, 0.34, -Math.PI / 2, 0.148)
    bagParts.tube(bisRoof, 1.22 - 0.92, 0, z, 0.165, 0.08, -Math.PI / 2, 0.145)
    const bParts = pieces(mat, 4.6, bisSheer)
    for (const [x, l, r, tip, c] of [
      [1.54, 0.6, 0.13, 0.112, bisMid],
      [1.86, 0.055, 0.126, 0.126, bisDark],
      [2.62, 1.48, 0.105, 0.078, bisMid],
      [3.37, 0.055, 0.088, 0.088, bisHull],
      [3.4, 0.014, 0.062, 0.062, 0x111619],
    ]) {
      bParts.tube(c, x - 0.92, 0, z, r, l, -Math.PI / 2, tip)
    }
    const barrelGroup = new T.Group()
    barrelGroup.add(bParts.build())
    barrelObjs.push(barrelGroup)
  }
  const group = new T.Group()
  group.add(p.build())
  const guns = new T.Group()
  guns.position.set(0.92, 0.64, 0)
  guns.rotation.z = 0.115
  guns.add(bagParts.build())
  for (const bObj of barrelObjs) guns.add(bObj)
  group.add(guns)
  return { group, guns, barrelObjs }
}

function buildBismarckHull(p: Parts) {
  const hull: number[] = [],
    deck: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const y = [-0.86, -0.02, 0.59, bisSheer(x) - 0.07, bisSheer(x)][j]
    const rake = (1.44 - y) * Math.pow(Math.max(0, x / 16), 4.5)
    const beam = width(x, bisStations) * [0.75, 0.94, 0.985, 1, 0.985][j]
    return [x - 0.42 * rake, y, s * beam]
  }
  for (const s of sides) {
    for (let i = 1; i < bisStations.length; i++) {
      const a = bisStations[i - 1][0],
        b = bisStations[i][0]
      const count = Math.ceil((b - a) / 0.6)
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        quad(
          deck,
          point(x, s, 4),
          point(X, s, 4),
          [X, bisSheer(X), 0],
          [x, bisSheer(x), 0],
        )
        const rail = (u: number, h: number): Pt => [
          u,
          bisSheer(u) + h,
          width(u, bisStations) * s * 0.97,
        ]
        p.rod(bisMid, rail(x, -0.06), rail(x, 0.16), 0.012)
        for (const h of [0.01, 0.148])
          p.rod(
            h > 0.1 ? bisHull : bisMid,
            rail(x, h),
            rail(X, h),
            h > 0.1 ? 0.01 : 0.028,
          )
      }
    }
    for (const x of [-13.5, -11.4, -8.5, -4.5, 0.6, 4.9, 8.2, 11.4, 13.3]) {
      const z = s * (width(x, bisStations) - 0.2)
      p.box(bisMid, x, bisSheer(x) + 0.032, z, 0.3, 0.064, 0.17)
      for (const dx of [-0.08, 0.08])
        p.tube(bisDark, x + dx, bisSheer(x) + 0.11, z, 0.044, 0.12)
    }
    // Hawsepipe and anchor flukes near the Atlantic bow.
    const az = width(14.1, bisStations) * s
    p.rod(bisDark, [13.7, 1.09, az], [14.22, 0.72, az - 0.1 * s], 0.044)
    p.rod(
      bisMid,
      [13.9, 0.68, az + 0.02 * s],
      [14.42, 0.84, az - 0.15 * s],
      0.052,
    )
    // Forward anchor chain runs and twin capstans.
    p.rod(bisDark, [11.6, 1.32, s * 0.44], [14.15, 1.38, s * 0.31], 0.046)
    p.tube(bisDark, 11.95, 1.35, s * 0.44, 0.18, 0.18)
    p.tube(bisHull, 11.95, 1.45, s * 0.44, 0.19, 0.04)
    // V-shaped bow breakwater ahead of Turret Anton.
    const bx = 12.15,
      bz = 1.15 * s
    p.rod(bisMid, [bx + 0.75, bisSheer(bx + 0.75) + 0.12, 0], [bx - 0.55, bisSheer(bx - 0.55) + 0.11, bz], 0.075)
    p.rod(bisRoof, [bx + 0.75, bisSheer(bx + 0.75) + 0.21, 0], [bx - 0.55, bisSheer(bx - 0.55) + 0.19, bz], 0.028)
    // Aft deck hatch & light AA pedestals behind Turret Dora.
    p.tube(bisMid, -13.1, bisSheer(-13.1) + 0.13, s * 0.82, 0.22, 0.24)
    p.box(bisDark, -13.1, bisSheer(-13.1) + 0.29, s * 0.82, 0.24, 0.09, 0.2)
    p.rod(
      bisDark,
      [-13.1, bisSheer(-13.1) + 0.32, s * 0.82],
      [-13.45, bisSheer(-13.45) + 0.56, s * 0.96],
      0.02,
    )
  }
  // Aft centerline capstan & deck hatch.
  p.tube(bisDark, -14.2, bisSheer(-14.2) + 0.12, 0, 0.21, 0.22)
  p.tube(bisHull, -14.2, bisSheer(-14.2) + 0.24, 0, 0.22, 0.045)
  p.box(bisMid, -12.3, bisSheer(-12.3) + 0.06, 0, 0.65, 0.12, 0.55)
  for (const x of [-16, 16])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
}

function latticeRadar(
  p: Parts,
  x: number,
  y: number,
  w = 1.04,
  h = 0.48,
  midCol = bisMid,
  hullCol = bisHull,
  darkCol = bisDark,
) {
  const { box, rod } = p
  for (const z of [-w / 2, w / 2]) box(midCol, x, y, z, 0.065, h, 0.032)
  for (const dy of [-h / 2 + 0.02, h / 2 - 0.02])
    box(hullCol, x, y + dy, 0, 0.068, 0.036, w + 0.04)
  for (let i = -3; i <= 3; i++)
    box(darkCol, x, y, i * (w / 7.2), 0.026, h - 0.05, 0.022)
  for (const dy of [-h * 0.22, 0, h * 0.22])
    box(darkCol, x, y + dy, 0, 0.03, 0.022, w - 0.04)
  for (const s of sides)
    rod(hullCol, [x - 0.2, y, 0], [x, y + s * (h * 0.44), s * (w * 0.46)], 0.016)
}

function latticeBoom(
  p: Parts,
  base: Pt,
  tip: Pt,
  midCol = bisMid,
  hullCol = bisHull,
  darkCol = bisDark,
) {
  const { rod, tube } = p
  const dx = tip[0] - base[0],
    dy = tip[1] - base[1],
    dz = tip[2] - base[2]
  rod(midCol, base, tip, 0.036)
  const topBase: Pt = [base[0], base[1] + 0.22, base[2]]
  rod(hullCol, topBase, tip, 0.024)
  rod(darkCol, [base[0], base[1] + 0.56, base[2]], tip, 0.014)
  const segs = 6
  for (let j = 0; j < segs; j++) {
    const a = j / segs,
      b = (j + 1) / segs
    rod(
      midCol,
      [base[0] + a * dx, base[1] + 0.22 * (1 - a) + a * dy, base[2] + a * dz],
      [base[0] + b * dx, base[1] + b * dy, base[2] + b * dz],
      0.013,
    )
  }
  tube(darkCol, tip[0], tip[1] - 0.14, tip[2], 0.015, 0.24)
  tube(midCol, tip[0], tip[1] - 0.26, tip[2], 0.046, 0.065)
}

function bismarckSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  // Low armored citadel & stepped upper superstructure deck.
  slab(bisMid, -0.2, 1.46, 0, 11.4, 0.52, 2.75, 0.45)
  slab(bisHull, -0.2, 1.84, 0, 9.8, 0.34, 2.2, 0.42)
  slab(bisMid, -0.2, 2.02, 0, 9.95, 0.05, 2.38, 0.42)

  // Alternating recessed 4-slat vent banks & watertight hatches along citadel.
  for (const s of sides) {
    for (let i = 0; i < 13; i++) {
      const x = -4.6 + i * 0.72
      if (i % 3 === 1) {
        box(bisMid, x, 1.84, s * 1.11, 0.34, 0.26, 0.06)
        for (let j = 0; j < 4; j++)
          box(bisDark, x, 1.76 + j * 0.05, s * 1.145, 0.3, 0.022, 0.026)
      } else {
        box(bisDark, x, 1.84, s * 1.105, 0.15, 0.29, 0.032)
        box(bisHull, x, 1.84, s * 1.128, 0.125, 0.26, 0.022)
        box(bisDark, x, 1.87, s * 1.144, 0.042, 0.046, 0.014)
      }
    }
    for (let x = -4.7; x <= 4.3; x += 0.58)
      rod(bisHull, [x, 2.04, s * 1.12], [x, 2.18, s * 1.12], 0.012)
    rod(bisHull, [-4.7, 2.18, s * 1.12], [4.3, 2.18, s * 1.12], 0.012)
  }

  // Forward armored Admiral's pyramid tower with mullions & wrap-around railings.
  for (const [x, y, l, w, h] of [
    [3.15, 2.48, 2.95, 1.98, 0.88],
    [3.08, 3.22, 2.18, 1.62, 0.64],
    [3.02, 3.85, 1.56, 1.32, 0.62],
    [2.98, 4.41, 1.08, 1.02, 0.48],
    [-4.15, 2.55, 1.75, 1.62, 0.96],
  ]) {
    slab(bisHull, x, y, 0, l, h, w, 0.25)
    const top = y + h * 0.5
    slab(bisMid, x, top, 0, l + 0.24, 0.058, w + 0.3, 0.28)
    slab(glass, x, top - 0.14, 0, l + 0.024, 0.095, w + 0.022, 0.25)
    for (const s of sides) {
      for (let j = 0.3; j < l - 0.26; j += 0.19)
        box(
          bisHull,
          x + j - l / 2,
          top - 0.14,
          s * (w / 2 + 0.028),
          0.028,
          0.14,
          0.032,
        )
      for (let j = 0.3; j < w - 0.24; j += 0.18)
        box(
          bisHull,
          x + s * (l / 2 + 0.024),
          top - 0.14,
          j - w / 2,
          0.028,
          0.14,
          0.032,
        )
      rod(
        bisHull,
        [x - l * 0.5 + 0.22, top + 0.15, s * (w * 0.5 + 0.1)],
        [x + l * 0.5 - 0.22, top + 0.15, s * (w * 0.5 + 0.1)],
        0.014,
      )
      for (let j = 0.22; j <= l - 0.22; j += 0.36)
        rod(
          bisMid,
          [x + j - l / 2, top, s * (w * 0.5 + 0.1)],
          [x + j - l / 2, top + 0.15, s * (w * 0.5 + 0.1)],
          0.013,
        )
    }
  }
  // Wide bridge wings with peloruses / spotting scopes.
  box(bisMid, 3.18, 3.49, 0, 0.68, 0.14, 2.94)
  for (const s of sides) {
    box(bisHull, 3.18, 3.63, s * 1.42, 0.64, 0.16, 0.1)
    tube(bisDark, 3.18, 3.74, s * 1.42, 0.075, 0.18)
    tube(white, 3.24, 3.84, s * 1.42, 0.04, 0.14, Math.PI / 2)
  }
  // Top optical rangefinder dome on forward tower.
  tube(bisMid, 2.96, 4.79, 0, 0.32, 0.28)
  slab(bisHull, 2.96, 4.98, 0, 0.62, 0.28, 0.82, 0.12)
  box(bisDark, 3.24, 5.01, 0, 0.12, 0.16, 0.78)
  tube(white, 2.96, 5.04, 0, 0.05, 1.18, Math.PI / 2)
  // Foremast, crow's nest, yardarm & open lattice FuMO 23 radar antenna.
  tube(bisMid, 2.22, 5.15, 0, 0.095, 2.75, 0, 0.05)
  tube(bisHull, 2.22, 5.45, 0, 0.24, 0.18)
  tube(bisMid, 2.22, 5.56, 0, 0.26, 0.04)
  box(bisDark, 2.22, 5.95, 0, 0.06, 0.05, 1.92)
  for (const s of sides) {
    rod(bisMid, [2.22, 4.15, s * 0.44], [2.22, 5.8, 0], 0.032)
    rod(bisMid, [2.22, 5.95, s * 0.94], [2.22, 6.46, 0], 0.012)
  }
  latticeRadar(p, 2.42, 6.2, 1.06, 0.48)

  // Single iconic large central funnel with bands, ladders, grate & searchlights.
  slab(bisMid, -0.3, 2.34, 0, 2.35, 0.64, 1.85, 0.34)
  const funnelParts: [number, number, number, number][] = [
    [3.12, 1.0, 1.08, bisHull],
    [3.78, 1.04, 0.26, 0xadb4b8],
    [4.12, 1.0, 0.48, bisMid],
    [4.46, 1.04, 0.2, bisDark],
    [4.56, 0.9, 0.025, 0x0b0f12],
  ]
  for (const [height, size, depth, col] of funnelParts) {
    const stack = new T.CylinderGeometry(0.62 * size, 0.64 * size, depth, 28)
    stack.scale(1.55, 1, 0.92)
    p.add(stack, col, -0.3, height, 0)
  }
  // Horizontal reinforcement bands.
  for (let i = 0; i < 3; i++) {
    const band = new T.CylinderGeometry(0.65, 0.65, 0.03, 28)
    band.scale(1.55, 1, 0.92)
    p.add(band, bisDark, -0.3, 2.86 + i * 0.28, 0)
  }
  // 6 exhaust grate bars across funnel top.
  for (let i = -2.5; i <= 2.5; i += 1)
    box(bisMid, -0.3 + i * 0.24, 4.585, 0, 0.032, 0.048, 0.88)
  for (const s of sides) {
    // Steam pipe & twin climbing ladders on each side.
    rod(
      bisDark,
      [-0.3 + 0.72, 2.55, s * 0.38],
      [-0.3 + 0.72, 4.35, s * 0.38],
      0.055,
    )
    for (let k = 0; k < 2; k++)
      tube(bisMid, -0.58 + k * 0.22, 3.45, s * 0.59, 0.036, 1.48)
    for (let j = 0; j < 11; j++)
      box(white, -0.47, 2.79 + 0.125 * j, s * 0.62, 0.24, 0.018, 0.022)
    // Projecting searchlight platforms with searchlight drums around funnel.
    for (const dx of [-0.55, 0.45]) {
      const sx = -0.3 + dx
      const sz = s * 0.84
      slab(bisMid, sx, 3.74, sz, 0.48, 0.06, 0.42, 0.08)
      tube(bisDark, sx, 3.85, sz, 0.1, 0.16)
      tube(white, sx, 3.94, sz, 0.095, 0.18, Math.PI / 2)
    }
  }

  // Aft fire-control tower top rangefinder & mast.
  tube(bisMid, -4.15, 3.32, 0, 0.34, 0.48)
  slab(bisHull, -4.15, 3.68, 0, 0.58, 0.3, 0.74, 0.12)
  tube(white, -4.15, 3.74, 0, 0.045, 0.98, Math.PI / 2)
  tube(bisMid, -3.55, 4.35, 0, 0.08, 2.6, 0, 0.042)
  box(bisDark, -3.55, 5.05, 0, 0.05, 0.045, 1.45)
  for (const s of sides)
    rod(bisMid, [-3.55, 5.05, s * 0.7], [-3.55, 5.55, 0], 0.011)

  // Midship catapult track, stowed motor launches/lifeboats & lattice cranes.
  box(bisDark, -2.35, 2.15, 0, 0.85, 0.14, 3.65)
  for (const s of sides) {
    // 2 stowed motor launches/lifeboats per side on davit cradles.
    for (const bx of [0.85, -1.2]) {
      const bz = s * 1.15
      box(bisDark, bx - 0.36, 2.14, bz, 0.07, 0.18, 0.38)
      box(bisDark, bx + 0.36, 2.14, bz, 0.07, 0.18, 0.38)
      slab(bisHull, bx, 2.27, bz, 1.05, 0.18, 0.36, 0.12)
      slab(white, bx, 2.38, bz, 0.62, 0.1, 0.24, 0.06)
    }
    // Midship lattice aircraft crane boom.
    tube(bisMid, -1.78, 2.52, s * 1.38, 0.095, 1.08)
    rod(bisHull, [-1.78, 3.04, s * 1.38], [-1.78, 3.6, s * 1.38], 0.038)
    latticeBoom(p, [-1.78, 2.86, s * 1.38], [-3.55, 2.74, s * 1.56])
  }

  // 6 twin 15cm SK C/28 secondary turrets (3 per side).
  for (const s of sides) {
    for (const x of [2.55, -0.05, -2.75]) {
      const z = s * 1.68
      tube(bisMid, x, 1.55, z, 0.42, 0.58)
      tube(bisDark, x, 1.85, z, 0.38, 0.07)
      slab(bisHull, x, 2.04, z, 0.72, 0.34, 0.64, 0.14)
      box(bisRoof, x, 2.22, z, 0.62, 0.04, 0.52)
      for (const dx of [-0.11, 0.11]) {
        rod(
          bisDark,
          [x + dx, 2.05, z + s * 0.28],
          [x + dx, 2.18, z + s * 1.05],
          0.032,
        )
      }
    }
    // 4 twin 10.5cm heavy AA mounts per side.
    for (const [x, y, z] of [
      [1.35, 2.06, 1.24],
      [-1.4, 2.06, 1.26],
      [-4.95, 1.24, 1.62],
      [4.25, 1.24, 1.62],
    ]) {
      tube(bisMid, x, y + 0.16, s * z, 0.26, 0.34)
      box(bisHull, x, y + 0.37, s * z, 0.36, 0.22, 0.32)
      for (const dx of [-0.07, 0.07])
        rod(
          bisDark,
          [x + dx, y + 0.42, s * z],
          [x + dx, y + 0.76, s * (z + 0.48)],
          0.024,
        )
    }
  }
}

export function bismarck(): ShipModel {
  const mat = navalFinish('bismarck')
  const root = new T.Group(),
    p = pieces(mat, 4.6, bisSheer)
  buildBismarckHull(p)
  bismarckSuperstructure(p)
  // Clean raised barbettes for Bruno and Caesar turrets.
  p.tube(bisMid, 6.8, 1.56, 0, 0.9, 0.72)
  p.tube(bisMid, -6.8, 1.56, 0, 0.9, 0.72)
  // Stern ensign mast with simple non-political red/white/charcoal naval pennant.
  p.tube(bisMid, -15.86, 1.88, 0, 0.028, 1.42)
  p.box(0x8e2a28, -16.17, 2.38, 0, 0.6, 0.34, 0.02)
  p.box(0xd8d4c8, -16.17, 2.38, 0, 0.6, 0.1, 0.022)
  p.box(0x252c33, -16.17, 2.38, 0, 0.6, 0.04, 0.024)
  root.add(p.build())

  const specs: [number, number, boolean][] = [
    [10.0, 1.24, true],
    [6.8, 1.92, true],
    [-6.8, 1.92, false],
    [-10.0, 1.24, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const { group, guns, barrelObjs } = bismarckGunhouse(mat)
    group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    group.rotation.y = restYaw
    root.add(group)
    return {
      obj: group,
      guns,
      barrelObjs,
      restYaw,
      arcLimit: 2.05,
      muzzle: [2.48, 0, 0],
      barrels: [-0.36, 0.36],
      fore,
    }
  })
  return { root, turrets, scoutPos: [-2.35, 2.58, 0] }
}

type TwinTurretConfig = {
  mat: T.MeshStandardMaterial
  beamSpan: number
  sheerFn: (x: number) => number
  lengthSpan: number
  waterlineOffset: number
  hullCol: number
  midCol: number
  roofCol: number
  darkCol: number
  accentCol: number
  baseRadius: number
  baseHeight: number
  profile: [number, number][]
  topScaleX: number
  topOffsetX: number
  topScaleZ: number
  houseBaseY: number
  houseTopY: number
  roofL: number
  roofW: number
  roofX: number
  roofCorner: number
  postwarRoundCap?: boolean
  battleshipTrim?: boolean
  pivotX: number
  pivotY: number
  barrelSpread: number
  mantletW: number
  mantletH: number
  bagCenterX: number
  bagLen: number
  bagR: number
  bagTip: number
  barrelSegments: [number, number, number, number, number][]
  muzzleX: number
}

// Reusable twin-turret builder with per-barrel recoil groups (sliding along local -X inside fixed blast bags).
function buildTwinTurret(cfg: TwinTurretConfig) {
  const p = pieces(
    cfg.mat,
    cfg.beamSpan,
    cfg.sheerFn,
    cfg.lengthSpan,
    cfg.waterlineOffset,
  )
  const { tube, box, slab, rod } = p
  tube(cfg.midCol, 0, cfg.baseHeight * 0.48, 0, cfg.baseRadius, cfg.baseHeight)
  tube(
    cfg.darkCol,
    0,
    cfg.baseHeight + 0.022,
    0,
    cfg.baseRadius * 1.03,
    0.044,
  )
  tube(
    cfg.hullCol,
    0,
    cfg.houseBaseY - 0.015,
    0,
    cfg.baseRadius * 0.98,
    0.036,
  )

  const verts: number[] = []
  const n = cfg.profile.length
  const top = (i: number): Pt => [
    cfg.profile[i][0] * cfg.topScaleX + cfg.topOffsetX,
    cfg.houseTopY,
    cfg.profile[i][1] * cfg.topScaleZ,
  ]
  const base = (i: number): Pt => [
    cfg.profile[i][0],
    cfg.houseBaseY,
    cfg.profile[i][1],
  ]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    verts.push(
      ...base(i),
      ...base(j),
      ...top(i),
      ...top(i),
      ...base(j),
      ...top(j),
    )
    verts.push(...top(i), ...top(j), cfg.roofX, cfg.houseTopY, 0)
  }
  p.surface(verts, 0, cfg.hullCol)

  if (cfg.postwarRoundCap) {
    // Sleek rounded 1959 postwar RN Mk 26 turret crown with subtle longitudinal ribs.
    slab(
      cfg.hullCol,
      cfg.roofX,
      cfg.houseTopY + 0.032,
      0,
      cfg.roofL,
      0.068,
      cfg.roofW,
      cfg.roofCorner,
    )
    slab(
      cfg.roofCol,
      cfg.roofX - 0.03,
      cfg.houseTopY + 0.072,
      0,
      cfg.roofL * 0.84,
      0.036,
      cfg.roofW * 0.8,
      cfg.roofCorner * 0.85,
    )
    // Forward turret-top radar/optical rangefinder blister.
    slab(
      cfg.midCol,
      cfg.roofX + cfg.roofL * 0.12,
      cfg.houseTopY + 0.11,
      0,
      0.28,
      0.08,
      0.32,
      0.06,
    )
    box(
      glass,
      cfg.roofX + cfg.roofL * 0.25,
      cfg.houseTopY + 0.115,
      0,
      0.03,
      0.045,
      0.22,
    )
  } else {
    slab(
      cfg.roofCol,
      cfg.roofX,
      cfg.houseTopY + 0.018,
      0,
      cfg.roofL,
      0.032,
      cfg.roofW,
      cfg.roofCorner,
    )
  }

  const rearX = Math.min(...cfg.profile.map((pt) => pt[0]))
  const halfW = Math.max(...cfg.profile.map((pt) => Math.abs(pt[1])))
  for (const s of sides) {
    // Side sight hood / vent detail and grab rail.
    box(
      cfg.midCol,
      cfg.roofX - cfg.roofL * 0.18,
      (cfg.houseBaseY + cfg.houseTopY) * 0.56,
      s * (halfW * 0.96),
      cfg.roofL * 0.28,
      0.11,
      0.06,
    )
    rod(
      cfg.accentCol,
      [rearX * 0.65, cfg.houseTopY - 0.05, s * (halfW * 0.98)],
      [cfg.pivotX * 0.55, cfg.houseTopY - 0.05, s * (halfW * 0.98)],
      0.011,
    )
    // Rear turret access hatch.
    box(
      cfg.darkCol,
      rearX - 0.01,
      (cfg.houseBaseY + cfg.houseTopY) * 0.5,
      s * (halfW * 0.28),
      0.026,
      (cfg.houseTopY - cfg.houseBaseY) * 0.52,
      halfW * 0.26,
    )
    // Roof hatches.
    tube(
      cfg.midCol,
      cfg.roofX - cfg.roofL * 0.24,
      cfg.houseTopY + (cfg.postwarRoundCap ? 0.095 : 0.042),
      s * (cfg.roofW * 0.28),
      0.065,
      0.032,
    )
    if (cfg.battleshipTrim) {
      // Side optical rangefinder ear hood, roof sight hood, roof grab rail & rear climbing rungs.
      slab(
        cfg.midCol,
        cfg.roofX - cfg.roofL * 0.16,
        (cfg.houseBaseY + cfg.houseTopY) * 0.64,
        s * (halfW * 1.04),
        0.34,
        0.18,
        0.16,
        0.035,
      )
      box(
        glass,
        cfg.roofX - cfg.roofL * 0.16,
        (cfg.houseBaseY + cfg.houseTopY) * 0.66,
        s * (halfW * 1.13),
        0.2,
        0.065,
        0.018,
      )
      box(
        cfg.midCol,
        cfg.roofX + cfg.roofL * 0.14,
        cfg.houseTopY + 0.055,
        s * (cfg.roofW * 0.26),
        0.22,
        0.065,
        0.15,
      )
      box(
        glass,
        cfg.roofX + cfg.roofL * 0.25,
        cfg.houseTopY + 0.06,
        s * (cfg.roofW * 0.26),
        0.02,
        0.04,
        0.1,
      )
      rod(
        cfg.hullCol,
        [cfg.roofX - cfg.roofL * 0.42, cfg.houseTopY + 0.065, s * (cfg.roofW * 0.18)],
        [cfg.roofX + cfg.roofL * 0.36, cfg.houseTopY + 0.065, s * (cfg.roofW * 0.18)],
        0.01,
      )
      for (let r = 0; r < 4; r++)
        box(
          cfg.darkCol,
          rearX - 0.015,
          cfg.houseBaseY + 0.08 + r * 0.1,
          s * (halfW * 0.56),
          0.03,
          0.018,
          0.12,
        )
    }
  }

  const barrelZ = [-cfg.barrelSpread, cfg.barrelSpread]
  for (const z of barrelZ) {
    box(
      cfg.darkCol,
      cfg.pivotX - 0.02,
      cfg.pivotY,
      z,
      0.16,
      cfg.mantletH,
      cfg.mantletW,
    )
  }

  // Fixed blast bags stay on `guns` while each barrel in `barrelObjs` slides along local -X.
  const bagParts = pieces(
    cfg.mat,
    cfg.beamSpan,
    cfg.sheerFn,
    cfg.lengthSpan,
    cfg.waterlineOffset,
  )
  const barrelObjs: T.Object3D[] = []
  for (const z of barrelZ) {
    bagParts.tube(
      cfg.darkCol,
      cfg.bagCenterX,
      0,
      z,
      cfg.bagR,
      cfg.bagLen,
      -Math.PI / 2,
      cfg.bagTip,
    )
    const bParts = pieces(
      cfg.mat,
      cfg.beamSpan,
      cfg.sheerFn,
      cfg.lengthSpan,
      cfg.waterlineOffset,
    )
    for (const [cx, len, rBase, rTip, col] of cfg.barrelSegments) {
      bParts.tube(col, cx, 0, z, rBase, len, -Math.PI / 2, rTip)
    }
    const barrelGroup = new T.Group()
    barrelGroup.add(bParts.build())
    barrelObjs.push(barrelGroup)
  }

  const group = new T.Group()
  group.add(p.build())
  const guns = new T.Group()
  guns.position.set(cfg.pivotX, cfg.pivotY, 0)
  guns.rotation.z = 0.115
  guns.add(bagParts.build())
  for (const bObj of barrelObjs) guns.add(bObj)
  group.add(guns)

  return {
    group,
    guns,
    barrelObjs,
    muzzle: [cfg.muzzleX, 0, 0] as [number, number, number],
    barrels: barrelZ,
  }
}

// ---------------------------------------------------------------------------
// HMS Tiger (C20 · 1959 postwar Royal Navy light cruiser)
// True scale: 169.3m -> 20.04u (x in [-10.02, +10.02]), maxHalfBeam 1.24u
// ---------------------------------------------------------------------------
function buildTigerHull(p: Parts) {
  const prof = HULL_PROFILES.tiger
  const st = prof.stations
  const hull: number[] = [],
    deck: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = tigerSheer(x)
    const y = [prof.bottomY, -0.02, sy * 0.5, sy - 0.06, sy][j]
    const rake =
      (prof.rakeTop - y) * Math.pow(Math.max(0, x / prof.halfLength), prof.rakePow)
    const beam = width(x, st) * [prof.bottomBeamMult, 0.93, 0.985, 1, 0.985][j]
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.44))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        quad(
          deck,
          point(x, s, 4),
          point(X, s, 4),
          [X, tigerSheer(X), 0],
          [x, tigerSheer(x), 0],
        )
        const rail = (u: number, h: number): Pt => [
          u,
          tigerSheer(u) + h,
          width(u, st) * s * 0.968,
        ]
        p.rod(rnMid, rail(x, -0.04), rail(x, 0.135), 0.01)
        for (const h of [0.01, 0.125])
          p.rod(
            h > 0.08 ? rnWhite : rnMid,
            rail(x, h),
            rail(X, h),
            h > 0.08 ? 0.009 : 0.022,
          )
      }
    }
    // Bollards along forecastle & quarterdeck.
    for (const x of [-8.8, -6.1, -3.1, 0.8, 3.7, 6.2, 8.2]) {
      const z = s * (width(x, st) - 0.14)
      const sy = tigerSheer(x)
      p.box(rnDark, x, sy + 0.025, z, 0.22, 0.05, 0.12)
      for (const dx of [-0.055, 0.055])
        p.tube(rnDark, x + dx, sy + 0.085, z, 0.032, 0.09)
    }
    // Hawsepipes, anchors, bow chains & capstans.
    const az = width(8.65, st) * s
    p.rod(rnDark, [8.45, 1.02, az], [8.88, 0.72, az - 0.08 * s], 0.034)
    p.rod(
      rnMid,
      [8.6, 0.68, az + 0.015 * s],
      [9.02, 0.81, az - 0.12 * s],
      0.042,
    )
    p.rod(rnDark, [7.6, 1.19, s * 0.3], [9.05, 1.32, s * 0.19], 0.032)
    p.tube(rnDark, 7.65, 1.22, s * 0.3, 0.13, 0.14)
    p.tube(rnLight, 7.65, 1.29, s * 0.3, 0.14, 0.03)
    // V-shaped spray breakwater ahead of A turret.
    p.rod(
      rnMid,
      [7.72, tigerSheer(7.72) + 0.09, 0],
      [6.95, tigerSheer(6.95) + 0.08, s * 0.72],
      0.048,
    )
    p.rod(
      rnDark,
      [7.72, tigerSheer(7.72) + 0.14, 0],
      [6.95, tigerSheer(6.95) + 0.13, s * 0.72],
      0.02,
    )
  }
  // Aft centerline capstan & deck hatch on quarterdeck.
  p.tube(rnDark, -8.85, 0.96, 0, 0.13, 0.15)
  p.tube(rnLight, -8.85, 1.04, 0, 0.14, 0.03)
  p.box(rnMid, -8.1, 0.92, 0, 0.44, 0.08, 0.38)
  for (const x of [-prof.halfLength, prof.halfLength])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
}

function tigerLatticeMast(
  p: Parts,
  x: number,
  footY: number,
  topY: number,
  baseHalf: number,
  topHalf: number,
) {
  const { rod, box } = p
  const levels = 5
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  const pt = (u: number, sx: number, sz: number): Pt => {
    const r = T.MathUtils.lerp(baseHalf, topHalf, u)
    return [x + sx * r, T.MathUtils.lerp(footY, topY, u), sz * r]
  }
  // 4 corner legs of open tapered postwar steel lattice mast.
  for (const [sx, sz] of corners) {
    rod(rnLight, pt(0, sx, sz), pt(1, sx, sz), 0.028)
  }
  // Horizontal ties & diagonal X-bracing per tier.
  for (let k = 0; k < levels; k++) {
    const u0 = k / levels
    const u1 = (k + 1) / levels
    for (let c = 0; c < 4; c++) {
      const [sx0, sz0] = corners[c]
      const [sx1, sz1] = corners[(c + 1) % 4]
      rod(rnMid, pt(u1, sx0, sz0), pt(u1, sx1, sz1), 0.015)
      rod(rnDark, pt(u0, sx0, sz0), pt(u1, sx1, sz1), 0.011)
      rod(rnDark, pt(u0, sx1, sz1), pt(u1, sx0, sz0), 0.011)
    }
  }
  box(rnDeck, x, topY + 0.03, 0, topHalf * 2.5, 0.05, topHalf * 2.5)
}

function tigerTwin3Inch(p: Parts, x: number, y: number, z: number, yaw = 0) {
  const { tube, slab, box, rod } = p
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const dir = (lx: number, ly: number, lz: number): Pt => [
    x + lx * c - lz * sn,
    y + ly,
    z + lx * sn + lz * c,
  ]
  tube(rnMid, x, y + 0.14, z, 0.31, 0.28)
  tube(rnDark, x, y + 0.29, z, 0.32, 0.04)
  // Rounded modern enclosed RN Mk 6 twin 3-inch automatic turret housing.
  slab(rnLight, x, y + 0.45, z, 0.62, 0.3, 0.56, 0.16)
  slab(rnMid, x, y + 0.61, z, 0.52, 0.045, 0.46, 0.14)
  box(rnDark, x, y + 0.47, z, 0.2, 0.16, 0.32)
  for (const dz of [-0.11, 0.11]) {
    rod(rnDark, dir(0.24, 0.48, dz), dir(0.92, 0.62, dz), 0.028)
    rod(rnLight, dir(0.24, 0.48, dz), dir(0.56, 0.55, dz), 0.036)
  }
}

function tigerSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  // Main cruiser deckhouse & shelter deck spanning forecastle break.
  slab(rnLight, -0.35, 1.38, 0, 8.9, 0.54, 1.56, 0.28)
  slab(rnDeck, -0.35, 1.66, 0, 9.05, 0.05, 1.68, 0.28)
  // Recessed doors, vents & iconic postwar white inflatable life-raft canisters.
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const x = -4.0 + i * 0.82
      if (i % 3 === 1) {
        box(rnMid, x, 1.4, s * 0.79, 0.32, 0.24, 0.045)
        for (let j = 0; j < 3; j++)
          box(rnDark, x, 1.33 + j * 0.06, s * 0.815, 0.28, 0.02, 0.02)
      } else {
        box(rnDark, x, 1.4, s * 0.788, 0.12, 0.26, 0.024)
        box(rnLight, x, 1.4, s * 0.804, 0.1, 0.23, 0.018)
      }
    }
    // White cylindrical postwar life-raft canisters mounted on racks along deckhouse.
    for (const rx of [-3.65, -2.95, -0.85, 0.72, 2.75]) {
      box(rnDark, rx, 1.52, s * 0.83, 0.28, 0.04, 0.1)
      tube(rnWhite, rx, 1.58, s * 0.85, 0.052, 0.24, Math.PI / 2)
    }
    for (let x = -4.2; x <= 3.7; x += 0.56)
      rod(rnWhite, [x, 1.68, s * 0.81], [x, 1.81, s * 0.81], 0.01)
    rod(rnWhite, [-4.2, 1.81, s * 0.81], [3.7, 1.81, s * 0.81], 0.01)
  }

  // Streamlined 1959 postwar enclosed bridge block & radar operations room.
  slab(rnLight, 2.1, 1.98, 0, 2.65, 0.62, 1.42, 0.2)
  slab(rnDeck, 2.1, 2.3, 0, 2.78, 0.05, 1.54, 0.2)
  slab(rnLight, 2.25, 2.56, 0, 1.92, 0.48, 1.24, 0.18)
  slab(rnDeck, 2.25, 2.81, 0, 2.06, 0.05, 1.38, 0.18)
  // Panoramic dark postwar bridge glazing + clean steel mullions.
  slab(glass, 2.28, 2.64, 0, 1.94, 0.11, 1.26, 0.18)
  for (const s of sides) {
    for (let j = 0.24; j < 1.72; j += 0.22)
      box(rnLight, 2.28 - 0.96 + j, 2.64, s * 0.64, 0.026, 0.13, 0.03)
    for (let j = 0.22; j < 1.04; j += 0.2)
      box(rnLight, 3.25, 2.64, j - 0.62, 0.03, 0.13, 0.026)
  }
  // Modern cantilevered bridge wings with peloruses.
  box(rnLight, 2.58, 2.52, 0, 0.56, 0.14, 1.92)
  for (const s of sides) {
    box(rnLight, 2.58, 2.66, s * 0.93, 0.54, 0.14, 0.08)
    tube(rnDark, 2.62, 2.76, s * 0.88, 0.048, 0.14)
    tube(rnWhite, 2.66, 2.83, s * 0.88, 0.028, 0.1, Math.PI / 2)
  }

  // Forward postwar MRS 3 / Type 903 radar fire-control director dome atop bridge.
  tube(rnMid, 2.52, 2.98, 0, 0.24, 0.32)
  slab(rnLight, 2.52, 3.22, 0, 0.44, 0.24, 0.46, 0.1)
  p.add(new T.SphereGeometry(0.16, 16, 12), rnWhite, 2.72, 3.26, 0)
  tube(rnDark, 2.86, 3.26, 0, 0.14, 0.035, Math.PI / 2)

  // Postwar 4-legged open lattice foremast + Type 960/965 air-search radar array.
  tigerLatticeMast(p, 1.18, 2.32, 5.18, 0.36, 0.13)
  // Yardarm & Type 277 height-finder radar dish on forward sponson.
  box(rnLight, 1.18, 4.46, 0, 0.05, 0.04, 1.56)
  for (const s of sides)
    rod(rnDark, [1.18, 4.46, s * 0.74], [1.18, 5.12, 0], 0.01)
  box(rnDeck, 1.48, 4.18, 0, 0.38, 0.06, 0.34)
  tube(rnMid, 1.54, 4.28, 0, 0.08, 0.16)
  p.add(new T.SphereGeometry(0.15, 14, 10), rnWhite, 1.62, 4.38, 0)
  // Top Type 960/965 wide rectangular bedstead radar array.
  tube(rnDark, 1.18, 5.29, 0, 0.06, 0.24)
  for (const z of [-0.46, 0.46]) box(rnLight, 1.18, 5.44, z, 0.055, 0.42, 0.028)
  for (const dy of [-0.19, 0.19])
    box(rnWhite, 1.18, 5.44 + dy, 0, 0.06, 0.032, 0.96)
  for (let i = -4; i <= 4; i++)
    box(rnDark, 1.18, 5.44, i * 0.1, 0.024, 0.38, 0.018)
  for (const dy of [-0.095, 0, 0.095])
    box(rnDark, 1.18, 5.44 + dy, 0, 0.026, 0.018, 0.9)

  // Twin slender slightly-raked Royal Navy funnels with dark soot caps.
  for (const fx of [-0.15, -2.65]) {
    slab(rnMid, fx, 1.82, 0, 1.28, 0.32, 0.96, 0.22)
    for (const [h, sc, dep, col] of [
      [2.44, 1.0, 0.98, rnLight],
      [2.98, 1.03, 0.08, rnDark],
      [3.16, 1.0, 0.3, rnMid],
      [3.38, 1.04, 0.14, rnDark],
      [3.45, 0.86, 0.02, 0x0d1216],
    ]) {
      const stack = new T.CylinderGeometry(0.32 * sc, 0.34 * sc, dep, 24)
      stack.scale(1.48, 1, 0.9)
      p.add(stack, col, fx - (h - 1.9) * 0.07, h, 0, 0, 0, 0.07)
    }
    for (const s of sides) {
      rod(
        rnDark,
        [fx + 0.38, 1.94, s * 0.24],
        [fx + 0.28, 3.24, s * 0.24],
        0.034,
      )
      for (let j = 0; j < 8; j++)
        box(rnWhite, fx - 0.16, 2.08 + j * 0.14, s * 0.31, 0.18, 0.016, 0.018)
    }
  }

  // Midship aft deckhouse & 4-legged lattice mainmast + Type 992 radar dish.
  slab(rnLight, -4.25, 1.92, 0, 1.65, 0.48, 1.22, 0.2)
  slab(rnDeck, -4.25, 2.17, 0, 1.78, 0.05, 1.32, 0.2)
  tigerLatticeMast(p, -4.05, 2.18, 4.55, 0.3, 0.11)
  box(rnLight, -4.05, 3.92, 0, 0.045, 0.036, 1.28)
  tube(rnDark, -4.05, 4.64, 0, 0.05, 0.18)
  // Type 992 wide horizontal slotted radar scanner.
  box(rnWhite, -4.05, 4.74, 0, 0.1, 0.16, 0.78)
  box(rnDark, -4.05, 4.74, 0, 0.12, 0.05, 0.72)

  // Aft MRS 3 / Type 903 radar director overseeing Y turret.
  tube(rnMid, -4.82, 2.34, 0, 0.21, 0.3)
  slab(rnLight, -4.82, 2.56, 0, 0.38, 0.22, 0.4, 0.08)
  p.add(new T.SphereGeometry(0.14, 14, 10), rnWhite, -5.0, 2.58, 0)

  // 3 Twin 3-inch (76mm) Mk 6 automatic AA mounts: 1 forward B-position + 2 midship wings.
  tube(rnLight, 4.18, 1.38, 0, 0.44, 0.46)
  tigerTwin3Inch(p, 4.18, 1.6, 0, 0)
  for (const s of sides) {
    // Wing sponson deck & twin 3-inch Mk 6 AA mount.
    slab(rnDeck, -1.55, 1.64, s * 0.86, 0.88, 0.08, 0.64, 0.14)
    tigerTwin3Inch(p, -1.55, 1.68, s * 0.86, s * Math.PI * 0.5)
    // Stowed ship's motor launches on davits aft of second funnel.
    const bx = -3.45,
      bz = s * 0.82
    box(rnDark, bx - 0.24, 1.72, bz, 0.045, 0.12, 0.26)
    box(rnDark, bx + 0.24, 1.72, bz, 0.045, 0.12, 0.26)
    slab(rnLight, bx, 1.81, bz, 0.74, 0.13, 0.24, 0.08)
    slab(rnWhite, bx, 1.89, bz, 0.42, 0.07, 0.16, 0.04)
  }
}

export function tiger(): ShipModel {
  const mat = navalFinish('tiger')
  const root = new T.Group()
  const p = pieces(mat, 2.6, tigerSheer, 20.04, 0.34)
  buildTigerHull(p)
  tigerSuperstructure(p)
  // Stern ensign staff with clean Royal-Navy-inspired white/red/blue geometric pennant.
  p.tube(rnMid, -9.94, 1.48, 0, 0.022, 1.2)
  p.box(rnWhite, -10.22, 1.9, 0, 0.54, 0.3, 0.018)
  p.box(0xb52b2a, -10.22, 1.9, 0, 0.54, 0.065, 0.021)
  p.box(0x1f4b82, -10.08, 1.98, 0, 0.22, 0.12, 0.023)
  root.add(p.build())

  // 2 postwar rounded twin 6-inch Mk 26 turrets (A fore, Y aft) matching SHIP_STATS.tiger.
  const specs: [number, number, boolean][] = [
    [6.22, 1.13, true],
    [-6.78, 0.88, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const built = buildTwinTurret({
      mat,
      beamSpan: 2.6,
      sheerFn: tigerSheer,
      lengthSpan: 20.04,
      waterlineOffset: 0.34,
      hullCol: rnLight,
      midCol: rnMid,
      roofCol: rnDeck,
      darkCol: rnDark,
      accentCol: rnWhite,
      baseRadius: 0.62,
      baseHeight: 0.2,
      profile: [
        [-0.82, 0.44],
        [-0.64, 0.58],
        [0.36, 0.58],
        [0.62, 0.44],
        [0.62, -0.44],
        [0.36, -0.58],
        [-0.64, -0.58],
        [-0.82, -0.44],
      ],
      topScaleX: 0.9,
      topOffsetX: -0.05,
      topScaleZ: 0.9,
      houseBaseY: 0.24,
      houseTopY: 0.68,
      roofL: 1.22,
      roofW: 1.0,
      roofX: -0.1,
      roofCorner: 0.24,
      postwarRoundCap: true,
      pivotX: 0.58,
      pivotY: 0.44,
      barrelSpread: 0.24,
      mantletW: 0.22,
      mantletH: 0.3,
      bagCenterX: 0.07,
      bagLen: 0.24,
      bagR: 0.115,
      bagTip: 0.088,
      // Continuous breech starting at -0.22 keeps -0.42 recoil seamless with zero gap.
      barrelSegments: [
        [0.24, 0.92, 0.078, 0.068, rnMid],
        [0.72, 0.042, 0.076, 0.076, rnDark],
        [1.24, 1.02, 0.062, 0.048, rnLight],
        [1.75, 0.036, 0.054, 0.054, rnWhite],
        [1.77, 0.01, 0.038, 0.038, 0x101518],
      ],
      muzzleX: 1.76,
    })
    built.group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    built.group.rotation.y = restYaw
    root.add(built.group)
    return {
      obj: built.group,
      guns: built.guns,
      barrelObjs: built.barrelObjs,
      restYaw,
      arcLimit: 2.15,
      muzzle: built.muzzle,
      barrels: built.barrels,
      fore,
    }
  })

  return { root, turrets, scoutPos: [0, 2.2, 0] }
}

// ---------------------------------------------------------------------------
// IJN Asashio (1937 destroyer)
// True scale: 118.0m -> 13.96u (x in [-6.98, +6.98]), maxHalfBeam 0.78u
// ---------------------------------------------------------------------------
function buildAsashioHull(p: Parts) {
  const prof = HULL_PROFILES.asashio
  const st = prof.stations
  const hull: number[] = [],
    deck: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = asashioSheer(x)
    const y = [prof.bottomY, -0.02, sy * 0.48, sy - 0.05, sy][j]
    // Classic sweeping IJN double-curve clipper bow rake.
    const bowT = Math.max(0, x / prof.halfLength)
    const rake = (prof.rakeTop - y) * Math.pow(bowT, prof.rakePow)
    const flare =
      1 + 0.06 * Math.pow(Math.max(0, (x - 3.0) / 3.98), 2) * (j >= 3 ? 1 : 0)
    const beam =
      width(x, st) * [prof.bottomBeamMult, 0.92, 0.98, 1, 0.985][j] * flare
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.36))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        quad(
          deck,
          point(x, s, 4),
          point(X, s, 4),
          [X, asashioSheer(X), 0],
          [x, asashioSheer(x), 0],
        )
        const rail = (u: number, h: number): Pt => [
          u,
          asashioSheer(u) + h,
          width(u, st) * s * 0.96,
        ]
        p.rod(ijnMid, rail(x, -0.03), rail(x, 0.1), 0.008)
        for (const h of [0.008, 0.095])
          p.rod(
            h > 0.06 ? ijnLight : ijnMid,
            rail(x, h),
            rail(X, h),
            h > 0.06 ? 0.007 : 0.018,
          )
      }
    }
    // Bollards along destroyer deck edge.
    for (const x of [-6.0, -3.9, -1.5, 1.0, 3.4, 5.2]) {
      const z = s * (width(x, st) - 0.1)
      const sy = asashioSheer(x)
      p.box(ijnDark, x, sy + 0.02, z, 0.16, 0.04, 0.09)
      for (const dx of [-0.04, 0.04])
        p.tube(ijnDark, x + dx, sy + 0.065, z, 0.022, 0.065)
    }
    // Bow hawsepipes, anchors, chains & capstan.
    const az = width(5.85, st) * s
    p.rod(ijnDark, [5.72, 0.86, az], [6.08, 0.58, az - 0.06 * s], 0.026)
    p.rod(
      ijnMid,
      [5.85, 0.56, az + 0.012 * s],
      [6.18, 0.67, az - 0.09 * s],
      0.032,
    )
    p.rod(ijnDark, [5.38, 1.0, s * 0.18], [6.28, 1.08, s * 0.12], 0.022)
    // Curved V-breakwater forward of Turret 1.
    p.rod(
      ijnMid,
      [5.52, asashioSheer(5.52) + 0.075, 0],
      [4.95, asashioSheer(4.95) + 0.068, s * 0.44],
      0.038,
    )
    // Twin stern depth-charge drop racks with loaded cylindrical depth charges.
    const dcX = -6.48,
      dcZ = s * 0.25,
      dcY = asashioSheer(dcX)
    p.box(ijnDark, dcX, dcY + 0.09, dcZ, 0.68, 0.14, 0.15)
    p.box(ijnMid, dcX, dcY + 0.17, dcZ, 0.72, 0.026, 0.17)
    for (const dx of [-0.2, 0, 0.2])
      p.tube(ijnHull, dcX + dx, dcY + 0.1, dcZ, 0.052, 0.12, 0)
  }
  p.tube(ijnDark, 5.45, 1.01, 0, 0.1, 0.12)
  p.tube(ijnHull, 5.45, 1.08, 0, 0.11, 0.025)
  for (const x of [-prof.halfLength, prof.halfLength])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
}

function asashioQuadTorpedo(p: Parts, x: number, y: number) {
  const { tube, slab, box } = p
  // Cylindrical training base & armored IJN Type 92 quadruple torpedo splinter shield.
  tube(ijnDark, x, y + 0.09, 0, 0.26, 0.18)
  slab(ijnHull, x - 0.06, y + 0.34, 0, 0.68, 0.34, 0.52, 0.08)
  slab(ijnMid, x - 0.06, y + 0.52, 0, 0.62, 0.036, 0.46, 0.06)
  box(ijnDark, x - 0.38, y + 0.34, 0, 0.06, 0.24, 0.44)
  // 4 iconic long 61cm torpedo tubes protruding cleanly from the shield.
  for (const z of [-0.165, -0.055, 0.055, 0.165]) {
    tube(ijnLight, x + 0.12, y + 0.33, z, 0.036, 1.04, Math.PI / 2)
    tube(ijnDark, x + 0.64, y + 0.33, z, 0.039, 0.04, Math.PI / 2)
    tube(ijnDark, x - 0.39, y + 0.33, z, 0.04, 0.035, Math.PI / 2)
  }
}

function asashioSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  // Compact tall angular IJN bridge tower straddling the forecastle break.
  slab(ijnHull, 2.22, 1.06, 0, 1.52, 0.54, 0.94, 0.14)
  slab(ijnLino, 2.22, 1.34, 0, 1.58, 0.04, 1.0, 0.14)
  slab(ijnHull, 2.32, 1.56, 0, 1.16, 0.42, 0.84, 0.12)
  slab(ijnMid, 2.32, 1.78, 0, 1.24, 0.04, 0.94, 0.12)
  // Upper faceted compass bridge with dark angled windows & canvas wing bulwarks.
  slab(ijnHull, 2.36, 1.98, 0, 0.84, 0.36, 0.72, 0.11)
  slab(glass, 2.38, 2.04, 0, 0.86, 0.09, 0.74, 0.11)
  slab(ijnMid, 2.36, 2.17, 0, 0.92, 0.04, 0.8, 0.11)
  // Bridge wings with light canvas dodgers.
  box(ijnMid, 2.48, 1.92, 0, 0.42, 0.1, 1.16)
  for (const s of sides) {
    box(ijnLight, 2.48, 2.02, s * 0.56, 0.4, 0.11, 0.06)
    tube(ijnDark, 2.5, 2.1, s * 0.52, 0.035, 0.1)
  }
  // Type 94 director & optical rangefinder atop bridge tower.
  tube(ijnMid, 2.26, 2.28, 0, 0.16, 0.2)
  slab(ijnHull, 2.26, 2.44, 0, 0.34, 0.18, 0.38, 0.06)
  tube(ijnLight, 2.26, 2.46, 0, 0.028, 0.56, Math.PI / 2)

  // Compact IJN tripod foremast directly behind bridge.
  tube(ijnMid, 1.58, 2.55, 0, 0.055, 2.35, 0.04, 0.028)
  for (const s of sides) {
    rod(ijnMid, [1.44, 1.36, s * 0.28], [1.62, 3.02, 0], 0.026)
    rod(ijnDark, [1.62, 3.24, s * 0.58], [1.64, 3.68, 0], 0.008)
  }
  // Crow's nest lookout & signal yardarm.
  tube(ijnHull, 1.62, 2.86, 0, 0.14, 0.14)
  box(ijnDark, 1.62, 3.24, 0, 0.04, 0.032, 1.18)
  box(ijnLight, 1.72, 3.44, 0, 0.12, 0.09, 0.22)

  // Twin sloped chunky IJN funnels with angled black caps & steam pipes.
  for (const [fx, hScale] of [
    [0.68, 1.0],
    [-1.62, 0.94],
  ]) {
    slab(ijnMid, fx, 0.84, 0, 0.94, 0.4, 0.72, 0.16)
    for (const [h, sc, dep, col] of [
      [1.36 * hScale, 1.0, 0.76 * hScale, ijnHull],
      [1.82 * hScale, 1.05, 0.18, ijnDark],
      [1.94 * hScale, 0.9, 0.04, 0x0c1014],
    ]) {
      const stack = new T.CylinderGeometry(0.25 * sc, 0.28 * sc, dep, 22)
      stack.scale(1.42, 1, 0.88)
      p.add(stack, col, fx - (h - 0.85) * 0.14, h, 0, 0, 0, 0.14)
    }
    // Rim lip & vertical steam pipes.
    for (const s of sides) {
      rod(
        ijnLight,
        [fx + 0.3, 1.02, s * 0.19],
        [fx + 0.16, 1.82 * hScale, s * 0.19],
        0.024,
      )
      rod(
        ijnDark,
        [fx - 0.34, 1.02, s * 0.16],
        [fx - 0.48, 1.78 * hScale, s * 0.16],
        0.022,
      )
    }
  }

  // 2 iconic quadruple 61cm Type 92 torpedo tube mounts on centerline.
  asashioQuadTorpedo(p, -0.48, 0.64)
  asashioQuadTorpedo(p, -2.52, 0.64)
  // Spare torpedo reload lockers flanking forward waist deck.
  for (const s of sides) {
    box(ijnMid, 0.48, 0.82, s * 0.56, 0.86, 0.24, 0.2)
    // Stowed ship's cutters on midships davits.
    const bx = -0.05,
      bz = s * 0.63
    box(ijnDark, bx - 0.18, 0.92, bz, 0.036, 0.1, 0.18)
    box(ijnDark, bx + 0.18, 0.92, bz, 0.036, 0.1, 0.18)
    slab(ijnHull, bx, 1.0, bz, 0.54, 0.1, 0.18, 0.06)
    slab(ijnLight, bx, 1.06, bz, 0.32, 0.05, 0.12, 0.03)
  }

  // Midships searchlight & twin 25mm Type 96 AA bandstand between forward torpedoes & aft funnel.
  slab(ijnMid, -1.06, 0.88, 0, 0.64, 0.46, 0.92, 0.12)
  slab(ijnDark, -1.06, 1.12, 0, 0.72, 0.04, 1.02, 0.12)
  // Centerline 90cm searchlight on pedestal.
  tube(ijnDark, -1.06, 1.28, 0, 0.08, 0.28)
  tube(ijnLight, -1.06, 1.46, 0, 0.1, 0.16, Math.PI / 2)
  // Twin 25mm Type 96 AA mounts flanking the searchlight platform.
  for (const s of sides) {
    const az = s * 0.42
    tube(ijnMid, -1.06, 1.2, az, 0.12, 0.14)
    box(ijnHull, -1.06, 1.3, az, 0.18, 0.12, 0.16)
    for (const dx of [-0.035, 0.035])
      rod(
        ijnDark,
        [-1.06 + dx, 1.32, az],
        [-1.06 + dx, 1.52, az + s * 0.26],
        0.015,
      )
  }

  // Compact aft deckhouse supporting superfiring X turret + compact aft tripod mast.
  slab(ijnHull, -3.65, 0.88, 0, 1.34, 0.46, 0.88, 0.16)
  slab(ijnMid, -3.65, 1.12, 0, 1.4, 0.036, 0.94, 0.16)
  // Compact aft mast ahead of X turret.
  tube(ijnMid, -2.92, 2.02, 0, 0.04, 1.88, -0.04, 0.02)
  for (const s of sides) {
    rod(ijnMid, [-2.98, 1.14, s * 0.2], [-2.9, 2.48, 0], 0.018)
  }
  box(ijnDark, -2.9, 2.52, 0, 0.032, 0.028, 0.86)
}

export function asashio(): ShipModel {
  const mat = navalFinish('asashio')
  const root = new T.Group()
  const p = pieces(mat, 1.7, asashioSheer, 13.96, 0.22)
  buildAsashioHull(p)
  asashioSuperstructure(p)
  // Stern ensign staff with clean non-political blue/white/crimson maritime pennant.
  p.tube(ijnMid, -6.92, 1.12, 0, 0.018, 0.92)
  p.box(0x214a7a, -7.14, 1.44, 0, 0.42, 0.24, 0.016)
  p.box(ijnLight, -7.14, 1.44, 0, 0.42, 0.075, 0.019)
  p.box(0x9a3030, -7.14, 1.44, 0, 0.42, 0.028, 0.021)
  root.add(p.build())

  // 3 twin 12.7cm Type C gun turrets (1 fore, 2 superfiring aft) matching SHIP_STATS.asashio.
  const specs: [number, number, boolean][] = [
    [4.38, 0.92, true],
    [-3.65, 1.13, false],
    [-5.32, 0.645, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const built = buildTwinTurret({
      mat,
      beamSpan: 1.7,
      sheerFn: asashioSheer,
      lengthSpan: 13.96,
      waterlineOffset: 0.22,
      hullCol: ijnHull,
      midCol: ijnMid,
      roofCol: ijnDark,
      darkCol: ijnDark,
      accentCol: ijnLight,
      baseRadius: 0.42,
      baseHeight: 0.14,
      profile: [
        [-0.56, 0.3],
        [-0.42, 0.41],
        [0.24, 0.41],
        [0.46, 0.3],
        [0.46, -0.3],
        [0.24, -0.41],
        [-0.42, -0.41],
        [-0.56, -0.3],
      ],
      topScaleX: 0.88,
      topOffsetX: -0.04,
      topScaleZ: 0.88,
      houseBaseY: 0.16,
      houseTopY: 0.49,
      roofL: 0.86,
      roofW: 0.72,
      roofX: -0.07,
      roofCorner: 0.14,
      postwarRoundCap: false,
      pivotX: 0.42,
      pivotY: 0.3,
      barrelSpread: 0.17,
      mantletW: 0.16,
      mantletH: 0.22,
      bagCenterX: 0.04,
      bagLen: 0.18,
      bagR: 0.082,
      bagTip: 0.062,
      // Continuous breech starting at -0.14 keeps -0.42 recoil inside gunhouse with zero gap.
      barrelSegments: [
        [0.22, 0.72, 0.056, 0.048, ijnMid],
        [0.59, 0.034, 0.054, 0.054, ijnDark],
        [0.94, 0.68, 0.044, 0.034, ijnHull],
        [1.28, 0.028, 0.038, 0.038, ijnLight],
        [1.295, 0.008, 0.026, 0.026, 0x0e1215],
      ],
      muzzleX: 1.28,
    })
    built.group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    built.group.rotation.y = restYaw
    root.add(built.group)
    return {
      obj: built.group,
      guns: built.guns,
      barrelObjs: built.barrelObjs,
      restYaw,
      arcLimit: 2.2,
      muzzle: built.muzzle,
      barrels: built.barrels,
      fore,
    }
  })

  return { root, turrets, scoutPos: [0, 1.8, 0] }
}

// ---------------------------------------------------------------------------
// IJN Mizuho (1939 seaplane tender)
// True scale: 192.5m -> 22.78u (x in [-11.39, +11.39]), maxHalfBeam 1.13u
// ---------------------------------------------------------------------------
const MIZ_DECK = 1.02
const MIZ_ROOF = 1.77

function buildMizuhoHull(p: Parts) {
  const prof = HULL_PROFILES.mizuho
  const st = prof.stations
  const hull: number[] = [],
    deck: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = mizuhoSheer(x)
    const y = [prof.bottomY, -0.02, sy * 0.48, sy - 0.05, sy][j]
    const bowT = Math.max(0, x / prof.halfLength)
    const rake = (prof.rakeTop - y) * Math.pow(bowT, prof.rakePow)
    const flare =
      1 + 0.06 * Math.pow(Math.max(0, (x - 5) / 6.39), 2) * (j >= 3 ? 1 : 0)
    const beam =
      width(x, st) * [prof.bottomBeamMult, 0.938, 0.985, 1, 0.985][j] * flare
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.42))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        quad(
          deck,
          point(x, s, 4),
          point(X, s, 4),
          [X, mizuhoSheer(X), 0],
          [x, mizuhoSheer(x), 0],
        )
        const rail = (u: number, h: number): Pt => [
          u,
          mizuhoSheer(u) + h,
          width(u, st) * s * 0.965,
        ]
        p.rod(ijnMid, rail(x, 0.008), rail(X, 0.008), 0.018)
        // The seaplane deck stays open at the sides, so guard rails stop at the hangar door.
        if (x >= -2.41) {
          p.rod(ijnMid, rail(x, -0.03), rail(x, 0.1), 0.008)
          p.rod(ijnLight, rail(x, 0.095), rail(X, 0.095), 0.007)
        }
      }
    }
    for (const x of [-10.9, -8.3, 1.8, 6.6, 9.3]) {
      const z = s * (width(x, st) - 0.11)
      const sy = mizuhoSheer(x)
      p.box(ijnDark, x, sy + 0.02, z, 0.18, 0.04, 0.09)
      for (const dx of [-0.045, 0.045])
        p.tube(ijnDark, x + dx, sy + 0.065, z, 0.024, 0.07)
    }
    // Bow anchors, chains and breakwater.
    const az = width(9.8, st) * s
    p.rod(ijnDark, [9.62, 1.02, az], [9.98, 0.72, az - 0.06 * s], 0.03)
    p.rod(
      ijnMid,
      [9.72, 0.7, az + 0.012 * s],
      [10.06, 0.8, az - 0.1 * s],
      0.034,
    )
    p.rod(
      ijnDark,
      [9.05, mizuhoSheer(9.05) + 0.03, s * 0.18],
      [10.2, mizuhoSheer(10.2) + 0.03, s * 0.12],
      0.024,
    )
    p.rod(
      ijnMid,
      [9.25, mizuhoSheer(9.25) + 0.06, 0],
      [8.75, mizuhoSheer(8.75) + 0.06, s * 0.52],
      0.045,
    )
  }
  p.tube(ijnDark, 9.55, mizuhoSheer(9.55) + 0.06, 0, 0.1, 0.12)
  p.tube(ijnHull, 9.55, mizuhoSheer(9.55) + 0.13, 0, 0.11, 0.025)
  for (const x of [-prof.halfLength, prof.halfLength])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
}

// Twin or triple 25mm Type 96 mount in a low splinter tub, trained outboard.
function mizuhoTwin25(
  p: Parts,
  x: number,
  y: number,
  z: number,
  triple = false,
) {
  const s = Math.sign(z) || 1
  p.tube(ijnMid, x, y + 0.05, z, triple ? 0.2 : 0.16, 0.1)
  p.tube(ijnDark, x, y + 0.11, z, 0.05, 0.12)
  p.box(ijnHull, x, y + 0.18, z, triple ? 0.21 : 0.16, 0.1, 0.12)
  const offsets = triple ? [-0.044, 0, 0.044] : [-0.032, 0.032]
  for (const dx of offsets)
    p.rod(
      ijnDark,
      [x + dx, y + 0.2, z],
      [x + dx, y + 0.38, z + s * 0.24],
      0.013,
    )
}

// Simplified twin-float reconnaissance seaplane on its deck trolley, nose toward the bow.
function mizuhoFloatplane(p: Parts, x: number, z: number, folded: boolean) {
  const { box, tube, rod } = p
  const y = MIZ_DECK + 0.38
  tube(seaplaneGreen, x - 0.06, y, z, 0.035, 0.94, -Math.PI / 2, 0.088)
  tube(ijnDark, x + 0.45, y, z, 0.092, 0.1, -Math.PI / 2)
  box(ijnLight, x + 0.52, y, z, 0.014, 0.34, 0.03)
  box(glass, x + 0.06, y + 0.09, z, 0.38, 0.075, 0.09)
  box(seaplaneGreen, x - 0.47, y + 0.02, z, 0.15, 0.022, 0.42)
  box(seaplaneGreen, x - 0.48, y + 0.12, z, 0.15, 0.2, 0.024)
  if (folded) {
    box(seaplaneGreen, x + 0.1, y - 0.02, z, 0.29, 0.032, 0.42)
    for (const s of sides)
      box(
        seaplaneGreen,
        x + 0.1,
        y + 0.17,
        z + s * 0.17,
        0.27,
        0.4,
        0.026,
        -s * 0.2,
      )
  } else {
    box(seaplaneGreen, x + 0.1, y - 0.02, z, 0.29, 0.032, 1.3)
    for (const s of sides)
      box(0xc9a13b, x + 0.23, y - 0.018, z + s * 0.32, 0.03, 0.036, 0.4)
  }
  for (const s of sides) {
    const fz = z + s * 0.16
    tube(ijnLight, x + 0.05, y - 0.22, fz, 0.03, 0.9, -Math.PI / 2, 0.055)
    for (const dx of [-0.12, 0.22])
      rod(ijnMid, [x + dx, y - 0.18, fz], [x + dx, y - 0.02, z + s * 0.1], 0.011)
  }
  box(ijnDark, x + 0.04, MIZ_DECK + 0.075, z, 0.5, 0.045, 0.42)
}

function mizuhoSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  const d = MIZ_DECK

  // Forward deckhouse carrying the superfiring mount, then the compact four-level bridge.
  slab(ijnHull, 4.75, d + 0.23, 0, 3.5, 0.46, 1.22, 0.2)
  slab(ijnLino, 4.75, d + 0.475, 0, 3.56, 0.03, 1.28, 0.2)
  slab(ijnHull, 4.3, 1.68, 0, 1.5, 0.38, 0.88, 0.15)
  slab(ijnMid, 4.3, 1.885, 0, 1.58, 0.035, 0.98, 0.15)
  slab(ijnHull, 4.34, 2.07, 0, 1.24, 0.36, 0.76, 0.14)
  slab(ijnMid, 4.36, 2.26, 0, 1.32, 0.035, 0.86, 0.14)
  slab(ijnHull, 4.4, 2.43, 0, 0.94, 0.32, 0.66, 0.13)
  slab(glass, 4.42, 2.49, 0, 0.95, 0.1, 0.67, 0.13)
  slab(ijnMid, 4.4, 2.61, 0, 1.02, 0.035, 0.74, 0.13)
  box(ijnMid, 4.46, 2.27, 0, 0.44, 0.07, 1.2)
  tube(ijnMid, 4.26, 2.7, 0, 0.16, 0.16)
  slab(ijnHull, 4.26, 2.85, 0, 0.34, 0.17, 0.36, 0.06)
  rod(ijnLight, [4.28, 2.87, -0.34], [4.28, 2.87, 0.34], 0.028)
  for (const s of sides) {
    box(ijnLight, 4.46, 2.35, s * 0.58, 0.42, 0.11, 0.04)
    tube(ijnDark, 4.5, 2.42, s * 0.5, 0.035, 0.12)
    for (const x of [3.85, 4.2, 4.55, 4.9])
      box(glass, x, 1.72, s * 0.447, 0.09, 0.09, 0.02)
    for (const x of [3.7, 4.5]) box(ijnDark, x, d + 0.2, s * 0.62, 0.15, 0.3, 0.02)
    mizuhoTwin25(p, 3.2, d, s * 0.88)
  }

  // Tripod foremast behind the bridge.
  tube(ijnMid, 3.28, 3.0, 0, 0.055, 3.0, 0, 0.026)
  for (const s of sides) {
    rod(ijnMid, [2.8, MIZ_ROOF, s * 0.32], [3.27, 3.5, 0], 0.026)
    rod(ijnDark, [3.28, 3.85, s * 0.58], [3.28, 4.35, 0], 0.008)
  }
  tube(ijnHull, 3.28, 3.42, 0, 0.14, 0.14)
  box(ijnDark, 3.28, 3.85, 0, 0.04, 0.032, 1.18)

  // Low midships hangar with a wide door opening aft onto the seaplane deck.
  slab(ijnHull, 0.2, d + 0.36, 0, 5.4, 0.72, 1.58, 0.16)
  slab(ijnMid, 0.2, MIZ_ROOF - 0.015, 0, 5.46, 0.03, 1.64, 0.16)
  box(0x0e1318, -2.53, d + 0.3, 0, 0.03, 0.56, 1.06)
  box(ijnMid, -2.55, d + 0.6, 0, 0.07, 0.06, 1.2)
  for (const s of sides) {
    box(ijnMid, -2.55, d + 0.3, s * 0.56, 0.07, 0.6, 0.06)
    // Partly rolled door panels and overhead track lamps.
    box(ijnLight, -2.555, d + 0.52, s * 0.27, 0.03, 0.1, 0.44)
    for (const x of [-2.0, -1.2, -0.4, 0.4]) {
      box(ijnMid, x, d + 0.42, s * 0.8, 0.42, 0.2, 0.03)
      for (const dy of [-0.05, 0, 0.05])
        box(ijnDark, x, d + 0.42 + dy, s * 0.82, 0.38, 0.018, 0.02)
    }

    // Compact diesel exhausts tucked against the hangar sides, leaning outboard.
    const tilt = s * 0.3
    const stack = (color: number, along: number, r: number, h: number) => {
      const g = new T.CylinderGeometry(r * 0.94, r, h, 20)
      g.scale(1.7, 1, 0.9)
      p.add(
        g,
        color,
        1.95,
        2.08 + along * Math.cos(tilt),
        s * 0.6 + along * Math.sin(tilt),
        tilt,
      )
    }
    stack(ijnHull, 0, 0.14, 0.86)
    stack(ijnMid, 0.18, 0.147, 0.05)
    stack(ijnDark, 0.42, 0.147, 0.14)
    stack(0x0c1014, 0.495, 0.12, 0.02)
    slab(ijnMid, 1.95, MIZ_ROOF + 0.05, s * 0.52, 0.66, 0.12, 0.4, 0.08)

    mizuhoTwin25(p, 0.3, MIZ_ROOF, s * 0.6)
    mizuhoTwin25(p, 1.1, MIZ_ROOF, s * 0.6)

    // Ship's boats on davits beside the hangar.
    for (const x of [-0.9, 0.55]) {
      const z = s * 0.96
      for (const dx of [-0.26, 0.26])
        rod(ijnMid, [x + dx, d, z - s * 0.08], [x + dx, d + 0.34, z], 0.014)
      slab(ijnHull, x, d + 0.17, z, 0.74, 0.11, 0.17, 0.07)
      slab(ijnLight, x, d + 0.24, z, 0.5, 0.035, 0.12, 0.04)
    }
  }

  // Trolley rails from the hangar door over two turntables, with a cross track to the catapults.
  for (const x of [-5.9, -9.3]) {
    tube(ijnMid, x, d + 0.008, 0, 0.55, 0.026)
    tube(ijnDark, x, d + 0.014, 0, 0.5, 0.026)
  }
  for (const s of sides) {
    box(ijnLight, -6.45, d + 0.026, s * 0.16, 7.8, 0.028, 0.026)
    box(ijnLight, -5.9 + s * 0.16, d + 0.026, 0, 0.026, 0.028, 1.96)
  }
  box(ijnDark, -9.3, d + 0.05, 0, 0.56, 0.04, 0.24)

  // Side catapults on sponsons, angled outboard toward the bow.
  for (const s of sides) {
    const aft: Pt = [-5.5, d + 0.2, s * 1.06],
      fore: Pt = [-3.1, d + 0.2, s * 1.26]
    const at = (t: number, lift: number, dz: number): Pt => [
      T.MathUtils.lerp(aft[0], fore[0], t),
      aft[1] + lift,
      T.MathUtils.lerp(aft[2], fore[2], t) + dz,
    ]
    slab(ijnHull, -4.3, d - 0.07, s * 1.08, 1.2, 0.14, 0.54, 0.16)
    tube(ijnMid, -4.3, d + 0.08, s * 1.16, 0.17, 0.18)
    for (const dz of [-0.07, 0.07]) {
      rod(ijnMid, at(0, 0, dz), at(1, 0, dz), 0.016)
      rod(ijnLight, at(0, 0.11, dz), at(1, 0.11, dz), 0.018)
      for (let i = 0; i < 10; i++)
        rod(
          ijnMid,
          at(i / 10, i % 2 ? 0 : 0.11, dz),
          at((i + 1) / 10, i % 2 ? 0.11 : 0, dz),
          0.01,
        )
    }
    for (let i = 0; i <= 8; i++)
      rod(ijnDark, at(i / 8, 0.11, -0.07), at(i / 8, 0.11, 0.07), 0.013)
    const [cx, cy, cz] = at(0.14, 0.16, 0)
    box(ijnDark, cx, cy, cz, 0.3, 0.05, 0.13)
  }

  // Stern crane gantry astride the rails: derrick aft, goosenecks for hoisting over each side.
  const gx = -7.5
  for (const s of sides) {
    box(ijnHull, gx, d + 0.8, s * 0.84, 0.22, 1.6, 0.17)
    rod(ijnMid, [gx - 0.5, d, s * 0.84], [gx, d + 1.2, s * 0.84], 0.034)
    rod(ijnMid, [gx, d + 1.2, s * 0.8], [gx, d + 1.6, s * 0.4], 0.03)
    rod(ijnHull, [gx, d + 1.0, s * 0.92], [gx + 0.5, d + 1.72, s * 1.24], 0.034)
    rod(ijnHull, [gx + 0.5, d + 1.72, s * 1.24], [gx + 0.9, d + 1.68, s * 1.5], 0.026)
    rod(ijnDark, [gx + 0.9, d + 1.68, s * 1.5], [gx + 0.9, d + 1.2, s * 1.5], 0.008)
    tube(ijnDark, gx + 0.9, d + 1.18, s * 1.5, 0.035, 0.05)
    mizuhoTwin25(p, gx, d + 1.72, s * 0.72)
    mizuhoTwin25(p, -10.7, d, s * 0.72)
  }
  slab(ijnMid, gx, d + 1.66, 0, 0.46, 0.12, 1.94, 0.12)
  tube(ijnMid, gx, d + 2.4, 0, 0.045, 1.4, 0, 0.022)
  box(ijnDark, gx, d + 2.85, 0, 0.03, 0.028, 0.8)
  tube(ijnLight, gx + 0.1, d + 1.84, 0, 0.09, 0.14, Math.PI / 2)
  const boom: Pt = [gx - 0.14, d + 1.78, 0],
    tip: Pt = [-11.0, d + 2.38, 0]
  for (const s of sides) {
    const foot: Pt = [boom[0], boom[1], s * 0.13]
    rod(ijnHull, foot, tip, 0.028)
    for (let i = 0; i < 9; i++) {
      const cut = (t: number, z: number): Pt => [
        T.MathUtils.lerp(boom[0], tip[0], t),
        T.MathUtils.lerp(boom[1], tip[1], t),
        z * (1 - t),
      ]
      rod(ijnMid, cut(i / 9, s * 0.13), cut((i + 1) / 9, -s * 0.13), 0.011)
    }
  }
  rod(ijnDark, [gx, d + 2.95, 0], tip, 0.01)
  rod(ijnDark, tip, [tip[0], tip[1] - 0.5, 0], 0.009)
  tube(ijnMid, tip[0], tip[1] - 0.53, 0, 0.045, 0.07)

  mizuhoFloatplane(p, -3.95, -0.42, true)
  mizuhoFloatplane(p, -3.95, 0.42, true)
  mizuhoFloatplane(p, -5.9, 0, false)
}

export function mizuho(): ShipModel {
  const mat = navalFinish('mizuho')
  const root = new T.Group()
  const p = pieces(mat, 2.36, mizuhoSheer, 22.78, 0.24)
  buildMizuhoHull(p)
  mizuhoSuperstructure(p)
  // Plain blue-and-white naval ensign, no emblems.
  p.tube(ijnMid, -11.24, 1.5, 0, 0.018, 0.96)
  p.box(0x214a7a, -11.47, 1.84, 0, 0.44, 0.25, 0.016)
  p.box(ijnLight, -11.47, 1.84, 0, 0.442, 0.075, 0.019)
  root.add(p.build())

  // 3 twin 12.7cm mounts: 2 superfiring forward, 1 on the hangar roof over the seaplane deck.
  const specs: [number, number, boolean][] = [
    [7.45, 1.05, true],
    [5.85, 1.5, true],
    [-1.55, MIZ_ROOF - 0.01, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const built = buildTwinTurret({
      mat,
      beamSpan: 2.36,
      sheerFn: mizuhoSheer,
      lengthSpan: 22.78,
      waterlineOffset: 0.24,
      hullCol: ijnHull,
      midCol: ijnMid,
      roofCol: ijnDark,
      darkCol: ijnDark,
      accentCol: ijnLight,
      baseRadius: 0.41,
      baseHeight: 0.14,
      profile: [
        [-0.54, 0.26],
        [-0.4, 0.38],
        [0.26, 0.38],
        [0.45, 0.28],
        [0.45, -0.28],
        [0.26, -0.38],
        [-0.4, -0.38],
        [-0.54, -0.26],
      ],
      topScaleX: 0.86,
      topOffsetX: -0.05,
      topScaleZ: 0.86,
      houseBaseY: 0.16,
      houseTopY: 0.5,
      roofL: 0.8,
      roofW: 0.64,
      roofX: -0.08,
      roofCorner: 0.13,
      postwarRoundCap: false,
      pivotX: 0.41,
      pivotY: 0.31,
      barrelSpread: 0.15,
      mantletW: 0.15,
      mantletH: 0.22,
      bagCenterX: 0.04,
      bagLen: 0.18,
      bagR: 0.08,
      bagTip: 0.06,
      // The breech runs back to -0.14, so a -0.42 recoil never opens a gap at the blast bag.
      barrelSegments: [
        [0.2, 0.68, 0.055, 0.047, ijnMid],
        [0.54, 0.034, 0.053, 0.053, ijnDark],
        [0.82, 0.56, 0.043, 0.034, ijnHull],
        [1.1, 0.028, 0.038, 0.038, ijnLight],
        [1.115, 0.008, 0.026, 0.026, 0x0e1215],
      ],
      muzzleX: 1.1,
    })
    built.group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    built.group.rotation.y = restYaw
    root.add(built.group)
    return {
      obj: built.group,
      guns: built.guns,
      barrelObjs: built.barrelObjs,
      restYaw,
      arcLimit: 2.1,
      muzzle: built.muzzle,
      barrels: built.barrels,
      fore,
    }
  })

  // The player's scout waits on the stern turntable, clear of the gantry.
  return { root, turrets, scoutPos: [-9.3, 1.45, 0] }
}

// ---------------------------------------------------------------------------
// IJN Fusō (1944 rebuilt battleship)
// True scale: 212.75m -> 25.21u (x in [-12.605, +12.605]), maxBeam 3.93u,
// waterlineHalfBeam 1.92u, maxKeelDepth -1.15u, deckY 1.25u, topY ~7.4u
// ---------------------------------------------------------------------------
function buildFusoHull(p: Parts) {
  const prof = HULL_PROFILES.fuso
  const st = prof.stations
  const L = prof.halfLength
  const hull: number[] = [],
    deck: number[] = [],
    waterway: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = fusoSheer(x)
    const y = [prof.bottomY, -0.02, sy * 0.48, sy - 0.06, sy][j]
    const rake =
      (prof.rakeTop - y) * Math.pow(Math.max(0, x / L), prof.rakePow)
    // Full anti-torpedo bulge at the midship waterline (1.92 / 1.965 = 0.977) with graceful IJN bow flare.
    const flare =
      1 - [0, 0.11, 0.06, 0, 0][j] * smoothstep01(6.8, 11.4, x)
    const beam =
      width(x, st) * [prof.bottomBeamMult, 0.977, 0.996, 1, 0.985][j] * flare
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  const inner = (x: number, s: number): Pt => {
    const edge = point(x, s, 4)
    return [edge[0], edge[1], s * Math.max(0, Math.abs(edge[2]) - 0.08)]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.46))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        const e0 = inner(x, s),
          e1 = inner(X, s)
        quad(waterway, point(x, s, 4), point(X, s, 4), e1, e0)
        quad(deck, e0, e1, [e1[0], e1[1], 0], [e0[0], e0[1], 0])
        const rail = (u: number, h: number): Pt => {
          const e = point(u, s, 4)
          return [e[0], e[1] + h, e[2] * 0.985]
        }
        p.rod(ijnMid, rail(x, -0.04), rail(x, 0.145), 0.01)
        p.rod(ijnMid, rail(x, 0.01), rail(X, 0.01), 0.024)
        for (const h of [0.075, 0.14])
          p.rod(ijnLight, rail(x, h), rail(X, h), 0.008)
      }
    }
    // Bollards along forecastle, waist and quarterdeck.
    for (const x of [-11.5, -9.8, -7.8, -5.0, -0.4, 2.8, 5.8, 7.8, 9.6, 10.9]) {
      const z = s * (width(x, st) - 0.18)
      const sy = fusoSheer(x)
      p.box(ijnMid, x, sy + 0.028, z, 0.26, 0.055, 0.14)
      for (const dx of [-0.07, 0.07])
        p.tube(ijnDark, x + dx, sy + 0.095, z, 0.038, 0.11)
    }
    // Bow hawsepipes, stockless anchors, twin chain runs and capstans.
    const az = (width(11.15, st) - 0.01) * s
    p.rod(ijnDark, [10.92, 1.18, az], [11.28, 0.84, az - 0.05 * s], 0.038)
    p.rod(
      ijnMid,
      [11.02, 0.8, az + 0.02 * s],
      [11.48, 0.93, az - 0.13 * s],
      0.046,
    )
    p.rod(
      ijnDark,
      [10.45, fusoSheer(10.45) + 0.04, s * 0.3],
      [11.55, fusoSheer(11.55) + 0.04, s * 0.18],
      0.036,
    )
    p.tube(ijnDark, 10.45, fusoSheer(10.45) + 0.08, s * 0.3, 0.14, 0.16)
    p.tube(ijnHull, 10.45, fusoSheer(10.45) + 0.17, s * 0.3, 0.15, 0.036)
    // V-shaped wave breakwater ahead of Turret 1.
    p.rod(
      ijnMid,
      [10.2, fusoSheer(10.2) + 0.09, 0],
      [9.45, fusoSheer(9.45) + 0.08, s * 0.92],
      0.058,
    )
    p.rod(
      ijnDark,
      [10.2, fusoSheer(10.2) + 0.15, 0],
      [9.45, fusoSheer(9.45) + 0.14, s * 0.92],
      0.022,
    )
    // 14 x 15.2cm (6-inch) single casemate secondary guns (7 per side in recessed hull embrasures).
    for (const [cx, lead] of [
      [5.15, 0.22],
      [3.85, 0.14],
      [2.55, 0.06],
      [1.35, 0],
      [-0.55, -0.04],
      [-1.95, -0.1],
      [-4.15, -0.18],
    ]) {
      const cz = s * (width(cx, st) - 0.04)
      const cy = 0.92
      p.box(ijnDark, cx, cy, cz, 0.34, 0.26, 0.14)
      p.tube(ijnHull, cx, cy, cz + s * 0.02, 0.115, 0.23)
      const tipX = cx + Math.sin(lead) * 0.56
      const tipZ = cz + s * Math.cos(lead) * 0.56
      p.rod(ijnMid, [cx, cy + 0.01, cz], [cx + Math.sin(lead) * 0.24, cy + 0.04, cz + s * Math.cos(lead) * 0.24], 0.033)
      p.rod(ijnDark, [cx, cy + 0.01, cz], [tipX, cy + 0.09, tipZ], 0.022)
    }
  }
  // Stern capstan & deck hatch on quarterdeck.
  p.tube(ijnDark, -12.15, fusoSheer(-12.15) + 0.09, 0, 0.15, 0.16)
  p.tube(ijnHull, -12.15, fusoSheer(-12.15) + 0.18, 0, 0.16, 0.035)
  p.box(ijnMid, -10.35, fusoSheer(-10.35) + 0.045, 0, 0.48, 0.09, 0.44)
  for (const x of [-L, L])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
  p.surface(waterway, 0, ijnMid)
}

// Twin 12.7cm/40 Type 89 dual-purpose HA gun mount with angular IJN splinter shield.
function fusoTwin127(
  p: Parts,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const at = (lx: number, ly: number, lz: number): Pt => [
    x + lx * c - lz * sn,
    y + ly,
    z + lx * sn + lz * c,
  ]
  p.tube(ijnMid, x, y + 0.08, z, 0.28, 0.16)
  p.tube(ijnDark, x, y + 0.17, z, 0.26, 0.04)
  const shell = new T.Shape(
    (
      [
        [-0.28, 0],
        [0.24, 0],
        [0.24, 0.14],
        [0.1, 0.36],
        [-0.26, 0.36],
        [-0.28, 0.28],
      ] as [number, number][]
    ).map(([u, v]) => new T.Vector2(u, v)),
  )
  const shield = new T.ExtrudeGeometry(shell, {
    depth: 0.44,
    bevelSegments: 1,
    bevelThickness: 0.01,
    bevelSize: 0.01,
  }).translate(0, 0, -0.22)
  p.add(shield, ijnHull, x, y + 0.19, z, 0, -yaw)
  const [rx, ry, rz] = at(-0.07, 0.56, 0)
  p.add(new T.BoxGeometry(0.36, 0.022, 0.42), ijnDark, rx, ry, rz, 0, -yaw)
  for (const dz of [-0.095, 0.095]) {
    p.rod(ijnMid, at(0.18, 0.38, dz), at(0.42, 0.5, dz), 0.036)
    p.rod(ijnDark, at(0.36, 0.47, dz), at(0.84, 0.72, dz), 0.024)
  }
}

// Fusō's signature 10-level towering stacked pagoda foremast (deck 1.25 -> topY 7.40).
// Centered around x = 4.18 between Turret 2 (+6.4) and Turret 3 (+0.6).
function fusoPagoda(p: Parts) {
  const { box, tube, slab, rod } = p

  // Helper to paint wrap-around glazed bridge windows with fine vertical steel mullions.
  const glaze = (x: number, top: number, l: number, w: number, corner: number) => {
    const wy = top - 0.14,
      wh = 0.115
    slab(glass, x, wy, 0, l + 0.022, wh, w + 0.022, corner)
    for (const dy of [-wh / 2 - 0.01, wh / 2 + 0.01])
      slab(ijnMid, x, wy + dy, 0, l + 0.04, 0.018, w + 0.04, corner)
    for (const s of sides) {
      for (let j = 0.18; j < l - 0.16; j += 0.16)
        box(ijnHull, x - l / 2 + j, wy, s * (w / 2 + 0.02), 0.022, wh + 0.025, 0.026)
      for (let j = 0.18; j < w - 0.16; j += 0.16)
        box(ijnHull, x + s * (l / 2 + 0.02), wy, -w / 2 + j, 0.026, wh + 0.025, 0.022)
    }
  }

  // Helper to add overhanging platform railings & angled underneath bracket struts.
  const deckRim = (
    x: number,
    y: number,
    l: number,
    w: number,
    strutDrop: number,
    coreL: number,
    coreW: number,
  ) => {
    for (const s of sides) {
      const z = s * (w / 2 - 0.05)
      rod(ijnLight, [x - l / 2 + 0.12, y + 0.12, z], [x + l / 2 - 0.12, y + 0.12, z], 0.008)
      const n = Math.max(2, Math.round((l - 0.24) / 0.32))
      for (let i = 0; i <= n; i++) {
        const px = x - l / 2 + 0.12 + ((l - 0.24) * i) / n
        rod(ijnMid, [px, y + 0.02, z], [px, y + 0.12, z], 0.008)
      }
      if (strutDrop > 0) {
        for (const sx of [-0.38, 0, 0.38]) {
          rod(
            ijnMid,
            [x + sx * coreL, y - strutDrop, s * (coreW / 2 - 0.02)],
            [x + sx * l, y - 0.01, s * (w / 2 - 0.04)],
            0.015,
          )
        }
      }
    }
  }

  // Level 0: Armored lower pagoda base citadel (clear of Turret 2 rear +5.44 and Turret 3 tips +3.00).
  slab(ijnHull, 4.22, 1.56, 0, 2.04, 0.62, 2.18, 0.28)
  slab(ijnMid, 4.22, 1.89, 0, 2.14, 0.045, 2.3, 0.3)
  deckRim(4.22, 1.89, 2.14, 2.3, 0, 2.04, 2.18)
  for (const s of sides) {
    for (const dx of [-0.62, 0.04, 0.62]) {
      box(ijnDark, 4.22 + dx, 1.56, s * 1.1, 0.14, 0.28, 0.025)
      box(ijnHull, 4.22 + dx, 1.56, s * 1.116, 0.11, 0.25, 0.018)
    }
    box(ijnMid, 3.9, 1.58, s * 1.1, 0.34, 0.22, 0.04)
    for (let j = 0; j < 3; j++)
      box(ijnDark, 3.9, 1.52 + j * 0.055, s * 1.124, 0.3, 0.018, 0.018)
  }

  // Exposed heavy tripod foremast legs piercing visibly up through the stacked pagoda levels.
  tube(ijnMid, 4.14, 3.85, 0, 0.135, 4.02, 0, 0.088)
  for (const s of sides) {
    rod(ijnMid, [3.42, 1.88, s * 0.64], [4.14, 5.82, s * 0.18], 0.052)
    rod(ijnDark, [4.62, 1.88, s * 0.56], [4.26, 4.92, s * 0.22], 0.036)
  }

  // Level 1: Armored conning tower & lower bridge operations gallery.
  slab(ijnHull, 4.3, 2.15, 0, 1.72, 0.52, 1.76, 0.22)
  slab(ijnMid, 4.28, 2.43, 0, 1.92, 0.045, 2.02, 0.24)
  deckRim(4.28, 2.43, 1.92, 2.02, 0.28, 1.72, 1.76)

  // Level 2: Pinched recessed waist core + wide cantilevered pagoda gallery (overhangs fore & aft).
  slab(ijnMid, 4.18, 2.67, 0, 1.38, 0.48, 1.34, 0.18)
  slab(ijnDark, 4.18, 2.93, 0, 1.98, 0.05, 1.96, 0.22)
  deckRim(4.18, 2.93, 1.98, 1.96, 0.36, 1.38, 1.34)
  for (const s of sides) {
    // Aft & fore longitudinal cantilever struts reinforcing the dramatic overhang.
    rod(ijnMid, [3.52, 2.52, s * 0.56], [3.22, 2.91, s * 0.82], 0.018)
    rod(ijnMid, [4.84, 2.52, s * 0.56], [5.14, 2.91, s * 0.82], 0.018)
  }

  // Level 3: Flag bridge (wrap-around glazing + cantilevered lookout wings with canvas dodgers).
  slab(ijnHull, 4.24, 3.18, 0, 1.56, 0.5, 1.52, 0.18)
  slab(ijnMid, 4.24, 3.45, 0, 1.74, 0.048, 1.78, 0.2)
  glaze(4.24, 3.43, 1.56, 1.52, 0.18)
  deckRim(4.24, 3.45, 1.74, 1.78, 0.24, 1.56, 1.52)
  box(ijnMid, 4.44, 3.16, 0, 0.54, 0.08, 2.38)
  for (const s of sides) {
    box(ijnLight, 4.44, 3.26, s * 1.16, 0.52, 0.13, 0.05)
    rod(ijnMid, [4.44, 2.94, s * 0.78], [4.44, 3.14, s * 1.14], 0.018)
    tube(ijnDark, 4.48, 3.35, s * 1.06, 0.036, 0.14)
    tube(ijnLight, 4.52, 3.43, s * 1.06, 0.022, 0.1, Math.PI / 2)
  }

  // Level 4: Signature Fusō aft-stepped searchlight & 25mm AA gallery (juts aft over Turret 3).
  slab(ijnHull, 4.04, 3.69, 0, 1.82, 0.48, 1.56, 0.18)
  slab(ijnMid, 4.04, 3.95, 0, 2.0, 0.048, 1.76, 0.2)
  deckRim(4.04, 3.95, 2.0, 1.76, 0.3, 1.82, 1.56)
  for (const s of sides) {
    // Cantilevered searchlight sponsons + 110cm searchlight drums.
    slab(ijnMid, 3.55, 3.74, s * 0.98, 0.56, 0.06, 0.44, 0.08)
    rod(ijnMid, [3.55, 3.46, s * 0.78], [3.55, 3.72, s * 1.14], 0.016)
    tube(ijnDark, 3.55, 3.84, s * 0.98, 0.08, 0.15)
    tube(ijnLight, 3.55, 3.94, s * 0.98, 0.085, 0.16, Math.PI / 2)
    // Aft corner 25mm AA tubs on the gallery roof.
    mizuhoTwin25(p, 3.32, 3.97, s * 0.68, false)
  }

  // Level 5: Navigation / Compass bridge (wrap-around glazing + upper wings).
  slab(ijnHull, 4.28, 4.2, 0, 1.4, 0.5, 1.38, 0.16)
  slab(ijnMid, 4.28, 4.47, 0, 1.62, 0.048, 1.64, 0.18)
  glaze(4.28, 4.45, 1.4, 1.38, 0.16)
  deckRim(4.28, 4.47, 1.62, 1.64, 0.26, 1.4, 1.38)
  box(ijnMid, 4.42, 4.2, 0, 0.48, 0.07, 2.08)
  for (const s of sides) {
    box(ijnLight, 4.42, 4.29, s * 1.01, 0.46, 0.12, 0.045)
    rod(ijnMid, [4.42, 3.97, s * 0.7], [4.42, 4.18, s * 0.98], 0.016)
    tube(ijnDark, 4.46, 4.37, s * 0.92, 0.032, 0.13)
  }

  // Level 6: Pinched AA command core + wide overhanging octagonal lookout deck.
  slab(ijnMid, 4.18, 4.7, 0, 1.12, 0.46, 1.12, 0.16)
  slab(ijnDark, 4.18, 4.95, 0, 1.54, 0.048, 1.6, 0.24)
  deckRim(4.18, 4.95, 1.54, 1.6, 0.34, 1.12, 1.12)
  for (const s of sides) {
    tube(ijnDark, 4.45, 5.06, s * 0.62, 0.03, 0.16)
    tube(ijnLight, 4.45, 5.16, s * 0.62, 0.055, 0.09, Math.PI / 2)
  }

  // Level 7: Secondary director & forward cantilevered 4.5m rangefinder balcony.
  slab(ijnHull, 4.22, 5.17, 0, 0.96, 0.44, 1.02, 0.14)
  slab(ijnMid, 4.22, 5.41, 0, 1.24, 0.045, 1.3, 0.18)
  deckRim(4.22, 5.41, 1.24, 1.3, 0.28, 0.96, 1.02)
  slab(ijnMid, 4.78, 5.2, 0, 0.42, 0.05, 0.56, 0.08)
  tube(ijnHull, 4.78, 5.3, 0, 0.14, 0.18)
  tube(ijnLight, 4.78, 5.35, 0, 0.032, 0.74, Math.PI / 2)

  // Level 8: Sub-top main fire-control platform & wide braced signal yardarm.
  slab(ijnHull, 4.18, 5.63, 0, 0.8, 0.44, 0.88, 0.14)
  slab(ijnMid, 4.18, 5.87, 0, 1.08, 0.046, 1.14, 0.18)
  deckRim(4.18, 5.87, 1.08, 1.14, 0.26, 0.8, 0.88)
  box(ijnDark, 4.02, 5.58, 0, 0.046, 0.042, 2.24)
  for (const s of sides) {
    rod(ijnDark, [4.02, 5.58, s * 1.08], [3.92, 6.22, 0], 0.01)
    rod(ijnDark, [4.02, 5.58, s * 0.68], [4.18, 5.02, s * 0.54], 0.008)
  }

  // Level 9: Crowning Type 94 main director tower & iconic 10m optical rangefinder arms.
  tube(ijnMid, 4.18, 6.02, 0, 0.34, 0.3)
  slab(ijnHull, 4.18, 6.26, 0, 0.64, 0.28, 0.76, 0.12)
  slab(ijnDark, 4.18, 6.41, 0, 0.58, 0.03, 0.68, 0.1)
  box(glass, 4.5, 6.28, 0, 0.024, 0.08, 0.46)
  // Wide 10m optical rangefinder bar protruding cleanly on both beams.
  p.add(
    new T.CylinderGeometry(0.048, 0.048, 1.52, 12),
    ijnHull,
    4.18,
    6.28,
    0,
    Math.PI / 2,
  )
  for (const s of sides) {
    box(ijnDark, 4.18, 6.28, s * 0.74, 0.12, 0.12, 0.06)
    box(ijnLight, 4.24, 6.28, s * 0.74, 0.02, 0.07, 0.04)
  }

  // Level 10: Type 21 air-search mattress radar & slender topmast spire reaching topY = 7.40.
  tube(ijnDark, 4.22, 6.5, 0, 0.085, 0.18)
  latticeRadar(p, 4.22, 6.76, 0.78, 0.4, ijnMid, ijnLight, ijnDark)
  tube(ijnMid, 3.92, 6.62, 0, 0.042, 1.56, 0, 0.018)
  box(ijnDark, 3.92, 7.04, 0, 0.032, 0.028, 0.96)
  for (const s of sides)
    rod(ijnDark, [3.92, 7.04, s * 0.46], [3.92, 7.36, 0], 0.008)
  // Diagonal signal gaff extending slightly aft near the spire peak.
  rod(ijnDark, [3.92, 6.82, 0], [3.56, 7.22, 0], 0.012)
}

function fusoSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p
  fusoPagoda(p)

  // Single tall raked IJN funnel centered at x = -1.20 between Turret 3 (+0.6) and Turret 4 (-3.0).
  slab(ijnMid, -1.2, 1.62, 0, 1.4, 0.74, 1.34, 0.24)
  slab(ijnDark, -1.2, 2.01, 0, 1.48, 0.045, 1.44, 0.24)
  const fx = -1.2
  const stackX = (y: number) => fx - (y - 2.0) * 0.08
  for (const [y, sc, dep, col] of [
    [2.88, 1.0, 1.72, ijnHull],
    [3.82, 1.04, 0.14, ijnMid],
    [4.12, 1.0, 0.46, ijnHull],
    [4.44, 1.05, 0.22, ijnDark],
    [4.56, 0.88, 0.03, 0x0b0f13],
  ]) {
    const stack = new T.CylinderGeometry(0.42 * sc, 0.45 * sc, dep, 26)
    stack.scale(1.42, 1, 0.88)
    p.add(stack, col, stackX(y), y, 0, 0, 0, 0.08)
  }
  // Horizontal reinforcement bands & exhaust grate bars across funnel mouth.
  for (const y of [2.52, 2.95, 3.38]) {
    const band = new T.CylinderGeometry(0.452, 0.452, 0.026, 26)
    band.scale(1.42, 1, 0.88)
    p.add(band, ijnDark, stackX(y), y, 0, 0, 0, 0.08)
  }
  for (let i = -2; i <= 2; i++)
    box(ijnMid, stackX(4.58) + i * 0.18, 4.59, 0, 0.026, 0.038, 0.68)
  for (const s of sides) {
    // Steam pipes & climbing ladders flanking the single funnel.
    rod(
      ijnLight,
      [stackX(2.1) + 0.52, 2.1, s * 0.24],
      [stackX(4.32) + 0.52, 4.32, s * 0.24],
      0.034,
    )
    rod(
      ijnDark,
      [stackX(2.1) - 0.54, 2.1, s * 0.2],
      [stackX(4.26) - 0.54, 4.26, s * 0.2],
      0.03,
    )
    for (let j = 0; j < 11; j++)
      box(
        ijnLight,
        stackX(2.26 + j * 0.18) - 0.18,
        2.26 + j * 0.18,
        s * 0.41,
        0.2,
        0.015,
        0.02,
      )
    // Mid-funnel cantilevered searchlight & AA sponsons.
    slab(ijnMid, -1.22, 3.16, s * 0.72, 0.72, 0.06, 0.52, 0.1)
    rod(ijnMid, [-1.22, 2.74, s * 0.4], [-1.22, 3.14, s * 0.92], 0.018)
    tube(ijnDark, -1.22, 3.26, s * 0.76, 0.08, 0.15)
    tube(ijnLight, -1.22, 3.36, s * 0.76, 0.082, 0.15, Math.PI / 2)
  }

  // Low aft boat/shelter deckhouse sitting cleanly BELOW Turret 4's stowed aft barrels (y = 1.92..2.12).
  slab(ijnHull, -4.65, 1.41, 0, 1.92, 0.32, 2.04, 0.22)
  slab(ijnMid, -4.65, 1.58, 0, 1.98, 0.04, 2.12, 0.22)

  // Compact aft tripod mainmast & elevated aft fire-control tower at x = -5.56
  // (clear of Turret 4 barrel tips at -5.40 and Turret 5 swept rear at -5.74).
  const mx = -5.56
  tube(ijnMid, mx, 3.55, 0, 0.058, 3.96, 0, 0.028)
  for (const s of sides) {
    rod(ijnMid, [-5.3, 1.58, s * 0.62], [mx, 4.55, s * 0.08], 0.032)
    rod(ijnDark, [mx, 4.95, s * 0.78], [mx, 5.48, 0], 0.009)
  }
  // Elevated aft rangefinder & director platform (starts at y = 2.95, well above max-elevated Turret 4).
  slab(ijnMid, mx + 0.04, 2.98, 0, 0.72, 0.05, 0.88, 0.14)
  slab(ijnHull, mx + 0.04, 3.18, 0, 0.56, 0.36, 0.66, 0.1)
  slab(ijnDark, mx + 0.04, 3.38, 0, 0.62, 0.036, 0.72, 0.1)
  p.add(
    new T.CylinderGeometry(0.036, 0.036, 0.92, 10),
    ijnLight,
    mx + 0.04,
    3.24,
    0,
    Math.PI / 2,
  )
  // Upper aft searchlight nest, yardarm & Type 13 vertical ladder radar masthead.
  slab(ijnMid, mx, 4.14, 0, 0.44, 0.05, 0.56, 0.08)
  tube(ijnLight, mx, 4.28, 0, 0.075, 0.14, Math.PI / 2)
  box(ijnDark, mx, 4.95, 0, 0.042, 0.038, 1.62)
  box(ijnLight, mx - 0.08, 5.36, 0, 0.026, 0.52, 0.12)
  for (let i = 0; i < 5; i++)
    box(ijnDark, mx - 0.08, 5.14 + i * 0.11, 0, 0.032, 0.018, 0.18)

  // 4 x twin 12.7cm Type 89 HA mounts (2 per side), 25mm Type 96 AA tubs, boats & cranes.
  for (const s of sides) {
    // Forward wing 12.7cm HA sponson (clear of pagoda and Turret 3 broadside).
    slab(ijnHull, 2.38, 1.38, s * 1.42, 0.96, 0.24, 0.76, 0.16)
    fusoTwin127(p, 2.38, 1.5, s * 1.42, s * (Math.PI / 2 - 0.18))
    // Midship funnel-flanking 12.7cm HA sponson (clear of Turret 3 and Turret 4 broadsides).
    slab(ijnHull, -1.2, 1.46, s * 1.42, 0.98, 0.4, 0.76, 0.16)
    fusoTwin127(p, -1.2, 1.66, s * 1.42, s * (Math.PI / 2 + 0.06))

    // Dense 1944 25mm Type 96 triple & twin AA mounts across deck edges and shelters.
    mizuhoTwin25(p, 7.45, fusoSheer(7.45), s * 1.24, true)
    mizuhoTwin25(p, 5.35, 1.25, s * 1.56, true)
    mizuhoTwin25(p, 3.25, 1.25, s * 1.58, true)
    mizuhoTwin25(p, -1.2, 2.03, s * 0.68, false)
    mizuhoTwin25(p, -4.35, 1.6, s * 0.86, true)
    mizuhoTwin25(p, -7.85, 1.06, s * 1.34, true)
    mizuhoTwin25(p, -10.45, 1.06, s * 1.14, false)

    // Stowed ship's motor launches flanking the aft shelter deck + lattice boat crane.
    const bx = -4.65,
      bz = s * 1.44
    box(ijnDark, bx - 0.3, 1.33, bz, 0.05, 0.14, 0.28)
    box(ijnDark, bx + 0.3, 1.33, bz, 0.05, 0.14, 0.28)
    slab(ijnHull, bx, 1.45, bz, 0.92, 0.14, 0.28, 0.1)
    slab(ijnLight, bx, 1.54, bz, 0.56, 0.08, 0.18, 0.05)

    // Aft lattice boat-handling derrick crane serving each stowed motor launch (clear of Turret 4 & 12.7cm HA).
    tube(ijnMid, -3.95, 1.8, s * 1.36, 0.068, 0.72)
    rod(ijnHull, [-3.95, 2.14, s * 1.36], [-3.95, 2.62, s * 1.36], 0.028)
    latticeBoom(
      p,
      [-3.95, 2.0, s * 1.36],
      [-5.12, 2.48, s * 1.52],
      ijnMid,
      ijnHull,
      ijnDark,
    )
  }

  // Quarterdeck floatplane handling turntable, rails, stern catapult & port lattice recovery crane.
  const qY = fusoSheer(-11.38)
  tube(ijnMid, -11.38, qY + 0.012, 0, 0.42, 0.024)
  tube(ijnDark, -11.38, qY + 0.018, 0, 0.37, 0.024)
  for (const dz of [-0.14, 0.14])
    box(ijnLight, -11.1, qY + 0.024, dz, 1.7, 0.024, 0.024)

  // Starboard quarterdeck training catapult (clear of Turret 6's stowed centerline barrels).
  const catX = -11.38,
    catZ = 0.5
  tube(ijnMid, catX, qY + 0.14, catZ, 0.2, 0.28)
  tube(ijnDark, catX, qY + 0.29, catZ, 0.22, 0.04)
  for (const dz of [-0.075, 0.075]) {
    box(ijnHull, catX, qY + 0.4, catZ + dz, 1.95, 0.032, 0.032)
    box(ijnMid, catX, qY + 0.31, catZ + dz, 1.8, 0.028, 0.028)
    for (let i = 0; i < 9; i++) {
      const rx = catX - 0.9 + i * 0.2
      rod(
        ijnMid,
        [rx, qY + (i % 2 ? 0.31 : 0.4), catZ + dz],
        [rx + 0.2, qY + (i % 2 ? 0.4 : 0.31), catZ + dz],
        0.01,
      )
    }
  }
  for (let i = 0; i < 8; i++)
    box(ijnDark, catX - 0.875 + i * 0.25, qY + 0.4, catZ, 0.032, 0.022, 0.18)
  box(ijnDark, catX, qY + 0.46, catZ, 0.38, 0.08, 0.14)

  // Port stern lattice aircraft recovery crane.
  const crX = -10.85,
    crZ = -0.84,
    crY = fusoSheer(crX)
  tube(ijnMid, crX, crY + 0.44, crZ, 0.082, 0.88)
  rod(ijnHull, [crX, crY + 0.82, crZ], [crX, crY + 1.56, crZ], 0.032)
  latticeBoom(
    p,
    [crX, crY + 0.72, crZ],
    [-12.22, crY + 1.38, -0.52],
    ijnMid,
    ijnHull,
    ijnDark,
  )
}

export function fuso(): ShipModel {
  const mat = navalFinish('fuso')
  const root = new T.Group()
  // Constant height span matches hullPaint('fuso') so boot-topping stays dead level with the sea.
  const p = pieces(mat, 4.1, () => 1.62, 25.21, 0.38)
  buildFusoHull(p)
  fusoSuperstructure(p)
  // Raised barbettes for superfiring Turrets 2 & 5 and low armored rings for central Turrets 3 & 4.
  p.tube(ijnMid, 6.4, 1.6, 0, 0.7, 0.72)
  p.tube(ijnMid, 0.6, 1.35, 0, 0.7, 0.22)
  p.tube(ijnMid, -3.0, 1.35, 0, 0.7, 0.22)
  p.tube(ijnMid, -6.7, 1.38, 0, 0.7, 0.66)
  // Clean non-political maritime ensign staff at the stern.
  p.tube(ijnMid, -12.52, 1.62, 0, 0.022, 1.12)
  p.box(0x214a7a, -12.78, 2.02, 0, 0.5, 0.29, 0.018)
  p.box(ijnLight, -12.78, 2.02, 0, 0.502, 0.08, 0.021)
  root.add(p.build())

  // 6 twin 356mm (14-inch/45) turrets: 1-3 fore, 4-6 aft; central 3 & 4 use broadside-only firing sectors.
  const specs: [number, number, boolean, number][] = [
    [8.65, 1.31, true, 2.02],
    [6.4, 1.95, true, 2.02],
    [0.6, 1.44, true, 2.32],
    [-3.0, 1.44, false, 2.32],
    [-6.7, 1.7, false, 2.02],
    [-8.95, 1.06, false, 2.02],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore, arcLimit]) => {
    const built = buildTwinTurret({
      mat,
      beamSpan: 4.1,
      sheerFn: () => 1.62,
      lengthSpan: 25.21,
      waterlineOffset: 0.38,
      hullCol: ijnHull,
      midCol: ijnMid,
      roofCol: ijnDark,
      darkCol: ijnDark,
      accentCol: ijnLight,
      baseRadius: 0.68,
      baseHeight: 0.22,
      profile: [
        [-0.84, 0.46],
        [-0.64, 0.66],
        [0.42, 0.66],
        [0.68, 0.5],
        [0.68, -0.5],
        [0.42, -0.66],
        [-0.64, -0.66],
        [-0.84, -0.46],
      ],
      topScaleX: 0.88,
      topOffsetX: -0.06,
      topScaleZ: 0.91,
      houseBaseY: 0.26,
      houseTopY: 0.76,
      roofL: 1.28,
      roofW: 1.14,
      roofX: -0.1,
      roofCorner: 0.16,
      battleshipTrim: true,
      pivotX: 0.62,
      pivotY: 0.48,
      barrelSpread: 0.27,
      mantletW: 0.24,
      mantletH: 0.34,
      bagCenterX: 0.07,
      bagLen: 0.28,
      bagR: 0.135,
      bagTip: 0.105,
      // Continuous breech starting at -0.24 keeps -0.42 recoil inside the blast bag with zero gap.
      barrelSegments: [
        [0.19, 0.86, 0.095, 0.084, ijnMid],
        [0.64, 0.046, 0.092, 0.092, ijnDark],
        [1.19, 1.06, 0.078, 0.058, ijnHull],
        [1.74, 0.044, 0.066, 0.066, ijnLight],
        [1.77, 0.012, 0.045, 0.045, 0x0e1215],
      ],
      muzzleX: 1.78,
    })
    built.group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    built.group.rotation.y = restYaw
    root.add(built.group)
    return {
      obj: built.group,
      guns: built.guns,
      barrelObjs: built.barrelObjs,
      restYaw,
      arcLimit,
      muzzle: built.muzzle,
      barrels: built.barrels,
      fore,
    }
  })

  return { root, turrets, scoutPos: [-11.42, 1.88, 0.5] }
}

// ---------------------------------------------------------------------------
// USS Montana (BB-67 · Conjectural 1941 design, cancelled July 1943 before keel)
// True scale: 280.8m -> 33.23u (x in [-16.615, +16.615]), maxBeam 4.37u (36.93m),
// waterlineHalfBeam 2.08u, 4x3 16"/50 (fore, fore, aft, aft; 2 & 3 superfiring),
// 10x2 5"/54 secondaries, two raked funnels, stepped enclosed bridge.
// ---------------------------------------------------------------------------
function buildMontanaHull(p: Parts) {
  const prof = HULL_PROFILES.montana
  const st = prof.stations
  const L = prof.halfLength
  const hull: number[] = [],
    deck: number[] = [],
    waterway: number[] = []
  function quad(out: number[], a: Pt, b: Pt, c: Pt, d: Pt) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function point(x: number, s: number, j: number): Pt {
    const sy = montanaSheer(x)
    const y = [prof.bottomY, -0.02, sy * 0.5, sy - 0.07, sy][j]
    const rake =
      (prof.rakeTop - y) * Math.pow(Math.max(0, x / L), prof.rakePow)
    // Long flared American Atlantic bow: narrows at waterline while the sheer deck stays broad.
    const flare = 1 - [0, 0.14, 0.08, 0, 0][j] * smoothstep01(7.5, 14.5, x)
    // Waterline beam mult 0.952 * 2.185 = 2.080 matching waterlineHalfBeam.
    const beam =
      width(x, st) * [prof.bottomBeamMult, 0.952, 0.99, 1, 0.986][j] * flare
    return [x - prof.rakeFactor * rake, y, s * beam]
  }
  const inner = (x: number, s: number): Pt => {
    const edge = point(x, s, 4)
    return [edge[0], edge[1], s * Math.max(0, Math.abs(edge[2]) - 0.09)]
  }
  for (const s of sides) {
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1][0],
        b = st[i][0]
      const count = Math.max(2, Math.ceil((b - a) / 0.52))
      for (let k = 0; k < count; k++) {
        const x = T.MathUtils.lerp(a, b, k / count),
          X = T.MathUtils.lerp(a, b, (k + 1) / count)
        for (let j = 0; j < 4; j++)
          quad(
            hull,
            point(x, s, j),
            point(X, s, j),
            point(X, s, j + 1),
            point(x, s, j + 1),
          )
        const e0 = inner(x, s),
          e1 = inner(X, s)
        quad(waterway, point(x, s, 4), point(X, s, 4), e1, e0)
        quad(deck, e0, e1, [e1[0], e1[1], 0], [e0[0], e0[1], 0])
        const rail = (u: number, h: number): Pt => {
          const e = point(u, s, 4)
          return [e[0], e[1] + h, e[2] * 0.985]
        }
        p.rod(mtOcean, rail(x, -0.04), rail(x, 0.16), 0.011)
        p.rod(mtOcean, rail(x, 0.01), rail(X, 0.01), 0.026)
        for (const h of [0.085, 0.155])
          p.rod(mtHaze, rail(x, h), rail(X, h), 0.009)
      }
    }
    // Bollards along forecastle, waist and wide cruiser stern.
    for (const x of [
      -15.4, -13.6, -11.4, -8.5, -5.0, -1.8, 2.2, 5.8, 8.8, 11.4, 13.6,
    ]) {
      const z = s * (width(x, st) - 0.21)
      const sy = montanaSheer(x)
      p.box(mtOcean, x, sy + 0.032, z, 0.31, 0.062, 0.17)
      for (const dx of [-0.085, 0.085])
        p.tube(mtDark, x + dx, sy + 0.11, z, 0.044, 0.125)
    }
    // Hawsepipe, stockless anchor nestled into flared bow, chain run and capstan.
    const az = (width(14.55, st) - 0.01) * s
    p.rod(mtDark, [14.28, 1.22, az], [14.68, 0.86, az - 0.06 * s], 0.044)
    p.rod(
      mtOcean,
      [14.38, 0.82, az + 0.02 * s],
      [14.92, 0.96, az - 0.15 * s],
      0.052,
    )
    p.rod(
      mtDark,
      [13.35, montanaSheer(13.35) + 0.05, s * 0.42],
      [14.75, montanaSheer(14.75) + 0.05, s * 0.28],
      0.044,
    )
    p.tube(mtDark, 13.35, montanaSheer(13.35) + 0.09, s * 0.42, 0.17, 0.18)
    p.tube(mtHaze, 13.35, montanaSheer(13.35) + 0.19, s * 0.42, 0.18, 0.042)
    // V-shaped bow wave breakwater ahead of Turret 1.
    p.rod(
      mtOcean,
      [13.05, montanaSheer(13.05) + 0.1, 0],
      [12.1, montanaSheer(12.1) + 0.095, s * 1.12],
      0.066,
    )
    p.rod(
      mtDark,
      [13.05, montanaSheer(13.05) + 0.175, 0],
      [12.1, montanaSheer(12.1) + 0.165, s * 1.12],
      0.024,
    )
  }
  // Bow jackstaff, aft centerline capstan & quarterdeck hatch.
  p.tube(mtOcean, 16.46, montanaSheer(16.46) + 0.44, 0, 0.018, 0.88)
  p.tube(mtDark, -13.15, montanaSheer(-13.15) + 0.09, 0, 0.18, 0.18)
  p.tube(mtHaze, -13.15, montanaSheer(-13.15) + 0.19, 0, 0.19, 0.04)
  p.box(mtOcean, -12.15, montanaSheer(-12.15) + 0.055, 0, 0.56, 0.11, 0.52)
  for (const x of [-L, L])
    for (let j = 0; j < 4; j++)
      quad(
        hull,
        point(x, 1, j),
        point(x, -1, j),
        point(x, -1, j + 1),
        point(x, 1, j + 1),
      )
  p.surface(hull, 1, 0xffffff)
  p.surface(deck, 2, 0xffffff)
  p.surface(waterway, 0, mtDeck)
}

// Enclosed twin 5"/54 Mark 16 mount (longer, heavier housing than the 5"/38).
function montanaTwin5Inch54(
  p: Parts,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const at = (lx: number, ly: number, lz: number): Pt => [
    x + lx * c - lz * sn,
    y + ly,
    z + lx * sn + lz * c,
  ]
  const block = (
    color: number,
    lx: number,
    ly: number,
    lz: number,
    l: number,
    h: number,
    w: number,
  ) => {
    const [bx, by, bz] = at(lx, ly, lz)
    p.add(new T.BoxGeometry(l, h, w), color, bx, by, bz, 0, -yaw)
  }
  p.tube(mtOcean, x, y + 0.04, z, 0.33, 0.08)
  p.tube(mtDark, x, y + 0.1, z, 0.3, 0.05)
  const shell = new T.Shape(
    (
      [
        [-0.37, 0],
        [0.35, 0],
        [0.35, 0.21],
        [0.19, 0.46],
        [-0.33, 0.46],
        [-0.37, 0.39],
      ] as [number, number][]
    ).map(([u, v]) => new T.Vector2(u, v)),
  )
  const house = new T.ExtrudeGeometry(shell, {
    depth: 0.58,
    bevelSegments: 1,
    bevelThickness: 0.012,
    bevelSize: 0.012,
  }).translate(0, 0, -0.29)
  p.add(house, mtHaze, x, y + 0.13, z, 0, -yaw)
  block(mtDeck, -0.08, 0.605, 0, 0.48, 0.02, 0.56)
  block(mtOcean, -0.17, 0.635, 0.15, 0.13, 0.05, 0.11)
  block(mtDark, -0.39, 0.35, 0, 0.022, 0.27, 0.22)
  for (const dz of [-0.13, 0.13]) {
    block(mtDark, 0.29, 0.41, dz, 0.13, 0.21, 0.095)
    p.rod(mtOcean, at(0.28, 0.42, dz), at(0.6, 0.49, dz), 0.044)
    p.rod(mtHaze, at(0.55, 0.48, dz), at(1.16, 0.61, dz), 0.03)
  }
}

// Quad AA gun mount in a round splinter tub, trained outboard.
function montanaQuadAA(p: Parts, x: number, y: number, z: number) {
  const s = Math.sign(z)
  const wall = new T.CylinderGeometry(0.3, 0.3, 0.25, 20, 1, true)
  p.add(wall, mtHaze, x, y + 0.125, z)
  p.tube(mtDeck, x, y + 0.03, z, 0.295, 0.05)
  p.add(
    new T.TorusGeometry(0.3, 0.014, 6, 20),
    mtOcean,
    x,
    y + 0.25,
    z,
    Math.PI / 2,
  )
  p.tube(mtDark, x, y + 0.14, z, 0.115, 0.2)
  p.box(mtOcean, x, y + 0.3, z, 0.33, 0.14, 0.2)
  for (const dx of [-0.12, -0.05, 0.05, 0.12]) {
    p.rod(
      mtDark,
      [x + dx, y + 0.33, z + s * 0.06],
      [x + dx, y + 0.55, z + s * 0.54],
      0.014,
    )
    p.rod(
      mtDark,
      [x + dx, y + 0.52, z + s * 0.47],
      [x + dx, y + 0.56, z + s * 0.56],
      0.021,
    )
  }
}

// Mk 37 secondary-battery director with late-war Mk 12/22 radar array, orientable by yaw.
function montanaMk37(
  p: Parts,
  x: number,
  foot: number,
  y: number,
  z: number,
  yaw: number,
) {
  const c = Math.cos(yaw),
    sn = Math.sin(yaw)
  const at = (lx: number, ly: number, lz: number): Pt => [
    x + lx * c - lz * sn,
    y + ly,
    z + lx * sn + lz * c,
  ]
  const block = (
    color: number,
    lx: number,
    ly: number,
    lz: number,
    l: number,
    h: number,
    w: number,
  ) => {
    const [bx, by, bz] = at(lx, ly, lz)
    p.add(new T.BoxGeometry(l, h, w), color, bx, by, bz, 0, -yaw)
  }
  p.tube(mtOcean, x, (foot + y) / 2, z, 0.23, Math.max(0.12, y - foot))
  p.tube(mtDark, x, y + 0.02, z, 0.25, 0.05)
  block(mtHaze, 0, 0.19, 0, 0.48, 0.3, 0.48)
  block(mtDeck, 0, 0.355, 0, 0.44, 0.025, 0.44)
  block(glass, 0.25, 0.24, 0, 0.02, 0.07, 0.24)
  // Transverse optical rangefinder arms.
  p.add(
    new T.CylinderGeometry(0.048, 0.048, 0.84, 10),
    mtOcean,
    x,
    y + 0.23,
    z,
    Math.PI / 2,
    -yaw,
  )
  for (const lz of [-0.12, 0.12])
    p.rod(mtDark, at(0, 0.35, lz), at(0, 0.56, lz), 0.016)
  // Rectangular Mk 12 lattice + orange-peel Mk 22 side dish.
  block(mtWhite, 0.03, 0.55, 0, 0.06, 0.22, 0.46)
  for (const lz of [-0.21, 0, 0.21]) block(mtDark, 0.06, 0.55, lz, 0.02, 0.2, 0.02)
  block(mtOcean, 0.05, 0.52, 0.31, 0.07, 0.14, 0.11)
}

// Mk 38 main-battery director with wide optical rangefinder and late-war Mk 8 radar dish.
function montanaMk38(p: Parts, x: number, y: number, dirX: number) {
  p.tube(mtDark, x, y + 0.05, 0, 0.28, 0.1)
  p.slab(mtHaze, x, y + 0.24, 0, 0.62, 0.28, 0.58, 0.08)
  p.slab(mtDeck, x, y + 0.395, 0, 0.56, 0.026, 0.52, 0.08)
  p.add(
    new T.CylinderGeometry(0.062, 0.062, 1.26, 12),
    mtOcean,
    x - dirX * 0.06,
    y + 0.25,
    0,
    Math.PI / 2,
  )
  for (const z of [-0.63, 0.63])
    p.box(mtDark, x - dirX * 0.06, y + 0.25, z, 0.13, 0.12, 0.05)
  p.box(mtDark, x, y + 0.44, 0, 0.1, 0.08, 0.22)
  // Slotted late-war Mk 8 fire-control radar antenna.
  p.box(mtWhite, x + dirX * 0.05, y + 0.54, 0, 0.1, 0.16, 0.68)
  for (let i = -3; i <= 3; i++)
    p.box(mtDark, x + dirX * 0.105, y + 0.54, i * 0.095, 0.015, 0.13, 0.016)
}

// SG surface-search parabolic radar on a compact turning pedestal.
function montanaSG(p: Parts, x: number, y: number) {
  p.tube(mtDark, x, y + 0.08, 0, 0.045, 0.16)
  p.tube(mtOcean, x, y + 0.18, 0, 0.072, 0.065)
  const dish = new T.CylinderGeometry(
    0.26,
    0.26,
    0.16,
    16,
    1,
    true,
    Math.PI,
    Math.PI,
  )
    .scale(0.55, 1, 1)
    .translate(0.1, 0, 0)
  p.add(dish, mtWhite, x, y + 0.32, 0)
  for (const dy of [-0.08, 0.08])
    p.rod(
      mtDark,
      [x + 0.1, y + 0.32 + dy, -0.26],
      [x + 0.1, y + 0.32 + dy, 0.26],
      0.011,
    )
  p.rod(mtDark, [x - 0.04, y + 0.32, 0], [x + 0.19, y + 0.32, 0], 0.013)
}

// SK air-search bedspring lattice radar mounted on the foremast.
function montanaSK(p: Parts, x: number, y: number) {
  const { box, rod } = p
  const w = 1.18,
    h = 0.78
  for (const z of [-w / 2, 0, w / 2]) box(mtHaze, x, y, z, 0.055, h, 0.034)
  for (const dy of [-h / 2, 0, h / 2])
    box(mtHaze, x, y + dy, 0, 0.055, 0.034, w + 0.04)
  for (let i = -6; i <= 6; i++)
    if (i % 6) box(mtDark, x - 0.018, y, i * (w / 13), 0.016, h, 0.012)
  for (let j = -3; j <= 3; j++)
    if (j % 3) box(mtDark, x - 0.018, y + j * (h / 7), 0, 0.016, 0.012, w)
  for (let i = -3; i <= 3; i++)
    for (const dy of [-0.26, -0.09, 0.09, 0.26]) {
      const z = i * 0.155
      box(mtWhite, x + 0.065, y + dy, z, 0.09, 0.012, 0.012)
      box(mtWhite, x + 0.11, y + dy, z, 0.015, 0.015, 0.105)
    }
  for (const s of sides)
    for (const dy of [-0.26, 0.26])
      rod(mtOcean, [x - 0.18, y, 0], [x - 0.02, y + dy, s * 0.4], 0.017)
}

function montanaSuperstructure(p: Parts) {
  const { box, tube, slab, rod } = p

  // Broad, low two-tier armored deckhouse giving Montana her wide American stance.
  slab(mtHaze, 0, 1.51, 0, 11.3, 0.54, 2.58, 0.44)
  slab(mtDeck, 0, 1.8, 0, 11.42, 0.045, 2.7, 0.44)
  slab(mtHaze, -0.15, 2.01, 0, 8.8, 0.4, 1.8, 0.3)
  slab(mtDeck, -0.15, 2.23, 0, 8.92, 0.045, 1.92, 0.3)

  const door = (x: number, y: number, z: number) => {
    const s = Math.sign(z)
    box(mtDark, x, y, z, 0.15, 0.3, 0.024)
    box(mtOcean, x, y, z + s * 0.016, 0.12, 0.27, 0.018)
    box(mtWhite, x + 0.035, y, z + s * 0.029, 0.02, 0.05, 0.014)
  }
  const raft = (x: number, y: number, z: number) => {
    p.add(
      new T.TorusGeometry(0.13, 0.036, 6, 16).scale(1.45, 1, 1),
      mtWhite,
      x,
      y,
      z,
    )
    for (const dx of [-0.07, 0, 0.07])
      box(mtDark, x + dx, y, z, 0.012, 0.2, 0.012)
  }
  const glaze = (
    x: number,
    top: number,
    l: number,
    w: number,
    corner: number,
  ) => {
    const wy = top - 0.145,
      wh = 0.12
    slab(glass, x, wy, 0, l + 0.022, wh, w + 0.022, corner)
    for (const dy of [-wh / 2 - 0.012, wh / 2 + 0.012])
      slab(mtOcean, x, wy + dy, 0, l + 0.044, 0.02, w + 0.044, corner)
    const pad = corner + 0.03
    for (const s of sides) {
      for (let j = pad; j <= l - pad + 0.001; j += 0.18)
        box(
          mtHaze,
          x - l / 2 + j,
          wy,
          s * (w / 2 + 0.02),
          0.024,
          wh + 0.028,
          0.028,
        )
      for (let j = pad; j <= w - pad + 0.001; j += 0.18)
        box(
          mtHaze,
          x + s * (l / 2 + 0.02),
          wy,
          -w / 2 + j,
          0.028,
          wh + 0.028,
          0.024,
        )
    }
  }

  for (const s of sides) {
    // 01 deckhouse watertight doors, recessed 4-slat louver vents and life floats.
    for (const x of [4.65, 2.35, 0.45, -1.75, -3.55, -5.05])
      door(x, 1.52, s * 1.31)
    for (const x of [3.95, 1.35, -0.75, -2.65, -4.45]) {
      box(mtOcean, x, 1.53, s * 1.312, 0.36, 0.24, 0.042)
      for (let j = 0; j < 4; j++)
        box(mtDark, x, 1.455 + j * 0.05, s * 1.336, 0.32, 0.02, 0.018)
    }
    for (const x of [2.45, 0.25, -1.85, -3.65]) door(x, 2.01, s * 0.922)
    for (const x of [3.05, -0.15, -3.15]) raft(x, 1.54, s * 1.345)
    for (const x of [1.45, -1.25]) raft(x, 2.02, s * 0.95)
    // Perimeter guard rails around 01 (broken around upper 5"/54 barbettes) and 02 deckhouses.
    for (const [a, b, y, z] of [
      [-5.3, -2.96, 1.82, 1.31],
      [-2.14, 0.94, 1.82, 1.31],
      [1.76, 5.3, 1.82, 1.31],
      [-4.25, 3.95, 2.25, 0.92],
    ]) {
      const n = Math.max(2, Math.round((b - a) / 0.46))
      for (let i = 0; i <= n; i++) {
        const px = a + ((b - a) * i) / n
        rod(mtHaze, [px, y, s * z], [px, y + 0.145, s * z], 0.009)
      }
      for (const h of [0.075, 0.145])
        rod(mtHaze, [a, y + h, s * z], [b, y + h, s * z], 0.009)
    }
  }

  // Heavy cylindrical armored conning tower & forward Mk 37 secondary director.
  tube(mtHaze, 4.55, 2.18, 0, 0.33, 0.78)
  tube(mtDark, 4.55, 2.48, 0, 0.338, 0.048)
  slab(mtDeck, 4.55, 2.59, 0, 0.62, 0.045, 0.74, 0.14)
  montanaMk37(p, 4.55, 2.59, 2.74, 0, 0)

  // Low, broad, stepped enclosed American bridge tower (4 clean chamfered tiers).
  const bridgeTiers: [number, number, number, number, number, number, boolean][] =
    [
      // x, y-center, length, height, width, corner, glazed
      [3.1, 2.52, 2.16, 0.56, 1.66, 0.24, false],
      [3.04, 3.06, 1.64, 0.5, 1.42, 0.22, true],
      [2.98, 3.55, 1.22, 0.46, 1.16, 0.18, true],
      [2.92, 4.0, 0.86, 0.42, 0.88, 0.14, false],
    ]
  for (const [x, y, l, h, w, corner, isGlazed] of bridgeTiers) {
    const top = y + h / 2
    slab(mtHaze, x, y, 0, l, h, w, corner)
    slab(mtDeck, x, top + 0.02, 0, l + 0.18, 0.046, w + 0.2, corner + 0.02)
    if (isGlazed) {
      glaze(x, top, l, w, corner)
    } else {
      for (const dx of [-0.26, 0, 0.26])
        p.add(
          new T.CylinderGeometry(0.036, 0.036, w + 0.05, 10),
          mtDark,
          x + dx,
          y + 0.07,
          0,
          Math.PI / 2,
        )
    }
    // Wrap-around bridge level railings (Tier 1 stops cleanly at the bridge wing bulkheads).
    const railSpans: [number, number][] =
      y < 2.6
        ? [
            [x - l / 2 + 0.22, 2.91],
            [3.57, x + l / 2 - 0.22],
          ]
        : [[x - l / 2 + 0.2, x + l / 2 - 0.2]]
    for (const s of sides) {
      const rz = s * (w / 2 + 0.07)
      for (const [r0, r1] of railSpans) {
        rod(mtHaze, [r0, top + 0.14, rz], [r1, top + 0.14, rz], 0.011)
        const n = Math.max(1, Math.round((r1 - r0) / 0.34))
        for (let i = 0; i <= n; i++) {
          const px = r0 + ((r1 - r0) * i) / n
          rod(mtOcean, [px, top + 0.02, rz], [px, top + 0.14, rz], 0.01)
        }
      }
    }
  }
  // Wide cantilevered navigation bridge wings with peloruses & diagonal support struts.
  box(mtDeck, 3.24, 2.82, 0, 0.62, 0.05, 2.66)
  for (const s of sides) {
    box(mtHaze, 3.24, 2.93, s * 1.315, 0.62, 0.17, 0.03)
    for (const dx of [-0.3, 0.3])
      box(mtHaze, 3.24 + dx, 2.93, s * 1.04, 0.028, 0.17, 0.56)
    rod(mtOcean, [3.24, 2.8, s * 1.24], [3.24, 2.42, s * 0.83], 0.026)
    tube(mtDark, 3.32, 2.98, s * 1.15, 0.032, 0.26)
    p.add(
      new T.CylinderGeometry(0.034, 0.034, 0.24, 8),
      mtWhite,
      3.36,
      3.13,
      s * 1.15,
      0,
      0,
      Math.PI / 2,
    )
    // Upper signal searchlights on Tier 3 wings.
    tube(mtDark, 2.66, 3.9, s * 0.6, 0.024, 0.22)
    p.add(
      new T.CylinderGeometry(0.072, 0.072, 0.1, 12),
      mtWhite,
      2.66,
      4.05,
      s * 0.62,
      Math.PI / 2,
    )
    raft(3.05, 2.52, s * 0.865)
  }
  montanaMk38(p, 2.92, 4.23, 1)
  // Forward SG surface radar bracketed cleanly on the bridge front face.
  box(mtDeck, 3.62, 3.66, 0, 0.44, 0.04, 0.42)
  for (const s of sides)
    rod(mtOcean, [3.4, 3.34, s * 0.14], [3.78, 3.64, s * 0.14], 0.02)
  montanaSG(p, 3.66, 3.68)

  // Helper for Montana's braced tripod masts with double signal yardarms.
  const mast = (
    x: number,
    foot: number,
    top: number,
    yard: number,
    w: number,
    legDx: number,
  ) => {
    tube(mtOcean, x, (foot + top) / 2, 0, 0.072, top - foot, 0, 0.042)
    for (const s of sides) {
      rod(
        mtOcean,
        [x + legDx, foot, s * 0.28],
        [x, foot + (top - foot) * 0.72, 0],
        0.032,
      )
      rod(mtDark, [x, yard, s * w], [x, top - 0.06, 0], 0.009)
      for (const dz of [0.45, 0.75, 1])
        rod(
          mtDark,
          [x, yard, s * w * dz],
          [x - 0.05, foot + 0.14, s * 0.52 * dz],
          0.005,
        )
    }
    box(mtHaze, x, yard, 0, 0.048, 0.048, w * 2)
    box(mtHaze, x, yard - 0.42, 0, 0.038, 0.038, w * 1.28)
  }
  // Braced tripod foremast just abaft the bridge, carrying SK bedspring radar.
  mast(1.82, 2.24, 5.56, 5.2, 0.96, -0.3)
  slab(mtDeck, 1.82, 4.65, 0, 0.42, 0.04, 0.48, 0.08)
  slab(mtDeck, 1.82, 5.58, 0, 0.36, 0.038, 0.38, 0.06)
  tube(mtDark, 1.82, 5.7, 0, 0.058, 0.24)
  montanaSK(p, 1.92, 5.95)
  rod(mtDark, [1.82, 5.76, 0], [1.82, 6.72, 0], 0.015)

  // Two muscular, gently raked elliptical funnels spaced well apart.
  for (const fx of [0.68, -2.02]) {
    slab(mtOcean, fx, 2.41, 0, 1.46, 0.36, 1.14, 0.26)
    const rake = 0.11
    const stackX = (y: number) => fx - (y - 2.4) * rake
    for (const [y, sc, depth, col] of [
      [3.16, 1, 1.32, mtHaze],
      [3.86, 1.05, 0.075, mtOcean],
      [4.04, 1, 0.3, mtHaze],
      [4.25, 1.05, 0.14, mtDark],
      [4.328, 0.88, 0.02, 0x0b1014],
    ]) {
      const stack = new T.CylinderGeometry(0.4 * sc, 0.42 * sc, depth, 28)
      stack.scale(1.48, 1, 0.9)
      p.add(stack, col, stackX(y), y, 0, 0, 0, rake)
    }
    for (const y of [2.76, 3.08, 3.4]) {
      const band = new T.CylinderGeometry(0.422, 0.422, 0.024, 28)
      band.scale(1.48, 1, 0.9)
      p.add(band, mtOcean, stackX(y), y, 0, 0, 0, rake)
    }
    for (const s of sides) {
      rod(
        mtOcean,
        [stackX(2.58) + 0.44, 2.58, s * 0.28],
        [stackX(4.12) + 0.44, 4.12, s * 0.28],
        0.036,
      )
      for (let j = 0; j < 11; j++) {
        const ly = 2.68 + j * 0.125
        box(mtWhite, stackX(ly) - 0.2, ly, s * 0.39, 0.19, 0.015, 0.02)
      }
    }
    for (let i = -2; i <= 2; i++)
      box(mtOcean, stackX(4.35) + i * 0.16, 4.35, 0, 0.024, 0.035, 0.64)
  }

  // Port & starboard wing Mk 37 secondary directors between the two funnels.
  for (const s of sides) {
    montanaMk37(p, -0.68, 2.24, 2.52, s * 0.66, s * (Math.PI / 2))
  }

  // Aft tripod mainmast with secondary SG surface radar.
  mast(-3.12, 2.24, 5.05, 4.68, 0.78, 0.24)
  slab(mtDeck, -3.12, 5.07, 0, 0.32, 0.036, 0.32, 0.06)
  montanaSG(p, -3.12, 5.09)

  // Compact stepped aft control tower with Aft Mk 38 & Aft Mk 37 directors.
  for (const [x, y, l, h, w, isGlazed] of [
    [-3.94, 2.52, 1.2, 0.56, 1.32, false],
    [-3.94, 3.02, 0.92, 0.44, 0.98, true],
  ] as [number, number, number, number, number, boolean][]) {
    const top = y + h / 2
    slab(mtHaze, x, y, 0, l, h, w, 0.16)
    slab(mtDeck, x, top + 0.02, 0, l + 0.14, 0.045, w + 0.16, 0.18)
    if (isGlazed) glaze(x, top, l, w, 0.16)
    else for (const s of sides) door(x + 0.15, y - 0.05, s * (w / 2 + 0.02))
  }
  montanaMk38(p, -3.94, 3.26, -1)
  montanaMk37(p, -5.06, 1.82, 2.46, 0, Math.PI)

  for (const s of sides) {
    // 10 twin 5"/54 Mark 16 mounts: 3 per side on main deck, 2 per side superfiring on 01-deck.
    for (const [x, lead] of [
      [3.35, 0.22],
      [-0.75, 0],
      [-4.25, -0.22],
    ])
      montanaTwin5Inch54(p, x, 1.24, s * 1.68, s * (Math.PI / 2 - lead))
    for (const [x, lead] of [
      [1.35, 0.12],
      [-2.55, -0.12],
    ]) {
      tube(mtHaze, x, 1.54, s * 1.3, 0.36, 0.62)
      tube(mtDeck, x, 1.84, s * 1.3, 0.42, 0.05)
      montanaTwin5Inch54(p, x, 1.86, s * 1.3, s * (Math.PI / 2 - lead))
    }

    // Conjectural multi-barrel AA splinter tubs along deck flanks & 01 terraces.
    montanaQuadAA(p, 5.15, 1.24, s * 1.68)
    montanaQuadAA(p, 4.85, 1.82, s * 0.88)
    montanaQuadAA(p, -4.85, 1.82, s * 0.88)
    montanaQuadAA(p, -5.65, 1.24, s * 1.68)
    montanaQuadAA(p, -12.65, 1.24, s * 1.42)

    // Shielded light AA mounts along bow forecastle & stern fantail rails.
    for (const x of [12.6, 12.0, -11.8, -13.4]) {
      const y = montanaSheer(x),
        z = s * (width(x, HULL_PROFILES.montana.stations) - 0.36)
      tube(mtOcean, x, y + 0.11, z, 0.036, 0.22)
      box(mtHaze, x, y + 0.25, z + s * 0.04, 0.2, 0.16, 0.018)
      rod(mtDark, [x, y + 0.25, z], [x, y + 0.36, z + s * 0.32], 0.012)
    }

    // Stowed midship motor launch on davit cradles + lattice boat crane.
    const bx = -0.68,
      bz = s * 1.12
    for (const dx of [-0.28, 0.28]) box(mtDark, bx + dx, 1.87, bz, 0.05, 0.11, 0.26)
    slab(mtHaze, bx, 1.98, bz, 0.94, 0.14, 0.29, 0.12)
    slab(mtWhite, bx, 2.07, bz, 0.8, 0.032, 0.21, 0.09)
    box(mtOcean, bx - 0.14, 2.13, bz, 0.28, 0.1, 0.16)

    const foot: Pt = [-1.58, 1.82, s * 1.1],
      tip: Pt = [-0.72, 2.94, s * 1.4]
    tube(mtOcean, foot[0], 2.18, foot[2], 0.056, 0.72)
    const head: Pt = [foot[0], 2.54, foot[2]],
      heel: Pt = [foot[0], 2.06, foot[2]]
    rod(mtHaze, heel, tip, 0.022)
    rod(mtHaze, head, tip, 0.016)
    const mix = (a: Pt, b: Pt, t: number): Pt => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]
    for (let j = 0; j < 5; j++)
      rod(mtOcean, mix(heel, tip, j / 5), mix(head, tip, (j + 0.5) / 5), 0.01)
    rod(mtDark, tip, [tip[0], 2.64, tip[2]], 0.007)
  }
}

// Heavy armored 16"/50 triple turret gunhouse with 3 individually recoiling barrels.
function montanaGunhouse(mat: T.MeshStandardMaterial) {
  const p = pieces(mat, 4.46, () => 1.62, 33.23, 0.38)
  const { tube, box, slab, rod } = p
  tube(mtOcean, 0, 0.145, 0, 0.94, 0.31)
  tube(mtDark, 0, 0.305, 0, 0.96, 0.072)
  tube(mtHaze, 0, 0.36, 0, 0.935, 0.058)
  // Broad, heavily armored sloped-face American triple gunhouse.
  const profile: [number, number][] = [
    [-1.14, 0.72],
    [-0.96, 0.94],
    [0.68, 0.94],
    [1.08, 0.76],
    [1.08, -0.76],
    [0.68, -0.94],
    [-0.96, -0.94],
    [-1.14, -0.72],
  ]
  const top = (i: number): Pt => [
    profile[i][0] * 0.89 - 0.11,
    1.0,
    profile[i][1] * 0.955,
  ]
  const base = (i: number): Pt => [profile[i][0], 0.365, profile[i][1]]
  const verts: number[] = []
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    verts.push(
      ...base(i),
      ...base(j),
      ...top(i),
      ...top(i),
      ...base(j),
      ...top(j),
    )
    verts.push(...top(i), ...top(j), -0.1, 1.0, 0)
  }
  p.surface(verts, 0, mtHaze)
  slab(mtDeck, -0.16, 1.018, 0, 1.78, 0.026, 1.72, 0.16)
  for (const s of sides) {
    // Armored optical rangefinder ears, sight hoods, vents, grab rails & rear doors.
    slab(mtOcean, -0.56, 0.78, s * 0.96, 0.5, 0.27, 0.23, 0.045)
    box(glass, -0.55, 0.81, s * 1.09, 0.32, 0.09, 0.024)
    box(mtOcean, 0.14, 0.74, s * 0.93, 0.25, 0.13, 0.05)
    box(glass, 0.16, 0.75, s * 0.96, 0.15, 0.052, 0.016)
    tube(mtHaze, -0.46, 1.055, s * 0.54, 0.17, 0.056)
    tube(mtOcean, -0.46, 1.095, s * 0.54, 0.14, 0.036)
    for (const dx of [-0.78, -0.12, 0.22])
      box(mtHaze, dx, 1.05, s * 0.74, 0.13, 0.042, 0.085)
    for (let j = 0; j < 5; j++)
      box(mtOcean, -0.74 + j * 0.33, 0.925, s * 0.91, 0.048, 0.044, 0.056)
    rod(mtWhite, [-0.74, 0.93, s * 0.94], [0.58, 0.93, s * 0.94], 0.013)
    rod(mtHaze, [-0.82, 1.055, s * 0.34], [0.54, 1.055, s * 0.34], 0.012)
    for (const dx of [-0.66, -0.24, 0.18, 0.48])
      box(mtDark, dx, 1.048, s * 0.34, 0.032, 0.05, 0.042)
    for (const dy of [0.46, 0.56, 0.66, 0.76, 0.86])
      box(mtDark, -1.11, dy, s * 0.46, 0.05, 0.022, 0.18)
    box(mtDark, -1.135, 0.655, s * 0.18, 0.026, 0.37, 0.175)
    box(mtOcean, -1.148, 0.655, s * 0.18, 0.022, 0.34, 0.145)
    box(mtWhite, -1.163, 0.65, s * 0.22, 0.018, 0.022, 0.058)
  }
  const barrelZ = [-0.52, 0, 0.52]
  for (const z of barrelZ) box(mtDark, 0.96, 0.68, z, 0.22, 0.52, 0.36)

  // Blast bags stay on `guns`; each 16"/50 barrel starts at x = -0.02 so -0.42 recoil never gaps.
  const bags = pieces(mat, 4.46, () => 1.62, 33.23, 0.38)
  const barrelObjs: T.Object3D[] = []
  for (const z of barrelZ) {
    bags.tube(mtDark, 0.16, 0, z, 0.205, 0.4, -Math.PI / 2, 0.162)
    const barrel = pieces(mat, 4.46, () => 1.62, 33.23, 0.38)
    for (const [x, l, r, tip, c] of [
      [0.48, 1.0, 0.142, 0.124, mtOcean],
      [1.0, 0.054, 0.138, 0.138, mtDark],
      [1.87, 1.72, 0.114, 0.083, mtHaze],
      [2.735, 0.052, 0.092, 0.092, mtOcean],
      [2.762, 0.012, 0.066, 0.066, 0x10161a],
    ])
      barrel.tube(c, x, 0, z, r, l, -Math.PI / 2, tip)
    const slide = new T.Group()
    slide.add(barrel.build())
    barrelObjs.push(slide)
  }
  const group = new T.Group()
  group.add(p.build())
  const guns = new T.Group()
  guns.position.set(0.96, 0.68, 0)
  guns.rotation.z = 0.115
  guns.add(bags.build(), ...barrelObjs)
  group.add(guns)
  return {
    group,
    guns,
    barrelObjs,
    muzzle: [2.76, 0, 0] as [number, number, number],
    barrels: barrelZ,
  }
}

export function montana(): ShipModel {
  const mat = navalFinish('montana')
  const root = new T.Group()
  // Constant height span matches hullPaint('montana') so Measure 22 bands stay dead level.
  const p = pieces(mat, 4.46, () => 1.62, 33.23, 0.38)
  buildMontanaHull(p)
  montanaSuperstructure(p)

  // Low armored ring for Turret 1 + raised barbettes for superfiring Turrets 2 and 3.
  p.tube(mtOcean, 10.25, 1.28, 0, 0.94, 0.12)
  p.tube(mtOcean, 7.45, 1.62, 0, 0.94, 0.76)
  p.tube(mtOcean, -7.35, 1.6, 0, 0.94, 0.72)

  // Twin stern lattice catapults on the wide fantail with aircraft recovery crane between them.
  const catX = -14.85,
    catY = montanaSheer(catX)
  for (const s of sides) {
    const z = s * 0.84
    p.tube(mtOcean, catX, catY + 0.12, z, 0.24, 0.24)
    p.tube(mtDark, catX, catY + 0.25, z, 0.26, 0.04)
    for (const dz of [-0.08, 0.08]) {
      p.box(mtHaze, catX, catY + 0.38, z + dz, 2.3, 0.035, 0.035)
      p.box(mtOcean, catX, catY + 0.28, z + dz, 2.12, 0.03, 0.03)
      for (let i = 0; i < 10; i++) {
        const rx = catX - 1.05 + i * 0.21
        p.rod(
          mtOcean,
          [rx, catY + (i % 2 ? 0.28 : 0.38), z + dz],
          [rx + 0.21, catY + (i % 2 ? 0.38 : 0.28), z + dz],
          0.011,
        )
      }
    }
    for (let i = 0; i < 9; i++)
      p.box(mtDark, catX - 1.04 + i * 0.26, catY + 0.38, z, 0.035, 0.025, 0.2)
  }
  // Aircraft cradle on the starboard catapult.
  p.box(mtDark, catX, catY + 0.45, 0.84, 0.42, 0.1, 0.14)

  // Centerline stern lattice handling crane angled cleanly to port, clear of scout & Turret 4.
  const craneX = -15.88,
    craneY = montanaSheer(craneX)
  const boomTip: Pt = [-14.15, 3.05, -0.78]
  p.tube(mtOcean, craneX, craneY + 0.42, 0, 0.105, 0.84)
  p.rod(mtHaze, [craneX, craneY + 0.72, 0], [craneX, craneY + 1.82, 0], 0.044)
  p.rod(mtHaze, [craneX, craneY + 0.56, 0], boomTip, 0.032)
  p.rod(mtHaze, [craneX, craneY + 0.88, 0], boomTip, 0.023)
  p.rod(mtDark, [craneX, craneY + 1.82, 0], boomTip, 0.011)
  for (let j = 0; j < 8; j++) {
    const at = (t: number, lift: number): Pt => [
      T.MathUtils.lerp(craneX, boomTip[0], t),
      T.MathUtils.lerp(craneY + lift, boomTip[1], t),
      boomTip[2] * t,
    ]
    p.rod(mtOcean, at(j / 8, 0.56), at((j + 0.5) / 8, 0.88), 0.011)
    p.rod(mtOcean, at((j + 0.5) / 8, 0.88), at((j + 1) / 8, 0.56), 0.011)
  }
  p.rod(mtDark, boomTip, [boomTip[0], 2.66, boomTip[2]], 0.009)
  p.tube(mtOcean, boomTip[0], 2.62, boomTip[2], 0.048, 0.072)

  // Clean blue-and-white naval ensign at the stern.
  p.tube(mtOcean, -16.48, 1.98, 0, 0.026, 1.42)
  p.box(0x1f4f86, -16.79, 2.48, 0, 0.6, 0.35, 0.019)
  p.box(mtWhite, -16.79, 2.48, 0, 0.602, 0.072, 0.022)
  root.add(p.build())

  // Symmetric 4 x triple 16"/50 turrets in exact order: fore, fore (raised), aft (raised), aft.
  const specs: [number, number, boolean][] = [
    [10.25, 1.29, true],
    [7.45, 1.98, true],
    [-7.35, 1.94, false],
    [-10.15, 1.24, false],
  ]
  const turrets: TurretRig[] = specs.map(([x, y, fore]) => {
    const { group, ...rig } = montanaGunhouse(mat)
    group.position.set(x, y, 0)
    const restYaw = fore ? 0 : Math.PI
    group.rotation.y = restYaw
    root.add(group)
    return { obj: group, ...rig, restYaw, arcLimit: 2.0, fore }
  })
  return { root, turrets, scoutPos: [-14.85, 2.09, 0.84] }
}

function carrier(kind: CarrierId): ShipModel {
  const model = createCarrier(kind)
  model.lift.position.y = CARRIER_DECKS[kind].deckY
  // Hangar lamps are for the cutaway view. At sea the deck is closed over them, and several
  // carriers' worth of point lights would slow every lit material in the scene.
  for (const child of [...model.root.children]) {
    if (child instanceof T.PointLight) child.removeFromParent()
    else if (
      child instanceof T.Group &&
      child !== model.lift &&
      child !== model.roof &&
      child !== model.side
    )
      // Planes parked below deck are already in shade, so skip their shadow passes.
      child.traverse((o) => (o.castShadow = false))
  }
  return { root: model.root, turrets: [], scoutPos: [0, 2.5, 0] }
}

export function createShip(kind: ShipClass, tint = 0): ShipModel {
  switch (kind) {
    case 'washington':
      return washington()
    case 'bismarck':
      return bismarck()
    case 'tiger':
      return tiger()
    case 'asashio':
      return asashio()
    case 'mizuho':
      return mizuho()
    case 'fuso':
      return fuso()
    case 'montana':
      return montana()
    case 'wasp':
    case 'taiho':
    case 'shinano':
      return carrier(kind)
    default:
      return battleship(tint)
  }
}
