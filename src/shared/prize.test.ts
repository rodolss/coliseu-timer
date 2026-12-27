import { describe, expect, test } from 'vitest'
import { defaultPrize, NO_PRIZE, paidPlaces, placesGuide, prizeAmount, prizeLabels, prizeSplit, prizeText, sanitizePrize, type PrizeConfig } from './prize'

const money = (entry: number, extra: Partial<PrizeConfig> = {}): PrizeConfig => ({ ...NO_PRIZE, places: 'table', entry, ...extra })

describe('how many places are paid', () => {
  test('one in three players, always a top 3, 4, 8, 16, 32, 64...: in between goes down', () => {
    const third: [number, number][] = [[4, 3], [11, 3], [12, 4], [23, 4], [24, 8], [47, 8], [48, 16], [95, 16], [96, 32], [192, 64]]
    for (const [players, places] of third) expect([players, paidPlaces(players, 'third')]).toEqual([players, places])
  })

  test('3 up to 11 players, then about a third of the field in even steps, at most 8 (the store spreadsheet)', () => {
    const table: [number, number][] = [[4, 3], [11, 3], [12, 4], [17, 4], [18, 6], [22, 6], [23, 8], [64, 8]]
    for (const [players, places] of table) expect([players, paidPlaces(players, 'table')]).toEqual([players, places])
  })
})

test('the guide: how many players each top takes', () => {
  const guide = placesGuide(32)
  expect(guide.map((g) => [g.places, g.from, g.to])).toEqual([[3, 1, 11], [4, 12, 23], [8, 24, 47], [16, 48, 95], [32, 96, 191]])
  for (const g of guide) {
    if (g.from > 1) expect(paidPlaces(g.from - 1, 'third')).toBeLessThan(g.places)
    expect([paidPlaces(g.from, 'third'), paidPlaces(g.to, 'third')]).toEqual([g.places, g.places])
  }
})

describe('the entry back to everyone paid, and the rest by place', () => {
  const tops = (players: number, extra: Partial<PrizeConfig> = {}) => prizeSplit(players, { ...NO_PRIZE, entry: 20, ...extra })!

  test('8 players at R$ 20 pay a top 3; 24 a top 8; 48 a top 16', () => {
    expect(tops(8).prizes).toEqual([75, 47, 38])
    expect(tops(24).prizes).toEqual([138, 79, 59, 49, 43, 40, 37, 35])
    expect(tops(48).prizes).toHaveLength(16)
  })

  test('the prizes add up to the pot, never grow down the places, and give at least the entry', () => {
    for (let players = 1; players <= 200; players++)
      for (const extra of [{}, { passOn: 4 }, { storePercent: 20 }]) {
        const { pot, prizes } = tops(players, extra)
        expect(prizes.reduce((a, b) => a + b, 0)).toBe(pot)
        expect(prizes).toEqual([...prizes].sort((a, b) => b - a))
        if (prizes.length > 1) expect(prizes.at(-1)).toBeGreaterThanOrEqual(20)
        expect([1, 2, 3, 4, 8, 16, 32, 64]).toContain(prizes.length)
      }
  })

  test('a pot too small to tell the places apart pays fewer', () => {
    expect(tops(4).prizes).toHaveLength(2)
    expect(tops(24, { fixedPot: 100 }).prizes).toHaveLength(3)
  })

  test('boosters follow the same places, at least one each', () => {
    expect(prizeSplit(24, { ...NO_PRIZE, unit: 'boosters', entry: 1 })!.prizes).toHaveLength(8)
    const byValue = prizeSplit(48, { ...NO_PRIZE, unit: 'boosters', entry: 20, packs: { kinds: [{ name: 'A', price: 15 }], round: 'down' } })!
    expect(byValue.prizes).toHaveLength(16)
    expect(Math.min(...byValue.prizes)).toBeGreaterThanOrEqual(1)
  })
})

