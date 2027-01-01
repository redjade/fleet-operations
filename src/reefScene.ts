import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { REEF_ISLANDS } from './reef'
import { limitScenery, random, smooth, WIND } from './scenery'
import { seaState, setReefWater, type Weather } from './sea'
import {
  duelIslandHeight,
  islandContour,
  islandEval,
  type IslandDef,
} from './sim'

// Procedural 3D Coral Reef Archipelago (산호초 군도) for free sailing & family mode:
// three white-sand tropical cays matching reef.ts / sim.ts contours, detailed wind-swayed
// palms, weathered coastal rocks, landmark Turtle Rock (거북바위) on the northern cay,
// live seaState-animated curling surf breakers, and red/green channel spar buoys framing
// the shallow central pass at X = 116. Lazily built and disposed outside free sailing.

const MODE = 'duel' as const
const TAU = Math.PI * 2
const lerp = T.MathUtils.lerp
const clamp = T.MathUtils.clamp
const BREEZE: Record<Weather, number> = {
  clear: 0.36,
  fog: 0.16,
  storm: 0.85,
  typhoon: 1.25,
}
const SURF_SCALE: Record<Weather, number> = {
  clear: 0.85,
  fog: 0.6,
  storm: 1.45,
  typhoon: 1.9,
}

type V3 = [number, number, number]
type Ring = { at: V3; r: number; hex: number; flex: V3 }

type AtmosUniforms = {
  sailEye: T.IUniform<T.Vector3>
  dusk: T.IUniform<number>
  weatherFog: T.IUniform<number>
  weatherStorm: T.IUniform<number>
  weatherTyphoon: T.IUniform<number>
  flash: T.IUniform<number>
}

