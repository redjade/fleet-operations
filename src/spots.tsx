import type { ReactNode, SVGProps } from 'react'
import type { SpotId } from './rescue'

// West to east, so the list reads in the same order as the chart.
export const SPOT_IDS: readonly SpotId[] = [
  'fishing',
  'light',
  'gulls',
  'home',
  'palms',
  'reef',
  'cape',
]

const SPOT_ART: Record<SpotId, ReactNode> = {
  cape: (
    <>
      <path d="M12 3.5V6M6.5 6.5l1.7 1.7M17.5 6.5l-1.7 1.7M4 12h2M18 12h2" />
      <path d="M8.5 12a3.5 3.5 0 0 1 7 0" />
      <path d="M3 18.5c2.2-3.5 4.8-5.5 9-5.5s6.8 2 9 5.5" />
      <path d="M2 20.5q2.5-1.5 5 0t5 0t5 0t5 0" />
    </>
  ),
  reef: (
    <>
      <path d="M3 15a8 8 0 0 1 16 0ZM18 11q1-5 4-3v3l-3 3M6 15l-1 3m10-3 1 3M2 21q2-2 5 0t5 0t5 0t5 0" />
      <path d="m7 8 2 3h4l2-3m-6 3-2 4m6-4 2 4" />
    </>
  ),
  palms: (
    <>
      <path d="M12.500 9c1.200 4 1.200 8-.5 12" />
      <path d="M12.500 9C10 6 6.500 6 4 9M12.500 9C9.500 8.500 7 10.500 6.500 14M12.500 9c1-3.500 4.500-5 8-3M12.500 9c3.500-.5 6 1.500 6.500 5" />
      <path d="M5 21h14" />
    </>
  ),
  gulls: (
    <>
      <path d="M2.500 9.500c3-3 6-2.500 7.500 1 1.500-3.500 4.500-4 7.500-1" />
      <path d="M12 18c2-2 4-1.700 5 .7 1-2.400 3-2.700 5-.7" />
      <path d="M3 17.500q1.700-1.200 3.400 0" />
    </>
  ),
  fishing: (
    <>
      <path d="M3 14.500h18l-3 5.500H6Z" />
      <path d="M7 14.500V9h5v5.500M12 11 19.500 4v6" />
      <path d="M9.500 9V5.500" />
    </>
  ),
  light: (
    <>
      <path d="M9.500 9h5l1.500 11H8L9.500 9Z" />
      <path d="M10 9V5.500L12 4l2 1.500V9M9 14.500h6M5 20h14" />
      <path d="M6.500 6.500 3 5.500M17.500 6.500 21 5.500" />
    </>
  ),
  home: (
    <>
      <circle cx="12" cy="5" r="2.200" />
      <path d="M12 7.200V21M8 11h8M4 13.500c0 4.500 3.500 7.500 8 7.500s8-3 8-7.500" />
    </>
  ),
}

export function SpotIcon({
  id,
  ...rest
}: { id: SpotId } & Omit<SVGProps<SVGSVGElement>, 'id'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {SPOT_ART[id]}
    </svg>
  )
}
