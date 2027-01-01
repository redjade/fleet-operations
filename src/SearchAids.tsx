import { useRef } from 'react'
import { Eye, Plane, Radar } from 'lucide-react'
import type { Lookout, Subject } from './lookout'
import { SPOTS, type Point, type Rescue } from './rescue'
import { OCEAN_LIMIT } from './ocean'
import type { ShipClass } from './sim'

// West to east, in the same order as the list of places.
export const SUBJECTS: readonly Subject[] = ['fishing', 'light']

const AIDS = {
  washington: {
    Icon: Radar,
    label: '레이더',
    start: '레이더 켜기',
    busy: '레이더가 살피고 있어요',
    sea: '해도를 열면 레이더가 보여요',
    chart: '우리 배 둘레를 한 바퀴 살펴요',
  },
  mizuho: {
    Icon: Plane,
    label: '수상기',
    start: '수상기 보내기',
    busy: '수상기가 찾고 있어요',
    sea: '하늘을 봐요! 세 대가 날아가요',
    chart: '세 대가 섬 너머까지 살펴봐요',
  },
} as const

export const aidFor = (ship: ShipClass) =>
  ship === 'washington' || ship === 'mizuho' ? AIDS[ship] : null

const REPORT_TIME = 6

// The planes' tracks and a short report after each search. It follows voyage
// time, so a pause holds both.
export function useSearch(r: Rescue, scope: Lookout) {
  const ref = useRef<{
    r: Rescue
    scan: number
    endedAt: number
    tracks: Point[][]
  } | null>(null)
  if (!ref.current || ref.current.r !== r)
    ref.current = { r, scan: -1, endedAt: -Infinity, tracks: [] }
  const log = ref.current
  if (scope.scan >= 0 && (log.scan < 0 || scope.scan < log.scan)) log.tracks = []
  if (scope.scan < 0 && log.scan >= 0) log.endedAt = r.world.time
  log.scan = scope.scan
  scope.planes.forEach(({ x, z }, i) => {
    const track = (log.tracks[i] ??= [])
    const last = track[track.length - 1]
    if (!last || Math.hypot(x - last.x, z - last.z) >= 4) track.push({ x, z })
  })
  return {
    tracks: log.tracks,
    reporting: scope.scan < 0 && r.world.time - log.endedAt < REPORT_TIME,
  }
}

export function searchNote(
  ship: ShipClass,
  scope: Lookout,
  reporting: boolean,
  chart: boolean,
): { title: string; sub: string } | null {
  const aid = aidFor(ship)
  const busy = scope.scan >= 0
  if (!aid || (!busy && !reporting)) return null
  // Only this scan counts: an older contact is not news.
  const heard = SUBJECTS.filter((id) => scope.hits.includes(id))
  if (heard.length)
    return {
      title: `${heard.map((id) => SPOTS[id].name).join('과 ')} 신호를 잡았어요`,
      sub: heard.every((id) => scope.found.includes(id))
        ? '해도에 표시했어요'
        : '망원경으로 직접 찾아봐요',
    }
  return busy
    ? { title: aid.busy, sub: chart ? aid.chart : aid.sea }
    : { title: '이 근처엔 신호가 없어요', sub: '조금 더 가서 다시 해 봐요' }
}

export function SearchBar({ scan }: { scan: number }) {
  return (
    <span className="aid-bar" aria-hidden="true">
      <span style={{ transform: `scaleX(${Math.max(0, scan).toFixed(3)})` }} />
    </span>
  )
}

// Only two of the ships carry something to search with.
export function AidButton({
  ship,
  scope,
  className,
  act,
}: {
  ship: ShipClass
  scope: Lookout
  className: string
  act: (k: string, v?: unknown) => void
}) {
  const aid = aidFor(ship)
  if (!aid) return null
  const busy = scope.scan >= 0
  return (
    <button
      type="button"
      className={className + ' free-aid'}
      data-aid={ship}
      data-busy={busy || undefined}
      aria-label={busy ? `${aid.label} 찾는 중` : aid.start}
      disabled={busy}
      onClick={() => act('scan')}
    >
      <aid.Icon />
      {busy ? '찾는 중' : aid.label}
      {busy && <SearchBar scan={scope.scan} />}
    </button>
  )
}

const RADAR_RANGE = 135
const TRAIL_STEP = 9

// A point on the radar's edge, clockwise from north.
const rim = (deg: number) => {
  const a = (deg * Math.PI) / 180
  return `${(RADAR_RANGE * Math.sin(a)).toFixed(1)} ${(-RADAR_RANGE * Math.cos(a)).toFixed(1)}`
}
const TRAIL = Array.from(
  { length: 6 },
  (_, i) =>
    `M0 0L${rim(-(i + 1) * TRAIL_STEP)}A${RADAR_RANGE} ${RADAR_RANGE} 0 0 1 ${rim(-i * TRAIL_STEP)}Z`,
)

