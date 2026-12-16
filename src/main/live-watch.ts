import type { Command, ShareTarget } from '@shared/commands'
import type { Championship, Tv } from '@shared/model'
import { shareKey, type Share } from '@shared/share'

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
      const owners: { id: string; target: ShareTarget; shares: Share[] }[] = [
        ...championships().map((c) => ({ id: c.id, target: { championship: c.id }, shares: c.shares })),
        ...tvs().map((t) => ({ id: t.id, target: { tvs: [t.id] }, shares: t.shares }))
      ]
      const live = owners.flatMap((o) => o.shares.flatMap((s) => (s.kind === 'live' ? [{ ...o, share: s }] : [])))
      if (live.length === 0) {
        misses.clear()
        return
      }
      const found = new Map((await sources()).map((s) => [s.id, s]))
      for (const { id, target, share } of live) {
        const key = `${id}|${share.source}`
        if (found.get(share.source)?.hasPicture) {
          misses.delete(key)
          continue
        }
        const count = (misses.get(key) ?? 0) + 1
        if (count >= 2) {
          misses.delete(key)
          dispatch({ type: 'share/remove', target, key: shareKey(share) })
        } else misses.set(key, count)
      }
    }
  }
}
