export type FishZone =
  | 'fishing'
  | 'gulls'
  | 'strait'
  | 'volcano'
  | 'cape'
  | 'reef'
  | 'palms'
  | 'light'

export type FishShape = 'slender' | 'deep' | 'tuna' | 'bill' | 'flat' | 'rock'
export type FishMark = 'spots' | 'bars' | 'stripe' | 'plain'

export type FishSpecies = {
  id: string
  name: string
  zones: FishZone[]
  minCm: number
  maxCm: number
  shape: FishShape
  back: string
  side: string
  mark: FishMark
  hint: string
}

export type FishCatch = {
  species: FishSpecies
  cm: number
}

export type FishRarity = '흔함' | '보통' | '드묾' | '희귀'

export type FishNaturalistMeta = {
  latin: string
  family: string
  depth: string
  habitat: string
  note: string
  rarity: FishRarity
  weight: number
  belly: string
  fin: string
  accent: string
  iris: string
  tail: 'forked' | 'lunate' | 'rounded' | 'truncate'
}

export type FishZoneMeta = {
  id: FishZone
  code: number
  region: 'bay' | 'ocean'
  water: string
  depth: string
  summary: string
}

export type FishStats = {
  count: number
  totalMm: number
  bestMm: number
  average: number
  best: number
}

export type FishBookState = {
  records: Record<string, FishStats>
  discoveredCount: number
  totalSpecies: number
  totalCatches: number
  storageAvailable: boolean
}

export const FISH_ZONES: readonly FishZone[] = [
  'fishing',
  'light',
  'gulls',
  'palms',
  'reef',
  'cape',
  'strait',
  'volcano',
] as const

export const FISH_ZONE_META: Record<FishZone, FishZoneMeta> = {
  fishing: {
    id: 'fishing',
    code: 1,
    region: 'bay',
    water: '연안 조류대',
    depth: '수심 12~35m',
    summary: '어선 주위로 회유성 어군과 모래바닥 어종이 고루 모이는 앞바다입니다.',
  },
  light: {
    id: 'light',
    code: 2,
    region: 'bay',
    water: '등대 암초대',
    depth: '수심 8~28m',
    summary: '해초와 거친 바위가 얽힌 암초 지대로 정착성 락피시가 풍부합니다.',
  },
  gulls: {
    id: 'gulls',
    code: 3,
    region: 'bay',
    water: '얕은 모래여울',
    depth: '수심 4~16m',
    summary: '작은 떼고기가 몰려 갈매기가 선회하는 활기찬 연안 여울입니다.',
  },
  palms: {
    id: 'palms',
    code: 4,
    region: 'bay',
    water: '온화한 모래해변',
    depth: '수심 2~12m',
    summary: '고운 모래펄과 잔잔한 만이 펼쳐져 저서어와 연안어가 쉬어 갑니다.',
  },
  reef: {
    id: 'reef',
    code: 5,
    region: 'bay',
    water: '산호·암반 해역',
    depth: '수심 10~45m',
    summary: '맑은 난류가 스쳐 지나가며 바위틈 어종과 화려한 돔류가 서식합니다.',
  },
  cape: {
    id: 'cape',
    code: 6,
    region: 'ocean',
    water: '외해 난류 표층',
    depth: '수심 60~300m',
    summary: '먼 수평선 너머 깊고 푸른 외해로 대형 회유어와 새치류가 지납니다.',
  },
  strait: {
    id: 'strait',
    code: 7,
    region: 'ocean',
    water: '냉수 급류 해협',
    depth: '수심 35~140m',
    summary: '절벽 사이로 차갑고 빠른 물살이 흘러 냉수성 어종이 모여듭니다.',
  },
  volcano: {
    id: 'volcano',
    code: 8,
    region: 'ocean',
    water: '현무암 심층 암반',
    depth: '수심 45~220m',
    summary: '검은 화산 암반이 깊게 떨어져 대형 바리과와 회유어가 출몰합니다.',
  },
}

