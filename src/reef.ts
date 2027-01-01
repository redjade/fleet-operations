import { duelIslandHeight, type IslandDef } from './sim'

// Exploration only. The two southern cays frame the shallow pass to Turtle Rock.
export const REEF_ISLANDS: readonly IslandDef[] = [
  { x: 84, z: -68, rx: 15, rz: 16, h: 6, angle: -0.35 },
  { x: 148, z: -68, rx: 16, rz: 15, h: 8, angle: 0.35 },
  { x: 116, z: -154, rx: 14, rz: 12, h: 10, angle: 0 },
]

export function reefHeight(x: number, z: number) {
  if (x < 60 || x > 170 || z > -47 || z < -174) return 0
  let h = 0
  for (const island of REEF_ISLANDS)
    h = Math.max(h, duelIslandHeight(island, x, z))
  return h
}
