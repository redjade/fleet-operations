import * as T from 'three'
import { seaHeight, seaState, type Weather } from './sea'
import {
  SMOKE_DURATION,
  TORP_SPEED,
  type Boat,
  type Smoke,
  type Torpedo,
  type World,
} from './sim'

const MAX_TORP = 32
const WAKE_SEGS = 16
const WAKE_STRIDE = WAKE_SEGS + 1
const VERTS_PER_WAKE = WAKE_STRIDE * 3
const INDICES_PER_WAKE = WAKE_SEGS * 12
const RESOLVE_TTL = 0.65
const MAX_TRAIL_LEN = 74

const WIND_X = -0.917
const WIND_Z = 0.4
const GOLDEN_ANGLE = 2.39996323

const fract = (x: number) => x - Math.floor(x)
const random = (i: number) => fract(Math.sin(i * 873.23 + 1.113) * 3289.31)
const sat = (a: number) => (a < 0 ? 0 : a > 1 ? 1 : a)
const clampVal = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v
const smoothstep = (e0: number, e1: number, x: number) => {
  const u = sat((x - e0) / (e1 - e0))
  return u * u * (3 - 2 * u)
}

type WeatherMood = {
  dusk: number
  fogAmt: number
  storm: number
  typhoon: number
  flash: number
  windLean: number
  hazeR: number
  hazeG: number
  hazeB: number
  hazeNear: number
  hazeFar: number
}

function evalMood(
  dusk: boolean,
  weather: Weather,
  flash: number,
  out: WeatherMood,
) {
  const d = dusk ? 1 : 0
  const fogAmt = weather === 'fog' ? 1 : 0
  const typhoon = weather === 'typhoon' ? 1 : 0
  const storm = weather === 'storm' || typhoon ? 1 : 0
  out.dusk = d
  out.fogAmt = fogAmt
  out.storm = storm
  out.typhoon = typhoon
  out.flash = flash
  out.windLean = typhoon ? 2.6 : storm ? 1.75 : fogAmt ? 0.55 : 1.0

  // Match sea.ts marine horizon haze palette.
  let r = 0.86 * (1 - d) + 0.86 * d
  let g = 0.933 * (1 - d) + 0.55 * d
  let b = 0.975 * (1 - d) + 0.43 * d
  if (fogAmt) {
    r = r + (0.78 - r) * 0.7
    g = g + (0.83 - g) * 0.7
    b = b + (0.86 - b) * 0.7
  }
  if (storm) {
    r = r + (0.3 - r) * 0.82
    g = g + (0.36 - g) * 0.82
    b = b + (0.42 - b) * 0.82
  }
  if (typhoon) {
    r = r + (0.18 - r) * 0.65
    g = g + (0.24 - g) * 0.65
    b = b + (0.3 - b) * 0.65
  }
  out.hazeR = Math.min(1, r + 0.42 * flash * 0.45)
  out.hazeG = Math.min(1, g + 0.5 * flash * 0.45)
  out.hazeB = Math.min(1, b + 0.62 * flash * 0.45)
  out.hazeNear = 95 + (36 - 95) * fogAmt
  const farFactor = Math.max(fogAmt, storm * 0.55, typhoon * 0.72)
  out.hazeFar = 795 + (245 - 795) * farFactor
}

const GLSL_NOISE = `
float hash21(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float vnoise(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(
    mix(hash21(a),hash21(a+vec2(1.,0.)),b.x),
    mix(hash21(a+vec2(0.,1.)),hash21(a+1.),b.x),
    b.y
  );
}
`

function createTorpedoBodies(scene: T.Scene) {
  const hullGeo = new T.CylinderGeometry(0.18, 0.115, 2.05, 10)
  hullGeo.rotateZ(-Math.PI / 2)
  hullGeo.translate(-0.22, 0, 0)

  const tipGeo = new T.SphereGeometry(0.185, 10, 8)
  tipGeo.scale(2.35, 1.0, 1.0)
  tipGeo.translate(0.82, 0, 0)

  const hullMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.52,
  })
  const tipMat = new T.MeshBasicMaterial({
    color: 0xffffff,
  })

  const hulls = new T.InstancedMesh(hullGeo, hullMat, MAX_TORP)
  const tips = new T.InstancedMesh(tipGeo, tipMat, MAX_TORP)
  hulls.frustumCulled = false
  tips.frustumCulled = false
  hulls.visible = false
  tips.visible = false
  hulls.renderOrder = 3
  tips.renderOrder = 3

  const initCol = new T.Color(0x4b5a64)
  const initMat = new T.Matrix4()
  for (let i = 0; i < MAX_TORP; i++) {
    hulls.setMatrixAt(i, initMat)
    hulls.setColorAt(i, initCol)
    tips.setMatrixAt(i, initMat)
    tips.setColorAt(i, initCol)
  }
  hulls.count = 0
  tips.count = 0
  scene.add(hulls, tips)

  const friendlyHull = new T.Color(0x3e525d)
  const hostileHull = new T.Color(0x383d42)
  const friendlyTip = new T.Color(0xc5dbe3)
  const hostileTip = new T.Color(0xff6e1a)
  const tmpMat = new T.Matrix4()
  const tmpPos = new T.Vector3()
  const tmpQuat = new T.Quaternion()
  const tmpEuler = new T.Euler(0, 0, 0, 'YXZ')
  const tmpScale = new T.Vector3()
  let count = 0

  return {
    add(
      x: number,
      y: number,
      z: number,
      yaw: number,
      pitch: number,
      scale: number,
      hostile: boolean,
    ) {
      if (count >= MAX_TORP) return
      tmpPos.set(x, y, z)
      tmpEuler.set(0, -yaw, pitch, 'YXZ')
      tmpQuat.setFromEuler(tmpEuler)
      tmpScale.set(scale, scale, scale)
      tmpMat.compose(tmpPos, tmpQuat, tmpScale)
      hulls.setMatrixAt(count, tmpMat)
      tips.setMatrixAt(count, tmpMat)
      hulls.setColorAt(count, hostile ? hostileHull : friendlyHull)
      tips.setColorAt(count, hostile ? hostileTip : friendlyTip)
      count++
    },
    flush() {
      hulls.count = count
      tips.count = count
      hulls.visible = count > 0
      tips.visible = count > 0
      if (count > 0) {
        hulls.instanceMatrix.needsUpdate = true
        tips.instanceMatrix.needsUpdate = true
        if (hulls.instanceColor) hulls.instanceColor.needsUpdate = true
        if (tips.instanceColor) tips.instanceColor.needsUpdate = true
      }
      count = 0
    },
    reset() {
      count = 0
      hulls.count = 0
      tips.count = 0
      hulls.visible = false
      tips.visible = false
    },
    dispose() {
      hullGeo.dispose()
      tipGeo.dispose()
      hullMat.dispose()
      tipMat.dispose()
      scene.remove(hulls, tips)
    },
  }
}

