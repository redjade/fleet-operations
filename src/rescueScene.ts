import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Rescue, Route } from './rescue'
import { createDolphins } from './dolphins'
import { SAIL_RANGE } from './ocean'
import { createReefScene } from './reefScene'
import { createSouthScene } from './southScene'
import { createScenery, random, smooth, WIND } from './scenery'
import { createScoutPlanes } from './scoutPlanes'
import { seaHeight, seaState, type Weather } from './sea'
import { HULL_PROFILES } from './ship'
import { clamp, HARBOR_ANCHOR, isLand, terrainHeight, type Boat } from './sim'

// Everything the lighthouse mission and free sailing add to the 3D view. It is
// built on the first frame and taken out of the scene whenever neither is drawn.

const MODE = 'duel' as const
const TAU = Math.PI * 2
const BEAM_REACH = 112
const LAMP_Y = 15.15
const WAKE_LIFE = 8

const FOAM = 0,
  SLICK = 1,
  GUIDE = 2,
  RINGS = 3,
  STREAK = 4,
  SWEEP = 5,
  WAKE = 6,
  SHADE = 7,
  RIPPLE = 8
const DECAL_MAX = 112
const GLOW_MAX = 24

type V3 = [number, number, number]

// Collects painted primitives and merges them into one vertex-coloured mesh.
function kit() {
  const parts: T.BufferGeometry[] = []
  const matrix = new T.Matrix4()
  const add = (
    g: T.BufferGeometry,
    hex: number,
    [x, y, z]: V3 = [0, 0, 0],
    [rx, ry, rz]: V3 = [0, 0, 0],
  ) => {
    const geo = g.index ? g.toNonIndexed() : g
    geo.deleteAttribute('uv')
    geo.applyMatrix4(
      matrix.makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z),
    )
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const c = new T.Color(hex)
    const col = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < col.length; i += 3) c.toArray(col, i)
    geo.setAttribute('color', new T.BufferAttribute(col, 3))
    parts.push(geo)
  }
  const box = (size: V3, hex: number, at: V3, rot?: V3) =>
    add(new T.BoxGeometry(...size), hex, at, rot)
  // A thin round spar or rope between two points.
  const bar = (a: V3, b: V3, r: number, hex: number, sides = 5) => {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const dir = to.clone().sub(from)
    const g = new T.CylinderGeometry(r, r, dir.length(), sides)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.clone().normalize(),
      ),
    )
    add(g, hex, from.add(to).multiplyScalar(0.5).toArray() as V3)
  }
  const quads = (corners: V3[][], hex: number) => {
    const pos: number[] = []
    for (const [a, b, c, d] of corners) pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    add(g, hex)
  }
  const merge = () => {
    const g = mergeGeometries(parts)!
    for (const p of parts) p.dispose()
    return g
  }
  return { add, box, bar, quads, merge }
}

