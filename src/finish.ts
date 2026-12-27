import * as T from 'three'
import type { ShipClass } from './sim'

// All surface maps are painted once, in local coordinates. No downloaded textures.
function surface(
  w: number,
  h: number,
  seed: number,
  paint: (ctx: CanvasRenderingContext2D, random: () => number) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  paint(ctx, random)
  const data = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < data.data.length; i += 4) {
    const v = (random() - 0.5) * 22
    for (let j = 0; j < 3; j++) data.data[i + j] += v
  }
  ctx.putImageData(data, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function plates(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  h: number,
  w: number,
) {
  const { width, height } = ctx.canvas
  for (let y = 0; y < height; y += h) {
    for (let x = -Math.floor(w * random()); x < width; x += w) {
      ctx.fillStyle = random() < 0.5 ? '#24303b20' : '#eadccb17'
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = '#1824326b'
      ctx.fillRect(x, y, w, 1.6)
      ctx.fillRect(x, y, 1, h)
      ctx.fillStyle = '#eee9d445'
      ctx.fillRect(x, y + 2, w, 1)
      for (let i = 0; i < w; i += 10) ctx.fillRect(x + i, y + 4, 1.4, 1.5)
    }
  }
}
function runoff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  radius: number,
  color: string,
) {
  const g = ctx.createLinearGradient(0, y, 0, y + length)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - radius, y, radius * 2, length)
}

