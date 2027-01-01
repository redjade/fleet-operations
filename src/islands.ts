import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  DUEL_ISLANDS,
  HARBOR_ANCHOR,
  duelIslandHeight,
  islandEval,
  type IslandDef,
  type Mode,
} from './sim'
import { createFarIsland, HORIZON_FADE_GLSL } from './farIsland'

// A single seabed height field drives both the shoreline and the offshore reef.
const size = 1024
export const oceanSpan = 1536
const cell = oceanSpan / size
const smooth = (x: number) => x * x * (3 - 2 * x)
const mix = T.MathUtils.lerp
function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
const rand = random(2941)
const table = Float32Array.from({ length: 65536 }, rand)
function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = smooth(x - a),
    v = smooth(z - b)
  const i = a & 255,
    j = (a + 1) & 255,
    k = (b & 255) << 8,
    l = ((b + 1) & 255) << 8
  return mix(
    mix(table[k + i], table[k + j], u),
    mix(table[l + i], table[l + j], u),
    v,
  )
}

function relief(x: number, z: number) {
  let a = x * 0.022,
    b = z * 0.022
  const warp = (noise(a * 0.47, b * 0.47) - 0.5) * 2.3
  a += warp
  b -= warp * 0.4
  let sum = 0,
    weight = 0.51
  for (let i = 0; i < 5; i++) {
    sum += weight * (1 - Math.abs(2 * noise(a, b) - 1))
    const next = a * 1.66 + b * 1.24
    b = b * 1.66 - a * 1.24
    a = next
    weight *= 0.434
  }
  return sum
}

// Outer decorative archipelago: x, z, half lengths, relief, orientation
const islands = [
  [6, -357, 128, 69, 62, 0.16],
  [85, -303, 65, 40, 21, -0.18],
  [175, -503, 178, 89, 49, 0.08],
  [344, -218, 109, 64, 54, 0.65],
  [426, -110, 132, 78, 85, 1.22],
  [356, 134, 85, 49, 43, 1.2],
  [324, 313, 102, 56, 69, -0.47],
  [65, 362, 170, 81, 64, 0.1],
  [-173, 339, 68, 51, 36, 0.3],
  [-337, 230, 117, 77, 80, 1.7],
  [-362, -36, 156, 83, 68, 1.48],
  [-307, -309, 92, 51, 40, 2.4],
  [-161, -531, 189, 85, 93, -0.53],
  [472, -480, 189, 131, 87, -0.15],
  [600, 154, 158, 110, 104, 1.2],
  [142, 575, 271, 133, 106, 0.08],
  [-477, 463, 237, 112, 113, 0.52],
  [-592, -202, 262, 98, 97, 1.17],
]

