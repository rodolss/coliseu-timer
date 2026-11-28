import type { TvLayout } from './model'

export const LAYOUTS: TvLayout[] = [1, 2, 3, 4]

const GRIDS: Record<TvLayout, { cols: number; rows: number }> = {
  1: { cols: 1, rows: 1 },
  2: { cols: 2, rows: 1 },
  3: { cols: 3, rows: 1 },
  4: { cols: 2, rows: 2 }
}

export function layoutGrid(layout: TvLayout): { cols: number; rows: number } {
  return GRIDS[layout]
}

export function isTvLayout(value: unknown): value is TvLayout {
  return value === 1 || value === 2 || value === 3 || value === 4
}

export function resizeSlots(slots: (string | null)[], layout: TvLayout): (string | null)[] {
  return Array.from({ length: layout }, (_, i) => slots[i] ?? null)
}
