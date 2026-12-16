import { expect, test, vi } from 'vitest'
import type { Championship, Tv } from '@shared/model'
import { createLiveWatch, type LiveSource } from './live-watch'

const champ = (id: string, liveWindow: string | null) => ({ id, liveWindow }) as Championship
const open = (id: string): LiveSource => ({ id, hasPicture: true })

function setup(initial: Championship[], sources: LiveSource[]) {
  const state = { championships: initial, sources }
  const dispatch = vi.fn()
  const watch = createLiveWatch({ championships: () => state.championships, sources: async () => state.sources, dispatch })
  return { state, dispatch, watch }
}

test('a window that is still open stays on the TV', async () => {
  const { dispatch, watch } = setup([champ('c1', 'w1')], [open('w1')])
  await watch.check()
  await watch.check()
  expect(dispatch).not.toHaveBeenCalled()
})

test('a window that is gone leaves the TV (and the timer comes back) after two checks in a row', async () => {
  const { dispatch, watch } = setup([champ('c1', 'w1')], [])
  await watch.check()
  expect(dispatch).not.toHaveBeenCalled() // one miss may be a blink
  await watch.check()
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/setLive', id: 'c1', source: null })
})

test('a minimized window (no picture) leaves the TV too', async () => {
  const { dispatch, watch } = setup([champ('c1', 'w1')], [{ id: 'w1', hasPicture: false }])
  await watch.check()
  await watch.check()
  expect(dispatch).toHaveBeenCalledWith({ type: 'championship/setLive', id: 'c1', source: null })
})

test('a blink that comes back does not count', async () => {
  const { state, dispatch, watch } = setup([champ('c1', 'w1')], [])
  await watch.check()
  state.sources = [open('w1')]
  await watch.check()
  state.sources = []
  await watch.check()
  expect(dispatch).not.toHaveBeenCalled()
})

test('nothing live means nothing is asked of Windows', async () => {
  const sources = vi.fn(async () => [])
  const watch = createLiveWatch({ championships: () => [champ('c1', null)], sources, dispatch: vi.fn() })
  await watch.check()
  expect(sources).not.toHaveBeenCalled()
})

test('a closed window leaves a screen it was shared on', async () => {
  const dispatch = vi.fn()
  const tvs = [{ id: 't1', liveWindow: 'w1' }, { id: 't2', liveWindow: 'w2' }]
  const watch = createLiveWatch({ championships: () => [], tvs: () => tvs as Tv[], sources: async () => [open('w2')], dispatch })
  await watch.check()
  await watch.check()
  expect(dispatch.mock.calls).toEqual([[{ type: 'tv/setLive', ids: ['t1'], source: null }]])
})
