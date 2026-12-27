import type { GameLogoId } from './game-logos'

/** One kind of booster the store gives, with what it costs. */
export interface PackKind {
  name: string
  /** In reais; 0 while not told. */
  price: number
}

/** Boosters bought with what came in: the kinds, and what to do when it does not come out even. */
export interface PackConfig {
  kinds: PackKind[]
  round: 'up' | 'down'
}

export const MAX_PACK_KINDS = 8

/** How many places are paid: one in three players, or the store's old table (only tournaments already under way when it changed). */
export type PlacesRule = 'third' | 'table'
const PLACES_RULES: readonly PlacesRule[] = ['third', 'table']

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
  /** Boosters counted by value: entry, pass-on and fixed pot are then in reais. Without it, boosters are per player. */
  packs?: PackConfig
  /** Without it, the old table: how prizes were worked out before this could be chosen. */
  places?: PlacesRule
}

/** Whether what comes in is told in reais (money, or boosters bought with it). */
export const inReais = (prize: PrizeConfig): boolean => prize.unit === 'money' || prize.packs !== undefined

export const NO_PRIZE: PrizeConfig = { unit: 'money', entry: 0, passOn: 0, storePercent: 0, fixedPot: null, places: 'third' }

/** The old table: share of the pot (%) by place, for each number of paid places. */
export const PRIZE_SPLITS: Readonly<Record<number, readonly number[]>> = {
  1: [100],
  2: [60, 40],
  3: [50, 30, 20],
  4: [40, 25, 20, 15],
  6: [33, 22, 15, 12, 9, 9],
  8: [25, 18, 14, 11, 9, 8, 8, 7]
}
const TABLE_SIZES = [8, 6, 4, 3, 2, 1]
/** The tops a tournament pays: 3, 4, and from there always doubling. 1 and 2 are for pots too small. */
const TOP_SIZES = [512, 256, 128, 64, 32, 16, 8, 4, 3, 2, 1]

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

/**
 * Places paid. One in three players, brought down to a top 3, 4, 8, 16, 32...; or the old
 * table: 3 up to 11 players, then about a third of the field in even steps (4, 6, 8), at most 8.
 */
export function paidPlaces(players: number, rule: PlacesRule = 'table'): number {
  if (rule !== 'table') {
    return Math.max(3, TOP_SIZES.find((size) => size <= players / 3) ?? 3)
  }
  if (players <= 11) return 3
  const places = Math.floor(Math.min(8, (players * 7) / 20))
  return places % 2 === 0 ? places : places - 1
}

/**
 * The shares to try, from the most places this many players pay down to one. By the table, its
 * percentages; else each place gets `least` (the entry back, or a booster) and the rest goes by place:
 * the 2nd half of the 1st's, the 3rd a third... At least a third of the pot must be left for that.
 */
function sharesToTry(players: number, prize: PrizeConfig, pot: number, least: number): (readonly number[])[] {
  const rule = prize.places ?? 'table'
  const most = Math.min(paidPlaces(players, rule), players)
  if (rule === 'table') return TABLE_SIZES.filter((size) => size <= most).map((size) => PRIZE_SPLITS[size]!)
  return TOP_SIZES.filter((size) => size <= most && (size === 1 || size * least <= (pot * 2) / 3 + EPSILON)).map((size) => {
    if (size === 1) return [100]
    const weights = Array.from({ length: size }, (_, i) => 1 / (i + 1))
    const sum = weights.reduce((a, b) => a + b, 0)
    return weights.map((w) => ((least + ((pot - size * least) * w) / sum) / pot) * 100)
  })
}

/** One line of the guide: a top and the players it takes. */
export interface PlacesGuide {
  places: number
  from: number
  to: number
}

/** How many players each top takes, up to this top. */
export function placesGuide(upTo: number): PlacesGuide[] {
  const tops = TOP_SIZES.filter((size) => size >= 3 && size <= upTo).reverse()
  return tops.map((places, i) => ({ places, from: i === 0 ? 1 : places * 3, to: (places === 3 ? 4 : places * 2) * 3 - 1 }))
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
  /** Boosters by value: what each place gets of each kind (in the order of the settings). */
  packs?: PackSplit
}

export interface PackSplit {
  /** How many of each kind are given out (in the order of the settings). */
  counts: number[]
  /** Reais there were for them, and what they cost. */
  budget: number
  cost: number
  places: number[][]
  /** What each place's boosters are worth. */
  worth: number[]
}

// Products like 12 × 20 × 0.8 come out a hair under the whole number.
const EPSILON = 1e-6

