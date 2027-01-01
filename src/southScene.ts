import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HORIZON_FADE_GLSL } from './farIsland'
import { BEACONS, CALDERA, CLIFFS, regionHeight, STRAIT, VOLCANO } from './regions'
import { random, smooth, WIND } from './scenery'
import { seaHeight, type Weather } from './sea'
import { islandContour, islandEval, type IslandDef } from './sim'

// Procedural 3D scenery for the two southern free-voyage destinations:
//  1. 안개 해협 (Foggy Strait) around STRAIT (-470, 480): twin steep striated sea
//     cliffs with emerald cliff-top vegetation, soft drifting channel fog bank,
//     and a pair of crimson/cream striped navigation beacons at BEACONS pulsing
//     amber every 12 s (peak at time % 12 === 0, visible day & dusk).
//  2. 화산 열도 (Volcanic Archipelago) around VOLCANO (563, 504): broad ochre
//     ridged caldera with wispy steam, lush volcanic foliage, black sandy beach
//     on the NW/WNW approach, and two smaller volcanic islets.
// Both hubs are lazily built on approach, batched/instanced for mobile, fade
// smoothly into the existing horizon, include dedicated shoreline foam, and are
// disposed when far away or outside free sailing.

const MODE = 'duel' as const
const TAU = Math.PI * 2
const lerp = T.MathUtils.lerp
const clamp = T.MathUtils.clamp

type V3 = [number, number, number]

export type SouthFrame = {
  ship: { x: number; z: number }
  range: number
  time: number
  dt: number
  weather: Weather
  dusk: boolean
  reduceFx: boolean
  eye: T.Vector3
  halo: number
  glow: (
    p: { x: number; y: number; z: number },
    size: number,
    color: V3,
    alpha: number,
    pull: number,
  ) => void
  ripple: (x: number, z: number, size: number, alpha: number, phase: number) => void
}

type AtmosUniforms = {
  dusk: T.IUniform<number>
  weatherFog: T.IUniform<number>
  weatherStorm: T.IUniform<number>
  weatherTyphoon: T.IUniform<number>
  flash: T.IUniform<number>
  time: T.IUniform<number>
  pulse: T.IUniform<number>
}

// ---------------------------------------------------------------------------
// Shared GLSL helpers (noise, sky/horizon fade, atmospheric mist, depth pull)
// ---------------------------------------------------------------------------
const GLSL_NOISE = `
float h21(vec2 a) {
  vec3 p = fract(a.xyx * vec3(0.103, 0.098, 0.111));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float n2(vec2 a) {
  vec2 p = floor(a), q = fract(a);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(h21(p), h21(p + vec2(1.0, 0.0)), q.x),
             mix(h21(p + vec2(0.0, 1.0)), h21(p + 1.0), q.x), q.y);
}
float fbm3(vec2 p) {
  return n2(p) * 0.54 + n2(p * 2.07 + vec2(4.1, -2.7)) * 0.30 + n2(p * 4.31 - vec2(1.9, 5.3)) * 0.16;
}
`

const GLSL_ATMOS_MIX = `
vec4 applySouthAtmos(vec3 base, vec3 world, vec2 hf, float dusk, float weatherFog, float weatherStorm, float weatherTyphoon, float flash) {
  base *= mix(vec3(1.0), vec3(1.0, 0.68, 0.54), dusk);
  base *= mix(1.0, 0.58, weatherStorm);
  base *= mix(1.0, 0.68, weatherTyphoon);
  base += vec3(0.55, 0.65, 0.82) * flash * 0.45;
  float range = length(cameraPosition - world);
  float density = 0.00225 + weatherFog * 0.0029 + weatherStorm * 0.0017 + weatherTyphoon * 0.0008;
  float haze = 1.0 - exp(-pow(range * density, 2.0) * 0.70);
  haze += 0.09 * exp(-max(0.0, world.y) * 0.08);
  haze *= 1.0 - smoothstep(175.0, 490.0, cameraPosition.y) * 0.8;
  haze = max(haze, hf.y * 0.90);
  vec3 mist = mix(vec3(0.70, 0.826, 0.895), vec3(0.81, 0.53, 0.48), dusk);
  mist = mix(mist, vec3(0.78, 0.83, 0.85), weatherFog * 0.65);
  mist = mix(mist, vec3(0.31, 0.38, 0.45), weatherStorm * 0.78);
  mist = mix(mist, vec3(0.19, 0.25, 0.31), weatherTyphoon * 0.70);
  mist += vec3(0.45, 0.52, 0.64) * flash * 0.5;
  vec2 dXZ = world.xz - cameraPosition.xz;
  vec2 dirXZ = dXZ / max(0.001, length(dXZ));
  vec3 hor = skyHorizonColor(dirXZ, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
  mist = mix(mist, hor, hf.y * 0.78);
  return vec4(mix(base, mist, clamp(haze, 0.0, 0.99)), hf.x);
}
`

const GLSL_PULL = `
vec4 pulled(vec4 mv, float amount) {
  vec4 c = projectionMatrix * mv;
  float d = length(mv.xyz);
  vec4 q = projectionMatrix * vec4(mv.xyz * (1.0 - min(amount / max(d, 0.001), 0.3)), 1.0);
  c.z = q.z / q.w * c.w;
  return c;
}
`

function srgbHex(hex: number): V3 {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
}

function paintPart(g: T.BufferGeometry, hex: number, shadeBottom = 0.74): T.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g
  if (geo !== g) g.dispose()
  geo.deleteAttribute('uv')
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const [br, bg, bb] = srgbHex(hex)
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const sh = lerp(shadeBottom, 1.08, clamp(n.getY(i) * 0.5 + 0.5, 0, 1))
    col[i * 3] = br * sh
    col[i * 3 + 1] = bg * sh
    col[i * 3 + 2] = bb * sh
  }
  geo.setAttribute('tone', new T.BufferAttribute(col, 3))
  return geo
}

// ---------------------------------------------------------------------------
// Surface sampling helpers (faithful to src/regions.ts regionHeight)
// ---------------------------------------------------------------------------
function wrapPi(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

function cliffSurfaceY(isl: IslandDef, x: number, z: number): number {
  const ev = islandEval(isl, x, z)
  if (ev.normDist >= 1) {
    const drop = Math.min(1, (ev.normDist - 1) / 0.28)
    return -7.8 * Math.pow(drop, 1.25)
  }
  const base = regionHeight(isl, x, z)
  // Subtle natural cliff-top micro-undulation vanishing cleanly at the shoreline.
  const micro =
    (0.28 * Math.sin(x * 0.22 + z * 0.19) + 0.16 * Math.cos(x * 0.41 - z * 0.33)) *
    smooth((1 - ev.normDist) / 0.16)
  return Math.max(0.05 * (1 - ev.normDist), base + micro)
}

function volcanoApproachBeach(isl: IslandDef, x: number, z: number): number {
  const ang = Math.atan2(z - isl.z, x - isl.x)
  if (isl === VOLCANO) {
    // Broad sweeping black-sand beach on the NW / WNW approach (facing harbor & strait).
    const nw = Math.exp(-Math.pow(wrapPi(ang + 2.58) / 0.88, 2))
    // Small sheltered inner cove on the SE bay facing the two islets.
    const se = 0.62 * Math.exp(-Math.pow(wrapPi(ang - 0.72) / 0.42, 2))
    return clamp(nw + se, 0, 1)
  }
  // Smaller volcanic islets: pocket black-sand coves on the side facing the main volcano.
  const toMain = Math.atan2(VOLCANO.z - isl.z, VOLCANO.x - isl.x)
  return 0.72 * Math.exp(-Math.pow(wrapPi(ang - toMain) / 0.62, 2))
}

function volcanoSurfaceY(isl: IslandDef, x: number, z: number): number {
  const ev = islandEval(isl, x, z)
  if (ev.normDist >= 1) {
    const drop = Math.min(1, (ev.normDist - 1) / 0.3)
    const beach = volcanoApproachBeach(isl, x, z)
    return -lerp(6.8, 3.8, beach) * Math.pow(drop, 1.3)
  }
  const base = regionHeight(isl, x, z)
  const r = ev.normDist
  // Radiating volcanic erosion ribs along the mid-cone flanks (zero at rim & shore).
  const ang = Math.atan2(z - isl.z, x - isl.x)
  const flankMask = smooth((r - 0.23) / 0.14) * smooth((1 - r) / 0.22)
  const ribs =
    (Math.sin(ang * 11 + r * 3.2) * 0.55 + Math.cos(ang * 17 - r * 4.5) * 0.35) *
    (isl === VOLCANO ? 0.65 : 0.28) *
    flankMask
  return Math.max(0.03 * (1 - r), base + ribs)
}

function buildPolarIslandGeo(
  isl: IslandDef,
  seg: number,
  rings: readonly number[],
  heightFn: (isl: IslandDef, x: number, z: number) => number,
  metaFn: (isl: IslandDef, x: number, z: number, r: number) => [number, number],
): T.BufferGeometry {
  const contour = islandContour(isl, seg)
  const vCount = 1 + rings.length * seg
  const pos = new Float32Array(vCount * 3)
  const nrm = new Float32Array(vCount * 3)
  const meta = new Float32Array(vCount * 2)
  const eps = 0.85

  const writeVert = (vi: number, wx: number, wz: number, r: number) => {
    const y = heightFn(isl, wx, wz)
    const hx0 = heightFn(isl, wx - eps, wz)
    const hx1 = heightFn(isl, wx + eps, wz)
    const hz0 = heightFn(isl, wx, wz - eps)
    const hz1 = heightFn(isl, wx, wz + eps)
    const nx = hx0 - hx1
    const ny = 2 * eps
    const nz = hz0 - hz1
    const inv = 1 / Math.hypot(nx, ny, nz)
    pos[vi * 3] = wx
    pos[vi * 3 + 1] = y
    pos[vi * 3 + 2] = wz
    nrm[vi * 3] = nx * inv
    nrm[vi * 3 + 1] = ny * inv
    nrm[vi * 3 + 2] = nz * inv
    const [m0, m1] = metaFn(isl, wx, wz, r)
    meta[vi * 2] = m0
    meta[vi * 2 + 1] = m1
  }

  writeVert(0, isl.x, isl.z, 0)
  let vi = 1
  for (let ri = 0; ri < rings.length; ri++) {
    const r = rings[ri]
    for (let i = 0; i < seg; i++) {
      const [cx, cz] = contour[i]
      writeVert(vi++, isl.x + (cx - isl.x) * r, isl.z + (cz - isl.z) * r, r)
    }
  }

  const idx: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = 1 + i
    const b = 1 + ((i + 1) % seg)
    idx.push(0, b, a)
  }
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const rowA = 1 + ri * seg
    const rowB = rowA + seg
    for (let i = 0; i < seg; i++) {
      const ni = (i + 1) % seg
      const in0 = rowA + i
      const in1 = rowA + ni
      const out0 = rowB + i
      const out1 = rowB + ni
      idx.push(in0, in1, out0, in1, out1, out0)
    }
  }

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  g.setAttribute('aMeta', new T.BufferAttribute(meta, 2))
  g.setIndex(idx)
  return g
}

