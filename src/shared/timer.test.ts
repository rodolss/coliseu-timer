import { describe, expect, test } from 'vitest'
import {
  acknowledgeTimer,
  addTime,
  createTimer,
  isInOvertime,
  pauseTimer,
  remainingAt,
  resetTimer,
  startTimer,
  tickTimer,
  toggleTimer
} from './timer'

const FIFTY_MIN = 50 * 60000
const withOvertime = { overtimeEnabled: true, overtimeDurationMs: 300000 }
/** Ends exactly at zero (no negative time). Overtime off now keeps counting while results come in. */
const noOvertime = { overtimeEnabled: true, overtimeDurationMs: 0 }

describe('createTimer', () => {
  test('starts ready with the full duration', () => {
    const t = createTimer(FIFTY_MIN, withOvertime)
    expect(t).toEqual({
      configuredDurationMs: 3000000,
      remainingMs: 3000000,
      endAt: null,
      status: 'ready',
      acknowledged: false,
      overtimeEnabled: true,
      overtimeDurationMs: 300000
    })
  })
})

describe('start / pause', () => {
  test('start sets endAt from now', () => {
    const t = startTimer(createTimer(FIFTY_MIN, withOvertime), 1000)
    expect(t.status).toBe('running')
    expect(t.endAt).toBe(3001000)
  })

  test('remainingAt counts down from endAt while running', () => {
    const t = startTimer(createTimer(FIFTY_MIN, withOvertime), 1000)
    expect(remainingAt(t, 61000)).toBe(2940000)
  })

  test('pause freezes the remaining time', () => {
    const t = pauseTimer(startTimer(createTimer(FIFTY_MIN, withOvertime), 1000), 61000)
    expect(t.status).toBe('paused')
    expect(t.remainingMs).toBe(2940000)
    expect(t.endAt).toBeNull()
    expect(remainingAt(t, 999999)).toBe(2940000)
  })

  test('toggle alternates between running and paused', () => {
    const running = toggleTimer(createTimer(FIFTY_MIN, withOvertime), 0)
    expect(running.status).toBe('running')
    expect(toggleTimer(running, 1000).status).toBe('paused')
  })

  test('start does nothing on a finished timer', () => {
    const finished = tickTimer(startTimer(createTimer(1000, noOvertime), 0), 1000)
    expect(startTimer(finished, 2000)).toBe(finished)
  })
})

describe('tickTimer', () => {
  test('a zero-minute overtime finishes at zero', () => {
    const running = startTimer(createTimer(FIFTY_MIN, noOvertime), 0)
    const t = tickTimer(running, running.endAt!)
    expect(t.status).toBe('finished')
    expect(t.remainingMs).toBe(0)
    expect(t.acknowledged).toBe(false)
    expect(t.endAt).toBeNull()
  })

  test('with overtime keeps running past zero until the limit', () => {
    const running = startTimer(createTimer(FIFTY_MIN, withOvertime), 0)
    const endAt = running.endAt!
    const inOvertime = tickTimer(running, endAt + 1000)
    expect(inOvertime.status).toBe('running')
    expect(isInOvertime(inOvertime, endAt + 1000)).toBe(true)
    const finished = tickTimer(running, endAt + 300000)
    expect(finished.status).toBe('finished')
    expect(finished.remainingMs).toBe(-300000)
  })

  test('returns the same reference when nothing changes status', () => {
    const running = startTimer(createTimer(FIFTY_MIN, withOvertime), 0)
    expect(tickTimer(running, 5000)).toBe(running)
    const ready = createTimer(FIFTY_MIN, withOvertime)
    expect(tickTimer(ready, 5000)).toBe(ready)
  })

  test('remainingAt never goes below the overtime floor', () => {
    const running = startTimer(createTimer(1000, withOvertime), 0)
    expect(remainingAt(running, 10_000_000)).toBe(-300000)
    const noOt = startTimer(createTimer(1000, noOvertime), 0)
    expect(remainingAt(noOt, 10_000_000)).toBe(0)
  })
})

describe('addTime', () => {
  test('reopens a finished timer as paused, acknowledged, with only the added time', () => {
    const finished = tickTimer(startTimer(createTimer(1000, noOvertime), 0), 1000)
    const t = addTime(finished, 60000, 2000)
    expect(t.status).toBe('paused')
    expect(t.remainingMs).toBe(60000)
    expect(t.configuredDurationMs).toBe(60000)
    expect(t.acknowledged).toBe(true)
  })

  test('pushes endAt forward on a running timer', () => {
    const running = startTimer(createTimer(FIFTY_MIN, withOvertime), 0)
    const t = addTime(running, 30000, 1000)
    expect(t.endAt).toBe(running.endAt! + 30000)
    expect(t.configuredDurationMs).toBe(FIFTY_MIN + 30000)
  })

  test('ignores zero or negative amounts', () => {
    const ready = createTimer(FIFTY_MIN, withOvertime)
    expect(addTime(ready, 0, 0)).toBe(ready)
    expect(addTime(ready, -5, 0)).toBe(ready)
  })
})

describe('reset / acknowledge', () => {
  test('reset returns to the given duration, not the inflated one', () => {
    const inflated = addTime(createTimer(FIFTY_MIN, withOvertime), 300000, 0)
    const t = resetTimer(inflated, FIFTY_MIN)
    expect(t.status).toBe('ready')
    expect(t.configuredDurationMs).toBe(FIFTY_MIN)
    expect(t.remainingMs).toBe(FIFTY_MIN)
    expect(t.endAt).toBeNull()
  })

  test('acknowledge marks a finished timer', () => {
    const finished = tickTimer(startTimer(createTimer(1000, noOvertime), 0), 1000)
    expect(acknowledgeTimer(finished).acknowledged).toBe(true)
    const ready = createTimer(1000, noOvertime)
    expect(acknowledgeTimer(ready)).toBe(ready)
  })
})