export function RadarSweep({
  at,
  scan,
  scale = 1,
}: {
  at: Point
  scan: number
  scale?: number
}) {
  const turn = scan * 360
  return (
    <g data-radar="" clipPath="url(#aid-sheet)" pointerEvents="none">
      <clipPath id="aid-sheet">
        <rect
          x={-OCEAN_LIMIT}
          y={-OCEAN_LIMIT}
          width={OCEAN_LIMIT * 2}
          height={OCEAN_LIMIT * 2}
        />
      </clipPath>
      <g transform={`translate(${at.x} ${at.z})`} stroke="#1c6f73">
        <circle
          r={RADAR_RANGE}
          fill="#1c6f73"
          fillOpacity={0.07}
          strokeOpacity={0.6}
          strokeWidth={+(2 * scale).toFixed(2)}
        />
        <circle
          r={RADAR_RANGE / 2}
          fill="none"
          strokeOpacity={0.35}
          strokeWidth={+(1.4 * scale).toFixed(2)}
          strokeDasharray={
            scale === 1
              ? '4 6'
              : `${+(4 * scale).toFixed(1)} ${+(6 * scale).toFixed(1)}`
          }
        />
        <g className="aid-hand" style={{ transform: `rotate(${turn.toFixed(1)}deg)` }}>
          {TRAIL.map(
            (d, i) =>
              // Nothing trails behind the hand before it has left north.
              turn >= (i + 1) * TRAIL_STEP && (
                <path
                  key={i}
                  d={d}
                  fill="#1c6f73"
                  fillOpacity={0.32 - i * 0.05}
                  stroke="none"
                />
              ),
          )}
          <path
            d={`M0 0V${-RADAR_RANGE}`}
            strokeWidth={+(3 * scale).toFixed(2)}
            strokeOpacity={0.8}
          />
        </g>
      </g>
    </g>
  )
}

// Signal arcs mean "something is here"; the eye means it was really seen.
export function SearchMarks({
  at,
  ship,
  scope,
  measuring,
}: {
  at: Point
  ship: ShipClass
  scope: Lookout
  measuring: boolean
}) {
  const radar = ship === 'washington'
  return (
    <g pointerEvents="none">
      {SUBJECTS.map((id) => {
        const contact = scope.contacts.includes(id)
        const found = scope.found.includes(id)
        if (!contact && !found) return null
        const { x, z } = SPOTS[id]
        return (
          <g key={id} data-subject={id} data-mark={found ? 'found' : 'contact'}>
            {radar && measuring && scope.hits.includes(id) && (
              <path
                d={`M${at.x} ${at.z}L${x} ${z}`}
                stroke="#8d3b5c"
                strokeWidth={2.4}
                strokeDasharray="3 6"
                strokeLinecap="round"
              />
            )}
            <g transform={`translate(${x} ${z})`}>
              {contact && (
                <path
                  d="M22.900-16.100A28 28 0 0 1 22.900 16.100M27.900-19.500A34 34 0 0 1 27.900 19.500M-22.900-16.100A28 28 0 0 0-22.900 16.100M-27.900-19.500A34 34 0 0 0-27.900 19.500"
                  fill="none"
                  stroke="#8d3b5c"
                  strokeOpacity={found ? 0.45 : 1}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}
              {contact && !found && (
                // Clear of both place names, which are printed below the icons.
                <text
                  y={id === 'light' ? -30 : 66}
                  className="rsq-map-label aid-range"
                >
                  {radar
                    ? `${(Math.hypot(x - at.x, z - at.z) * 0.1).toFixed(1)} km`
                    : '신호'}
                </text>
              )}
              {found && (
                <g transform="translate(15 -15)" color="#fff">
                  <circle r={10} fill="#12776f" stroke="#fff8e6" strokeWidth={2} />
                  <Eye x={-7} y={-7} width={14} height={14} strokeWidth={2.6} />
                </g>
              )}
            </g>
          </g>
        )
      })}
    </g>
  )
}

export function Flight({
  planes,
  tracks,
  scale = 1,
}: {
  planes: Lookout['planes']
  tracks: Point[][]
  scale?: number
}) {
  const planeScale = +(2.4 * scale).toFixed(2)
  return (
    <g pointerEvents="none">
      {planes.map((p, i) => (
        <g key={i} data-plane={i}>
          <polyline
            points={[...(tracks[i] ?? []), p]
              .map((q) => `${q.x.toFixed(1)},${q.z.toFixed(1)}`)
              .join(' ')}
            fill="none"
            stroke="#8d3b5c"
            strokeOpacity={0.6}
            strokeWidth={planeScale}
            strokeDasharray={
              scale === 1
                ? '6 5'
                : `${+(6 * scale).toFixed(1)} ${+(5 * scale).toFixed(1)}`
            }
            strokeLinejoin="round"
          />
          <g
            className="aid-plane"
            style={{ transform: `translate(${p.x.toFixed(1)}px, ${p.z.toFixed(1)}px)` }}
          >
            <g
              transform={`rotate(${((p.yaw * 180) / Math.PI).toFixed(1)}) scale(${planeScale})`}
              fill="#fff8e6"
              stroke="#5f2440"
              strokeWidth={0.8}
              strokeLinejoin="round"
            >
              <path d="M2.600-1.900H-1.800M2.600 1.900H-1.800" strokeLinecap="round" />
              <path d="M1.500-4.900 2.100 0 1.500 4.900H-.3L-.7 0-.3-4.900Z" />
              <path d="M-3-1.900-2.500 0-3 1.900H-4.200V-1.900Z" />
              <path d="M4.300 0 3-.9-4.400-.5V.5L3 .9Z" />
            </g>
          </g>
        </g>
      ))}
    </g>
  )
}
