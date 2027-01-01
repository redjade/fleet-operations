import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  FISH_META,
  FISH_SPECIES,
  FISH_ZONES,
  FISH_ZONE_META,
  getZoneSpecies,
  isExclusiveToZone,
  readFishBook,
  subscribeFishBook,
  type FishBookState,
  type FishSpecies,
  type FishStats,
  type FishZone,
} from './fishBook'
import { FAR_ISLAND, OCEAN_LIMIT } from './ocean'
import { REEF_ISLANDS } from './reef'
import { CALDERA, CLIFFS, SOUTH_ISLANDS } from './regions'
import { SPOTS } from './rescue'
import { DUEL_ISLANDS, HARBOR_ZONE, islandContour } from './sim'
import { SpotIcon } from './spots'
import './fishAtlas.css'

export interface FishAtlasProps {
  zone: FishZone
  onClose: () => void
}

type AtlasTab = 'collection' | 'map'
type CollectionFilter = 'all' | 'caught' | 'unknown' | 'zone'
type MapScale = 'ocean' | 'bay'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const BAY_ZONES: readonly FishZone[] = [
  'fishing',
  'light',
  'gulls',
  'palms',
  'reef',
]
const OCEAN_ZONES: readonly FishZone[] = ['cape', 'strait', 'volcano']

const ALL_ISLANDS = [
  ...DUEL_ISLANDS,
  ...REEF_ISLANDS,
  FAR_ISLAND,
  ...SOUTH_ISLANDS,
]

const CHART_ISLANDS = ALL_ISLANDS.map((isl, idx) => {
  const shore = islandContour(isl, 48)
  const poly = (k: number) =>
    shore
      .map(
        ([x, z]) =>
          `${(isl.x + (x - isl.x) * k).toFixed(1)},${(isl.z + (z - isl.z) * k).toFixed(1)}`,
      )
      .join(' ')
  const kind = CLIFFS.includes(isl)
    ? ('cliff' as const)
    : CALDERA.includes(isl)
      ? ('volcano' as const)
      : ('bay' as const)
  return {
    key: idx,
    kind,
    shoal: poly(1.32),
    shore: poly(1),
    ridge: poly(0.56),
  }
})

const CHART_PALETTE = {
  bay: {
    shoal: 'rgba(133, 186, 198, 0.34)',
    shore: '#ede0be',
    stroke: '#6c5a3f',
    ridge: '#d8c596',
  },
  cliff: {
    shoal: 'rgba(128, 165, 178, 0.3)',
    shore: '#dad6c9',
    stroke: '#4e585d',
    ridge: '#bab9b0',
  },
  volcano: {
    shoal: 'rgba(124, 152, 166, 0.3)',
    shore: '#c5bcb0',
    stroke: '#433a35',
    ridge: '#9c8f83',
  },
} as const

const RHUMB_DIRS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  const r = OCEAN_LIMIT * 1.45
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
})

const OCEAN_GRATICULE = [-600, -300, 0, 300, 600]
const BAY_GRATICULE = [-200, -100, 0, 100, 200]

const SPECIES_INDEX = new Map<string, number>(
  FISH_SPECIES.map((sp, i) => [sp.id, i]),
)

function plateCode(species: FishSpecies): string {
  const n = (SPECIES_INDEX.get(species.id) ?? 0) + 1
  return String(n).padStart(2, '0')
}

function formatCm(cm: number): string {
  return `${cm.toFixed(1)} cm`
}

/* ============================================================================
   Original Scientific Naturalist Fish Plate / Silhouette Renderer
   - Undiscovered: distinct anatomical dark silhouette only (no colors, no eye,
     no identifying text or species IDs anywhere in the DOM).
   - Discovered: full natural-color scientific profile with fins, fin rays,
     gill cover, lateral line, species-true markings, and eye.
============================================================================ */

interface FishGeometry {
  body: string
  dorsal: string
  dorsalRays: string
  dorsalExtra?: string
  anal: string
  analRays: string
  pelvic: string
  pectoral: string
  tail: string
  tailRays: string
  gill: string
  lateral: string
  mouth: string
  eye: { cx: number; cy: number; r: number }
  eye2?: { cx: number; cy: number; r: number }
  barbel?: string
  finlets?: string
}

