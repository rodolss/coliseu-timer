import { expect, test } from 'vitest'
import type { Bounds } from '@shared/displays'
import type { WidgetPlace } from '@shared/widget'
import { createWidgetDrag } from './widget-drag'

const WORK: Bounds = { x: 0, y: 0, width: 1920, height: 1032 }

/** A widget above the clock, the cursor over it, and a clock that ticks only when told to. */
function setup() {
  let cursor = { x: 1600, y: 950 }
  let bounds: Bounds | null = { x: 1576, y: 932, width: 332, height: 88 }
  const drops: WidgetPlace[] = []
  let tick: (() => void) | null = null
  let scheduled = 0
  const drag = createWidgetDrag({
    cursor: () => cursor,
    getBounds: () => bounds,
    setPosition: (x, y) => {
      bounds = { ...bounds!, x, y }
    },
    workArea: () => WORK,
    onDrop: (place) => drops.push(place),
    every: (fn) => {
      scheduled++
      tick = fn
      return () => {
        tick = null
      }
    }
  })
  return {
    drag,
    drops,
    bounds: () => bounds,
    scheduled: () => scheduled,
    following: () => tick !== null,
    moveCursor(x: number, y: number) {
      cursor = { x, y }
      tick?.()
    }
  }
}

test('the widget follows the cursor, keeping the spot where it was grabbed', () => {
  const t = setup()
  t.drag.start() // grabbed 24 px from its left edge and 18 px from its top
  t.moveCursor(1000, 200)
  expect(t.bounds()).toMatchObject({ x: 976, y: 182 })
  expect(t.drag.dragging()).toBe(true)
})

test('it never leaves the screen, however far the cursor goes', () => {
  const t = setup()
  t.drag.start()
  t.moveCursor(5, 1030)
  expect(t.bounds()).toMatchObject({ x: 0, y: 1032 - 88 })
  t.moveCursor(5000, -300)
  expect(t.bounds()).toMatchObject({ x: 1920 - 332, y: 0 })
})

test('letting go saves the place once, and it stops following the cursor', () => {
  const t = setup()
  t.drag.start()
  t.moveCursor(1000, 200)
  t.drag.end()
  expect(t.drops).toEqual([{ x: 976, y: 182, anchor: 'top' }])
  expect(t.following()).toBe(false)
  expect(t.drag.dragging()).toBe(false)
  t.drag.end()
  expect(t.drops).toHaveLength(1)
})

test('cancelling (the panel came to the front) stops following without saving', () => {
  const t = setup()
  t.drag.start()
  t.moveCursor(1000, 200)
  t.drag.cancel()
  t.moveCursor(10, 10)
  expect(t.bounds()).toMatchObject({ x: 976, y: 182 })
  expect(t.drops).toEqual([])
})

test('a second start while dragging is ignored, and there is no drag without a widget', () => {
  const t = setup()
  t.drag.start()
  t.drag.start()
  expect(t.scheduled()).toBe(1)

  const none = createWidgetDrag({
    cursor: () => ({ x: 0, y: 0 }),
    getBounds: () => null,
    setPosition: () => {},
    workArea: () => WORK,
    onDrop: () => {},
    every: () => () => {}
  })
  none.start()
  expect(none.dragging()).toBe(false)
})