export type ReefFrame = {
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

// Subtle natural dune micro-relief that vanishes smoothly at the shoreline (normDist = 1).
function duneRelief(x: number, z: number): number {
  return (
    0.14 * Math.sin(x * 0.21 + z * 0.17) * Math.cos(x * 0.13 - z * 0.23) +
    0.07 * Math.sin(x * 0.43 - z * 0.37)
  )
}

function caySurfaceY(isl: IslandDef, x: number, z: number): number {
  const ev = islandEval(isl, x, z)
  if (ev.normDist >= 1) {
    const drop = Math.min(1, (ev.normDist - 1) / 0.38)
    return -3.4 * Math.pow(drop, 1.35)
  }
  return duelIslandHeight(isl, x, z) + duneRelief(x, z) * smooth(1 - ev.normDist)
}

// Shared atmospheric noise & haze snippet matching islands.ts so the cays integrate seamlessly.
const ATMOS_NOISE = `
uniform vec3 sailEye;
float h21(vec2 a){
  vec3 p=fract(a.xyx*vec3(.103,.098,.111));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float n2(vec2 a){
  vec2 p=floor(a),q=fract(a);q=q*q*(3.-2.*q);
  return mix(mix(h21(p),h21(p+vec2(1.,0.)),q.x),mix(h21(p+vec2(0.,1.)),h21(p+1.),q.x),q.y);
}
vec3 applyAtmos(vec3 base,vec3 world,float dusk,float weatherFog,float weatherStorm,float weatherTyphoon,float flash){
  float offing = distance(sailEye.xy,world.xz) / sailEye.z;
  float fade = smoothstep(.72, 1., offing);
  if (fade > 0. && fade >= fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;
  base*=mix(vec3(1.),vec3(1.,.68,.54),dusk);
  base*=mix(1.,.58,weatherStorm);
  base*=mix(1.,.68,weatherTyphoon);
  base+=vec3(.55,.65,.82)*flash*.45;
  float range=length(cameraPosition-world);
  float density=.00225+weatherFog*.0029+weatherStorm*.0017+weatherTyphoon*.0008;
  float haze=1.-exp(-pow(range*density,2.)*.70);
  haze+=.09*exp(-max(0.,world.y)*.08);
  haze*=1.-smoothstep(175.,490.,cameraPosition.y)*.8;
  vec3 mist=mix(vec3(.70,.826,.895),vec3(.81,.53,.48),dusk);
  mist=mix(mist,vec3(.78,.83,.85),weatherFog*.65);
  mist=mix(mist,vec3(.31,.38,.45),weatherStorm*.78);
  mist=mix(mist,vec3(.19,.25,.31),weatherTyphoon*.7);
  mist+=vec3(.45,.52,.64)*flash*.5;
  return mix(base,mist,clamp(max(haze,smoothstep(.43,1.,offing)),.0,.99));
}
`

// ---------------------------------------------------------------------------
// 1. Three Tropical White-Sand Cays (authoritative islandContour + duelIslandHeight)
// ---------------------------------------------------------------------------
function buildCays(atmos: AtmosUniforms) {
  const SEG = 56
  const RINGS = [
    0.09, 0.2, 0.33, 0.46, 0.59, 0.71, 0.82, 0.91, 0.97, 1.0, 1.06, 1.15, 1.26, 1.38,
  ]
  const parts: T.BufferGeometry[] = []

  for (const isl of REEF_ISLANDS) {
    const contour = islandContour(isl, SEG)
    const pos: number[] = [isl.x, caySurfaceY(isl, isl.x, isl.z), isl.z]
    for (const r of RINGS) {
      for (let i = 0; i < SEG; i++) {
        const [cx, cz] = contour[i]
        const wx = isl.x + (cx - isl.x) * r
        const wz = isl.z + (cz - isl.z) * r
        pos.push(wx, caySurfaceY(isl, wx, wz), wz)
      }
    }
    const idx: number[] = []
    // Center fan (contour winds CW from +Y, so (0, next, cur) faces +Y).
    for (let i = 0; i < SEG; i++) {
      const a = 1 + i
      const b = 1 + ((i + 1) % SEG)
      idx.push(0, b, a)
    }
    for (let ri = 0; ri < RINGS.length - 1; ri++) {
      const rowA = 1 + ri * SEG
      const rowB = rowA + SEG
      for (let i = 0; i < SEG; i++) {
        const ni = (i + 1) % SEG
        const in0 = rowA + i
        const in1 = rowA + ni
        const out0 = rowB + i
        const out1 = rowB + ni
        idx.push(in0, in1, out0, in1, out1, out0)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const nonIdx = g.toNonIndexed()
    g.dispose()
    parts.push(nonIdx)
  }

  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()

  const mat = new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
varying vec3 world,nrm;
void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  nrm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: `
uniform float dusk,weatherFog,weatherStorm,weatherTyphoon,flash;
varying vec3 world,nrm;
${ATMOS_NOISE}
void main(){
  vec3 n=normalize(nrm);
  float y=world.y;
  vec2 p=world.xz;
  float macro=n2(p*.12)*.5+n2(p*.38)*.32+n2(p*1.15)*.18;
  float grain=n2(p*2.6+vec2(y*2.4,macro*1.7));
  float ripple=n2(vec2(p.x*.9+p.y*.5,p.y*1.9-p.x*.6));
  float slope=1.-n.y;

  // Wet tidal sand -> sun-bleached white tropical coral sand -> dune scrub & coastal limestone.
  vec3 wetSand=vec3(.74,.67,.54)*(.86+.18*grain);
  vec3 whiteSand=vec3(.95,.92,.83)*(.91+.12*grain+.05*(ripple-.5));
  float dry=smoothstep(.15,1.05,y+(macro-.5)*.35);
  vec3 base=mix(wetSand,whiteSand,dry);

  // Subtle coastal vegetation on higher gentle dunes (keeps beach perimeter dazzling white).
  float vegMask=smoothstep(2.1,4.6,y+(macro-.45)*2.1)*(1.-smoothstep(.18,.44,slope));
  vec3 scrub=mix(vec3(.21,.42,.20),vec3(.45,.56,.26),smoothstep(.25,.78,macro));
  base=mix(base,scrub,vegMask*.82);

  // Pale weathered coastal coral-limestone on steep outcrops and northern rocky crest.
  float northDist=length(p-vec2(116.,-154.));
  float crownRock=smoothstep(11.,4.,northDist)*smoothstep(3.4,6.4,y);
  float rockMask=clamp(smoothstep(.21,.48,slope+.24*(macro-.5))+crownRock*.72,0.,1.);
  vec3 limestone=mix(vec3(.42,.41,.38),vec3(.72,.69,.62),.45*grain+.35*macro);
  base=mix(base,limestone,rockMask);

  // Warm sunlight + gentle sky bounce + subtle wet-sand glint near waterline.
  vec3 sunDir=normalize(vec3(.82,mix(.69,.31,dusk),-.56));
  float sunL=max(0.,dot(n,sunDir));
  float skyBounce=.5+.5*n.y;
  base*=.62+.58*sunL+.16*skyBounce+.08*(grain-.5);
  vec3 viewDir=normalize(cameraPosition-world);
  float wetSpec=pow(max(0.,dot(reflect(-viewDir,n),sunDir)),32.)*(1.-dry)*smoothstep(-.3,.25,y);
  base+=vec3(.32,.30,.24)*wetSpec*(1.-weatherStorm*.85);

  gl_FragColor=vec4(applyAtmos(base,world,dusk,weatherFog,weatherStorm,weatherTyphoon,flash),1.);
}`,
  })

  return new T.Mesh(merged, mat)
}

// ---------------------------------------------------------------------------
// 2. Landmark Turtle Rock (거북바위) on Northern Cay (116, -154)
// ---------------------------------------------------------------------------
function buildTurtleRock(atmos: AtmosUniforms) {
  const north = REEF_ISLANDS[2]
  const groundY = caySurfaceY(north, north.x, north.z)
  const baseY = groundY - 0.55
  // Oriented ESE (~32° south of east): sunlit 3/4 profile facing harbor approach & pass.
  const yaw = -0.57
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const localGround = (lx: number, lz: number) => {
    const wx = north.x + lx * cy + lz * sy
    const wz = north.z - lx * sy + lz * cy
    return caySurfaceY(north, wx, wz) - baseY
  }

  const parts: T.BufferGeometry[] = []
  const euler = new T.Euler()
  const mat4 = new T.Matrix4()
  const baseCol = new T.Color()
  const topCol = new T.Color()
  const mixCol = new T.Color()

  // Sculpts a natural stratified weathered coastal rock volume with baked geological AO.
  function sculpt(
    detail: number,
    scale: V3,
    pos: V3,
    rot: V3,
    baseHex: number,
    topHex: number,
    aoMin: number,
    seed: number,
    flatBottom = 0,
  ) {
    const raw = new T.IcosahedronGeometry(1, detail)
    const g = raw.index ? raw.toNonIndexed() : raw
    if (raw !== g) raw.dispose()
    g.deleteAttribute('uv')
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i)
      let y = p.getY(i)
      let z = p.getZ(i)
      // Deterministic stratified coastal rock displacement (natural ridges & fractures).
      const f1 =
        Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed * 0.7) * 0.085 +
        Math.sin(y * 5.2 + x * 2.3 + seed * 1.3) * 0.055
      const f2 = Math.cos(x * 6.4 - y * 4.8 + z * 5.7 + seed * 2.1) * 0.032
      const strata = Math.sin(y * 8.5 + x * 1.6 + seed) * 0.028
      const d = 1 + f1 + f2 + strata
      x *= scale[0] * d
      y *= scale[1] * d
      z *= scale[2] * d
      if (flatBottom > 0 && y < 0) y *= 1 - flatBottom
      p.setXYZ(i, x, y, z)
    }
    euler.set(rot[0], rot[1], rot[2], 'YXZ')
    mat4.makeRotationFromEuler(euler).setPosition(pos[0], pos[1], pos[2])
    g.applyMatrix4(mat4)
    g.computeVertexNormals()

    const nrm = g.attributes.normal
    const col = new Float32Array(p.count * 3)
    baseCol.setHex(baseHex)
    topCol.setHex(topHex)
    for (let i = 0; i < p.count; i++) {
      const ny = nrm.getY(i)
      const vy = p.getY(i)
      const vx = p.getX(i)
      const vz = p.getZ(i)
      const band = 0.5 + 0.5 * Math.sin(vy * 2.4 + vx * 0.5 - vz * 0.4 + seed)
      const topMix = clamp(ny * 0.65 + 0.25 + (band - 0.5) * 0.22, 0, 1)
      mixCol.copy(baseCol).lerp(topCol, topMix)
      const shade = lerp(aoMin, 1.0, clamp(ny * 0.55 + 0.52, 0, 1))
      col[i * 3] = mixCol.r * shade
      col[i * 3 + 1] = mixCol.g * shade
      col[i * 3 + 2] = mixCol.b * shade
    }
    g.setAttribute('tone', new T.BufferAttribute(col, 3))
    parts.push(g)
  }

  const darkStone = 0x514e48
  const midStone = 0x726d62
  const warmStone = 0x8b8373
  const paleCrest = 0x9b9582
  const mossTop = 0x6e7858

  // 1. Broad rocky pedestal sunk deep into the northern cay crown (zero floating).
  sculpt(2, [6.4, 3.8, 5.4], [-0.2, -2.0, 0], [0, 0.06, 0], darkStone, midStone, 0.62, 1.1)
  sculpt(1, [4.6, 3.0, 4.2], [1.8, -2.3, 0.4], [0, -0.2, 0.05], darkStone, midStone, 0.6, 2.4)

  // 2. Iconic domed turtle carapace shell (readable silhouette from 240+ units away).
  sculpt(2, [5.7, 4.1, 4.7], [-0.4, 2.25, 0], [0, 0, -0.04], midStone, paleCrest, 0.68, 3.7, 0.42)

  // Stratified dorsal vertebral scute bosses along the shell crown.
  const dorsal: [number, number, number, number, number][] = [
    [-3.5, 4.45, 1.45, 0.92, 1.45],
    [-1.5, 5.45, 1.72, 1.08, 1.65],
    [0.6, 5.55, 1.75, 1.06, 1.62],
    [2.5, 4.7, 1.48, 0.9, 1.42],
  ]
  dorsal.forEach(([x, y, sx, sy, sz], i) =>
    sculpt(1, [sx, sy, sz], [x, y, 0], [0, i * 0.25, -0.06], midStone, mossTop, 0.74, 10 + i * 2.3),
  )

  // Costal boulder ribs stepping down both flanks of the shell.
  for (const s of [-1, 1]) {
    const ribs: [number, number, number, number][] = [
      [-2.6, 3.25, 2.85, 0.35],
      [-0.4, 3.65, 3.3, 0.1],
      [1.8, 3.3, 2.95, -0.25],
    ]
    ribs.forEach(([x, y, z, ry], i) =>
      sculpt(
        1,
        [1.55, 0.95, 1.35],
        [x, y, s * z],
        [0, s * ry, -s * 0.46],
        darkStone,
        warmStone,
        0.7,
        20 + i * 3.1 + s,
      ),
    )
  }

  // Flared overhanging marginal shell rim casting natural shadow around the base.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.15
    const rx = Math.cos(a) * 5.25 - 0.35
    const rz = Math.sin(a) * 4.35
    // Leave a sculpted front notch so the neck & head emerge cleanly from under the rim.
    if (Math.cos(a) > 0.82) continue
    sculpt(
      1,
      [1.55, 0.85, 1.35],
      [rx, 0.95 + Math.cos(a) * 0.25, rz],
      [0, -a, 0.08],
      darkStone,
      warmStone,
      0.58,
      33 + i * 1.9,
    )
  }

  // 3. Proud arched rocky neck & sculpted turtle head (clear undercut against the sky!).
  sculpt(2, [1.85, 1.2, 1.35], [4.35, 1.65, 0], [0, 0, 0.44], darkStone, midStone, 0.62, 51.2)
  sculpt(2, [1.8, 1.15, 1.28], [5.85, 2.55, 0], [0, 0, 0.56], midStone, warmStone, 0.68, 54.8)
  sculpt(2, [1.55, 1.05, 1.18], [7.05, 3.45, 0], [0, 0, 0.38], midStone, warmStone, 0.72, 57.3)
  // Cranium, upper brow ridge & proud gazing snout.
  sculpt(2, [2.3, 1.5, 1.62], [8.35, 4.25, 0], [0, 0, 0.12], midStone, paleCrest, 0.74, 61.7)
  sculpt(1, [1.32, 0.98, 1.14], [10.05, 4.02, 0], [0, 0, -0.22], midStone, warmStone, 0.72, 65.4)
  // Defined lower jaw rock creating a crisp chin shadow line.
  sculpt(1, [1.65, 0.62, 1.18], [8.65, 3.22, 0], [0, 0, -0.06], darkStone, midStone, 0.52, 68.1)
  // Subtle recessed dark-stone eye-socket shadows + weathered brow ledges.
  for (const s of [-1, 1]) {
    sculpt(1, [0.46, 0.34, 0.28], [8.75, 4.42, s * 1.24], [0, s * 0.2, 0], 0x2f2e2b, 0x3f3d38, 0.45, 72 + s)
    sculpt(1, [0.72, 0.24, 0.42], [8.7, 4.86, s * 1.12], [0, s * 0.15, 0.08], midStone, paleCrest, 0.78, 75 + s)
  }

  // 4. Sweeping natural rock fore-flippers & hind-flippers seated to exact cay terrain height.
  for (const s of [-1, 1]) {
    const shY = Math.max(localGround(2.75, s * 3.85) + 0.75, -0.35)
    const midY = localGround(3.55, s * 5.85) + 0.55
    const tipY = localGround(2.45, s * 7.65) + 0.25
    // Broad shoulder & sweeping wing-like fore-flipper draping naturally down the cay flank.
    sculpt(2, [2.35, 1.55, 2.05], [2.75, shY, s * 3.85], [-s * 0.18, s * 0.32, -0.1], darkStone, warmStone, 0.64, 80 + s)
    sculpt(2, [2.75, 1.25, 2.25], [3.55, midY, s * 5.85], [-s * 0.36, s * 0.56, -0.16], midStone, paleCrest, 0.66, 84 + s)
    sculpt(1, [2.25, 0.95, 1.65], [2.45, tipY, s * 7.65], [-s * 0.42, s * 0.86, -0.18], midStone, warmStone, 0.68, 88 + s)
    // Deep rocky slope footing under each fore-flipper so zero gap can ever appear.
    sculpt(1, [2.5, 2.2, 2.55], [3.05, midY - 1.35, s * 5.65], [0, s * 0.5, 0], darkStone, midStone, 0.55, 92 + s)

    // Sturdy rear flipper + slope anchor.
    const rearY = localGround(-4.65, s * 3.75) + 0.45
    sculpt(2, [2.35, 1.3, 1.75], [-4.65, rearY, s * 3.75], [-s * 0.32, -s * 0.48, 0.18], darkStone, warmStone, 0.62, 96 + s)
    sculpt(1, [1.95, 1.9, 1.95], [-4.75, rearY - 1.15, s * 3.85], [0, -s * 0.4, 0], darkStone, midStone, 0.54, 100 + s)
  }

  // 5. Short rocky tail outcrop resting solidly on the rear ridge.
  const tailY = localGround(-6.35, 0) + 0.45
  sculpt(1, [2.1, 1.15, 1.22], [-6.35, tailY, 0], [0, 0, -0.34], darkStone, midStone, 0.6, 109.5)

  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()

  const mat = new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
