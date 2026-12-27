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
  bismarck: {
    name: '비스마르크',
    en: 'BISMARCK',
    year: '1941',
    code: '1941',
    role: '전함',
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
const bisHull = 0x7d8992,
  bisMid = 0x5c6872,
  bisRoof = 0x2c343b,
  bisDark = 0x262d34

type Pt = [number, number, number]
const sides = [-1, 1]
const sheer = (x: number) => 1.22 + 0.28 * Math.pow(Math.max(0, (x - 8) / 8), 2)
const bisSheer = (x: number) =>
  1.18 + 0.26 * Math.pow(Math.max(0, (x - 8) / 8), 2)

function pieces(
  mat: T.MeshStandardMaterial,
  beamSpan = 4,
  sheerFn: (x: number) => number = sheer,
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
        finish[i * 3] = 0.5 + a / 32
        finish[i * 3 + 1] =
          kind === 2
            ? 0.5 + p.getZ(i) / beamSpan
            : (p.getY(i) + 0.38) / (sheerFn(a) + 0.38)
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

const stations = [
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
]
function width(x: number, list = stations) {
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

const bisStations = [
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
]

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

export function createShip(kind: ShipClass, tint = 0): ShipModel {
  return kind === 'bismarck' ? bismarck() : battleship(tint)
}