describe('the prize split', () => {
  test('7 players at R$ 20: a R$ 140 pot paid 70/42/28', () => {
    expect(prizeSplit(7, money(20))).toMatchObject({ pot: 140, prizes: [70, 42, 28] })
  })

  test('6 paid places add up to the pot (the spreadsheet table summed 101%)', () => {
    const split = prizeSplit(18, money(20))!
    expect(split.prizes).toEqual([119, 79, 54, 43, 33, 32])
    expect(split.prizes.reduce((a, b) => a + b, 0)).toBe(360)
  })

  test('rounding never pays more than the pot (17 players at R$ 50 used to pay R$ 851)', () => {
    expect(prizeSplit(17, money(50))).toMatchObject({ pot: 850, prizes: [340, 213, 170, 127] })
  })

  test('pass-on and the store share come off the pot, and the store keeps what is left', () => {
    // Riftbound: R$ 35, R$ 7 passed on, store 20%: 7 players make R$ 156,80.
    const split = prizeSplit(7, money(35, { passOn: 7, storePercent: 20 }))!
    // 3 places would give the 3rd R$ 31, less than the entry: 2 places instead.
    expect(split).toMatchObject({ pot: 156, prizes: [94, 62], collected: 245, passedOn: 49, store: 40 })
  })

  test('a small event pays fewer places rather than less than the entry', () => {
    expect(prizeSplit(4, money(20))!.prizes).toEqual([48, 32])
    expect(prizeSplit(5, money(20))!.prizes).toEqual([50, 30, 20])
    expect(prizeSplit(2, money(20))!.prizes).toEqual([40])
    expect(prizeSplit(1, money(20))!.prizes).toEqual([20])
  })

  test('boosters are whole packs: 14 players at half a booster share 7 as 3/2/1/1', () => {
    expect(prizeSplit(14, { ...NO_PRIZE, places: 'table', unit: 'boosters', entry: 0.5 })).toMatchObject({ pot: 7, prizes: [3, 2, 1, 1] })
    expect(prizeSplit(4, { ...NO_PRIZE, places: 'table', unit: 'boosters', entry: 0.5 })!.prizes).toEqual([1, 1])
  })

  test('a fixed pot replaces the computed one', () => {
    const split = prizeSplit(26, money(60, { fixedPot: 1000 }))!
    expect(split).toMatchObject({ pot: 1000, prizes: [250, 180, 140, 110, 90, 80, 80, 70], collected: 1560, store: 560 })
  })

  test('no players told, or nothing to share: no split', () => {
    expect(prizeSplit(null, money(20))).toBeNull()
    expect(prizeSplit(12, NO_PRIZE)).toBeNull()
  })

  test('decimal arithmetic does not lose a real (12 × R$ 20 with 20% to the store is R$ 192)', () => {
    expect(prizeSplit(12, money(20, { storePercent: 20 }))!.pot).toBe(192)
    expect(prizeSplit(3, money(10.1))!.pot).toBe(30)
  })
})

test('typed values are kept in range; anything but an object is not a prize setting', () => {
  expect(sanitizePrize({ unit: 'x', entry: -5, passOn: Number.NaN, storePercent: 150, fixedPot: 0 })).toEqual({ unit: 'money', entry: 0, passOn: 0, storePercent: 100, fixedPot: null })
  expect(sanitizePrize({ unit: 'boosters', entry: 0.5, passOn: 0, storePercent: 0, fixedPot: 12.6 })).toEqual({ unit: 'boosters', entry: 0.5, passOn: 0, storePercent: 0, fixedPot: 12 })
  expect(sanitizePrize({ ...NO_PRIZE, places: 'table' })).toEqual({ ...NO_PRIZE, places: 'table' })
  expect(sanitizePrize({ ...NO_PRIZE, places: 'quarter' })).not.toHaveProperty('places')
  expect(sanitizePrize(null)).toBeNull()
  expect(sanitizePrize('20')).toBeNull()
})

test('each game starts with the store spreadsheet values; other games start with none', () => {
  expect(defaultPrize('riftbound')).toEqual({ unit: 'money', entry: 35, passOn: 7, storePercent: 20, fixedPot: null, places: 'third' })
  expect(defaultPrize('yu-gi-oh')).toMatchObject({ entry: 15, storePercent: 20 })
  expect(defaultPrize('magic')).toMatchObject({ entry: 20, storePercent: 0 })
  expect(defaultPrize('lorcana')).toEqual(NO_PRIZE)
  expect(defaultPrize(null)).toEqual(NO_PRIZE)
})

test('amounts and the text to share', () => {
  expect(prizeAmount(96, 'money')).toBe('R$ 96')
  expect(prizeAmount(1000, 'money')).toBe('R$ 1.000')
  expect(prizeAmount(3, 'boosters')).toBe('3 boosters')
  expect(prizeAmount(1, 'boosters')).toBe('1 booster')
  expect(prizeText('MAGIC · Standard', 7, money(20), prizeSplit(7, money(20))!)).toBe(
    ['Premiação · MAGIC · Standard', '7 jogadores · pote R$ 140', '1º lugar: R$ 70', '2º lugar: R$ 42', '3º lugar: R$ 28'].join('\n')
  )
})

