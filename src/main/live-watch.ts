import type { Command } from '@shared/commands'
import type { Championship } from '@shared/model'

/** What the watch needs to know about an open window: that it exists, and whether it has a picture (a minimized one has none). */
export interface LiveSource {
  id: string
  hasPicture: boolean
}

interface Options {
  championships: () => Championship[]
  sources: () => Promise<LiveSource[]>
  dispatch: (cmd: Command) => void
}

/**
 * Takes a live window off the TV when it is closed or minimized: the TV goes back to its timer.
 * It must be missing twice in a row, so a window that blinks (a browser reloading) stays.
 */
export function createLiveWatch({ championships, sources, dispatch }: Options) {
  const misses = new Map<string, number>()
  return {
    async check(): Promise<void> {
      const live = championships().filter((c) => c.liveWindow !== null)
      if (live.length === 0) {
        misses.clear()
        return
      }
      const found = new Map((await sources()).map((s) => [s.id, s]))
      for (const c of live) {
        const key = `${c.id}|${c.liveWindow}`
        if (found.get(c.liveWindow!)?.hasPicture) {
          misses.delete(key)
          continue
        }
        const count = (misses.get(key) ?? 0) + 1
        if (count >= 2) {
          misses.delete(key)
          dispatch({ type: 'championship/setLive', id: c.id, source: null })
        } else misses.set(key, count)
      }
    }
  }
}
