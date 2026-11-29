import { renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { applyCommand, championshipInputFromPreset } from '@shared/commands'
import { defaultState } from '@shared/persistence'
import { useSpeechesAhead } from './useSpeechesAhead'

let n = 0
const newId = () => `id${++n}`

test("each championship's sentences are made in the background, once", () => {
  const base = defaultState(newId)
  const p = base.presets.find((x) => x.name === 'MAGIC')!
  const s = applyCommand(base, { type: 'championship/create', input: { ...championshipInputFromPreset(p), name: 'Commander', totalRounds: 4 } }, 0, newId)
  const make = vi.fn(() => Promise.resolve('voz-x.wav'))
  const { rerender } = renderHook(({ state, on }) => useSpeechesAhead(state, on, make), { initialProps: { state: s, on: true } })
  const first = make.mock.calls.length
  expect(first).toBe(11) // rounds 1 to 10 and "report the results"
  rerender({ state: { ...s }, on: true })
  expect(make).toHaveBeenCalledTimes(first) // nothing asked twice
})

test('nothing is made while spoken announcements are off', () => {
  const make = vi.fn(() => Promise.resolve(null))
  renderHook(() => useSpeechesAhead(defaultState(newId), false, make))
  expect(make).not.toHaveBeenCalled()
})
