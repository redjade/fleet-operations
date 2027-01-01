import { islandEval, type IslandDef } from './sim'

export const STRAIT = { x: -470, z: 480 }
export const CLIFFS: readonly IslandDef[] = [
  { x: -527, z: 415, rx: 68, rz: 34, h: 25, angle: -0.86 },
  { x: -411, z: 544, rx: 74, rz: 30, h: 28, angle: -0.75 },
]
export const VOLCANO: IslandDef = { x: 563, z: 504, rx: 62, rz: 52, h: 37, angle: 0.41 }
export const CALDERA: readonly IslandDef[] = [
  VOLCANO,
  { x: 674, z: 450, rx: 25, rz: 19, h: 14, angle: -0.55 },
  { x: 608, z: 608, rx: 34, rz: 17, h: 12, angle: 0.33 },
]
export const SOUTH_ISLANDS = [...CLIFFS, ...CALDERA]
export const BEACONS = [
  { x: -491, z: 432 }, { x: -448, z: 526 },
] as const

export function regionHeight(isl: IslandDef, x: number, z: number) {
  const r = islandEval(isl, x, z).normDist
  if (r >= 1) return 0
  const fold = Math.sin(x * .34 + z * .17) * Math.sin(z * .41 - x * .19)
  if (isl.x < 0) {
    return isl.h * Math.min(1, (1 - r) * 5) *
      (.72 + .2 * Math.sin(x * .1 - z * .07) + .08 * fold)
  }
  const cone = r < .22 ? .56 + r * 2 : Math.pow((1 - r) / .78, 1.56)
  return isl.h * cone * (1 + .06 * fold)
}