/**
 * The prizes for this many players: the pot is split by the table for the places paid, in whole units
 * that add up to the pot (each place gets its share rounded down, and the units left over go to the
 * places with the biggest remainders, the higher place first). When the pot does not give the last
 * place the entry (or one booster), fewer places are paid. Null when there are no players or no pot.
 */
export function prizeSplit(players: number | null, prize: PrizeConfig): PrizeSplit | null {
  if (players === null || players < 1) return null
  const exact = prize.fixedPot ?? players * Math.max(0, prize.entry - prize.passOn) * (1 - prize.storePercent / 100)
  if (prize.packs) return packSplit(players, prize, exact)
  const pot = Math.floor(exact + EPSILON)
  if (pot < 1) return null
  const least = prize.unit === 'money' ? Math.max(1, prize.entry) : 1
  const byTable = (prize.places ?? 'table') === 'table'
  let prizes: number[] = [pot]
  for (const shares of sharesToTry(players, prize, pot, least)) {
    prizes = shareOut(pot, shares)
    // The new rule already tried only what the pot pays.
    if (!byTable || prizes[prizes.length - 1]! >= least) break
  }
  const collected = players * prize.entry
  const passedOn = players * prize.passOn
  return { pot, prizes, collected, passedOn, store: collected - passedOn - pot }
}

/**
 * Boosters by value: the reais are split evenly between the kinds, so the cheaper ones come in greater
 * number, and the boosters are shared so that each place's are worth about its share.
 */
function packSplit(players: number, prize: PrizeConfig, budget: number): PrizeSplit | null {
  const { kinds, round } = prize.packs!
  const prices = kinds.map((k) => k.price)
  const set = prices.reduce((a, b) => a + b, 0)
  if (set <= 0 || budget <= 0) return null
  const counts = packCounts(budget, prices, round)
  const given = worthOf(counts, prices)
  if (given <= 0) return null
  let places: number[][] = []
  for (const shares of sharesToTry(players, prize, given, prize.entry)) {
    places = sharePacks(counts, prices, shares)
    if (places.every((p) => count(p) > 0)) break
  }
  const cost = cents(given)
  const collected = players * prize.entry
  const passedOn = players * prize.passOn
  return {
    pot: places.reduce((sum, p) => sum + count(p), 0),
    prizes: places.map(count),
    collected,
    passedOn,
    store: cents(collected - passedOn - cost),
    packs: { counts, budget: cents(budget), cost, places, worth: places.map((p) => cents(worthOf(p, prices))) }
  }
}

/**
 * How many of each kind: the same money for each, and never more of a dearer one. What is left (less than
 * one booster of each) tries every group of the dearer kinds, one more of each, and the cheapest kind
 * for the rest. Down, the group that leaves the least; up, the one the store completes with the least,
 * always less than the cheapest booster.
 */
function packCounts(budget: number, prices: number[], round: PackConfig['round']): number[] {
  const cheapestFirst = prices.map((_, k) => k).filter((k) => prices[k]! > 0).sort((a, b) => prices[a]! - prices[b]!)
  const [cheapest, ...dearer] = cheapestFirst
  if (cheapest === undefined) return prices.map(() => 0)
  const base = prices.map((price) => (price > 0 ? Math.floor(budget / cheapestFirst.length / price + EPSILON) : 0))
  const whole = round === 'up' ? (n: number) => Math.ceil(n - EPSILON) : (n: number) => Math.floor(n + EPSILON)
  let best = base
  let least = Infinity
  for (let group = 0; group < 1 << dearer.length; group++) {
    const counts = [...base]
    dearer.forEach((k, i) => (counts[k]! += (group >> i) & 1))
    const left = budget - worthOf(counts, prices)
    if (round === 'down' && left < -EPSILON) continue
    counts[cheapest]! += Math.max(0, whole(left / prices[cheapest]!))
    if (cheapestFirst.some((k, i) => i > 0 && counts[k]! > counts[cheapestFirst[i - 1]!]!)) continue
    const off = Math.abs(budget - worthOf(counts, prices))
    if (off < least - EPSILON) [best, least] = [counts, off]
  }
  return best
}

const count = (place: number[]): number => place.reduce((a, b) => a + b, 0)
const worthOf = (place: number[], prices: number[]): number => place.reduce((sum, n, k) => sum + n * prices[k]!, 0)
const cents = (n: number): number => Math.round(n * 100) / 100

/**
 * Shares the boosters so that each place's are worth about its share of the money. The 1st gets one of
 * the cheapest and then the dearest up to its share; the others share the rest. With too few
 * boosters for that, everyone shares alike.
 */
