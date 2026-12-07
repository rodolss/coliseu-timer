import type { Bounds } from './displays'
import type { AppState, Championship } from './model'

/** Most rows the widget shows (it sits over the desktop: it must stay small). */
export const WIDGET_MAX_ROWS = 6

/** Gap between the widget and the corner of the screen when it is in its usual place. */
const CORNER_MARGIN = 12

/**
 * Where the organizer left the widget. `y` is its top edge when `anchor` is 'top' and its bottom
 * edge when 'bottom': the widget grows away from that edge as championships are added.
 */
export interface WidgetPlace {
  x: number
  y: number
  anchor: 'top' | 'bottom'
}

const isStarted = (c: Championship): boolean => c.startedAt !== null || c.timer.status !== 'ready'

/**
 * The championships the desktop widget shows: every one not ended. The started ones (running,
 * paused or waiting for the end to be confirmed) come first, so the row limit never hides a
 * running timer; the ready ones follow.
 */
export function widgetChampionships(state: AppState): Championship[] {
  const open = state.championships.filter((c) => !c.ended)
  return [...open.filter(isStarted), ...open.filter((c) => !isStarted(c))]
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max))

/**
 * The widget window's bounds: in its usual corner above the Windows clock, or where the organizer
 * left it, always whole inside the main screen's work area (a place saved on a bigger screen, or a
 * widget that grew past an edge, is pulled back in).
 */
export function widgetBounds(place: WidgetPlace | null, size: { width: number; height: number }, workArea: Bounds): Bounds {
  const { width, height } = size
  const x = place ? place.x : workArea.x + workArea.width - width - CORNER_MARGIN
  const top = !place ? workArea.y + workArea.height - height - CORNER_MARGIN : place.anchor === 'top' ? place.y : place.y - height
  return {
    x: clamp(x, workArea.x, workArea.x + workArea.width - width),
    y: clamp(top, workArea.y, workArea.y + workArea.height - height),
    width,
    height
  }
}

/** The place to remember for a widget dropped here: held by the edge nearer the screen's edge. */
export function widgetPlaceAt(bounds: Bounds, workArea: Bounds): WidgetPlace {
  const lowerHalf = bounds.y + bounds.height / 2 > workArea.y + workArea.height / 2
  return lowerHalf ? { x: bounds.x, y: bounds.y + bounds.height, anchor: 'bottom' } : { x: bounds.x, y: bounds.y, anchor: 'top' }
}

/** Pixel size of the widget for this many rows. */
export function widgetSize(rows: number): { width: number; height: number } {
  const n = Math.max(1, Math.min(rows, WIDGET_MAX_ROWS))
  // Rows of 56 px with a 6 px gap, inside 16 px of margin all round: the shadow and the rounded
  // corners need that room, or the window's edge would cut them straight.
  return { width: 332, height: 32 + n * 56 + (n - 1) * 6 }
}
