import { describe, expect, test } from 'vitest'
import { alarmEvents } from './alarms'
import { slotMessage } from './format'
import type { Championship } from './model'
import { createTimer, pauseTimer, startTimer, tickTimer } from './timer'
import { NO_PRIZE } from './prize'

function champ(partial: Partial<Championship> = {}, overtime = true): Championship {
  const durationMs = 1000
  return {
    id: 'c1',
    presetId: null,
    name: 'MAGIC',
    color: '#d97706',
    image: null,
    round: 1,
    timer: createTimer(durationMs, { overtimeEnabled: overtime, overtimeDurationMs: overtime ? 60000 : 0 }),
    pausedByPauseAll: false,
    snapshot: null,
    snapshotUntil: null,
    liveWindow: null,
    ended: false,
    startedAt: null,
    endedAt: null,
    players: null,
    firstTable: null,
    tablesUntil: null,
    prize: NO_PRIZE,
    durationMs,
    overtimeEnabled: overtime,
    overtimeDurationMs: overtime ? 60000 : 0,
    totalRounds: 4,
    endMessage: 'TEMPO! 5 turnos extras',
    finalMessage: 'REPORTEM OS RESULTADOS',
    sound: { kind: 'builtin', id: 'classic' },
    volume: 0.8,
    alarmPlaysTimeUp: 1,
    alarmPlaysFinal: 3,
    ...partial
  }
}

const running = (c: Championship) => ({ ...c, timer: startTimer(c.timer, 0) })
const finished = (c: Championship) => ({ ...c, timer: tickTimer(startTimer(c.timer, 0), 10_000_000) })

describe('alarmEvents', () => {
  test('nothing before the time is up', () => {
    expect(alarmEvents([running(champ())], 500)).toEqual([])
  })

  test('time up (into overtime) plays the "tempo padrão" count', () => {
    expect(alarmEvents([running(champ())], 1000 + 30_000)).toEqual([
      { key: 'c1:timeUp', sound: { kind: 'builtin', id: 'classic' }, volume: 0.8, plays: 1 }
    ])
  })

  test('the time-up alarm stays the same event while overtime runs or is paused', () => {
    const r = running(champ())
    const paused = { ...r, timer: pauseTimer(r.timer, 5000) }
    expect(alarmEvents([paused], 50_000)[0]?.key).toBe('c1:timeUp')
  })

  test('end of overtime plays the overtime count until confirmed', () => {
    const f = finished(champ())
    expect(alarmEvents([f], 10_000_000)).toEqual([
      { key: 'c1:final', sound: { kind: 'builtin', id: 'classic' }, volume: 0.8, plays: 3 }
    ])
    const confirmed = { ...f, timer: { ...f.timer, acknowledged: true } }
    expect(alarmEvents([confirmed], 10_000_000)).toEqual([])
  })

  test('without overtime, the end of the round is the time-up alarm', () => {
    const f = finished(champ({}, false))
    expect(alarmEvents([f], 10_000_000)[0]).toMatchObject({ key: 'c1:timeUp', plays: 1 })
  })

  test('zero plays means no sound for that moment', () => {
    expect(alarmEvents([running(champ({ alarmPlaysTimeUp: 0 }))], 30_000)).toEqual([])
  })

  test('a championship listed twice sounds once', () => {
    const c = running(champ())
    expect(alarmEvents([c, c], 30_000)).toHaveLength(1)
  })
})

describe('slotMessage', () => {
  test('no message while time remains', () => {
    expect(slotMessage(running(champ()), 500)).toBeNull()
  })

  test('the game message during overtime', () => {
    expect(slotMessage(running(champ()), 30_000)).toBe('TEMPO! 5 turnos extras')
  })

  test('"Reportem os resultados" when overtime is over', () => {
    expect(slotMessage(finished(champ()), 10_000_000)).toBe('REPORTEM OS RESULTADOS')
  })

  test('without overtime, past zero the TV asks for the results', () => {
    expect(slotMessage(finished(champ({}, false)), 10_000_000)).toBe('REPORTEM OS RESULTADOS')
  })

  test('empty messages show nothing', () => {
    expect(slotMessage(finished(champ({ finalMessage: '' })), 10_000_000)).toBeNull()
  })
})
