import { expect, test } from 'vitest'
import { applyCommand, championshipInputFromPreset } from './commands'
import { defaultState } from './persistence'
import { startTimer } from './timer'
import { WIDGET_MAX_ROWS, widgetChampionships, widgetSize } from './widget'

let n = 0
const newId = () => `w${++n}`

function withChampionships(count: number) {
  let s = defaultState(newId)
  for (let i = 0; i < count; i++) s = applyCommand(s, { type: 'championship/create', input: championshipInputFromPreset(s.presets[0]!) }, 0, newId)
  return s
}

test('only championships that are on show in the widget: a ready or ended one does not', () => {
  const s = withChampionships(3)
  const [ready, running, ended] = s.championships
  const state = {
    ...s,
    championships: [ready!, { ...running!, startedAt: 1, timer: startTimer(running!.timer, 1) }, { ...ended!, ended: true, startedAt: 1 }]
  }
  expect(widgetChampionships(state).map((c) => c.id)).toEqual([running!.id])
})

test('the widget grows with its rows up to a limit', () => {
  expect(widgetSize(1).height).toBeLessThan(widgetSize(2).height)
  expect(widgetSize(WIDGET_MAX_ROWS + 4)).toEqual(widgetSize(WIDGET_MAX_ROWS))
  expect(widgetSize(0)).toEqual(widgetSize(1))
})
