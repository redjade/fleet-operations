import type { Rescue } from './rescue'

// Double only the voyage clock, keeping individual steering steps unchanged.
export function canHurry(r: Rescue) {
  const b = r.world.boats[0]
  const dest = r.nav.dest
  const free = r.free
  return !!(free?.destination && !free.scope.open && free.scope.scan < 0 &&
    r.goal && dest && !r.nav.halted &&
    Math.hypot(b.x - dest.x, b.z - dest.z) > 165 &&
    (Math.max(Math.abs(b.x), Math.abs(b.z), Math.abs(dest.x), Math.abs(dest.z)) > 245))
}
