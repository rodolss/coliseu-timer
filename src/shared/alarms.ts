import type { AppState, Championship } from './model'
import { isWaitingResults, remainingAt } from './timer'

/** How long the alarm sounds when a timer crosses zero into overtime. */
export const OVERTIME_ALARM_MS = 8000

export function shouldAlarm(c: Championship, now: number): boolean {
  if (c.ended) return false
  const t = c.timer
  if (t.status === 'finished') return !t.acknowledged
  // No overtime: keep flashing until the organizer starts the next round.
  if (isWaitingResults(t, now)) return true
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

/** One moment a championship's alarm sounds: the round time is up, or the overtime is over. */
export interface AlarmEvent {
  /** Stable while the moment lasts, so a player sounds it once: `<championship id>:timeUp|final`. */
  key: string
  sound: Championship['sound']
  volume: number
  /** How many times the sound plays for this moment. */
  plays: number
}

const hasOvertime = (c: Championship): boolean => c.timer.overtimeEnabled && c.timer.overtimeDurationMs > 0

function alarmPhase(c: Championship, now: number): 'timeUp' | 'final' | null {
  if (c.ended) return null
  const t = c.timer
  if (t.status === 'finished') return t.acknowledged ? null : hasOvertime(c) ? 'final' : 'timeUp'
  if ((t.status === 'running' || t.status === 'paused') && remainingAt(t, now) < 0) return 'timeUp'
  return null
}

/** The alarm moments happening now, each with its configured number of plays (0 = silent, left out). */
export function alarmEvents(championships: Championship[], now: number): AlarmEvent[] {
  const events = new Map<string, AlarmEvent>()
  for (const c of championships) {
    const phase = alarmPhase(c, now)
    if (!phase) continue
    const plays = phase === 'final' ? c.alarmPlaysFinal : c.alarmPlaysTimeUp
    if (plays <= 0) continue
    const key = `${c.id}:${phase}`
    events.set(key, { key, sound: c.sound, volume: c.volume, plays })
  }
  return [...events.values()]
}
