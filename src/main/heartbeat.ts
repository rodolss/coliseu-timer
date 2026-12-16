/** How often the TVs' process is asked whether it still answers. */
export const HEARTBEAT_MS = 5_000
/** How long an unanswered ask means it hangs. */
export const HEARTBEAT_TIMEOUT_MS = 10_000

interface Deps {
  now: () => number
  /** Runs fn after ms; returns a cancel. */
  schedule: (fn: () => void, ms: number) => () => void
  /** Asks the page something trivial; settles when it answers (fails if it is gone). */
  ping: () => Promise<unknown>
  /** It stopped answering. Called once. */
  onDead: () => void
}

/**
 * Notices the TVs' shared process hanging. Electron only reports a hang when a window misses an
 * input event, and the TVs get none (the mouse is kept off them), so the main process asks the page
 * itself every few seconds. A failed ask is not a hang: a page that is gone is seen as a crash.
 */
export function createHeartbeat({ now, schedule, ping, onDead }: Deps) {
  let sentAt: number | null = null
  let cancel: (() => void) | null = null
  let stopped = false

  const tick = (): void => {
    if (stopped) return
    if (sentAt !== null) {
      if (now() - sentAt >= HEARTBEAT_TIMEOUT_MS) {
        stopped = true
        onDead()
        return
      }
    } else {
      const sent = now()
      sentAt = sent
      const answered = (): void => {
        if (sentAt === sent) sentAt = null
      }
      ping().then(answered, answered)
    }
    cancel = schedule(tick, HEARTBEAT_MS)
  }

  return {
    start(): void {
      if (stopped || cancel) return
      cancel = schedule(tick, HEARTBEAT_MS)
    },
    stop(): void {
      stopped = true
      cancel?.()
      cancel = null
    }
  }
}
