import { describe, expect, test } from 'vitest'
import { formatClock, formatTime, roundLabel, statusLabel, needsAttention, timerPhase, timerRing } from './format'
import { addTime, createTimer, pauseTimer, startTimer, tickTimer } from './timer'

const ot = { overtimeEnabled: true, overtimeDurationMs: 300000 }

describe('formatTime', () => {
  test.each([
    [3000000, '50:00'],
    [-299500, '-05:00'],
    [-500, '-00:01'],
    [0, '00:00'],
    [3723000, '01:02:03'],
    [59001, '01:00']
  ])('%d ms → %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text)
  })
})

describe('roundLabel', () => {
  test('shows the total while within it', () => {
    expect(roundLabel(3, 5)).toBe('RODADA 3 DE 5')
  })
  test('drops the total past it', () => {
    expect(roundLabel(6, 5)).toBe('RODADA 6')
  })
})

describe('statusLabel', () => {
  const now = 0
  test('ready', () => expect(statusLabel(createTimer(1000, ot), now)).toBe('Pronto'))
  test('running', () => expect(statusLabel(startTimer(createTimer(60000, ot), 0), 1000)).toBe('Em andamento'))
  test('paused', () => expect(statusLabel(pauseTimer(startTimer(createTimer(60000, ot), 0), 1000), 1000)).toBe('Pausado'))
  test('running in overtime', () => {
    const t = startTimer(createTimer(1000, ot), 0)
    expect(statusLabel(t, 5000)).toBe('Tempo extra')
  })
  test('paused in overtime', () => {
    const t = pauseTimer(startTimer(createTimer(1000, ot), 0), 5000)
    expect(statusLabel(t, 5000)).toBe('Tempo extra (pausado)')
  })
  test('finished, acknowledged or not', () => {
    const finished = tickTimer(startTimer(createTimer(1000, ot), 0), 400000)
    expect(statusLabel(finished, 400000)).toBe('Tempo encerrado')
    expect(statusLabel({ ...finished, acknowledged: true }, 400000)).toBe('Tempo encerrado')
  })
})

describe('timerRing', () => {
  const min = 60_000
  const extra = { overtimeEnabled: true, overtimeDurationMs: 5 * min }
  const none = { overtimeEnabled: false, overtimeDurationMs: 0 }
  const full = { left: 100, red: 100, yellow: 100 }

  test('ready: round plus extra time, red for the extra, yellow for the last 5 minutes', () => {
    expect(timerRing(createTimer(45 * min, extra), 0)).toEqual({ left: 100, red: 10, yellow: 20 })
  })

  test('running empties the ring across round and extra time', () => {
    const t = startTimer(createTimer(45 * min, extra), 0)
    expect(timerRing(t, 20 * min).left).toBe(60)
    expect(timerRing(t, 45 * min)).toEqual({ left: 10, red: 10, yellow: 20 }) // 00:00, only red left
    expect(timerRing(t, 47.5 * min).left).toBe(5)
  })

  test('without extra time there is no red until the time is up', () => {
    const t = startTimer(createTimer(50 * min, none), 0)
    expect(timerRing(t, 25 * min)).toEqual({ left: 50, red: 0, yellow: 10 })
    expect(timerRing(t, 51 * min)).toEqual(full) // waiting for results
  })

  test('finished is a whole red ring', () => {
    const t = tickTimer(startTimer(createTimer(45 * min, extra), 0), 51 * min)
    expect(timerRing(t, 51 * min)).toEqual(full)
  })

  test('a round shorter than 5 minutes is all yellow before the extra time', () => {
    expect(timerRing(createTimer(3 * min, extra), 0)).toEqual({ left: 100, red: 62.5, yellow: 100 })
  })

  test('zero duration is empty', () => {
    expect(timerRing(createTimer(0, none), 0).left).toBe(0)
  })

  test('never exceeds 100 after adding time', () => {
    expect(timerRing(addTime(createTimer(45 * min, extra), 5 * min, 0), 0).left).toBe(100)
  })
})

describe('formatClock', () => {
  test('formats local hours and minutes', () => {
    expect(formatClock(new Date(2026, 10, 28, 9, 5).getTime())).toBe('09:05')
  })
})

describe('visualState', () => {
  test('maps timer states to what the screen shows', async () => {
    const { visualState } = await import('./format')
    expect(visualState(createTimer(1000, ot), 0)).toBe('ready')
    expect(visualState(startTimer(createTimer(60000, ot), 0), 1000)).toBe('running')
    expect(visualState(pauseTimer(startTimer(createTimer(60000, ot), 0), 1000), 1000)).toBe('paused')
    expect(visualState(startTimer(createTimer(1000, ot), 0), 5000)).toBe('overtime')
    const finished = tickTimer(startTimer(createTimer(1000, ot), 0), 400000)
    expect(visualState(finished, 400000)).toBe('finished')
  })
})

describe('timerPhase', () => {
  const noLimit = { overtimeEnabled: false, overtimeDurationMs: 0 }

  test('not started is idle', () => {
    expect(timerPhase(createTimer(3_600_000, ot), 0)).toBe('idle')
  })

  test('green with more than 5 minutes, yellow from 5:00 to 0:00, red below zero', () => {
    const t = startTimer(createTimer(600_000, ot), 0)
    expect(timerPhase(t, 300_000 - 1000)).toBe('ok')
    expect(timerPhase(t, 300_000)).toBe('warn')
    expect(timerPhase(t, 600_000)).toBe('warn')
    expect(timerPhase(t, 601_000)).toBe('over')
  })

  test('finished is red', () => {
    const finished = tickTimer(startTimer(createTimer(1000, { overtimeEnabled: true, overtimeDurationMs: 0 }), 0), 1000)
    expect(finished.status).toBe('finished')
    expect(timerPhase(finished, 1000)).toBe('over')
  })

  test('paused keeps the colour of the time left', () => {
    expect(timerPhase(pauseTimer(startTimer(createTimer(600_000, ot), 0), 420_000), 900_000)).toBe('warn')
    expect(timerPhase(pauseTimer(startTimer(createTimer(600_000, ot), 0), 660_000), 900_000)).toBe('over')
  })

  test('waiting for results (no overtime limit) is red', () => {
    expect(timerPhase(startTimer(createTimer(600_000, noLimit), 0), 900_000)).toBe('over')
  })

  test('a timer shorter than 5 minutes starts yellow', () => {
    expect(timerPhase(startTimer(createTimer(120_000, ot), 0), 0)).toBe('warn')
  })
})

describe('needsAttention: the timers go in front of anything', () => {
  const min = 60_000
  const champ = (timer: ReturnType<typeof createTimer>, ended = false) => ({ ended, timer })
  const t = startTimer(createTimer(50 * min, ot), 0)

  test('from the yellow (last 5 minutes) on', () => {
    expect(needsAttention(champ(t), 45 * min - 1000)).toBe(false)
    expect(needsAttention(champ(t), 45 * min)).toBe(true)
    expect(needsAttention(champ(t), 52 * min)).toBe(true)
  })

  test('not before it starts, nor once ended or the alarm is acknowledged', () => {
    expect(needsAttention(champ(createTimer(3 * min, ot)), 0)).toBe(false)
    expect(needsAttention(champ(t, true), 46 * min)).toBe(false)
    const finished = tickTimer(t, 56 * min)
    expect(needsAttention(champ(finished), 56 * min)).toBe(true)
    expect(needsAttention(champ({ ...finished, acknowledged: true }), 56 * min)).toBe(false)
  })
})