export const FISH_SPECIES: FishSpecies[] = [
  {
    id: 'anchovy',
    name: '멸치',
    zones: ['gulls', 'palms', 'fishing'],
    minCm: 8,
    maxCm: 15,
    shape: 'slender',
    back: '#2e5d7b',
    side: '#d7e5ee',
    mark: 'stripe',
    hint: '갈매기가 낮게 선회하는 여울과 얕은 해변 수면 근처에 떼 지어 다닙니다.',
  },
  {
    id: 'sand_borer',
    name: '보리멸',
    zones: ['palms'],
    minCm: 14,
    maxCm: 26,
    shape: 'slender',
    back: '#9a8b68',
    side: '#e7dec8',
    mark: 'plain',
    hint: '야자수 해변의 고운 모래바닥 위를 낮게 미끄러지듯 오갑니다.',
  },
  {
    id: 'gizzard_shad',
    name: '전어',
    zones: ['gulls'],
    minCm: 14,
    maxCm: 25,
    shape: 'deep',
    back: '#356078',
    side: '#dce5ea',
    mark: 'spots',
    hint: '갈매기 여울의 얕고 잔잔한 수역을 은빛 비늘로 떼 지어 유영합니다.',
  },
  {
    id: 'scorpionfish',
    name: '쏨뱅이',
    zones: ['light', 'reef', 'volcano'],
    minCm: 15,
    maxCm: 32,
    shape: 'rock',
    back: '#8d3d2f',
    side: '#cf8c72',
    mark: 'spots',
    hint: '등대 밑바위와 거북바위, 화산 열도의 붉은빛 암초 구멍에 숨어 사냥합니다.',
  },
  {
    id: 'horse_mackerel',
    name: '전갱이',
    zones: ['gulls', 'fishing', 'light'],
    minCm: 16,
    maxCm: 36,
    shape: 'slender',
    back: '#3d6878',
    side: '#cfdce0',
    mark: 'stripe',
    hint: '갈매기 여울과 어선 주변, 등대 앞 조류가 만나는 표층을 무리 지어 회유합니다.',
  },
  {
    id: 'saury',
    name: '꽁치',
    zones: ['strait', 'fishing'],
    minCm: 24,
    maxCm: 38,
    shape: 'slender',
    back: '#1b456d',
    side: '#dce8f0',
    mark: 'plain',
    hint: '안개 해협과 어선 외곽의 서늘한 표층 수역을 곧게 헤엄칩니다.',
  },
  {
    id: 'sole',
    name: '참가자미',
    zones: ['strait', 'light'],
    minCm: 20,
    maxCm: 44,
    shape: 'flat',
    back: '#5c4f3d',
    side: '#a69780',
    mark: 'plain',
    hint: '안개 해협과 등대 아래 차가운 모래자갈 바닥에 납작이 엎드려 지냅니다.',
  },
  {
    id: 'mackerel',
    name: '고등어',
    zones: ['fishing', 'gulls', 'strait'],
    minCm: 24,
    maxCm: 46,
    shape: 'tuna',
    back: '#1d4f7a',
    side: '#cad9e3',
    mark: 'bars',
    hint: '어선 앞바다와 갈매기 여울, 물살 빠른 해협 중층을 빠르게 가릅니다.',
  },
  {
    id: 'kelp_greenling',
    name: '쥐노래미',
    zones: ['light'],
    minCm: 22,
    maxCm: 48,
    shape: 'rock',
    back: '#6d5a34',
    side: '#baa777',
    mark: 'bars',
    hint: '등대 앞 해초가 무성한 바위 지대에서만 모습을 드러내는 정착성 어종입니다.',
  },
  {
    id: 'rockfish',
    name: '조피볼락',
    zones: ['light', 'strait', 'volcano'],
    minCm: 22,
    maxCm: 54,
    shape: 'rock',
    back: '#353d42',
    side: '#7b8488',
    mark: 'bars',
    hint: '등대 암초와 안개 해협, 화산 열도의 어두운 바위 틈을 지킵니다.',
  },
  {
    id: 'black_porgy',
    name: '감성돔',
    zones: ['light', 'palms', 'reef'],
    minCm: 24,
    maxCm: 55,
    shape: 'deep',
    back: '#3e464d',
    side: '#9ea8b0',
    mark: 'bars',
    hint: '등대 절벽과 거북바위, 해변 갯바위 경계의 거품 이는 물살을 즐깁니다.',
  },
  {
    id: 'striped_beakfish',
    name: '돌돔',
    zones: ['reef'],
    minCm: 24,
    maxCm: 60,
    shape: 'deep',
    back: '#2c3339',
    side: '#cfd6d9',
    mark: 'bars',
    hint: '거북바위 주변의 맑고 단단한 산호 암반 사이를 굵은 줄무늬로 누빕니다.',
  },
  {
    id: 'flathead_mullet',
    name: '숭어',
    zones: ['palms', 'gulls'],
    minCm: 28,
    maxCm: 62,
    shape: 'slender',
    back: '#4e6568',
    side: '#d4ddde',
    mark: 'stripe',
    hint: '야자수 해변과 갈매기 여울의 잔잔한 물결 위로 가끔 수면을 박차고 오릅니다.',
  },
  {
    id: 'flounder',
    name: '넙치',
    zones: ['palms', 'fishing', 'gulls'],
    minCm: 30,
    maxCm: 78,
    shape: 'flat',
    back: '#6d5a43',
    side: '#b7a283',
    mark: 'spots',
    hint: '야자수 해변과 여울, 어선 아래 모래펄 바닥에 몸을 납작하게 숨깁니다.',
  },
  {
    id: 'red_seabream',
    name: '참돔',
    zones: ['reef', 'fishing', 'cape'],
    minCm: 28,
    maxCm: 82,
    shape: 'deep',
    back: '#c65852',
    side: '#e7b2a4',
    mark: 'spots',
    hint: '거북바위 암초와 어선 외곽, 해돋이섬 깊은 수심에서 은은한 붉은빛을 띱니다.',
  },
  {
    id: 'spanish_mackerel',
    name: '삼치',
    zones: ['fishing'],
    minCm: 42,
    maxCm: 98,
    shape: 'tuna',
    back: '#1e4c6f',
    side: '#d2dfe6',
    mark: 'spots',
    hint: '어선 주변 깊은 물골에서 작은 물고기 떼를 단숨에 쫓는 날렵한 포식자입니다.',
  },
  {
    id: 'sea_bass',
    name: '농어',
    zones: ['gulls', 'light', 'strait'],
    minCm: 38,
    maxCm: 98,
    shape: 'slender',
    back: '#48636d',
    side: '#dbe4e7',
    mark: 'spots',
    hint: '갈매기 여울과 등대 앞, 안개 해협 급류의 포말 속에서 작은 물고기를 쫓습니다.',
  },
  {
    id: 'pacific_cod',
    name: '대구',
    zones: ['strait'],
    minCm: 42,
    maxCm: 105,
    shape: 'rock',
    back: '#5e5642',
    side: '#c6bfa8',
    mark: 'spots',
    hint: '안개 해협의 차갑고 깊은 수로 바닥 부근에서만 낚이는 냉수성 어종입니다.',
  },
  {
    id: 'yellowtail',
    name: '방어',
    zones: ['cape', 'strait', 'volcano'],
    minCm: 48,
    maxCm: 115,
    shape: 'tuna',
    back: '#28556a',
    side: '#d5e0df',
    mark: 'stripe',
    hint: '해돋이섬과 안개 해협, 화산 열도의 거센 외해 조류를 따라 힘차게 회유합니다.',
  },
  {
    id: 'grouper',
    name: '다금바리',
    zones: ['volcano'],
    minCm: 45,
    maxCm: 125,
    shape: 'rock',
    back: '#4a4139',
    side: '#9d907f',
    mark: 'bars',
    hint: '화산 열도의 검은 현무암 심층 암반 동굴을 지키는 묵직한 대물입니다.',
  },
  {
    id: 'mahi_mahi',
    name: '만새기',
    zones: ['cape', 'volcano', 'reef'],
    minCm: 55,
    maxCm: 145,
    shape: 'deep',
    back: '#1c6f78',
    side: '#d8c25c',
    mark: 'spots',
    hint: '거북바위 외곽과 해돋이섬, 화산 열도의 따뜻한 표층 해류를 따라 다닙니다.',
  },
  {
    id: 'bluefin_tuna',
    name: '참다랑어',
    zones: ['cape', 'volcano'],
    minCm: 95,
    maxCm: 240,
    shape: 'tuna',
    back: '#143359',
    side: '#c7d5e2',
    mark: 'plain',
    hint: '해돋이섬과 화산 열도 너머 푸른 먼바다를 거침없이 누비는 대형 회유어입니다.',
  },
  {
    id: 'sailfish',
    name: '돛새치',
    zones: ['cape', 'reef'],
    minCm: 130,
    maxCm: 265,
    shape: 'bill',
    back: '#1a4673',
    side: '#c4d6e6',
    mark: 'bars',
    hint: '해돋이섬 외해와 거북바위 바깥 난류 수면 가까이에서 부채 같은 등지느러미를 펼칩니다.',
  },
  {
    id: 'blue_marlin',
    name: '청새치',
    zones: ['cape'],
    minCm: 165,
    maxCm: 330,
    shape: 'bill',
    back: '#103766',
    side: '#b7cde0',
    mark: 'bars',
    hint: '해돋이섬 먼 수평선 너머 깊고 푸른 외해에서만 만날 수 있는 전설적인 대어입니다.',
  },
]

