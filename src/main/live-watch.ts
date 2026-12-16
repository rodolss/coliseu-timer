import type { Command } from '@shared/commands'
import type { Championship, Tv } from '@shared/model'

/** What the watch needs to know about an open window: that it exists, and whether it has a picture (a minimized one has none). */
export interface LiveSource {
  id: string
  hasPicture: boolean
}

interface Options {
  championships: () => Championship[]
  /** Screens may have a window shared on them too. */
  tvs?: () => Tv[]
  sources: () => Promise<LiveSource[]>
  dispatch: (cmd: Command) => void
}

/**
 * Takes a live window off the TV when it is closed or minimized: the TV goes back to its timer.
 * It must be missing twice in a row, so a window that blinks (a browser reloading) stays.
 */
export function createLiveWatch({ championships, tvs = () => [], sources, dispatch }: Options) {
  const misses = new Map<string, number>()
  return {
    async check(): Promise<void> {
      const live: { id: string; window: string; off: Command }[] = [
        ...championships().flatMap((c) => (c.liveWindow ? [{ id: c.id, window: c.liveWindow, off: { type: 'championship/setLive', id: c.id, source: null } as const }] : [])),
        ...tvs().flatMap((t) => (t.liveWindow ? [{ id: t.id, window: t.liveWindow, off: { type: 'tv/setLive', ids: [t.id], source: null } as Command }] : []))
      ]
      if (live.length === 0) {
        misses.clear()
        return
      }
      const found = new Map((await sources()).map((s) => [s.id, s]))
      for (const { id, window, off } of live) {
        const key = `${id}|${window}`
        if (found.get(window)?.hasPicture) {
          misses.delete(key)
          continue
        }
        const count = (misses.get(key) ?? 0) + 1
        if (count >= 2) {
          misses.delete(key)
          dispatch(off)
        } else misses.set(key, count)
      }
    }
  }
}
