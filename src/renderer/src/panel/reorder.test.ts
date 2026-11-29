import { describe, expect, test } from 'vitest'
import { cardAt, moveTo, tvMoveTarget } from './reorder'

describe('reorder helpers', () => {
  test('moveTo puts an item at a position, shifting the others', () => {
    expect(moveTo(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b'])
    expect(moveTo(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(moveTo(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'b', 'c'])
  })

  test('cardAt finds the card under the pointer', () => {
    const rects = [
      { id: 'a', rect: { left: 0, top: 0, right: 400, bottom: 500 } },
      { id: 'b', rect: { left: 420, top: 0, right: 820, bottom: 500 } }
    ]
    expect(cardAt({ x: 100, y: 50 }, rects)).toBe('a')
    expect(cardAt({ x: 500, y: 50 }, rects)).toBe('b')
    expect(cardAt({ x: 410, y: 50 }, rects)).toBeNull()
  })

  test('tvMoveTarget turns the dragged position into the saved TV order', () => {
    // Shown: only connected TVs (b, d); saved: a, b, c, d.
    expect(tvMoveTarget(['a', 'b', 'c', 'd'], ['b', 'd'], 'd', ['d', 'b'])).toEqual({ id: 'd', toIndex: 1 })
    expect(tvMoveTarget(['a', 'b', 'c', 'd'], ['b', 'd'], 'd', ['b', 'd'])).toBeNull()
  })
})