function hullPaint(kind: ShipClass) {
  if (kind === 'bismarck') {
    return surface(4096, 256, 1941, (ctx, r) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, 256)
      for (const [offset, c] of [
        [0, '#626f78'],
        [0.06, '#76828b'],
        [0.32, '#5c6872'],
        [0.58, '#4a5660'],
        [0.71, '#36414a'],
        [0.75, '#1d242a'],
        [0.91, '#171d22'],
        [0.92, '#682f29'],
        [1, '#582520'],
      ] as const)
        gradient.addColorStop(offset, c)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 4096, 256)
      ctx.save()
      ctx.globalAlpha = 0.56
      plates(ctx, r, 42, 175)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          0,
          30 + r() * 130,
          1 + r() * 3.5,
          r() < 0.5 ? '#1b26310e' : '#edf4f70f',
        )
        runoff(
          ctx,
          x,
          182 + r() * 34,
          24,
          r() * 6,
          r() < 0.5 ? '#182b333d' : '#9bb3b628',
        )
      }
      function oxide(x: number, y: number, length: number) {
        runoff(ctx, x, y, length, 5, '#683b2644')
        runoff(ctx, x - 1, y, length * 0.82, 2, '#914d2490')
        runoff(ctx, x, y, 5, 5.5, '#683a1a80')
      }
      oxide(1020, 84, 22)
      oxide(2340, 42, 26)
      oxide(3310, 84, 18)
      const drains: number[] = []
      for (let x = 310; x < 3620; x += 98 + Math.round(r() * 52)) {
        ctx.fillStyle = '#1f262c'
        ctx.fillRect(x - 5, 32, 11, 5)
        ctx.fillStyle = '#9aa3a7'
        ctx.fillRect(x - 5, 30, 11, 2)
        runoff(ctx, x, 37, 12 + r() * 20, 2.5, '#2b384236')
        drains.push(x)
      }
      for (const [index, length] of [
        [4, 28],
        [14, 34],
        [24, 24],
      ]) {
        if (index < drains.length) oxide(drains[index], 37, length)
      }
      for (let j = 0; j < 680; j++) {
        ctx.fillStyle = r() < 0.5 ? '#2b343d48' : '#c6cbd03a'
        ctx.fillRect(r() * 4096, r() * 202, r() * 3.5, 1)
      }
    })
  }
  return surface(4096, 256, 761, (ctx, r) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256)
    for (const [offset, c] of [
      [0, '#76858c'],
      [0.055, '#a0acb0'],
      [0.3, '#8899a4'],
      [0.55, '#727f8b'],
      [0.7, '#4b5d69'],
      [0.74, '#24323d'],
      [0.91, '#1b272b'],
      [0.92, '#723932'],
      [1, '#66312a'],
    ] as const)
      gradient.addColorStop(offset, c)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 4096, 256)
    ctx.save()
    ctx.globalAlpha = 0.72
    plates(ctx, r, 42, 165)
    ctx.restore()
    for (let x = 0; x < 4096; x += 1 + r() * 5) {
      runoff(
        ctx,
        x,
        0,
        35 + r() * 154,
        1 + r() * 4,
        r() < 0.5 ? '#2334450e' : '#f6fcff12',
      )
      runoff(
        ctx,
        x,
        178 + r() * 38,
        26,
        r() * 7,
        r() < 0.5 ? '#223d4845' : '#b1cfcd34',
      )
    }
    // Keep most of the paint intact. Staining starts only at seams and drains.
    function oxide(x: number, y: number, length: number) {
      runoff(ctx, x, y, length, 6, '#70402950')
      runoff(ctx, x - 1, y, length * 0.86, 2.5, '#9f5527aa')
      runoff(ctx, x + 3, y, length * 0.47, 1.4, '#bc743a87')
      runoff(ctx, x, y, 6, 7, '#76401c98')
    }
    oxide(782, 84, 24)
    oxide(1996, 42, 32)
    oxide(3225, 84, 19)
    const drains: number[] = []
    for (let x = 288; x < 3640; x += 86 + Math.round(r() * 45)) {
      ctx.fillStyle = '#242d34'
      ctx.fillRect(x - 6, 30, 13, 6)
      ctx.fillStyle = '#c0c6c6'
      ctx.fillRect(x - 6, 28, 13, 2)
      runoff(ctx, x, 36, 14 + r() * 26, 3, '#34475340')
      drains.push(x)
    }
    for (const [index, length] of [
      [1, 38],
      [9, 53],
      [12, 23],
      [21, 38],
      [29, 46],
    ]) {
      if (index < drains.length) oxide(drains[index], 36, length)
    }
    // Painted bow numerals face out on each side.
    for (const [x, size] of [
      [3690, 80],
      [138, 53],
    ]) {
      ctx.font = '900 ' + size + 'px Arial, sans-serif'
      ctx.fillStyle = '#1d2834'
      ctx.fillText('61', x + 4, 105)
      ctx.fillStyle = '#e1e0d7'
      ctx.fillText('61', x, 100)
    }
    for (let j = 0; j < 930; j++) {
      ctx.fillStyle = r() < 0.5 ? '#343f495a' : '#d5d6cd56'
      ctx.fillRect(r() * 4096, r() * 202, r() * 4, 1)
    }
  })
}
function timber(kind: ShipClass) {
  return surface(4096, 512, kind === 'bismarck' ? 409 : 287, (ctx, r) => {
    ctx.fillStyle = kind === 'bismarck' ? '#4a4337' : '#3e4446'
    ctx.fillRect(0, 0, 4096, 512)
    for (let z = 0; z < 512; z += 7) {
      for (let x = -Math.floor(120 * r()); x < 4096; x += 126) {
        const c = (kind === 'bismarck' ? 128 : 111) + Math.floor(r() * 36)
        ctx.fillStyle = 'rgb(' + c + ',' + (c - 12) + ',' + (c - 30) + ')'
        ctx.fillRect(x, z, 125, 6)
        ctx.fillStyle = '#e7d7ad55'
        ctx.fillRect(x, z, 125, 1)
        ctx.fillStyle = '#2c261c80'
        ctx.fillRect(x + 3, z + 3, 1.5, 1.5)
      }
    }
    ctx.save()
    ctx.scale(128, kind === 'bismarck' ? 512 / 4.6 : 128)
    ctx.translate(16, kind === 'bismarck' ? 2.3 : 2)
    const turrets =
      kind === 'bismarck' ? [-10.0, -6.8, 6.8, 10.0] : [-9.95, 6.36, 8.92]
    for (const x of turrets) {
      const g = ctx.createRadialGradient(x, 0, 0.84, x, 0, 1.39)
      g.addColorStop(0, '#121e25ee')
      g.addColorStop(1, '#24282a00')
      ctx.fillStyle = g
      ctx.fillRect(x - 1.4, -1.4, 2.8, 2.8)
    }
    ctx.shadowColor = '#131e24'
    ctx.shadowBlur = 48
    ctx.fillStyle = '#222731'
    if (kind === 'bismarck') ctx.fillRect(-5.6, -1.35, 11.1, 2.7)
    else ctx.fillRect(-7.98, -1.16, 13.92, 2.32)
    ctx.restore()
  })
}
function steelPaint() {
  const t = surface(512, 512, 83, (ctx, r) => {
    ctx.fillStyle = '#e2e6e5'
    ctx.fillRect(0, 0, 512, 512)
    plates(ctx, r, 128, 256)
    for (let i = 0; i < 3400; i++) {
      ctx.fillStyle = r() < 0.55 ? '#35333249' : '#f9f8f4b0'
      ctx.fillRect(r() * 512, r() * 512, r() * 2.8 + 0.4, 0.6 + r())
    }
    for (let i = 0; i < 510; i++) {
      runoff(
        ctx,
        r() * 512,
        Math.floor(r() * 4) * 128,
        r() * 124,
        1 + r() * 4,
        r() < 0.05 ? '#6a44263a' : '#16233413',
      )
    }
  })
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}

