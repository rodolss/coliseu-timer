import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

/** How long the text takes to cross the whole bar (s): the same pace for short and long messages. */
const CROSS_SECONDS = 14

/**
 * A news-style ticker: the text runs from right to left without end. Copies follow one another
 * with a gap, so the loop has no seam.
 */
export function Ticker({ text, className, testId }: { text: string; className?: string; testId?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const item = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState({ box: 0, item: 0 })

  useLayoutEffect(() => {
    const measure = () => {
      const b = box.current?.clientWidth ?? 0
      const i = item.current?.offsetWidth ?? 0
      setSize((s) => (s.box === b && s.item === i ? s : { box: b, item: i }))
    }
    measure()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    if (box.current) observer?.observe(box.current)
    if (item.current) observer?.observe(item.current)
    return () => observer?.disconnect()
  }, [text])

  // A message that fits stays still, written once; a longer one runs, with enough copies to fill
  // the bar while the first one scrolls out.
  const fits = size.item > 0 && size.box > 0 && size.item <= size.box
  const copies = fits ? 1 : size.item > 0 ? Math.max(2, Math.ceil(size.box / size.item) + 1) : 2
  const speed = size.box > 0 ? size.box / CROSS_SECONDS : 0
  const style = {
    '--ticker-shift': `-${size.item}px`,
    '--ticker-duration': speed > 0 ? `${size.item / speed}s` : '0s'
  } as CSSProperties

  return (
    <span className={`ticker${fits ? ' ticker--still' : ''}${className ? ` ${className}` : ''}`} ref={box} data-testid={testId}>
      <span className={`ticker__track${size.item > 0 && !fits ? ' ticker__track--running' : ''}`} style={style}>
        {Array.from({ length: copies }, (_, i) => (
          <span key={i} className="ticker__item" ref={i === 0 ? item : undefined} aria-hidden={i > 0 ? true : undefined}>
            {text}
          </span>
        ))}
      </span>
    </span>
  )
}