attribute vec3 tone;
varying vec3 world,nrm,vCol;
void main(){
  vCol=tone;
  world=(modelMatrix*vec4(position,1.)).xyz;
  nrm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: `
uniform float dusk,weatherFog,weatherStorm,weatherTyphoon,flash;
varying vec3 world,nrm,vCol;
${ATMOS_NOISE}
void main(){
  vec3 n=normalize(nrm);
  vec2 p=world.xz+world.y*.32;
  float macro=n2(p*.26)*.55+n2(p*.95)*.30+n2(p*2.8)*.15;
  float strata=n2(vec2(p.x*.35-p.y*.25,world.y*2.9+macro));
  vec3 base=vCol*(.84+.28*strata+.10*(macro-.5));
  // Subtle sunlit coastal lichen/moss accent on upper rock faces.
  float moss=smoothstep(.64,.92,n.y)*smoothstep(.42,.74,macro)*smoothstep(8.5,13.5,world.y);
  base=mix(base,vec3(.36,.44,.25),moss*.45);
  vec3 sunDir=normalize(vec3(.82,mix(.69,.31,dusk),-.56));
  float sunL=max(0.,dot(n,sunDir));
  float rimL=max(0.,dot(n,normalize(vec3(-.7,.35,.55))))*.22;
  base*=.58+.66*sunL+rimL+.14*(.5+.5*n.y);
  gl_FragColor=vec4(applyAtmos(base,world,dusk,weatherFog,weatherStorm,weatherTyphoon,flash),1.);
}`,
  })

  const mesh = new T.Mesh(merged, mat)
  mesh.position.set(north.x, baseY, north.z)
  mesh.rotation.y = yaw
  return mesh
}

