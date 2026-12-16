import { expect, test, vi } from 'vitest'
import { createHeartbeat } from './heartbeat'

/** A fake clock: scheduled functions run when the time is advanced past them (answers settle in between). */
function setup(ping: () => Promise<unknown>) {
  let time = 0
  let tasks: { at: number; fn: () => void; cancelled: boolean }[] = []
  const onDead = vi.fn()
  const pinged = vi.fn(ping)
  const heartbeat = createHeartbeat({
    now: () => time,
    schedule: (fn, ms) => {
      const task = { at: time + ms, fn, cancelled: false }
      tasks.push(task)
      return () => {
        task.cancelled = true
      }
    },
    ping: pinged,
    onDead
  })
  const advance = async (ms: number) => {
    const until = time + ms
    for (;;) {
      const next = tasks.filter((t) => !t.cancelled && t.at <= until).sort((a, b) => a.at - b.at)[0]
      if (!next) break
      tasks = tasks.filter((t) => t !== next)
      time = next.at
      next.fn()
      await new Promise((r) => setImmediate(r))
    }
    time = until
  }
  return { heartbeat, onDead, pinged, advance }
}

test('a page that keeps answering is never declared dead', async () => {
  const { heartbeat, onDead, pinged, advance } = setup(() => Promise.resolve(0))
  heartbeat.start()
  await advance(120_000)
  expect(pinged.mock.calls.length).toBeGreaterThanOrEqual(20)
  expect(onDead).not.toHaveBeenCalled()
})

test('a page that stops answering is declared dead 10 s after the unanswered ping, once', async () => {
  const { heartbeat, onDead, advance } = setup(() => new Promise(() => undefined))
  heartbeat.start()
  await advance(5_000) // first ping, never answered
  await advance(9_999)
  expect(onDead).not.toHaveBeenCalled()
  await advance(1)
  expect(onDead).toHaveBeenCalledTimes(1)
  await advance(60_000)
  expect(onDead).toHaveBeenCalledTimes(1)
})

test('a ping that fails (the page is gone or reloading) is not a hang: the crash is seen elsewhere', async () => {
  const { heartbeat, onDead, advance } = setup(() => Promise.reject(new Error('gone')))
  heartbeat.start()
  await advance(60_000)
  expect(onDead).not.toHaveBeenCalled()
})

test('stop ends the pings', async () => {
  const { heartbeat, onDead, pinged, advance } = setup(() => new Promise(() => undefined))
  heartbeat.start()
  await advance(5_000)
  heartbeat.stop()
  await advance(60_000)
  expect(pinged).toHaveBeenCalledTimes(1)
  expect(onDead).not.toHaveBeenCalled()
})
