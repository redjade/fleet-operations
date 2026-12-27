import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  createShip,
  aircraft,
  SHIP_PARTS,
  type ShipModel,
  type PartId,
} from './ship'
import { sea, type Weather } from './sea'
import { effects } from './effects'
import {
  clamp,
  FULL_SPEED,
  HARBOR_ZONE,
  type World,
  type Boat,
  type Mode,
  type ShipClass,
} from './sim'

type ShipEntry = {
  kind: ShipClass
  tint: number
  model: ShipModel
  plane: T.Object3D
}

export type InspectState = {
  ship: ShipClass
  part: PartId | null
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
    initialized = false,
    lastWorld: World | null = null,
    lastPlayer: Boat | null = null
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight)
    if (initialized) reset(wide, lastWorld?.mode)
  }
  window.addEventListener('resize', resize)
  document.addEventListener('fullscreenchange', resize)
  document.addEventListener('webkitfullscreenchange', resize)
  resize()
  function reset(overhead = false, mode?: Mode) {
    wide = overhead
    const r = Math.max(1, 1.62 / camera.aspect)
    const activeMode = mode ?? lastWorld?.mode ?? 'training'
    if (wide) {
      camera.position
        .set(0.01, Math.min(800, 620 * Math.max(1, 1 / camera.aspect)), 1)
        .add(orbit.target)
    } else if (activeMode === 'duel') {
      const px = lastPlayer?.x ?? orbit.target.x
      const pz = lastPlayer?.z ?? orbit.target.z
      const foe = lastWorld?.boats.find(
        (o) => lastPlayer && o.team !== lastPlayer.team && o.hp > 0,
      )
      let dx = foe ? foe.x - px : -px
      let dz = foe ? foe.z - pz : -pz
      const len = Math.hypot(dx, dz)
      if (len > 0.1) {
        dx /= len
        dz /= len
      } else {
        dx = 1
        dz = 0
      }
      const ang = 0.3
      const rx = dx * Math.cos(ang) - dz * Math.sin(ang)
      const rz = dx * Math.sin(ang) + dz * Math.cos(ang)
      camera.position.set(
        orbit.target.x - rx * 64 * r,
        orbit.target.y + 27 * r,
        orbit.target.z - rz * 64 * r,
      )
    } else {
      camera.position.set(-16 * r, 8.85 * r, 29 * r).add(orbit.target)
    }
    orbit.update()
  }
  reset()
  initialized = true
  const fx = effects(scene)
  const water = sea(scene, renderer, fx)
  const scoutTemplate = aircraft()
  const ships: (ShipEntry | null)[] = Array(8).fill(null)

  // Dedicated read-only preview ship when inspecting the other ship in Training.
  const previewModels: Partial<Record<ShipClass, ShipModel>> = {}
  function getPreview(kind: ShipClass): ShipModel {
    let m = previewModels[kind]
    if (!m) {
      m = createShip(kind, 0)
      m.root.traverse((c) => c.layers.enable(1))
      m.root.visible = false
      scene.add(m.root)
      previewModels[kind] = m
    }
    return m
  }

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
      new T.MeshBasicMaterial({
        color: c,
        side: T.DoubleSide,
        fog: false,
      }),
    )
    o.rotation.x = -Math.PI / 2
    scene.add(o)
    return o
  }
  const goal = marker(0x72ffdc),
    aim = marker(0xffbd5e)

  // Harbor repair & resupply anchorage zone ring + 4 mooring buoys (duel only).
  const harborZoneGroup = new T.Group()
  const hzRingMat = new T.MeshBasicMaterial({
    color: 0x45e0a8,
    transparent: true,
    opacity: 0.45,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const hzRing = new T.Mesh(
    new T.RingGeometry(HARBOR_ZONE.r - 0.65, HARBOR_ZONE.r + 0.35, 64),
    hzRingMat,
  )
  hzRing.rotation.x = -Math.PI / 2
  const hzFillMat = new T.MeshBasicMaterial({
    color: 0x2ec492,
    transparent: true,
    opacity: 0.08,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const hzFill = new T.Mesh(new T.CircleGeometry(HARBOR_ZONE.r - 0.65, 64), hzFillMat)
  hzFill.rotation.x = -Math.PI / 2
  harborZoneGroup.add(hzFill, hzRing)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4
    const mb = new T.Mesh(
      new T.CylinderGeometry(0.45, 0.62, 0.9, 10),
      new T.MeshStandardMaterial({ color: i % 2 ? 0xe8b94f : 0x35c995 }),
    )
    mb.position.set(
      Math.cos(ang) * (HARBOR_ZONE.r - 1.2),
      0.32,
      Math.sin(ang) * (HARBOR_ZONE.r - 1.2),
    )
    const tip = new T.Mesh(
      new T.SphereGeometry(0.24, 8, 6),
      new T.MeshBasicMaterial({ color: 0xbaffde, fog: false }),
    )
    tip.position.y = 0.68
    mb.add(tip)
    harborZoneGroup.add(mb)
  }
  harborZoneGroup.position.set(HARBOR_ZONE.x, 0.36, HARBOR_ZONE.z)
  harborZoneGroup.visible = false
  scene.add(harborZoneGroup)

  // Pool of incoming enemy shell warning rings (fog:false keeps alerts crisp in fog/storm).
  const warnings = Array.from({ length: 12 }, () => {
    const g = new T.Group()
    const outerMat = new T.MeshBasicMaterial({
      color: 0xff5b4a,
      transparent: true,
      opacity: 0.9,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const outer = new T.Mesh(new T.RingGeometry(7.4, 8.3, 48), outerMat)
    outer.rotation.x = -Math.PI / 2
    const innerMat = new T.MeshBasicMaterial({
      color: 0xff6b52,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const inner = new T.Mesh(new T.CircleGeometry(7.4, 48), innerMat)
    inner.rotation.x = -Math.PI / 2
    g.add(inner, outer)
    g.visible = false
    scene.add(g)
    return { g, inner, outerMat }
  })

  // 6 glowing interactive 3D hotspot pins for Encyclopedia part inspection.
  const pins = Array.from({ length: 6 }, () => {
    const g = new T.Group()
    const coreMat = new T.MeshBasicMaterial({
      color: 0xffd76a,
      transparent: true,
      opacity: 0.88,
      depthTest: false,
      fog: false,
    })
    const core = new T.Mesh(new T.SphereGeometry(0.2, 16, 12), coreMat)
    core.renderOrder = 7
    const haloMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthTest: false,
      fog: false,
    })
    const halo = new T.Mesh(new T.RingGeometry(0.32, 0.42, 24), haloMat)
    halo.renderOrder = 6
    const hitMat = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    })
    const hit = new T.Mesh(new T.SphereGeometry(0.62, 10, 8), hitMat)
    g.add(core, halo, hit)
    g.visible = false
    g.userData.partId = ''
    scene.add(g)
    return { g, core, coreMat, halo, haloMat }
  })

  const ray = new T.Raycaster(),
    mouse = new T.Vector2(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let down = [0, 0],
    drag = false,
    active = 0
  let lastInspect: InspectState | null = null
  let inspectRoot: T.Object3D | null = null
  let inspectYaw = 0
  let shakeAmt = 0
  let lastDrawTime = -1
  const savedCam = new T.Vector3()
  const tmpV = new T.Vector3()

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
    if (lastInspect) {
      for (const pin of pins) {
        if (pin.g.visible && ray.intersectObject(pin.g, true).length) {
          act('part', pin.g.userData.partId)
          return
        }
      }
      return
    }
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
    if (hit) {
      const lim = lastWorld?.mode === 'duel' ? 228 : 210
      act('sail', [clamp(hit.x, lim), clamp(hit.z, lim)])
    }
  }

  function applyPartCamera(ship: ShipClass, partId: PartId | null) {
    if (!inspectRoot) return
    inspectRoot.updateMatrixWorld(true)
    if (!partId) {
      const center = tmpV.set(0, 1.65, 0).applyMatrix4(inspectRoot.matrixWorld)
      orbit.target.copy(center)
      const r = Math.max(1, 1.62 / camera.aspect)
      camera.position
        .set(-16 * r, 8.85 * r, 29 * r)
        .add(orbit.target)
      orbit.update()
      return
    }
    const part = SHIP_PARTS[ship].find((p) => p.id === partId)
    if (!part) return
    const targetPos = new T.Vector3(...part.pos).applyMatrix4(
      inspectRoot.matrixWorld,
    )
    const offset = new T.Vector3(...part.cam).applyAxisAngle(
      new T.Vector3(0, 1, 0),
      -inspectYaw,
    )
    orbit.target.copy(targetPos)
    camera.position.copy(targetPos).add(offset)
    orbit.update()
  }

  function draw(
    w: World,
    b: Boat,
    target: number,
    dusk: boolean,
    weather: Weather,
    inspect: InspectState | null,
  ) {
    lastWorld = w
    lastPlayer = b
    lastInspect = inspect
    active = b.slot
    const t = w.time
    const motionScale =
      weather === 'typhoon'
        ? 2.85
        : weather === 'storm'
          ? 2.1
          : weather === 'fog'
            ? 0.75
            : 1.0
    for (const s of ships) {
      if (s) s.model.root.visible = s.plane.visible = false
    }
    for (const m of Object.values(previewModels)) {
      if (m) m.root.visible = false
    }

    const mark = w.mode === 'training' ? w.targets[target] : undefined
    const foe =
      w.mode === 'duel'
        ? (w.boats.find(
            (o) => o.slot === target && o.team !== b.team && o.hp > 0,
          ) ?? w.boats.find((o) => o.team !== b.team && o.hp > 0))
        : undefined
    for (const p of w.boats) {
      const tint =
        p.ship === 'iowa' &&
        ((w.mode === 'training' && p.slot > 0) ||
          (w.mode === 'duel' && p.team === 1))
          ? 1
          : 0
      const { model, plane } = ensureShip(p.slot, p.ship, tint)
      const { root, turrets, scoutPos } = model
      root.visible = true
      if (p.hp <= 0) {
        root.position.set(p.x, -0.65, p.z)
        root.rotation.set(0.22, -p.yaw, -0.05, 'YXZ')
        plane.visible = false
        continue
      }
      root.position.set(p.x, 0.1 * motionScale * Math.sin(t * 1.25), p.z)
      const heel = -0.12 * p.yawRate * (p.speed / FULL_SPEED)
      root.rotation.set(
        0.022 * motionScale * Math.cos(t * 1.05) + heel,
        -p.yaw,
        0.009 * motionScale * Math.sin(t),
        'YXZ',
      )
      const firing = w.shots.find(
        (s) => s.from === p.slot && s.caliber === 'main' && !s.resolved,
      )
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
          ? Math.min(0.4, Math.max(0.14, 0.14 + dist / 520))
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

    // Read-only ship inspection target (never mutates world state).
    let inspectBoat: Boat = b
    inspectRoot = ships[b.slot]?.model.root ?? null
    inspectYaw = b.yaw
    if (inspect) {
      const liveMatch = w.boats.find((o) => o.ship === inspect.ship)
      if (liveMatch) {
        inspectBoat = liveMatch
        inspectRoot = ships[liveMatch.slot]?.model.root ?? null
        inspectYaw = liveMatch.yaw
      } else {
        const ownEntry = ships[b.slot]
        if (ownEntry) {
          ownEntry.model.root.visible = false
          ownEntry.plane.visible = false
        }
        const preview = getPreview(inspect.ship)
        preview.root.visible = true
        preview.root.position.set(b.x, 0.1 * Math.sin(t * 1.25), b.z)
        preview.root.rotation.set(0.022 * Math.cos(t), -b.yaw, 0.009 * Math.sin(t), 'YXZ')
        inspectRoot = preview.root
        inspectYaw = b.yaw
      }
    }

    // Update 3D part hotspot pins.
    if (inspect && inspectRoot) {
      inspectRoot.updateMatrixWorld(true)
      const parts = SHIP_PARTS[inspect.ship]
      const pulse = 1 + 0.14 * Math.sin(performance.now() * 0.006)
      pins.forEach((pin, i) => {
        const part = parts[i]
        pin.g.visible = !!part
        if (!part) return
        pin.g.userData.partId = part.id
        const selected = inspect.part === part.id
        pin.g.position
          .set(part.pos[0], part.pos[1] + (selected ? 0.55 : 0.25), part.pos[2])
          .applyMatrix4(inspectRoot!.matrixWorld)
        pin.g.quaternion.copy(camera.quaternion)
        const camDist = camera.position.distanceTo(pin.g.position)
        const scale = Math.max(0.28, Math.min(1.35, camDist * 0.032))
        pin.g.scale.setScalar(scale)
        pin.core.scale.setScalar(selected ? 1.05 : 0.85)
        pin.halo.scale.setScalar(selected ? 1.15 * pulse : 0.9)
        pin.coreMat.color.set(selected ? 0x5fffe0 : 0xffd76a)
        pin.coreMat.opacity = selected ? 0.88 : 0.62
        pin.haloMat.opacity = selected ? 0.88 : 0.58
      })
    } else {
      for (const pin of pins) pin.g.visible = false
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
      weather,
      camera.position,
    )
    const incoming = w.shots.filter((s) => s.team !== b.team && !s.resolved)
    warnings.forEach((ring, i) => {
      const s = incoming[i]
      ring.g.visible = !inspect && !!s
      if (s) {
        const progress = Math.max(
          0.05,
          Math.min(1, s.age / (s.duration || 1.8)),
        )
        ring.g.position.set(s.tx, 0.48, s.tz)
        ring.inner.scale.setScalar(progress)
        ring.outerMat.opacity = 0.72 + 0.28 * Math.sin(t * 10)
      }
    })
    harborZoneGroup.visible = w.mode === 'duel' && !inspect
    if (harborZoneGroup.visible) {
      const docked = b.harbor === 'repair' || b.harbor === 'resupply'
      hzRingMat.opacity = docked
        ? 0.75 + 0.2 * Math.sin(t * 5)
        : 0.38 + 0.14 * Math.sin(t * 2.2)
      hzFillMat.opacity = docked ? 0.16 : 0.06
    }

    goal.visible = !inspect && !!b.goal && b.hp > 0
    if (b.goal) goal.position.set(b.goal[0], 0.39, b.goal[1])
    if (w.mode === 'training') {
      aim.visible = !inspect && !!mark?.hp
      if (mark) {
        aim.position.set(mark.x, 0.5, mark.z)
        aim.scale.setScalar(1.54 + 0.12 * Math.sin(t * 3))
      }
    } else {
      aim.visible = !inspect && !!foe && foe.hp > 0
      if (foe) {
        aim.position.set(foe.x, 0.5, foe.z)
        aim.scale.setScalar(4.4 + 0.18 * Math.sin(t * 3))
      }
    }

    let center: T.Vector3
    if (wide && !inspect) {
      center = new T.Vector3(0, 0, 0)
    } else if (inspect && inspect.part && inspectRoot) {
      const part = SHIP_PARTS[inspect.ship].find((p) => p.id === inspect.part)
      center = part
        ? new T.Vector3(...part.pos).applyMatrix4(inspectRoot.matrixWorld)
        : new T.Vector3(inspectBoat.x, 1.65, inspectBoat.z)
    } else {
      center = new T.Vector3(inspectBoat.x, 1.65, inspectBoat.z)
    }
    camera.position.add(center.clone().sub(orbit.target))
    orbit.target.copy(center)
    orbit.update()

    const other =
      foe ?? w.boats.find((o) => o.slot !== b.slot && o.hp > 0) ?? null
    const flash = water(t, b, other, w.mode, dusk, weather, camera)
    const advancing = lastDrawTime >= 0 && t > lastDrawTime
    if (advancing) {
      shakeAmt *= Math.exp(-(t - lastDrawTime) * 5.2)
      if (shakeAmt < 0.004) shakeAmt = 0
    }
    lastDrawTime = t
    if (advancing && shakeAmt > 0 && !inspect) {
      savedCam.copy(camera.position)
      camera.position.x += Math.sin(t * 67) * shakeAmt
      camera.position.y += Math.cos(t * 53) * shakeAmt * 0.72
      camera.position.z += Math.sin(t * 43 + 1.1) * shakeAmt * 0.55
      renderer.render(scene, camera)
      camera.position.copy(savedCam)
    } else {
      renderer.render(scene, camera)
    }
    return flash > 0.35
  }
  return {
    draw,
    reset,
    shake: (strength: number) => {
      shakeAmt = Math.min(0.85, Math.max(shakeAmt, strength))
    },
    focusPart: (ship: ShipClass, partId: PartId | null) => {
      applyPartCamera(ship, partId)
    },
  }
}