// ---------------------------------------------------------------------------
// 3. Detailed Wind-Animated Tropical Palms (3 InstancedMesh variants)
// ---------------------------------------------------------------------------
function palmMesher() {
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
    const order = b.cross(c).dot(a.set(...n[0])) < 0 ? [0, 2, 1] : [0, 1, 2]
    color.setHex(hex)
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
  const tube = (rings: Ring[], sides: number) => {
    const around = (k: number): V3 => [
      Math.cos((k / sides) * TAU),
      0,
      Math.sin((k / sides) * TAU),
    ]
    const pt = ({ at, r }: Ring, n: V3): V3 => [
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
          [pt(lo, m), pt(lo, n), pt(hi, n), pt(hi, m)],
          [m, n, n, m],
          [lo.flex, lo.flex, hi.flex, hi.flex],
          hi.hex,
        )
      }
  }
  const build = () => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.setAttribute('flex', new T.Float32BufferAttribute(flex, 3))
    return g
  }
  return { tri, quad, tube, build }
}

function buildPalmGeometry(height: number, bow: number, seed: number) {
  const m = palmMesher()
  const rng = random(seed)
  const trunk = (u: number): V3 => [
    bow * (1 - Math.pow(1 - Math.max(0, u), 1.85)),
    height * u,
    0,
  ]
  const rings: Ring[] = []
  for (let i = 0; i <= 15; i++) {
    const u = lerp(-0.22, 1, i / 15)
    const up = Math.max(0, u)
    rings.push({
      at: trunk(u),
      r:
        0.165 -
        0.068 * up +
        0.13 * Math.pow(1 - Math.min(1, up * 5), 2) +
        (i % 2) * 0.012,
      hex: i % 2 ? 0x98846c : 0x7b6852,
      flex: [up * up, 0, 0],
    })
  }
  m.tube(rings, 7)

  const top = trunk(1)
  const FRONDS = 16
  const STEPS = 8
  const at = new T.Vector3()
  const dir = new T.Vector3()
  for (let i = 0; i < FRONDS; i++) {
    const age = i / (FRONDS - 1)
    const dry = i >= FRONDS - 2
    const yaw = i * 2.399 + rng() * 0.38
    const phase = i * 1.65
    const length = height * 0.12 + 1.8 + rng() * 0.55 - (dry ? 0.65 : 0)
    const rise = dry ? -0.7 : lerp(1.18, -0.08, age) + rng() * 0.14
    const curl = dry ? 0.72 : 1.32 + rng() * 0.45
    const leaf = dry
      ? 0xb0935d
      : [0x8eab44, 0x5d943c, 0x457f38, 0x588a41][i % 4]
    const side: V3 = [-Math.sin(yaw), 0, Math.cos(yaw)]
    at.set(...top)
    const n: V3 = [Math.cos(yaw) * 0.3, 0.95, Math.sin(yaw) * 0.3]
    for (let j = 0; j < STEPS * 2; j++) {
      const s = j / (STEPS * 2)
      const next = (j + 1) / (STEPS * 2)
      const el = rise - curl * s
      dir.set(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el))
      const from = at.clone()
      at.addScaledVector(dir, length / (STEPS * 2))
      const e0: V3 = [1, s * s * 0.85, phase]
      const e1: V3 = [1, next * next * 0.85, phase]
      const w = 0.034 * (1 - s) + 0.008
      const edge = (p: T.Vector3, k: number): V3 => [
        p.x + side[0] * k,
        p.y + 0.01,
        p.z + side[2] * k,
      ]
      m.quad(
        [edge(from, -w), edge(from, w), edge(at, w), edge(at, -w)],
        [n, n, n, n],
        [e0, e0, e1, e1],
        dry ? 0x8e724a : 0x9ba058,
      )
      if (j < 2) continue
      const reach = length * 0.31 * Math.pow(Math.sin(Math.PI * (0.1 + 0.84 * s)), 0.7)
      for (const k of [-1, 1]) {
        const out = reach * (0.88 + rng() * 0.24)
        const drop = out * (0.22 + 0.3 * s + rng() * 0.12)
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
  for (let i = 0; i < 4; i++) {
    const a = i * 1.55 + 0.3
    const x = top[0] + Math.cos(a) * 0.2
    const y = top[1] - 0.16 - (i % 2) * 0.1
    const z = Math.sin(a) * 0.2
    m.tube(
      [-1, -0.5, 0.2, 0.8, 1].map((h) => ({
        at: [x, y + h * 0.14, z] as V3,
        r: 0.12 * Math.sqrt(1 - h * h),
        hex: i % 2 ? 0x7e6b36 : 0x6c823a,
        flex: [1, 0, 0] as V3,
      })),
      6,
    )
  }
  return m.build()
}

function buildPalms() {
  const wind = { value: new T.Vector2() }
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    emissive: 0x10170a,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind
    shader.vertexShader =
      'attribute vec3 flex;uniform vec2 wind;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 vec2 root=instanceMatrix[3].xz,blow=vec2(${WIND.x},${WIND.z});
 float own=dot(root,vec2(.71,.43));
 float push=wind.y*(.6+.28*sin(wind.x*.7-dot(root,blow)*.11)+.12*sin(wind.x*1.9+own));
 mvPosition.xz+=blow*push*(flex.x*.8+flex.y*.9);
 mvPosition.xz+=vec2(-blow.y,blow.x)*wind.y*(flex.x*.09*sin(wind.x*1.1+own)+flex.y*.2*sin(wind.x*2.3+flex.z+own));
 mvPosition.y+=flex.y*wind.y*.3*sin(wind.x*3.1+flex.z+own)-flex.x*push*push*.1;
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`,
      )
  }
  mat.customProgramCacheKey = () => 'reef-palm'

  const rng = random(6317)
  const placed: { x: number; y: number; z: number; out: number; scale: number }[] = []

  const tryPlant = (isl: IslandDef, x: number, z: number, north: boolean) => {
    const ev = islandEval(isl, x, z)
    if (ev.normDist > 0.86) return false
    const y = caySurfaceY(isl, x, z)
    if (y < 0.75) return false
    if (north) {
      // Keep the Turtle Rock landmark & its southern approach view completely unobstructed.
      const dx = x - isl.x
      const dz = z - isl.z
      if (Math.hypot(dx, dz) < 7.8) return false
      if (dz > 1.5 && Math.abs(dx) < 8.5) return false
      if (y > 4.6) return false
    }
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 2.25)) return false
    placed.push({
      x,
      y: y - 0.1,
      z,
      out: Math.atan2(z - isl.z, x - isl.x),
      scale: (north ? 0.76 : 0.84) + rng() * 0.34,
    })
    return true
  }

  // South-West Cay (15 palms), South-East Cay (17 palms), North Cay flanks (9 palms).
  const counts = [15, 17, 9]
  REEF_ISLANDS.forEach((isl, idx) => {
    const north = idx === 2
    const contour = islandContour(isl, 48)
    let left = counts[idx]
    for (let tries = left * 14; left > 0 && tries > 0; tries--) {
      const ci = Math.floor(rng() * contour.length)
      const [cx, cz] = contour[ci]
      // Cluster toward beach ridges on south cays and rear/side flanks on north cay.
      const frac = north ? 0.64 + rng() * 0.22 : 0.18 + Math.pow(rng(), 0.7) * 0.66
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      if (tryPlant(isl, wx, wz, north)) left--
    }
  })

  const obj = new T.Object3D()
  const tint = new T.Color()
  const geos = [
    buildPalmGeometry(6.1, 2.0, 41),
    buildPalmGeometry(4.9, 1.35, 83),
    buildPalmGeometry(3.8, 0.85, 127),
  ]
  const meshes = geos.map((g, kind) => {
    const mine = placed.filter((_, i) => i % geos.length === kind)
    const mesh = new T.InstancedMesh(g, mat, Math.max(1, mine.length))
    mesh.count = mine.length
    mine.forEach(({ x, y, z, out, scale }, i) => {
      obj.position.set(x, y, z)
      obj.rotation.set(0, -out + (rng() - 0.5) * 1.4, 0)
      obj.scale.setScalar(scale)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      const v = 0.87 + rng() * 0.22
      mesh.setColorAt(i, tint.setRGB(v * (0.95 + rng() * 0.1), v, v * 0.93))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    return mesh
  })
  return { meshes, mat, wind: wind.value }
}

// ---------------------------------------------------------------------------
// 4. Scattered Coastal Coral Boulders & Limestone Outcrops (1 InstancedMesh)
// ---------------------------------------------------------------------------
function buildRocks() {
  const raw = new T.IcosahedronGeometry(1, 1)
  const g = raw.index ? raw.toNonIndexed() : raw
  if (raw !== g) raw.dispose()
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d =
      1 +
      0.16 * Math.sin(x * 3.7 + z * 2.9) +
      0.11 * Math.cos(y * 4.3 - x * 2.1)
    p.setXYZ(i, x * d, y * (y < 0 ? 0.65 : 0.78) * d, z * d)
  }
  g.computeVertexNormals()

  const rng = random(9157)
  const items: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rx: number; rz: number; hex: number }[] = []
  const palette = [0x8c8678, 0x767267, 0x9c9381, 0x625f58, 0x80796a]

  REEF_ISLANDS.forEach((isl, idx) => {
    const contour = islandContour(isl, 40)
    const count = idx === 2 ? 22 : 18
    for (let k = 0; k < count; k++) {
      const ci = Math.floor(rng() * contour.length)
      const [cx, cz] = contour[ci]
      // Concentrate along rocky points, tidal edges & lower slopes (never blocking pass).
      const frac = idx === 2 && k < 8 ? 0.56 + rng() * 0.24 : 0.74 + rng() * 0.30
      const wx = isl.x + (cx - isl.x) * frac
      const wz = isl.z + (cz - isl.z) * frac
      const wy = caySurfaceY(isl, wx, wz)
      const s = 0.55 + rng() * (frac > 0.92 ? 1.15 : 1.55)
      const sy = s * (0.45 + rng() * 0.42)
      items.push({
        x: wx,
        y: wy - sy * 0.28,
        z: wz,
        sx: s * (0.85 + rng() * 0.5),
        sy,
        sz: s * (0.85 + rng() * 0.5),
        ry: rng() * TAU,
        rx: (rng() - 0.5) * 0.25,
        rz: (rng() - 0.5) * 0.25,
        hex: palette[Math.floor(rng() * palette.length)],
      })
    }
  })

  const mat = new T.MeshLambertMaterial({ color: 0xffffff })
  const mesh = new T.InstancedMesh(g, mat, items.length)
  const obj = new T.Object3D()
  const col = new T.Color()
  items.forEach((it, i) => {
    obj.position.set(it.x, it.y, it.z)
    obj.rotation.set(it.rx, it.ry, it.rz)
    obj.scale.set(it.sx, it.sy, it.sz)
    obj.updateMatrix()
    mesh.setMatrixAt(i, obj.matrix)
    col.setHex(it.hex).multiplyScalar(0.88 + rng() * 0.22)
    mesh.setColorAt(i, col)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return { mesh, mat }
}

// ---------------------------------------------------------------------------
// 5. White Curling Surf Breaking on Cay Edges (1 InstancedMesh, seaState-animated)
// ---------------------------------------------------------------------------
type Breaker = {
  sx: number
  sz: number
  ox: number
  oz: number
  yaw: number
  len: number
  period: number
  offset: number
  exposed: number
}

function buildSurfGeometry() {
  const U = 12
  const V = 6
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= V; j++) {
    const v = j / V
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1
      const env = Math.cos(u * Math.PI * 0.5)
      // Sculpted rolling wave crest that curls forward (+Z = shoreward) and tapers at tips.
      const x = u * 3.8
      const bow = (1 - u * u) * 0.45
      let y: number
      let z: number
      if (v < 0.68) {
        const s = v / 0.68
        z = lerp(-1.35, 0.28, s) + bow
        y = lerp(-0.14, 0.46, Math.sin(s * Math.PI * 0.5)) * env
      } else {
        const s = (v - 0.68) / 0.32
        z = 0.28 + Math.sin(s * Math.PI * 0.62) * 0.58 + bow
        y = (0.46 - (1 - Math.cos(s * Math.PI * 0.55)) * 0.24) * env
      }
      pos.push(x, y, z)
      uv.push(u, v)
    }
  }
  const stride = U + 1
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < U; i++) {
      const a = j * stride + i
      const b = a + 1
      const c = a + stride
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

function buildSurf(atmos: AtmosUniforms) {
  const rng = random(4813)
  const breakers: Breaker[] = []

  for (const isl of REEF_ISLANDS) {
    const N = 12
    const contour = islandContour(isl, N)
    for (let i = 0; i < N; i++) {
      const prev = contour[(i + N - 1) % N]
      const cur = contour[i]
      const next = contour[(i + 1) % N]
      const tx = next[0] - prev[0]
      const tz = next[1] - prev[1]
      const tLen = Math.max(0.01, Math.hypot(tx, tz))
      // Outward normal away from cay center.
      let ox = cur[0] - isl.x
      let oz = cur[1] - isl.z
      const oLen = Math.max(0.01, Math.hypot(ox, oz))
      ox /= oLen
      oz /= oLen
      // Local +Z points INWARD toward shore (-ox, -oz), so yaw aligns +Z with (-ox, -oz).
      const yaw = Math.atan2(-ox, -oz)
      // Stronger surf on windward/open-sea faces (south & east).
      const exposed = 0.72 + 0.36 * clamp(-ox * WIND.x - oz * WIND.z + 0.35, 0, 1)
      breakers.push({
        sx: cur[0],
        sz: cur[1],
        ox,
        oz,
        yaw,
        len: clamp((tLen * 0.52) / 6.8, 0.72, 1.25),
        period: 3.8 + rng() * 1.9,
        offset: (i / N) * 0.65 + rng() * 0.35,
        exposed,
      })
    }
  }

  const geo = buildSurfGeometry()
  const surfStateAttr = new T.InstancedBufferAttribute(
    new Float32Array(breakers.length * 4),
    4,
  )
  surfStateAttr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('surfInfo', surfStateAttr)

  const timeU = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { ...atmos, t: timeU },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
attribute vec4 surfInfo;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
void main(){
  vUv=uv;
  vInfo=surfInfo;
  vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);
  world=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`,
    fragmentShader: `
uniform float t,dusk,weatherFog,weatherStorm,weatherTyphoon,flash;
varying vec2 vUv;
varying vec3 world;
varying vec4 vInfo;
${ATMOS_NOISE}
void main(){
  float alpha=vInfo.x;
  if(alpha<.01)discard;
  float lip=vInfo.y;
  float seed=vInfo.z;
  float u=vUv.x,v=vUv.y;
  // Soft organic crescent edges — zero rectangular patch boundaries.
  float edgeU=smoothstep(1.,.32,abs(u));
  float edgeV=smoothstep(0.,.22,v)*smoothstep(1.,.74,v);
  vec2 p=world.xz*.55+vec2(seed*3.7,-t*.35);
  float lace=n2(p*1.6)*.55+n2(p*3.8+t*.22)*.45;
  float crestLine=exp(-pow((v-.72)*4.2,2.))*lip;
  float foamBody=smoothstep(.26,.74,lace+.38*crestLine+.18*v)*edgeU*edgeV;
  float a=clamp((foamBody*.78+crestLine*edgeU*.65)*alpha,0.,.92);
  if(a<.015)discard;

  // Translucent aquamarine wave-face curling into luminous white breaking spray.
  vec3 aquaFace=vec3(.42,.85,.84);
  vec3 whiteFoam=mix(vec3(.96,.99,1.),vec3(1.,.82,.68),dusk*.72);
  vec3 col=mix(aquaFace,whiteFoam,clamp(.42+crestLine*.85+lace*.35,0.,1.));
  col=applyAtmos(col,world,dusk,weatherFog,weatherStorm,weatherTyphoon,flash);
  gl_FragColor=vec4(col,a);
}`,
  })

  const mesh = new T.InstancedMesh(geo, mat, breakers.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return { mesh, mat, breakers, state: surfStateAttr, timeU }
}

// ---------------------------------------------------------------------------
// 6. Red & Green Navigation Spar Buoys Framing the Central Pass (X = 116)
// ---------------------------------------------------------------------------
type BuoySpec = {
  x: number
  z: number
  red: boolean
  phase: number
}

const BUOYS: readonly BuoySpec[] = [
  // Southern entrance gate (z = -54): Green on port/west, Red on starboard/east.
  { x: 106.5, z: -54, red: false, phase: 0.2 },
  { x: 125.5, z: -54, red: true, phase: 1.8 },
  // Northern exit gate (z = -82): leading straight toward Turtle Rock (116, -154).
  { x: 106.5, z: -82, red: false, phase: 3.1 },
  { x: 125.5, z: -82, red: true, phase: 4.6 },
]

function buildSparBuoyGeometry(red: boolean) {
  const parts: T.BufferGeometry[] = []
  const m = new T.Matrix4()
  const add = (
    g: T.BufferGeometry,
    hex: number,
    y: number,
    x = 0,
    z = 0,
    rx = 0,
  ) => {
    const geo = g.index ? g.toNonIndexed() : g
    if (geo !== g) g.dispose()
    geo.deleteAttribute('uv')
    m.makeRotationX(rx).setPosition(x, y, z)
    geo.applyMatrix4(m)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const c = new T.Color(hex)
    const col = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < col.length; i += 3) c.toArray(col, i)
    geo.setAttribute('color', new T.BufferAttribute(col, 3))
    parts.push(geo)
  }

  const paint = red ? 0xc9382b : 0x1e8e5a
  const darkPaint = red ? 0x8a241b : 0x14633e
  const white = 0xf2efe6
  const iron = 0x2f3940
  const wetBase = 0x2e413b
  const lens = red ? 0xff705a : 0x62f2a2

  // Deep ballast tube beneath waterline so steep waves never expose a cut bottom.
  add(new T.CylinderGeometry(0.42, 0.34, 1.5, 12), wetBase, -0.75)
  // Main float collar & dark fender bumper.
  add(new T.CylinderGeometry(0.58, 0.54, 0.85, 14), paint, 0.35)
  add(new T.TorusGeometry(0.58, 0.065, 6, 16), iron, 0.42, 0, 0, Math.PI / 2)
  add(new T.CylinderGeometry(0.46, 0.58, 0.3, 14), darkPaint, 0.92)
  // Tall tapered navigation spar mast with crisp reflective white band.
  add(new T.CylinderGeometry(0.24, 0.34, 1.15, 12), paint, 1.62)
  add(new T.CylinderGeometry(0.20, 0.24, 0.72, 12), white, 2.55)
  add(new T.CylinderGeometry(0.15, 0.20, 1.05, 12), paint, 3.43)
  // Lantern gallery ring & 4 miniature guard struts.
  add(new T.CylinderGeometry(0.32, 0.22, 0.14, 12), iron, 4.0)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU
    add(
      new T.CylinderGeometry(0.022, 0.022, 0.52, 5),
      iron,
      4.28,
      Math.cos(a) * 0.21,
      Math.sin(a) * 0.21,
    )
  }
  // Marine beacon lens.
  add(new T.CylinderGeometry(0.14, 0.14, 0.34, 10), lens, 4.26)
  // IALA daymark topmark: red conical nun vs green cylindrical can.
  if (red) {
    add(new T.ConeGeometry(0.32, 0.62, 12), paint, 4.82)
  } else {
    add(new T.CylinderGeometry(0.27, 0.27, 0.54, 12), paint, 4.78)
  }

  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return merged
}

