import { describe, expect, test } from 'vitest'
import { championshipInputFromPreset } from './commands'
import { applyClosing as applyCommand } from './test-start'
import { forecastEnd, formatDuration } from './history'
import type { AppState, TournamentRecord } from './model'
import { defaultState, parseState } from './persistence'

let n = 0
const newId = () => `id${++n}`
const MIN = 60_000

/** A Magic Standard of `rounds` rounds of 50 min, overtime limited to 5 min. */
function standart(base: AppState = defaultState(newId), rounds = 4): AppState {
  const input = {
    ...championshipInputFromPreset(base.presets[0]!),
    name: 'Standard',
    image: 'logo:magic',
    durationMs: 50 * MIN,
    overtimeEnabled: true,
    overtimeDurationMs: 5 * MIN,
    totalRounds: rounds,
    round: 1
  }
  return applyCommand(base, { type: 'championship/create', input }, 0, newId)
}
const last = (s: AppState) => s.championships[s.championships.length - 1]!
const record = (over: Partial<TournamentRecord>): TournamentRecord => ({
  id: newId(), name: 'Standard', game: 'magic', rounds: 4, startedAt: 0, endedAt: 4 * 60 * MIN, durationMs: 4 * 60 * MIN, players: null, ...over
})

describe('history of ended tournaments', () => {
  test('the start is the first time round 1 is started; ending records the tournament', () => {
    let s = standart()
    const id = last(s).id
    expect(last(s).startedAt).toBeNull()
    s = applyCommand(s, { type: 'timer/toggle', id }, 1000, newId)
    expect(last(s).startedAt).toBe(1000)
    s = applyCommand(s, { type: 'timer/toggle', id }, 2000, newId)
    s = applyCommand(s, { type: 'timer/toggle', id }, 3000, newId)
    expect(last(s).startedAt).toBe(1000)
    s = applyCommand(s, { type: 'championship/nextRound', id }, 60 * MIN, newId)
    s = applyCommand(s, { type: 'championship/end', id }, 3 * 60 * MIN + 1000, newId)
    expect(last(s).endedAt).toBe(3 * 60 * MIN + 1000)
    expect(s.history).toEqual([
      { id: expect.any(String), name: 'Standard', game: 'magic', rounds: 2, startedAt: 1000, endedAt: 3 * 60 * MIN + 1000, durationMs: 3 * 60 * MIN, players: null }
    ])
  })

  test('a tournament ended without ever being started is not recorded', () => {
    let s = standart()
    s = applyCommand(s, { type: 'championship/end', id: last(s).id }, 5000, newId)
    expect(last(s).ended).toBe(true)
    expect(s.history).toEqual([])
  })

  test('a record can be deleted, and the history survives a restart', () => {
    let s: AppState = { ...standart(), history: [record({ id: 'r1' }), record({ id: 'r2' })] }
    s = applyCommand(s, { type: 'history/remove', id: 'r1' }, 0, newId)
    expect(s.history.map((r) => r.id)).toEqual(['r2'])
    const back = parseState(JSON.parse(JSON.stringify(s)), 0, newId)
    expect(back.history).toEqual(s.history)
    expect(back.settings.roundBreakMs).toBe(10 * MIN)
  })
})

describe('forecast of the end', () => {
  test('without history: round + overtime limit + the break, for each round left', () => {
    const s = standart()
    const f = forecastEnd(last(s), s, 0)!
    expect(f.basis).toEqual({ kind: 'preset' })
    expect(f.at).toBe(4 * (50 + 5 + 10) * MIN)
  })

  test('the break between rounds is a setting', () => {
    let s = standart()
    s = applyCommand(s, { type: 'settings/update', patch: { roundBreakMs: 0 } }, 0, newId)
    expect(forecastEnd(last(s), s, 0)!.at).toBe(4 * 55 * MIN)
  })

  test('with history of the same format: the average time per round of the last 10', () => {
    const history = [
      record({ rounds: 4, durationMs: 4 * 60 * MIN }),
      record({ rounds: 2, durationMs: 2 * 80 * MIN }),
      record({ name: 'Commander', durationMs: 4 * 200 * MIN }),
      record({ game: 'pokemon', durationMs: 4 * 10 * MIN })
    ]
    const s = { ...standart(), history }
    const f = forecastEnd(last(s), s, 0)!
    expect(f.basis).toEqual({ kind: 'format', count: 2 })
    expect(f.at).toBe(4 * 70 * MIN)
  })

  test('only the last 10 of the format count', () => {
    const old = Array.from({ length: 5 }, (_, i) => record({ endedAt: i, durationMs: 4 * 500 * MIN }))
    const recent = Array.from({ length: 10 }, (_, i) => record({ endedAt: 100 + i, durationMs: 4 * 60 * MIN }))
    const s = { ...standart(), history: [...recent, ...old] }
    expect(forecastEnd(last(s), s, 0)).toMatchObject({ basis: { kind: 'format', count: 10 }, at: 4 * 60 * MIN })
  })

  test('no history of the format: the same game', () => {
    const s = { ...standart(), history: [record({ name: 'Commander', durationMs: 4 * 90 * MIN }), record({ game: 'pokemon' })] }
    expect(forecastEnd(last(s), s, 0)).toMatchObject({ basis: { kind: 'game', count: 1 }, at: 4 * 90 * MIN })
  })

  test('during a round: what is left of it, plus its usual extra, plus the rounds after', () => {
    let s: AppState = { ...standart(), history: [record({ durationMs: 4 * 70 * MIN })] }
    const id = last(s).id
    s = applyCommand(s, { type: 'timer/toggle', id }, 0, newId)
    s = applyCommand(s, { type: 'championship/nextRound', id }, 70 * MIN, newId)
    s = applyCommand(s, { type: 'timer/toggle', id }, 70 * MIN, newId)
    // Round 2 of 4, 30 of its 50 min left at 90 min: 30 + 20 (average extra) + 2 × 70.
    expect(forecastEnd(last(s), s, 90 * MIN)!.at).toBe(90 * MIN + (30 + 20 + 140) * MIN)
  })

  test('an ended tournament has no forecast', () => {
    let s = standart()
    s = applyCommand(s, { type: 'championship/end', id: last(s).id }, 0, newId)
    expect(forecastEnd(last(s), s, 0)).toBeNull()
  })
})

test('durations read like 3h 42min', () => {
  expect(formatDuration(3 * 60 * MIN + 42 * MIN + 30_000)).toBe('3h 42min')
  expect(formatDuration(45 * MIN)).toBe('45min')
  expect(formatDuration(2 * 60 * MIN)).toBe('2h 00min')
})
