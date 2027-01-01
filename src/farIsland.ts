import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FAR_ISLAND, sampleFarIsland } from './ocean'
import { islandContour, islandEval } from './sim'

// Procedural volcanic green ridged island (해돋이섬) at FAR_ISLAND (690, -640)
// for free sailing & family voyages only.
// Features 2-tier LOD (distant silhouette -> high-detail terraced rock shore,
// golden pocket coves, canopy trees, coastal pines & basalt outcrops),
// lazy generation on approach, smooth height-dependent horizon fade, and full
// distance culling + disposal when far away or outside free sailing.

export type IslandAtmosUniforms = {
  dusk: T.IUniform<number>
  weatherFog: T.IUniform<number>
  weatherStorm: T.IUniform<number>
  weatherTyphoon: T.IUniform<number>
  flash: T.IUniform<number>
}

// Shared GLSL horizon fade & exact sky-horizon match used by both DUEL_ISLANDS
// (in free mode) and FAR_ISLAND. Shore (y=0) fades ~132..232; high ground (y=54)
// fades ~168..298 (< 305), shortened in fog/storm/typhoon.
export const HORIZON_FADE_GLSL = `
vec2 horizonFade(vec3 worldPos, float weatherFog, float weatherStorm, float weatherTyphoon) {
  float range = length(cameraPosition - worldPos);
  float vis = 1.0 - weatherFog * 0.44 - weatherStorm * 0.30 - weatherTyphoon * 0.16;
  float hFactor = sqrt(clamp(max(0.0, worldPos.y) / 55.0, 0.0, 1.0));
  float fadeStart = (132.0 + 36.0 * hFactor) * vis;
  float fadeEnd = (232.0 + 66.0 * hFactor) * vis;
  float u = clamp((range - fadeStart) / max(1.0, fadeEnd - fadeStart), 0.0, 1.0);
  float t = u * u * (3.0 - 2.0 * u);
  return vec2(1.0 - t, t);
}

vec2 propHorizonFade(vec3 worldPos, float weatherFog, float weatherStorm, float weatherTyphoon) {
  float range = length(cameraPosition - worldPos);
  float vis = 1.0 - weatherFog * 0.44 - weatherStorm * 0.30 - weatherTyphoon * 0.16;
  float fadeStart = 122.0 * vis;
  float fadeEnd = 208.0 * vis;
  float u = clamp((range - fadeStart) / max(1.0, fadeEnd - fadeStart), 0.0, 1.0);
  float t = u * u * (3.0 - 2.0 * u);
  return vec2(1.0 - t, t);
}

vec3 skyHorizonColor(vec2 dirXZ, float dusk, float weatherFog, float weatherStorm, float weatherTyphoon, float flash) {
  float cloudCover = max(weatherStorm, weatherFog * 0.65);
  vec3 c = vec3(0.91, 0.96, 0.985);
  vec3 cloudCol = mix(vec3(1.0, 0.995, 0.97), vec3(0.34, 0.40, 0.47), weatherStorm);
  cloudCol = mix(cloudCol, vec3(0.19, 0.24, 0.30), weatherTyphoon);
  c = mix(c, cloudCol, clamp(cloudCover * 0.35, 0.0, 0.95));
  c = mix(c, vec3(1.0, 0.62, 0.38), dusk * (1.0 - weatherStorm * 0.65));
  c = mix(c, vec3(0.79, 0.84, 0.87), weatherFog * 0.62);
  c = mix(c, vec3(0.26, 0.32, 0.39), weatherStorm * 0.72);
  c = mix(c, vec3(0.15, 0.21, 0.27), weatherTyphoon * 0.65);
  c += vec3(0.68, 0.78, 0.95) * flash * 0.42;
  vec3 d = vec3(dirXZ.x, 0.0, dirXZ.y);
  float sun = max(dot(d, normalize(vec3(0.82, 0.265, -0.56))), 0.0);
  float sunMask = 1.0 - weatherStorm * 0.92 - weatherFog * 0.65;
  c += vec3(1.0, 0.87, 0.67) * sunMask * (0.32 * pow(sun, 14.0) + 0.85 * pow(sun, 980.0));
  return c;
}
`

const TAU = Math.PI * 2
const ISLAND_VIS_R = 54
const ISLAND_BOUND_R = 72
function makeRng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

function surfaceNormal(wx: number, wz: number): [number, number, number] {
  const e = 0.75
  const hx0 = sampleFarIsland(wx - e, wz).y
  const hx1 = sampleFarIsland(wx + e, wz).y
  const hz0 = sampleFarIsland(wx, wz - e).y
  const hz1 = sampleFarIsland(wx, wz + e).y
  const nx = hx0 - hx1
  const ny = 2 * e
  const nz = hz0 - hz1
  const inv = 1 / Math.hypot(nx, ny, nz)
  return [nx * inv, ny * inv, nz * inv]
}