function createHostileMarkers(scene: T.Scene) {
  // Sleek forward-pointing double chevron on XZ plane (+X = forward).
  const basePos = new Float32Array([
    // Outer chevron (left wing)
    2.45, 0, 0.0, 1.9, 0, 0.0, 0.55, 0, -1.55, 1.9, 0, 0.0, 0.55, 0, -1.05,
    0.55, 0, -1.55,
    // Outer chevron (right wing)
    2.45, 0, 0.0, 0.55, 0, 1.55, 1.9, 0, 0.0, 1.9, 0, 0.0, 0.55, 0, 1.55, 0.55,
    0, 1.05,
    // Subtle inner chevron (left wing)
    0.65, 0, 0.0, 0.25, 0, 0.0, -0.7, 0, -0.95, 0.25, 0, 0.0, -0.7, 0, -0.58,
    -0.7, 0, -0.95,
    // Subtle inner chevron (right wing)
    0.65, 0, 0.0, -0.7, 0, 0.95, 0.25, 0, 0.0, 0.25, 0, 0.0, -0.7, 0, 0.95,
    -0.7, 0, 0.58,
  ])

  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(basePos, 3))
  const aPose = new T.InstancedBufferAttribute(
    new Float32Array(MAX_TORP * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const aDir = new T.InstancedBufferAttribute(
    new Float32Array(MAX_TORP * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('aPose', aPose)
  geo.setAttribute('aDir', aDir)

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 aPose;
      attribute vec4 aDir;
      varying float vAlpha;
      varying float vFwd;
      void main(){
        vec2 p=position.xz*aPose.w;
        vec2 r=vec2(p.x*aDir.x-p.y*aDir.y, p.x*aDir.y+p.y*aDir.x);
        vec3 wp=vec3(aPose.x+r.x, aPose.y, aPose.z+r.y);
        vAlpha=aDir.z;
        vFwd=smoothstep(-0.8, 2.4, position.x);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vFwd;
      void main(){
        vec3 col=mix(vec3(1.0,0.44,0.12), vec3(1.0,0.74,0.34), vFwd);
        gl_FragColor=vec4(col, vAlpha*(0.68+0.32*vFwd));
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 6
  scene.add(mesh)
  let count = 0

  return {
    add(
      x: number,
      y: number,
      z: number,
      scale: number,
      dx: number,
      dz: number,
      alpha: number,
    ) {
      if (count >= MAX_TORP || alpha <= 0.01) return
      aPose.setXYZW(count, x, y, z, scale)
      aDir.setXYZW(count, dx, dz, alpha, 0)
      count++
    },
    flush() {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count > 0) {
        for (const attr of [aPose, aDir]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, count * 4)
          attr.needsUpdate = true
        }
      }
      count = 0
    },
    reset() {
      count = 0
      geo.instanceCount = 0
      mesh.visible = false
    },
    dispose() {
      geo.dispose()
      mat.dispose()
      scene.remove(mesh)
    },
  }
}

function createTorpedoWakes(scene: T.Scene) {
  const maxVerts = MAX_TORP * VERTS_PER_WAKE
  const maxIndices = MAX_TORP * INDICES_PER_WAKE
  const posArr = new Float32Array(maxVerts * 3)
  const uvArr = new Float32Array(maxVerts * 2)
  const metaArr = new Float32Array(maxVerts * 4)
  const idxArr = new Uint16Array(maxIndices)

  let ptr = 0
  for (let t = 0; t < MAX_TORP; t++) {
    const base = t * VERTS_PER_WAKE
    for (let s = 0; s < WAKE_SEGS; s++) {
      const r0 = base + s * 3
      const r1 = base + (s + 1) * 3
      // Left-center quad
      idxArr[ptr++] = r0
      idxArr[ptr++] = r1
      idxArr[ptr++] = r0 + 1
      idxArr[ptr++] = r0 + 1
      idxArr[ptr++] = r1
      idxArr[ptr++] = r1 + 1
      // Center-right quad
      idxArr[ptr++] = r0 + 1
      idxArr[ptr++] = r1 + 1
      idxArr[ptr++] = r0 + 2
      idxArr[ptr++] = r0 + 2
      idxArr[ptr++] = r1 + 1
      idxArr[ptr++] = r1 + 2
    }
  }

  const geo = new T.BufferGeometry()
  const posAttr = new T.BufferAttribute(posArr, 3).setUsage(T.DynamicDrawUsage)
  const uvAttr = new T.BufferAttribute(uvArr, 2).setUsage(T.DynamicDrawUsage)
  const metaAttr = new T.BufferAttribute(metaArr, 4).setUsage(
    T.DynamicDrawUsage,
  )
  geo.setAttribute('position', posAttr)
  geo.setAttribute('aUv', uvAttr)
  geo.setAttribute('aMeta', metaAttr)
  geo.setIndex(new T.BufferAttribute(idxArr, 1))
  geo.setDrawRange(0, 0)

  const uniforms = {
    uTime: { value: 0 },
    uDusk: { value: 0 },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
    uHazeCol: { value: new T.Color(0xc6deec) },
    uHazeRange: { value: new T.Vector2(95, 795) },
  }

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      attribute vec2 aUv;
      attribute vec4 aMeta;
      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWorld;
      void main(){
        vUv=aUv;
        vMeta=aMeta;
        vWorld=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:
      GLSL_NOISE +
      `
      uniform float uTime, uDusk, uStorm, uFlash;
      uniform vec3 uHazeCol;
      uniform vec2 uHazeRange;
      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWorld;

      void main(){
        float d=vUv.x;
        float v=vUv.y;
        float trailLen=max(0.5, vMeta.x);
        float halfW=vMeta.y;
        float seed=vMeta.z;
        float lat=abs(v)*halfW;
        float u=clamp(d/trailLen, 0.0, 1.0);

        mat2 r1=mat2(0.866,-0.5,0.5,0.866);
        mat2 r2=mat2(-0.423,0.906,-0.906,-0.423);
        vec2 wp=vWorld.xz;
        float n1=vnoise(r1*wp*0.78+vec2(0.08,-0.05)*uTime+seed);
        float n2=vnoise(r2*wp*2.05-vec2(0.12,0.09)*uTime+seed*2.1);
        float n3=vnoise(r1*wp*4.2+vec2(0.18,0.14)*uTime+seed*3.7);
        float lace=n1*0.52+n2*0.33+n3*0.15;

        // Crisp breaking foam right at torpedo bow.
        float bowCap=exp(-d*0.62)*exp(-lat*lat*2.1)*(0.78+0.32*n2);

        // Diverging frothy V-wake arms peeling back from nose.
        float vTrack=0.22+d*0.215;
        float vWobble=(n1-0.5)*(0.26+d*0.032);
        float vDist=abs(lat-vTrack+vWobble);
        float vWidth=0.26+d*0.036;
        float vEnv=smoothstep(0.15, 1.4, d)*(1.0-smoothstep(9.5, 25.0, d));
        float vArm=(1.0-smoothstep(0.04, vWidth, vDist))*vEnv*(0.42+0.78*smoothstep(0.24, 0.72, lace));

        // Straight aerated bubble stream trailing dead-straight behind torpedo.
        float tailFade=(1.0-smoothstep(0.45, 1.0, u))*(1.0-smoothstep(44.0, ${MAX_TRAIL_LEN.toFixed(1)}, d));
        float coreW=0.42+d*0.021;
        float coreDist=lat+(n2-0.5)*(0.20+d*0.011);
        float coreShape=1.0-smoothstep(coreW*0.20, coreW*1.48, coreDist);
        float bubbleBreak=smoothstep(0.20+u*0.28, 0.72, lace);
        float bubbleTrail=coreShape*tailFade*(0.36+0.88*bubbleBreak);

        // Aerated subsurface turquoise-cyan wash flanking the bubble stream.
        float washShape=1.0-smoothstep(coreW*0.35, coreW*2.25, lat);
        float wash=max(washShape*tailFade*(0.32+0.68*n1)*0.56, vArm*0.42);

        float edgeFade=1.0-smoothstep(0.75, 1.0, abs(v));
        float headFade=smoothstep(-0.15, 0.38, d);
        float foam=clamp((bowCap*1.12+vArm*0.92+bubbleTrail*0.96)*edgeFade, 0.0, 1.0);
        float alpha=clamp(max(foam*0.92, wash*edgeFade*0.64)*headFade, 0.0, 0.94);
        if(alpha<0.01) discard;

        vec3 whitecap=mix(vec3(0.90,0.975,1.0), vec3(0.97,0.77,0.63), uDusk);
        whitecap=mix(whitecap, vec3(0.76,0.82,0.86), uStorm*0.56);
        whitecap+=vec3(0.22,0.28,0.36)*uFlash;
        vec3 turqCol=mix(vec3(0.20,0.70,0.74), vec3(0.18,0.44,0.48), uStorm*0.58);
        turqCol=mix(turqCol, turqCol*vec3(0.84,0.72,0.74), uDusk*0.55);

        vec3 col=mix(turqCol, whitecap, clamp(foam*1.15, 0.0, 1.0));
        vec3 eye=cameraPosition-vWorld;
        float distCam=length(eye);
        float vy=eye.y/max(0.001, distCam);
        float haze=smoothstep(uHazeRange.x, uHazeRange.y, distCam*max(0.10, 1.0-vy*vy));
        col=mix(col, uHazeCol, haze*0.85);
        gl_FragColor=vec4(col, alpha*(1.0-haze*0.35));
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 3
  scene.add(mesh)

  let activeCount = 0

  return {
    addWake(
      torp: Torpedo,
      dx: number,
      dz: number,
      trailLen: number,
      t: number,
      weather: Weather,
      mode: World['mode'],
      camDist: number,
      seed: number,
    ) {
      if (activeCount >= MAX_TORP || trailLen <= 0.15) return
      const px = -dz
      const pz = dx
      const isRough = weather === 'storm' || weather === 'typhoon'
      const baseLift =
        0.13 + (isRough ? 0.16 : 0.03) + Math.min(0.68, camDist * 0.0018)
      const vBase = activeCount * VERTS_PER_WAKE

      const noseLead = Math.min(0.95, trailLen * 0.45)
      const headX = torp.x + dx * noseLead
      const headZ = torp.z + dz * noseLead

      for (let s = 0; s < WAKE_STRIDE; s++) {
        const uLin = s / WAKE_SEGS
        const dist = Math.pow(uLin, 1.32) * trailLen
        const cx = headX - dx * dist
        const cz = headZ - dz * dist
        const halfW =
          0.74 + Math.min(dist, 22) * 0.24 + Math.max(0, dist - 22) * 0.045
        const st = seaState(cx, cz, t, weather, mode)
        const slopePerp = st.slopeX * px + st.slopeZ * pz
        const yOffEdge = clampVal(slopePerp * halfW, -1.6, 1.6)
        const cy = st.y + baseLift

        for (let k = 0; k < 3; k++) {
          const side = k - 1 // -1, 0, +1
          const vi = vBase + s * 3 + k
          const p3 = vi * 3
          posArr[p3] = cx + px * halfW * side
          posArr[p3 + 1] = cy + yOffEdge * side
          posArr[p3 + 2] = cz + pz * halfW * side

          const u2 = vi * 2
          uvArr[u2] = dist
          uvArr[u2 + 1] = side

          const m4 = vi * 4
          metaArr[m4] = trailLen
          metaArr[m4 + 1] = halfW
          metaArr[m4 + 2] = seed
          metaArr[m4 + 3] = torp.age
        }
      }
      activeCount++
    },
    flush(t: number, mood: WeatherMood) {
      mesh.visible = activeCount > 0
      geo.setDrawRange(0, activeCount * INDICES_PER_WAKE)
      if (activeCount > 0) {
        const vCount = activeCount * VERTS_PER_WAKE
        posAttr.clearUpdateRanges()
        posAttr.addUpdateRange(0, vCount * 3)
        posAttr.needsUpdate = true
        uvAttr.clearUpdateRanges()
        uvAttr.addUpdateRange(0, vCount * 2)
        uvAttr.needsUpdate = true
        metaAttr.clearUpdateRanges()
        metaAttr.addUpdateRange(0, vCount * 4)
        metaAttr.needsUpdate = true
      }
      uniforms.uTime.value = t
      uniforms.uDusk.value = mood.dusk
      uniforms.uStorm.value = mood.storm
      uniforms.uFlash.value = mood.flash
      uniforms.uHazeCol.value.setRGB(mood.hazeR, mood.hazeG, mood.hazeB)
      uniforms.uHazeRange.value.set(mood.hazeNear, mood.hazeFar)
      activeCount = 0
    },
    reset() {
      activeCount = 0
      geo.setDrawRange(0, 0)
      mesh.visible = false
    },
    dispose() {
      geo.dispose()
      mat.dispose()
      scene.remove(mesh)
    },
  }
}

function createImpactRipples(scene: T.Scene) {
  const quad = new T.PlaneGeometry(2, 2)
  quad.rotateX(-Math.PI / 2)
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(quad.index)
  geo.setAttribute('position', quad.attributes.position)

  const aPose = new T.InstancedBufferAttribute(
    new Float32Array(MAX_TORP * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const aState = new T.InstancedBufferAttribute(
    new Float32Array(MAX_TORP * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('aPose', aPose)
  geo.setAttribute('aState', aState)

  const uniforms = {
    uDusk: { value: 0 },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
  }

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      attribute vec4 aPose;
      attribute vec4 aState;
      varying vec2 vLocal;
      varying vec4 vState;
      void main(){
        vLocal=position.xz;
        vState=aState;
        vec3 wp=aPose.xyz+position*aPose.w;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }
    `,
    fragmentShader:
      GLSL_NOISE +
      `
      uniform float uDusk, uStorm, uFlash;
      varying vec2 vLocal;
      varying vec4 vState;
      void main(){
        float r=length(vLocal);
        if(r>1.0) discard;
        float u=vState.x;
        float isHit=vState.y;
        float seed=vState.z;
        float fade=smoothstep(0.0, 0.08, u)*(1.0-smoothstep(0.42, 1.0, u));
        float ang=atan(vLocal.y, vLocal.x+1e-5);
        float n1=vnoise(vec2(cos(ang)*3.5, sin(ang)*3.5)+r*4.2+seed);
        float n2=vnoise(vLocal*7.5-u*2.4+seed*1.7);
        float foamNoise=0.58*n1+0.42*n2;

        float rWarp=r+(foamNoise-0.5)*0.095;
        float dOuter=(rWarp-0.80)/0.105;
        float dMid=(rWarp-0.52)/0.115;
        float outerRing=exp(-dOuter*dOuter)*(0.55+0.65*foamNoise);
        float midRing=exp(-dMid*dMid)*(0.42+0.58*n2)*(0.75+0.25*isHit);
        float boil=(1.0-smoothstep(0.08, 0.56, rWarp))*(1.0-smoothstep(0.20, 0.88, u))*(0.55+0.55*foamNoise);
        float rimFade=1.0-smoothstep(0.84, 1.0, r);

        float whiteAmt=clamp((outerRing*1.05+midRing*0.72+boil*0.95)*rimFade, 0.0, 1.0);
        float turqAmt=clamp((1.0-smoothstep(0.25, 0.92, r))*0.52*rimFade, 0.0, 0.65);
        float alpha=clamp(max(whiteAmt*0.90, turqAmt*0.58)*fade, 0.0, 0.92);
        if(alpha<0.01) discard;

        vec3 white=mix(vec3(0.92,0.98,1.0), vec3(0.98,0.79,0.65), uDusk);
        white=mix(white, vec3(0.78,0.84,0.88), uStorm*0.52);
        white+=vec3(0.22,0.28,0.36)*uFlash;
        vec3 turq=mix(vec3(0.22,0.72,0.76), vec3(0.18,0.44,0.50), uStorm*0.58);
        vec3 col=mix(turq, white, clamp(whiteAmt*1.2, 0.0, 1.0));
        gl_FragColor=vec4(col, alpha);
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 3
  scene.add(mesh)
  let count = 0

  return {
    add(
      x: number,
      y: number,
      z: number,
      radius: number,
      progress: number,
      hit: boolean,
      seed: number,
    ) {
      if (count >= MAX_TORP || radius <= 0.1) return
      aPose.setXYZW(count, x, y, z, radius)
      aState.setXYZW(count, progress, hit ? 1 : 0, seed, 1)
      count++
    },
    flush(mood: WeatherMood) {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count > 0) {
        for (const attr of [aPose, aState]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, count * 4)
          attr.needsUpdate = true
        }
      }
      uniforms.uDusk.value = mood.dusk
      uniforms.uStorm.value = mood.storm
      uniforms.uFlash.value = mood.flash
      count = 0
    },
    reset() {
      count = 0
      geo.instanceCount = 0
      mesh.visible = false
    },
    dispose() {
      quad.dispose()
      geo.dispose()
      mat.dispose()
      scene.remove(mesh)
    },
  }
}

function createWaterPuffs(scene: T.Scene, capacity: number) {
  const quad = new T.PlaneGeometry(2, 2)
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(quad.index)
  geo.setAttribute('position', quad.attributes.position)

  const aPose = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const aState = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('aPose', aPose)
  geo.setAttribute('aState', aState)

  const uniforms = {
    uDusk: { value: 0 },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
  }

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec4 aPose;
      attribute vec4 aState;
      varying vec2 vP;
      varying vec4 vState;
      void main(){
        vec4 v=viewMatrix*vec4(aPose.xyz,1.);
        v.xy+=position.xy*aPose.w*vec2(1., aState.w);
        vP=position.xy;
        vState=aState;
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader:
      GLSL_NOISE +
      `
      uniform float uDusk, uStorm, uFlash;
      varying vec2 vP;
      varying vec4 vState;
      void main(){
        float d2=dot(vP,vP);
        if(d2>1.0) discard;
        float alpha=vState.x;
        float kind=vState.y;
        float seed=vState.z;
        if(kind>1.5){
          // Subtle warm-white hydraulic base glint inside hit plume.
          float g=pow(max(0.0, 1.0-sqrt(d2)), 2.4);
          gl_FragColor=vec4(vec3(1.0,0.84,0.56), alpha*g);
          return;
        }
        if(kind>0.5){
          // Crisp airborne water droplet / spray fleck.
          vec3 drop=mix(vec3(0.94,0.985,1.0), vec3(1.0,0.84,0.70), uDusk);
          drop=mix(drop, vec3(0.80,0.86,0.90), uStorm*0.48);
          drop+=vec3(0.20,0.26,0.34)*uFlash;
          gl_FragColor=vec4(drop, alpha*(1.0-smoothstep(0.06, 1.0, d2)));
          return;
        }
        // Billowing white water-column spray mist.
        vec2 q=vP*2.35+seed;
        float n=0.52*vnoise(q)+0.30*vnoise(q*2.18+3.1)+0.18*vnoise(q*4.6-1.7);
        float dens=clamp(1.0-sqrt(d2)+(n-0.48)*1.12, 0.0, 1.0)*(1.0-smoothstep(0.64, 1.0, d2));
        vec3 baseCol=mix(vec3(0.70,0.86,0.91), vec3(1.0,1.0,1.0), clamp(n*0.85+0.25*vP.y+0.12, 0.0, 1.0));
        baseCol*=mix(vec3(1.0), vec3(1.0,0.83,0.77), uDusk);
        baseCol=mix(baseCol, baseCol*vec3(0.80,0.85,0.89), uStorm*0.58);
        baseCol+=vec3(0.20,0.26,0.34)*uFlash;
        gl_FragColor=vec4(baseCol, alpha*smoothstep(0.02, 0.62, dens));
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 5
  scene.add(mesh)
  let count = 0

  return {
    add(
      x: number,
      y: number,
      z: number,
      r: number,
      opacity: number,
      kind: number,
      seed: number,
      aspect = 1,
    ) {
      if (count >= capacity || opacity <= 0.004 || r <= 0.01) return
      aPose.setXYZW(count, x, y, z, r)
      aState.setXYZW(count, opacity, kind, seed, aspect)
      count++
    },
    flush(mood: WeatherMood) {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count > 0) {
        for (const attr of [aPose, aState]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, count * 4)
          attr.needsUpdate = true
        }
      }
      uniforms.uDusk.value = mood.dusk
      uniforms.uStorm.value = mood.storm
      uniforms.uFlash.value = mood.flash
      count = 0
    },
    reset() {
      count = 0
      geo.instanceCount = 0
      mesh.visible = false
    },
    dispose() {
      quad.dispose()
      geo.dispose()
      mat.dispose()
      scene.remove(mesh)
    },
  }
}

function createSmokeScreen(scene: T.Scene, capacity: number) {
  const quad = new T.PlaneGeometry(2, 2)
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(quad.index)
  geo.setAttribute('position', quad.attributes.position)

  const aPose = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const aState = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 4),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('aPose', aPose)
  geo.setAttribute('aState', aState)

  const uniforms = {
    uDusk: { value: 0 },
    uFog: { value: 0 },
    uStorm: { value: 0 },
    uTyphoon: { value: 0 },
    uFlash: { value: 0 },
    uHazeCol: { value: new T.Color(0xc6deec) },
    uHazeRange: { value: new T.Vector2(95, 795) },
  }

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec4 aPose;
      attribute vec4 aState;
      varying vec2 vP;
      varying vec4 vState;
      varying vec3 vSunView;
      varying vec3 vWorld;
      varying float vCamDist;
      void main(){
        vec4 v=viewMatrix*vec4(aPose.xyz, 1.);
        vCamDist=-v.z;
        // Gentle horizontal wind-shear billboard shape for realistic naval smoke curtains.
        vec2 q=position.xy*aPose.w*vec2(1., aState.w);
        v.xy+=q;
        vP=position.xy;
        vState=aState;
        vWorld=aPose.xyz;
        vSunView=normalize((viewMatrix*vec4(0.82, 0.265, -0.56, 0.0)).xyz);
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader:
      GLSL_NOISE +
      `
      uniform float uDusk, uFog, uStorm, uTyphoon, uFlash;
      uniform vec3 uHazeCol;
      uniform vec2 uHazeRange;
      varying vec2 vP;
      varying vec4 vState;
      varying vec3 vSunView;
      varying vec3 vWorld;
      varying float vCamDist;

      float smokeFbm(vec2 p){
        mat2 r=mat2(1.56,-1.18,1.18,1.56);
        float s=0.54*vnoise(p);
        p=r*p+vec2(11.3, 19.7);
        s+=0.30*vnoise(p);
        p=r*p+vec2(-15.1, 7.4);
        s+=0.16*vnoise(p);
        return s;
      }

      void main(){
        float d2=dot(vP, vP);
        if(d2>1.0) discard;

        float baseAlpha=vState.x;
        float shadeBias=vState.y;
        float scrollSeed=vState.z;

        // Soft horizontally elongated procedural smoke billows.
        vec2 q=vP*vec2(1.55, 2.15)+vec2(scrollSeed, scrollSeed*0.37);
        float billow=smokeFbm(q);
        float radial=1.0-smoothstep(0.06, 1.0, d2);
        float softShape=smoothstep(0.10, 0.84, radial*(0.58+0.78*billow));
        softShape*=1.0-smoothstep(0.56, 1.0, d2);

        // Soft 3D hemisphere normal for rounded cloud shading (clearly distinct from bright cyan spray).
        vec3 nrm=normalize(vec3(vP.x*0.72, vP.y*0.86, sqrt(max(0.08, 1.0-d2*0.80))));
        float ndl=clamp(dot(nrm, vSunView)*0.5+0.5, 0.0, 1.0);
        float lit=clamp(ndl*0.52+vP.y*0.20+billow*0.32+shadeBias*0.14, 0.0, 1.0);

        // Naval funnel smoke palette: warm dove-pearl lit tops, cool slate-grey shadowed core.
        vec3 shadowCol=vec3(0.41, 0.45, 0.49);
        vec3 litCol=vec3(0.84, 0.85, 0.835);
        shadowCol=mix(shadowCol, vec3(0.35, 0.31, 0.41), uDusk*(1.0-uStorm*0.65));
        litCol=mix(litCol, vec3(0.92, 0.72, 0.60), uDusk*(1.0-uStorm*0.65));
        shadowCol=mix(shadowCol, vec3(0.49, 0.53, 0.56), uFog*0.55);
        litCol=mix(litCol, vec3(0.77, 0.80, 0.82), uFog*0.55);
        shadowCol=mix(shadowCol, vec3(0.24, 0.28, 0.33), uStorm*0.78);
        litCol=mix(litCol, vec3(0.54, 0.59, 0.64), uStorm*0.75);
        shadowCol=mix(shadowCol, vec3(0.15, 0.19, 0.24), uTyphoon*0.62);
        litCol=mix(litCol, vec3(0.38, 0.44, 0.50), uTyphoon*0.58);

        vec3 col=mix(shadowCol, litCol, smoothstep(0.08, 0.94, lit));
        col+=vec3(0.22, 0.28, 0.36)*uFlash*(0.45+0.55*lit);

        // Keep smoke comfortably playable when camera approaches or looks from overhead.
        float nearFade=smoothstep(4.5, 20.0, vCamDist);
        float overheadFade=mix(1.0, 0.82, smoothstep(140.0, 420.0, cameraPosition.y));

        vec3 eye=cameraPosition-vWorld;
        float distCam=length(eye);
        float vy=eye.y/max(0.001, distCam);
        float haze=smoothstep(uHazeRange.x, uHazeRange.y, distCam*max(0.10, 1.0-vy*vy));
        col=mix(col, uHazeCol, haze*0.72);

        float alpha=baseAlpha*softShape*nearFade*overheadFade*(1.0-haze*0.28);
        if(alpha<0.006) discard;
        gl_FragColor=vec4(col, alpha);
      }
    `,
  })

  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 4
  scene.add(mesh)
  let count = 0

  return {
    add(
      x: number,
      y: number,
      z: number,
      r: number,
      opacity: number,
      shadeBias: number,
      scrollSeed: number,
      aspect: number,
    ) {
      if (count >= capacity || opacity <= 0.004 || r <= 0.05) return
      aPose.setXYZW(count, x, y, z, r)
      aState.setXYZW(count, opacity, shadeBias, scrollSeed, aspect)
      count++
    },
    flush(mood: WeatherMood) {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count > 0) {
        for (const attr of [aPose, aState]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, count * 4)
          attr.needsUpdate = true
        }
      }
      uniforms.uDusk.value = mood.dusk
      uniforms.uFog.value = mood.fogAmt
      uniforms.uStorm.value = mood.storm
      uniforms.uTyphoon.value = mood.typhoon
      uniforms.uFlash.value = mood.flash
      uniforms.uHazeCol.value.setRGB(mood.hazeR, mood.hazeG, mood.hazeB)
      uniforms.uHazeRange.value.set(mood.hazeNear, mood.hazeFar)
      count = 0
    },
    reset() {
      count = 0
      geo.instanceCount = 0
      mesh.visible = false
    },
    dispose() {
      quad.dispose()
      geo.dispose()
      mat.dispose()
      scene.remove(mesh)
    },
  }
}