export const FISH_META: Record<string, FishNaturalistMeta> = {
  anchovy: {
    latin: 'Engraulis japonicus',
    family: '멸치과',
    depth: '표층 0~30m',
    habitat: '연안 표층·여울',
    note: '은청색 옆줄이 뚜렷한 소형 어군으로, 바닷새와 대형 어류의 주요 먹이가 됩니다.',
    rarity: '흔함',
    weight: 18,
    belly: '#f3f7f9',
    fin: '#9eb6c4',
    accent: '#7db1cf',
    iris: '#e9dec0',
    tail: 'forked',
  },
  sand_borer: {
    latin: 'Sillago japonica',
    family: '보리멸과',
    depth: '저층 2~25m',
    habitat: '고운 모래 해변',
    note: '반투명한 모래빛 체색을 띠며 위험을 느끼면 모래 속으로 재빨리 파고듭니다.',
    rarity: '보통',
    weight: 13,
    belly: '#f7f3e8',
    fin: '#d4c8a9',
    accent: '#b9aa84',
    iris: '#d9caa2',
    tail: 'forked',
  },
  gizzard_shad: {
    latin: 'Konosirus punctatus',
    family: '청어과',
    depth: '연안 2~20m',
    habitat: '내만 여울·기수역',
    note: '등지느러미 마지막 줄기가 실처럼 길게 뻗고 몸 옆에 잔점이 줄지어 납니다.',
    rarity: '보통',
    weight: 12,
    belly: '#f4f7f8',
    fin: '#a9bcc5',
    accent: '#284556',
    iris: '#e4dec5',
    tail: 'forked',
  },
  scorpionfish: {
    latin: 'Sebastiscus marmoratus',
    family: '양볼락과',
    depth: '암초 5~40m',
    habitat: '연안 바위틈·산호초',
    note: '적갈색 얼룩무늬로 암초와 하나가 되며 등지느러미 가시가 단단히 발달했습니다.',
    rarity: '흔함',
    weight: 14,
    belly: '#e9c8b5',
    fin: '#b5614d',
    accent: '#f0dfd1',
    iris: '#d6a45e',
    tail: 'rounded',
  },
  horse_mackerel: {
    latin: 'Trachurus japonicus',
    family: '전갱이과',
    depth: '중·표층 5~60m',
    habitat: '연안 조류대·방파제',
    note: '꼬리 쪽 옆줄에 단단한 모비늘이 이어져 있으며 해 질 무렵 먹이 활동이 활발합니다.',
    rarity: '흔함',
    weight: 17,
    belly: '#eef3f4',
    fin: '#c5b878',
    accent: '#a99f57',
    iris: '#e6d89f',
    tail: 'forked',
  },
  saury: {
    latin: 'Cololabis saira',
    family: '꽁치과',
    depth: '표층 0~30m',
    habitat: '서늘한 외해·해협',
    note: '주둥이가 뾰족하고 몸이 칼날처럼 가늘어 수면 바로 아래를 빠르게 질주합니다.',
    rarity: '보통',
    weight: 12,
    belly: '#f4f8fa',
    fin: '#86a5bc',
    accent: '#598bb2',
    iris: '#dde6ec',
    tail: 'forked',
  },
  sole: {
    latin: 'Pseudopleuronectes herzensteini',
    family: '가자미과',
    depth: '저층 15~100m',
    habitat: '차가운 모래·자갈 바닥',
    note: '두 눈이 몸의 오른쪽에 모여 있으며 차가운 해류 바닥에 납작하게 밀착해 삽니다.',
    rarity: '보통',
    weight: 11,
    belly: '#dfd4be',
    fin: '#8a7a61',
    accent: '#423728',
    iris: '#cbb98f',
    tail: 'rounded',
  },
  mackerel: {
    latin: 'Scomber japonicus',
    family: '고등어과',
    depth: '표·중층 0~80m',
    habitat: '연안·해협 회유 수역',
    note: '짙은 청록색 등에 물결치는 검은 줄무늬가 선명하며 쉬지 않고 헤엄치는 회유어입니다.',
    rarity: '흔함',
    weight: 15,
    belly: '#eef4f7',
    fin: '#7a9ab0',
    accent: '#122f4a',
    iris: '#e4dec2',
    tail: 'forked',
  },
  kelp_greenling: {
    latin: 'Hexagrammos otakii',
    family: '쥐노래미과',
    depth: '암초 3~35m',
    habitat: '등대 해초밭·암반',
    note: '황갈색 얼룩과 부드러운 옆줄을 지녔으며 바위 주변 해초 숲에 영역을 두고 지냅니다.',
    rarity: '보통',
    weight: 10,
    belly: '#ded3b2',
    fin: '#958050',
    accent: '#47391e',
    iris: '#d4b56a',
    tail: 'truncate',
  },
  rockfish: {
    latin: 'Sebastes schlegelii',
    family: '양볼락과',
    depth: '암초 10~80m',
    habitat: '거친 암반·절벽 수로',
    note: '검회색 몸에 굵은 띠가 흐르고 턱이 강건해 어두운 바위 그늘에서 먹이를 덮칩니다.',
    rarity: '흔함',
    weight: 15,
    belly: '#c8cfd1',
    fin: '#4c555a',
    accent: '#20262a',
    iris: '#b7c2bc',
    tail: 'truncate',
  },
  black_porgy: {
    latin: 'Acanthopagrus schlegelii',
    family: '도미과',
    depth: '연안 3~40m',
    habitat: '갯바위·암초 경계',
    note: '은회색 체색에 옅은 세로띠가 감돌며 경계심이 강해 영리한 바위어종으로 꼽힙니다.',
    rarity: '보통',
    weight: 10,
    belly: '#e2e7ea',
    fin: '#66717a',
    accent: '#2d353c',
    iris: '#d9c57e',
    tail: 'forked',
  },
  striped_beakfish: {
    latin: 'Oplegnathus fasciatus',
    family: '돌돔과',
    depth: '암초 5~50m',
    habitat: '맑은 산호·암반 해역',
    note: '부리처럼 단단한 이빨로 성게와 조개를 깨 먹으며 선명한 일곱 줄 흑백 띠가 돋보입니다.',
    rarity: '드묾',
    weight: 6,
    belly: '#e7ecee',
    fin: '#414a52',
    accent: '#1a2026',
    iris: '#d8d2b8',
    tail: 'truncate',
  },
  flathead_mullet: {
    latin: 'Mugil cephalus',
    family: '숭어과',
    depth: '표층 0~20m',
    habitat: '해변·만 입구·여울',
    note: '머리가 납작하고 옆구리에 은은한 세로줄이 나며 맑은 날 물 위로 힘차게 도약합니다.',
    rarity: '흔함',
    weight: 14,
    belly: '#eff3f2',
    fin: '#8da0a1',
    accent: '#637a7d',
    iris: '#e1d7b4',
    tail: 'forked',
  },
  flounder: {
    latin: 'Paralichthys olivaceus',
    family: '넙치과',
    depth: '저층 5~90m',
    habitat: '연안 모래·펄 바닥',
    note: '두 눈이 왼쪽으로 몰려 있고 입이 크며 바닥 색에 맞춰 점무늬 농도를 섬세히 바꿉니다.',
    rarity: '보통',
    weight: 10,
    belly: '#e8dec9',
    fin: '#927b5d',
    accent: '#dfd2b8',
    iris: '#c9b47f',
    tail: 'rounded',
  },
  red_seabream: {
    latin: 'Pagrus major',
    family: '도미과',
    depth: '중·저층 20~120m',
    habitat: '암초 외곽·난류 깊은 수심',
    note: '연분홍빛 비늘 위에 코발트색 작은 반점이 흩뿌려진 한국 연안의 대표적인 귀어입니다.',
    rarity: '드묾',
    weight: 7,
    belly: '#f8e7e1',
    fin: '#d88276',
    accent: '#4d92b8',
    iris: '#e5be79',
    tail: 'forked',
  },
  spanish_mackerel: {
    latin: 'Scomberomorus niphonius',
    family: '고등어과',
    depth: '표·중층 10~70m',
    habitat: '연안 어장·조류 경계',
    note: '유선형 몸매에 어두운 반점이 흩어져 있으며 날카로운 이빨로 빠른 추격 사냥을 합니다.',
    rarity: '보통',
    weight: 9,
    belly: '#edf3f5',
    fin: '#5c7c94',
    accent: '#23425c',
    iris: '#d8d6bc',
    tail: 'lunate',
  },
  sea_bass: {
    latin: 'Lateolabrax japonicus',
    family: '농어과',
    depth: '연안 2~50m',
    habitat: '여울·등대 급류·해협',
    note: '길고 단단한 은빛 몸체에 아래턱이 길게 나와 있으며 거센 포말 속에서 사냥합니다.',
    rarity: '보통',
    weight: 9,
    belly: '#f3f6f7',
    fin: '#889fa6',
    accent: '#2c3d45',
    iris: '#dfd5ab',
    tail: 'forked',
  },
  pacific_cod: {
    latin: 'Gadus macrocephalus',
    family: '대구과',
    depth: '심층 40~250m',
    habitat: '냉수 해협 바닥',
    note: '등지느러미가 세 개로 나뉘고 턱 아래 수염이 돋아 있으며 찬 바다 밑바닥을 회유합니다.',
    rarity: '드묾',
    weight: 6,
    belly: '#e7e0ce',
    fin: '#8b8066',
    accent: '#463f2e',
    iris: '#d7cca6',
    tail: 'truncate',
  },
  yellowtail: {
    latin: 'Seriola quinqueradiata',
    family: '전갱이과',
    depth: '표·중층 10~100m',
    habitat: '외해 조류·해협·열도',
    note: '주둥이에서 꼬리까지 흐르는 연노랑 세로띠가 특징이며 강한 힘으로 먼 바다를 가릅니다.',
    rarity: '보통',
    weight: 9,
    belly: '#f2f6f5',
    fin: '#a5b58d',
    accent: '#c8b658',
    iris: '#e3d18d',
    tail: 'lunate',
  },
  grouper: {
    latin: 'Epinephelus bruneus',
    family: '바리과',
    depth: '심층 암반 30~180m',
    habitat: '화산 열도 검은 암반',
    note: '두터운 턱과 굵은 가로 띠를 지닌 심층 암반의 제왕으로, 험한 화산 바위틈에 서식합니다.',
    rarity: '희귀',
    weight: 4,
    belly: '#cec4b6',
    fin: '#6e6255',
    accent: '#29221d',
    iris: '#c7a45e',
    tail: 'rounded',
  },
  mahi_mahi: {
    latin: 'Coryphaena hippurus',
    family: '만새기과',
    depth: '표층 0~40m',
    habitat: '따뜻한 외해 표층',
    note: '이마가 높고 청록빛 등과 황금빛 옆구리가 어우러져 햇빛 아래 눈부신 색채를 띱니다.',
    rarity: '드묾',
    weight: 6,
    belly: '#f3eaaf',
    fin: '#2a858d',
    accent: '#1a4f66',
    iris: '#e8c454',
    tail: 'forked',
  },
  bluefin_tuna: {
    latin: 'Thunnus orientalis',
    family: '고등어과',
    depth: '외해 0~300m',
    habitat: '먼바다 대양 회유 수역',
    note: '방추형 근육과 초승달 꼬리를 갖춘 대양의 고속 유영자로, 수온이 다른 먼 바다를 횡단합니다.',
    rarity: '희귀',
    weight: 4.5,
    belly: '#e6edf3',
    fin: '#4b6c8c',
    accent: '#d0b44e',
    iris: '#dce3e8',
    tail: 'lunate',
  },
  sailfish: {
    latin: 'Istiophorus platypterus',
    family: '돛새치과',
    depth: '외해 표층 0~80m',
    habitat: '난류 외해·암초 바깥',
    note: '돛처럼 높이 솟는 등지느러미와 긴 창 모양 주둥이로 무리를 몰아 빠르게 사냥합니다.',
    rarity: '희귀',
    weight: 4,
    belly: '#eaf1f7',
    fin: '#214d7c',
    accent: '#7aa7d4',
    iris: '#d7e3ee',
    tail: 'lunate',
  },
  blue_marlin: {
    latin: 'Makaira nigricans',
    family: '돛새치과',
    depth: '외해 표층 0~200m',
    habitat: '먼 수평선 깊은 외해',
    note: '코발트빛 등과 옅은 푸른 띠, 강철 같은 긴 주둥이를 지닌 원양의 거대한 정점 포식자입니다.',
    rarity: '희귀',
    weight: 3.5,
    belly: '#e4eef7',
    fin: '#1a4270',
    accent: '#6899cc',
    iris: '#d8e3ed',
    tail: 'lunate',
  },
}

