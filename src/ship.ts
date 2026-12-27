import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { navalFinish } from './finish'

const steel = 0x9babb4,
  dark = 0x35424b,
  white = 0xc3c9c7,
  glass = 0x142833,
  blue = 0x607381
const mat = navalFinish()
type Pt = [number, number, number]
function pieces() {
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
            ? 0.5 + p.getZ(i) / 4
            : (p.getY(i) + 0.38) / (sheer(a) + 0.38)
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
const sides = [-1, 1]
const sheer = (x: number) => 1.22 + 0.28 * Math.pow(Math.max(0, (x - 8) / 8), 2)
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
function width(x: number) {
  const i = Math.max(
    1,
    stations.findIndex((s) => s[0] >= x),
  )
  const [a, b] = stations[i - 1],
    [c, d] = stations[i]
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
  const { tube, box, build } = pieces()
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
function gunhouse() {
  const p = pieces()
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
    for (const [x, l, r, tip, c] of [
      [1.097, 0.39, 0.205, 0.16, dark],
      [1.59, 0.68, 0.14, 0.122, blue],
      [1.94, 0.052, 0.136, 0.136, dark],
      [2.81, 1.74, 0.111, 0.081, blue],
      [3.678, 0.05, 0.09, 0.09, steel],
      [3.705, 0.011, 0.065, 0.065, 0x11181c],
    ]) {
      tube(c, x, 0.684 + 0.115 * (x - 1), z, r, l, -1.456, tip)
    }
  }
  return p.build()
}
export function battleship(slot = 0) {
  const root = new T.Group(),
    p = pieces()
  buildHull(p, slot)
  superstructure(p)
  for (const s of sides) {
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
  const gun = gunhouse()
  const turrets = [8.92, 6.36, -9.95].map((x, i) => {
    const obj = i ? gun.clone() : gun
    obj.position.set(x, i === 1 ? 1.9 : 1.22, 0)
    root.add(obj)
    return obj
  })
  return { root, turrets }
}