// Fixed-size zero-allocation tracker for stable deterministic seeds on drifting Smoke entries.
const SEED_SLOTS = 32
function createSmokeSeedTracker() {
  const slotFrom = new Int32Array(SEED_SLOTS).fill(-1)
  const slotSpawnT = new Float64Array(SEED_SLOTS)
  const slotLastX = new Float32Array(SEED_SLOTS)
  const slotLastZ = new Float32Array(SEED_SLOTS)
  const slotSeed = new Float32Array(SEED_SLOTS)
  const slotUsed = new Uint8Array(SEED_SLOTS)
  let nextSeedId = 1

  function beginFrame(worldTime: number) {
    for (let i = 0; i < SEED_SLOTS; i++) {
      slotUsed[i] = 0
      if (
        slotFrom[i] >= 0 &&
        (worldTime - slotSpawnT[i] > SMOKE_DURATION + 2 ||
          worldTime < slotSpawnT[i] - 0.5)
      ) {
        slotFrom[i] = -1
      }
    }
  }

  function seedFor(s: Smoke, worldTime: number): number {
    const spawnT = worldTime - s.age
    let bestIdx = -1
    let bestScore = 1e9
    for (let i = 0; i < SEED_SLOTS; i++) {
      if (slotFrom[i] !== s.from || slotUsed[i]) continue
      const dt = Math.abs(slotSpawnT[i] - spawnT)
      if (dt > 0.12) continue
      const dist = Math.hypot(s.x - slotLastX[i], s.z - slotLastZ[i])
      if (dist > 18) continue
      const score = dt * 40 + dist
      if (score < bestScore) {
        bestScore = score
        bestIdx = i
      }
    }
    if (bestIdx >= 0) {
      slotUsed[bestIdx] = 1
      slotLastX[bestIdx] = s.x
      slotLastZ[bestIdx] = s.z
      return slotSeed[bestIdx]
    }
    let freeIdx = -1
    let oldestT = Infinity
    for (let i = 0; i < SEED_SLOTS; i++) {
      if (slotFrom[i] < 0) {
        freeIdx = i
        break
      }
      if (!slotUsed[i] && slotSpawnT[i] < oldestT) {
        oldestT = slotSpawnT[i]
        freeIdx = i
      }
    }
    if (freeIdx < 0) freeIdx = 0
    const seed = (nextSeedId++ * 17.31 + s.from * 5.7) % 997
    slotFrom[freeIdx] = s.from
    slotSpawnT[freeIdx] = spawnT
    slotLastX[freeIdx] = s.x
    slotLastZ[freeIdx] = s.z
    slotSeed[freeIdx] = seed
    slotUsed[freeIdx] = 1
    return seed
  }

  function reset() {
    slotFrom.fill(-1)
    slotUsed.fill(0)
    nextSeedId = 1
  }

  return { beginFrame, seedFor, reset }
}

