import { describe, expect, test } from 'vitest'
import { analyseGames, firstYear, highlights, yearReport } from './analytics'
import { defaultState } from './persistence'
import type { AppState, Roster } from './model'

const NOW = new Date(2026, 11, 20, 14).getTime()
const DAY = 86_400_000
let n = 0
const roster = (game: string, daysAgo: number, players: number, extra: Partial<Roster> = {}): Roster => ({
  id: `r${++n}`, name: 'Standard', game, createdAt: NOW - daysAgo * DAY, fee: 10,
  entries: Array.from({ length: players }, (_, i) => ({ playerId: `p${i}`, paidAt: i === 0 ? null : NOW })), ...extra
})
const store = (extra: Partial<AppState>): AppState => ({ ...defaultState(() => 'id'), presets: [], ...extra })
const of = (state: AppState, game: string, days = 30) => analyseGames(state, NOW, days).find((g) => g.game === game)!

describe('each game in the period', () => {
  test('public, average, people, income, and the change against the period before', () => {
    const g = of(store({ rosters: [roster('Magic', 2, 12), roster('Magic', 9, 18), roster('Magic', 40, 10), roster('Magic', 45, 10)] }), 'Magic')
    expect(g).toMatchObject({ tournaments: 2, players: 30, average: 15, people: 18, income: 280, change: 50, status: 'growing' })
  })

  test('falling, few players, steady, and too little to compare', () => {
    const state = store({
      rosters: [
        ...[2, 9].map((d) => roster('Cai', d, 10)), ...[40, 45].map((d) => roster('Cai', d, 20)),
        roster('Poucos', 3, 4),
        ...[2, 9, 40, 45].map((d) => roster('Igual', d, 12)),
        roster('Novo', 3, 12)
      ]
    })
    expect(['Cai', 'Poucos', 'Igual', 'Novo'].map((g) => of(state, g).status)).toEqual(['falling', 'few', 'steady', 'unknown'])
  })

  test('stopped for over a month, and never played though it is in the models', () => {
    const state = store({ presets: defaultState(() => `${++n}`).presets, rosters: [roster('Pokémon TCG', 50, 20)] })
    expect(of(state, 'Pokémon TCG')).toMatchObject({ status: 'idle', tournaments: 0, players: 0, lastAt: NOW - 50 * DAY })
    expect(of(state, 'Magic: The Gathering')).toMatchObject({ status: 'never', lastAt: null })
  })

  test('a tournament with a list and a record counts once; called off, not at all', () => {
    const list = roster('Magic: The Gathering', 2, 8)
    const record = { id: 'h', rosterId: list.id, name: 'Standard', game: 'magic', rounds: 3, startedAt: NOW - 2 * DAY, endedAt: NOW, durationMs: 5, players: 10 }
    const g = of(store({ rosters: [list, roster('Magic: The Gathering', 1, 30, { cancelledAt: NOW })], history: [record, { ...record, id: 'h2', rosterId: undefined, players: null }] }), 'Magic: The Gathering')
    expect(g).toMatchObject({ tournaments: 2, players: 10, average: 10 })
  })

  test('without the players told, the public is unknown, not zero', () => {
    const record = { id: 'h', name: 'Standard', game: 'magic', rounds: 3, startedAt: NOW - 2 * DAY, endedAt: NOW, durationMs: 5, players: null }
    expect(of(store({ history: [record] }), 'Magic: The Gathering')).toMatchObject({ tournaments: 1, players: null, average: null, status: 'unknown' })
  })

  test('six months, the current one last', () => {
    const { months } = of(store({ rosters: [roster('Magic', 2, 12), roster('Magic', 30, 9)] }), 'Magic')
    expect(months.map((m) => m.players)).toEqual([0, 0, 0, 0, 9, 12])
    expect(months.at(-1)!.month).toBe('2026-12')
  })
})

test('the highlights: where to invest is who grows, not only who is big', () => {
  const games = analyseGames(store({
    rosters: [
      ...[2, 9, 40, 45].map((d) => roster('Grande', d, 30)),
      ...[2, 9].map((d) => roster('Cresce', d, 16)), ...[40, 45].map((d) => roster('Cresce', d, 8)),
      roster('Parado', 80, 20), roster('Menor', 3, 4)
    ]
  }), NOW, 30)
  const h = highlights(games)
  expect([h.invest, h.biggest, h.smallest, h.idle].map((g) => g?.game)).toEqual(['Cresce', 'Grande', 'Menor', 'Parado'])
})

test('the year: twelve months with the games of each, and the whole of it', () => {
  const state = store({ rosters: [roster('Magic', 2, 12), roster('Lorcana', 3, 4), roster('Magic', 30, 8), roster('Magic', 400, 30), roster('Magic', 1, 9, { cancelledAt: NOW })] })
  const { months, year } = yearReport(state, 2026, NOW)
  expect(months).toHaveLength(12)
  expect(months[11]).toMatchObject({ month: '2026-12', games: [{ game: 'Magic', players: 12 }, { game: 'Lorcana', players: 4 }], total: { tournaments: 2, players: 16, income: 140 } })
  expect(months[0]).toMatchObject({ games: [], total: { tournaments: 0, players: 0 } })
  expect(year.games[0]).toMatchObject({ game: 'Magic', tournaments: 2, players: 20, average: 10, income: 180, months: 2 })
  expect(year.total).toMatchObject({ tournaments: 3, players: 24, months: 2 })
  expect(firstYear(state, NOW)).toBe(2025)
})
