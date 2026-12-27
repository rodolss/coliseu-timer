import { describe, expect, test } from 'vitest'
import { alarmEvents, shouldAlarm } from './alarms'
import { championshipInputFromPreset } from './commands'
import { applyClosing as applyCommand } from './test-start'
import { slotMessage, statusLabel, visualState } from './format'
import type { AppState, Championship } from './model'
import { defaultState } from './persistence'
import { tickState } from './tick'
import { isWaitingResults, remainingAt } from './timer'

let n = 0
const newId = () => `id${++n}`

/** A championship with no overtime, 1 s long, started at 0. */
function started(): AppState {
  const base = defaultState(newId)
  const input = { ...championshipInputFromPreset(base.presets[0]!), durationMs: 1000, overtimeEnabled: false }
  const s = applyCommand(base, { type: 'championship/create', input }, 0, newId)
  return applyCommand(s, { type: 'timer/toggle', id: s.championships[0]!.id }, 0, newId)
}
const first = (s: AppState): Championship => s.championships[0]!

describe('no overtime: the clock keeps running until the organizer starts the next round', () => {
  test('passing zero does not stop the timer; it counts how late the round is', () => {
    const s = tickState(started(), 3 * 60_000)
    expect(first(s).timer.status).toBe('running')
    expect(remainingAt(first(s).timer, 3 * 60_000)).toBe(-(3 * 60_000 - 1000))
    expect(isWaitingResults(first(s).timer, 3 * 60_000)).toBe(true)
  })

  test('the TV asks for the results and keeps flashing', () => {
    const c = first(tickState(started(), 60_000))
    expect(visualState(c.timer, 60_000)).toBe('overtime')
    expect(statusLabel(c.timer, 60_000)).toBe('Aguardando resultados')
    expect(slotMessage(c, 60_000)).toBe('REPORTEM OS RESULTADOS')
    expect(shouldAlarm(c, 30 * 60_000)).toBe(true)
  })

  test('the time-up alarm sounds its configured number of times', () => {
    const c = first(tickState(started(), 60_000))
    expect(alarmEvents([c], 60_000)).toEqual([{ key: `${c.id}:timeUp`, sound: c.sound, volume: c.volume, plays: c.alarmPlaysTimeUp }])
  })

  test('Próxima rodada ends the wait', () => {
    let s = tickState(started(), 60_000)
    s = applyCommand(s, { type: 'championship/nextRound', id: first(s).id }, 60_000, newId)
    expect(first(s).round).toBe(2)
    expect(first(s).timer.status).toBe('ready')
    expect(isWaitingResults(first(s).timer, 60_000)).toBe(false)
  })

  test('before zero it is a normal running round', () => {
    const c = first(started())
    expect(isWaitingResults(c.timer, 500)).toBe(false)
    expect(statusLabel(c.timer, 500)).toBe('Em andamento')
  })
})
