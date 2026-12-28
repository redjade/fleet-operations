import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Lookout } from './lookout'
import { smooth } from './scenery'
import type { Weather } from './sea'
import { isLand, type Boat } from './sim'
import { createWarplane, type WarplaneModel } from './taiho'

// Mizuho's floatplanes on their fan search: the carrier-plane model on a pair
// of floats. The flight itself comes from the voyage, so it holds on pause.

const SIZE = 1.7
const FLIGHT = 3

function floatGear() {
  const parts: T.BufferGeometry[] = []
  const strut = (from: T.Vector3Tuple, to: T.Vector3Tuple, r: number) => {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to)
    const dir = b.clone().sub(a)
    const mid = a.add(b).multiplyScalar(0.5)
    parts.push(
      new T.CylinderGeometry(r, r, dir.length(), 6)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
        )
        .translate(mid.x, mid.y, mid.z),
    )
  }
  const outline = [
    [0, -0.66],
    [0.022, -0.6],
    [0.044, -0.3],
    [0.058, 0.1],
    [0.054, 0.36],
    [0.03, 0.54],
    [0, 0.6],
  ].map(([r, along]) => new T.Vector2(r, along))
  for (const s of [-1, 1]) {
    parts.push(
      new T.LatheGeometry(outline, 12)
        .rotateZ(-Math.PI / 2)
        .scale(1, 1.15, 1)
        .translate(0.08, -0.1, s * 0.3),
    )
    for (const x of [-0.06, 0.2]) {
      strut([x, 0.21, s * 0.29], [x + 0.02, -0.05, s * 0.3], 0.011)
      strut([x, 0.19, s * 0.07], [x + 0.02, -0.05, s * 0.29], 0.008)
    }
  }
  const merged = mergeGeometries(parts)!
  for (const g of parts) g.dispose()
  return merged
}

type Flyer = {
  model: WarplaneModel
  aloft: boolean
  at: T.Vector3
  pitch: number
}

type SortieFrame = {
  planes: Lookout['planes']
  ship: Boat
  time: number
  dt: number
  weather: Weather
  dusk: boolean
  eye: T.Vector3
  scoped: boolean
  shade: (x: number, z: number, yaw: number, length: number, width: number, alpha: number) => void
}

export function createScoutPlanes(scene: T.Scene) {
  const flyers: Flyer[] = []
  let gear: T.BufferGeometry | null = null
  const paint = new T.MeshStandardMaterial({ color: 0x9ba8a2, roughness: 0.6 })

  function build(): Flyer {
    const model = createWarplane('torpedo', 'ijn')
    model.fold(0)
    model.gear(false)
    const payload = model.root.getObjectByName('payload')
    if (payload) payload.visible = false
    model.root.add(new T.Mesh((gear ??= floatGear()), paint))
    // The ship's shadow map does not reach this far; a soft patch stands in.
    model.root.traverse((o) => (o.castShadow = false))
    model.root.visible = false
    scene.add(model.root)
    return { model, aloft: false, at: new T.Vector3(), pitch: 0 }
  }

  function hide() {
    for (const f of flyers) f.model.root.visible = f.aloft = false
  }

  function update({ planes, ship, time, dt, weather, dusk, eye, scoped, shade }: SortieFrame) {
    // Built along with the ship rather than in the middle of the first launch.
    const wanted = Math.max(planes.length, ship.ship === 'mizuho' ? FLIGHT : 0)
    while (flyers.length < wanted) flyers.push(build())

    flyers.forEach((f, i) => {
      const { root, spin } = f.model
      const p = planes[i]
      if (!p) {
        root.visible = f.aloft = false
        return
      }
      // Raise or lower the nose with the climb actually flown.
      const run = Math.hypot(p.x - f.at.x, p.z - f.at.z)
      if (!f.aloft) f.pitch = 0
      else if (dt > 0 && run > 0.001) {
        const climb = T.MathUtils.clamp(Math.atan2(p.y - f.at.y, run) * 0.8, -0.3, 0.35)
        f.pitch += (climb - f.pitch) * (1 - Math.exp(-dt * 4))
      }
      f.aloft = true
      f.at.set(p.x, p.y, p.z)

      // Grow out of the deck on launch. Through the glass, a plane passing right
      // by the lens stays out of the way until it is clear. From the normal view
      // a distant one is drawn a little larger, so it can be followed by eye.
      const range = eye.distanceTo(f.at)
      const reach = Math.hypot(p.x - ship.x, p.y - 2, p.z - ship.z)
      const scale = scoped
        ? smooth((range - 10) / 20)
        : (0.3 + 0.7 * smooth(reach / 14)) * T.MathUtils.clamp(range / 80, 1, 1.7)
      root.visible = scale > 0.01
      root.position.copy(f.at)
      root.rotation.set(p.bank, -p.yaw, f.pitch, 'YZX')
      root.scale.setScalar(Math.max(0.01, SIZE * scale))
      spin(time * 34 + i)

      const off = Math.max(0, p.y) / (dusk ? 14 : 31)
      const sx = p.x - 32 * off,
        sz = p.z + 22 * off
      if (off < 1 && !isLand('duel', sx, sz))
        shade(
          sx,
          sz,
          p.yaw,
          2.6 * scale,
          3.2 * scale,
          (weather === 'clear' ? 0.34 : 0.12) * (dusk ? 0.5 : 1) * (1 - off),
        )
    })
  }

  return { update, hide }
}
