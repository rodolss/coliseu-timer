export type TimerStatus = 'ready' | 'running' | 'paused' | 'finished'

export interface TimerState {
  configuredDurationMs: number
  remainingMs: number
  endAt: number | null
  status: TimerStatus
  acknowledged: boolean
  overtimeEnabled: boolean
  overtimeDurationMs: number
}

export interface OvertimeOptions {
  overtimeEnabled: boolean
  overtimeDurationMs: number
}

export function createTimer(durationMs: number, opts: OvertimeOptions): TimerState {
  const duration = Math.max(0, Math.floor(durationMs))
  return {
    configuredDurationMs: duration,
    remainingMs: duration,
    endAt: null,
    status: 'ready',
    acknowledged: false,
    overtimeEnabled: opts.overtimeEnabled,
    overtimeDurationMs: Math.max(0, Math.floor(opts.overtimeDurationMs))
  }
}

/**
 * Lowest value the countdown may reach before the timer is finished. Without overtime there is no
 * floor: past zero the clock keeps counting (negative) while the players report their results,
 * until the organizer starts the next round.
 */
export function floorMs(t: TimerState): number {
  if (!t.overtimeEnabled) return -Infinity
  return t.overtimeDurationMs > 0 ? -t.overtimeDurationMs : 0
}

/** No overtime and past zero: the round is over and the store is waiting for the results. */
export function isWaitingResults(t: TimerState, now: number): boolean {
  return !t.overtimeEnabled && (t.status === 'running' || t.status === 'paused') && remainingAt(t, now) < 0
}

export function remainingAt(t: TimerState, now: number): number {
  if (t.status === 'running' && t.endAt !== null) return Math.max(t.endAt - now, floorMs(t))
  return t.remainingMs
}

export function isInOvertime(t: TimerState, now: number): boolean {
  return remainingAt(t, now) < 0
}

export function tickTimer(t: TimerState, now: number): TimerState {
  if (t.status !== 'running' || t.endAt === null) return t
  const floor = floorMs(t)
  if (t.endAt - now > floor) return t
  return { ...t, remainingMs: floor, endAt: null, status: 'finished', acknowledged: false }
}

export function startTimer(t: TimerState, now: number): TimerState {
  if (t.status === 'running' || t.status === 'finished') return t
  if (t.remainingMs <= floorMs(t)) return t
  return { ...t, endAt: now + t.remainingMs, status: 'running', acknowledged: false }
}

export function pauseTimer(t: TimerState, now: number): TimerState {
  const ticked = tickTimer(t, now)
  if (ticked.status !== 'running') return ticked
  return { ...ticked, remainingMs: remainingAt(ticked, now), endAt: null, status: 'paused' }
}

export function toggleTimer(t: TimerState, now: number): TimerState {
  return t.status === 'running' ? pauseTimer(t, now) : startTimer(t, now)
}

export function addTime(t: TimerState, ms: number, now: number): TimerState {
  const amount = Math.max(0, Math.floor(ms))
  if (amount === 0) return t
  const current = tickTimer(t, now)
  if (current.status === 'finished') {
    return {
      ...current,
      configuredDurationMs: amount,
      remainingMs: amount,
      endAt: null,
      status: 'paused',
      acknowledged: true
    }
  }
  return {
    ...current,
    configuredDurationMs: current.configuredDurationMs + amount,
    remainingMs: current.remainingMs + amount,
    endAt: current.endAt === null ? null : current.endAt + amount
  }
}

export function resetTimer(t: TimerState, durationMs: number): TimerState {
  const duration = Math.max(0, Math.floor(durationMs))
  return {
    ...t,
    configuredDurationMs: duration,
    remainingMs: duration,
    endAt: null,
    status: 'ready',
    acknowledged: false
  }
}

export function acknowledgeTimer(t: TimerState): TimerState {
  return t.status === 'finished' && !t.acknowledged ? { ...t, acknowledged: true } : t
}
