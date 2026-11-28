import type { ReactNode } from 'react'

function Svg({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const PlayIcon = () => (
  <Svg>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />
  </Svg>
)

export const PauseIcon = () => (
  <Svg>
    <path d="M8 5v14M16 5v14" strokeWidth="3" />
  </Svg>
)

export const PencilIcon = () => (
  <Svg>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </Svg>
)

export const TrashIcon = () => (
  <Svg>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </Svg>
)

export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)

export const MonitorIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="12" rx="1.5" />
    <path d="M8 20h8M12 16v4" />
  </Svg>
)

export const GearIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
  </Svg>
)

export const StackIcon = () => (
  <Svg>
    <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />
  </Svg>
)

export const NextIcon = () => (
  <Svg>
    <path d="M5 5l8 7-8 7M15 5v14" />
  </Svg>
)

/** Tiny picture of a TV layout: 1, 2, 3 columns or a 2×2 grid. */
export function LayoutIcon({ n }: { n: 1 | 2 | 3 | 4 }) {
  const cells =
    n === 4
      ? [
          [3, 5, 8.5, 6.5],
          [12.5, 5, 8.5, 6.5],
          [3, 12.5, 8.5, 6.5],
          [12.5, 12.5, 8.5, 6.5]
        ]
      : Array.from({ length: n }, (_, i) => {
          const w = (18 - (n - 1) * 1.5) / n
          return [3 + i * (w + 1.5), 5, w, 14]
        })
  return (
    <svg width="22" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {cells.map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx="1.2" fill="currentColor" />
      ))}
    </svg>
  )
}
