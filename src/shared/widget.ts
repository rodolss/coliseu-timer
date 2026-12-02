import type { AppState, Championship } from './model'

/** Most rows the widget shows (it sits over the desktop: it must stay small). */
export const WIDGET_MAX_ROWS = 6

/**
 * The championships the desktop widget shows: the ones that are on (started, running, paused or
 * waiting for the end to be confirmed). One that is only ready, or already ended, has nothing to
 * watch yet.
 */
export function widgetChampionships(state: AppState): Championship[] {
  return state.championships.filter((c) => !c.ended && (c.startedAt !== null || c.timer.status !== 'ready'))
}

/** Pixel size of the widget for this many rows. */
export function widgetSize(rows: number): { width: number; height: number } {
  const n = Math.max(1, Math.min(rows, WIDGET_MAX_ROWS))
  return { width: 300, height: 16 + n * 56 + (n - 1) * 6 }
}