// Polar terrain mesh aligned to FAR_ISLAND's exact shoreline contour.
// Local coordinates centered at (FAR_ISLAND.x, 0, FAR_ISLAND.z).
function buildTerrainGeometry(seg: number, rings: readonly number[]): T.BufferGeometry {
  const contour = islandContour(FAR_ISLAND, seg)
  const vCount = 1 + rings.length * seg
  const pos = new Float32Array(vCount * 3)
  const nrm = new Float32Array(vCount * 3)
  const meta = new Float32Array(vCount * 2) // (cove, ao)

  const writeVert = (vi: number, lx: number, lz: number) => {
    const wx = FAR_ISLAND.x + lx
    const wz = FAR_ISLAND.z + lz
    const s = sampleFarIsland(wx, wz)
    const [nx, ny, nz] = surfaceNormal(wx, wz)
    pos[vi * 3] = lx
    pos[vi * 3 + 1] = s.y
    pos[vi * 3 + 2] = lz
    nrm[vi * 3] = nx
    nrm[vi * 3 + 1] = ny
    nrm[vi * 3 + 2] = nz
    meta[vi * 2] = s.cove
    meta[vi * 2 + 1] = s.ao
  }

  writeVert(0, 0, 0)
  let vi = 1
  for (let ri = 0; ri < rings.length; ri++) {
    const r = rings[ri]
    for (let i = 0; i < seg; i++) {
      const [cx, cz] = contour[i]
      writeVert(vi++, (cx - FAR_ISLAND.x) * r, (cz - FAR_ISLAND.z) * r)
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
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 12, 0), ISLAND_BOUND_R)
  return g
}

// Direct sRGB channels matching the terrain & prop raw ShaderMaterials (avoids linear crush).
function srgbHex(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ]
}

function paintPart(g: T.BufferGeometry, hex: number, shadeBottom = 0.78): T.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g
  if (geo !== g) g.dispose()
  geo.deleteAttribute('uv')
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const [br, bg, bb] = srgbHex(hex)
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const sh = T.MathUtils.lerp(shadeBottom, 1.07, T.MathUtils.clamp(n.getY(i) * 0.5 + 0.5, 0, 1))
    col[i * 3] = br * sh
    col[i * 3 + 1] = bg * sh
    col[i * 3 + 2] = bb * sh
  }
  geo.setAttribute('tone', new T.BufferAttribute(col, 3))
  return geo
}

// Compact multi-lobe tropical broadleaf tree (organic billowing canopy, never a cone).
function buildCanopyTreeGeo(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const trunk = new T.CylinderGeometry(0.08, 0.17, 1.4, 5)
  trunk.rotateZ(0.05)
  trunk.translate(0, 0.52, 0)
  parts.push(paintPart(trunk, 0x705e4c, 0.78))

  const lobes: [number, number, number, number, number, number, number, number][] = [
    [0, 1.38, 0, 1.06, 0.68, 0.98, 0.3, 0x397a38],
    [0.4, 1.66, -0.18, 0.76, 0.52, 0.72, 1.1, 0x5c9c43],
    [-0.5, 1.24, 0.24, 0.74, 0.5, 0.7, 2.2, 0x2f6835],
    [0.46, 1.18, 0.34, 0.68, 0.46, 0.66, 0.7, 0x46873b],
    [-0.22, 1.54, -0.42, 0.66, 0.48, 0.64, 1.8, 0x519140],
  ]
  for (const [x, y, z, sx, sy, sz, ry, hex] of lobes) {
    const g = new T.IcosahedronGeometry(1, 0)
    g.rotateY(ry)
    g.rotateX(ry * 0.35)
    g.scale(sx, sy, sz)
    g.translate(x, y, z)
    parts.push(paintPart(g, hex, 0.72))
  }
  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

// Graceful curving coastal palm / wind-sculpted tropical seaside tree (replaces toy cones).
function buildCoastalPineGeo(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const trunkLo = new T.CylinderGeometry(0.085, 0.145, 1.25, 5)
  trunkLo.rotateZ(-0.14)
  trunkLo.translate(0.088, 0.5, 0)
  parts.push(paintPart(trunkLo, 0x7a6652, 0.78))

  const trunkHi = new T.CylinderGeometry(0.055, 0.088, 1.15, 5)
  trunkHi.rotateZ(-0.3)
  trunkHi.translate(0.34, 1.64, 0)
  parts.push(paintPart(trunkHi, 0x87725b, 0.8))

  const cx = 0.5
  const cy = 2.16
  const frondHex = [0x4c8d3e, 0x5fa047, 0x3f7d38, 0x6aaa4b, 0x47853b, 0x569642]
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.25
    const g = new T.IcosahedronGeometry(1, 0)
    g.scale(0.88, 0.19, 0.36)
    g.rotateZ(-0.34 - (i % 2) * 0.1)
    g.translate(0.66, -0.08, 0)
    g.rotateY(a)
    g.translate(cx, cy, 0)
    parts.push(paintPart(g, frondHex[i], 0.76))
  }

  const crown = new T.IcosahedronGeometry(1, 0)
  crown.scale(0.56, 0.34, 0.54)
  crown.translate(cx, cy + 0.14, 0)
  parts.push(paintPart(crown, 0x70ae4d, 0.8))

  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

// Weathered bluish-grey angular volcanic coastal rock / outcrop (direct sRGB).
function buildBasaltRockGeo(): T.BufferGeometry {
  const raw = new T.IcosahedronGeometry(1, 1)
  const g = raw.index ? raw.toNonIndexed() : raw
  if (raw !== g) raw.dispose()
  g.deleteAttribute('uv')
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const facets =
      1 +
      0.15 * Math.sin(x * 3.7 + z * 2.9) +
      0.1 * Math.cos(y * 3.4 - x * 2.5 + z * 1.8)
    const sy = y < 0 ? 0.54 : 0.7
    p.setXYZ(i, x * facets * 1.06, y * sy * facets, z * facets * 0.96)
  }
  g.computeVertexNormals()
  const n = g.attributes.normal
  const col = new Float32Array(p.count * 3)
  const [dr, dg, db] = srgbHex(0x586573) // weathered slate blue-grey
  const [lr, lg, lb] = srgbHex(0x95a0aa) // sunlit pale mineral grey-blue
  const [mr, mg, mb] = srgbHex(0x888b82) // subtle warm sea-lichen tint
  for (let i = 0; i < p.count; i++) {
    const ny = T.MathUtils.clamp(n.getY(i) * 0.55 + 0.42, 0, 1)
    const patch =
      0.5 +
      0.5 *
        Math.sin(p.getX(i) * 2.4 - p.getZ(i) * 2.1 + p.getY(i) * 1.5)
    const t = T.MathUtils.clamp(ny * 0.72 + patch * 0.28, 0, 1)
    const lichen = T.MathUtils.clamp((ny - 0.55) * 1.1 * patch, 0, 0.26)
    const r = dr + (lr - dr) * t
    const gr = dg + (lg - dg) * t
    const b = db + (lb - db) * t
    col[i * 3] = r + (mr - r) * lichen
    col[i * 3 + 1] = gr + (mg - gr) * lichen
    col[i * 3 + 2] = b + (mb - b) * lichen
  }
  g.setAttribute('tone', new T.BufferAttribute(col, 3))
  return g
}

