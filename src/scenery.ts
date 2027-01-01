import * as T from 'three'
import { SPOTS, type Rescue } from './rescue'
import { seaHeight, type Weather } from './sea'
import { DUEL_ISLANDS, HARBOR_ANCHOR, isLand, terrainHeight } from './sim'

// Living scenery for free sailing: a coconut grove, a flock of gulls and the
// net floats of the fishing boat. Everything is instanced and built once; its
// GPU buffers are released whenever free sailing is not on screen.

const MODE = 'duel' as const
const TAU = Math.PI * 2
export const WIND = { x: -0.9167, z: 0.3996 }
const UPWIND = Math.atan2(-WIND.z, -WIND.x)
const BREEZE: Record<Weather, number> = { clear: 0.36, fog: 0.16, storm: 0.85, typhoon: 1.25 }
// Share of the flock that stays out in each weather.
const FLOCK: Record<Weather, number> = { clear: 1, fog: 0.8, storm: 0.6, typhoon: 0.3 }

export const smooth = (u: number) => {
  const c = T.MathUtils.clamp(u, 0, 1)
  return c * c * (3 - 2 * c)
}

export function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const lerp = T.MathUtils.lerp

type V3 = [number, number, number]
type Ring = { at: V3; r: number; hex: number; flex: V3 }

// Triangles with smooth normals, vertex colours and a `flex` attribute that
// tells the vertex shader how each point moves.
function mesher() {
  const pos: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    flex: number[] = []
  const color = new T.Color()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const tri = (p: V3[], n: V3[], e: V3[], hex: number) => {
    a.set(...p[0])
    b.set(...p[1]).sub(a)
    c.set(...p[2]).sub(a)
    // Wind every face so that its front agrees with the given normal.
    const order = b.cross(c).dot(a.set(...n[0])) < 0 ? [0, 2, 1] : [0, 1, 2]
    color.set(hex)
    for (const i of order) {
      pos.push(...p[i])
      nor.push(...n[i])
      flex.push(...e[i])
      col.push(color.r, color.g, color.b)
    }
  }
  const quad = (p: V3[], n: V3[], e: V3[], hex: number) => {
    for (const [i, j, k] of [
      [0, 1, 2],
      [0, 2, 3],
    ])
      tri([p[i], p[j], p[k]], [n[i], n[j], n[k]], [e[i], e[j], e[k]], hex)
  }
  const tube = (rings: Ring[], sides: number, axis: 'x' | 'y') => {
    const around = (k: number): V3 => {
      const u = Math.cos((k / sides) * TAU),
        v = Math.sin((k / sides) * TAU)
      return axis === 'y' ? [u, 0, v] : [0, u, v]
    }
    const point = ({ at, r }: Ring, n: V3): V3 => [
      at[0] + n[0] * r,
      at[1] + n[1] * r,
      at[2] + n[2] * r,
    ]
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const lo = rings[i - 1],
          hi = rings[i],
          m = around(k),
          n = around(k + 1)
        quad(
          [point(lo, m), point(lo, n), point(hi, n), point(hi, m)],
          [m, n, n, m],
          [lo.flex, lo.flex, hi.flex, hi.flex],
          hi.hex,
        )
      }
  }
  const build = () => {
    const g = new T.BufferGeometry()
    for (const [name, data] of [
      ['position', pos],
      ['normal', nor],
      ['color', col],
      ['flex', flex],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3))
    return g
  }
  return { tri, quad, tube, build }
}

