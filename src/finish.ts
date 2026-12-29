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

// Bow (and Iowa's stern) numerals are painted for the starboard side. Each window
// [min, max] in hull-texture pixels is mirrored in the shader so port reads correctly.
type NumeralWindow = [number, number]
const NO_NUMERAL: NumeralWindow = [0, 0]
const NUMERAL_WINDOWS: Partial<
  Record<ShipClass, { bow: NumeralWindow; stern: NumeralWindow }>
> = {
  iowa: { bow: [3676, 3796], stern: [124, 216] },
  washington: { bow: [3566, 3690], stern: NO_NUMERAL },
  montana: { bow: [3675, 3799], stern: [148, 238] },
}

function hullPaint(kind: ShipClass) {
  if (kind === 'washington') {
    // 1941-42 US Navy graded finish: navy-blue lower hull, thin ocean-gray step, haze-gray above.
    // ship.ts maps this sheet in true height (y -0.38..1.62), so every band runs level with the sea.
    return surface(4096, 256, 5641, (ctx, r) => {
      const row = (y: number) => (1 - (y + 0.38) / 2) * 256
      const band = (top: number, bottom: number, c0: string, c1: string) => {
        const g = ctx.createLinearGradient(0, row(top), 0, row(bottom))
        g.addColorStop(0, c0)
        g.addColorStop(1, c1)
        ctx.fillStyle = g
        ctx.fillRect(0, row(top), 4096, row(bottom) - row(top) + 1)
      }
      band(1.62, 0.74, '#a3b0b8', '#93a1ab')
      band(0.74, 0.64, '#687a89', '#617382')
      band(0.64, 0.13, '#3d5168', '#33465b')
      band(0.13, -0.27, '#141a20', '#10151a')
      band(-0.27, -0.38, '#6a302a', '#5a2621')
      ctx.save()
      ctx.globalAlpha = 0.44
      plates(ctx, r, 40, 188)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          row(1.24),
          22 + r() * 80,
          1 + r() * 3,
          r() < 0.5 ? '#1c2c3b0d' : '#f2f8fb10',
        )
        runoff(
          ctx,
          x,
          row(0.3) + r() * 14,
          20,
          r() * 5,
          r() < 0.5 ? '#13202c36' : '#a9c2c920',
        )
      }
      // Scuppers just below the level midship deck edge.
      for (let x = 330; x < 3420; x += 104 + Math.round(r() * 52)) {
        ctx.fillStyle = '#29343d'
        ctx.fillRect(x - 6, row(1.06), 12, 4)
        ctx.fillStyle = '#c3cdd2'
        ctx.fillRect(x - 6, row(1.06) - 2, 12, 2)
        runoff(ctx, x, row(1.06) + 4, 12 + r() * 20, 2.6, '#30414f30')
      }
      for (const [ox, oy, olen] of [
        [1130, 1.02, 22],
        [2510, 1.02, 26],
        [3795, 0.98, 20],
      ]) {
        runoff(ctx, ox, row(oy), olen, 4, '#6a3d283a')
        runoff(ctx, ox - 1, row(oy), olen * 0.8, 1.7, '#90502a70')
      }
      for (let j = 0; j < 460; j++) {
        ctx.fillStyle = r() < 0.5 ? '#2a394638' : '#dbe4e834'
        ctx.fillRect(r() * 4096, r() * 200, r() * 3.2, 1)
      }
      // White bow "56". Texels are narrower than tall here, so widen the glyphs to keep them square.
      const [from, to] = NUMERAL_WINDOWS.washington!.bow
      ctx.save()
      ctx.translate((from + to) / 2, row(0.86))
      ctx.scale(4096 / 26.28 / 128, 1)
      ctx.font = '900 70px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#1b2733'
      ctx.fillText('56', 3, 3)
      ctx.fillStyle = '#f0f0ea'
      ctx.fillText('56', 0, 0)
      ctx.restore()
    })
  }
  if (kind === 'tiger') {
    // 1959 postwar Royal Navy Weatherwork light gray with crisp boot-topping & clean lower red-oxide hint.
    return surface(4096, 256, 1959, (ctx, r) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, 256)
      for (const [offset, c] of [
        [0, '#9ba8b1'],
        [0.08, '#95a2ac'],
        [0.36, '#8f9ca6'],
        [0.62, '#7d8a94'],
        [0.71, '#68757f'],
        [0.73, '#252f37'],
        [0.9, '#192127'],
        [0.915, '#6c2e28'],
        [1, '#58231e'],
      ] as const)
        gradient.addColorStop(offset, c)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 4096, 256)
      ctx.save()
      ctx.globalAlpha = 0.34
      plates(ctx, r, 46, 196)
      ctx.restore()
      for (let x = 0; x < 4096; x += 3 + r() * 7) {
        runoff(
          ctx,
          x,
          0,
          24 + r() * 110,
          1 + r() * 3,
          r() < 0.5 ? '#2634400a' : '#f4fafd10',
        )
        runoff(
          ctx,
          x,
          180 + r() * 34,
          22,
          r() * 5,
          r() < 0.5 ? '#1b2d3632' : '#bdd0d426',
        )
      }
      for (let x = 360; x < 3680; x += 116 + Math.round(r() * 58)) {
        ctx.fillStyle = '#263038'
        ctx.fillRect(x - 5, 34, 10, 4)
        ctx.fillStyle = '#c4ced4'
        ctx.fillRect(x - 5, 32, 10, 2)
        runoff(ctx, x, 38, 10 + r() * 18, 2.2, '#303f4a28')
      }
      for (let j = 0; j < 420; j++) {
        ctx.fillStyle = r() < 0.5 ? '#35414b34' : '#e5edf038'
        ctx.fillRect(r() * 4096, r() * 196, r() * 3.2, 1)
      }
    })
  }
  if (kind === 'asashio') {
    // 1937 IJN Kure Naval Arsenal darker steel gray with riveted destroyer hull plates & portholes.
    return surface(4096, 256, 1937, (ctx, r) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, 256)
      for (const [offset, c] of [
        [0, '#667077'],
        [0.08, '#626c73'],
        [0.36, '#5c656c'],
        [0.6, '#4d565d'],
        [0.71, '#3d464d'],
        [0.735, '#1c2227'],
        [0.9, '#151a1e'],
        [0.915, '#642a24'],
        [1, '#52201b'],
      ] as const)
        gradient.addColorStop(offset, c)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 4096, 256)
      ctx.save()
      ctx.globalAlpha = 0.5
      plates(ctx, r, 36, 132)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          0,
          28 + r() * 116,
          1 + r() * 3.2,
          r() < 0.5 ? '#18212a10' : '#dce4e80c',
        )
        runoff(
          ctx,
          x,
          182 + r() * 32,
          22,
          r() * 5.2,
          r() < 0.5 ? '#15242b38' : '#8ea2a622',
        )
      }
      // Subtle destroyer hull portholes along upper hull band.
      for (let x = 420; x < 3580; x += 108) {
        ctx.fillStyle = '#181f25'
        ctx.beginPath()
        ctx.arc(x, 46, 5.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#8b969e88'
        ctx.lineWidth = 1.4
        ctx.stroke()
        runoff(ctx, x, 51, 14 + r() * 16, 2.2, '#28313934')
      }
      for (const [ox, oy, olen] of [
        [980, 72, 22],
        [2260, 36, 24],
        [3240, 72, 20],
      ]) {
        runoff(ctx, ox, oy, olen, 4.5, '#663a243e')
        runoff(ctx, ox - 1, oy, olen * 0.78, 1.8, '#8a4a247e')
      }
      for (let j = 0; j < 560; j++) {
        ctx.fillStyle = r() < 0.5 ? '#262f3744' : '#aeb7bc32'
        ctx.fillRect(r() * 4096, r() * 198, r() * 3.2, 1)
      }
    })
  }
  if (kind === 'mizuho') {
    // 1939 IJN Kure gray seaplane tender: two porthole rows, plate seams, dark boot-topping.
    return surface(4096, 256, 1938, (ctx, r) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, 256)
      for (const [offset, c] of [
        [0, '#727c83'],
        [0.08, '#6d777e'],
        [0.38, '#667077'],
        [0.62, '#566067'],
        [0.725, '#444d54'],
        [0.74, '#1b2126'],
        [0.9, '#14191d'],
        [0.915, '#642a24'],
        [1, '#52201b'],
      ] as const)
        gradient.addColorStop(offset, c)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 4096, 256)
      ctx.save()
      ctx.globalAlpha = 0.46
      plates(ctx, r, 38, 152)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          0,
          26 + r() * 112,
          1 + r() * 3.2,
          r() < 0.5 ? '#18212a10' : '#dce4e80d',
        )
        runoff(
          ctx,
          x,
          182 + r() * 32,
          22,
          r() * 5.2,
          r() < 0.5 ? '#15242b38' : '#8ea2a622',
        )
      }
      for (const [row, from, to] of [
        [50, 340, 3720],
        [104, 620, 3460],
      ]) {
        for (let x = from; x < to; x += 92) {
          ctx.fillStyle = '#181f25'
          ctx.beginPath()
          ctx.arc(x, row, 4.6, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#97a2aa88'
          ctx.lineWidth = 1.3
          ctx.stroke()
          runoff(ctx, x, row + 5, 12 + r() * 16, 2, '#28313930')
        }
      }
      for (const [ox, oy, olen] of [
        [890, 76, 22],
        [2140, 38, 24],
        [3390, 76, 20],
      ]) {
        runoff(ctx, ox, oy, olen, 4.5, '#663a243a')
        runoff(ctx, ox - 1, oy, olen * 0.78, 1.8, '#8a4a2474')
      }
      for (let j = 0; j < 540; j++) {
        ctx.fillStyle = r() < 0.5 ? '#262f3740' : '#b4bdc232'
        ctx.fillRect(r() * 4096, r() * 198, r() * 3.2, 1)
      }
    })
  }
  if (kind === 'fuso') {
    // 1944 IJN Kure Naval Arsenal battleship gray in true height (y -0.38..1.62) so
    // the boot-topping and red-oxide bottom stay level across the quarterdeck step and bow sheer.
    return surface(4096, 256, 1944, (ctx, r) => {
      const row = (y: number) => (1 - (y + 0.38) / 2) * 256
      const band = (top: number, bottom: number, c0: string, c1: string) => {
        const g = ctx.createLinearGradient(0, row(top), 0, row(bottom))
        g.addColorStop(0, c0)
        g.addColorStop(1, c1)
        ctx.fillStyle = g
        ctx.fillRect(0, row(top), 4096, row(bottom) - row(top) + 1)
      }
      band(1.62, 0.88, '#6e7880', '#646e76')
      band(0.88, 0.32, '#626c74', '#505a62')
      band(0.32, 0.14, '#465058', '#3c454d')
      band(0.14, -0.22, '#1b2126', '#14191d')
      band(-0.22, -0.38, '#642a24', '#52201b')
      ctx.save()
      ctx.globalAlpha = 0.44
      plates(ctx, r, 38, 162)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          row(1.24),
          22 + r() * 88,
          1 + r() * 2.8,
          r() < 0.5 ? '#18212a0f' : '#dde6ea0d',
        )
        runoff(
          ctx,
          x,
          row(0.24) + r() * 14,
          20,
          r() * 4.8,
          r() < 0.5 ? '#14222a36' : '#90a4a820',
        )
      }
      // Subtle hull portholes along quarterdeck, lower midship belt (below casemates), and bow.
      for (const [y, from, to, step] of [
        [0.72, 260, 1080, 96],
        [0.52, 1280, 2940, 102],
        [0.92, 3080, 3720, 96],
      ]) {
        const py = row(y)
        for (let x = from; x < to; x += step) {
          ctx.fillStyle = '#181f25'
          ctx.beginPath()
          ctx.arc(x, py, 4.4, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#929da580'
          ctx.lineWidth = 1.2
          ctx.stroke()
          runoff(ctx, x, py + 4, 10 + r() * 14, 1.9, '#2730382c')
        }
      }
      // Scupper drains and light seam weathering.
      for (let x = 320; x < 3620; x += 112 + Math.round(r() * 54)) {
        const sy = x < 1160 ? row(0.92) : row(1.08)
        ctx.fillStyle = '#20272e'
        ctx.fillRect(x - 5, sy, 10, 4)
        ctx.fillStyle = '#9ea8ae'
        ctx.fillRect(x - 5, sy - 2, 10, 2)
        runoff(ctx, x, sy + 4, 11 + r() * 18, 2.2, '#28333c2e')
      }
      for (const [ox, oy, olen] of [
        [960, 0.88, 20],
        [2080, 1.04, 24],
        [3340, 1.02, 18],
      ]) {
        runoff(ctx, ox, row(oy), olen, 4, '#663a2434')
        runoff(ctx, ox - 1, row(oy), olen * 0.76, 1.6, '#8a4a2468')
      }
      for (let j = 0; j < 520; j++) {
        ctx.fillStyle = r() < 0.5 ? '#262f373c' : '#b6bfc430'
        ctx.fillRect(r() * 4096, r() * 196, r() * 3.2, 1)
      }
    })
  }
  if (kind === 'montana') {
    // Late-war US Navy Measure 22 graded finish in true height (y -0.38..1.62):
    // Haze Gray 5-H upper hull over a dead-level Navy Blue 5-N lower band and crisp "67" numerals.
    return surface(4096, 256, 6743, (ctx, r) => {
      const row = (y: number) => (1 - (y + 0.38) / 2) * 256
      const band = (top: number, bottom: number, c0: string, c1: string) => {
        const g = ctx.createLinearGradient(0, row(top), 0, row(bottom))
        g.addColorStop(0, c0)
        g.addColorStop(1, c1)
        ctx.fillStyle = g
        ctx.fillRect(0, row(top), 4096, row(bottom) - row(top) + 1)
      }
      band(1.62, 0.66, '#9eaab3', '#8d9ba5')
      band(0.66, 0.58, '#627484', '#566879')
      band(0.58, 0.14, '#364a61', '#2c3e54')
      band(0.14, -0.24, '#141b22', '#10151b')
      band(-0.24, -0.38, '#6d2f29', '#5b2520')
      ctx.save()
      ctx.globalAlpha = 0.42
      plates(ctx, r, 40, 184)
      ctx.restore()
      for (let x = 0; x < 4096; x += 2 + r() * 6) {
        runoff(
          ctx,
          x,
          row(1.26),
          22 + r() * 82,
          1 + r() * 3,
          r() < 0.5 ? '#1a2a390d' : '#f2f8fb10',
        )
        runoff(
          ctx,
          x,
          row(0.28) + r() * 14,
          20,
          r() * 5,
          r() < 0.5 ? '#121f2b36' : '#a9c2c920',
        )
      }
      // Scupper drains just below the level midship deck edge.
      for (let x = 310; x < 3540; x += 98 + Math.round(r() * 50)) {
        ctx.fillStyle = '#26313b'
        ctx.fillRect(x - 6, row(1.08), 12, 4)
        ctx.fillStyle = '#c1cbd1'
        ctx.fillRect(x - 6, row(1.08) - 2, 12, 2)
        runoff(ctx, x, row(1.08) + 4, 12 + r() * 20, 2.5, '#2e3f4d2e')
      }
      for (const [ox, oy, olen] of [
        [980, 1.04, 22],
        [2080, 1.04, 24],
        [3120, 1.04, 20],
        [3840, 1.0, 18],
      ]) {
        runoff(ctx, ox, row(oy), olen, 4, '#6a3d2834')
        runoff(ctx, ox - 1, row(oy), olen * 0.78, 1.6, '#90502a68')
      }
      for (let j = 0; j < 480; j++) {
        ctx.fillStyle = r() < 0.5 ? '#28364436' : '#dce5e932'
        ctx.fillRect(r() * 4096, r() * 198, r() * 3.2, 1)
      }
      // Crisp white "67" bow and stern hull numerals, aspect-corrected for 33.23u length.
      const xScale = 4096 / 33.23 / 128
      const drawNumeral = (
        win: NumeralWindow,
        yWorld: number,
        fontPx: number,
      ) => {
        ctx.save()
        ctx.translate((win[0] + win[1]) / 2, row(yWorld))
        ctx.scale(xScale, 1)
        ctx.font = `900 ${fontPx}px Arial, sans-serif`
        ctx.textAlign = 'center'
        ctx.fillStyle = '#182430'
        ctx.fillText('67', 3, 3)
        ctx.fillStyle = '#f1f1eb'
        ctx.fillText('67', 0, 0)
        ctx.restore()
      }
      drawNumeral(NUMERAL_WINDOWS.montana!.bow, 0.82, 68)
      drawNumeral(NUMERAL_WINDOWS.montana!.stern, 0.76, 46)
    })
  }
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
  if (kind === 'washington') {
    // Warm teak planking laid fore-and-aft, caulked seams, contact shadows under the fittings.
    return surface(4096, 512, 1641, (ctx, r) => {
      ctx.fillStyle = '#4a4438'
      ctx.fillRect(0, 0, 4096, 512)
      for (let z = 0; z < 512; z += 7) {
        for (let x = -Math.floor(140 * r()); x < 4096; x += 146) {
          const c = 134 + Math.floor(r() * 32)
          ctx.fillStyle = 'rgb(' + c + ',' + (c - 17) + ',' + (c - 42) + ')'
          ctx.fillRect(x, z, 145, 6)
          ctx.fillStyle = '#ecd9ab4a'
          ctx.fillRect(x, z, 145, 1)
          ctx.fillStyle = '#2e261a80'
          ctx.fillRect(x + 3, z + 3, 1.5, 1.5)
        }
      }
      ctx.save()
      ctx.scale(4096 / 26.28, 512 / 4.1)
      ctx.translate(13.14, 2.05)
      for (const x of [6.95, 4.55, -7.3]) {
        const g = ctx.createRadialGradient(x, 0, 0.84, x, 0, 1.4)
        g.addColorStop(0, '#17191ce8')
        g.addColorStop(1, '#24211c00')
        ctx.fillStyle = g
        ctx.fillRect(x - 1.42, -1.42, 2.84, 2.84)
      }
      ctx.shadowColor = '#17191c'
      ctx.shadowBlur = 44
      ctx.fillStyle = '#25272a'
      ctx.beginPath()
      ctx.roundRect(-5.65, -1.1, 8.8, 2.2, 0.55)
      ctx.fill()
      ctx.restore()
    })
  }
  if (kind === 'tiger') {
    // 1959 Royal Navy clean dark steel weatherdeck (#444d54) with pale non-skid walkways.
    return surface(4096, 512, 5920, (ctx, r) => {
      ctx.fillStyle = '#444d54'
      ctx.fillRect(0, 0, 4096, 512)
      ctx.save()
      ctx.globalAlpha = 0.28
      plates(ctx, r, 44, 160)
      ctx.restore()
      // Light gray fore-and-aft non-skid walkways along port & starboard weatherdeck.
      for (const wy of [94, 386]) {
        ctx.fillStyle = '#68747e'
        ctx.fillRect(360, wy, 3360, 32)
        ctx.fillStyle = '#8a97a166'
        ctx.fillRect(360, wy, 3360, 2)
        ctx.fillRect(360, wy + 30, 3360, 2)
      }
      // Subtle painted deck markings on forecastle and quarterdeck.
      ctx.fillStyle = '#7b879040'
      ctx.fillRect(3520, 224, 240, 64)
      ctx.save()
      ctx.scale(4096 / 20.04, 512 / 2.6)
      ctx.translate(10.02, 1.3)
      for (const x of [6.22, -6.78]) {
        const g = ctx.createRadialGradient(x, 0, 0.52, x, 0, 0.96)
        g.addColorStop(0, '#141b20e0')
        g.addColorStop(1, '#252d3300')
        ctx.fillStyle = g
        ctx.fillRect(x - 1.0, -1.0, 2.0, 2.0)
      }
      ctx.shadowColor = '#161e24'
      ctx.shadowBlur = 34
      ctx.fillStyle = '#252d34'
      ctx.fillRect(-4.6, -0.78, 9.0, 1.56)
      ctx.restore()
    })
  }
  if (kind === 'asashio') {
    // 1937 IJN warm linoleum-brown steel deck (#6d4c3b) with authentic brass retaining strips.
    return surface(4096, 512, 3719, (ctx, r) => {
      ctx.fillStyle = '#6d4c3b'
      ctx.fillRect(0, 0, 4096, 512)
      // Subtle linoleum sheet tonal variation.
      for (let x = 0; x < 4096; x += 36) {
        const shade = Math.floor((r() - 0.5) * 14)
        ctx.fillStyle = `rgb(${109 + shade},${76 + Math.round(shade * 0.72)},${59 + Math.round(shade * 0.56)})`
        ctx.fillRect(x, 0, 36, 512)
        // Transverse brass retaining strip holding linoleum sheets to steel deck.
        ctx.fillStyle = '#3b292080'
        ctx.fillRect(x, 0, 2, 512)
        ctx.fillStyle = '#bda066b8'
        ctx.fillRect(x + 2, 0, 2.2, 512)
      }
      // Subtle longitudinal seams.
      for (let z = 0; z < 512; z += 64) {
        ctx.fillStyle = '#402c2248'
        ctx.fillRect(0, z, 4096, 1.5)
      }
      // Steel gunwale edging & forward anchor-chain steel plate (no linoleum on chain deck).
      ctx.fillStyle = '#464f56'
      ctx.fillRect(0, 0, 4096, 26)
      ctx.fillRect(0, 486, 4096, 26)
      ctx.fillRect(3500, 0, 596, 512)
      ctx.fillStyle = '#2c333988'
      ctx.fillRect(3498, 0, 4, 512)
      // Subtle AO shadows under turrets, torpedo tubes, and superstructure.
      ctx.save()
      ctx.scale(4096 / 13.96, 512 / 1.7)
      ctx.translate(6.98, 0.85)
      for (const x of [4.38, -3.65, -5.32]) {
        const g = ctx.createRadialGradient(x, 0, 0.34, x, 0, 0.66)
        g.addColorStop(0, '#1e1612dd')
        g.addColorStop(1, '#3b292000')
        ctx.fillStyle = g
        ctx.fillRect(x - 0.7, -0.7, 1.4, 1.4)
      }
      for (const x of [-0.48, -2.52]) {
        const g = ctx.createRadialGradient(x, 0, 0.28, x, 0, 0.56)
        g.addColorStop(0, '#1e1612cc')
        g.addColorStop(1, '#3b292000')
        ctx.fillStyle = g
        ctx.fillRect(x - 0.6, -0.6, 1.2, 1.2)
      }
      ctx.shadowColor = '#1c1512'
      ctx.shadowBlur = 28
      ctx.fillStyle = '#2d211b'
      ctx.fillRect(-1.95, -0.46, 4.95, 0.92)
      ctx.restore()
    })
  }
  if (kind === 'mizuho') {
    // Linoleum foredeck with brass strips, then a dark steel seaplane deck with trolley tracks.
    // Laid out in ship units, so the tracks line up with the rails built in ship.ts.
    return surface(4096, 512, 2539, (ctx, r) => {
      const toX = (x: number) => (0.5 + x / 22.78) * 4096
      const aftEdge = toX(-2.56)
      for (let x = Math.floor(aftEdge); x < 4096; x += 36) {
        const shade = Math.floor((r() - 0.5) * 14)
        ctx.fillStyle = `rgb(${116 + shade},${82 + Math.round(shade * 0.72)},${62 + Math.round(shade * 0.56)})`
        ctx.fillRect(x, 0, 36, 512)
        ctx.fillStyle = '#3b292080'
        ctx.fillRect(x, 0, 2, 512)
        ctx.fillStyle = '#bda066b8'
        ctx.fillRect(x + 2, 0, 2.2, 512)
      }
      for (let z = 0; z < 512; z += 64) {
        ctx.fillStyle = '#402c2248'
        ctx.fillRect(aftEdge, z, 4096 - aftEdge, 1.5)
      }
      // Steel chain deck at the bow and the seaplane deck aft of the hangar door.
      ctx.fillStyle = '#464f56'
      ctx.fillRect(toX(8.7), 0, 4096 - toX(8.7), 512)
      ctx.fillStyle = '#414a51'
      ctx.fillRect(0, 0, aftEdge, 512)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, aftEdge, 512)
      ctx.clip()
      ctx.globalAlpha = 0.4
      plates(ctx, r, 64, 128)
      ctx.restore()
      ctx.fillStyle = '#464f56'
      ctx.fillRect(0, 0, 4096, 22)
      ctx.fillRect(0, 490, 4096, 22)

      ctx.save()
      ctx.scale(4096 / 22.78, 512 / 2.36)
      ctx.translate(11.39, 1.18)
      ctx.fillStyle = '#2a3137'
      ctx.fillRect(-10.35, -0.24, 7.8, 0.48)
      ctx.fillRect(-6.14, -0.98, 0.48, 1.96)
      // Cross ties, then the bright worn tracks the trolleys run on.
      ctx.fillStyle = '#566068'
      for (let x = -10.3; x < -2.6; x += 0.24)
        ctx.fillRect(x, -0.22, 0.05, 0.44)
      ctx.fillStyle = '#a5afb4'
      for (const z of [-0.16, 0.16]) {
        ctx.fillRect(-10.35, z - 0.015, 7.8, 0.03)
        ctx.fillRect(-5.9 + z - 0.015, -0.98, 0.03, 1.96)
      }
      for (const x of [-5.9, -9.3]) {
        ctx.fillStyle = '#323a40'
        ctx.beginPath()
        ctx.arc(x, 0, 0.56, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#d0c9a4'
        ctx.lineWidth = 0.03
        ctx.stroke()
      }
      // Contact shadows under the forward turret, deckhouses and crane gantry.
      const g = ctx.createRadialGradient(7.45, 0, 0.34, 7.45, 0, 0.7)
      g.addColorStop(0, '#1e1612dd')
      g.addColorStop(1, '#3b292000')
      ctx.fillStyle = g
      ctx.fillRect(6.7, -0.75, 1.5, 1.5)
      ctx.shadowColor = '#17130f'
      ctx.shadowBlur = 26
      ctx.fillStyle = '#261d18'
      ctx.fillRect(-2.5, -0.78, 5.4, 1.56)
      ctx.fillRect(3.0, -0.6, 3.5, 1.2)
      for (const z of [-0.84, 0.84]) ctx.fillRect(-7.62, z - 0.1, 0.24, 0.2)
      ctx.restore()
    })
  }
  if (kind === 'fuso') {
    // Weathered Japanese hinoki cypress deck planking with caulked seams and steel bow chain plate.
    return surface(4096, 512, 1915, (ctx, r) => {
      ctx.fillStyle = '#484034'
      ctx.fillRect(0, 0, 4096, 512)
      for (let z = 0; z < 512; z += 7) {
        for (let x = -Math.floor(132 * r()); x < 4096; x += 136) {
          const c = 132 + Math.floor(r() * 28)
          ctx.fillStyle = 'rgb(' + c + ',' + (c - 13) + ',' + (c - 32) + ')'
          ctx.fillRect(x, z, 135, 6)
          ctx.fillStyle = '#efe0b848'
          ctx.fillRect(x, z, 135, 1)
          ctx.fillStyle = '#2c241978'
          ctx.fillRect(x + 3, z + 3, 1.5, 1.5)
        }
      }
      // Forward steel anchor-chain deck plate and steel gunwale borders.
      const toX = (x: number) => (0.5 + x / 25.21) * 4096
      ctx.fillStyle = '#485158'
      ctx.fillRect(toX(10.55), 0, 4096 - toX(10.55), 512)
      ctx.fillStyle = '#2d353b88'
      ctx.fillRect(toX(10.55) - 2, 0, 4, 512)
      ctx.fillStyle = '#464f56'
      ctx.fillRect(0, 0, 4096, 18)
      ctx.fillRect(0, 494, 4096, 18)

      // Contact shadows under all 6 main turrets, pagoda bridge, single funnel, and aft house.
      ctx.save()
      ctx.scale(4096 / 25.21, 512 / 4.1)
      ctx.translate(12.605, 2.05)
      for (const x of [8.65, 6.4, 0.6, -3.0, -6.7, -8.95]) {
        const g = ctx.createRadialGradient(x, 0, 0.66, x, 0, 1.18)
        g.addColorStop(0, '#161a1ee2')
        g.addColorStop(1, '#26221c00')
        ctx.fillStyle = g
        ctx.fillRect(x - 1.2, -1.2, 2.4, 2.4)
      }
      ctx.shadowColor = '#161a1e'
      ctx.shadowBlur = 38
      ctx.fillStyle = '#23262a'
      ctx.beginPath()
      ctx.roundRect(3.18, -1.08, 2.08, 2.16, 0.36)
      ctx.roundRect(-1.92, -0.7, 1.44, 1.4, 0.24)
      ctx.roundRect(-5.62, -1.04, 1.94, 2.08, 0.28)
      ctx.fill()
      ctx.restore()
    })
  }
  if (kind === 'montana') {
    // Late-war US Navy 20-B Deck Blue stained teak planking with subtle plank grain and AO.
    return surface(4096, 512, 6720, (ctx, r) => {
      ctx.fillStyle = '#2d3944'
      ctx.fillRect(0, 0, 4096, 512)
      for (let z = 0; z < 512; z += 7) {
        for (let x = -Math.floor(144 * r()); x < 4096; x += 148) {
          const c = 68 + Math.floor(r() * 20)
          ctx.fillStyle = `rgb(${c},${c + 12},${c + 24})`
          ctx.fillRect(x, z, 147, 6)
          ctx.fillStyle = '#b4c7d636'
          ctx.fillRect(x, z, 147, 1)
          ctx.fillStyle = '#18212978'
          ctx.fillRect(x + 3, z + 3, 1.5, 1.5)
        }
      }
      // Forward steel anchor-chain plate near the flared bow.
      const toX = (x: number) => (0.5 + x / 33.23) * 4096
      ctx.fillStyle = '#3d4c59'
      ctx.fillRect(toX(13.25), 0, 4096 - toX(13.25), 512)
      ctx.fillStyle = '#1f293388'
      ctx.fillRect(toX(13.25) - 2, 0, 4, 512)
      // Contact shadows under all four triple 16" turrets and the wide midship citadel.
      ctx.save()
      ctx.scale(4096 / 33.23, 512 / 4.46)
      ctx.translate(16.615, 2.23)
      for (const x of [10.25, 7.45, -7.35, -10.15]) {
        const g = ctx.createRadialGradient(x, 0, 0.88, x, 0, 1.46)
        g.addColorStop(0, '#101820eb')
        g.addColorStop(1, '#1d273000')
        ctx.fillStyle = g
        ctx.fillRect(x - 1.5, -1.5, 3.0, 3.0)
      }
      ctx.shadowColor = '#101820'
      ctx.shadowBlur = 46
      ctx.fillStyle = '#1c252f'
      ctx.beginPath()
      ctx.roundRect(-5.7, -1.3, 11.4, 2.6, 0.45)
      ctx.fill()
      ctx.restore()
    })
  }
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
  const numerals = NUMERAL_WINDOWS[kind]
  mat.customProgramCacheKey = () => 'naval-' + kind
  mat.onBeforeCompile = (shader) => {
    const vary =
      'varying vec3 vFinish; varying vec3 vPart; varying vec3 vFace;\n'
    Object.assign(shader.uniforms, {
      hull: { value: hull },
      deck: { value: deck },
      steel: { value: steel },
      flipNumeral: { value: numerals ? 1 : 0 },
      bowNumeral: { value: new T.Vector2(...(numerals?.bow ?? NO_NUMERAL)) },
      sternNumeral: {
        value: new T.Vector2(...(numerals?.stern ?? NO_NUMERAL)),
      },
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
      'uniform sampler2D hull,deck,steel;\nuniform float flipNumeral;\nuniform vec2 bowNumeral,sternNumeral;\n' +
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
    if(flipNumeral>.5&&vPart.z<0.&&!gl_FrontFacing){
      float x=uvHull.x*4096.;
      if(x>bowNumeral.x&&x<bowNumeral.y)uvHull.x=(bowNumeral.x+bowNumeral.y-x)/4096.;
      if(x>sternNumeral.x&&x<sternNumeral.y)uvHull.x=(sternNumeral.x+sternNumeral.y-x)/4096.;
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
