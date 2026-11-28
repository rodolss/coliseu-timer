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