// A coconut palm: ringed trunk bowing toward +x, then arching feathered fronds.
// flex = trunk sway, frond sway, frond phase.
function palmGeometry(height: number, bow: number, seed: number) {
  const m = mesher()
  const rng = random(seed)
  const trunk = (u: number): V3 => [bow * (1 - Math.pow(1 - u, 1.9)), height * u, 0]
  const rings: Ring[] = []
  for (let i = 0; i <= 16; i++) {
    const u = lerp(-0.24, 1, i / 16),
      up = Math.max(0, u)
    rings.push({
      at: trunk(u),
      r: 0.16 - 0.065 * up + 0.13 * Math.pow(1 - Math.min(1, up * 5), 2) + (i % 2) * 0.012,
      hex: i % 2 ? 0x94816a : 0x776550,
      flex: [up * up, 0, 0],
    })
  }
  m.tube(rings, 7, 'y')

  const top = trunk(1)
  const FRONDS = 17,
    STEPS = 9
  for (let i = 0; i < FRONDS; i++) {
    const age = i / (FRONDS - 1),
      dry = i >= FRONDS - 2
    const yaw = i * 2.4 + rng() * 0.4,
      phase = i * 1.7
    const length = height * 0.12 + 1.85 + rng() * 0.6 - (dry ? 0.7 : 0)
    const rise = dry ? -0.75 : lerp(1.2, -0.1, age) + rng() * 0.15
    const curl = dry ? 0.7 : 1.35 + rng() * 0.5
    const leaf = dry ? 0xa98d58 : [0x93ac45, 0x5f933d, 0x467f38, 0x568640][i % 4]
    const side: V3 = [-Math.sin(yaw), 0, Math.cos(yaw)]
    const at = new T.Vector3(...top),
      dir = new T.Vector3()
    const aim = (s: number) => {
      const el = rise - curl * s
      dir.set(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el))
    }
    const n: V3 = [Math.cos(yaw) * 0.3, 0.95, Math.sin(yaw) * 0.3]
    for (let j = 0; j < STEPS * 2; j++) {
      const s = j / (STEPS * 2),
        next = (j + 1) / (STEPS * 2)
      aim(s)
      const from = at.clone()
      at.addScaledVector(dir, length / (STEPS * 2))
      const e0: V3 = [1, s * s * 0.85, phase],
        e1: V3 = [1, next * next * 0.85, phase]
      const w = 0.035 * (1 - s) + 0.008
      const edge = (p: T.Vector3, k: number): V3 => [p.x + side[0] * k, p.y + 0.01, p.z + side[2] * k]
      m.quad(
        [edge(from, -w), edge(from, w), edge(at, w), edge(at, -w)],
        [n, n, n, n],
        [e0, e0, e1, e1],
        dry ? 0x8a6f47 : 0x9a9c55,
      )
      if (j < 2) continue
      const reach = length * 0.31 * Math.pow(Math.sin(Math.PI * (0.1 + 0.84 * s)), 0.7)
      for (const k of [-1, 1]) {
        const out = reach * (0.88 + rng() * 0.24),
          drop = out * (0.22 + 0.3 * s + rng() * 0.12)
        const tip: V3 = [
          at.x + side[0] * k * out * 0.86 + dir.x * out * 0.5,
          at.y + dir.y * out * 0.5 - drop,
          at.z + side[2] * k * out * 0.86 + dir.z * out * 0.5,
        ]
        const nk: V3 = [n[0] + side[0] * k * 0.35, 0.85, n[2] + side[2] * k * 0.35]
        m.tri(
          [from.toArray() as V3, at.toArray() as V3, tip],
          [nk, nk, nk],
          [e0, e1, [1, next * next * 0.85 + 0.16, phase + s * 2.5]],
          leaf,
        )
      }
    }
  }
  // Coconuts tucked under the crown.
  for (let i = 0; i < 5; i++) {
    const a = i * 1.35 + 0.4,
      x = top[0] + Math.cos(a) * 0.2,
      y = top[1] - 0.16 - (i % 2) * 0.1,
      z = Math.sin(a) * 0.2
    m.tube(
      [-1, -0.6, 0.2, 0.8, 1].map((h) => ({
        at: [x, y + h * 0.15, z] as V3,
        r: 0.125 * Math.sqrt(1 - h * h),
        hex: i % 2 ? 0x7c6a35 : 0x6b7f38,
        flex: [1, 0, 0] as V3,
      })),
      6,
      'y',
    )
  }
  return m.build()
}