function createTerrainMaterial(atmos: IslandAtmosUniforms): T.ShaderMaterial {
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
${HORIZON_FADE_GLSL}

void main() {
  vec2 hf = horizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;

  vec3 n = normalize(nrm);
  float y = world.y;
  float cove = vMeta.x;
  float ao = vMeta.y;
  vec2 p = world.xz + y * 0.24;

  float canopy = n2(p * 0.12) * 0.48 + n2(p * 0.42) * 0.32 + n2(p * 1.35) * 0.20;
  float detail = n2(p * 2.4 + vec2(y * 1.2, canopy * 1.1));
  float slope = 1.0 - n.y;

  // Subtle, nonregular weathered volcanic rock strata (tilted & domain-warped, never pinstripes).
  float tilt = (world.x - 690.0) * 0.038 - (world.z + 640.0) * 0.029;
  float strataWarp = n2(p * 0.075) * 4.0 + n2(p * 0.19 + vec2(3.7, -2.1)) * 1.8;
  float strata = n2(vec2(y * 0.36 + tilt + strataWarp, n2(p * 0.11) * 2.6)) * 0.65
               + n2(vec2(y * 0.88 + tilt * 1.2 + strataWarp * 0.7, p.x * 0.08 - p.y * 0.07)) * 0.35;
  float crack = n2(vec2(p.x * 0.95 - p.y * 0.75, y * 0.55 + strataWarp * 0.4));
  vec3 deepSlate = vec3(0.30, 0.35, 0.41);
  vec3 midSlate = vec3(0.47, 0.52, 0.57);
  vec3 paleStone = vec3(0.61, 0.64, 0.67);
  vec3 warmMineral = vec3(0.57, 0.56, 0.51);
  vec3 rockCol = mix(deepSlate, midSlate, smoothstep(0.22, 0.76, strata * 0.72 + detail * 0.28));
  rockCol = mix(rockCol, paleStone, smoothstep(0.56, 0.88, strata * 0.6 + canopy * 0.4) * 0.45);
  rockCol = mix(rockCol, warmMineral, smoothstep(0.58, 0.85, detail * 0.6 + n2(p * 0.16) * 0.4) * 0.25);
  rockCol *= 0.89 + 0.18 * crack;
  // Subtle mossy-lichen kiss on gentler rock shelves.
  rockCol = mix(rockCol, vec3(0.38, 0.48, 0.33), smoothstep(0.76, 0.94, n.y) * smoothstep(2.0, 9.0, y) * 0.32);

  // Inviting tropical volcanic island greens (calibrated for h = 24).
  vec3 deepJungle = vec3(0.14, 0.31, 0.18);
  vec3 midTropical = vec3(0.25, 0.46, 0.21);
  vec3 sunlitGrass = vec3(0.44, 0.59, 0.25);
  vec3 summitGrass = vec3(0.52, 0.61, 0.31);
  vec3 veg = mix(deepJungle, midTropical, smoothstep(0.20, 0.62, canopy));
  veg = mix(veg, sunlitGrass, smoothstep(0.42, 0.84, canopy) * smoothstep(2.2, 14.5, y));
  veg = mix(veg, summitGrass, smoothstep(14.5, 22.5, y) * 0.48);
  // Warm coastal grass/scrub transition behind sheltered sandy coves.
  veg = mix(veg, vec3(0.46, 0.57, 0.28), cove * (1.0 - smoothstep(1.8, 5.2, y)) * 0.55);

  // Steep volcanic escarpments, upper crags & rocky headlands reveal weathered stone.
  float summitRock = smoothstep(15.5, 22.8, y) * smoothstep(0.10, 0.26, slope + 0.08 * (canopy - 0.5));
  float shoreRock = (1.0 - smoothstep(0.16, 0.72, cove)) * (1.0 - smoothstep(1.6, 5.2, y + (canopy - 0.5) * 1.5));
  float cliffRock = smoothstep(0.16, 0.33, slope + 0.09 * (canopy - 0.5));
  float rockMask = clamp(max(max(cliffRock, shoreRock), summitRock), 0.0, 1.0);
  vec3 base = mix(veg, rockCol, rockMask);

  // Broad, inviting warm ivory-gold sandy beach in the SW cove & back pocket cove.
  float sandHeight = mix(0.55, 2.75, cove);
  float beachGentle = smoothstep(0.24, 0.05, slope);
  float sandMask = (1.0 - smoothstep(0.22, sandHeight, y + rockMask * 1.1 + (canopy - 0.48) * 0.75))
                 * smoothstep(0.14, 0.52, cove) * mix(0.35, 1.0, beachGentle);
  vec3 drySand = vec3(0.92, 0.86, 0.70) * (0.92 + 0.14 * detail);
  vec3 wetSand = vec3(0.70, 0.63, 0.49) * (0.92 + 0.14 * detail);
  float wetBand = 1.0 - smoothstep(-0.15, 0.85, y + (canopy - 0.5) * 0.25);
  base = mix(base, mix(drySand, wetSand, wetBand), sandMask);

  // Damp tidal darkening on coastal basalt (stays weathered slate, never charred black).
  float wetRock = wetBand * (1.0 - sandMask);
  base *= mix(1.0, 0.76, wetRock);

  // Tropical sun, cool sky-hemisphere fill, subtle turquoise sea bounce & crevice AO.
  vec3 sunDir = normalize(vec3(0.82, mix(0.69, 0.31, dusk), -0.56));
  float sunL = max(0.0, dot(n, sunDir));
  float wrapSun = max(0.0, (dot(n, sunDir) + 0.30) / 1.30);
  vec3 skyFill = mix(vec3(0.52, 0.60, 0.66), vec3(0.72, 0.79, 0.84), n.y * 0.5 + 0.5);
  vec3 seaBounce = vec3(0.14, 0.25, 0.28) * (1.0 - n.y) * exp(-max(0.0, y) * 0.14);
  vec3 light = skyFill * (0.74 + 0.08 * (detail - 0.5))
             + vec3(0.98, 0.93, 0.81) * (0.62 * sunL + 0.20 * wrapSun)
             + seaBounce;
  base *= light * ao;

  // Subtle wet coastal glint on tidal basalt/sand.
  vec3 viewDir = normalize(cameraPosition - world);
  float wetSpec = pow(max(0.0, dot(reflect(-viewDir, n), sunDir)), 36.0) * wetBand * smoothstep(-0.4, 0.35, y);
  base += vec3(0.32, 0.30, 0.25) * wetSpec * (1.0 - weatherStorm * 0.85);

  // Dusk, weather & lightning.
  base *= mix(vec3(1.0), vec3(1.0, 0.68, 0.54), dusk);
  base *= mix(1.0, 0.58, weatherStorm);
  base *= mix(1.0, 0.68, weatherTyphoon);
  base += vec3(0.55, 0.65, 0.82) * flash * 0.45;

  // Atmospheric haze converging smoothly into the exact sky horizon color as alpha -> 0.
  float range = length(cameraPosition - world);
  float density = 0.00225 + weatherFog * 0.0029 + weatherStorm * 0.0017 + weatherTyphoon * 0.0008;
  float haze = 1.0 - exp(-pow(range * density, 2.0) * 0.70);
  haze += 0.09 * exp(-max(0.0, y) * 0.08);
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

  gl_FragColor = vec4(mix(base, mist, clamp(haze, 0.0, 0.99)), hf.x);
}`,
  })
}

function createDepthPrepassMaterial(atmos: IslandAtmosUniforms): T.ShaderMaterial {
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

function createPropMaterial(atmos: IslandAtmosUniforms): T.ShaderMaterial {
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
void main() {
  vec2 hf = propHorizonFade(world, weatherFog, weatherStorm, weatherTyphoon);
  if (hf.x < 0.004) discard;

  vec3 n = normalize(nrm);
  vec3 sunDir = normalize(vec3(0.82, mix(0.69, 0.31, dusk), -0.56));
  float sunL = max(0.0, dot(n, sunDir));
  float wrapSun = max(0.0, (dot(n, sunDir) + 0.32) / 1.32);
  vec3 skyFill = mix(vec3(0.52, 0.60, 0.67), vec3(0.73, 0.80, 0.86), n.y * 0.5 + 0.5);
  vec3 base = vCol * (skyFill * 0.74 + vec3(0.98, 0.93, 0.82) * (0.58 * sunL + 0.20 * wrapSun));
  base *= mix(vec3(1.0), vec3(1.0, 0.68, 0.54), dusk);
  base *= mix(1.0, 0.58, weatherStorm);
  base *= mix(1.0, 0.68, weatherTyphoon);
  base += vec3(0.55, 0.65, 0.82) * flash * 0.45;

  float range = length(cameraPosition - world);
  float density = 0.00225 + weatherFog * 0.0029 + weatherStorm * 0.0017 + weatherTyphoon * 0.0008;
  float haze = 1.0 - exp(-pow(range * density, 2.0) * 0.70);
  haze = max(haze, hf.y * 0.86);
  vec3 mist = mix(vec3(0.70, 0.826, 0.895), vec3(0.81, 0.53, 0.48), dusk);
  mist = mix(mist, vec3(0.78, 0.83, 0.85), weatherFog * 0.65);
  mist = mix(mist, vec3(0.31, 0.38, 0.45), weatherStorm * 0.78);
  mist = mix(mist, vec3(0.19, 0.25, 0.31), weatherTyphoon * 0.70);
  mist += vec3(0.45, 0.52, 0.64) * flash * 0.5;
  vec2 dXZ = world.xz - cameraPosition.xz;
  vec2 dirXZ = dXZ / max(0.001, length(dXZ));
  vec3 hor = skyHorizonColor(dirXZ, dusk, weatherFog, weatherStorm, weatherTyphoon, flash);
  mist = mix(mist, hor, hf.y * 0.75);

  gl_FragColor = vec4(mix(base, mist, clamp(haze, 0.0, 0.99)), hf.x);
}`,
  })
}

