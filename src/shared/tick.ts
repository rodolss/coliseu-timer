import type { AppState } from './model'
import { tickTimer } from './timer'

export function tickState(state: AppState, now: number): AppState {
  let changed = false
  const championships = state.championships.map((c) => {
    const timer = tickTimer(c.timer, now)
    if (timer === c.timer) return c
    changed = true
    return { ...c, timer }
  })
  return changed ? { ...state, championships } : state
}
