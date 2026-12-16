import type { AppState, Championship } from './model'
import { tickTimer } from './timer'

/** Brings timers up to `now` and takes prints whose time is over off the TV. */
export function tickState(state: AppState, now: number): AppState {
  let changed = false
  const championships = state.championships.map((c) => {
    let next: Championship = c
    const timer = tickTimer(c.timer, now)
    if (timer !== c.timer) next = { ...next, timer }
    const shares = c.shares.filter((s) => s.kind !== 'print' || s.until === null || now < s.until)
    if (shares.length !== c.shares.length) next = { ...next, shares }
    if (next !== c) changed = true
    return next
  })
  return changed ? { ...state, championships } : state
}
