import type { CSSProperties } from 'react'
import { readableOn } from '@shared/palette'

/** A tournament's color for the elements inside, and the text that reads on it (on its buttons). */
export function colorVars(color: string): CSSProperties {
  return { '--c': color, '--on-c': readableOn(color) } as CSSProperties
}
