import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

interface Props {
  /** Which view this is: a new id fades the old view out while the new one fades in. */
  id: string
  children: ReactNode
  /** Length of the fade (ms). */
  duration?: number
  className?: string
}

/**
 * Swaps views smoothly: when `id` changes, the view that was there fades out (frozen as it last
 * was) while the new one fades in on top of it, in the same place. The same id just updates.
 */
export function Crossfade({ id, children, duration = 700, className }: Props) {
  const last = useRef({ id, node: children })
  const [leaving, setLeaving] = useState<{ id: string; node: ReactNode } | null>(null)

  // The id changed during this render: what was shown under the old id starts leaving.
  if (last.current.id !== id) {
    const previous = last.current
    last.current = { id, node: children }
    if (leaving?.id !== previous.id) setLeaving(previous)
  } else {
    last.current = { id, node: children }
  }

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), duration)
    return () => clearTimeout(timer)
  }, [leaving, duration])

  return (
    <div className={`xfade${className ? ` ${className}` : ''}`} style={{ '--xfade-ms': `${duration}ms` } as CSSProperties}>
      {leaving && leaving.id !== id && (
        <div key={leaving.id} className="xfade__layer xfade__layer--out" aria-hidden="true">
          {leaving.node}
        </div>
      )}
      <div key={id} className="xfade__layer xfade__layer--in">
        {children}
      </div>
    </div>
  )
}
