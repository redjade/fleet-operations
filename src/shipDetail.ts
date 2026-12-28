import * as THREE from 'three'

type DetailTier = 0 | 1 | 2
type MeshRole = 0 | 1 | 2

const ROLE_CORE: MeshRole = 0
const ROLE_MOVING: MeshRole = 1
const ROLE_SMALL: MeshRole = 2

const BASE_TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(43) * 0.5)

// Effective-distance hysteresis bands; water reflection fades to zero past 140u.
const MID_ENTER = 85
const MID_EXIT = 72
const FAR_ENTER = 160
const FAR_EXIT = 142

const CARRIER_SMALL_KEYS = new Set([
  'naval-carrier-hangar-wall',
  'naval-carrier-taiho-hangar-floor',
  'naval-carrier-wasp-hangar-floor',
  'naval-carrier-shinano-hangar-floor',
  'naval-carrier-warm-lamp',
  'naval-carrier-nav-red',
  'naval-carrier-nav-green',
  'naval-carrier-bridge-glass',
])

interface MeshRecord {
  mesh: THREE.Mesh
  origVisible: boolean
  origCastShadow: boolean
  origLayer1: boolean
  role: MeshRole
}

interface ShipDetailCache {
  records: MeshRecord[]
  coverA: THREE.Object3D | null
  coverB: THREE.Object3D | null
  tier: DetailTier
}

const cacheByRoot = new WeakMap<THREE.Object3D, ShipDetailCache>()
const tmpShipPos = new THREE.Vector3()
const tmpCamPos = new THREE.Vector3()

function isCarrierSmallMaterial(
  mat: THREE.Material | THREE.Material[],
): boolean {
  if (Array.isArray(mat)) {
    return mat.length > 0 && mat.every(isCarrierSmallMaterial)
  }
  const key = mat.customProgramCacheKey?.()
  return typeof key === 'string' && CARRIER_SMALL_KEYS.has(key)
}

function geometryMaxExtent(geo: THREE.BufferGeometry): number {
  if (geo.boundingBox) {
    const b = geo.boundingBox
    return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
  }
  const pos = geo.getAttribute('position')
  if (!pos || pos.count === 0) return 0
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return Math.max(maxX - minX, maxY - minY, maxZ - minZ)
}

function makeRecord(mesh: THREE.Mesh, role: MeshRole): MeshRecord {
  return {
    mesh,
    origVisible: mesh.visible,
    origCastShadow: mesh.castShadow,
    origLayer1: (mesh.layers.mask & 2) !== 0,
    role,
  }
}

function findTurretGunsGroup(group: THREE.Object3D): THREE.Object3D | null {
  if (group instanceof THREE.Mesh) return null
  let hasGunhouse = false
  let gunsGroup: THREE.Object3D | null = null
  for (let i = 0; i < group.children.length; i++) {
    const ch = group.children[i]
    if (ch instanceof THREE.Mesh) {
      hasGunhouse = true
    } else if (ch.children.length > 0) {
      for (let j = 0; j < ch.children.length; j++) {
        const gch = ch.children[j]
        if (
          !(gch instanceof THREE.Mesh) &&
          gch.children.some((b) => b instanceof THREE.Mesh)
        ) {
          gunsGroup = ch
          break
        }
      }
    }
  }
  return hasGunhouse && gunsGroup ? gunsGroup : null
}

function pushSubtreeMeshes(
  obj: THREE.Object3D,
  role: MeshRole,
  out: MeshRecord[],
): void {
  if (obj instanceof THREE.Mesh) {
    out.push(makeRecord(obj, role))
  }
  for (let i = 0; i < obj.children.length; i++) {
    pushSubtreeMeshes(obj.children[i], role, out)
  }
}