export const FISH_STORAGE_KEY = 'fleet-ops.fish-book.v1'
const STORAGE_VERSION = 1
const MAX_PLAUSIBLE_MM = 100_000

const SPECIES_BY_ID = new Map<string, FishSpecies>(
  FISH_SPECIES.map((s) => [s.id, s]),
)

const ZONE_POOLS: Record<FishZone, FishSpecies[]> = {
  fishing: [],
  gulls: [],
  strait: [],
  volcano: [],
  cape: [],
  reef: [],
  palms: [],
  light: [],
}

for (const species of FISH_SPECIES) {
  for (const zone of species.zones) {
    ZONE_POOLS[zone].push(species)
  }
}

export function getZoneSpecies(zone: FishZone): readonly FishSpecies[] {
  return ZONE_POOLS[zone] ?? ZONE_POOLS.fishing
}

export function isExclusiveToZone(species: FishSpecies, zone: FishZone): boolean {
  return species.zones.length === 1 && species.zones[0] === zone
}

export function getSpeciesById(id: string): FishSpecies | undefined {
  return SPECIES_BY_ID.get(id)
}

export function rollFish(zone: FishZone): FishCatch {
  const pool = ZONE_POOLS[zone]?.length ? ZONE_POOLS[zone] : FISH_SPECIES
  let totalWeight = 0
  for (const sp of pool) {
    totalWeight += FISH_META[sp.id]?.weight ?? 10
  }
  let target = Math.random() * totalWeight
  let picked = pool[pool.length - 1]
  for (const sp of pool) {
    target -= FISH_META[sp.id]?.weight ?? 10
    if (target <= 0) {
      picked = sp
      break
    }
  }

  // Naturalistic length bell with occasional trophy roll inside [minCm, maxCm].
  const bell = (Math.random() + Math.random() + Math.random()) / 3
  const spread = Math.random() < 0.14 ? Math.random() : bell
  const rawCm = picked.minCm + (picked.maxCm - picked.minCm) * spread
  const clampedCm = Math.max(picked.minCm, Math.min(picked.maxCm, rawCm))
  const cm = Math.round(clampedCm * 10) / 10

  return { species: picked, cm }
}

