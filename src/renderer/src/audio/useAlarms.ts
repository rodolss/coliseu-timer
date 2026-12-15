import { useEffect, useMemo, useRef, useState } from 'react'
import { alarmEvents } from '@shared/alarms'
import type { Championship } from '@shared/model'
import { AlarmPlayer, type ActiveAlarm, type AlarmProgress } from './AlarmPlayer'

type PlayerLike = Pick<AlarmPlayer, 'sync' | 'setDevice' | 'retry' | 'dispose'>

/** Makes the player that sounds the alarms (tests pass a fake one). */
export type CreatePlayer = (
  onBlocked: (blocked: boolean) => void,
  onProgress: (key: string, progress: AlarmProgress | null) => void
) => PlayerLike

interface Options {
  /** The app state has loaded (until then nothing is known about what was already going on). */
  ready: boolean
  /**
   * Championships whose alarm moments count as "already happened" when the window opens.
   * Defaults to the ones this window sounds; a TV passes every championship, so the alarms it
   * starts sounding once its audio outputs are known are covered too.
   */
  seedFrom?: Championship[]
  createPlayer?: CreatePlayer
}

/**
 * Sounds every alarm moment (time up, overtime over) of the given championships, the configured
 * number of times — only moments that happen while this window is open. Moments already going on
 * when it opens (the program was restarted with rounds already over) stay silent; the TVs keep
 * flashing and "Confirmar término" is still there.
 */
export function useAlarms(
  championships: Championship[],
  now: number,
  deviceId: string,
  enabled: boolean,
  { ready, seedFrom, createPlayer = (onBlocked, onProgress) => new AlarmPlayer(undefined, onBlocked, onProgress) }: Options
): { blocked: boolean; progress: ReadonlyMap<string, AlarmProgress> } {
  const [blocked, setBlocked] = useState(false)
  // Per alarm moment (`<championship id>:timeUp|final`): which play is sounding, for the panel.
  const [progress, setProgress] = useState<ReadonlyMap<string, AlarmProgress>>(new Map())
  const playerRef = useRef<PlayerLike | null>(null)
  if (playerRef.current === null) {
    playerRef.current = createPlayer(setBlocked, (key, value) =>
      setProgress((current) => {
        const next = new Map(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      })
    )
  }
  const player = playerRef.current

  // Moments already going on when the state first loaded are not sounded. Each one leaves this set
  // when it ends, so the next time it happens (the next round) it sounds normally.
  const silenced = useRef<Set<string> | null>(null)
  const seed = seedFrom ?? championships
  if (ready && silenced.current === null) {
    silenced.current = new Set(alarmEvents(seed, now).map((e) => e.key))
  }

  const active: ActiveAlarm[] = useMemo(() => {
    const skip = silenced.current
    if (!skip) return []
    const going = new Set(alarmEvents(seed, now).map((e) => e.key))
    for (const key of skip) if (!going.has(key)) skip.delete(key)
    if (!enabled) return []
    return alarmEvents(championships, now)
      .filter((e) => !skip.has(e.key))
      .map((e) => ({ id: e.key, sound: e.sound, volume: e.volume, plays: e.plays }))
    // `ready` matters because `silenced` is filled on the render where it turns true.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [championships, seed, now, enabled, ready])
  const key = active.map((a) => `${a.id}:${JSON.stringify(a.sound)}:${a.volume}:${a.plays}`).join('|')

  useEffect(() => player.setDevice(deviceId), [player, deviceId])

  useEffect(() => {
    player.sync(active)
    // `key` captures everything in `active` that matters for playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, key])

  useEffect(() => {
    if (!blocked) return
    const unlock = () => player.retry()
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [player, blocked])

  useEffect(() => () => player.dispose(), [player])

  return { blocked, progress }
}
