import type { Bounds } from '@shared/displays'
import { widgetBounds, widgetPlaceAt, type WidgetPlace } from '@shared/widget'

/** How often the widget catches up with the cursor while it is dragged (about 60 times a second). */
const FRAME_MS = 16

export interface WidgetDragDeps {
  /** Where the mouse is, in screen coordinates. */
  cursor(): { x: number; y: number }
  /** The widget window's bounds, or null when there is no widget. */
  getBounds(): Bounds | null
  setPosition(x: number, y: number): void
  /** The main screen's work area: the widget never leaves it. */
  workArea(): Bounds
  /** The widget was let go here: remember it. */
  onDrop(place: WidgetPlace): void
  /** Calls fn every ms milliseconds; returns how to stop. */
  every(fn: () => void, ms: number): () => void
}

export interface WidgetDrag {
  start(): void
  end(): void
  /** Stops without remembering the place (the widget went away mid-drag). */
  cancel(): void
  dragging(): boolean
}

/**
 * Drags the desktop widget. Its page only says when the drag starts and ends; the window follows
 * the cursor from here, because Windows does not always tell a window that never takes the focus
 * where the mouse went once the cursor slips off it.
 */
export function createWidgetDrag(deps: WidgetDragDeps): WidgetDrag {
  let stop: (() => void) | null = null
  let grab = { x: 0, y: 0 }

  function follow(): void {
    const bounds = deps.getBounds()
    if (!bounds) return cancel()
    const cursor = deps.cursor()
    const place: WidgetPlace = { x: cursor.x - grab.x, y: cursor.y - grab.y, anchor: 'top' }
    const next = widgetBounds(place, bounds, deps.workArea())
    if (next.x !== bounds.x || next.y !== bounds.y) deps.setPosition(next.x, next.y)
  }

  function cancel(): void {
    stop?.()
    stop = null
  }

  return {
    start() {
      if (stop) return
      const bounds = deps.getBounds()
      if (!bounds) return
      const cursor = deps.cursor()
      grab = { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
      stop = deps.every(follow, FRAME_MS)
    },
    end() {
      if (!stop) return
      follow()
      cancel()
      const bounds = deps.getBounds()
      if (bounds) deps.onDrop(widgetPlaceAt(bounds, deps.workArea()))
    },
    cancel,
    dragging: () => stop !== null
  }
}
