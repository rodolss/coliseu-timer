import { describe, expect, test } from 'vitest'
import type { TvWindowPlan } from '@shared/displays'
import { planWindowChanges, widgetAction } from './tv-window-sync'

const SCREEN = { x: 1920, y: 0, width: 1920, height: 1080 }
const full = (tvId: string): TvWindowPlan => ({ tvId, mode: 'fullscreen', bounds: SCREEN, onTop: true })
const windowed = (tvId: string): TvWindowPlan => ({ tvId, mode: 'windowed', bounds: null, onTop: false })
const hidden = (tvId: string): TvWindowPlan => ({ tvId, mode: 'hidden', bounds: null, onTop: false })
const NONE = new Set<string>()

describe('planWindowChanges', () => {
  test('a hidden TV has no window: an open one is closed, none is opened', () => {
    const open = new Map([['a', { framed: false }]])
    expect(planWindowChanges([hidden('a'), hidden('b')], open, NONE)).toEqual({ close: ['a'], open: [], apply: [] })
  })

  test('a TV with a screen and no window gets one; one that has it gets the plan applied', () => {
    const open = new Map([['a', { framed: false }]])
    expect(planWindowChanges([full('a'), full('b')], open, NONE)).toEqual({ close: [], open: [{ tvId: 'b', framed: false }], apply: [full('a')] })
  })

  test('a TV going from windowed to fullscreen gets a new window (framed changes)', () => {
    const open = new Map([['a', { framed: true }]])
    expect(planWindowChanges([full('a')], open, NONE)).toEqual({ close: ['a'], open: [{ tvId: 'a', framed: false }], apply: [] })
  })

  test('a TV whose window is still opening is not opened twice', () => {
    expect(planWindowChanges([windowed('a')], new Map(), new Set(['a']))).toEqual({ close: [], open: [], apply: [] })
  })

  test('a TV no longer in the plans is closed', () => {
    const open = new Map([['gone', { framed: false }]])
    expect(planWindowChanges([], open, NONE)).toEqual({ close: ['gone'], open: [], apply: [] })
  })
})

describe('widgetAction', () => {
  test('no championship to show: an open widget is closed, a missing one stays missing', () => {
    expect(widgetAction(0, false, true)).toBe('close')
    expect(widgetAction(0, false, false)).toBe('none')
  })

  test('championships and the panel not in front: the widget opens or shows', () => {
    expect(widgetAction(2, true, false)).toBe('open')
    expect(widgetAction(2, true, true)).toBe('show')
  })

  test('championships but the panel in front: an open widget is only concealed, none is opened', () => {
    expect(widgetAction(2, false, true)).toBe('conceal')
    expect(widgetAction(2, false, false)).toBe('none')
  })
})
