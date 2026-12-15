import { expect, test, vi } from 'vitest'
import { createTvRecovery } from './tv-recovery'

/** A fake clock: scheduled functions run when the time is advanced past them. */
function setup() {
  let time = 0
  let tasks: { at: number; fn: () => void; cancelled: boolean }[] = []
  const restart = vi.fn()
  const notify = vi.fn()
  const recovery = createTvRecovery({
    now: () => time,
    schedule: (fn, ms) => {
      const task = { at: time + ms, fn, cancelled: false }
      tasks.push(task)
      return () => {
        task.cancelled = true
      }
    },
    restart,
    notify
  })
  const advance = (ms: number) => {
    const until = time + ms
    for (;;) {
      const next = tasks.filter((t) => !t.cancelled && t.at <= until).sort((a, b) => a.at - b.at)[0]
      if (!next) break
      tasks = tasks.filter((t) => t !== next)
      time = next.at
      next.fn()
    }
    time = until
  }
  return { recovery, restart, notify, advance }
}

test('many windows reporting the same crash restart once, after 2000 ms, then say reopened', () => {
  const { recovery, restart, notify, advance } = setup()
  for (let i = 0; i < 8; i++) recovery.crashed()
  advance(1999)
  expect(restart).not.toHaveBeenCalled()
  advance(1)
  expect(restart).toHaveBeenCalledTimes(1)
  expect(notify.mock.calls).toEqual([['reopened']])
})

test('a fourth crash within 5 minutes gives up: no restart, says gave-up', () => {
  const { recovery, restart, notify, advance } = setup()
  for (let i = 0; i < 3; i++) {
    recovery.crashed()
    advance(60_000)
  }
  expect(restart).toHaveBeenCalledTimes(3)
  recovery.crashed()
  advance(60_000)
  expect(restart).toHaveBeenCalledTimes(3)
  expect(notify.mock.calls).toEqual([['reopened'], ['reopened'], ['reopened'], ['gave-up']])
  // Once given up, it stays given up (the organizer is told to restart the program).
  recovery.crashed()
  advance(600_000)
  expect(restart).toHaveBeenCalledTimes(3)
  expect(notify).toHaveBeenCalledTimes(4)
})

test('crashes more than 5 minutes apart keep being recovered', () => {
  const { recovery, restart, notify, advance } = setup()
  for (let i = 0; i < 6; i++) {
    recovery.crashed()
    advance(5 * 60_000 + 1000)
  }
  expect(restart).toHaveBeenCalledTimes(6)
  expect(notify.mock.calls.every(([kind]) => kind === 'reopened')).toBe(true)
})

test('unresponsive for 10 s is killed; responsive before that is not', () => {
  const { recovery, advance } = setup()
  const spared = vi.fn()
  recovery.unresponsive(spared)
  advance(9_000)
  recovery.responsive()
  advance(60_000)
  expect(spared).not.toHaveBeenCalled()

  const killed = vi.fn()
  recovery.unresponsive(killed)
  recovery.unresponsive(killed)
  advance(9_999)
  expect(killed).not.toHaveBeenCalled()
  advance(1)
  expect(killed).toHaveBeenCalledTimes(1)
})

test('a crash while a restart is scheduled does not schedule another', () => {
  const { recovery, restart, notify, advance } = setup()
  recovery.crashed()
  advance(1000)
  recovery.crashed()
  advance(1000)
  expect(restart).toHaveBeenCalledTimes(1)
  advance(5000)
  expect(restart).toHaveBeenCalledTimes(1)
  expect(notify.mock.calls).toEqual([['reopened']])
})
