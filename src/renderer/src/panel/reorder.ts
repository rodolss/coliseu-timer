/** Pure helpers for dragging TV cards into a new order. */

export interface Point {
  x: number
  y: number
}

export interface CardRect {
  id: string
  rect: { left: number; top: number; right: number; bottom: number }
}

/** The list with `id` moved to position `to` (the others shift). */
export function moveTo<T>(list: T[], item: T, to: number): T[] {
  const from = list.indexOf(item)
  if (from < 0) return list
  const out = list.slice()
  out.splice(from, 1)
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item)
  return out
}

/** The card under the pointer, if any. */
export function cardAt(point: Point, rects: CardRect[]): string | null {
  const hit = rects.find(({ rect }) => point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom)
  return hit?.id ?? null
}

/**
 * Where the dragged TV goes in the saved order. The board shows only some TVs (connected ones);
 * the dragged TV takes the place of the one it ended up on.
 */
export function tvMoveTarget(
  savedIds: string[],
  shownIds: string[],
  draggedId: string,
  finalShown: string[]
): { id: string; toIndex: number } | null {
  const position = finalShown.indexOf(draggedId)
  if (position < 0 || shownIds[position] === draggedId) return null
  const displaced = shownIds[position]
  if (displaced === undefined) return null
  return { id: draggedId, toIndex: savedIds.indexOf(displaced) }
}