function buildCache(root: THREE.Object3D): ShipDetailCache {
  const records: MeshRecord[] = []
  let coverA: THREE.Object3D | null = null
  let coverB: THREE.Object3D | null = null
  let isCarrier =
    root.name === 'taiho_root' ||
    root.name === 'wasp_root' ||
    root.name === 'shinano_root'

  for (let i = 0; i < root.children.length; i++) {
    const ch = root.children[i]
    if (ch.name.endsWith('_roof')) {
      coverA = ch
      isCarrier = true
    } else if (ch.name.endsWith('_side')) {
      coverB = ch
      isCarrier = true
    }
  }

  if (isCarrier) {
    const walkCarrier = (obj: THREE.Object3D, inHangarPlane: boolean) => {
      if (obj instanceof THREE.Mesh) {
        const role: MeshRole =
          inHangarPlane || isCarrierSmallMaterial(obj.material)
            ? ROLE_SMALL
            : ROLE_CORE
        records.push(makeRecord(obj, role))
      }
      for (let i = 0; i < obj.children.length; i++) {
        const ch = obj.children[i]
        walkCarrier(
          ch,
          inHangarPlane || (obj === root && ch.name.startsWith('warplane_')),
        )
      }
    }
    walkCarrier(root, false)
  } else {
    const otherMeshes: THREE.Mesh[] = []
    const collectOther = (obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh) otherMeshes.push(obj)
      for (let i = 0; i < obj.children.length; i++) {
        collectOther(obj.children[i])
      }
    }

    if (root instanceof THREE.Mesh) otherMeshes.push(root)
    for (let i = 0; i < root.children.length; i++) {
      const ch = root.children[i]
      const gunsGroup = findTurretGunsGroup(ch)
      if (gunsGroup) {
        for (let j = 0; j < ch.children.length; j++) {
          const tc = ch.children[j]
          if (tc === gunsGroup) {
            for (let k = 0; k < tc.children.length; k++) {
              const gc = tc.children[k]
              if (gc instanceof THREE.Mesh) {
                records.push(makeRecord(gc, ROLE_SMALL))
              } else {
                pushSubtreeMeshes(gc, ROLE_MOVING, records)
              }
            }
          } else {
            pushSubtreeMeshes(tc, ROLE_CORE, records)
          }
        }
      } else {
        collectOther(ch)
      }
    }

    if (otherMeshes.length === 1) {
      records.push(makeRecord(otherMeshes[0], ROLE_CORE))
    } else if (otherMeshes.length > 1) {
      const extents = otherMeshes.map((m) => geometryMaxExtent(m.geometry))
      let maxExtent = 0
      for (let i = 0; i < extents.length; i++) {
        if (extents[i] > maxExtent) maxExtent = extents[i]
      }
      const smallCutoff = Math.min(1.2, maxExtent * 0.08)
      for (let i = 0; i < otherMeshes.length; i++) {
        const role: MeshRole = extents[i] < smallCutoff ? ROLE_SMALL : ROLE_CORE
        records.push(makeRecord(otherMeshes[i], role))
      }
    }
  }

  const cache: ShipDetailCache = { records, coverA, coverB, tier: 0 }
  cacheByRoot.set(root, cache)
  return cache
}

function selectTier(prev: DetailTier, effDist: number): DetailTier {
  if (prev === 0) {
    if (effDist > FAR_ENTER) return 2
    if (effDist > MID_ENTER) return 1
    return 0
  }
  if (prev === 1) {
    if (effDist < MID_EXIT) return 0
    if (effDist > FAR_ENTER) return 2
    return 1
  }
  if (effDist < MID_EXIT) return 0
  if (effDist < FAR_EXIT) return 1
  return 2
}

function applyTier(cache: ShipDetailCache, tier: DetailTier): void {
  const { records } = cache
  if (tier === 0) {
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
      const m = r.mesh
      m.visible = r.origVisible
      m.castShadow = r.origCastShadow
      if (r.origLayer1) m.layers.enable(1)
      else m.layers.disable(1)
    }
  } else if (tier === 1) {
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
      const m = r.mesh
      if (r.role === ROLE_SMALL) {
        m.visible = false
        m.castShadow = false
        m.layers.disable(1)
      } else if (r.role === ROLE_MOVING) {
        m.visible = r.origVisible
        m.castShadow = false
        m.layers.disable(1)
      } else {
        m.visible = r.origVisible
        m.castShadow = r.origCastShadow
        if (r.origLayer1) m.layers.enable(1)
        else m.layers.disable(1)
      }
    }
  } else {
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
      const m = r.mesh
      m.visible = r.role === ROLE_SMALL ? false : r.origVisible
      m.castShadow = false
      m.layers.disable(1)
    }
  }
  cache.tier = tier
}

export function updateShipDetail(
  root: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  full: boolean,
): void {
  const cache = cacheByRoot.get(root) ?? buildCache(root)
  let next: DetailTier
  if (
    full ||
    (cache.coverA !== null && !cache.coverA.visible) ||
    (cache.coverB !== null && !cache.coverB.visible)
  ) {
    next = 0
  } else {
    root.getWorldPosition(tmpShipPos)
    camera.getWorldPosition(tmpCamPos)
    const fovScale =
      Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5) /
      (Math.max(0.01, camera.zoom) * BASE_TAN_HALF_FOV)
    const effDist = tmpShipPos.distanceTo(tmpCamPos) * fovScale
    next = selectTier(cache.tier, effDist)
  }
  if (next !== cache.tier) {
    applyTier(cache, next)
  }
}