const SHOULDER = 0.07,
  WRIST = 0.43

// A gull gliding toward +x. flex = wing side (0 for the body), beyond the wrist.
function gullGeometry() {
  const m = mesher()
  const rest: V3 = [0, 0, 0]
  const ring = (x: number, y: number, r: number, hex: number): Ring => ({
    at: [x, y, 0],
    r,
    hex,
    flex: rest,
  })
  m.tube(
    [
      ring(0.5, 0.02, 0.002, 0xe8a930),
      ring(0.4, 0.035, 0.024, 0xe8a930),
      ring(0.35, 0.04, 0.058, 0xf7f8f5),
      ring(0.27, 0.035, 0.066, 0xf7f8f5),
      ring(0.12, 0, 0.1, 0xf4f6f5),
      ring(-0.1, -0.01, 0.098, 0xf4f6f5),
      ring(-0.3, 0.01, 0.045, 0xf4f6f5),
      ring(-0.4, 0.015, 0.012, 0xf4f6f5),
    ],
    8,
    'x',
  )
  const up: V3 = [0, 1, 0]
  m.quad(
    [
      [-0.28, 0.02, -0.035],
      [-0.28, 0.02, 0.035],
      [-0.54, 0.015, 0.12],
      [-0.54, 0.015, -0.12],
    ],
    [up, up, up, up],
    [rest, rest, rest, rest],
    0xf4f6f5,
  )
  // Span stations: distance out, leading edge, trailing edge.
  const span: V3[] = [
    [SHOULDER, 0.14, -0.1],
    [0.25, 0.19, -0.07],
    [WRIST, 0.21, -0.04],
    [0.62, 0.15, -0.04],
    [0.82, 0.04, -0.07],
    [1, -0.13, -0.15],
  ]
  for (const side of [-1, 1])
    for (let i = 1; i < span.length; i++) {
      const outer = i > 2 ? 1 : 0
      const e: V3 = [side, outer, 0]
      const at = ([z, lead, trail]: V3, chord: number): V3 => [
        lerp(lead, trail, chord),
        0.045 + 0.02 * Math.sin(Math.PI * Math.min(1, chord + 0.2)),
        z * side,
      ]
      const strip = (from: number, to: number, hex: number) =>
        m.quad(
          [at(span[i - 1], from), at(span[i], from), at(span[i], to), at(span[i - 1], to)],
          [up, up, up, up],
          [e, e, e, e],
          hex,
        )
      const tip = i === span.length - 1
      strip(0, 0.74, tip ? 0x2b3036 : i === 4 ? 0x7d8992 : 0xaebbc5)
      strip(0.74, 1, tip ? 0x2b3036 : 0xf4f6f5)
    }
  return m.build()
}

// Lambert shading keeps the scene's own sun, dusk and fog; only motion is added.
function living(
  key: string,
  uniforms: Record<string, T.IUniform>,
  head: string,
  chunks: Record<string, string>,
  emissive: number,
) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    let code = head + shader.vertexShader
    for (const [name, body] of Object.entries(chunks))
      code = code.replace(`#include <${name}>`, body)
    shader.vertexShader = code
  }
  mat.customProgramCacheKey = () => `scenery-${key}`
  return mat
}

