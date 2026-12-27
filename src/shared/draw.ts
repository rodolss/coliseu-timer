import type { Championship, Roster } from './model'

/** A name drawn among a tournament's players, shown on its TVs in front of everything until it is told. */
export interface Draw {
  /** The player's id. */
  winner: string
  /** When it was drawn (epoch ms): the show starts here. */
  at: number
  /** How long until the winner is told: some seconds, or a whole break. */
  lengthMs: number
  /** Everyone else, in the order they leave the arena. */
  out: string[]
  /** Until when the TVs show it, the winner included. */
  until: number
}

export const MIN_DRAW_MS = 20_000
export const MAX_DRAW_MS = 60 * 60_000
export const DEFAULT_DRAW_MS = 60_000
/** The players walk in and the camera flies over the Coliseum, before the fight. */
export const INTRO_MS = 8_000
/** From the last one out until the winner is told. */
export const FINALE_MS = 3_000
/** Ending it early still takes a last look at the arena. */
const FINISH_MS = 6_000

/** The winner stays longer after a break, when people are still coming back. */
const winnerMs = (lengthMs: number) => (lengthMs >= 120_000 ? 60_000 : 20_000)

export const validDrawMs = (raw: unknown): number | null => (typeof raw === 'number' && Number.isFinite(raw) ? Math.min(MAX_DRAW_MS, Math.max(MIN_DRAW_MS, Math.round(raw))) : null)

type Drawing = Pick<Championship, 'draw' | 'drawn'>

/** Who can still be drawn: everyone on the list who has not been yet. */
export const drawPool = (c: Drawing, roster: Roster | undefined): string[] => (roster?.entries ?? []).map((e) => e.playerId).filter((id) => !c.drawn?.includes(id))

/** The draw the TVs show now, or null. */
export const drawOnTv = (c: Drawing, now: number): Draw | null => (c.draw && now < c.draw.until ? c.draw : null)

/** The winner is still in the arena: nobody is told yet. */
export const isFighting = (draw: Draw, now: number): boolean => now < draw.at + draw.lengthMs

/** One of the list, each with the same chance. `random` gives a whole number from 0 to 2^32 - 1. */
export function pickOne<T>(list: T[], random: () => number): T | null {
  if (list.length === 0) return null
  // Numbers past the last whole multiple would favour the first ones: drawn again.
  const limit = Math.floor(2 ** 32 / list.length) * list.length
  let n = random()
  while (n >= limit) n = random()
  return list[n % list.length]!
}

/** A number from 0 to 1, always the same for the same seeds: every TV shows the same fight. */
export function noise(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32
}

export function newDraw(pool: string[], winner: string, lengthMs: number, now: number): Draw {
  const length = validDrawMs(lengthMs) ?? DEFAULT_DRAW_MS
  const out = pool
    .filter((id) => id !== winner)
    .map((id, i) => ({ id, at: noise(now, i) }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.id)
  return { winner, at: now, lengthMs: length, out, until: now + length + winnerMs(length) }
}

/** The same draw, told in a few seconds: the break is over sooner. */
export function finishDraw(draw: Draw, now: number): Draw {
  const lengthMs = Math.max(now - draw.at, INTRO_MS) + FINISH_MS
  return lengthMs >= draw.lengthMs ? draw : { ...draw, lengthMs, until: draw.at + lengthMs + winnerMs(draw.lengthMs) }
}

/** Time between one leaving the arena and the next. */
const gapOf = (d: Draw) => (d.lengthMs - INTRO_MS - FINALE_MS) / Math.max(1, d.out.length)

/** When the nth to leave does (epoch ms). */
export const outAt = (d: Draw, n: number): number => d.at + INTRO_MS + (n + 1) * gapOf(d)

/** What a duel takes, about: a long wait between two leaving is filled with duels nobody loses. */
const DUEL_MS = 6_000
/** Faster than this, there is no time to watch each duel: everyone fights at once. */
const SHORTEST_DUEL_MS = 1_400

export interface Fight {
  /** Counts up through the fight: everyone takes a new place at each one. */
  beat: number
  /** How many have left. */
  gone: number
  /** The two in the middle, or null when all fight at once. */
  duel: [string, string] | null
}

/** Where the fight is at a moment. */
export function fightAt(d: Draw, now: number): Fight {
  const since = now - d.at - INTRO_MS
  const gap = gapOf(d)
  // A hair of tolerance: the nth leaves exactly at its time.
  const gone = Math.min(d.out.length, Math.max(0, Math.floor(since / gap + 1e-9)))
  if (gone === d.out.length) return { beat: -1, gone, duel: null }
  if (gap < SHORTEST_DUEL_MS) return { beat: Math.max(0, Math.floor(since / 2000)), gone, duel: null }
  const each = Math.max(1, Math.round(gap / DUEL_MS))
  const part = Math.min(each - 1, Math.max(0, Math.floor(((since - gone * gap) / gap) * each)))
  const beat = gone * each + part
  const inside = [...d.out.slice(gone), d.winner]
  // The last duel before someone leaves is that one's; the others are between any two.
  const first = part === each - 1 ? 0 : Math.floor(noise(d.at + beat, 1) * inside.length)
  const others = inside.filter((_, i) => i !== first)
  return { beat, gone, duel: [inside[first]!, others[Math.floor(noise(d.at + beat, 2) * others.length)]!] }
}
