import { expect, test } from 'vitest'
import { applyCommand, championshipInputFromPreset } from './commands'
import { defaultState } from './persistence'
import { startTimer } from './timer'
import { WIDGET_MAX_ROWS, widgetBounds, widgetChampionships, widgetPlaceAt, widgetSize } from './widget'

let n = 0
const newId = () => `w${++n}`

function withChampionships(count: number) {
  let s = defaultState(newId)
  for (let i = 0; i < count; i++) s = applyCommand(s, { type: 'championship/create', input: championshipInputFromPreset(s.presets[0]!) }, 0, newId)
  return s
}

test('ready championships show in the widget too, after the started ones; ended ones do not', () => {
  const s = withChampionships(4)
  const [ready, running, ended, ready2] = s.championships
  const state = {
    ...s,
    championships: [ready!, { ...running!, startedAt: 1, timer: startTimer(running!.timer, 1) }, { ...ended!, ended: true, startedAt: 1 }, ready2!]
  }
  expect(widgetChampionships(state).map((c) => c.id)).toEqual([running!.id, ready!.id, ready2!.id])
})

const WORK = { x: 0, y: 0, width: 1920, height: 1032 }
const SIZE = { width: 332, height: 150 }

test('with no place of its own the widget sits above the clock, 12 px from the right and the bottom', () => {
  expect(widgetBounds(null, SIZE, WORK)).toEqual({ x: 1920 - 332 - 12, y: 1032 - 150 - 12, width: 332, height: 150 })
})

test('held by its bottom edge, the widget grows upward', () => {
  const place = { x: 100, y: 800, anchor: 'bottom' as const }
  expect(widgetBounds(place, { width: 332, height: 88 }, WORK)).toEqual({ x: 100, y: 712, width: 332, height: 88 })
  expect(widgetBounds(place, { width: 332, height: 150 }, WORK)).toEqual({ x: 100, y: 650, width: 332, height: 150 })
})

test('held by its top edge, the widget grows downward', () => {
  const place = { x: 100, y: 40, anchor: 'top' as const }
  expect(widgetBounds(place, { width: 332, height: 88 }, WORK)).toEqual({ x: 100, y: 40, width: 332, height: 88 })
  expect(widgetBounds(place, { width: 332, height: 150 }, WORK)).toEqual({ x: 100, y: 40, width: 332, height: 150 })
})

test('a place that no longer fits (smaller screen, or grown past an edge) is pulled inside the screen', () => {
  expect(widgetBounds({ x: 3000, y: 1400, anchor: 'bottom' }, SIZE, WORK)).toEqual({ x: 1920 - 332, y: 1032 - 150, width: 332, height: 150 })
  expect(widgetBounds({ x: -50, y: -20, anchor: 'top' }, SIZE, WORK)).toEqual({ x: 0, y: 0, width: 332, height: 150 })
  expect(widgetBounds({ x: 10, y: 1000, anchor: 'top' }, SIZE, WORK).y).toBe(1032 - 150)
  expect(widgetBounds({ x: 10, y: 60, anchor: 'bottom' }, SIZE, WORK).y).toBe(0)
  // A taskbar on top: the work area starts lower, and the widget stays below it.
  expect(widgetBounds({ x: 10, y: 0, anchor: 'top' }, SIZE, { x: 0, y: 48, width: 1920, height: 1032 }).y).toBe(48)
})

test('dropped in the lower half of the screen it holds on to its bottom edge, in the upper half to its top edge', () => {
  expect(widgetPlaceAt({ x: 100, y: 700, width: 332, height: 88 }, WORK)).toEqual({ x: 100, y: 788, anchor: 'bottom' })
  expect(widgetPlaceAt({ x: 100, y: 100, width: 332, height: 88 }, WORK)).toEqual({ x: 100, y: 100, anchor: 'top' })
})

test('the widget grows with its rows up to a limit', () => {
  expect(widgetSize(1).height).toBeLessThan(widgetSize(2).height)
  expect(widgetSize(WIDGET_MAX_ROWS + 4)).toEqual(widgetSize(WIDGET_MAX_ROWS))
  expect(widgetSize(0)).toEqual(widgetSize(1))
})
