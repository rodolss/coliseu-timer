import { renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { championshipInputFromPreset } from '@shared/commands'
import { applyClosing as applyCommand } from '@shared/test-start'
import type { AppState } from '@shared/model'
import { defaultState } from '@shared/persistence'
import { tickState } from '@shared/tick'
import type { AlarmProgress } from './AlarmPlayer'
import { useAnnouncements } from './useAnnouncements'

let n = 0
const newId = () => `id${++n}`
const MIN = 60_000

function onePiece(over: Record<string, unknown> = {}): AppState {
  const base = defaultState(newId)
  const p = base.presets.find((x) => x.name === 'ONE PIECE')!
  return applyCommand(base, { type: 'championship/create', input: { ...championshipInputFromPreset(p), name: 'Standard', durationMs: MIN, overtimeEnabled: false, ...over } }, 0, newId)
}

function setup(initial: AppState, now: number) {
  const say = vi.fn<(ssml: string, volume: number) => void>()
  const props = { state: initial, now, progress: new Map<string, AlarmProgress>() as ReadonlyMap<string, AlarmProgress> }
  const hook = renderHook((p: typeof props) => useAnnouncements(p.state, p.now, { enabled: true, audible: () => true, progress: p.progress, say }), {
    initialProps: props
  })
  return { say, rerender: (p: Partial<typeof props>) => hook.rerender({ ...props, ...p }) }
}

test('a round started while the program is open is announced once, in the game\'s words', () => {
  const s = onePiece()
  const id = s.championships[0]!.id
  const { say, rerender } = setup(s, 0)
  const started = applyCommand(s, { type: 'timer/toggle', id }, 1000, newId)
  rerender({ state: started, now: 1000 })
  rerender({ state: started, now: 2000 })
  expect(say).toHaveBeenCalledTimes(1)
  expect(say.mock.calls[0]![0]).toContain('rodada 1!')
  expect(say.mock.calls[0]![0]).toContain('<voice name="Microsoft Mark">One Piece</voice>')
})

test('what was already going on when the program opened is not announced', () => {
  const s = onePiece()
  const started = applyCommand(s, { type: 'timer/toggle', id: s.championships[0]!.id }, 1000, newId)
  const { say, rerender } = setup(started, 2000)
  rerender({ state: started, now: 3000 })
  expect(say).not.toHaveBeenCalled()
})

test('time over: "report the results" comes after the alarm of that moment has played', () => {
  const s = onePiece()
  const id = s.championships[0]!.id
  const started = applyCommand(s, { type: 'timer/toggle', id }, 0, newId)
  const { say, rerender } = setup(started, 500)
  const over = tickState(started, MIN + 1000)
  rerender({ state: over, now: MIN + 1000, progress: new Map([[`${id}:timeUp`, { played: 1, plays: 2, done: false }]]) })
  expect(say).not.toHaveBeenCalled()
  rerender({ state: over, now: MIN + 4000, progress: new Map([[`${id}:timeUp`, { played: 2, plays: 2, done: true }]]) })
  expect(say).toHaveBeenCalledTimes(1)
  expect(say.mock.calls[0]![0]).toContain('Reportem os resultados.')
})

test('turned off, or not for this window: nothing is said', () => {
  const s = onePiece()
  const started = applyCommand(s, { type: 'timer/toggle', id: s.championships[0]!.id }, 1000, newId)
  const say = vi.fn()
  const { rerender } = renderHook(
    (p: { state: AppState; now: number }) => useAnnouncements(p.state, p.now, { enabled: false, audible: () => true, progress: new Map(), say }),
    { initialProps: { state: s, now: 0 } }
  )
  rerender({ state: started, now: 1000 })
  expect(say).not.toHaveBeenCalled()
})
