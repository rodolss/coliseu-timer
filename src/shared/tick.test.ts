import { describe, expect, test } from 'vitest'
import { activeAlarms, isPauseAllActive, shouldAlarm } from './alarms'
import { applyCommand, championshipInputFromPreset } from './commands'
import type { AppState, Championship } from './model'
import { defaultState } from './persistence'
import { tickState } from './tick'

let n = 0
const newId = () => `id${++n}`

/** `overtime` false = the round ends exactly at zero (a zero-minute overtime). */
function stateWith(durationMs: number, overtime: boolean): AppState {
  const base = defaultState(newId)
  const input = { ...championshipInputFromPreset(base.presets[0]!), durationMs, overtimeDurationMs: overtime ? 300000 : 0 }
  return applyCommand(base, { type: 'championship/create', input }, 0, newId)
}

function started(durationMs: number, overtimeEnabled: boolean): AppState {
  const s = stateWith(durationMs, overtimeEnabled)
  return applyCommand(s, { type: 'timer/toggle', id: s.championships[0]!.id }, 0, newId)
}

const first = (s: AppState): Championship => s.championships[0]!

describe('tickState', () => {
  test('returns the same state when nothing changes status', () => {
    const s = stateWith(60000, true)
    expect(tickState(s, 10_000)).toBe(s)
    const running = started(60000, true)
    expect(tickState(running, 10_000)).toBe(running)
  })

  test('finishes an expired timer', () => {
    const s = started(1000, false)
    expect(first(tickState(s, 1000)).timer.status).toBe('finished')
  })
})

describe('shouldAlarm', () => {
  test('finished and unacknowledged', () => {
    const s = tickState(started(1000, false), 1000)
    expect(shouldAlarm(first(s), 1000)).toBe(true)
  })

  test('not after acknowledging', () => {
    const s = tickState(started(1000, false), 1000)
    const acked = applyCommand(s, { type: 'timer/acknowledge', id: first(s).id }, 1000, newId)
    expect(shouldAlarm(first(acked), 2000)).toBe(false)
  })

  test('during the first 8 seconds of overtime only', () => {
    const s = started(1000, true)
    expect(shouldAlarm(first(s), 500)).toBe(false)
    expect(shouldAlarm(first(s), 1000 + 3000)).toBe(true)
    expect(shouldAlarm(first(s), 1000 + 9000)).toBe(false)
  })

  test('stops when time is added to a finished timer', () => {
    const s = tickState(started(1000, false), 1000)
    const added = applyCommand(s, { type: 'timer/add', id: first(s).id, ms: 60000 }, 1000, newId)
    expect(shouldAlarm(first(added), 1000)).toBe(false)
  })

  test('activeAlarms filters by id', () => {
    const s = tickState(started(1000, false), 1000)
    expect(activeAlarms(s.championships, 1000).map((c) => c.id)).toEqual([first(s).id])
    expect(activeAlarms(s.championships, 1000, new Set(['other']))).toEqual([])
  })
})

test('isPauseAllActive follows the pause-all marks', () => {
  const s = started(60000, true)
  expect(isPauseAllActive(s)).toBe(false)
  const paused = applyCommand(s, { type: 'all/pause' }, 1000, newId)
  expect(isPauseAllActive(paused)).toBe(true)
})