function createPalms() {
  const wind = { value: new T.Vector2() }
  const mat = living(
    'palm',
    { wind },
    'attribute vec3 flex;uniform vec2 wind;\n',
    {
      project_vertex: `
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 vec2 root=instanceMatrix[3].xz,blow=vec2(${WIND.x},${WIND.z});
 float own=dot(root,vec2(.71,.43));
 // Gusts travel downwind through the grove.
 float push=wind.y*(.6+.28*sin(wind.x*.7-dot(root,blow)*.11)+.12*sin(wind.x*1.9+own));
 mvPosition.xz+=blow*push*(flex.x*.8+flex.y*.9);
 mvPosition.xz+=vec2(-blow.y,blow.x)*wind.y*(flex.x*.09*sin(wind.x*1.1+own)+flex.y*.2*sin(wind.x*2.3+flex.z+own));
 mvPosition.y+=flex.y*wind.y*.3*sin(wind.x*3.1+flex.z+own)-flex.x*push*push*.1;
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`,
    },
    0x10170a,
  )

  const rng = random(8123)
  const isle = DUEL_ISLANDS.find((i) => i.harbor) ?? DUEL_ISLANDS[0]
  const placed: { x: number; z: number; out: number }[] = []
  const plant = (x: number, z: number) => {
    if (
      terrainHeight(MODE, x, z) < 0.3 ||
      Math.hypot(x - HARBOR_ANCHOR.x, z - HARBOR_ANCHOR.z) < 23.5 ||
      placed.some((p) => Math.hypot(p.x - x, p.z - z) < 2.1)
    )
      return false
    placed.push({ x, z, out: Math.atan2(z - isle.z, x - isle.x) })
    return true
  }
  const cluster = (count: number, pick: () => [number, number]) => {
    for (let tries = count * 8; count > 0 && tries > 0; tries--) if (plant(...pick())) count--
  }
  // Dense stands on both shores that flank the harbor as a ship comes home,
  // thinner ones around the rest of the island and a few at the named spot.
  const homeward = Math.atan2(-isle.z, -isle.x)
  for (const [bearing, count] of [
    [1.05, 15],
    [-1.05, 15],
    [1.65, 8],
    [-1.7, 8],
    [2.7, 7],
  ])
    cluster(count, () => {
      const a = homeward + bearing + (rng() + rng() - 1) * 0.42
      let shore = 6
      while (shore < 60 && isLand(MODE, isle.x + Math.cos(a) * shore, isle.z + Math.sin(a) * shore))
        shore += 0.5
      const r = shore - 1.3 - rng() * rng() * 9
      return [isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r]
    })
  cluster(9, () => {
    const a = rng() * TAU,
      r = Math.sqrt(rng()) * 8
    return [SPOTS.palms.x + Math.cos(a) * r, SPOTS.palms.z + Math.sin(a) * r]
  })

  const obj = new T.Object3D(),
    tint = new T.Color()
  const meshes = [palmGeometry(5.6, 1.4, 31), palmGeometry(6.9, 2.3, 77), palmGeometry(4.6, 0.8, 59)].map(
    (g, kind, all) => {
      const mine = placed.filter((_, i) => i % all.length === kind)
      const mesh = new T.InstancedMesh(g, mat, mine.length)
      mine.forEach(({ x, z, out }, i) => {
        obj.position.set(x, terrainHeight(MODE, x, z) - 0.05, z)
        // Trunks lean out over the water, each a little differently.
        obj.rotation.set(0, -out + (rng() - 0.5) * 1.5, 0)
        obj.scale.setScalar(0.84 + rng() * 0.36)
        obj.updateMatrix()
        mesh.setMatrixAt(i, obj.matrix)
        const v = 0.86 + rng() * 0.22
        mesh.setColorAt(i, tint.setRGB(v * (0.96 + rng() * 0.1), v, v * 0.94))
      })
      return mesh
    },
  )
  return { meshes, wind: wind.value }
}

type Bird = {
  boat: boolean
  sits: boolean
  radius: number
  oval: number
  pace: number
  phase: number
  quirk: number
  alt: number
  dip: number
  beat: number
  size: number
  rest: { x: number; z: number; yaw: number }
  lift: number
  here: number
}

function makeBirds(): Bird[] {
  const rng = random(4409)
  return Array.from({ length: 27 }, (_, i) => {
    const boat = i % 7 === 3,
      sits = !boat && i % 4 === 2
    const radius = boat ? 5 + rng() * 4 : 7 + rng() * 15
    const a = rng() * TAU,
      r = 3 + rng() * 9
    return {
      boat,
      sits,
      radius,
      oval: 0.6 + rng() * 0.5,
      pace: ((rng() < 0.3 ? -1 : 1) * (4.2 + rng() * 2)) / radius,
      phase: rng() * TAU,
      quirk: rng() * TAU,
      alt: boat ? 4.4 + rng() * 2.6 : 3.6 + rng() * 9,
      dip: rng() < 0.45 ? 1 : 0,
      beat: 9 + rng() * 4,
      size: 0.82 + rng() * 0.4,
      rest: { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: UPWIND + (rng() - 0.5) * 0.9 },
      lift: sits ? 0 : 1,
      here: 1,
    }
  })
}