function buildFishGeometry(species: FishSpecies): FishGeometry {
  const id = species.id
  const tailKind = FISH_META[id]?.tail ?? 'forked'

  // Tail geometry helper anchored around caudal peduncle (px, py)
  const makeTail = (px: number, halfH: number, spread: number, len: number) => {
    if (tailKind === 'lunate') {
      return {
        path: `M ${px} ${-halfH} C ${px + len * 0.35} ${-halfH * 1.3} ${px + len * 0.72} ${-spread * 0.82} ${px + len} ${-spread} C ${px + len * 0.56} ${-spread * 0.34} ${px + len * 0.56} ${spread * 0.34} ${px + len} ${spread} C ${px + len * 0.72} ${spread * 0.82} ${px + len * 0.35} ${halfH * 1.3} ${px} ${halfH} Z`,
        rays: `M ${px + 3} ${-halfH * 0.5} L ${px + len * 0.76} ${-spread * 0.68} M ${px + 4} 0 L ${px + len * 0.45} 0 M ${px + 3} ${halfH * 0.5} L ${px + len * 0.76} ${spread * 0.68}`,
      }
    }
    if (tailKind === 'rounded') {
      return {
        path: `M ${px} ${-halfH} C ${px + len * 0.48} ${-spread} ${px + len} ${-spread * 0.66} ${px + len} 0 C ${px + len} ${spread * 0.66} ${px + len * 0.48} ${spread} ${px} ${halfH} Z`,
        rays: `M ${px + 2} ${-halfH * 0.6} L ${px + len * 0.82} ${-spread * 0.42} M ${px + 2} 0 L ${px + len * 0.88} 0 M ${px + 2} ${halfH * 0.6} L ${px + len * 0.82} ${spread * 0.42}`,
      }
    }
    if (tailKind === 'truncate') {
      return {
        path: `M ${px} ${-halfH} L ${px + len} ${-spread} C ${px + len * 0.9} ${-spread * 0.25} ${px + len * 0.9} ${spread * 0.25} ${px + len} ${spread} L ${px} ${halfH} Z`,
        rays: `M ${px + 2} ${-halfH * 0.6} L ${px + len * 0.86} ${-spread * 0.55} M ${px + 2} 0 L ${px + len * 0.84} 0 M ${px + 2} ${halfH * 0.6} L ${px + len * 0.86} ${spread * 0.55}`,
      }
    }
    // forked
    return {
      path: `M ${px} ${-halfH} L ${px + len} ${-spread} C ${px + len * 0.66} ${-spread * 0.24} ${px + len * 0.62} ${-spread * 0.06} ${px + len * 0.42} 0 C ${px + len * 0.62} ${spread * 0.06} ${px + len * 0.66} ${spread * 0.24} ${px + len} ${spread} L ${px} ${halfH} Z`,
      rays: `M ${px + 3} ${-halfH * 0.5} L ${px + len * 0.82} ${-spread * 0.65} M ${px + 3} 0 L ${px + len * 0.36} 0 M ${px + 3} ${halfH * 0.5} L ${px + len * 0.82} ${spread * 0.65}`,
    }
  }

  // 1. BILLFISH (sailfish vs blue_marlin)
  if (species.shape === 'bill') {
    const isSail = id === 'sailfish'
    const tail = makeTail(68, 5, 34, 30)
    return {
      body: 'M -104 -2 L -56 -7 C -40 -22 -4 -26 30 -16 C 50 -10 62 -6 72 -4 L 72 4 C 60 7 44 13 24 18 C -8 24 -38 19 -56 8 L -74 3 L -58 2 L -104 -2 Z',
      dorsal: isSail
        ? 'M -36 -19 C -26 -58 -6 -62 12 -52 C 26 -44 38 -30 46 -13 C 24 -16 -8 -18 -36 -19 Z'
        : 'M -36 -19 C -30 -44 -20 -46 -10 -24 C 4 -22 24 -17 44 -12 C 20 -15 -10 -18 -36 -19 Z',
      dorsalRays: isSail
        ? 'M -28 -20 L -22 -50 M -16 -21 L -10 -55 M -4 -21 L 2 -53 M 8 -20 L 14 -47 M 20 -18 L 26 -38 M 32 -16 L 36 -27'
        : 'M -31 -20 L -26 -40 M -24 -21 L -20 -38 M -16 -22 L -13 -28',
      dorsalExtra: 'M 48 -11 L 57 -18 L 62 -8 Z',
      anal: 'M 14 18 L 24 34 L 34 15 Z M 46 10 L 54 18 L 60 7 Z',
      analRays: 'M 20 17 L 24 30 M 50 9 L 54 15',
      pelvic: 'M -28 18 L -8 39 L -2 36 L -18 19 Z',
      pectoral: 'M -28 6 C -8 10 8 18 12 24 C -2 22 -18 16 -28 6 Z',
      tail: tail.path,
      tailRays: tail.rays,
      gill: 'M -38 -11 C -33 -1 -33 8 -39 14',
      lateral: 'M -34 -7 C -10 -12 22 -4 66 0',
      mouth: 'M -74 3 Q -58 5 -44 4',
      eye: { cx: -51, cy: -3.5, r: 4.1 },
    }
  }

  // 2. FLATFISH (flounder vs sole)
  if (species.shape === 'flat') {
    const isSole = id === 'sole'
    const tail = makeTail(68, 7, 22, 24)
    return {
      body: isSole
        ? 'M -64 2 C -50 -28 -8 -36 32 -28 C 52 -22 64 -11 71 -6 L 71 6 C 64 11 52 22 32 28 C -8 36 -50 28 -64 2 Z'
        : 'M -68 2 C -50 -31 -6 -40 34 -28 C 54 -21 64 -11 71 -6 L 71 6 C 64 11 54 21 34 28 C -6 40 -50 31 -68 2 Z',
      dorsal:
        'M -52 -16 C -34 -42 12 -46 58 -19 L 65 -8 C 30 -28 -18 -32 -52 -16 Z',
      dorsalRays:
        'M -36 -25 L -33 -35 M -20 -31 L -18 -41 M -2 -34 L -1 -43 M 16 -33 L 18 -41 M 34 -27 L 37 -35 M 50 -20 L 53 -25',
      anal: 'M -38 22 C -14 45 26 42 58 19 L 65 8 C 28 28 -10 31 -38 22 Z',
      analRays:
        'M -24 27 L -22 36 M -6 32 L -5 41 M 12 32 L 14 40 M 30 27 L 33 35 M 48 19 L 51 25',
      pelvic: 'M -46 18 L -34 28 L -28 22 Z',
      pectoral: 'M -28 3 C -12 -3 -2 4 -4 14 C -14 15 -24 11 -28 3 Z',
      tail: tail.path,
      tailRays: tail.rays,
      gill: 'M -38 -15 C -31 -3 -31 9 -39 19',
      lateral: isSole
        ? 'M -34 -2 C -10 -4 24 -2 66 0'
        : 'M -34 -2 C -20 -16 -6 -16 6 -2 L 66 0',
      mouth: isSole ? 'M -64 2 Q -57 4 -52 1' : 'M -68 2 Q -54 7 -44 1',
      eye: { cx: -48, cy: -10, r: 3.7 },
      eye2: { cx: -44, cy: -2, r: 3.5 },
    }
  }

  // 3. TUNA / MACKEREL / FAST PELAGIC (bluefin_tuna, yellowtail, mackerel, spanish_mackerel)
  if (species.shape === 'tuna') {
    const isTuna = id === 'bluefin_tuna'
    const isSpanish = id === 'spanish_mackerel'
    const isMackerel = id === 'mackerel'
    const tail = makeTail(66, 5.5, isTuna ? 35 : 27, isTuna ? 29 : 25)
    const bellyY = isTuna ? 32 : isSpanish ? 18 : 22
    const backY = isTuna ? -31 : isSpanish ? -18 : -22
    return {
      body: `M -78 1 C -56 ${backY} 4 ${backY - 2} 44 ${backY * 0.45} C 56 ${backY * 0.25} 64 -6 70 -4.5 L 70 4.5 C 64 6 56 ${bellyY * 0.25} 44 ${bellyY * 0.45} C 4 ${bellyY + 2} -56 ${bellyY} -78 1 Z`,
      dorsal: isTuna
        ? 'M -24 -27 C -14 -46 0 -42 12 -24 Z'
        : 'M -22 -20 C -12 -36 2 -34 12 -19 Z',
      dorsalRays: isTuna
        ? 'M -18 -27 L -13 -41 M -10 -27 L -6 -39 M -2 -26 L 1 -35'
        : 'M -16 -20 L -11 -32 M -8 -20 L -4 -31 M 0 -19 L 3 -27',
      dorsalExtra: isTuna
        ? 'M 14 -24 L 24 -44 L 30 -18 Z'
        : 'M 18 -18 L 28 -30 L 34 -14 Z',
      anal: isTuna
        ? 'M 16 24 L 26 44 L 32 18 Z'
        : 'M 20 17 L 30 29 L 36 13 Z',
      analRays: isTuna
        ? 'M 22 23 L 26 38 M 27 21 L 29 31'
        : 'M 25 16 L 29 25',
      pelvic: `M -28 ${bellyY * 0.72} L -14 ${bellyY + 9} L -8 ${bellyY * 0.8} Z`,
      pectoral: isTuna
        ? 'M -30 4 C -10 7 12 14 20 20 C 4 19 -18 14 -30 4 Z'
        : 'M -32 4 C -16 4 -4 10 0 15 C -12 15 -24 12 -32 4 Z',
      tail: tail.path,
      tailRays: tail.rays,
      gill: `M -42 ${backY * 0.52} C -35 -2 -35 8 -43 ${bellyY * 0.58}`,
      lateral: isTuna
        ? 'M -36 -5 C -8 -14 26 -2 65 0'
        : 'M -38 -2 C -12 -5 24 -2 65 0',
      mouth: 'M -78 1 Q -64 5 -52 3',
      eye: { cx: -58, cy: -4, r: isTuna ? 4.4 : 4.1 },
      finlets:
        isTuna || isMackerel || isSpanish
          ? 'M 36 -13 L 39 -18 L 41 -11 M 44 -10 L 47 -15 L 49 -9 M 52 -8 L 55 -12 L 57 -7 M 38 12 L 41 17 L 43 10 M 46 10 L 49 14 L 51 8 M 54 7 L 57 11 L 59 6'
          : undefined,
    }
  }

  // 4. DEEP-BODIED (red_seabream, black_porgy, striped_beakfish, gizzard_shad, mahi_mahi)
  if (species.shape === 'deep') {
    if (id === 'mahi_mahi') {
      const tail = makeTail(68, 5.5, 32, 28)
      return {
        body: 'M -72 -6 C -74 -28 -58 -36 -32 -30 C 4 -24 44 -12 71 -5 L 71 5 C 44 14 8 24 -26 24 C -54 24 -68 12 -72 -6 Z',
        dorsal:
          'M -56 -32 C -32 -48 16 -38 56 -12 L 52 -9 C 16 -24 -26 -30 -56 -32 Z',
        dorsalRays:
          'M -42 -33 L -38 -42 M -24 -32 L -20 -42 M -6 -28 L -3 -38 M 12 -23 L 15 -32 M 30 -17 L 33 -24',
        anal: 'M -6 22 C 16 32 42 22 58 9 L 52 7 C 32 16 12 20 -6 22 Z',
        analRays: 'M 8 21 L 10 27 M 24 19 L 26 24 M 40 14 L 42 18',
        pelvic: 'M -46 21 L -30 37 L -24 22 Z',
        pectoral: 'M -42 4 C -24 2 -8 8 -4 16 C -18 16 -32 12 -42 4 Z',
        tail: tail.path,
        tailRays: tail.rays,
        gill: 'M -46 -18 C -40 -4 -40 8 -47 18',
        lateral: 'M -42 -8 C -26 -16 -14 -4 10 -2 L 66 0',
        mouth: 'M -71 2 Q -59 6 -48 4',
        eye: { cx: -57, cy: -8, r: 4.3 },
      }
    }

    const isShad = id === 'gizzard_shad'
    const isBeak = id === 'striped_beakfish'
    const tail = makeTail(62, 8.5, 28, 28)
    return {
      body: isShad
        ? 'M -70 2 C -50 -26 -6 -32 34 -20 C 50 -14 58 -9 66 -7 L 66 7 C 58 9 50 16 34 22 C -6 32 -50 26 -70 2 Z'
        : 'M -70 4 C -54 -28 -12 -38 28 -28 C 48 -22 58 -12 66 -8 L 66 8 C 58 12 48 22 28 28 C -12 36 -54 28 -70 4 Z',
      dorsal: isShad
        ? 'M -16 -26 L 2 -43 L 14 -24 C 24 -36 38 -34 46 -22 C 30 -26 20 -20 12 -22 Z'
        : isBeak
          ? 'M -30 -29 C -6 -48 26 -44 48 -18 C 28 -22 -4 -26 -30 -29 Z'
          : 'M -32 -28 C -10 -46 22 -42 46 -18 C 24 -22 -4 -25 -32 -28 Z',
      dorsalRays: isShad
        ? 'M -8 -27 L -2 -39 M 0 -26 L 5 -37 M 12 -24 C 24 -34 36 -32 45 -22'
        : 'M -22 -28 L -18 -40 M -10 -30 L -6 -42 M 2 -30 L 6 -41 M 14 -28 L 18 -38 M 26 -25 L 30 -34 M 36 -21 L 40 -28',
      anal: 'M 4 28 C 18 41 34 36 46 18 C 32 22 18 25 4 28 Z',
      analRays: 'M 14 27 L 18 36 M 24 25 L 28 34 M 34 22 L 38 29',
      pelvic: 'M -30 26 L -12 43 L -6 29 Z',
      pectoral: 'M -32 5 C -12 -2 8 6 12 16 C -4 19 -20 14 -32 5 Z',
      tail: tail.path,
      tailRays: tail.rays,
      gill: 'M -39 -18 C -31 -4 -31 10 -39 22',
      lateral: 'M -34 -12 C -6 -24 28 -14 60 0',
      mouth: isBeak ? 'M -70 4 Q -62 7 -55 5' : 'M -70 4 Q -58 8 -48 5',
      eye: { cx: -51, cy: -6, r: 4.8 },
    }
  }

  // 5. ROCKFISH / DEMERSAL (rockfish, scorpionfish, kelp_greenling, pacific_cod, grouper)
  if (species.shape === 'rock') {
    const isCod = id === 'pacific_cod'
    const isGrouper = id === 'grouper'
    const isScorpion = id === 'scorpionfish'
    const tail = makeTail(62, 10, 24, 27)
    return {
      body: isGrouper
        ? 'M -76 6 C -60 -24 -18 -34 24 -26 C 46 -21 58 -13 66 -9.5 L 66 9.5 C 58 13 46 22 24 26 C -18 32 -60 26 -76 6 Z'
        : isCod
          ? 'M -76 2 C -58 -24 -16 -30 26 -20 C 46 -15 58 -10 66 -8 L 66 8 C 58 11 46 18 26 22 C -16 26 -58 22 -76 2 Z'
          : 'M -74 5 C -56 -24 -14 -32 24 -24 C 46 -19 58 -12 66 -9 L 66 9 C 58 12 46 20 24 24 C -14 29 -56 25 -74 5 Z',
      dorsal: isCod
        ? 'M -34 -24 C -26 -42 -14 -42 -8 -25 Z M -4 -25 C 6 -43 22 -42 28 -20 Z M 32 -18 C 40 -34 50 -32 56 -12 Z'
        : isScorpion
          ? 'M -36 -22 L -30 -41 L -22 -28 L -14 -43 L -6 -29 L 4 -42 L 12 -27 C 24 -40 42 -36 52 -14 C 30 -18 -6 -22 -36 -22 Z'
          : 'M -36 -24 C -14 -42 24 -40 52 -14 C 28 -18 -6 -22 -36 -24 Z',
      dorsalRays: isCod
        ? 'M -22 -25 L -20 -37 M 10 -24 L 12 -37 M 44 -15 L 46 -27'
        : 'M -26 -24 L -24 -36 M -14 -26 L -12 -38 M -2 -26 L 0 -38 M 10 -25 L 12 -36 M 24 -22 L 26 -34 M 38 -18 L 40 -28',
      anal: isCod
        ? 'M 2 22 C 12 37 24 36 28 20 Z M 32 18 C 40 32 50 30 56 12 Z'
        : 'M 8 24 C 22 39 40 36 50 15 C 36 19 20 22 8 24 Z',
      analRays: isCod
        ? 'M 14 22 L 16 32 M 44 16 L 46 26'
        : 'M 18 24 L 22 34 M 28 22 L 32 32 M 38 19 L 42 27',
      pelvic: 'M -38 22 L -20 38 L -14 24 Z',
      pectoral: isScorpion
        ? 'M -34 6 C -14 -4 8 2 10 18 C -4 24 -22 18 -34 6 Z'
        : 'M -34 6 C -16 0 2 6 4 17 C -8 21 -22 16 -34 6 Z',
      tail: tail.path,
      tailRays: tail.rays,
      gill: 'M -40 -16 C -33 -3 -33 10 -41 20',
      lateral: 'M -36 -10 C -8 -18 24 -10 61 0',
      mouth: 'M -74 5 Q -58 10 -44 6',
      eye: { cx: -54, cy: -7, r: isScorpion ? 5.2 : 4.6 },
      barbel: isCod ? 'M -64 11 Q -62 20 -58 22' : undefined,
    }
  }

  // 6. SLENDER (anchovy, sand_borer, horse_mackerel, saury, flathead_mullet, sea_bass)
  const isSaury = id === 'saury'
  const isAnchovy = id === 'anchovy'
  const isSeaBass = id === 'sea_bass'
  const isMullet = id === 'flathead_mullet'
  const tail = makeTail(68, 5, isSeaBass ? 24 : 21, 24)
  const backY = isSaury ? -11 : isAnchovy ? -14 : isSeaBass ? -21 : -17
  const bellyY = isSaury ? 11 : isAnchovy ? 15 : isSeaBass ? 21 : 17

  return {
    body: isSaury
      ? 'M -86 -1 L -70 -5 C -44 -12 18 -13 54 -7 L 72 -4 L 72 4 L 54 7 C 18 13 -44 12 -70 5 L -86 -1 Z'
      : `M -78 ${isAnchovy ? -1 : 2} C -56 ${backY} 8 ${backY - 2} 48 ${backY * 0.45} L 72 -4.5 L 72 4.5 L 48 ${bellyY * 0.45} C 8 ${bellyY + 2} -56 ${bellyY} -78 ${isAnchovy ? -1 : 2} Z`,
    dorsal: isSaury
      ? 'M 28 -10 L 42 -21 L 48 -8 Z'
      : isSeaBass
        ? 'M -24 -19 C -14 -36 -2 -34 6 -19 Z'
        : isMullet
          ? 'M -18 -16 L -8 -29 L 0 -16 Z'
          : 'M -18 -15 C -6 -30 8 -28 16 -14 Z',
    dorsalRays: isSaury
      ? 'M 36 -9 L 41 -18'
      : 'M -14 -17 L -10 -28 M -6 -17 L -3 -27 M 2 -16 L 5 -24',
    dorsalExtra:
      isSeaBass || isMullet || id === 'sand_borer' || id === 'horse_mackerel'
        ? 'M 10 -18 C 22 -32 34 -30 42 -12 C 30 -14 20 -16 10 -18 Z'
        : undefined,
    anal: isSaury
      ? 'M 28 10 L 42 21 L 48 8 Z'
      : 'M 18 14 C 30 26 42 24 48 9 C 38 11 28 13 18 14 Z',
    analRays: 'M 28 13 L 34 21 M 38 11 L 42 18',
    pelvic: `M -24 ${bellyY * 0.85} L -10 ${bellyY + 11} L -4 ${bellyY * 0.85} Z`,
    pectoral: 'M -34 4 C -18 2 -6 7 -2 13 C -14 14 -26 11 -34 4 Z',
    tail: tail.path,
    tailRays: tail.rays,
    gill: `M -42 ${backY * 0.65} C -36 -1 -36 7 -43 ${bellyY * 0.7}`,
    lateral: 'M -38 -1 C -8 -3 28 -2 67 0',
    mouth: isAnchovy
      ? 'M -72 5 Q -56 9 -45 6'
      : isSeaBass
        ? 'M -78 2 Q -62 7 -48 4'
        : 'M -76 2 Q -64 5 -54 3',
    eye: { cx: -58, cy: -3, r: isAnchovy ? 4.3 : 3.9 },
    finlets: isSaury
      ? 'M 50 -7 L 53 -11 L 55 -6 M 57 -6 L 60 -10 L 62 -5 M 50 7 L 53 11 L 55 6 M 57 6 L 60 10 L 62 5'
      : undefined,
  }
}

