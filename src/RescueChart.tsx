import { memo, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  DUEL_ISLANDS,
  HARBOR_ZONE,
  arenaLimit,
  islandContour,
  islandEval,
} from './sim'
import { SPOTS, type Point, type Rescue, type Route, type SpotId } from './rescue'
import { Flight, RadarSweep, SearchMarks } from './SearchAids'
import { FAR_SPOT_IDS, SPOT_IDS, SpotIcon, isFarSpot, type FarSpotId } from './spots'
import { REEF_ISLANDS } from './reef'
import { FAR_ISLAND, OCEAN_LIMIT } from './ocean'
import {
  BEACONS,
  CALDERA,
  CLIFFS,
  SOUTH_ISLANDS,
  STRAIT,
  VOLCANO,
} from './regions'

export type ChartScale = 'local' | 'ocean'

const LIMIT = arenaLimit('duel')
const SHEET = LIMIT + 8
const LOCAL_HALF = SHEET + 4
const OCEAN_SHEET = OCEAN_LIMIT + 24
const OCEAN_HALF = OCEAN_SHEET + 12
const OVERVIEW_MARK = 2.8
const ROUTES: readonly Route[] = ['inner', 'outer']
const ROUTE_COLOR: Record<Route, string> = { inner: '#12776f', outer: '#a3472b' }
const ROUTE_TAG: Record<Route, string> = { inner: '안쪽 길', outer: '바깥 길' }

export const isOffshore = (p: Point) =>
  Math.max(Math.abs(p.x), Math.abs(p.z)) > LIMIT

const clampVal = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v))
const gapOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const line = (pts: Point[]) =>
  pts.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')

// The same shoreline the 3D island and the collision test use, scaled about its centre.
const FREE_ISLANDS = [
  ...DUEL_ISLANDS,
  ...REEF_ISLANDS,
  FAR_ISLAND,
  ...SOUTH_ISLANDS,
]
const LOCAL_GRID = Array.from({ length: 33 }, (_, i) => (i - 16) * 50)
const OCEAN_GRID = [-800, -600, -400, -200, 0, 200, 400, 600, 800]

// Gentle open-ocean swell marks so mid-ocean charts always carry nautical texture.
const OCEAN_WAVES: readonly Point[] = (() => {
  const pts: Point[] = []
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      const x = gx * 180 + (gz % 2 === 0 ? 42 : -42)
      const z = gz * 180 + (gx % 2 === 0 ? -36 : 36)
      if (Math.abs(x) > OCEAN_LIMIT - 60 || Math.abs(z) > OCEAN_LIMIT - 60)
        continue
      if (Math.abs(x) < LIMIT + 18 && Math.abs(z) < LIMIT + 18) continue
      if (Math.hypot(x - FAR_ISLAND.x, z - FAR_ISLAND.z) < 135) continue
      if (Math.hypot(x - STRAIT.x, z - STRAIT.z) < 185) continue
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 200) continue
      if (
        SOUTH_ISLANDS.some(
          (isl) =>
            Math.hypot(x - isl.x, z - isl.z) < Math.max(isl.rx, isl.rz) + 55,
        )
      )
        continue
      pts.push({ x, z })
    }
  }
  return pts
})()

const RHUMB_RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  const r = OCEAN_LIMIT * 1.42
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
})
const ISLAND_PALETTE = {
  bay: {
    shore: '#f3e4bf',
    shoreStroke: '#4a3b27',
    hill: '#dcc890',
    hillStroke: '#8d744a',
    peak: '#c6ab6c',
    peakStroke: '#77603b',
  },
  cliff: {
    shore: '#e3dfd2',
    shoreStroke: '#384247',
    hill: '#c2c3bc',
    hillStroke: '#646f73',
    peak: '#9da3a1',
    peakStroke: '#515c60',
  },
  volcano: {
    shore: '#c9c0b5',
    shoreStroke: '#2d2825',
    hill: '#9e9084',
    hillStroke: '#5c4f46',
    peak: '#77685e',
    peakStroke: '#433730',
  },
} as const
const ISLANDS = FREE_ISLANDS.map((isl) => {
  const shore = islandContour(isl, 72)
  const ring = (k: number) =>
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
    kind,
    deep: ring(1.75),
    shoal: ring(1.36),
    shore: ring(1),
    hill: ring(0.66),
    peak: ring(0.34),
    crater: isl === VOLCANO ? ring(0.2) : null,
  }
})

// Evenly spaced points along a route, so sparse and dense paths draw alike.
function resample(path: Point[], step: number): Point[] {
  if (path.length < 2) return path
  const out: Point[] = [path[0]]
  let carry = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const len = gapOf(a, b)
    for (let d = step - carry; d <= len; d += step)
      out.push({
        x: a.x + ((b.x - a.x) * d) / len,
        z: a.z + ((b.z - a.z) * d) / len,
      })
    carry = (carry + len) % step
  }
  out.push(path[path.length - 1])
  return out
}

type Lane = { pts: Point[]; tag: Point; far: Point }
function buildLanes(paths: Rescue['paths']): Record<Route, Lane> {
  const inner = resample(paths.inner, 6)
  const outer = resample(paths.outer, 6)
  // Each name sits where the two routes are furthest apart.
  const apart = (own: Point[], other: Point[]) => {
    let best = own[0]
    let most = -1
    for (const p of own) {
      const d = Math.min(...other.map((o) => gapOf(p, o)))
      if (d > most) {
        most = d
        best = p
      }
    }
    return best
  }
  return {
    inner: {
      pts: inner,
      tag: apart(inner, outer),
      far: inner[inner.length - 1],
    },
    outer: {
      pts: outer,
      tag: apart(outer, inner),
      far: outer[outer.length - 1],
    },
  }
}

function CompassRose({
  x,
  z,
  scale = 1,
}: {
  x: number
  z: number
  scale?: number
}) {
  return (
    <g
      transform={`translate(${x.toFixed(1)} ${z.toFixed(1)}) scale(${scale})`}
      fill="#8d3b5c"
      pointerEvents="none"
    >
      <circle r={25} fill="#fff8e6" fillOpacity={0.55} stroke="#8d3b5c" />
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          d="M 0 -21 L 4.5 -4.5 L 0 0 Z"
          transform={`rotate(${a})`}
        />
      ))}
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          d="M 0 -21 L -4.5 -4.5 L 0 0 Z"
          fill="#fff8e6"
          stroke="#8d3b5c"
          strokeWidth={0.7}
          transform={`rotate(${a})`}
        />
      ))}
      <text y={-29} className="rsq-map-label" style={{ fill: '#7a2949' }}>
        북
      </text>
    </g>
  )
}

