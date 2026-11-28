import { useEffect, useMemo, useRef, useState } from 'react'
import { activeAlarms } from '@shared/alarms'
import type { Championship } from '@shared/model'
import { AlarmPlayer, type ActiveAlarm } from './AlarmPlayer'

type PlayerLike = Pick<AlarmPlayer, 'sync' | 'setDevice' | 'retry' | 'dispose'>

/** Plays the alarm of every given championship that should be sounding right now. */
export function useAlarms(
  championships: Championship[],
  now: number,
  deviceId: string,
  enabled: boolean,
  createPlayer: (onBlocked: (blocked: boolean) => void) => PlayerLike = (onBlocked) =>
    new AlarmPlayer(undefined, onBlocked)
): { blocked: boolean } {
  const [blocked, setBlocked] = useState(false)
  const playerRef = useRef<PlayerLike | null>(null)
  if (playerRef.current === null) playerRef.current = createPlayer(setBlocked)
  const player = playerRef.current

  const active: ActiveAlarm[] = useMemo(() => {
    if (!enabled) return []
    const unique = [...new Map(championships.map((c) => [c.id, c])).values()]
    return activeAlarms(unique, now).map((c) => ({ id: c.id, sound: c.sound, volume: c.volume }))
  }, [championships, now, enabled])
  const key = active.map((a) => `${a.id}:${JSON.stringify(a.sound)}:${a.volume}`).join('|')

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

  return { blocked }
}