function buildBuoys() {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.12,
    emissive: 0x262626,
    emissiveIntensity: 0.12,
  })
  const redGeo = buildSparBuoyGeometry(true)
  const greenGeo = buildSparBuoyGeometry(false)
  const redCount = BUOYS.filter((b) => b.red).length
  const greenCount = BUOYS.length - redCount
  const redMesh = new T.InstancedMesh(redGeo, mat, redCount)
  const greenMesh = new T.InstancedMesh(greenGeo, mat, greenCount)
  redMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  greenMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  redMesh.frustumCulled = false
  greenMesh.frustumCulled = false
  return { redMesh, greenMesh, mat }
}

// ---------------------------------------------------------------------------
// Scene Assembly & Lifecycle (lazy init on first free-sailing frame)
// ---------------------------------------------------------------------------
function buildReef() {
  const atmos: AtmosUniforms = {
    sailEye: { value: new T.Vector3() },
    dusk: { value: 0 },
    weatherFog: { value: 0 },
    weatherStorm: { value: 0 },
    weatherTyphoon: { value: 0 },
    flash: { value: 0 },
  }
  const cays = buildCays(atmos)
  const turtle = buildTurtleRock(atmos)
  const palms = buildPalms()
  const rocks = buildRocks()
  const surf = buildSurf(atmos)
  const buoys = buildBuoys()
  atmos.sailEye.value = limitScenery([...palms.meshes, rocks.mesh, buoys.redMesh, buoys.greenMesh])

  const root = new T.Group()
  root.add(
    cays,
    turtle,
    ...palms.meshes,
    rocks.mesh,
    surf.mesh,
    buoys.redMesh,
    buoys.greenMesh,
  )

  const dispose = () => {
    root.removeFromParent()
    cays.geometry.dispose()
    ;(cays.material as T.Material).dispose()
    turtle.geometry.dispose()
    ;(turtle.material as T.Material).dispose()
    for (const m of palms.meshes) {
      m.geometry.dispose()
      m.dispose()
    }
    palms.mat.dispose()
    rocks.mesh.geometry.dispose()
    rocks.mesh.dispose()
    rocks.mat.dispose()
    surf.mesh.geometry.dispose()
    surf.mesh.dispose()
    surf.mat.dispose()
    buoys.redMesh.geometry.dispose()
    buoys.redMesh.dispose()
    buoys.greenMesh.geometry.dispose()
    buoys.greenMesh.dispose()
    buoys.mat.dispose()
  }

  return { root, atmos, palms, surf, buoys, dispose }
}