type StoredEntry = {
  count: number
  totalMm: number
  bestMm: number
}

const memoryStore = new Map<string, StoredEntry>()
let memoryDiverged = false
let lastSyncedRaw: string | null | undefined = undefined
let lastStorageObj: Storage | null = null
const listeners = new Set<() => void>()

function getLocalStorageSafe(): Storage | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage
    if (!ls || typeof ls.getItem !== 'function' || typeof ls.setItem !== 'function') {
      return null
    }
    return ls
  } catch {
    return null
  }
}

function isValidStoredEntry(raw: unknown): raw is StoredEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const rec = raw as Record<string, unknown>
  const count = rec.count
  const totalMm = rec.totalMm
  const bestMm = rec.bestMm
  if (
    typeof count !== 'number' ||
    typeof totalMm !== 'number' ||
    typeof bestMm !== 'number'
  ) {
    return false
  }
  if (
    !Number.isSafeInteger(count) ||
    !Number.isSafeInteger(totalMm) ||
    !Number.isSafeInteger(bestMm)
  ) {
    return false
  }
  if (count < 1 || bestMm < 1 || bestMm > MAX_PLAUSIBLE_MM) return false
  if (totalMm < bestMm || totalMm < count) return false
  if (totalMm > count * bestMm) return false
  return true
}

