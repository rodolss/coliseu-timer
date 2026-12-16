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

/** A fake clock for the request deadline. */
function clock() {
  let time = 0
  let tasks: { at: number; fn: () => void; cancelled: boolean }[] = []
  const schedule = (fn: () => void, ms: number) => {
    const task = { at: time + ms, fn, cancelled: false }
    tasks.push(task)
    return () => {
      task.cancelled = true
    }
  }
  const advance = (ms: number) => {
    time += ms
    for (const task of tasks.filter((t) => !t.cancelled && t.at <= time)) {
      task.cancelled = true
      task.fn()
    }
    tasks = tasks.filter((t) => !t.cancelled)
  }
  return { schedule, advance }
}

test('the page is matched however Windows writes the drive letter of its path', async () => {
  const ours = 'file:///c:/app/index.html?view=tv&id=a'
  const chromium = 'file:///C:/app/index.html?view=tv&id=a'
  const queue = createOpenQueue<string>()
  queue.ready(vi.fn())
  const asked = queue.request('tv:a', ours, { frame: false })
  expect(queue.handleOpen({ url: chromium, frameName: 'tv:a' }).action).toBe('allow')
  expect(queue.created('win-a', { url: chromium, frameName: 'tv:a' })).toBe(true)
  await expect(asked).resolves.toBe('win-a')
})

test('a request that never gets its window is dropped after 20 s, and can be asked again', async () => {
  const { schedule, advance } = clock()
  const queue = createOpenQueue<string>({ schedule })
  const open = vi.fn()
  queue.ready(open)
  const asked = queue.request('tv:a', A, {})
  const failed = vi.fn()
  asked.catch(failed)
  advance(19_999)
  await Promise.resolve()
  expect(failed).not.toHaveBeenCalled()
  advance(1)
  await expect(asked).rejects.toThrow()
  expect(queue.handleOpen({ url: A, frameName: 'tv:a' })).toEqual({ action: 'deny' })
  // A window that shows up after its request was dropped is not taken (the caller closes it).
  expect(queue.created('late-win', { url: A, frameName: 'tv:a' })).toBe(false)
  void queue.request('tv:a', A, {}).catch(() => undefined)
  expect(open).toHaveBeenCalledTimes(2)
})

test('a request that gets its window in time is not dropped later', async () => {
  const { schedule, advance } = clock()
  const queue = createOpenQueue<string>({ schedule })
  queue.ready(vi.fn())
  const asked = queue.request('tv:a', A, {})
  queue.handleOpen({ url: A, frameName: 'tv:a' })
  queue.created('win-a', { url: A, frameName: 'tv:a' })
  advance(60_000)
  await expect(asked).resolves.toBe('win-a')
})
