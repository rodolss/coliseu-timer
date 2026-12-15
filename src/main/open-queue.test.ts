import { expect, test, vi } from 'vitest'
import { createOpenQueue } from './open-queue'

const A = 'file:///app/index.html?view=tv&id=a'
const B = 'file:///app/index.html?view=tv&id=b'

test('nothing opens before the host is ready; queued requests open once it is', () => {
  const queue = createOpenQueue<string>()
  const open = vi.fn()
  void queue.request('tv:a', A, {})
  queue.ready(open)
  expect(open.mock.calls).toEqual([[A, 'tv:a']])
  void queue.request('tv:b', B, {})
  expect(open.mock.calls).toEqual([
    [A, 'tv:a'],
    [B, 'tv:b']
  ])
})

test('only a pending name with its exact url is allowed, with its options', () => {
  const queue = createOpenQueue<string>()
  queue.ready(vi.fn())
  void queue.request('tv:a', A, { frame: false, skipTaskbar: true })
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' })).toEqual({ action: 'allow', overrideBrowserWindowOptions: { frame: false, skipTaskbar: true } })
})

test('anything else is denied', () => {
  const queue = createOpenQueue<string>()
  queue.ready(vi.fn())
  void queue.request('tv:a', A, {})
  expect(queue.handleOpen({ url: B, frameName: 'tv:a' })).toEqual({ action: 'deny' })
  expect(queue.handleOpen({ url: A, frameName: 'tv:zzz' })).toEqual({ action: 'deny' })
  expect(queue.handleOpen({ url: 'https://example.com/', frameName: '' })).toEqual({ action: 'deny' })
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' }).action).toBe('allow')
  // The same request cannot open a second window.
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' })).toEqual({ action: 'deny' })
  queue.created('win-a', { url: A, frameName: 'tv:a' })
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' })).toEqual({ action: 'deny' })
})

test('a repeated request while pending returns the same promise and opens once', () => {
  const queue = createOpenQueue<string>()
  const open = vi.fn()
  queue.ready(open)
  const first = queue.request('tv:a', A, {})
  const again = queue.request('tv:a', A, {})
  expect(again).toBe(first)
  expect(open).toHaveBeenCalledTimes(1)
})

test('created resolves the request with the window', async () => {
  const queue = createOpenQueue<string>()
  queue.ready(vi.fn())
  const asked = queue.request('tv:a', A, {})
  queue.handleOpen({ url: A, frameName: 'tv:a' })
  queue.created('win-a', { url: A, frameName: 'tv:a' })
  await expect(asked).resolves.toBe('win-a')
})

test('reset drops pending requests (they never resolve) and needs ready again', async () => {
  const queue = createOpenQueue<string>()
  const before = vi.fn()
  queue.ready(before)
  const dropped = vi.fn()
  void queue.request('tv:a', A, {}).then(dropped)
  queue.reset()
  queue.created('late-win', { url: A, frameName: 'tv:a' })
  await Promise.resolve()
  expect(dropped).not.toHaveBeenCalled()
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' })).toEqual({ action: 'deny' })
  void queue.request('tv:b', B, {})
  expect(before).toHaveBeenCalledTimes(1)
  const after = vi.fn()
  queue.ready(after)
  expect(after.mock.calls).toEqual([[B, 'tv:b']])
})