test('amounts of the store breakdown may have cents or be negative (a fixed pot above the entries)', () => {
  expect(prizeAmount(30.3, 'money')).toBe('R$ 30,30')
  expect(prizeAmount(1234.5, 'money')).toBe('R$ 1.234,50')
  expect(prizeAmount(-50, 'money')).toBe('−R$ 50')
  expect(prizeAmount(0.1 + 0.2, 'money')).toBe('R$ 0,30')
})

describe('boosters bought with what came in', () => {
  const packs = (entry: number, prices: number[], round: 'up' | 'down' = 'down', extra: Partial<PrizeConfig> = {}): PrizeConfig => ({
    ...NO_PRIZE,
    places: 'table',
    unit: 'boosters',
    entry,
    packs: { kinds: prices.map((price, i) => ({ name: 'ABC'[i]!, price })), round },
    ...extra
  })
  const total = (split: ReturnType<typeof prizeSplit>, kind: number) => split!.packs!.places.reduce((sum, p) => sum + p[kind]!, 0)

  test('the money is split evenly between the kinds: the dearer the booster, the fewer of it', () => {
    const split = prizeSplit(16, packs(20, [20, 12]))!
    // R$ 160 for each: 8 of R$ 20 and 13 of R$ 12; the R$ 4 left do not buy another.
    expect(split).toMatchObject({ pot: 21, store: 4, packs: { counts: [8, 13], budget: 320, cost: 316 } })
    expect([total(split, 0), total(split, 1)]).toEqual([8, 13])
    // Each place gets about its share of the money: 40%, 25%, 20%, 15%.
    expect(split.packs!.worth.reduce((a, b) => a + b, 0)).toBe(316)
    split.packs!.worth.forEach((w, i) => expect(Math.abs(w - 316 * [0.4, 0.25, 0.2, 0.15][i]!)).toBeLessThanOrEqual(20))
  })

  test('when it does not come out even, it goes down or up; the store keeps or completes the difference', () => {
    expect(prizeSplit(7, packs(20, [30]))).toMatchObject({ pot: 4, store: 20, packs: { counts: [4], budget: 140, cost: 120 } })
    expect(prizeSplit(7, packs(20, [30], 'up'))).toMatchObject({ pot: 5, store: -10, packs: { counts: [5], budget: 140, cost: 150 } })
    // Even already: nothing to round.
    expect(prizeSplit(6, packs(20, [30], 'up'))!.packs!.counts).toEqual([4])
  })

  test('the pass-on and the store share come off before the boosters; a fixed pot is in reais', () => {
    expect(prizeSplit(10, packs(35, [28], 'down', { passOn: 7, storePercent: 20 }))!.packs).toMatchObject({ budget: 224, counts: [8] })
    expect(prizeSplit(10, packs(20, [25], 'down', { fixedPot: 500 }))!.packs).toMatchObject({ budget: 500, counts: [20] })
  })

  test('rounding up with several kinds completes a single booster, as cheaply as it can for the store', () => {
    // R$ 330: 8 and 13 leave R$ 14. One more of R$ 20 takes R$ 6 from the store; two of R$ 12, R$ 10.
    const up = prizeSplit(33, packs(10, [20, 12], 'up'))!
    expect(up).toMatchObject({ pot: 22, store: -6, packs: { counts: [9, 13], budget: 330, cost: 336 } })
    expect([total(up, 0), total(up, 1)]).toEqual([9, 13])
    // Down, what is left buys what it can: one more of R$ 12.
    expect(prizeSplit(33, packs(10, [20, 12]))).toMatchObject({ store: 2, packs: { counts: [8, 14], cost: 328 } })
    // It comes out even: nothing to complete.
    expect(prizeSplit(24, packs(10, [20, 12], 'up'))).toMatchObject({ store: 0, packs: { counts: [6, 10] } })
  })

  test('the dearer kinds never come in greater number, and the reais are matched within the cheapest booster', () => {
    for (const players of [3, 7, 11, 26, 41, 95, 130])
      for (const prices of [[35, 30], [12, 20], [35, 18, 90], [9.9, 25], [100, 10], [30, 30]])
        for (const round of ['up', 'down'] as const) {
          const split = prizeSplit(players, packs(20, prices, round))
          if (!split) continue
          const { counts } = split.packs!
          prices.forEach((p, k) => prices.forEach((q, j) => p > q && expect(counts[k]).toBeLessThanOrEqual(counts[j]!)))
          expect(Math.abs(split.store)).toBeLessThan(Math.min(...prices))
          expect(round === 'up' ? split.store : -split.store).toBeLessThanOrEqual(0)
        }
  })

  test('the 1st gets at least one of the cheapest and is completed with the dearest, near its share of the money', () => {
    // The dearest comes first in the settings, or last: the same prizes.
    for (const prices of [[35, 30], [30, 35]]) {
      const split = prizeSplit(95, { ...packs(20, prices, 'up', { passOn: 7, storePercent: 10 }), places: 'third' })!
      const [first] = split.packs!.places
      const cheapest = prices.indexOf(30)
      expect(first![cheapest]).toBe(1)
      expect(first![1 - cheapest]).toBeGreaterThan(1)
    }
    for (const players of [9, 14, 24, 48, 95, 130])
      for (const prices of [[35, 30], [20, 12], [35, 18, 90], [9.9, 25], [100, 10]]) {
        const split = prizeSplit(players, { ...packs(20, prices, 'down', { passOn: 7, storePercent: 10 }), places: 'third' })
        // A 1st with a single booster gets the dearest.
        // (48 players with R$ 100 and R$ 10 leave just one booster for each of the others.)
        if (split && split.prizes.length > 1 && split.prizes[0]! > 1) expect(split.packs!.places[0]![prices.indexOf(Math.min(...prices))]).toBeGreaterThanOrEqual(1)
      }
  })

  test('the 1st is ahead of the 2nd, with the smallest booster that does it', () => {
    // 2 of R$ 35 and 4 of R$ 30 for a top 4: one of each would tie with the 2nd.
    const split = prizeSplit(14, { ...packs(20, [35, 30], 'up', { passOn: 7, storePercent: 10 }), places: 'third' })!
    expect(split.packs).toMatchObject({ counts: [2, 4], worth: [95, 35, 30, 30] })
  })

  test('no place gets more than a higher one, and every paid place gets at least one', () => {
    for (const players of [2, 5, 8, 12, 18, 23, 40])
      for (const prices of [[20], [20, 12], [35, 18, 90], [9.9, 25]])
        for (const round of ['up', 'down'] as const) {
          const split = prizeSplit(players, packs(20, prices, round))
          if (!split) continue
          const { worth, places, counts } = split.packs!
          expect(worth).toEqual([...worth].sort((a, b) => b - a))
          expect(Math.min(...split.prizes)).toBeGreaterThanOrEqual(1)
          prices.forEach((_, k) => expect(places.reduce((sum, p) => sum + p[k]!, 0)).toBe(counts[k]))
        }
  })

  test('without a price, or with less than one of each, there is nothing to share', () => {
    expect(prizeSplit(16, packs(20, [0]))).toBeNull()
    expect(prizeSplit(16, packs(20, []))).toBeNull()
    expect(prizeSplit(1, packs(20, [30]))).toBeNull()
    expect(prizeSplit(1, packs(20, [30], 'up'))!.prizes).toEqual([1])
    // A kind still without a price waits; the others count: 16 packs as 7/4/3/2.
    expect(prizeSplit(16, packs(20, [20, 0]))!.packs!.places).toEqual([[7, 0], [4, 0], [3, 0], [2, 0]])
  })

  test('each place says how many of each kind', () => {
    const prize = packs(20, [20, 12])
    const labels = prizeLabels(prizeSplit(2, prize)!, prize)
    expect(labels).toEqual({ pot: '2 boosters', places: ['1× A', '1× B'] })
    const plain = { ...prize, packs: { kinds: [{ name: '', price: 20 }], round: 'down' as const } }
    expect(prizeLabels(prizeSplit(3, plain)!, plain).places).toEqual(['1 booster', '1 booster', '1 booster'])
    expect(prizeLabels(prizeSplit(7, money(20))!, money(20))).toEqual({ pot: 'R$ 140', places: ['R$ 70', 'R$ 42', 'R$ 28'] })
  })

  test('kept in range when saved, and only for boosters', () => {
    const raw = { ...NO_PRIZE, unit: 'boosters', entry: 20, packs: { kinds: [{ name: ' Play ', price: 20.5 }, { name: 3, price: -1 }, 'x'], round: 'sideways' } }
    expect(sanitizePrize(raw)!.packs).toEqual({ kinds: [{ name: 'Play', price: 20.5 }, { name: '', price: 0 }], round: 'down' })
    expect(sanitizePrize({ ...raw, unit: 'money' })).not.toHaveProperty('packs')
    expect(sanitizePrize({ ...raw, packs: undefined })).not.toHaveProperty('packs')
  })
})
