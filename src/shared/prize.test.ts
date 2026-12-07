import { describe, expect, test } from 'vitest'
import { defaultPrize, NO_PRIZE, paidPlaces, prizeAmount, prizeSplit, prizeText, sanitizePrize, type PrizeConfig } from './prize'

const money = (entry: number, extra: Partial<PrizeConfig> = {}): PrizeConfig => ({ ...NO_PRIZE, entry, ...extra })

describe('how many places are paid (as in the store spreadsheet)', () => {
  test('3 up to 11 players, then about a third of the field in even steps, at most 8', () => {
    const table: [number, number][] = [[4, 3], [11, 3], [12, 4], [17, 4], [18, 6], [22, 6], [23, 8], [64, 8]]
    for (const [players, places] of table) expect([players, paidPlaces(players)]).toEqual([players, places])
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
    expect(prizeSplit(14, { ...NO_PRIZE, unit: 'boosters', entry: 0.5 })).toMatchObject({ pot: 7, prizes: [3, 2, 1, 1] })
    expect(prizeSplit(4, { ...NO_PRIZE, unit: 'boosters', entry: 0.5 })!.prizes).toEqual([1, 1])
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
  expect(sanitizePrize(null)).toBeNull()
  expect(sanitizePrize('20')).toBeNull()
})

test('each game starts with the store spreadsheet values; other games start with none', () => {
  expect(defaultPrize('riftbound')).toEqual({ unit: 'money', entry: 35, passOn: 7, storePercent: 20, fixedPot: null })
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
  expect(prizeText('MAGIC · Standard', 7, 'money', prizeSplit(7, money(20))!)).toBe(
    ['Premiação · MAGIC · Standard', '7 jogadores · pote R$ 140', '1º lugar: R$ 70', '2º lugar: R$ 42', '3º lugar: R$ 28'].join('\n')
  )
})

test('amounts of the store breakdown may have cents or be negative (a fixed pot above the entries)', () => {
  expect(prizeAmount(30.3, 'money')).toBe('R$ 30,30')
  expect(prizeAmount(1234.5, 'money')).toBe('R$ 1.234,50')
  expect(prizeAmount(-50, 'money')).toBe('−R$ 50')
  expect(prizeAmount(0.1 + 0.2, 'money')).toBe('R$ 0,30')
})
