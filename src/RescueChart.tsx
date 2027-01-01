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
import { SPOT_IDS, SpotIcon } from './spots'
import { REEF_ISLANDS } from './reef'

const LIMIT = arenaLimit('duel')
const SHEET = LIMIT + 8
const ROUTES: readonly Route[] = ['inner', 'outer']
const ROUTE_COLOR: Record<Route, string> = { inner: '#12776f', outer: '#a3472b' }
const ROUTE_TAG: Record<Route, string> = { inner: '안쪽 길', outer: '바깥 길' }

const gapOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const line = (pts: Point[]) =>
  pts.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')

// The same shoreline the 3D island and the collision test use, scaled about its centre.
const FREE_ISLANDS = [...DUEL_ISLANDS, ...REEF_ISLANDS]
const ISLANDS = FREE_ISLANDS.map((isl) => {
  const shore = islandContour(isl, 72)
  const ring = (k: number) =>
    shore
      .map(
        ([x, z]) =>
          `${(isl.x + (x - isl.x) * k).toFixed(1)},${(isl.z + (z - isl.z) * k).toFixed(1)}`,
      )
      .join(' ')
  return {
    deep: ring(1.75),
    shoal: ring(1.36),
    shore: ring(1),
    hill: ring(0.66),
    peak: ring(0.34),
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
const nameWidth = (name: string) =>
  [...name].reduce((w, c) => w + (c === ' ' ? 0.35 : 1), 0) * NAME_SIZE + 6
const nameBox = (x: number, baseline: number, width: number): Box => [
  x,
  baseline - 20,
  x + width,
  baseline + 7,
]

const COMPASS: Box = [148, -220, 204, -144]

// Everything on the free-sail chart that the other ship's name must not cover.
function takenBoxes(own: Point, scope: Scope, flag: Point | null): Box[] {
  const boxes: Box[] = [COMPASS, around(own, 22), [14, -218, 148, -184]]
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

function MateMark({ mate, taken }: { mate: Mate; taken: Box[] }) {
  // The first clear side gets the name. With none, the green ship is enough:
  // the name is always in the box at the top of the screen.
  const width = nameWidth(mate.name)
  const label = NAME_SPOTS.find(({ x, y, shift }) => {
    const box = nameBox(mate.x + x - width * shift, mate.z + y, width)
    return (
      box[0] > -LIMIT &&
      box[1] > -LIMIT &&
      box[2] < LIMIT &&
      box[3] < LIMIT &&
      !taken.some((other) => overlap(box, other))
    )
  })
  return (
    <g
      className="free-mate"
      transform={`translate(${mate.x} ${mate.z})`}
      pointerEvents="none"
    >
      <circle r={20} fill="#2fb59a" fillOpacity={0.25} />
      <path
        d="M 19 0 C 12 -6 3 -6.5 -13 -5 L -15 0 L -13 5 C 3 6.5 12 6 19 0 Z"
        transform={`rotate(${deg(mate.yaw).toFixed(1)})`}
        fill="#1f8f7a"
        stroke="#fffaf0"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      {label && (
        <text
          x={label.x}
          y={label.y}
          className="rsq-map-label"
          style={{ textAnchor: label.anchor, fill: '#0d5c4d' }}
        >
          {mate.name}
        </text>
      )}
    </g>
  )
}

function Landmarks({
  destination,
  shared,
}: {
  destination: SpotId | null
  shared?: SpotId | null
}) {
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

export default function RescueChart({
  r,
  choosing = null,
  manual = false,
  journal = false,
  search,
  mate,
  onSail,
  onVisit,
  onAnswer,
  onRoute,
}: {
  r: Rescue
  choosing?: 'outbound' | 'return' | null
  manual?: boolean
  journal?: boolean
  // Free sail only: where the floatplanes flew, and a search just finished.
  search?: { tracks: Point[][]; reporting: boolean }
  mate?: Mate
  onSail?: (p: [number, number]) => void
  onVisit?: (id: SpotId) => void
  onAnswer?: () => void
  onRoute?: (route: Route) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const tap = useRef<{ id: number; x: number; y: number } | null>(null)
  const [mark, setMark] = useState<
    (Point & { land: boolean; key: number }) | null
  >(null)
  const lanes = useMemo(() => buildLanes(r.paths), [r.paths])
  const boat = r.world.boats[0]
  const { free } = r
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
    if (free) {
      // The harbor and the palm beach are close, so the nearest one wins.
      const spot = SPOT_IDS.map((id) => ({ id, d: gapOf(p, SPOTS[id]) })).sort(
        (a, b) => a.d - b.d,
      )[0]
      if (spot.d < Math.max(18, 22 / (Math.abs(m.a) || 1))) {
        onVisit?.(spot.id)
        return
      }
    }
    // A fingertip covers about 26 px, whatever the size of the chart.
    const reach = Math.max(16, 26 / (Math.abs(m.a) || 1))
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
    if (Math.abs(p.x) > LIMIT || Math.abs(p.z) > LIMIT) return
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

  let viewBox = `${-SHEET - 4} ${-SHEET - 4} ${SHEET * 2 + 8} ${SHEET * 2 + 8}`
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

  return (
    <svg
      ref={svg}
      className={journal ? 'rsq-map rsq-map-journal' : 'rsq-map'}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={
        journal
          ? '이번 항해가 그려진 해도'
          : '항해 해도. 바다를 누르면 그곳으로 가요'
      }
      {...pointer}
    >
      <Paper lanes={lanes} beacon={r.beacon} places={!free} />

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
            strokeWidth={3}
            strokeDasharray="1 6"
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
        <polyline
          className="rsq-route-line"
          pointerEvents="none"
          points={line([boat, ...r.nav.queue])}
          fill="none"
          stroke="#a3472b"
          strokeWidth={3.5}
          strokeDasharray="10 9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {free && free.scope.scan >= 0 && boat.ship === 'washington' && (
        <RadarSweep at={boat} scan={free.scope.scan} />
      )}
      {free && (
        <Landmarks destination={free.destination} shared={mate?.target} />
      )}
      {free && (
        <SearchMarks
          at={boat}
          ship={boat.ship}
          scope={free.scope}
          measuring={free.scope.scan >= 0 || !!search?.reporting}
        />
      )}

      {flag && (
        <g
          transform={`translate(${flag.x} ${flag.z})`}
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
        <MateMark mate={mate} taken={takenBoxes(boat, free.scope, flag)} />
      )}
      {!journal && (
        <path
          pointerEvents="none"
          d="M 19 0 C 12 -6 3 -6.5 -13 -5 L -15 0 L -13 5 C 3 6.5 12 6 19 0 Z"
          transform={`translate(${boat.x} ${boat.z}) rotate(${deg(boat.yaw).toFixed(1)})`}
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
              transform={`translate(${SPOTS[id].x} ${SPOTS[id].z})`}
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

      {free && free.scope.planes.length > 0 && (
        <Flight planes={free.scope.planes} tracks={search?.tracks ?? []} />
      )}

      {mark && !journal && (
        <g
          key={mark.key}
          className="rsq-map-tap"
          transform={`translate(${mark.x} ${mark.z})`}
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
