import type { ComponentProps } from 'react'
import { DrawArena } from './DrawArena'
import { DrawSpectacle } from './DrawSpectacle'

/** A draw among the players, as it was chosen: gladiators, ships or chariots. */
export function DrawShow(props: ComponentProps<typeof DrawArena>) {
  return props.draw.kind === undefined || props.draw.kind === 'battle' ? <DrawArena {...props} /> : <DrawSpectacle {...props} />
}