const FishIllustration = memo(function FishIllustration({
  species,
  discovered,
  uid,
  compact = false,
}: {
  species: FishSpecies
  discovered: boolean
  uid: string
  compact?: boolean
}) {
  const geom = useMemo(() => buildFishGeometry(species), [species])
  const meta = FISH_META[species.id]
  const clipId = `fa-clip-${uid}`
  const gradId = `fa-grad-${uid}`
  const finGradId = `fa-fin-${uid}`

  if (!discovered) {
    return (
      <svg
        className={compact ? 'fa-fish-svg compact' : 'fa-fish-svg'}
        viewBox="-112 -64 218 128"
        aria-hidden="true"
      >
        <g className="fa-silhouette-group">
          <path d={geom.tail} />
          <path d={geom.dorsal} />
          {geom.dorsalExtra && <path d={geom.dorsalExtra} />}
          <path d={geom.anal} />
          <path d={geom.pelvic} />
          <path d={geom.body} />
          {geom.barbel && (
            <path d={geom.barbel} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          )}
          {geom.finlets && <path d={geom.finlets} />}
        </g>
      </svg>
    )
  }

  return (
    <svg
      className={compact ? 'fa-fish-svg compact' : 'fa-fish-svg'}
      viewBox="-112 -64 218 128"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={geom.body} />
        </clipPath>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={species.back} />
          <stop offset="38%" stopColor={species.back} stopOpacity="0.92" />
          <stop offset="62%" stopColor={species.side} />
          <stop offset="100%" stopColor={meta?.belly ?? '#f4f4ef'} />
        </linearGradient>
        <linearGradient id={finGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={meta?.fin ?? species.back} stopOpacity="0.92" />
          <stop offset="100%" stopColor={species.side} stopOpacity="0.72" />
        </linearGradient>
      </defs>

      {/* Fins behind body */}
      <g stroke="#142330" strokeOpacity="0.38" strokeWidth="1.15" strokeLinejoin="round">
        <path d={geom.tail} fill={`url(#${finGradId})`} />
        <path d={geom.tailRays} fill="none" stroke="#142330" strokeOpacity="0.28" strokeWidth="0.95" />
        <path d={geom.dorsal} fill={`url(#${finGradId})`} />
        <path d={geom.dorsalRays} fill="none" stroke="#142330" strokeOpacity="0.3" strokeWidth="0.95" />
        {geom.dorsalExtra && <path d={geom.dorsalExtra} fill={`url(#${finGradId})`} />}
        <path d={geom.anal} fill={`url(#${finGradId})`} />
        <path d={geom.analRays} fill="none" stroke="#142330" strokeOpacity="0.28" strokeWidth="0.9" />
        <path d={geom.pelvic} fill={`url(#${finGradId})`} />
        {geom.finlets && (
          <path d={geom.finlets} fill={meta?.accent ?? meta?.fin ?? species.back} strokeOpacity="0.35" />
        )}
      </g>

      {/* Main natural-color countershaded body */}
      <path
        d={geom.body}
        fill={`url(#${gradId})`}
        stroke="#13222e"
        strokeOpacity="0.58"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />

      {/* Species-specific markings clipped to body */}
      <g clipPath={`url(#${clipId})`}>
        {/* Dorsal shading rim */}
        <path
          d="M -110 -45 H 100 V -12 C 40 -4 -20 -4 -110 -12 Z"
          fill={species.back}
          opacity="0.28"
        />

        {species.mark === 'bars' && (
          <g
            fill="none"
            stroke={meta?.accent ?? species.back}
            strokeLinecap="round"
            opacity={species.id === 'striped_beakfish' ? 0.78 : 0.44}
          >
            {species.id === 'mackerel' ? (
              <>
                <path d="M -26 -24 q 4 7 -1 12 M -16 -24 q 5 8 0 13 M -6 -24 q 4 8 -1 14 M 4 -24 q 5 7 0 13 M 14 -22 q 4 7 -1 12 M 24 -20 q 4 6 0 11 M 34 -18 q 4 5 -1 10" strokeWidth="2.6" />
              </>
            ) : species.id === 'striped_beakfish' ? (
              <>
                <path d="M -48 -28 L -46 28 M -32 -34 L -30 34 M -14 -36 L -12 36 M 4 -35 L 6 35 M 22 -30 L 24 30 M 38 -24 L 40 24 M 52 -16 L 54 16" strokeWidth="7.5" />
              </>
            ) : species.shape === 'bill' ? (
              <>
                <path d="M -26 -20 L -24 14 M -14 -21 L -12 16 M -2 -20 L 0 16 M 10 -18 L 12 15 M 22 -16 L 24 13 M 34 -13 L 36 10" strokeWidth="3.2" opacity="0.72" />
              </>
            ) : (
              <>
                <path d="M -32 -32 L -28 24 M -16 -34 L -12 26 M 0 -34 L 4 26 M 16 -30 L 20 24 M 32 -24 L 36 20 M 46 -18 L 48 14" strokeWidth="6.2" />
              </>
            )}
          </g>
        )}

        {species.mark === 'spots' && (
          <g fill={meta?.accent ?? species.back} opacity={species.id === 'red_seabream' ? 0.56 : 0.46}>
            {species.shape === 'flat' ? (
              <>
                <circle cx="-22" cy="-14" r="3.4" />
                <circle cx="-6" cy="-20" r="4.1" />
                <circle cx="12" cy="-15" r="3.6" />
                <circle cx="28" cy="-9" r="4.2" />
                <circle cx="-12" cy="4" r="3.8" />
                <circle cx="8" cy="10" r="4.3" />
                <circle cx="26" cy="8" r="3.5" />
                <circle cx="44" cy="-1" r="3.1" />
                <circle cx="-26" cy="14" r="2.9" />
              </>
            ) : species.id === 'gizzard_shad' ? (
              <>
                <circle cx="-30" cy="-10" r="3.2" opacity="0.9" />
                {[-18, -8, 2, 12, 22, 32, 42].map((x) => (
                  <g key={x}>
                    <circle cx={x} cy="-12" r="1.4" />
                    <circle cx={x + 2} cy="-6" r="1.3" />
                    <circle cx={x} cy="0" r="1.2" />
                  </g>
                ))}
              </>
            ) : (
              <>
                <circle cx="-24" cy="-12" r="2.4" />
                <circle cx="-12" cy="-16" r="2.8" />
                <circle cx="2" cy="-13" r="2.3" />
                <circle cx="16" cy="-14" r="2.7" />
                <circle cx="28" cy="-10" r="2.2" />
                <circle cx="40" cy="-7" r="2.1" />
                <circle cx="-6" cy="-5" r="2.2" />
                <circle cx="10" cy="-4" r="2.5" />
                <circle cx="24" cy="-2" r="2.1" />
                <circle cx="36" cy="1" r="1.9" />
              </>
            )}
          </g>
        )}

        {species.mark === 'stripe' && (
          <g fill="none" strokeLinecap="round">
            <path
              d="M -46 -4 C -10 -7 26 -4 68 -1"
              stroke={meta?.accent ?? species.back}
              strokeWidth={species.id === 'yellowtail' ? 5.2 : 4}
              opacity={species.id === 'yellowtail' ? 0.68 : 0.45}
            />
            <path
              d="M -44 1 C -8 -1 26 0 68 1"
              stroke="#ffffff"
              strokeWidth="2.2"
              opacity="0.48"
            />
          </g>
        )}

        {species.mark === 'plain' && (
          <path
            d="M -46 3 C -10 1 28 2 66 2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            opacity="0.34"
            strokeLinecap="round"
          />
        )}

        {/* Fine naturalist scale engraving hint (detail plate only) */}
        {!compact && (
          <g fill="none" stroke="#182b3a" strokeOpacity="0.11" strokeWidth="0.9">
            <path d="M -18 -8 A 6 6 0 0 1 -18 4 M -6 -10 A 6 6 0 0 1 -6 2 M 6 -9 A 6 6 0 0 1 6 3 M 18 -7 A 6 6 0 0 1 18 5 M -12 2 A 6 6 0 0 1 -12 12 M 0 2 A 6 6 0 0 1 0 12 M 12 2 A 6 6 0 0 1 12 12" />
          </g>
        )}

        {/* Lateral line & operculum */}
        <path
          d={geom.lateral}
          fill="none"
          stroke="#162836"
          strokeOpacity="0.28"
          strokeWidth="1.05"
          strokeDasharray="3 2"
        />
        <path
          d={geom.gill}
          fill="none"
          stroke="#142330"
          strokeOpacity="0.48"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d={geom.mouth}
          fill="none"
          stroke="#142330"
          strokeOpacity="0.56"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </g>

      {/* Chin barbel if present (Pacific cod) */}
      {geom.barbel && (
        <path
          d={geom.barbel}
          fill="none"
          stroke={meta?.fin ?? species.side}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      )}

      {/* Pectoral fin over flank */}
      <path
        d={geom.pectoral}
        fill={`url(#${finGradId})`}
        stroke="#142330"
        strokeOpacity="0.4"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />

      {/* Scientific naturalist eye(s) */}
      {[geom.eye, ...(geom.eye2 ? [geom.eye2] : [])].map((e, i) => (
        <g key={i}>
          <circle cx={e.cx} cy={e.cy} r={e.r} fill={meta?.iris ?? '#e2d8b8'} stroke="#12212c" strokeWidth="1" />
          <circle cx={e.cx - e.r * 0.14} cy={e.cy} r={e.r * 0.56} fill="#0e1821" />
          <circle cx={e.cx - e.r * 0.34} cy={e.cy - e.r * 0.3} r={e.r * 0.22} fill="#ffffff" opacity="0.92" />
        </g>
      ))}
    </svg>
  )
})

/* ============================================================================
   Navigable Habitat Chart (Real SPOTS positions + Inner Bay Inset)
============================================================================ */

function HabitatChart({
  scale,
  selectedZone,
  currentZone,
  records,
  onSelectZone,
  onChangeScale,
}: {
  scale: MapScale
  selectedZone: FishZone
  currentZone: FishZone
  records: Record<string, FishStats>
  onSelectZone: (z: FishZone) => void
  onChangeScale: (s: MapScale) => void
}) {
  const isBay = scale === 'bay'
  const viewBox = isBay ? '-234 -198 468 378' : '-1050 -850 2100 1700'
  const graticule = isBay ? BAY_GRATICULE : OCEAN_GRATICULE
  const span = isBay ? 240 : OCEAN_LIMIT + 30
  const pinR = isBay ? 16 : 58
  const fontSz = isBay ? 13 : 48
  const tagFont = isBay ? 12.5 : 44

  const visibleZones = isBay ? BAY_ZONES : FISH_ZONES

  const zoneProgress = (z: FishZone) => {
    const pool = getZoneSpecies(z)
    let caught = 0
    for (const sp of pool) if (records[sp.id]) caught++
    return { caught, total: pool.length }
  }

  return (
    <div className="fa-chart-frame">
      <div className="fa-chart-bar">
        <span className="fa-chart-caption">
          {isBay ? '내만 확대도 · 항구 근해 5곳' : '전체 해역도 · 전 해역 8곳'}
        </span>
        <div className="fa-scale-switch" role="group" aria-label="지도 축척 전환">
          <button
            type="button"
            className={scale === 'ocean' ? 'fa-scale-btn active' : 'fa-scale-btn'}
            aria-pressed={scale === 'ocean'}
            onClick={() => onChangeScale('ocean')}
          >
            전체 해역
          </button>
          <button
            type="button"
            className={scale === 'bay' ? 'fa-scale-btn active' : 'fa-scale-btn'}
            aria-pressed={scale === 'bay'}
            onClick={() => onChangeScale('bay')}
          >
            내만 확대
          </button>
        </div>
      </div>

      <svg
        className="fa-chart-svg"
        viewBox={viewBox}
        role="img"
        aria-label={isBay ? '내만 어종 분포 확대 해역도' : '전체 해역 어종 분포도'}
      >
        <defs>
          <radialGradient id="fa-sea-grad" cx="50%" cy="46%" r="64%">
            <stop offset="0%" stopColor="#e5f1f4" />
            <stop offset="68%" stopColor="#cfe2ea" />
            <stop offset="100%" stopColor="#bbd4e0" />
          </radialGradient>
        </defs>

        {/* Sea sheet */}
        <rect
          x={isBay ? -320 : -1400}
          y={isBay ? -320 : -1400}
          width={isBay ? 640 : 2800}
          height={isBay ? 640 : 2800}
          fill="url(#fa-sea-grad)"
        />

        {/* Rhumb lines from center */}
        <g stroke="#4f7489" strokeOpacity="0.16" strokeWidth={isBay ? 0.8 : 2.8}>
          {RHUMB_DIRS.map((p, i) => (
            <line key={i} x1={0} y1={0} x2={p.x} y2={p.z} />
          ))}
        </g>

        {/* Lat/Lon graticule */}
        <g
          stroke="#436a7e"
          strokeOpacity="0.18"
          strokeWidth={isBay ? 0.8 : 2.6}
          strokeDasharray={isBay ? '4 4' : '16 14'}
        >
          {graticule.map((v) => (
            <g key={v}>
              <line x1={-span} y1={v} x2={span} y2={v} />
              <line x1={v} y1={-span} x2={v} y2={span} />
            </g>
          ))}
        </g>

        {/* Real island contours */}
        {CHART_ISLANDS.map((isl) => {
          const pal = CHART_PALETTE[isl.kind]
          return (
            <g key={isl.key} pointerEvents="none">
              <polygon points={isl.shoal} fill={pal.shoal} />
              <polygon
                points={isl.shore}
                fill={pal.shore}
                stroke={pal.stroke}
                strokeWidth={isBay ? 1.5 : 5}
                strokeLinejoin="round"
              />
              <polygon points={isl.ridge} fill={pal.ridge} opacity="0.65" />
            </g>
          )
        })}

        {/* Harbor reference anchor */}
        <g
          transform={`translate(${HARBOR_ZONE.x} ${HARBOR_ZONE.z})`}
          pointerEvents="none"
          opacity={isBay ? 0.82 : 0.45}
        >
          <circle
            r={isBay ? 7 : 22}
            fill="#f7f0df"
            stroke="#594832"
            strokeWidth={isBay ? 1.4 : 4}
          />
          <circle r={isBay ? 2.6 : 8} fill="#594832" />
          {isBay && (
            <text
              x={11}
              y={4}
              fontSize={10.5}
              fontWeight={700}
              fill="#4d3e2a"
            >
              항구
            </text>
          )}
        </g>

        {/* On Ocean Overview, draw clickable Bay Inset box around tightly packed inner bay */}
        {!isBay && (
          <g
            className="fa-inset-box"
            role="button"
            tabIndex={0}
            aria-label="내만 해역 확대 보기 (1번부터 5번 해역)"
            onClick={() => onChangeScale('bay')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onChangeScale('bay')
              }
            }}
          >
            <rect
              x={-210}
              y={-205}
              width={410}
              height={375}
              rx={28}
              fill="rgba(255, 250, 236, 0.24)"
              stroke="#1e5370"
              strokeWidth={7}
              strokeDasharray="24 16"
            />
            <rect
              x={-166}
              y={184}
              width={326}
              height={62}
              rx={14}
              fill="#0e2c44"
              fillOpacity={0.9}
              stroke="#d4ab5a"
              strokeWidth={4}
            />
            <text
              x={-3}
              y={227}
              textAnchor="middle"
              fontSize={36}
              fontWeight={800}
              fill="#f8f2e4"
            >
              내만 확대 ①–⑤
            </text>
          </g>
        )}

        {/* Compass rose */}
        <g
          transform={
            isBay ? 'translate(-180 -148) scale(0.9)' : 'translate(-830 -660) scale(3.4)'
          }
          pointerEvents="none"
        >
          <circle
            r={22}
            fill="#faf4e6"
            fillOpacity={0.78}
            stroke="#305066"
            strokeWidth={1.3}
          />
          <path d="M 0 -18 L 4.2 -3.5 L 0 0 Z" fill="#8b3434" />
          <path d="M 0 -18 L -4.2 -3.5 L 0 0 Z" fill="#d97b70" />
          <path d="M 0 18 L 4.2 3.5 L 0 0 Z" fill="#305066" />
          <path d="M 0 18 L -4.2 3.5 L 0 0 Z" fill="#7c98aa" />
          <path d="M 18 0 L 3.5 4.2 L 0 0 Z" fill="#305066" />
          <path d="M -18 0 L -3.5 4.2 L 0 0 Z" fill="#305066" />
          <text
            y={-26}
            textAnchor="middle"
            fontSize={11}
            fontWeight={800}
            fill="#173447"
          >
            북
          </text>
        </g>

        {/* Zone pins at actual SPOTS coordinates */}
        {visibleZones.map((z) => {
          // On full ocean view, inner bay dots are compact while outer ocean spots show full badges
          const isInnerOnOcean = !isBay && FISH_ZONE_META[z].region === 'bay'
          const pt = SPOTS[z]
          const meta = FISH_ZONE_META[z]
          const isSelected = z === selectedZone
          const isCurrent = z === currentZone
          const prog = zoneProgress(z)
          const r = isInnerOnOcean ? 30 : pinR
          const complete = prog.caught === prog.total

          // Careful label offsets so labels stay readable and inside bounds
          let labelDx = 0
          let labelDy = r + (isBay ? 15 : 52)
          let anchor: 'middle' | 'start' | 'end' = 'middle'
          if (!isBay) {
            if (z === 'cape') {
              labelDx = -r - 16
              labelDy = 14
              anchor = 'end'
            } else if (z === 'volcano') {
              labelDx = -r - 16
              labelDy = 14
              anchor = 'end'
            } else if (z === 'strait') {
              labelDx = r + 16
              labelDy = 14
              anchor = 'start'
            }
          } else {
            if (z === 'fishing') {
              labelDx = 0
              labelDy = r + 16
            } else if (z === 'palms') {
              labelDx = -r - 6
              labelDy = 4
              anchor = 'end'
            } else if (z === 'light') {
              labelDx = 0
              labelDy = -r - 8
            } else if (z === 'reef') {
              labelDx = 0
              labelDy = -r - 8
            }
          }

          return (
            <g
              key={z}
              className={isSelected ? 'fa-map-pin selected' : 'fa-map-pin'}
              transform={`translate(${pt.x.toFixed(1)} ${pt.z.toFixed(1)})`}
              role="button"
              tabIndex={0}
              aria-label={`${meta.code}번 ${pt.name}, ${prog.caught}/${prog.total}종 발견${isCurrent ? ', 현재 해역' : ''}`}
              aria-pressed={isSelected}
              onClick={() => {
                onSelectZone(z)
                if (isInnerOnOcean) onChangeScale('bay')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectZone(z)
                  if (isInnerOnOcean) onChangeScale('bay')
                }
              }}
            >
              {isCurrent && (
                <circle
                  r={r * 1.48}
                  fill="none"
                  stroke="#c88c27"
                  strokeWidth={isBay ? 2.4 : 8}
                  strokeDasharray={isBay ? '4 3' : '14 10'}
                />
              )}
              {isSelected && (
                <circle
                  r={r * 1.32}
                  fill="rgba(212, 171, 90, 0.28)"
                  stroke="#0e2c44"
                  strokeWidth={isBay ? 2 : 7}
                />
              )}
              <circle
                r={r}
                fill={
                  isSelected
                    ? '#0f304a'
                    : complete
                      ? '#1f6152'
                      : '#faf4e6'
                }
                stroke={isSelected ? '#e8bd68' : '#1b415a'}
                strokeWidth={isBay ? 2.2 : 7}
              />
              <text
                y={isInnerOnOcean ? 11 : isBay ? 4.5 : 17}
                textAnchor="middle"
                fontSize={isInnerOnOcean ? 31 : fontSz}
                fontWeight={900}
                fill={isSelected || complete ? '#fff9eb' : '#10283b'}
              >
                {meta.code}
              </text>

              {!isInnerOnOcean && (
                <text
                  x={labelDx}
                  y={labelDy}
                  textAnchor={anchor}
                  fontSize={tagFont}
                  fontWeight={800}
                  className="fa-pin-label"
                >
                  {pt.name}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/* ============================================================================
   Main FishAtlas Modal Component
============================================================================ */

export function FishAtlas({ zone, onClose }: FishAtlasProps) {
  const titleId = useId()
  const instanceId = useId().replace(/:/g, '')
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null)
  const [book, setBook] = useState<FishBookState>(() => readFishBook())
  const [tab, setTab] = useState<AtlasTab>('collection')
  const [filter, setFilter] = useState<CollectionFilter>('all')
  const [selectedZone, setSelectedZone] = useState<FishZone>(zone)
  const [mapScale, setMapScale] = useState<MapScale>(() =>
    FISH_ZONE_META[zone]?.region === 'bay' ? 'bay' : 'ocean',
  )
  const [selectedIndex, setSelectedIndex] = useState<number>(() => {
    const localPool = getZoneSpecies(zone)
    const first = localPool[0] ?? FISH_SPECIES[0]
    return SPECIES_INDEX.get(first.id) ?? 0
  })
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)

  // Keep book snapshot fresh when open or when catches happen
  useEffect(() => {
    setBook(readFishBook())
    return subscribeFishBook(() => {
      setBook(readFishBook())
    })
  }, [])

  // Sync zone prop if parent changes it while open
  useEffect(() => {
    setSelectedZone(zone)
    setMapScale(FISH_ZONE_META[zone]?.region === 'bay' ? 'bay' : 'ocean')
  }, [zone])

  // Dedicated portal above play UI
  useLayoutEffect(() => {
    if (typeof document === 'undefined' || !document.body) return
    const host = document.createElement('div')
    host.className = 'fa-portal-host'
    document.body.appendChild(host)
    setPortalHost(host)
    return () => {
      host.remove()
      setPortalHost(null)
    }
  }, [])

  // Focus trap, Escape close, and focus restoration on close
  useEffect(() => {
    if (typeof document === 'undefined') return
    const prevFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    dialogRef.current?.focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return

      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
        return
      }

      if (e.key === 'Tab') {
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.getClientRects().length > 0)

        if (focusables.length === 0) {
          e.preventDefault()
          dialog.focus({ preventScroll: true })
          return
        }

        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement as HTMLElement | null

        if (!active || !dialog.contains(active)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus({ preventScroll: true })
          return
        }

        if (e.shiftKey && (active === first || active === dialog)) {
          e.preventDefault()
          last.focus({ preventScroll: true })
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus({ preventScroll: true })
        }
        e.stopPropagation()
        return
      }

      if (!dialog.contains(e.target as Node | null)) {
        e.preventDefault()
        e.stopPropagation()
        dialog.focus({ preventScroll: true })
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return
      if (e.target instanceof Node && !dialog.contains(e.target)) {
        dialog.focus({ preventScroll: true })
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn, true)

    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  const shieldEvent = useCallback((e: SyntheticEvent) => {
    e.stopPropagation()
    e.nativeEvent.stopPropagation()
  }, [])

  const filteredSpecies = useMemo(() => {
    if (filter === 'caught') {
      return FISH_SPECIES.filter((sp) => Boolean(book.records[sp.id]))
    }
    if (filter === 'unknown') {
      return FISH_SPECIES.filter((sp) => !book.records[sp.id])
    }
    if (filter === 'zone') {
      return FISH_SPECIES.filter((sp) => sp.zones.includes(zone))
    }
    return FISH_SPECIES
  }, [filter, book.records, zone])

  const selectedSpecies = FISH_SPECIES[selectedIndex] ?? FISH_SPECIES[0]
  const selectedStats = book.records[selectedSpecies.id]
  const selectedDiscovered = Boolean(selectedStats)
  const selectedMeta = FISH_META[selectedSpecies.id]

  const activeZoneSpecies = useMemo(
    () => getZoneSpecies(selectedZone),
    [selectedZone],
  )
  const activeZoneDiscovered = useMemo(
    () => activeZoneSpecies.filter((sp) => Boolean(book.records[sp.id])).length,
    [activeZoneSpecies, book.records],
  )

  const progressPct = Math.round(
    (book.discoveredCount / Math.max(1, book.totalSpecies)) * 100,
  )

  const openSpeciesDetail = useCallback((sp: FishSpecies) => {
    const idx = SPECIES_INDEX.get(sp.id) ?? 0
    setSelectedIndex(idx)
    setTab('collection')
    setFilter('all')
    setMobileDetailOpen(true)
  }, [])

  const jumpToZoneMap = useCallback((targetZone: FishZone) => {
    setSelectedZone(targetZone)
    setMapScale(FISH_ZONE_META[targetZone].region === 'bay' ? 'bay' : 'ocean')
    setTab('map')
    setMobileDetailOpen(false)
  }, [])

  const handleSelectCollectionCard = useCallback((sp: FishSpecies) => {
    const idx = SPECIES_INDEX.get(sp.id) ?? 0
    setSelectedIndex(idx)
    setMobileDetailOpen(true)
  }, [])

  // Relative position of stats inside species [minCm, maxCm] range for scale bar
  const rangePct = (cm: number, sp: FishSpecies) => {
    const span = Math.max(1, sp.maxCm - sp.minCm)
    return Math.max(0, Math.min(100, ((cm - sp.minCm) / span) * 100))
  }

  const modal = (
    <div
      className="fa-backdrop"
      onPointerDown={shieldEvent}
      onPointerMove={shieldEvent}
      onPointerUp={shieldEvent}
      onMouseDown={shieldEvent}
      onMouseUp={shieldEvent}
      onClick={shieldEvent}
      onTouchStart={shieldEvent}
      onTouchMove={shieldEvent}
      onTouchEnd={shieldEvent}
      onWheel={shieldEvent}
      onContextMenu={shieldEvent}
      onKeyDown={shieldEvent}
      onKeyUp={shieldEvent}
    >
      <div
        ref={dialogRef}
        className="fa-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-atlas-tab={tab}
      >
        {/* Top Maritime Field Guide Bar */}
        <div className="fa-head">
          <div className="fa-head-brand">
            <div className="fa-crest" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                <path d="M9 10c2-2 5-2 7 0-2 2-5 2-7 0Z" />
                <path d="M16 10l2-1.8v3.6L16 10Z" />
              </svg>
            </div>
            <div className="fa-head-titles">
              <span className="fa-kicker">해양 자연사 기록부</span>
              <h2 id={titleId} className="fa-title">
                어류 도감
              </h2>
            </div>
          </div>

          <div className="fa-head-controls">
            <div className="fa-progress-pill" aria-label={`도감 완성도 ${book.discoveredCount}종 / ${book.totalSpecies}종`}>
              <span className="fa-progress-num">
                <strong>{book.discoveredCount}</strong> / {book.totalSpecies}종
              </span>
              <span className="fa-progress-bar" aria-hidden="true">
                <span
                  className="fa-progress-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </span>
            </div>

            <button
              type="button"
              className="fa-close-btn"
              onClick={onClose}
              aria-label="어류 도감 닫기"
              title="닫기 (Esc)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Navigation Strip: Collection vs Habitat Map */}
        <div className="fa-subbar">
          <div className="fa-tabs" role="tablist" aria-label="도감 보기 전환">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'collection'}
              className={tab === 'collection' ? 'fa-tab active' : 'fa-tab'}
              onClick={() => {
                setTab('collection')
                setMobileDetailOpen(false)
              }}
            >
              전체 도감
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'map'}
              className={tab === 'map' ? 'fa-tab active' : 'fa-tab'}
              onClick={() => {
                setTab('map')
                setMobileDetailOpen(false)
              }}
            >
              해역 분포도
            </button>
          </div>

          <div className="fa-meta-strip">
            <span className="fa-current-spot">
              <SpotIcon id={zone} className="fa-spot-ico" />
              현재 해역: {SPOTS[zone].name}
            </span>
            <span className="fa-total-catch">누적 {book.totalCatches}마리</span>
          </div>
        </div>

        {!book.storageAvailable && (
          <div className="fa-notice" role="status">
            브라우저 저장소에 기록할 수 없어 이번 항해 동안만 임시 보관됩니다.
          </div>
        )}

        {/* VIEW 1: FULL COLLECTION */}
        {tab === 'collection' && (
          <div
            className={
              mobileDetailOpen
                ? 'fa-collection-layout detail-open'
                : 'fa-collection-layout'
            }
          >
            <section className="fa-catalog-pane" aria-label="어종 목록">
              <div className="fa-filter-bar" role="group" aria-label="어종 분류">
                <button
                  type="button"
                  className={filter === 'all' ? 'fa-chip active' : 'fa-chip'}
                  aria-pressed={filter === 'all'}
                  onClick={() => setFilter('all')}
                >
                  전체 {book.totalSpecies}
                </button>
                <button
                  type="button"
                  className={filter === 'zone' ? 'fa-chip active' : 'fa-chip'}
                  aria-pressed={filter === 'zone'}
                  onClick={() => setFilter('zone')}
                >
                  {SPOTS[zone].name} {getZoneSpecies(zone).length}
                </button>
                <button
                  type="button"
                  className={filter === 'caught' ? 'fa-chip active' : 'fa-chip'}
                  aria-pressed={filter === 'caught'}
                  onClick={() => setFilter('caught')}
                >
                  기록됨 {book.discoveredCount}
                </button>
                <button
                  type="button"
                  className={filter === 'unknown' ? 'fa-chip active' : 'fa-chip'}
                  aria-pressed={filter === 'unknown'}
                  onClick={() => setFilter('unknown')}
                >
                  미확인 {book.totalSpecies - book.discoveredCount}
                </button>
              </div>

              {filteredSpecies.length === 0 ? (
                <div className="fa-empty-note">
                  {filter === 'caught'
                    ? '아직 기록된 어종이 없습니다. 낚시를 마친 뒤 도감에서 표본을 확인하세요.'
                    : '모든 어종이 도감에 기록되었습니다.'}
                </div>
              ) : (
                <div className="fa-grid">
                  {filteredSpecies.map((sp) => {
                    const stats = book.records[sp.id]
                    const discovered = Boolean(stats)
                    const idx = SPECIES_INDEX.get(sp.id) ?? 0
                    const code = plateCode(sp)
                    const active = idx === selectedIndex
                    const localHere = sp.zones.includes(zone)
                    const exclusive = sp.zones.length === 1

                    return (
                      <button
                        key={code}
                        type="button"
                        className={[
                          'fa-card',
                          discovered ? 'discovered' : 'unknown',
                          active ? 'selected' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        aria-pressed={active}
                        aria-label={
                          discovered
                            ? `표본 ${code}번 ${sp.name}, 최대 ${formatCm(stats.best)}`
                            : `표본 ${code}번 미확인 어종`
                        }
                        onClick={() => handleSelectCollectionCard(sp)}
                      >
                        <div className="fa-card-top">
                          <span className="fa-plate-no">No.{code}</span>
                          {exclusive && (
                            <span className="fa-tag-exclusive">고유</span>
                          )}
                          {!exclusive && localHere && (
                            <span className="fa-tag-here">현 해역</span>
                          )}
                        </div>
                        <div className="fa-card-art">
                          <FishIllustration
                            species={sp}
                            discovered={discovered}
                            uid={`${instanceId}-c-${code}`}
                            compact
                          />
                        </div>
                        <div className="fa-card-foot">
                          {discovered ? (
                            <>
                              <span className="fa-card-name">{sp.name}</span>
                              <span className="fa-card-stat">
                                최대 {stats.best.toFixed(1)}cm
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="fa-card-unknown">미확인 어종</span>
                              <span className="fa-card-stat">
                                {sp.zones.map((z) => SPOTS[z].name).join(' · ')}
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Specimen Plate Detail Pane */}
            <section className="fa-plate-pane" aria-label="선택된 어종 표본">
              <div className="fa-plate-mobile-bar">
                <button
                  type="button"
                  className="fa-back-btn"
                  onClick={() => setMobileDetailOpen(false)}
                >
                  목록으로
                </button>
                <span className="fa-plate-mobile-no">
                  표본 No.{plateCode(selectedSpecies)}
                </span>
              </div>

              <div className="fa-plate-sheet">
                <div className="fa-plate-header">
                  <div>
                    <span className="fa-plate-kicker">
                      PLATE {plateCode(selectedSpecies)}
                      {selectedDiscovered && selectedMeta
                        ? ` · ${selectedMeta.family}`
                        : ' · 미확인 표본'}
                    </span>
                    <h3 className="fa-plate-title">
                      {selectedDiscovered ? selectedSpecies.name : '미확인 어종'}
                    </h3>
                    {selectedDiscovered && selectedMeta && (
                      <p className="fa-plate-latin">{selectedMeta.latin}</p>
                    )}
                  </div>
                  {selectedDiscovered && selectedMeta && (
                    <span
                      className="fa-rarity-badge"
                      data-rarity={selectedMeta.rarity}
                    >
                      {selectedMeta.rarity}
                    </span>
                  )}
                </div>

                {/* Scientific Plate Illustration Box */}
                <div
                  className={
                    selectedDiscovered
                      ? 'fa-plate-canvas discovered'
                      : 'fa-plate-canvas unknown'
                  }
                >
                  <FishIllustration
                    species={selectedSpecies}
                    discovered={selectedDiscovered}
                    uid={`${instanceId}-d-${plateCode(selectedSpecies)}`}
                  />
                  <div className="fa-plate-caption-bar">
                    <span>
                      {selectedDiscovered
                        ? `자연 체장 ${selectedSpecies.minCm}~${selectedSpecies.maxCm} cm`
                        : '최초 포획 시 세부 형태와 생태 기록이 공개됩니다'}
                    </span>
                  </div>
                </div>

                {selectedDiscovered && selectedStats && selectedMeta ? (
                  <>
                    {/* Recorded Measurements */}
                    <div className="fa-stats-grid">
                      <div className="fa-stat-box">
                        <span className="fa-stat-label">포획 수</span>
                        <strong className="fa-stat-value">
                          {selectedStats.count}마리
                        </strong>
                      </div>
                      <div className="fa-stat-box">
                        <span className="fa-stat-label">평균 체장</span>
                        <strong className="fa-stat-value">
                          {formatCm(selectedStats.average)}
                        </strong>
                      </div>
                      <div className="fa-stat-box highlight">
                        <span className="fa-stat-label">최대 기록</span>
                        <strong className="fa-stat-value">
                          {formatCm(selectedStats.best)}
                        </strong>
                      </div>
                    </div>

                    {/* Natural Length Scale Indicator */}
                    <div className="fa-scale-panel">
                      <div className="fa-scale-labels">
                        <span>{selectedSpecies.minCm}cm</span>
                        <span>기록 척도</span>
                        <span>{selectedSpecies.maxCm}cm</span>
                      </div>
                      <div className="fa-scale-track" aria-hidden="true">
                        <span
                          className="fa-scale-marker avg"
                          style={{
                            left: `${rangePct(selectedStats.average, selectedSpecies)}%`,
                          }}
                          title={`평균 ${formatCm(selectedStats.average)}`}
                        />
                        <span
                          className="fa-scale-marker best"
                          style={{
                            left: `${rangePct(selectedStats.best, selectedSpecies)}%`,
                          }}
                          title={`최대 ${formatCm(selectedStats.best)}`}
                        />
                      </div>
                    </div>

                    {/* Ecology & Field Notes */}
                    <div className="fa-field-notes">
                      <div className="fa-note-row">
                        <span className="fa-note-label">서식 수심</span>
                        <span className="fa-note-val">
                          {selectedMeta.depth} · {selectedMeta.habitat}
                        </span>
                      </div>
                      <p className="fa-note-body">{selectedMeta.note}</p>
                    </div>
                  </>
                ) : (
                  <div className="fa-hint-box">
                    <span className="fa-hint-title">관측 단서</span>
                    <p className="fa-hint-text">{selectedSpecies.hint}</p>
                    {selectedSpecies.zones.length === 1 && (
                      <p className="fa-hint-sub">
                        특정 해역에서만 발견되는 고유 어종입니다.
                      </p>
                    )}
                  </div>
                )}

                {/* Habitat Zone Pills (always shown as location clue / distribution) */}
                <div className="fa-habitat-block">
                  <span className="fa-habitat-title">
                    {selectedDiscovered ? '서식 해역' : '출몰 예상 해역'}
                  </span>
                  <div className="fa-zone-pills">
                    {selectedSpecies.zones.map((z) => {
                      const zMeta = FISH_ZONE_META[z]
                      return (
                        <button
                          key={z}
                          type="button"
                          className={
                            z === zone ? 'fa-zone-pill current' : 'fa-zone-pill'
                          }
                          onClick={() => jumpToZoneMap(z)}
                        >
                          <span className="fa-zone-num">{zMeta.code}</span>
                          <span>{SPOTS[z].name}</span>
                          {selectedSpecies.zones.length === 1 && (
                            <span className="fa-pill-only">고유</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* VIEW 2: NAVIGABLE HABITAT MAP */}
        {tab === 'map' && (
          <div className="fa-map-layout">
            <section className="fa-map-stage" aria-label="해역 분포 지도">
              <HabitatChart
                scale={mapScale}
                selectedZone={selectedZone}
                currentZone={zone}
                records={book.records}
                onSelectZone={setSelectedZone}
                onChangeScale={setMapScale}
              />

              {/* Numbered Location Selector Strip (keeps tightly packed harbor sites effortless) */}
              <div className="fa-zone-index" role="group" aria-label="해역 번호 목록">
                <div className="fa-zone-group">
                  <span className="fa-zone-group-label">내만 ①–⑤</span>
                  <div className="fa-zone-list">
                    {BAY_ZONES.map((z) => {
                      const zMeta = FISH_ZONE_META[z]
                      const pool = getZoneSpecies(z)
                      const found = pool.filter((s) => book.records[s.id]).length
                      return (
                        <button
                          key={z}
                          type="button"
                          className={[
                            'fa-zone-item',
                            z === selectedZone ? 'selected' : '',
                            z === zone ? 'current' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          aria-pressed={z === selectedZone}
                          onClick={() => {
                            setSelectedZone(z)
                            setMapScale('bay')
                          }}
                        >
                          <span className="fa-zone-code">{zMeta.code}</span>
                          <SpotIcon id={z} className="fa-zone-ico" />
                          <span className="fa-zone-name">{SPOTS[z].name}</span>
                          <span className="fa-zone-count">
                            {found}/{pool.length}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="fa-zone-group">
                  <span className="fa-zone-group-label">외해 ⑥–⑧</span>
                  <div className="fa-zone-list">
                    {OCEAN_ZONES.map((z) => {
                      const zMeta = FISH_ZONE_META[z]
                      const pool = getZoneSpecies(z)
                      const found = pool.filter((s) => book.records[s.id]).length
                      return (
                        <button
                          key={z}
                          type="button"
                          className={[
                            'fa-zone-item',
                            z === selectedZone ? 'selected' : '',
                            z === zone ? 'current' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          aria-pressed={z === selectedZone}
                          onClick={() => {
                            setSelectedZone(z)
                            setMapScale('ocean')
                          }}
                        >
                          <span className="fa-zone-code">{zMeta.code}</span>
                          <SpotIcon id={z} className="fa-zone-ico" />
                          <span className="fa-zone-name">{SPOTS[z].name}</span>
                          <span className="fa-zone-count">
                            {found}/{pool.length}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Selected Zone Local Species Panel */}
            <section className="fa-zone-detail" aria-label="선택된 해역의 서식 어종">
              <div className="fa-zone-card">
                <div className="fa-zone-card-head">
                  <div className="fa-zone-card-title">
                    <span className="fa-zone-badge-lg">
                      {FISH_ZONE_META[selectedZone].code}
                    </span>
                    <div>
                      <span className="fa-zone-water">
                        {FISH_ZONE_META[selectedZone].water} ·{' '}
                        {FISH_ZONE_META[selectedZone].depth}
                      </span>
                      <h3>
                        {SPOTS[selectedZone].name}
                        {selectedZone === zone && (
                          <span className="fa-here-pill">현재 위치</span>
                        )}
                      </h3>
                    </div>
                  </div>
                  <span className="fa-zone-prog">
                    {activeZoneDiscovered} / {activeZoneSpecies.length}종
                  </span>
                </div>

                <p className="fa-zone-desc">
                  {FISH_ZONE_META[selectedZone].summary}
                </p>

                <div className="fa-local-list">
                  {activeZoneSpecies.map((sp) => {
                    const stats = book.records[sp.id]
                    const discovered = Boolean(stats)
                    const code = plateCode(sp)
                    const exclusive = isExclusiveToZone(sp, selectedZone)

                    return (
                      <button
                        key={code}
                        type="button"
                        className={
                          discovered
                            ? 'fa-local-row discovered'
                            : 'fa-local-row unknown'
                        }
                        aria-label={
                          discovered
                            ? `${sp.name}, 최대 ${formatCm(stats.best)}, 표본 보기`
                            : `표본 ${code}번 미확인 어종, 단서 보기`
                        }
                        onClick={() => openSpeciesDetail(sp)}
                      >
                        <div className="fa-local-thumb">
                          <FishIllustration
                            species={sp}
                            discovered={discovered}
                            uid={`${instanceId}-m-${code}`}
                            compact
                          />
                        </div>
                        <div className="fa-local-info">
                          <div className="fa-local-head">
                            <span className="fa-local-name">
                              {discovered ? sp.name : `미확인 어종 #${code}`}
                            </span>
                            {exclusive && (
                              <span className="fa-tag-exclusive">고유 어종</span>
                            )}
                          </div>
                          <p className="fa-local-sub">
                            {discovered
                              ? `${stats.count}마리 · 평균 ${stats.average.toFixed(1)}cm · 최대 ${stats.best.toFixed(1)}cm`
                              : sp.hint}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )

  if (!portalHost) return modal
  return createPortal(modal, portalHost)
}