function createFlock() {
  const birds = makeBirds()
  const geo = gullGeometry()
  const pose = new T.InstancedBufferAttribute(new Float32Array(birds.length * 3), 3)
  pose.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('pose', pose)
  // pose = shoulder angle, wrist angle, how far the wings are folded.
  const mat = living(
    'gull',
    {},
    `attribute vec3 flex,pose;
vec2 swing(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
`,
    {
      beginnormal_vertex: `
 vec3 objectNormal=normal;
 if(flex.x!=0.){float a=(pose.x+flex.y*pose.y)*(1.-pose.z);objectNormal=vec3(0.,cos(a),-flex.x*sin(a));}`,
      begin_vertex: `
 vec3 transformed=position;
 if(flex.x!=0.){
  float open=1.-pose.z,hinge=${(WRIST - SHOULDER).toFixed(2)};
  vec3 q=vec3(position.x,position.y-.045,abs(position.z)-${SHOULDER});
  if(flex.y>.5){
   q.z-=hinge;q.z*=1.-.55*pose.z;
   q.zy=swing(q.zy,pose.y*open);q.xz=swing(q.xz,pose.z*.2);q.z+=hinge;
  }
  q.zy=swing(q.zy,pose.x*open);q.xz=swing(q.xz,pose.z*1.4);
  transformed=vec3(q.x+.1*pose.z,q.y+.045+.03*pose.z,flex.x*(q.z+${SHOULDER}));
 }`,
    },
    0x1c1f22,
  )
  const mesh = new T.InstancedMesh(geo, mat, birds.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.layers.enable(1)
  const tint = new T.Color()
  birds.forEach((b, i) => {
    // Young gulls are mottled brown, adults white and grey.
    if (i % 6 === 5) tint.setRGB(0.66, 0.57, 0.48)
    else tint.setScalar(0.92 + 0.08 * Math.sin(b.quirk))
    mesh.setColorAt(i, tint)
  })
  return { birds, mesh, pose }
}

// A bird's place on its own loop around a centre. Returns how low it skims.
function fly(b: Bird, clock: number, out: T.Vector3) {
  const a = clock * b.pace + b.phase
  const skim = b.dip * Math.pow(Math.max(0, Math.sin(clock * 0.17 + b.phase * 3)), 14)
  const cruise =
    b.alt * (1 + 0.2 * Math.sin(a * 0.61 + b.quirk)) + 0.8 * Math.sin(clock * 0.31 + b.phase)
  out.set(
    b.radius * (Math.cos(a) + 0.16 * Math.cos(a * 2.3 + b.quirk)),
    lerp(cruise, 0.4, skim),
    b.radius * (b.oval * Math.sin(a) + 0.16 * Math.sin(a * 1.7 + b.quirk)),
  )
  return skim
}

export type SceneryFrame = {
  rescue: Rescue
  range: number
  ship: { x: number; z: number }
  time: number
  dt: number
  weather: Weather
  dusk: boolean
  reduceFx: boolean
  shade: (x: number, z: number, yaw: number, length: number, width: number, alpha: number) => void
  ripple: (x: number, z: number, size: number, alpha: number, phase: number) => void
}

const FLOATS = 11

// Apply the same horizon to repeated details (trees, gulls, buoys).
// One material per batch, with no per-object CPU updates or extra draw calls.
export function limitScenery(meshes: T.InstancedMesh[]) {
  const horizon = { value: new T.Vector3() }
  const materials = new Set(meshes.flatMap(m => [m.material].flat()))
  for (const mat of materials) {
    const prepare = mat.onBeforeCompile.bind(mat)
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-offshore'
    mat.onBeforeCompile = (shader, renderer) => {
      prepare(shader, renderer)
      shader.uniforms.sailEye = horizon
      shader.vertexShader = 'uniform vec3 sailEye; varying float coastAlpha;\n' +
        shader.vertexShader.replace('void main() {', `void main() {
          float coastRange = length(instanceMatrix[3].xz - sailEye.xy);
          coastAlpha = 1. - smoothstep(sailEye.z * .56, sailEye.z * .83, coastRange);`)
      shader.fragmentShader = 'varying float coastAlpha;\n' +
        shader.fragmentShader.replace('void main() {', `void main() {
          if (coastAlpha < 1. && coastAlpha <= fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))))) discard;`)
    }
  }
  return horizon.value
}

function buildScenery() {
  const palms = createPalms()
  const flock = createFlock()
  const floats = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.13, 1),
    new T.MeshLambertMaterial({ color: 0xf08a3c, emissive: 0x2a1206 }),
    FLOATS,
  )
  floats.instanceMatrix.setUsage(T.DynamicDrawUsage)
  floats.frustumCulled = false
  const meshes = [...palms.meshes, flock.mesh, floats]
  const root = new T.Group()
  root.add(...meshes)
  return { root, meshes, palms, flock, floats, horizon: limitScenery(meshes) }
}

