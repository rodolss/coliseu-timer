import { describe, expect, test } from 'vitest'
import {
  busyTables,
  freeRuns,
  overlaps,
  storeLayout,
  storeTables,
  suggestFirstTable,
  tableRange,
  tablesFor,
  tablesInUse,
  tablesLabel,
  tablesPlace,
  tablesOnTv,
  TABLES_ON_TV_MS,
  validCapacity,
  validFirstTable,
  type TableHolder
} from './tables'

const makeChampionship = (partial: Partial<TableHolder> = {}): TableHolder => ({
  id: 'c1',
  name: 'MAGIC',
  color: '#d97706',
  ended: false,
  players: null,
  firstTable: null,
  tablesUntil: null,
  ...partial
})

describe('tables for a number of players (two to a table)', () => {
  test('16 players use 8 tables; an odd player still gets a seat', () => {
    expect(tablesFor(16)).toBe(8)
    expect(tablesFor(17)).toBe(9)
    expect(tablesFor(1)).toBe(1)
  })

  test('a store for 108 players has 54 tables', () => {
    expect(storeTables(108)).toBe(54)
    expect(storeTables(9)).toBe(4)
  })

  test('the range starts at the first table', () => {
    expect(tableRange(16, 1)).toEqual({ first: 1, last: 8 })
    expect(tableRange(16, 9)).toEqual({ first: 9, last: 16 })
    expect(tableRange(null, 9)).toBeNull()
    expect(tableRange(16, null)).toBeNull()
  })

  test('labels: "Mesas 1 a 8", "Mesa 5"', () => {
    expect(tablesLabel({ first: 1, last: 8 })).toBe('Mesas 1 a 8')
    expect(tablesLabel({ first: 5, last: 5 })).toBe('Mesa 5')
  })
})

describe('typed and saved values', () => {
  test('a first table is a whole number from 1', () => {
    expect(validFirstTable(9)).toBe(9)
    expect(validFirstTable(9.7)).toBe(9)
    expect(validFirstTable(0)).toBeNull()
    expect(validFirstTable('9')).toBeNull()
    expect(validFirstTable(Number.NaN)).toBeNull()
  })

  test('a capacity is a whole number of players, at least 2', () => {
    expect(validCapacity(108)).toBe(108)
    expect(validCapacity(1)).toBeNull()
    expect(validCapacity(-5)).toBeNull()
    expect(validCapacity(null)).toBeNull()
  })
})

describe('tables taken by the other tournaments', () => {
  const a = makeChampionship({ id: 'a', name: 'Commander', players: 16, firstTable: 1 })
  const b = makeChampionship({ id: 'b', name: 'Pauper', players: 8, firstTable: 20 })

  test('a tournament that is not over, with players and a first table, takes its range', () => {
    const ended = makeChampionship({ id: 'c', players: 8, firstTable: 30, ended: true })
    const untold = makeChampionship({ id: 'd', players: 8, firstTable: null })
    expect(busyTables([a, b, ended, untold], 'x')).toEqual([
      { id: 'a', name: 'Commander', color: a.color, first: 1, last: 8 },
      { id: 'b', name: 'Pauper', color: b.color, first: 20, last: 23 }
    ])
  })

  test('the tournament being started is not in the way of itself', () => {
    expect(busyTables([a, b], 'a').map((t) => t.id)).toEqual(['b'])
  })

  test('the suggested first table is the first gap that fits in the store', () => {
    const busy = busyTables([a, b], 'x') // 1–8 and 20–23
    expect(suggestFirstTable(8, 108, busy)).toBe(9) // 9–16
    expect(suggestFirstTable(12, 108, busy)).toBe(9) // 9–14 fits before Pauper
    expect(suggestFirstTable(24, 108, busy)).toBe(24) // 9–20 would run into Pauper
    expect(suggestFirstTable(16, 108, [])).toBe(1)
  })

  test('when nothing fits, it suggests right after the tables in use (and the check says it is too far)', () => {
    const full = [{ first: 1, last: 50 }]
    expect(suggestFirstTable(16, 108, full)).toBe(51)
  })

  test('overlaps: the tournaments whose tables the range runs into', () => {
    const busy = busyTables([a, b], 'x')
    expect(overlaps({ first: 5, last: 12 }, busy).map((t) => t.name)).toEqual(['Commander'])
    expect(overlaps({ first: 9, last: 19 }, busy)).toEqual([])
  })
})

describe('the tables on the TV', () => {
  const NOW = 1_000_000
  test('shown until tablesUntil, then gone', () => {
    const c = makeChampionship({ players: 16, firstTable: 9, tablesUntil: NOW + TABLES_ON_TV_MS })
    expect(tablesOnTv(c, NOW)).toEqual({ first: 9, last: 16 })
    expect(tablesOnTv(c, NOW + TABLES_ON_TV_MS)).toBeNull()
  })

  test('not on a tournament that is over, nor one without tables', () => {
    expect(tablesOnTv(makeChampionship({ players: 16, firstTable: 9, tablesUntil: NOW + 1, ended: true }), NOW)).toBeNull()
    expect(tablesOnTv(makeChampionship({ players: 16, firstTable: null, tablesUntil: NOW + 1 }), NOW)).toBeNull()
  })

  test('five minutes on the TV', () => {
    expect(TABLES_ON_TV_MS).toBe(5 * 60_000)
  })
})

describe("the store's floor: long tables of 12 seats, 6 on each side", () => {
  test('108 players: 9 long tables of 6 tournament tables, left to right, each numbered from the bottom', () => {
    const floor = storeLayout(54)
    expect(floor).toHaveLength(9)
    expect(floor[0]).toEqual([1, 2, 3, 4, 5, 6])
    expect(floor[1]).toEqual([7, 8, 9, 10, 11, 12])
    expect(floor[8]).toEqual([49, 50, 51, 52, 53, 54])
  })

  test('a last long table only partly in use has fewer tables', () => {
    expect(storeLayout(50).at(-1)).toEqual([49, 50])
    expect(storeLayout(0)).toEqual([])
  })
})

describe('the tables in use and the free ones', () => {
  const busy = [
    { first: 1, last: 13 },
    { first: 29, last: 40 },
    { first: 43, last: 52 }
  ]

  test('each table in use counts once, and only within the store', () => {
    expect(tablesInUse(54, busy)).toBe(35)
    expect(tablesInUse(54, [{ first: 1, last: 8 }, { first: 5, last: 10 }])).toBe(10)
    expect(tablesInUse(10, [{ first: 8, last: 14 }])).toBe(3)
  })

  test('the runs of free tables, in order', () => {
    expect(freeRuns(54, busy)).toEqual([
      { first: 14, last: 28 },
      { first: 41, last: 42 },
      { first: 53, last: 54 }
    ])
    expect(freeRuns(10, [])).toEqual([{ first: 1, last: 10 }])
    expect(freeRuns(4, [{ first: 1, last: 4 }])).toEqual([])
  })
})

test('where a tournament is: its tables, or from which one on while the players are not told', () => {
  expect(tablesPlace(16, 13)).toBe('Mesas 13 a 20')
  expect(tablesPlace(null, 13)).toBe('A partir da mesa 13')
  expect(tablesPlace(16, null)).toBeNull()
})