function parseStoredPayload(raw: string | null): Map<string, StoredEntry> {
  const parsed = new Map<string, StoredEntry>()
  if (typeof raw !== 'string' || raw.length === 0) return parsed
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return parsed
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return parsed
  const obj = json as Record<string, unknown>
  if (obj.v !== STORAGE_VERSION) return parsed
  const rawSpecies = obj.species
  if (!rawSpecies || typeof rawSpecies !== 'object' || Array.isArray(rawSpecies)) {
    return parsed
  }
  for (const sp of FISH_SPECIES) {
    if (!Object.prototype.hasOwnProperty.call(rawSpecies, sp.id)) continue
    const entry = (rawSpecies as Record<string, unknown>)[sp.id]
    if (isValidStoredEntry(entry)) {
      parsed.set(sp.id, {
        count: entry.count,
        totalMm: entry.totalMm,
        bestMm: entry.bestMm,
      })
    }
  }
  return parsed
}

function serializeMemoryStore(): string {
  const species: Record<string, StoredEntry> = {}
  for (const sp of FISH_SPECIES) {
    const entry = memoryStore.get(sp.id)
    if (entry) {
      species[sp.id] = {
        count: entry.count,
        totalMm: entry.totalMm,
        bestMm: entry.bestMm,
      }
    }
  }
  return JSON.stringify({ v: STORAGE_VERSION, species })
}

