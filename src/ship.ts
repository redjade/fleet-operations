import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { navalFinish } from './finish'
import type { ShipClass } from './sim'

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
  ijnLino = 0x6d4c3b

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

function latticeRadar(p: Parts, x: number, y: number, w = 1.04, h = 0.48) {
  const { box, rod } = p
  for (const z of [-w / 2, w / 2]) box(bisMid, x, y, z, 0.065, h, 0.032)
  for (const dy of [-h / 2 + 0.02, h / 2 - 0.02])
    box(bisHull, x, y + dy, 0, 0.068, 0.036, w + 0.04)
  for (let i = -3; i <= 3; i++)
    box(bisDark, x, y, i * (w / 7.2), 0.026, h - 0.05, 0.022)
  for (const dy of [-h * 0.22, 0, h * 0.22])
    box(bisDark, x, y + dy, 0, 0.03, 0.022, w - 0.04)
  for (const s of sides)
    rod(bisHull, [x - 0.2, y, 0], [x, y + s * (h * 0.44), s * (w * 0.46)], 0.016)
}

function latticeBoom(p: Parts, base: Pt, tip: Pt) {
  const { rod, tube } = p
  const dx = tip[0] - base[0],
    dy = tip[1] - base[1],
    dz = tip[2] - base[2]
  rod(bisMid, base, tip, 0.036)
  const topBase: Pt = [base[0], base[1] + 0.22, base[2]]
  rod(bisHull, topBase, tip, 0.024)
  rod(bisDark, [base[0], base[1] + 0.56, base[2]], tip, 0.014)
  const segs = 6
  for (let j = 0; j < segs; j++) {
    const a = j / segs,
      b = (j + 1) / segs
    rod(
      bisMid,
      [base[0] + a * dx, base[1] + 0.22 * (1 - a) + a * dy, base[2] + a * dz],
      [base[0] + b * dx, base[1] + b * dy, base[2] + b * dz],
      0.013,
    )
  }
  tube(bisDark, tip[0], tip[1] - 0.14, tip[2], 0.015, 0.24)
  tube(bisMid, tip[0], tip[1] - 0.26, tip[2], 0.046, 0.065)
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
    default:
      return battleship(tint)
  }
}