export function createScenery(scene: T.Scene) {
  let made: ReturnType<typeof buildScenery> | null = null
  let shown = false
  // Own clock, so a calmer pace for reduced motion never makes anything jump.
  let clock = 0
  let breeze = BREEZE.clear
  const obj = new T.Object3D()
  const p0 = new T.Vector3(),
    p1 = new T.Vector3(),
    p2 = new T.Vector3()

  function hide() {
    if (!shown || !made) return
    shown = false
    made.root.removeFromParent()
    // three uploads these again if the player comes back.
    for (const mesh of made.meshes) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
  }

  function update(f: SceneryFrame) {
    made ??= buildScenery()
    if (!shown) {
      scene.add(made.root)
      shown = true
    }
    const { palms, flock, floats } = made
    const { weather, reduceFx, ship, time } = f
    made.horizon.set(ship.x, ship.z, f.range)
    const { craft } = f.rescue
    const dt = T.MathUtils.clamp(f.dt, 0, 0.25)
    clock += dt * (reduceFx ? 0.5 : 1)
    const ease = 1 - Math.exp(-dt * 0.8)
    breeze += (BREEZE[weather] - breeze) * ease
    palms.wind.set(clock, breeze * (reduceFx ? 0.4 : 1))
    const level = (x: number, z: number) => seaHeight(x, z, time, weather, MODE)

    const sunY = f.dusk ? 14 : 31
    const shadow = (weather === 'clear' ? 0.34 : 0.12) * (f.dusk ? 0.5 : 1)
    const H = 0.12
    flock.birds.forEach((b, i) => {
      const home = b.boat ? craft : SPOTS.gulls
      fly(b, clock - H, p0)
      fly(b, clock + H, p2)
      const skim = fly(b, clock, p1)
      const vx = (p2.x - p0.x) / (2 * H),
        vy = (p2.y - p0.y) / (2 * H),
        vz = (p2.z - p0.z) / (2 * H)
      const speed = Math.max(0.5, Math.hypot(vx, vz))
      const ax = (p2.x + p0.x - 2 * p1.x) / (H * H),
        az = (p2.z + p0.z - 2 * p1.z) / (H * H)
      let yaw = Math.atan2(vz, vx)
      let bank = T.MathUtils.clamp(Math.atan(((az * vx - ax * vz) / speed) * 0.24), -0.9, 0.9)
      let pitch = Math.atan2(vy, speed) * 0.7
      let x = home.x + p1.x,
        y = p1.y,
        z = home.z + p1.z

      // Gusts shove the birds about; they make room for a passing ship.
      const buffet = breeze * (reduceFx ? 0.3 : 1)
      x += WIND.x * buffet * Math.sin(clock * 0.9 + b.quirk)
      z += WIND.z * buffet * Math.sin(clock * 0.9 + b.quirk)
      bank += buffet * 0.14 * Math.sin(clock * 2.1 + b.phase)
      y += 8 * smooth((20 - Math.hypot(x - ship.x, z - ship.z)) / 12)
      if (skim > 0.02) y += level(x, z) * skim

      let fold = 0,
        effort = 0.1 + 0.9 * smooth((vy + 0.3 + 0.8 * Math.sin(clock * 0.45 + b.phase)) / 1.2)
      if (b.sits) {
        const sx = home.x + b.rest.x,
          sz = home.z + b.rest.z
        const alarmed = weather === 'typhoon' || Math.hypot(sx - ship.x, sz - ship.z) < 24
        b.lift += ((alarmed ? 1 : 0) - b.lift) * (1 - Math.exp(-dt * (alarmed ? 0.9 : 0.3)))
        const up = smooth(b.lift),
          sy = level(sx, sz) + 0.05
        const facing = b.rest.yaw + 0.25 * Math.sin(clock * 0.2 + b.phase)
        x = lerp(sx, x, up)
        y = lerp(sy, y, up)
        z = lerp(sz, z, up)
        yaw = facing + wrap(yaw - facing) * up
        bank *= up
        pitch *= up
        fold = 1 - smooth(up * 8)
        effort = Math.max(effort, 1 - smooth((up - 0.7) / 0.3))
        if (fold > 0.5) f.ripple(sx, sz, 2.1, 0.32, (clock * 0.22 + b.phase) % 1)
      }

      const target = (i * 0.618) % 1 < FLOCK[weather] ? 1 : 0
      b.here += (target - b.here) * ease
      const size = b.size * smooth(b.here)
      obj.position.set(x, y, z)
      obj.rotation.set(bank, -yaw, pitch, 'YXZ')
      obj.scale.setScalar(Math.max(0.001, size))
      obj.updateMatrix()
      flock.mesh.setMatrixAt(i, obj.matrix)

      const beat = clock * b.beat + b.phase
      flock.pose.setXYZ(
        i,
        lerp(0.2, 0.12 + 0.62 * Math.sin(beat), effort),
        lerp(-0.28, -0.12 + 0.42 * Math.sin(beat - 1.1), effort),
        fold,
      )
      if (size < 0.1) return
      if (skim > 0.75) f.ripple(x, z, 2.6, 0.5 * skim, (clock * 0.5 + b.phase) % 1)
      const off = Math.max(0, y) / sunY
      if (off < 0.55 && !(reduceFx && i % 2))
        f.shade(x - 32 * off, z + 22 * off, yaw, 0.9 * size, 2 * size * (1 - 0.7 * fold), shadow * (1 - off * 1.5))
    })
    flock.mesh.instanceMatrix.needsUpdate = true
    flock.pose.needsUpdate = true

    // Net floats trail from the fishing boat's quarter and ride every wave.
    const c = Math.cos(craft.heading),
      s = Math.sin(craft.heading)
    obj.rotation.set(0, 0, 0)
    obj.scale.setScalar(1)
    for (let i = 0; i < FLOATS; i++) {
      const lx = -2.9 - i * 0.72,
        lz = 0.4 + 3.4 * Math.sin((i / FLOATS) * 2.2) + 0.12 * Math.sin(clock * 0.8 + i)
      const x = craft.x + lx * c - lz * s,
        z = craft.z + lx * s + lz * c
      obj.position.set(x, level(x, z) + 0.05, z)
      obj.updateMatrix()
      floats.setMatrixAt(i, obj.matrix)
    }
    floats.instanceMatrix.needsUpdate = true
    f.ripple(craft.x, craft.z, 8, 0.16, (clock * 0.14) % 1)
  }

  return { update, hide }
}
