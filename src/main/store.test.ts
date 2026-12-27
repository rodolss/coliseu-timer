import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { championshipInputFromPreset } from '@shared/commands'
import type { AppState } from '@shared/model'
import { defaultState } from '@shared/persistence'
import { createStore } from './store'

let n = 0
const newId = () => `id${++n}`

function setup(initial: AppState = defaultState(newId)) {
  let now = 0
  const save = vi.fn<(s: AppState) => void>()
  const broadcast = vi.fn<(s: AppState) => void>()
  const store = createStore({ initial, now: () => now, newId, save, broadcast })
  return { store, save, broadcast, setNow: (t: number) => (now = t) }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createStore', () => {
  test('a valid command broadcasts immediately and saves after the debounce', () => {
    const { store, save, broadcast } = setup()
    store.dispatch({ type: 'tv/create', name: 'TV 1', display: null })
    expect(broadcast).toHaveBeenCalledTimes(1)
    expect(broadcast.mock.calls[0]![0].tvs).toHaveLength(1)
    expect(save).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(save).toHaveBeenCalledTimes(1)
    expect(store.getState().tvs).toHaveLength(1)
  })

  test('two quick commands save once', () => {
    const { store, save } = setup()
    store.dispatch({ type: 'tv/create', name: 'TV 1', display: null })
    store.dispatch({ type: 'tv/create', name: 'TV 2', display: null })
    vi.advanceTimersByTime(300)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0].tvs).toHaveLength(2)
  })

  test('an invalid command broadcasts nothing', () => {
    const { store, broadcast, save } = setup()
    store.dispatch({ type: 'timer/toggle', id: 'nope' })
    vi.advanceTimersByTime(1000)
    expect(broadcast).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  test('tick broadcasts only when a timer changes status', () => {
    const base = defaultState(newId)
    const { store, broadcast, setNow } = setup(base)
    const input = { ...championshipInputFromPreset(base.presets[0]!), durationMs: 1000, overtimeDurationMs: 0 }
    store.dispatch({ type: 'championship/create', input })
    store.dispatch({ type: 'roster/close', id: store.getState().championships[0]!.id })
    store.dispatch({ type: 'timer/toggle', id: store.getState().championships[0]!.id })
    broadcast.mockClear()
    setNow(500)
    store.tick()
    expect(broadcast).not.toHaveBeenCalled()
    setNow(1000)
    store.tick()
    expect(broadcast).toHaveBeenCalledTimes(1)
    expect(store.getState().championships[0]!.timer.status).toBe('finished')
  })

  test('flush saves pending changes right away', () => {
    const { store, save } = setup()
    store.dispatch({ type: 'tv/create', name: 'TV 1', display: null })
    store.flush()
    expect(save).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(save).toHaveBeenCalledTimes(1)
  })
})

test('saveNow writes the state right away, even with nothing pending', () => {
  const { store, save } = setup()
  store.saveNow()
  expect(save).toHaveBeenCalledTimes(1)
  expect(save.mock.calls[0]![0]).toBe(store.getState())
})

test('the tick opens check-ins: the event championship appears by itself', () => {
  const base = defaultState(newId)
  const s: AppState = {
    ...base,
    schedule: [{ id: 'e1', presetId: base.presets[0]!.id, name: 'Commander', date: '2026-11-27', startTime: '19:00', checkinMinutes: 30, note: '', priceCents: null, weekly: false, until: null }]
  }
  const { store, setNow } = setup(s)
  setNow(new Date(2026, 10, 27, 18, 0).getTime())
  store.tick()
  expect(store.getState().championships).toHaveLength(0)
  setNow(new Date(2026, 10, 27, 18, 30).getTime())
  store.tick()
  expect(store.getState().championships.map((c) => c.name)).toEqual(['Commander'])
})