function syncFromStorage(): boolean {
  const ls = getLocalStorageSafe()
  if (!ls) {
    lastStorageObj = null
    return false
  }
  if (ls !== lastStorageObj) {
    lastStorageObj = ls
    lastSyncedRaw = undefined
    memoryDiverged = false
  }
  let raw: string | null
  try {
    raw = ls.getItem(FISH_STORAGE_KEY)
  } catch {
    return false
  }
  if (!memoryDiverged && raw !== lastSyncedRaw) {
    const loaded = parseStoredPayload(raw)
    memoryStore.clear()
    for (const [id, entry] of loaded) {
      memoryStore.set(id, entry)
    }
    lastSyncedRaw = raw
  }
  return true
}

function persistToStorage(): boolean {
  const ls = getLocalStorageSafe()
  if (!ls) {
    memoryDiverged = true
    return false
  }
  const payload = serializeMemoryStore()
  try {
    ls.setItem(FISH_STORAGE_KEY, payload)
    lastStorageObj = ls
    lastSyncedRaw = payload
    memoryDiverged = false
    return true
  } catch {
    memoryDiverged = true
    return false
  }
}

function toStats(entry: StoredEntry): FishStats {
  const average = Math.round(entry.totalMm / entry.count) / 10
  const best = entry.bestMm / 10
  return {
    count: entry.count,
    totalMm: entry.totalMm,
    bestMm: entry.bestMm,
    average,
    best,
  }
}

