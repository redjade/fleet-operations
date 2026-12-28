import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  createShip,
  aircraft,
  HULL_PROFILES,
  SHIP_PARTS,
  type ShipModel,
  type PartId,
} from './ship'
import { sea, seaHeight, seaState, type Weather } from './sea'
import { createRadarFx, effects } from './effects'
import { createDestroyerFx } from './destroyer'
import {
  clamp,
  FULL_SPEED,
  HARBOR_ZONE,
  SHIP_STATS,
  TURRET_REST_ELEV,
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

type InspectFreeFrame = {
  left: number
  top: number
  width: number
  height: number
  cx: number
  cy: number
}

type InspectCamAnim = {
  startTime: number
  duration: number
  fromLocal: T.Vector3
  toLocal: T.Vector3
  fromTheta: number
  toTheta: number
  fromPhi: number
  toPhi: number
  fromDist: number
  toDist: number
}

const INSPECT_MIN_DIST = 0.6
const Y_AXIS = new T.Vector3(0, 1, 0)
const INSPECT_HULL_DIMS: Record<
  ShipClass,
  { deckY: number; topY: number; pivotY: number }
> = {
  iowa: { deckY: 1.55, topY: 6.9, pivotY: 1.9 },
  washington: { deckY: 1.55, topY: 6.95, pivotY: 1.9 },
  bismarck: { deckY: 1.5, topY: 6.8, pivotY: 1.88 },
  tiger: { deckY: 1.32, topY: 5.95, pivotY: 1.62 },
  asashio: { deckY: 1.05, topY: 3.85, pivotY: 1.15 },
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
  orbit.screenSpacePanning = true
  orbit.zoomToCursor = false
  orbit.minDistance = 4
  orbit.maxDistance = 800
  orbit.maxPolarAngle = 1.51
  let wide = false,
    initialized = false,
    lastWorld: World | null = null,
    lastPlayer: Boat | null = null
  let lastInspect: InspectState | null = null
  let inspectRoot: T.Object3D | null = null
  let inspectYaw = 0
  let wasInspecting = false
  let prevInspectShip: ShipClass | null = null
  let justEnteredInspect = false
  let userMovedInspectCam = false
  let internalOrbitUpdate = false
  let viewOffsetApplied = false
  let lastViewOffsetKey = ''
  let lastFramedW = 0
  let lastFramedH = 0
  let lastFramedPart: PartId | null = null
  let camAnim: InspectCamAnim | null = null
  let deferredFocus: { ship: ShipClass; partId: PartId | null } | null = null
  let hasInspectPivot = false
  let shakeAmt = 0
  let lastDrawTime = -1
  let reduceMotion = false
  const inspectPivotLocal = new T.Vector3()
  const lastInspectTargetWorld = new T.Vector3()
  const lastInspectInvMatrix = new T.Matrix4()
  const savedCam = new T.Vector3()
  const tmpV = new T.Vector3()
  const tmpV2 = new T.Vector3()
  const tmpMat = new T.Matrix4()

  function syncOrbit() {
    internalOrbitUpdate = true
    orbit.update()
    internalOrbitUpdate = false
  }

  orbit.addEventListener('change', () => {
    if (lastInspect && !internalOrbitUpdate) {
      camAnim = null
      userMovedInspectCam = true
    }
  })

  function arePinsHidden(): boolean {
    return !!document.querySelector('.book-shell[data-pins="off"]')
  }

  function getInspectFrame(): InspectFreeFrame {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const el = document.querySelector('.book-frame')
    if (el) {
      const r = el.getBoundingClientRect()
      const left = Math.max(0, Math.min(w, r.left))
      const top = Math.max(0, Math.min(h, r.top))
      const right = Math.max(left, Math.min(w, r.right))
      const bottom = Math.max(top, Math.min(h, r.bottom))
      const width = right - left
      const height = bottom - top
      if (width >= 40 && height >= 40) {
        return {
          left,
          top,
          width,
          height,
          cx: left + width * 0.5,
          cy: top + height * 0.5,
        }
      }
    }
    return { left: 0, top: 0, width: w, height: h, cx: w * 0.5, cy: h * 0.5 }
  }

  function clearInspectViewOffset() {
    if (!viewOffsetApplied && !lastViewOffsetKey) return
    camera.clearViewOffset()
    camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight)
    camera.updateProjectionMatrix()
    viewOffsetApplied = false
    lastViewOffsetKey = ''
  }

  function applyInspectViewOffset(force = false) {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const frame = getInspectFrame()
    const ox = clamp(w * 0.5 - frame.cx, w * 0.36)
    const oy = clamp(h * 0.5 - frame.cy, h * 0.36)
    const key = `${w}|${h}|${Math.round(ox * 2)}|${Math.round(oy * 2)}`
    if (force || key !== lastViewOffsetKey) {
      camera.aspect = w / h
      if (Math.abs(ox) < 0.5 && Math.abs(oy) < 0.5) {
        camera.clearViewOffset()
        viewOffsetApplied = false
      } else {
        camera.setViewOffset(w, h, ox, oy, w, h)
        viewOffsetApplied = true
      }
      camera.updateProjectionMatrix()
      lastViewOffsetKey = key
    }
    return { frame, ox, oy }
  }

  function configureOrbitForInspect(
    inspect: InspectState | null,
    maxDist?: number,
  ) {
    if (inspect) {
      orbit.enablePan = true
      orbit.screenSpacePanning = true
      orbit.zoomToCursor = true
      orbit.minDistance = INSPECT_MIN_DIST
      orbit.maxDistance = Math.max(110, maxDist ?? orbit.maxDistance)
      orbit.maxPolarAngle = 1.51
    } else {
      orbit.enablePan = false
      orbit.zoomToCursor = false
      orbit.minDistance = 4
      orbit.maxDistance = 800
      orbit.maxPolarAngle = 1.51
    }
  }

  function clampInspectPivotLocal(v: T.Vector3, ship: ShipClass): T.Vector3 {
    const prof = HULL_PROFILES[ship]
    const maxX = prof.halfLength + 2.5
    const maxZ = Math.max(3.2, prof.maxHalfBeam + 2.4)
    const maxY = ship === 'asashio' ? 5.2 : ship === 'tiger' ? 7.2 : 8.6
    v.x = clamp(v.x, maxX)
    v.z = clamp(v.z, maxZ)
    v.y = T.MathUtils.clamp(v.y, -0.15, maxY)
    return v
  }

  function inspectAvailTan(
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
    fillX: number,
    fillY: number,
  ) {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    const tanVFull = Math.tan(T.MathUtils.degToRad(camera.fov * 0.5))
    const tanHFull = tanVFull * (w / h)
    const projCx = w * 0.5 - ox
    const projCy = h * 0.5 - oy
    const availHalfX = Math.max(
      24,
      Math.min(projCx - frame.left, frame.left + frame.width - projCx),
    )
    const availHalfY = Math.max(
      24,
      Math.min(projCy - frame.top, frame.top + frame.height - projCy),
    )
    return {
      tanH: Math.max(0.06, tanHFull * (availHalfX / (w * 0.5)) * fillX),
      tanV: Math.max(0.06, tanVFull * (availHalfY / (h * 0.5)) * fillY),
    }
  }

  function computeOverviewPose(
    ship: ShipClass,
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
  ) {
    const prof = HULL_PROFILES[ship]
    const dims = INSPECT_HULL_DIMS[ship]
    const frameAspect = frame.width / Math.max(1, frame.height)
    const portraitBlend = T.MathUtils.clamp((1.15 - frameAspect) / 0.45, 0, 1)
    const fillX = T.MathUtils.lerp(0.86, 0.89, portraitBlend)
    const { tanH, tanV } = inspectAvailTan(frame, ox, oy, fillX, 0.84)
    const dirLocal = new T.Vector3(
      T.MathUtils.lerp(0.42, 0.58, portraitBlend),
      T.MathUtils.lerp(0.24, 0.28, portraitBlend),
      T.MathUtils.lerp(0.875, 0.765, portraitBlend),
    ).normalize()
    const fwd = dirLocal.clone().negate()
    const right = new T.Vector3().crossVectors(fwd, Y_AXIS).normalize()
    const up = new T.Vector3().crossVectors(right, fwd).normalize()
    const L = prof.halfLength * 1.02
    const B = prof.maxHalfBeam * 1.04
    let dist = Math.max(5, prof.halfLength * 0.9)
    const fitBox = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
    ) => {
      for (const cx of [x0, x1]) {
        for (const cy of [y0, y1]) {
          for (const cz of [z0, z1]) {
            const rx = cx
            const ry = cy - dims.pivotY
            const rz = cz
            const zRel = rx * fwd.x + ry * fwd.y + rz * fwd.z
            const xRel = Math.abs(rx * right.x + ry * right.y + rz * right.z)
            const yRel = Math.abs(rx * up.x + ry * up.y + rz * up.z)
            const need = Math.max(xRel / tanH, yRel / tanV) - zRel
            if (need > dist) dist = need
          }
        }
      }
    }
    fitBox(-L, L, -0.15, dims.deckY, -B, B)
    fitBox(-L * 0.48, L * 0.42, dims.deckY, dims.topY, -B * 0.85, B * 0.85)
    dist = T.MathUtils.clamp(
      dist,
      Math.max(5, prof.halfLength * 0.9),
      Math.max(150, prof.halfLength * 9),
    )
    const pivotLocal = new T.Vector3(0, dims.pivotY, 0)
    const offsetWorld = dirLocal
      .multiplyScalar(dist)
      .applyAxisAngle(Y_AXIS, -inspectYaw)
    return { pivotLocal, offsetWorld, dist }
  }

  function computePartPose(
    ship: ShipClass,
    partId: PartId,
    frame: InspectFreeFrame,
    ox: number,
    oy: number,
  ) {
    const part = SHIP_PARTS[ship].find((p) => p.id === partId)
    if (!part) return null
    const { tanH, tanV } = inspectAvailTan(frame, ox, oy, 0.86, 0.84)
    const partScale = T.MathUtils.clamp(
      0.35 / Math.min(tanH, tanV * 1.25),
      1,
      1.65,
    )
    const pivotLocal = new T.Vector3(...part.pos)
    const offsetWorld = new T.Vector3(...part.cam)
      .multiplyScalar(partScale)
      .applyAxisAngle(Y_AXIS, -inspectYaw)
    return { pivotLocal, offsetWorld }
  }

  function ensureOffsetAboveWater(
    targetWorld: T.Vector3,
    offset: T.Vector3,
  ): T.Vector3 {
    const dist = Math.max(INSPECT_MIN_DIST, offset.length())
    const minOffsetY = Math.max(0.35 - targetWorld.y, dist * Math.cos(1.51))
    if (offset.y < minOffsetY) {
      const clampedY = Math.min(dist * 0.96, minOffsetY)
      const horizSq = Math.max(0.0001, dist * dist - clampedY * clampedY)
      const curHoriz = Math.hypot(offset.x, offset.z)
      if (curHoriz > 1e-4) {
        const sc = Math.sqrt(horizSq) / curHoriz
        offset.x *= sc
        offset.z *= sc
      } else {
        offset.x = 0
        offset.z = Math.sqrt(horizSq)
      }
      offset.y = clampedY
    }
    return offset
  }

  function startInspectTransition(
    toLocal: T.Vector3,
    toOffset: T.Vector3,
    animate: boolean,
    ship: ShipClass,
  ) {
    if (!inspectRoot) return
    inspectRoot.updateMatrixWorld(true)
    const clampedLocal = clampInspectPivotLocal(toLocal.clone(), ship)
    const targetWorld = tmpV
      .copy(clampedLocal)
      .applyMatrix4(inspectRoot.matrixWorld)
    const safeOffset = ensureOffsetAboveWater(targetWorld, toOffset.clone())

    if (!animate || reduceMotion || !hasInspectPivot) {
      camAnim = null
      inspectPivotLocal.copy(clampedLocal)
      hasInspectPivot = true
      orbit.target.copy(targetWorld)
      camera.position.copy(targetWorld).add(safeOffset)
      syncOrbit()
      lastInspectTargetWorld.copy(orbit.target)
      lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
      return
    }

    const fromOffset = camera.position.clone().sub(orbit.target)
    if (
      inspectPivotLocal.distanceTo(clampedLocal) < 0.01 &&
      fromOffset.distanceTo(safeOffset) < 0.05
    ) {
      camAnim = null
      inspectPivotLocal.copy(clampedLocal)
      orbit.target.copy(targetWorld)
      camera.position.copy(targetWorld).add(safeOffset)
      syncOrbit()
      lastInspectTargetWorld.copy(orbit.target)
      lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
      return
    }

    const fromDist = Math.max(INSPECT_MIN_DIST, fromOffset.length())
    const toDist = Math.max(INSPECT_MIN_DIST, safeOffset.length())
    const fromTheta = Math.atan2(fromOffset.x, fromOffset.z)
    let toTheta = Math.atan2(safeOffset.x, safeOffset.z)
    let dTheta = toTheta - fromTheta
    if (dTheta > Math.PI) dTheta -= Math.PI * 2
    if (dTheta < -Math.PI) dTheta += Math.PI * 2
    toTheta = fromTheta + dTheta
    const fromPhi = Math.acos(T.MathUtils.clamp(fromOffset.y / fromDist, -1, 1))
    const toPhi = Math.acos(T.MathUtils.clamp(safeOffset.y / toDist, -1, 1))

    camAnim = {
      startTime: performance.now(),
      duration: 400,
      fromLocal: inspectPivotLocal.clone(),
      toLocal: clampedLocal,
      fromTheta,
      toTheta,
      fromPhi,
      toPhi,
      fromDist,
      toDist,
    }
  }

  function applyPartCamera(
    ship: ShipClass,
    partId: PartId | null,
    animate = false,
  ) {
    if (!inspectRoot) {
      deferredFocus = { ship, partId }
      return
    }
    inspectRoot.updateMatrixWorld(true)
    const { frame, ox, oy } = applyInspectViewOffset(false)
    const overview = computeOverviewPose(ship, frame, ox, oy)
    configureOrbitForInspect({ ship, part: partId }, overview.dist * 1.8)
    lastFramedW = frame.width
    lastFramedH = frame.height
    lastFramedPart = partId
    userMovedInspectCam = false
    if (!partId) {
      startInspectTransition(
        overview.pivotLocal,
        overview.offsetWorld,
        animate,
        ship,
      )
      return
    }
    const partPose = computePartPose(ship, partId, frame, ox, oy)
    if (!partPose) {
      startInspectTransition(
        overview.pivotLocal,
        overview.offsetWorld,
        animate,
        ship,
      )
      return
    }
    startInspectTransition(
      partPose.pivotLocal,
      partPose.offsetWorld,
      animate,
      ship,
    )
  }

  function exitInspectCamera() {
    wasInspecting = false
    prevInspectShip = null
    justEnteredInspect = false
    hasInspectPivot = false
    userMovedInspectCam = false
    camAnim = null
    deferredFocus = null
    lastFramedW = 0
    lastFramedH = 0
    lastFramedPart = null
    clearInspectViewOffset()
    configureOrbitForInspect(null)
  }

  function resize() {
    const w = Math.max(1, innerWidth)
    const h = Math.max(1, innerHeight)
    camera.aspect = w / h
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(w, h)
    if (initialized && lastInspect) {
      applyInspectViewOffset(true)
      if (!userMovedInspectCam && inspectRoot) {
        applyPartCamera(lastInspect.ship, lastInspect.part, false)
      } else {
        syncOrbit()
      }
      return
    }
    if (viewOffsetApplied) {
      camera.clearViewOffset()
      viewOffsetApplied = false
      lastViewOffsetKey = ''
    }
    camera.updateProjectionMatrix()
    if (initialized) reset(wide, lastWorld?.mode)
  }
  window.addEventListener('resize', resize)
  document.addEventListener('fullscreenchange', resize)
  document.addEventListener('webkitfullscreenchange', resize)
  resize()
  function reset(overhead = false, mode?: Mode) {
    lastInspect = null
    exitInspectCamera()
    wide = overhead
    if (!wide && lastPlayer) {
      orbit.target.set(lastPlayer.x, 1.65, lastPlayer.z)
    }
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
      const lenRatio = lastPlayer
        ? HULL_PROFILES[lastPlayer.ship].halfLength / 16
        : 1
      const camSc = 0.56 + 0.44 * lenRatio
      camera.position
        .set(
          -16 * r * camSc,
          8.85 * r * (0.62 + 0.38 * lenRatio),
          29 * r * camSc,
        )
        .add(orbit.target)
    }
    syncOrbit()
  }
  reset()
  initialized = true
  const fx = effects(scene)
  const water = sea(scene, renderer, fx)
  const destroyerFx = createDestroyerFx(scene)
  const radarFx = createRadarFx(scene)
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
  const hzFill = new T.Mesh(
    new T.CircleGeometry(HARBOR_ZONE.r - 0.65, 64),
    hzFillMat,
  )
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
  const activePointers = new Set<number>()
  let down = [0, 0],
    drag = false,
    downButton = 0,
    active = 0

  function isObjectVisible(obj: T.Object3D | null): boolean {
    let cur: T.Object3D | null = obj
    while (cur) {
      if (!cur.visible) return false
      cur = cur.parent
    }
    return true
  }

  function isVisibleMeshHit(hit: T.Intersection): boolean {
    if (!(hit.object instanceof T.Mesh)) return false
    if (!isObjectVisible(hit.object)) return false
    const mat = hit.object.material
    if (Array.isArray(mat)) {
      return mat.some((m) => m.visible && (!m.transparent || m.opacity > 0.02))
    }
    return mat.visible && (!mat.transparent || mat.opacity > 0.02)
  }

  function focusInspectPoint(hitPointWorld: T.Vector3) {
    if (!lastInspect || !inspectRoot) return
    inspectRoot.updateMatrixWorld(true)
    const targetLocal = hitPointWorld
      .clone()
      .applyMatrix4(tmpMat.copy(inspectRoot.matrixWorld).invert())
    const curOffset = camera.position.clone().sub(orbit.target)
    const curDist = Math.max(INSPECT_MIN_DIST, curOffset.length())
    const dir =
      curOffset.lengthSq() > 1e-6
        ? curOffset.normalize()
        : new T.Vector3(0, 0.35, 1).normalize()
    const maxTapDist = Math.max(
      4.5,
      HULL_PROFILES[lastInspect.ship].halfLength * 0.68,
    )
    const nextDist =
      curDist <= 1.2
        ? Math.max(INSPECT_MIN_DIST, curDist * 0.78)
        : T.MathUtils.clamp(
            Math.min(curDist * 0.62, maxTapDist),
            INSPECT_MIN_DIST,
            curDist,
          )
    userMovedInspectCam = true
    startInspectTransition(
      targetLocal,
      dir.multiplyScalar(nextDist),
      !reduceMotion,
      lastInspect.ship,
    )
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (lastInspect) camAnim = null
    if (activePointers.size > 0 || !e.isPrimary) {
      drag = true
    } else {
      down = [e.clientX, e.clientY]
      downButton = e.button
      drag = e.pointerType === 'mouse' && e.button !== 0
    }
    activePointers.add(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.size === 0) return
    if (
      activePointers.size > 1 ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
    ) {
      drag = true
    }
  })
  const clearPointer = (e: PointerEvent) => {
    activePointers.delete(e.pointerId)
  }
  canvas.addEventListener('pointercancel', clearPointer)
  window.addEventListener('pointerup', clearPointer)
  window.addEventListener('pointercancel', clearPointer)
  window.addEventListener('blur', () => {
    activePointers.clear()
    drag = false
  })
  canvas.addEventListener(
    'wheel',
    () => {
      if (lastInspect) {
        camAnim = null
        userMovedInspectCam = true
      }
    },
    { passive: true },
  )
  canvas.addEventListener('pointerup', (e) => {
    const tracked = activePointers.has(e.pointerId)
    activePointers.delete(e.pointerId)
    if (!tracked) return
    const wasMultiOrDrag =
      drag ||
      activePointers.size > 0 ||
      !e.isPrimary ||
      (e.pointerType === 'mouse' && (e.button !== 0 || downButton !== 0)) ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
    if (wasMultiOrDrag) return
    const rect = canvas.getBoundingClientRect()
    const rw = rect.width || innerWidth || 1
    const rh = rect.height || innerHeight || 1
    mouse.set(
      ((e.clientX - rect.left) / rw) * 2 - 1,
      1 - ((e.clientY - rect.top) / rh) * 2,
    )
    ray.setFromCamera(mouse, camera)
    if (lastInspect) {
      if (!arePinsHidden()) {
        for (const pin of pins) {
          if (pin.g.visible && ray.intersectObject(pin.g, true).length) {
            act('part', pin.g.userData.partId)
            return
          }
        }
      }
      if (inspectRoot && isObjectVisible(inspectRoot)) {
        inspectRoot.updateMatrixWorld(true)
        const hit = ray
          .intersectObject(inspectRoot, true)
          .find(isVisibleMeshHit)
        if (hit) focusInspectPoint(hit.point)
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
  })

  function draw(
    w: World,
    b: Boat,
    target: number,
    dusk: boolean,
    weather: Weather,
    inspect: InspectState | null,
    reduceFx = false,
  ) {
    lastWorld = w
    lastPlayer = b
    lastInspect = inspect
    reduceMotion = reduceFx
    active = b.slot
    const t = w.time
    const waveDamp = inspect ? 0.14 : reduceFx ? 0.25 : 1.0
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
    const boatHeaves = new Map<number, number>()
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

      // Reset barrel recoil every frame; active main shots below drive exact recoil from s.age.
      for (const rig of turrets) {
        for (const bObj of rig.barrelObjs) bObj.position.x = 0
      }

      if (p.hp <= 0) {
        const sunkY =
          seaHeight(p.x, p.z, t, weather, w.mode) * 0.25 * waveDamp - 0.65
        root.position.set(p.x, sunkY, p.z)
        root.rotation.set(0.22, -p.yaw, -0.05, 'YXZ')
        root.updateMatrixWorld(true)
        plane.visible = false
        boatHeaves.set(p.slot, 0)
        continue
      }

      // 5-point hull buoyancy sampling scaled to each ship's real length & beam.
      const cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw)
      const prof = HULL_PROFILES[p.ship]
      const longOff = prof.halfLength * 0.72
      const latOff = Math.max(1.2, prof.waterlineHalfBeam * 1.5)
      const hC = seaHeight(p.x, p.z, t, weather, w.mode)
      const hBow = seaHeight(
        p.x + longOff * cs,
        p.z + longOff * sn,
        t,
        weather,
        w.mode,
      )
      const hStern = seaHeight(
        p.x - longOff * cs,
        p.z - longOff * sn,
        t,
        weather,
        w.mode,
      )
      const hStbd = seaHeight(
        p.x - latOff * sn,
        p.z + latOff * cs,
        t,
        weather,
        w.mode,
      )
      const hPort = seaHeight(
        p.x + latOff * sn,
        p.z - latOff * cs,
        t,
        weather,
        w.mode,
      )

      const heave = clamp(
        (hC * 0.44 + (hBow + hStern) * 0.16 + (hStbd + hPort) * 0.12) *
          waveDamp,
        2.8,
      )
      boatHeaves.set(p.slot, heave)
      const wavePitch = clamp(
        Math.atan2(hBow - hStern, longOff * 2) * 0.78 * waveDamp,
        0.16,
      )
      const waveRoll = clamp(
        -Math.atan2(hStbd - hPort, latOff * 2) * 0.56 * waveDamp,
        0.21,
      )
      const heel = -0.12 * p.yawRate * (p.speed / FULL_SPEED)
      const totalRoll = clamp(waveRoll + heel, 0.24)

      root.position.set(p.x, heave, p.z)
      root.rotation.set(totalRoll, -p.yaw, wavePitch, 'YXZ')

      // Turret yaw and barrel elevation strictly driven by simulation state.
      const simElev = typeof p.elev === 'number' ? p.elev : TURRET_REST_ELEV
      for (let i = 0; i < turrets.length; i++) {
        const rig = turrets[i]
        rig.obj.rotation.y = rig.restYaw + (p.turrets?.[i] ?? 0)
        rig.guns.rotation.z = simElev
      }

      // Staggered per-barrel recoil purely from active main shots & s.age (freezes on pause).
      for (const s of w.shots) {
        if (s.from !== p.slot || s.caliber !== 'main') continue
        const firedTurrets = s.turrets ?? []
        for (const ti of firedTurrets) {
          const rig = turrets[ti]
          if (!rig) continue
          for (let k = 0; k < rig.barrelObjs.length; k++) {
            const localAge = s.age - k * 0.025
            if (localAge < 0 || localAge >= 0.62) continue
            let offset: number
            if (localAge < 0.06) {
              const u = localAge / 0.06
              offset = -0.42 * (1 - (1 - u) * (1 - u))
            } else {
              const u = (localAge - 0.06) / 0.56
              const smooth = u * u * (3 - 2 * u)
              offset = -0.42 * (1 - smooth)
            }
            if (offset < rig.barrelObjs[k].position.x) {
              rig.barrelObjs[k].position.x = offset
            }
          }
        }
      }

      // Update full hierarchy world matrices before effects reads rig.guns.matrixWorld.
      root.updateMatrixWorld(true)

      plane.visible = p.ai === null && SHIP_STATS[p.ship].hasScout
      if (plane.visible) {
        if (!p.flight) {
          plane.position
            .set(scoutPos[0], scoutPos[1], scoutPos[2])
            .applyMatrix4(root.matrix)
          plane.quaternion.copy(root.quaternion)
          plane.rotateY(Math.PI)
        } else {
          const u = (16 - p.flight) / 16
          const r = Math.sin(u * Math.PI)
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
        const py = seaHeight(b.x, b.z, t, weather, w.mode) * 0.14
        preview.root.position.set(b.x, py, b.z)
        preview.root.rotation.set(
          0.008 * Math.cos(t),
          -b.yaw,
          0.004 * Math.sin(t),
          'YXZ',
        )
        preview.root.updateMatrixWorld(true)
        inspectRoot = preview.root
        inspectYaw = b.yaw
      }
    }

    // Update camera before pins & effects so billboards, water, and raycasts align this frame.
    if (inspect && inspectRoot) {
      inspectRoot.updateMatrixWorld(true)
      const { frame } = applyInspectViewOffset(false)
      const entering = !wasInspecting || prevInspectShip !== inspect.ship
      justEnteredInspect = entering
      if (entering) {
        wasInspecting = true
        prevInspectShip = inspect.ship
        userMovedInspectCam = false
        camAnim = null
        hasInspectPivot = false
        const targetPart =
          deferredFocus?.ship === inspect.ship
            ? deferredFocus.partId
            : inspect.part
        deferredFocus = null
        applyPartCamera(inspect.ship, targetPart, false)
      } else if (deferredFocus && deferredFocus.ship === inspect.ship) {
        const targetPart = deferredFocus.partId
        deferredFocus = null
        applyPartCamera(inspect.ship, targetPart, !reduceMotion)
      } else if (
        !userMovedInspectCam &&
        !camAnim &&
        inspect.part === lastFramedPart &&
        (Math.abs(frame.width - lastFramedW) > 6 ||
          Math.abs(frame.height - lastFramedH) > 6)
      ) {
        applyPartCamera(inspect.ship, inspect.part, false)
      } else if (camAnim) {
        const u =
          camAnim.duration <= 0
            ? 1
            : Math.min(
                1,
                (performance.now() - camAnim.startTime) / camAnim.duration,
              )
        const ease = 1 - Math.pow(1 - u, 3)
        inspectPivotLocal.lerpVectors(camAnim.fromLocal, camAnim.toLocal, ease)
        clampInspectPivotLocal(inspectPivotLocal, inspect.ship)
        const targetWorld = tmpV
          .copy(inspectPivotLocal)
          .applyMatrix4(inspectRoot.matrixWorld)
        const theta = T.MathUtils.lerp(camAnim.fromTheta, camAnim.toTheta, ease)
        const phi = T.MathUtils.lerp(camAnim.fromPhi, camAnim.toPhi, ease)
        const dist = T.MathUtils.lerp(camAnim.fromDist, camAnim.toDist, ease)
        const sinPhi = Math.sin(phi)
        tmpV2.set(
          dist * sinPhi * Math.sin(theta),
          dist * Math.cos(phi),
          dist * sinPhi * Math.cos(theta),
        )
        ensureOffsetAboveWater(targetWorld, tmpV2)
        orbit.target.copy(targetWorld)
        camera.position.copy(targetWorld).add(tmpV2)
        syncOrbit()
        lastInspectTargetWorld.copy(orbit.target)
        lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
        hasInspectPivot = true
        if (u >= 1) camAnim = null
      } else {
        configureOrbitForInspect(inspect)
        if (
          hasInspectPivot &&
          orbit.target.distanceToSquared(lastInspectTargetWorld) > 1e-10
        ) {
          inspectPivotLocal
            .copy(orbit.target)
            .applyMatrix4(lastInspectInvMatrix)
          clampInspectPivotLocal(inspectPivotLocal, inspect.ship)
        }
        const targetWorld = tmpV
          .copy(inspectPivotLocal)
          .applyMatrix4(inspectRoot.matrixWorld)
        tmpV2.copy(targetWorld).sub(orbit.target)
        camera.position.add(tmpV2)
        orbit.target.copy(targetWorld)
        if (camera.position.y < 0.25) camera.position.y = 0.25
        syncOrbit()
        lastInspectTargetWorld.copy(orbit.target)
        lastInspectInvMatrix.copy(inspectRoot.matrixWorld).invert()
        hasInspectPivot = true
      }
    } else {
      if (wasInspecting || viewOffsetApplied) exitInspectCamera()
      let center: T.Vector3
      if (wide) {
        center = new T.Vector3(0, 0, 0)
      } else {
        const camHeave = reduceFx
          ? 0
          : (boatHeaves.get(inspectBoat.slot) ?? 0) * 0.32
        center = new T.Vector3(inspectBoat.x, 1.65 + camHeave, inspectBoat.z)
      }
      camera.position.add(center.clone().sub(orbit.target))
      orbit.target.copy(center)
      syncOrbit()
    }

    // Update 3D part hotspot pins.
    const pinsHidden = arePinsHidden()
    if (inspect && inspectRoot && !pinsHidden) {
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
      if (v) {
        const st = seaState(v.x, v.z, t, weather, w.mode)
        o.position.set(v.x, st.y * waveDamp, v.z)
        o.rotation.set(
          clamp(-st.slopeZ * 0.42 * waveDamp, 0.26),
          0,
          clamp(st.slopeX * 0.42 * waveDamp, 0.26),
        )
      }
    })
    fx.salvo(
      w,
      b,
      ships.map((s) => s?.model ?? null),
      dusk,
      weather,
      camera.position,
      reduceFx,
    )
    const ringSeaMax = (
      x: number,
      z: number,
      radius: number,
      samples: 4 | 8,
    ) => {
      let maxH = seaHeight(x, z, t, weather, w.mode)
      const step = (Math.PI * 2) / samples
      for (let k = 0; k < samples; k++) {
        const ang = k * step
        const h = seaHeight(
          x + Math.cos(ang) * radius,
          z + Math.sin(ang) * radius,
          t,
          weather,
          w.mode,
        )
        if (h > maxH) maxH = h
      }
      return maxH
    }
    const incoming = w.shots.filter((s) => s.team !== b.team && !s.resolved)
    warnings.forEach((ring, i) => {
      const s = incoming[i]
      ring.g.visible = !inspect && !!s
      if (s) {
        const progress = Math.max(
          0.05,
          Math.min(1, s.age / (s.duration || 1.8)),
        )
        const wy = Math.max(0.5, ringSeaMax(s.tx, s.tz, 8.3, 8) + 0.55)
        ring.g.position.set(s.tx, wy, s.tz)
        ring.inner.scale.setScalar(progress)
        ring.outerMat.opacity = 0.72 + 0.28 * Math.sin(t * 10)
      }
    })
    harborZoneGroup.visible = w.mode === 'duel' && !inspect
    if (harborZoneGroup.visible) {
      const hzY = ringSeaMax(
        HARBOR_ZONE.x,
        HARBOR_ZONE.z,
        HARBOR_ZONE.r * 0.92,
        8,
      )
      harborZoneGroup.position.set(
        HARBOR_ZONE.x,
        Math.max(0.45, hzY + 0.5),
        HARBOR_ZONE.z,
      )
      const docked = b.harbor === 'repair' || b.harbor === 'resupply'
      hzRingMat.opacity = docked
        ? 0.75 + 0.2 * Math.sin(t * 5)
        : 0.38 + 0.14 * Math.sin(t * 2.2)
      hzFillMat.opacity = docked ? 0.16 : 0.06
    }

    goal.visible = !inspect && !!b.goal && b.hp > 0
    if (b.goal) {
      const goalSc = 0.72 + 0.28 * (HULL_PROFILES[b.ship].halfLength / 16)
      const gy = Math.max(
        0.48,
        ringSeaMax(b.goal[0], b.goal[1], 3.8 * goalSc, 4) + 0.52,
      )
      goal.position.set(b.goal[0], gy, b.goal[1])
      goal.scale.setScalar(goalSc)
    }
    if (w.mode === 'training') {
      aim.visible = !inspect && !!mark?.hp
      if (mark) {
        const ay = Math.max(0.5, ringSeaMax(mark.x, mark.z, 6.0, 4) + 0.54)
        aim.position.set(mark.x, ay, mark.z)
        aim.scale.setScalar(1.54 + 0.12 * Math.sin(t * 3))
      }
    } else {
      aim.visible = !inspect && !!foe && foe.hp > 0
      if (foe) {
        const foeSc = Math.max(
          2.15,
          (HULL_PROFILES[foe.ship].halfLength / 16) * 4.4,
        )
        const ay = Math.max(
          0.52,
          ringSeaMax(foe.x, foe.z, foeSc * 3.8, 8) + 0.58,
        )
        aim.position.set(foe.x, ay, foe.z)
        aim.scale.setScalar(foeSc + 0.14 * Math.sin(t * 3))
      }
    }

    const other =
      foe ?? w.boats.find((o) => o.slot !== b.slot && o.hp > 0) ?? null
    const flash = water(t, b, other, w.mode, dusk, weather, camera)
    destroyerFx.update(
      w,
      b,
      dusk,
      weather,
      camera.position,
      Boolean(inspect),
      reduceFx,
      flash,
    )
    radarFx.update(w, b.team, weather, Boolean(inspect), reduceFx)
    const advancing = lastDrawTime >= 0 && t > lastDrawTime
    if (advancing) {
      shakeAmt *= Math.exp(-(t - lastDrawTime) * 5.2)
      if (shakeAmt < 0.004) shakeAmt = 0
    }
    lastDrawTime = t
    if (advancing && shakeAmt > 0 && !inspect) {
      const effShake = reduceFx ? shakeAmt * 0.22 : shakeAmt
      savedCam.copy(camera.position)
      camera.position.x += Math.sin(t * 67) * effShake
      camera.position.y += Math.cos(t * 53) * effShake * 0.72
      camera.position.z += Math.sin(t * 43 + 1.1) * effShake * 0.55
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
    clearFx: () => {
      fx.reset()
      destroyerFx.reset()
      shakeAmt = 0
      lastDrawTime = -1
    },
    setReduceFx: (v: boolean) => {
      reduceMotion = v
    },
    shake: (strength: number) => {
      const scaled = reduceMotion ? strength * 0.22 : strength
      shakeAmt = Math.min(0.85, Math.max(shakeAmt, scaled))
    },
    focusPart: (ship: ShipClass, partId: PartId | null) => {
      applyPartCamera(ship, partId, !justEnteredInspect && !reduceMotion)
    },
  }
}