export function createDestroyerFx(scene: T.Scene) {
  const bodies = createTorpedoBodies(scene)
  const hostileMarkers = createHostileMarkers(scene)
  const wakes = createTorpedoWakes(scene)
  const ripples = createImpactRipples(scene)
  const waterPuffs = createWaterPuffs(scene, 900)
  const smokeScreen = createSmokeScreen(scene, 640)
  const smokeSeeds = createSmokeSeedTracker()

  const mood: WeatherMood = {
    dusk: 0,
    fogAmt: 0,
    storm: 0,
    typhoon: 0,
    flash: 0,
    windLean: 1,
    hazeR: 0.86,
    hazeG: 0.933,
    hazeB: 0.975,
    hazeNear: 95,
    hazeFar: 795,
  }

  let lastTime = -1
  let lastMode = ''

  function reset() {
    bodies.reset()
    hostileMarkers.reset()
    wakes.reset()
    ripples.reset()
    waterPuffs.reset()
    smokeScreen.reset()
    smokeSeeds.reset()
    lastTime = -1
    lastMode = ''
  }

  function dispose() {
    bodies.dispose()
    hostileMarkers.dispose()
    wakes.dispose()
    ripples.dispose()
    waterPuffs.dispose()
    smokeScreen.dispose()
  }

  function update(
    w: World,
    player: Boat,
    dusk: boolean,
    weather: Weather,
    camPos: T.Vector3,
    inspect: boolean,
    reduceFx = false,
    flash = 0,
  ) {
    const t = w.time
    if (t < lastTime - 0.01 || (lastMode && w.mode !== lastMode)) {
      smokeSeeds.reset()
    }
    lastTime = t
    lastMode = w.mode

    evalMood(dusk, weather, flash, mood)
    const torpedoes: readonly Torpedo[] = w.torpedoes ?? []
    const smokes: readonly Smoke[] = w.smokes ?? []

    // 1. Active & resolved torpedoes (visible to all ships).
    for (let ti = 0; ti < torpedoes.length; ti++) {
      const torp = torpedoes[ti]
      const camDist = Math.hypot(camPos.x - torp.x, camPos.y, camPos.z - torp.z)

      if (!torp.resolved) {
        const spd = Math.hypot(torp.vx, torp.vz) || TORP_SPEED
        const dx = torp.vx / spd
        const dz = torp.vz / spd
        const yaw = Math.atan2(dz, dx)
        const hostile = torp.team !== player.team
        const st = seaState(torp.x, torp.z, t, weather, w.mode)
        const slopeFwd = st.slopeX * dx + st.slopeZ * dz
        const pitch = clampVal(Math.atan(slopeFwd) * 0.55, -0.22, 0.22)
        const distBoost = clampVal((camDist - 55) * 0.0042, 0, 1.35)
        const bodyScale = 1.0 + distBoost
        const bodyY = st.y + 0.08 + distBoost * 0.14

        const wakeSeed =
          torp.from * 19.3 +
          Math.round(dx * 50) * 0.71 +
          Math.round(dz * 50) * 1.13

        bodies.add(torp.x, bodyY, torp.z, yaw, pitch, bodyScale, hostile)

        if (hostile && !inspect) {
          const markerScale = clampVal(0.88 + camDist * 0.0078, 0.9, 4.1)
          const pulse = 0.52 + 0.26 * Math.sin(t * 7.4 + wakeSeed)
          const markerY = st.y + 0.36 + Math.min(0.9, camDist * 0.0024)
          hostileMarkers.add(
            torp.x,
            markerY,
            torp.z,
            markerScale,
            dx,
            dz,
            pulse,
          )
        }

        const trailLen = Math.min(Math.max(0, torp.age) * spd, MAX_TRAIL_LEN)
        wakes.addWake(
          torp,
          dx,
          dz,
          trailLen,
          t,
          weather,
          w.mode,
          camDist,
          wakeSeed,
        )

        // Subtle frothy surface mist right off the running torpedo nose.
        const sprayCount = reduceFx ? 3 : 5
        const px = -dz
        const pz = dx
        for (let k = 0; k < sprayCount; k++) {
          const id = k * 23 + wakeSeed * 3.7
          const phase = fract(t * (2.6 + random(id) * 1.4) + random(id + 3))
          const arc = Math.sin(phase * Math.PI)
          const side = k % 2 === 0 ? 1 : -1
          const back = phase * 3.4 + random(id + 5) * 0.9
          const lat = side * (0.28 + phase * (0.85 + random(id + 7) * 0.65))
          waterPuffs.add(
            torp.x - dx * back + px * lat,
            st.y + 0.16 + arc * (0.45 + random(id + 9) * 0.52),
            torp.z - dz * back + pz * lat,
            0.22 + phase * 0.42,
            arc * 0.56,
            k === 0 ? 1 : 0,
            id + phase * 2.2,
            0.82,
          )
        }
      } else {
        // Resolution: impactful large white water column & expanding ripple over 0.65s.
        if (torp.age < 0 || torp.age > RESOLVE_TTL) continue
        const u = sat(torp.age / RESOLVE_TTL)
        const hit = torp.hit
        const sc = hit ? 1.0 : 0.52
        const seaY = seaHeight(torp.x, torp.z, t, weather, w.mode)
        const seed =
          torp.from * 37.1 +
          Math.round(torp.x * 4) * 0.19 +
          Math.round(torp.z * 4) * 0.31
        const easeOut = 1 - (1 - u) * (1 - u)

        // Expanding concentric foamy sea ripple.
        const rippleR = 2.5 + easeOut * (hit ? 22.5 : 12.0)
        const rippleY = seaY + 0.22 + Math.min(0.7, camDist * 0.002)
        ripples.add(torp.x, rippleY, torp.z, rippleR, u, hit, seed)

        // Towering central water column (stalk + flaring white crown).
        const rise = Math.sin(Math.min(1, u * 1.48) * Math.PI * 0.5)
        const settle = Math.max(0, u - 0.52)
        const colH = (hit ? 22.5 : 10.2) * rise - settle * settle * 6.5 * sc
        const colAlpha =
          smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.54, 1.0, u))
        const colCount = Math.round((hit ? 22 : 11) * (reduceFx ? 0.65 : 1))
        for (let i = 0; i < colCount; i++) {
          const k = i * 17 + seed * 3.1
          const f = (i + 0.4) / colCount
          const ang = i * GOLDEN_ANGLE + seed
          const crown = f > 0.66 ? (f - 0.66) * 6.2 : 0
          const rad = (0.45 + f * 1.25 + crown + u * 2.15) * sc
          const y =
            seaY + Math.max(0.25, f * colH + (random(k + 5) - 0.5) * 1.3 * sc)
          const r =
            (1.3 + f * 1.55 + u * 1.55) * sc * (0.78 + random(k + 7) * 0.4)
          const aspect =
            f > 0.72 ? 1.12 + random(k + 9) * 0.28 : 1.55 + random(k + 9) * 0.65
          waterPuffs.add(
            torp.x + Math.cos(ang) * rad + WIND_X * u * 1.4 * f,
            y,
            torp.z + Math.sin(ang) * rad + WIND_Z * u * 1.4 * f,
            r,
            colAlpha * (0.86 - f * 0.16),
            0,
            k + u * 1.6,
            aspect,
          )
        }

        // Wide base spray skirt bursting radially from the impact point.
        const skirtCount = Math.round((hit ? 14 : 7) * (reduceFx ? 0.65 : 1))
        const skirtAlpha =
          smoothstep(0.0, 0.1, u) * (1 - smoothstep(0.46, 1.0, u))
        for (let i = 0; i < skirtCount; i++) {
          const k = i * 29 + seed * 5.3 + 101
          const ang = (i / skirtCount) * Math.PI * 2 + random(k) * 0.35 + seed
          const rad = (1.6 + easeOut * (7.2 + random(k + 3) * 3.4)) * sc
          const lift =
            (0.85 + Math.sin(u * Math.PI) * (2.4 + random(k + 5) * 2.2)) * sc
          waterPuffs.add(
            torp.x + Math.cos(ang) * rad,
            seaY + lift,
            torp.z + Math.sin(ang) * rad,
            (1.65 + u * 2.45) * sc * (0.82 + random(k + 7) * 0.36),
            skirtAlpha * 0.72,
            0,
            k + u * 1.9,
            0.76,
          )
        }

        // Crisp arcing water droplets / spray flecks.
        const dropCount = Math.round((hit ? 20 : 8) * (reduceFx ? 0.6 : 1))
        const dropAlpha = 1 - smoothstep(0.55, 1.0, u)
        for (let i = 0; i < dropCount; i++) {
          const k = i * 31 + seed * 7.7 + 313
          const ang = i * GOLDEN_ANGLE + seed * 2.1
          const rSpd = 3.2 + random(k + 2) * 11.5
          const vSpd = 21.0 + random(k + 4) * 18.0
          const rad = (1.1 + rSpd * u) * sc
          const dy = (vSpd * u - 29.0 * u * u) * sc
          if (dy < 0.1) continue
          waterPuffs.add(
            torp.x + Math.cos(ang) * rad,
            seaY + dy,
            torp.z + Math.sin(ang) * rad,
            (0.14 + random(k + 6) * 0.22) * sc,
            dropAlpha * 0.9,
            1,
            k,
            1.85,
          )
        }

        // Brief muted hydraulic base flash glint on direct ship/buoy hit.
        if (hit && u < 0.24) {
          const glint = (1 - u / 0.24) * (reduceFx ? 0.24 : 0.48)
          waterPuffs.add(torp.x, seaY + 1.8, torp.z, 5.2, glint, 2, seed, 1.0)
        }
      }
    }

    // 2. Soft windblown drifting smoke screens matching w.smokes radius.
    smokeSeeds.beginFrame(t)
    const windLean = mood.windLean
    const maxPerSmoke = Math.max(
      8,
      Math.floor(640 / Math.max(1, smokes.length)),
    )
    for (let si = 0; si < smokes.length; si++) {
      const s = smokes[si]
      if (s.age < 0 || s.age >= SMOKE_DURATION || s.radius <= 0.1) continue

      const seed = smokeSeeds.seedFor(s, t)
      const fadeIn = smoothstep(0, 0.85, s.age)
      const fadeOut =
        1 - smoothstep(SMOKE_DURATION - 2.4, SMOKE_DURATION, s.age)
      const envAlpha = fadeIn * fadeOut
      if (envAlpha <= 0.005) continue

      const grow = 0.34 + 0.66 * (1 - Math.exp(-s.age * 2.8))
      const dissipate = smoothstep(SMOKE_DURATION - 3.2, SMOKE_DURATION, s.age)
      const expand = 1 + dissipate * 0.2
      const effR = s.radius * grow
      const heightScale = clampVal(s.radius / 18, 0.65, 1.35)

      const baseCount = clampVal(Math.round(s.radius * 1.15), 14, 34)
      const budgeted = Math.min(baseCount, maxPerSmoke)
      const totalPuffs = reduceFx
        ? Math.max(8, Math.round(budgeted * 0.7))
        : budgeted
      const mainCount = Math.max(8, Math.round(totalPuffs * 0.72))
      const wispCount = totalPuffs - mainCount

      // Main volumetric billowing curtain filling s.radius.
      for (let i = 0; i < mainCount; i++) {
        const k = i * 19 + seed * 3.7
        const rNorm = Math.sqrt((i + 0.45) / mainCount)
        const puffR =
          clampVal(s.radius * (0.28 + random(k + 1) * 0.13), 2.5, 9.8) *
          grow *
          expand
        const maxCenterDist = Math.max(0.35, effR - puffR * 0.56)
        const dist = rNorm * maxCenterDist
        const swirl =
          s.age * (0.045 + random(k + 2) * 0.03) * (i % 2 === 0 ? 1 : -1)
        const ang =
          i * GOLDEN_ANGLE + seed * 1.3 + (random(k + 3) - 0.5) * 0.38 + swirl

        const dome = 1 - rNorm * 0.46
        const liftY =
          (1.25 + dome * (2.55 + random(k + 4) * 2.35) + dissipate * 1.75) *
          heightScale
        const windShift =
          (0.35 + (liftY / 6.5) * 0.95) *
          windLean *
          (0.85 + random(k + 5) * 0.4)

        const px = s.x + Math.cos(ang) * dist + WIND_X * windShift
        const pz = s.z + Math.sin(ang) * dist + WIND_Z * windShift
        const seaY = seaHeight(px, pz, t, weather, w.mode)

        const aspect = 0.68 + random(k + 6) * 0.19
        const alpha = (0.24 + (1 - rNorm) * 0.085) * envAlpha
        const shadeBias = dome * 0.5 + (random(k + 7) - 0.5) * 0.4
        const scrollSeed =
          (seed + i * 2.13) * 0.65 + t * (0.14 + windLean * 0.07)

        smokeScreen.add(
          px,
          seaY + liftY,
          pz,
          puffR,
          alpha,
          shadeBias,
          scrollSeed,
          aspect,
        )
      }

      // Soft low-lying windblown perimeter wisps feathering leeward.
      for (let i = 0; i < wispCount; i++) {
        const k = i * 29 + seed * 5.9 + 211
        const rNorm = 0.56 + random(k + 1) * 0.38
        const puffR =
          clampVal(s.radius * (0.24 + random(k + 2) * 0.12), 2.2, 8.2) *
          grow *
          expand
        const dist = rNorm * Math.max(0.4, effR - puffR * 0.42)
        const ang = i * GOLDEN_ANGLE + seed * 2.7 + s.age * 0.035
        const windTail =
          (1.1 + random(k + 3) * 1.9 + dissipate * 1.8) * windLean

        const px = s.x + Math.cos(ang) * dist + WIND_X * windTail
        const pz = s.z + Math.sin(ang) * dist + WIND_Z * windTail
        const seaY = seaHeight(px, pz, t, weather, w.mode)
        const liftY =
          (0.95 + random(k + 4) * 1.65 + dissipate * 1.1) * heightScale
        const aspect = 0.56 + random(k + 5) * 0.14
        const alpha = (0.15 + random(k + 6) * 0.06) * envAlpha
        const scrollSeed =
          (seed + i * 3.71 + 41) * 0.65 + t * (0.19 + windLean * 0.09)

        smokeScreen.add(
          px,
          seaY + liftY,
          pz,
          puffR,
          alpha,
          -0.25 + random(k + 7) * 0.35,
          scrollSeed,
          aspect,
        )
      }
    }

    bodies.flush()
    hostileMarkers.flush()
    wakes.flush(t, mood)
    ripples.flush(mood)
    waterPuffs.flush(mood)
    smokeScreen.flush(mood)
  }

  return { update, reset, dispose }
}
