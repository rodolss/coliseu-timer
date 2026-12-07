import type { GameLogoId } from './game-logos'

/** How a tournament's prizes are worked out (kept on each game's model, adjustable per tournament). */
export interface PrizeConfig {
  /** Prizes in reais or in booster packs (whole packs). */
  unit: 'money' | 'boosters'
  /** Entry per player: reais, or boosters per player for a booster prize. 0 = no prize worked out. */
  entry: number
  /** Passed on per player (e.g. to the publisher), in the same unit. */
  passOn: number
  /** The store's share of what is left, 0–100. */
  storePercent: number
  /** A pot announced in advance: replaces the one worked out. */
  fixedPot: number | null
}

export const NO_PRIZE: PrizeConfig = { unit: 'money', entry: 0, passOn: 0, storePercent: 0, fixedPot: null }

/** Share of the pot (%) by place, for each number of paid places. */
export const PRIZE_SPLITS: Readonly<Record<number, readonly number[]>> = {
  1: [100],
  2: [60, 40],
  3: [50, 30, 20],
  4: [40, 25, 20, 15],
  6: [33, 22, 15, 12, 9, 9],
  8: [25, 18, 14, 11, 9, 8, 8, 7]
}
const SIZES = [8, 6, 4, 3, 2, 1]

/** The store's starting values, from its prize spreadsheet. */
const GAME_PRIZES: Partial<Record<GameLogoId, Partial<PrizeConfig>>> = {
  magic: { entry: 20 },
  'yu-gi-oh': { entry: 15, storePercent: 20 },
  'one-piece': { entry: 20 },
  riftbound: { entry: 35, passOn: 7, storePercent: 20 },
  pokemon: { entry: 50 }
}

export function defaultPrize(game: GameLogoId | null): PrizeConfig {
  return { ...NO_PRIZE, ...(game ? GAME_PRIZES[game] : undefined) }
}

/** Places paid: 3 up to 11 players, then about a third of the field in even steps (4, 6, 8), at most 8. */
export function paidPlaces(players: number): number {
  if (players <= 11) return 3
  const places = Math.floor(Math.min(8, (players * 7) / 20))
  return places % 2 === 0 ? places : places - 1
}

export interface PrizeSplit {
  /** What is paid out, in whole units (reais or boosters). */
  pot: number
  /** Prize by place (1st first); they add up to the pot. */
  prizes: number[]
  /** Entries taken in. */
  collected: number
  /** Passed on (to the publisher). */
  passedOn: number
  /** What the store keeps. */
  store: number
}

// Products like 12 × 20 × 0.8 come out a hair under the whole number.
const EPSILON = 1e-6

/**
 * The prizes for this many players: the pot is split by the table for the places paid, in whole units
 * that add up to the pot (each place gets its share rounded down, and the units left over go to the
 * places with the biggest remainders, the higher place first). If the last prize would be under the
 * entry (or under one booster), fewer places are paid. Null when there are no players or no pot.
 */
export function prizeSplit(players: number | null, prize: PrizeConfig): PrizeSplit | null {
  if (players === null || players < 1) return null
  const exact = prize.fixedPot ?? players * Math.max(0, prize.entry - prize.passOn) * (1 - prize.storePercent / 100)
  const pot = Math.floor(exact + EPSILON)
  if (pot < 1) return null
  const least = prize.unit === 'money' ? Math.max(1, prize.entry) : 1
  const most = Math.min(paidPlaces(players), players)
  let prizes: number[] = [pot]
  for (const size of SIZES) {
    if (size > most) continue
    prizes = shareOut(pot, PRIZE_SPLITS[size]!)
    if (prizes[prizes.length - 1]! >= least) break
  }
  const collected = players * prize.entry
  const passedOn = players * prize.passOn
  return { pot, prizes, collected, passedOn, store: collected - passedOn - pot }
}

function shareOut(pot: number, percents: readonly number[]): number[] {
  const exact = percents.map((p) => (pot * p) / 100)
  const prizes = exact.map((v) => Math.floor(v + EPSILON))
  let left = pot - prizes.reduce((a, b) => a + b, 0)
  const order = exact.map((v, i) => ({ i, rest: v - prizes[i]! })).sort((a, b) => b.rest - a.rest || a.i - b.i)
  for (const { i } of order) {
    if (left <= 0) break
    prizes[i]! += 1
    left -= 1
  }
  return prizes
}

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const amount = (v: unknown): number => Math.min(1_000_000, Math.max(0, finite(v)))

/** Prize settings as saved or typed, kept in range; null when it is not prize settings at all. */
export function sanitizePrize(raw: unknown): PrizeConfig | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const fixed = Math.floor(amount(r.fixedPot))
  return {
    unit: r.unit === 'boosters' ? 'boosters' : 'money',
    entry: amount(r.entry),
    passOn: amount(r.passOn),
    storePercent: Math.min(100, amount(r.storePercent)),
    fixedPot: fixed >= 1 ? fixed : null
  }
}

const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** "R$ 1.000", "R$ 30,30", "−R$ 50", "3 boosters", "1 booster". */
export function prizeAmount(value: number, unit: PrizeConfig['unit']): string {
  if (unit === 'boosters') return `${thousands(value)} ${value === 1 ? 'booster' : 'boosters'}`
  const cents = Math.round(Math.abs(value) * 100)
  const whole = thousands(Math.floor(cents / 100))
  const money = cents % 100 === 0 ? `R$ ${whole}` : `R$ ${whole},${String(cents % 100).padStart(2, '0')}`
  return value < 0 && cents > 0 ? `−${money}` : money
}

/** The prizes as text to paste in a group chat. */
export function prizeText(title: string, players: number, unit: PrizeConfig['unit'], split: PrizeSplit): string {
  return [
    `Premiação · ${title}`,
    `${players} ${players === 1 ? 'jogador' : 'jogadores'} · pote ${prizeAmount(split.pot, unit)}`,
    ...split.prizes.map((p, i) => `${i + 1}º lugar: ${prizeAmount(p, unit)}`)
  ].join('\n')
}