// A small wooden fishing vessel, bow on +X, waterline at y = 0.
function buildCraft() {
  const wood = 0x8a5f3a,
    darkWood = 0x59391f,
    cream = 0xf1e4c6,
    teal = 0x2f7076,
    red = 0x8a3a2a,
    rope = 0xc9b083,
    iron = 0x38424a,
    orange = 0xe9772e

  const k = kit()
  const half = (u: number) =>
    0.86 *
    (u > 0.42
      ? 1 - Math.pow((u - 0.42) / 0.58, 2.6)
      : 1 - 0.32 * Math.pow((0.42 - u) / 0.58, 3.2))
  const sheer = (u: number) =>
    0.62 +
    0.62 * Math.pow(Math.max(0, (u - 0.35) / 0.65), 2) +
    0.14 * Math.pow(Math.max(0, (0.35 - u) / 0.35), 2)
  const keel = (u: number) => -0.42 + 0.4 * Math.pow(u, 6)
  const hull = (u: number, v: number, side: number): V3 => [
    -2.45 + 4.75 * u + 0.36 * Math.pow(u, 4) * v,
    T.MathUtils.lerp(keel(u), sheer(u), v),
    side * half(u) * (1 - Math.pow(1 - v, 2.4)) * (0.9 + 0.1 * v),
  ]
  const deckAt = (u: number) => sheer(u) - 0.25
  const N = 16,
    strakes = [red, red, red, cream, teal, teal, teal, cream]
  strakes.forEach((color, j) => {
    const v0 = j / strakes.length,
      v1 = (j + 1) / strakes.length
    const faces: V3[][] = [[hull(0, v0, 1), hull(0, v1, 1), hull(0, v1, -1), hull(0, v0, -1)]]
    for (let i = 0; i < N; i++)
      for (const s of [-1, 1])
        faces.push([
          hull(i / N, v0, s),
          hull((i + 1) / N, v0, s),
          hull((i + 1) / N, v1, s),
          hull(i / N, v1, s),
        ])
    k.quads(faces, color)
  })
  // Planked deck, laid fore and aft in alternating tones.
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * 2 - 1,
      b = ((p + 1) / 8) * 2 - 1
    const faces: V3[][] = []
    for (let i = 0; i < N; i++) {
      const u0 = i / N,
        u1 = (i + 1) / N
      const at = (u: number, w: number): V3 => [
        -2.45 + 4.75 * u + 0.2 * Math.pow(u, 4),
        deckAt(u),
        half(u) * 0.95 * w,
      ]
      faces.push([at(u0, a), at(u1, a), at(u1, b), at(u0, b)])
    }
    k.quads(faces, p % 2 ? 0xa67c4f : 0x94693f)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < N; i++) {
      k.bar(hull(i / N, 1, s), hull((i + 1) / N, 1, s), 0.05, darkWood, 6)
      k.bar(hull(i / N, 0.62, s), hull((i + 1) / N, 0.62, s), 0.026, wood)
    }
  k.bar(hull(0, 1, -1), hull(0, 1, 1), 0.05, darkWood, 6)
  const stem = hull(1, 1, 1)
  k.bar(hull(1, 0, 1), [stem[0] + 0.03, stem[1] + 0.16, 0], 0.055, darkWood, 6)
  k.box([0.06, 0.62, 0.3], darkWood, [-2.5, -0.02, 0])

  // Wheelhouse: cream boards, timber corners, a cambered roof and a stovepipe.
  k.box([1.16, 0.96, 0.98], cream, [-0.86, 0.86, 0])
  for (const x of [-1.44, -0.28])
    for (const z of [-0.49, 0.49])
      k.box([0.07, 1, 0.07], wood, [x, 0.87, z])
  for (const s of [-1, 1]) k.box([1.2, 0.06, 0.04], wood, [-0.86, 0.82, s * 0.5])
  k.add(
    new T.CylinderGeometry(1.1, 1.1, 1.46, 14, 1, false, Math.PI / 2 - 0.56, 1.12),
    0xb4513a,
    [-0.84, 0.4, 0],
    [0, 0, Math.PI / 2],
  )
  k.box([1.5, 0.06, 1.2], darkWood, [-0.84, 1.35, 0])
  k.box([0.05, 0.72, 0.38], wood, [-1.46, 0.74, 0.12])
  k.bar([-1.16, 1.3, -0.27], [-1.16, 1.86, -0.27], 0.07, iron, 9)
  k.add(new T.ConeGeometry(0.13, 0.1, 9), iron, [-1.16, 1.97, -0.27])
  // Life ring on each side of the wheelhouse.
  for (const s of [-1, 1]) {
    k.add(new T.TorusGeometry(0.17, 0.05, 7, 18), orange, [-1.18, 0.66, s * 0.53])
    for (const [x, y] of [[-1.18, 0.83], [-1.18, 0.49]] as const)
      k.box([0.09, 0.1, 0.11], cream, [x, y, s * 0.53])
  }

  // Mast, crosstree, derrick boom and the standing rigging.
  const mastTop: V3 = [0.66, 3.02, 0]
  k.bar([0.66, 0.35, 0], mastTop, 0.052, wood, 8)
  k.add(new T.SphereGeometry(0.07, 8, 6), cream, mastTop)
  k.bar([0.66, 2.3, -0.58], [0.66, 2.3, 0.58], 0.034, darkWood, 6)
  k.bar([0.7, 0.92, 0], [1.72, 2.05, 0.1], 0.032, wood, 6)
  k.bar([1.72, 2.05, 0.1], [0.67, 2.84, 0], 0.012, rope)
  k.bar([1.72, 2.05, 0.1], [1.7, 1.42, 0.12], 0.012, rope)
  k.add(new T.TorusGeometry(0.06, 0.016, 5, 10), iron, [1.7, 1.36, 0.12])
  k.bar([0.66, 2.94, 0], [stem[0], stem[1] + 0.14, 0], 0.014, rope)
  for (const s of [-1, 1]) {
    const foot = hull(0.6, 1, s),
      aft = hull(0.5, 1, s)
    k.bar([0.66, 2.72, 0], foot, 0.014, rope)
    k.bar([0.66, 2.72, 0], aft, 0.014, rope)
    for (const u of [0.25, 0.45, 0.65])
      k.bar(
        new T.Vector3(0.66, 2.72, 0).lerp(new T.Vector3(...foot), u).toArray() as V3,
        new T.Vector3(0.66, 2.72, 0).lerp(new T.Vector3(...aft), u).toArray() as V3,
        0.011,
        rope,
      )
    // Aft gallows for the net.
    k.bar([-2.02, 0.4, s * 0.52], [-2.02, 1.42, s * 0.4], 0.04, darkWood, 6)
  }
  k.bar([-2.02, 1.42, -0.42], [-2.02, 1.42, 0.42], 0.04, darkWood, 6)
  k.bar([-2.02, 1.42, 0], [0.66, 2.88, 0], 0.013, rope)
  k.add(
    new T.ConeGeometry(0.1, 0.42, 3),
    0xd8432f,
    [0.44, 2.92, 0],
    [0, 0, Math.PI / 2],
  )

  // Working gear: net heap with floats, fish boxes, rope coil, fenders, anchor.
  k.add(new T.SphereGeometry(0.36, 10, 6).scale(1, 0.5, 1.15), 0x476f62, [-1.98, 0.6, 0])
  k.add(new T.SphereGeometry(0.22, 8, 5).scale(1, 0.6, 1), 0x3b5e55, [-1.72, 0.58, 0.32])
  for (const [x, y, z] of [
    [-1.78, 0.75, -0.2],
    [-2.06, 0.82, 0.1],
    [-1.86, 0.76, 0.26],
    [-2.2, 0.72, -0.22],
  ] as V3[])
    k.add(new T.SphereGeometry(0.075, 8, 6), orange, [x, y, z])
  k.box([0.42, 0.2, 0.3], 0x4d86a0, [1.16, 0.62, -0.3], [0, 0.12, 0])
  k.box([0.42, 0.18, 0.3], wood, [1.18, 0.81, -0.3], [0, -0.08, 0])
  for (const r of [0.15, 0.11])
    k.add(
      new T.TorusGeometry(r, 0.03, 5, 14),
      rope,
      [1.3, 0.66 + (0.15 - r), 0.24],
      [Math.PI / 2, 0, 0],
    )
  for (const s of [-1, 1])
    for (const u of [0.24, 0.5, 0.7]) {
      const [x, y, z] = hull(u, 0.72, s)
      k.add(new T.TorusGeometry(0.12, 0.045, 6, 12), 0x272d31, [x, y, z + s * 0.05])
    }
  k.bar([2, 1.12, 0.14], [2.32, 1.3, 0.14], 0.024, iron)
  k.bar([1.98, 1.02, 0.02], [2.02, 1.22, 0.28], 0.024, iron)

  // A fisher in yellow oilskins on the foredeck.
  const fx = 0.18,
    fz = 0.34
  k.add(new T.CylinderGeometry(0.085, 0.13, 0.4, 8), 0xf0b93a, [fx, 0.72, fz])
  k.box([0.14, 0.18, 0.2], 0x2f3b45, [fx, 0.46, fz])
  k.add(new T.SphereGeometry(0.085, 9, 7), 0xd9a07a, [fx, 1, fz])
  k.add(new T.ConeGeometry(0.14, 0.12, 9), 0xf0b93a, [fx, 1.09, fz])
  k.bar([fx, 0.86, fz - 0.1], [fx + 0.08, 0.62, fz - 0.17], 0.032, 0xf0b93a)

  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    side: T.DoubleSide,
    emissive: 0xffb070,
    emissiveIntensity: 0.035,
  })
  const root = new T.Group()
  root.rotation.order = 'YXZ'
  const body = new T.Mesh(k.merge(), paint)
  body.castShadow = true
  body.layers.enable(1)
  root.add(body)

  const a = kit()
  a.bar([0, 0, 0], [0.03, 0.3, 0.07], 0.032, 0xf0b93a)
  a.add(new T.SphereGeometry(0.042, 7, 5), 0xd9a07a, [0.03, 0.33, 0.08])
  const arm = new T.Mesh(a.merge(), paint)
  arm.position.set(fx, 0.86, fz + 0.1)
  root.add(arm)

  // Two hooded lamps hang from the crosstree and swing with the sea.
  const lampMat = new T.MeshBasicMaterial({ color: 0xffc27a, fog: false })
  const lamps = [-0.5, 0.5].map((z) => {
    const pivot = new T.Group()
    pivot.position.set(0.66, 2.3, z)
    const h = kit()
    h.bar([0, 0, 0], [0, -0.16, 0], 0.012, iron)
    h.add(new T.ConeGeometry(0.14, 0.13, 10, 1, true), 0x2c5a58, [0, -0.2, 0])
    h.add(new T.TorusGeometry(0.09, 0.012, 4, 12), iron, [0, -0.34, 0], [Math.PI / 2, 0, 0])
    const bulb = new T.Mesh(new T.SphereGeometry(0.085, 10, 8), lampMat)
    bulb.position.y = -0.3
    pivot.add(new T.Mesh(h.merge(), paint), bulb)
    root.add(pivot)
    return { pivot, bulb }
  })

  const g = kit()
  for (const s of [-1, 1])
    for (const x of [-0.62, -1.02]) g.box([0.27, 0.28, 0.03], 0xffc676, [x, 1.05, s * 0.49])
  for (const z of [-0.25, 0.25]) g.box([0.03, 0.28, 0.34], 0xffcf88, [-0.27, 1.05, z])
  root.add(
    new T.Mesh(g.merge(), new T.MeshBasicMaterial({ vertexColors: true })),
  )
  return { root, arm, lamps, lampMat, pipe: new T.Vector3(-1.16, 2.04, -0.27) }
}

