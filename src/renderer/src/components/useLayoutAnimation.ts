import { useLayoutEffect, useRef, type RefObject } from 'react'

const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'

interface Options {
  /** How long boxes take to glide/resize to their new place (ms). */
  duration?: number
}

/**
 * Animates the direct children marked `data-flip="<id>"` of `container` whenever `key` changes
 * (a championship added to or taken off a TV): a new box fades and grows in, the boxes already
 * there glide and resize from where they were (FLIP), so the arrangement never jumps.
 */
export function useLayoutAnimation(container: RefObject<HTMLElement | null>, key: string, { duration = 650 }: Options = {}): void {
  const previous = useRef<Map<string, DOMRect> | null>(null)

  useLayoutEffect(() => {
    const root = container.current
    if (!root) {
      previous.current = null
      return
    }
    const boxes = Array.from(root.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !!el.dataset.flip)
    const now = new Map(boxes.map((el) => [el.dataset.flip!, el.getBoundingClientRect()]))
    const before = previous.current
    previous.current = now
    // The first arrangement just appears (the container fades in with CSS).
    if (!before) return

    for (const el of boxes) {
      if (typeof el.animate !== 'function') continue
      const id = el.dataset.flip!
      const to = now.get(id)!
      const from = before.get(id)
      if (!from) {
        el.animate([{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }], {
          duration,
          easing: EASE
        })
        continue
      }
      const dx = from.left - to.left
      const dy = from.top - to.top
      const sx = to.width ? from.width / to.width : 1
      const sy = to.height ? from.height / to.height : 1
      if (dx === 0 && dy === 0 && sx === 1 && sy === 1) continue
      el.animate(
        [
          { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          { transformOrigin: 'top left', transform: 'none' }
        ],
        { duration, easing: EASE }
      )
    }
    // Only when the arrangement changes, not on every clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
