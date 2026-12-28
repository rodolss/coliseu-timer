import { useEffect, useState } from 'react'

/**
 * A weak computer shows the draw lighter by itself: no moving scenery, no light beams, half the
 * pictures each second. Slower than this for two stretches in a row, and it changes; it stays so
 * until the program is opened again, so that the next draw starts light.
 */
const ENOUGH = 42
const STRETCH_MS = 1_500
/** Longer without a picture: the window was covered or asleep, which says nothing of the computer. */
const ASLEEP_MS = 1_200

let slow = false
export const forgetPace = (): void => void (slow = false)

/** Counts the pictures: `tick` says true once it is certain that the computer cannot keep up. */
export class Pace {
  private from = -1
  private last = 0
  private pictures = 0
  private bad = 0

  tick(now: number): boolean {
    if (this.from < 0 || now - this.last > ASLEEP_MS) {
      this.from = this.last = now
      this.pictures = 0
      return false
    }
    this.last = now
    this.pictures++
    if (now - this.from < STRETCH_MS) return false
    const each = (this.pictures * 1000) / (now - this.from)
    this.bad = each < ENOUGH ? this.bad + 1 : 0
    this.from = now
    this.pictures = 0
    return this.bad >= 2
  }
}

/** Whether to show it light: chosen in the settings (Modo leve), or found out while it plays. */
export function useLight(): boolean {
  const [found, setFound] = useState(slow)
  useEffect(() => {
    if (found || typeof document.body.animate !== 'function') return
    const pace = new Pace()
    let frame = requestAnimationFrame(function count(now) {
      if (pace.tick(now)) {
        slow = true
        setFound(true)
      } else frame = requestAnimationFrame(count)
    })
    return () => cancelAnimationFrame(frame)
  }, [found])
  return found || document.documentElement.classList.contains('lite')
}

/** For what draws on a canvas: the same, asked of the page. */
export const isLight = (el: Element): boolean => el.closest('.lite, .arena--light') !== null
