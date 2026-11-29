import { describe, expect, test } from 'vitest'
import { alarmEvents, shouldAlarm } from './alarms'
import { applyCommand, championshipInputFromPreset } from './commands'
import { isLastRoundOver, slotMessage } from './format'
import type { AppState, Championship } from './model'
import { defaultState, parseState } from './persistence'
import { tickState } from './tick'

let n = 0
const newId = () => `id${++n}`

/** A 1-second championship of 3 rounds, at round `round`, started at 0. */
function at(round: number, overtimeEnabled = true): AppState {
  const base = defaultState(newId)
  const input = { ...championshipInputFromPreset(base.presets[0]!), durationMs: 1000, overtimeEnabled, overtimeDurationMs: 0, totalRounds: 3, round }
  const s = applyCommand(base, { type: 'championship/create', input }, 0, newId)
  return applyCommand(s, { type: 'timer/toggle', id: s.championships[0]!.id }, 0, newId)
}
const first = (s: AppState): Championship => s.championships[0]!

describe('the last round is over', () => {
  test('when the last round finishes', () => {
    expect(isLastRoundOver(first(tickState(at(3), 5000)), 5000)).toBe(true)
  })

  test('also while waiting for the results of the last round (no overtime limit)', () => {
    expect(isLastRoundOver(first(at(3, false)), 5000)).toBe(true)
  })

  test('not before its time is up, not in earlier rounds', () => {
    expect(isLastRoundOver(first(at(3)), 500)).toBe(false)
    expect(isLastRoundOver(first(tickState(at(2), 5000)), 5000)).toBe(false)
  })

  test('beyond the planned rounds, every round that ends asks again', () => {
    expect(isLastRoundOver(first(tickState(at(4), 5000)), 5000)).toBe(true)
  })
})

describe('ending a tournament', () => {
  test('an ended tournament sounds no alarm and shows no time-up message', () => {
    let s = tickState(at(3), 5000)
    s = applyCommand(s, { type: 'championship/end', id: first(s).id }, 5000, newId)
    expect(first(s).ended).toBe(true)
    expect(isLastRoundOver(first(s), 5000)).toBe(false)
    expect(shouldAlarm(first(s), 5000)).toBe(false)
    expect(alarmEvents(s.championships, 5000)).toEqual([])
    expect(slotMessage(first(s), 5000)).toBeNull()
  })

  test('it can be reopened, and "one more round" also reopens it', () => {
    let s = tickState(at(3), 5000)
    const id = first(s).id
    s = applyCommand(s, { type: 'championship/end', id }, 5000, newId)
    expect(first(applyCommand(s, { type: 'championship/reopen', id }, 5000, newId)).ended).toBe(false)
    const more = applyCommand(s, { type: 'championship/nextRound', id }, 5000, newId)
    expect(first(more)).toMatchObject({ ended: false, round: 4 })
    expect(first(more).timer.status).toBe('ready')
  })

  test('an ended tournament stays ended after a restart', () => {
    let s = tickState(at(3), 5000)
    s = applyCommand(s, { type: 'championship/end', id: first(s).id }, 5000, newId)
    expect(first(parseState(JSON.parse(JSON.stringify(s)), 5000, newId)).ended).toBe(true)
  })
})