function sharePacks(stock: number[], prices: number[], percents: readonly number[]): number[][] {
  const given = worthOf(stock, prices)
  const targets = percents.map((p) => (given * p) / 100)
  const dearest = prices.map((_, k) => k).filter((k) => stock[k]! > 0).sort((a, b) => prices[b]! - prices[a]!)
  // The 1st leaves at least one for each of the others.
  const most = count(stock) - (targets.length - 1)
  if (dearest.length > 1 && targets.length > 1 && most > 1) {
    const first = prices.map(() => 0)
    first[dearest[dearest.length - 1]!] = 1
    for (const k of dearest) {
      // One more as long as it brings the 1st closer to its share.
      while (count(first) < most && first[k]! < stock[k]! && worthOf(first, prices) + prices[k]! / 2 <= targets[0]! + EPSILON) first[k]! += 1
    }
    // Someone level with the 1st, or above: it gets the smallest one left that puts it ahead.
    let level: number[][] | null = null
    while (count(first) <= most) {
      const others = dealPacks(stock.map((n, k) => n - first[k]!), prices, dearest, targets.slice(1))
      const lead = worthOf(first, prices) - worthOf(others[0]!, prices)
      if (lead > EPSILON) return [first, ...others]
      if (lead > -EPSILON) level ??= [[...first], ...others]
      const left = dearest.filter((k) => first[k]! < stock[k]!)
      const next = left.findLast((k) => lead + prices[k]! > EPSILON) ?? left[0]
      if (next === undefined) break
      first[next]! += 1
    }
    if (level) return level
  }
  return dealPacks(stock, prices, dearest, targets)
}

/** One booster at a time, dearest first, to the place furthest from its share; the last ones to who has none. */
function dealPacks(stock: number[], prices: number[], dearest: number[], targets: number[]): number[][] {
  const places = targets.map(() => prices.map(() => 0))
  const missing = [...targets]
  let left = count(stock)
  for (const k of dearest) {
    for (let n = 0; n < stock[k]!; n++) {
      const empty = places.flatMap((p, i) => (count(p) === 0 ? [i] : []))
      const able = empty.length >= left ? empty : places.map((_, i) => i)
      const to = able.reduce((best, i) => (missing[i]! > missing[best]! + EPSILON ? i : best))
      left -= 1
      places[to]![k]! += 1
      missing[to]! -= prices[k]!
    }
  }
  return places.sort((a, b) => worthOf(b, prices) - worthOf(a, prices))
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
  const unit = r.unit === 'boosters' ? 'boosters' : 'money'
  const packs = unit === 'boosters' ? sanitizePacks(r.packs) : null
  return {
    unit,
    entry: amount(r.entry),
    passOn: amount(r.passOn),
    storePercent: Math.min(100, amount(r.storePercent)),
    fixedPot: fixed >= 1 ? fixed : null,
    ...(packs ? { packs } : {}),
    ...(PLACES_RULES.includes(r.places as PlacesRule) ? { places: r.places as PlacesRule } : {})
  }
}

function sanitizePacks(raw: unknown): PackConfig | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const kinds = (Array.isArray(r.kinds) ? r.kinds : [])
    .filter((k): k is Record<string, unknown> => typeof k === 'object' && k !== null)
    .slice(0, MAX_PACK_KINDS)
    .map((k) => ({ name: typeof k.name === 'string' ? k.name.trim().slice(0, 40) : '', price: cents(amount(k.price)) }))
  return { kinds, round: r.round === 'up' ? 'up' : 'down' }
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

/** The pot and what each place gets, in words: "R$ 70", "3 boosters", "2× Play · 1× Set". */
export function prizeLabels(split: PrizeSplit, prize: PrizeConfig): { pot: string; places: string[] } {
  const kinds = prize.packs?.kinds ?? []
  const named = kinds.some((k) => k.name.trim() !== '')
  const place = (n: number, i: number): string => {
    const packs = split.packs?.places[i]
    if (!packs || !named) return prizeAmount(n, prize.unit)
    return packs.flatMap((q, k) => (q > 0 ? [`${q}× ${kinds[k]!.name.trim() || 'Booster'}`] : [])).join(' · ')
  }
  return { pot: prizeAmount(split.pot, prize.unit), places: split.prizes.map(place) }
}

/** The prizes as text to paste in a group chat. */
export function prizeText(title: string, players: number, prize: PrizeConfig, split: PrizeSplit): string {
  const { pot, places } = prizeLabels(split, prize)
  return [
    `Premiação · ${title}`,
    `${players} ${players === 1 ? 'jogador' : 'jogadores'} · pote ${pot}`,
    ...places.map((p, i) => `${i + 1}º lugar: ${p}`)
  ].join('\n')
}