const LOW_RINGS = [0.09, 0.2, 0.34, 0.49, 0.64, 0.77, 0.88, 0.95, 1.0, 1.09, 1.2, 1.34]
const HIGH_RINGS_HI = [
  0.04, 0.09, 0.14, 0.2, 0.26, 0.32, 0.38, 0.44, 0.5, 0.56, 0.62, 0.68, 0.73,
  0.78, 0.82, 0.86, 0.9, 0.93, 0.96, 0.985, 1.0, 1.025, 1.06, 1.11, 1.17, 1.24, 1.34,
]
const HIGH_RINGS_LO = [
  0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.73, 0.79, 0.85,
  0.9, 0.94, 0.975, 1.0, 1.03, 1.08, 1.14, 1.23, 1.34,
]

type LowTier = {
  geo: T.BufferGeometry
  mesh: T.Mesh
  depthMesh: T.Mesh
}

type HighTier = {
  terrainGeo: T.BufferGeometry
  terrainMesh: T.Mesh
  depthMesh: T.Mesh
  treesMesh: T.InstancedMesh
  pinesMesh: T.InstancedMesh
  rocksMesh: T.InstancedMesh
  dispose: () => void
}

export function createFarIsland(
  scene: T.Scene,
  detail: boolean,
  atmos: IslandAtmosUniforms,
) {
  const root = new T.Group()
  root.position.set(FAR_ISLAND.x, 0, FAR_ISLAND.z)
  root.visible = false
  let mounted = false

  let terrainMat: T.ShaderMaterial | null = null
  let depthMat: T.ShaderMaterial | null = null
  let propMat: T.ShaderMaterial | null = null
  let low: LowTier | null = null
  let high: HighTier | null = null
  let usingHigh = false

  function ensureMaterials() {
    terrainMat ??= createTerrainMaterial(atmos)
    depthMat ??= createDepthPrepassMaterial(atmos)
    propMat ??= createPropMaterial(atmos)
  }

  function ensureLow() {
    if (low) return
    ensureMaterials()
    const geo = buildTerrainGeometry(48, LOW_RINGS)
    const mesh = new T.Mesh(geo, terrainMat!)
    const depthMesh = new T.Mesh(geo, depthMat!)
    depthMesh.renderOrder = -2
    root.add(mesh, depthMesh)
    low = { geo, mesh, depthMesh }
  }

  function ensureHigh() {
    if (high) return
    ensureMaterials()
    const seg = detail ? 104 : 76
    const rings = detail ? HIGH_RINGS_HI : HIGH_RINGS_LO
    const terrainGeo = buildTerrainGeometry(seg, rings)
    const terrainMesh = new T.Mesh(terrainGeo, terrainMat!)
    const depthMesh = new T.Mesh(terrainGeo, depthMat!)
    depthMesh.renderOrder = -2

    const rng = makeRng(8423)
    const obj = new T.Object3D()
    const tint = new T.Color()

    const canopyPts: [number, number, number, number][] = []
    const pinePts: [number, number, number, number, number][] = []
    const rockPts: [number, number, number, number, number, number, number][] = []

    const contour = islandContour(FAR_ISLAND, 64)
    const canopyTarget = detail ? 175 : 105
    const pineTarget = detail ? 78 : 48
    const rockTarget = detail ? 72 : 44

    // Natural tropical broadleaf groves: clustered in valleys, coastal terraces & gentle slopes.
    const groveCenters: [number, number][] = []
    let tries = 180
    const groveCount = detail ? 22 : 14
    while (groveCenters.length < groveCount && tries-- > 0) {
      const ci = Math.floor(rng() * contour.length)
      const [cx, cz] = contour[ci]
      const frac = 0.2 + Math.pow(rng(), 0.75) * 0.64
      const lx = (cx - FAR_ISLAND.x) * frac + (rng() - 0.5) * 4.0
      const lz = (cz - FAR_ISLAND.z) * frac + (rng() - 0.5) * 4.0
      const wx = FAR_ISLAND.x + lx
      const wz = FAR_ISLAND.z + lz
      const s = sampleFarIsland(wx, wz)
      if (s.y < 1.8 || s.y > 17.5) continue
      const [, ny] = surfaceNormal(wx, wz)
      if (ny < 0.74) continue
      if (groveCenters.some((g) => (g[0] - lx) * (g[0] - lx) + (g[1] - lz) * (g[1] - lz) < 28))
        continue
      groveCenters.push([lx, lz])
    }

    tries = canopyTarget * 12
    while (canopyPts.length < canopyTarget && tries-- > 0) {
      let lx: number
      let lz: number
      if (groveCenters.length > 0 && rng() < 0.86) {
        const [gx, gz] = groveCenters[Math.floor(rng() * groveCenters.length)]
        const rad = Math.pow(rng(), 0.65) * 6.4
        const ang = rng() * TAU
        lx = gx + Math.cos(ang) * rad
        lz = gz + Math.sin(ang) * rad
      } else {
        const ci = Math.floor(rng() * contour.length)
        const [cx, cz] = contour[ci]
        const frac = 0.22 + rng() * 0.62
        lx = (cx - FAR_ISLAND.x) * frac + (rng() - 0.5) * 3.0
        lz = (cz - FAR_ISLAND.z) * frac + (rng() - 0.5) * 3.0
      }
      const wx = FAR_ISLAND.x + lx
      const wz = FAR_ISLAND.z + lz
      const s = sampleFarIsland(wx, wz)
      const minBeachY = s.cove > 0.35 ? 2.15 : 1.7
      if (s.y < minBeachY || s.y > 18.2) continue
      const [, ny] = surfaceNormal(wx, wz)
      if (ny < 0.72) continue
      if (canopyPts.some((p) => (p[0] - lx) * (p[0] - lx) + (p[2] - lz) * (p[2] - lz) < 1.55))
        continue
      const elevFade = 1 - T.MathUtils.smoothstep(s.y, 12, 19.5) * 0.28
      const sc = (0.52 + rng() * 0.44) * elevFade
      canopyPts.push([lx, s.y - 0.16, lz, sc])
    }

    // Coastal palms & wind-sculpted seaside trees: cozy clusters behind the SW sandy beach
    // plus small natural clusters on sunny mid-island terraces.
    const beachPalmTarget = Math.floor(pineTarget * 0.46)
    tries = beachPalmTarget * 28
    while (pinePts.length < beachPalmTarget && tries-- > 0) {
      const ci = Math.floor(rng() * contour.length)
      const [cx, cz] = contour[ci]
      const frac = 0.52 + rng() * 0.28
      const lx = (cx - FAR_ISLAND.x) * frac + (rng() - 0.5) * 2.8
      const lz = (cz - FAR_ISLAND.z) * frac + (rng() - 0.5) * 2.8
      const wx = FAR_ISLAND.x + lx
      const wz = FAR_ISLAND.z + lz
      const s = sampleFarIsland(wx, wz)
      if (s.cove < 0.32 || s.y < 1.35 || s.y > 4.2) continue
      const [, ny] = surfaceNormal(wx, wz)
      if (ny < 0.76) continue
      if (pinePts.some((p) => (p[0] - lx) * (p[0] - lx) + (p[2] - lz) * (p[2] - lz) < 2.2))
        continue
      // Lean gently outward toward the sea.
      const seaYaw = Math.atan2(-lz, lx) + (rng() - 0.5) * 0.7
      pinePts.push([lx, s.y - 0.14, lz, 0.62 + rng() * 0.36, seaYaw])
    }

    tries = pineTarget * 14
    while (pinePts.length < pineTarget && tries-- > 0) {
      let lx: number
      let lz: number
      if (groveCenters.length > 0 && rng() < 0.75) {
        const [gx, gz] = groveCenters[Math.floor(rng() * groveCenters.length)]
        const rad = 1.2 + rng() * 5.2
        const ang = rng() * TAU
        lx = gx + Math.cos(ang) * rad
        lz = gz + Math.sin(ang) * rad
      } else {
        const ci = Math.floor(rng() * contour.length)
        const [cx, cz] = contour[ci]
        const frac = 0.22 + rng() * 0.6
        lx = (cx - FAR_ISLAND.x) * frac + (rng() - 0.5) * 3.0
        lz = (cz - FAR_ISLAND.z) * frac + (rng() - 0.5) * 3.0
      }
      const wx = FAR_ISLAND.x + lx
      const wz = FAR_ISLAND.z + lz
      const s = sampleFarIsland(wx, wz)
      if (s.y < 3.4 || s.y > 16.5) continue
      const [, ny] = surfaceNormal(wx, wz)
      if (ny < 0.7) continue
      if (pinePts.some((p) => (p[0] - lx) * (p[0] - lx) + (p[2] - lz) * (p[2] - lz) < 2.8))
        continue
      pinePts.push([lx, s.y - 0.16, lz, 0.52 + rng() * 0.34, rng() * TAU])
    }

    // Weathered bluish-grey coastal boulders clustered along rocky headlands & framing the cove
    // (strictly inside shoreline, keeping the sandy SW beach open & inviting).
    const rockAnchorCount = detail ? 22 : 14
    const rockAnchors: [number, number][] = []
    tries = rockAnchorCount * 14
    while (rockAnchors.length < rockAnchorCount && tries-- > 0) {
      const ci = Math.floor(rng() * contour.length)
      const [cx, cz] = contour[ci]
      const frac = 0.8 + rng() * 0.18
      const lx = (cx - FAR_ISLAND.x) * frac
      const lz = (cz - FAR_ISLAND.z) * frac
      const s = sampleFarIsland(FAR_ISLAND.x + lx, FAR_ISLAND.z + lz)
      if (s.cove > 0.42 || s.y < -0.1 || s.y > 7.8) continue
      rockAnchors.push([lx, lz])
    }

    tries = rockTarget * 12
    while (rockPts.length < rockTarget && tries-- > 0) {
      let lx: number
      let lz: number
      if (rockAnchors.length > 0 && rng() < 0.78) {
        const [ax, az] = rockAnchors[Math.floor(rng() * rockAnchors.length)]
        const rad = rng() * 3.8
        const ang = rng() * TAU
        lx = ax + Math.cos(ang) * rad
        lz = az + Math.sin(ang) * rad
      } else {
        const ci = Math.floor(rng() * contour.length)
        const [cx, cz] = contour[ci]
        const frac = 0.82 + rng() * 0.16
        lx = (cx - FAR_ISLAND.x) * frac
        lz = (cz - FAR_ISLAND.z) * frac
      }
      const wx = FAR_ISLAND.x + lx
      const wz = FAR_ISLAND.z + lz
      const ev = islandEval(FAR_ISLAND, wx, wz)
      if (ev.normDist > 0.992) continue
      const s = sampleFarIsland(wx, wz)
      if (s.cove > 0.42 || s.y < -0.25 || s.y > 8.5) continue
      const sc = 0.55 + rng() * 1.15
      rockPts.push([
        lx,
        s.y - sc * 0.34,
        lz,
        sc * (0.95 + rng() * 0.5),
        sc * (0.48 + rng() * 0.36),
        sc * (0.85 + rng() * 0.5),
        rng() * TAU,
      ])
    }

    const canopyGeo = buildCanopyTreeGeo()
    const treesMesh = new T.InstancedMesh(canopyGeo, propMat!, Math.max(1, canopyPts.length))
    treesMesh.count = canopyPts.length
    for (let i = 0; i < canopyPts.length; i++) {
      const [lx, y, lz, sc] = canopyPts[i]
      obj.position.set(lx, y, lz)
      obj.rotation.set((rng() - 0.5) * 0.12, rng() * TAU, (rng() - 0.5) * 0.12)
      obj.scale.set(
        sc * (0.88 + rng() * 0.28),
        sc * (0.84 + rng() * 0.26),
        sc * (0.88 + rng() * 0.28),
      )
      obj.updateMatrix()
      treesMesh.setMatrixAt(i, obj.matrix)
      const v = 0.88 + rng() * 0.24
      treesMesh.setColorAt(i, tint.setRGB(v * (0.92 + rng() * 0.16), v, v * (0.86 + rng() * 0.14)))
    }
    treesMesh.instanceMatrix.needsUpdate = true
    if (treesMesh.instanceColor) treesMesh.instanceColor.needsUpdate = true
    treesMesh.boundingSphere = new T.Sphere(new T.Vector3(0, 12, 0), ISLAND_BOUND_R)

    const pineGeo = buildCoastalPineGeo()
    const pinesMesh = new T.InstancedMesh(pineGeo, propMat!, Math.max(1, pinePts.length))
    pinesMesh.count = pinePts.length
    for (let i = 0; i < pinePts.length; i++) {
      const [lx, y, lz, sc, yaw] = pinePts[i]
      obj.position.set(lx, y, lz)
      obj.rotation.set((rng() - 0.5) * 0.14, yaw, (rng() - 0.5) * 0.14)
      obj.scale.set(sc * (0.92 + rng() * 0.2), sc * (0.92 + rng() * 0.28), sc * (0.92 + rng() * 0.2))
      obj.updateMatrix()
      pinesMesh.setMatrixAt(i, obj.matrix)
      const v = 0.9 + rng() * 0.22
      pinesMesh.setColorAt(i, tint.setRGB(v * (0.94 + rng() * 0.12), v, v * 0.9))
    }
    pinesMesh.instanceMatrix.needsUpdate = true
    if (pinesMesh.instanceColor) pinesMesh.instanceColor.needsUpdate = true
    pinesMesh.boundingSphere = new T.Sphere(new T.Vector3(0, 12, 0), ISLAND_BOUND_R)

    const rockGeo = buildBasaltRockGeo()
    const rocksMesh = new T.InstancedMesh(rockGeo, propMat!, Math.max(1, rockPts.length))
    rocksMesh.count = rockPts.length
    for (let i = 0; i < rockPts.length; i++) {
      const [lx, y, lz, sx, sy, sz, ry] = rockPts[i]
      obj.position.set(lx, y, lz)
      obj.rotation.set((rng() - 0.5) * 0.22, ry, (rng() - 0.5) * 0.22)
      obj.scale.set(sx, sy, sz)
      obj.updateMatrix()
      rocksMesh.setMatrixAt(i, obj.matrix)
      const v = 0.88 + rng() * 0.24
      rocksMesh.setColorAt(i, tint.setRGB(v * 0.96, v * 0.99, v * 1.03))
    }
    rocksMesh.instanceMatrix.needsUpdate = true
    if (rocksMesh.instanceColor) rocksMesh.instanceColor.needsUpdate = true
    rocksMesh.boundingSphere = new T.Sphere(new T.Vector3(0, 6, 0), ISLAND_BOUND_R)

    root.add(terrainMesh, depthMesh, treesMesh, pinesMesh, rocksMesh)

    const dispose = () => {
      terrainMesh.removeFromParent()
      depthMesh.removeFromParent()
      treesMesh.removeFromParent()
      pinesMesh.removeFromParent()
      rocksMesh.removeFromParent()
      terrainGeo.dispose()
      canopyGeo.dispose()
      treesMesh.dispose()
      pineGeo.dispose()
      pinesMesh.dispose()
      rockGeo.dispose()
      rocksMesh.dispose()
    }
    high = { terrainGeo, terrainMesh, depthMesh, treesMesh, pinesMesh, rocksMesh, dispose }
  }

  function disposeHigh() {
    if (!high) return
    high.dispose()
    high = null
    usingHigh = false
  }

  function disposeAll() {
    disposeHigh()
    if (low) {
      low.mesh.removeFromParent()
      low.depthMesh.removeFromParent()
      low.geo.dispose()
      low = null
    }
    terrainMat?.dispose()
    depthMat?.dispose()
    propMat?.dispose()
    terrainMat = depthMat = propMat = null
    if (mounted) {
      root.removeFromParent()
      mounted = false
    }
    root.visible = false
  }

  function update(active: boolean, cam: T.Camera, refX: number, refZ: number, vis: number) {
    if (!active) {
      if (mounted || low || high) disposeAll()
      return
    }

    // Distance from camera (controls horizon visibility) and player reference (controls LOD preload).
    const camDist = Math.hypot(cam.position.x - FAR_ISLAND.x, cam.position.z - FAR_ISLAND.z)
    const refDist = Math.hypot(refX - FAR_ISLAND.x, refZ - FAR_ISLAND.z)
    const nearDist = Math.min(camDist, refDist)

    // Max horizon fadeEnd for h=54 is ~298*vis; add above-water island radius so
    // culling only occurs once every visible vertex is guaranteed 100% invisible.
    const cullDist = 298 * vis + ISLAND_VIS_R + 4
    if (camDist > cullDist) {
      root.visible = false
      // Release high-detail geometry & props once well out of approach range.
      if (high && nearDist > 420) disposeHigh()
      return
    }

    if (!mounted) {
      scene.add(root)
      mounted = true
    }
    root.visible = true
    ensureLow()

    // Hysteresis LOD switch between distant silhouette and high-detail terrain + props.
    const highEnter = Math.min(185, 225 * vis)
    const highExit = highEnter + 28
    if (!usingHigh && nearDist < highEnter) {
      ensureHigh()
      usingHigh = true
    } else if (usingHigh && nearDist > highExit) {
      usingHigh = false
    }

    // Determine whether any part of the island is currently in the horizon fade band.
    const minFadeStart = 132 * vis
    const terrainFading = camDist + ISLAND_VIS_R > minFadeStart

    const tMat = terrainMat!
    tMat.transparent = terrainFading
    tMat.depthWrite = !terrainFading

    const showHigh = usingHigh && high !== null
    if (low) {
      low.mesh.visible = !showHigh
      low.mesh.renderOrder = terrainFading ? -1 : 0
      low.depthMesh.visible = !showHigh && terrainFading
    }
    if (high) {
      high.terrainMesh.visible = showHigh
      high.terrainMesh.renderOrder = terrainFading ? -1 : 0
      high.depthMesh.visible = showHigh && terrainFading

      // Trees & shore rocks fade out smoothly by 208*vis and cull beyond that.
      const propsVisible = showHigh && camDist - ISLAND_VIS_R < 210 * vis
      const propsFading = camDist + ISLAND_VIS_R > 120 * vis
      const pMat = propMat!
      pMat.transparent = propsFading
      pMat.depthWrite = !propsFading
      const propOrder = propsFading ? 0 : 0
      high.treesMesh.visible = propsVisible
      high.pinesMesh.visible = propsVisible
      high.rocksMesh.visible = propsVisible
      high.treesMesh.renderOrder = propOrder
      high.pinesMesh.renderOrder = propOrder
      high.rocksMesh.renderOrder = propOrder
    }
  }

  return { update, dispose: disposeAll }
}