function makeShoreTexture(heights: Float32Array) {
  const map = new Uint8Array(size * size)
  for (let i = 0; i < map.length; i++)
    map[i] = T.MathUtils.clamp(Math.round((heights[i] + 24) * 8), 0, 255)
  const tex = new T.DataTexture(map, size, size, T.RedFormat)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

function buildMeshPatches(
  target: T.Object3D,
  heights: Float32Array,
  rockMat: T.Material,
  leaves: T.Material,
  detail: boolean,
  rng: () => number,
  skipFn?: (x: number, z: number) => boolean,
  onVertex?: (x: number, y: number, z: number, ny: number) => void,
  clearZone?: (x: number, z: number) => boolean,
) {
  const trees: number[][] = [],
    boulders: number[][] = []
  const terrainMeshes: T.Mesh[] = []
  const patch = 128
  for (let zj = 0; zj < size - 1; zj += patch)
    for (let xi = 0; xi < size - 1; xi += patch) {
      const stride = detail ? 1 : 2
      const coords: number[] = [],
        normals: number[] = [],
        idx: number[] = []
      const indices = new Map<number, number>()
      const vertex = (k: number) => {
        const found = indices.get(k)
        if (found !== undefined) return found
        const x = ((k % size) - size / 2) * cell,
          z = (Math.floor(k / size) - size / 2) * cell,
          y = heights[k]
        const id = coords.length / 3
        indices.set(k, id)
        const n = new T.Vector3(
          (heights[k - 1] ?? y) - (heights[k + 1] ?? y),
          2 * cell,
          (heights[k - size] ?? y) - (heights[k + size] ?? y),
        ).normalize()
        coords.push(x, y, z)
        normals.push(n.x, n.y, n.z)
        if (onVertex) onVertex(x, y, z, n.y)
        if (
          y > 1.65 &&
          y < 31 &&
          n.y > 0.83 &&
          rng() < 0.125 * stride &&
          Math.max(Math.abs(x), Math.abs(z)) < 400 &&
          !(clearZone && clearZone(x, z))
        )
          trees.push([x, y, z, 0.6 + rng() * 1.02])
        if (
          Math.abs(y) < 1.2 &&
          rng() < 0.066 * stride &&
          !(clearZone && clearZone(x, z))
        )
          boulders.push([x, y, z, 0.6 + rng() * 2.2])
        return id
      }
      for (let j = zj; j < zj + patch && j + stride < size; j += stride)
        for (let i = xi; i < xi + patch && i + stride < size; i += stride) {
          const x = (i - size / 2) * cell,
            z = (j - size / 2) * cell
          if (skipFn && skipFn(x, z)) continue
          const a = j * size + i,
            b = a + stride,
            c = a + size * stride,
            d = c + stride
          if (Math.max(heights[a], heights[b], heights[c], heights[d]) < -0.65)
            continue
          idx.push(
            vertex(a),
            vertex(c),
            vertex(b),
            vertex(b),
            vertex(c),
            vertex(d),
          )
        }
      if (idx.length) {
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
        g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
        g.setIndex(idx)
        const mesh = new T.Mesh(g, rockMat)
        target.add(mesh)
        terrainMeshes.push(mesh)
      }
    }
  function scatter(list: number[][], tree: boolean): T.InstancedMesh | null {
    if (!list.length) return null
    const g = tree
      ? new T.IcosahedronGeometry(1, 0)
      : new T.DodecahedronGeometry(1, 0)
    const mesh = new T.InstancedMesh(
      g,
      tree ? leaves : new T.MeshLambertMaterial(),
      list.length,
    )
    const obj = new T.Object3D()
    for (const [i, [x, y, z, r]] of list.entries()) {
      obj.position.set(x, y + (tree ? 0.29 : 0) * r, z)
      obj.scale.set(r * (tree ? 0.75 : 1.3), r * (tree ? 1.22 : 0.64), r * 0.79)
      obj.rotation.set(rng() * 0.36, rng() * 6, rng() * 0.2)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      if (!tree)
        mesh.setColorAt(
          i,
          new T.Color().setHSL(0.07, 0.11, 0.19 + rng() * 0.08),
        )
    }
    target.add(mesh)
    return mesh
  }
  const treeMesh = scatter(trees, true)
  const boulderMesh = scatter(boulders, false)
  return { terrainMeshes, treeMesh, boulderMesh }
}

function stampDuelIsland(heights: Float32Array, isl: IslandDef) {
  const lim = Math.ceil((Math.max(isl.rx, isl.rz) * 1.95) / cell) + 2
  const xi = Math.round(isl.x / cell + size / 2),
    zi = Math.round(isl.z / cell + size / 2)
  for (let j = Math.max(0, zi - lim); j < Math.min(size, zi + lim); j++) {
    for (let i = Math.max(0, xi - lim); i < Math.min(size, xi + lim); i++) {
      const x = (i - size / 2) * cell,
        z = (j - size / 2) * cell
      const ev = islandEval(isl, x, z)
      if (ev.normDist > 1.85) continue
      const rock = relief(x, z)
      let altitude: number
      if (ev.normDist <= 1) {
        altitude = duelIslandHeight(isl, x, z) + 0.45 * (rock - 0.5)
      } else {
        const drop = (ev.normDist - 1) / 0.85
        altitude = mix(-0.15, -24, Math.min(1, Math.pow(drop, 1.15)))
      }
      const idx = j * size + i
      heights[idx] = Math.max(heights[idx], altitude)
    }
  }
}

export function archipelago(scene: T.Scene, detail: boolean) {
  const heightsOuter = new Float32Array(size * size).fill(-32)
  const rng = random(5221)
  for (const [cx, cz, rx, rz, h, angle] of islands) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const lim = Math.ceil((Math.max(rx, rz) * 1.5) / cell) + 1
    const xi = Math.round(cx / cell + size / 2),
      zi = Math.round(cz / cell + size / 2)
    for (let j = Math.max(0, zi - lim); j < Math.min(size, zi + lim); j++) {
      for (let i = Math.max(0, xi - lim); i < Math.min(size, xi + lim); i++) {
        const x = (i - size / 2) * cell,
          z = (j - size / 2) * cell
        const u = ((x - cx) * c + (z - cz) * s) / rx,
          v = ((z - cz) * c - (x - cx) * s) / rz
        const r = u * u + v * v
        if (r > 2.25) continue
        const rock = relief(x, z)
        const d =
          1 -
          Math.sqrt(r) +
          0.29 * (noise(x * 0.021, z * 0.021) - 0.5) +
          0.18 * (rock - 0.55)
        const shore = d * Math.min(rx, rz) * 0.43
        const top =
          shore > 0
            ? Math.pow(d, 1.15) * h * (0.245 + rock * 0.67) + 1.3 * (rock - 0.5)
            : shore
        const drop = smooth(
          T.MathUtils.clamp((Math.sqrt(r) - 1.22) / 0.28, 0, 1),
        )
        const altitude = Math.min(
          mix(top + Math.min(0, shore) * 0.304, -32, drop),
          Math.max(Math.abs(x), Math.abs(z)) - 236,
        )
        const idx = j * size + i
        heightsOuter[idx] = Math.max(heightsOuter[idx], altitude)
      }
    }
  }

  const heightsDuel = heightsOuter.slice()
  for (const isl of DUEL_ISLANDS) stampDuelIsland(heightsDuel, isl)

  // Independent free-sailing heightfield containing only inner bay DUEL_ISLANDS
  // (no decorative outer archipelago -> zero phantom shores or texture edges).
  const heightsFree = new Float32Array(size * size).fill(-32)
  for (const isl of DUEL_ISLANDS) stampDuelIsland(heightsFree, isl)

  const shoreTraining = makeShoreTexture(heightsOuter)
  const shoreDuel = makeShoreTexture(heightsDuel)
  const shoreFree = makeShoreTexture(heightsFree)

  const fog = { value: 0 }
  const weatherFog = { value: 0 }
  const weatherStorm = { value: 0 }
  const weatherTyphoon = { value: 0 }
  const flash = { value: 0 }
  const freeOceanU = { value: 0 }
  const atmos = { dusk: fog, weatherFog, weatherStorm, weatherTyphoon, flash }

  // Outer archipelago material remains untouched for non-free modes.
  const rockMat = new T.ShaderMaterial({
    uniforms: atmos,
    vertexShader: `
  varying vec3 world,nrm;
  void main(){
    world=position;nrm=normal;
    #ifdef USE_INSTANCING
     world=(instanceMatrix*vec4(position,1.)).xyz;
     nrm=normalize(mat3(instanceMatrix)*normal);
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
  }`,
    fragmentShader: `
  uniform float dusk,weatherFog,weatherStorm,weatherTyphoon,flash;varying vec3 world,nrm;
  float h(vec2 a){
    vec3 p=fract(a.xyx*vec3(.103,.098,.111));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float noise2(vec2 a){
    vec2 p=floor(a),q=fract(a);q=q*q*(3.-2.*q);
    return mix(mix(h(p),h(p+vec2(1.,0.)),q.x),mix(h(p+vec2(0.,1.)),h(p+1.),q.x),q.y);
  }
  void main(){
    vec3 n=normalize(nrm);
    float height=world.y;
    vec2 p=world.xz+height*.26;
    float canopy=noise2(p*.16)*.44+noise2(p*.62)*.36+noise2(p*1.8)*.2;
    float slope=1.-n.y;
    float rock=smoothstep(.225,.55,slope+.35*(canopy-.5));
    float light=max(0.,dot(n,normalize(vec3(.82,mix(.69,.31,dusk),-.56))));
    float grain=noise2(vec2(p.x+p.y,height*3.8+canopy));
    vec3 cliff=mix(vec3(.19,.185,.17),vec3(.57,.55,.49),.4*grain+.35*canopy);
    vec3 green=mix(vec3(.022,.094,.067),vec3(.34,.47,.178),smoothstep(.24,.8,canopy));
    vec3 base=mix(green,cliff,rock);
    float sand=1.-smoothstep(.7,2.7,height+rock*2.+(canopy-.45)*2.);
    base=mix(base,vec3(.8,.737,.57)*(.78+grain*.25),sand);
    #ifdef LEAVES
      base=green*vec3(.68,.83,.69);
    #endif
    base*=.75+.65*light+.13*(grain-.5);
    base*=mix(vec3(1.),vec3(1.,.68,.54),dusk);
    base*=mix(1.,.58,weatherStorm);
    base*=mix(1.,.68,weatherTyphoon);
    base+=vec3(.55,.65,.82)*flash*.45;
    float range=length(cameraPosition-world);
    float density=.00225+weatherFog*.0029+weatherStorm*.0017+weatherTyphoon*.0008;
    float haze=1.-exp(-pow(range*density,2.)*.70);
    haze+=.09*exp(-max(0.,height)*.08);
    haze*=1.-smoothstep(175.,490.,cameraPosition.y)*.8;
    vec3 mist=mix(vec3(.70,.826,.895),vec3(.81,.53,.48),dusk);
    mist=mix(mist,vec3(.78,.83,.85),weatherFog*.65);
    mist=mix(mist,vec3(.31,.38,.45),weatherStorm*.78);
    mist=mix(mist,vec3(.19,.25,.31),weatherTyphoon*.7);
    mist+=vec3(.45,.52,.64)*flash*.5;
    gl_FragColor=vec4(mix(base,mist,clamp(haze,.0,.99)),1.);
  }`,
  })
  const leaves = rockMat.clone()
  leaves.defines = { LEAVES: 1 }
  leaves.uniforms = rockMat.uniforms

  // Outer decorative archipelago, outer lighthouse & outer harbor: hidden in free sailing.
  const outerGroup = new T.Group()
  let lighthouse: [number, number, number] = [0, 0, 0],
    best = Infinity
  buildMeshPatches(
    outerGroup,
    heightsOuter,
    rockMat,
    leaves,
    detail,
    rng,
    undefined,
    (x, y, z, ny) => {
      if (x > 85 && x < 145 && z > -312 && z < -260 && y > 4 && ny > 0.78) {
        const distance = Math.hypot(x - 125, z + 277, (y - 6) * 2)
        if (distance < best) {
          best = distance
          lighthouse = [x, y, z]
        }
      }
    },
  )
  if (Number.isFinite(best)) beacon(outerGroup, lighthouse)
  // Scenic outer harbor & village tucked in the cove near the lighthouse.
  buildHarbor(outerGroup, 78, -262, 0.25, true)
  scene.add(outerGroup)

  // Inner duel islands + realistic naval supply harbor, split per-island for
  // frustum culling, horizon fade in free mode, and untouched rendering in duel/story.
  const duelUniforms = { ...atmos, freeOcean: freeOceanU }
  const makeDuelRockMat = () =>
    new T.ShaderMaterial({
      uniforms: duelUniforms,
      vertexShader: rockMat.vertexShader,
      fragmentShader: `
  uniform float dusk,weatherFog,weatherStorm,weatherTyphoon,flash,freeOcean;varying vec3 world,nrm;
  float h(vec2 a){
    vec3 p=fract(a.xyx*vec3(.103,.098,.111));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float noise2(vec2 a){
    vec2 p=floor(a),q=fract(a);q=q*q*(3.-2.*q);
    return mix(mix(h(p),h(p+vec2(1.,0.)),q.x),mix(h(p+vec2(0.,1.)),h(p+1.),q.x),q.y);
  }
  ${HORIZON_FADE_GLSL}
  void main(){
    float alpha=1.0;
    float fadeT=0.0;
    if(freeOcean>0.5){
      #ifdef LEAVES
        vec2 hf=propHorizonFade(world,weatherFog,weatherStorm,weatherTyphoon);
      #else
        vec2 hf=horizonFade(world,weatherFog,weatherStorm,weatherTyphoon);
      #endif
      if(hf.x<0.004)discard;
      alpha=hf.x;
      fadeT=hf.y;
    }
    vec3 n=normalize(nrm);
    float height=world.y;
    vec2 p=world.xz+height*.26;
    float canopy=noise2(p*.16)*.44+noise2(p*.62)*.36+noise2(p*1.8)*.2;
    float slope=1.-n.y;
    float rock=smoothstep(.225,.55,slope+.35*(canopy-.5));
    float light=max(0.,dot(n,normalize(vec3(.82,mix(.69,.31,dusk),-.56))));
    float grain=noise2(vec2(p.x+p.y,height*3.8+canopy));
    vec3 cliff=mix(vec3(.19,.185,.17),vec3(.57,.55,.49),.4*grain+.35*canopy);
    vec3 green=mix(vec3(.022,.094,.067),vec3(.34,.47,.178),smoothstep(.24,.8,canopy));
    vec3 base=mix(green,cliff,rock);
    float sand=1.-smoothstep(.7,2.7,height+rock*2.+(canopy-.45)*2.);
    base=mix(base,vec3(.8,.737,.57)*(.78+grain*.25),sand);
    #ifdef LEAVES
      base=green*vec3(.68,.83,.69);
    #endif
    base*=.75+.65*light+.13*(grain-.5);
    base*=mix(vec3(1.),vec3(1.,.68,.54),dusk);
    base*=mix(1.,.58,weatherStorm);
    base*=mix(1.,.68,weatherTyphoon);
    base+=vec3(.55,.65,.82)*flash*.45;
    float range=length(cameraPosition-world);
    float density=.00225+weatherFog*.0029+weatherStorm*.0017+weatherTyphoon*.0008;
    float haze=1.-exp(-pow(range*density,2.)*.70);
    haze+=.09*exp(-max(0.,height)*.08);
    haze*=1.-smoothstep(175.,490.,cameraPosition.y)*.8;
    vec3 mist=mix(vec3(.70,.826,.895),vec3(.81,.53,.48),dusk);
    mist=mix(mist,vec3(.78,.83,.85),weatherFog*.65);
    mist=mix(mist,vec3(.31,.38,.45),weatherStorm*.78);
    mist=mix(mist,vec3(.19,.25,.31),weatherTyphoon*.7);
    mist+=vec3(.45,.52,.64)*flash*.5;
    if(freeOcean>0.5){
      haze=max(haze,fadeT*0.90);
      vec2 dXZ=world.xz-cameraPosition.xz;
      vec2 dirXZ=dXZ/max(0.001,length(dXZ));
      vec3 hor=skyHorizonColor(dirXZ,dusk,weatherFog,weatherStorm,weatherTyphoon,flash);
      mist=mix(mist,hor,fadeT*0.78);
    }
    gl_FragColor=vec4(mix(base,mist,clamp(haze,.0,.99)),alpha);
  }`,
    })

  const duelDepthMat = new T.ShaderMaterial({
    uniforms: atmos,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    transparent: true,
    vertexShader: `
  varying vec3 world;
  void main(){
    world=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
    fragmentShader: `
  uniform float weatherFog,weatherStorm,weatherTyphoon;
  varying vec3 world;
  ${HORIZON_FADE_GLSL}
  void main(){
    vec2 hf=horizonFade(world,weatherFog,weatherStorm,weatherTyphoon);
    if(hf.x<0.004)discard;
    gl_FragColor=vec4(0.0);
  }`,
  })

  type DuelIslandEntry = {
    isl: IslandDef
    radius: number
    group: T.Group
    terrainMeshes: T.Mesh[]
    depthGroup: T.Group
    rockMat: T.ShaderMaterial
    leavesMat: T.ShaderMaterial
    treeMesh: T.InstancedMesh | null
    boulderMesh: T.InstancedMesh | null
    boulderMat: T.MeshLambertMaterial | null
    harborMesh: T.Mesh | null
    harborMat: T.MeshStandardMaterial | null
  }

  const duelGroup = new T.Group()
  duelGroup.visible = false
  const duelRng = random(9917)
  const duelEntries: DuelIslandEntry[] = []

  for (const isl of DUEL_ISLANDS) {
    const islGroup = new T.Group()
    const islRockMat = makeDuelRockMat()
    const islLeavesMat = islRockMat.clone()
    islLeavesMat.defines = { LEAVES: 1 }
    islLeavesMat.uniforms = duelUniforms

    const { terrainMeshes, treeMesh, boulderMesh } = buildMeshPatches(
      islGroup,
      heightsDuel,
      islRockMat,
      islLeavesMat,
      detail,
      duelRng,
      (x, z) =>
        Math.max(Math.abs(x), Math.abs(z)) > 210 ||
        Math.abs(x - isl.x) > 85 ||
        Math.abs(z - isl.z) > 85,
      undefined,
      (x, z) => Math.hypot(x - HARBOR_ANCHOR.x, z - HARBOR_ANCHOR.z) < 23,
    )

    const depthGroup = new T.Group()
    depthGroup.visible = false
    for (const m of terrainMeshes) {
      const dm = new T.Mesh(m.geometry, duelDepthMat)
      dm.renderOrder = -2
      depthGroup.add(dm)
    }
    islGroup.add(depthGroup)

    let harborMesh: T.Mesh | null = null
    let harborMat: T.MeshStandardMaterial | null = null
    if (isl.harbor) {
      const hx = HARBOR_ANCHOR.x
      const hz = HARBOR_ANCHOR.z
      const yaw = Math.atan2(-hx, -hz)
      harborMesh = buildHarbor(islGroup, hx, hz, yaw, true)
      harborMat = harborMesh.material as T.MeshStandardMaterial
    }

    const boulderMat = boulderMesh
      ? (boulderMesh.material as T.MeshLambertMaterial)
      : null
    const radius = Math.max(isl.rx, isl.rz) * 1.2 + 6
    duelGroup.add(islGroup)
    duelEntries.push({
      isl,
      radius,
      group: islGroup,
      terrainMeshes,
      depthGroup,
      rockMat: islRockMat,
      leavesMat: islLeavesMat,
      treeMesh,
      boulderMesh,
      boulderMat,
      harborMesh,
      harborMat,
    })
  }
  scene.add(duelGroup)

  const farIsland = createFarIsland(scene, detail, atmos)

  function update(
    mode: Mode,
    freeOcean: boolean,
    cam: T.Camera,
    refX: number,
    refZ: number,
  ) {
    outerGroup.visible = !freeOcean
    const inDuel = mode === 'duel'
    duelGroup.visible = inDuel
    freeOceanU.value = freeOcean ? 1 : 0

    const vis =
      1 -
      weatherFog.value * 0.44 -
      weatherStorm.value * 0.3 -
      weatherTyphoon.value * 0.16

    if (inDuel) {
      for (const e of duelEntries) {
        if (!freeOcean) {
          e.group.visible = true
          e.depthGroup.visible = false
          e.rockMat.transparent = false
          e.rockMat.depthWrite = true
          e.leavesMat.transparent = false
          e.leavesMat.depthWrite = true
          for (const m of e.terrainMeshes) m.renderOrder = 0
          if (e.treeMesh) {
            e.treeMesh.visible = true
            e.treeMesh.renderOrder = 0
          }
          if (e.boulderMesh && e.boulderMat) {
            e.boulderMesh.visible = true
            e.boulderMat.transparent = false
            e.boulderMat.depthWrite = true
            e.boulderMat.opacity = 1
          }
          if (e.harborMesh && e.harborMat) {
            e.harborMesh.visible = true
            e.harborMat.transparent = false
            e.harborMat.depthWrite = true
            e.harborMat.opacity = 1
          }
          continue
        }

        const dist = Math.hypot(
          cam.position.x - e.isl.x,
          cam.position.z - e.isl.z,
        )
        const maxH = Math.sqrt(Math.min(1, e.isl.h / 55))
        const maxFadeEnd = (232 + 66 * maxH) * vis
        if (dist - e.radius > maxFadeEnd + 6) {
          e.group.visible = false
          continue
        }
        e.group.visible = true

        const fading = dist + e.radius > 132 * vis
        e.depthGroup.visible = fading
        e.rockMat.transparent = fading
        e.rockMat.depthWrite = !fading
        const terrainOrder = fading ? -1 : 0
        for (const m of e.terrainMeshes) m.renderOrder = terrainOrder

        if (e.treeMesh) {
          const treesVisible = dist - e.radius < 210 * vis
          e.treeMesh.visible = treesVisible
          if (treesVisible) {
            const treeFading = dist + e.radius > 120 * vis
            e.leavesMat.transparent = treeFading
            e.leavesMat.depthWrite = !treeFading
            e.treeMesh.renderOrder = 0
          }
        }

        if (e.boulderMesh && e.boulderMat) {
          const bStart = 120 * vis
          const bEnd = 195 * vis
          if (dist >= bEnd) {
            e.boulderMesh.visible = false
          } else if (dist <= bStart) {
            e.boulderMesh.visible = true
            e.boulderMat.transparent = false
            e.boulderMat.depthWrite = true
            e.boulderMat.opacity = 1
          } else {
            e.boulderMesh.visible = true
            e.boulderMat.transparent = true
            e.boulderMat.depthWrite = false
            e.boulderMat.opacity = 1 - smooth((dist - bStart) / (bEnd - bStart))
          }
        }

        if (e.harborMesh && e.harborMat) {
          const dH = Math.hypot(
            cam.position.x - HARBOR_ANCHOR.x,
            cam.position.z - HARBOR_ANCHOR.z,
          )
          const hStart = 128 * vis
          const hEnd = 218 * vis
          if (dH >= hEnd) {
            e.harborMesh.visible = false
          } else if (dH <= hStart) {
            e.harborMesh.visible = true
            e.harborMat.transparent = false
            e.harborMat.depthWrite = true
            e.harborMat.opacity = 1
          } else {
            e.harborMesh.visible = true
            e.harborMat.transparent = true
            e.harborMat.depthWrite = true
            e.harborMat.opacity = 1 - smooth((dH - hStart) / (hEnd - hStart))
          }
        }
      }
    }

    farIsland.update(freeOcean && inDuel, cam, refX, refZ, vis)
  }

  return {
    shoreTraining,
    shoreDuel,
    shoreFree,
    fog,
    weatherFog,
    weatherStorm,
    weatherTyphoon,
    flash,
    setMode: (mode: Mode, freeOcean = false) => {
      outerGroup.visible = !freeOcean
      duelGroup.visible = mode === 'duel'
    },
    update,
  }
}

function buildHarbor(
  parent: T.Object3D,
  cx: number,
  cz: number,
  yaw: number,
  withVillage: boolean,
) {
  const parts: T.BufferGeometry[] = []
  function add(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    const geo = g.index ? g.toNonIndexed() : g
    if (rx) geo.rotateX(rx)
    if (rz) geo.rotateZ(rz)
    if (ry) geo.rotateY(ry)
    geo.translate(x, y, z)
    geo.deleteAttribute('uv')
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const col = new T.Color(c),
      values = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) col.toArray(values, i)
    geo.setAttribute('color', new T.BufferAttribute(values, 3))
    parts.push(geo)
  }

  function addGableRoof(
    w: number,
    d: number,
    h: number,
    roofCol: number,
    wallCol: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
  ) {
    const cos = Math.cos(ry),
      sin = Math.sin(ry)
    const place = (
      g: T.BufferGeometry,
      c: number,
      lx: number,
      ly: number,
      lz: number,
      lrx = 0,
      lrz = 0,
    ) => {
      const geo = g.index ? g.toNonIndexed() : g
      if (lrx) geo.rotateX(lrx)
      if (lrz) geo.rotateZ(lrz)
      if (ry) geo.rotateY(ry)
      geo.translate(x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos)
      geo.deleteAttribute('uv')
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const col = new T.Color(c),
        vals = new Float32Array(geo.attributes.position.count * 3)
      for (let i = 0; i < vals.length; i += 3) col.toArray(vals, i)
      geo.setAttribute('color', new T.BufferAttribute(vals, 3))
      parts.push(geo)
    }
    const halfD = d * 0.5
    const slopeLen = Math.hypot(halfD + 0.28, h)
    const angle = Math.atan2(h, halfD)
    // Two sloped roof planes with overhanging eaves + ridge beam.
    place(
      new T.BoxGeometry(w + 0.44, 0.14, slopeLen),
      roofCol,
      0,
      h * 0.5,
      halfD * 0.5 + 0.08,
      angle,
    )
    place(
      new T.BoxGeometry(w + 0.44, 0.14, slopeLen),
      roofCol,
      0,
      h * 0.5,
      -(halfD * 0.5 + 0.08),
      -angle,
    )
    place(new T.BoxGeometry(w + 0.5, 0.18, 0.24), dark, 0, h + 0.04, 0)
    // Triangular gable end walls along X sides.
    const tri = new T.BufferGeometry()
    const hw = w * 0.5
    const verts = new Float32Array([
      hw, 0, -halfD, hw, 0, halfD, hw, h, 0,
      -hw, 0, halfD, -hw, 0, -halfD, -hw, h, 0,
    ])
    tri.setAttribute('position', new T.BufferAttribute(verts, 3))
    tri.computeVertexNormals()
    place(tri, wallCol, 0, 0, 0)
  }

  function addHouse(
    w: number,
    bh: number,
    d: number,
    rh: number,
    wall: number,
    roof: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
  ) {
    const cos = Math.cos(ry),
      sin = Math.sin(ry)
    const put = (
      g: T.BufferGeometry,
      c: number,
      lx: number,
      ly: number,
      lz: number,
    ) => add(g, c, x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos, ry)
    // Deep granite foundation seated into sloped coastal terrain.
    put(new T.BoxGeometry(w + 0.22, 3.4, d + 0.22), granite, 0, -1.7, 0)
    put(new T.BoxGeometry(w, bh, d), wall, 0, bh * 0.5, 0)
    // Stone corner trim & recessed dark windows on front/back facades.
    put(new T.BoxGeometry(w + 0.08, 0.14, d + 0.08), coping, 0, bh, 0)
    const cols = w > 3.6 ? [-w * 0.28, 0, w * 0.28] : [-w * 0.24, w * 0.24]
    for (const wx of cols) {
      put(new T.BoxGeometry(0.46, 0.62, 0.1), windowDark, wx, bh * 0.58, d * 0.5 + 0.01)
      put(new T.BoxGeometry(0.46, 0.62, 0.1), windowDark, wx, bh * 0.58, -d * 0.5 - 0.01)
      if (bh > 2.8) {
        put(new T.BoxGeometry(0.44, 0.56, 0.1), windowDark, wx, bh * 0.22, d * 0.5 + 0.01)
      }
    }
    put(new T.BoxGeometry(0.56, 0.92, 0.11), timber, 0, 0.46, d * 0.5 + 0.02)
    addGableRoof(w, d, rh, roof, wall, x, y + bh, z, ry)
    // Brick chimney.
    put(new T.BoxGeometry(0.36, rh + 0.75, 0.36), terracotta, w * 0.28, bh + rh * 0.45, -d * 0.2)
  }

  // Weathered 1940s maritime palette (zero toy saturation).
  const granite = 0x7a7d78,
    wetBase = 0x434b4e,
    coping = 0xa3a199,
    creosote = 0x35302a,
    timber = 0x685745,
    steel = 0x4e5b66,
    dark = 0x2a333b,
    ochre = 0xb59044,
    plasterA = 0xcec9be,
    plasterB = 0xbfb9ac,
    plasterC = 0xb4bbc0,
    slate = 0x3c4853,
    terracotta = 0x7e4f40,
    windowDark = 0x1d2830,
    tankSteel = 0x778087,
    hullDark = 0x2e3942,
    bootRed = 0x7a342c

  // 1. Tiered stone seawall, quay deck & wet tidal waterline band.
  add(new T.BoxGeometry(26, 2.2, 11.4), wetBase, 0, -0.5, -1.2)
  add(new T.BoxGeometry(25.2, 1.55, 10.6), granite, 0, 1.15, -1.2)
  add(new T.BoxGeometry(25.6, 0.26, 11.0), coping, 0, 1.98, -1.2)
  // Twin cast-iron bollards & timber fender rub-rails along the quay face.
  for (let bx = -11; bx <= 11; bx += 3.1) {
    add(new T.CylinderGeometry(0.16, 0.2, 0.48, 8), dark, bx, 2.3, 3.85)
    add(new T.BoxGeometry(0.24, 2.2, 0.18), creosote, bx + 0.8, 0.8, 4.18)
  }

  // 2. Curved rubble-mound stone breakwater sheltering the NW/west approach.
  const bks: [number, number, number, number, number][] = [
    [-12.8, 4.8, 4.8, 6.2, 0.22],
    [-11.8, 9.6, 4.1, 5.4, 0.46],
    [-9.4, 13.6, 3.6, 4.8, 0.78],
  ]
  for (const [kx, kz, kw, kd, kry] of bks) {
    add(new T.BoxGeometry(kw + 1.2, 2.2, kd + 0.8), wetBase, kx, -0.35, kz, kry)
    add(new T.BoxGeometry(kw, 1.5, kd), granite, kx, 0.85, kz, kry)
    add(new T.BoxGeometry(kw * 0.68, 0.65, kd * 0.92), coping, kx, 1.75, kz, kry)
  }
  // Breakwater concrete harbor beacon (octagonal pedestal, rail, lantern, sloped cap).
  add(new T.CylinderGeometry(0.95, 1.18, 2.6, 8), coping, -8.5, 2.4, 15.1)
  add(new T.CylinderGeometry(1.12, 1.12, 0.16, 8), dark, -8.5, 3.72, 15.1)
  add(new T.CylinderGeometry(0.55, 0.66, 2.0, 8), plasterA, -8.5, 4.7, 15.1)
  add(new T.CylinderGeometry(0.46, 0.46, 0.72, 8), 0xffe08a, -8.5, 6.02, 15.1)
  add(new T.CylinderGeometry(0.14, 0.76, 0.56, 8), slate, -8.5, 6.62, 15.1)

  // 3. Heavy timber & steel supply pier with cross-braced pilings & rail tracks.
  add(new T.BoxGeometry(4.4, 0.34, 13.6), timber, 0.6, 1.82, 10.6)
  for (const sx of [-1.2, 2.4]) {
    add(new T.BoxGeometry(0.26, 0.34, 13.4), dark, sx, 1.52, 10.6)
    // Steel crane/supply rails along the pier.
    add(new T.BoxGeometry(0.12, 0.1, 13.2), steel, sx * 0.7 + 0.25, 2.02, 10.6)
  }
  for (let pz = 5.0; pz <= 16.6; pz += 2.32) {
    add(new T.CylinderGeometry(0.2, 0.22, 3.4, 8), creosote, -1.2, 0.2, pz)
    add(new T.CylinderGeometry(0.2, 0.22, 3.4, 8), creosote, 2.4, 0.2, pz)
    // Crossbeam & diagonal X-brace timber.
    add(new T.BoxGeometry(4.1, 0.22, 0.22), creosote, 0.6, 1.32, pz)
    add(new T.BoxGeometry(3.8, 0.12, 0.12), creosote, 0.6, 0.65, pz, 0, 0, 0.38)
    add(new T.BoxGeometry(3.8, 0.12, 0.12), creosote, 0.6, 0.65, pz, 0, 0, -0.38)
  }
  // Stacked supply crates, tarpaulin pallets & fuel drums on pier/quay.
  add(new T.BoxGeometry(1.1, 0.78, 1.2), timber, -0.35, 2.38, 12.6, 0.08)
  add(new T.BoxGeometry(0.9, 0.56, 0.85), ochre, 1.35, 2.27, 14.2, -0.15)
  add(new T.BoxGeometry(1.4, 0.88, 1.6), plasterB, 6.2, 2.55, 1.2, 0.06)
  for (let d = 0; d < 4; d++) {
    add(
      new T.CylinderGeometry(0.24, 0.24, 0.68, 8),
      d % 2 ? steel : bootRed,
      8.1 + (d % 2) * 0.56,
      2.45,
      2.0 + Math.floor(d / 2) * 0.56,
    )
  }

  // 4. Industrial dockyard portal gantry crane spanning the pier tracks.
  const cxCrane = 0.6,
    czCrane = 8.4
  for (const lx of [-1.25, 1.25]) {
    for (const lz of [-1.1, 1.1]) {
      add(new T.BoxGeometry(0.28, 3.2, 0.28), steel, cxCrane + lx, 3.55, czCrane + lz)
    }
    add(new T.BoxGeometry(0.22, 0.22, 2.45), ochre, cxCrane + lx, 5.1, czCrane)
  }
  add(new T.BoxGeometry(2.85, 0.34, 2.55), steel, cxCrane, 5.2, czCrane)
  // Rotating machinery house + recessed dark glass cab + counterweight.
  add(new T.BoxGeometry(1.85, 1.55, 2.3), steel, cxCrane, 6.1, czCrane - 0.1)
  add(new T.BoxGeometry(1.45, 0.62, 0.1), windowDark, cxCrane, 6.32, czCrane + 1.07)
  add(new T.BoxGeometry(1.9, 0.9, 0.85), dark, cxCrane, 5.85, czCrane - 1.55)
  // Angled open lattice-truss jib boom.
  const boomLen = 7.4
  const boomAng = 0.56
  for (const sx of [-0.34, 0.34]) {
    add(
      new T.BoxGeometry(0.14, 0.16, boomLen),
      steel,
      cxCrane + sx,
      8.2,
      czCrane + 3.0,
      0,
      -boomAng,
    )
    add(
      new T.BoxGeometry(0.14, 0.16, boomLen),
      steel,
      cxCrane + sx,
      7.75,
      czCrane + 3.28,
      0,
      -boomAng,
    )
  }
  for (let s = -2.6; s <= 2.6; s += 1.3) {
    const by = 8.0 + s * Math.sin(boomAng)
    const bz = czCrane + 3.12 + s * Math.cos(boomAng)
    add(new T.BoxGeometry(0.82, 0.1, 0.1), ochre, cxCrane, by, bz)
  }
  // Hoist cables & suspended hook block.
  add(new T.BoxGeometry(0.06, 4.4, 0.06), dark, cxCrane, 7.6, czCrane + 5.75)
  add(new T.BoxGeometry(0.32, 0.36, 0.24), ochre, cxCrane, 5.3, czCrane + 5.75)

  // 5. Realistic moored harbor vessels (tugboat + utility launch).
  // Tugboat moored starboard side of pier.
  const tx = 4.3,
    tz = 11.4,
    tryaw = 0.08
  add(new T.BoxGeometry(1.85, 0.72, 4.2), bootRed, tx, 0.1, tz, tryaw)
  add(new T.BoxGeometry(1.9, 0.66, 4.35), hullDark, tx, 0.62, tz, tryaw)
  add(new T.BoxGeometry(1.25, 0.56, 1.3), hullDark, tx + 0.14, 0.62, tz + 2.35, tryaw + Math.PI / 4)
  add(new T.BoxGeometry(1.28, 0.88, 2.0), plasterA, tx, 1.32, tz - 0.15, tryaw)
  add(new T.BoxGeometry(1.16, 0.42, 1.15), plasterA, tx, 1.92, tz + 0.2, tryaw)
  add(new T.BoxGeometry(1.2, 0.2, 0.82), windowDark, tx, 1.94, tz + 0.28, tryaw)
  add(new T.CylinderGeometry(0.24, 0.28, 1.18, 10), dark, tx - 0.02, 1.98, tz - 0.82, tryaw)
  add(new T.CylinderGeometry(0.25, 0.25, 0.22, 10), ochre, tx - 0.02, 2.32, tz - 0.82, tryaw)
  add(new T.CylinderGeometry(0.05, 0.07, 1.65, 6), steel, tx + 0.02, 2.75, tz + 0.55)
  // Utility launch port side of pier.
  add(new T.BoxGeometry(1.2, 0.58, 3.6), steel, -2.9, 0.35, 11.8, -0.1)
  add(new T.BoxGeometry(0.86, 0.52, 1.35), plasterB, -2.92, 0.82, 11.55, -0.1)
  add(new T.BoxGeometry(0.9, 0.18, 0.65), windowDark, -2.92, 0.88, 11.68, -0.1)

  if (withVillage) {
    // 6. Two riveted naval fuel oil storage tanks with conical steel roofs & piping.
    for (const [fx, fz] of [
      [8.2, -1.8],
      [8.4, -5.8],
    ]) {
      add(new T.CylinderGeometry(1.9, 1.95, 2.7, 16), tankSteel, fx, 3.4, fz)
      add(new T.CylinderGeometry(1.96, 1.96, 0.14, 16), dark, fx, 4.72, fz)
      add(new T.ConeGeometry(2.02, 0.65, 16), steel, fx, 5.1, fz)
      add(new T.CylinderGeometry(0.14, 0.14, 2.6, 8), dark, fx - 1.5, 3.2, fz + 1.5)
    }
    // Surface pipe rack running from tanks toward the quay.
    add(new T.BoxGeometry(6.8, 0.2, 0.22), dark, 4.8, 2.28, -1.4)

    // 7. Large corrugated steel naval supply warehouse / repair shed (real gable roof).
    add(new T.BoxGeometry(8.6, 3.0, 4.6), plasterC, -5.2, 3.55, -0.8)
    add(new T.BoxGeometry(9.0, 0.32, 0.9), coping, -5.2, 2.15, 1.75) // loading apron
    for (const dx of [-7.5, -5.2, -2.9]) {
      add(new T.BoxGeometry(1.55, 1.9, 0.12), dark, dx, 3.0, 1.52)
    }
    addGableRoof(8.6, 4.6, 1.85, slate, plasterC, -5.2, 5.05, -0.8)
    // Ridge skylight monitor & steel vents.
    add(new T.BoxGeometry(5.8, 0.45, 0.85), windowDark, -5.2, 6.82, -0.8)
    add(new T.BoxGeometry(6.0, 0.14, 1.05), steel, -5.2, 7.08, -0.8)
    add(new T.CylinderGeometry(0.22, 0.22, 0.95, 8), dark, -8.2, 5.9, -2.0)

    // 8. Two-story port master / signal station with timber balcony & signal mast.
    add(new T.BoxGeometry(3.8, 3.6, 3.2), plasterA, 3.6, 3.85, -1.5)
    add(new T.BoxGeometry(4.0, 0.16, 1.1), timber, 3.6, 3.9, 0.45)
    add(new T.BoxGeometry(4.0, 0.12, 0.1), dark, 3.6, 4.35, 0.96)
    for (const wx of [2.55, 3.6, 4.65]) {
      add(new T.BoxGeometry(0.55, 0.72, 0.1), windowDark, wx, 4.65, 0.12)
      add(new T.BoxGeometry(0.55, 0.68, 0.1), windowDark, wx, 3.0, 0.12)
    }
    addGableRoof(3.8, 3.2, 1.35, slate, plasterA, 3.6, 5.65, -1.5)
    // Signal mast & yardarm.
    add(new T.CylinderGeometry(0.08, 0.14, 4.4, 8), steel, 4.9, 7.6, -1.2)
    add(new T.BoxGeometry(2.4, 0.08, 0.08), steel, 4.9, 9.0, -1.2)

    // 9. Stone retaining terrace road & coastal village houses stepped gently up slope.
    add(new T.BoxGeometry(24, 2.2, 5.8), granite, 0, 2.4, -7.8)
    add(new T.BoxGeometry(23.5, 0.24, 5.2), coping, 0, 3.55, -7.8)
    // Lower terrace houses.
    addHouse(4.2, 2.6, 3.1, 1.3, plasterA, terracotta, -8.8, 3.6, -7.2, 0.08)
    addHouse(3.8, 3.1, 3.0, 1.35, plasterB, slate, -3.8, 3.6, -7.8, -0.04)
    addHouse(4.4, 2.7, 3.2, 1.4, plasterA, terracotta, 1.4, 3.6, -7.5, 0.05)
    addHouse(3.5, 2.5, 2.8, 1.2, plasterC, slate, 6.2, 3.8, -9.2, -0.14)
    // Upper terrace houses nestled behind.
    add(new T.BoxGeometry(19, 2.6, 5.2), granite, -1.0, 3.9, -12.6)
    addHouse(4.0, 2.7, 3.0, 1.35, plasterB, terracotta, -6.5, 5.2, -12.0, 0.12)
    addHouse(4.6, 3.2, 3.2, 1.45, plasterA, slate, -1.2, 5.2, -12.5, -0.05)
    addHouse(3.8, 2.5, 2.9, 1.25, plasterC, terracotta, 3.9, 5.3, -12.2, 0.09)
    addHouse(3.6, 2.6, 2.8, 1.3, plasterA, slate, -3.6, 6.8, -15.6, -0.08)
  }

  const group = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }),
  )
  group.position.set(cx, 0, cz)
  group.rotation.y = yaw
  parent.add(group)
  return group
}

function beacon(scene: T.Object3D, at: [number, number, number]) {
  const parts: T.BufferGeometry[] = []
  const red = 0xb33a29,
    white = 0xeae6d7,
    slate = 0x273b47
  function add(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
  ) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.translate(x, y, z)
    const col = new T.Color(c),
      values = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) col.toArray(values, i)
    geo.setAttribute('color', new T.BufferAttribute(values, 3))
    parts.push(geo)
  }
  for (let i = 0; i < 4; i++)
    add(
      new T.CylinderGeometry(2.24 - 0.24 * i, 2.48 - 0.24 * i, 3.6, 16),
      i === 2 ? red : white,
      0,
      -0.2 + i * 3.6,
      0,
    )
  add(new T.CylinderGeometry(2, 1.65, 0.7, 16), slate, 0, 12.7, 0)
  add(new T.CylinderGeometry(1.14, 1.14, 1.9, 12), 0xffda7b, 0, 13.9, 0)
  add(new T.ConeGeometry(1.68, 1.5, 12), red, 0, 15.57, 0)
  for (let i = 0; i < 8; i++)
    add(
      new T.BoxGeometry(0.12, 2, 0.12),
      slate,
      1.15 * Math.cos((i * Math.PI) / 4),
      13.9,
      1.15 * Math.sin((i * Math.PI) / 4),
    )
  add(new T.BoxGeometry(5, 4, 4), white, -4, 1, 0)
  add(new T.CylinderGeometry(0, 4.2, 2.3, 4).rotateY(0.785), red, -4, 4, 0)
  const tower = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true }),
  )
  tower.position.set(...at)
  scene.add(tower)
}