const OceanPaper = memo(function OceanPaper({
  beacon,
  overview,
}: {
  beacon: Point
  overview: boolean
}) {
  const waves = overview
    ? OCEAN_WAVES.filter(
        (p, i) =>
          i % 3 === 0 &&
          !(p.x < -300 && p.z < -260) &&
          !(Math.abs(p.x) < 180 && p.z > 640),
      )
    : OCEAN_WAVES
  return (
    <g pointerEvents="none">
      <defs>
        <clipPath id="rsq-ocean-clip">
          <rect
            x={-OCEAN_LIMIT}
            y={-OCEAN_LIMIT}
            width={OCEAN_LIMIT * 2}
            height={OCEAN_LIMIT * 2}
          />
        </clipPath>
        <radialGradient id="rsq-ocean-sea" cx="48%" cy="48%" r="72%">
          <stop offset="0" stopColor="#cde5e3" />
          <stop offset="0.52" stopColor="#b0d5db" />
          <stop offset="1" stopColor="#8ebbc9" />
        </radialGradient>
        <radialGradient id="rsq-bay-glow">
          <stop offset="0" stopColor="#e8f4ec" stopOpacity="0.92" />
          <stop offset="0.62" stopColor="#d2e8e2" stopOpacity="0.45" />
          <stop offset="1" stopColor="#b0d5db" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rsq-cape-glow">
          <stop offset="0" stopColor="#f5eed6" stopOpacity="0.72" />
          <stop offset="0.55" stopColor="#cce8e0" stopOpacity="0.42" />
          <stop offset="1" stopColor="#a9cfd3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rsq-strait-glow">
          <stop offset="0" stopColor="#e5eff0" stopOpacity="0.58" />
          <stop offset="0.58" stopColor="#c2dbe0" stopOpacity="0.32" />
          <stop offset="1" stopColor="#9bc4d0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rsq-volcano-glow">
          <stop offset="0" stopColor="#c7d6d8" stopOpacity="0.56" />
          <stop offset="0.58" stopColor="#9fc0cc" stopOpacity="0.28" />
          <stop offset="1" stopColor="#8ebbc9" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rsq-beam" x1="0" x2="1">
          <stop offset="0" stopColor="#ffbf4d" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffbf4d" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect
        x={-OCEAN_SHEET}
        y={-OCEAN_SHEET}
        width={OCEAN_SHEET * 2}
        height={OCEAN_SHEET * 2}
        rx={overview ? 34 : 10}
        fill="url(#rsq-ocean-sea)"
        stroke="#f6ead0"
        strokeWidth={overview ? 22 : 6}
      />

      <g clipPath="url(#rsq-ocean-clip)">
        <circle cx={0} cy={0} r={300} fill="url(#rsq-bay-glow)" />
        <circle
          cx={FAR_ISLAND.x}
          cy={FAR_ISLAND.z}
          r={195}
          fill="url(#rsq-cape-glow)"
        />
        <circle
          cx={STRAIT.x}
          cy={STRAIT.z}
          r={205}
          fill="url(#rsq-strait-glow)"
        />
        <circle
          cx={VOLCANO.x}
          cy={VOLCANO.z}
          r={220}
          fill="url(#rsq-volcano-glow)"
        />

        {overview && (
          <g fill="none" stroke="#23505f">
            <g strokeOpacity={0.08} strokeWidth={2}>
              {RHUMB_RAYS.map((r, i) => (
                <path key={i} d={`M 0 0 L ${r.x.toFixed(1)} ${r.z.toFixed(1)}`} />
              ))}
            </g>
            {[460, 760].map((rad) => (
              <circle
                key={rad}
                r={rad}
                strokeOpacity={0.11}
                strokeWidth={2}
                strokeDasharray="10 14"
              />
            ))}
          </g>
        )}

        <g
          stroke="#3d7480"
          strokeOpacity={overview ? 0.19 : 0.16}
          strokeWidth={overview ? 2.4 : 0.8}
        >
          {(overview ? OCEAN_GRID : LOCAL_GRID).map((v) => (
            <path
              key={v}
              d={`M ${v} ${-OCEAN_LIMIT} V ${OCEAN_LIMIT} M ${-OCEAN_LIMIT} ${v} H ${OCEAN_LIMIT}`}
            />
          ))}
        </g>

        <g
          fill="none"
          stroke="#2f6c7c"
          strokeOpacity={overview ? 0.24 : 0.28}
          strokeWidth={overview ? 3.2 : 1.5}
          strokeLinecap="round"
        >
          {waves.map((p, i) =>
            overview ? (
              <path
                key={i}
                d={`M ${p.x - 36} ${p.z} q 12 -9 24 0 t 24 0 M ${p.x - 18} ${p.z + 18} q 11 -8 22 0 t 22 0`}
              />
            ) : (
              <path
                key={i}
                d={`M ${p.x - 15} ${p.z} q 5 -3.6 10 0 t 10 0 M ${p.x - 6} ${p.z + 10} q 4.5 -3 9 0 t 9 0`}
              />
            ),
          )}
        </g>

        <rect
          x={-LIMIT}
          y={-LIMIT}
          width={LIMIT * 2}
          height={LIMIT * 2}
          fill={overview ? '#f8edd5' : 'none'}
          fillOpacity={overview ? 0.09 : 0}
          stroke="#23505f"
          strokeOpacity={overview ? 0.44 : 0.52}
          strokeWidth={overview ? 3.2 : 1.4}
          strokeDasharray={overview ? '16 12' : '8 6'}
        />

        {overview && (
          <text
            x={-410}
            y={-405}
            className="free-sea-watermark"
            letterSpacing={18}
          >
            먼바다
          </text>
        )}

        {!overview && (
          <g>
            <text x={84} y={-198} className="rsq-map-label" letterSpacing={3}>
              산호초 군도
            </text>
            <path
              d="M58 -81 Q112 -105 167 -90 Q191 -44 142 -40 T58 -81Z"
              fill="#79d0c4"
              fillOpacity={0.34}
              stroke="#328278"
              strokeDasharray="2 5"
            />
            {[-54, -82].map((z) => (
              <g key={z} transform={`translate(0 ${z})`}>
                <circle cx={106.5} r={3.6} fill="#0a735d" />
                <path d="M125.5 -4 l-4 8 h8Z" fill="#ab4435" />
              </g>
            ))}
          </g>
        )}

        {ISLANDS.map((isl, i) => {
          const pal = ISLAND_PALETTE[isl.kind]
          return (
            <g key={i} strokeLinejoin="round">
              <polygon
                points={isl.deep}
                fill="#a9d3d6"
                fillOpacity={0.44}
                stroke="#4d8d9b"
                strokeOpacity={0.42}
                strokeWidth={overview ? 2.4 : 1}
                strokeDasharray={overview ? '12 9' : '5 4'}
              />
              <polygon points={isl.shoal} fill="#8cc5c8" fillOpacity={0.62} />
              <polygon
                points={isl.shore}
                fill={pal.shore}
                stroke={pal.shoreStroke}
                strokeWidth={overview ? 3.5 : 2}
              />
              <polygon
                points={isl.hill}
                fill={pal.hill}
                stroke={pal.hillStroke}
                strokeWidth={overview ? 1.8 : 0.9}
              />
              <polygon
                points={isl.peak}
                fill={pal.peak}
                stroke={pal.peakStroke}
                strokeWidth={overview ? 1.6 : 0.9}
              />
              {isl.crater && (
                <polygon
                  points={isl.crater}
                  fill="#50423b"
                  stroke="#2c231f"
                  strokeWidth={overview ? 1.8 : 0.9}
                  strokeDasharray={overview ? '6 4' : '3 2'}
                />
              )}
            </g>
          )
        })}

        {!overview && (
          <g transform={`translate(${beacon.x} ${beacon.z})`}>
            <g className="rsq-chart-beam">
              <path d="M 0 0 L 58 -13 V 13 Z" fill="url(#rsq-beam)" />
            </g>
          </g>
        )}

        <g transform={`translate(${HARBOR_ZONE.x} ${HARBOR_ZONE.z})`}>
          <circle
            r={HARBOR_ZONE.r}
            fill="#2fa37f"
            fillOpacity={0.2}
            stroke="#176b53"
            strokeWidth={overview ? 3.2 : 2}
            strokeDasharray={overview ? '10 7' : '6 4'}
          />
        </g>

        {overview && (
          <>
            {/* 200 world units = 20 km at the game's 0.1 km/unit scale. */}
            <g transform="translate(-100 765)">
              <path
                d="M 0 -10 V 0 H 200 V -10 M 100 -6 V 0"
                fill="none"
                stroke="#23505f"
                strokeWidth={4}
                strokeLinecap="round"
              />
              <text x={100} y={-20} className="rsq-map-label free-scale-label">
                20 km
              </text>
            </g>
            <CompassRose x={-675} z={-645} scale={2.75} />
          </>
        )}
      </g>

      <rect
        x={-OCEAN_LIMIT}
        y={-OCEAN_LIMIT}
        width={OCEAN_LIMIT * 2}
        height={OCEAN_LIMIT * 2}
        fill="none"
        stroke="#23505f"
        strokeOpacity={0.58}
        strokeWidth={overview ? 4.5 : 1.4}
      />
    </g>
  )
})

