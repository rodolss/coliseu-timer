import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

type Phase = 'entering' | 'present' | 'leaving'

interface Item<T> {
  key: string
  value: T
}

interface Props<T> {
  items: Item<T>[]
  render: (value: T) => ReactNode
  /** Class of the container; rows get `<className>__row`, slots `<className>__slot`. */
  className: string
  /** How long a slot takes to grow in or shrink away (ms). */
  duration?: number
}

interface Entry<T> {
  key: string
  phase: Phase
  /** Kept so a slot that is leaving can still be drawn while it shrinks away. */
  last: T
}

/** A frame or two: the new slot is first laid out at zero size, then grows. */
const ENTER_DELAY = 30

/**
 * Lays out slots (up to three in a row, four as two rows of two) and animates changes the way
 * they would happen in real life: a new slot grows from nothing while the others make room, and a
 * slot taken off shrinks away while the others grow into the space. The real layout changes on
 * every frame (flex-grow), so the content never stretches or snaps.
 */
export function GrowingSlots<T>({ items, render, className, duration = 700 }: Props<T>) {
  const [entries, setEntries] = useState<Entry<T>[]>(() => items.map((i) => ({ key: i.key, phase: 'present', last: i.value })))
  const keys = items.map((i) => i.key).join('|')

  useEffect(() => {
    setEntries((previous) => {
      const wanted = new Map(items.map((i, index) => [i.key, { index, value: i.value }]))
      const next: Entry<T>[] = items.map((i) => {
        const before = previous.find((e) => e.key === i.key)
        return { key: i.key, phase: before && before.phase !== 'entering' ? 'present' : (before?.phase ?? 'entering'), last: i.value }
      })
      // Slots taken off stay where they were, shrinking away.
      previous.forEach((e, index) => {
        if (wanted.has(e.key)) return
        next.splice(Math.min(index, next.length), 0, { ...e, phase: 'leaving' })
      })
      return next
    })
    const grow = setTimeout(() => setEntries((list) => list.map((e) => (e.phase === 'entering' ? { ...e, phase: 'present' } : e))), ENTER_DELAY)
    const drop = setTimeout(() => setEntries((list) => list.filter((e) => e.phase !== 'leaving')), duration)
    return () => {
      clearTimeout(grow)
      clearTimeout(drop)
    }
    // `keys` stands for `items`: only adding or taking off slots matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, duration])

  const current = new Map(items.map((i) => [i.key, i.value]))
  const staying = entries.filter((e) => e.phase !== 'leaving').length
  const half = Math.ceil(entries.length / 2)
  const rows = staying >= 4 ? [entries.slice(0, half), entries.slice(half)] : [entries]

  return (
    <div className={className} data-count={staying} style={{ '--slot-ms': `${duration}ms` } as CSSProperties}>
      {rows.map((row, r) => (
        <div key={r} className={`${className}__row`}>
          {row.map((e) => (
            <div key={e.key} className={`${className}__slot growing-slot`} data-slot={e.key} data-phase={e.phase}>
              {render(current.get(e.key) ?? e.last)}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
