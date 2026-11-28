import { expect, test } from 'vitest'
import { LAYOUTS, layoutGrid, resizeSlots } from './layout'

test('resizeSlots pads with empty slots', () => {
  expect(resizeSlots(['a'], 4)).toEqual(['a', null, null, null])
})

test('resizeSlots drops slots beyond the layout', () => {
  expect(resizeSlots(['a', 'b', 'c'], 2)).toEqual(['a', 'b'])
})

test('layoutGrid maps every layout', () => {
  expect(layoutGrid(1)).toEqual({ cols: 1, rows: 1 })
  expect(layoutGrid(2)).toEqual({ cols: 2, rows: 1 })
  expect(layoutGrid(3)).toEqual({ cols: 3, rows: 1 })
  expect(layoutGrid(4)).toEqual({ cols: 2, rows: 2 })
  expect(LAYOUTS).toEqual([1, 2, 3, 4])
})
