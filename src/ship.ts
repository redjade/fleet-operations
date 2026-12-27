import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const steel = 0x79909e,
  dark = 0x34495a,
  white = 0xe0e7e4,
  glass = 0x193541
const mat = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  side: T.DoubleSide,
})
function pieces() {
  const parts: T.BufferGeometry[] = []
  function add(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    shape.deleteAttribute('uv')
    shape.computeVertexNormals()
    const color = new T.Color(c)
    const values = new Float32Array(shape.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i)
    shape.setAttribute('color', new T.BufferAttribute(values, 3))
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
  ) => add(new T.BoxGeometry(l, h, w), c, x, y, z, rx, ry, rz)
  const tube = (
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    rz = 0,
    top = r,
  ) => add(new T.CylinderGeometry(top, r, h, 14), c, x, y, z, 0, 0, rz)
  return {
    add,
    box,
    tube,
    build: () => new T.Mesh(mergeGeometries(parts), mat),
  }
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
export function battleship(slot = 0) {
  const root = new T.Group()
  const { box, tube, add, build } = pieces()
  const stations = [
    [-16, 0.73],
    [-15, 1.3],
    [-12, 1.66],
    [-7, 1.92],
    [4, 1.96],
    [8, 1.78],
    [11, 1.32],
    [14, 0.54],
    [16, 0.01],
  ]
  const band = (
    y: number,
    h: number,
    scale: number,
    taper: number,
    c: number,
  ) => {
    const v: number[] = []
    for (let i = 1; i < stations.length; i++) {
      const [x, w] = stations[i - 1],
        [X, W] = stations[i]
      for (const s of [-1, 1]) {
        const a = [x, y, w * s * taper],
          b = [X, y, W * s * taper],
          d = [x, y + h, w * s * scale],
          e = [X, y + h, W * s * scale]
        v.push(
          ...a,
          ...d,
          ...b,
          ...b,
          ...d,
          ...e,
          ...d,
          ...e,
          x,
          y + h,
          0,
          x,
          y + h,
          0,
          ...e,
          X,
          y + h,
          0,
        )
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    add(g, c, 0, 0, 0)
  }
  band(-1, 1.22, 1, 0.83, 0x283e50)
  band(0.21, 0.96, 1, 1, slot ? 0x557990 : 0x61788e)
  band(1.16, 0.065, 0.96, 1, 0xc49c70)
  box(steel, -16, 0.58, 0, 0.04, 1.18, 1.46)
  for (let i = 1; i < stations.length; i++) {
    const [x, w] = stations[i - 1],
      [X, W] = stations[i]
    for (const s of [-1, 1]) {
      const length = Math.hypot(X - x, W - w)
      box(
        white,
        (X + x) / 2,
        1.37,
        (s * (W + w)) / 2,
        length,
        0.026,
        0.026,
        0,
        -s * Math.atan2(W - w, X - x),
      )
      for (let j = 0; j < length; j += 0.65)
        box(
          white,
          x + (j * (X - x)) / length,
          1.3,
          s * (w + ((W - w) * j) / length),
          0.024,
          0.19,
          0.024,
        )
    }
  }
  for (let i = -14; i < 13; i += 0.56)
    for (const z of [-1, 1]) {
      const w = stations.findIndex(([x]) => x > i)
      const [x0, z0] = stations[w - 1],
        [x1, z1] = stations[w]
      box(
        dark,
        i,
        0.91,
        z * (z0 + ((z1 - z0) * (i - x0)) / (x1 - x0)),
        0.108,
        0.086,
        0.045,
      )
    }
  tube(steel, 6.36, 1.59, 0, 0.92, 0.71)
  box(steel, -1, 1.56, 0, 14, 0.67, 2.38)
  for (const [x, l, y, w] of [
    [-1, 11, 2.16, 1.95],
    [-1, 9.5, 2.57, 1.52],
    [2.2, 2.3, 3, 1.5],
    [2.18, 1.6, 3.6, 1.35],
    [2.05, 1.4, 4.2, 1.16],
    [-5, 1.75, 3, 1.36],
  ]) {
    box(steel, x, y, 0, l, 0.56, w)
    box(white, x, y + 0.3, 0, l + 0.1, 0.06, w + 0.15)
    for (const s of [-1, 1])
      for (let j = 0; j < l - 0.1; j += 0.21)
        box(
          glass,
          x - l / 2 + 0.14 + j,
          y + 0.12,
          (s * w) / 2,
          0.135,
          0.13,
          0.035,
        )
  }
  for (const x of [0.25, -3.4]) {
    tube(steel, x, 3.42, 0, 0.55, 1.6)
    tube(dark, x, 4.22, 0, 0.59, 0.37)
    tube(0x152636, x, 4.41, 0, 0.45, 0.035)
    for (let j = 0; j < 3; j++) tube(white, x, 3.2 + j * 0.28, 0, 0.566, 0.036)
  }
  for (const [x, h] of [
    [1.85, 6.5],
    [-4.9, 5.1],
  ]) {
    tube(dark, x, h - 1.35, 0, 0.084, 3.1, 0, 0.04)
    for (let j = 0; j < 3; j++)
      box(steel, x, h - j * 0.47, 0, 0.08, 0.055, 2 - j * 0.38)
    for (const s of [-1, 1]) {
      box(dark, x, h - 1.45, s * 0.36, 0.065, 2.7, 0.065, -s * 0.26)
      box(dark, x - 1.24, h - 0.77, s * 0.49, 0.022, 3.02, 0.022, 0, 0, -0.96)
    }
    box(0x40596a, x, h + 0.32, 0, 0.08, 0.41, 0.98)
    box(white, x, h + 0.32, 0, 0.1, 0.025, 0.99)
  }
  for (let i = -3; i <= 3; i++)
    for (const s of [-1, 1]) {
      const x = i * 1.8 - 0.65
      tube(dark, x, 1.76, s * 1.4, 0.39, 0.52)
      box(0x92a6b1, x, 2.05, s * 1.4, 0.72, 0.45, 0.59)
      for (const dx of [-0.13, 0.13])
        box(dark, x + dx, 2.21, s * 1.97, 0.066, 0.075, 1.02, -s * 0.18)
    }
  for (const x of [-14, -12.6, -8.2, 5.4, 11.35])
    for (const s of [-1, 1]) {
      const z = s * (Math.abs(x) > 10 ? 0.89 : 1.33)
      tube(steel, x, 1.35, z, 0.32, 0.28)
      for (let i = 0; i < 4; i++)
        box(dark, x + i * 0.09 - 0.135, 1.63, z, 0.031, 0.04, 0.75, -s * 0.56)
    }
  for (const x of [-12.15, -7.82, 4.5, 11.1, 12.65]) {
    for (const s of [-1, 1]) tube(dark, x, 1.32, s * 0.39, 0.115, 0.2)
  }
  for (const s of [-1, 1]) {
    for (const x of [-6.4, -1.45, 3.92]) {
      box(white, x, 2.63, s * 1.19, 0.05, 1.1, 0.05)
      box(steel, x, 3.05, s * 1.2, 0.16, 0.06, 0.15)
    }
    for (const x of [-4.22, -2.1, 0.99, 3.35]) {
      box(steel, x, 2.23, s * 1.14, 0.33, 0.5, 0.32)
      tube(white, x, 2.54, s * 1.14, 0.158, 0.12)
    }
    for (let i = 0; i < 6; i++)
      box(0x4f6272, -7.6, 1.36 + i * 0.106, s * 0.75, 0.05, 0.043, 0.43)
  }
  for (const z of [-0.6, 0.6]) box(steel, -14.34, 1.54, z, 3.16, 0.13, 0.13)
  tube(white, -15.95, 2, 0, 0.033, 1.65)
  box(slot ? 0x36c9ce : 0x1560ae, -16.32, 2.55, 0, 0.75, 0.48, 0.026)
  box(white, -16.32, 2.55, 0, 0.75, 0.075, 0.03)
  root.add(build())
  const turrets = [8.92, 6.36, -9.95].map((x, i) => {
    const t = pieces()
    t.tube(dark, 0, 0.16, 0, 0.92, 0.32)
    t.box(0x879aa5, 0, 0.62, 0, 1.86, 0.81, 1.8)
    t.box(0xaab7bb, -0.08, 1.04, 0, 1.7, 0.07, 1.83)
    for (const s of [-1, 1]) {
      t.box(dark, -0.48, 0.75, s * 0.922, 0.44, 0.16, 0.1)
      t.box(steel, -0.48, 0.82, s * 0.93, 0.48, 0.06, 0.14)
      t.box(white, -0.2, 0.6, s * 0.908, 1.26, 0.035, 0.036)
      t.tube(steel, -0.44, 1.106, s * 0.55, 0.18, 0.08)
    }
    for (const z of [-0.52, 0, 0.52]) {
      t.tube(dark, 2.13, 0.98, z, 0.12, 3.04, -1.46, 0.082)
      t.tube(steel, 1.25, 0.89, z, 0.17, 1, -1.46, 0.14)
    }
    const obj = t.build()
    obj.position.set(x, i === 1 ? 1.93 : 1.25, 0)
    obj.rotation.y = i === 2 ? Math.PI : 0
    root.add(obj)
    return obj
  })
  return { root, turrets }
}
