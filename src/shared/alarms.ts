import type { AppState, Championship } from './model'
import { remainingAt } from './timer'

/** How long the alarm sounds when a timer crosses zero into overtime. */
export const OVERTIME_ALARM_MS = 8000

export function shouldAlarm(c: Championship, now: number): boolean {
  const t = c.timer
  if (t.status === 'finished') return !t.acknowledged
  if (t.status !== 'running' || !t.overtimeEnabled) return false
  const remaining = remainingAt(t, now)
  return remaining <= 0 && remaining > -OVERTIME_ALARM_MS
}

export function activeAlarms(championships: Championship[], now: number, onlyIds?: Set<string>): Championship[] {
  return championships.filter((c) => (!onlyIds || onlyIds.has(c.id)) && shouldAlarm(c, now))
}

export function isPauseAllActive(state: AppState): boolean {
  return state.championships.some((c) => c.pausedByPauseAll)
}

/**
 * Which championships a TV window should sound. The panel always sounds every alarm on its own
 * output, so a TV only adds its alarms when it plays on a different output, and a championship
 * mirrored on several TVs sharing one output sounds once (on the first of them). Without this,
 * the default setup (everything on the Windows default output) plays the same alarm 2–3 times,
 * a few hundred milliseconds apart.
 *
 * `deviceKey` maps an output id to the real device behind it ('' = Windows default).
 */
export function tvAlarmIds(state: AppState, tvId: string, deviceKey: (id: string) => string = (id) => id): Set<string> {
  const index = state.tvs.findIndex((t) => t.id === tvId)
  const tv = state.tvs[index]
  if (!tv || !tv.alarmOnTv) return new Set()
  const output = deviceKey(tv.audioDeviceId)
  if (output === deviceKey(state.settings.panelAudioDeviceId)) return new Set()
  const earlier = state.tvs.slice(0, index).filter((t) => t.alarmOnTv && deviceKey(t.audioDeviceId) === output)
  const ids = new Set<string>()
  for (const id of tv.slots) {
    if (id && !earlier.some((t) => t.slots.includes(id))) ids.add(id)
  }
  return ids
}
