import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DUEL_ISLANDS, islandEval, type IslandDef, type Mode } from './sim'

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
) {
  const trees: number[][] = [],
    boulders: number[][] = []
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
          Math.max(Math.abs(x), Math.abs(z)) < 400
        )
          trees.push([x, y, z, 0.6 + rng() * 1.02])
        if (Math.abs(y) < 1.2 && rng() < 0.066 * stride)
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
        target.add(new T.Mesh(g, rockMat))
      }
    }
  function scatter(list: number[][], tree: boolean) {
    if (!list.length) return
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
  }
  scatter(trees, true)
  scatter(boulders, false)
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
        altitude =
          Math.pow(Math.max(0, 1 - ev.normDist), 0.78) *
            isl.h *
            (0.64 + 0.44 * rock) +
          0.6 * (rock - 0.5)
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

  const shoreTraining = makeShoreTexture(heightsOuter)
  const shoreDuel = makeShoreTexture(heightsDuel)

  const fog = { value: 0 }
  const weatherFog = { value: 0 }
  const weatherStorm = { value: 0 }
  const rockMat = new T.ShaderMaterial({
    uniforms: { dusk: fog, weatherFog, weatherStorm },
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
  uniform float dusk,weatherFog,weatherStorm;varying vec3 world,nrm;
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
    float range=length(cameraPosition-world);
    float density=.00225+weatherFog*.0029+weatherStorm*.0017;
    float haze=1.-exp(-pow(range*density,2.)*.70);
    haze+=.09*exp(-max(0.,height)*.08);
    haze*=1.-smoothstep(175.,490.,cameraPosition.y)*.8;
    vec3 mist=mix(vec3(.70,.826,.895),vec3(.81,.53,.48),dusk);
    mist=mix(mist,vec3(.78,.83,.85),weatherFog*.65);
    mist=mix(mist,vec3(.31,.38,.45),weatherStorm*.78);
    gl_FragColor=vec4(mix(base,mist,clamp(haze,.0,.99)),1.);
  }`,
  })
  const leaves = rockMat.clone()
  leaves.defines = { LEAVES: 1 }
  leaves.uniforms = rockMat.uniforms

  let lighthouse: [number, number, number] = [0, 0, 0],
    best = Infinity
  buildMeshPatches(
    scene,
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
  if (Number.isFinite(best)) beacon(scene, lighthouse)
  // Scenic outer harbor & village tucked in the cove near the lighthouse.
  buildHarbor(scene, 78, -262, 0.25, true)

  // Inner duel islands + harbor/village toggled strictly in duel mode.
  const duelGroup = new T.Group()
  duelGroup.visible = false
  buildMeshPatches(
    duelGroup,
    heightsDuel,
    rockMat,
    leaves,
    detail,
    random(9917),
    (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 210,
  )
  const harborIsl = DUEL_ISLANDS.find((i) => i.harbor)
  if (harborIsl) {
    // Anchor the harbor on the NW-facing calm bay side of the SE island facing open water.
    const hx = harborIsl.x - 24
    const hz = harborIsl.z - 22
    const yaw = Math.atan2(-hx, -hz)
    buildHarbor(duelGroup, hx, hz, yaw, true)
  }
  scene.add(duelGroup)

  return {
    shoreTraining,
    shoreDuel,
    fog,
    weatherFog,
    weatherStorm,
    setMode: (mode: Mode) => {
      duelGroup.visible = mode === 'duel'
    },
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
  ) {
    const geo = g.index ? g.toNonIndexed() : g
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
  const stone = 0x8f8c84,
    wood = 0x7c5a3c,
    dark = 0x323b42,
    cream = 0xe7dfd0,
    red = 0xb94c38,
    slate = 0x41596a,
    blue = 0x396b85,
    craneRed = 0xc84e36

  // Stone quay & wooden pier pilings extending out into the harbor water.
  add(new T.BoxGeometry(15, 2.2, 6.2), stone, 0, 0.5, 0)
  add(new T.BoxGeometry(3.4, 0.4, 10.5), wood, 0, 1.05, 7.6)
  for (const px of [-1.2, 1.2]) {
    for (let pz = 3.6; pz <= 12.2; pz += 2.15) {
      add(new T.CylinderGeometry(0.18, 0.2, 2.6, 8), dark, px, 0.0, pz)
    }
  }
  // Red-white cargo crane on the quay.
  add(new T.BoxGeometry(1.4, 1.1, 1.4), dark, 4.2, 2.1, 1.6)
  add(new T.BoxGeometry(0.45, 3.8, 0.45), craneRed, 4.2, 4.2, 1.6)
  add(new T.BoxGeometry(0.32, 0.32, 5.2), cream, 4.2, 5.8, 3.5)
  add(new T.BoxGeometry(0.1, 1.8, 0.1), dark, 4.2, 4.8, 5.8)
  // Moored small fishing boat beside the pier.
  add(new T.BoxGeometry(1.15, 0.55, 3.4), blue, 3.1, 0.38, 7.8, 0.12)
  add(new T.BoxGeometry(0.85, 0.55, 1.2), cream, 3.1, 0.85, 7.4, 0.12)
  add(new T.BoxGeometry(1.0, 0.48, 2.8), red, -2.9, 0.35, 9.2, -0.18)

  // Pier end harbor beacon.
  add(new T.CylinderGeometry(0.28, 0.36, 1.8, 10), cream, -1.1, 2.1, 12.1)
  add(new T.CylinderGeometry(0.26, 0.26, 0.42, 10), 0xffcf66, -1.1, 3.1, 12.1)

  if (withVillage) {
    // Harbor warehouse.
    add(new T.BoxGeometry(5.6, 2.6, 3.6), cream, -3.4, 2.8, -0.8)
    add(
      new T.CylinderGeometry(0, 3.7, 1.5, 4).rotateY(Math.PI / 4),
      slate,
      -3.4,
      4.8,
      -0.8,
    )
    // Cozy colorful coastal cottages tucked behind the quay.
    const houses: [number, number, number, number][] = [
      [-6.5, 2.4, -6.2, red],
      [-2.2, 2.9, -7.4, blue],
      [2.6, 2.5, -6.6, slate],
      [6.4, 2.2, -5.2, red],
      [0.6, 3.6, -11.2, red],
    ]
    for (const [hx, hy, hz, roof] of houses) {
      add(new T.BoxGeometry(3.2, 2.3, 2.6), cream, hx, hy, hz, 0.1 * hx)
      add(
        new T.CylinderGeometry(0, 2.25, 1.2, 4).rotateY(Math.PI / 4),
        roof,
        hx,
        hy + 1.65,
        hz,
        0.1 * hx,
      )
      add(new T.BoxGeometry(0.65, 0.9, 0.12), dark, hx, hy - 0.35, hz + 1.32)
    }
  }

  const group = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
  )
  group.position.set(cx, 0, cz)
  group.rotation.y = yaw
  parent.add(group)
}

function beacon(scene: T.Scene, at: [number, number, number]) {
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
