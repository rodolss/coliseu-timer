import { describe, expect, test } from 'vitest'
import { formatClock, formatTime, progressPercent, roundLabel, statusLabel, timerPhase } from './format'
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

describe('progressPercent', () => {
  test('ready is full', () => expect(progressPercent(createTimer(60000, ot), 0)).toBe(100))
  test('halfway while running', () => {
    expect(progressPercent(startTimer(createTimer(60000, ot), 0), 30000)).toBe(50)
  })
  test('overtime shows the fraction of the limit consumed', () => {
    expect(progressPercent(startTimer(createTimer(1000, ot), 0), 1000 + 150000)).toBe(50)
  })
  test('zero duration is empty', () => {
    expect(progressPercent(createTimer(0, ot), 0)).toBe(0)
  })
  test('never exceeds 100 after adding time', () => {
    expect(progressPercent(addTime(createTimer(60000, ot), 60000, 0), 0)).toBe(100)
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