const Paper = memo(function Paper({
  lanes,
  beacon,
  places,
}: {
  lanes: Record<Route, Lane>
  beacon: Point
  // Free sail draws its own landmark buttons instead of the two printed ones.
  places: boolean
}) {
  const grid = [-200, -150, -100, -50, 0, 50, 100, 150, 200]
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="rsq-sea" cx="46%" cy="44%" r="72%">
          <stop offset="0" stopColor="#e4f1ea" />
          <stop offset="0.6" stopColor="#cbe3e0" />
          <stop offset="1" stopColor="#a9cfd3" />
        </radialGradient>
        <radialGradient id="rsq-haze">
          <stop offset="0" stopColor="#ffd98c" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#ffcf7a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rsq-beam" x1="0" x2="1">
          <stop offset="0" stopColor="#ffbf4d" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffbf4d" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect
        x={-SHEET}
        y={-SHEET}
        width={SHEET * 2}
        height={SHEET * 2}
        rx={10}
        fill="url(#rsq-sea)"
        stroke="#f6ead0"
        strokeWidth={6}
      />
      <g stroke="#3d7480" strokeOpacity={0.16} strokeWidth={0.8}>
        {grid.map((v) => (
          <path key={v} d={`M ${v} ${-LIMIT} V ${LIMIT} M ${-LIMIT} ${v} H ${LIMIT}`} />
        ))}
      </g>
      <rect
        x={-LIMIT}
        y={-LIMIT}
        width={LIMIT * 2}
        height={LIMIT * 2}
        fill="none"
        stroke="#23505f"
        strokeOpacity={0.55}
        strokeWidth={1.4}
      />

      {/* Short ripples mark sheltered water, tall crests mark the open swell. */}
      {lanes.inner.pts
        .filter((_, i) => i % 7 === 4)
        .map((p, i) => (
          <path
            key={'c' + i}
            d={`M ${p.x - 17} ${p.z + 12} q 4 -2.4 8 0 t 8 0 M ${p.x + 5} ${p.z - 12} q 4 -2.4 8 0 t 8 0`}
            fill="none"
            stroke="#12776f"
            strokeOpacity={0.38}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        ))}
      {lanes.outer.pts
        .filter((_, i) => i % 7 === 4)
        .map((p, i) => (
          <path
            key={'s' + i}
            d={`M ${p.x - 25} ${p.z + 15} q 7 -13 14 0 q 7 -13 14 0 M ${p.x + 2} ${p.z - 12} q 7 -13 14 0 q 7 -13 14 0`}
            fill="none"
            stroke="#326f8a"
            strokeOpacity={0.46}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

      {!places && (
        <g>
          <text x={84} y={-198} className="rsq-map-label" letterSpacing={3}>
            산호초 군도
          </text>
          <path
            d="M58 -81 Q112 -105 167 -90 Q191 -44 142 -40 T58 -81Z"
            fill="#79d0c4" fillOpacity={0.34} stroke="#328278" strokeDasharray="2 5"
          />
          {[-54, -82].map((z) => (
            <g key={z} transform={`translate(0 ${z})`}>
              <circle cx={106.5} r={3.6} fill="#0a735d" />
              <path d="M125.5 -4 l-4 8 h8Z" fill="#ab4435" />
            </g>
          ))}
        </g>
      )}
      {(places ? ISLANDS.slice(0, DUEL_ISLANDS.length) : ISLANDS).map((isl, i) => (
        <g key={i} strokeLinejoin="round">
          <polygon
            points={isl.deep}
            fill="#a9d3d6"
            fillOpacity={0.42}
            stroke="#4d8d9b"
            strokeOpacity={0.4}
            strokeDasharray="5 4"
          />
          <polygon points={isl.shoal} fill="#8cc5c8" fillOpacity={0.6} />
          <polygon
            points={isl.shore}
            fill="#f3e4bf"
            stroke="#4a3b27"
            strokeWidth={2}
          />
          <polygon
            points={isl.hill}
            fill="#dcc890"
            stroke="#8d744a"
            strokeWidth={0.9}
          />
          <polygon
            points={isl.peak}
            fill="#c6ab6c"
            stroke="#77603b"
            strokeWidth={0.9}
          />
        </g>
      ))}

      <g transform={`translate(${beacon.x} ${beacon.z})`}>
        <g className="rsq-chart-beam">
          <path d="M 0 0 L 58 -13 V 13 Z" fill="url(#rsq-beam)" />
        </g>
        {places && (
          <>
            <path
              d="M -4 8 L -2.6 -7 H 2.6 L 4 8 Z"
              fill="#fffaf0"
              stroke="#4a2b22"
              strokeWidth={1.3}
            />
            <path d="M -3.4 2 H 3.4 L 3 -2.4 H -3 Z" fill="#c4452f" />
            <circle
              cy={-9.5}
              r={3.4}
              fill="#ffc54f"
              stroke="#4a2b22"
              strokeWidth={1.2}
            />
            <text y={24} className="rsq-map-label">
              등대섬
            </text>
          </>
        )}
      </g>

      <g transform={`translate(${HARBOR_ZONE.x} ${HARBOR_ZONE.z})`}>
        <circle
          r={HARBOR_ZONE.r}
          fill="#2fa37f"
          fillOpacity={0.2}
          stroke="#176b53"
          strokeWidth={2}
          strokeDasharray="6 4"
        />
        {places && (
          <>
            <path
              d="M 0 -9 V 9 M -5 -4 H 5 M -8 3 Q -6 10 0 10 Q 6 10 8 3"
              fill="none"
              stroke="#125a45"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <circle
              cy={-11.5}
              r={2.6}
              fill="none"
              stroke="#125a45"
              strokeWidth={2}
            />
            <text x={-14} y={46} className="rsq-map-label" textAnchor="end">
              항구
            </text>
          </>
        )}
      </g>

      <g transform="translate(176 -172)" fill="#8d3b5c">
        <circle r={25} fill="#fff8e6" fillOpacity={0.5} stroke="#8d3b5c" />
        {[0, 90, 180, 270].map((a) => (
          <path
            key={a}
            d="M 0 -21 L 4.5 -4.5 L 0 0 Z"
            transform={`rotate(${a})`}
          />
        ))}
        {[0, 90, 180, 270].map((a) => (
          <path
            key={a}
            d="M 0 -21 L -4.5 -4.5 L 0 0 Z"
            fill="#fff8e6"
            stroke="#8d3b5c"
            strokeWidth={0.7}
            transform={`rotate(${a})`}
          />
        ))}
        <text y={-29} className="rsq-map-label" style={{ fill: '#7a2949' }}>
          북
        </text>
      </g>
    </g>
  )
})

function RouteLine({ pts, route, faint }: { pts: Point[]; route: Route; faint?: boolean }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
      <polyline
        points={line(pts)}
        stroke="#fffaf0"
        strokeOpacity={faint ? 0.5 : 0.85}
        strokeWidth={9}
      />
      <polyline
        className="rsq-route-line"
        points={line(pts)}
        stroke={ROUTE_COLOR[route]}
        strokeOpacity={faint ? 0.6 : 1}
        strokeWidth={4}
        strokeDasharray="10 9"
      />
    </g>
  )
}

const deg = (rad: number) => (rad * 180) / Math.PI

// The other ship of a family voyage, and the place both were asked to visit.
type Mate = Point & {
  yaw: number
  name: string
  target: SpotId | null
  // Places being pointed at right now, by our ship and by the other one.
  looks: readonly [SpotId | null, SpotId | null]
}

// Left, top, right, bottom on the chart.
type Box = readonly [number, number, number, number]
type Scope = NonNullable<Rescue['free']>['scope']

const around = ({ x, z }: Point, half: number): Box => [
  x - half,
  z - half,
  x + half,
  z + half,
]
const overlap = (a: Box, b: Box) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

// Names are measured at the phone size, the largest they are drawn, with a
// little room for the outline. Hangul is one em wide.
const NAME_SIZE = 21
const OVERVIEW_NAME_SIZE = 66
const nameWidth = (name: string, size = NAME_SIZE) =>
  [...name].reduce((w, c) => w + (c === ' ' ? 0.35 : 1), 0) * size + size * 0.3
const nameBox = (
  x: number,
  baseline: number,
  width: number,
  size = NAME_SIZE,
): Box => [x, baseline - size * 0.95, x + width, baseline + size * 0.33]

// Everything on the free-sail chart that the other ship's name must not cover.
function takenBoxes(
  own: Point,
  scope: Scope,
  flag: Point | null,
  overview: boolean,
  cx: number,
  cz: number,
): Box[] {
  if (overview) {
    const cape = SPOTS.cape
    const strait = SPOTS.strait
    const volcano = SPOTS.volcano
    const boxes: Box[] = [
      // NW compass rose, bottom-center scale bar, bay frame + label, three far destinations.
      [-785, -775, -565, -535],
      [-130, 700, 130, 795],
      [-236, -236, 236, 355],
      [cape.x - 155, cape.z - 80, cape.x + 155, cape.z + 165],
      [strait.x - 155, strait.z - 80, strait.x + 155, strait.z + 205],
      [volcano.x - 155, volcano.z - 180, volcano.x + 155, volcano.z + 90],
      around(own, 64),
    ]
    if (flag) boxes.push([flag.x - 32, flag.z - 72, flag.x + 48, flag.z + 32])
    return boxes
  }
  const compass: Box = [cx + 148, cz - 220, cx + 204, cz - 144]
  const boxes: Box[] = [compass, around(own, 22), [14, -218, 148, -184]]
  if (flag) boxes.push([flag.x - 11, flag.z - 25, flag.x + 17, flag.z + 11])
  for (const id of SPOT_IDS) {
    const spot = SPOTS[id]
    const width = nameWidth(spot.name)
    const contact = scope.contacts.some((c) => c === id)
    boxes.push(
      // The icon with its ring and found badge, or the wider signal arcs.
      around(spot, contact ? 37 : 27),
      id === 'home'
        ? nameBox(spot.x + 29, spot.z + 5, width)
        : id === 'strait'
          ? nameBox(spot.x + 26, spot.z - 10, width)
          : nameBox(spot.x - width / 2, spot.z + 44, width),
    )
    // The distance printed beside a signal that has not been seen yet.
    if (contact && !scope.found.some((f) => f === id))
      boxes.push(nameBox(spot.x - 47, spot.z + (id === 'light' ? -30 : 66), 94))
  }
  return boxes
}

const NAME_SPOTS = [
  { x: 23, y: 5, anchor: 'start', shift: 0 },
  { x: -23, y: 5, anchor: 'end', shift: 1 },
  { x: 0, y: -28, anchor: 'middle', shift: 0.5 },
  { x: 0, y: 41, anchor: 'middle', shift: 0.5 },
] as const

function MateMark({
  mate,
  taken,
  overview,
  bounds,
}: {
  mate: Mate
  taken: Box[]
  overview: boolean
  bounds: Box
}) {
  // The first clear side gets the name. With none, the green ship is enough:
  // the name is always in the box at the top of the screen.
  const ms = overview ? OVERVIEW_MARK : 1
  const size = overview ? OVERVIEW_NAME_SIZE : NAME_SIZE
  const width = nameWidth(mate.name, size)
  const label = NAME_SPOTS.find(({ x, y, shift }) => {
    const lx = x * ms
    const ly = y * ms
    const box = nameBox(mate.x + lx - width * shift, mate.z + ly, width, size)
    return (
      box[0] > bounds[0] &&
      box[1] > bounds[1] &&
      box[2] < bounds[2] &&
      box[3] < bounds[3] &&
      !taken.some((other) => overlap(box, other))
    )
  })
  return (
    <g
      className="free-mate"
      transform={`translate(${mate.x} ${mate.z})`}
      pointerEvents="none"
    >
      <g transform={ms === 1 ? undefined : `scale(${ms})`}>
        <circle r={20} fill="#2fb59a" fillOpacity={0.25} />
        <path
          d="M 19 0 C 12 -6 3 -6.5 -13 -5 L -15 0 L -13 5 C 3 6.5 12 6 19 0 Z"
          transform={`rotate(${deg(mate.yaw).toFixed(1)})`}
          fill="#1f8f7a"
          stroke="#fffaf0"
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      </g>
      {label && (
        <text
          x={label.x * ms}
          y={label.y * ms}
          className={
            overview
              ? 'rsq-map-label free-overview-label'
              : 'rsq-map-label'
          }
          style={{ textAnchor: label.anchor, fill: '#0d5c4d' }}
        >
          {mate.name}
        </text>
      )}
    </g>
  )
}

const OVERVIEW_LABEL_Y: Record<FarSpotId, number> = {
  cape: 112,
  strait: 170,
  volcano: -112,
}

const BEACON_PERIOD = 12
const BEACON_FLASH = 2.4

// Twin strait channel beacons flash every 12 s at time % 12 = 0 as a silent horn cue.
function StraitBeacons({
  time,
  overview,
}: {
  time: number
  overview: boolean
}) {
  const phase = ((time % BEACON_PERIOD) + BEACON_PERIOD) % BEACON_PERIOD
  const flashing = phase < BEACON_FLASH
  const glow = phase < 1.4 ? 1 - phase / 1.4 : 0
  const t1 = phase < 2.0 ? phase / 2.0 : -1
  const t2 = phase >= 0.38 && phase < 2.38 ? (phase - 0.38) / 2.0 : -1
  const dotR = overview ? 9.5 : 4.2
  const baseR = overview ? 15 : 6
  const spread = overview ? 62 : 24
  return (
    <g
      className="free-strait-beacons"
      data-flash={flashing || undefined}
      pointerEvents="none"
    >
      {BEACONS.map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.z})`}>
          {t1 >= 0 && (
            <circle
              r={baseR + t1 * spread}
              fill="none"
              stroke="#d4822a"
              strokeOpacity={(1 - t1) * (1 - t1) * 0.85}
              strokeWidth={overview ? 5 : 2.2}
              strokeDasharray={overview ? '14 11' : '5 4'}
            />
          )}
          {t2 >= 0 && (
            <circle
              r={baseR + t2 * spread * 0.85}
              fill="none"
              stroke="#175969"
              strokeOpacity={(1 - t2) * (1 - t2) * 0.55}
              strokeWidth={overview ? 4 : 1.7}
              strokeDasharray={overview ? '10 12' : '4 5'}
            />
          )}
          {glow > 0 && (
            <circle
              r={dotR * (1.7 + glow * 1.1)}
              fill="#ffbf4d"
              fillOpacity={glow * 0.55}
            />
          )}
          <circle
            r={dotR + (overview ? 3.5 : 1.5)}
            fill="#fff8e6"
            fillOpacity={0.92}
          />
          <circle
            r={dotR}
            fill={glow > 0.15 ? '#ffe394' : '#d89232'}
            stroke="#17384c"
            strokeWidth={overview ? 3 : 1.4}
          />
        </g>
      ))}
    </g>
  )
}

function Landmarks({
  destination,
  shared,
  overview,
}: {
  destination: SpotId | null
  shared?: SpotId | null
  overview: boolean
}) {
  if (overview) {
    const bayTarget =
      destination && !isFarSpot(destination) ? destination : null
    return (
      <>
        {SPOT_IDS.map((id) => {
          const { x, z, name } = SPOTS[id]
          const going = destination === id
          if (isFarSpot(id)) {
            return (
              <g
                key={id}
                className="free-spot"
                data-spot={id}
                transform={`translate(${x} ${z})`}
              >
                {going && (
                  <circle
                    className="free-spot-ring"
                    r={62}
                    fill="none"
                    stroke="#a3472b"
                    strokeWidth={11}
                  />
                )}
                {!going && shared === id && (
                  <circle
                    r={62}
                    fill="none"
                    stroke="#1f8f7a"
                    strokeWidth={10}
                    strokeDasharray="20 14"
                  />
                )}
                <circle
                  r={46}
                  fill={going ? '#ffc54f' : '#fff8e6'}
                  stroke="#17384c"
                  strokeWidth={5.5}
                />
                <SpotIcon
                  id={id}
                  x={-31}
                  y={-31}
                  width={62}
                  height={62}
                  color="#17384c"
                />
                <text
                  y={OVERVIEW_LABEL_Y[id]}
                  className="rsq-map-label free-overview-label"
                >
                  {name}
                </text>
              </g>
            )
          }
          // Compact pins inside the home bay so all 6 stay cleanly separated.
          const pinR = going ? 24 : id === 'home' ? 18 : 14
          return (
            <g
              key={id}
              className="free-spot"
              data-spot={id}
              transform={`translate(${x} ${z})`}
            >
              {going && (
                <circle
                  className="free-spot-ring"
                  r={46}
                  fill="none"
                  stroke="#a3472b"
                  strokeWidth={9}
                />
              )}
              {!going && shared === id && (
                <circle
                  r={46}
                  fill="none"
                  stroke="#1f8f7a"
                  strokeWidth={8}
                  strokeDasharray="16 12"
                />
              )}
              <circle
                r={pinR}
                fill={
                  going
                    ? '#ffc54f'
                    : id === 'home'
                      ? '#d9f2ea'
                      : '#fff8e6'
                }
                stroke="#17384c"
                strokeWidth={going ? 5 : 3.5}
              />
              {id === 'home' && !going && (
                <circle r={6} fill="#12776f" />
              )}
            </g>
          )
        })}
        <text
          x={0}
          y={304}
          className="rsq-map-label free-overview-label free-bay-label"
          pointerEvents="none"
        >
          {bayTarget ? SPOTS[bayTarget].name : '항구 바다'}
        </text>
      </>
    )
  }
  return (
    <>
      {SPOT_IDS.map((id) => {
        const { x, z, name } = SPOTS[id]
        const going = destination === id
        return (
          <g
            key={id}
            className="free-spot"
            data-spot={id}
            transform={`translate(${x} ${z})`}
          >
            {going && (
              <circle
                className="free-spot-ring"
                r={23}
                fill="none"
                stroke="#a3472b"
                strokeWidth={4}
              />
            )}
            {!going && shared === id && (
              <circle
                r={23}
                fill="none"
                stroke="#1f8f7a"
                strokeWidth={3.5}
                strokeDasharray="7 5"
              />
            )}
            <circle
              r={17}
              fill={going ? '#ffc54f' : '#fff8e6'}
              stroke="#17384c"
              strokeWidth={2}
            />
            <SpotIcon
              id={id}
              x={-12}
              y={-12}
              width={24}
              height={24}
              color="#17384c"
            />
            {id === 'home' ? (
              // The palm beach sits just below, so this name goes beside its mark.
              <text x={32} y={5} className="rsq-map-label free-spot-side">
                {name}
              </text>
            ) : id === 'strait' ? (
              // Clear of both flanking cliffs and both channel beacons.
              <text x={26} y={-10} className="rsq-map-label free-spot-side">
                {name}
              </text>
            ) : (
              <text y={40} className="rsq-map-label free-spot-below">
                {name}
              </text>
            )}
          </g>
        )
      })}
    </>
  )
}

// Off-screen pointers in local detail view, separated so they never stack.
type CueItem = { target: Point; label: string; color: string }
function EdgeCues({
  items,
  from,
  cx,
  cz,
  onOpenOcean,
}: {
  items: CueItem[]
  from: Point
  cx: number
  cz: number
  onOpenOcean?: () => void
}) {
  const placed: { x: number; z: number }[] = []
  const pad = 194
  return (
    <>
      {items.map((item, idx) => {
        const dx = item.target.x - cx
        const dz = item.target.z - cz
        if (Math.abs(dx) <= 212 && Math.abs(dz) <= 212) return null
        const s = pad / Math.max(Math.abs(dx), Math.abs(dz))
        let ex = cx + dx * s
        let ez = cz + dz * s
        // Keep clear of the top-right compass rose and the bottom-left scale toggle.
        if (ex > cx + 110 && ez < cz - 122) {
          if (Math.abs(dx) > Math.abs(dz)) {
            ex = cx + pad
            ez = cz - 116
          } else {
            ex = cx + 104
            ez = cz - pad
          }
        }
        if (ex < cx + 22 && ez > cz + 140) {
          if (Math.abs(dx) > Math.abs(dz)) {
            ex = cx - pad
            ez = cz + 132
          } else {
            ex = cx + 32
            ez = cz + pad
          }
        }
        // Nudge along the frame edge if another cue already sits nearby.
        for (const prev of placed) {
          if (Math.hypot(ex - prev.x, ez - prev.z) < 42) {
            if (Math.abs(ex - cx) >= pad - 4) {
              ez = clampVal(ez + (ez < cz ? 44 : -44) - cz, pad - 18) + cz
            } else {
              ex = clampVal(ex + (ex < cx ? 56 : -56) - cx, pad - 18) + cx
            }
          }
        }
        placed.push({ x: ex, z: ez })
        const angle = deg(Math.atan2(item.target.z - ez, item.target.x - ex))
        const km = (gapOf(from, item.target) * 0.1).toFixed(0)
        const textX = ex > cx + 80 ? -18 : ex < cx - 80 ? 18 : 0
        const textY = ex > cx + 80 || ex < cx - 80 ? 5 : ez < cz ? 24 : -16
        const anchor = ex > cx + 80 ? 'end' : ex < cx - 80 ? 'start' : 'middle'
        return (
          <g
            key={idx}
            className="free-edge-cue"
            transform={`translate(${ex.toFixed(1)} ${ez.toFixed(1)})`}
            onPointerDown={
              onOpenOcean ? (e) => e.stopPropagation() : undefined
            }
            onClick={onOpenOcean}
          >
            <circle
              r={14}
              fill={item.color}
              stroke="#fffaf0"
              strokeWidth={2.4}
            />
            <path
              d="M 6 0 L -4 -5.5 L -2 0 L -4 5.5 Z"
              transform={`rotate(${angle.toFixed(1)})`}
              fill="#fffaf0"
            />
            <text
              x={textX}
              y={textY}
              className="rsq-map-label"
              style={{ textAnchor: anchor, fill: item.color }}
            >
              {item.label} {km}km
            </text>
          </g>
        )
      })}
    </>
  )
}

export default function RescueChart({
  r,
  choosing = null,
  manual = false,
  journal = false,
  scale,
  search,
  mate,
  onSail,
  onVisit,
  onAnswer,
  onRoute,
  onScale,
}: {
  r: Rescue
  choosing?: 'outbound' | 'return' | null
  manual?: boolean
  journal?: boolean
  // Free sail only: local detail vs full ocean overview.
  scale?: ChartScale
  // Free sail only: where the floatplanes flew, and a search just finished.
  search?: { tracks: Point[][]; reporting: boolean }
  mate?: Mate
  onSail?: (p: [number, number]) => void
  onVisit?: (id: SpotId) => void
  onAnswer?: () => void
  onRoute?: (route: Route) => void
  onScale?: (next: ChartScale) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const tap = useRef<{ id: number; x: number; y: number } | null>(null)
  const [mark, setMark] = useState<
    (Point & { land: boolean; key: number }) | null
  >(null)
  const lanes = useMemo(() => buildLanes(r.paths), [r.paths])
  const boat = r.world.boats[0]
  const { free } = r
  const activeScale: ChartScale = free
    ? (scale ?? (isOffshore(boat) ? 'ocean' : 'local'))
    : 'local'
  const overview = !!free && activeScale === 'ocean'
  const ms = overview ? OVERVIEW_MARK : 1
  const together =
    r.phase === 'choice' || r.phase === 'escort' || r.phase === 'arrived'
  // A light behind the island stays off the chart until someone can see it.
  const craftKnown = !free && (together || r.phase === 'signal' || r.visible)
  const far = lanes.inner.far
  const searching = !free && !craftKnown && !journal
  // The tapped mark. A chosen landmark is highlighted itself.
  const flag = !free
    ? manual
      ? r.goal
      : null
    : boat.goal && !free.destination
      ? { x: boat.goal[0], z: boat.goal[1] }
      : null

  // Outbound lines fade out before the search area instead of pointing at the boat.
  const visiblePart = (route: Route) =>
    together || craftKnown
      ? lanes[route].pts
      : lanes[route].pts.filter((p) => gapOf(p, lanes[route].far) > 40)

  const active = together ? r.route : r.outbound
  const shown: Route[] = journal
    ? []
    : choosing
      ? [...ROUTES]
      : active
        ? [active]
        : []

  const handleTap = (clientX: number, clientY: number) => {
    const m = svg.current?.getScreenCTM()
    if (!m) return
    const at = new DOMPoint(clientX, clientY).matrixTransform(m.inverse())
    const p: Point = { x: at.x, z: at.y }
    const pxPerUnit = Math.abs(m.a) || 1
    if (free) {
      if (overview) {
        // Generous targets for the three far destinations, compact targets in the bay so open-sea taps stay exact.
        const farReach = Math.max(58, Math.min(92, 24 / pxPerUnit))
        const farSpot = FAR_SPOT_IDS.map((id) => ({
          id,
          d: gapOf(p, SPOTS[id]),
        })).sort((a, b) => a.d - b.d)[0]
        if (farSpot.d < farReach) {
          onVisit?.(farSpot.id)
          return
        }
        const baySpot = SPOT_IDS.filter((id) => !isFarSpot(id))
          .map((id) => ({ id, d: gapOf(p, SPOTS[id]) }))
          .sort((a, b) => a.d - b.d)[0]
        if (baySpot.d < Math.max(18, Math.min(34, 18 / pxPerUnit))) {
          onVisit?.(baySpot.id)
          return
        }
      } else {
        // The harbor and the palm beach are close, so the nearest one wins.
        const spot = SPOT_IDS.map((id) => ({ id, d: gapOf(p, SPOTS[id]) })).sort(
          (a, b) => a.d - b.d,
        )[0]
        if (spot.d < Math.max(18, 22 / pxPerUnit)) {
          onVisit?.(spot.id)
          return
        }
      }
    }
    // A fingertip covers about 26 px, whatever the size of the chart.
    const reach = Math.max(16, 26 / pxPerUnit)
    if (craftKnown && !together && gapOf(p, r.craft) < reach) {
      onAnswer?.()
      return
    }
    if (choosing) {
      const pick = ROUTES.map((route) => ({
        route,
        d: Math.hypot(p.x - lanes[route].tag.x, (p.z - lanes[route].tag.z) * 1.6),
      })).sort((a, b) => a.d - b.d)[0]
      if (pick.d < reach * 1.5) {
        onRoute?.(pick.route)
        return
      }
      if (choosing === 'return') return
    }
    const tapLimit = free ? OCEAN_LIMIT : LIMIT
    if (Math.abs(p.x) > tapLimit || Math.abs(p.z) > tapLimit) return
    const land = (free ? FREE_ISLANDS : DUEL_ISLANDS).some(
      (isl) => islandEval(isl, p.x, p.z).normDist <= 1,
    )
    setMark((old) => ({ ...p, land, key: (old?.key ?? 0) + 1 }))
    if (!land) onSail?.([p.x, p.z])
  }

  const pointer = journal
    ? {}
    : {
        onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
          // A second finger or another button is never a course order.
          tap.current =
            e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)
              ? { id: e.pointerId, x: e.clientX, y: e.clientY }
              : null
        },
        onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
          const t = tap.current
          if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10)
            tap.current = null
        },
        onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
          const t = tap.current
          tap.current = null
          if (t?.id === e.pointerId) handleTap(e.clientX, e.clientY)
        },
        onPointerCancel: () => {
          tap.current = null
        },
        onPointerLeave: () => {
          tap.current = null
        },
      }

  // Smoothly stay locked to the home bay while inside it, then follow the ship offshore.
  let cx = 0
  let cz = 0
  if (free && !overview) {
    const bayOut = Math.max(Math.abs(boat.x), Math.abs(boat.z))
    const follow = Math.max(0, Math.min(1, (bayOut - 180) / 80))
    const maxPan = OCEAN_HALF - LOCAL_HALF
    cx = clampVal(boat.x * follow, maxPan)
    cz = clampVal(boat.z * follow, maxPan)
  }

  let viewBox = overview
    ? `${-OCEAN_HALF} ${-OCEAN_HALF} ${OCEAN_HALF * 2} ${OCEAN_HALF * 2}`
    : `${(cx - LOCAL_HALF).toFixed(1)} ${(cz - LOCAL_HALF).toFixed(1)} ${LOCAL_HALF * 2} ${LOCAL_HALF * 2}`
  let split = r.trail.length
  if (journal) {
    const pts = [...r.trail, r.home, r.beacon, ...(r.found ? [r.found] : [])]
    const xs = pts.map((p) => p.x)
    const zs = pts.map((p) => p.z)
    const x0 = Math.max(-SHEET, Math.min(...xs) - 64)
    const z0 = Math.max(-SHEET, Math.min(...zs) - 52)
    const x1 = Math.min(SHEET, Math.max(...xs) + 44)
    const z1 = Math.min(SHEET, Math.max(...zs) + 52)
    viewBox = `${x0} ${z0} ${x1 - x0} ${z1 - z0}`
    if (r.found) {
      let best = Infinity
      r.trail.forEach((p, i) => {
        const d = gapOf(p, r.found!)
        if (d < best) {
          best = d
          split = i + 1
        }
      })
    }
  }

  const mateBounds: Box = overview
    ? [-OCEAN_LIMIT, -OCEAN_LIMIT, OCEAN_LIMIT, OCEAN_LIMIT]
    : [cx - LIMIT, cz - LIMIT, cx + LIMIT, cz + LIMIT]
  const lookOffscreen =
    free && !overview ? (mate?.looks[1] ?? mate?.looks[0] ?? null) : null

  return (
    <svg
      ref={svg}
      className={journal ? 'rsq-map rsq-map-journal' : 'rsq-map'}
      data-scale={free ? activeScale : undefined}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={
        journal
          ? '이번 항해가 그려진 해도'
          : overview
            ? '먼바다 전체 해도. 바다나 섬을 누르면 그곳으로 가요'
            : '항해 해도. 바다를 누르면 그곳으로 가요'
      }
      {...pointer}
    >
      {free ? (
        <OceanPaper beacon={r.beacon} overview={overview} />
      ) : (
        <Paper lanes={lanes} beacon={r.beacon} places />
      )}
      {free && !overview && <CompassRose x={cx + 176} z={cz - 172} />}

      {searching && (
        <g pointerEvents="none">
          <circle
            className="rsq-haze"
            cx={far.x + 8}
            cy={far.z - 6}
            r={44}
            fill="url(#rsq-haze)"
          />
          <text
            x={far.x + 8}
            y={far.z + 3}
            className="rsq-map-label"
            style={{ fontSize: 30, fill: '#8a4a12' }}
          >
            ?
          </text>
        </g>
      )}

      {shown.map((route) => (
        <RouteLine key={route} route={route} pts={visiblePart(route)} />
      ))}

      {journal ? (
        <g
          fill="none"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline
            points={line(r.trail)}
            stroke="#fffaf0"
            strokeOpacity={0.8}
            strokeWidth={10}
          />
          <polyline
            className="rsq-trail-out"
            pathLength={1}
            points={line(r.trail.slice(0, split))}
            stroke="#1d6d92"
          />
          {split < r.trail.length && (
            <polyline
              className="rsq-trail-back"
              pathLength={1}
              points={line(r.trail.slice(split - 1))}
              stroke="#d4682f"
            />
          )}
        </g>
      ) : (
        r.trail.length > 1 && (
          <polyline
            pointerEvents="none"
            points={line(r.trail)}
            fill="none"
            stroke="#1d5f80"
            strokeOpacity={0.55}
            strokeWidth={overview ? 7.5 : 3}
            strokeDasharray={overview ? '3 16' : '1 6'}
            strokeLinecap="round"
          />
        )
      )}

      {r.found && (
        <g
          transform={`translate(${r.found.x} ${r.found.z})`}
          pointerEvents="none"
        >
          <path
            d="M 0 -11 L 3 -3.6 L 11 -3 L 5 2.2 L 7 10 L 0 5.8 L -7 10 L -5 2.2 L -11 -3 L -3 -3.6 Z"
            fill="#ffc54f"
            stroke="#7b4311"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          {journal && (
            <text y={-17} className="rsq-map-label">
              여기서 만났어요
            </text>
          )}
        </g>
      )}

      {free && r.goal && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {overview && (
            <polyline
              points={line([boat, ...r.nav.queue])}
              stroke="#fffaf0"
              strokeOpacity={0.75}
              strokeWidth={17}
            />
          )}
          <polyline
            className={
              overview ? 'rsq-route-line free-route-ocean' : 'rsq-route-line'
            }
            points={line([boat, ...r.nav.queue])}
            stroke="#a3472b"
            strokeWidth={overview ? 9 : 3.5}
            strokeDasharray={overview ? '28 24' : '10 9'}
          />
        </g>
      )}
      {free && free.scope.scan >= 0 && boat.ship === 'washington' && (
        <RadarSweep at={boat} scan={free.scope.scan} scale={ms} />
      )}
      {free && (
        <Landmarks
          destination={free.destination}
          shared={mate?.target}
          overview={overview}
        />
      )}
      {free && <StraitBeacons time={r.world.time} overview={overview} />}
      {free && !overview && (
        <SearchMarks
          at={boat}
          ship={boat.ship}
          scope={free.scope}
          measuring={free.scope.scan >= 0 || !!search?.reporting}
        />
      )}

      {flag && (
        <g
          transform={`translate(${flag.x} ${flag.z})${ms === 1 ? '' : ` scale(${ms})`}`}
          pointerEvents="none"
        >
          <circle r={8} fill="none" stroke="#a3472b" strokeWidth={2} />
          <path
            d="M 0 0 V -23 L 14 -17 L 0 -11"
            fill="#e0603a"
            stroke="#6f2713"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </g>
      )}

      {choosing &&
        ROUTES.map((route) => {
          const { tag } = lanes[route]
          const x = Math.max(-LIMIT + 40, Math.min(LIMIT - 40, tag.x))
          return (
            <g
              key={route}
              className="rsq-route-tag"
              transform={`translate(${x} ${tag.z})`}
            >
              <rect
                x={-38}
                y={-15}
                width={76}
                height={30}
                rx={15}
                fill={ROUTE_COLOR[route]}
                stroke="#fffaf0"
                strokeWidth={3}
              />
              <text y={5.8} className="rsq-map-tag">
                {ROUTE_TAG[route]}
              </text>
            </g>
          )
        })}

      {craftKnown && !journal && (
        <g
          className={
            r.phase === 'signal' ? 'rsq-map-craft is-calling' : 'rsq-map-craft'
          }
          transform={`translate(${r.craft.x} ${r.craft.z})`}
        >
          <circle className="rsq-map-glow" r={17} fill="#ffcf62" />
          <path
            d="M 9 0 Q 4 -5 -7 -4 V 4 Q 4 5 9 0 Z"
            transform={`rotate(${deg(r.craft.heading).toFixed(1)})`}
            fill="#c4452f"
            stroke="#fffaf0"
            strokeWidth={1.8}
          />
          <circle r={2.8} fill="#fff3bf" />
          {r.phase === 'signal' && (
            <text y={-24} className="rsq-map-label">
              눌러서 대답!
            </text>
          )}
        </g>
      )}

      {mate && free && (
        <MateMark
          mate={mate}
          taken={takenBoxes(boat, free.scope, flag, overview, cx, cz)}
          overview={overview}
          bounds={mateBounds}
        />
      )}
      {!journal && (
        <path
          pointerEvents="none"
          d="M 19 0 C 12 -6 3 -6.5 -13 -5 L -15 0 L -13 5 C 3 6.5 12 6 19 0 Z"
          transform={`translate(${boat.x} ${boat.z})${ms === 1 ? '' : ` scale(${ms})`} rotate(${deg(boat.yaw).toFixed(1)})`}
          fill="#17384c"
          stroke="#fffaf0"
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      )}

      {mate?.looks.map(
        (id, i) =>
          id && (
            <g
              key={i}
              data-look={id}
              transform={`translate(${SPOTS[id].x} ${SPOTS[id].z})${ms === 1 ? '' : ` scale(${ms})`}`}
              fill={i ? '#1f8f7a' : '#17384c'}
              stroke="#fffaf0"
              strokeWidth={3}
              strokeLinejoin="round"
              pointerEvents="none"
            >
              <path
                className="free-spot-ring"
                d="M0-21-15-40H-6V-58H6V-40H15Z"
              />
            </g>
          ),
      )}

      {free && !overview && (
        <EdgeCues
          items={[
            ...(free.destination
              ? [
                  {
                    target: SPOTS[free.destination],
                    label: SPOTS[free.destination].name,
                    color: '#a3472b',
                  },
                ]
              : []),
            ...(mate
              ? [{ target: mate, label: mate.name, color: '#1f8f7a' }]
              : []),
            ...(lookOffscreen && lookOffscreen !== free.destination
              ? [
                  {
                    target: SPOTS[lookOffscreen],
                    label: SPOTS[lookOffscreen].name,
                    color: '#8d3b5c',
                  },
                ]
              : []),
          ]}
          from={boat}
          cx={cx}
          cz={cz}
          onOpenOcean={onScale ? () => onScale('ocean') : undefined}
        />
      )}

      {free && free.scope.planes.length > 0 && (
        <Flight
          planes={free.scope.planes}
          tracks={search?.tracks ?? []}
          scale={ms}
        />
      )}

      {mark && !journal && (
        <g
          key={mark.key}
          className="rsq-map-tap"
          transform={`translate(${
            mark.land
              ? clampVal(
                  mark.x - (overview ? 0 : cx),
                  (overview ? OCEAN_LIMIT : LIMIT) - 96 * ms,
                ) + (overview ? 0 : cx)
              : mark.x
          } ${mark.z})${ms === 1 ? '' : ` scale(${ms})`}`}
          pointerEvents="none"
        >
          {mark.land ? (
            <text className="rsq-map-label">섬이에요 · 바다를 눌러요</text>
          ) : (
            <circle r={16} fill="none" stroke="#fffaf0" strokeWidth={3} />
          )}
        </g>
      )}
    </svg>
  )
}
