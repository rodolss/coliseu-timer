import type { Championship, Roster } from './model'

/** A name drawn among a tournament's players, shown on its TVs in front of everything for a while. */
export interface Draw {
  /** The player's id. */
  winner: string
  /** When it was drawn (epoch ms): the arena starts here. */
  at: number
  /** Until when the TVs show it. */
  until: number
}

/** The arena, before the winner is told. */
export const ARENA_MS = 11_000
/** How long the TVs show a draw: the arena, then the winner. */
export const DRAW_ON_TV_MS = 35_000

type Drawing = Pick<Championship, 'draw' | 'drawn'>

/** Who can still be drawn: everyone on the list who has not been yet. */
export const drawPool = (c: Drawing, roster: Roster | undefined): string[] => (roster?.entries ?? []).map((e) => e.playerId).filter((id) => !c.drawn?.includes(id))

/** The draw the TVs show now, or null. */
export const drawOnTv = (c: Drawing, now: number): Draw | null => (c.draw && now < c.draw.until ? c.draw : null)

/** The winner is still in the arena: nobody is told yet. */
export const isFighting = (draw: Draw, now: number): boolean => now < draw.at + ARENA_MS

/** One of the list, each with the same chance. `random` gives a whole number from 0 to 2^32 - 1. */
export function pickOne<T>(list: T[], random: () => number): T | null {
  if (list.length === 0) return null
  // Numbers past the last whole multiple would favour the first ones: drawn again.
  const limit = Math.floor(2 ** 32 / list.length) * list.length
  let n = random()
  while (n >= limit) n = random()
  return list[n % list.length]!
}
