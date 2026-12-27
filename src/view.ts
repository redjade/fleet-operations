import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { createShip, aircraft, type ShipModel } from './ship'
import { sea } from './sea'
import { effects } from './effects'
import { clamp, FULL_SPEED, type World, type Boat, type ShipClass } from './sim'

type ShipEntry = {
  kind: ShipClass
  tint: number
  model: ShipModel
  plane: T.Object3D
}

export function view(
  canvas: HTMLCanvasElement,
  act: (k: string, v?: unknown) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.06, 1900)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minDistance = 4
  orbit.maxDistance = 800
  orbit.maxPolarAngle = 1.51
  let wide = false,
    initialized = false
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight)
    if (initialized) reset(wide)
  }
  window.addEventListener('resize', resize)
  resize()
  function reset(overhead = false) {
    wide = overhead
    const r = Math.max(1, 1.62 / camera.aspect)
    camera.position
      .set(
        ...((wide
          ? [0.01, Math.min(800, 595 * Math.max(1, 1 / camera.aspect)), 1]
          : [-16 * r, 8.85 * r, 29 * r]) as [number, number, number]),
      )
      .add(orbit.target)
    orbit.update()
  }
  reset()
  initialized = true
  const fx = effects(scene)
  const water = sea(scene, renderer, fx)
  const scoutTemplate = aircraft()
  const ships: (ShipEntry | null)[] = Array(8).fill(null)

  function ensureShip(slot: number, kind: ShipClass, tint: number): ShipEntry {
    const existing = ships[slot]
    if (existing && existing.kind === kind && existing.tint === tint)
      return existing
    if (existing) {
      scene.remove(existing.model.root, existing.plane)
    }
    const model = createShip(kind, tint)
    model.root.traverse((child) => child.layers.enable(1))
    const plane = scoutTemplate.clone()
    scene.add(model.root, plane)
    const entry: ShipEntry = { kind, tint, model, plane }
    ships[slot] = entry
    return entry
  }

  const buoys = Array.from({ length: 5 }, () => {
    const o = new T.Group()
    for (const [y, h, r, c] of [
      [0.61, 2.78, 3.3, 0xe34723],
      [2.3, 0.7, 2, 0xffedbe],
      [3.4, 1.6, 1.3, 0xef4126],
      [5.2, 2, 0.21, 0xfff9e9],
      [6.4, 0.48, 0.51, 0xffba29],
    ]) {
      const part = new T.Mesh(
        new T.CylinderGeometry(r * 0.8, r, h, 14),
        new T.MeshStandardMaterial({ color: c }),
      )
      part.position.y = y
      o.add(part)
    }
    scene.add(o)
    return o
  })
  const marker = (c: number) => {
    const o = new T.Mesh(
      new T.RingGeometry(3.5, 3.8, 60),
      new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }),
    )
    o.rotation.x = -Math.PI / 2
    scene.add(o)
    return o
  }
  const goal = marker(0x72ffdc),
    aim = marker(0xffbd5e)

  // Pool of incoming enemy shell warning rings showing impact zone and ETA.
  const warnings = Array.from({ length: 6 }, () => {
    const g = new T.Group()
    const outerMat = new T.MeshBasicMaterial({
      color: 0xff5b4a,
      transparent: true,
      opacity: 0.9,
      side: T.DoubleSide,
      depthWrite: false,
    })
    const outer = new T.Mesh(new T.RingGeometry(7.4, 8.3, 48), outerMat)
    outer.rotation.x = -Math.PI / 2
    const innerMat = new T.MeshBasicMaterial({
      color: 0xff6b52,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      depthWrite: false,
    })
    const inner = new T.Mesh(new T.CircleGeometry(7.4, 48), innerMat)
    inner.rotation.x = -Math.PI / 2
    g.add(inner, outer)
    g.visible = false
    scene.add(g)
    return { g, inner, outerMat }
  })

  const ray = new T.Raycaster(),
    mouse = new T.Vector2(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let down = [0, 0],
    drag = false,
    active = 0
  let lastWorld: World | null = null
  let lastPlayer: Boat | null = null
  let shakeAmt = 0
  let lastDrawTime = -1
  const savedCam = new T.Vector3()
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY]
    drag = !e.isPrimary
  }
  canvas.onpointerup = (e) => {
    if (drag || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    mouse.set(
      (e.clientX / innerWidth) * 2 - 1,
      1 - (e.clientY / innerHeight) * 2,
    )
    ray.setFromCamera(mouse, camera)
    if (lastWorld?.mode === 'duel' && lastPlayer) {
      for (const o of lastWorld.boats) {
        if (o.team === lastPlayer.team || o.hp <= 0) continue
        const entry = ships[o.slot]
        if (
          entry?.model.root.visible &&
          ray.intersectObject(entry.model.root).length
        ) {
          act('aim', o.slot)
          return
        }
      }
    } else {
      for (let i = 0; i < 5; i++)
        if (buoys[i].visible && ray.intersectObject(buoys[i]).length) {
          act('aim', i)
          return
        }
    }
    const own = ships[active]
    if (own && ray.intersectObject(own.model.root).length) {
      act('book')
      return
    }
    const hit = ray.ray.intersectPlane(plane, new T.Vector3())
    if (hit) act('sail', [clamp(hit.x, 210), clamp(hit.z, 210)])
  }
  function draw(
    w: World,
    b: Boat,
    target: number,
    dusk: boolean,
    focus: number,
  ) {
    lastWorld = w
    lastPlayer = b
    active = b.slot
    const t = w.time
    for (const s of ships) {
      if (s) s.model.root.visible = s.plane.visible = false
    }
    const mark = w.mode === 'training' ? w.targets[target] : undefined
    const foe =
      w.mode === 'duel'
        ? (w.boats.find(
            (o) => o.slot === target && o.team !== b.team && o.hp > 0,
          ) ?? w.boats.find((o) => o.team !== b.team && o.hp > 0))
        : undefined
    for (const p of w.boats) {
      const tint = w.mode === 'training' && p.ship === 'iowa' && p.slot > 0 ? 1 : 0
      const { model, plane } = ensureShip(p.slot, p.ship, tint)
      const { root, turrets, scoutPos } = model
      root.visible = true
      if (p.hp <= 0) {
        root.position.set(p.x, -0.65, p.z)
        root.rotation.set(0.22, -p.yaw, -0.05, 'YXZ')
        plane.visible = false
        continue
      }
      root.position.set(p.x, 0.1 * Math.sin(t * 1.2), p.z)
      const heel = -0.12 * p.yawRate * (p.speed / FULL_SPEED)
      root.rotation.set(
        0.022 * Math.cos(t) + heel,
        -p.yaw,
        0.009 * Math.sin(t),
        'YXZ',
      )
      const firing = w.shots.find((s) => s.from === p.slot && !s.resolved)
      let aimPt: { x: number; z: number } | undefined
      if (firing) aimPt = { x: firing.tx, z: firing.tz }
      else if (w.mode === 'training') aimPt = mark
      else aimPt = w.boats.find((o) => o.team !== p.team && o.hp > 0)

      if (aimPt) {
        const dx = aimPt.x - p.x,
          dz = aimPt.z - p.z
        const dist = Math.hypot(dx, dz)
        const a = p.yaw - Math.atan2(dz, dx)
        const elev = firing
          ? Math.min(0.38, Math.max(0.14, 0.14 + dist / 520))
          : 0.115
        for (const rig of turrets) {
          const delta = Math.atan2(
            Math.sin(a - rig.restYaw),
            Math.cos(a - rig.restYaw),
          )
          rig.obj.rotation.y = rig.restYaw + clamp(delta, rig.arcLimit)
          rig.guns.rotation.z = elev
        }
      }
      plane.visible = p.ai === null
      if (plane.visible) {
        if (!p.flight) {
          root.updateMatrix()
          plane.position
            .set(scoutPos[0], scoutPos[1], scoutPos[2])
            .applyMatrix4(root.matrix)
          plane.quaternion.copy(root.quaternion)
          plane.rotateY(Math.PI)
        } else {
          const u = (16 - p.flight) / 16
          const r = Math.sin(u * Math.PI)
          root.updateMatrix()
          plane.position
            .set(
              scoutPos[0] - 37 * Math.sin(2 * Math.PI * u),
              scoutPos[1] + 11 * r,
              scoutPos[2] - 34 * r * r,
            )
            .applyMatrix4(root.matrix)
          plane.rotation.x = 0
          plane.rotation.y =
            -p.yaw +
            Math.atan2(
              34 * Math.sin(2 * Math.PI * u),
              -74 * Math.cos(2 * Math.PI * u),
            )
          plane.rotation.z = 0.12 * Math.cos(Math.PI * u)
        }
      }
    }
    buoys.forEach((o, i) => {
      const v = w.targets[i]
      o.visible = !!v?.hp
      if (v) o.position.set(v.x, 0.22 * Math.cos(i + t), v.z)
    })
    fx.salvo(
      w,
      b,
      ships.map((s) => s?.model ?? null),
      dusk,
    )
    const incoming = w.shots.filter((s) => s.team !== b.team && !s.resolved)
    warnings.forEach((ring, i) => {
      const s = incoming[i]
      ring.g.visible = !!s
      if (s) {
        const progress = Math.max(
          0.05,
          Math.min(1, s.age / (s.duration || 1.8)),
        )
        ring.g.position.set(s.tx, 0.48, s.tz)
        ring.inner.scale.setScalar(progress)
        ring.outerMat.opacity = 0.7 + 0.3 * Math.sin(t * 10)
      }
    })
    goal.visible = !!b.goal && b.hp > 0
    if (b.goal) goal.position.set(b.goal[0], 0.39, b.goal[1])
    if (w.mode === 'training') {
      aim.visible = !!mark?.hp
      if (mark) {
        aim.position.set(mark.x, 0.5, mark.z)
        aim.scale.setScalar(1.54 + 0.12 * Math.sin(t * 3))
      }
    } else {
      aim.visible = !!foe && foe.hp > 0
      if (foe) {
        aim.position.set(foe.x, 0.5, foe.z)
        aim.scale.setScalar(4.4 + 0.18 * Math.sin(t * 3))
      }
    }
    const offset =
      b.ship === 'bismarck'
        ? focus === 1
          ? 8.4
          : focus === 2
            ? 3.1
            : focus === 3
              ? -1.2
              : 0
        : focus === 1
          ? 8
          : focus === 2
            ? 1.8
            : focus === 3
              ? -14
              : 0
    const center =
      wide && !focus
        ? new T.Vector3(0, 0, 0)
        : new T.Vector3(
            b.x + Math.cos(b.yaw) * offset,
            focus === 2 ? 3.3 : 1.65,
            b.z + Math.sin(b.yaw) * offset,
          )
    camera.position.add(center.clone().sub(orbit.target))
    orbit.target.copy(center)
    orbit.update()
    const other =
      foe ?? w.boats.find((o) => o.slot !== b.slot && o.hp > 0) ?? null
    water(t, b, other, dusk, camera)
    const advancing = lastDrawTime >= 0 && t > lastDrawTime
    if (advancing) {
      shakeAmt *= Math.exp(-(t - lastDrawTime) * 5.2)
      if (shakeAmt < 0.004) shakeAmt = 0
    }
    lastDrawTime = t
    if (advancing && shakeAmt > 0) {
      savedCam.copy(camera.position)
      camera.position.x += Math.sin(t * 67) * shakeAmt
      camera.position.y += Math.cos(t * 53) * shakeAmt * 0.72
      camera.position.z += Math.sin(t * 43 + 1.1) * shakeAmt * 0.55
      renderer.render(scene, camera)
      camera.position.copy(savedCam)
    } else {
      renderer.render(scene, camera)
    }
  }
  return {
    draw,
    reset,
    shake: (strength: number) => {
      shakeAmt = Math.min(0.85, Math.max(shakeAmt, strength))
    },
    focus: (id: number) => {
      if (!id) return reset()
      camera.position.copy(orbit.target).add(new T.Vector3(-3, 4, 8))
      orbit.update()
    },
  }
}
