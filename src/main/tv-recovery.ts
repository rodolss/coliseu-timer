/** How long after a crash the TVs are reopened. */
const RESTART_MS = 2000
/** More crashes than this within WINDOW_MS and the TVs are left closed. */
const MAX_CRASHES = 3
const WINDOW_MS = 5 * 60_000
/** A process that does not answer for this long is killed (and then reopened like a crash). */
const UNRESPONSIVE_MS = 10_000

export interface TvRecoveryDeps {
  now: () => number
  schedule: (fn: () => void, ms: number) => () => void
  /** Closes every TV window, the widget and the host, and opens them again. */
  restart: () => void
  notify: (kind: 'reopened' | 'gave-up') => void
}

/**
 * The TVs and the widget share one process: if it crashes, every one of their windows goes blank at
 * once. They are reopened by themselves shortly after (meanwhile the panel sounds their alarms). A
 * process that keeps crashing is left alone after a few tries, and the organizer is told to restart
 * the program. One that hangs is killed, which then counts as a crash.
 */
export function createTvRecovery({ now, schedule, restart, notify }: TvRecoveryDeps) {
  let crashes: number[] = []
  let pending: (() => void) | null = null
  let gaveUp = false
  let hang: (() => void) | null = null

  return {
    /** A window of the TVs' process says the process is gone (every window says it, once each). */
    crashed(): void {
      hang?.()
      hang = null
      if (pending || gaveUp) return
      const at = now()
      crashes = [...crashes.filter((t) => at - t < WINDOW_MS), at]
      if (crashes.length > MAX_CRASHES) {
        gaveUp = true
        notify('gave-up')
        return
      }
      pending = schedule(() => {
        pending = null
        restart()
        notify('reopened')
      }, RESTART_MS)
    },

    /** A window stopped answering: if it still does not after a while, the process is killed. */
    unresponsive(kill: () => void): void {
      if (hang || gaveUp) return
      hang = schedule(() => {
        hang = null
        kill()
      }, UNRESPONSIVE_MS)
    },

    responsive(): void {
      hang?.()
      hang = null
    }
  }
}

export type TvRecovery = ReturnType<typeof createTvRecovery>