function createDepthPrepassMaterial(atmos: AtmosUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: atmos,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    transparent: true,
    vertexShader: `
varying vec3 world;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float weatherFog, weatherStorm, weatherTyphoon;
varying vec3 world;
${HORIZON_FADE_GLSL}
void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;
  gl_FragColor = vec4(0.0);
}`,
  })
}

function createPropMaterial(atmos: AtmosUniforms, useHorizon = false): T.ShaderMaterial {
  const fadeFn = useHorizon ? 'horizonFade' : 'propHorizonFade'
  return new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
attribute vec3 tone;
varying vec3 world, nrm, vCol;
void main() {
  vCol = tone;
  #ifdef USE_INSTANCING_COLOR
    vCol *= instanceColor;
  #endif
  vec4 wp = vec4(position, 1.0);
  vec3 wn = normal;
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
    wn = mat3(instanceMatrix) * wn;
  #endif
  world = (modelMatrix * wp).xyz;
  nrm = normalize(mat3(modelMatrix) * wn);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`,
    fragmentShader: `
uniform float dusk, weatherFog, weatherStorm, weatherTyphoon, flash;
varying vec3 world, nrm, vCol;
${HORIZON_FADE_GLSL}
${GLSL_ATMOS_MIX}
void main() {
  vec2 hf = ${fadeFn}(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;
  vec3 n = normalize(nrm);
  vec3 sunDir = normalize(vec3(0.82, mix(0.69, 0.31, dusk), -0.56));
  float sunL = max(0.0, dot(n, sunDir));
  float wrapSun = max(0.0, (dot(n, sunDir) + 0.32) / 1.32);
  vec3 skyFill = mix(vec3(0.50, 0.59, 0.66), vec3(0.74, 0.81, 0.87), n.y * 0.5 + 0.5);
  vec3 base = vCol * (skyFill * 0.72 + vec3(0.98, 0.93, 0.82) * (0.60 * sunL + 0.20 * wrapSun));
  gl_FragColor = applySouthAtmos(base, world, hf, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
}`,
  })
}

// ---------------------------------------------------------------------------
// Dedicated Shoreline Foam Ribbon (merged per region, ONLY for new islands)
// ---------------------------------------------------------------------------
function buildShoreFoamGeo(
  islands: readonly IslandDef[],
  extraRings: readonly { x: number; z: number; r: number }[] = [],
): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const radii = [0.985, 1.01, 1.065, 1.15]
  const vBands = [0.0, 0.22, 0.56, 1.0]

  for (const isl of islands) {
    const seg = Math.max(40, Math.round((isl.rx + isl.rz) * 0.75))
    const contour = islandContour(isl, seg)
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    for (let ri = 0; ri < radii.length; ri++) {
      const r = radii[ri]
      for (let i = 0; i <= seg; i++) {
        const [cx, cz] = contour[i % seg]
        const wx = isl.x + (cx - isl.x) * r
        const wz = isl.z + (cz - isl.z) * r
        // Slight outward drop so inner edge tucks cleanly into the shoreline slope.
        const wy = ri === 0 ? 0.14 : ri === 1 ? 0.08 : 0.03
        pos.push(wx, wy, wz)
        uv.push((i / seg) * 14, vBands[ri])
      }
    }
    const stride = seg + 1
    for (let ri = 0; ri < radii.length - 1; ri++) {
      for (let i = 0; i < seg; i++) {
        const a = ri * stride + i
        const b = a + 1
        const c = a + stride
        const d = c + 1
        idx.push(a, b, c, b, d, c)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    parts.push(g)
  }

  for (const ring of extraRings) {
    const seg = 24
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const mults = [0.86, 1.04, 1.4, 1.85]
    for (let ri = 0; ri < mults.length; ri++) {
      const rr = ring.r * mults[ri]
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU
        pos.push(ring.x + Math.cos(a) * rr, ri === 0 ? 0.14 : 0.05, ring.z + Math.sin(a) * rr)
        uv.push((i / seg) * 4, vBands[ri])
      }
    }
    const stride = seg + 1
    for (let ri = 0; ri < mults.length - 1; ri++) {
      for (let i = 0; i < seg; i++) {
        const a = ri * stride + i
        const b = a + 1
        const c = a + stride
        const d = c + 1
        idx.push(a, b, c, b, d, c)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    parts.push(g)
  }

  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

function createShoreFoamMaterial(atmos: AtmosUniforms, seaY: T.IUniform<number>): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { ...atmos, seaY },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
uniform float time, seaY, weatherStorm, weatherTyphoon;
varying vec2 vUv;
varying vec3 world;
${GLSL_PULL}
void main() {
  vUv = uv;
  vec3 p = position;
  float waveAmp = 0.14 + weatherStorm * 0.28 + weatherTyphoon * 0.26;
  float swell = sin(p.x * 0.11 + p.z * 0.09 - time * 1.45) * 0.6
              + cos(p.x * 0.19 - p.z * 0.16 + time * 1.1) * 0.4;
  p.y += seaY + swell * waveAmp * (0.35 + 0.65 * uv.y);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  world = wp.xyz;
  vec4 mv = viewMatrix * wp;
  float range = length(mv.xyz);
  gl_Position = pulled(mv, clamp(range * 0.008, 0.25, 2.2) * smoothstep(0.0, 0.25, uv.y));
}`,
    fragmentShader: `
uniform float time, dusk, weatherFog, weatherStorm, weatherTyphoon, flash;
varying vec2 vUv;
varying vec3 world;
${GLSL_NOISE}
${HORIZON_FADE_GLSL}
${GLSL_ATMOS_MIX}
void main() {
  vec2 hf = propHorizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.005) discard;
  float v = vUv.y;
  vec2 wp = world.xz * 0.24;
  float nA = fbm3(wp + vec2(time * 0.09, -time * 0.07));
  float nB = n2(world.xz * 0.68 - vec2(time * 0.16, time * 0.12));

  // Rhythmic incoming surf lines lapping the shoreline.
  float surge1 = 0.5 + 0.5 * sin(v * 11.5 + time * 2.1 + nA * 3.8);
  float surge2 = 0.5 + 0.5 * sin(v * 18.0 + time * 1.45 - nB * 2.6);
  float shoreCrest = exp(-pow((v - 0.22 - (nA - 0.5) * 0.14) * 5.2, 2.0));
  float lace = smoothstep(0.36, 0.78, nA * 0.62 + nB * 0.38 + surge1 * 0.24 + surge2 * 0.14)
             * smoothstep(0.02, 0.18, v) * smoothstep(1.0, 0.36, v);
  float stormBoost = 1.0 + weatherStorm * 0.35 + weatherTyphoon * 0.3;
  float alpha = clamp((shoreCrest * (0.62 + 0.45 * nB) + lace * 0.72) * stormBoost, 0.0, 0.88);
  alpha *= smoothstep(0.0, 0.09, v) * smoothstep(1.0, 0.74, v);
  if (alpha < 0.02) discard;

  vec3 aqua = vec3(0.56, 0.86, 0.87);
  vec3 foam = vec3(0.96, 0.98, 0.99);
  vec3 col = mix(aqua, foam, clamp(0.45 + shoreCrest * 0.55 + nB * 0.25, 0.0, 1.0));
  vec4 outCol = applySouthAtmos(col, world, hf, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
  gl_FragColor = vec4(outCol.rgb, alpha * outCol.a);
}`,
  })
}

// ---------------------------------------------------------------------------
// Shared procedural foliage & rock prop geometries
// ---------------------------------------------------------------------------
function buildEmeraldBushGeo(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const trunk = new T.CylinderGeometry(0.08, 0.16, 1.05, 5)
  trunk.rotateZ(0.08)
  trunk.translate(0, 0.4, 0)
  parts.push(paintPart(trunk, 0x5c4f41, 0.72))

  // Wind-swept emerald coastal bush / cliff-top pine crown (organic multi-lobe).
  const lobes: [number, number, number, number, number, number, number, number][] = [
    [0, 1.05, 0, 1.15, 0.62, 1.05, 0.4, 0x1d6836],
    [0.52, 1.25, -0.22, 0.82, 0.48, 0.76, 1.2, 0x2c8243],
    [-0.56, 0.96, 0.28, 0.84, 0.46, 0.78, 2.3, 0x17542d],
    [0.34, 0.88, 0.48, 0.72, 0.42, 0.68, 0.9, 0x3b9449],
    [-0.2, 1.32, -0.35, 0.7, 0.44, 0.68, 1.9, 0x4ca14e],
  ]
  for (const [x, y, z, sx, sy, sz, ry, hex] of lobes) {
    const g = new T.IcosahedronGeometry(1, 0)
    // Smooth the foliage lobes without adding triangles on mobile.
    g.setAttribute('normal', g.attributes.position.clone())
    g.rotateY(ry)
    g.scale(sx, sy, sz)
    g.translate(x, y, z)
    parts.push(paintPart(g, hex, 0.7))
  }
  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

function buildVolcanicTreeGeo(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const trunk = new T.CylinderGeometry(0.09, 0.19, 1.65, 5)
  trunk.rotateZ(-0.07)
  trunk.translate(0.04, 0.65, 0)
  parts.push(paintPart(trunk, 0x62503e, 0.74))

  const lobes: [number, number, number, number, number, number, number, number][] = [
    [0.06, 1.65, 0, 1.18, 0.72, 1.12, 0.2, 0x2a6b2e],
    [0.54, 1.92, -0.24, 0.84, 0.54, 0.8, 1.1, 0x4a8e38],
    [-0.56, 1.48, 0.28, 0.82, 0.52, 0.78, 2.0, 0x225928],
    [0.48, 1.38, 0.46, 0.74, 0.48, 0.72, 0.8, 0x3b7d33],
    [-0.2, 1.82, -0.44, 0.72, 0.5, 0.7, 1.7, 0x5c9f3f],
  ]
  for (const [x, y, z, sx, sy, sz, ry, hex] of lobes) {
    const g = new T.IcosahedronGeometry(1, 0)
    // Smooth the foliage lobes without adding triangles on mobile.
    g.setAttribute('normal', g.attributes.position.clone())
    g.rotateY(ry)
    g.scale(sx, sy, sz)
    g.translate(x, y, z)
    parts.push(paintPart(g, hex, 0.72))
  }
  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

function buildAngularRockGeo(darkHex: number, lightHex: number, warmHex: number): T.BufferGeometry {
  const raw = new T.IcosahedronGeometry(1, 1)
  const g = raw.index ? raw.toNonIndexed() : raw
  if (raw !== g) raw.dispose()
  g.deleteAttribute('uv')
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d =
      1 +
      0.16 * Math.sin(x * 3.5 + z * 2.8) +
      0.11 * Math.cos(y * 4.2 - x * 2.3 + z * 1.9)
    p.setXYZ(i, x * d * 1.08, y * (y < 0 ? 0.56 : 0.76) * d, z * d * 0.96)
  }
  g.computeVertexNormals()
  const n = g.attributes.normal
  const col = new Float32Array(p.count * 3)
  const [dr, dg, db] = srgbHex(darkHex)
  const [lr, lg, lb] = srgbHex(lightHex)
  const [wr, wg, wb] = srgbHex(warmHex)
  for (let i = 0; i < p.count; i++) {
    const ny = clamp(n.getY(i) * 0.55 + 0.44, 0, 1)
    const patch = 0.5 + 0.5 * Math.sin(p.getX(i) * 2.6 - p.getZ(i) * 2.2 + p.getY(i) * 1.7)
    const t = clamp(ny * 0.7 + patch * 0.3, 0, 1)
    const w = clamp((ny - 0.5) * 0.9 * patch, 0, 0.34)
    const r = lerp(dr, lr, t)
    const gr = lerp(dg, lg, t)
    const b = lerp(db, lb, t)
    col[i * 3] = lerp(r, wr, w)
    col[i * 3 + 1] = lerp(gr, wg, w)
    col[i * 3 + 2] = lerp(b, wb, w)
  }
  g.setAttribute('tone', new T.BufferAttribute(col, 3))
  return g
}

// ===========================================================================
// REGION 1: 안개 해협 — Foggy Strait (CLIFFS + BEACONS + Channel Fog + Foam)
// ===========================================================================
const CLIFF_RINGS = [
  0.1, 0.24, 0.4, 0.56, 0.69, 0.77, 0.82, 0.86, 0.9, 0.94, 0.975, 1.0, 1.05, 1.14, 1.26,
]

function buildStraitTerrainMaterial(atmos: AtmosUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
attribute vec2 aMeta;
varying vec3 world, nrm;
varying vec2 vMeta;
void main() {
  vMeta = aMeta;
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  nrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float dusk, weatherFog, weatherStorm, weatherTyphoon, flash;
varying vec3 world, nrm;
varying vec2 vMeta;
${GLSL_NOISE}
${HORIZON_FADE_GLSL}
${GLSL_ATMOS_MIX}
void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;

  vec3 n = normalize(nrm);
  float y = world.y;
  float slope = 1.0 - n.y;
  vec2 p = world.xz;

  float macro = fbm3(p * 0.075);
  float fine = n2(p * 0.65 + vec2(y * 0.9, macro * 2.1));

  // Crisp, natural sedimentary/basalt horizontal cliff striations with slight dip & warp.
  float dip = (p.x + 470.0) * 0.045 - (p.y - 480.0) * 0.035;
  float warp = (macro - 0.5) * 2.8 + (n2(p * 0.19) - 0.5) * 0.9;
  float bandY = y * 0.95 + dip + warp;
  vec2 face = vec2(p.x - p.y, y);
  float fissure = fbm3(face * vec2(0.72, 0.19));
  float strata = n2(vec2(face.x * 0.085, bandY * 1.12 + fissure));
  float thinBand = n2(vec2(p.x * 0.06 - p.y * 0.05, bandY * 1.65));
  float joint = n2(vec2(face.x * 1.12 + macro, y * 0.27));

  vec3 darkSlate = vec3(0.18, 0.21, 0.24);
  vec3 coolGranite = vec3(0.41, 0.45, 0.48);
  vec3 paleShelf = vec3(0.57, 0.58, 0.54);
  vec3 ochreVein = vec3(0.51, 0.45, 0.36);

  vec3 cliff = mix(darkSlate, coolGranite, smoothstep(0.16, 0.84, strata * 0.62 + thinBand * 0.38));
  cliff = mix(cliff, paleShelf, smoothstep(0.62, 0.90, strata * 0.7 + fine * 0.3) * 0.42);
  cliff = mix(cliff, ochreVein, smoothstep(0.58, 0.86, thinBand * 0.6 + macro * 0.4) * 0.28);
  cliff *= 0.60 + 0.50 * fissure + 0.28 * smoothstep(0.18, 0.78, joint);

  // Emerald green maritime cliff-top turf & lush windswept meadow crowning the twin plateaus.
  vec3 deepEmerald = vec3(0.065, 0.27, 0.145);
  vec3 midEmerald = vec3(0.13, 0.43, 0.205);
  vec3 brightMoss = vec3(0.28, 0.56, 0.24);
  vec3 veg = mix(deepEmerald, midEmerald, smoothstep(0.20, 0.66, macro));
  veg = mix(veg, brightMoss, smoothstep(0.50, 0.86, macro * 0.7 + fine * 0.3));

  // Sheer walls stay striated rock; flatter brows & undulating plateaus wear rich emerald turf.
  float browMask = smoothstep(4.0, 11.5, y + (macro - 0.45) * 3.0);
  float flatMask = 1.0 - smoothstep(0.14, 0.34, slope + (macro - 0.5) * 0.11);
  float vegMask = clamp(browMask * flatMask, 0.0, 1.0);
  // Mossy green ledges clinging to horizontal crevices on the upper cliff face.
  float ledgeMoss = smoothstep(0.68, 0.90, strata) * smoothstep(0.55, 0.82, n.y) * smoothstep(6.0, 16.0, y) * 0.45;
  vec3 base = mix(cliff, veg, max(vegMask, ledgeMoss));

  // Dark wet tidal belt at the cliff feet with coastal sea-spray specular glint.
  float wetBand = 1.0 - smoothstep(-0.2, 2.5, y + (macro - 0.5) * 0.6);
  base *= mix(1.0, 0.68, wetBand);

  vec3 sunDir = normalize(vec3(0.82, mix(0.69, 0.31, dusk), -0.56));
  float sunL = max(0.0, dot(n, sunDir));
  float wrapSun = max(0.0, (dot(n, sunDir) + 0.32) / 1.32);
  vec3 skyFill = mix(vec3(0.46, 0.56, 0.64), vec3(0.72, 0.81, 0.87), n.y * 0.5 + 0.5);
  vec3 seaBounce = vec3(0.12, 0.24, 0.28) * (1.0 - n.y) * exp(-max(0.0, y) * 0.11);
  base *= skyFill * (0.74 + 0.08 * (fine - 0.5))
        + vec3(0.98, 0.93, 0.82) * (0.60 * sunL + 0.20 * wrapSun)
        + seaBounce;

  vec3 viewDir = normalize(cameraPosition - world);
  float wetSpec = pow(max(0.0, dot(reflect(-viewDir, n), sunDir)), 30.0) * wetBand * smoothstep(-0.5, 0.4, y);
  base += vec3(0.28, 0.32, 0.34) * wetSpec * (1.0 - weatherStorm * 0.85);

  gl_FragColor = applySouthAtmos(base, world, hf, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
}`,
  })
}

// Builds both glowing crimson-and-cream striped navigation lighthouses at BEACONS.
// Places towers solidly atop terrain (or a sculpted coastal rock skerry plinth + stone
// masonry footing when the exact beacon coordinates sit right off the sheer cliff foot).
function buildStraitBeacons(atmos: AtmosUniforms) {
  const structParts: T.BufferGeometry[] = []
  const lensParts: T.BufferGeometry[] = []
  const auraParts: T.BufferGeometry[] = []
  const lamps: T.Vector3[] = []
  const skerryRings: { x: number; z: number; r: number }[] = []

  const mat4 = new T.Matrix4()
  const euler = new T.Euler()
  const place = (
    target: T.BufferGeometry[],
    g: T.BufferGeometry,
    hex: number,
    bx: number,
    by: number,
    bz: number,
    lx: number,
    ly: number,
    lz: number,
    rot: V3 = [0, 0, 0],
    yaw = 0,
    shadeBottom = 0.72,
  ) => {
    const painted = paintPart(g, hex, shadeBottom)
    euler.set(rot[0], rot[1], rot[2], 'YXZ')
    mat4.makeRotationFromEuler(euler).setPosition(lx, ly, lz)
    painted.applyMatrix4(mat4)
    mat4.makeRotationY(yaw).setPosition(bx, by, bz)
    painted.applyMatrix4(mat4)
    target.push(painted)
  }

  const crimson = 0xc93528
  const cream = 0xf4eee0
  const stone = 0x7b786e
  const trimStone = 0xa8a396
  const iron = 0x25313a
  const copper = 0x4b8a7d
  const rockDark = 0x3b434b
  const rockLight = 0x5c646b

  BEACONS.forEach((b, bi) => {
    const ground = Math.max(
      regionHeight(CLIFFS[0], b.x, b.z),
      regionHeight(CLIFFS[1], b.x, b.z),
    )
    // Seat atop cliff terrain if present; otherwise build a grounded rock skerry + stone footing.
    const onSkerry = ground < 0.8
    const baseY = onSkerry ? 3.2 : ground
    const face = Math.atan2(-(STRAIT.z - b.z), STRAIT.x - b.x)

    if (onSkerry) {
      skerryRings.push({ x: b.x, z: b.z, r: 4.9 })
      // Sculpted coastal rock outcrop extending well below lowest wave troughs.
      const rock = new T.CylinderGeometry(3.4, 5.4, 9.6, 14, 3)
      const rp = rock.attributes.position
      for (let i = 0; i < rp.count; i++) {
        const vx = rp.getX(i),
          vy = rp.getY(i),
          vz = rp.getZ(i)
        const ang = Math.atan2(vz, vx)
        const jag =
          1 +
          0.14 * Math.sin(ang * 3 + bi * 2.1 + vy * 0.35) +
          0.09 * Math.cos(ang * 5 - vy * 0.5)
        rp.setXYZ(i, vx * jag, vy, vz * jag)
      }
      rock.computeVertexNormals()
      place(structParts, rock, rockDark, b.x, baseY, b.z, 0, -5.0, 0, [0, 0, 0], face, 0.58)
      // Secondary flanking rock ledges so the skerry looks genuinely carved by waves.
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + 0.4 + bi
        const boulder = new T.IcosahedronGeometry(1.75, 1)
        boulder.scale(1.15, 0.72, 0.95)
        place(
          structParts,
          boulder,
          k % 2 ? rockLight : rockDark,
          b.x,
          baseY,
          b.z,
          Math.cos(a) * 3.2,
          -2.4 + (k % 2) * 0.5,
          Math.sin(a) * 3.2,
          [0.1, a, -0.1],
          face,
          0.6,
        )
      }
    }

    // Dressed coastal stone masonry foundation & coping deck.
    place(structParts, new T.CylinderGeometry(3.1, 3.85, 5.6, 16), stone, b.x, baseY, b.z, 0, -2.55, 0, [0, 0, 0], face, 0.65)
    place(structParts, new T.CylinderGeometry(3.32, 3.32, 0.32, 16), trimStone, b.x, baseY, b.z, 0, 0.34, 0, [0, 0, 0], face, 0.78)

    // Bold 5-band crimson & cream tapered maritime lighthouse shaft (crisp in daylight!).
    const bands = 5
    const towerBase = 0.5
    const towerH = 11.2
    const radAt = (u: number) => 1.32 + 0.96 * Math.pow(1 - u, 1.65)
    for (let i = 0; i < bands; i++) {
      const u0 = i / bands
      const u1 = (i + 1) / bands
      place(
        structParts,
        new T.CylinderGeometry(radAt(u1), radAt(u0), towerH / bands, 20),
        i % 2 === 0 ? crimson : cream,
        b.x,
        baseY,
        b.z,
        0,
        towerBase + ((i + 0.5) * towerH) / bands,
        0,
        [0, 0, 0],
        face,
        0.74,
      )
    }

    // Recessed doorway & small porthole frames.
    place(structParts, new T.BoxGeometry(0.32, 1.65, 0.92), iron, b.x, baseY, b.z, radAt(0.08) - 0.04, 1.35, 0, [0, 0, 0], face, 0.65)
    for (const u of [0.38, 0.68]) {
      place(structParts, new T.BoxGeometry(0.18, 0.58, 0.42), iron, b.x, baseY, b.z, radAt(u) - 0.02, towerBase + u * towerH, 0, [0, 0, 0], face, 0.68)
    }

    // Corbeled gallery deck & railing.
    const top = towerBase + towerH
    place(structParts, new T.CylinderGeometry(2.05, 1.36, 0.58, 18), cream, b.x, baseY, b.z, 0, top + 0.14, 0, [0, 0, 0], face, 0.78)
    place(structParts, new T.CylinderGeometry(2.14, 2.14, 0.16, 18), iron, b.x, baseY, b.z, 0, top + 0.5, 0, [0, 0, 0], face, 0.7)
    place(structParts, new T.TorusGeometry(2.0, 0.045, 5, 22), iron, b.x, baseY, b.z, 0, top + 1.18, 0, [Math.PI / 2, 0, 0], face, 0.7)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU
      place(structParts, new T.CylinderGeometry(0.036, 0.036, 0.72, 5), iron, b.x, baseY, b.z, Math.cos(a) * 2.0, top + 0.85, Math.sin(a) * 2.0, [0, 0, 0], face, 0.7)
    }

    // Lantern base, dark iron mullions, verdigris copper dome & finial.
    place(structParts, new T.CylinderGeometry(1.28, 1.28, 0.58, 16), crimson, b.x, baseY, b.z, 0, top + 0.82, 0, [0, 0, 0], face, 0.75)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      place(structParts, new T.CylinderGeometry(0.048, 0.048, 1.95, 5), iron, b.x, baseY, b.z, Math.cos(a) * 1.18, top + 2.05, Math.sin(a) * 1.18, [0, 0, 0], face, 0.72)
    }
    place(structParts, new T.CylinderGeometry(1.44, 1.44, 0.16, 18), iron, b.x, baseY, b.z, 0, top + 3.04, 0, [0, 0, 0], face, 0.72)
    const dome = new T.SphereGeometry(1.34, 16, 8, 0, TAU, 0, Math.PI / 2)
    dome.scale(1, 0.82, 1)
    place(structParts, dome, copper, b.x, baseY, b.z, 0, top + 3.1, 0, [0, 0, 0], face, 0.78)
    place(structParts, new T.SphereGeometry(0.18, 8, 6), 0xdfb85a, b.x, baseY, b.z, 0, top + 4.28, 0, [0, 0, 0], face, 0.85)
    place(structParts, new T.CylinderGeometry(0.03, 0.04, 1.05, 5), iron, b.x, baseY, b.z, 0, top + 4.78, 0, [0, 0, 0], face, 0.75)

    // Glowing amber Fresnel lens inside the lantern room.
    const lampY = top + 2.02
    const lens = new T.CylinderGeometry(0.92, 0.92, 1.82, 16)
    const lensNon = lens.index ? lens.toNonIndexed() : lens
    if (lensNon !== lens) lens.dispose()
    lensNon.deleteAttribute('uv')
    lensNon.translate(b.x, baseY + lampY, b.z)
    lensParts.push(lensNon)

    // Volumetric soft Fresnel pulse aura sphere around the lantern (readable in bright day too!).
    const aura = new T.SphereGeometry(2.65, 14, 10)
    aura.translate(b.x, baseY + lampY, b.z)
    auraParts.push(aura)

    lamps.push(new T.Vector3(b.x, baseY + lampY, b.z))
  })

  const structGeo = mergeGeometries(structParts)!
  for (const p of structParts) p.dispose()
  const structMat = createPropMaterial(atmos, true)
  const structMesh = new T.Mesh(structGeo, structMat)

  const lensGeo = mergeGeometries(lensParts)!
  for (const p of lensParts) p.dispose()
  const lensMat = new T.ShaderMaterial({
    uniforms: atmos,
    transparent: true,
    vertexShader: `
varying vec3 world, nrm;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  nrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float dusk, weatherFog, weatherStorm, weatherTyphoon, flash, pulse;
varying vec3 world, nrm;
${HORIZON_FADE_GLSL}
void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;
  vec3 viewDir = normalize(cameraPosition - world);
  float core = 0.55 + 0.45 * abs(dot(normalize(nrm), viewDir));
  vec3 lowAmber = vec3(0.84, 0.44, 0.11);
  vec3 peakAmber = vec3(1.0, 0.89, 0.48);
  vec3 col = mix(lowAmber, peakAmber, clamp(pulse * 0.88 + core * 0.22 * pulse, 0.0, 1.0));
  vec2 dXZ = world.xz - cameraPosition.xz;
  vec3 hor = skyHorizonColor(dXZ / max(0.001, length(dXZ)), dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
  col = mix(col, hor, hf.y * 0.72);
  gl_FragColor = vec4(col, hf.x);
}`,
  })
  const lensMesh = new T.Mesh(lensGeo, lensMat)

  const auraGeo = mergeGeometries(auraParts)!
  for (const p of auraParts) p.dispose()
  const auraMat = new T.ShaderMaterial({
    uniforms: atmos,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
varying vec3 world, nrm;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  nrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float dusk, weatherFog, weatherStorm, weatherTyphoon, pulse;
varying vec3 world, nrm;
${HORIZON_FADE_GLSL}
void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.005) discard;
  vec3 viewDir = normalize(cameraPosition - world);
  float fres = pow(max(0.0, dot(normalize(nrm), viewDir)), 2.4);
  float dayCue = mix(0.62, 1.0, max(dusk, max(weatherFog * 0.85, weatherStorm * 0.75)));
  float a = fres * (0.14 + 0.78 * pulse) * dayCue * hf.x;
  vec3 col = mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.84, 0.42), pulse);
  gl_FragColor = vec4(col * a, a);
}`,
  })
  const auraMesh = new T.Mesh(auraGeo, auraMat)
  auraMesh.renderOrder = 3

  return { structMesh, structMat, lensMesh, lensMat, auraMesh, auraMat, lamps, skerryRings }
}

// Low soft drifting fog bank nestled in the channel between the twin cliffs (zero flat planes!).
type FogPuff = {
  u0: number
  across: number
  y: number
  size: number
  speed: number
  seed: number
  density: number
}

function buildChannelFog(atmos: AtmosUniforms) {
  const rng = random(3197)
  const COUNT = 36
  // Channel axis runs NE-SW parallel to the twin cliffs (angle ~ -0.805 rad).
  const axisX = Math.cos(-0.805)
  const axisZ = Math.sin(-0.805)
  const perpX = -axisZ
  const perpZ = axisX

  const puffs: FogPuff[] = []
  for (let i = 0; i < COUNT; i++) {
    puffs.push({
      u0: (i + rng() * 0.8) / COUNT,
      across: (rng() * 2 - 1) * 34,
      y: 2.0 + rng() * 5.6,
      size: 16 + rng() * 14,
      speed: 0.0085 + rng() * 0.005,
      seed: rng() * 17,
      density: 0.55 + rng() * 0.45,
    })
  }

  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const spotAttr = new T.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
  const infoAttr = new T.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
  spotAttr.setUsage(T.DynamicDrawUsage)
  infoAttr.setUsage(T.DynamicDrawUsage)
  g.setAttribute('spot', spotAttr)
  g.setAttribute('info', infoAttr)

  const mat = new T.ShaderMaterial({
    uniforms: atmos,
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute vec4 spot, info;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
void main() {
  vUv = position.xy;
  vInfo = info;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // Slightly wider horizontal sea-mist billows than tall.
  vec3 wp = spot.xyz + right * (position.x * spot.w * 1.48) + up * (position.y * spot.w * 0.58);
  world = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
    fragmentShader: `
uniform float time, dusk, weatherFog, weatherStorm, weatherTyphoon, flash, pulse;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
${GLSL_NOISE}
${HORIZON_FADE_GLSL}
void main() {
  float alpha = vInfo.x;
  if (alpha < 0.004) discard;
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.005) discard;
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;

  float seed = vInfo.y;
  float wisp = fbm3(vUv * 2.1 + vec2(seed + time * 0.045, seed * 0.6 - time * 0.03));
  float radial = pow(1.0 - r2, 1.75);
  // Softly vanish at waterline so mist never slices sharply into the waves.
  float lowFade = smoothstep(-0.2, 2.4, world.y);
  // Gently soften if the camera sails directly through a mist puff.
  float nearFade = smoothstep(5.0, 22.0, length(cameraPosition - world));
  float a = radial * smoothstep(0.20, 0.82, wisp + 0.16) * alpha * lowFade * nearFade * hf.x;
  if (a < 0.006) discard;

  vec3 mist = mix(vec3(0.84, 0.90, 0.93), vec3(0.90, 0.72, 0.64), dusk * 0.78);
  mist = mix(mist, vec3(0.86, 0.89, 0.91), weatherFog * 0.55);
  mist = mix(mist, vec3(0.46, 0.53, 0.59), weatherStorm * 0.75);
  mist = mix(mist, vec3(0.32, 0.39, 0.46), weatherTyphoon * 0.7);
  mist += vec3(0.45, 0.52, 0.64) * flash * 0.42;

  // Warm amber lighthouse pulse scatters gently through nearby channel mist!
  float dB0 = length(world.xz - vec2(${BEACONS[0].x.toFixed(1)}, ${BEACONS[0].z.toFixed(1)}));
  float dB1 = length(world.xz - vec2(${BEACONS[1].x.toFixed(1)}, ${BEACONS[1].z.toFixed(1)}));
  float nearB = exp(-min(dB0, dB1) * 0.032) * pulse;
  mist += vec3(0.95, 0.56, 0.18) * nearB * mix(0.22, 0.52, dusk);

  gl_FragColor = vec4(mist, clamp(a, 0.0, 0.52));
}`,
  })

  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  return { mesh, mat, puffs, spotAttr, infoAttr, axisX, axisZ, perpX, perpZ }
}

type StraitHub = {
  root: T.Group
  terrainMesh: T.Mesh
  depthMesh: T.Mesh
  terrainMat: T.ShaderMaterial
  depthMat: T.ShaderMaterial
  propMat: T.ShaderMaterial
  bushesMesh: T.InstancedMesh
  rocksMesh: T.InstancedMesh
  beacons: ReturnType<typeof buildStraitBeacons>
  fogBank: ReturnType<typeof buildChannelFog>
  foamMesh: T.Mesh
  foamMat: T.ShaderMaterial
  seaY: T.IUniform<number>
  dispose: () => void
}

function buildStraitHub(atmos: AtmosUniforms): StraitHub {
  const terrainParts = CLIFFS.map((isl) =>
    buildPolarIslandGeo(isl, 72, CLIFF_RINGS, cliffSurfaceY, (_i, _x, _z, r) => [r, 1]),
  )
  const terrainGeo = mergeGeometries(terrainParts)!
  for (const p of terrainParts) p.dispose()
  terrainGeo.boundingSphere = new T.Sphere(new T.Vector3(STRAIT.x, 12, STRAIT.z), 165)

  const terrainMat = buildStraitTerrainMaterial(atmos)
  const depthMat = createDepthPrepassMaterial(atmos)
  const terrainMesh = new T.Mesh(terrainGeo, terrainMat)
  const depthMesh = new T.Mesh(terrainGeo, depthMat)
  depthMesh.renderOrder = -2

  // Emerald cliff-top vegetation + coastal rocks.
  const propMat = createPropMaterial(atmos, false)
  const rng = random(5147)
  const obj = new T.Object3D()
  const tint = new T.Color()

  const bushPts: [number, number, number, number][] = []
  for (const isl of CLIFFS) {
    const contour = islandContour(isl, 48)
    let left = 44
    for (let tries = 520; left > 0 && tries > 0; tries--) {
      const [cx, cz] = contour[Math.floor(rng() * contour.length)]
      const frac = Math.sqrt(rng()) * 0.74
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      const wy = cliffSurfaceY(isl, wx, wz)
      if (wy < 9.5) continue
      // Check local flatness so bushes sit firmly on the emerald plateau/ledges.
      const slope =
        Math.abs(cliffSurfaceY(isl, wx + 1.5, wz) - cliffSurfaceY(isl, wx - 1.5, wz)) +
        Math.abs(cliffSurfaceY(isl, wx, wz + 1.5) - cliffSurfaceY(isl, wx, wz - 1.5))
      if (slope > 2.4) continue
      if (bushPts.some(([px, , pz]) => Math.hypot(px - wx, pz - wz) < 3.4)) continue
      const size = 1.25 + rng() * 1.15
      bushPts.push([wx, wy - size * 0.81, wz, size])
      left--
    }
  }

  const bushGeo = buildEmeraldBushGeo()
  const bushesMesh = new T.InstancedMesh(bushGeo, propMat, Math.max(1, bushPts.length))
  bushesMesh.count = bushPts.length
  bushPts.forEach(([x, y, z, s], i) => {
    obj.position.set(x, y, z)
    obj.rotation.set((rng() - 0.5) * 0.14, rng() * TAU, (rng() - 0.5) * 0.14)
    obj.scale.set(s * (0.9 + rng() * 0.28), s * (0.78 + rng() * 0.3), s * (0.9 + rng() * 0.28))
    obj.updateMatrix()
    bushesMesh.setMatrixAt(i, obj.matrix)
    const v = 0.86 + rng() * 0.24
    bushesMesh.setColorAt(i, tint.setRGB(v * (0.88 + rng() * 0.16), v * 1.04, v * 0.9))
  })
  bushesMesh.instanceMatrix.needsUpdate = true
  if (bushesMesh.instanceColor) bushesMesh.instanceColor.needsUpdate = true
  bushesMesh.boundingSphere = new T.Sphere(new T.Vector3(STRAIT.x, 16, STRAIT.z), 165)

  const rockPts: [number, number, number, number, number, number, number][] = []
  for (const isl of CLIFFS) {
    const contour = islandContour(isl, 44)
    for (let k = 0; k < 24; k++) {
      const [cx, cz] = contour[Math.floor(rng() * contour.length)]
      const frac = 0.94 + rng() * 0.14
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      if (BEACONS.some((b) => Math.hypot(b.x - wx, b.z - wz) < 7.5)) continue
      const wy = cliffSurfaceY(isl, wx, wz)
      const s = 1.15 + rng() * 2.1
      const sy = s * (0.55 + rng() * 0.65)
      rockPts.push([wx, wy - sy * 0.25, wz, s * (0.85 + rng() * 0.5), sy, s * (0.85 + rng() * 0.5), rng() * TAU])
    }
  }

  const rockGeo = buildAngularRockGeo(0x3a424b, 0x737b82, 0x6c6e63)
  const rocksMesh = new T.InstancedMesh(rockGeo, propMat, Math.max(1, rockPts.length))
  rocksMesh.count = rockPts.length
  rockPts.forEach(([x, y, z, sx, sy, sz, ry], i) => {
    obj.position.set(x, y, z)
    obj.rotation.set((rng() - 0.5) * 0.22, ry, (rng() - 0.5) * 0.22)
    obj.scale.set(sx, sy, sz)
    obj.updateMatrix()
    rocksMesh.setMatrixAt(i, obj.matrix)
    const v = 0.86 + rng() * 0.26
    rocksMesh.setColorAt(i, tint.setRGB(v * 0.96, v, v * 1.03))
  })
  rocksMesh.instanceMatrix.needsUpdate = true
  if (rocksMesh.instanceColor) rocksMesh.instanceColor.needsUpdate = true
  rocksMesh.boundingSphere = new T.Sphere(new T.Vector3(STRAIT.x, 4, STRAIT.z), 165)

  const beacons = buildStraitBeacons(atmos)
  const fogBank = buildChannelFog(atmos)
  const seaY = { value: 0 }
  const foamGeo = buildShoreFoamGeo(CLIFFS, beacons.skerryRings)
  const foamMat = createShoreFoamMaterial(atmos, seaY)
  const foamMesh = new T.Mesh(foamGeo, foamMat)
  foamMesh.renderOrder = 1
  foamMesh.frustumCulled = false

  const root = new T.Group()
  root.add(
    terrainMesh,
    depthMesh,
    bushesMesh,
    rocksMesh,
    beacons.structMesh,
    beacons.lensMesh,
    beacons.auraMesh,
    fogBank.mesh,
    foamMesh,
  )

  const dispose = () => {
    root.removeFromParent()
    terrainGeo.dispose()
    terrainMat.dispose()
    depthMat.dispose()
    propMat.dispose()
    bushGeo.dispose()
    bushesMesh.dispose()
    rockGeo.dispose()
    rocksMesh.dispose()
    beacons.structMesh.geometry.dispose()
    beacons.structMat.dispose()
    beacons.lensMesh.geometry.dispose()
    beacons.lensMat.dispose()
    beacons.auraMesh.geometry.dispose()
    beacons.auraMat.dispose()
    fogBank.mesh.geometry.dispose()
    fogBank.mat.dispose()
    foamGeo.dispose()
    foamMat.dispose()
  }

  return {
    root,
    terrainMesh,
    depthMesh,
    terrainMat,
    depthMat,
    propMat,
    bushesMesh,
    rocksMesh,
    beacons,
    fogBank,
    foamMesh,
    foamMat,
    seaY,
    dispose,
  }
}

// ===========================================================================
// REGION 2: 화산 열도 — Volcanic Archipelago (CALDERA + Steam + Black Beach)
// ===========================================================================
const VOLCANO_RINGS = [
  0.06, 0.13, 0.18, 0.205, 0.22, 0.245, 0.29, 0.36, 0.44, 0.53, 0.62, 0.71, 0.79, 0.86, 0.92, 0.965,
  1.0, 1.05, 1.14, 1.26,
]
const ISLET_RINGS = [0.08, 0.16, 0.22, 0.32, 0.46, 0.6, 0.74, 0.86, 0.95, 1.0, 1.08, 1.2]

function buildVolcanoTerrainMaterial(atmos: AtmosUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
attribute vec2 aMeta;
varying vec3 world, nrm;
varying vec2 vMeta;
void main() {
  vMeta = aMeta;
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  nrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float dusk, weatherFog, weatherStorm, weatherTyphoon, flash;
varying vec3 world, nrm;
varying vec2 vMeta;
${GLSL_NOISE}
${HORIZON_FADE_GLSL}
${GLSL_ATMOS_MIX}
void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;

  vec3 n = normalize(nrm);
  float y = world.y;
  float beach = vMeta.x;
  float calderaIn = vMeta.y;
  float slope = 1.0 - n.y;
  vec2 p = world.xz;

  float macro = fbm3(p * 0.085);
  float detail = n2(p * 0.78 + vec2(y * 0.75, macro * 1.9));
  float sandGrain = n2(p * 3.4);

  // Radial volcanic tuff & ochre ridges radiating down from the caldera rim.
  vec2 dv = p - vec2(${VOLCANO.x.toFixed(1)}, ${VOLCANO.z.toFixed(1)});
  float radialAng = atan(dv.y, dv.x + 0.0001);
  float rib = 0.5 + 0.5 * sin(radialAng * 12.0 + macro * 3.2 + y * 0.14);
  float tuff = n2(vec2(radialAng * 4.5 + macro * 1.8, y * 0.52 + macro * 1.6));

  vec3 darkBasalt = vec3(0.21, 0.19, 0.18);
  vec3 warmOchre = vec3(0.60, 0.41, 0.22);
  vec3 rustTuff = vec3(0.51, 0.30, 0.18);
  vec3 sunOchre = vec3(0.71, 0.54, 0.31);

  vec3 rock = mix(darkBasalt, warmOchre, smoothstep(0.18, 0.80, tuff * 0.58 + rib * 0.42));
  rock = mix(rock, sunOchre, smoothstep(0.56, 0.88, rib * 0.65 + detail * 0.35) * 0.52);
  rock = mix(rock, rustTuff, smoothstep(0.45, 0.84, macro * 0.55 + (1.0 - detail) * 0.45) * 0.38);
  // Inner caldera bowl: scorched dark volcanic tuff with warm ochre/mineral streaks.
  vec3 calderaWall = mix(vec3(0.16, 0.14, 0.14), vec3(0.58, 0.40, 0.21), smoothstep(0.32, 0.82, tuff * 0.7 + detail * 0.3));
  rock = mix(rock, calderaWall, calderaIn * 0.85);

  // Lush volcanic island foliage on fertile lower/mid slopes & smaller islets.
  vec3 deepLush = vec3(0.09, 0.28, 0.125);
  vec3 midLush = vec3(0.21, 0.45, 0.175);
  vec3 sunlitLeaf = vec3(0.39, 0.58, 0.22);
  vec3 veg = mix(deepLush, midLush, smoothstep(0.18, 0.64, macro));
  veg = mix(veg, sunlitLeaf, smoothstep(0.48, 0.86, macro * 0.65 + detail * 0.35));

  // Keep the broad ochre caldera & upper ridges exposed; drape lush green below.
  float lowZone = (1.0 - smoothstep(13.5, 22.5, y + (macro - 0.5) * 4.5)) * (1.0 - calderaIn);
  float gentleSlope = 1.0 - smoothstep(0.22, 0.44, slope + (rib - 0.5) * 0.14);
  float vegMask = clamp(lowZone * gentleSlope * smoothstep(0.9, 3.2, y), 0.0, 1.0);
  vec3 base = mix(rock, veg, vegMask);

  // Iconic BLACK volcanic sandy beach at the NW/WNW approach (& sheltered coves).
  float beachHeight = mix(0.65, 3.7, beach);
  float beachGentle = smoothstep(0.36, 0.08, slope);
  float sandMask = (1.0 - smoothstep(0.25, beachHeight, y + (macro - 0.5) * 0.85))
                 * smoothstep(0.16, 0.56, beach) * mix(0.45, 1.0, beachGentle);
  float wetBand = 1.0 - smoothstep(-0.15, 1.15, y + (macro - 0.5) * 0.3);
  vec3 dryBlackSand = vec3(0.095, 0.097, 0.105) * (0.86 + 0.28 * sandGrain);
  vec3 wetBlackSand = vec3(0.042, 0.045, 0.052) * (0.88 + 0.24 * sandGrain);
  base = mix(base, mix(dryBlackSand, wetBlackSand, wetBand), sandMask);

  // Damp tidal darkening on rocky shores.
  base *= mix(1.0, 0.72, wetBand * (1.0 - sandMask));

  vec3 sunDir = normalize(vec3(0.82, mix(0.69, 0.31, dusk), -0.56));
  float sunL = max(0.0, dot(n, sunDir));
  float wrapSun = max(0.0, (dot(n, sunDir) + 0.30) / 1.30);
  vec3 skyFill = mix(vec3(0.50, 0.58, 0.65), vec3(0.74, 0.80, 0.86), n.y * 0.5 + 0.5);
  vec3 seaBounce = vec3(0.14, 0.24, 0.27) * (1.0 - n.y) * exp(-max(0.0, y) * 0.13);
  base *= skyFill * (0.74 + 0.09 * (detail - 0.5))
        + vec3(0.99, 0.93, 0.81) * (0.64 * sunL + 0.20 * wrapSun)
        + seaBounce;

  // Lustrous wet mineral glint on the black volcanic sand & tidal basalt.
  vec3 viewDir = normalize(cameraPosition - world);
  float wetSpec = pow(max(0.0, dot(reflect(-viewDir, n), sunDir)), 34.0)
                * wetBand * smoothstep(-0.35, 0.45, y) * mix(0.55, 1.15, sandMask);
  base += vec3(0.36, 0.35, 0.32) * wetSpec * (1.0 - weatherStorm * 0.85);

  gl_FragColor = applySouthAtmos(base, world, hf, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
}`,
  })
}

// Gentle wispy caldera steam rising lazily from the broad volcano crater.
type SteamPuff = {
  ox: number
  oz: number
  baseY: number
  rise: number
  size0: number
  size1: number
  period: number
  offset: number
  seed: number
}

function buildCalderaSteam(atmos: AtmosUniforms) {
  const rng = random(8831)
  const COUNT = 20
  const vents: [number, number][] = [
    [0, 0],
    [-4.2, 2.8],
    [3.8, -3.1],
  ]
  const puffs: SteamPuff[] = []
  for (let i = 0; i < COUNT; i++) {
    const [vx, vz] = vents[i % vents.length]
    const ox = vx + (rng() - 0.5) * 4.5
    const oz = vz + (rng() - 0.5) * 4.5
    const baseY = regionHeight(VOLCANO, VOLCANO.x + ox, VOLCANO.z + oz) + 2.2
    puffs.push({
      ox,
      oz,
      baseY,
      rise: 24 + rng() * 14,
      size0: 4.5 + rng() * 2.5,
      size1: 15 + rng() * 7,
      period: 13 + rng() * 6,
      offset: i / COUNT + rng() * 0.08,
      seed: rng() * 23,
    })
  }

  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const spotAttr = new T.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
  const infoAttr = new T.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
  spotAttr.setUsage(T.DynamicDrawUsage)
  infoAttr.setUsage(T.DynamicDrawUsage)
  g.setAttribute('spot', spotAttr)
  g.setAttribute('info', infoAttr)

  const mat = new T.ShaderMaterial({
    uniforms: atmos,
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute vec4 spot, info;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
void main() {
  vUv = position.xy;
  vInfo = info;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = spot.xyz + right * (position.x * spot.w) + up * (position.y * spot.w * 1.12);
  world = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
    fragmentShader: `
uniform float time, dusk, weatherFog, weatherStorm, weatherTyphoon, flash;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
${GLSL_NOISE}
${HORIZON_FADE_GLSL}
void main() {
  float alpha = vInfo.x;
  if (alpha < 0.004) discard;
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.005) discard;
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;

  float seed = vInfo.y;
  float age = vInfo.z;
  float wisp = fbm3(vUv * 2.35 + vec2(seed + time * 0.07, -age * 1.4));
  float a = pow(1.0 - r2, 1.85) * smoothstep(0.24, 0.84, wisp + 0.12) * alpha * hf.x;
  if (a < 0.006) discard;

  // Gentle sunlit white steam (warm rose-cream at dusk, silver-mist in storm).
  vec3 steam = mix(vec3(0.95, 0.96, 0.97), vec3(0.98, 0.78, 0.65), dusk * 0.82);
  steam = mix(steam, vec3(0.84, 0.87, 0.89), weatherFog * 0.5);
  steam = mix(steam, vec3(0.54, 0.59, 0.64), weatherStorm * 0.72);
  steam = mix(steam, vec3(0.39, 0.44, 0.50), weatherTyphoon * 0.68);
  steam += vec3(0.42, 0.50, 0.62) * flash * 0.4;
  gl_FragColor = vec4(steam, clamp(a, 0.0, 0.46));
}`,
  })

  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  return { mesh, mat, puffs, spotAttr, infoAttr }
}

type VolcanoHub = {
  root: T.Group
  terrainMesh: T.Mesh
  depthMesh: T.Mesh
  terrainMat: T.ShaderMaterial
  depthMat: T.ShaderMaterial
  propMat: T.ShaderMaterial
  treesMesh: T.InstancedMesh
  rocksMesh: T.InstancedMesh
  steam: ReturnType<typeof buildCalderaSteam>
  foamMesh: T.Mesh
  foamMat: T.ShaderMaterial
  seaY: T.IUniform<number>
  dispose: () => void
}

function buildVolcanoHub(atmos: AtmosUniforms): VolcanoHub {
  const terrainParts = CALDERA.map((isl) =>
    buildPolarIslandGeo(
      isl,
      isl === VOLCANO ? 80 : 48,
      isl === VOLCANO ? VOLCANO_RINGS : ISLET_RINGS,
      volcanoSurfaceY,
      (i, wx, wz, r) => [
        volcanoApproachBeach(i, wx, wz),
        i === VOLCANO ? smooth((0.25 - r) / 0.06) : smooth((0.22 - r) / 0.08) * 0.55,
      ],
    ),
  )
  const terrainGeo = mergeGeometries(terrainParts)!
  for (const p of terrainParts) p.dispose()
  terrainGeo.boundingSphere = new T.Sphere(new T.Vector3(602, 18, 520), 175)

  const terrainMat = buildVolcanoTerrainMaterial(atmos)
  const depthMat = createDepthPrepassMaterial(atmos)
  const terrainMesh = new T.Mesh(terrainGeo, terrainMat)
  const depthMesh = new T.Mesh(terrainGeo, depthMat)
  depthMesh.renderOrder = -2

  // Lush volcanic foliage & dark basalt outcrops across the 3 islands.
  const propMat = createPropMaterial(atmos, false)
  const rng = random(7927)
  const obj = new T.Object3D()
  const tint = new T.Color()

  const treePts: [number, number, number, number][] = []
  CALDERA.forEach((isl, idx) => {
    const contour = islandContour(isl, 48)
    let left = idx === 0 ? 74 : 20
    for (let tries = left * 14; left > 0 && tries > 0; tries--) {
      const [cx, cz] = contour[Math.floor(rng() * contour.length)]
      // Keep the main volcano's upper ochre caldera cone unobstructed (frac >= 0.44).
      const frac = idx === 0 ? 0.44 + rng() * 0.46 : 0.24 + rng() * 0.62
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      const wy = volcanoSurfaceY(isl, wx, wz)
      const beach = volcanoApproachBeach(isl, wx, wz)
      // Leave the black sandy beach open, framing it with lush greenery right behind the berm.
      if (wy < (beach > 0.4 ? 2.6 : 1.5) || wy > (idx === 0 ? 17.5 : 11.5)) continue
      if (treePts.some(([px, , pz]) => Math.hypot(px - wx, pz - wz) < 3.2)) continue
      treePts.push([wx, wy - 0.18, wz, (idx === 0 ? 1.15 : 0.92) + rng() * 0.95])
      left--
    }
  })

  const treeGeo = buildVolcanicTreeGeo()
  const treesMesh = new T.InstancedMesh(treeGeo, propMat, Math.max(1, treePts.length))
  treesMesh.count = treePts.length
  treePts.forEach(([x, y, z, s], i) => {
    obj.position.set(x, y, z)
    obj.rotation.set((rng() - 0.5) * 0.12, rng() * TAU, (rng() - 0.5) * 0.12)
    obj.scale.set(s * (0.88 + rng() * 0.28), s * (0.84 + rng() * 0.28), s * (0.88 + rng() * 0.28))
    obj.updateMatrix()
    treesMesh.setMatrixAt(i, obj.matrix)
    const v = 0.86 + rng() * 0.24
    treesMesh.setColorAt(i, tint.setRGB(v * (0.92 + rng() * 0.16), v, v * (0.86 + rng() * 0.14)))
  })
  treesMesh.instanceMatrix.needsUpdate = true
  if (treesMesh.instanceColor) treesMesh.instanceColor.needsUpdate = true
  treesMesh.boundingSphere = new T.Sphere(new T.Vector3(602, 12, 520), 175)

  const rockPts: [number, number, number, number, number, number, number][] = []
  CALDERA.forEach((isl, idx) => {
    const contour = islandContour(isl, 44)
    const count = idx === 0 ? 34 : 14
    for (let k = 0; k < count; k++) {
      const [cx, cz] = contour[Math.floor(rng() * contour.length)]
      const frac = k < count * 0.65 ? 0.86 + rng() * 0.16 : 0.48 + rng() * 0.36
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      const beach = volcanoApproachBeach(isl, wx, wz)
      // Keep the center of the black sandy beach smooth; scatter rocks on its flanking headlands.
      if (idx === 0 && beach > 0.72 && frac > 0.8) continue
      const wy = volcanoSurfaceY(isl, wx, wz)
      const s = 0.9 + rng() * (idx === 0 ? 1.85 : 1.25)
      const sy = s * (0.52 + rng() * 0.5)
      rockPts.push([wx, wy - sy * 0.26, wz, s * (0.85 + rng() * 0.45), sy, s * (0.85 + rng() * 0.45), rng() * TAU])
    }
  })

  const rockGeo = buildAngularRockGeo(0x282524, 0x5c4734, 0x745534)
  const rocksMesh = new T.InstancedMesh(rockGeo, propMat, Math.max(1, rockPts.length))
  rocksMesh.count = rockPts.length
  rockPts.forEach(([x, y, z, sx, sy, sz, ry], i) => {
    obj.position.set(x, y, z)
    obj.rotation.set((rng() - 0.5) * 0.2, ry, (rng() - 0.5) * 0.2)
    obj.scale.set(sx, sy, sz)
    obj.updateMatrix()
    rocksMesh.setMatrixAt(i, obj.matrix)
    const v = 0.84 + rng() * 0.28
    rocksMesh.setColorAt(i, tint.setRGB(v * 1.02, v * 0.97, v * 0.93))
  })
  rocksMesh.instanceMatrix.needsUpdate = true
  if (rocksMesh.instanceColor) rocksMesh.instanceColor.needsUpdate = true
  rocksMesh.boundingSphere = new T.Sphere(new T.Vector3(602, 8, 520), 175)

  const steam = buildCalderaSteam(atmos)
  const seaY = { value: 0 }
  const foamGeo = buildShoreFoamGeo(CALDERA)
  const foamMat = createShoreFoamMaterial(atmos, seaY)
  const foamMesh = new T.Mesh(foamGeo, foamMat)
  foamMesh.renderOrder = 1
  foamMesh.frustumCulled = false

  const root = new T.Group()
  root.add(terrainMesh, depthMesh, treesMesh, rocksMesh, steam.mesh, foamMesh)

  const dispose = () => {
    root.removeFromParent()
    terrainGeo.dispose()
    terrainMat.dispose()
    depthMat.dispose()
    propMat.dispose()
    treeGeo.dispose()
    treesMesh.dispose()
    rockGeo.dispose()
    rocksMesh.dispose()
    steam.mesh.geometry.dispose()
    steam.mat.dispose()
    foamGeo.dispose()
    foamMat.dispose()
  }

  return {
    root,
    terrainMesh,
    depthMesh,
    terrainMat,
    depthMat,
    propMat,
    treesMesh,
    rocksMesh,
    steam,
    foamMesh,
    foamMat,
    seaY,
    dispose,
  }
}

// ===========================================================================
// Public Factory & Distance-Culled Lazy Lifecycle
// ===========================================================================
const STRAIT_RADIUS = 158
const VOLCANO_CENTER = { x: 602, z: 520 }
const VOLCANO_RADIUS = 168

export function createSouthScene(scene: T.Scene) {
  const atmos: AtmosUniforms = {
    dusk: { value: 0 },
    weatherFog: { value: 0 },
    weatherStorm: { value: 0 },
    weatherTyphoon: { value: 0 },
    flash: { value: 0 },
    time: { value: 0 },
    pulse: { value: 0 },
  }

  let strait: StraitHub | null = null
  let volcano: VolcanoHub | null = null
  let straitMounted = false
  let volcanoMounted = false
  let clock = 0

  function disposeStrait() {
    if (!strait) return
    strait.dispose()
    strait = null
    straitMounted = false
  }

  function disposeVolcano() {
    if (!volcano) return
    volcano.dispose()
    volcano = null
    volcanoMounted = false
  }

  function hide() {
    disposeStrait()
    disposeVolcano()
  }

  function update(f: SouthFrame) {
    const { ship, time, weather, dusk, reduceFx, eye, halo } = f
    const dt = clamp(f.dt, 0, 0.25)
    clock += dt * (reduceFx ? 0.45 : 1)

    // Match sea.ts / islands.ts / farIsland.ts weather & typhoon lightning state exactly.
    const isFog = weather === 'fog' ? 1 : 0
    const isTyphoon = weather === 'typhoon' ? 1 : 0
    const isStorm = weather === 'storm' || isTyphoon ? 1 : 0
    const vis = 1 - isFog * 0.44 - isStorm * 0.3 - isTyphoon * 0.16

    let flashVal = 0
    if (isTyphoon) {
      const cyc = Math.floor(time / 8.5)
      const phase = time - cyc * 8.5
      const trig = 1.5 + (Math.sin(cyc * 91.7) * 0.5 + 0.5) * 4.5
      const d = phase - trig
      if (d >= 0 && d < 0.28) {
        flashVal = d < 0.08 ? 1.0 : d < 0.14 ? 0.18 : 0.72 * (1 - (d - 0.14) / 0.14)
      }
    }

    // 12-second rhythmic amber beacon pulse peaking sharply at time % 12 === 0.
    const rem = ((time % 12) + 12) % 12
    const ph = rem > 6 ? rem - 12 : rem
    const pulse = Math.exp(-ph * ph * 0.68)

    atmos.dusk.value = dusk ? 1 : 0
    atmos.weatherFog.value = isFog
    atmos.weatherStorm.value = isStorm
    atmos.weatherTyphoon.value = isTyphoon
    atmos.flash.value = flashVal
    atmos.time.value = clock
    atmos.pulse.value = pulse

    // -----------------------------------------------------------------------
    // 1. Update Strait Hub (안개 해협)
    // -----------------------------------------------------------------------
    const sCamDist = Math.hypot(eye.x - STRAIT.x, eye.z - STRAIT.z)
    const sShipDist = Math.hypot(ship.x - STRAIT.x, ship.z - STRAIT.z)
    const sNear = Math.min(sCamDist, sShipDist)
    const sCull = 298 * vis + STRAIT_RADIUS + 8

    if (sCamDist > sCull) {
      if (strait) strait.root.visible = false
      if (strait && sNear > 520) disposeStrait()
    } else {
      strait ??= buildStraitHub(atmos)
      if (!straitMounted) {
        scene.add(strait.root)
        straitMounted = true
      }
      strait.root.visible = true

      const terrainFading = sCamDist + STRAIT_RADIUS > 132 * vis
      strait.terrainMat.transparent = terrainFading
      strait.terrainMat.depthWrite = !terrainFading
      strait.terrainMesh.renderOrder = terrainFading ? -1 : 0
      strait.depthMesh.visible = terrainFading

      const propsVisible = sCamDist - STRAIT_RADIUS < 212 * vis
      const propsFading = sCamDist + STRAIT_RADIUS > 120 * vis
      strait.propMat.transparent = propsFading
      strait.propMat.depthWrite = !propsFading
      strait.bushesMesh.visible = propsVisible
      strait.rocksMesh.visible = propsVisible

      const beaconFading = sCamDist + 85 > 132 * vis
      strait.beacons.structMat.transparent = beaconFading
      strait.beacons.structMat.depthWrite = !beaconFading
      strait.beacons.lensMat.transparent = beaconFading
      strait.beacons.lensMat.depthWrite = !beaconFading

      strait.seaY.value = seaHeight(STRAIT.x, STRAIT.z, time, weather, MODE)

      // Update drifting low soft fog bank nestled inside the channel.
      const { fogBank } = strait
      const fogDensity =
        (weather === 'fog' ? 0.56 : weather === 'storm' ? 0.42 : weather === 'typhoon' ? 0.34 : 0.46) *
        (reduceFx ? 0.72 : 1)
      let fogShown = 0
      for (let i = 0; i < fogBank.puffs.length; i++) {
        if (reduceFx && i % 2) continue
        const p = fogBank.puffs[i]
        const u = (p.u0 + clock * p.speed) % 1
        const along = (u - 0.5) * 186
        const driftAcross = p.across + Math.sin(clock * 0.22 + p.seed) * 4.5
        const wx = STRAIT.x + fogBank.axisX * along + fogBank.perpX * driftAcross
        const wz = STRAIT.z + fogBank.axisZ * along + fogBank.perpZ * driftAcross
        const wy = p.y + Math.sin(clock * 0.34 + p.seed) * 0.85
        const edgeFade = Math.sin(u * Math.PI)
        fogBank.spotAttr.setXYZW(fogShown, wx, wy, wz, p.size)
        fogBank.infoAttr.setXYZW(fogShown, edgeFade * p.density * fogDensity, p.seed, 0, 0)
        fogShown++
      }
      ;(fogBank.mesh.geometry as T.InstancedBufferGeometry).instanceCount = fogShown
      fogBank.spotAttr.needsUpdate = true
      fogBank.infoAttr.needsUpdate = true

      // Update twin beacon pulsing amber glow halos (day & dusk cues, peak at time % 12 === 0).
      const dayCue = dusk ? 1.0 : weather === 'clear' ? 0.64 : 0.88
      for (let bi = 0; bi < strait.beacons.lamps.length; bi++) {
        const lamp = strait.beacons.lamps[bi]
        const dist = eye.distanceTo(lamp)
        const fade = smooth((265 * vis - dist) / 54)
        if (fade <= 0) continue
        const glowSize = Math.max(5.5, dist * 0.042) * (0.72 + 0.72 * pulse) * halo
        const glowAlpha = (0.28 + 0.72 * pulse) * dayCue * fade
        f.glow(lamp, glowSize, [1.0, 0.72, 0.26], glowAlpha, 2.2)
        if (!reduceFx && dist < 210) {
          const b = BEACONS[bi]
          f.ripple(b.x, b.z, 11.5, 0.22, (clock * 0.22 + bi * 0.43) % 1)
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2. Update Volcano Hub (화산 열도)
    // -----------------------------------------------------------------------
    const vCamDist = Math.hypot(eye.x - VOLCANO_CENTER.x, eye.z - VOLCANO_CENTER.z)
    const vShipDist = Math.hypot(ship.x - VOLCANO_CENTER.x, ship.z - VOLCANO_CENTER.z)
    const vNear = Math.min(vCamDist, vShipDist)
    const vCull = 298 * vis + VOLCANO_RADIUS + 8

    if (vCamDist > vCull) {
      if (volcano) volcano.root.visible = false
      if (volcano && vNear > 520) disposeVolcano()
    } else {
      volcano ??= buildVolcanoHub(atmos)
      if (!volcanoMounted) {
        scene.add(volcano.root)
        volcanoMounted = true
      }
      volcano.root.visible = true

      const terrainFading = vCamDist + VOLCANO_RADIUS > 132 * vis
      volcano.terrainMat.transparent = terrainFading
      volcano.terrainMat.depthWrite = !terrainFading
      volcano.terrainMesh.renderOrder = terrainFading ? -1 : 0
      volcano.depthMesh.visible = terrainFading

      const propsVisible = vCamDist - VOLCANO_RADIUS < 212 * vis
      const propsFading = vCamDist + VOLCANO_RADIUS > 120 * vis
      volcano.propMat.transparent = propsFading
      volcano.propMat.depthWrite = !propsFading
      volcano.treesMesh.visible = propsVisible
      volcano.rocksMesh.visible = propsVisible

      volcano.seaY.value = seaHeight(VOLCANO.x, VOLCANO.z, time, weather, MODE)

      // Update gentle wispy steam plumes drifting up and downwind from the caldera.
      const { steam } = volcano
      const windPush = weather === 'typhoon' ? 22 : weather === 'storm' ? 16 : weather === 'fog' ? 7 : 11
      const steamAlpha = (weather === 'typhoon' ? 0.28 : 0.44) * (reduceFx ? 0.72 : 1)
      let steamShown = 0
      for (let i = 0; i < steam.puffs.length; i++) {
        if (reduceFx && i % 2) continue
        const p = steam.puffs[i]
        const age = (clock / p.period + p.offset) % 1
        const drift = age * age * windPush
        const curl = Math.sin(clock * 0.45 + p.seed + age * 3.1) * 2.4 * age
        const wx = VOLCANO.x + p.ox + WIND.x * drift - WIND.z * curl
        const wz = VOLCANO.z + p.oz + WIND.z * drift + WIND.x * curl
        const wy = p.baseY + Math.pow(age, 0.86) * p.rise
        const size = lerp(p.size0, p.size1, Math.pow(age, 0.78))
        const fade = smooth(age / 0.16) * (1 - smooth((age - 0.35) / 0.65))
        steam.spotAttr.setXYZW(steamShown, wx, wy, wz, size)
        steam.infoAttr.setXYZW(steamShown, fade * steamAlpha, p.seed, age, 0)
        steamShown++
      }
      ;(steam.mesh.geometry as T.InstancedBufferGeometry).instanceCount = steamShown
      steam.spotAttr.needsUpdate = true
      steam.infoAttr.needsUpdate = true
    }
  }

  return { update, hide }
}