// Navy and cream bands, a copper dome and a keeper's cottage on a stone footing.
function buildLighthouse(x: number, z: number, faceX: number, faceZ: number) {
  const navy = 0x24456a,
    cream = 0xf3ead6,
    stone = 0x8b887d,
    iron = 0x26333d,
    copper = 0x4f9184
  const ground = terrainHeight(MODE, x, z)
  const face = Math.atan2(-(faceZ - z), faceX - x)
  const k = kit(),
    lit = kit()
  k.add(new T.CylinderGeometry(3.7, 4.5, 8, 20), stone, [0, -3.7, 0])
  k.add(new T.CylinderGeometry(3.95, 3.95, 0.28, 20), 0xb1ab9c, [0, 0.36, 0])
  const radius = (u: number) => 1.42 + 1.02 * Math.pow(1 - u, 1.8)
  const bands = 7,
    base = 0.5,
    tall = 12.4
  for (let i = 0; i < bands; i++)
    k.add(
      new T.CylinderGeometry(
        radius((i + 1) / bands),
        radius(i / bands),
        tall / bands,
        28,
        1,
        true,
      ),
      i % 2 ? navy : cream,
      [0, base + ((i + 0.5) * tall) / bands, 0],
    )
  // Door and stair windows, wound around the tower.
  k.box([0.3, 1.7, 1], 0x7c3b2c, [radius(0.07) - 0.02, 1.35, 0])
  for (const [u, a] of [
    [0.32, 0],
    [0.52, 1.3],
    [0.72, 0.1],
    [0.42, 3],
    [0.64, -1.7],
  ]) {
    const r = radius(u) + 0.01
    lit.box(
      [0.14, 0.66, 0.4],
      0xffc877,
      [r * Math.cos(a), base + u * tall, -r * Math.sin(a)],
      [0, a, 0],
    )
  }
  // Gallery with railings.
  const top = base + tall
  k.add(new T.CylinderGeometry(2.15, 1.45, 0.6, 24), cream, [0, top + 0.1, 0])
  k.add(new T.CylinderGeometry(2.25, 2.25, 0.16, 24), iron, [0, top + 0.46, 0])
  for (const y of [0.92, 1.32])
    k.add(new T.TorusGeometry(2.12, 0.04, 5, 32), iron, [0, top + y, 0], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    k.bar(
      [2.12 * Math.cos(a), top + 0.5, 2.12 * Math.sin(a)],
      [2.12 * Math.cos(a), top + 1.34, 2.12 * Math.sin(a)],
      0.035,
      iron,
    )
  }
  // Lantern room: warm lens behind iron mullions.
  k.add(new T.CylinderGeometry(1.3, 1.3, 0.62, 20), navy, [0, top + 0.82, 0])
  lit.add(new T.CylinderGeometry(0.86, 0.86, 2, 16), 0xffdf9c, [0, LAMP_Y - 0.1, 0])
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    k.bar(
      [1.22 * Math.cos(a), top + 1.1, 1.22 * Math.sin(a)],
      [1.22 * Math.cos(a), top + 3.3, 1.22 * Math.sin(a)],
      0.05,
      iron,
    )
  }
  k.add(new T.CylinderGeometry(1.52, 1.52, 0.18, 24), iron, [0, top + 3.36, 0])
  k.add(
    new T.SphereGeometry(1.42, 22, 9, 0, TAU, 0, Math.PI / 2).scale(1, 0.86, 1),
    copper,
    [0, top + 3.42, 0],
  )
  k.add(new T.SphereGeometry(0.2, 10, 8), 0xdab457, [0, top + 4.76, 0])
  k.bar([0, top + 4.7, 0], [0, top + 5.8, 0], 0.04, iron)

  // Cottage a little down the slope, on the side that faces home.
  const lx = 6.4,
    lz = 2.6
  const cx = x + lx * Math.cos(face) + lz * Math.sin(face),
    cz = z - lx * Math.sin(face) + lz * Math.cos(face)
  const cy = terrainHeight(MODE, cx, cz) - ground + 0.9
  k.box([4, 6, 5], stone, [lx, cy - 3, lz])
  k.box([2.9, 1.9, 3.9], cream, [lx, cy + 0.95, lz])
  const gable = new T.CylinderGeometry(1.95, 1.95, 4.3, 3)
  k.add(gable, 0x9d4532, [lx, cy + 2.82, lz], [-Math.PI / 2, 0, 0])
  k.box([0.45, 1.7, 0.45], 0x77493c, [lx - 0.6, cy + 3.7, lz - 1.1])
  k.box([0.1, 1.2, 0.66], navy, [lx + 1.46, cy + 0.62, lz])
  for (const s of [-1, 1]) lit.box([0.1, 0.62, 0.6], 0xffc877, [lx + 1.46, cy + 1.05, lz + s * 1.2])

  const root = new T.Group()
  root.position.set(x, ground, z)
  root.rotation.y = face
  root.add(
    new T.Mesh(
      k.merge(),
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        side: T.DoubleSide,
        emissive: 0xffc890,
        emissiveIntensity: 0.04,
      }),
    ),
    new T.Mesh(
      lit.merge(),
      new T.MeshBasicMaterial({ vertexColors: true, fog: false }),
    ),
  )
  return { root, lamp: new T.Vector3(x, ground + LAMP_Y, z) }
}

