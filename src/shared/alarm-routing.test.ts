import { describe, expect, test } from 'vitest'
import { tvAlarmIds } from './alarms'
import type { AppState, Tv } from './model'
import { defaultState } from './persistence'

let n = 0
const base = defaultState(() => `p${++n}`)

function tv(id: string, slots: (string | null)[], audioDeviceId: string, alarmOnTv = true): Tv {
  return { id, name: id, display: null, layout: slots.length as 1, slots, message: '', snapshot: null, liveWindow: null, alarmOnTv, audioDeviceId, released: false, rotation: 0, slideshow: false, showToday: true, showUpcoming: true, showFeatured: true }
}

function state(tvs: Tv[], panelAudioDeviceId = ''): AppState {
  return { ...base, tvs, settings: { ...base.settings, panelAudioDeviceId } }
}

describe('tvAlarmIds — each output plays each alarm once', () => {
  test('a TV on the same output as the notebook stays silent (the notebook already plays it)', () => {
    const s = state([tv('t1', ['magic'], '')])
    expect(tvAlarmIds(s, 't1')).toEqual(new Set())
  })

  test('a TV on its own HDMI output plays the championships it shows', () => {
    const s = state([tv('t1', ['magic', 'poke'], 'hdmi-1')], 'speakers')
    expect(tvAlarmIds(s, 't1')).toEqual(new Set(['magic', 'poke']))
  })

  test('a championship mirrored on two TVs with the same output plays only on the first', () => {
    const s = state([tv('t1', ['magic'], 'hdmi-1'), tv('t2', ['magic', 'op'], 'hdmi-1')], 'speakers')
    expect(tvAlarmIds(s, 't1')).toEqual(new Set(['magic']))
    expect(tvAlarmIds(s, 't2')).toEqual(new Set(['op']))
  })

  test('mirrored on two TVs with different outputs, both play', () => {
    const s = state([tv('t1', ['magic'], 'hdmi-1'), tv('t2', ['magic'], 'hdmi-2')], 'speakers')
    expect(tvAlarmIds(s, 't2')).toEqual(new Set(['magic']))
  })

  test('an earlier TV with its alarm off does not silence a later one', () => {
    const s = state([tv('t1', ['magic'], 'hdmi-1', false), tv('t2', ['magic'], 'hdmi-1')], 'speakers')
    expect(tvAlarmIds(s, 't2')).toEqual(new Set(['magic']))
  })

  test('alarm turned off for the TV', () => {
    const s = state([tv('t1', ['magic'], 'hdmi-1', false)], 'speakers')
    expect(tvAlarmIds(s, 't1')).toEqual(new Set())
  })

  test('the same championship in two slots of one TV counts once', () => {
    const s = state([tv('t1', ['magic', 'magic'], 'hdmi-1')], 'speakers')
    expect(tvAlarmIds(s, 't1')).toEqual(new Set(['magic']))
  })

  test('outputs are compared through deviceKey, so "Windows default" matches the real device behind it', () => {
    const s = state([tv('t1', ['magic'], '')], 'speakers')
    const deviceKey = (id: string) => (id === '' ? 'speakers' : id)
    expect(tvAlarmIds(s, 't1', deviceKey)).toEqual(new Set())
  })

  test('an unknown TV plays nothing', () => {
    expect(tvAlarmIds(state([]), 'nope')).toEqual(new Set())
  })
})