const cache = new Map<ShipClass, T.MeshStandardMaterial>()
let sharedSteel: T.CanvasTexture | null = null

export function navalFinish(kind: ShipClass = 'iowa') {
  const existing = cache.get(kind)
  if (existing) return existing
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.57,
    metalness: 0.18,
    side: T.DoubleSide,
  })
  const hull = hullPaint(kind),
    deck = timber(kind),
    steel = (sharedSteel ??= steelPaint())
  mat.customProgramCacheKey = () => 'naval-' + kind
  mat.onBeforeCompile = (shader) => {
    const vary =
      'varying vec3 vFinish; varying vec3 vPart; varying vec3 vFace;\n'
    Object.assign(shader.uniforms, {
      hull: { value: hull },
      deck: { value: deck },
      steel: { value: steel },
      flipNumeral: { value: kind === 'iowa' ? 1 : 0 },
    })
    shader.vertexShader =
      'attribute vec3 finish;\n' +
      vary +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
  #include <begin_vertex>
  vFinish=finish;vPart=position;vFace=normal;`,
      )
    shader.fragmentShader =
      vary +
      'uniform sampler2D hull,deck,steel;\nuniform float flipNumeral;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
   #include <color_fragment>
   vec3 an=abs(vFace);
   vec2 coords=an.y>.7?vPart.xz:an.x>an.z?vPart.zy:vPart.xy;
   vec3 paint=texture2D(steel,coords*vec2(.49,.47)).rgb;
   paint=mix(paint, vec3(.79,.81,.8),.105+.42*an.y);
   paint*=.9+.15*texture2D(steel,coords.yx*.173).rgb;
   float wet=0.;
   if(vFinish.z>1.5){
    diffuseColor.rgb*=texture2D(deck,vFinish.xy).rgb;
   }else if(vFinish.z>.5){
    vec2 uvHull=vFinish.xy;
    if(flipNumeral>.5&&vPart.z<0.){
      float x=uvHull.x*4096.;
      if(x>3676.&&x<3796.)uvHull.x=(7472.-x)/4096.;
      if(x>124.&&x<216.)uvHull.x=(340.-x)/4096.;
    }
    diffuseColor.rgb*=texture2D(hull,uvHull).rgb;
    wet=1.-smoothstep(.09,.55,vPart.y);
   }else{
    float grime=.5+.5*cos(vPart.y*8.5);
    diffuseColor.rgb*=paint*(.87+.15*grime);
    diffuseColor.rgb*=1.-.18*max(0.,-vFace.y);
   }
   `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
   #include <metalnessmap_fragment>
   if(vFinish.z>1.5){roughnessFactor=.86;metalnessFactor=.025;}
   else {
    roughnessFactor=clamp(.76-.31*paint.g-.21*wet,.23,.8);
    metalnessFactor=.22;
   }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   vec3 N=normalize(transformDirectionByInverseViewMatrix(normal,viewMatrix));
   vec3 V=normalize(transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix));
   vec3 R=reflect(-V,N);
   vec3 reflected=mix(vec3(.025,.18,.245),vec3(.48,.68,.88),smoothstep(-.32,.34,R.y));
   float fres=pow(1.-clamp(dot(N,V),0.,1.),4.);
   outgoingLight+=reflected*(.052+.48*fres+.09*wet)*(1.-roughnessFactor);
   #include <opaque_fragment>`,
        )
  }
  cache.set(kind, mat)
  return mat
}