export function recordFish(c: FishCatch): {
  count: number
  average: number
  best: number
  saved: boolean
} {
  syncFromStorage()
  const id = c?.species?.id
  const cm = c?.cm
  if (
    typeof id !== 'string' ||
    !SPECIES_BY_ID.has(id) ||
    typeof cm !== 'number' ||
    !Number.isFinite(cm) ||
    cm <= 0
  ) {
    const existing = typeof id === 'string' ? memoryStore.get(id) : undefined
    if (existing) {
      const s = toStats(existing)
      return { count: s.count, average: s.average, best: s.best, saved: false }
    }
    return { count: 0, average: 0, best: 0, saved: false }
  }

  const mm = Math.max(1, Math.min(MAX_PLAUSIBLE_MM, Math.round(cm * 10)))
  const prev = memoryStore.get(id)
  const next: StoredEntry = prev
    ? {
        count: prev.count + 1,
        totalMm: prev.totalMm + mm,
        bestMm: Math.max(prev.bestMm, mm),
      }
    : {
        count: 1,
        totalMm: mm,
        bestMm: mm,
      }

  memoryStore.set(id, next)
  const saved = persistToStorage()
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      // Ignore subscriber errors
    }
  }
  const stats = toStats(next)
  return {
    count: stats.count,
    average: stats.average,
    best: stats.best,
    saved,
  }
}

export function readFishBook(): FishBookState {
  const storageAvailable = syncFromStorage()
  const records: Record<string, FishStats> = {}
  let discoveredCount = 0
  let totalCatches = 0
  for (const sp of FISH_SPECIES) {
    const entry = memoryStore.get(sp.id)
    if (entry) {
      records[sp.id] = toStats(entry)
      discoveredCount++
      totalCatches += entry.count
    }
  }
  return {
    records,
    discoveredCount,
    totalSpecies: FISH_SPECIES.length,
    totalCatches,
    storageAvailable: storageAvailable && !memoryDiverged,
  }
}

export function subscribeFishBook(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