const NOISE = `
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);}
`
// Keeps the picture where it is but tests depth slightly nearer the eye, so
// water decals can lie on the swell without floating. Hills still hide them.
const PULL = `
vec4 pulled(vec4 mv,float amount){
 vec4 c=projectionMatrix*mv;float d=length(mv.xyz);
 vec4 q=projectionMatrix*vec4(mv.xyz*(1.-min(amount/max(d,.001),.3)),1.);
 c.z=q.z/q.w*c.w;return c;
}`

function instanced(count: number, names: string[], flat: boolean) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      flat
        ? [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]
        : [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
      3,
    ),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  const attrs = names.map((name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    a.setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  })
  g.instanceCount = 0
  return { g, attrs }
}

// Foam, calm patches, golden ripples and light on the water: one draw call.
function createDecals() {
  const { g, attrs } = instanced(DECAL_MAX, ['place', 'shape', 'look'], true)
  const [place, shape, look] = attrs
  const time = { value: 0 }
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { t: time },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
attribute vec4 place,shape,look;
varying vec2 uvw;varying vec3 world,info;varying float range;
${PULL}
void main(){
 uvw=position.xz;info=look.xyz;
 vec2 q=position.xz*shape.xy;float c=cos(place.w),s=sin(place.w);
 world=vec3(place.x+q.x*c-q.y*s,place.y,place.z+q.x*s+q.y*c);
 vec4 mv=viewMatrix*vec4(world,1.);range=length(mv.xyz);
 gl_Position=pulled(mv,clamp(range*.014,.4,5.));
}`,
      fragmentShader: `
uniform float t;varying vec2 uvw;varying vec3 world,info;varying float range;
${NOISE}
void main(){
 vec2 p=world.xz,e=1.-uvw*uvw;
 float soft=smoothstep(0.,.5,e.x)*smoothstep(0.,.5,e.y);
 float kind=info.x,a=0.,solid=1.;vec3 c=vec3(1.);
 float rad=length(uvw);
 if(kind<.5){ // breaking crest
  float d=uvw.x-(.3-.55*uvw.y*uvw.y)+(n(p*.8)-.5)*.6;
  float crest=exp(-d*d*16.)*smoothstep(.22,.62,n(p*1.35+t*.12));
  float lace=smoothstep(.52,.8,n(p*1.9-t*.1))*smoothstep(.15,-.25,d)*.5;
  a=clamp(crest*1.25+lace,0.,1.)*soft;c=vec3(1.,.87,.79);
 }else if(kind<1.5){ // sheltered, glassy water
  float body=smoothstep(1.,.25,rad+(n(p*.22+t*.03)-.5)*.5);
  a=body*(.7+.3*n(p*vec2(.5,.9)+t*.08));c=vec3(.93,.69,.6);
 }else if(kind<2.5){ // golden ripple pointing along +x
  float bend=.45-.75*uvw.y*uvw.y,rag=(n(p*1.1+t*.3)-.5)*.13;
  float d=uvw.x-bend+rag,d2=d+.5;
  a=(exp(-d*d*42.)+.45*exp(-d2*d2*60.))*soft*(.65+.5*n(p*2.2+t*.5));
  c=vec3(1.,.74,.29);solid=.3;
 }else if(kind<3.5){ // golden rings spreading from a drop
  for(int i=0;i<2;i++){
   float age=fract(info.z+float(i)*.5);
   float d=(rad-age*.88+(n(p*.9+t*.2)-.5)*.05)*(17.-6.*age);
   a+=exp(-d*d)*(1.-age)*smoothstep(0.,.14,age);
  }
  a=a*(.7+.4*n(p*1.8))+.1*smoothstep(.8,0.,rad);
  a*=smoothstep(1.,.85,rad);c=vec3(1.,.75,.31);solid=.3;
 }else if(kind<4.5){ // broken reflection of a lamp, bright end at -x
  float u=.5+.5*uvw.x;
  float wob=(n(vec2(u*9.-t*.5,p.x*.2+info.z))-.5)*.75;
  float width=.3+.45*u;
  float streak=exp(-pow((uvw.y+wob*u)/width,2.)*3.);
  float glint=smoothstep(.3,.72,n(vec2(u*22.+t*.6,uvw.y*1.6+info.z)));
  a=streak*mix(1.,glint,smoothstep(.0,.3,u))*pow(1.-u,1.15)*smoothstep(0.,.06,u)*smoothstep(0.,.35,e.y);
  c=vec3(1.,.63,.27);solid=0.;
 }else if(kind<5.5){ // where the lighthouse beam brushes the sea
  float body=exp(-rad*rad*3.6)*smoothstep(1.,.75,rad);
  a=body*(.35+.9*smoothstep(.42,.78,n(p*vec2(.7,1.05)+t*.35)));
  c=vec3(1.,.77,.45);solid=0.;
 }else if(kind<6.5){ // wake of the little boat
  a=smoothstep(1.,.2,rad)*smoothstep(.3,.7,n(p*2.1+info.z))*.9;c=vec3(1.,.89,.82);
 }else if(kind<7.5){ // shadow of a bird
  a=smoothstep(1.,.15,rad+(n(p*2.4+t*.6)-.5)*.3);c=vec3(.015,.07,.1);
 }else{ // pale ripples spreading from something afloat
  for(int i=0;i<2;i++){
   float age=fract(info.z+float(i)*.5);
   float d=(rad-age*.88+(n(p*1.3+t*.2)-.5)*.06)*(15.-5.*age);
   a+=exp(-d*d)*(1.-age)*smoothstep(0.,.14,age);
  }
  a*=smoothstep(1.,.85,rad)*(.6+.5*n(p*2.1));c=vec3(.88,.95,.98);solid=.7;
 }
 a=clamp(a*info.y,0.,1.)*mix(1.,.4,smoothstep(180.,650.,range));
 if(a<.004)discard;
 gl_FragColor=vec4(c*a,a*solid);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  let count = 0
  return {
    mesh,
    begin(t: number) {
      count = 0
      time.value = t
    },
    push(
      kind: number,
      x: number,
      y: number,
      z: number,
      yaw: number,
      length: number,
      width: number,
      alpha: number,
      phase = 0,
    ) {
      if (count >= DECAL_MAX || alpha < 0.005) return
      place.setXYZW(count, x, y, z, yaw)
      shape.setXYZW(count, length / 2, width / 2, 0, 0)
      look.setXYZW(count, kind, alpha, phase, 0)
      count++
    },
    end() {
      g.instanceCount = count
      mesh.visible = count > 0
      place.needsUpdate = shape.needsUpdate = look.needsUpdate = true
    },
  }
}

// Camera-facing lamp glows and engine vapour, hidden by hills like any object.
function createGlows() {
  const { g, attrs } = instanced(GLOW_MAX, ['spot', 'tone', 'look'], false)
  const [spot, tone, look] = attrs
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader: `
attribute vec4 spot,tone,look;varying vec2 uvw;varying vec4 col;varying float smoke;
${PULL}
void main(){
 uvw=position.xy;col=tone;smoke=look.x;
 vec4 mv=viewMatrix*vec4(spot.xyz,1.);float d=length(mv.xyz);
 vec4 c=pulled(mv,look.y);
 vec4 o=projectionMatrix*vec4(mv.xyz+vec3(position.xy*spot.w,0.),1.);
 gl_Position=vec4(o.xy,c.z/c.w*o.w,o.w);
 col.a*=exp(-d*d*.0000022);
}`,
      fragmentShader: `
varying vec2 uvw;varying vec4 col;varying float smoke;
void main(){
 float d=dot(uvw,uvw);if(d>1.)discard;
 float rim=(1.-d)*(1.-d);
 float a=smoke>.5?rim*exp(-d*1.5):rim*(exp(-d*70.)*1.1+exp(-d*13.)*.42+.13);
 vec3 c=smoke>.5?col.rgb:mix(col.rgb,vec3(1.,.95,.82),exp(-d*90.)*.8);
 a=clamp(a*col.a,0.,1.);
 gl_FragColor=vec4(c*a,smoke>.5?a:0.);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  let count = 0
  return {
    mesh,
    begin() {
      count = 0
    },
    push(
      p: { x: number; y: number; z: number },
      size: number,
      color: V3,
      alpha: number,
      smoke: boolean,
      pull: number,
    ) {
      if (count >= GLOW_MAX || alpha < 0.004) return
      spot.setXYZW(count, p.x, p.y, p.z, size)
      tone.setXYZW(count, ...color, alpha)
      look.setXYZW(count, smoke ? 1 : 0, pull, 0, 0)
      count++
    },
    end() {
      g.instanceCount = count
      mesh.visible = count > 0
      spot.needsUpdate = tone.needsUpdate = look.needsUpdate = true
    },
  }
}

function createBeam() {
  const strength = { value: 0 }
  const mesh = new T.Mesh(
    new T.CylinderGeometry(7.5, 0.5, 1, 36, 1, true)
      .translate(0, 0.5, 0)
      .rotateZ(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { strength },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
varying float along,range;varying vec3 nrm,eye;
void main(){
 along=position.x;vec4 mv=modelViewMatrix*vec4(position,1.);
 // The cone is stretched along x only, so its cross-section gives the normal.
 nrm=(modelViewMatrix*vec4(0.,normalize(position.yz+vec2(1e-5)),0.)).xyz;
 eye=-mv.xyz;range=length(mv.xyz);gl_Position=projectionMatrix*mv;
}`,
      fragmentShader: `
uniform float strength;varying float along,range;varying vec3 nrm,eye;
void main(){
 float face=abs(dot(normalize(nrm),normalize(eye)));
 float a=pow(face,2.2)*pow(1.-along,1.35)*smoothstep(0.,.02,along);
 a*=smoothstep(8.,55.,range)*strength;
 gl_FragColor=vec4(vec3(1.,.8,.5),a);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return { mesh, strength }
}

type Cue = {
  x: number
  z: number
  yaw: number
  length: number
  width: number
  alpha: number
  period: number
  offset: number
  kind: number
}
type P2 = { x: number; z: number }

function along(path: readonly P2[], distance: number): (P2 & { yaw: number }) | null {
  let left = distance
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (len > 0.01 && left <= len) {
      const u = left / len
      return {
        x: a.x + (b.x - a.x) * u,
        z: a.z + (b.z - a.z) * u,
        yaw: Math.atan2(b.z - a.z, b.x - a.x),
      }
    }
    left -= len
  }
  return null
}

function pathLength(path: readonly P2[]) {
  let sum = 0
  for (let i = 1; i < path.length; i++)
    sum += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
  return sum
}

// The sheltered route shows glassy patches; the open one breaks into whitecaps.
function layCues(r: Rescue): Cue[] {
  const rng = random(7411)
  const cues: Cue[] = []
  const windYaw = Math.atan2(WIND.z, WIND.x)
  const lay = (route: Route, count: number) => {
    const path = r.paths[route]
    const total = pathLength(path)
    const from = Math.min(58, total * 0.25)
    for (let i = 0; i < count; i++) {
      const at = along(path, from + ((i + 0.2 + rng() * 0.6) / count) * (total - from))
      if (!at) continue
      const inner = route === 'inner'
      const off = (rng() * 2 - 1) * (inner ? 8 : 21)
      const x = at.x - Math.sin(at.yaw) * off,
        z = at.z + Math.cos(at.yaw) * off
      if (isLand(MODE, x, z, 4)) continue
      const long = !inner && i % 5 === 0
      cues.push({
        x,
        z,
        yaw: inner ? at.yaw + (rng() - 0.5) * 0.4 : windYaw + (rng() - 0.5) * 0.4,
        length: inner ? 15 + rng() * 9 : long ? 6 : 2.8 + rng() * 1.6,
        width: inner ? 6 + rng() * 4 : long ? 23 + rng() * 8 : 7 + rng() * 6,
        alpha: inner ? 0.2 : long ? 0.5 : 0.8,
        period: inner ? 15 + rng() * 6 : 6 + rng() * 3.5,
        offset: rng(),
        kind: inner ? SLICK : FOAM,
      })
    }
  }
  lay('inner', 13)
  lay('outer', 36)
  return cues
}

function build(r: Rescue) {
  const root = new T.Group()
  const craft = buildCraft()
  const tower = buildLighthouse(r.beacon.x, r.beacon.z, r.home.x, r.home.z)
  const beam = createBeam()
  const decals = createDecals()
  const glows = createGlows()
  beam.mesh.position.copy(tower.lamp)
  root.add(craft.root, tower.root, beam.mesh, decals.mesh, glows.mesh)
  return { root, craft, tower, beam, decals, glows }
}

export function createRescueScene(scene: T.Scene) {
  let made: ReturnType<typeof build> | null = null
  let shown = false
  let cues: Cue[] = []
  let paths: Rescue['paths'] | null = null
  let lastTime = -1
  let lastPhase: Rescue['phase'] | null = null
  let answeredAt = -100
  let craftSpeed = 0
  let craftShown = false
  const lastCraft = new T.Vector2()
  let wake: { x: number; z: number; yaw: number; t: number }[] = []
  const v = new T.Vector3()
  const craftAt = new T.Vector3()
  const scenery = createScenery(scene)
  const scouts = createScoutPlanes(scene)
  const reef = createReefScene(scene)
  const south = createSouthScene(scene)
  const dolphins = createDolphins(scene)

  // The breakwater light, in the same place as buildHarbor() puts its lantern.
  const quayYaw = Math.atan2(-HARBOR_ANCHOR.x, -HARBOR_ANCHOR.z)
  const homeLight = new T.Vector3(-8.5, 6.02, 15.1)
    .applyAxisAngle(new T.Vector3(0, 1, 0), quayYaw)
    .add(new T.Vector3(HARBOR_ANCHOR.x, 0, HARBOR_ANCHOR.z))

  function hide() {
    if (!shown) return
    scenery.hide()
    scouts.hide()
    reef.hide()
    south.hide()
    dolphins.hide()
    made?.root.removeFromParent()
    shown = craftShown = false
    paths = null
    lastTime = -1
  }

  function restart(r: Rescue) {
    // Free sailing has no routes to tell apart.
    if (r.free) cues = []
    else if (paths !== r.paths || !cues.length) cues = layCues(r)
    paths = r.paths
    wake = []
    craftSpeed = 0
    answeredAt = -100
    lastPhase = r.phase
    dolphins.reset()
    lastTime = -1
    lastCraft.set(r.craft.x, r.craft.z)
  }

  function update(
    r: Rescue | null,
    b: Boat,
    dusk: boolean,
    weather: Weather,
    camera: T.Camera,
    reduceFx: boolean,
  ) {
    if (!r) return hide()
    made ??= build(r)
    if (!shown) {
      scene.add(made.root)
      shown = true
    }
    const { craft, tower, beam, decals, glows } = made
    const t = r.world.time
    if (paths !== r.paths || t < lastTime - 0.01) restart(r)
    const dt = lastTime < 0 ? 0 : t - lastTime
    lastTime = t
    const eye = camera.position
    const level = (x: number, z: number) => seaHeight(x, z, t, weather, MODE) + 0.05
    // On a clear free-sailing day the lamps are only a faint gleam.
    const range = r.free ? SAIL_RANGE[weather] : Infinity
    const visibility = (p: { x: number; z: number }) =>
      smooth((range - Math.hypot(p.x - b.x, p.z - b.z)) / 36)
    const lightUp = dusk ? 1 : r.free ? (weather === 'clear' ? 0.2 : 0.65) : 0.6
    // Lamp halos are sized for the naked eye. Magnified, they would hide the very
    // tower and boat the player is trying to make out.
    const scoped = !!r.free?.scope.open
    const halo = r.free && scoped ? 1.1 / r.free.scope.zoom : 1
    decals.begin(t)
    glows.begin()

    if (r.free) {
      const shade = (
        x: number,
        z: number,
        yaw: number,
        length: number,
        width: number,
        alpha: number,
      ) => decals.push(SHADE, x, level(x, z), z, yaw, length, width, alpha)
      scouts.update({
        planes: r.free.scope.planes,
        ship: b,
        time: t,
        dt,
        weather,
        dusk,
        eye,
        scoped,
        shade,
      })
      if (Math.hypot(b.x, b.z) > range + 150) scenery.hide()
      else scenery.update({
        range,
        rescue: r,
        ship: b,
        time: t,
        dt,
        weather,
        dusk,
        reduceFx,
        shade,
        ripple: (x, z, size, alpha, phase) =>
          decals.push(RIPPLE, x, level(x, z), z, 0, size, size, alpha, phase),
      })
      reef.update({
        ship: b,
        range,
        time: t,
        dt,
        weather,
        dusk,
        reduceFx,
        eye,
        halo,
        glow: (p, size, color, alpha, pull) =>
          glows.push(p, size, color, alpha, false, pull),
        ripple: (x, z, size, alpha, phase) =>
          decals.push(RIPPLE, x, level(x, z), z, 0, size, size, alpha, phase),
      })
      south.update({
        ship: b,
        range,
        time: t,
        dt,
        weather,
        dusk,
        reduceFx,
        eye,
        halo,
        glow: (p, size, color, alpha, pull) =>
          glows.push(p, size, color, alpha, false, pull),
        ripple: (x, z, size, alpha, phase) =>
          decals.push(RIPPLE, x, level(x, z), z, 0, size, size, alpha, phase),
      })
      dolphins.update({
        rescue: r,
        ship: b,
        time: t,
        dt,
        weather,
        dusk,
        scoped,
        reduceFx,
      })
    } else {
      scenery.hide()
      scouts.hide()
      reef.hide()
      south.hide()
      dolphins.hide()
    }

    // Sea state on the two routes.
    cues.forEach((c, i) => {
      if (r.free || (reduceFx && i % 2)) return
      const life = (t / c.period + c.offset) % 1
      const drift = (life - 0.5) * (c.kind === FOAM ? 5 : 1.5)
      const x = c.x + WIND.x * drift,
        z = c.z + WIND.z * drift
      const fade = Math.sin(life * Math.PI)
      decals.push(
        c.kind,
        x,
        level(x, z),
        z,
        c.yaw,
        c.length,
        c.width,
        c.alpha * (c.kind === SLICK ? 0.55 + 0.45 * fade : fade) * (reduceFx ? 0.7 : 1),
      )
    })

    // Lighthouse: one slow warm beam and a soft patch where it meets the sea.
    const turn = (t * TAU) / (reduceFx ? 26 : 14) + 2.2
    const lamp = tower.lamp
    beam.mesh.rotation.set(0, -turn, -Math.atan2(lamp.y, BEAM_REACH))
    beam.mesh.scale.set(Math.hypot(lamp.y, BEAM_REACH), 1, 1)
    const lampLight = lightUp * visibility(tower.lamp)
    tower.root.visible = beam.mesh.visible = lampLight > 0
    beam.strength.value = (reduceFx ? 0.13 : 0.24) * lampLight
    const toEye = Math.atan2(eye.z - lamp.z, eye.x - lamp.x)
    const facing = Math.pow(Math.max(0, Math.cos(turn - toEye)), 18)
    const lampDist = eye.distanceTo(lamp)
    glows.push(
      lamp,
      Math.max(8, lampDist * 0.045) * (1 + facing * (reduceFx ? 0.06 : 0.22)) * halo,
      [1, 0.74, 0.38],
      (0.62 + facing * (reduceFx ? 0.08 : 0.26)) * lampLight,
      false,
      2.6,
    )
    const sx = lamp.x + Math.cos(turn) * BEAM_REACH * 0.94,
      sz = lamp.z + Math.sin(turn) * BEAM_REACH * 0.94
    if (!isLand(MODE, sx, sz, 6))
      decals.push(SWEEP, sx, level(sx, sz), sz, turn, 54, 19, (reduceFx ? 0.17 : 0.32) * lampLight)

    // A lamp's reflection stretches over the water toward the viewer.
    const reflection = (
      x: number,
      z: number,
      length: number,
      width: number,
      alpha: number,
      seed: number,
    ) => {
      const yaw = Math.atan2(eye.z - z, eye.x - x)
      const ex = x + Math.cos(yaw) * length,
        ez = z + Math.sin(yaw) * length
      if (isLand(MODE, x, z, 0.5) || isLand(MODE, ex, ez, 0.5)) return
      const cx = (x + ex) / 2,
        cz = (z + ez) / 2
      decals.push(STREAK, cx, level(cx, cz), cz, yaw, length, width, alpha, seed)
    }
    const mirrorU = lamp.y / (lamp.y + Math.max(2, eye.y))
    const mx = lamp.x + (eye.x - lamp.x) * mirrorU,
      mz = lamp.z + (eye.z - lamp.z) * mirrorU
    if (eye.y < 140)
      reflection(mx, mz, Math.min(48, 12 + lampDist * 0.12), 4 + lampDist * 0.018, 0.3 * lampLight, 3.7)

    // Home light on the breakwater; its reflection lingers after arrival.
    const homeDist = eye.distanceTo(homeLight)
    const arrived = r.phase === 'arrived'
    glows.push(
      homeLight,
      Math.max(2.4, homeDist * 0.02) * halo,
      [1, 0.76, 0.42],
      0.55 * lightUp * visibility(homeLight),
      false,
      1.2,
    )
    if (eye.y < 140) {
      const yaw = Math.atan2(eye.z - homeLight.z, eye.x - homeLight.x)
      reflection(
        homeLight.x + Math.cos(yaw) * 3,
        homeLight.z + Math.sin(yaw) * 3,
        arrived ? 26 : 14,
        arrived ? 4.5 : 3,
        (arrived ? 0.75 : 0.4) * lightUp * visibility(homeLight),
        8.1,
      )
    }

    // The fishing boat rides the same sea as the warships.
    const { x, z, heading } = r.craft
    const moved = Math.hypot(x - lastCraft.x, z - lastCraft.y)
    if (moved > 12) wake = []
    else if (dt > 0)
      craftSpeed += (Math.min(8, moved / dt) - craftSpeed) * (1 - Math.exp(-dt * 3))
    lastCraft.set(x, z)
    const answered =
      (r.phase === 'choice' || r.phase === 'escort') &&
      lastPhase !== null &&
      lastPhase !== 'choice' &&
      lastPhase !== 'escort' &&
      lastPhase !== 'arrived'
    if (answered) answeredAt = t
    lastPhase = r.phase

    // A high camera could peek over the island before the search is over.
    craftShown = (r.visible || !!r.found || eye.y < 95) && visibility(r.craft) > 0
    craft.root.visible = craftShown
    if (craftShown) {
      const st = seaState(x, z, t, weather, MODE)
      const hc = Math.cos(heading),
        hs = Math.sin(heading)
      const lively = reduceFx ? 0.35 : 1
      const roll =
        clamp(-(-st.slopeX * hs + st.slopeZ * hc) * 0.9, 0.3) + Math.sin(t * 1.15) * 0.055
      const pitch =
        clamp((st.slopeX * hc + st.slopeZ * hs) * 0.9, 0.24) + Math.sin(t * 0.93 + 1) * 0.035
      // The drawn swell flattens with distance from the ship. Follow it through the
      // glass, where a boat hanging above the water would show.
      const rise = scoped
        ? st.y * (1 - 0.4 * smooth((Math.hypot(x - b.x, z - b.z) - 60) / 180))
        : st.y
      craft.root.position.set(x, rise + Math.sin(t * 1.05) * 0.07 * lively, z)
      craft.root.rotation.set(roll * lively, -heading, pitch * lively, 'YXZ')

      // Two slow pulses of light and a wave of the arm say "we are here".
      const since = t - answeredAt
      const reply =
        since >= 0 && since < 5.2
          ? Math.pow(Math.sin((since / 2.6) * Math.PI), 2) * (reduceFx ? 0.45 : 1)
          : 0
      const hail = since >= 0 && since < 6.5 ? 1 : r.phase === 'signal' ? 0.6 : 0
      // At work in free sailing, the fisher hauls the net hand over hand.
      craft.arm.rotation.x = hail
        ? 0.15 + Math.sin(t * (reduceFx ? 2 : 4.2)) * 0.45 * hail
        : r.free
          ? 1.7 + Math.sin(t * (reduceFx ? 0.7 : 1.4)) * 0.5
          : 2.5
      craft.lamps.forEach(({ pivot }, i) => {
        pivot.rotation.x = -roll * lively * 0.8 + Math.sin(t * 1.6 + i) * 0.07 * lively
        pivot.rotation.z = -pitch * lively * 0.8
      })
      const breath = 0.8 + 0.1 * Math.sin(t * 1.3) * lively + 0.55 * reply
      craft.lampMat.color.setRGB(1, 0.62 + 0.25 * reply, 0.27 + 0.35 * reply)
      craft.root.updateMatrixWorld(true)
      craftAt.set(x, rise + 1.1, z)
      const dist = eye.distanceTo(craftAt)
      for (const { bulb } of craft.lamps) {
        bulb.getWorldPosition(v)
        glows.push(
          v,
          Math.max(1.35, dist * 0.0165) * (1 + 0.45 * reply) * halo,
          [1, 0.56, 0.2],
          breath * (r.visible ? 1 : 0.8) * lightUp,
          false,
          0.7,
        )
      }
      if (eye.y < 140) {
        const yaw = Math.atan2(eye.z - z, eye.x - x)
        reflection(
          x + Math.cos(yaw) * 0.9,
          z + Math.sin(yaw) * 0.9,
          Math.min(24, 6 + dist * 0.1),
          1.9 + dist * 0.012,
          0.75 * breath * lightUp,
          1.3,
        )
      }

      // Engine vapour drifts downwind from the stovepipe.
      const puffs = reduceFx ? 3 : 7
      const pipe = craft.pipe.clone().applyMatrix4(craft.root.matrixWorld)
      if (dist < 170)
        for (let i = 0; i < puffs; i++) {
          const age = (t * 0.22 + i / puffs) % 1
          v.set(
            pipe.x + WIND.x * age * 2.3 + Math.sin(i * 2.4 + t * 0.6) * 0.14 * age,
            pipe.y + age * 1.75,
            pipe.z + WIND.z * age * 2.3,
          )
          glows.push(v, 0.13 + age * 0.62, [0.93, 0.82, 0.76], 0.5 * (1 - age) * smooth(age * 6), true, 0.1)
        }

      const run = smooth(craftSpeed / 3)
      if (run > 0.05) {
        for (const s of [-1, 1]) {
          const wx = x + hc * 0.9 - hs * s * 1.05,
            wz = z + hs * 0.9 + hc * s * 1.05
          decals.push(WAKE, wx, level(wx, wz), wz, heading + s * 0.3, 3.6, 0.9, 0.75 * run, s)
        }
      }
    }
    const tail = wake[wake.length - 1]
    if (craftSpeed > 0.25 && (!tail || Math.hypot(x - tail.x, z - tail.z) > 1.7))
      wake.push({ x, z, yaw: heading, t })
    wake = wake.filter((p) => t - p.t < WAKE_LIFE).slice(-24)
    if (craftShown)
      for (const p of wake) {
        const age = (t - p.t) / WAKE_LIFE
        const px = p.x - Math.cos(p.yaw) * 2.6,
          pz = p.z - Math.sin(p.yaw) * 2.6
        decals.push(WAKE, px, level(px, pz), pz, p.yaw, 3.6, 1.3 + age * 3.6, 0.6 * (1 - age), p.t)
      }

    // Golden ripples: a short run ahead of the ship and a drop at the goal.
    const zoom = T.MathUtils.clamp(Math.hypot(eye.x - b.x, eye.y, eye.z - b.z) / 75, 1, 2.6)
    const gold = reduceFx ? 0.7 : 1
    const ring = (px: number, pz: number, size: number, alpha: number) =>
      decals.push(
        RINGS,
        px,
        level(px, pz),
        pz,
        0,
        size,
        size,
        alpha * gold,
        (t * (reduceFx ? 0.12 : 0.26)) % 1,
      )
    if (r.free) {
      // Only a quiet ripple where the player last pointed.
      if (b.goal && !scoped && Math.hypot(b.goal[0] - b.x, b.goal[1] - b.z) < range)
        decals.push(
          RIPPLE,
          b.goal[0],
          level(b.goal[0], b.goal[1]),
          b.goal[1],
          0,
          8 * zoom,
          8 * zoom,
          0.6 * gold,
          (t * (reduceFx ? 0.1 : 0.2)) % 1,
        )
    } else if (r.goal && !arrived) {
      const dx = r.goal.x - b.x,
        dz = r.goal.z - b.z
      const dist = Math.hypot(dx, dz)
      const yaw = Math.atan2(dz, dx)
      const gap = 6.8 * zoom
      const first = HULL_PROFILES[b.ship].halfLength + 4
      const count = reduceFx ? 3 : 5
      const flow = reduceFx ? 0.5 : (t * 0.36) % 1
      for (let i = 0; i < count; i++) {
        const s = first + (i + flow) * gap
        if (s > dist - 6) break
        const px = b.x + Math.cos(yaw) * s,
          pz = b.z + Math.sin(yaw) * s
        if (isLand(MODE, px, pz, 2)) break
        const fade = Math.sin(((i + flow) / count) * Math.PI)
        decals.push(GUIDE, px, level(px, pz), pz, yaw, 4.6 * zoom, 7 * zoom, 0.85 * fade * gold)
      }
      if (dist > 5) ring(r.goal.x, r.goal.z, 11 * zoom, 0.85)
    } else if (!r.goal) {
      // Nothing chosen yet: mark the mouth of each way that is still open.
      const leaving = (r.phase === 'depart' || r.phase === 'search') && !r.outbound
      const returning = r.phase === 'choice' && !r.route
      if (leaving || returning)
        for (const route of ['inner', 'outer'] as const) {
          const path = r.paths[route]
          const total = pathLength(path)
          const at = along(path, leaving ? Math.min(62, total * 0.35) : Math.max(total - 46, total * 0.6))
          if (at) ring(at.x, at.z, 13 * zoom, 0.8)
        }
    }

    decals.end()
    glows.end()
  }

  // Generous touch target in screen space, ignoring a boat behind the island.
  function hitCraft(
    r: Rescue,
    camera: T.Camera,
    px: number,
    py: number,
    width: number,
    height: number,
  ): boolean {
    if (!shown || !craftShown || !r.visible) return false
    const c = v.copy(craftAt).project(camera)
    if (c.z > 1 || c.z < -1) return false
    const reach = (4 / Math.max(1, camera.position.distanceTo(craftAt))) * height * 1.27
    const away = Math.hypot(((c.x + 1) / 2) * width - px, ((1 - c.y) / 2) * height - py)
    if (away > Math.max(44, reach)) return false
    for (let i = 1; i < 28; i++) {
      v.lerpVectors(craftAt, camera.position, i / 28)
      const ground = terrainHeight(MODE, v.x, v.z)
      if (ground > 0.4 && ground > v.y) return false
    }
    return true
  }

  return { update, hitCraft }
}