export function createReefScene(scene: T.Scene) {
  let made: ReturnType<typeof buildReef> | null = null
  let shown = false
  let clock = 0
  let breeze = BREEZE.clear
  const obj = new T.Object3D()
  const lampPos = new T.Vector3()

  function hide() {
    setReefWater(false)
    if (!shown) return
    shown = false
    if (made) {
      made.dispose()
      made = null
    }
  }

  function update(f: ReefFrame) {
    setReefWater(true)
    const distance = Math.hypot(f.ship.x - 116, f.ship.z + 110)
    if (distance > f.range + 82) {
      if (made) made.root.visible = false
      return
    }
    made ??= buildReef()
    made.root.visible = true
    made.atmos.sailEye.value.set(f.ship.x, f.ship.z, f.range)
    if (!shown) {
      scene.add(made.root)
      shown = true
    }

    const { atmos, palms, surf, buoys } = made
    const { time, weather, dusk, reduceFx, eye, halo } = f
    const dt = T.MathUtils.clamp(f.dt, 0, 0.25)
    clock += dt * (reduceFx ? 0.45 : 1)
    breeze += (BREEZE[weather] - breeze) * (1 - Math.exp(-dt * 0.8))

    // Match sea.ts / islands.ts atmospheric & typhoon lightning state exactly.
    const isFog = weather === 'fog' ? 1 : 0
    const isTyphoon = weather === 'typhoon' ? 1 : 0
    const isStorm = weather === 'storm' || isTyphoon ? 1 : 0
    let flashVal = 0
    if (isTyphoon) {
      const cyc = Math.floor(time / 8.5)
      const phase = time - cyc * 8.5
      const trig = 1.5 + (Math.sin(cyc * 91.7) * 0.5 + 0.5) * 4.5
      const d = phase - trig
      if (d >= 0 && d < 0.28) {
        flashVal =
          d < 0.08 ? 1.0 : d < 0.14 ? 0.18 : 0.72 * (1 - (d - 0.14) / 0.14)
      }
    }
    atmos.dusk.value = dusk ? 1 : 0
    atmos.weatherFog.value = isFog
    atmos.weatherStorm.value = isStorm
    atmos.weatherTyphoon.value = isTyphoon
    atmos.flash.value = flashVal

    // 1. Wind-animated tropical palms.
    palms.wind.set(clock, breeze * (reduceFx ? 0.4 : 1))

    // 2. White curling surf breakers animated on live seaHeight & seaState.
    surf.timeU.value = clock
    const wScale = SURF_SCALE[weather]
    const surfState = surf.state
    surf.breakers.forEach((b, i) => {
      if (reduceFx && i % 2) {
        obj.scale.setScalar(0.0001)
        obj.updateMatrix()
        surf.mesh.setMatrixAt(i, obj.matrix)
        surfState.setXYZW(i, 0, 0, i, 0)
        return
      }
      const life = ((clock / b.period + b.offset) % 1 + 1) % 1
      const run = smooth(life)
      // Wave gathers offshore, peaks and curls as it shoals, then surges onto the sand.
      const outDist = lerp(3.4, 0.25, run)
      const wx = b.sx + b.ox * outDist
      const wz = b.sz + b.oz * outDist
      const st = seaState(wx, wz, time, weather, MODE)
      const crestBoost = 1 + clamp(st.crest * 0.32, -0.25, 0.65)
      const rise = Math.sin(Math.pow(life, 0.78) * Math.PI)
      const lip = Math.exp(-Math.pow((life - 0.42) * 4.4, 2))
      const heightScale =
        wScale * b.exposed * crestBoost * (0.45 + 0.85 * rise)
      const widthScale = lerp(0.88, 1.24, run)
      const alpha =
        smooth(life / 0.16) *
        (1 - smooth((life - 0.46) / 0.54)) *
        clamp(0.68 + 0.25 * st.crest, 0.42, 1.0) *
        b.exposed

      const pitch = clamp(
        (st.slopeX * -b.ox + st.slopeZ * -b.oz) * 0.55,
        -0.25,
        0.25,
      )
      obj.position.set(wx, st.y - 0.04, wz)
      obj.rotation.set(pitch, b.yaw, 0, 'YXZ')
      obj.scale.set(b.len * widthScale, Math.max(0.05, heightScale), 0.9 + 0.4 * rise)
      obj.updateMatrix()
      surf.mesh.setMatrixAt(i, obj.matrix)
      surfState.setXYZW(i, alpha, lip, i * 1.73, 0)
    })
    surf.mesh.instanceMatrix.needsUpdate = true
    surfState.needsUpdate = true

    // 3. Red & green navigation spar buoys bobbing & heeling on live seaState.
    const lively = reduceFx ? 0.35 : 1
    const lightUp = dusk ? 1 : weather === 'clear' ? 0.32 : 0.72
    let ri = 0
    let gi = 0
    for (const b of BUOYS) {
      const st = seaState(b.x, b.z, time, weather, MODE)
      const bob = Math.sin(clock * 2.1 + b.phase) * 0.06 * lively
      const sway = (0.045 + breeze * 0.05) * lively
      const rx = clamp(
        st.slopeZ * 0.72 + Math.sin(clock * 1.45 + b.phase) * sway,
        -0.42,
        0.42,
      )
      const rz = clamp(
        -st.slopeX * 0.72 + Math.cos(clock * 1.25 + b.phase * 1.3) * sway,
        -0.42,
        0.42,
      )
      obj.position.set(b.x, st.y + bob, b.z)
      obj.rotation.set(rx, b.phase, rz, 'YXZ')
      obj.scale.setScalar(1)
      obj.updateMatrix()
      if (b.red) buoys.redMesh.setMatrixAt(ri++, obj.matrix)
      else buoys.greenMesh.setMatrixAt(gi++, obj.matrix)

      // Rhythmic marine navigation flash (red starboard / green port).
      const pulsePhase = ((time * 0.32 + b.phase * 0.19) % 1 + 1) % 1
      const flash =
        pulsePhase < 0.24 ? Math.sin((pulsePhase / 0.24) * Math.PI) : 0
      const glowAlpha = (0.28 + 0.72 * flash) * lightUp
      lampPos.set(0, 4.26, 0).applyMatrix4(obj.matrix)
      const dist = eye.distanceTo(lampPos)
      const signal = smooth((f.range * 0.83 - Math.hypot(b.x - f.ship.x, b.z - f.ship.z)) / 42)
      if (signal > 0) {
        f.glow(
          lampPos,
          Math.max(1.3, dist * 0.015) * (0.85 + 0.45 * flash) * halo,
          b.red ? [1.0, 0.28, 0.2] : [0.22, 0.96, 0.56],
          glowAlpha * signal,
          0.9,
        )
      }
      if (!reduceFx && dist < 190) {
        f.ripple(b.x, b.z, 3.6, 0.28, (clock * 0.24 + b.phase * 0.2) % 1)
      }
    }
    buoys.redMesh.instanceMatrix.needsUpdate = true
    buoys.greenMesh.instanceMatrix.needsUpdate = true
  }

  return { update, hide }
}
